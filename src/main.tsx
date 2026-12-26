import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'

declare const __BUILD_ID__: string

const container = document.getElementById('root')
if (!container) throw new Error('Root element not found')

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

/*
 * Keep the installed app on the newest deploy.
 *
 * The worker is registered under a build-specific URL, so a new deploy is a new
 * worker: it installs, skips waiting, claims the page and deletes the previous
 * build's cache. A page that was already controlled by an older worker reloads
 * once when the new one takes over, which is the only moment the person sees
 * anything happen. First visits never reload, because nothing was controlling
 * the page when it loaded.
 */
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  const hadController = Boolean(navigator.serviceWorker.controller)
  let reloading = false

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return
    reloading = true
    window.location.reload()
  })

  /*
   * A worker that cached the worker script itself can hold a device on an old
   * build forever: the browser asks for sw.js, the old worker answers from its
   * cache, and the new worker never installs. The page therefore checks the
   * deployed document against the bundle it is actually running, and if they
   * differ it drops the worker and its caches once per session. This is the only
   * path that can free a device the normal update handshake cannot reach.
   */
  const PROBE_KEY = 'hub-build-probe'
  const running = Array.from(document.querySelectorAll('script[src]'))
    .map((el) => (el as HTMLScriptElement).src)
    .find((src) => /assets\/index-[^/]+\.js/.test(src))

  const probe = async () => {
    try {
      const response = await fetch(`./index.html?probe=${Date.now()}`, { cache: 'no-store' })
      if (!response.ok) return
      const html = await response.text()
      const deployed = /assets\/index-[^/]+\.js/.exec(html)?.[0]
      if (!deployed || !running || deployed === running.split('/assets/')[1]?.replace(/^/, 'assets/')) return
      if (sessionStorage.getItem(PROBE_KEY) === deployed) return
      sessionStorage.setItem(PROBE_KEY, deployed)
      const registrations = await navigator.serviceWorker.getRegistrations()
      await Promise.all(registrations.map((registration) => registration.unregister()))
      const keys = await caches.keys()
      await Promise.all(keys.map((key) => caches.delete(key)))
      window.location.reload()
    } catch {
      /* offline, or the probe was blocked: the normal update path still runs */
    }
  }

  window.addEventListener('load', () => {
    void probe()
    navigator.serviceWorker
      .register(`./sw.js?v=${__BUILD_ID__}`, { scope: './', updateViaCache: 'none' })
      .then((registration) => {
        if (registration.waiting) registration.waiting.postMessage({ type: 'SKIP_WAITING' })
        void registration.update().catch(() => undefined)
      })
      .catch(() => undefined)
  })
}
