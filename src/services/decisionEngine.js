export const ACTIONS = {
  PRELOAD_CRITICAL: 'preload critical resources',
  QUEUE_LOW_PRIORITY: 'queue low-priority requests',
  LOW_QUALITY_MEDIA: 'switch media to low quality',
  REDUCE_SYNC_FREQUENCY: 'reduce sync frequency',
  OFFLINE_READY_MODE: 'offline-ready mode',
};

const WARNING_ACTIONS = [
  ACTIONS.PRELOAD_CRITICAL,
  ACTIONS.QUEUE_LOW_PRIORITY,
  ACTIONS.LOW_QUALITY_MEDIA,
  ACTIONS.REDUCE_SYNC_FREQUENCY,
];

const STATE_ACTIONS = {
  stable: [],
  warning: WARNING_ACTIONS,
  degraded: [...WARNING_ACTIONS, ACTIONS.OFFLINE_READY_MODE],
};

/**
 * Maps a prediction state to the list of adaptive actions to take.
 * @param {'stable' | 'warning' | 'degraded'} predictionState
 * @returns {string[]}
 */
export function decide(predictionState) {
  return [...(STATE_ACTIONS[predictionState] ?? [])];
}
