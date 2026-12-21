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
}

export function FlashcardsView() {
  const { t, L } = useLang()
  const [deckIndex, setDeckIndex] = useState(0)
  const [order, setOrder] = useState<number[]>([])
  const [position, setPosition] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [known, setKnown] = useState<string[]>([])

  const deck = decks[deckIndex]

  useEffect(() => {
    setOrder(deck.cards.map((_, index) => index))
    setPosition(0)
    setFlipped(false)
  }, [deck])

  useEffect(() => {
    void getKV<Progress>(PROGRESS_KEY, { known: [] }).then((progress) => setKnown(progress.known))
  }, [])

  const persist = (next: string[]) => {
    setKnown(next)
    void setKV(PROGRESS_KEY, { known: next } satisfies Progress)
  }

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
    persist(next)
    move(1)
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
          <Badge tone="accent">
            {deckKnown}/{deck.cards.length} {t('known')}
          </Badge>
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
        <SecondaryButton onClick={() => persist([])}>
          <RotateIcon className="h-3.5 w-3.5" />
          {t('resetProgress')}
        </SecondaryButton>
      </div>

      <Card className="mt-5 p-3">
        <p className="text-[11px] leading-5 text-muted">{t('progressSaved')}</p>
      </Card>
    </div>
  )
}
