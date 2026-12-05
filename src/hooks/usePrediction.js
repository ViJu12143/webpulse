import { useMemo } from 'react';
import { predict } from '../services/predictionEngine.js';

/**
 * Runs network degradation prediction whenever a new reading is recorded in history.
 * @param {Array<{ timestamp: number, latency: number | null, throughput: number | null, ok: boolean }>} history
 */
export function usePrediction(history) {
  return useMemo(() => predict(history), [history]);
}
