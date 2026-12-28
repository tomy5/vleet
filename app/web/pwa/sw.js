const cachePrefix = 'vleet:' + scope + ':'
const CACHE = cachePrefix + __VERSION__
const index = new URL('index.html',scope).href

// Let the current version finish naturally, including any late PDF/Word loads.
self.addEventListener('install',event => {
  event.waitUntil(precache())
})
self.addEventListener('activate',event => {
  event.waitUntil((async () => {
    const old = previousCaches(await caches.keys())
    await Promise.all(old.map(key => caches.delete(key)))
    await self.clients.claim()
  })())
})
self.addEventListener('fetch',event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  url.search = ''
  const key = url.href === scope ? index : url.href
  if (!assets.has(key)) return
  event.respondWith(caches.match(key,{cacheName:CACHE,ignoreVary:true})
    .catch(() => undefined).then(hit => hit || fetch(request)))
})
