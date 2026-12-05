const DB_NAME = 'webpulse-offline-db';
const DB_VERSION = 1;
const TASKS_STORE = 'tasks';
const OUTBOX_STORE = 'outbox';

let dbPromise = null;

function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function openDatabase() {
  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(TASKS_STORE)) {
        db.createObjectStore(TASKS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(OUTBOX_STORE)) {
        db.createObjectStore(OUTBOX_STORE, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Failed to open IndexedDB'));
    };
  });

  return dbPromise;
}

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

function transactionDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

/**
 * Adds a task immediately to IndexedDB and enqueues a create operation in the outbox.
 */
export async function addTask(taskOrTitle) {
  const db = await openDatabase();
  const now = Date.now();
  const base = typeof taskOrTitle === 'string' ? { title: taskOrTitle } : taskOrTitle;
  const task = {
    ...base,
    id: base.id ?? generateId(),
    title: String(base.title ?? '').trim(),
    createdAt: base.createdAt ?? now,
    updatedAt: now,
  };

  const operation = {
    id: generateId(),
    type: 'create',
    task,
    timestamp: now,
  };

  const tx = db.transaction([TASKS_STORE, OUTBOX_STORE], 'readwrite');
  tx.objectStore(TASKS_STORE).put(task);
  tx.objectStore(OUTBOX_STORE).put(operation);
  await transactionDone(tx);

  return task;
}

/**
 * Updates an existing task in IndexedDB and enqueues an update operation in the outbox.
 */
export async function updateTask(idOrTask, updates = {}) {
  const db = await openDatabase();
  const now = Date.now();
  const id = typeof idOrTask === 'string' ? idOrTask : idOrTask.id;
  const patch = typeof idOrTask === 'string' ? updates : idOrTask;

  const tx = db.transaction([TASKS_STORE, OUTBOX_STORE], 'readwrite');
  const tasksStore = tx.objectStore(TASKS_STORE);
  const existing = await requestToPromise(tasksStore.get(id));

  const task = {
    ...(existing ?? { id, createdAt: now }),
    ...patch,
    id,
    updatedAt: now,
  };

  const operation = {
    id: generateId(),
    type: 'update',
    task,
    timestamp: now,
  };

  tasksStore.put(task);
  tx.objectStore(OUTBOX_STORE).put(operation);
  await transactionDone(tx);

  return task;
}

/**
 * Deletes a task from IndexedDB and enqueues a delete operation in the outbox.
 */
export async function deleteTask(id) {
  const db = await openDatabase();
  const now = Date.now();

  const operation = {
    id: generateId(),
    type: 'delete',
    task: { id },
    timestamp: now,
  };

  const tx = db.transaction([TASKS_STORE, OUTBOX_STORE], 'readwrite');
  tx.objectStore(TASKS_STORE).delete(id);
  tx.objectStore(OUTBOX_STORE).put(operation);
  await transactionDone(tx);
}

/**
 * Returns all tasks stored in IndexedDB sorted by creation time.
 */
export async function getTasks() {
  const db = await openDatabase();
  const tx = db.transaction(TASKS_STORE, 'readonly');
  const items = await requestToPromise(tx.objectStore(TASKS_STORE).getAll());
  await transactionDone(tx);
  return items.sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
}

/**
 * Returns all pending outbox operations ordered by timestamp.
 */
export async function getOutbox() {
  const db = await openDatabase();
  const tx = db.transaction(OUTBOX_STORE, 'readonly');
  const items = await requestToPromise(tx.objectStore(OUTBOX_STORE).getAll());
  await transactionDone(tx);
  return items.sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0));
}

/**
 * Removes synced operations from the outbox by id.
 */
export async function removeOutboxOperations(operationIds) {
  if (!Array.isArray(operationIds) || operationIds.length === 0) {
    return;
  }
  const db = await openDatabase();
  const tx = db.transaction(OUTBOX_STORE, 'readwrite');
  const outboxStore = tx.objectStore(OUTBOX_STORE);
  for (const id of operationIds) {
    outboxStore.delete(id);
  }
  await transactionDone(tx);
}

/**
 * Returns the number of pending operations in the outbox.
 */
export async function getPendingCount() {
  const db = await openDatabase();
  const tx = db.transaction(OUTBOX_STORE, 'readonly');
  const count = await requestToPromise(tx.objectStore(OUTBOX_STORE).count());
  await transactionDone(tx);
  return count;
}

/**
 * Deletes tasks whose title starts with prefix and clears the outbox store.
 */
export async function clearTasksByPrefixAndOutbox(prefix = 'Comp (') {
  const db = await openDatabase();
  const tx = db.transaction([TASKS_STORE, OUTBOX_STORE], 'readwrite');
  const tasksStore = tx.objectStore(TASKS_STORE);
  const allTasks = await requestToPromise(tasksStore.getAll());

  for (const task of allTasks) {
    if (typeof task.title === 'string' && task.title.startsWith(prefix)) {
      tasksStore.delete(task.id);
    }
  }

  tx.objectStore(OUTBOX_STORE).clear();
  await transactionDone(tx);
}
