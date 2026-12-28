import { describe, expect, it } from 'vitest'
import { groupedPoints, numericFacts } from './sheet'

/**
 * The real section this was written against: pages 13 and 16 of the Electro deck,
 * the two pages that carry the source's own headings, "Measurements" and "USES".
 */
const SOURCE = `Measurements

 Latency: The H reflex with the shortest latency is measured and
compared with a set of normal controls for height.
Comparison with the contralateral side is more useful in assessing a

unilateral lesion; any difference of more than 1.5 ms is considered
significant.
N.B: both H reflexes must be acquired using the same distance for

the stimulating and recording electrodes, in order for a side-to-side
difference to be considered significant.

 The maximal amplitude of the H response (often measured peak
to peak) can be compared with the maximal amplitude of the M
potential (measured peak to peak) to calculate an H/M ratio


USES
The H reflex can be useful in a couple of situations.
 First, the response is the electrical correlate of the S1 tendon ankle reflex. If
the ankle reflex is present clinically, an H reflex should always be present.
 If the ankle reflex is absent, however, an H reflex may still be present in
some cases.
 Any lesion that might decrease the ankle reflex might also prolong the H
reflex. Thus, one may see a prolonged H reflex in polyneuropathy, proximal
tibial and sciatic neuropathy, lumbosacral plexopathy, and lesions of the S1
nerve root.
 One should keep in mind that bilaterally absent H reflexes in the elderly are
not necessarily abnormal, and correlate with the common clinical finding of
absent ankle reflexes in a significant number of elderly patients.
 In addition, the H/M ratio is a crude assessment of anterior horn cell
excitability. The H/M ratio often increases in upper motor neuron lesions.
Likewise, the presence of H reflexes in other muscles in an adult should
suggest a central disorder.

`

// A pack as the model returns it for this section: Arabic sentences that keep
// every medical term in English, which is what the prompt asks for.
const POINTS = [
  'الـ H reflex هو المقابل الكهربائي لمنعكس الكاحل S1، فلو منعكس الكاحل موجود سريرياً لازم الـ H reflex يكون موجود.',
  'لو منعكس الكاحل غايب، ممكن الـ H reflex يكون لسه موجود في بعض الحالات.',
  'أي آفة تقلل منعكس الكاحل ممكن تطوّل زمن كمون الـ H reflex، زي الـ polyneuropathy و proximal tibial neuropathy.',
  'Latency: بيتقاس أقصر زمن كمون للـ H reflex ويتقارن بضوابط طبيعية حسب الطول.',
  'المقارنة بالجانب المقابل أنفع في الآفة أحادية الجانب، وأي فرق في Latency يتجاوز 1.5 ms يعتبر مهماً ودالاً (significant).',
  'لازم يتسجل الـ H reflex في الجانبين بنفس المسافة بين أقطاب التحفيز والتسجيل عشان الفرق بين الجانبين يبقى دالاً.',
  'أقصى سعة للـ H response (غالباً من قمة لقمة) بتتقارن بأقصى سعة للـ M potential لحساب نسبة H/M.',
  'الـ H/M ratio تقييم خشن لاستثارة الخلية القرن أمامية، وغالباً بيزيد في آفات العصبون الحركي العلوي.',
  'وجود H reflexes في عضلات تانية عند الكبار بيشير لاضطراب مركزي.',
  'غياب الـ H reflex في الجانبين عند المسنين مش بالضرورة غير طبيعي، وبيتوافق مع غياب منعكس الكاحل عند كتير منهم.',
]

describe('the cram sheet follows the source', () => {
  it('heads the key points with the headings the source itself uses', () => {
    const groups = groupedPoints(POINTS, SOURCE)
    const headings = groups.map((group) => group.heading)
    expect(headings).toContain('Measurements')
    expect(headings).toContain('USES')
    // The term clustering used to print "Latency" and "reflex": one is a term the
    // source uses inside a heading, the other is a term cut in half.
    expect(headings).not.toContain('Latency')
    expect(headings).not.toContain('reflex')
    // Nothing is lost on the way: every point still prints, once.
    const printed = groups.flatMap((group) => group.items)
    expect(printed).toHaveLength(POINTS.length)
    expect(new Set(printed).size).toBe(POINTS.length)
  })

  it('never prints a markdown hash in a group heading', () => {
    // The PDF's text layer can write a heading with a leading "# ", and the sheet
    // printed it as "# Measurements" - a note to self on a sheet he hands around.
    const hashed = SOURCE.replace(/^Measurements$/m, '# Measurements').replace(/^USES$/m, '# USES')
    const headings = groupedPoints(POINTS, hashed).map((group) => group.heading)
    expect(headings).toContain('Measurements')
    expect(headings).toContain('USES')
    expect(headings.some((heading) => heading.startsWith('#'))).toBe(false)
  })

  it('never prints a number that the key points already state', () => {
    const facts = numericFacts(
      {
        keyPoints: POINTS,
        practical: ['ذكر القيمة العتبة لفرق زمن الكمون (1.5 ms) بين الجانبين.'],
        examPrediction: ['بيتسأل على نسبة H/M في آفات العصبون الحركي العلوي.'],
      },
      POINTS,
    )
    // The 1.5 ms threshold is already stated in the key points, so the extract does
    // not state it again - and when every number it could print is already above,
    // the block is left out instead of printed as a second copy.
    expect(facts.some((fact) => fact.includes('1.5 ms'))).toBe(false)
    expect(facts).toHaveLength(0)
  })

  it('keeps a number the key points do not state', () => {
    const facts = numericFacts(
      {
        keyPoints: POINTS,
        practical: [],
        examPrediction: ['الـ H/M ratio بيزيد فوق 1.2 في آفات العصبون الحركي العلوي.'],
      },
      POINTS,
    )
    expect(facts.some((fact) => fact.includes('1.2'))).toBe(true)
    expect(facts.some((fact) => fact.includes('1.5 ms'))).toBe(false)
  })
})
