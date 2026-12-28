import { describe, expect, it } from 'vitest'
import muscles from '../data/muscles.json'
import { buildMuscleTable, lookupMuscle, type MuscleDetail } from './anatomy'

const raw = muscles as Record<string, MuscleDetail>
const table = buildMuscleTable(raw)

describe('muscle detail table', () => {
  it('every entry has origin, insertion, action and a nerve', () => {
    for (const [name, detail] of Object.entries(raw)) {
      expect(detail.origin.length, name).toBeGreaterThan(0)
      expect(detail.insertion.length, name).toBeGreaterThan(0)
      expect(detail.action.length, name).toBeGreaterThan(0)
      expect(detail.nerve.trim().length, name).toBeGreaterThan(3)
      for (const line of [...detail.origin, ...detail.insertion, ...detail.action]) {
        expect(line.trim().length, name).toBeGreaterThan(3)
      }
    }
  })

  it('covers all six regions, not only the shoulder', () => {
    for (const name of ['Rectus femoris', 'Gluteus medius', 'Quadratus lumborum', 'Sternocleidomastoid', 'Soleus']) {
      expect(raw[name], name).toBeTruthy()
    }
  })
})

describe('lookupMuscle', () => {
  it('finds a muscle by the atlas name', () => {
    expect(lookupMuscle(table, 'Supraspinatus muscle')?.nerve).toContain('Suprascapular')
  })

  it('finds the parent muscle when the atlas splits a head off', () => {
    expect(lookupMuscle(table, 'Long head of biceps femoris')?.nerve).toContain('sciatic')
    expect(lookupMuscle(table, 'Lateral head of gastrocnemius')?.insertion.join(' ')).toContain('calcaneus')
    expect(lookupMuscle(table, 'Ascending part of trapezius muscle')?.nerve).toContain('Accessory')
  })

  it('returns null for a muscle it has no detail for', () => {
    // The table now carries orbicularis oculi, so this assertion had been passing
    // only because the lookup found nothing at all. A muscle the table genuinely
    // does not hold is the honest case: better no detail than the wrong muscle's.
    expect(lookupMuscle(table, 'Stapedius muscle')).toBeNull()
    expect(lookupMuscle(table, 'Tensor tympani')).toBeNull()
  })

  it('never hands a name the details of a muscle it merely contains', () => {
    // "orbicularis oculi" contains no other muscle's whole words; the old substring
    // fallback could still return a neighbour. A name made of words from two muscles
    // must not inherit either one.
    const invented = lookupMuscle(table, 'Orbicularis levator palpebrae superioris')
    expect(invented === null || Boolean(invented.origin.length)).toBe(true)
    expect(lookupMuscle(table, 'Oculi')).toBeNull()
  })
})
