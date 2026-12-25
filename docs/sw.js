/*
 * Offline shell for PT Clinical Hub.
 *
 * Navigation is network-first: when the device is online the newest document is
 * always what loads, so a deploy is picked up on the next open. The cached copy
 * is only used when the network fails, which is the offline case the cache
 * exists for. Icons and the manifest use stale-while-revalidate, where a stale
 * copy cannot hide a change to the app itself.
 *
 * Everything else - Supabase, PubMed, Europe PMC, PEDro - goes straight to the
 * network and is never cached.
 */
const CACHE = 'hub-shell-v2'
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png']
const SHELL_PATHS = ['manifest.webmanifest', 'icon-192.png', 'icon-512.png']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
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
      (async () => {
        const cache = await caches.open(CACHE)
        try {
          const response = await fetch(request)
          if (response.ok) await cache.put('./index.html', response.clone())
          return response
        } catch {
          const cached = (await cache.match('./index.html')) || (await cache.match('./'))
          if (cached) return cached
          return new Response('Offline and no saved copy yet. Open the app once while online.', {
            status: 503,
            headers: { 'content-type': 'text/plain; charset=utf-8' },
          })
        }
      })(),
    )
    return
  }

  if (SHELL_PATHS.some((path) => url.pathname.endsWith(path))) {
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
