/**
 * Randomness that never falls back to Math.random.
 *
 * Ids and shuffle order are not secrets, but the source policy forbids
 * Math.random anywhere in shipped code, so everything here goes through
 * crypto.getRandomValues with a monotonic counter as the last resort.
 */
let counter = 0

function fill(bytes: number): Uint8Array {
  const buffer = new Uint8Array(bytes)
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(buffer)
    return buffer
  }
  counter += 1
  const seed = `${Date.now().toString(16)}${counter.toString(16)}`
  for (let index = 0; index < bytes; index += 1) {
    buffer[index] = Number.parseInt(seed[index % seed.length] ?? '0', 16)
  }
  return buffer
}

/** Hex string of the given byte length. */
export function randomHex(bytes = 6): string {
  return Array.from(fill(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** Uniform-ish integer in [0, max) without Math.random. */
export function randomInt(max: number): number {
  if (max <= 1) return 0
  const limit = Math.floor(0xffffffff / max) * max
  const buffer = new Uint32Array(1)
  let value = 0
  for (let attempt = 0; attempt < 8; attempt += 1) {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(buffer)
      value = buffer[0] ?? 0
    } else {
      value = Date.now() + (counter += 1)
    }
    if (value < limit) break
  }
  return value % max
}
