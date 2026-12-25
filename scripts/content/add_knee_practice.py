"""Knee practice content: one case, one quiz, one flashcard deck.

Run: python3 scripts/content/add_knee_practice.py
Appends to src/data/cases.json, quiz.json and flashcards.json, replacing an entry
with the same id so the script can be re-run.
"""
import json
from pathlib import Path

DATA = Path(__file__).resolve().parents[2] / 'src' / 'data'


def pair(en, ar):
    return {'en': en, 'ar': ar}


CASE = {
    'id': 'case-knee-acl',
    'title': pair(
        'Case 3: The knee that gave way on a pivot',
        'الحالة 3: ركبة خذلته وهو بيلف',
    ),
    'summary': pair(
        'A 22-year-old footballer planted his right foot to change direction, felt a pop and was on the ground within seconds. '
        'The knee swelled within three hours. Three days later he walks with a limp and says the knee "gives" when he turns.',
        'لاعب كرة قدم 22 سنة غرز رجله اليمين وهو بيغير اتجاهه، حس بـ pop ووقع على الأرض في ثواني. '
        'الركبة ورمت في أقل من تلات ساعات. بعد تلات أيام بيمشي بيعرج وبيقول إن الركبة "بتخونه" لما بيلف.',
    ),
    'steps': [
        {
            'id': 'k1',
            'kind': 'history',
            'prompt': pair(
                'Which history detail raises suspicion of an ACL rupture rather than a meniscal tear?',
                'أي تفصيلة في التاريخ المرضي ترفع الشك في ACL rupture أكتر من Meniscal tear؟',
            ),
            'options': [
                {
                    'id': 'a',
                    'text': pair(
                        'A pop at the moment of injury, swelling within a few hours, and giving way when turning',
                        'سماع pop وقت الإصابة، ورم في خلال ساعات، وخيانة الركبة عند اللف',
                    ),
                    'correct': True,
                    'evidence': pair(
                        'A pop with a fast haemarthrosis and pivot instability is the classic acute ACL picture. '
                        'The swelling is blood inside the joint, which fills quickly; a meniscal tear usually swells slowly over a day or more.',
                        'الـ pop مع haemarthrosis سريع وعدم ثبات عند اللف هو الصورة الكلاسيكية للـ acute ACL. '
                        'الورم دم داخل المفصل وبيتجمّع بسرعة؛ الـ meniscal tear عادةً بيورم ببطء على مدار يوم أو أكتر.',
                    ),
                },
                {
                    'id': 'b',
                    'text': pair(
                        'Swelling that appeared the next morning',
                        'ورم ظهر تاني يوم الصبح',
                    ),
                    'correct': False,
                    'evidence': pair(
                        'Slow swelling suggests a reactive effusion, more in keeping with meniscal or chondral irritation than an acute haemarthrosis.',
                        'الورم البطيء يوحي بـ reactive effusion، أقرب لتهيج meniscal أو chondral من haemarthrosis حاد.',
                    ),
                },
                {
                    'id': 'c',
                    'text': pair(
                        'Pain exactly on the joint line with true locking',
                        'ألم بالظبط على خط المفصل مع locking حقيقي',
                    ),
                    'correct': False,
                    'evidence': pair(
                        'Joint-line pain with locking points at a meniscal tear, not at the ligament itself.',
                        'ألم خط المفصل مع locking بيوجّه للـ meniscal tear مش للرباط نفسه.',
                    ),
                },
                {
                    'id': 'd',
                    'text': pair(
                        'Pain only at the end of full flexion',
                        'ألم بس في آخر الثني الكامل',
                    ),
                    'correct': False,
                    'evidence': pair(
                        'End-range pain is non-specific and appears in patellofemoral pain, fat-pad irritation and meniscal tears alike.',
                        'ألم آخر المدى غير نوعي وبيظهر في patellofemoral pain و fat-pad irritation و meniscal tears بنفس الدرجة.',
                    ),
                },
            ],
        },
        {
            'id': 'k2',
            'kind': 'tests',
            'prompt': pair(
                'Which clinical test gives you the most information in this first visit?',
                'أي اختبار في العيادة بيديك أكبر معلومة في أول زيارة؟',
            ),
            'options': [
                {
                    'id': 'a',
                    'text': pair('Lachman test at about 20-30 degrees of flexion', 'Lachman test عند 20-30 درجة ثني'),
                    'correct': True,
                    'evidence': pair(
                        'Lachman is the most sensitive clinical test for an ACL rupture and stays reliable in an acute, swollen, guarded knee, '
                        'because the hamstrings cannot splint the tibia at that angle.',
                        'Lachman أكتر اختبار حساس للـ ACL rupture ويفضل موثوق في الركبة الحادة المتورمة والمتحفظة، '
                        'لأن الـ hamstrings مش قادرة تثبّت الـ tibia في الزاوية دي.',
                    ),
                },
                {
                    'id': 'b',
                    'text': pair('Anterior drawer at 90 degrees of flexion', 'Anterior drawer عند 90 درجة ثني'),
                    'correct': False,
                    'evidence': pair(
                        'It tests the same ligament but hamstring guarding and the effusion make it less reliable in the acute knee.',
                        'بيختبر نفس الرباط لكن الـ hamstring guarding والـ effusion بيقللوا دقته في الركبة الحادة.',
                    ),
                },
                {
                    'id': 'c',
                    'text': pair('Pivot shift test in the first week', 'Pivot shift test في أول أسبوع'),
                    'correct': False,
                    'evidence': pair(
                        'Pivot shift is highly specific but painful and hard to elicit while the knee is swollen and the patient is guarding. '
                        'It is more useful once swelling settles or under anaesthesia.',
                        'الـ Pivot shift عالي الـ specificity لكنه مؤلم وصعب استثارته والركبة متورمة والمريض متحفظ. '
                        'أنفع بعد ما الورم يهدى أو تحت التخدير.',
                    ),
                },
                {
                    'id': 'd',
                    'text': pair('McMurray test as the only test', 'McMurray test كاختبار وحيد'),
                    'correct': False,
                    'evidence': pair(
                        'McMurray looks for a meniscal tear and says nothing about the ligament that is the main question here.',
                        'McMurray بيدوّر على meniscal tear ومش بيقول حاجة عن الرباط اللي هو السؤال الأساسي هنا.',
                    ),
                },
            ],
        },
        {
            'id': 'k3',
            'kind': 'differential',
            'prompt': pair(
                'In a pivoting injury like this, which structure is most often injured together with the ACL?',
                'في إصابة لف زي دي، أنهي تركيب بيتأذى مع الـ ACL أكتر من غيره؟',
            ),
            'options': [
                {
                    'id': 'a',
                    'text': pair('The lateral meniscus', 'الـ Lateral meniscus'),
                    'correct': True,
                    'evidence': pair(
                        'In acute ACL ruptures the lateral meniscus is the usual companion injury; the medial meniscus becomes the common one later, '
                        'in a chronically unstable knee.',
                        'في الـ acute ACL ruptures الـ lateral meniscus هو الرفيق المعتاد؛ الـ medial meniscus بيبقى الأشهر بعد كده، '
                        'في الركبة المزمنة غير المستقرة.',
                    ),
                },
                {
                    'id': 'b',
                    'text': pair('The medial meniscus, always', 'الـ Medial meniscus دايماً'),
                    'correct': False,
                    'evidence': pair(
                        'Medial meniscal tears dominate in chronic ACL deficiency, not in the acute injury.',
                        'تمزقات الـ medial meniscus بتغلب في الـ chronic ACL deficiency مش في الإصابة الحادة.',
                    ),
                },
                {
                    'id': 'c',
                    'text': pair('The patellar tendon', 'الـ Patellar tendon'),
                    'correct': False,
                    'evidence': pair(
                        'Patellar tendon rupture follows a different mechanism: a strong quadriceps contraction against a loaded, flexed knee, '
                        'with a high patella and inability to straight-leg raise.',
                        'تمزق الـ patellar tendon ميكانيزم مختلف: انقباض quadriceps قوي على ركبة مثنية ومحمّلة، '
                        'مع patella عالية وعدم قدرة على رفع الساق المستقيم.',
                    ),
                },
                {
                    'id': 'd',
                    'text': pair('The posterior cruciate ligament', 'الـ Posterior cruciate ligament'),
                    'correct': False,
                    'evidence': pair(
                        'PCL injuries come from a direct blow to the front of the tibia, such as a dashboard injury, not from a pivot.',
                        'إصابات الـ PCL بتيجي من ضربة مباشرة على مقدمة الـ tibia زي dashboard injury، مش من اللف.',
                    ),
                },
            ],
        },
        {
            'id': 'k4',
            'kind': 'imaging',
            'prompt': pair(
                'What imaging do you order, and when?',
                'تطلب أنهي تصوير، وإمتى؟',
            ),
            'options': [
                {
                    'id': 'a',
                    'text': pair(
                        'Plain radiographs now to exclude a fracture, then MRI to confirm the ligament and look for meniscal and chondral damage',
                        'أشعة عادية دلوقتي لاستبعاد الكسر، وبعدين MRI لتأكيد الرباط والبحث عن إصابة meniscal و chondral',
                    ),
                    'correct': True,
                    'evidence': pair(
                        'Radiographs are cheap and exclude a fracture or a Segond avulsion; MRI then shows the ligament and the associated injuries '
                        'that change the plan. In a young athlete MRI is worth doing before reconstruction.',
                        'الأشعة رخيصة وبتستبعد الكسر أو Segond avulsion؛ بعدها الـ MRI بيوضّح الرباط والإصابات المصاحبة '
                        'اللي بتغيّر الخطة. في لاعب صغير الـ MRI مستحق قبل الـ reconstruction.',
                    ),
                },
                {
                    'id': 'b',
                    'text': pair('MRI in the emergency department on day one', 'MRI في الطوارئ في أول يوم'),
                    'correct': False,
                    'evidence': pair(
                        'An MRI in the first days is readable but the haemarthrosis and pain make the examination difficult, '
                        'and it delays nothing that cannot wait for a clinic appointment.',
                        'الـ MRI في أول أيام بيكون مقروء لكن الـ haemarthrosis والألم بيصعّبوا الفحص، '
                        'ومش بيوفّر وقت في حاجة مستعجلة.',
                    ),
                },
                {
                    'id': 'c',
                    'text': pair('Ultrasound of the knee', 'Ultrasound على الركبة'),
                    'correct': False,
                    'evidence': pair(
                        'Ultrasound shows effusion, tendons and ligaments near the surface, but it cannot reliably show the ACL inside the joint.',
                        'الـ Ultrasound بيوضّح الـ effusion والأوتار والأربطة السطحية، لكنه مش بيعرض الـ ACL جوه المفصل بشكل موثوق.',
                    ),
                },
                {
                    'id': 'd',
                    'text': pair('No imaging unless he wants surgery', 'مفيش تصوير إلا لو عايز جراحة'),
                    'correct': False,
                    'evidence': pair(
                        'Rehabilitation planning, the meniscal question and the athlete\'s own decisions all need the diagnosis confirmed first.',
                        'خطة الـ rehabilitation وسؤال الـ meniscus وقرار اللاعب نفسه كلهم محتاجين تشخيص مؤكد الأول.',
                    ),
                },
            ],
        },
        {
            'id': 'k5',
            'kind': 'rehab',
            'prompt': pair(
                'What is the first target of rehabilitation in the first two weeks?',
                'إيه أول هدف في الـ rehabilitation في أول أسبوعين؟',
            ),
            'options': [
                {
                    'id': 'a',
                    'text': pair(
                        'Control the effusion and get full passive extension with a quadriceps that fires',
                        'السيطرة على الـ effusion والوصول لبسط سلبي كامل مع quadriceps بيشتغل',
                    ),
                    'correct': True,
                    'evidence': pair(
                        'Effusion inhibits the quadriceps, and lost extension is the deficit that is hardest to win back later. '
                        'Both come before strength and before any running.',
                        'الـ effusion بيثبّط الـ quadriceps، وفقدان البسط هو النقص الأصعب في استرجاعه بعدين. '
                        'الاتنين قبل القوة وقبل أي جري.',
                    ),
                },
                {
                    'id': 'b',
                    'text': pair('Cutting and agility drills as soon as pain allows', 'تدريبات الـ cutting والـ agility أول ما الألم يسمح'),
                    'correct': False,
                    'evidence': pair(
                        'Plyometric and cutting work needs a quiet knee, full extension and near-symmetrical quadriceps strength first.',
                        'شغل الـ plyometric والـ cutting محتاج ركبة هادية وبسط كامل وقوة quadriceps شبه متساوية الأول.',
                    ),
                },
                {
                    'id': 'c',
                    'text': pair('Heavy open-chain resisted extension from 90 degrees in week one', 'Open-chain resisted extension تقيل من 90 درجة في الأسبوع الأول'),
                    'correct': False,
                    'evidence': pair(
                        'Heavy open-chain work from deep flexion loads the graft and the patellofemoral joint early; it is introduced later and in a controlled range.',
                        'الشغل الـ open-chain التقيل من ثني عميق بيحمّل الـ graft والـ patellofemoral joint بدري؛ بيتأجل وبيبدأ بمدى محدد.',
                    ),
                },
                {
                    'id': 'd',
                    'text': pair('Return to play when the knee is pain-free', 'العودة للملعب لما الركبة تبقى بدون ألم'),
                    'correct': False,
                    'evidence': pair(
                        'Pain-free is not a criterion. Return needs full range, strength symmetry, hop-test symmetry and a psychological readiness check, '
                        'usually nine months or more after reconstruction.',
                        'خلوّها من الألم مش معيار. العودة محتاجة مدى كامل وتماثل قوة وتماثل hop tests وفحص جاهزية نفسية، '
                        'وغالباً تسع شهور أو أكتر بعد الـ reconstruction.',
                    ),
                },
            ],
        },
    ],
}

QUIZ = {
    'id': 'knee-basics',
    'title': pair('Knee: mechanism, tests and injuries', 'الركبة: الميكانيزم والاختبارات والإصابات'),
    'questions': [
        {
            'id': 'kq1',
            'stem': pair(
                'A 19-year-old lands from a jump, feels a pop and swells within two hours. Which mechanism best fits an ACL rupture?',
                'لاعب 19 سنة نزل من قفزة، حس بـ pop وورم في خلال ساعتين. أنهي ميكانيزم يناسب ACL rupture أكتر؟',
            ),
            'options': [
                {'id': 'a', 'text': pair('Non-contact deceleration with the knee near extension and a valgus twist', 'Deceleration بدون احتكاك والركبة قريبة من البسط مع valgus ولف')},
                {'id': 'b', 'text': pair('A direct blow to the front of the bent knee', 'ضربة مباشرة على مقدمة الركبة المثنية')},
                {'id': 'c', 'text': pair('A fall onto the point of the flexed knee', 'الوقوع على نقطة الركبة المثنية')},
                {'id': 'd', 'text': pair('A twisting injury with the knee flexed past 120 degrees', 'إصابة لف والركبة مثنية أكتر من 120 درجة')},
            ],
            'correctId': 'a',
            'explanation': pair(
                'Most ACL ruptures are non-contact: deceleration, landing or a pivot with the knee close to extension and the tibia rotating on the femur. '
                'A blow to the front of the bent knee is the PCL mechanism.',
                'أغلب تمزقات الـ ACL غير احتكاكية: deceleration أو landing أو pivot والركبة قريبة من البسط والـ tibia بتلف على الـ femur. '
                'الضربة على مقدمة الركبة المثنية هي ميكانيزم الـ PCL.',
            ),
        },
        {
            'id': 'kq2',
            'stem': pair(
                'A patient reports clicking and pain on the medial joint line, worse on squatting. McMurray reproduces the pain. What does this suggest?',
                'مريض بيشكو من طقطقة وألم على خط المفصل الإنسي، بيزيد مع القرفصاء. McMurray بيعيد إنتاج الألم. ده يوحي بإيه؟',
            ),
            'options': [
                {'id': 'a', 'text': pair('Medial meniscal tear', 'Medial meniscal tear')},
                {'id': 'b', 'text': pair('ACL rupture', 'ACL rupture')},
                {'id': 'c', 'text': pair('Patellar tendinopathy', 'Patellar tendinopathy')},
                {'id': 'd', 'text': pair('Lateral collateral ligament sprain', 'Lateral collateral ligament sprain')},
            ],
            'correctId': 'a',
            'explanation': pair(
                'Joint-line pain, clicking and a positive McMurray point at the meniscus. The medial meniscus is the one loaded in a deep squat.',
                'ألم خط المفصل والطقطقة و McMurray إيجابي بيوجّهوا للـ meniscus. الـ medial meniscus هو اللي بيتحمّل في القرفصاء العميق.',
            ),
        },
        {
            'id': 'kq3',
            'stem': pair(
                'A knee is locked in about 30 degrees of flexion and cannot be straightened. What is the most likely cause?',
                'ركبة مقفولة عند حوالي 30 درجة ثني ومش قادرة تتفرد. إيه السبب الأرجح؟',
            ),
            'options': [
                {'id': 'a', 'text': pair('A displaced bucket-handle meniscal tear', 'Displaced bucket-handle meniscal tear')},
                {'id': 'b', 'text': pair('An ACL rupture alone', 'ACL rupture لوحده')},
                {'id': 'c', 'text': pair('Patellofemoral pain syndrome', 'Patellofemoral pain syndrome')},
                {'id': 'd', 'text': pair('A quadriceps strain', 'Quadriceps strain')},
            ],
            'correctId': 'a',
            'explanation': pair(
                'True locking means a mechanical block: a displaced meniscal fragment, usually a bucket-handle tear, caught between the condyles. '
                'It needs prompt orthopaedic referral, not exercises.',
                'الـ locking الحقيقي معناه عائق ميكانيكي: جزء meniscus متزحلق، غالباً bucket-handle tear، محشور بين الـ condyles. '
                'محتاج تحويل عاجل لعظام مش تمارين.',
            ),
        },
        {
            'id': 'kq4',
            'stem': pair(
                'Which finding supports patellofemoral pain rather than a meniscal tear?',
                'أنهي نتيجة تدعم patellofemoral pain أكتر من meniscal tear؟',
            ),
            'options': [
                {'id': 'a', 'text': pair('Pain on stairs and prolonged sitting, with a quiet joint and no effusion', 'ألم على السلالم والجلوس الطويل، مع مفصل هادي بدون effusion')},
                {'id': 'b', 'text': pair('A large effusion with a positive ballottement', 'Effusion كبير مع ballottement إيجابي')},
                {'id': 'c', 'text': pair('Locking in flexion', 'Locking في الثني')},
                {'id': 'd', 'text': pair('Pain reproduced only by a varus stress test', 'ألم بيتولد بس مع varus stress test')},
            ],
            'correctId': 'a',
            'explanation': pair(
                'Patellofemoral pain is a clinical diagnosis: pain on loaded flexion such as stairs, squats and sitting, usually with no effusion and no mechanical block.',
                'ألم الـ patellofemoral تشخيص سريري: ألم مع الثني المحمّل زي السلالم والقرفصاء والجلوس، وغالباً بدون effusion وبدون عائق ميكانيكي.',
            ),
        },
        {
            'id': 'kq5',
            'stem': pair(
                'A 16-year-old had a patella dislocate laterally and is now anxious about it happening again. Which test assesses the main stabiliser?',
                'شاب 16 سنة حصل له خلع للـ patella للخارج وخايف يتكرر. أنهي اختبار بيقيّم المثبّت الأساسي؟',
            ),
            'options': [
                {'id': 'a', 'text': pair('Patellar apprehension test with lateral glide', 'Patellar apprehension test مع lateral glide')},
                {'id': 'b', 'text': pair('Lachman test', 'Lachman test')},
                {'id': 'c', 'text': pair('McMurray test', 'McMurray test')},
                {'id': 'd', 'text': pair('Posterior drawer test', 'Posterior drawer test')},
            ],
            'correctId': 'a',
            'explanation': pair(
                'The medial patellofemoral ligament is the main restraint to lateral displacement. Apprehension with a lateral glide, not pain alone, is the finding; '
                'the same ligament is the one reconstructed after recurrent dislocation.',
                'الـ medial patellofemoral ligament هو المثبّت الأساسي ضد الانزياح للخارج. الـ apprehension مع lateral glide، مش الألم لوحده، هو النتيجة؛ '
                'ونفس الرباط هو اللي بيتعمله reconstruction في الخلع المتكرر.',
            ),
        },
        {
            'id': 'kq6',
            'stem': pair(
                'Which feature is least typical of knee osteoarthritis?',
                'أنهي صفة أقل ما تكون نموذجية في خشونة الركبة؟',
            ),
            'options': [
                {'id': 'a', 'text': pair('Morning stiffness lasting more than an hour every day', 'Stiffness صباحي أكتر من ساعة كل يوم')},
                {'id': 'b', 'text': pair('Pain worse with walking and relieved by rest', 'ألم بيزيد مع المشي ويرتاح بالراحة')},
                {'id': 'c', 'text': pair('Crepitus and bony enlargement at the joint line', 'Crepitus وتضخم عظمي على خط المفصل')},
                {'id': 'd', 'text': pair('Pain on climbing stairs and rising from a chair', 'ألم مع طلوع السلالم والقيام من الكرسي')},
            ],
            'correctId': 'a',
            'explanation': pair(
                'Osteoarthritis stiffness is short, usually under 30 minutes. Morning stiffness over an hour, with swelling and warmth, points to an inflammatory arthritis '
                'and needs a different workup.',
                'stiffness الخشونة قصير، عادةً أقل من 30 دقيقة. الـ stiffness الصباحي أكتر من ساعة مع ورم وسخونة بيوجّه لالتهاب مفاصل التهابي '
                'ومحتاج فحوصات مختلفة.',
            ),
        },
        {
            'id': 'kq7',
            'stem': pair(
                'Why is valgus stress tested at 30 degrees of flexion rather than in full extension?',
                'ليه بنختبر valgus stress عند 30 درجة ثني مش في البسط الكامل؟',
            ),
            'options': [
                {'id': 'a', 'text': pair('At 30 degrees the capsule and cruciates are slack, so the test isolates the MCL', 'عند 30 درجة الكبسولة والـ cruciates مرتخية، فالاختبار بيعزل الـ MCL')},
                {'id': 'b', 'text': pair('Because the MCL is longest in extension', 'لأن الـ MCL أطول ما يكون في البسط')},
                {'id': 'c', 'text': pair('Because the patella blocks the test in extension', 'لأن الـ patella بيعوق الاختبار في البسط')},
                {'id': 'd', 'text': pair('Because hamstring tone is highest in extension', 'لأن توتر الـ hamstrings أعلى في البسط')},
            ],
            'correctId': 'a',
            'explanation': pair(
                'In full extension the capsule and cruciates are taut and share the load, so a positive test means more than an MCL sprain. '
                'At 30 degrees only the MCL resists valgus.',
                'في البسط الكامل الكبسولة والـ cruciates مشدودة وبتشارك في الحمل، فاختبار إيجابي معناه أكتر من MCL sprain. '
                'عند 30 درجة الـ MCL لوحده هو اللي بيقاوم الـ valgus.',
            ),
        },
        {
            'id': 'kq8',
            'stem': pair(
                'A patient was in a car crash and his knee hit the dashboard. He has a posterior sag and a positive posterior drawer. What is injured?',
                'مريض في حادثة عربية وركبته خبطت في التابلوه. عنده posterior sag و posterior drawer إيجابي. إيه اللي اتأذى؟',
            ),
            'options': [
                {'id': 'a', 'text': pair('The posterior cruciate ligament', 'الـ Posterior cruciate ligament')},
                {'id': 'b', 'text': pair('The anterior cruciate ligament', 'الـ Anterior cruciate ligament')},
                {'id': 'c', 'text': pair('The medial collateral ligament', 'الـ Medial collateral ligament')},
                {'id': 'd', 'text': pair('The patellar tendon', 'الـ Patellar tendon')},
            ],
            'correctId': 'a',
            'explanation': pair(
                'A dashboard injury drives the tibia backwards and ruptures the PCL. The posterior sag sign is the tibia settling back; the posterior drawer confirms it.',
                'إصابة التابلوه بتدفع الـ tibia للخلف وبتقطع الـ PCL. الـ posterior sag هو نزول الـ tibia للخلف؛ والـ posterior drawer بيأكد.',
            ),
        },
    ],
}

DECK = {
    'id': 'knee-tests',
    'title': pair('Knee special tests', 'الاختبارات الخاصة للركبة'),
    'cards': [
        {'id': 'kc1', 'front': pair('What does the Lachman test assess and how is it done?', 'الـ Lachman test بيقيّم إيه وإزاي بيتعمل؟'), 'back': pair('ACL integrity. Knee at 20-30 degrees of flexion, stabilise the femur, draw the tibia forward. A soft end point with increased translation is positive, and it is the most sensitive test for an ACL rupture.', 'سلامة الـ ACL. الركبة عند 20-30 درجة ثني، ثبّت الـ femur واسحب الـ tibia للأمام. نهاية طرية مع زيادة الإزاحة = إيجابي، وهو أكتر اختبار حساس للـ ACL rupture.')},
        {'id': 'kc2', 'front': pair('What does the pivot shift test look like when positive?', 'الـ Pivot shift test شكله إيه لما يكون إيجابي؟'), 'back': pair('With the knee extended and the tibia internally rotated, valgus and flexion make the tibia subluxate forward; around 30 degrees it clunks back into place. Highly specific for ACL rupture.', 'والركبة مفرودة والـ tibia مدوّرة داخلياً، الـ valgus مع الثني بيخلّي الـ tibia تنزلق للأمام؛ عند حوالي 30 درجة بترجع مكانها بـ clunk. عالي الـ specificity للـ ACL rupture.')},
        {'id': 'kc3', 'front': pair('What does McMurray test for, and what counts as positive?', 'الـ McMurray بيدوّر على إيه، وإيه اللي يعتبر إيجابي؟'), 'back': pair('A meniscal tear. Flex the knee fully, rotate the tibia and extend; a click or pain on the joint line is positive. External rotation loads the medial meniscus, internal rotation the lateral.', 'Meniscal tear. اثني الركبة بالكامل، دوّر الـ tibia وافرد؛ طقطقة أو ألم على خط المفصل = إيجابي. الدوران الخارجي بيحمّل الـ medial meniscus والداخلي الـ lateral.')},
        {'id': 'kc4', 'front': pair('When is the Thessaly test used and what is a positive result?', 'إمتى بنستخدم Thessaly test وإيه النتيجة الإيجابية؟'), 'back': pair('A meniscal screen. The patient stands on one leg and twists the body with the knee at 20 degrees of flexion. Pain or a click at the joint line is positive; it is cheap and quick but depends on the patient balancing.', 'فحص للـ meniscus. المريض واقف على رجل واحدة ويلف جسمه والركبة عند 20 درجة ثني. ألم أو طقطقة على خط المفصل = إيجابي؛ سريع ورخيص لكن بيعتمد على توازن المريض.')},
        {'id': 'kc5', 'front': pair('Why test valgus stress at both 0 and 30 degrees?', 'ليه بنختبر valgus stress عند 0 و30 درجة؟'), 'back': pair('At 30 degrees the MCL is isolated. In full extension the capsule and cruciates are taut, so laxity there means a more severe, multi-ligament injury.', 'عند 30 درجة الـ MCL معزول. في البسط الكامل الكبسولة والـ cruciates مشدودة، فالرخاوة هناك معناها إصابة أشد ومتعددة الأربطة.')},
        {'id': 'kc6', 'front': pair('What is the posterior sag sign?', 'إيه هو الـ posterior sag sign؟'), 'back': pair('With the hip and knee flexed to 90 degrees and the leg supported, a PCL-deficient tibia drops backwards relative to the femur. It is the visual partner of the posterior drawer test.', 'والـ hip والـ knee عند 90 درجة والساق مسنودة، الـ tibia الناقص منه الـ PCL بيهبط للخلف بالنسبة للـ femur. هو الشكل المرئي للـ posterior drawer test.')},
        {'id': 'kc7', 'front': pair('What does the patellar apprehension test look for?', 'الـ Patellar apprehension test بيدوّر على إيه؟'), 'back': pair('Lateral patellar instability. With the knee relaxed in slight flexion the examiner pushes the patella laterally; the patient tenses, grabs the leg or reports fear of dislocation. Apprehension counts, not pain alone.', 'عدم ثبات الـ patella للخارج. والركبة مرتخية في ثني بسيط الفاحص بيدفع الـ patella للخارج؛ المريض بيتوتر أو بيمسك رجله أو بيقول خايف تتخلع. الـ apprehension هو المعيار مش الألم لوحده.')},
        {'id': 'kc8', 'front': pair('How do you test for a knee effusion?', 'إزاي تختبر وجود effusion في الركبة؟'), 'back': pair('Ballottement: empty the suprapatellar pouch with one hand and tap the patella down with the other; a floating tap means a moderate effusion. A bulge sign appears with smaller amounts.', 'Ballottement: افرّغ الـ suprapatellar pouch بإيد واضرب الـ patella لتحت بالتانية؛ نقرة عائمة معناها effusion متوسط. الـ bulge sign بيظهر مع كميات أقل.')},
        {'id': 'kc9', 'front': pair('What does the sweep (bulge) test detect?', 'الـ Sweep test بيكشف إيه؟'), 'back': pair('A small effusion. Stroke the medial gutter upwards to push fluid laterally, then stroke the lateral side; a fluid wave returning to the medial side is positive.', 'Effusion صغير. امسح الجانب الإنسي لأعلى لدفع السائل للخارج، وبعدين امسح الجانب الخارجي؛ رجوع موجة السائل للإنسي = إيجابي.')},
        {'id': 'kc10', 'front': pair('What does the Apley grind test assess?', 'الـ Apley grind test بيقيّم إيه؟'), 'back': pair('Meniscal pathology. Prone, knee flexed to 90 degrees: compression with rotation (grind) stresses the meniscus, distraction with rotation stresses the ligaments. Pain on compression points to the meniscus.', ' pathology الـ meniscus. على البطن والركبة عند 90 درجة: ضغط مع دوران (grind) بيحمّل الـ meniscus، والشد مع الدوران بيحمّل الأربطة. الألم مع الضغط بيوجّه للـ meniscus.')},
        {'id': 'kc11', 'front': pair('What does a positive Clarke patellofemoral grind test mean?', 'الـ Clarke grind test الإيجابي معناه إيه؟'), 'back': pair('Patellofemoral irritation. With the knee extended the examiner pushes the patella distally and asks the patient to contract the quadriceps; pain under the patella that makes them release is positive. It is a provocation test, not a diagnosis on its own.', 'تهيج الـ patellofemoral. والركبة مفرودة الفاحص بيدفع الـ patella لتحت ويطلب انقباض quadriceps؛ ألم تحت الـ patella يخلّي المريض يبطل = إيجابي. اختبار استثارة مش تشخيص لوحده.')},
        {'id': 'kc12', 'front': pair('Which test screens the posterolateral corner?', 'أنهي اختبار بيفحص الـ posterolateral corner؟'), 'back': pair('The dial test: prone with knees at 90 degrees, both tibias are externally rotated. More than 10 degrees of extra external rotation than the other side suggests posterolateral corner or combined PCL injury; test at 30 degrees as well to separate the two.', 'Dial test: على البطن والركبتين عند 90 درجة، الاتنين بيتدوّروا خارجياً. زيادة أكتر من 10 درجات عن الناحية التانية بتوحي بإصابة posterolateral corner أو مع الـ PCL؛ اختبر عند 30 درجة كمان للتفريق.')},
    ],
}


def upsert(path, list_key, entry):
    data = json.loads(path.read_text(encoding='utf8'))
    items = data[list_key]
    items = [item for item in items if item['id'] != entry['id']] + [entry]
    data[list_key] = items
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n', encoding='utf8')
    return len(items)


print('cases', upsert(DATA / 'cases.json', 'cases', CASE))
print('quizzes', upsert(DATA / 'quiz.json', 'quizzes', QUIZ))
print('decks', upsert(DATA / 'flashcards.json', 'decks', DECK))
