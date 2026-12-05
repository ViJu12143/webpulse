const WINDOW_SIZE = 8;
const ACCEPTABLE_LATENCY_MS = 800;

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function mean(values) {
  if (values.length === 0) {
    return 0;
  }
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/**
 * Computes linear regression slope (ms per reading) over valid latency points.
 */
function computeLatencySlope(readings) {
  const points = [];
  for (let i = 0; i < readings.length; i += 1) {
    const entry = readings[i];
    if (entry.ok && typeof entry.latency === 'number') {
      points.push({ x: i, y: entry.latency });
    }
  }

  if (points.length < 2) {
    return 0;
  }

  const meanX = mean(points.map((p) => p.x));
  const meanY = mean(points.map((p) => p.y));

  let numerator = 0;
  let denominator = 0;
  for (const point of points) {
    const dx = point.x - meanX;
    numerator += dx * (point.y - meanY);
    denominator += dx * dx;
  }

  return denominator === 0 ? 0 : numerator / denominator;
}

/**
 * Computes relative throughput drop from the earlier half to the later half of the window.
 */
function computeThroughputDrop(readings) {
  const validThroughputs = readings
    .filter((entry) => entry.ok && typeof entry.throughput === 'number')
    .map((entry) => entry.throughput);

  if (validThroughputs.length < 2) {
    return 0;
  }

  const midpoint = Math.floor(validThroughputs.length / 2);
  const earlierAvg = mean(validThroughputs.slice(0, midpoint));
  const laterAvg = mean(validThroughputs.slice(midpoint));

  if (earlierAvg <= 0) {
    return 0;
  }

  return clamp((earlierAvg - laterAvg) / earlierAvg, 0, 1);
}

function getLatestValidLatency(readings) {
  for (let i = readings.length - 1; i >= 0; i -= 1) {
    const entry = readings[i];
    if (entry.ok && typeof entry.latency === 'number') {
      return entry.latency;
    }
  }
  return null;
}

/**
 * Predicts network health from recent monitor readings.
 * @param {Array<{ timestamp: number, latency: number | null, throughput: number | null, ok: boolean }>} history
 * @returns {{ state: 'stable' | 'warning' | 'degraded', probability: number, reasons: string[] }}
 */
export function predict(history) {
  const recent = Array.isArray(history) ? history.slice(-WINDOW_SIZE) : [];
  if (recent.length === 0) {
    return { state: 'stable', probability: 0, reasons: [] };
  }

  const latencySlope = computeLatencySlope(recent);
  const throughputDrop = computeThroughputDrop(recent);
  const failures = recent.filter((entry) => !entry.ok).length;
  const failureRate = failures / recent.length;

  const slopeScore = clamp((latencySlope - 15) / 65, 0, 1);
  const dropScore = clamp((throughputDrop - 0.15) / 0.45, 0, 1);
  const failureScore = clamp(failureRate / 0.4, 0, 1);

  const combinedScore =
    failureRate >= 1
      ? 1
      : 1 - (1 - 0.65 * slopeScore) * (1 - 0.6 * dropScore) * (1 - 0.85 * failureScore);

  const probability = clamp(combinedScore, 0, 1);
  const reasons = [];

  if (slopeScore > 0) {
    reasons.push(`Latency rising (+${latencySlope.toFixed(1)} ms/reading)`);
  }
  if (dropScore > 0) {
    reasons.push(`Throughput dropped ${(throughputDrop * 100).toFixed(0)}%`);
  }
  if (failureRate > 0) {
    reasons.push(`Failure rate ${(failureRate * 100).toFixed(0)}%`);
  }

  const latest = recent[recent.length - 1];
  const currentLatency = latest.ok ? latest.latency : getLatestValidLatency(recent);
  const latencyAcceptable =
    failureRate < 0.5 &&
    currentLatency !== null &&
    currentLatency <= ACCEPTABLE_LATENCY_MS;

  if (probability <= 0.5) {
    return { state: 'stable', probability, reasons };
  }

  if (latencyAcceptable) {
    return { state: 'warning', probability, reasons };
  }

  reasons.push(
    latest.ok && currentLatency !== null
      ? `Current latency unacceptable (${currentLatency.toFixed(0)} ms)`
      : 'Connection failing or offline',
  );

  return { state: 'degraded', probability, reasons };
}
