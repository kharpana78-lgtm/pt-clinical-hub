import { useEffect, useMemo, useState } from 'react'
import { formatDay } from '../lib/when'
import { useLang } from '../i18n/LanguageProvider'
import { LockedText } from '../i18n/termLock'
import flashcardsData from '../data/flashcards.json'
import type { Deck } from '../types'
import { getKV, setKV } from '../lib/storage'
import { sanitizeText } from '../lib/sanitize'
import { randomInt } from '../lib/random'
import { dueCards as fsrsDue, newCard, previewIntervals, review as fsrsReview, type CardState, type Grade } from '../lib/fsrs'
import { Badge, Card, PrimaryButton, RotateIcon, SecondaryButton, SectionHeading, ShuffleIcon, cx } from './ui'

const decks = flashcardsData.decks as Deck[]
const PROGRESS_KEY = 'flashcards.progress'

interface Progress {
  known: string[]
  /** FSRS state per card. Missing means never reviewed. */
  states?: Record<string, CardState>
  /** The old ladder's fields, kept only so existing progress is migrated once. */
  due?: Record<string, number>
  stage?: Record<string, number>
}

const LOG_KEY = 'cards.log'

/** "3d" in English; in Arabic the noun changes with the count (1 يوم، 3 أيام، 11 يوم). */
function dayLabel(days: number, ar: boolean): string {
  if (!ar) return `${days}d`
  if (days === 1) return 'يوم'
  if (days >= 2 && days <= 10) return `${days} أيام`
  return `${days} يوم`
}
const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Progress saved by the old fixed ladder becomes a starting FSRS state instead
 * of being thrown away: the due date he already earned is kept, and the stability
 * that produced it is taken back from the interval.
 */
function migrate(progress: Progress): Record<string, CardState> {
  if (progress.states) return progress.states
  const states: Record<string, CardState> = {}
  for (const [id, due] of Object.entries(progress.due ?? {})) {
    const days = Math.max(1, Math.round((due - Date.now()) / DAY_MS))
    states[id] = {
      stability: days,
      difficulty: 5,
      due,
      lastReview: 0,
      reps: 1,
      lapses: 0,
      phase: 'review',
    }
  }
  return states
}

export function FlashcardsView() {
  const { t, L, lang } = useLang()
  const ar = lang === 'ar'
  const [deckIndex, setDeckIndex] = useState(0)
  const [order, setOrder] = useState<number[]>([])
  const [position, setPosition] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [known, setKnown] = useState<string[]>([])
  const [states, setStates] = useState<Record<string, CardState>>({})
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
      setStates(migrate(progress))
    })
  }, [])

  const persist = (next: string[], nextStates: Record<string, CardState>) => {
    setKnown(next)
    setStates(nextStates)
    void setKV(PROGRESS_KEY, { known: next, states: nextStates } satisfies Progress)
  }

  const now = Date.now()
  const dueCards = useMemo(() => (deck ? fsrsDue(deck.cards, states, now) : []), [deck, states, now])

  const cardIndex = order[position] ?? 0
  const card = deck.cards[cardIndex]
  // What each of the four buttons would cost him, shown on the button itself.
  const previews = useMemo(
    () => (card ? previewIntervals(states[card.id] ?? newCard(now), now) : null),
    [card, states, now],
  )
  const deckKnown = useMemo(() => deck.cards.filter((item) => known.includes(item.id)).length, [deck, known])

  const move = (delta: number) => {
    if (!order.length) return
    setFlipped(false)
    setPosition((current) => (current + delta + order.length) % order.length)
  }

  const mark = (grade: Grade) => {
    if (!card) return
    const at = Date.now()
    const before = states[card.id] ?? newCard(at)
    const result = fsrsReview(before, grade, at)
    // Known is what the badge counts, and a card he had to fight for still counts:
    // Hard means recalled with difficulty, not failed.
    const next = grade >= 2 ? [...new Set([...known, card.id])] : known.filter((id) => id !== card.id)
    persist(next, { ...states, [card.id]: result.state })
    // The log is what a future refit of the weights needs; it is append-only and
    // it is the only place a review is recorded.
    void getKV<Array<Record<string, unknown>>>(LOG_KEY, []).then((log) => {
      const entry = {
        cardId: card.id,
        deckId: deck.id,
        grade,
        at,
        intervalDays: result.intervalDays,
        stability: result.state.stability,
        difficulty: result.state.difficulty,
        phase: result.state.phase,
      }
      void setKV(LOG_KEY, [...log, entry].slice(-5000))
    })
    move(1)
  }

  const reviewDue = () => {
    const dueIds = new Set(dueCards.map((item) => item.id))
    const indexes = deck.cards.map((item, index) => (dueIds.has(item.id) ? index : -1)).filter((index) => index >= 0)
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
            <Badge tone={dueCards.length ? 'accent' : 'neutral'}>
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
        <SecondaryButton onClick={() => mark(1)}>
          {t('gradeAgain')}
          {previews ? <span className="ms-1 text-[10.5px] text-muted">{dayLabel(previews[1], ar)}</span> : null}
        </SecondaryButton>
        <SecondaryButton onClick={() => mark(2)}>
          {t('gradeHard')}
          {previews ? <span className="ms-1 text-[10.5px] text-muted">{dayLabel(previews[2], ar)}</span> : null}
        </SecondaryButton>
        <PrimaryButton onClick={() => mark(3)}>
          {t('gradeGood')}
          {previews ? <span className="ms-1 text-[10.5px] opacity-80">{dayLabel(previews[3], ar)}</span> : null}
        </PrimaryButton>
        <SecondaryButton onClick={() => mark(4)}>
          {t('gradeEasy')}
          {previews ? <span className="ms-1 text-[10.5px] text-muted">{dayLabel(previews[4], ar)}</span> : null}
        </SecondaryButton>
        <SecondaryButton onClick={() => move(1)}>{t('next')}</SecondaryButton>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        <SecondaryButton onClick={shuffle}>
          <ShuffleIcon className="h-3.5 w-3.5" />
          {t('shuffle')}
        </SecondaryButton>
        <SecondaryButton onClick={() => persist([], {})}>
          <RotateIcon className="h-3.5 w-3.5" />
          {t('resetProgress')}
        </SecondaryButton>
      </div>

      <Card className="mt-5 p-3">
        <p className="text-[11px] leading-5 text-muted">
          {/* "Saved on this device" is already at the top of the page; saying it
              twice made the footer look like a second, different promise. */}
          {dueOnly ? t('reviewingDue') : t('flashcardsFooterHint')}
          {card && states[card.id] ? ` · ${t('nextReview')}: ${formatDay(states[card.id].due, lang)}` : ''}
        </p>
      </Card>
    </div>
  )
}
