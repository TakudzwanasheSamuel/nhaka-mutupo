/**
 * Keeps the last downloaded content in IndexedDB. localStorage is too small
 * once reviewers upload photos. Every failure means "nothing saved", so the
 * game falls back to the built-in copy.
 */

import type { Snapshot } from './content-sync';

const DB_NAME = 'nhaka-content';
const STORE = 'snapshots';
/** Change this if the shape of Snapshot changes, so old copies are ignored. */
const KEY = 'published-v1';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Storage is blocked.'));
  });
}

function isSnapshot(value: unknown): value is Snapshot {
  const s = value as Snapshot | undefined;
  return (
    !!s &&
    typeof s.version === 'number' &&
    typeof s.showPending === 'boolean' &&
    typeof s.savedAt === 'number' &&
    Array.isArray(s.live?.entries) &&
    Array.isArray(s.live?.pictures) &&
    Array.isArray(s.live?.sources)
  );
}

export async function loadSnapshot(): Promise<Snapshot | null> {
  try {
    const db = await openDb();
    try {
      const value = await new Promise<unknown>((resolve, reject) => {
        const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(KEY);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      return isSnapshot(value) ? value : null;
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

export async function saveSnapshot(snapshot: Snapshot): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(snapshot, KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
