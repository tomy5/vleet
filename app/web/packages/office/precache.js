// ビルド時に各アプリの sw.js の冒頭に挿入する。cachePrefix と CACHE はアプリ別の既存形式を維持する。
const scope = self.registration.scope;
const PRECACHE = __PRECACHE__;
const assets = new Set(PRECACHE.map(file => new URL(file, scope).href));

async function precache() {
  const cache = await caches.open(CACHE);
  // 全件をまとめて登録し、欠損時に一部のファイルだけが新版へ切り替わるのを防ぐ。
  await cache.addAll(Array.from(assets, url => new Request(url, { cache: "reload" })));
  return cache;
}

function previousCaches(keys) {
  return keys.filter(name => name.startsWith(cachePrefix) && name !== CACHE);
}
