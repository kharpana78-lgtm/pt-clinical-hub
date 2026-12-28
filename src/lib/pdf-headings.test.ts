import { describe, expect, it } from 'vitest'
import { sectionise } from './pdf'
import { groupedPoints } from './sheet'

/**
 * The two text pages of the Electro deck, as pdftotext gives them: page 13 opens
 * with the heading "Measurements", page 16 with "USES".
 */
const PAGES = [
  { page: 13, text: `Measurements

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

` },
  { page: 16, text: `USES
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

` },
]

const POINTS = [
  'الـ H reflex هو المقابل الكهربائي لمنعكس الكاحل S1، فلو منعكس الكاحل موجود سريرياً لازم الـ H reflex يكون موجود.',
  'لو منعكس الكاحل غايب، ممكن الـ H reflex يكون لسه موجود في بعض الحالات.',
  'أي آفة تقلل منعكس الكاحل ممكن تطوّل زمن كمون الـ H reflex، زي الـ polyneuropathy و proximal tibial neuropathy.',
  'Latency: بيتقاس أقصر زمن كمون للـ H reflex ويتقارن بضوابط طبيعية حسب الطول.',
  'المقارنة بالجانب المقابل أنفع في الآفة أحادية الجانب، وأي فرق في Latency يتجاوز 1.5 ms يعتبر مهماً ودالاً (significant).',
  'أقصى سعة للـ H response بتتقارن بأقصى سعة للـ M potential لحساب نسبة H/M.',
]

describe('a section keeps every heading its pages carry', () => {
  it('keeps both source headings in the section text, not only the first', () => {
    const sections = sectionise(PAGES as never)
    const text = sections.map((section) => section.text).join('\n')
    expect(text).toContain('Measurements')
    expect(text).toContain('USES')
    // And the sheet heads its points with both of them.
    const headings = groupedPoints(POINTS, text).map((group) => group.heading)
    expect(headings).toContain('Measurements')
    expect(headings).toContain('USES')
  })
})
