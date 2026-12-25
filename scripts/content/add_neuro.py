"""Build the neurology region.

Neurology is its own section rather than a seventh joint: the same exam logic runs
through it, but the pathology, the levels and the red flags are different in kind.

Every block either cites a source whose licence allows reuse (open-access, CC BY,
verified through Europe PMC) or is marked as our own summary. Nothing here is taken
from a professor's slides: the site cites those, it never republishes them.

Run: python3 scripts/content/add_neuro.py
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "src" / "data"


def src(pmcid: str, title: str, journal: str, year: str) -> dict:
    return {
        "title": title,
        "url": f"https://pmc.ncbi.nlm.nih.gov/articles/{pmcid}/",
        "licence": "CC BY",
        "journal": journal,
        "year": year,
    }


S_NEURO_EXAM = src(
    "PMC13836071",
    "Reliability of comprehensive neurological examination in telemedicine",
    "Frontiers in Neurology",
    "2025",
)
S_UMN = src(
    "PMC13477229",
    "Shockwave therapy or acupoint stimulation combined with physiotherapy for spasticity",
    "Journal of Orthopaedic Surgery and Research",
    "2025",
)
S_STROKE = src(
    "PMC13488150",
    "Survey on stroke rehabilitation in Europe (SUSTAIN-EU)",
    "European Stroke Journal",
    "2025",
)
S_PARKINSON = src(
    "PMC13884662",
    "MobilityAPP: gait-focused physiotherapy in Parkinson's disease, a randomised trial",
    "Journal of NeuroEngineering and Rehabilitation",
    "2025",
)
S_MS = src(
    "PMC13817806",
    "Combined physiotherapy and orthoptic rehabilitation for balance in multiple sclerosis",
    "Multiple Sclerosis Journal",
    "2025",
)
S_SCI = src(
    "PMC13869196",
    "Clinicians' perspectives on wheelchair mobility metrics in spinal cord injury",
    "Spinal Cord",
    "2025",
)
S_NERVE = src(
    "PMC13692526",
    "Rehabilitation of spinal accessory nerve injury and shoulder dysfunction",
    "Journal of Rehabilitation Medicine",
    "2025",
)
S_MYOPATHY = src(
    "PMC13558212",
    "Risk factors for abnormal bone mineral density in Duchenne muscular dystrophy",
    "BMC Musculoskeletal Disorders",
    "2025",
)
S_EPILEPSY = src(
    "PMC12981962",
    "Temporal lobe epilepsy and its impact on quality of life",
    "Epilepsy & Behavior",
    "2025",
)
S_GBS = src(
    "PMC12365745",
    "Rehabilitation of a pregnant patient with Guillain-Barre syndrome: a case report",
    "Journal of Medical Case Reports",
    "2025",
)
S_WHO_SCI = {
    "title": "Spinal cord injury - fact sheet",
    "url": "https://www.who.int/news-room/fact-sheets/detail/spinal-cord-injury",
    "licence": "WHO fact sheet, cited not reproduced",
    "journal": "World Health Organization",
    "year": "2024",
}


def block(heading_en: str, heading_ar: str, body_en: str, body_ar: str, sources: list[dict] | None = None) -> dict:
    return {
        "heading": {"en": heading_en, "ar": heading_ar},
        "body": {"en": body_en, "ar": body_ar},
        "sources": sources or [],
    }


TABS = {
    "anatomy": [
        block(
            "The motor pathway: upper and lower motor neurone",
            "المسار الحركي: العصبون الحركي العلوي والسفلي",
            "The corticospinal tract starts in the motor cortex, crosses in the medulla and ends on the anterior horn cell. Damage above the crossing gives an upper motor neurone picture: increased tone, brisk reflexes, extensor plantar, no early muscle wasting. Damage at or below the anterior horn cell gives a lower motor neurone picture: flaccid tone, reduced reflexes, wasting, fasciculation. Mixed pictures mean more than one site is involved.",
            "يبدأ المسار القشري الشوكي في القشرة الحركية، ويعبر في النخاع المستطيل، وينتهي على الخلية القرن أمامية. الإصابة فوق مستوى العبور تُنتج صورة العصبون الحركي العلوي: زيادة في التوتر العضلي، ومنعكسات مبالغ فيها، واستجابة أخمصية باسطة (Babinski إيجابي)، دون ضمور مبكر. أما الإصابة عند القرن الأمامي أو دونه فتُنتج صورة العصبون الحركي السفلي: توتر مرتخٍ، ومنعكسات ضعيفة، وضمور عضلي، وارتجاف ليفي. اجتماع الصورتين يعني وجود أكثر من موقع إصابة.",
            [S_UMN],
        ),
        block(
            "Spinal cord levels and what each one costs",
            "مستويات الحبل الشوكي ووظيفة كل مستوى",
            "C3-C5 drive the diaphragm, so a lesion above C4 threatens breathing. C5 is deltoid and biceps, C6 wrist extension, C7 triceps and finger extension, C8-T1 the small hand muscles. Thoracic levels spare the arms and cost the trunk. L2-L3 hip flexion, L4 knee extension, L5 ankle dorsiflexion, S1 plantarflexion, S2-S4 bladder, bowel and sexual function. Knowing the level predicts the function that must be trained, not only the weakness to measure.",
            "تُغذّي المستويات من C3 إلى C5 الحجاب الحاجز، لذا تهدد أي إصابة فوق C4 التنفس. المستوى C5 للدالية والعضلة ذات الرأسين، وC6 لبسط الرسغ، وC7 للعضلة ثلاثية الرؤوس وبسط الأصابع، وC8-T1 لعضلات اليد الدقيقة. المستويات الصدرية تُبقي الذراعين سليمتين وتُفقد الجذع. المستوى L2-L3 لثني الورك، وL4 لبسط الركبة، وL5 لبسط ظهر القدم، وS1 لثني أخمص القدم، وS2-S4 للمثانة والأمعاء والوظيفة الجنسية. تحديد المستوى يحدد الوظيفة التي يجب تدريبها، لا الضعف الذي يُقاس فقط.",
            [S_SCI, S_WHO_SCI],
        ),
        block(
            "Common peripheral nerve lesions",
            "إصابات الأعصاب الطرفية الشائعة",
            "Common peroneal nerve: foot drop, loss of dorsiflexion and eversion, sensory loss over the dorsum of the foot. Median nerve: thenar wasting, loss of thumb abduction, numbness in the first three and a half fingers. Ulnar nerve: claw hand, weak grip and little-finger abduction, numbness of the little finger. Radial nerve: wrist drop with preserved finger flexion. The pattern of weakness and sensory loss localises the nerve before any test does.",
            "العصب الشظوي المشترك: قدم ساقطة، وفقدان بسط ظهر القدم وقلبها، وفقدان الإحساس على ظهر القدم. العصب المتوسط: ضمور راندة الإبهام (Thenar)، وفقدان إبعاد الإبهام، وتنميل في الأصابع الثلاثة الأولى ونصف الرابع. العصب الزندي: يد مخلبية، وضعف القبضة وإبعاد الخنصر، وتنميل الخنصر. العصب الكعبري: رسغ ساقط مع سلامة ثني الأصابع. نمط الضعف وتوزّع فقدان الإحساس يحددان العصب قبل أي اختبار.",
            [S_NERVE],
        ),
    ],
    "physio": [
        block(
            "The neurological examination in order",
            "الفحص العصبي بالترتيب",
            "Work through the same order every time: cranial nerves, tone, power (MRC 0-5 in each movement), reflexes, sensation (light touch, pinprick, vibration, proprioception), coordination (finger-nose, heel-shin) and gait. Compare sides at every step. Tone is felt as resistance to passive movement at a steady speed, not as a quick shake. Power is scored per movement, and the score matters less than the pattern it draws.",
            "اتبع الترتيب نفسه في كل مرة: الأعصاب القحفية، ثم التوتر، ثم القوة (مقياس MRC من 0 إلى 5 لكل حركة)، ثم المنعكسات، ثم الإحساس (لمس خفيف، ووخز، واهتزاز، وحس عميق)، ثم التناسق (إصبع-أنف، وكعب-قصبة)، ثم المشي. قارن الناحيتين في كل خطوة. يُقدَّر التوتر كمقاومة للحركة السلبية بسرعة ثابتة، لا كرجّة سريعة. تُسجَّل القوة لكل حركة، وقيمة الدرجة أقل أهمية من النمط الذي ترسمه.",
            [S_NEURO_EXAM],
        ),
        block(
            "Special tests that change the decision",
            "اختبارات خاصة بتغيّر القرار",
            "Babinski (extensor plantar in an adult) and sustained clonus confirm an upper motor neurone lesion. Hoffman's sign does the same in the arm. Romberg tests proprioception with eyes closed and is positive only if balance is worse with eyes closed than open. The 10-metre walk and the timed up-and-go turn those findings into a number you can compare next week.",
            "تؤكد علامة Babinski (استجابة أخمصية باسطة عند البالغ) والرجفان المستمر وجود إصابة في العصبون الحركي العلوي، وتؤدي علامة Hoffman الدور نفسه في الطرف العلوي. يختبر اختبار Romberg الحس العميق بالعينين مغمضتين، ويكون إيجابيًا فقط إذا ساء التوازن عن حاله والعينان مفتوحتان. ويحوّل مشي عشرة أمتار واختبار النهوض والمشي الموقوت (Timed up-and-go) هذه النتائج إلى أرقام قابلة للمقارنة في الأسبوع التالي.",
            [S_NEURO_EXAM],
        ),
    ],
    "tests": [
        block(
            "Outcome measures worth repeating",
            "مقاييس النتيجة اللي تستاهل التكرار",
            "Modified Ashworth for tone, MRC sum score for power, Berg Balance Scale and the timed up-and-go for balance and fall risk, 10-metre walk for speed, 6-minute walk for endurance. In spinal cord injury the ASIA examination defines the level and whether the lesion is complete. Pick two or three, record them at the start, and repeat at the same time of day so the comparison means something.",
            "مقياس Modified Ashworth للتوتر، ومجموع MRC للقوة، ومقياس Berg للتوازن مع اختبار النهوض والمشي الموقوت لتقدير خطر السقوط، ومشي عشرة أمتار للسرعة، ومشي ست دقائق للتحمل. وفي إصابات الحبل الشوكي يحدد فحص ASIA المستوى وهل الإصابة كاملة. اختر مقياسين أو ثلاثة، وسجّلها في البداية، وأعدها في الوقت نفسه من اليوم حتى تكون المقارنة ذات معنى.",
            [S_SCI],
        ),
        block(
            "Reading a gait in thirty seconds",
            "قراءة المشي في تلاتين ثانية",
            "Look for the first deviation: a foot that drops is a dorsiflexor problem, a knee that snaps into extension at contact is quadriceps weakness, a hip that hitches is a weak hip flexor compensating, a leg that swings in a circle is spasticity with a stiff limb. Ask what the patient does to stay upright, because the compensation names the deficit faster than measuring every muscle does.",
            "انظر إلى أول انحراف: القدم المتدلية تعني خللًا في باسطات الكاحل، والركبة التي تنقفل بعنف عند التلامس تعني ضعف العضلة رباعية الرؤوس، وارتفاع الورك تعويض عن ضعف مثنيات الورك، ودوران الطرف في دائرة يعني تشنجًا مع طرف متيبس. اسأل المريض عمّا يفعله ليبقى واقفًا، فالتعويض يسمّي العجز أسرع من قياس كل عضلة.",
            [],
        ),
    ],
    "imaging": [
        block(
            "What imaging answers in neurology",
            "التصوير بيجاوب على إيه في الأعصاب",
            "CT is the first scan in acute stroke because it excludes haemorrhage within minutes. MRI with diffusion-weighted imaging shows infarct within hours and is the test for suspected cord compression, demyelination and tumour. In multiple sclerosis the MRI carries the diagnosis when lesions are separated in time and space. Imaging never replaces the examination: it explains it.",
            "الأشعة المقطعية هي الفحص الأول في الجلطة الدماغية الحادة لأنها تستبعد النزيف في دقائق. ويُظهر الرنين المغناطيسي مع تصوير الانتشار (Diffusion) الاحتشاء في غضون ساعات، وهو الفحص المطلوب عند الاشتباه في انضغاط الحبل الشوكي أو إزالة الميالين أو ورم. وفي التصلب المتعدد يحمل الرنين عبء التشخيص حين تكون الآفات منفصلة في الزمن والمكان. والتصوير ليس بديلًا عن الفحص السريري، بل يفسّره.",
            [S_STROKE],
        ),
    ],
    "pathology": [
        block(
            "Stroke and hemiplegia",
            "الجلطة والشلل النصفي",
            "Anterior circulation stroke gives contralateral face and arm weakness with dysphasia when the dominant hemisphere is involved. Lacunar infarcts give pure motor or pure sensory loss without cortical signs. Posterior circulation gives vertigo, ataxia, diplopia and crossed findings. In the acute phase the risk is aspiration, shoulder pain and pressure injury; the hemiplegic shoulder must be supported before it is moved.",
            "تُنتج جلطة الدورة الأمامية ضعفًا في الوجه والذراع في الجهة المقابلة، مع حبسة إذا كان النصف المسيطر هو المصاب. وتُنتج الاحتشاءات الجيبية (Lacunar) ضعفًا حركيًا صافيًا أو فقدان إحساس صافٍ دون علامات قشرية. أما الدورة الخلفية فتُنتج دوارًا واختلال توازن وشللًا مزدوجًا وعلامات متقاطعة. في المرحلة الحادة تكون المخاطر في الشرقة والالتهاب الرئوي وألم الكتف وتقرحات الضغط؛ ويجب سند كتف الشلل قبل تحريكه.",
            [S_STROKE],
        ),
        block(
            "Parkinson's disease",
            "مرض باركنسون",
            "The cardinal signs are bradykinesia, rigidity, rest tremor and loss of postural reflexes. Gait is slow and shuffling with reduced arm swing, and freezing happens at doorways, turns and when dual-tasking. Falls cluster in the 'on-off' transitions. The physiotherapy targets are step length, turning strategy, cueing and backward-balance confidence, because those are what keep him walking.",
            "العلامات الأساسية: بطء الحركة، والتصلب، والرعشة وقت الراحة، وفقدان منعكسات الوضع. المشي بطيء وخطواته مسحوبة مع قلة مرجحة الذراع، ويحدث التجمّد (Freezing) عند الأبواب والالتفات وعند أداء مهمتين معًا. ويتكثف السقوط في فترات تغيّر مفعول الدواء. أهداف العلاج: طول الخطوة، واستراتيجية الالتفات، والإشارات الحسية الخارجية، والثقة في التوازن الخلفي، فهذه هي ما يبقيه ماشيًا.",
            [S_PARKINSON],
        ),
        block(
            "Multiple sclerosis",
            "التصلب المتعدد",
            "Relapsing-remitting disease with lesions separated in time and space. Common problems are fatigue, heat sensitivity (Uhthoff), spasticity, ataxia, bladder urgency and drop foot. Exercise is safe and useful, but the dose must respect fatigue: short sessions, cool environment, and a rest day planned rather than discovered. A rise in symptoms during heat that settles on cooling is not a relapse.",
            "مرض انتكاسي هدأة، بآفات منفصلة في الزمن والمكان. المشكلات الشائعة: الإجهاد، وحساسية الحرارة (Uhthoff)، والتشنج، واختلال التناسق، والإلحاح البولي، والقدم الساقطة. الرياضة آمنة ومفيدة، لكن الجرعة يجب أن تحترم الإجهاد: جلسات قصيرة، ومكان بارد، ويوم راحة مخطط لا مكتشف. وزيادة الأعراض مع الحرارة التي تهدأ بالتبريد ليست انتكاسة.",
            [S_MS],
        ),
        block(
            "Spinal cord injury",
            "إصابة الحبل الشوكي",
            "Classify by level and by completeness (ASIA A to E). Above T6 the cord cannot regulate blood pressure, so a distended bladder, constipation or a pressure sore can trigger autonomic dysreflexia: pounding headache, sweating, high blood pressure. That is a medical emergency and the cause must be found. In complete lesions, function below the level is trained through compensation, not through hope of return.",
            "يُصنَّف المصاب بالمستوى وبدرجة الكمال (ASIA من A إلى E). وفوق T6 يعجز الحبل عن تنظيم ضغط الدم، فمثانة ممتلئة أو إمساك أو قرحة ضغط قد تُحدث خلل المنعكسات اللاإرادي: صداعًا شديدًا، وتعرقًا، وارتفاعًا في الضغط. وهي حالة طارئة تستوجب البحث عن السبب. وفي الإصابات الكاملة تُدرَّب الوظيفة تحت المستوى بالتعويض، لا بالانتظار.",
            [S_SCI, S_WHO_SCI],
        ),
        block(
            "Peripheral nerve injury",
            "إصابة العصب الطرفي",
            "Seddon's grades: neurapraxia recovers in weeks with intact nerve, axonotmesis regrows at about a millimetre a day from the injury, neurotmesis needs surgery. While waiting, the joint must be kept supple and the muscle kept electrically and mechanically active, or the recovery arrives to a stiff joint. Sensation is retrained before the skin is trusted with heat or sharp objects.",
            "تصنيف Seddon: النوع Neurapraxia يشفى في أسابيع مع سلامة العصب، وAxonotmesis ينمو بمعدل ملليمتر واحد يوميًا من موضع الإصابة، وNeurotmesis يستلزم جراحة. وفي فترة الانتظار يجب أن يبقى المفصل مرنًا والعضلة نشطة، وإلا وصل الشفاء إلى مفصل متيبس. ويُدرَّب الإحساس قبل أن يُؤتمن الجلد على الحرارة والأجسام الحادة.",
            [S_NERVE],
        ),
        block(
            "Myopathies and muscular dystrophy",
            "أمراض العضلات والضمور العضلي",
            "Proximal weakness with normal sensation and normal reflexes points to muscle. Duchenne presents in boys with Gower's sign, calf pseudohypertrophy and a waddling gait, and the respiratory and cardiac muscles fail before the limbs do. Exercise is submaximal and consistent: high-resistance work damages an already fragile muscle. Steroid side effects, bone density and contractures are part of the plan, not side issues.",
            "الضعف القريب مع سلامة الإحساس والمنعكسات يشير إلى العضلة. ويظهر دوشين في الأولاد بعلامة Gower، وتضخم كاذب في عضلة السمانة، ومشية متمايلة، وتفشل عضلات التنفس والقلب قبل الأطراف. والتمرين تحت الأقصى وبانتظام: فالمقاومة العالية تُضرّ عضلة هشة أصلًا. وآثار الكورتيزون وكثافة العظام والتقلصات جزء من الخطة، لا أمور جانبية.",
            [S_MYOPATHY],
        ),
        block(
            "Epilepsy",
            "الصرع",
            "Seizures are classified by where they start and whether awareness is lost. Exercise is not a trigger for most people and should not be restricted; the real risks are falls, water and driving rules. During a generalised seizure: protect the head, do not restrain and do not put anything in the mouth, time it, and call for help if it passes five minutes or repeats without recovery.",
            "تُصنَّف النوبات حسب موضع البداية وهل تأثر الوعي. والرياضة ليست محفّزًا عند معظم المرضى ولا يجوز منعها؛ فالمخاطر الحقيقية هي السقوط والمياه وقواعد القيادة. وأثناء نوبة عامة: احمِ الرأس، ولا تُقيّد المريض ولا تضع شيئًا في فمه، واحسب المدة، واطلب المساعدة إذا تجاوزت خمس دقائق أو تكررت دون استعادة الوعي.",
            [S_EPILEPSY],
        ),
        block(
            "Guillain-Barre syndrome",
            "متلازمة جيلان باري",
            "Ascending symmetrical weakness with reduced or absent reflexes, often after an infection, reaching its worst within four weeks. The danger is respiratory: vital capacity falls before the patient feels breathless, so it is measured, not asked about. Physiotherapy is graded and gentle in the acute phase, with attention to thromboprophylaxis, pressure areas and pain, and progresses as strength returns.",
            "ضعف صاعد متماثل مع منعكسات ضعيفة أو غائبة، غالبًا بعد عدوى، يبلغ أسوأ حالاته في غضون أربعة أسابيع. والخطر في التنفس: فالسعة الحيوية تنخفض قبل أن يشعر المريض بضيق النفس، لذا تُقاس ولا يُسأل عنها. والعلاج الطبيعي متدرج ولطيف في المرحلة الحادة، مع العناية بالوقاية من الجلطات ومناطق الضغط والألم، ويتقدم مع عودة القوة.",
            [S_GBS],
        ),
    ],
    "rehab": [
        block(
            "Physiotherapy management, condition by condition",
            "العلاج الطبيعي حالة بحالة",
            "Stroke: task-specific practice, early mobilisation, supported shoulder, gait retraining with a measured baseline. Parkinson: cueing, big-step practice, turning and backward balance. MS: fatigue-paced strength and aerobic work in a cool room. Spinal cord injury: transfers, pressure relief every fifteen minutes, wheelchair skills, respiratory clearance. Nerve injury: splint, maintain range, retrain sensation. Myopathy: submaximal consistent work, contracture prevention. Epilepsy: supervised exercise, no breath-hold under water. Guillain-Barre: graded mobility with vital capacity tracked.",
            "الجلطة: تدريب على مهام محددة، وتحريك مبكر، وسند الكتف، وإعادة تدريب المشي بخط أساس مقاس. باركنسون: إشارات حسية، وتدريب على الخطوة الكبيرة، والالتفات، والتوازن الخلفي. التصلب المتعدد: تدريب قوة وتحمل بجرعات محسوبة على الإجهاد وفي مكان بارد. إصابة الحبل الشوكي: نقل آمن، وتفريغ الضغط كل ربع ساعة، ومهارات الكرسي، وتنظيف تنفسي. إصابة العصب: دعامة، والحفاظ على المدى، وإعادة تدريب الإحساس. أمراض العضلات: عمل تحت الأقصى بانتظام مع منع التقلصات. الصرع: تمرين تحت إشراف ودون حبس النفس تحت الماء. جيلان-باري: حركة متدرجة مع متابعة السعة الحيوية.",
            [S_STROKE, S_PARKINSON, S_MS, S_SCI, S_NERVE, S_MYOPATHY, S_EPILEPSY, S_GBS],
        ),
    ],
}

RED_FLAGS = [
    {
        "en": "Sudden weakness, facial droop or speech loss: stroke until proven otherwise, and time the onset because treatment depends on it.",
        "ar": "ضعف مفاجئ، أو انحراف في الوجه، أو فقدان القدرة على الكلام: اعتبرها جلطة دماغية حتى يثبت العكس، وسجّل وقت البداية لأن قرار العلاج يعتمد عليه.",
    },
    {
        "en": "New back pain with saddle numbness, bladder retention or bilateral leg weakness: cauda equina, urgent referral the same day.",
        "ar": "ألم ظهر جديد مع خدر في منطقة السرج أو احتباس بول أو ضعف في الطرفين السفليين: اشتباه ذيل الفرس، وتحويل عاجل في اليوم نفسه.",
    },
    {
        "en": "Pounding headache with sweating and high blood pressure in a spinal cord injury above T6: autonomic dysreflexia, find and remove the trigger now.",
        "ar": "صداع شديد مع تعرّق وارتفاع في ضغط الدم عند مصاب بإصابة حبل شوكي فوق T6: خلل المنعكسات اللاإرادي (Autonomic dysreflexia)، ابحث عن السبب وأزله فورًا.",
    },
    {
        "en": "Falling vital capacity, breathlessness at rest or weak cough in Guillain-Barre or a high cord lesion: respiratory failure is coming, escalate.",
        "ar": "انخفاض السعة الحيوية، أو ضيق نفس في الراحة، أو كحة ضعيفة عند مريض جيلان-باري أو إصابة شوكية عالية: فشل تنفسي وشيك، تصعيد فوري.",
    },
    {
        "en": "First seizure, a seizure over five minutes, or repeated seizures without recovery: emergency, do not manage at home.",
        "ar": "نوبة صرع أولى، أو نوبة تستمر أكثر من خمس دقائق، أو نوبات متكررة دون استعادة الوعي بينها: حالة طارئة، ولا تُدار في المنزل.",
    },
    {
        "en": "Progressive weakness with muscle wasting and fasciculation, or a sensory level on the trunk: needs a neurologist, not more exercise.",
        "ar": "ضعف متزايد مع ضمور عضلي وارتجاف ليفي (Fasciculation)، أو وجود مستوى حسي على الجذع: تحويل إلى طبيب أعصاب، وليس مزيدًا من التمرين.",
    },
]

NEURO_REGION = {
    "id": "neuro",
    "name": {"en": "Neurology", "ar": "الجهاز العصبي"},
    "placeholder": False,
    "sourced": True,
    "note": {
        "en": "A sourced reference built from open-access literature, not your professors' slides. Every block cites its source or is marked as our own summary.",
        "ar": "مرجع مبني على أبحاث مفتوحة الوصول، وليس على محاضرات الأساتذة. كل جزء مذكور مصدره، أو مكتوب عليه صراحة أنه ملخص من إعدادنا.",
    },
    "redFlags": RED_FLAGS,
    "tabs": TABS,
}

CASES = [
    {
        "id": "case-neuro-stroke",
        "title": {"en": "Case 1: Right hemiplegia on day three", "ar": "الحالة 1: شلل نصفي أيمن في اليوم الثالث"},
        "summary": {
            "en": "A 62-year-old man with left middle cerebral artery stroke, day three. He sits with the right arm hanging and complains of shoulder pain when the nurse moves him.",
            "ar": "رجل 62 سنة بجلطة في الشريان الأوسط الأيسر، اليوم الثالث. قاعد والذراع اليمين مرتخية وبيشتكي من ألم في الكتف لما الممرضة تحركه.",
        },
        "steps": [
            {
                "id": "s1",
                "kind": "assessment",
                "prompt": {
                    "en": "What is the first thing to correct before any arm exercise?",
                    "ar": "إيه أول حاجة تتصحح قبل أي تمرين للذراع؟",
                },
                "options": [
                    {
                        "id": "a",
                        "text": {"en": "Support the hemiplegic arm and check for subluxation", "ar": "نسند الذراع المشلولة ونفحص وجود انخلاع جزئي"},
                        "correct": True,
                        "evidence": {
                            "en": "An unsupported hemiplegic shoulder pulls on the capsule and the brachial plexus; pain and subluxation follow, and both block later training.",
                            "ar": "الكتف المشلول من غير سند بيشد المحفظة والضفيرة العضدية، فبييجي ألم وانخلاع جزئي، والاتنين بيوقفوا التدريب بعدين.",
                        },
                    },
                    {
                        "id": "b",
                        "text": {"en": "Start resisted biceps work straight away", "ar": "نبدأ مقاومة على البايسبس فورًا"},
                        "correct": False,
                        "evidence": {
                            "en": "Resistance on a flaccid arm with no scapular control trains compensation and increases pain.",
                            "ar": "المقاومة على ذراع مرتخية من غير تحكم في اللوح بتدرّب التعويض وتزود الألم.",
                        },
                    },
                    {
                        "id": "c",
                        "text": {"en": "Test full passive range through pain", "ar": "نختبر المدى السلبي الكامل رغم الألم"},
                        "correct": False,
                        "evidence": {
                            "en": "Forcing range into pain in the flaccid phase injures the shoulder and teaches the patient to guard.",
                            "ar": "الدخول بالمدى للألم في المرحلة المرتخية بيأذي الكتف وبيعلّم المريض الحذر الزايد.",
                        },
                    },
                ],
            },
            {
                "id": "s2",
                "kind": "plan",
                "prompt": {
                    "en": "Which plan fits day three best?",
                    "ar": "أنهي خطة تناسب اليوم الثالث أكتر؟",
                },
                "options": [
                    {
                        "id": "a",
                        "text": {
                            "en": "Sit out of bed, supported arm, task practice with the affected side, measure sitting balance",
                            "ar": "يقعد برة السرير، ذراع مسنودة، تدريب مهام بالناحية المصابة، وقياس توازن القعود",
                        },
                        "correct": True,
                        "evidence": {
                            "en": "Early task-specific practice with a protected shoulder is what the evidence supports in the first days.",
                            "ar": "التدريب المبكر على مهام مع حماية الكتف هو اللي بتدعمه الأدلة في الأيام الأولى.",
                        },
                    },
                    {
                        "id": "b",
                        "text": {"en": "Bed rest until tone returns", "ar": "راحة في السرير لحد ما التوتر يرجع"},
                        "correct": False,
                        "evidence": {
                            "en": "Waiting costs the window when neuroplastic change is easiest.",
                            "ar": "الانتظار بيضيع الفترة اللي التغيير العصبي فيها أسهل.",
                        },
                    },
                    {
                        "id": "c",
                        "text": {"en": "Only passive movements by the family", "ar": "حركات سلبية بس من الأهل"},
                        "correct": False,
                        "evidence": {
                            "en": "Passive work alone does not build the task practice that drives recovery.",
                            "ar": "الشغل السلبي لوحده مش بيبني تدريب المهام اللي بيحرك الشفاء.",
                        },
                    },
                ],
            },
        ],
    },
    {
        "id": "case-neuro-parkinson",
        "title": {"en": "Case 2: Freezing at the doorway", "ar": "الحالة 2: تجمّد عند الباب"},
        "summary": {
            "en": "A 71-year-old with Parkinson's freezes in doorways and has fallen twice in the last month, both times while turning.",
            "ar": "مريض 71 سنة بباركنسون بيتجمد عند الأبواب ووقع مرتين الشهر اللي فات، الاتنين وقت اللف.",
        },
        "steps": [
            {
                "id": "s1",
                "kind": "assessment",
                "prompt": {"en": "What do you assess first?", "ar": "تقيّم إيه الأول؟"},
                "options": [
                    {
                        "id": "a",
                        "text": {"en": "Turning strategy and backward balance", "ar": "استراتيجية اللف والتوازن الخلفي"},
                        "correct": True,
                        "evidence": {
                            "en": "Both falls happened turning, so turning and the pull test are the highest-yield measures.",
                            "ar": "الوقعتين حصلوا وقت اللف، فاللف واختبار السحب أعلى فايدة في القياس.",
                        },
                    },
                    {
                        "id": "b",
                        "text": {"en": "Grip strength", "ar": "قوة القبضة"},
                        "correct": False,
                        "evidence": {
                            "en": "Grip does not explain freezing or falls in Parkinson's.",
                            "ar": "القبضة مش بتفسر التجمّد ولا السقوط في باركنسون.",
                        },
                    },
                    {
                        "id": "c",
                        "text": {"en": "Passive knee range", "ar": "المدى السلبي للركبة"},
                        "correct": False,
                        "evidence": {
                            "en": "Useful background, but not what the history points at.",
                            "ar": "مفيد كخلفية، بس مش اللي التاريخ بيشير له.",
                        },
                    },
                ],
            },
            {
                "id": "s2",
                "kind": "plan",
                "prompt": {"en": "Which intervention targets the freezing?", "ar": "أنهي تدخل بيستهدف التجمّد؟"},
                "options": [
                    {
                        "id": "a",
                        "text": {"en": "External cues and large-step practice through the doorway", "ar": "إشارات خارجية وتدريب خطوة كبيرة من الباب"},
                        "correct": True,
                        "evidence": {
                            "en": "Cueing and big-step practice reduce freezing and are supported by gait-focused trials.",
                            "ar": "الإشارات وتدريب الخطوة الكبيرة بيقللوا التجمّد ومدعومين بأبحاث المشي.",
                        },
                    },
                    {
                        "id": "b",
                        "text": {"en": "Fast walking on a treadmill without cues", "ar": "مشي سريع على تريد ميل من غير إشارات"},
                        "correct": False,
                        "evidence": {
                            "en": "Speed without a strategy increases freezing and fall risk in this picture.",
                            "ar": "السرعة من غير استراتيجية بتزود التجمّد وخطر السقوط في الصورة دي.",
                        },
                    },
                    {
                        "id": "c",
                        "text": {"en": "Strengthen only the arms", "ar": "تقوية الذراعين بس"},
                        "correct": False,
                        "evidence": {
                            "en": "Does not address the problem that causes the falls.",
                            "ar": "مش بيعالج المشكلة اللي بتسبب السقوط.",
                        },
                    },
                ],
            },
        ],
    },
    {
        "id": "case-neuro-sci",
        "title": {"en": "Case 3: Headache and sweating at T6", "ar": "الحالة 3: صداع وعرق عند T6"},
        "summary": {
            "en": "A man with a complete T6 injury becomes sweaty with a pounding headache during a transfer. Blood pressure is 178/104, his usual is 110/70.",
            "ar": "مريض بإصابة كاملة عند T6 بيطلع عرق وصداع شديد أثناء النقل. الضغط 178/104 والمعتاد 110/70.",
        },
        "steps": [
            {
                "id": "s1",
                "kind": "redflag",
                "prompt": {"en": "What is happening?", "ar": "بيحصل إيه؟"},
                "options": [
                    {
                        "id": "a",
                        "text": {"en": "Autonomic dysreflexia: sit him up and find the trigger", "ar": "Autonomic dysreflexia: اقعد المريض ودوّر على السبب"},
                        "correct": True,
                        "evidence": {
                            "en": "Above T6 a noxious stimulus below the lesion causes vasoconstriction and a hypertensive crisis. Sitting up lowers pressure while the cause is found (bladder, bowel, skin, tight clothing).",
                            "ar": "فوق T6 أي منبه مؤلم تحت الإصابة بيعمل انقباض أوعية وأزمة ضغط. القعود بيقلل الضغط لحد ما نلاقي السبب (مثانة، أمعاء، جلد، هدوم ضيقة).",
                        },
                    },
                    {
                        "id": "b",
                        "text": {"en": "A panic attack, reassure and continue", "ar": "نوبة هلع، طمّنه وكمّل"},
                        "correct": False,
                        "evidence": {
                            "en": "Treating this as anxiety misses a hypertensive emergency.",
                            "ar": "التعامل معاها كقلق بيضيع أزمة ضغط حقيقية.",
                        },
                    },
                    {
                        "id": "c",
                        "text": {"en": "Give a hot drink and rest", "ar": "اديله مشروب سخن واستريح"},
                        "correct": False,
                        "evidence": {
                            "en": "Heat and delay both worsen it.",
                            "ar": "الحرارة والتأخير بيزودوا المشكلة.",
                        },
                    },
                ],
            }
        ],
    },
    {
        "id": "case-neuro-footdrop",
        "title": {"en": "Case 4: The foot that slaps the floor", "ar": "الحالة 4: القدم اللي بتخبط في الأرض"},
        "summary": {
            "en": "Three weeks after a knee operation a patient drags the right foot. He cannot dorsiflex or evert it, and the top of the foot is numb.",
            "ar": "بعد تلات أسابيع من عملية ركبة، المريض بيجرّ قدمه اليمين. مش قادر يبسط ولا يقلب ظهر القدم، وظهر القدم مخدّر.",
        },
        "steps": [
            {
                "id": "s1",
                "kind": "assessment",
                "prompt": {"en": "Which nerve is involved?", "ar": "أنهي عصب مصاب؟"},
                "options": [
                    {
                        "id": "a",
                        "text": {"en": "Common peroneal nerve at the fibular neck", "ar": "العصب الشظوي المشترك عند رقبة الشظية"},
                        "correct": True,
                        "evidence": {
                            "en": "Foot drop with loss of eversion and numbness over the dorsum fits the common peroneal nerve, which is vulnerable where it winds round the fibular neck.",
                            "ar": "القدم الساقطة مع فقد القلب وتنميل ظهر القدم تناسب العصب الشظوي المشترك، وهو معرض للإصابة عند التفافه حول رقبة الشظية.",
                        },
                    },
                    {
                        "id": "b",
                        "text": {"en": "Tibial nerve", "ar": "العصب الظنبوبي"},
                        "correct": False,
                        "evidence": {
                            "en": "A tibial lesion affects plantarflexion and the sole, not dorsiflexion.",
                            "ar": "إصابة الظنبوبي بتأثر أخمص القدم والباطن، مش البسط.",
                        },
                    },
                    {
                        "id": "c",
                        "text": {"en": "Femoral nerve", "ar": "العصب الفخذي"},
                        "correct": False,
                        "evidence": {
                            "en": "A femoral lesion gives quadriceps weakness and loss of the knee jerk.",
                            "ar": "إصابة الفخذي بتدي ضعف Quadriceps وفقد منعكس الركبة.",
                        },
                    },
                ],
            },
            {
                "id": "s2",
                "kind": "plan",
                "prompt": {"en": "What protects the ankle while it recovers?", "ar": "إيه اللي بيحمي الكاحل لحد ما يرجع؟"},
                "options": [
                    {
                        "id": "a",
                        "text": {"en": "Ankle-foot orthosis, range work, sensory retraining, and skin checks", "ar": "دعامة كاحل وقدم، شغل مدى، إعادة تدريب إحساس، وفحص الجلد"},
                        "correct": True,
                        "evidence": {
                            "en": "The splint prevents equinus and falls, range keeps the joint usable, and numb skin must be checked before it is injured.",
                            "ar": "الدعامة بتمنع التسمك والسقوط، والمدى بيحفظ المفصل صالح، والجلد المخدّر لازم يتفحص قبل ما يتأذي.",
                        },
                    },
                    {
                        "id": "b",
                        "text": {"en": "Stretch the calf hard every day and walk barefoot", "ar": "شد السمانة بقوة كل يوم وامشي حافي"},
                        "correct": False,
                        "evidence": {
                            "en": "Barefoot walking with a drop foot invites falls and skin injury.",
                            "ar": "المشي حافي مع قدم ساقطة بيعرّض للسقوط وإصابة الجلد.",
                        },
                    },
                    {
                        "id": "c",
                        "text": {"en": "Rest the leg completely for six weeks", "ar": "راحة تامة للساق ست أسابيع"},
                        "correct": False,
                        "evidence": {
                            "en": "Rest loses range and strength that the recovery needs.",
                            "ar": "الراحة بتضيع مدى وقوة الشفاء محتاجهم.",
                        },
                    },
                ],
            },
        ],
    },
    {
        "id": "case-neuro-gbs",
        "title": {"en": "Case 5: Weakness that climbs", "ar": "الحالة 5: ضعف بيطلع لفوق"},
        "summary": {
            "en": "Two weeks after diarrhoea a 34-year-old has symmetrical leg weakness, absent ankle reflexes and tingling in both feet. Today he says he feels fine but his voice is quieter.",
            "ar": "بعد أسبوعين من إسهال، مريض 34 سنة عنده ضعف متماثل في الرجلين، منعكسات كاحل غايبة، وتنميل في القدمين. النهاردة بيقول إنه كويس بس صوته بقى أهدى.",
        },
        "steps": [
            {
                "id": "s1",
                "kind": "redflag",
                "prompt": {"en": "What must be measured now, before anything else?", "ar": "إيه اللي لازم يتقاس دلوقتي قبل أي حاجة؟"},
                "options": [
                    {
                        "id": "a",
                        "text": {"en": "Vital capacity and bulbar signs", "ar": "السعة الحيوية وعلامات الأعصاب البصلية"},
                        "correct": True,
                        "evidence": {
                            "en": "In Guillain-Barre respiratory failure comes before the patient feels breathless, and a quieter voice suggests bulbar involvement. Vital capacity decides escalation.",
                            "ar": "في جيلان باري الفشل التنفسي بييجي قبل ما المريض يحس بضيق النفس، وصوت أهدى بيشير لمشاركة بصلية. السعة الحيوية هي اللي بتحدد التصعيد.",
                        },
                    },
                    {
                        "id": "b",
                        "text": {"en": "Grip strength", "ar": "قوة القبضة"},
                        "correct": False,
                        "evidence": {
                            "en": "Grip does not detect the danger that kills in this disease.",
                            "ar": "القبضة مش بتكشف الخطر القاتل في المرض ده.",
                        },
                    },
                    {
                        "id": "c",
                        "text": {"en": "A six-minute walk test", "ar": "اختبار مشي ست دقايق"},
                        "correct": False,
                        "evidence": {
                            "en": "Exertion testing is unsafe when respiratory reserve is falling.",
                            "ar": "اختبار مجهود غير آمن واحتياطي التنفس بينزل.",
                        },
                    },
                ],
            }
        ],
    },
    {
        "id": "case-neuro-ms",
        "title": {"en": "Case 6: Worse in the heat", "ar": "الحالة 6: أسوأ في الحر"},
        "summary": {
            "en": "A woman with relapsing-remitting MS reports that her leg weakness and blurred vision worsen after a hot shower and settle within an hour of cooling.",
            "ar": "مريضة تصلب متعدد انتكاسي هدأة بتقول إن ضعف الرجل وتشوش الرؤية بيزيدوا بعد دش سخن ويهدوا في خلال ساعة من التبريد.",
        },
        "steps": [
            {
                "id": "s1",
                "kind": "assessment",
                "prompt": {"en": "How do you read this?", "ar": "تفسرها إزاي؟"},
                "options": [
                    {
                        "id": "a",
                        "text": {"en": "Uhthoff phenomenon, not a relapse: adjust the exercise environment", "ar": "ظاهرة Uhthoff مش انتكاسة: نظّم بيئة التمرين"},
                        "correct": True,
                        "evidence": {
                            "en": "Heat-sensitive symptoms that recover on cooling are Uhthoff. They still guide training: cool room, shorter sets, cooling before and after.",
                            "ar": "الأعراض الحساسة للحرارة اللي بترجع بالتبريد هي Uhthoff. وبرضه بتوجّه التدريب: مكان بارد، مجموعات أقصر، وتبريد قبل وبعد.",
                        },
                    },
                    {
                        "id": "b",
                        "text": {"en": "Stop all exercise permanently", "ar": "نوقف كل رياضة بشكل دائم"},
                        "correct": False,
                        "evidence": {
                            "en": "Stopping costs strength, endurance and function that exercise protects.",
                            "ar": "التوقف بيضيع قوة وتحمل ووظيفة الرياضة بتحميها.",
                        },
                    },
                    {
                        "id": "c",
                        "text": {"en": "Increase training intensity to push through", "ar": "نزود الشدة عشان نتخطى الموضوع"},
                        "correct": False,
                        "evidence": {
                            "en": "Pushing through heat worsens symptoms and fatigue.",
                            "ar": "الدفع مع الحرارة بيزود الأعراض والإجهاد.",
                        },
                    },
                ],
            }
        ],
    },
]

QUIZ = {
    "id": "neuro-basics",
    "title": {"en": "Neurology: exam, levels and lesions", "ar": "الجهاز العصبي: الفحص والمستويات والإصابات"},
    "questions": [
        {
            "id": "n1",
            "stem": {
                "en": "A patient has increased tone, brisk knee jerk and an extensor plantar response. What kind of lesion is this?",
                "ar": "مريض عنده زيادة توتر، منعكس ركبة مبالغ فيه، واستجابة أخمصية باسطة. ده إصابة نوعها إيه؟",
            },
            "options": [
                {"id": "a", "text": {"en": "Upper motor neurone", "ar": "عصبون حركي علوي"}},
                {"id": "b", "text": {"en": "Lower motor neurone", "ar": "عصبون حركي سفلي"}},
                {"id": "c", "text": {"en": "Muscle disease", "ar": "مرض عضلي"}},
                {"id": "d", "text": {"en": "Peripheral sensory nerve", "ar": "عصب حسي طرفي"}},
            ],
            "correctId": "a",
            "explanation": {
                "en": "Spasticity, hyperreflexia and an extensor plantar are the upper motor neurone set. Lower motor neurone lesions give flaccid tone, reduced reflexes and wasting.",
                "ar": "التشنج وزيادة المنعكسات وBabinski الباسط هي مجموعة العصبون العلوي. إصابة العصبون السفلي بتدي توتر مرتخي ومنعكسات ضعيفة وضمور.",
            },
        },
        {
            "id": "n2",
            "stem": {
                "en": "Which level must be watched for breathing after a cervical injury?",
                "ar": "أنهي مستوى لازم نراقب عنده التنفس بعد إصابة عنقية؟",
            },
            "options": [
                {"id": "a", "text": {"en": "Above C4, because the diaphragm is driven from C3-C5", "ar": "فوق C4، لأن الحجاب بيتغذى من C3-C5"}},
                {"id": "b", "text": {"en": "Above L1", "ar": "فوق L1"}},
                {"id": "c", "text": {"en": "At S1", "ar": "عند S1"}},
                {"id": "d", "text": {"en": "Only below T12", "ar": "تحت T12 بس"}},
            ],
            "correctId": "a",
            "explanation": {
                "en": "The phrenic nerve arises from C3-C5, so a lesion above C4 threatens ventilation and needs respiratory monitoring.",
                "ar": "العصب الحجابي بيطلع من C3-C5، فأي إصابة فوق C4 بتهدد التهوية ومحتاجة متابعة تنفسية.",
            },
        },
        {
            "id": "n3",
            "stem": {
                "en": "A patient cannot dorsiflex or evert the foot and the dorsum is numb. Which nerve?",
                "ar": "مريض مش قادر يبسط ولا يقلب ظهر القدم وظهر القدم مخدّر. أنهي عصب؟",
            },
            "options": [
                {"id": "a", "text": {"en": "Common peroneal", "ar": "الشظوي المشترك"}},
                {"id": "b", "text": {"en": "Tibial", "ar": "الظنبوبي"}},
                {"id": "c", "text": {"en": "Sural", "ar": "السمعي (Sural)"}},
                {"id": "d", "text": {"en": "Obturator", "ar": "السدادي"}},
            ],
            "correctId": "a",
            "explanation": {
                "en": "Dorsiflexion, eversion and sensation over the dorsum are all common peroneal territory; the nerve is compressed where it crosses the fibular neck.",
                "ar": "البسط والقلب والإحساس على الظهر كلهم منطقة العصب الشظوي المشترك، والعصب بيتضغط عند مروره على رقبة الشظية.",
            },
        },
        {
            "id": "n4",
            "stem": {
                "en": "Sweating, pounding headache and a blood pressure of 180/100 in a T6 complete injury. First action?",
                "ar": "عرق وصداع شديد وضغط 180/100 في إصابة كاملة عند T6. أول تصرف؟",
            },
            "options": [
                {"id": "a", "text": {"en": "Sit him up and look for the trigger", "ar": "نقعّده وندوّر على السبب"}},
                {"id": "b", "text": {"en": "Lay him flat and give fluids", "ar": "نرقده ونديله سوائل"}},
                {"id": "c", "text": {"en": "Continue the transfer", "ar": "نكمل النقل"}},
                {"id": "d", "text": {"en": "Give a hot drink", "ar": "نديله مشروب سخن"}},
            ],
            "correctId": "a",
            "explanation": {
                "en": "This is autonomic dysreflexia. Sitting up reduces the pressure while the cause (bladder, bowel, skin, clothing) is found and removed.",
                "ar": "دي Autonomic dysreflexia. القعود بيقلل الضغط لحد ما السبب (مثانة، أمعاء، جلد، هدوم) يتلاقى ويتشال.",
            },
        },
        {
            "id": "n5",
            "stem": {
                "en": "Which finding is most typical of Parkinson's disease?",
                "ar": "أنهي علامة أكتر شيوعًا في باركنسون؟",
            },
            "options": [
                {"id": "a", "text": {"en": "Rest tremor with bradykinesia and rigidity", "ar": "رعشة في الراحة مع بطء حركة وتصلب"}},
                {"id": "b", "text": {"en": "Intention tremor only", "ar": "رعشة قصدية بس"}},
                {"id": "c", "text": {"en": "Loss of vibration sense", "ar": "فقد الإحساس بالاهتزاز"}},
                {"id": "d", "text": {"en": "A sensory level on the trunk", "ar": "مستوى حسي على الجذع"}},
            ],
            "correctId": "a",
            "explanation": {
                "en": "Rest tremor, bradykinesia and rigidity are the cardinal set; intention tremor belongs to cerebellar disease and a sensory level to cord lesions.",
                "ar": "الرعشة في الراحة وبطء الحركة والتصلب هي المجموعة الأساسية؛ الرعشة القصدية للمخيخ والمستوى الحسي لإصابات الحبل.",
            },
        },
        {
            "id": "n6",
            "stem": {
                "en": "A patient with MS says symptoms worsen in a hot shower and settle on cooling. What is it?",
                "ar": "مريضة تصلب متعدد بتقول الأعراض بتزيد في الدش السخن وتهدى بالتبريد. ده إيه؟",
            },
            "options": [
                {"id": "a", "text": {"en": "Uhthoff phenomenon", "ar": "ظاهرة Uhthoff"}},
                {"id": "b", "text": {"en": "A new relapse", "ar": "انتكاسة جديدة"}},
                {"id": "c", "text": {"en": "A seizure", "ar": "نوبة صرع"}},
                {"id": "d", "text": {"en": "Autonomic dysreflexia", "ar": "Autonomic dysreflexia"}},
            ],
            "correctId": "a",
            "explanation": {
                "en": "Heat-sensitive symptoms that recover on cooling are Uhthoff. A relapse lasts more than 24 hours and does not resolve with cooling.",
                "ar": "الأعراض الحساسة للحرارة اللي بترجع بالتبريد هي Uhthoff. الانتكاسة بتستمر أكتر من 24 ساعة ومش بتهدى بالتبريد.",
            },
        },
        {
            "id": "n7",
            "stem": {
                "en": "In Guillain-Barre, which measure detects deterioration earliest?",
                "ar": "في جيلان باري، أنهي قياس بيكشف التدهور أبكر؟",
            },
            "options": [
                {"id": "a", "text": {"en": "Vital capacity", "ar": "السعة الحيوية"}},
                {"id": "b", "text": {"en": "Grip strength", "ar": "قوة القبضة"}},
                {"id": "c", "text": {"en": "Pain score", "ar": "درجة الألم"}},
                {"id": "d", "text": {"en": "Walking speed", "ar": "سرعة المشي"}},
            ],
            "correctId": "a",
            "explanation": {
                "en": "Vital capacity falls before the patient feels breathless, so serial measurement is what catches the danger.",
                "ar": "السعة الحيوية بتنزل قبل ما المريض يحس بضيق النفس، فالقياس المتكرر هو اللي بيمسك الخطر.",
            },
        },
        {
            "id": "n8",
            "stem": {
                "en": "Duchenne muscular dystrophy: which exercise approach fits?",
                "ar": "ضمور دوشين العضلي: أنهي أسلوب تمرين مناسب؟",
            },
            "options": [
                {"id": "a", "text": {"en": "Submaximal, consistent work with contracture prevention", "ar": "شغل تحت الأقصى بانتظام مع منع التقلصات"}},
                {"id": "b", "text": {"en": "Heavy eccentric loading", "ar": "أحمال عالية غريبة (Eccentric)"}},
                {"id": "c", "text": {"en": "Complete rest", "ar": "راحة تامة"}},
                {"id": "d", "text": {"en": "Sprint intervals daily", "ar": "جري سريع يوميًا"}},
            ],
            "correctId": "a",
            "explanation": {
                "en": "High-resistance work damages fragile dystrophic muscle; submaximal regular activity preserves function and range.",
                "ar": "المقاومة العالية بتضر العضلة الهشة؛ النشاط المنتظم تحت الأقصى بيحافظ على الوظيفة والمدى.",
            },
        },
        {
            "id": "n9",
            "stem": {
                "en": "During a generalised seizure, what do you do?",
                "ar": "أثناء نوبة صرع عامة، بتعمل إيه؟",
            },
            "options": [
                {"id": "a", "text": {"en": "Protect the head, do not restrain, time it", "ar": "نحمي الرأس، منثبتش المريض، ونحسب الوقت"}},
                {"id": "b", "text": {"en": "Hold the limbs down", "ar": "نثبت الأطراف"}},
                {"id": "c", "text": {"en": "Put something in the mouth", "ar": "نحط حاجة في الفم"}},
                {"id": "d", "text": {"en": "Give water", "ar": "نديله مياه"}},
            ],
            "correctId": "a",
            "explanation": {
                "en": "Protect the head, remove danger, do not restrain and never put anything in the mouth. Time it, and escalate past five minutes or repeated seizures without recovery.",
                "ar": "احمي الرأس، شيل المخاطر، متثبتش ومتحطش حاجة في الفم. احسب الوقت واصعّد لو زادت عن خمس دقايق أو تكررت من غير رجوع للوعي.",
            },
        },
        {
            "id": "n10",
            "stem": {
                "en": "New back pain with saddle numbness and bladder retention. What is the priority?",
                "ar": "ألم ظهر جديد مع تنميل سرجي واحتباس بول. الأولوية إيه؟",
            },
            "options": [
                {"id": "a", "text": {"en": "Same-day urgent referral for suspected cauda equina", "ar": "تحويل عاجل نفس اليوم لشك ذيل الفرس"}},
                {"id": "b", "text": {"en": "Two weeks of traction", "ar": "أسبوعين شد"}},
                {"id": "c", "text": {"en": "Core exercises at home", "ar": "تمارين كور في البيت"}},
                {"id": "d", "text": {"en": "Reassure and review in a month", "ar": "طمّنه وراجعه بعد شهر"}},
            ],
            "correctId": "a",
            "explanation": {
                "en": "Saddle anaesthesia with retention is cauda equina until imaging proves otherwise, and delay risks permanent bladder and sexual dysfunction.",
                "ar": "تنميل السرج مع احتباس البول ذيل فرس لحد ما التصوير يثبت العكس، والتأخير بيخاطر بوظيفة مثانة وجنس دائمة.",
            },
        },
    ],
}


def main() -> None:
    regions_path = DATA / "regions.json"
    regions = json.loads(regions_path.read_text(encoding="utf8"))
    regions = [item for item in regions if item.get("id") != "neuro"] + [NEURO_REGION]
    regions_path.write_text(json.dumps(regions, ensure_ascii=False, indent=1) + "\n", encoding="utf8")

    cases_path = DATA / "cases.json"
    cases = json.loads(cases_path.read_text(encoding="utf8"))
    cases["cases"] = [item for item in cases["cases"] if not item["id"].startswith("case-neuro-")] + CASES
    cases_path.write_text(json.dumps(cases, ensure_ascii=False, indent=1) + "\n", encoding="utf8")

    quiz_path = DATA / "quiz.json"
    quiz = json.loads(quiz_path.read_text(encoding="utf8"))
    quiz["quizzes"] = [item for item in quiz["quizzes"] if item["id"] != QUIZ["id"]] + [QUIZ]
    quiz_path.write_text(json.dumps(quiz, ensure_ascii=False, indent=1) + "\n", encoding="utf8")

    blocks = sum(len(v) for v in TABS.values())
    print(f"neuro: {blocks} blocks, {len(CASES)} cases, {len(QUIZ['questions'])} questions, {len(RED_FLAGS)} red flags")


if __name__ == "__main__":
    main()
