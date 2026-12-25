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

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`./sw.js?v=${__BUILD_ID__}`, { scope: './' })
      .then((registration) => {
        if (registration.waiting) registration.waiting.postMessage({ type: 'SKIP_WAITING' })
        void registration.update().catch(() => undefined)
      })
      .catch(() => undefined)
  })
}
