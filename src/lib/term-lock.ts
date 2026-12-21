/**
 * Medical term lock.
 *
 * Terms in this list stay in Latin script inside Arabic text so muscle names,
 * test names, imaging terms and Latin/Greek anatomy are never transliterated or
 * re-ordered by the RTL paragraph direction. Applied at render time.
 */
export const MEDICAL_TERMS: string[] = [
  // anatomy / muscles
  'Supraspinatus', 'Infraspinatus', 'Teres minor', 'Subscapularis', 'Rotator cuff',
  'Deltoid', 'Pectoralis major', 'Pectoralis minor', 'Latissimus dorsi', 'Serratus anterior',
  'Trapezius', 'Rhomboid', 'Levator scapulae', 'Biceps brachii', 'Triceps brachii',
  'Long head of biceps', 'Bicipital groove', 'Coracoid process', 'Acromion', 'Glenoid',
  'Humeral head', 'Glenohumeral joint', 'Acromioclavicular joint', 'Sternoclavicular joint',
  'Scapulothoracic joint', 'Subacromial space', 'Subacromial bursa', 'Labrum', 'Capsule',
  'Suprascapular nerve', 'Axillary nerve', 'Thoracic outlet', 'Cervical spine', 'Lumbar spine',
  'Intervertebral disc', 'Facet joint', 'Sacroiliac joint', 'Quadriceps', 'Hamstrings',
  'Gastrocnemius', 'Soleus', 'Tibialis anterior', 'Achilles tendon', 'Patellofemoral joint',
  'Meniscus', 'Anterior cruciate ligament', 'Posterior cruciate ligament',
  'Medial collateral ligament', 'Lateral collateral ligament', 'Iliotibial band',
  'Gluteus maximus', 'Gluteus medius', 'Piriformis', 'Erector spinae', 'Multifidus',
  'Transversus abdominis', 'Rectus abdominis', 'Diaphragm', 'Plantar fascia', 'Deltoid ligament',
  // special tests
  'Neer test', 'Hawkins-Kennedy test', 'Jobe test', 'Empty can test', 'Speed test',
  'Yergason test', 'Apprehension test', 'Relocation test', 'Drop arm test', 'Lift-off test',
  'Belly-press test', 'External rotation lag sign', 'Hornblower sign', 'Cross-body adduction test',
  "O'Brien test", 'SLAP', 'Spurling test', 'Straight leg raise', 'Slump test', 'Lachman test',
  'McMurray test', 'Anterior drawer', 'Posterior drawer', 'Valgus stress test', 'Varus stress test',
  'Thompson test', 'Windlass test', 'Ottawa ankle rules', 'Trendelenburg test', 'FABER test',
  'FADIR test', 'Thomas test', 'Ober test', 'Clarke test',
  // imaging
  'X-ray', 'MRI', 'Ultrasound', 'CT', 'Arthrogram', 'Grashey view', 'Scapular Y view',
  'Axillary view', 'AP view', 'T2-weighted', 'Radiograph', 'Doppler', 'DEXA', 'Bone scan',
  // pathology
  'Rotator cuff tendinopathy', 'Rotator cuff tear', 'Rotator cuff related shoulder pain',
  'Subacromial pain syndrome', 'Adhesive capsulitis', 'Frozen shoulder', 'Labral tear',
  'Impingement', 'Osteoarthritis', 'Biceps tendinopathy', 'Radiculopathy', 'Disc herniation',
  'Spinal stenosis', 'Meniscal tear', 'Patellofemoral pain syndrome', 'Achilles tendinopathy',
  'Plantar fasciitis', 'Ankle sprain', 'Tendinopathy', 'Bursitis', 'Fracture', 'Neuropathy',
  // measures / evidence vocabulary
  'ROM', 'MMT', 'NPRS', 'VAS', 'DASH', 'SPADI', 'Oxford Shoulder Score', 'Constant score',
  'PICO', 'RCT', 'Systematic review', 'Meta-analysis', 'Cohort study', 'Case-control study',
  'Confidence interval', 'Effect size', 'MCID', 'Minimal clinically important difference',
  'NNT', 'PRISMA', 'GRADE', 'PubMed', 'Europe PMC', 'PEDro',
  // positions commonly kept in English by Arabic PT teaching
  'Supine', 'Prone', 'Sidelying',
]

const escaped = MEDICAL_TERMS.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
const PATTERN = new RegExp(`(${escaped.sort((a, b) => b.length - a.length).join('|')})`, 'gi')

export interface LockedSegment {
  text: string
  locked: boolean
}

/** Split a string into plain and locked segments. Pure. */
export function splitLocked(text: string, lang: 'en' | 'ar'): LockedSegment[] {
  if (lang === 'en' || !text) return [{ text, locked: false }]
  const parts = text.split(PATTERN)
  // Keep empty segments while assigning parity: a leading match puts an empty
  // string at index 0, and dropping it would shift every later match.
  return parts
    .map((part, index) => ({ text: part, locked: index % 2 === 1 }))
    .filter((segment) => segment.text !== '')
}

/** Number of locked terms in a string, used by tests and the UI hint. */
export function countLockedTerms(text: string): number {
  return splitLocked(text, 'ar').filter((segment) => segment.locked).length
}
