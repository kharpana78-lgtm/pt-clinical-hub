"""Key facts for the top of every region page.

These are written by hand rather than lifted from block headings: the headings are
written for reading, the table is read in five seconds, and mixing the two is how
dialect and half-sentences end up in the first thing a student sees.

Run: python3 scripts/content/add_keyfacts.py
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "src" / "data" / "keyfacts.json"

FACTS = {
    "shoulder": {
        "structures": {
            "en": "Glenohumeral joint, labrum, rotator cuff, subacromial bursa, brachial plexus.",
            "ar": "المفصل الحقاني العضدي، والحلقة الليفية (Labrum)، والكفة المدورة (Rotator cuff)، والجراب تحت الأخرم، والضفيرة العضدية.",
        },
        "tests": {
            "en": "Neer and Hawkins-Kennedy for subacromial pain, Jobe for supraspinatus, Speed for biceps, apprehension for anterior instability.",
            "ar": "Neer و Hawkins-Kennedy لألم تحت الأخرم، وJobe للعضلة فوق الشوكة، وSpeed للعضلة ذات الرأسين، وApprehension لعدم الاستقرار الأمامي.",
        },
        "rehab": {
            "en": "Progressive loading from isometric work to slow heavy resistance, then power; pain monitored on NPRS with the 24-hour flare rule.",
            "ar": "تدرج التحميل من التمرين الثابت (Isometric) إلى مقاومة بطيئة ثقيلة ثم القوة الانفجارية، مع متابعة الألم بمقياس NPRS وقاعدة التفاقم خلال 24 ساعة.",
        },
    },
    "knee": {
        "structures": {
            "en": "Tibiofemoral and patellofemoral joints, menisci, cruciate and collateral ligaments, patellar tendon.",
            "ar": "المفصل الفخذي الظنبوبي والمفصل الفخذي الرضفي، والغضاريف الهلالية، والرباطان الصليبيان الأمامي والخلفي، والرباطان الجانبيان، والوتر الرضفي.",
        },
        "tests": {
            "en": "Lachman for the ACL, McMurray and Thessaly for the meniscus, valgus and varus stress for the collaterals, pivot shift for rotational instability.",
            "ar": "Lachman للرباط الصليبي الأمامي، وMcMurray وThessaly للغضروف الهلالي، واختبارا Valgus وVarus للرباطين الجانبيين، وPivot shift لعدم الاستقرار الدوراني.",
        },
        "rehab": {
            "en": "Rebuild quadriceps strength in stages, allow early weight bearing, and compare both legs before return to sport.",
            "ar": "إعادة بناء قوة العضلة رباعية الرؤوس على مراحل، مع السماح بتحمل الوزن مبكرًا، ومقارنة الطرفين قبل العودة إلى الرياضة.",
        },
    },
    "hip": {
        "structures": {
            "en": "Hip joint, acetabular labrum, gluteal group, short external rotators, iliopsoas.",
            "ar": "مفصل الورك، والحلقة الليفية للحق، ومجموعة العضلات الألوية، والمدورات الخارجية القصيرة، والعضلة الحرقفية القطنية (Iliopsoas).",
        },
        "tests": {
            "en": "FADIR and FABER for hip joint pain, Trendelenburg for gluteal weakness, Thomas for hip flexor tightness.",
            "ar": "FADIR وFABER لألم مفصل الورك، وTrendelenburg لضعف العضلات الألوية، وThomas لشد مثنيات الورك.",
        },
        "rehab": {
            "en": "Strengthen the gluteal group and rotators, correct gait pattern, and train single-leg balance.",
            "ar": "تقوية العضلات الألوية والمدورات، وتصحيح نمط المشي، وتدريب التوازن على طرف واحد.",
        },
    },
    "lumbar": {
        "structures": {
            "en": "Lumbar vertebrae, intervertebral discs, facet joints, nerve roots, and the trunk stabilising muscles.",
            "ar": "الفقرات القطنية، والأقراص بين الفقراتية، والمفاصل الوجيهية (Facet)، والجذور العصبية، وعضلات تثبيت الجذع.",
        },
        "tests": {
            "en": "Straight leg raise and slump for nerve root irritation, prone instability test, and repeated movement testing to classify the pain.",
            "ar": "رفع الطرف السفلي المستقيم واختبار Slump لتهيج الجذر العصبي، واختبار عدم الاستقرار في الانبطاح، واختبارات الحركة المتكررة لتصنيف الألم.",
        },
        "rehab": {
            "en": "Train trunk motor control, progress loading gradually, and teach movement rather than rest.",
            "ar": "تدريب التحكم الحركي في الجذع، والتدرج في التحميل، والتعليم على الحركة بدلًا من الراحة.",
        },
    },
    "cervical": {
        "structures": {
            "en": "Cervical vertebrae C1 to C7, discs, facet joints, nerve roots, vertebral artery, deep neck flexors.",
            "ar": "الفقرات العنقية من C1 إلى C7، والأقراص، والمفاصل الوجيهية، والجذور العصبية، والشريان الفقري، ومثنيات الرقبة العميقة.",
        },
        "tests": {
            "en": "Spurling and distraction for nerve root irritation, upper limb tension tests for the nerves, Sharp-Purser for instability.",
            "ar": "Spurling وDistraction لتهيج الجذر العصبي، واختبارات شد الطرف العلوي للأعصاب، وSharp-Purser لعدم الاستقرار.",
        },
        "rehab": {
            "en": "Train the deep neck flexors, correct head posture, and manage neck pain and cervicogenic headache.",
            "ar": "تدريب مثنيات الرقبة العميقة، وتصحيح وضع الرأس، وإدارة ألم الرقبة والصداع العنقي.",
        },
    },
    "ankle": {
        "structures": {
            "en": "Talocrural and subtalar joints, lateral ligaments (ATFL, CFL), deltoid ligament, Achilles tendon.",
            "ar": "مفصل الكاحل والمفصل تحت الكاحل، والرباطان الجانبيان (ATFL وCFL)، والرباط الدالي (Deltoid)، ووتر أخيل.",
        },
        "tests": {
            "en": "Anterior drawer and talar tilt for the lateral ligaments, Thompson for the Achilles tendon, windlass for the foot arch.",
            "ar": "Anterior drawer وTalar tilt للرباطين الجانبيين، وThompson لوتر أخيل، وWindlass لقوس القدم.",
        },
        "rehab": {
            "en": "Train balance and proprioception, strengthen the ankle dorsiflexors, and return to running and jumping in stages.",
            "ar": "تدريب التوازن والحس العميق، وتقوية باسطات الكاحل، والعودة المتدرجة إلى الجري والقفز.",
        },
    },
    "neuro": {
        "structures": {
            "en": "Corticospinal pathway, spinal cord levels, and the common peripheral nerves: peroneal, median, ulnar and radial.",
            "ar": "المسار القشري الشوكي، ومستويات الحبل الشوكي، والأعصاب الطرفية الشائعة: الشظوي والمتوسط والزندي والكعبري.",
        },
        "tests": {
            "en": "Babinski and clonus for the upper motor neurone, Romberg for proprioception, ASIA for the cord level, ten-metre walk for speed.",
            "ar": "Babinski والرجفان للعصبون الحركي العلوي، وRomberg للحس العميق، وASIA لتحديد مستوى الإصابة، ومشي عشرة أمتار للسرعة.",
        },
        "rehab": {
            "en": "Task-specific practice, external cues in Parkinson's, pressure relief in spinal cord injury, vital capacity tracking in Guillain-Barre.",
            "ar": "تدريب على مهام محددة، وإشارات خارجية في باركنسون، وتفريغ الضغط في إصابات الحبل الشوكي، ومتابعة السعة الحيوية في جيلان-باري.",
        },
    },
}


def main() -> None:
    OUT.write_text(json.dumps(FACTS, ensure_ascii=False, indent=1) + "\n", encoding="utf8")
    rows = sum(len(value) for value in FACTS.values())
    print(f"keyfacts.json: {len(FACTS)} regions, {rows} rows")


if __name__ == "__main__":
    main()
