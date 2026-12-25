// When the content last changed and how many times, taken from git rather than
// typed by hand. Shown on the page so a student can see the material is alive.
import { execSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const run = (cmd) => {
  try {
    return execSync(cmd, { encoding: 'utf8' }).trim()
  } catch {
    return ''
  }
}

const files = ['src/data/regions.json', 'src/data/cases.json', 'src/data/quiz.json', 'src/data/flashcards.json']
const updated = run(`git log -1 --format=%cs -- ${files.join(' ')}`)
const revisions = run(`git rev-list --count HEAD -- ${files.join(' ')}`)

const meta = { updated: updated || new Date().toISOString().slice(0, 10), revisions: Number(revisions) || 1 }
writeFileSync('src/data/meta.json', `${JSON.stringify(meta, null, 1)}\n`, 'utf8')
console.log(`content meta: updated ${meta.updated}, ${meta.revisions} revisions`)
