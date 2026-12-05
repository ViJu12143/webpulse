import { useCallback, useEffect, useState } from 'react';
import { netFetch } from '../services/netFetch.js';

const POLL_INTERVAL_MS = 2000;
const MAX_HISTORY = 20;

const INITIAL_STATE = {
  latency: null,
  avgLatency: null,
  throughput: null,
  isOnline: true,
  history: [],
  failureCount: 0,
};

function computeAvgLatency(history) {
  const successful = history.filter((entry) => entry.ok && entry.latency !== null);
  if (successful.length === 0) {
    return null;
  }
  const total = successful.reduce((sum, entry) => sum + entry.latency, 0);
  return total / successful.length;
}

/**
 * Periodically polls /ping.txt via netFetch to monitor latency, throughput, and connectivity.
 */
export function useNetworkMonitor() {
  const [metrics, setMetrics] = useState(INITIAL_STATE);

  useEffect(() => {
    let cancelled = false;
    let inFlight = false;
    let activeController = null;

    async function measure() {
      if (cancelled || inFlight) {
        return;
      }

      inFlight = true;
      activeController = new AbortController();
      const start = performance.now();

      try {
        const response = await netFetch('/ping.txt?t=' + Date.now(), {
          signal: activeController.signal,
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const buffer = await response.arrayBuffer();
        const latency = performance.now() - start;
        const durationSeconds = Math.max(latency, 0.01) / 1000;
        const throughput = buffer.byteLength / 1024 / durationSeconds;

        if (cancelled) {
          return;
        }

        setMetrics((prev) => {
          const entry = {
            timestamp: Date.now(),
            latency,
            throughput,
            ok: true,
          };
          const history = [...prev.history, entry].slice(-MAX_HISTORY);
          return {
            latency,
            avgLatency: computeAvgLatency(history),
            throughput,
            isOnline: true,
            history,
            failureCount: prev.failureCount,
          };
        });
      } catch (error) {
        if (cancelled || error?.name === 'AbortError') {
          return;
        }

        setMetrics((prev) => {
          const entry = {
            timestamp: Date.now(),
            latency: null,
            throughput: null,
            ok: false,
          };
          const history = [...prev.history, entry].slice(-MAX_HISTORY);
          return {
            latency: null,
            avgLatency: computeAvgLatency(history),
            throughput: null,
            isOnline: false,
            history,
            failureCount: prev.failureCount + 1,
          };
        });
      } finally {
        inFlight = false;
        activeController = null;
      }
    }

    measure();
    const intervalId = setInterval(measure, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(intervalId);
      activeController?.abort();
    };
  }, []);

  const resetHistory = useCallback(() => {
    setMetrics(INITIAL_STATE);
  }, []);

  return { ...metrics, resetHistory };
}
