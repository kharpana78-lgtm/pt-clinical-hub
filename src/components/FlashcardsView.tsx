import { useEffect, useMemo, useState } from 'react'
import { useLang } from '../i18n/LanguageProvider'
import { LockedText } from '../i18n/termLock'
import flashcardsData from '../data/flashcards.json'
import type { Deck } from '../types'
import { getKV, setKV } from '../lib/storage'
import { sanitizeText } from '../lib/sanitize'
import { randomInt } from '../lib/random'
import { Badge, Card, PrimaryButton, RotateIcon, SecondaryButton, SectionHeading, ShuffleIcon, cx } from './ui'

const decks = flashcardsData.decks as Deck[]
const PROGRESS_KEY = 'flashcards.progress'

interface Progress {
  known: string[]
  /** Epoch ms when each card is next due. Missing means never seen. */
  due?: Record<string, number>
  /** How many times in a row the card was answered known. */
  stage?: Record<string, number>
}

/** Days until a card comes back, by how many times in a row it was known. */
const INTERVALS_DAYS = [1, 3, 7, 14, 30, 60]
const DAY_MS = 24 * 60 * 60 * 1000

const nextDue = (stage: number, now: number) => now + INTERVALS_DAYS[Math.min(stage, INTERVALS_DAYS.length - 1)] * DAY_MS

export function FlashcardsView() {
  const { t, L } = useLang()
  const [deckIndex, setDeckIndex] = useState(0)
  const [order, setOrder] = useState<number[]>([])
  const [position, setPosition] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [known, setKnown] = useState<string[]>([])
  const [due, setDue] = useState<Record<string, number>>({})
  const [stage, setStage] = useState<Record<string, number>>({})
  const [dueOnly, setDueOnly] = useState(false)

  const deck = decks[deckIndex]

  useEffect(() => {
    setOrder(deck.cards.map((_, index) => index))
    setPosition(0)
    setFlipped(false)
  }, [deck])

  useEffect(() => {
    void getKV<Progress>(PROGRESS_KEY, { known: [] }).then((progress) => {
      setKnown(progress.known ?? [])
      setDue(progress.due ?? {})
      setStage(progress.stage ?? {})
    })
  }, [])

  const persist = (next: string[], nextDue: Record<string, number>, nextStage: Record<string, number>) => {
    setKnown(next)
    setDue(nextDue)
    setStage(nextStage)
    void setKV(PROGRESS_KEY, { known: next, due: nextDue, stage: nextStage } satisfies Progress)
  }

  const now = Date.now()
  const dueCards = useMemo(
    () => deck?.cards.filter((item) => (due[item.id] ?? 0) <= now) ?? [],
    [deck, due, now],
  )

  const cardIndex = order[position] ?? 0
  const card = deck.cards[cardIndex]
  const deckKnown = useMemo(() => deck.cards.filter((item) => known.includes(item.id)).length, [deck, known])

  const move = (delta: number) => {
    if (!order.length) return
    setFlipped(false)
    setPosition((current) => (current + delta + order.length) % order.length)
  }

  const mark = (isKnown: boolean) => {
    if (!card) return
    const next = isKnown ? [...new Set([...known, card.id])] : known.filter((id) => id !== card.id)
    const nextStage = isKnown ? (stage[card.id] ?? 0) + 1 : 0
    // Known: the card comes back further out. Not known: it stays due today.
    const nextDueMap = { ...due, [card.id]: isKnown ? nextDue(nextStage, Date.now()) : Date.now() }
    persist(next, nextDueMap, { ...stage, [card.id]: nextStage })
    move(1)
  }

  const reviewDue = () => {
    const indexes = deck.cards
      .map((item, index) => ((due[item.id] ?? 0) <= Date.now() ? index : -1))
      .filter((index) => index >= 0)
    setOrder(indexes.length ? indexes : deck.cards.map((_, index) => index))
    setDueOnly(indexes.length > 0)
    setPosition(0)
    setFlipped(false)
  }

  const shuffle = () => {
    const next = [...order]
    for (let index = next.length - 1; index > 0; index -= 1) {
      const swap = randomInt(index + 1)
      const temp = next[index]
      next[index] = next[swap]
      next[swap] = temp
    }
    setOrder(next)
    setPosition(0)
    setFlipped(false)
  }

  if (!deck) return null

  return (
    <div className="mx-auto w-full max-w-[820px] px-4 py-5 sm:px-6">
      <SectionHeading
        title={t('flashcards')}
        subtitle={t('flashcardsIntro')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="accent">
              {deckKnown}/{deck.cards.length} {t('known')}
            </Badge>
            <Badge tone={dueCards.length ? 'warn' : 'neutral'}>
              {t('dueToday')}: {dueCards.length}
            </Badge>
            <SecondaryButton className="!min-h-0 !py-1 text-[11px]" onClick={reviewDue}>
              {t('reviewDue')}
            </SecondaryButton>
          </div>
        }
      />

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {decks.map((item, index) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setDeckIndex(index)}
            className={cx(
              'rounded-full border px-3 py-1.5 text-[12px] font-medium',
              index === deckIndex ? 'border-accent bg-accentsoft text-accent' : 'border-line bg-surface text-inksoft',
            )}
          >
            {L(item.title)}
          </button>
        ))}
        <span className="ms-auto text-[11.5px] text-muted">
          {t('cardOf')} {position + 1} {t('of')} {order.length}
        </span>
      </div>

      <div className="mt-4 [perspective:1400px]">
        <div className={cx('flip-card relative h-[300px] w-full', flipped && 'flipped')}>
          <button
            type="button"
            onClick={() => setFlipped((current) => !current)}
            className="flip-face absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-xl2 border border-line bg-surface p-6 text-center card-shadow"
          >
            <span className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">{t('cardOf')}</span>
            <span className="text-[18px] font-semibold leading-8 text-ink">
              <LockedText text={sanitizeText(card ? L(card.front) : '')} />
            </span>
            <span className="text-[11.5px] text-accent">{t('flip')} ↻</span>
          </button>
          <button
            type="button"
            onClick={() => setFlipped((current) => !current)}
            className="flip-face flip-back absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-xl2 border border-accent bg-accentsoft p-6 text-center card-shadow"
          >
            <span className="text-[10.5px] font-semibold uppercase tracking-wide text-accent">{t('explanation')}</span>
            <span className="text-[15px] leading-8 text-ink">
              <LockedText text={sanitizeText(card ? L(card.back) : '')} />
            </span>
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        <SecondaryButton onClick={() => move(-1)}>{t('previous')}</SecondaryButton>
        <PrimaryButton onClick={() => mark(true)}>{t('gotIt')}</PrimaryButton>
        <SecondaryButton onClick={() => mark(false)}>{t('again')}</SecondaryButton>
        <SecondaryButton onClick={() => move(1)}>{t('next')}</SecondaryButton>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        <SecondaryButton onClick={shuffle}>
          <ShuffleIcon className="h-3.5 w-3.5" />
          {t('shuffle')}
        </SecondaryButton>
        <SecondaryButton onClick={() => persist([], {}, {})}>
          <RotateIcon className="h-3.5 w-3.5" />
          {t('resetProgress')}
        </SecondaryButton>
      </div>

      <Card className="mt-5 p-3">
        <p className="text-[11px] leading-5 text-muted">
          {t('progressSaved')}
          {dueOnly ? ` · ${t('reviewingDue')}` : ''}
          {card && due[card.id] ? ` · ${t('nextReview')}: ${new Date(due[card.id]).toLocaleDateString()}` : ''}
        </p>
      </Card>
    </div>
  )
}
