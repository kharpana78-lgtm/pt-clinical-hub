"""Adds origin / insertion / action / nerve for the five non-shoulder regions.

Run: python3 scripts/content/add_muscles.py
Writes src/data/muscles.json in place, keeping the shoulder entries already there.
Every key is the muscle's name as a student would look for it; the lookup in
src/lib/anatomy.ts strips head/part qualifiers so one entry covers the atlas'
split meshes ("Long head of biceps femoris" -> "Biceps femoris").
"""
import json
from pathlib import Path

PATH = Path(__file__).resolve().parents[2] / 'src' / 'data' / 'muscles.json'

KNEE = {
    'Rectus femoris': {
        'origin': ['Straight head: anterior inferior iliac spine', 'Reflected head: superior rim of the acetabulum'],
        'insertion': ['Base of the patella through the quadriceps tendon, then the tibial tuberosity through the patellar ligament'],
        'action': ['Extends the knee', 'Flexes the hip (the only quadriceps muscle that crosses the hip)'],
        'nerve': 'Femoral nerve (L2-L4)',
    },
    'Vastus lateralis': {
        'origin': ['Lateral lip of the linea aspera', 'Base of the greater trochanter'],
        'insertion': ['Lateral border of the patella, then the tibial tuberosity'],
        'action': ['Extends the knee', 'Pulls the patella laterally'],
        'nerve': 'Femoral nerve (L2-L4)',
    },
    'Vastus medialis': {
        'origin': ['Medial lip of the linea aspera', 'Intertrochanteric line'],
        'insertion': ['Medial border of the patella, then the tibial tuberosity'],
        'action': ['Extends the knee', 'The oblique part pulls the patella medially and resists lateral tracking'],
        'nerve': 'Femoral nerve (L2-L4)',
    },
    'Vastus intermedius': {
        'origin': ['Anterior and lateral surfaces of the femoral shaft'],
        'insertion': ['Base of the patella, then the tibial tuberosity'],
        'action': ['Extends the knee'],
        'nerve': 'Femoral nerve (L2-L4)',
    },
    'Sartorius': {
        'origin': ['Anterior superior iliac spine'],
        'insertion': ['Medial surface of the proximal tibia, at the pes anserinus'],
        'action': ['Flexes, abducts and laterally rotates the hip', 'Flexes the knee and medially rotates the tibia'],
        'nerve': 'Femoral nerve (L2-L3)',
    },
    'Gracilis': {
        'origin': ['Body and inferior ramus of the pubis'],
        'insertion': ['Medial surface of the proximal tibia, at the pes anserinus'],
        'action': ['Adducts the hip', 'Flexes the knee and medially rotates the tibia'],
        'nerve': 'Obturator nerve (L2-L3)',
    },
    'Semitendinosus': {
        'origin': ['Ischial tuberosity, shared with the long head of biceps femoris'],
        'insertion': ['Medial surface of the proximal tibia, at the pes anserinus'],
        'action': ['Extends the hip', 'Flexes the knee', 'Medially rotates the tibia when the knee is flexed'],
        'nerve': 'Tibial division of the sciatic nerve (L5-S2)',
    },
    'Semimembranosus': {
        'origin': ['Superolateral impression on the ischial tuberosity'],
        'insertion': ['Posterior surface of the medial tibial condyle'],
        'action': ['Extends the hip', 'Flexes the knee', 'Medially rotates the tibia when the knee is flexed'],
        'nerve': 'Tibial division of the sciatic nerve (L5-S2)',
    },
    'Biceps femoris': {
        'origin': [
            'Long head: ischial tuberosity',
            'Short head: lateral lip of the linea aspera and lateral supracondylar line',
        ],
        'insertion': ['Head of the fibula'],
        'action': ['Flexes the knee', 'Extends the hip', 'Laterally rotates the tibia when the knee is flexed'],
        'nerve': 'Long head: tibial division; short head: common fibular division of the sciatic nerve (L5-S2)',
    },
    'Popliteus': {
        'origin': ['Lateral surface of the lateral femoral condyle', 'Posterior horn of the lateral meniscus'],
        'insertion': ['Posterior surface of the tibia above the soleal line'],
        'action': ['Unlocks the extended knee by rotating the tibia medially', 'Retracts the lateral meniscus during flexion'],
        'nerve': 'Tibial nerve (L4-S1)',
    },
}

HIP = {
    'Gluteus maximus': {
        'origin': ['Posterior gluteal line of the ilium', 'Sacrum and coccyx', 'Sacrotuberous ligament'],
        'insertion': ['Iliotibial tract', 'Gluteal tuberosity of the femur'],
        'action': ['Extends the hip, powerfully from a flexed position', 'Laterally rotates the hip', 'Stabilises the knee through the iliotibial tract'],
        'nerve': 'Inferior gluteal nerve (L5-S2)',
    },
    'Gluteus medius': {
        'origin': ['External ilium between the anterior and posterior gluteal lines'],
        'insertion': ['Lateral surface of the greater trochanter'],
        'action': ['Abducts the hip', 'Keeps the pelvis level in single-leg stance', 'Anterior fibres medially rotate the hip'],
        'nerve': 'Superior gluteal nerve (L4-S1)',
    },
    'Gluteus minimus': {
        'origin': ['External ilium between the anterior and inferior gluteal lines'],
        'insertion': ['Anterior surface of the greater trochanter'],
        'action': ['Abducts the hip', 'Medially rotates the hip', 'Stabilises the pelvis in single-leg stance'],
        'nerve': 'Superior gluteal nerve (L4-S1)',
    },
    'Tensor fasciae latae': {
        'origin': ['Anterior superior iliac spine', 'Anterior part of the iliac crest'],
        'insertion': ['Iliotibial tract, which reaches the lateral tibial condyle'],
        'action': ['Flexes, abducts and medially rotates the hip', 'Tenses the iliotibial tract to steady the knee'],
        'nerve': 'Superior gluteal nerve (L4-S1)',
    },
    'Piriformis': {
        'origin': ['Anterior surface of the sacrum (S2-S4)', 'Sacrotuberous ligament'],
        'insertion': ['Superior border of the greater trochanter'],
        'action': ['Laterally rotates the extended hip', 'Abducts the flexed hip', 'Stabilises the sacroiliac joint'],
        'nerve': 'Nerve to piriformis (S1-S2)',
    },
    'Obturator internus': {
        'origin': ['Pelvic surface of the obturator membrane', 'Ischiopubic ramus'],
        'insertion': ['Medial surface of the greater trochanter'],
        'action': ['Laterally rotates the extended hip', 'Abducts the flexed hip'],
        'nerve': 'Nerve to obturator internus (L5-S1)',
    },
    'Obturator externus': {
        'origin': ['External surface of the obturator membrane', 'Superior and inferior pubic rami'],
        'insertion': ['Trochanteric fossa of the femur'],
        'action': ['Laterally rotates the hip', 'Stabilises the femoral head in the acetabulum'],
        'nerve': 'Obturator nerve (L3-L4)',
    },
    'Superior gemellus': {
        'origin': ['Ischial spine'],
        'insertion': ['Medial surface of the greater trochanter, with the obturator internus tendon'],
        'action': ['Laterally rotates the extended hip', 'Abducts the flexed hip'],
        'nerve': 'Nerve to obturator internus (L5-S1)',
    },
    'Inferior gemellus': {
        'origin': ['Upper part of the ischial tuberosity'],
        'insertion': ['Medial surface of the greater trochanter, with the obturator externus tendon'],
        'action': ['Laterally rotates the extended hip', 'Abducts the flexed hip'],
        'nerve': 'Nerve to quadratus femoris (L4-S1)',
    },
    'Quadratus femoris': {
        'origin': ['Lateral border of the ischial tuberosity'],
        'insertion': ['Quadrate tubercle on the intertrochanteric crest'],
        'action': ['Laterally rotates the hip', 'Steadies the femoral head in the acetabulum'],
        'nerve': 'Nerve to quadratus femoris (L4-S1)',
    },
    'Iliacus': {
        'origin': ['Iliac fossa', 'Inner lip of the iliac crest', 'Ala of the sacrum'],
        'insertion': ['Lesser trochanter of the femur, with psoas major'],
        'action': ['Flexes the hip', 'Tilts the pelvis posteriorly and stabilises the lumbar spine'],
        'nerve': 'Femoral nerve (L2-L3)',
    },
    'Psoas major': {
        'origin': ['Bodies and discs of T12-L5', 'Transverse processes of L1-L5'],
        'insertion': ['Lesser trochanter of the femur'],
        'action': ['Flexes the hip', 'Flexes the trunk on the pelvis and increases lumbar lordosis', 'Stabilises the lumbar spine'],
        'nerve': 'Anterior rami of L1-L3',
    },
    'Pectineus': {
        'origin': ['Pecten pubis', 'Superior pubic ramus'],
        'insertion': ['Pectineal line of the femur'],
        'action': ['Adducts the hip', 'Flexes the hip'],
        'nerve': 'Femoral nerve, sometimes a branch of the obturator nerve (L2-L3)',
    },
    'Adductor longus': {
        'origin': ['Body of the pubis below the pubic crest'],
        'insertion': ['Middle third of the linea aspera'],
        'action': ['Adducts the hip', 'Flexes the hip'],
        'nerve': 'Obturator nerve (L2-L4)',
    },
    'Adductor magnus': {
        'origin': ['Inferior pubic ramus and ischial ramus', 'Ischial tuberosity'],
        'insertion': ['Linea aspera and medial supracondylar line', 'Adductor tubercle of the femur'],
        'action': ['Adducts the hip', 'The ischial part extends the hip'],
        'nerve': 'Obturator nerve (L2-L4) and tibial division of the sciatic nerve (L4)',
    },
}

LUMBAR = {
    'Rectus abdominis': {
        'origin': ['Pubic crest', 'Pubic symphysis'],
        'insertion': ['Xiphoid process', 'Costal cartilages of ribs 5-7'],
        'action': ['Flexes the trunk', 'Tilts the pelvis posteriorly', 'Raises intra-abdominal pressure'],
        'nerve': 'Anterior rami of T6-T12',
    },
    'External abdominal oblique': {
        'origin': ['External surfaces of ribs 5-12'],
        'insertion': ['Linea alba', 'Pubic tubercle', 'Anterior half of the iliac crest'],
        'action': ['Rotates the trunk to the opposite side', 'Side-flexes the trunk', 'Flexes the trunk and compresses the abdomen'],
        'nerve': 'Anterior rami of T7-T12',
    },
    'Internal abdominal oblique': {
        'origin': ['Thoracolumbar fascia', 'Anterior iliac crest', 'Inguinal ligament'],
        'insertion': ['Lower ribs 10-12', 'Linea alba', 'Pubic crest'],
        'action': ['Rotates the trunk to the same side', 'Side-flexes and flexes the trunk', 'Compresses the abdomen'],
        'nerve': 'Anterior rami of T7-T12 and L1',
    },
    'Transversus abdominis': {
        'origin': ['Costal cartilages of ribs 7-12', 'Thoracolumbar fascia', 'Iliac crest', 'Inguinal ligament'],
        'insertion': ['Linea alba', 'Pubic crest', 'Pecten pubis'],
        'action': ['Compresses the abdomen and raises intra-abdominal pressure', 'Stabilises the lumbar spine and pelvis before the limbs move'],
        'nerve': 'Anterior rami of T7-T12 and L1',
    },
    'Quadratus lumborum': {
        'origin': ['Iliac crest', 'Iliolumbar ligament'],
        'insertion': ['Lower border of the 12th rib', 'Transverse processes of L1-L4'],
        'action': ['Side-flexes the lumbar spine', 'Fixes the 12th rib so the diaphragm can work', 'Hikes the hip and steadies the lumbar spine'],
        'nerve': 'Subcostal nerve (T12) and anterior rami of L1-L4',
    },
    'Multifidus lumborum': {
        'origin': ['Sacrum', 'Posterior superior iliac spine', 'Mamillary processes of the lumbar vertebrae'],
        'insertion': ['Spinous processes two to four levels above'],
        'action': ['Extends the segment it crosses', 'Rotates the segment to the opposite side', 'Provides fine segmental stability'],
        'nerve': 'Posterior rami of the lumbar spinal nerves',
    },
    'Iliocostalis lumborum': {
        'origin': ['Common erector spinae tendon on the sacrum, iliac crest and thoracolumbar fascia'],
        'insertion': ['Angles of the lower ribs'],
        'action': ['Extends the lumbar spine', 'Side-flexes the trunk to the same side'],
        'nerve': 'Posterior rami of the thoracic and lumbar spinal nerves',
    },
    'Longissimus thoracis': {
        'origin': ['Common erector spinae tendon', 'Transverse processes of the lumbar vertebrae'],
        'insertion': ['Transverse processes of the thoracic vertebrae', 'Lower ribs 9-10'],
        'action': ['Extends the thoracic and lumbar spine', 'Side-flexes the trunk'],
        'nerve': 'Posterior rami of the thoracic and lumbar spinal nerves',
    },
    'Latissimus dorsi': {
        'origin': ['Spinous processes of T7-L5', 'Thoracolumbar fascia', 'Iliac crest', 'Lower three or four ribs'],
        'insertion': ['Floor of the intertubercular groove of the humerus'],
        'action': ['Extends, adducts and medially rotates the shoulder', 'Extends the trunk when the arms are fixed'],
        'nerve': 'Thoracodorsal nerve (C6-C8)',
    },
    'Serratus posterior inferior': {
        'origin': ['Spinous processes of T11-L2'],
        'insertion': ['Lower border of ribs 9-12'],
        'action': ['Draws the lower ribs down and back in expiration', 'Carries proprioceptive information from the thoracolumbar junction'],
        'nerve': 'Anterior rami of T9-T12',
    },
}

CERVICAL = {
    'Sternocleidomastoid': {
        'origin': ['Anterior surface of the manubrium', 'Medial third of the clavicle'],
        'insertion': ['Mastoid process', 'Lateral half of the superior nuchal line'],
        'action': ['Side-flexes the neck to the same side and rotates it to the opposite side', 'Flexes the neck when both sides act together', 'Accessory muscle of inspiration'],
        'nerve': 'Accessory nerve (XI) with proprioceptive fibres from C2-C3',
    },
    'Scalenus anterior': {
        'origin': ['Anterior tubercles of the transverse processes of C3-C6'],
        'insertion': ['Scalene tubercle of the first rib'],
        'action': ['Elevates the first rib in inspiration', 'Side-flexes and slightly flexes the neck'],
        'nerve': 'Anterior rami of C4-C6',
    },
    'Scalenus medius': {
        'origin': ['Posterior tubercles of the transverse processes of C2-C7'],
        'insertion': ['Upper surface of the first rib behind the subclavian groove'],
        'action': ['Elevates the first rib in inspiration', 'Side-flexes the neck'],
        'nerve': 'Anterior rami of C3-C8',
    },
    'Scalenus posterior': {
        'origin': ['Posterior tubercles of the transverse processes of C4-C6'],
        'insertion': ['Outer surface of the second rib'],
        'action': ['Elevates the second rib in inspiration', 'Side-flexes the neck'],
        'nerve': 'Anterior rami of C6-C8',
    },
    'Levator scapulae': {
        'origin': ['Transverse processes of C1-C4'],
        'insertion': ['Medial border of the scapula above the spine'],
        'action': ['Elevates the scapula', 'Downwardly rotates the scapula', 'Side-flexes the neck to the same side'],
        'nerve': 'Dorsal scapular nerve (C5) and anterior rami of C3-C4',
    },
    'Splenius capitis': {
        'origin': ['Lower half of the nuchal ligament', 'Spinous processes of C7-T4'],
        'insertion': ['Mastoid process', 'Lateral third of the superior nuchal line'],
        'action': ['Extends the head and neck', 'Rotates the head to the same side', 'Side-flexes to the same side'],
        'nerve': 'Posterior rami of C3-C4',
    },
    'Splenius colli': {
        'origin': ['Spinous processes of T3-T6'],
        'insertion': ['Posterior tubercles of the transverse processes of C1-C3'],
        'action': ['Extends the cervical spine', 'Rotates and side-flexes to the same side'],
        'nerve': 'Posterior rami of the middle cervical nerves',
    },
    'Semispinalis capitis': {
        'origin': ['Transverse processes of T1-T6', 'Articular processes of C4-C7'],
        'insertion': ['Occipital bone between the superior and inferior nuchal lines'],
        'action': ['Extends the head and neck', 'Rotates the head to the opposite side'],
        'nerve': 'Posterior rami of C1-C5',
    },
    'Longus colli': {
        'origin': ['Bodies of T1-T3', 'Anterior tubercles of the transverse processes of C3-C6'],
        'insertion': ['Anterior arch of the atlas', 'Bodies of C2-C4', 'Transverse processes of C5-C6'],
        'action': ['Flexes the cervical spine', 'Stabilises the cervical lordosis', 'Checks the head as it extends'],
        'nerve': 'Anterior rami of C2-C6',
    },
    'Longus capitis': {
        'origin': ['Anterior tubercles of the transverse processes of C3-C6'],
        'insertion': ['Basilar part of the occipital bone'],
        'action': ['Flexes the head on the neck', 'Stabilises the atlanto-occipital joint'],
        'nerve': 'Anterior rami of C1-C3',
    },
    'Trapezius': {
        'origin': ['External occipital protuberance', 'Nuchal ligament', 'Spinous processes of C7-T12'],
        'insertion': ['Lateral third of the clavicle', 'Acromion', 'Spine of the scapula'],
        'action': [
            'Upper fibres elevate the scapula and extend the neck',
            'Middle fibres retract the scapula',
            'Lower fibres depress the scapula',
            'Upper and lower fibres together upwardly rotate the scapula',
        ],
        'nerve': 'Accessory nerve (XI) with proprioceptive fibres from C3-C4',
    },
}

ANKLE = {
    'Tibialis anterior': {
        'origin': ['Lateral condyle and proximal lateral surface of the tibia', 'Interosseous membrane'],
        'insertion': ['Medial cuneiform', 'Base of the first metatarsal'],
        'action': ['Dorsiflexes the ankle', 'Inverts the foot', 'Eccentrically controls plantarflexion after heel strike'],
        'nerve': 'Deep fibular nerve (L4-L5)',
    },
    'Tibialis posterior': {
        'origin': ['Posterior surface of the tibia and fibula', 'Interosseous membrane'],
        'insertion': ['Tuberosity of the navicular', 'Cuneiforms and bases of metatarsals 2-4'],
        'action': ['Plantarflexes the ankle', 'Inverts the foot', 'Supports the medial longitudinal arch'],
        'nerve': 'Tibial nerve (L4-L5)',
    },
    'Fibularis longus': {
        'origin': ['Head and upper lateral surface of the fibula'],
        'insertion': ['Base of the first metatarsal and medial cuneiform, under the sole'],
        'action': ['Everts the foot', 'Plantarflexes the ankle', 'Supports the transverse arch'],
        'nerve': 'Superficial fibular nerve (L5-S1)',
    },
    'Fibularis brevis': {
        'origin': ['Lower lateral surface of the fibula'],
        'insertion': ['Tuberosity at the base of the fifth metatarsal'],
        'action': ['Everts the foot', 'Plantarflexes the ankle'],
        'nerve': 'Superficial fibular nerve (L5-S1)',
    },
    'Fibularis tertius': {
        'origin': ['Distal anterior surface of the fibula', 'Interosseous membrane'],
        'insertion': ['Dorsum of the base of the fifth metatarsal'],
        'action': ['Dorsiflexes the ankle', 'Everts the foot'],
        'nerve': 'Deep fibular nerve (L5-S1)',
    },
    'Gastrocnemius': {
        'origin': ['Lateral head: lateral femoral condyle', 'Medial head: posterior surface of the medial femoral condyle'],
        'insertion': ['Posterior surface of the calcaneus through the Achilles tendon'],
        'action': ['Plantarflexes the ankle', 'Flexes the knee', 'Raises the heel in push-off'],
        'nerve': 'Tibial nerve (S1-S2)',
    },
    'Soleus': {
        'origin': ['Head and posterior surface of the fibula', 'Soleal line of the tibia'],
        'insertion': ['Posterior surface of the calcaneus through the Achilles tendon'],
        'action': ['Plantarflexes the ankle', 'Steadies the tibia over the foot in standing'],
        'nerve': 'Tibial nerve (S1-S2)',
    },
    'Plantaris': {
        'origin': ['Lateral supracondylar line of the femur'],
        'insertion': ['Posterior surface of the calcaneus, medial to the Achilles tendon'],
        'action': ['Weakly plantarflexes the ankle', 'Weakly flexes the knee'],
        'nerve': 'Tibial nerve (S1-S2)',
    },
    'Flexor hallucis longus': {
        'origin': ['Posterior surface of the fibula', 'Interosseous membrane'],
        'insertion': ['Base of the distal phalanx of the great toe'],
        'action': ['Flexes the great toe', 'Plantarflexes the ankle', 'Supports the medial longitudinal arch'],
        'nerve': 'Tibial nerve (S2-S3)',
    },
    'Flexor digitorum longus': {
        'origin': ['Posterior surface of the tibia'],
        'insertion': ['Bases of the distal phalanges of toes 2-5'],
        'action': ['Flexes toes 2-5', 'Plantarflexes the ankle', 'Supports the longitudinal arches'],
        'nerve': 'Tibial nerve (S2-S3)',
    },
    'Extensor digitorum longus': {
        'origin': ['Lateral condyle of the tibia', 'Anterior surface of the fibula', 'Interosseous membrane'],
        'insertion': ['Middle and distal phalanges of toes 2-5'],
        'action': ['Extends toes 2-5', 'Dorsiflexes the ankle', 'Everts the foot'],
        'nerve': 'Deep fibular nerve (L5-S1)',
    },
    'Extensor hallucis longus': {
        'origin': ['Middle anterior surface of the fibula', 'Interosseous membrane'],
        'insertion': ['Base of the distal phalanx of the great toe'],
        'action': ['Extends the great toe', 'Dorsiflexes the ankle', 'Inverts the foot'],
        'nerve': 'Deep fibular nerve (L5-S1)',
    },
}


def main() -> None:
    table = json.loads(PATH.read_text(encoding='utf8'))
    before = len(table)
    for group in (KNEE, HIP, LUMBAR, CERVICAL, ANKLE):
        for name, detail in group.items():
            table[name] = detail
    PATH.write_text(json.dumps(table, indent=2, ensure_ascii=False) + '\n', encoding='utf8')
    print(f'muscles.json: {before} -> {len(table)} entries')


if __name__ == '__main__':
    main()
