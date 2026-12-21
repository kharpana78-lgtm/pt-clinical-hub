/*
 * Offline shell for PT Clinical Hub.
 * Strategy: keep one copy of the app document and refresh it in the background
 * (stale-while-revalidate), so a 1.6 MB single file is served from cache on the
 * next open instead of being downloaded again. Everything else - Supabase,
 * PubMed, Europe PMC, PEDro - goes straight to the network and is never cached.
 */
const CACHE = 'hub-shell-v1'
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).catch(() => undefined).then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (request.mode === 'navigate') {
    event.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const cached = await cache.match('./index.html')
        const network = fetch(request)
          .then((response) => {
            if (response.ok) cache.put('./index.html', response.clone())
            return response
          })
          .catch(() => cached)
        return cached || network
      }),
    )
    return
  }
  if (SHELL.some((path) => url.pathname.endsWith(path.replace('./', '')))) {
    event.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const cached = await cache.match(request)
        const network = fetch(request)
          .then((response) => {
            if (response.ok) cache.put(request, response.clone())
            return response
          })
          .catch(() => cached)
        return cached || network
      }),
    )
  }
})
