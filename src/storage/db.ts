import type { Attempt, Script } from '../types';

/**
 * IndexedDB 저장소 (localStorage는 5MB 정도라 녹음 파일을 담기에 부족하다).
 * - attempts: 연습 기록 (지표·점수·문제 단어)
 * - recordings: 녹음 파일, 최근 MAX_RECORDINGS개만 보관
 * - scripts: 사용자가 붙여넣어 저장한 스크립트
 */
const DB_NAME = 'speech-coach';
const DB_VERSION = 1;
export const MAX_RECORDINGS = 10;

export interface Recording {
  attemptId: string;
  blob: Blob;
  mimeType: string;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('attempts')) {
        db.createObjectStore('attempts', { keyPath: 'id' }).createIndex('date', 'date');
      }
      if (!db.objectStoreNames.contains('recordings')) db.createObjectStore('recordings', { keyPath: 'attemptId' });
      if (!db.objectStoreNames.contains('scripts')) db.createObjectStore('scripts', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

/** 테스트용: 연결을 닫고 다시 열게 한다 */
export async function _resetForTests(): Promise<void> {
  if (dbPromise) (await dbPromise).close();
  dbPromise = null;
}

function wrap<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/** 기록을 저장하고, 녹음이 있으면 함께 저장한 뒤 오래된 녹음을 정리한다. */
export async function saveAttempt(attempt: Attempt, recording?: { blob: Blob; mimeType: string }): Promise<void> {
  const db = await open();
  const tx = db.transaction(['attempts', 'recordings'], 'readwrite');
  tx.objectStore('attempts').put(attempt);
  if (recording) tx.objectStore('recordings').put({ attemptId: attempt.id, ...recording } satisfies Recording);
  await done(tx);
  await pruneRecordings();
}

async function pruneRecordings(): Promise<void> {
  const attempts = await listAttempts(); // 최신순
  const db = await open();
  const keys = (await wrap(db.transaction('recordings').objectStore('recordings').getAllKeys())) as string[];
  const keep = new Set(attempts.filter((a) => keys.includes(a.id)).slice(0, MAX_RECORDINGS).map((a) => a.id));
  const drop = keys.filter((k) => !keep.has(k));
  if (drop.length === 0) return;
  const tx = db.transaction(['recordings', 'attempts'], 'readwrite');
  for (const k of drop) {
    tx.objectStore('recordings').delete(k);
    const a = attempts.find((x) => x.id === k);
    if (a) tx.objectStore('attempts').put({ ...a, hasRecording: false });
  }
  await done(tx);
}

/** 최신순 */
export async function listAttempts(): Promise<Attempt[]> {
  const db = await open();
  const all = (await wrap(db.transaction('attempts').objectStore('attempts').getAll())) as Attempt[];
  return all.sort((a, b) => b.date.localeCompare(a.date));
}

export async function getRecording(attemptId: string): Promise<Recording | undefined> {
  const db = await open();
  return (await wrap(db.transaction('recordings').objectStore('recordings').get(attemptId))) as Recording | undefined;
}

export async function deleteAttempt(id: string): Promise<void> {
  const db = await open();
  const tx = db.transaction(['attempts', 'recordings'], 'readwrite');
  tx.objectStore('attempts').delete(id);
  tx.objectStore('recordings').delete(id);
  await done(tx);
}

export async function saveScript(script: Script): Promise<void> {
  const db = await open();
  const tx = db.transaction('scripts', 'readwrite');
  tx.objectStore('scripts').put(script);
  await done(tx);
}

/** 최신순 */
export async function listScripts(): Promise<Script[]> {
  const db = await open();
  const all = (await wrap(db.transaction('scripts').objectStore('scripts').getAll())) as Script[];
  return all.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
}

export async function deleteScript(id: string): Promise<void> {
  const db = await open();
  const tx = db.transaction('scripts', 'readwrite');
  tx.objectStore('scripts').delete(id);
  await done(tx);
}

/** 브라우저가 저장 공간을 임의로 비우지 않도록 요청한다 (거절돼도 앱은 동작) */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
