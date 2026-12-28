import { describe, expect, it } from 'vitest'
import type { SectionStudy } from './study'
import { CHUNK_CHARS, buildUserPrompt, chunkSectionText, mergeStudies, parseStudyJson, reasonsByOption, varyOptions } from './study'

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

  it('drops a question whose answer index cannot be read', () => {
    // Clamping to the last option was the old behaviour and it taught the wrong
    // answer: an index of 9 on four options became option D and read as correct.
    // A question that cannot be read exactly is dropped instead.
    const bad = { ...sample, questions: [{ ...sample.questions[0], answer: 9 }] }
    expect(parseStudyJson(JSON.stringify(bad)).questions).toHaveLength(0)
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

  it('says which part of a long section it is sending', () => {
    const prompt = buildUserPrompt(
      { id: 's1', title: 'Long', text: 'x', pages: [1] },
      'L',
      5,
      { index: 2, count: 3, text: 'part text' },
    )
    expect(prompt).toContain('part 2 of 3')
    expect(prompt).toContain('part text')
  })
})

describe('chunkSectionText', () => {
  const sentence = 'The rotator cuff centres the humeral head during elevation. '

  it('keeps a short section in one piece', () => {
    expect(chunkSectionText('Short section text.')).toEqual(['Short section text.'])
  })

  it('splits a long section into parts no bigger than the limit', () => {
    const text = sentence.repeat(400)
    const chunks = chunkSectionText(text)
    expect(chunks.length).toBeGreaterThan(1)
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(CHUNK_CHARS)
    expect(chunks.join(' ').replace(/\s+/g, ' ')).toBe(text.trim().replace(/\s+/g, ' '))
  })

  it('hard-splits one sentence that is longer than the limit', () => {
    const chunks = chunkSectionText('x'.repeat(CHUNK_CHARS * 2 + 50))
    expect(chunks.length).toBe(3)
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(CHUNK_CHARS)
  })
})

describe('mergeStudies', () => {
  const section = { id: 's1', title: 'Rotator cuff', text: '', pages: [1] }
  const base = sample as unknown as SectionStudy
  const part = (overrides: Partial<SectionStudy> = {}): SectionStudy => ({ ...base, ...overrides })

  it('joins the packs of every part', () => {
    const merged = mergeStudies(section, [
      part(),
      part({
        summary: 'ملخص تاني',
        keyPoints: ['نقطة', 'نقطة تانية'],
        questions: [
          { stem: 'Q2?', options: ['a', 'b'], answer: 0, whyRight: 'r', whyWrong: [] },
        ],
        mindMap: [{ label: 'root', children: ['b'] }],
      }),
    ])
    expect(merged.summary).toContain('ملخص')
    expect(merged.summary).toContain('ملخص تاني')
    expect(merged.keyPoints).toEqual(['نقطة', 'نقطة تانية'])
    expect(merged.questions).toHaveLength(2)
    expect(merged.mindMap[0].children).toEqual(['a', 'b'])
  })

  it('refuses to return an empty pack', () => {
    expect(() => mergeStudies(section, [])).toThrow(/nothing/)
  })
})

describe('a reason belongs to its own option', () => {
  it('lays three reasons against the three wrong options of four', () => {
    const reasons = reasonsByOption(['0.5 ms', '1.5 ms', '2.5 ms', '3.5 ms'], 1, ['a', 'b', 'c'])
    expect(reasons).toEqual(['a', '', 'b', 'c'])
  })

  it('keeps a reason with its option when the options are permuted', () => {
    const question = { stem: 'Q', options: ['0.5', '1.5', '2.5', '3.5'], answer: 1, whyRight: 'r', whyWrong: ['a', 'b', 'c'] }
    const varied = varyOptions(question)
    for (let index = 0; index < varied.options.length; index += 1) {
      if (index === varied.answer) {
        expect(varied.whyWrong[index]).toBe('')
        continue
      }
      const original = question.options.indexOf(varied.options[index])
      expect(varied.whyWrong[index]).toBe(reasonsByOption(question.options, question.answer, question.whyWrong)[original])
    }
  })
})
