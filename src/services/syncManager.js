import { netFetch } from './netFetch.js';
import {
  getOutbox,
  getPendingCount,
  removeOutboxOperations,
} from './offlineStore.js';

const NORMAL_SYNC_INTERVAL_MS = 3000;
const REDUCED_SYNC_INTERVAL_MS = 15000;

let syncStatus = 'idle';
let lastSyncTime = null;
let pendingCount = 0;

let currentOnline = true;
let currentPredictionState = 'stable';
let currentAdaptiveMode = true;

let isSyncing = false;
let syncTimerId = null;
let activeIntervalMs = null;

const listeners = new Set();
let snapshot = buildSnapshot();

function buildSnapshot() {
  return {
    syncStatus,
    lastSyncTime,
    pendingCount,
  };
}

function emit() {
  snapshot = buildSnapshot();
  for (const listener of listeners) {
    listener();
  }
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getSnapshot() {
  return snapshot;
}

function getSyncIntervalMs() {
  const shouldReduce =
    currentAdaptiveMode &&
    (currentPredictionState === 'warning' || currentPredictionState === 'degraded');
  return shouldReduce ? REDUCED_SYNC_INTERVAL_MS : NORMAL_SYNC_INTERVAL_MS;
}

function restartTimer() {
  const nextIntervalMs = getSyncIntervalMs();
  if (syncTimerId !== null && activeIntervalMs === nextIntervalMs) {
    return;
  }

  if (syncTimerId !== null) {
    clearInterval(syncTimerId);
  }

  activeIntervalMs = nextIntervalMs;
  syncTimerId = setInterval(() => {
    if (currentOnline) {
      syncNow();
    }
  }, nextIntervalMs);
}

/**
 * Updates syncStatus and pendingCount after local IndexedDB outbox changes.
 */
export async function refreshPendingStatus() {
  try {
    const count = await getPendingCount();
    pendingCount = count;
    if (!isSyncing) {
      syncStatus = count > 0 ? 'pending' : 'idle';
    }
    emit();
  } catch {
    // Ignore read error when IndexedDB is unavailable.
  }
}

/**
 * Sends pending outbox operations to /api/sync through netFetch.
 */
export async function syncNow() {
  if (isSyncing) {
    return;
  }

  let operations;
  try {
    operations = await getOutbox();
  } catch {
    return;
  }

  pendingCount = operations.length;
  if (operations.length === 0) {
    syncStatus = 'idle';
    emit();
    return;
  }

  isSyncing = true;
  syncStatus = 'syncing';
  emit();

  try {
    const response = await netFetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operations }),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    await response.json();
    await removeOutboxOperations(operations.map((op) => op.id));

    const remaining = await getPendingCount();
    pendingCount = remaining;
    lastSyncTime = Date.now();
    syncStatus = remaining > 0 ? 'pending' : 'idle';
  } catch {
    try {
      pendingCount = await getPendingCount();
    } catch {
      // Keep existing pendingCount on read error.
    }
    syncStatus = 'failed';
  } finally {
    isSyncing = false;
    emit();
  }
}

/**
 * Updates monitor and prediction context, adjusting sync cadence and triggering immediate syncs.
 */
export function updateSyncContext({ isOnline, predictionState, adaptiveMode }) {
  const wasOnline = currentOnline;
  const prevState = currentPredictionState;
  const wasAdaptive = currentAdaptiveMode;

  currentOnline = Boolean(isOnline);
  currentPredictionState = predictionState ?? 'stable';
  currentAdaptiveMode = Boolean(adaptiveMode);

  if (syncTimerId !== null) {
    restartTimer();
  }

  const becameOnline = !wasOnline && currentOnline;
  const returnedToStable =
    currentAdaptiveMode &&
    (prevState === 'warning' || prevState === 'degraded') &&
    currentPredictionState === 'stable';
  const adaptiveTurnedOff = wasAdaptive && !currentAdaptiveMode;

  if ((becameOnline || returnedToStable || adaptiveTurnedOff) && currentOnline) {
    syncNow();
  }
}

/**
 * Starts the periodic background sync loop and loads initial outbox status.
 */
export function startSyncLoop() {
  refreshPendingStatus();
  restartTimer();

  return () => {
    if (syncTimerId !== null) {
      clearInterval(syncTimerId);
      syncTimerId = null;
      activeIntervalMs = null;
    }
  };
}
