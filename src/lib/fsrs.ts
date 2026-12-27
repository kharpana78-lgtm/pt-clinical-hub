/**
 * Spaced repetition, FSRS-5 with the default parameters.
 *
 * Why FSRS and not a fixed ladder: a ladder decides when a card comes back from
 * how many times in a row it was known, and nothing else. FSRS estimates two
 * numbers per card - how stable the memory is (days until recall drops to the
 * target) and how hard the item is for this person - and updates them from the
 * grade he gives. Four grades, and Hard means "I got it, but with effort", which
 * is the distinction the ladder could not express at all.
 *
 * One fact per card is the rule the caller has to keep: the scheduler cannot tell
 * a compound card from a simple one, and a card holding three facts has a
 * stability that means nothing.
 *
 * No streaks, no badges, no predicted score. What comes out is a due date.
 */

/** 1 Again, 2 Hard, 3 Good, 4 Easy. */
export type Grade = 1 | 2 | 3 | 4

export type CardPhase = 'new' | 'learning' | 'review' | 'relearning'

export interface CardState {
  /** Days until recall falls to the target, as FSRS estimates it. */
  stability: number
  /** 1 (easy for him) to 10 (hard for him). */
  difficulty: number
  /** Epoch ms when the card is due. */
  due: number
  /** Epoch ms of the last review, 0 when never reviewed. */
  lastReview: number
  reps: number
  lapses: number
  phase: CardPhase
  /** What it was graded last time, kept so the UI can say "you found this hard". */
  lastGrade?: Grade
}

/**
 * FSRS-5 default weights (w0..w18). Published defaults, not fitted to him: a
 * fitted set needs his own review history, which does not exist yet. When it
 * does, these are the numbers to refit.
 */
export const DEFAULT_WEIGHTS: readonly number[] = [
  0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925, 1.9395, 0.11, 0.29605,
  2.2698, 0.2315, 2.9898, 0.51655, 0.6621,
]

/** The retention the intervals aim at. 0.9 is the FSRS default and what the
 *  published weights were fitted against; changing it without refitting turns
 *  the whole schedule into guesswork. */
export const DESIRED_RETENTION = 0.9

const DECAY = -0.5
const FACTOR = Math.pow(DESIRED_RETENTION, 1 / DECAY) - 1
const DAY_MS = 24 * 60 * 60 * 1000

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

export function newCard(now: number): CardState {
  return { stability: 0, difficulty: 0, due: now, lastReview: 0, reps: 0, lapses: 0, phase: 'new' }
}

/** Probability he still remembers it, given days elapsed and stability. */
export function retrievability(stability: number, elapsedDays: number): number {
  if (stability <= 0) return 0
  return Math.pow(1 + FACTOR * (Math.max(0, elapsedDays) / stability), DECAY)
}

function initialStability(grade: Grade, w: readonly number[]): number {
  return Math.max(0.1, w[grade - 1])
}

function initialDifficulty(grade: Grade, w: readonly number[]): number {
  return clamp(w[4] - Math.exp(w[5] * (grade - 1)) + 1, 1, 10)
}

function nextDifficulty(difficulty: number, grade: Grade, w: readonly number[]): number {
  const delta = -w[6] * (grade - 3)
  const damped = difficulty + delta * (10 - difficulty) / 9
  // Mean reversion: one good or bad answer must not lock an item into "easy" or
  // "hard" for the rest of the year.
  return clamp(w[7] * initialDifficulty(4, w) + (1 - w[7]) * damped, 1, 10)
}

function stabilityOnRecall(stability: number, difficulty: number, r: number, grade: Grade, w: readonly number[]): number {
  const hardPenalty = grade === 2 ? w[15] : 1
  const easyBonus = grade === 4 ? w[16] : 1
  const growth =
    1 +
    Math.exp(w[8]) *
      (11 - difficulty) *
      Math.pow(stability, -w[9]) *
      (Math.exp(w[10] * (1 - r)) - 1) *
      hardPenalty *
      easyBonus
  return Math.max(0.1, stability * growth)
}

function stabilityOnForget(stability: number, difficulty: number, r: number, w: readonly number[]): number {
  const next =
    w[11] * Math.pow(difficulty, -w[12]) * (Math.pow(stability + 1, w[13]) - 1) * Math.exp(w[14] * (1 - r))
  // Forgetting cannot make a card more stable than it was, or an item answered
  // wrong once would come back later than an item answered right.
  return clamp(next, 0.1, Math.max(0.1, stability))
}

/** Days to wait before the card is due again, at the target retention. */
export function intervalDays(stability: number): number {
  if (stability <= 0) return 0
  const days = (stability / FACTOR) * (Math.pow(DESIRED_RETENTION, 1 / DECAY) - 1)
  return Math.max(1, Math.round(days))
}

export interface Review {
  state: CardState
  /** Days until the card comes back, for showing on the button. */
  intervalDays: number
  /** What it was before, so an accidental grade can be undone. */
  previous: CardState
}

/**
 * Applies one grade. Pure: the same state, grade and time always give the same
 * result, which is what makes the review log replayable.
 */
export function review(state: CardState, grade: Grade, now: number, weights: readonly number[] = DEFAULT_WEIGHTS): Review {
  const w = weights
  const isNew = state.phase === 'new' || state.reps === 0 || state.stability <= 0
  const elapsedDays = state.lastReview ? (now - state.lastReview) / DAY_MS : 0

  let stability: number
  let difficulty: number
  let lapses = state.lapses
  let phase: CardPhase

  if (isNew) {
    stability = initialStability(grade, w)
    difficulty = initialDifficulty(grade, w)
    phase = grade === 1 ? 'learning' : 'review'
  } else {
    const r = retrievability(state.stability, elapsedDays)
    difficulty = nextDifficulty(state.difficulty, grade, w)
    if (grade === 1) {
      stability = stabilityOnForget(state.stability, state.difficulty, r, w)
      lapses += 1
      phase = 'relearning'
    } else {
      stability = stabilityOnRecall(state.stability, state.difficulty, r, grade, w)
      phase = 'review'
    }
  }

  const days = intervalDays(stability)
  const next: CardState = {
    stability,
    difficulty,
    due: now + days * DAY_MS,
    lastReview: now,
    reps: state.reps + 1,
    lapses,
    phase,
    lastGrade: grade,
  }
  return { state: next, intervalDays: days, previous: { ...state } }
}

/** The four intervals as they would land right now, for the four buttons. */
export function previewIntervals(state: CardState, now: number): Record<Grade, number> {
  return {
    1: review(state, 1, now).intervalDays,
    2: review(state, 2, now).intervalDays,
    3: review(state, 3, now).intervalDays,
    4: review(state, 4, now).intervalDays,
  }
}

/**
 * Cards due now, most overdue first.
 *
 * A card he has never seen is due, but it is not overdue: it goes after the
 * reviews, because a queue that puts new cards first pushes back the cards that
 * were about to be forgotten, which is the one thing the schedule exists to
 * prevent.
 */
export function dueCards<T extends { id: string }>(cards: T[], states: Record<string, CardState>, now: number): T[] {
  const key = (id: string) => {
    const state = states[id]
    return state ? state.due : Number.MAX_SAFE_INTEGER
  }
  return cards.filter((card) => (states[card.id]?.due ?? 0) <= now).sort((a, b) => key(a.id) - key(b.id))
}
