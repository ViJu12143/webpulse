import { ACTIONS, decide } from './decisionEngine.js';
import { netFetch } from './netFetch.js';

const CRITICAL_CACHE_NAME = 'webpulse-critical-v1';
const DEFAULT_CRITICAL_URLS = ['/ping.txt'];

let adaptiveMode = true;
let predictionState = 'stable';
let activeActions = [];

const queue = [];
const inFlightPreloads = new Set();
const listeners = new Set();

const counters = {
  requestsSent: 0,
  requestsQueued: 0,
  servedFromCache: 0,
  requestsFailed: 0,
  bytesTransferred: 0,
};

let snapshot = buildSnapshot();

function buildSnapshot() {
  return {
    adaptiveMode,
    predictionState,
    activeActions,
    queueLength: queue.length,
    counters: { ...counters },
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

async function openCriticalCache() {
  if (typeof caches === 'undefined') {
    return null;
  }
  return caches.open(CRITICAL_CACHE_NAME);
}

async function readFromCache(url) {
  const cache = await openCriticalCache();
  if (!cache) {
    return null;
  }
  const match = await cache.match(url);
  if (!match) {
    return null;
  }
  counters.servedFromCache += 1;
  emit();
  return match;
}

async function writeToCache(url, response) {
  if (!response.ok) {
    return;
  }
  const cache = await openCriticalCache();
  if (cache) {
    await cache.put(url, response.clone());
  }
}

async function executeFetch(url, { fetchOptions = {}, cacheOnSuccess = false } = {}) {
  counters.requestsSent += 1;
  emit();

  try {
    const response = await netFetch(url, fetchOptions);
    const sizeClone = response.clone();

    if (cacheOnSuccess) {
      await writeToCache(url, response);
    }

    const buffer = await sizeClone.arrayBuffer();
    counters.bytesTransferred += buffer.byteLength;
    emit();

    return response;
  } catch (error) {
    counters.requestsFailed += 1;
    emit();
    throw error;
  }
}

async function preloadCritical(urls = DEFAULT_CRITICAL_URLS) {
  const cache = await openCriticalCache();

  for (const url of urls) {
    if (inFlightPreloads.has(url)) {
      continue;
    }

    if (cache) {
      const existing = await cache.match(url);
      if (existing) {
        continue;
      }
    }

    inFlightPreloads.add(url);
    executeFetch(url, { cacheOnSuccess: true })
      .catch(() => {
        // Ignore preload failures during degraded connectivity.
      })
      .finally(() => {
        inFlightPreloads.delete(url);
      });
  }
}

function flushQueue() {
  if (queue.length === 0) {
    return;
  }

  const pending = queue.splice(0, queue.length);
  emit();

  for (const item of pending) {
    executeFetch(item.url, { fetchOptions: item.fetchOptions }).then(
      item.resolve,
      item.reject,
    );
  }
}

function applyPolicy() {
  activeActions = adaptiveMode ? decide(predictionState) : [];
  emit();

  if (!adaptiveMode || !activeActions.includes(ACTIONS.QUEUE_LOW_PRIORITY)) {
    flushQueue();
  }

  if (adaptiveMode && activeActions.includes(ACTIONS.PRELOAD_CRITICAL)) {
    preloadCritical();
  }
}

export function setAdaptiveMode(enabled) {
  adaptiveMode = Boolean(enabled);
  applyPolicy();
}

export function updatePredictionState(nextState) {
  predictionState = nextState;
  applyPolicy();
}

export function resetCounters() {
  counters.requestsSent = 0;
  counters.requestsQueued = 0;
  counters.servedFromCache = 0;
  counters.requestsFailed = 0;
  counters.bytesTransferred = 0;
  emit();
}

export async function clearCriticalCache() {
  if (typeof caches !== 'undefined') {
    await caches.delete(CRITICAL_CACHE_NAME);
  }
}

/**
 * Dispatches a network request through netFetch according to adaptive policies.
 * @param {string} url
 * @param {{ priority?: 'low' | 'normal' | 'critical' } & RequestInit} [options]
 * @returns {Promise<Response>}
 */
export async function request(url, options = {}) {
  const { priority = 'normal', ...fetchOptions } = options;

  if (!adaptiveMode) {
    return executeFetch(url, { fetchOptions, cacheOnSuccess: false });
  }

  const isDegraded = activeActions.includes(ACTIONS.OFFLINE_READY_MODE);
  if (priority === 'critical' && isDegraded) {
    const cached = await readFromCache(url);
    if (cached) {
      return cached;
    }
  }

  if (priority === 'low' && activeActions.includes(ACTIONS.QUEUE_LOW_PRIORITY)) {
    return new Promise((resolve, reject) => {
      queue.push({ url, fetchOptions, resolve, reject });
      counters.requestsQueued += 1;
      emit();
    });
  }

  const shouldCache =
    priority === 'critical' && activeActions.includes(ACTIONS.PRELOAD_CRITICAL);
  return executeFetch(url, { fetchOptions, cacheOnSuccess: shouldCache });
}
