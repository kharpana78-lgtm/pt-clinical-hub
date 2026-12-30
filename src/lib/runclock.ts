/**
 * Whether a run has used up its wall.
 *
 * This is one line of arithmetic, and it took the whole site down: the clock was
 * started as `let se = 0` and the check was `Date.now() - se > 4min`, which is true
 * from the first millisecond of 2026, so every press was refused before it sent a
 * single request and the page looked like a build that could not generate. The
 * arithmetic is the same either way; what was missing is a clock that is known to
 * have started.
 *
 * So the rule is written here, once, and it treats a clock that never started as a
 * run with its whole wall ahead of it - never as a run that is over. A missing
 * start is a bug to be seen, not a reason to refuse the reader's work.
 */
export const RUN_WALL_MS = 4 * 60_000

export function runOverTime(startedAt: number, now: number, wallMs: number = RUN_WALL_MS): boolean {
  // Not started, not a number, or somehow in the future: the run has its full wall.
  if (!Number.isFinite(startedAt) || startedAt <= 0) return false
  if (startedAt > now) return false
  return now - startedAt > wallMs
}
