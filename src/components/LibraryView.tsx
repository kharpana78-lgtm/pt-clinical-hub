import { useEffect, useRef, useState } from 'react'
import { useLang } from '../i18n/LanguageProvider'
import { LockedText } from '../i18n/termLock'
import {
  createFolder,
  deleteFolder,
  deleteNote,
  deleteSaved,
  exportAll,
  importAll,
  listFolders,
  listNotes,
  listSaved,
  onLibraryChange,
  storageKind,
  uid,
  upsertNote,
  type BackendKind,
  type Folder,
  type Note,
  type SavedItem,
} from '../lib/storage'
import { safeUrl, sanitizeText } from '../lib/sanitize'
import { triggerDownload } from '../lib/download'
import {
  Badge,
  Card,
  DownloadIcon,
  FolderIcon,
  NoteIcon,
  PlusIcon,
  SecondaryButton,
  SectionHeading,
  TrashIcon,
  UploadIcon,
  EmptyState,
  cx,
} from './ui'

export function LibraryView() {
  const { t } = useLang()
  const [folders, setFolders] = useState<Folder[]>([])
  const [saved, setSaved] = useState<SavedItem[]>([])
  const [notes, setNotes] = useState<Note[]>([])
  const [activeFolder, setActiveFolder] = useState('all')
  const [activeNote, setActiveNote] = useState('')
  const [draft, setDraft] = useState({ title: '', body: '' })
  const [addingFolder, setAddingFolder] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')
  const [confirmFolder, setConfirmFolder] = useState<string | null>(null)
  const [importMessage, setImportMessage] = useState('')
  const [backend, setBackend] = useState<BackendKind>('indexeddb')
  const fileRef = useRef<HTMLInputElement | null>(null)
  const downloadRef = useRef<HTMLAnchorElement | null>(null)

  const refresh = async () => {
    const [nextFolders, nextSaved, nextNotes] = await Promise.all([listFolders(), listSaved(), listNotes()])
    setFolders(nextFolders)
    setSaved(nextSaved)
    setNotes(nextNotes)
    setBackend(storageKind())
  }

  useEffect(() => {
    void refresh()
    return onLibraryChange(() => {
      void refresh()
    })
  }, [])

  useEffect(() => {
    if (!activeNote) return
    const timer = window.setTimeout(() => {
      void upsertNote({
        id: activeNote,
        title: sanitizeText(draft.title).slice(0, 200) || t('untitledNote'),
        body: sanitizeText(draft.body).slice(0, 200000),
        updatedAt: Date.now(),
      })
    }, 600)
    return () => window.clearTimeout(timer)
  }, [draft, activeNote, t])

  const items = activeFolder === 'all' ? saved : saved.filter((item) => item.folderId === activeFolder)

  const openNote = (note: Note) => {
    setActiveNote(note.id)
    setDraft({ title: note.title, body: note.body })
  }

  const addNote = async () => {
    const note: Note = { id: uid('note'), title: t('untitledNote'), body: '', updatedAt: Date.now() }
    await upsertNote(note)
    openNote(note)
  }

  const doExport = async () => {
    const bundle = await exportAll()
    const stamp = new Date().toISOString().slice(0, 10)
    triggerDownload(downloadRef.current, `pt-clinical-hub-backup-${stamp}.json`, JSON.stringify(bundle, null, 2))
  }

  const doImport = async (file: File) => {
    if (file.size > 5_000_000) {
      setImportMessage(t('importFailed'))
      return
    }
    try {
      const text = await file.text()
      const result = await importAll(text)
      setImportMessage(`${t('importDone')} · ${result.folders} / ${result.saved} / ${result.notes}`)
      await refresh()
    } catch {
      setImportMessage(t('importFailed'))
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1080px] px-4 py-5 sm:px-6">
      <a ref={downloadRef} className="hidden" aria-hidden="true" tabIndex={-1} />
      <SectionHeading
        title={t('library')}
        subtitle={t('libraryIntro')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={backend === 'indexeddb' ? 'accent' : 'warn'}>
              {t('storageLabel')}: {backend === 'indexeddb' ? t('storageIdb') : t('storageLs')}
            </Badge>
            <SecondaryButton onClick={() => void doExport()}>
              <DownloadIcon className="h-3.5 w-3.5" />
              {t('exportJson')}
            </SecondaryButton>
            <SecondaryButton onClick={() => fileRef.current?.click()}>
              <UploadIcon className="h-3.5 w-3.5" />
              {t('importJson')}
            </SecondaryButton>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) void doImport(file)
                event.target.value = ''
              }}
            />
          </div>
        }
      />

      {importMessage ? <p className="mt-2 text-[11.5px] text-accent">{importMessage}</p> : null}

      <div className="mt-4 grid gap-3 lg:grid-cols-[230px_1fr]">
        <div className="space-y-3">
          <Card className="p-2.5">
            <div className="flex items-center justify-between px-1 pb-1.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">{t('folders')}</p>
              <button
                type="button"
                onClick={() => setAddingFolder((current) => !current)}
                aria-label={t('newFolder')}
                className="grid h-6 w-6 place-items-center rounded-full text-accent hover:bg-accentsoft"
              >
                <PlusIcon className="h-3.5 w-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveFolder('all')
                setActiveNote('')
              }}
              className={cx(
                'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-start text-[12.5px]',
                activeFolder === 'all' ? 'bg-accentsoft text-accent' : 'text-inksoft hover:bg-bg',
              )}
            >
              <FolderIcon className="h-3.5 w-3.5" />
              <span className="flex-1 truncate">{t('allItems')}</span>
              <span className="text-[10.5px] text-muted">{saved.length}</span>
            </button>
            {folders.map((folder) => (
              <div key={folder.id} className="group flex items-center">
                <button
                  type="button"
                  onClick={() => {
                    setActiveFolder(folder.id)
                    setActiveNote('')
                  }}
                  className={cx(
                    'flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-start text-[12.5px]',
                    activeFolder === folder.id ? 'bg-accentsoft text-accent' : 'text-inksoft hover:bg-bg',
                  )}
                >
                  <FolderIcon className="h-3.5 w-3.5 shrink-0" />
                  <span className="flex-1 truncate">{sanitizeText(folder.name)}</span>
                  <span className="text-[10.5px] text-muted">{saved.filter((item) => item.folderId === folder.id).length}</span>
                </button>
                {confirmFolder === folder.id ? (
                  <span className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteFolder(folder.id)
                        setConfirmFolder(null)
                        if (activeFolder === folder.id) setActiveFolder('all')
                      }}
                      className="rounded px-1 text-[10px] font-semibold text-bad"
                    >
                      {t('yes')}
                    </button>
                    <button type="button" onClick={() => setConfirmFolder(null)} className="rounded px-1 text-[10px] text-muted">
                      {t('no')}
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmFolder(folder.id)}
                    aria-label={t('delete')}
                    className="pe-1 text-muted opacity-0 transition-opacity hover:text-bad group-hover:opacity-100"
                  >
                    <TrashIcon className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}
            {addingFolder ? (
              <form
                className="mt-1.5 flex gap-1"
                onSubmit={async (event) => {
                  event.preventDefault()
                  if (!newFolderName.trim()) return
                  await createFolder(sanitizeText(newFolderName))
                  setNewFolderName('')
                  setAddingFolder(false)
                }}
              >
                <input
                  value={newFolderName}
                  onChange={(event) => setNewFolderName(event.target.value)}
                  placeholder={t('folderName')}
                  className="h-8 min-w-0 flex-1 rounded-lg border border-line bg-surface px-2 text-[11.5px] text-ink focus:border-accent focus:outline-none"
                />
                <button type="submit" className="rounded-lg bg-accent px-2 text-[11px] font-semibold text-accentink">
                  {t('save')}
                </button>
              </form>
            ) : null}
          </Card>

          <Card className="p-2.5">
            <div className="flex items-center justify-between px-1 pb-1.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">{t('notes')}</p>
              <button
                type="button"
                onClick={() => void addNote()}
                aria-label={t('newNote')}
                className="grid h-6 w-6 place-items-center rounded-full text-accent hover:bg-accentsoft"
              >
                <PlusIcon className="h-3.5 w-3.5" />
              </button>
            </div>
            {notes.length === 0 ? (
              <p className="px-1 py-1.5 text-[11px] text-muted">{t('emptyNotes')}</p>
            ) : (
              notes.map((note) => (
                <div key={note.id} className="group flex items-center">
                  <button
                    type="button"
                    onClick={() => openNote(note)}
                    className={cx(
                      'flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-start text-[12px]',
                      activeNote === note.id ? 'bg-accentsoft text-accent' : 'text-inksoft hover:bg-bg',
                    )}
                  >
                    <NoteIcon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{sanitizeText(note.title)}</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteNote(note.id)
                      if (activeNote === note.id) setActiveNote('')
                    }}
                    aria-label={t('delete')}
                    className="pe-1 text-muted opacity-0 hover:text-bad group-hover:opacity-100"
                  >
                    <TrashIcon className="h-3 w-3" />
                  </button>
                </div>
              ))
            )}
          </Card>
        </div>

        {activeNote ? (
          <Card className="flex min-h-[360px] flex-col p-0">
            <div className="flex items-center gap-2 border-b border-line px-3 py-2">
              <input
                value={draft.title}
                onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
                placeholder={t('untitledNote')}
                aria-label={t('notes')}
                className="min-w-0 flex-1 bg-transparent text-[14px] font-semibold text-ink focus:outline-none"
              />
              <span className="text-[10px] text-muted">{t('progressSaved')}</span>
              <SecondaryButton onClick={() => setActiveNote('')}>{t('back')}</SecondaryButton>
            </div>
            <textarea
              value={draft.body}
              onChange={(event) => setDraft((current) => ({ ...current, body: event.target.value }))}
              placeholder={t('notePlaceholder')}
              className="min-h-[300px] flex-1 resize-none bg-transparent p-3 text-[13px] leading-7 text-ink placeholder:text-muted focus:outline-none"
            />
          </Card>
        ) : (
          <Card className="p-0">
            <div className="flex items-center justify-between border-b border-line px-3 py-2">
              <p className="text-[12.5px] font-semibold text-ink">
                {activeFolder === 'all' ? t('allItems') : sanitizeText(folders.find((folder) => folder.id === activeFolder)?.name ?? '')}
              </p>
              <span className="text-[11px] text-muted">
                {items.length} {t('items')}
              </span>
            </div>
            {items.length === 0 ? (
              <div className="p-4">
                <EmptyState title={t('emptyFolder')} body={t('emptyLibrary')} icon={<FolderIcon className="h-6 w-6" />} />
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {items.map((item) => {
                  const url = safeUrl(item.url)
                  return (
                    <li key={item.id} className="group flex items-start gap-2 px-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="text-[12.5px] font-medium leading-5 text-ink">
                          <LockedText text={sanitizeText(item.title)} />
                        </p>
                        <p className="mt-0.5 text-[10.5px] text-muted">
                          {item.source}
                          {item.year ? ` · ${item.year}` : ''}
                        </p>
                      </div>
                      {url ? (
                        <a
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          className="shrink-0 rounded-lg border border-line px-2 py-1 text-[10.5px] text-inksoft hover:border-accent hover:text-accent"
                        >
                          {t('open')}
                        </a>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => void deleteSaved(item.id)}
                        aria-label={t('delete')}
                        className="shrink-0 rounded p-1 text-muted opacity-0 hover:text-bad group-hover:opacity-100"
                      >
                        <TrashIcon className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        )}
      </div>
    </div>
  )
}
