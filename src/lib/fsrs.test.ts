import { describe, expect, it } from 'vitest'
import {
  DEFAULT_WEIGHTS,
  dueCards,
  intervalDays,
  newCard,
  previewIntervals,
  retrievability,
  review,
  type CardState,
  type Grade,
} from './fsrs'

const DAY = 24 * 60 * 60 * 1000
const T0 = 1_700_000_000_000

describe('fsrs scheduler', () => {
  it('a new card graded Good comes back in days, not hours', () => {
    const { state, intervalDays: days } = review(newCard(T0), 3, T0)
    expect(days).toBeGreaterThanOrEqual(1)
    expect(state.phase).toBe('review')
    expect(state.reps).toBe(1)
    expect(state.due).toBe(T0 + days * DAY)
  })

  it('the four grades on a new card are ordered Again < Hard < Good < Easy', () => {
    const days = previewIntervals(newCard(T0), T0)
    expect(days[1]).toBeLessThanOrEqual(days[2])
    expect(days[2]).toBeLessThan(days[3])
    expect(days[3]).toBeLessThan(days[4])
  })

  it('Hard means recalled with difficulty: it grows less than Good, more than nothing', () => {
    const base = review(newCard(T0), 3, T0).state
    const later = T0 + 3 * DAY
    const hard = review(base, 2, later).state
    const good = review(base, 3, later).state
    expect(hard.stability).toBeGreaterThan(base.stability)
    expect(hard.stability).toBeLessThan(good.stability)
  })

  it('forgetting cannot make a card more stable than it was', () => {
    let state = review(newCard(T0), 3, T0).state
    state = review(state, 3, state.due).state
    const before = state.stability
    const lapsed = review(state, 1, state.due).state
    expect(lapsed.stability).toBeLessThanOrEqual(before)
    expect(lapsed.lapses).toBe(1)
    expect(lapsed.phase).toBe('relearning')
  })

  it('difficulty stays inside 1..10 through a long run of easy answers', () => {
    let state = newCard(T0)
    let now = T0
    for (let i = 0; i < 30; i += 1) {
      state = review(state, 4, now).state
      now = state.due
      expect(state.difficulty).toBeGreaterThanOrEqual(1)
      expect(state.difficulty).toBeLessThanOrEqual(10)
    }
  })

  it('a card answered right repeatedly keeps growing its interval', () => {
    let state = review(newCard(T0), 3, T0).state
    let now = state.due
    let previous = intervalDays(state.stability)
    for (let i = 0; i < 5; i += 1) {
      state = review(state, 3, now).state
      now = state.due
      const days = intervalDays(state.stability)
      expect(days).toBeGreaterThanOrEqual(previous)
      previous = days
    }
    expect(previous).toBeGreaterThan(7)
  })

  it('retrievability falls as time passes and hits the target at the interval', () => {
    const state = review(newCard(T0), 3, T0).state
    expect(retrievability(state.stability, 0)).toBeCloseTo(1, 2)
    const atDue = retrievability(state.stability, intervalDays(state.stability))
    expect(atDue).toBeGreaterThan(0.85)
    expect(atDue).toBeLessThan(0.95)
    expect(retrievability(state.stability, 30)).toBeLessThan(atDue)
  })

  it('is deterministic: the same state, grade and time give the same result', () => {
    const base: CardState = review(newCard(T0), 3, T0).state
    const a = review(base, 3, T0 + 4 * DAY)
    const b = review(base, 3, T0 + 4 * DAY)
    expect(a).toEqual(b)
  })

  it('undo restores the exact previous state', () => {
    const base = review(newCard(T0), 3, T0).state
    const { previous } = review(base, 1, base.due)
    expect(previous).toEqual(base)
  })

  it('uses the published default weights, not invented ones', () => {
    expect(DEFAULT_WEIGHTS).toHaveLength(19)
    expect(DEFAULT_WEIGHTS[0]).toBeCloseTo(0.40255, 5)
  })

  it('dueCards returns never-seen cards and overdue ones, oldest first', () => {
    const cards = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
    const states: Record<string, CardState> = {
      b: { ...newCard(T0), due: T0 - 2 * DAY, phase: 'review', reps: 1, stability: 3 },
      c: { ...newCard(T0), due: T0 + 5 * DAY, phase: 'review', reps: 1, stability: 5 },
    }
    const due = dueCards(cards, states, T0)
    expect(due.map((card) => card.id)).toEqual(['b', 'a'])
  })

  it('every grade on a new card produces a usable interval', () => {
    for (const grade of [1, 2, 3, 4] as Grade[]) {
      const { intervalDays: days } = review(newCard(T0), grade, T0)
      expect(Number.isFinite(days)).toBe(true)
      expect(days).toBeGreaterThanOrEqual(1)
    }
  })
})
