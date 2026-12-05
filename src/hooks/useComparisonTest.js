import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clearCriticalCache,
  getSnapshot as getAdaptiveSnapshot,
  request,
  resetCounters,
  setAdaptiveMode,
} from '../services/adaptiveManager.js';
import { netFetch, setProfile } from '../services/netFetch.js';
import {
  addTask,
  clearTasksByPrefixAndOutbox,
  getOutbox,
} from '../services/offlineStore.js';
import { refreshPendingStatus } from '../services/syncManager.js';

const RUN_DURATION_MS = 60_000;
const SETTLE_DURATION_MS = 15_000;
const TASK_INTERVAL_MS = 5_000;
const BG_REQUEST_INTERVAL_MS = 3_000;
const CRITICAL_FETCH_AT_MS = 45_000;
const MAX_MONITOR_GAP_MS = 5_000;
const COMP_TASK_PREFIX = 'Comp (';

const PHASE_SCHEDULE = [
  { atMs: 0, profile: 'good' },
  { atMs: 10_000, profile: 'degrading' },
  { atMs: 40_000, profile: 'offline' },
  { atMs: 50_000, profile: 'good' },
];

function sleep(ms, registerTimer) {
  return new Promise((resolve) => {
    const id = setTimeout(resolve, ms);
    registerTimer(id, 'timeout');
  });
}

function getLatestValidLatency(history) {
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const entry = history[i];
    if (entry.ok && typeof entry.latency === 'number') {
      return entry.latency;
    }
  }
  return null;
}

function formatSecondsToFirstWarning(degradingStartedAt, firstWarningAt) {
  if (degradingStartedAt === null || firstWarningAt === null) {
    return 'No warning';
  }
  return `${((firstWarningAt - degradingStartedAt) / 1000).toFixed(1)} s`;
}

function formatLatencyAtFirstWarning(firstWarningAt, latencyAtFirstWarning) {
  if (firstWarningAt === null) {
    return 'No warning';
  }
  if (latencyAtFirstWarning === null) {
    return 'N/A';
  }
  return latencyAtFirstWarning.toFixed(1);
}

/**
 * Orchestrates the 2x60-second scripted comparison test (Adaptive OFF vs Adaptive ON).
 */
export function useComparisonTest({
  isOnline,
  predictionState,
  history,
  requestsFailed,
  resetHistory,
  onTasksChanged,
}) {
  const [isRunning, setIsRunning] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [results, setResults] = useState({ off: null, on: null });

  const latestRef = useRef({
    isOnline,
    predictionState,
    history,
    requestsFailed,
  });

  useEffect(() => {
    latestRef.current = { isOnline, predictionState, history, requestsFailed };
  }, [isOnline, predictionState, history, requestsFailed]);

  const activeRunRef = useRef(null);
  const timersRef = useRef([]);

  const registerTimer = useCallback((id, kind) => {
    timersRef.current.push({ id, kind });
  }, []);

  const clearAllTimers = useCallback(() => {
    for (const timer of timersRef.current) {
      if (timer.kind === 'interval') {
        clearInterval(timer.id);
      } else {
        clearTimeout(timer.id);
      }
    }
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      activeRunRef.current = null;
      clearAllTimers();
    };
  }, [clearAllTimers]);

  const clearTestData = useCallback(async () => {
    await clearTasksByPrefixAndOutbox(COMP_TASK_PREFIX);
    await refreshPendingStatus();
    await onTasksChanged();

    try {
      const response = await netFetch('/api/tasks');
      if (!response.ok) {
        return;
      }
      const backendTasks = await response.json();
      const compTasks = Array.isArray(backendTasks)
        ? backendTasks.filter(
            (task) =>
              typeof task?.title === 'string' &&
              task.title.startsWith(COMP_TASK_PREFIX),
          )
        : [];

      if (compTasks.length === 0) {
        return;
      }

      const now = Date.now();
      const operations = compTasks.map((task, index) => ({
        id: `clear-comp-${now}-${index}-${Math.random().toString(36).slice(2, 8)}`,
        type: 'delete',
        task: { id: task.id },
        timestamp: now,
      }));

      await netFetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operations }),
      });
    } catch {
      // Ignore backend cleanup failure if server is offline or unreachable.
    }
  }, [onTasksChanged]);

  useEffect(() => {
    const run = activeRunRef.current;
    if (!run) {
      return;
    }

    for (const entry of history) {
      if (entry.timestamp > run.lastReadingTimestamp) {
        if (entry.timestamp - run.lastReadingTimestamp > MAX_MONITOR_GAP_MS) {
          run.invalid = true;
        }
        run.lastReadingTimestamp = entry.timestamp;
      }
    }

    if (
      run.firstWarningAt === null &&
      run.degradingStartedAt !== null &&
      predictionState === 'warning'
    ) {
      run.firstWarningAt = Date.now();
      run.latencyAtFirstWarning = getLatestValidLatency(history);
    }
  }, [predictionState, history, requestsFailed]);

  const executeSingleRun = useCallback(
    async (adaptiveEnabled) => {
      const label = adaptiveEnabled ? 'Adaptive ON' : 'Adaptive OFF';

      setProfile('good');
      setAdaptiveMode(false);
      await clearTestData();
      resetHistory();

      await sleep(100, registerTimer);

      await clearCriticalCache();
      resetCounters();
      setAdaptiveMode(adaptiveEnabled);

      const startedAt = Date.now();
      const runTracker = {
        startedAt,
        lastReadingTimestamp: startedAt,
        degradingStartedAt: null,
        firstWarningAt: null,
        latencyAtFirstWarning: null,
        invalid:
          typeof document !== 'undefined' &&
          document.visibilityState === 'hidden',
      };
      activeRunRef.current = runTracker;

      function handleVisibilityChange() {
        if (document.visibilityState === 'hidden') {
          runTracker.invalid = true;
        }
      }

      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', handleVisibilityChange);
      }

      const offlineTaskIds = new Set();
      let taskSeq = 0;
      let queuedDeliveredCount = 0;

      for (const phase of PHASE_SCHEDULE) {
        const phaseId = setTimeout(() => {
          setProfile(phase.profile);
          if (phase.profile === 'degrading') {
            runTracker.degradingStartedAt = Date.now();
          }
        }, phase.atMs);
        registerTimer(phaseId, 'timeout');
      }

      const criticalTimerId = setTimeout(() => {
        request('/ping.txt', { priority: 'critical' }).catch(() => {
          // Recorded in adaptiveManager failure counter when offline.
        });
      }, CRITICAL_FETCH_AT_MS);
      registerTimer(criticalTimerId, 'timeout');

      const taskIntervalId = setInterval(() => {
        taskSeq += 1;
        const wasOffline = !latestRef.current.isOnline;
        addTask(`${COMP_TASK_PREFIX}${label}) #${taskSeq}`)
          .then(async (task) => {
            if (wasOffline) {
              offlineTaskIds.add(task.id);
            }
            await refreshPendingStatus();
            await onTasksChanged();
          })
          .catch(() => {
            // Ignore IndexedDB error during scripted run.
          });
      }, TASK_INTERVAL_MS);
      registerTimer(taskIntervalId, 'interval');

      const bgIntervalId = setInterval(() => {
        const queuedBefore = getAdaptiveSnapshot().counters.requestsQueued;
        const reqPromise = request('/ping.txt?comp=' + Date.now(), {
          priority: 'low',
        });
        const wasQueued =
          getAdaptiveSnapshot().counters.requestsQueued > queuedBefore;

        reqPromise
          .then((response) => {
            if (wasQueued && response.ok) {
              queuedDeliveredCount += 1;
            }
          })
          .catch(() => {
            // Recorded in adaptiveManager failure counter when network fails.
          });
      }, BG_REQUEST_INTERVAL_MS);
      registerTimer(bgIntervalId, 'interval');

      const progressIntervalId = setInterval(() => {
        const elapsedSec = Math.floor((Date.now() - startedAt) / 1000);
        if (elapsedSec <= 60) {
          setProgressText(`Running ${label}: ${elapsedSec}s / 60s`);
        } else {
          const settleSec = Math.min(15, elapsedSec - 60);
          setProgressText(`Settling ${label} on Good: ${settleSec}s / 15s`);
        }
      }, 1000);
      registerTimer(progressIntervalId, 'interval');

      setProgressText(`Running ${label}: 0s / 60s`);

      try {
        await sleep(RUN_DURATION_MS, registerTimer);
        clearInterval(taskIntervalId);
        clearInterval(bgIntervalId);

        setProgressText(`Settling ${label} on Good: 0s / 15s`);
        await sleep(SETTLE_DURATION_MS, registerTimer);
      } finally {
        if (typeof document !== 'undefined') {
          document.removeEventListener('visibilitychange', handleVisibilityChange);
        }
        clearInterval(taskIntervalId);
        clearInterval(bgIntervalId);
        clearInterval(progressIntervalId);
      }

      const endedAt = Date.now();
      if (endedAt - runTracker.lastReadingTimestamp > MAX_MONITOR_GAP_MS) {
        runTracker.invalid = true;
      }

      await sleep(200, registerTimer);

      activeRunRef.current = null;

      if (runTracker.invalid) {
        return {
          label,
          invalid: true,
        };
      }

      const snapshot = getAdaptiveSnapshot();
      const outbox = await getOutbox().catch(() => []);
      const pendingIds = new Set(outbox.map((op) => op.task?.id));

      const tasksCreatedOffline = offlineTaskIds.size;
      const tasksSyncedAfterReconnect = Array.from(offlineTaskIds).filter(
        (id) => !pendingIds.has(id),
      ).length;

      return {
        label,
        invalid: false,
        requestsSent: snapshot.counters.requestsSent,
        requestsQueued: snapshot.counters.requestsQueued,
        queuedStillWaiting: snapshot.queueLength,
        queuedDelivered: queuedDeliveredCount,
        bytesTransferred: snapshot.counters.bytesTransferred,
        failedRequests: snapshot.counters.requestsFailed,
        criticalServedFromCache:
          snapshot.counters.servedFromCache > 0 ? 'yes' : 'no',
        tasksCreatedOffline,
        tasksSyncedAfterReconnect,
        secondsToFirstWarning: formatSecondsToFirstWarning(
          runTracker.degradingStartedAt,
          runTracker.firstWarningAt,
        ),
        latencyAtFirstWarning: formatLatencyAtFirstWarning(
          runTracker.firstWarningAt,
          runTracker.latencyAtFirstWarning,
        ),
      };
    },
    [clearTestData, onTasksChanged, registerTimer, resetHistory],
  );

  const runComparisonTest = useCallback(async () => {
    if (isRunning) {
      return;
    }

    clearAllTimers();
    setIsRunning(true);
    setResults({ off: null, on: null });

    try {
      const offResult = await executeSingleRun(false);
      setResults({ off: offResult, on: null });

      const onResult = await executeSingleRun(true);
      setResults({ off: offResult, on: onResult });
      setProgressText('Completed');
    } finally {
      clearAllTimers();
      activeRunRef.current = null;
      setProfile('good');
      setIsRunning(false);
    }
  }, [clearAllTimers, executeSingleRun, isRunning]);

  return {
    isRunning,
    progressText,
    results,
    runComparisonTest,
    clearTestData,
  };
}
