import { useEffect, useState } from 'react'
import { useLang } from '../i18n/LanguageProvider'
import { readStatus, pushAll, type SyncStatus } from '../lib/sync'
import { SUPABASE_SETUP } from '../lib/supabase'
import { Badge, CloudIcon, InfoIcon, SecondaryButton, cx } from './ui'

export function SyncBanner() {
  const { t } = useLang()
  const [status, setStatus] = useState<SyncStatus | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void readStatus().then(setStatus)
  }, [])

  if (!status) return null

  const lastSync = status.lastSync ? new Date(status.lastSync).toLocaleString() : t('never')

  return (
    <div className={cx('shrink-0 border-b px-3 py-1.5 text-[11px] sm:px-4', status.configured ? 'border-ok/30 bg-oksoft' : 'border-line bg-panel')}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={cx('grid h-4 w-4 shrink-0 place-items-center', status.configured ? 'text-ok' : 'text-muted')}>
          {status.configured ? <CloudIcon className="h-3.5 w-3.5" /> : <InfoIcon className="h-3.5 w-3.5" />}
        </span>
        <span className={cx('font-semibold', status.configured ? 'text-ok' : 'text-inksoft')}>
          {status.configured ? t('cloudOnTitle') : t('localOnlyTitle')}
        </span>
        {status.configured ? (
          <span className="text-muted">
            {t('lastSync')}: {lastSync}
            {status.state === 'error' && status.message ? ` · ${status.message}` : ''}
          </span>
        ) : (
          <span className="hidden text-muted sm:inline">{t('localOnlyBody')}</span>
        )}
        <div className="ms-auto flex items-center gap-1.5">
          {status.configured ? (
            <SecondaryButton
              className="!min-h-0 !py-1 text-[11px]"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                setStatus(await pushAll())
                setBusy(false)
              }}
            >
              {busy ? t('syncing') : t('syncNow')}
            </SecondaryButton>
          ) : (
            <button type="button" onClick={() => setExpanded((current) => !current)} className="text-[11px] font-semibold text-accent">
              {expanded ? t('redFlagsHide') : t('redFlagsShow')}
            </button>
          )}
        </div>
      </div>
      {!status.configured && expanded ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 border-t border-line pt-1.5">
          <Badge tone="neutral">{SUPABASE_SETUP.envUrl}</Badge>
          <Badge tone="neutral">{SUPABASE_SETUP.envKey}</Badge>
          <span className="text-muted">
            {SUPABASE_SETUP.schemaFile} · {t('localOnlyBody')}
          </span>
        </div>
      ) : null}
    </div>
  )
}
