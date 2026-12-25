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
            "ar": "رجل في الثانية والستين، أصيب بجلطة في الشريان المخي الأوسط الأيسر، وهو في اليوم الثالث. يجلس وذراعه اليمنى مرتخية، ويشكو من ألم في الكتف عند تحريكه من قِبَل التمريض.",
        },
        "steps": [
            {
                "id": "s1",
                "kind": "assessment",
                "prompt": {
                    "en": "What is the first thing to correct before any arm exercise?",
                    "ar": "ما أول ما يجب تصحيحه قبل أي تمرين للذراع؟",
                },
                "options": [
                    {
                        "id": "a",
                        "text": {"en": "Support the hemiplegic arm and check for subluxation", "ar": "سند الذراع المشلولة وفحص وجود انخلاع جزئي في الكتف"},
                        "correct": True,
                        "evidence": {
                            "en": "An unsupported hemiplegic shoulder pulls on the capsule and the brachial plexus; pain and subluxation follow, and both block later training.",
                            "ar": "الكتف المشلول دون سند يشد المحفظة والضفيرة العضدية، فينتج ألم وانخلاع جزئي، وكلاهما يعوق التدريب لاحقًا.",
                        },
                    },
                    {
                        "id": "b",
                        "text": {"en": "Start resisted biceps work straight away", "ar": "البدء بمقاومة على العضلة ذات الرأسين فورًا"},
                        "correct": False,
                        "evidence": {
                            "en": "Resistance on a flaccid arm with no scapular control trains compensation and increases pain.",
                            "ar": "المقاومة على ذراع مرتخية دون تحكم في لوح الكتف تدرّب التعويض وتزيد الألم.",
                        },
                    },
                    {
                        "id": "c",
                        "text": {"en": "Test full passive range through pain", "ar": "اختبار المدى السلبي الكامل رغم الألم"},
                        "correct": False,
                        "evidence": {
                            "en": "Forcing range into pain in the flaccid phase injures the shoulder and teaches the patient to guard.",
                            "ar": "بلوغ المدى حتى الألم في المرحلة المرتخية يؤذي الكتف ويعلّم المريض حذرًا مفرطًا.",
                        },
                    },
                ],
            },
            {
                "id": "s2",
                "kind": "plan",
                "prompt": {
                    "en": "Which plan fits day three best?",
                    "ar": "أي خطة تناسب اليوم الثالث أكثر؟",
                },
                "options": [
                    {
                        "id": "a",
                        "text": {
                            "en": "Sit out of bed, supported arm, task practice with the affected side, measure sitting balance",
                            "ar": "الجلوس خارج السرير مع سند الذراع، وتدريب على مهام بالناحية المصابة، وقياس توازن الجلوس",
                        },
                        "correct": True,
                        "evidence": {
                            "en": "Early task-specific practice with a protected shoulder is what the evidence supports in the first days.",
                            "ar": "التدريب المبكر على مهام محددة مع حماية الكتف هو ما تدعمه الأدلة في الأيام الأولى.",
                        },
                    },
                    {
                        "id": "b",
                        "text": {"en": "Bed rest until tone returns", "ar": "الراحة في السرير حتى عودة التوتر"},
                        "correct": False,
                        "evidence": {
                            "en": "Waiting costs the window when neuroplastic change is easiest.",
                            "ar": "الانتظار يُضيّع الفترة التي تكون فيها اللدونة العصبية أسهل.",
                        },
                    },
                    {
                        "id": "c",
                        "text": {"en": "Only passive movements by the family", "ar": "حركات سلبية فقط من الأهل"},
                        "correct": False,
                        "evidence": {
                            "en": "Passive work alone does not build the task practice that drives recovery.",
                            "ar": "العمل السلبي وحده لا يبني تدريب المهام الذي يحرك الشفاء.",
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
            "ar": "مريض في الحادية والسبعين بمرض باركنسون، يتجمد عند الأبواب، وسقط مرتين الشهر الماضي، في المرتين أثناء الالتفات.",
        },
        "steps": [
            {
                "id": "s1",
                "kind": "assessment",
                "prompt": {"en": "What do you assess first?", "ar": "ما الذي تقيّمه أولًا؟"},
                "options": [
                    {
                        "id": "a",
                        "text": {"en": "Turning strategy and backward balance", "ar": "استراتيجية اللف والتوازن الخلفي"},
                        "correct": True,
                        "evidence": {
                            "en": "Both falls happened turning, so turning and the pull test are the highest-yield measures.",
                            "ar": "حدث السقوطان أثناء الالتفات، فالالتفات واختبار السحب أعلى المقياسين فائدة.",
                        },
                    },
                    {
                        "id": "b",
                        "text": {"en": "Grip strength", "ar": "قوة القبضة"},
                        "correct": False,
                        "evidence": {
                            "en": "Grip does not explain freezing or falls in Parkinson's.",
                            "ar": "قوة القبضة لا تفسّر التجمّد ولا السقوط في باركنسون.",
                        },
                    },
                    {
                        "id": "c",
                        "text": {"en": "Passive knee range", "ar": "المدى السلبي للركبة"},
                        "correct": False,
                        "evidence": {
                            "en": "Useful background, but not what the history points at.",
                            "ar": "مفيد كخلفية، لكنه ليس ما يشير إليه التاريخ المرضي.",
                        },
                    },
                ],
            },
            {
                "id": "s2",
                "kind": "plan",
                "prompt": {"en": "Which intervention targets the freezing?", "ar": "أي تدخل يستهدف التجمّد؟"},
                "options": [
                    {
                        "id": "a",
                        "text": {"en": "External cues and large-step practice through the doorway", "ar": "إشارات خارجية وتدريب على خطوة كبيرة عبر الباب"},
                        "correct": True,
                        "evidence": {
                            "en": "Cueing and big-step practice reduce freezing and are supported by gait-focused trials.",
                            "ar": "الإشارات وتدريب الخطوة الكبيرة يقللان التجمّد، وهما مدعومان بأبحاث المشي.",
                        },
                    },
                    {
                        "id": "b",
                        "text": {"en": "Fast walking on a treadmill without cues", "ar": "مشي سريع على مشاية كهربائية دون إشارات"},
                        "correct": False,
                        "evidence": {
                            "en": "Speed without a strategy increases freezing and fall risk in this picture.",
                            "ar": "السرعة دون استراتيجية تزيد التجمّد وخطر السقوط في هذه الصورة.",
                        },
                    },
                    {
                        "id": "c",
                        "text": {"en": "Strengthen only the arms", "ar": "تقوية الذراعين فقط"},
                        "correct": False,
                        "evidence": {
                            "en": "Does not address the problem that causes the falls.",
                            "ar": "لا يعالج المشكلة المسببة للسقوط.",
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
            "ar": "مريض بإصابة كاملة عند المستوى T6، تعرّق وصداع شديد أثناء النقل. ضغط الدم 178/104، والمعتاد 110/70.",
        },
        "steps": [
            {
                "id": "s1",
                "kind": "redflag",
                "prompt": {"en": "What is happening?", "ar": "ما الذي يحدث؟"},
                "options": [
                    {
                        "id": "a",
                        "text": {"en": "Autonomic dysreflexia: sit him up and find the trigger", "ar": "خلل المنعكسات اللاإرادي: أجلس المريض وابحث عن السبب"},
                        "correct": True,
                        "evidence": {
                            "en": "Above T6 a noxious stimulus below the lesion causes vasoconstriction and a hypertensive crisis. Sitting up lowers pressure while the cause is found (bladder, bowel, skin, tight clothing).",
                            "ar": "فوق T6 يُحدث أي منبّه مؤلم تحت مستوى الإصابة انقباضًا وعائيًا وأزمة ارتفاع في ضغط الدم. والجلوس يخفض الضغط ريثما يُحدَّد السبب (مثانة، أمعاء، جلد، ملابس ضيقة).",
                        },
                    },
                    {
                        "id": "b",
                        "text": {"en": "A panic attack, reassure and continue", "ar": "نوبة هلع: طمئنه وأكمل"},
                        "correct": False,
                        "evidence": {
                            "en": "Treating this as anxiety misses a hypertensive emergency.",
                            "ar": "التعامل معها كقلق يُضيّع أزمة ارتفاع ضغط حقيقية.",
                        },
                    },
                    {
                        "id": "c",
                        "text": {"en": "Give a hot drink and rest", "ar": "أعطه مشروبًا ساخنًا واسترح"},
                        "correct": False,
                        "evidence": {
                            "en": "Heat and delay both worsen it.",
                            "ar": "الحرارة والتأخير يزيدان المشكلة.",
                        },
                    },
                ],
            }
        ],
    },
    {
        "id": "case-neuro-footdrop",
        "title": {"en": "Case 4: The foot that slaps the floor", "ar": "الحالة 4: القدم التي تصفع الأرض"},
        "summary": {
            "en": "Three weeks after a knee operation a patient drags the right foot. He cannot dorsiflex or evert it, and the top of the foot is numb.",
            "ar": "بعد ثلاثة أسابيع من جراحة في الركبة، أصبح المريض يجرّ قدمه اليمنى: لا يستطيع بسط ظهر القدم ولا قلبها، وظهر القدم مخدّر.",
        },
        "steps": [
            {
                "id": "s1",
                "kind": "assessment",
                "prompt": {"en": "Which nerve is involved?", "ar": "أي عصب مصاب؟"},
                "options": [
                    {
                        "id": "a",
                        "text": {"en": "Common peroneal nerve at the fibular neck", "ar": "العصب الشظوي المشترك عند عنق الشظية"},
                        "correct": True,
                        "evidence": {
                            "en": "Foot drop with loss of eversion and numbness over the dorsum fits the common peroneal nerve, which is vulnerable where it winds round the fibular neck.",
                            "ar": "القدم الساقطة مع فقدان القلب وتنميل ظهر القدم تناسب إصابة العصب الشظوي المشترك، وهو معرّض للإصابة عند التفافه حول عنق الشظية.",
                        },
                    },
                    {
                        "id": "b",
                        "text": {"en": "Tibial nerve", "ar": "العصب الظنبوبي"},
                        "correct": False,
                        "evidence": {
                            "en": "A tibial lesion affects plantarflexion and the sole, not dorsiflexion.",
                            "ar": "إصابة العصب الظنبوبي تؤثر في ثني أخمص القدم وباطنها، لا في بسطها.",
                        },
                    },
                    {
                        "id": "c",
                        "text": {"en": "Femoral nerve", "ar": "العصب الفخذي"},
                        "correct": False,
                        "evidence": {
                            "en": "A femoral lesion gives quadriceps weakness and loss of the knee jerk.",
                            "ar": "إصابة العصب الفخذي تسبب ضعف العضلة رباعية الرؤوس وفقدان منعكس الركبة.",
                        },
                    },
                ],
            },
            {
                "id": "s2",
                "kind": "plan",
                "prompt": {"en": "What protects the ankle while it recovers?", "ar": "ما الذي يحمي الكاحل حتى الشفاء؟"},
                "options": [
                    {
                        "id": "a",
                        "text": {"en": "Ankle-foot orthosis, range work, sensory retraining, and skin checks", "ar": "دعامة كاحل وقدم، والحفاظ على المدى، وإعادة تدريب الإحساس، وفحص الجلد"},
                        "correct": True,
                        "evidence": {
                            "en": "The splint prevents equinus and falls, range keeps the joint usable, and numb skin must be checked before it is injured.",
                            "ar": "الدعامة تمنع التسمك والسقوط، والمدى يحفظ المفصل صالحًا، والجلد المخدّر يجب فحصه قبل أن يتأذى.",
                        },
                    },
                    {
                        "id": "b",
                        "text": {"en": "Stretch the calf hard every day and walk barefoot", "ar": "شد عضلة السمانة بقوة يوميًا والمشي حافيًا"},
                        "correct": False,
                        "evidence": {
                            "en": "Barefoot walking with a drop foot invites falls and skin injury.",
                            "ar": "المشي حافيًا مع قدم ساقطة يعرّض للسقوط وإصابة الجلد.",
                        },
                    },
                    {
                        "id": "c",
                        "text": {"en": "Rest the leg completely for six weeks", "ar": "راحة تامة للساق مدة ستة أسابيع"},
                        "correct": False,
                        "evidence": {
                            "en": "Rest loses range and strength that the recovery needs.",
                            "ar": "الراحة تُضيع المدى والقوة التي يحتاجهما الشفاء.",
                        },
                    },
                ],
            },
        ],
    },
    {
        "id": "case-neuro-gbs",
        "title": {"en": "Case 5: Weakness that climbs", "ar": "الحالة 5: ضعف يصعد تدريجيًا"},
        "summary": {
            "en": "Two weeks after diarrhoea a 34-year-old has symmetrical leg weakness, absent ankle reflexes and tingling in both feet. Today he says he feels fine but his voice is quieter.",
            "ar": "بعد أسبوعين من نوبة إسهال، مريض في الرابعة والثلاثين لديه ضعف متماثل في الطرفين السفليين، مع غياب منعكسات الكاحل، وتنميل في القدمين. يقول اليوم إنه بخير، لكن صوته أصبح أهدأ.",
        },
        "steps": [
            {
                "id": "s1",
                "kind": "redflag",
                "prompt": {"en": "What must be measured now, before anything else?", "ar": "ما الذي يجب قياسه الآن قبل أي شيء؟"},
                "options": [
                    {
                        "id": "a",
                        "text": {"en": "Vital capacity and bulbar signs", "ar": "السعة الحيوية وعلامات إصابة الأعصاب البصلية"},
                        "correct": True,
                        "evidence": {
                            "en": "In Guillain-Barre respiratory failure comes before the patient feels breathless, and a quieter voice suggests bulbar involvement. Vital capacity decides escalation.",
                            "ar": "في جيلان-باري يأتي الفشل التنفسي قبل أن يشعر المريض بضيق النفس، وصوت أهدأ يشير إلى مشاركة بصلية. والسعة الحيوية هي التي تحدد قرار التصعيد.",
                        },
                    },
                    {
                        "id": "b",
                        "text": {"en": "Grip strength", "ar": "قوة القبضة"},
                        "correct": False,
                        "evidence": {
                            "en": "Grip does not detect the danger that kills in this disease.",
                            "ar": "قوة القبضة لا تكشف الخطر القاتل في هذا المرض.",
                        },
                    },
                    {
                        "id": "c",
                        "text": {"en": "A six-minute walk test", "ar": "اختبار المشي ست دقائق"},
                        "correct": False,
                        "evidence": {
                            "en": "Exertion testing is unsafe when respiratory reserve is falling.",
                            "ar": "اختبار المجهود غير آمن حين ينخفض الاحتياطي التنفسي.",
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
            "ar": "مريضة بتصلب متعدد انتكاسي هدأة، تذكر أن ضعف الطرف السفلي وتشوش الرؤية يزدادان بعد حمام ساخن، ويهدأان في غضون ساعة من التبريد.",
        },
        "steps": [
            {
                "id": "s1",
                "kind": "assessment",
                "prompt": {"en": "How do you read this?", "ar": "كيف تفسّر هذا؟"},
                "options": [
                    {
                        "id": "a",
                        "text": {"en": "Uhthoff phenomenon, not a relapse: adjust the exercise environment", "ar": "ظاهرة Uhthoff وليست انتكاسة: اضبط بيئة التمرين"},
                        "correct": True,
                        "evidence": {
                            "en": "Heat-sensitive symptoms that recover on cooling are Uhthoff. They still guide training: cool room, shorter sets, cooling before and after.",
                            "ar": "الأعراض المرتبطة بالحرارة والتي تتحسن بالتبريد هي ظاهرة Uhthoff، وهي مع ذلك توجّه التدريب: مكان بارد، ومجموعات أقصر، وتبريد قبل التمرين وبعده.",
                        },
                    },
                    {
                        "id": "b",
                        "text": {"en": "Stop all exercise permanently", "ar": "إيقاف كل رياضة بشكل دائم"},
                        "correct": False,
                        "evidence": {
                            "en": "Stopping costs strength, endurance and function that exercise protects.",
                            "ar": "التوقف يُضيع قوةً وتحملًا ووظيفة تحميها الرياضة.",
                        },
                    },
                    {
                        "id": "c",
                        "text": {"en": "Increase training intensity to push through", "ar": "زيادة شدة التمرين لتجاوز الأعراض"},
                        "correct": False,
                        "evidence": {
                            "en": "Pushing through heat worsens symptoms and fatigue.",
                            "ar": "الاستمرار رغم الحرارة يزيد الأعراض والإجهاد.",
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
                "ar": "مريض لديه زيادة في التوتر، ومنعكس ركبة مبالغ فيه، واستجابة أخمصية باسطة. ما نوع هذه الإصابة؟",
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
                "ar": "التشنج وزيادة المنعكسات واستجابة Babinski الباسطة هي مجموعة العصبون الحركي العلوي، أما إصابة العصبون الحركي السفلي فتُنتج توترًا مرتخيًا ومنعكسات ضعيفة وضمورًا.",
            },
        },
        {
            "id": "n2",
            "stem": {
                "en": "Which level must be watched for breathing after a cervical injury?",
                "ar": "أي مستوى يجب مراقبة التنفس عنده بعد إصابة عنقية؟",
            },
            "options": [
                {"id": "a", "text": {"en": "Above C4, because the diaphragm is driven from C3-C5", "ar": "فوق C4، لأن الحجاب الحاجز يتغذى من C3-C5"}},
                {"id": "b", "text": {"en": "Above L1", "ar": "فوق L1"}},
                {"id": "c", "text": {"en": "At S1", "ar": "عند S1"}},
                {"id": "d", "text": {"en": "Only below T12", "ar": "تحت T12 بس"}},
            ],
            "correctId": "a",
            "explanation": {
                "en": "The phrenic nerve arises from C3-C5, so a lesion above C4 threatens ventilation and needs respiratory monitoring.",
                "ar": "ينشأ العصب الحجابي من C3-C5، لذا تهدد أي إصابة فوق C4 التهوية وتستوجب متابعة تنفسية.",
            },
        },
        {
            "id": "n3",
            "stem": {
                "en": "A patient cannot dorsiflex or evert the foot and the dorsum is numb. Which nerve?",
                "ar": "مريض لا يستطيع بسط ظهر القدم ولا قلبها، وظهر القدم مخدّر. أي عصب؟",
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
                "ar": "البسط والقلب والإحساس على ظهر القدم كلها منطقة العصب الشظوي المشترك، وينضغط العصب عند مروره على عنق الشظية.",
            },
        },
        {
            "id": "n4",
            "stem": {
                "en": "Sweating, pounding headache and a blood pressure of 180/100 in a T6 complete injury. First action?",
                "ar": "تعرّق وصداع شديد وضغط 180/100 في إصابة كاملة عند T6. ما أول تصرف؟",
            },
            "options": [
                {"id": "a", "text": {"en": "Sit him up and look for the trigger", "ar": "أجلسه وابحث عن السبب"}},
                {"id": "b", "text": {"en": "Lay him flat and give fluids", "ar": "أرقده وأعطه سوائل"}},
                {"id": "c", "text": {"en": "Continue the transfer", "ar": "أكمل النقل"}},
                {"id": "d", "text": {"en": "Give a hot drink", "ar": "أعطه مشروبًا ساخنًا"}},
            ],
            "correctId": "a",
            "explanation": {
                "en": "This is autonomic dysreflexia. Sitting up reduces the pressure while the cause (bladder, bowel, skin, clothing) is found and removed.",
                "ar": "هذا خلل المنعكسات اللاإرادي. والجلوس يخفض الضغط ريثما يُحدَّد السبب (مثانة، أمعاء، جلد، ملابس) ويُزال.",
            },
        },
        {
            "id": "n5",
            "stem": {
                "en": "Which finding is most typical of Parkinson's disease?",
                "ar": "أي علامة هي الأكثر شيوعًا في باركنسون؟",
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
                "ar": "الرعشة وقت الراحة وبطء الحركة والتصلب هي المجموعة الأساسية؛ فالرعشة القصدية للمخيخ، والمستوى الحسي لإصابات الحبل الشوكي.",
            },
        },
        {
            "id": "n6",
            "stem": {
                "en": "A patient with MS says symptoms worsen in a hot shower and settle on cooling. What is it?",
                "ar": "مريضة بتصلب متعدد تذكر أن الأعراض تزداد في الحمام الساخن وتتحسن بالتبريد. ما هذا؟",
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
                "ar": "الأعراض المرتبطة بالحرارة والتي تتحسن بالتبريد هي ظاهرة Uhthoff، أما الانتكاسة فتستمر أكثر من 24 ساعة ولا تتحسن بالتبريد.",
            },
        },
        {
            "id": "n7",
            "stem": {
                "en": "In Guillain-Barre, which measure detects deterioration earliest?",
                "ar": "في جيلان-باري، أي قياس يكشف التدهور أبكر؟",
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
                "ar": "تنخفض السعة الحيوية قبل أن يشعر المريض بضيق النفس، فالقياس المتكرر هو ما يلتقط الخطر.",
            },
        },
        {
            "id": "n8",
            "stem": {
                "en": "Duchenne muscular dystrophy: which exercise approach fits?",
                "ar": "ضمور دوشين العضلي: أي أسلوب تمرين مناسب؟",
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
                "ar": "المقاومة العالية تُضرّ العضلة الهشة، أما النشاط المنتظم تحت الأقصى فيحافظ على الوظيفة والمدى.",
            },
        },
        {
            "id": "n9",
            "stem": {
                "en": "During a generalised seizure, what do you do?",
                "ar": "أثناء نوبة صرع عامة، ماذا تفعل؟",
            },
            "options": [
                {"id": "a", "text": {"en": "Protect the head, do not restrain, time it", "ar": "حماية الرأس، وعدم تقييد المريض، وحساب المدة"}},
                {"id": "b", "text": {"en": "Hold the limbs down", "ar": "تثبيت الأطراف"}},
                {"id": "c", "text": {"en": "Put something in the mouth", "ar": "وضع شيء في الفم"}},
                {"id": "d", "text": {"en": "Give water", "ar": "إعطاؤه ماء"}},
            ],
            "correctId": "a",
            "explanation": {
                "en": "Protect the head, remove danger, do not restrain and never put anything in the mouth. Time it, and escalate past five minutes or repeated seizures without recovery.",
                "ar": "احمِ الرأس، وأزل المخاطر، ولا تقيّد المريض ولا تضع شيئًا في فمه. واحسب المدة واصعّد إذا تجاوزت خمس دقائق أو تكررت دون استعادة الوعي.",
            },
        },
        {
            "id": "n10",
            "stem": {
                "en": "New back pain with saddle numbness and bladder retention. What is the priority?",
                "ar": "ألم ظهر جديد مع خدر في منطقة السرج واحتباس بول. ما الأولوية؟",
            },
            "options": [
                {"id": "a", "text": {"en": "Same-day urgent referral for suspected cauda equina", "ar": "تحويل عاجل في اليوم نفسه للاشتباه في ذيل الفرس"}},
                {"id": "b", "text": {"en": "Two weeks of traction", "ar": "أسبوعان من الشد"}},
                {"id": "c", "text": {"en": "Core exercises at home", "ar": "تمارين عضلات الجذع في المنزل"}},
                {"id": "d", "text": {"en": "Reassure and review in a month", "ar": "طمأنته ومراجعته بعد شهر"}},
            ],
            "correctId": "a",
            "explanation": {
                "en": "Saddle anaesthesia with retention is cauda equina until imaging proves otherwise, and delay risks permanent bladder and sexual dysfunction.",
                "ar": "خدر منطقة السرج مع احتباس البول يعني ذيل الفرس حتى يثبت التصوير العكس، والتأخير يعرّض لوظيفة المثانة والوظيفة الجنسية الدائمة للخطر.",
            },
        },
    ],
}


FLASHCARDS = {
    "id": "neuro-essentials",
    "title": {"en": "Neurology essentials", "ar": "أساسيات الجهاز العصبي"},
    "cards": [
        {
            "id": "nc1",
            "front": {"en": "Which findings separate an upper from a lower motor neurone lesion?", "ar": "ما العلامات التي تفرّق إصابة العصبون الحركي العلوي عن السفلي؟"},
            "back": {"en": "Upper: increased tone, hyperreflexia, extensor plantar (Babinski), no early wasting. Lower: flaccid tone, reduced reflexes, wasting, fasciculation.", "ar": "العلوي: زيادة التوتر، ومنعكسات مبالغ فيها، واستجابة أخمصية باسطة (Babinski)، دون ضمور مبكر. السفلي: توتر مرتخٍ، ومنعكسات ضعيفة، وضمور، وارتجاف ليفي."},
        },
        {
            "id": "nc2",
            "front": {"en": "Which levels drive the diaphragm, and which injury threatens breathing?", "ar": "أي مستويات تغذي الحجاب الحاجز، وأي إصابة تهدد التنفس؟"},
            "back": {"en": "C3-C5. Any lesion above C4 threatens ventilation and needs respiratory monitoring.", "ar": "من C3 إلى C5. وأي إصابة فوق C4 تهدد التهوية وتستوجب متابعة تنفسية."},
        },
        {
            "id": "nc3",
            "front": {"en": "Muscle actions by level: C5, C6, C7, L4, L5, S1", "ar": "وظائف العضلات حسب المستوى: C5 وC6 وC7 وL4 وL5 وS1"},
            "back": {"en": "C5 deltoid and biceps, C6 wrist extension, C7 triceps, L4 knee extension, L5 ankle dorsiflexion, S1 plantarflexion.", "ar": "C5 الدالية وذات الرأسين، C6 بسط الرسغ، C7 ثلاثية الرؤوس، L4 بسط الركبة، L5 بسط ظهر القدم، S1 ثني أخمص القدم."},
        },
        {
            "id": "nc4",
            "front": {"en": "Foot drop with loss of eversion: which nerve, and where is it compressed?", "ar": "قدم ساقطة مع فقدان القلب: أي عصب، وأين ينضغط؟"},
            "back": {"en": "Common peroneal nerve at the fibular neck, with sensory loss over the dorsum of the foot.", "ar": "العصب الشظوي المشترك عند عنق الشظية، مع فقدان الإحساس على ظهر القدم."},
        },
        {
            "id": "nc5",
            "front": {"en": "Hand signs of median and ulnar lesions", "ar": "علامات إصابة العصب المتوسط والزندي في اليد"},
            "back": {"en": "Median: thenar wasting, loss of thumb abduction, ape hand. Ulnar: claw hand, weak little-finger abduction, numbness of the little finger.", "ar": "المتوسط: ضمور راندة الإبهام، وفقدان إبعاد الإبهام، ويد القرد. الزندي: يد مخلبية، وضعف إبعاد الخنصر، وتنميل الخنصر."},
        },
        {
            "id": "nc6",
            "front": {"en": "First hours of a suspected stroke: what decides treatment?", "ar": "أول ساعات اشتباه الجلطة: ما الذي يحدد العلاج؟"},
            "back": {"en": "Time of onset and a CT that excludes haemorrhage. Thrombolysis and thrombectomy windows are counted from the last known well time.", "ar": "وقت البداية وأشعة مقطعية تستبعد النزيف، ونوافذ إذابة الجلطة والاستخراج تُحسب من آخر وقت معروف فيه المريض بخير."},
        },
        {
            "id": "nc7",
            "front": {"en": "Cardinal signs of Parkinson's disease", "ar": "العلامات الأساسية لمرض باركنسون"},
            "back": {"en": "Bradykinesia, rigidity, rest tremor, loss of postural reflexes, with freezing at doorways and turns.", "ar": "بطء الحركة، والتصلب، والرعشة وقت الراحة، وفقدان منعكسات الوضع، مع التجمّد عند الأبواب والالتفات."},
        },
        {
            "id": "nc8",
            "front": {"en": "Uhthoff phenomenon versus a relapse in MS", "ar": "ظاهرة Uhthoff مقابل الانتكاسة في التصلب المتعدد"},
            "back": {"en": "Uhthoff: heat-sensitive worsening that recovers on cooling within about an hour. A relapse lasts more than 24 hours and does not settle with cooling.", "ar": "Uhthoff: تدهور مرتبط بالحرارة يتحسن بالتبريد في غضون ساعة تقريبًا. والانتكاسة تستمر أكثر من 24 ساعة ولا تتحسن بالتبريد."},
        },
        {
            "id": "nc9",
            "front": {"en": "Autonomic dysreflexia: level, signs, first action", "ar": "خلل المنعكسات اللاإرادي: المستوى والعلامات وأول تصرف"},
            "back": {"en": "Above T6. Pounding headache, sweating and high blood pressure from bladder, bowel, skin or tight clothing. Sit the patient up and remove the trigger.", "ar": "فوق T6. صداع شديد وتعرّق وارتفاع ضغط، ومصدره المثانة أو الأمعاء أو الجلد أو ملابس ضيقة. أجلس المريض وأزل السبب."},
        },
        {
            "id": "nc10",
            "front": {"en": "Seddon's grades of nerve injury", "ar": "تصنيف Seddon لإصابات الأعصاب"},
            "back": {"en": "Neurapraxia recovers in weeks with the nerve intact, axonotmesis regrows about 1 mm a day, neurotmesis needs surgery.", "ar": "Neurapraxia يشفى في أسابيع مع سلامة العصب، وAxonotmesis ينمو بمعدل ملليمتر يوميًا، وNeurotmesis يحتاج جراحة."},
        },
        {
            "id": "nc11",
            "front": {"en": "Guillain-Barre: what do you measure, and how often?", "ar": "جيلان-باري: ما الذي تقيسه، وبأي تكرار؟"},
            "back": {"en": "Vital capacity, serially: it falls before the patient feels breathless. Watch swallowing and voice too.", "ar": "السعة الحيوية بشكل متكرر، فهي تنخفض قبل أن يشعر المريض بضيق النفس. وراقب البلع والصوت أيضًا."},
        },
        {
            "id": "nc12",
            "front": {"en": "Exercise in Duchenne muscular dystrophy", "ar": "التمرين في ضمور دوشين العضلي"},
            "back": {"en": "Submaximal, consistent work with contracture prevention. High-resistance work damages fragile muscle.", "ar": "عمل تحت الأقصى بانتظام مع منع التقلصات، فالمقاومة العالية تُضرّ العضلة الهشة."},
        },
        {
            "id": "nc13",
            "front": {"en": "Cauda equina red flags", "ar": "علامات خطر ذيل الفرس"},
            "back": {"en": "Saddle anaesthesia, bladder retention or incontinence, bilateral leg weakness and new back pain: same-day urgent referral.", "ar": "خدر منطقة السرج، واحتباس أو سلس البول، وضعف الطرفين السفليين، وألم ظهر جديد: تحويل عاجل في اليوم نفسه."},
        },
        {
            "id": "nc14",
            "front": {"en": "Modified Ashworth scale: what does it measure?", "ar": "مقياس Modified Ashworth: ماذا يقيس؟"},
            "back": {"en": "Resistance felt during passive movement, scored 0 to 4, as a measure of spasticity. It does not measure function.", "ar": "المقاومة المحسوسة أثناء الحركة السلبية، بدرجة من 0 إلى 4، كمقياس للتشنج. وهو لا يقيس الوظيفة."},
        },
    ],
}


# One line per option: why that option is right, or why it is wrong. A bank that
# only explains the correct answer leaves the student guessing about the rest.
WHY = {
    "n1": {
        "a": {"en": "Correct: spasticity, hyperreflexia and an extensor plantar are the upper motor neurone set.", "ar": "صحيح: التشنج وزيادة المنعكسات واستجابة أخمصية باسطة هي مجموعة العصبون الحركي العلوي."},
        "b": {"en": "Wrong: a lower motor neurone lesion gives flaccid tone, reduced reflexes and wasting.", "ar": "خطأ: إصابة العصبون الحركي السفلي تعطي توترًا مرتخيًا ومنعكسات ضعيفة وضمورًا."},
        "c": {"en": "Wrong: muscle disease gives proximal weakness with normal tone, reflexes and sensation.", "ar": "خطأ: مرض العضلات يعطي ضعفًا قريبًا مع سلامة التوتر والمنعكسات والإحساس."},
        "d": {"en": "Wrong: a sensory nerve lesion changes sensation only, not tone or the plantar response.", "ar": "خطأ: إصابة العصب الحسي تغيّر الإحساس فقط، لا التوتر ولا الاستجابة الأخمصية."},
    },
    "n2": {
        "a": {"en": "Correct: the phrenic nerve comes from C3-C5, so a lesion above C4 threatens ventilation.", "ar": "صحيح: العصب الحجابي من C3-C5، فأي إصابة فوق C4 تهدد التهوية."},
        "b": {"en": "Wrong: above L1 spares the diaphragm, though it costs the trunk and legs.", "ar": "خطأ: فوق L1 لا تمس الحجاب الحاجز، وإن كانت تضحي بالجذع والطرفين."},
        "c": {"en": "Wrong: S1 affects the ankle and the plantar flexors, not breathing.", "ar": "خطأ: S1 يخص الكاحل وباسطات أخمص القدم، لا التنفس."},
        "d": {"en": "Wrong: below T12 the arms and breathing are spared.", "ar": "خطأ: تحت T12 تكون الذراعان والتنفس سليمين."},
    },
    "n3": {
        "a": {"en": "Correct: dorsiflexion, eversion and the dorsum of the foot are common peroneal territory.", "ar": "صحيح: البسط والقلب وظهر القدم هي منطقة العصب الشظوي المشترك."},
        "b": {"en": "Wrong: the tibial nerve supplies plantarflexion and the sole.", "ar": "خطأ: العصب الظنبوبي يغذي ثني أخمص القدم وباطنها."},
        "c": {"en": "Wrong: the sural nerve is sensory only, over the lateral foot.", "ar": "خطأ: العصب السمعي حسي فقط، على الجانب الوحشي للقدم."},
        "d": {"en": "Wrong: the obturator nerve supplies the adductors of the hip.", "ar": "خطأ: العصب السدادي يغذي مقربات الورك."},
    },
    "n4": {
        "a": {"en": "Correct: sitting up lowers the pressure while the trigger is found and removed.", "ar": "صحيح: الجلوس يخفض الضغط ريثما يُحدَّد السبب ويُزال."},
        "b": {"en": "Wrong: lying flat raises the pressure further in autonomic dysreflexia.", "ar": "خطأ: الاستلقاء يرفع الضغط أكثر في خلل المنعكسات اللاإرادي."},
        "c": {"en": "Wrong: carrying on lets a hypertensive crisis build.", "ar": "خطأ: الاستمرار يترك أزمة ارتفاع ضغط تتفاقم."},
        "d": {"en": "Wrong: heat and swallowing add to the problem instead of removing it.", "ar": "خطأ: الحرارة والبلع يزيدان المشكلة بدل حلها."},
    },
    "n5": {
        "a": {"en": "Correct: rest tremor, bradykinesia and rigidity are the cardinal set.", "ar": "صحيح: الرعشة وقت الراحة وبطء الحركة والتصلب هي المجموعة الأساسية."},
        "b": {"en": "Wrong: an intention tremor that worsens near the target points to the cerebellum.", "ar": "خطأ: الرعشة القصدية التي تسوء قرب الهدف تشير إلى المخيخ."},
        "c": {"en": "Wrong: vibration loss is a sensory pathway finding, not a Parkinson feature.", "ar": "خطأ: فقد الإحساس بالاهتزاز علامة في المسار الحسي، وليست من باركنسون."},
        "d": {"en": "Wrong: a sensory level on the trunk points to a spinal cord lesion.", "ar": "خطأ: المستوى الحسي على الجذع يشير إلى إصابة في الحبل الشوكي."},
    },
    "n6": {
        "a": {"en": "Correct: heat-sensitive symptoms that recover on cooling are Uhthoff phenomenon.", "ar": "صحيح: الأعراض المرتبطة بالحرارة والتي تتحسن بالتبريد هي ظاهرة Uhthoff."},
        "b": {"en": "Wrong: a relapse lasts more than 24 hours and does not settle with cooling.", "ar": "خطأ: الانتكاسة تستمر أكثر من 24 ساعة ولا تتحسن بالتبريد."},
        "c": {"en": "Wrong: nothing here describes a seizure.", "ar": "خطأ: الوصف لا يتضمن نوبة صرع."},
        "d": {"en": "Wrong: dysreflexia belongs to spinal cord injury above T6.", "ar": "خطأ: خلل المنعكسات اللاإرادي يخص إصابة الحبل فوق T6."},
    },
    "n7": {
        "a": {"en": "Correct: vital capacity falls before the patient feels breathless.", "ar": "صحيح: السعة الحيوية تنخفض قبل أن يشعر المريض بضيق النفس."},
        "b": {"en": "Wrong: grip strength tracks the limbs, not the breathing that kills.", "ar": "خطأ: قوة القبضة تتابع الأطراف لا التنفس الذي يقتل."},
        "c": {"en": "Wrong: pain matters but does not predict respiratory failure.", "ar": "خطأ: الألم مهم لكنه لا يتنبأ بالفشل التنفسي."},
        "d": {"en": "Wrong: walking speed is not measurable once the patient is deteriorating.", "ar": "خطأ: سرعة المشي لا تُقاس عند تدهور المريض."},
    },
    "n8": {
        "a": {"en": "Correct: submaximal regular work preserves function without damaging fragile muscle.", "ar": "صحيح: العمل المنتظم تحت الأقصى يحافظ على الوظيفة دون إضرار العضلة الهشة."},
        "b": {"en": "Wrong: heavy eccentric loading injures dystrophic muscle.", "ar": "خطأ: الأحمال الغريبة العالية تؤذي العضلة المصابة بالضمور."},
        "c": {"en": "Wrong: complete rest accelerates contracture and weakness.", "ar": "خطأ: الراحة التامة تعجّل التقلص والضعف."},
        "d": {"en": "Wrong: sprint intervals are high intensity by definition.", "ar": "خطأ: جري المسافات القصيرة عالي الشدة بطبيعته."},
    },
    "n9": {
        "a": {"en": "Correct: protect the head, do not restrain, and time the seizure.", "ar": "صحيح: حماية الرأس وعدم التقييد وحساب مدة النوبة."},
        "b": {"en": "Wrong: restraint causes injury to the patient and to you.", "ar": "خطأ: التقييد يسبب إصابة للمريض ولك."},
        "c": {"en": "Wrong: anything in the mouth risks broken teeth and a blocked airway.", "ar": "خطأ: أي شيء في الفم يعرّض لكسر الأسنان وانسداد المسلك الهوائي."},
        "d": {"en": "Wrong: nothing goes in the mouth during a seizure, including water.", "ar": "خطأ: لا شيء يدخل الفم أثناء النوبة، ولا الماء."},
    },
    "n10": {
        "a": {"en": "Correct: saddle anaesthesia with retention is cauda equina until imaging says otherwise.", "ar": "صحيح: خدر السرج مع احتباس البول يعني ذيل الفرس حتى يثبت التصوير العكس."},
        "b": {"en": "Wrong: traction delays the referral that protects bladder and sexual function.", "ar": "خطأ: الشد يؤخر التحويل الذي يحمي المثانة والوظيفة الجنسية."},
        "c": {"en": "Wrong: exercise does not treat a compressed cauda equina.", "ar": "خطأ: التمرين لا يعالج انضغاط ذيل الفرس."},
        "d": {"en": "Wrong: a month of waiting risks permanent deficit.", "ar": "خطأ: انتظار شهر يعرّض لعجز دائم."},
    },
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

    for question in QUIZ["questions"]:
        for option in question["options"]:
            note = WHY.get(question["id"], {}).get(option["id"])
            if note:
                option["why"] = note

    quiz_path = DATA / "quiz.json"
    quiz = json.loads(quiz_path.read_text(encoding="utf8"))
    quiz["quizzes"] = [item for item in quiz["quizzes"] if item["id"] != QUIZ["id"]] + [QUIZ]
    quiz_path.write_text(json.dumps(quiz, ensure_ascii=False, indent=1) + "\n", encoding="utf8")

    cards_path = DATA / "flashcards.json"
    cards = json.loads(cards_path.read_text(encoding="utf8"))
    cards["decks"] = [deck for deck in cards["decks"] if deck["id"] != FLASHCARDS["id"]] + [FLASHCARDS]
    cards_path.write_text(json.dumps(cards, ensure_ascii=False, indent=1) + "\n", encoding="utf8")

    blocks = sum(len(v) for v in TABS.values())
    print(f"neuro: {blocks} blocks, {len(CASES)} cases, {len(QUIZ['questions'])} questions, {len(RED_FLAGS)} red flags")


if __name__ == "__main__":
    main()
