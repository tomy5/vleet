// ファイルの読み方と競合判定はアプリ固有。確定前に失敗したら一時ファイルを破棄する。
export async function writeBrowserFile(
  handle: FileSystemFileHandle, data: Blob | string, beforeCommit?: () => Promise<void>,
) {
  const stream = await handle.createWritable();
  try {
    await stream.write(data);
    if (beforeCommit) await beforeCommit();
    await stream.close();
  } catch (error) {
    try { await stream.abort?.(); } catch { /* 元のエラーを通知する */ }
    throw error;
  }
}

export function openDatabase(name: string, initialize: (db: IDBDatabase) => void) {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => initialize(request.result);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

// 個別のリクエストの成功後にも容量不足などで中断し得るため、確定まで待つ。
export function runTransaction<T>(
  db: IDBDatabase, stores: string | string[], mode: IDBTransactionMode,
  start: (tx: IDBTransaction) => () => T,
) {
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    tx.onabort = () => reject(tx.error ?? new DOMException("Transaction aborted", "AbortError"));
    try {
      const result = start(tx);
      tx.oncomplete = () => {
        try { resolve(result()); } catch (error) { reject(error); }
      };
    } catch (error) {
      tx.abort();
      reject(error);
    }
  });
}

// ひとつのストアを繰り返し利用する場合は接続を共有し、切断後の次回操作で開き直す。
export function singleStore(name: string, store: string, options?: IDBObjectStoreParameters) {
  let connection: Promise<IDBDatabase> | undefined;
  async function open() {
    const db = await openDatabase(name, db => db.createObjectStore(store, options));
    db.onversionchange = () => { db.close(); connection = undefined; };
    db.onclose = () => { connection = undefined; };
    return db;
  }
  return async function transact<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
    const db = await (connection ??= open().catch(error => { connection = undefined; throw error; }));
    return runTransaction(db, store, mode, tx => {
      const request = run(tx.objectStore(store));
      return () => request.result;
    });
  };
}

export async function heldRecoveryLocks(locks: LockManager) {
  return new Set((await locks.query()).held?.map(lock => lock.name));
}

// 入力が続いても最初の変更から maxDelay 以内に退避を開始する。
export function recoveryTimer(flush: () => void, delay: number, maxDelay = delay) {
  let timer: number | undefined;
  let deadline = 0;
  function cancel() {
    window.clearTimeout(timer);
    timer = undefined;
  }
  function schedule() {
    if (timer !== undefined && delay === maxDelay) return;
    const now = Date.now();
    if (timer === undefined) deadline = now + maxDelay;
    cancel();
    timer = window.setTimeout(() => {
      timer = undefined;
      flush();
    }, Math.min(delay, Math.max(0, deadline - now)));
  }
  return { schedule, cancel };
}
