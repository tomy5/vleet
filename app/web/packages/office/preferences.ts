// 表示設定専用。文書や退避データの書き込みエラーは利用者に通知するため、ここでは扱わない。
export function safeStorage(): Storage | null {
  try { return globalThis.localStorage ?? null; }
  catch { return null; }
}

export function getPreference(key: string, storage: Pick<Storage, "getItem"> | null = safeStorage()): string | null {
  try { return storage?.getItem(key) ?? null; }
  catch { return null; }
}

export function setPreference(key: string, value: string, storage: Pick<Storage, "setItem"> | null = safeStorage()): void {
  try { storage?.setItem(key, value); }
  catch { /* 容量不足でも現在の画面には反映する */ }
}
