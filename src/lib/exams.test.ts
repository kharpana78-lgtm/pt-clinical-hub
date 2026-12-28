import { describe, expect, it } from 'vitest'
import { matchQuestion, splitQuestions, termsOf } from './exams'

const PAPER = `Faculty of Physical Therapy - Final Exam
1. The H reflex with the shortest latency is compared with normal controls. What difference between the two sides is considered significant?
a) 0.5 ms
b) 1.5 ms
2. Which antibiotic is first line for acute osteomyelitis in an adult?
a) flucloxacillin
b) gentamicin
3. The maximal amplitude of the H response compared with the M potential gives which ratio?
`

const SECTION = {
  lectureId: 'l1',
  lectureTitle: 'Electro',
  sectionId: 's1',
  sectionTitle: 'Measurements',
  terms: new Set(termsOf('Latency: The H reflex with the shortest latency is measured and compared with normal controls. Any difference of more than 1.5 ms is considered significant. The maximal amplitude of the H response compared with the M potential calculates an H/M ratio.')),
  lines: [
    { text: 'Latency: The H reflex with the shortest latency is measured and compared with normal controls.', terms: new Set(termsOf('Latency: The H reflex with the shortest latency is measured and compared with normal controls.')) },
    { text: 'Any difference of more than 1.5 ms is considered significant.', terms: new Set(termsOf('Any difference of more than 1.5 ms is considered significant.')) },
    { text: 'The maximal amplitude of the H response compared with the M potential calculates an H/M ratio.', terms: new Set(termsOf('The maximal amplitude of the H response compared with the M potential calculates an H/M ratio.')) },
  ],
}

describe('reading a past paper', () => {
  it('keeps the numbered questions and the text under each', () => {
    const questions = splitQuestions(PAPER)
    expect(questions.map((question) => question.n)).toEqual(['1', '2', '3'])
    expect(questions[0].text).toContain('shortest latency')
    // The options are not part of the question: they were what dragged a rotator-cuff
    // question into a section about stimulus intensity.
    expect(questions[0].text).not.toContain('0.5 ms')
  })

  it('matches a question to the part it turns on, with the line', () => {
    const match = matchQuestion('What difference in H reflex latency between the two sides is significant?', [SECTION])
    expect(match?.sectionTitle).toBe('Measurements')
    // The why is a line of the section that carries the question's own terms, so he
    // can read the sentence the examiner turned into a question.
    expect(match?.why.length).toBeGreaterThan(20)
    expect(match?.why.toLowerCase()).toContain('latency')
    expect(match?.shared).toContain('latency')
  })

  it('refuses a match built on words every section shares', () => {
    // The real failure: "Which muscle will be paralyzed in Axillary nerve lesion?"
    // matched an H-reflex section on muscle, nerve and lesion.
    const other = {
      lectureId: 'l2', lectureTitle: 'Other', sectionId: 's2', sectionTitle: 'Random',
      terms: new Set(termsOf('The muscle and the nerve and the lesion are examined.')),
      lines: [{ text: 'The muscle and the nerve and the lesion are examined in the clinic.', terms: new Set(termsOf('The muscle and the nerve and the lesion are examined in the clinic.')) }],
    }
    const match = matchQuestion('Which muscle will be paralyzed in Axillary nerve lesion?', [SECTION, other])
    expect(match).toBeNull()
  })

  it('says no match rather than forcing one', () => {
    const match = matchQuestion('Which antibiotic is first line for acute osteomyelitis in an adult?', [SECTION])
    expect(match).toBeNull()
  })
})
