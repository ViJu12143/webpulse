const DEGRADING_DURATION_MS = 30_000;

const PROFILES = {
  good: () => ({ delayMs: 0, failureRate: 0 }),
  moderate: () => ({ delayMs: 300, failureRate: 0 }),
  poor: () => ({ delayMs: 1200, failureRate: 0.3 }),
  offline: () => ({ delayMs: 0, failureRate: 1 }),
  degrading: (startedAt) => {
    const elapsed = Math.max(0, Date.now() - startedAt);
    const progress = Math.min(elapsed / DEGRADING_DURATION_MS, 1);
    return {
      delayMs: progress * 1500,
      failureRate: progress * 0.4,
    };
  },
};

let currentProfile = 'good';
let profileStartedAt = Date.now();

/**
 * Sets the active network simulation profile.
 * @param {'good' | 'moderate' | 'poor' | 'offline' | 'degrading'} name
 */
export function setProfile(name) {
  const normalized = String(name).toLowerCase();
  if (!Object.hasOwn(PROFILES, normalized)) {
    throw new Error(`Unknown network profile: ${name}`);
  }
  currentProfile = normalized;
  profileStartedAt = Date.now();
}

function delay(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
      return;
    }

    const timerId = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    function onAbort() {
      clearTimeout(timerId);
      reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
    }

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Wrapper around fetch that simulates configured network conditions.
 * @param {RequestInfo | URL} url
 * @param {RequestInit} [options]
 * @returns {Promise<Response>}
 */
export async function netFetch(url, options) {
  const profileName = currentProfile;
  const getConditions = PROFILES[profileName] ?? PROFILES.good;
  const { delayMs, failureRate } = getConditions(profileStartedAt);

  if (profileName === 'offline') {
    throw new Error('Network error: offline profile');
  }

  if (delayMs > 0) {
    await delay(delayMs, options?.signal);
  }

  if (failureRate > 0 && Math.random() < failureRate) {
    throw new Error(`Simulated network failure (${profileName} profile)`);
  }

  return fetch(url, options);
}
