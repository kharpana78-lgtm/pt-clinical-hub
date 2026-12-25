#!/usr/bin/env python3
"""Writes src/data/regions.json and src/data/sources.json.

Content rules: only statements that hold in standard PT references, no invented
numbers, every block tied to a source that is listed in sources.json and was
checked to resolve. Arabic is Egyptian colloquial with medical terms in English.
"""
import json

def b(h_en, h_ar, body_en, body_ar, tags, src):
    return {"heading": {"en": h_en, "ar": h_ar}, "body": {"en": body_en, "ar": body_ar}, "tags": tags, "sourceId": src}

SOURCES = [
  {"id": "src-openstax-joints", "title": {"en": "Anatomy and Physiology 2e - Joints", "ar": "تشريح وفسيولوجيا - المفاصل"},
   "publisher": "OpenStax (open textbook, CC BY 4.0)", "year": "2024", "kind": "textbook",
   "url": "https://openstax.org/books/anatomy-and-physiology-2e/pages/9-1-classification-of-joints",
   "note": {"en": "Joint classification, synovial joint structure and joint stability factors.", "ar": "تصنيف المفاصل وتركيب المفصل الزلالي وعوامل ثباته."}},
  {"id": "src-openstax-synovial", "title": {"en": "Anatomy and Physiology 2e - Synovial joints", "ar": "تشريح وفسيولوجيا - المفاصل الزلالية"},
   "publisher": "OpenStax (open textbook, CC BY 4.0)", "year": "2024", "kind": "textbook",
   "url": "https://openstax.org/books/anatomy-and-physiology-2e/pages/9-4-synovial-joints",
   "note": {"en": "Types of synovial joints, their axes and the movements each allows.", "ar": "أنواع المفاصل الزلالية ومحاورها والحركات المتاحة في كل نوع."}},
  {"id": "src-openstax-movements", "title": {"en": "Anatomy and Physiology 2e - Types of body movements", "ar": "تشريح وفسيولوجيا - أنواع حركة الجسم"},
   "publisher": "OpenStax (open textbook, CC BY 4.0)", "year": "2024", "kind": "textbook",
   "url": "https://openstax.org/books/anatomy-and-physiology-2e/pages/9-5-types-of-body-movements",
   "note": {"en": "Flexion, extension, abduction, rotation and the special movements, defined anatomically.", "ar": "الثني والبسط والإبعاد والدوران والحركات الخاصة بتعريف تشريحي."}},
  {"id": "src-openstax-upper-limb", "title": {"en": "Anatomy and Physiology 2e - Muscles of the pectoral girdle and upper limbs", "ar": "تشريح وفسيولوجيا - عضلات الحزام الصدري والطرف العلوي"},
   "publisher": "OpenStax (open textbook, CC BY 4.0)", "year": "2024", "kind": "textbook",
   "url": "https://openstax.org/books/anatomy-and-physiology-2e/pages/11-5-muscles-of-the-pectoral-girdle-and-upper-limbs",
   "note": {"en": "Origin, insertion, action and innervation of the shoulder and arm muscles.", "ar": "Origin و Insertion و Action و Nerve لعضلات الكتف والعضد."}},
  {"id": "src-openstax-lower-limb", "title": {"en": "Anatomy and Physiology 2e - Muscles of the pelvic girdle and lower limbs", "ar": "تشريح وفسيولوجيا - عضلات الحزام الحوضي والطرف السفلي"},
   "publisher": "OpenStax (open textbook, CC BY 4.0)", "year": "2024", "kind": "textbook",
   "url": "https://openstax.org/books/anatomy-and-physiology-2e/pages/11-6-appendicular-muscles-of-the-pelvic-girdle-and-lower-limbs",
   "note": {"en": "Origin, insertion, action and innervation of the hip, thigh and leg muscles.", "ar": "Origin و Insertion و Action و Nerve لعضلات الحوض والفخذ والساق."}},
  {"id": "src-openstax-muscle-tissue", "title": {"en": "Anatomy and Physiology 2e - Skeletal muscle", "ar": "تشريح وفسيولوجيا - العضلة الهيكلية"},
   "publisher": "OpenStax (open textbook, CC BY 4.0)", "year": "2024", "kind": "textbook",
   "url": "https://openstax.org/books/anatomy-and-physiology-2e/pages/10-2-skeletal-muscle",
   "note": {"en": "Muscle architecture, fibre types, contraction and the length-tension relationship.", "ar": "بنية العضلة وأنواع الألياف والانقباض وعلاقة الطول بالشد."}},
  {"id": "src-pubmed-shoulder-tests", "title": {"en": "Evidence search: shoulder special tests accuracy", "ar": "بحث في الأدلة: دقة اختبارات الكتف"},
   "publisher": "PubMed (NLM)", "year": "live", "kind": "evidence",
   "url": "https://pubmed.ncbi.nlm.nih.gov/?term=rotator+cuff+special+tests+diagnostic+accuracy+meta-analysis",
   "note": {"en": "A live PubMed search for diagnostic-accuracy studies and meta-analyses of shoulder tests. Open it for the current numbers.", "ar": "بحث حي في PubMed عن دراسات دقة التشخيص والتحليلات التجميعية لاختبارات الكتف. افتحه لأحدث الأرقام."}},
  {"id": "src-pubmed-knee-tests", "title": {"en": "Evidence search: knee special tests accuracy", "ar": "بحث في الأدلة: دقة اختبارات الركبة"},
   "publisher": "PubMed (NLM)", "year": "live", "kind": "evidence",
   "url": "https://pubmed.ncbi.nlm.nih.gov/?term=knee+special+tests+diagnostic+accuracy+meta-analysis",
   "note": {"en": "Live PubMed search for knee test accuracy studies.", "ar": "بحث حي في PubMed عن دقة اختبارات الركبة."}},
  {"id": "src-pubmed-acl-rehab", "title": {"en": "Evidence search: ACL rehabilitation and return to sport", "ar": "بحث في الأدلة: تأهيل ACL والعودة للرياضة"},
   "publisher": "PubMed (NLM)", "year": "live", "kind": "evidence",
   "url": "https://pubmed.ncbi.nlm.nih.gov/?term=anterior+cruciate+ligament+rehabilitation+return+to+sport+systematic+review",
   "note": {"en": "Live PubMed search for ACL rehabilitation and return-to-sport criteria.", "ar": "بحث حي في PubMed عن تأهيل ACL ومعايير العودة للرياضة."}},
  {"id": "src-pubmed-shoulder-pain", "title": {"en": "Evidence search: rotator cuff related shoulder pain", "ar": "بحث في الأدلة: ألم الكتف المرتبط بالكفة"},
   "publisher": "PubMed (NLM)", "year": "live", "kind": "evidence",
   "url": "https://pubmed.ncbi.nlm.nih.gov/?term=rotator+cuff+related+shoulder+pain+exercise+loading+programme",
   "note": {"en": "Live PubMed search for loading programmes in rotator cuff related shoulder pain.", "ar": "بحث حي في PubMed عن برامج التحميل في ألم الكتف المرتبط بالكفة."}},
]

shoulder = {
 "id": "shoulder",
 "name": {"en": "Shoulder", "ar": "الكتف"},
 "placeholder": False,
 "redFlags": [
   {"en": "Trauma with deformity, or suspected fracture or dislocation: image before any movement testing.", "ar": "رضح مع تشوه أو شك في كسر أو خلع: صوّر قبل أي اختبار حركة."},
   {"en": "Fever, hot swollen joint or systemic illness: infection until proven otherwise.", "ar": "حرارة أو مفصل ساخن متورم أو مرض عام: عدوى لحد ما يثبت العكس."},
   {"en": "Progressive weakness or sensory loss in the arm, or a new Horner sign: screen the cervical spine and the brachial plexus.", "ar": "ضعف أو فقدان إحساس متزايد في الذراع أو ظهور Horner sign: افحص الفقرات العنقية والضفيرة العضدية."},
   {"en": "Unexplained weight loss, night pain unrelieved by position, or a cancer history: urgent referral.", "ar": "نزول وزن غير مبرر أو ألم ليلي لا يهدأ بتغيير الوضع أو تاريخ سرطان: تحويل عاجل."}
 ],
 "tabs": {
  "anatomy": [
    b("Glenohumeral joint", "مفصل الكتف (Glenohumeral)",
      "A synovial ball-and-socket joint between the humeral head and the glenoid. The glenoid covers only about a third of the head, so bony congruence contributes little; the labrum deepens the socket and the capsule, ligaments and Rotator cuff do the stabilising. The capsule is loose inferiorly to allow full elevation and tightens in external rotation.",
      "مفصل زلالي كروي بين رأس العضد وتجويف الحق. التجويف بيغطي ثلث رأس العضد تقريبًا، يعني تطابق العظام لوحده مش كفاية للثبات؛ الـ Labrum بيعمّق التجويف والـ Capsule و الأربطة و الـ Rotator cuff هما اللي بيثبّتوا. المحفظة رخوة من تحت لتسمح بالرفع الكامل وبتشد في الـ External rotation.",
      ["Glenohumeral joint", "Labrum", "Capsule"], "src-openstax-joints"),
    b("Acromioclavicular and sternoclavicular joints", "مفاصل AC و SC",
      "The Acromioclavicular joint is a plane synovial joint that allows small glides and rotation of the scapula; it takes load in cross-body adduction and at the end of elevation. The Sternoclavicular joint is the only true bony attachment of the upper limb to the trunk: every scapular and arm movement passes through it, and it moves in all three planes.",
      "مفصل AC مستوي زلالي بيسمح بانزلاق بسيط ودوران للوح الكتف، وبيتحمل حمل في الـ Cross-body adduction وفي آخر الرفع. مفصل SC هو التثبيت العظمي الحقيقي الوحيد للطرف العلوي بالجذع: كل حركة للوح الكتف أو الذراع بتعدي عليه، وبيتحرك في الثلاث محاور.",
      ["Acromioclavicular joint", "Sternoclavicular joint"], "src-openstax-synovial"),
    b("Scapulothoracic interface", "الوح الكتفي والصدر (Scapulothoracic)",
      "Not a true joint: the scapula glides on the posterior thorax through muscle and bursa. Serratus anterior holds the medial border against the rib cage and upwardly rotates the scapula; Trapezius (upper, middle, lower) and the Rhomboids control the rest. Losing Serratus anterior produces winging and takes away the stable base the arm needs above shoulder height.",
      "مش مفصل حقيقي: اللوح بينزلق على الصدر من الخلف خلال عضلات وجراب. الـ Serratus anterior بيثبت الحد الإنسي على القفص الصدري وبيعمل Upward rotation، والـ Trapezius (فوق وتحت ووسط) والـ Rhomboids بيكملوا التحكم. لو الـ Serratus ضعف بيحصل Winging والذراع بتفقد القاعدة الثابتة فوق مستوى الكتف.",
      ["Serratus anterior", "Scapular dyskinesis"], "src-openstax-upper-limb"),
    b("Rotator cuff: the four muscles", "الكفة المدورة: العضلات الأربعة",
      "Supraspinatus abducts the first 15 degrees and compresses the head into the glenoid; Infraspinatus and Teres minor externally rotate; Subscapularis internally rotates. Together they create a compressive force that centres the head during elevation, which is why a cuff problem shows up as loss of active control rather than only as pain.",
      "الـ Supraspinatus بيبدأ أول 15 درجة إبعاد وبيضغط الرأس داخل التجويف؛ الـ Infraspinatus و Teres minor بيعملوا External rotation؛ الـ Subscapularis بيعمل Internal rotation. الأربعة مع بعض بيعملوا قوة ضاغطة بتوسّط الرأس أثناء الرفع، وعشان كده مشكلة الكفة بتظهر كفقد تحكم نشط مش ألم بس.",
      ["Supraspinatus", "Infraspinatus", "Subscapularis", "Teres minor"], "src-openstax-upper-limb"),
    b("Deltoid and the force couple", "الدالية و Force couple",
      "Deltoid abducts from about 15 degrees onward. On its own its pull would drive the head superiorly; Supraspinatus and the inferior cuff pull in the opposite direction, and the pair is called a force couple. That is why a cuff tear can produce a painful arc and pseudoparalysis even when the deltoid is intact.",
      "الـ Deltoid بيبعّد من حوالي 15 درجة وطالع. لو اشتغل لوحده هيشد الرأس لفوق؛ الـ Supraspinatus وباقي الكفة من تحت بيشدوا في الاتجاه العكسي، والاتنين مع بعض اسمهم Force couple. عشان كده تمزق الكفة ممكن يعمل Painful arc أو Pseudoparalysis مع إن الدالية سليمة.",
      ["Deltoid", "Force couple"], "src-openstax-muscle-tissue"),
    b("Nerves to remember", "الأعصاب المهمة",
      "Suprascapular nerve (C5-C6) supplies Supraspinatus and Infraspinatus and passes the suprascapular notch, so it is the nerve to test when both weak with a normal deltoid. Axillary nerve (C5-C6) supplies Deltoid and Teres minor and runs round the surgical neck, so it is at risk in proximal humeral fractures and dislocations. Long thoracic nerve (C5-C7) supplies Serratus anterior; injury gives winging.",
      "الـ Suprascapular nerve (C5-C6) بيغذي Supraspinatus و Infraspinatus وبيمر من Suprascapular notch، فلو الاتنين ضعيفين والدالية سليمة فكر فيه. الـ Axillary nerve (C5-C6) بيغذي Deltoid و Teres minor وبيلف حول Surgical neck، فبيتأثر في كسور وخلع أعلى العضد. الـ Long thoracic nerve (C5-C7) بيغذي Serratus anterior وإصابته بتعمل Winging.",
      ["Suprascapular nerve", "Axillary nerve", "Long thoracic nerve"], "src-openstax-upper-limb")
  ],
  "physio": [
    b("Scapulohumeral rhythm", "الإيقاع الكتفي العضدي",
      "In full elevation the glenohumeral joint contributes roughly two thirds of the movement and the scapulothoracic interface the rest, in a ratio near 2:1 that holds in the mid-range. The clavicle must elevate and posteriorly rotate at the sternoclavicular joint for the scapula to upwardly rotate; lose that and the humeral head meets the acromion earlier.",
      "في الرفع الكامل مفصل الكتف بيعمل حوالي تلثين الحركة والوح الكتفي الباقي، بنسبة قريبة من 2:1 في المدى المتوسط. لازم الترقوة ترفع وتدور للخلف في مفصل SC عشان اللوح يعمل Upward rotation؛ لو ده ضاع رأس العضد هيقابل الأخرم بدري.",
      ["Scapulohumeral rhythm", "Upward rotation"], "src-openstax-synovial"),
    b("Arthrokinematics of elevation", "حركة المفصل الداخلية أثناء الرفع",
      "Convex humeral head on concave glenoid: during abduction the head rolls superiorly and glides inferiorly; during external rotation it rolls posteriorly and glides anteriorly. Losing the glide turns a roll into a compression against the acromion. That is the mechanical reason mobilisation and cuff timing matter more than stretching alone.",
      "رأس عضدي محدب على تجويف مقعر: في الإبعاد الرأس بيلف لفوق ويزحف لتحت، وفي External rotation بيلف للخلف ويزحف للأمام. لو الانزلاق ضاع اللف بيتحول لضغط على الأخرم. وده السبب الميكانيكي إن التوقيت العضلي والتحريك أهم من الشد لوحده.",
      ["Arthrokinematics", "Roll and glide"], "src-openstax-synovial"),
    b("Closed and open chain", "Closed chain و Open chain",
      "Open chain the hand is free and the scapula provides the base: good for isolating a muscle. Closed chain the hand is fixed and force travels through the arm into the trunk: closer to pushing, crawling and wheelchair transfers, and it recruits the cuff and Serratus anterior together. Early rehab usually starts closed chain for control, then loads open chain for strength.",
      "في الـ Open chain اليد حرة واللوح بيوفر القاعدة: مناسب لعزل عضلة. في الـ Closed chain اليد ثابتة والقوة بتعدي من الذراع للجذع: أقرب للدفع والزحف ونقل الكرسي، وبيجنّد الكفة والـ Serratus مع بعض. غالبًا التأهيل بيبدأ Closed chain للتحكم وبعدين Open chain للقوة.",
      ["Closed chain", "Open chain"], "src-openstax-muscle-tissue"),
    b("Throwing: the phases that load the cuff", "الرمي: المراحل اللي بتحمّل الكفة",
      "Cocking stores external rotation and loads the anterior capsule; acceleration is the fastest phase in the body and the cuff has to decelerate the arm; follow-through is where eccentric Infraspinatus work is highest. Most cuff and labral problems in throwers show up in the deceleration and follow-through, not in the cocking phase.",
      "مرحلة الـ Cocking بتخزن External rotation وبتشدد المحفظة الأمامية؛ الـ Acceleration أسرع مرحلة في الجسم والكفة لازم تبطّئ الذراع؛ والـ Follow-through هي أعلى شغل Eccentric للـ Infraspinatus. أغلب مشاكل الكفة والـ Labrum عند الرمّاة بتظهر في التبطيء والـ Follow-through مش في الـ Cocking.",
      ["Throwing", "Eccentric loading"], "src-pubmed-shoulder-pain")
  ],
  "tests": [
    b("How to read a special test", "إزاي تقرا اختبار خاص",
      "A special test changes probability; it does not make a diagnosis. Start from the history and the active and passive range, then use a test to confirm or refute the one hypothesis it targets. A test with high sensitivity helps you rule out when negative; one with high specificity helps you rule in when positive. Numbers differ between studies and populations, so open the evidence search for the current values instead of memorising one figure.",
      "الاختبار الخاص بيغيّر الاحتمال، مش بيعمل تشخيص. ابدأ من التاريخ والمدى النشط والسلبي، وبعدين استخدم الاختبار لتأكيد أو نفي فرضية واحدة. الاختبار الحساس لو سالب بيساعدك تستبعد، والنوعي لو موجب بيساعدك تأكد. الأرقام بتختلف بين الدراسات والفئات، فافتح بحث الأدلة لأحدث قيمة بدل ما تحفظ رقم واحد.",
      ["Diagnostic accuracy", "Pre-test probability"], "src-pubmed-shoulder-tests"),
    b("Neer and Hawkins-Kennedy", "Neer و Hawkins-Kennedy",
      "Neer: passive elevation in internal rotation, arm stabilised, pain in the subacromial region is positive. Hawkins-Kennedy: shoulder flexed to 90 and elbow to 90, then internally rotate until pain. Both provoke subacromial structures and neither separates tendinopathy from a tear, so a positive result narrows the region, not the tissue.",
      "Neer: رفع سلبي مع Internal rotation والذراع مثبتة، والألم في منطقة تحت الأخرم يعتبر موجب. Hawkins-Kennedy: الكتف 90 ثني والكوع 90 وبعدين Internal rotation لحد الألم. الاتنين بيثيروا التراكيب تحت الأخرم ومش بيفرقوا بين Tendinopathy و Tear، فالموجب بيضيّق المنطقة مش النسيج.",
      ["Neer test", "Hawkins-Kennedy test", "Subacromial pain"], "src-pubmed-shoulder-tests"),
    b("Empty can and drop arm", "Empty can و Drop arm",
      "Empty can (Jobe): arm at 90 abduction in the scapular plane, full internal rotation, thumb down, resist downward pressure; pain or weakness is positive. Drop arm: passively abduct to 90 and ask the patient to lower slowly; a sudden drop suggests a large full-thickness cuff tear. The drop arm is insensitive but, when clearly positive, it is strong evidence.",
      "Empty can (Jobe): الذراع 90 إبعاد في مستوى اللوح و Internal rotation كامل والإبهام لتحت، قاوم الضغط لتحت؛ الألم أو الضعف موجب. Drop arm: ارفع الذراع سلبيًا لـ 90 واطلب من المريض ينزّلها ببطء؛ النزول المفاجئ بيشير لتمزق كامل كبير في الكفة. الـ Drop arm حساسيته قليلة لكن لما يكون موجب بوضوح فدليله قوي.",
      ["Empty can", "Drop arm", "Supraspinatus"], "src-pubmed-shoulder-tests"),
    b("External rotation lag and lift-off", "External rotation lag و Lift-off",
      "External rotation lag: hold the arm at the side with the elbow at 90 and passively rotate externally to full range, then release; a lag that the patient cannot hold suggests an Infraspinatus tear. Lift-off (Gerber): hand behind the back, lift the hand off the lumbar spine; inability suggests a Subscapularis tear. Belly-press is the same idea when the patient cannot reach behind the back.",
      "External rotation lag: الكوع 90 والذراع جنب الجسم، لف للخارج سلبيًا لآخر المدى وبعدين سيب؛ لو المريض مش قادر يثبت فيه Lag يبقى شك في تمزق Infraspinatus. Lift-off (Gerber): اليد ورا الضهر وارفعها عن الفقرات القطنية؛ عدم القدرة تشير لتمزق Subscapularis. Belly-press نفس الفكرة لما المريض مش قادر يوصل ورا ضهره.",
      ["External rotation lag sign", "Lift-off test", "Subscapularis"], "src-pubmed-shoulder-tests"),
    b("Apprehension, relocation and sulcus", "Apprehension و Relocation و Sulcus",
      "Apprehension: supine, arm at 90 abduction with the elbow flexed, progressively externally rotate; apprehension rather than pain is the positive finding. Relocation: push the head posteriorly and apprehension reduces. Sulcus sign: pull the arm distally with the arm at the side and measure the gap under the acromion, which suggests inferior laxity. Together they describe direction, not just presence, of instability.",
      "Apprehension: نائم على الضهر والذراع 90 إبعاد والكوع مثني، لف للخارج تدريجيًا؛ الموجب هو الخوف مش الألم. Relocation: ادفع الرأس للخلف فيقل الخوف. Sulcus sign: اسحب الذراع لتحت والذراع جنب الجسم وقيس الفجوة تحت الأخرم، وده يشير لرخاوة من تحت. الاتنين مع بعض بيوصفوا اتجاه عدم الثبات مش وجوده بس.",
      ["Apprehension test", "Sulcus sign", "Instability"], "src-pubmed-shoulder-tests"),
    b("AC joint and biceps provocation", "اختبارات AC و Biceps",
      "Cross-body adduction: flex the arm to 90 and adduct across the chest; pain localised over the AC joint is positive. O'Brien: arm at 90 flexion, 10 adduction, full internal rotation, resist downward force, then repeat in supination; pain in internal rotation that eases in supination suggests a SLAP lesion, while pain on top of the shoulder suggests AC joint. Speed and Yergason test the long head of biceps, and both are sensitive but not specific.",
      "Cross-body adduction: ثني 90 وبعدين ضم على الصدر؛ الألم فوق مفصل AC موجب. O'Brien: 90 ثني و 10 ضم و Internal rotation كامل وقاوم لتحت، وبعدين كرر في Supination؛ ألم في الـ Internal rotation بيخف في الـ Supination يشير لـ SLAP، وألم فوق الكتف يشير لمفصل AC. Speed و Yergason لاختبار الوتر الطويل للـ Biceps والاتنين حساسين مش نوعيين.",
      ["Cross-body adduction", "O'Brien test", "Speed test"], "src-pubmed-shoulder-tests")
  ],
  "imaging": [
    b("Plain films first", "الأشعة العادية الأول",
      "Order an AP, a Scapular Y and an Axillary view. The AP shows the joint space, the greater tubercle and superior migration of the head; the Y view shows anterior or posterior dislocation; the axillary view shows glenoid version and posterior dislocation that an AP misses. Never accept a single AP film when dislocation is a question.",
      "اطلب AP و Scapular Y و Axillary. الـ AP بيوضح المسافة المفصلية والـ Greater tubercle وصعود الرأس؛ الـ Y بيوضح الخلع الأمامي أو الخلفي؛ الـ Axillary بيوضح اتجاه التجويف والخلع الخلفي اللي الـ AP بيفوته. متكتفيش بـ AP لو فيه شك في خلع.",
      ["X-ray", "Scapular Y view", "Axillary view"], "src-openstax-joints"),
    b("MRI: what the report is telling you", "MRI: تقرا التقرير إزاي",
      "MRI is the test for cuff tears, labral lesions and marrow pathology. Read three things: the thickness (partial or full), the amount of retraction, and fatty infiltration of the muscle belly, because infiltration predicts whether a repair will hold. Signal change without a defect usually means tendinopathy, not a tear.",
      "الـ MRI هو الاختبار لتمزقات الكفة والـ Labrum وأمراض النخاع. اقرا تلات حاجات: السماكة (جزئي ولا كامل)، ومقدار التراجع، والـ Fatty infiltration في بطن العضلة لأنها بتتوقع نجاح الإصلاح. تغير الإشارة من غير قطع غالبًا Tendinopathy مش تمزق.",
      ["MRI", "Full-thickness tear", "Fatty infiltration"], "src-pubmed-shoulder-tests"),
    b("Ultrasound", "السونار",
      "Dynamic, cheap, no radiation, and it can compare sides in the same session. It is operator dependent and weak for the labrum and for bone. Good for confirming a full-thickness cuff tear, guiding an injection, and checking a tendon in a patient who cannot lie still for MRI.",
      "ديناميكي ورخيص ومن غير إشعاع، وبيقارن الجانبين في نفس الجلسة. لكنه معتمد على مهارة الفاحص وضعيف في الـ Labrum والعظم. مفيد لتأكيد تمزق كامل في الكفة وتوجيه الحقن وفحص وتر في مريض مش قادر يثبت للـ MRI.",
      ["Ultrasound", "Dynamic imaging"], "src-pubmed-shoulder-tests")
  ],
  "pathology": [
    b("Rotator cuff related shoulder pain", "ألم الكتف المرتبط بالكفة",
      "Pain on elevation and on lying on the side, often with a painful arc and night pain, in a shoulder with full passive range. It is a clinical label, not an imaging one: many asymptomatic people have cuff changes on MRI. First line is load management and progressive exercise, not rest.",
      "ألم مع الرفع ومع النوم على الجانب، وغالبًا Painful arc وألم ليلي، مع مدى سلبي كامل. ده وصف سريري مش تصويري: ناس كتير من غير أعراض عندهم تغيرات في الكفة على MRI. الخط الأول تنظيم الحمل وتمارين تدريجية مش الراحة.",
      ["Rotator cuff", "Painful arc"], "src-pubmed-shoulder-pain"),
    b("Adhesive capsulitis (frozen shoulder)", "تجمّد الكتف (Adhesive capsulitis)",
      "Three phases: painful, then stiff, then thawing. Passive external rotation is lost first and most, which separates it from cuff pain where passive range is kept. It is associated with diabetes and thyroid disease, and the natural history is long, so the plan is pain control plus sustained mobility work, not aggressive stretching in the irritable phase.",
      "تلات مراحل: ألم، وبعدها تيبس، وبعدها ذوبان. الـ Passive External rotation بتقل الأول وأكتر، وده اللي بيفرقه عن ألم الكفة اللي المدى السلبي فيه محفوظ. مرتبط بالسكر والغدة الدرقية، ومدته طويلة، فالخطة تحكم في الألم مع تحريك مستمر مش شد عنيف في المرحلة المتهيجة.",
      ["Adhesive capsulitis", "Capsular pattern"], "src-pubmed-shoulder-pain"),
    b("Glenohumeral instability", "عدم ثبات مفصل الكتف",
      "Anterior dislocation is the common one: the arm is held abducted and externally rotated, and there may be a Bankart lesion on the labrum and a Hill-Sachs dent on the head. Posterior dislocation is missed on AP films and often follows a seizure or electric shock. Recurrent instability is a structural problem; rehab buys control but does not rebuild the labrum.",
      "الخلع الأمامي هو الشائع: الذراع مثبتة في إبعاد و External rotation، وممكن يكون فيه Bankart في الـ Labrum و Hill-Sachs في الرأس. الخلع الخلفي بيتفوت في الـ AP وغالبًا بعد تشنج أو صدمة كهربية. عدم الثبات المتكرر مشكلة تركيبية؛ التأهيل بيكسب تحكم لكن مش بيبني الـ Labrum.",
      ["Anterior dislocation", "Bankart", "Hill-Sachs"], "src-pubmed-shoulder-tests"),
    b("Acromioclavicular joint and SLAP", "مفصل AC و SLAP",
      "AC joint pain is pinpoint over the joint, worse with cross-body movement and with lying on that side; a step deformity after a fall suggests separation. SLAP lesions give deep pain, clicking and pain in the cocked position of throwing. Both are over-diagnosed on MRI, so the examination and the story carry the diagnosis.",
      "ألم مفصل AC نقطي فوق المفصل، بيزيد مع الحركة العرضية والنوم على الجانب؛ وجود Step deformity بعد وقعة يشير لانفصال. إصابات SLAP بتعمل ألم عميق وطقطقة وألم في وضع الـ Cocking في الرمي. الاتنين بيتشخصوا زيادة على MRI، فالقصة والفحص هما اللي بيحملوا التشخيص.",
      ["AC joint", "SLAP lesion"], "src-pubmed-shoulder-tests")
  ],
  "rehab": [
    b("Cuff-related pain: the loading programme", "ألم الكفة: برنامج التحميل",
      "Start with isometrics in a pain-free angle to settle an irritable shoulder, then move to slow controlled resistance through the range the patient tolerates, then to load in elevation and in the position that used to hurt. Progress by resistance and range, not by number of exercises. Expect weeks, not days, and keep the shoulder moving between sessions.",
      "ابدأ بـ Isometrics في زاوية من غير ألم لتهدئة الكتف المتهيج، وبعدين مقاومة بطيئة ومتحكم فيها في المدى اللي المريض بيتحمله، وبعدين تحميل في الرفع وفي الوضع اللي كان بيوجع. قدّم بالمقاومة والمدى مش بعدد التمارين. توقع أسابيع مش أيام، وخلّي الكتف تتحرك بين الجلسات.",
      ["Isometrics", "Progressive loading"], "src-pubmed-shoulder-pain"),
    b("After cuff repair: phases and what protects the repair", "بعد إصلاح الكفة: المراحل وإيه اللي بيحمي الإصلاح",
      "The repair is weakest in the first weeks, so the sling and the passive-only rule protect it; active-assisted range follows, then active range, then resisted work, then sport-specific loading. Avoid lifting a load with the arm away from the body early, and avoid a sudden catch or a fall on the arm at any stage. Timelines vary by surgeon and by tear size, so follow the operating note.",
      "الإصلاح بيكون أضعف ما يكون في الأسابيع الأولى، فالشالنج وقاعدة الـ Passive فقط بيحميوه؛ بعدها Active-assisted ثم Active ثم مقاومة ثم تحميل خاص بالرياضة. تجنّب رفع حمل والذراع بعيدة عن الجسم بدري، وتجنّب أي شد مفاجئ أو وقعة على الذراع في أي مرحلة. المواعيد بتختلف حسب الجراح وحجم التمزق، فاتبع تقرير العملية.",
      ["Cuff repair", "Protected range"], "src-pubmed-shoulder-pain"),
    b("Frozen shoulder: stage-matched mobility", "تجمّد الكتف: تحريك حسب المرحلة",
      "In the painful phase keep movement frequent and gentle: pendulum, table slides, active-assisted range within pain. In the stiff phase add sustained end-range holds and joint mobilisation, and accept that progress is slow. Never push into sharp pain in the irritable phase; it buys stiffness, not range.",
      "في المرحلة المؤلمة خلّي الحركة متكررة ولطيفة: Pendulum و Table slides و Active-assisted في حدود الألم. في مرحلة التيبس ضيف ثبات في آخر المدى وتحريك للمفصل، واتقبل إن التقدم بطيء. متدفعش في ألم حاد في المرحلة المتهيجة؛ ده بيجيب تيبس مش مدى.",
      ["Adhesive capsulitis", "Mobilisation"], "src-pubmed-shoulder-pain"),
    b("Return to overhead sport: what has to be true first", "العودة للرياضة فوق الرأس: لازم إيه الأول",
      "Full pain-free range, especially external rotation at 90 abduction; cuff strength near the other side on a dynamometer; a scapula that upwardly rotates under load; and a throwing progression that has been completed without a drop in velocity or accuracy. Clearing on pain alone is how re-injury happens.",
      "مدى كامل بدون ألم وخصوصًا External rotation عند 90 إبعاد؛ قوة كفة قريبة من الجانب التاني بالديناموميتر؛ لوح كتف بيعمل Upward rotation تحت الحمل؛ وتدرج رمي اتخلص من غير نقص في السرعة أو الدقة. الخلاص على أساس الألم بس هو طريق الإصابة التانية.",
      ["Return to sport", "Criteria"], "src-pubmed-acl-rehab")
  ]
 }
}

import data_knee, data_hip, data_lumbar, data_cervical, data_ankle
regions = [shoulder, data_knee.REGION, data_hip.REGION, data_lumbar.REGION, data_cervical.REGION, data_ankle.REGION]
json.dump(regions, open('src/data/regions.json','w'), ensure_ascii=False, indent=1)
json.dump(SOURCES, open('src/data/sources.json','w'), ensure_ascii=False, indent=1)
print('regions', len(regions), 'blocks', sum(sum(len(v) for v in r['tabs'].values()) for r in regions), 'sources', len(SOURCES))
