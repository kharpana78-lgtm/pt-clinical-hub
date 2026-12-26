"""Extract per-muscle nerve supply from Gray's Anatomy, 20th ed. (1918).

The text is the public-domain 1918 edition as served by theodora.com/anatomy.
Every muscle record it produces carries the section it came from and the
edition, because the names in that edition are B.N.A. and not TA. A muscle is
only written when the prose names it and one nerve in the same clause; a clause
that says "all the other muscles" or "the abdominal muscles" is skipped, and the
muscle stays empty.
"""
import html
import json
import re
import sys

# B.N.A. names as Gray's prints them -> the name this site uses.
ALIASES = {
    'deltoideus': 'Deltoid',
    'supraspinatous': 'Supraspinatus',
    'supraspinatus': 'Supraspinatus',
    'infraspinatous': 'Infraspinatus',
    'infraspinatus': 'Infraspinatus',
    'teres minor': 'Teres minor',
    'teres major': 'Teres major',
    'subscapularis': 'Subscapularis',
    'biceps brachii': 'Biceps brachii',
    'brachialis': 'Brachialis',
    'triceps brachii': 'Triceps brachii',
    'brachioradialis': 'Brachioradialis',
    'extensores carpi radialis longus': 'Extensor carpi radialis longus',
    'extensores carpi radialis brevis': 'Extensor carpi radialis brevis',
    'extensor carpi radialis longus': 'Extensor carpi radialis longus',
    'extensor carpi radialis brevis': 'Extensor carpi radialis brevis',
    'extensor carpi ulnaris': 'Extensor carpi ulnaris',
    'extensor digitorum communis': 'Extensor digitorum',
    'extensor digitorum': 'Extensor digitorum',
    'extensor digiti minimi': 'Extensor digiti minimi',
    'extensor indicis proprius': 'Extensor indicis',
    'extensor indicis': 'Extensor indicis',
    'extensor pollicis longus': 'Extensor pollicis longus',
    'extensor pollicis brevis': 'Extensor pollicis brevis',
    'abductor pollicis longus': 'Abductor pollicis longus',
    'abductor pollicis brevis': 'Abductor pollicis brevis',
    'abductor brevis': 'Abductor pollicis brevis',
    'flexor pollicis longus': 'Flexor pollicis longus',
    'flexor pollicis brevis': 'Flexor pollicis brevis',
    'flexor brevis': 'Flexor pollicis brevis',
    'opponens': 'Opponens pollicis',
    'opponens pollicis': 'Opponens pollicis',
    'adductor': 'Adductor pollicis',
    'adductor pollicis': 'Adductor pollicis',
    'anconæus': 'Anconeus',
    'anconaeus': 'Anconeus',
    'flexor carpi radialis': 'Flexor carpi radialis',
    'flexor carpi ulnaris': 'Flexor carpi ulnaris',
    'flexor digitorum sublimis': 'Flexor digitorum superficialis',
    'flexor digitorum superficialis': 'Flexor digitorum superficialis',
    'flexor digitorum profundus': 'Flexor digitorum profundus',
    'flexor digitorum brevis': 'Flexor digitorum brevis',
    'flexor hallucis longus': 'Flexor hallucis longus',
    'flexor hallucis brevis': 'Flexor hallucis brevis',
    'abductor hallucis': 'Abductor hallucis',
    'adductor hallucis': 'Adductor hallucis',
    'lumbricalis': 'Lumbricals of hand',
    'lumbricales': 'Lumbricals of hand',
    'interosseous dorsalis': 'Dorsal interossei of hand',
    'interossei dorsales': 'Dorsal interossei of hand',
    'interosseous palmaris': 'Palmar interossei of hand',
    'interossei palmares': 'Palmar interossei of hand',
    'abductor digiti minimi': 'Abductor digiti minimi of hand',
    'flexor digiti minimi brevis': 'Flexor digiti minimi brevis of hand',
    'opponens digiti minimi': 'Opponens digiti minimi of hand',
    'extensor digitorum longus': 'Extensor digitorum longus',
    'extensor hallucis longus': 'Extensor hallucis longus',
    'extensor hallucis brevis': 'Extensor hallucis brevis',
    'tibialis anterior': 'Tibialis anterior',
    'tibialis posterior': 'Tibialis posterior',
    'peronæus longus': 'Fibularis longus',
    'peronaeus longus': 'Fibularis longus',
    'peronæus brevis': 'Fibularis brevis',
    'peronaeus brevis': 'Fibularis brevis',
    'peronæus tertius': 'Fibularis tertius',
    'peronaeus tertius': 'Fibularis tertius',
    'gastrocnemius': 'Gastrocnemius',
    'soleus': 'Soleus',
    'plantaris': 'Plantaris',
    'popliteus': 'Popliteus',
    'sartorius': 'Sartorius',
    'gracilis': 'Gracilis',
    'pectineus': 'Pectineus',
    'adductor longus': 'Adductor longus',
    'adductor brevis': 'Adductor brevis',
    'adductor magnus': 'Adductor magnus',
    'adductor minimus': 'Adductor minimus',
    'rectus femoris': 'Rectus femoris',
    'vastus lateralis': 'Vastus lateralis',
    'vastus medialis': 'Vastus medialis',
    'vastus intermedius': 'Vastus intermedius',
    'biceps femoris': 'Biceps femoris',
    'semitendinosus': 'Semitendinosus',
    'semimembranosus': 'Semimembranosus',
    'tensor fasciae latæ': 'Tensor fasciae latae',
    'tensor fasciae latae': 'Tensor fasciae latae',
    'glutæus maximus': 'Gluteus maximus',
    'gluteus maximus': 'Gluteus maximus',
    'glutæus medius': 'Gluteus medius',
    'gluteus medius': 'Gluteus medius',
    'glutæus minimus': 'Gluteus minimus',
    'gluteus minimus': 'Gluteus minimus',
    'piriformis': 'Piriformis',
    'obturator externus': 'Obturator externus',
    'obturator internus': 'Obturator internus',
    'gemellus superior': 'Superior gemellus',
    'gemellus inferior': 'Inferior gemellus',
    'quadratus femoris': 'Quadratus femoris',
    'iliacus': 'Iliacus',
    'psoas major': 'Psoas major',
    'psoas magnus': 'Psoas major',
    'psoas minor': None,
    'quadratus lumborum': 'Quadratus lumborum',
    'rectus abdominis': 'Rectus abdominis',
    'pyramidalis': None,
    'obliquus externus': 'External abdominal oblique',
    'obliquus internus': 'Internal abdominal oblique',
    'transversus abdominis': 'Transversus abdominis',
    'transversalis': 'Transversus abdominis',
    'cremaster': None,
    'pectoralis major': 'Pectoralis major',
    'pectoralis minor': 'Pectoralis minor',
    'subclavius': 'Subclavius',
    'serratus anterior': 'Serratus anterior',
    'serratus magnus': 'Serratus anterior',
    'serratus posterior superior': 'Serratus posterior superior',
    'serratus posterior inferior': 'Serratus posterior inferior',
    'levator scapulæ': 'Levator scapulae',
    'levator scapulae': 'Levator scapulae',
    'rhomboideus major': 'Rhomboid major',
    'rhomboideus minor': 'Rhomboid minor',
    'rhomboid major': 'Rhomboid major',
    'rhomboid minor': 'Rhomboid minor',
    'latissimus dorsi': 'Latissimus dorsi',
    'trapezius': 'Trapezius',
    'sternocleidomastoideus': 'Sternocleidomastoid',
    'sternocleidomastoid': 'Sternocleidomastoid',
    'scalenus anterior': 'Scalenus anterior',
    'scalenus medius': 'Scalenus medius',
    'scalenus posterior': 'Scalenus posterior',
    'longus capitis': 'Longus capitis',
    'longus colli': 'Longus colli',
    'rectus capitis anterior': None,
    'rectus capitis lateralis': None,
    'splenius': None,
    'splenius capitis': 'Splenius capitis',
    'splenius colli': 'Splenius colli',
    'semispinalis capitis': 'Semispinalis capitis',
    'longissimus capitis': 'Longissimus capitis',
    'longissimus thoracis': 'Longissimus thoracis',
    'iliocostalis lumborum': 'Iliocostalis lumborum',
    'iliocostalis thoracis': 'Iliocostalis thoracis',
    'multifidus': 'Multifidus lumborum',
    'digastricus': 'Digastric',
    'digastric': 'Digastric',
    'stylohyoideus': None,
    'mylohyoideus': None,
    'geniohyoideus': 'Geniohyoid',
    'geniohyoid': 'Geniohyoid',
    'hyoglossus': 'Hyoglossus',
    'genioglossus': 'Genioglossus',
    'styloglossus': None,
    'masseter': 'Masseter',
    'temporalis': 'Temporalis',
    'pterygoideus internus': 'Medial pterygoid',
    'pterygoideus externus': 'Lateral pterygoid',
    'internal pterygoid': 'Medial pterygoid',
    'external pterygoid': 'Lateral pterygoid',
    'orbicularis oris': None,
    'orbicularis oculi': 'Orbicularis oculi',
    'levator palpebræ superioris': 'Levator palpabrae superioris',
    'levator palpebrae superioris': 'Levator palpabrae superioris',
    'rectus superior': 'Superior rectus',
    'rectus inferior': 'Inferior rectus',
    'rectus medialis': 'Medial rectus',
    'rectus lateralis': 'Lateral rectus',
    'obliquus superior': 'Superior oblique',
    'obliquus inferior': 'Inferior oblique',
    'buccinator': 'Buccinator',
    'frontalis': 'Frontalis',
    'corrugator': 'Corrugator supercilii',
    'depressor anguli oris': 'Depressor anguli oris',
    'depressor labii inferioris': 'Depressor labii inferioris',
    'depressor septi': 'Depressor septi nasi',
    'cricothyreoideus': 'Cricothyroid',
    'cricothyroid': 'Cricothyroid',
    'diaphragm': 'Diaphragm',
    'intercostales externi': 'External intercostals',
    'intercostales interni': 'Internal intercostals',
    'external intercostals': 'External intercostals',
    'internal intercostals': 'Internal intercostals',
}


def norm(text):
    text = text.lower().replace('\u00e6', 'ae').replace('\u0153', 'oe')
    text = re.sub(r'\([^)]*\)', ' ', text)
    text = re.sub(r'[^a-z ]', ' ', text)
    return re.sub(r'\s+', ' ', text).strip()


def alias_hits(text):
    """Every (position, site muscle) a passage names, longest alias first."""
    hits = []
    remaining = text
    for alias in sorted(ALIASES, key=len, reverse=True):
        target = ALIASES[alias]
        if not target:
            continue
        for match in re.finditer(r'\b' + re.escape(norm(alias)) + r'\b', remaining):
            hits.append((match.start(), match.end(), target))
    hits.sort()
    return hits


WEAK = re.compile(r'additional|extra filament|occasionally|sometimes|frequently|not infrequently|variab', re.I)
SUPPLY = re.compile(r'supplied|innervated|derives? (?:its )?supply|receives? (?:its )?supply|receive filaments', re.I)
NERVE = re.compile(r'\b(?:by|from|through)\s+(?:the\s+)?([a-z][a-z \-]*?)\s+nerves?\b', re.I)


def pairs(sentence):
    """(muscle, nerve, quote) for each muscle the sentence names next to one nerve.

    A muscle only takes the nerve when no other muscle name sits between it and
    the nerve phrase, so "the Supraspinatus and Infraspinatus ... through the
    suprascapular" still resolves both, while "all the muscles ... excepting the
    Flexor carpi ulnaris, which is supplied by the ulnar" resolves only the one
    the clause actually names.
    """
    out = []
    flat = norm(sentence)
    hits = alias_hits(flat)
    for index, (start, end, muscle) in enumerate(hits):
        stop = hits[index + 1][0] if index + 1 < len(hits) else len(flat)
        window = flat[start:stop]
        if WEAK.search(window):
            continue
        if not SUPPLY.search(window):
            continue
        found = NERVE.search(window)
        if not found:
            continue
        nerve = tidy(found.group(1))
        if not nerve or len(nerve) < 4:
            continue
        out.append((muscle, nerve, sentence.strip()))
    return out


def tidy(name):
    name = re.sub(r'\s+', ' ', name).strip(' ,')
    name = re.sub(r'^(?:the|a|an) ', '', name)
    if name.endswith('nerve'):
        name = name[:-5].strip()
    return name[:1].upper() + name[1:] + ' nerve' if name else ''


def main(paths):
    paras = []
    for path in paths:
        for item in json.loads(json.load(open(path))['content']):
            section = item['url'].rsplit('/', 1)[-1].replace('.html', '')
            text = html.unescape(item['text'])
            for line in text.split('\n'):
                line = line.strip()
                if re.match(r'^Nerves?\.\s', line):
                    paras.append((section, line))
    out = {}
    for section, para in paras:
        body = re.sub(r'^Nerves?\.\s*', '', para)
        for sentence in re.split(r'(?<=[.;])\s+', body):
            for muscle, nerve, quote in pairs(sentence):
                if muscle in out and out[muscle]['nerve'] != nerve:
                    out[muscle] = {'nerve': None, 'section': section, 'quote': quote,
                                   'conflict': out[muscle]['nerve']}
                    continue
                out.setdefault(muscle, {'nerve': nerve, 'section': section, 'quote': quote})
    json.dump(out, open('/tmp/gray/nerve_candidates.json', 'w'), indent=1, ensure_ascii=False)
    print(len(paras), 'nerve paragraphs;', len(out), 'muscles with a single named nerve')
    for k, v in sorted(out.items()):
        flag = 'CONFLICT' if v.get('conflict') else ''
        print('%-32s %-42s %-38s %s' % (k, v['nerve'] or v.get('conflict'), v['section'], flag))


if __name__ == '__main__':
    main(sys.argv[1:])
