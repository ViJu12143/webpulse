import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { LatencyChart } from './components/LatencyChart.jsx';
import { useComparisonTest } from './hooks/useComparisonTest.js';
import { useNetworkMonitor } from './hooks/useNetworkMonitor.js';
import { usePrediction } from './hooks/usePrediction.js';
import {
  getSnapshot as getAdaptiveSnapshot,
  request,
  setAdaptiveMode,
  subscribe as subscribeAdaptive,
  updatePredictionState,
} from './services/adaptiveManager.js';
import { ACTIONS } from './services/decisionEngine.js';
import { setProfile } from './services/netFetch.js';
import {
  addTask,
  deleteTask,
  getTasks,
  updateTask,
} from './services/offlineStore.js';
import {
  getSnapshot as getSyncSnapshot,
  refreshPendingStatus,
  startSyncLoop,
  subscribe as subscribeSync,
  updateSyncContext,
} from './services/syncManager.js';

const PROFILE_OPTIONS = [
  { label: 'Good', value: 'good', icon: 'check_circle' },
  { label: 'Moderate', value: 'moderate', icon: 'speed' },
  { label: 'Poor', value: 'poor', icon: 'signal_cellular_alt_1_bar' },
  { label: 'Offline', value: 'offline', icon: 'airplanemode_active' },
  { label: 'Degrading', value: 'degrading', icon: 'trending_down' },
];

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: 'grid_view' },
  { id: 'monitor', label: 'Network Monitor', icon: 'sensors' },
  { id: 'prediction', label: 'Prediction & Alerts', icon: 'troubleshoot' },
  { id: 'adaptation', label: 'Adaptive Management', icon: 'tune' },
  { id: 'workspace', label: 'Offline Workspace', icon: 'cloud_sync' },
  { id: 'comparison', label: 'Comparison Test', icon: 'analytics' },
];

const COMPARISON_ROWS = [
  { key: 'requestsSent', label: 'Total requests sent' },
  { key: 'requestsQueued', label: 'Requests queued' },
  { key: 'queuedStillWaiting', label: 'Queued requests still waiting at end' },
  { key: 'queuedDelivered', label: 'Queued requests delivered after recovery' },
  { key: 'bytesTransferred', label: 'Bytes transferred' },
  { key: 'failedRequests', label: 'Failed requests' },
  { key: 'criticalServedFromCache', label: 'Critical resource served from cache' },
  { key: 'tasksCreatedOffline', label: 'Tasks created while offline' },
  { key: 'tasksSyncedAfterReconnect', label: 'Tasks synced after reconnection' },
  {
    key: 'secondsToFirstWarning',
    label: 'Seconds from Degrading start to first warning',
  },
  { key: 'latencyAtFirstWarning', label: 'Latency at first warning (ms)' },
];

function formatBytes(bytes) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getPredictionDisplay(state) {
  if (state === 'degraded') {
    return {
      title: 'Network Degraded',
      badgeClass: 'bg-error-container text-on-error-container',
      barClass: 'bg-error',
      dotClass: 'bg-error',
    };
  }
  if (state === 'warning') {
    return {
      title: 'Degradation Warning',
      badgeClass: 'bg-secondary-fixed text-on-secondary-fixed',
      barClass: 'bg-secondary',
      dotClass: 'bg-secondary',
    };
  }
  return {
    title: 'Network Stable',
    badgeClass: 'bg-tertiary-container/15 text-tertiary',
    barClass: 'bg-tertiary',
    dotClass: 'bg-tertiary',
  };
}

function renderRunCell(result, rowKey, rowIndex) {
  if (result?.invalid) {
    return rowIndex === 0 ? (
      <td
        className="px-4 py-3 font-body-md text-body-md font-semibold text-error bg-error-container/30 align-middle"
        rowSpan={COMPARISON_ROWS.length}
      >
        INVALID: timers were paused
      </td>
    ) : null;
  }
  const value = result ? result[rowKey] : null;
  const isNumericMetric =
    typeof value === 'number' ||
    (typeof value === 'string' && /^[0-9]/.test(value));
  return (
    <td
      className={`px-4 py-3 text-on-surface tabular-nums ${
        isNumericMetric
          ? 'font-label-code text-label-code font-medium'
          : 'font-body-md text-body-md'
      }`}
    >
      {result ? value : 'Pending'}
    </td>
  );
}

function App() {
  const {
    latency,
    avgLatency,
    throughput,
    isOnline,
    history,
    failureCount,
    resetHistory,
  } = useNetworkMonitor();
  const { state, probability, reasons } = usePrediction(history);
  const { adaptiveMode, activeActions, queueLength, counters } =
    useSyncExternalStore(subscribeAdaptive, getAdaptiveSnapshot);
  const { syncStatus, lastSyncTime, pendingCount } = useSyncExternalStore(
    subscribeSync,
    getSyncSnapshot,
  );

  const [selectedProfile, setSelectedProfile] = useState('good');
  const [activeNav, setActiveNav] = useState('overview');
  const [criticalStatus, setCriticalStatus] = useState('Not fetched yet');
  const [imageSrc, setImageSrc] = useState('');
  const [tasks, setTasks] = useState([]);
  const [taskInput, setTaskInput] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingTitle, setEditingTitle] = useState('');

  const refreshTasks = useCallback(async () => {
    setTasks(await getTasks());
  }, []);

  const {
    isRunning: isComparisonRunning,
    progressText,
    results: comparisonResults,
    runComparisonTest,
    clearTestData,
  } = useComparisonTest({
    isOnline,
    predictionState: state,
    history,
    requestsFailed: counters.requestsFailed,
    resetHistory,
    onTasksChanged: refreshTasks,
  });

  const isLowQualityMedia =
    adaptiveMode && activeActions.includes(ACTIONS.LOW_QUALITY_MEDIA);
  const targetImageUrl = isLowQualityMedia ? '/img-low.jpg' : '/img-high.jpg';

  useEffect(() => {
    updatePredictionState(state);
  }, [state]);

  useEffect(() => {
    return startSyncLoop();
  }, []);

  useEffect(() => {
    updateSyncContext({
      isOnline,
      predictionState: state,
      adaptiveMode,
    });
  }, [isOnline, state, adaptiveMode]);

  useEffect(() => {
    let cancelled = false;
    getTasks()
      .then((stored) => {
        if (!cancelled) {
          setTasks(stored);
        }
      })
      .catch(() => {
        // Ignore IndexedDB error on initial load.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (isComparisonRunning) {
      return undefined;
    }

    const intervalId = setInterval(() => {
      request('/ping.txt?bg=' + Date.now(), { priority: 'low' }).catch(() => {
        // Background low-priority errors are reflected in counters.
      });
    }, 3000);

    return () => clearInterval(intervalId);
  }, [isComparisonRunning]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    request(targetImageUrl, { priority: 'normal', signal: controller.signal })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        return response.blob();
      })
      .then((blob) => {
        if (cancelled) {
          return;
        }
        const nextUrl = URL.createObjectURL(blob);
        setImageSrc((prevUrl) => {
          if (prevUrl) {
            URL.revokeObjectURL(prevUrl);
          }
          return nextUrl;
        });
      })
      .catch(() => {
        // Keep previous image if fetch fails or is aborted.
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [targetImageUrl]);

  async function handleFetchCritical() {
    setCriticalStatus('Loading...');
    try {
      const response = await request('/ping.txt', { priority: 'critical' });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const text = await response.text();
      setCriticalStatus(`Loaded ${text.length} chars`);
    } catch (error) {
      setCriticalStatus(`Failed: ${error.message}`);
    }
  }

  async function handleAddTask(event) {
    event.preventDefault();
    const title = taskInput.trim();
    if (!title) {
      return;
    }
    await addTask(title);
    setTaskInput('');
    setTasks(await getTasks());
    await refreshPendingStatus();
  }

  function handleStartEdit(task) {
    setEditingId(task.id);
    setEditingTitle(task.title);
  }

  async function handleSaveEdit(id) {
    const title = editingTitle.trim();
    if (!title) {
      return;
    }
    await updateTask(id, { title });
    setEditingId(null);
    setEditingTitle('');
    setTasks(await getTasks());
    await refreshPendingStatus();
  }

  async function handleDeleteTask(id) {
    await deleteTask(id);
    if (editingId === id) {
      setEditingId(null);
      setEditingTitle('');
    }
    setTasks(await getTasks());
    await refreshPendingStatus();
  }

  function handleSelectProfile(profileValue) {
    setSelectedProfile(profileValue);
    setProfile(profileValue);
  }

  const validThroughputs = history
    .filter((entry) => entry.ok && typeof entry.throughput === 'number')
    .map((entry) => entry.throughput);
  const peakThroughput =
    validThroughputs.length > 0 ? Math.max(...validThroughputs) : null;

  const sparklineEntries = history.slice(-12);
  const maxSparkLatency = Math.max(
    100,
    ...sparklineEntries
      .filter((entry) => entry.ok && typeof entry.latency === 'number')
      .map((entry) => entry.latency),
  );

  const deliveredRequests = Math.max(
    0,
    counters.requestsSent - counters.requestsFailed,
  );
  const probabilityPct = Math.round(probability * 100);
  const predDisplay = getPredictionDisplay(state);

  const isCachingActive =
    adaptiveMode && activeActions.includes(ACTIONS.PRELOAD_CRITICAL);
  const isQueueingActive =
    adaptiveMode && activeActions.includes(ACTIONS.QUEUE_LOW_PRIORITY);
  const isReducedSyncActive =
    adaptiveMode && activeActions.includes(ACTIONS.REDUCE_SYNC_FREQUENCY);
  const isOfflineReadyActive =
    adaptiveMode && activeActions.includes(ACTIONS.OFFLINE_READY_MODE);

  return (
    <div className="min-h-screen bg-surface text-on-surface">
      {/* Sidebar */}
      <aside className="hidden lg:flex fixed left-0 top-0 h-full w-72 bg-surface-container-lowest border-r border-outline-variant/40 z-50 flex-col justify-between">
        <div className="flex flex-col pt-space-lg">
          <div className="px-space-lg pb-space-lg flex items-center gap-space-sm">
            <div className="w-10 h-10 rounded-xl bg-primary-container text-on-primary flex items-center justify-center shadow-sm shrink-0">
              <span className="material-symbols-outlined text-[24px]">
                network_check
              </span>
            </div>
            <div className="flex flex-col">
              <span className="font-headline-sm text-headline-sm text-on-surface tracking-tight leading-none">
                WebPulse
              </span>
              <span className="font-body-sm text-body-sm text-primary font-medium mt-1">
                Telemetry Monitor
              </span>
            </div>
          </div>

          <div className="px-space-md py-space-xs">
            <span className="px-space-sm font-label-caps text-label-caps uppercase text-outline tracking-wider block mb-space-sm">
              Network Core
            </span>
            <nav className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => {
                const isActive = activeNav === item.id;
                return (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    onClick={() => setActiveNav(item.id)}
                    className={`flex items-center justify-between px-space-md py-space-sm rounded-lg transition-all ${
                      isActive
                        ? 'bg-primary-container text-on-primary font-semibold shadow-[0_0_12px_rgba(37,99,235,0.15)]'
                        : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="material-symbols-outlined text-[20px]">
                        {item.icon}
                      </span>
                      <span className="font-body-md text-body-md">
                        {item.label}
                      </span>
                    </div>
                    {item.id === 'prediction' && state !== 'stable' ? (
                      <span
                        className={`px-2 py-0.5 rounded-full font-body-sm text-body-sm font-semibold ${
                          isActive
                            ? 'bg-surface-container-lowest/20 text-on-primary'
                            : predDisplay.badgeClass
                        }`}
                      >
                        {state}
                      </span>
                    ) : null}
                  </a>
                );
              })}
            </nav>
          </div>
        </div>

        <div className="p-space-md m-space-md rounded-xl bg-surface-container-low border border-outline-variant/40">
          <div className="flex items-center justify-between mb-2 gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span
                  className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${predDisplay.dotClass}`}
                />
                <span
                  className={`relative inline-flex rounded-full h-2.5 w-2.5 ${predDisplay.dotClass}`}
                />
              </span>
              <span className="font-label-caps text-label-caps uppercase text-on-surface font-semibold truncate">
                Rule-based
              </span>
            </div>
            <span
              className={`text-on-surface font-bold bg-surface-container-lowest px-2 py-0.5 rounded shrink-0 tabular-nums ${
                latency !== null
                  ? 'font-label-code text-label-code'
                  : 'font-body-sm text-body-sm'
              }`}
            >
              {latency !== null ? `${latency.toFixed(0)} ms` : 'Offline'}
            </span>
          </div>
          <div className="w-full bg-surface-container-high rounded-full h-2 overflow-hidden">
            <div
              className={`h-2 rounded-full transition-all duration-300 ${predDisplay.barClass}`}
              style={{ width: `${probabilityPct}%` }}
            />
          </div>
          <div className="mt-2 flex justify-between items-center">
            <span className="font-body-sm text-body-sm text-on-surface-variant">
              Risk Probability
            </span>
            <span className="font-label-code text-label-code text-on-surface font-semibold tabular-nums">
              {probabilityPct}%
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="lg:pl-72 flex flex-col min-h-screen">
        {/* Top Bar */}
        <header className="sticky top-0 h-16 bg-surface-container-lowest/90 backdrop-blur-xl border-b border-outline-variant/40 z-40 px-space-lg flex items-center justify-between gap-space-md">
          <div className="flex items-center gap-space-md min-w-0">
            <div className="lg:hidden w-9 h-9 rounded-lg bg-primary-container text-on-primary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]">
                network_check
              </span>
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-headline-sm text-headline-sm text-on-surface tracking-tight leading-none truncate">
                WebPulse Telemetry Engine
              </span>
              <span className="font-body-sm text-body-sm text-on-surface-variant mt-1 leading-none truncate">
                Rule-based Network Prediction &amp; Adaptive QoS
              </span>
            </div>
          </div>

          <div className="flex items-center gap-space-sm shrink-0">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-surface-container-low rounded-full border border-outline-variant/40">
              <span className="relative flex h-2.5 w-2.5">
                <span
                  className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                    isOnline ? 'bg-tertiary-fixed-dim' : 'bg-error'
                  }`}
                />
                <span
                  className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                    isOnline ? 'bg-tertiary' : 'bg-error'
                  }`}
                />
              </span>
              <span className="font-body-sm text-body-sm font-semibold text-on-surface">
                {isOnline ? 'Online' : 'Offline'}
              </span>
              <span className="font-label-code text-label-code text-on-surface-variant bg-surface-container-lowest px-2 py-0.5 rounded-full font-semibold tabular-nums">
                {latency !== null ? `${latency.toFixed(1)} ms` : '—'}
              </span>
            </div>

            <button
              type="button"
              onClick={handleFetchCritical}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-surface-container-low hover:bg-surface-container text-on-surface rounded-lg border border-outline-variant/50 font-body-sm text-body-sm font-semibold transition-colors"
            >
              <span className="material-symbols-outlined text-[18px] text-primary">
                download
              </span>
              <span>Fetch Critical Resource</span>
            </button>
          </div>
        </header>

        <main className="w-full bg-surface px-space-lg py-space-lg flex-1">
          <div className="flex flex-col w-full gap-space-lg max-w-7xl mx-auto">
            {/* ZONE 1: HEADER & LIVE NETWORK SIMULATOR */}
            <section id="overview" className="flex flex-col gap-space-md scroll-mt-20">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-space-sm">
                <div>
                  <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary-fixed text-on-primary-fixed font-label-caps text-label-caps uppercase">
                      <span className="material-symbols-outlined text-[16px]">
                        bolt
                      </span>
                      Live Telemetry
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-3 py-1 rounded-full font-body-sm text-body-sm font-semibold ${
                        adaptiveMode
                          ? 'bg-tertiary-container/15 text-tertiary'
                          : 'bg-surface-container-high text-on-surface-variant'
                      }`}
                    >
                      Adaptive Mode: {adaptiveMode ? 'ON' : 'OFF'}
                    </span>
                  </div>
                  <h1 className="font-headline-lg text-headline-lg text-on-surface tracking-tight">
                    Live Telemetry &amp; Adaptive QoS Engine
                  </h1>
                  <p className="font-body-md text-body-md text-on-surface-variant mt-1">
                    Simulated network profiling, rule-based degradation prediction, and offline-first sync.
                  </p>
                </div>

                <div className="flex items-center gap-space-sm self-start md:self-auto flex-wrap">
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface-container-low border border-outline-variant/40">
                    <span className="font-body-sm text-body-sm text-on-surface-variant">
                      Sync:
                    </span>
                    <span className="font-body-sm text-body-sm font-bold text-primary">
                      {syncStatus}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface-container-low border border-outline-variant/40">
                    <span className="font-body-sm text-body-sm text-on-surface-variant">
                      Pending:
                    </span>
                    <span className="font-label-code text-label-code font-bold text-on-surface tabular-nums">
                      {pendingCount}
                    </span>
                  </div>
                </div>
              </div>

              {/* Live Network Simulator Bar */}
              <div className="w-full bg-surface-container-lowest rounded-xl shadow-sm border border-outline-variant/40 p-space-md flex flex-col xl:flex-row xl:items-center justify-between gap-space-md">
                <div className="flex items-center gap-2 text-on-surface-variant shrink-0">
                  <span className="material-symbols-outlined text-primary text-[22px]">
                    tune
                  </span>
                  <span className="font-label-caps text-label-caps uppercase text-on-surface">
                    Network Profile:
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {PROFILE_OPTIONS.map((profile) => {
                    const isActive =
                      !isComparisonRunning && selectedProfile === profile.value;
                    return (
                      <button
                        key={profile.value}
                        type="button"
                        onClick={() => handleSelectProfile(profile.value)}
                        className={`flex items-center gap-2 px-space-md py-2 rounded-full font-body-md text-body-md font-semibold transition-all ${
                          isActive
                            ? 'bg-primary-container text-on-primary shadow-sm ring-1 ring-primary/20'
                            : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[18px]">
                          {profile.icon}
                        </span>
                        <span>{profile.label}</span>
                      </button>
                    );
                  })}
                  {isComparisonRunning ? (
                    <span className="px-3 py-1.5 rounded-full bg-secondary-fixed text-on-secondary-fixed font-body-sm text-body-sm font-semibold">
                      Scripted Scenario Active
                    </span>
                  ) : null}
                </div>

                {/* Adaptive Mode ON/OFF Toggle */}
                <div className="flex items-center gap-3 pt-2 xl:pt-0 xl:pl-4 xl:border-l border-outline-variant/30 shrink-0">
                  <div className="flex flex-col text-left">
                    <span className="font-body-md text-body-md font-semibold text-on-surface">
                      Adaptive mode
                    </span>
                    <span
                      className={`font-body-sm text-body-sm font-semibold ${
                        adaptiveMode ? 'text-tertiary' : 'text-on-surface-variant'
                      }`}
                    >
                      {adaptiveMode ? 'ON — Engine Active' : 'OFF — Normal App'}
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={adaptiveMode}
                    aria-label="Toggle adaptive mode"
                    onClick={() => setAdaptiveMode(!adaptiveMode)}
                    className={`w-14 h-7 flex items-center rounded-full p-1 transition-colors cursor-pointer ${
                      adaptiveMode
                        ? 'bg-tertiary-container'
                        : 'bg-surface-container-highest'
                    }`}
                  >
                    <span
                      className={`bg-surface-container-lowest w-5 h-5 rounded-full shadow-md transform transition-transform ${
                        adaptiveMode ? 'translate-x-7' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </section>

            {/* ZONE 2: 4-COLUMN NETWORK MONITORING CARDS */}
            <section
              id="monitor"
              className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-space-md scroll-mt-20"
            >
              {/* Card 1: Network State */}
              <div className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm border border-outline-variant/40 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-3 gap-2">
                  <span className="font-label-caps text-label-caps uppercase text-outline">
                    Network State
                  </span>
                  <span
                    className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-body-sm text-body-sm font-semibold ${
                      isOnline
                        ? 'bg-tertiary-container/15 text-tertiary'
                        : 'bg-error-container text-on-error-container'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isOnline ? 'bg-tertiary' : 'bg-error'
                      }`}
                    />
                    {isOnline ? 'Online' : 'Offline'}
                  </span>
                </div>
                <div>
                  <div className="font-headline-lg text-headline-lg font-bold text-on-surface tracking-tight">
                    {isOnline ? 'Connected' : 'Offline'}
                  </div>
                  <div className="flex items-center gap-2 mt-2 font-body-sm text-body-sm text-on-surface-variant flex-wrap">
                    <span className="px-2 py-0.5 rounded bg-surface-container font-body-sm text-body-sm">
                      Profile: {selectedProfile}
                    </span>
                    <span className="tabular-nums">
                      <span className="font-label-code">{history.length}</span> readings
                    </span>
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-outline-variant/20 flex items-center justify-between">
                  <span className="font-body-sm text-body-sm text-outline">
                    Monitor Failures
                  </span>
                  <span className="font-label-code text-label-code text-on-surface font-semibold tabular-nums">
                    {failureCount}
                  </span>
                </div>
              </div>

              {/* Card 2: Round-Trip Latency */}
              <div className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm border border-outline-variant/40 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-3 gap-2">
                  <span className="font-label-caps text-label-caps uppercase text-outline">
                    Latency
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded font-body-sm text-body-sm font-semibold ${predDisplay.badgeClass}`}
                  >
                    {state}
                  </span>
                </div>
                <div>
                  <div className="flex items-baseline gap-2">
                    <span className="font-metric-xl text-metric-xl font-bold text-on-surface tabular-nums">
                      {latency !== null ? latency.toFixed(1) : '—'}
                    </span>
                    <span className="font-body-md text-body-md text-on-surface-variant font-medium">
                      ms
                    </span>
                  </div>
                  {/* Real Sparkline from last 12 monitor readings */}
                  <div className="w-full h-9 mt-2 flex items-end gap-1">
                    {sparklineEntries.length === 0 ? (
                      <span className="font-body-sm text-body-sm text-on-surface-variant">
                        Awaiting readings...
                      </span>
                    ) : (
                      sparklineEntries.map((entry, idx) => {
                        if (!entry.ok || typeof entry.latency !== 'number') {
                          return (
                            <div
                              key={entry.timestamp + '-' + idx}
                              title="Failed reading"
                              className="flex-1 bg-error rounded-t h-full opacity-80"
                            />
                          );
                        }
                        const pct = Math.max(
                          15,
                          Math.round((entry.latency / maxSparkLatency) * 100),
                        );
                        return (
                          <div
                            key={entry.timestamp + '-' + idx}
                            title={`${entry.latency.toFixed(1)} ms`}
                            className="flex-1 bg-primary rounded-t transition-all"
                            style={{ height: `${pct}%` }}
                          />
                        );
                      })
                    )}
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-outline-variant/20 flex items-center justify-between">
                  <span className="font-body-sm text-body-sm text-outline">
                    Rolling Avg
                  </span>
                  <span
                    className={`text-on-surface font-semibold tabular-nums ${
                      avgLatency !== null
                        ? 'font-label-code text-label-code'
                        : 'font-body-sm text-body-sm'
                    }`}
                  >
                    {avgLatency !== null ? `${avgLatency.toFixed(1)} ms` : 'N/A'}
                  </span>
                </div>
              </div>

              {/* Card 3: Throughput */}
              <div className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm border border-outline-variant/40 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-3 gap-2">
                  <span className="font-label-caps text-label-caps uppercase text-outline">
                    Throughput
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded bg-surface-container-high text-secondary font-semibold tabular-nums ${
                      peakThroughput !== null
                        ? 'font-label-code text-label-code'
                        : 'font-body-sm text-body-sm'
                    }`}
                  >
                    {peakThroughput !== null
                      ? `Peak ${peakThroughput.toFixed(0)} KB/s`
                      : 'No peak yet'}
                  </span>
                </div>
                <div>
                  <div className="flex items-baseline gap-2">
                    <span className="font-metric-xl text-metric-xl font-bold text-on-surface tabular-nums">
                      {throughput !== null ? throughput.toFixed(1) : '—'}
                    </span>
                    <span className="font-body-md text-body-md text-on-surface-variant font-medium">
                      KB/s
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between font-body-sm text-body-sm text-on-surface-variant">
                    <span>Requests Sent</span>
                    <span className="font-label-code text-label-code font-semibold text-on-surface tabular-nums">
                      {counters.requestsSent}
                    </span>
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-outline-variant/20 flex items-center justify-between">
                  <span className="font-body-sm text-body-sm text-outline">
                    Bytes Transferred
                  </span>
                  <span className="font-label-code text-label-code text-on-surface font-semibold tabular-nums">
                    {formatBytes(counters.bytesTransferred)}
                  </span>
                </div>
              </div>

              {/* Card 4: Offline Sync Status */}
              <div className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm border border-outline-variant/40 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-3 gap-2">
                  <span className="font-label-caps text-label-caps uppercase text-outline">
                    Sync Status
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded font-body-sm text-body-sm font-semibold tabular-nums ${
                      pendingCount > 0
                        ? 'bg-secondary-fixed text-on-secondary-fixed'
                        : 'bg-tertiary-container/15 text-tertiary'
                    }`}
                  >
                    <span className="font-label-code">{pendingCount}</span> pending
                  </span>
                </div>
                <div>
                  <div className="font-headline-lg text-headline-lg font-bold text-on-surface capitalize">
                    {syncStatus}
                  </div>
                  <div className="mt-2 font-body-sm text-body-sm text-on-surface-variant">
                    Cadence:{' '}
                    <span className="font-body-sm text-body-sm font-semibold text-on-surface">
                      Every <span className="font-label-code">{isReducedSyncActive ? '15s' : '3s'}</span>
                    </span>
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-outline-variant/20 flex items-center justify-between">
                  <span className="font-body-sm text-body-sm text-outline">
                    Last Sync Time
                  </span>
                  <span
                    className={`text-on-surface font-semibold tabular-nums ${
                      lastSyncTime
                        ? 'font-label-code text-label-code'
                        : 'font-body-sm text-body-sm'
                    }`}
                  >
                    {lastSyncTime
                      ? new Date(lastSyncTime).toLocaleTimeString()
                      : 'Never'}
                  </span>
                </div>
              </div>
            </section>

            {/* ZONE 3: LATENCY CHART & RULE-BASED PREDICTION */}
            <section
              id="prediction"
              className="grid grid-cols-1 lg:grid-cols-12 gap-space-md scroll-mt-20"
            >
              <LatencyChart
                history={history}
                avgLatency={avgLatency}
                state={state}
                isOnline={isOnline}
              />

              {/* Rule-based Prediction Panel */}
              <div className="lg:col-span-4 bg-surface-container-lowest rounded-xl p-space-lg shadow-sm border border-outline-variant/40 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3 gap-2 flex-wrap">
                    <span className="font-label-caps text-label-caps uppercase text-secondary font-bold flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[20px]">
                        troubleshoot
                      </span>
                      Rule-based prediction
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-label-code text-label-code font-bold tabular-nums ${predDisplay.badgeClass}`}
                    >
                      {probabilityPct}% risk
                    </span>
                  </div>

                  <h2 className="font-headline-sm text-headline-sm text-on-surface mb-3">
                    {predDisplay.title}
                  </h2>

                  <div className="bg-surface-container-low rounded-xl p-space-md mb-space-md">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-body-md text-body-md font-semibold text-on-surface">
                        Degradation Probability
                      </span>
                      <span className="font-metric-md text-metric-md font-bold text-secondary tabular-nums">
                        {probability.toFixed(2)}
                      </span>
                    </div>
                    <div className="w-full bg-surface-container-high h-3 rounded-full overflow-hidden">
                      <div
                        className={`h-3 rounded-full transition-all duration-300 ${predDisplay.barClass}`}
                        style={{ width: `${probabilityPct}%` }}
                      />
                    </div>
                    <div className="flex justify-between font-body-sm text-body-sm text-on-surface-variant mt-2">
                      <span>State: {state}</span>
                      <span>
                        <span className="font-label-code">8</span>-reading window
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="font-label-caps text-label-caps uppercase text-outline block">
                      Active Reasons
                    </span>
                    {reasons.length === 0 ? (
                      <div className="p-3 rounded-lg bg-surface-container-low font-body-md text-body-md text-on-surface-variant">
                        No degradation signals detected.
                      </div>
                    ) : (
                      <ul className="space-y-2">
                        {reasons.map((reason) => (
                          <li
                            key={reason}
                            className="p-3 rounded-lg bg-error-container/35 text-on-error-container font-body-md text-body-md flex items-start gap-2"
                          >
                            <span className="material-symbols-outlined text-error text-[20px] shrink-0 mt-0.5">
                              warning
                            </span>
                            <span>{reason}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-outline-variant/30 flex items-center justify-between">
                  <span className="font-body-md text-body-md text-on-surface-variant">
                    Engine Mode
                  </span>
                  <span className="font-body-sm text-body-sm font-semibold text-on-surface">
                    {adaptiveMode ? 'Auto-Mitigating' : 'Observe Only'}
                  </span>
                </div>
              </div>
            </section>

            {/* ZONE 4: ADAPTIVE ACTIONS & OFFLINE WORKSPACE */}
            <section
              id="adaptation"
              className="grid grid-cols-1 lg:grid-cols-2 gap-space-md scroll-mt-20"
            >
              {/* LEFT: Adaptive Decision & Action Engine */}
              <div className="bg-surface-container-lowest rounded-xl p-space-lg shadow-sm border border-outline-variant/40 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-space-md gap-2 flex-wrap">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="font-headline-sm text-headline-sm text-on-surface">
                          Adaptive Action Engine
                        </h2>
                        <span className="material-symbols-outlined text-primary text-[22px]">
                          tune
                        </span>
                      </div>
                      <p className="font-body-md text-body-md text-on-surface-variant mt-0.5">
                        Real-time rules responding to {state} prediction state.
                      </p>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full font-body-sm text-body-sm font-bold ${
                        adaptiveMode
                          ? 'bg-tertiary-container/15 text-tertiary'
                          : 'bg-surface-container-high text-on-surface-variant'
                      }`}
                    >
                      {adaptiveMode ? 'Adaptive: ON' : 'Adaptive: OFF'}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {/* Row 1: Critical Resource Caching */}
                    <div className="p-space-md rounded-xl bg-surface-container-low flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm">
                      <div className="flex items-start gap-3">
                        <div className="p-2 rounded-lg bg-surface-container-lowest text-primary shadow-sm shrink-0">
                          <span className="material-symbols-outlined text-[20px]">
                            inventory_2
                          </span>
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-body-md text-body-md font-semibold text-on-surface">
                              Critical Resource Caching
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded font-body-sm text-body-sm font-semibold ${
                                isOfflineReadyActive
                                  ? 'bg-tertiary-container/20 text-tertiary'
                                  : isCachingActive
                                    ? 'bg-primary-fixed text-on-primary-fixed'
                                    : 'bg-surface-container-highest text-on-surface-variant'
                              }`}
                            >
                              {isOfflineReadyActive
                                ? 'Offline-Ready'
                                : isCachingActive
                                  ? 'Preloading'
                                  : 'Idle'}
                            </span>
                          </div>
                          <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">
                            /ping.txt status: {criticalStatus}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleFetchCritical}
                        className="px-3 py-1.5 rounded-lg bg-surface-container-lowest hover:bg-surface-container border border-outline-variant/50 font-body-sm text-body-sm text-primary font-semibold shrink-0"
                      >
                        Fetch Critical
                      </button>
                    </div>

                    {/* Row 2: Low-Priority Request Queue */}
                    <div className="p-space-md rounded-xl bg-surface-container-low flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm">
                      <div className="flex items-start gap-3">
                        <div className="p-2 rounded-lg bg-surface-container-lowest text-secondary shadow-sm shrink-0">
                          <span className="material-symbols-outlined text-[20px]">
                            pause_circle
                          </span>
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-body-md text-body-md font-semibold text-on-surface">
                              Low-Priority Request Queue
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded font-body-sm text-body-sm font-semibold ${
                                isQueueingActive
                                  ? 'bg-secondary-fixed text-on-secondary-fixed'
                                  : 'bg-surface-container-highest text-on-surface-variant'
                              }`}
                            >
                              {isQueueingActive ? 'Queuing' : 'Direct'}
                            </span>
                          </div>
                          <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">
                            Background 3s requests held until state returns to stable.
                          </p>
                        </div>
                      </div>
                      <div className="font-body-sm text-body-sm text-secondary font-semibold shrink-0 tabular-nums">
                        Waiting: <span className="font-label-code">{queueLength}</span>
                      </div>
                    </div>

                    {/* Row 3: Media Quality (Replaces Payload Optimization) */}
                    <div className="p-space-md rounded-xl bg-surface-container-low flex flex-col gap-space-sm">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm">
                        <div className="flex items-start gap-3">
                          <div className="p-2 rounded-lg bg-surface-container-lowest text-primary shadow-sm shrink-0">
                            <span className="material-symbols-outlined text-[20px]">
                              image
                            </span>
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-body-md text-body-md font-semibold text-on-surface">
                                Media Quality
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded font-body-sm text-body-sm font-semibold ${
                                  isLowQualityMedia
                                    ? 'bg-secondary-fixed text-on-secondary-fixed'
                                    : 'bg-tertiary-container/20 text-tertiary'
                                }`}
                              >
                                {isLowQualityMedia ? 'Low Quality' : 'High Quality'}
                              </span>
                            </div>
                            <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">
                              Active image:{' '}
                              <span className="font-semibold text-on-surface">
                                {targetImageUrl}
                              </span>
                            </p>
                          </div>
                        </div>
                        {imageSrc ? (
                          <img
                            src={imageSrc}
                            alt={targetImageUrl}
                            className="w-20 h-14 object-cover rounded-lg border border-outline-variant/40 shrink-0"
                          />
                        ) : null}
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-outline-variant/30">
                        <div className="bg-surface-container-lowest rounded-lg px-3 py-2">
                          <span className="font-body-sm text-body-sm text-on-surface-variant block">
                            Queued
                          </span>
                          <span className="font-label-code text-label-code font-bold text-secondary tabular-nums">
                            {counters.requestsQueued}
                          </span>
                        </div>
                        <div className="bg-surface-container-lowest rounded-lg px-3 py-2">
                          <span className="font-body-sm text-body-sm text-on-surface-variant block">
                            Cached
                          </span>
                          <span className="font-label-code text-label-code font-bold text-primary tabular-nums">
                            {counters.servedFromCache}
                          </span>
                        </div>
                        <div className="bg-surface-container-lowest rounded-lg px-3 py-2">
                          <span className="font-body-sm text-body-sm text-on-surface-variant block">
                            Delivered
                          </span>
                          <span className="font-label-code text-label-code font-bold text-tertiary tabular-nums">
                            {deliveredRequests}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Row 4: Adaptive Sync Cadence */}
                    <div className="p-space-md rounded-xl bg-surface-container-low flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm">
                      <div className="flex items-start gap-3">
                        <div className="p-2 rounded-lg bg-surface-container-lowest text-tertiary shadow-sm shrink-0">
                          <span className="material-symbols-outlined text-[20px]">
                            sync_saved_locally
                          </span>
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-body-md text-body-md font-semibold text-on-surface">
                              Adaptive Sync Cadence
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded font-body-sm text-body-sm font-semibold ${
                                isReducedSyncActive
                                  ? 'bg-secondary-fixed text-on-secondary-fixed'
                                  : 'bg-primary-fixed text-on-primary-fixed'
                              }`}
                            >
                              {isReducedSyncActive ? 'Reduced (15s)' : 'Normal (3s)'}
                            </span>
                          </div>
                          <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">
                            Active actions:{' '}
                            {activeActions.length > 0
                              ? activeActions.join(', ')
                              : 'none'}
                          </p>
                        </div>
                      </div>
                      <div className="font-body-sm text-body-sm text-on-surface font-semibold shrink-0 tabular-nums">
                        Failed: <span className="font-label-code">{counters.requestsFailed}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* RIGHT: Offline Task Workspace */}
              <div
                id="workspace"
                className="bg-surface-container-lowest rounded-xl p-space-lg shadow-sm border border-outline-variant/40 flex flex-col justify-between scroll-mt-20"
              >
                <div>
                  <div className="flex items-center justify-between mb-space-md gap-2 flex-wrap">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="font-headline-sm text-headline-sm text-on-surface">
                          Offline Task Workspace
                        </h2>
                        <span className="material-symbols-outlined text-tertiary text-[22px]">
                          cloud_sync
                        </span>
                      </div>
                      <p className="font-body-md text-body-md text-on-surface-variant mt-0.5">
                        IndexedDB task store + outbox sync queue.
                      </p>
                    </div>
                    <div
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-full font-body-sm text-body-sm font-bold ${
                        pendingCount === 0 && syncStatus === 'idle'
                          ? 'bg-tertiary-container/15 text-tertiary'
                          : syncStatus === 'failed'
                            ? 'bg-error-container text-on-error-container'
                            : 'bg-secondary-fixed text-on-secondary-fixed'
                      }`}
                    >
                      <span>
                        {syncStatus} (<span className="font-label-code">{pendingCount}</span> pending)
                      </span>
                    </div>
                  </div>

                  {/* Required Sync Telemetry Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-space-md p-3 rounded-xl bg-surface-container-low">
                    <div>
                      <span className="font-body-sm text-body-sm text-on-surface-variant block">
                        Network
                      </span>
                      <span className="font-body-sm text-body-sm font-semibold text-on-surface">
                        {isOnline ? 'online' : 'offline'}
                      </span>
                    </div>
                    <div>
                      <span className="font-body-sm text-body-sm text-on-surface-variant block">
                        Sync Status
                      </span>
                      <span className="font-body-sm text-body-sm font-semibold text-on-surface">
                        {syncStatus}
                      </span>
                    </div>
                    <div>
                      <span className="font-body-sm text-body-sm text-on-surface-variant block">
                        Pending Sync
                      </span>
                      <span className="font-label-code text-label-code font-semibold text-on-surface tabular-nums">
                        {pendingCount}
                      </span>
                    </div>
                    <div>
                      <span className="font-body-sm text-body-sm text-on-surface-variant block">
                        Last Sync
                      </span>
                      <span
                        className={`font-semibold text-on-surface tabular-nums ${
                          lastSyncTime
                            ? 'font-label-code text-label-code'
                            : 'font-body-sm text-body-sm'
                        }`}
                      >
                        {lastSyncTime
                          ? new Date(lastSyncTime).toLocaleTimeString()
                          : 'Never'}
                      </span>
                    </div>
                  </div>

                  {/* Task Input Form */}
                  <form className="flex gap-2 mb-space-md" onSubmit={handleAddTask}>
                    <div className="relative flex-1">
                      <span className="material-symbols-outlined absolute left-3 top-2.5 text-outline text-[20px]">
                        add_task
                      </span>
                      <input
                        type="text"
                        value={taskInput}
                        onChange={(event) => setTaskInput(event.target.value)}
                        placeholder="New task (works offline)..."
                        className="w-full pl-10 pr-3 py-2 rounded-lg bg-surface-container-low border border-outline-variant/40 text-on-surface placeholder:text-outline font-body-md text-body-md focus:outline-none focus:bg-surface-container-lowest focus:ring-2 focus:ring-primary transition-all"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-space-md py-2 rounded-lg bg-primary hover:bg-primary-container text-on-primary font-body-md text-body-md font-semibold transition-all shadow-sm flex items-center gap-1.5 shrink-0"
                    >
                      <span className="material-symbols-outlined text-[20px]">
                        add
                      </span>
                      <span>Add</span>
                    </button>
                  </form>

                  {/* Task List */}
                  <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                    {tasks.length === 0 ? (
                      <div className="p-4 rounded-lg bg-surface-container-low font-body-md text-body-md text-on-surface-variant text-center">
                        No tasks in IndexedDB yet. Add one above to test offline persistence.
                      </div>
                    ) : (
                      tasks.map((task) => (
                        <div
                          key={task.id}
                          className="p-3 rounded-lg bg-surface-container-low flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          {editingId === task.id ? (
                            <div className="flex items-center gap-2 flex-1">
                              <input
                                type="text"
                                value={editingTitle}
                                onChange={(event) =>
                                  setEditingTitle(event.target.value)
                                }
                                className="flex-1 px-3 py-1.5 rounded-lg bg-surface-container-lowest border border-primary text-on-surface font-body-md text-body-md focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveEdit(task.id)}
                                className="px-3 py-1.5 rounded-lg bg-primary text-on-primary font-body-sm text-body-sm font-semibold"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(null);
                                  setEditingTitle('');
                                }}
                                className="px-3 py-1.5 rounded-lg bg-surface-container-highest text-on-surface font-body-sm text-body-sm font-semibold"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <>
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="material-symbols-outlined text-primary text-[20px] shrink-0">
                                  task_alt
                                </span>
                                <span className="font-body-md text-body-md font-semibold text-on-surface truncate">
                                  {task.title}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleStartEdit(task)}
                                  className="px-3 py-1 rounded-lg bg-surface-container-lowest hover:bg-surface-container border border-outline-variant/40 font-body-sm text-body-sm font-semibold text-on-surface"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTask(task.id)}
                                  className="px-3 py-1 rounded-lg bg-error-container/50 hover:bg-error-container font-body-sm text-body-sm font-semibold text-on-error-container"
                                >
                                  Delete
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* ZONE 5: COMPARISON TEST */}
            <section
              id="comparison"
              className="bg-surface-container-lowest rounded-xl p-space-lg shadow-sm border border-outline-variant/40 scroll-mt-20"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-space-md mb-space-md">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-headline-md text-headline-md text-on-surface">
                      Adaptive vs Non-Adaptive Comparison Test
                    </h2>
                    <span className="px-3 py-0.5 rounded-full bg-primary-fixed text-on-primary-fixed font-body-sm text-body-sm font-bold">
                      Measured Results
                    </span>
                  </div>
                  <p className="font-body-md text-body-md text-on-surface-variant mt-1">
                    Scripted scenario: 10s Good → 30s Degrading → 10s Offline → 10s Good + 15s settle on Good (Adaptive OFF vs ON).
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isComparisonRunning}
                    onClick={runComparisonTest}
                    className={`flex items-center gap-2 px-space-md py-2 rounded-lg font-body-md text-body-md font-semibold transition-all shadow-sm ${
                      isComparisonRunning
                        ? 'bg-surface-container-high text-on-surface-variant cursor-not-allowed'
                        : 'bg-primary hover:bg-primary-container text-on-primary'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[20px]">
                      play_arrow
                    </span>
                    <span>
                      {isComparisonRunning
                        ? 'Running Comparison Test...'
                        : 'Run Comparison Test'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isComparisonRunning}
                    onClick={clearTestData}
                    className={`flex items-center gap-2 px-space-md py-2 rounded-lg border border-outline-variant/60 font-body-md text-body-md font-semibold transition-all ${
                      isComparisonRunning
                        ? 'bg-surface-container text-on-surface-variant cursor-not-allowed'
                        : 'bg-surface-container-low hover:bg-surface-container text-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[20px]">
                      delete_sweep
                    </span>
                    <span>Clear test data</span>
                  </button>
                </div>
              </div>

              {progressText ? (
                <div className="mb-space-md px-4 py-3 rounded-lg bg-surface-container-low border border-outline-variant/40 font-body-md text-body-md font-semibold text-primary">
                  Comparison Status: {progressText}
                </div>
              ) : null}

              {comparisonResults.off || comparisonResults.on ? (
                <div className="overflow-x-auto rounded-xl border border-outline-variant/40">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-surface-container-low border-b border-outline-variant/40">
                        <th className="px-4 py-3 font-label-caps text-label-caps uppercase text-on-surface">
                          Metric
                        </th>
                        <th className="px-4 py-3 font-label-caps text-label-caps uppercase text-on-surface">
                          Adaptive OFF
                        </th>
                        <th className="px-4 py-3 font-label-caps text-label-caps uppercase text-primary">
                          Adaptive ON
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/30">
                      {COMPARISON_ROWS.map((row, rowIndex) => (
                        <tr
                          key={row.key}
                          className="hover:bg-surface-container-low/50 transition-colors"
                        >
                          <td className="px-4 py-3 font-body-md text-body-md font-medium text-on-surface">
                            {row.label}
                          </td>
                          {renderRunCell(
                            comparisonResults.off,
                            row.key,
                            rowIndex,
                          )}
                          {renderRunCell(
                            comparisonResults.on,
                            row.key,
                            rowIndex,
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-space-lg rounded-xl bg-surface-container-low border border-outline-variant/40 font-body-md text-body-md text-on-surface-variant text-center">
                  No comparison run recorded yet. Click{' '}
                  <span className="font-semibold text-on-surface">
                    Run Comparison Test
                  </span>{' '}
                  to measure Adaptive OFF vs. Adaptive ON side by side.
                </div>
              )}
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}

export default App;
