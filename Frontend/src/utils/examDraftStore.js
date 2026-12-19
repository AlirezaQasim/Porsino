/**
 * Asynchronous IndexedDB draft store for active exam attempts.
 * Keeps auth cookies tiny (HttpOnly porsino_auth only) and avoids cookie 4KB limits
 * and main-thread blocking from synchronous localStorage writes.
 */

const DB_NAME = 'porsino_exam_drafts_v1';
const STORE_NAME = 'attempts';
const DB_VERSION = 1;

const memoryFallback = new Map();

function hasIndexedDB() {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openDraftDb() {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'attemptId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function normalizeDraft(attemptId, raw) {
  return {
    attemptId: Number(attemptId),
    answers: raw?.answers && typeof raw.answers === 'object' ? raw.answers : {},
    dirtyQuestionIds: Array.isArray(raw?.dirtyQuestionIds) ? raw.dirtyQuestionIds : [],
    pendingBlurEvents: Array.isArray(raw?.pendingBlurEvents) ? raw.pendingBlurEvents : [],
    updatedAt: raw?.updatedAt || new Date().toISOString(),
  };
}

export async function loadExamDraft(attemptId) {
  const key = Number(attemptId);
  if (!hasIndexedDB()) {
    return normalizeDraft(key, memoryFallback.get(key));
  }

  try {
    const db = await openDraftDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve(normalizeDraft(key, req.result));
      req.onerror = () => resolve(normalizeDraft(key, memoryFallback.get(key)));
    });
  } catch {
    return normalizeDraft(key, memoryFallback.get(key));
  }
}

export async function saveExamDraft(attemptId, draft) {
  const record = normalizeDraft(attemptId, {
    ...draft,
    updatedAt: new Date().toISOString(),
  });
  memoryFallback.set(record.attemptId, record);

  if (!hasIndexedDB()) return;

  try {
    const db = await openDraftDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Keep memoryFallback intact if browser blocks IndexedDB
  }
}

export async function clearExamDraft(attemptId) {
  const key = Number(attemptId);
  memoryFallback.delete(key);

  if (!hasIndexedDB()) return;

  try {
    const db = await openDraftDb();
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore deletion errors cleanly
  }
}

/**
 * Random jitter (0..maxMs) spreads out reconnect bursts (e.g., 100 students switching to mobile backup).
 */
export function computeReconnectJitterMs(maxMs = 4000, rand = Math.random) {
  return Math.floor(rand() * maxMs);
}

/**
 * Exponential backoff with +/-20% jitter, capped at 30 seconds.
 */
export function computeBackoffMs(attemptCount, baseMs = 2000, capMs = 30000, rand = Math.random) {
  const exp = Math.min(capMs, baseMs * Math.pow(2, Math.max(0, attemptCount - 1)));
  const jitterFactor = 0.8 + rand() * 0.4;
  return Math.floor(Math.min(capMs, exp * jitterFactor));
}
