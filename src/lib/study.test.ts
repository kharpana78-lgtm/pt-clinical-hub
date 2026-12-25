import { describe, expect, it } from 'vitest'
import { parseStudyJson, buildUserPrompt } from './study'

const sample = {
  summary: 'ملخص',
  keyPoints: ['نقطة'],
  practical: [],
  questions: [{ stem: 'Q?', options: ['a', 'b', 'c', 'd'], answer: 2, whyRight: 'r', whyWrong: ['w1', 'w2', 'w3'] }],
  examPrediction: ['predict'],
  tables: [{ title: 'T', columns: ['x', 'y'], rows: [['1', '2']] }],
  flashcards: [{ front: 'f', back: 'b' }],
  mindMap: [{ label: 'root', children: ['a'] }],
  spokenSummary: 'كلام',
}

describe('parseStudyJson', () => {
  it('reads plain JSON', () => {
    const study = parseStudyJson(JSON.stringify(sample))
    expect(study.questions[0].answer).toBe(2)
    expect(study.tables[0].rows[0]).toEqual(['1', '2'])
  })

  it('reads JSON inside a code fence with prose around it', () => {
    const raw = `Here you go:\n\`\`\`json\n${JSON.stringify(sample)}\n\`\`\`\nDone.`
    expect(parseStudyJson(raw).flashcards[0].front).toBe('f')
  })

  it('clamps an out-of-range answer index', () => {
    const bad = { ...sample, questions: [{ ...sample.questions[0], answer: 9 }] }
    expect(parseStudyJson(JSON.stringify(bad)).questions[0].answer).toBe(3)
  })

  it('drops questions with no options instead of crashing', () => {
    const bad = { ...sample, questions: [{ stem: 'no options' }] }
    expect(parseStudyJson(JSON.stringify(bad)).questions).toHaveLength(0)
  })

  it('fills missing sections with empty values', () => {
    const study = parseStudyJson('{"summary":"only this"}')
    expect(study.summary).toBe('only this')
    expect(study.keyPoints).toEqual([])
    expect(study.questions).toEqual([])
  })

  it('throws a readable error when there is no JSON at all', () => {
    expect(() => parseStudyJson('sorry, I cannot help with that')).toThrow(/did not return JSON/)
  })
})

describe('buildUserPrompt', () => {
  it('carries the lecture, section and question count', () => {
    const prompt = buildUserPrompt({ id: 's1', title: 'Rotator cuff', text: 'text', pages: [3] }, 'Shoulder', 5)
    expect(prompt).toContain('Rotator cuff')
    expect(prompt).toContain('Shoulder')
    expect(prompt).toContain('5 multiple-choice')
  })

  it('truncates a very long section instead of sending all of it', () => {
    const prompt = buildUserPrompt({ id: 's1', title: 'Long', text: 'x'.repeat(30000), pages: [1] }, 'L', 5)
    expect(prompt.length).toBeLessThan(15000)
  })
})
