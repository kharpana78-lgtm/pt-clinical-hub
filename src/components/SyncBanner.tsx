import { useEffect, useState } from 'react'
import { useLang } from '../i18n/LanguageProvider'
import { formatWhen } from '../lib/when'
import { ensureSyncCode, readStatus, readSyncCode, setSyncCode, syncNow, type SyncStatus } from '../lib/sync'
import { CloudIcon, InfoIcon, PrimaryButton, SecondaryButton, cx } from './ui'

export function SyncBanner() {
  const { t, lang } = useLang()
  const [status, setStatus] = useState<SyncStatus | null>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [code, setCode] = useState('')
  const [draft, setDraft] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const initial = await readStatus()
      // Cloud save is the promise, so a device with none of its own gets a code
      // and a first sync without being asked to set anything up.
      if (initial.configured && !initial.hasCode) {
        await ensureSyncCode()
        const synced = await syncNow()
        if (cancelled) return
        setStatus(synced)
        void readSyncCode().then(setCode)
        return
      }
      if (cancelled) return
      setStatus(initial)
      if (initial.hasCode) void readSyncCode().then(setCode)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  if (!status) return null

  const runSync = async () => {
    setBusy(true)
    setStatus(await syncNow())
    setBusy(false)
  }

  const label = () => {
    if (status.state === 'error') return t('syncError')
    if (status.state === 'syncing' || busy) return t('syncing')
    if (status.lastSync) return `${t('lastSync')}: ${formatWhen(status.lastSync, lang)}`
    return status.hasCode ? t('syncReady') : t('syncOffTitle')
  }

  return (
    <div className="shrink-0 border-b border-line bg-panel px-3 py-1.5 text-[11px] sm:px-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className={cx('grid h-4 w-4 shrink-0 place-items-center', status.configured ? 'text-accent' : 'text-muted')}>
          {status.configured ? <CloudIcon className="h-3.5 w-3.5" /> : <InfoIcon className="h-3.5 w-3.5" />}
        </span>
        <span className="font-semibold text-inksoft">{status.configured ? label() : t('localOnlyTitle')}</span>
        {status.state === 'error' && status.message ? (
          <span className="text-bad">{status.message === 'network' ? t('syncOffline') : status.message}</span>
        ) : null}
        <div className="ms-auto flex items-center gap-1.5">
          {status.configured && status.hasCode ? (
            <SecondaryButton className="!min-h-[44px] text-[11px]" disabled={busy} onClick={runSync}>
              {busy ? t('syncing') : t('syncNow')}
            </SecondaryButton>
          ) : null}
          <button type="button" onClick={() => setOpen((v) => !v)} className="min-h-[44px] px-2 text-[11px] font-semibold text-accent">
            {status.hasCode ? t('syncCodeTitle') : t('syncSetup')}
          </button>
        </div>
      </div>

      {open ? (
        <div className="mt-2 space-y-2 border-t border-line pt-2">
          <p className="max-w-[70ch] text-muted">{t('syncCodeBody')}</p>
          {code ? (
            <div className="flex flex-wrap items-center gap-2">
              <code className="rounded-lg border border-line bg-surface px-2 py-1 font-mono text-[12px] tracking-wider text-ink">{code}</code>
              <SecondaryButton
                className="!min-h-[44px] text-[11px]"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(code)
                    setCopied(true)
                  } catch {
                    setCopied(false)
                  }
                }}
              >
                {copied ? t('syncCodeCopied') : t('syncCodeCopy')}
              </SecondaryButton>
            </div>
          ) : (
            <PrimaryButton
              className="!min-h-[44px] text-[11px]"
              onClick={async () => {
                setCode(await ensureSyncCode())
                setStatus(await readStatus())
              }}
            >
              {t('syncCreateCode')}
            </PrimaryButton>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <input
              className="min-w-[240px] flex-1 rounded-lg border border-line bg-surface px-2 py-1 font-mono text-[12px] text-ink"
              placeholder={t('syncCodePaste')}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
            />
            <SecondaryButton
              className="!min-h-[44px] text-[11px]"
              disabled={!draft.trim()}
              onClick={async () => {
                setCode(await setSyncCode(draft))
                setDraft('')
                setStatus(await readStatus())
              }}
            >
              {t('syncCodeSave')}
            </SecondaryButton>
          </div>
        </div>
      ) : null}
    </div>
  )
}
