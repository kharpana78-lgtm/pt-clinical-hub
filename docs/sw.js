/*
 * Offline shell for PT Clinical Hub, versioned per build.
 *
 * The registration passes the build id in the query string (sw.js?v=<build>),
 * so every deploy is a different worker: it installs beside the old one, takes
 * over immediately (skipWaiting plus clients.claim), and its cache name carries
 * the same build id, so activating it drops every cache from earlier builds.
 *
 * Navigation is network-first and the network request is made with
 * cache: 'no-store'. GitHub Pages lets a browser hold index.html for ten
 * minutes, and a network-first fetch would otherwise be answered from that HTTP
 * cache, which is how a deploy used to stay invisible. Bypassing it means the
 * newest document is what loads whenever the device is online; the cached copy
 * is only for the offline case the cache exists for.
 *
 * Icons and the manifest use stale-while-revalidate. Everything else - the
 * hashed build assets, Supabase, PubMed, Europe PMC, PEDro - goes straight to
 * the network and is never cached.
 */
const VERSION = new URL(self.location.href).searchParams.get('v') || 'dev'
const CACHE = `hub-shell-${VERSION}`
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png']
const SHELL_PATHS = ['manifest.webmanifest', 'icon-192.png', 'icon-512.png']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        // cache: 'reload' keeps the HTTP cache from filling the shell with an
        // index.html from before this deploy.
        Promise.all(SHELL.map((path) => cache.add(new Request(path, { cache: 'reload' })).catch(() => undefined))),
      )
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

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting()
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
          const response = await fetch(request.url, { cache: 'no-store', credentials: 'same-origin' })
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
