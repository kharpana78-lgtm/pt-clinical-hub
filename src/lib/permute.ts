/**
 * A permutation that depends only on the key, and is actually uniform.
 *
 * The first version mixed the key with a multiply and took the LOW bits of the
 * result as the swap index. Two samples of real questions then both had zero
 * answers at the last position, and the built-in quiz bank came out 27 of 72 at
 * the first position: the low bits of that generator are not evenly spread. This
 * is xmur3 for the seed and mulberry32 for the draws, which is uniform enough
 * that 72 questions land about 18 per position.
 */
export function stablePermutation(count: number, key: string): number[] {
  let h = 1779033703 ^ key.length
  for (let i = 0; i < key.length; i += 1) {
    h = Math.imul(h ^ key.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  let state =
    (Math.imul(h ^ (h >>> 16), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0
  state = (state ^ (state >>> 16)) >>> 0
  const rand = () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const order = Array.from({ length: count }, (_, index) => index)
  for (let i = count - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1))
    const swap = order[i]
    order[i] = order[j]
    order[j] = swap
  }
  return order
}
