#!/usr/bin/env node
/**
 * Screenshot harness: drives headless Chrome over CDP so we can click through
 * states (open a case step, answer a quiz) before capturing.
 *
 * Usage: node scripts/shot.mjs shots.json
 */
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const PORT = 9333
const OUT = '/downloads/shots'
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const config = JSON.parse(readFileSync(process.argv[2], 'utf8'))
mkdirSync(OUT, { recursive: true })

const chrome = spawn(
  'google-chrome',
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--hide-scrollbars',
    '--disable-dev-shm-usage',
    '--force-device-scale-factor=1',
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=/tmp/hub-chrome-profile',
    'about:blank',
  ],
  { stdio: 'ignore' },
)

async function waitForChrome() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${PORT}/json/version`)
      if (response.ok) return
    } catch {
      /* retry */
    }
    await sleep(250)
  }
  throw new Error('Chrome did not start')
}

class Session {
  constructor(ws) {
    this.ws = ws
    this.counter = 0
    this.pending = new Map()
    this.logs = []
    ws.onmessage = (event) => {
      const message = JSON.parse(event.data)
      if (message.id && this.pending.has(message.id)) {
        const { resolve, reject } = this.pending.get(message.id)
        this.pending.delete(message.id)
        if (message.error) reject(new Error(JSON.stringify(message.error)))
        else resolve(message.result)
      }
      if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
        this.logs.push(message.params.entry.text)
      }
      if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
        this.logs.push((message.params.args ?? []).map((arg) => arg.value ?? arg.description ?? '').join(' ').slice(0, 400))
      }
      if (message.method === 'Runtime.exceptionThrown') {
        this.logs.push(message.params.exceptionDetails.text ?? 'exception')
      }
    }
  }
  send(method, params = {}) {
    const id = (this.counter += 1)
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }
}

async function capture(shot) {
  const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new`, { method: 'PUT' })).json()
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve) => {
    ws.onopen = resolve
  })
  const session = new Session(ws)
  await session.send('Page.enable')
  await session.send('Runtime.enable')
  await session.send('Log.enable')
  await session.send('Emulation.setDeviceMetricsOverride', {
    width: shot.width,
    height: shot.height,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await session.send('Page.navigate', { url: shot.url })
  await sleep(shot.wait ?? 1800)
  for (const action of shot.actions ?? []) {
    await session.send('Runtime.evaluate', { expression: action, awaitPromise: true })
    await sleep(shot.stepWait ?? 450)
  }
  const metrics = await session.send('Runtime.evaluate', {
    expression: 'JSON.stringify({w: innerWidth, h: innerHeight, docW: document.documentElement.scrollWidth, docH: document.documentElement.scrollHeight, title: document.title, sections: document.querySelectorAll("section").length})',
    returnByValue: true,
  })
  const { data } = await session.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(`${OUT}/${shot.name}.png`, Buffer.from(data, 'base64'))
  console.log(`${shot.name}: ${metrics.result.value}${session.logs.length ? ` ERRORS: ${session.logs.join(' | ')}` : ''}`)
  await fetch(`http://127.0.0.1:${PORT}/json/close/${target.id}`)
  ws.close()
}

await waitForChrome()
for (const shot of config.shots) await capture(shot)
chrome.kill('SIGKILL')
