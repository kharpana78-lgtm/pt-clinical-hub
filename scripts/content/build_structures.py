"""Builds the structure index the 3D viewer searches.

Run: python3 scripts/content/build_structures.py

Inputs
  public/anatomy/index.json     node list: ta2 id, layer, centre, bounding box
  src/data/anatomy-names.json   Terminologia Anatomica 2 names, English and Latin
  src/data/anatomy-ar.json      curated Arabic names for the structures students use most

Output
  src/data/structures.json      one row per TA2 structure: id, en, la, ar, layer, region, site

The model is one standing body in metres with +Y up, so a structure's body
region is read from its height, using bands taken from the bones in the mesh set
(tibia 0.075-0.432, femur 0.43-0.884, scapula 1.256-1.418, calcaneus
0.012-0.063). Anything far out on x between hip and shoulder is in the arm,
which keeps a forearm out of the lumbar region.
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
INDEX = ROOT / 'public' / 'anatomy' / 'index.json'
NAMES = ROOT / 'src' / 'data' / 'anatomy-names.json'
ARABIC = ROOT / 'src' / 'data' / 'anatomy-ar.json'
OUT = ROOT / 'src' / 'data' / 'structures.json'

# Body region -> the site a structure claims in the panel. A region and its site
# are the same word now: sending the arm to the shoulder and the thigh to the hip
# is what put hands under the hip and forearms under the lumbar spine.
SITE_OF_REGION = {
    'ankle': 'ankle',
    'lower-leg': 'ankle',
    'knee': 'knee',
    'thigh': 'hip',
    'hip': 'hip',
    'lumbar': 'lumbar',
    'shoulder': 'shoulder',
    'upper-limb': 'upper-limb',
    'hand': 'hand',
    'cervical': 'cervical',
    'head': 'head',
}

# Height alone cannot tell a hand from a wrist from a forearm: the hands hang at
# about 0.75-0.95 in this model, beside the thighs, so a lateral threshold puts
# them inside the hip band. These name lists decide the arm's segments; the foot
# is checked first because its intrinsic muscles carry the hand's words.
HAND_NAMES = (
    'metacarp', 'carpal', 'carpus', 'lunate', 'scaphoid', 'capitate', 'hamate', 'pisiform',
    'triquetrum', 'trapezium', 'phalan', 'sesamoid', 'ulnopisiform', 'fibrous sheath',
    'retinaculum of wrist', 'palmaris brevis', 'opponens', 'lumbrical', 'interosse',
    'thenar', 'hypothenar', 'pollicis', 'digiti minimi', 'of hand', 'manus',
)
FOREARM_NAMES = (
    'carpi', 'digitorum', 'radialis', 'ulnaris', 'supinator', 'pronator', 'brachioradialis',
    'anconeus', 'indicis', 'pollicis longus', 'palmaris longus', 'radius', 'ulna',
    'radioulnar', 'annular ligament', 'oblique cord', 'brachialis', 'biceps brachii',
    'triceps brachii', 'coracobrachialis', 'humerus',
)
FOOT_NAMES = (
    'foot', 'pedis', 'hallucis', 'plantae', 'calcane', 'tarsal', 'metatars',
    'digitorum brevis', 'digitorum longus', 'fibularis', 'peronaeus', 'ankle',
    'retinaculum of ankle', 'cuneo', 'cuboid', 'of leg', 'plantar', 'sesamoid', 'cuneiform',
)
CERVICAL_BONES = re.compile(r'^(atlas|axis)\b', re.I)

QUALIFIER = re.compile(r'^.+?\s(?:head|part|portion|slip)\s+of\s+', re.I)
# Only a head or a part of a muscle inherits the parent's Arabic name. A
# "ligament of the head of the femur" must not become the femur.
QUALIFIER_FIRST_WORDS = {
    'lateral', 'medial', 'long', 'short', 'superior', 'inferior', 'ascending', 'descending',
    'transverse', 'oblique', 'abdominal', 'clavicular', 'sternocostal', 'acromial', 'spinal',
    'scapular', 'anterior', 'posterior', 'deep', 'superficial',
}


def parent_of(name: str) -> str:
    """'Long head of biceps brachii' -> 'biceps brachii'."""
    stripped = QUALIFIER.sub('', name.strip())
    return re.sub(r'\s+', ' ', stripped.replace('(', ' ').replace(')', ' ')).strip().lower()


def region_for(x: float, y: float, z: float, name: str = '') -> str:
    if CERVICAL_BONES.match(name.strip()):
        return 'cervical'
    lateral = abs(x)
    # A name decides the arm's segments. The hands hang beside the thighs in this
    # model, so height and a lateral threshold both fail there: a hand at |x| =
    # 0.15 sits inside the hip band and was filed as hip twice.
    lower = name.lower()
    if not any(word in lower for word in FOOT_NAMES):
        if any(word in lower for word in FOREARM_NAMES):
            return 'upper-limb'
        if any(word in lower for word in HAND_NAMES):
            return 'hand'
    # Unnamed arm structures - bones and ligaments without a hand or forearm word -
    # are still found laterally, across the arm's whole length.
    if lateral > 0.17 and y >= 0.55:
        if y >= 1.30:
            return 'shoulder'
        if y >= 1.02:
            return 'upper-limb'
        return 'hand'
    if y < 0.10:
        return 'ankle'
    if y < 0.40:
        return 'lower-leg'
    if y < 0.62:
        return 'knee'
    if y < 0.85:
        return 'thigh'
    if y < 1.02:
        return 'hip'
    if y < 1.22:
        return 'lumbar'
    if y < 1.42:
        return 'shoulder'
    if y < 1.52:
        return 'cervical'
    return 'head'


def sites_only() -> None:
    """Recompute region and site for the published rows, changing nothing else."""
    index = json.loads(INDEX.read_text(encoding='utf8'))
    rows = json.loads(OUT.read_text(encoding='utf8'))
    centres: dict[str, list] = {}
    for node, meta in index['nodes'].items():
        ta2 = node.split('-')[1].split('.')[0]
        centres.setdefault(ta2, []).append(meta['c'])
    moved = 0
    for row in rows:
        points = centres.get(row['id'])
        if not points:
            continue
        x = sum(p[0] for p in points) / len(points)
        y = sum(p[1] for p in points) / len(points)
        z = sum(p[2] for p in points) / len(points)
        region = region_for(x, y, z, row['en'])
        site = SITE_OF_REGION.get(region, '')
        if (row.get('region'), row.get('site')) != (region, site):
            row['region'] = region
            row['site'] = site
            moved += 1
    OUT.write_text(json.dumps(rows, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf8')
    print(f'sites-only: {len(rows)} structures, {moved} moved')


def main() -> None:
    index = json.loads(INDEX.read_text(encoding='utf8'))
    names = json.loads(NAMES.read_text(encoding='utf8'))
    arabic = json.loads(ARABIC.read_text(encoding='utf8'))

    arabic_by_lower = {key.lower(): value for key, value in arabic.items()}
    used_arabic: set[str] = set()

    centres: dict[str, list] = {}
    layers: dict[str, str] = {}
    for node, meta in index['nodes'].items():
        ta2 = node.split('-')[1].split('.')[0]
        layers.setdefault(ta2, meta['layer'])
        centres.setdefault(ta2, []).append(meta['c'])

    rows = []
    for ta2, points in centres.items():
        entry = names.get(ta2, {})
        english = entry.get('en') or f'Structure {ta2}'
        latin = entry.get('la') or ''
        # The atlas splits a muscle into heads and parts; an Arabic name given
        # for the parent muscle covers each of them.
        arabic_name = ''
        first_word = english.split(' ')[0].lower()
        inherits = first_word in QUALIFIER_FIRST_WORDS and ' of ' in english
        candidates = [english]
        if inherits:
            candidates += [parent_of(english), f'{parent_of(english)} muscle', f'{english} muscle']
        for candidate in candidates:
            key = candidate.lower()
            if key in arabic_by_lower:
                arabic_name = arabic_by_lower[key]
                used_arabic.add(key)
                break
        x = sum(p[0] for p in points) / len(points)
        y = sum(p[1] for p in points) / len(points)
        z = sum(p[2] for p in points) / len(points)
        region = region_for(x, y, z, english)
        rows.append(
            {
                'id': ta2,
                'en': english,
                'la': latin,
                'ar': arabic_name,
                'layer': layers[ta2],
                'region': region,
                'site': SITE_OF_REGION.get(region, ''),
                'y': round(y, 3),
            }
        )

    rows.sort(key=lambda row: row['en'].lower())
    OUT.write_text(json.dumps(rows, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf8')
    covered = len(used_arabic)
    print(f'structures.json: {len(rows)} structures, {covered} with an Arabic name')
    missing = sorted(set(arabic_by_lower) - used_arabic)
    if missing:
        print('Arabic keys that matched no structure (fix the spelling):')
        for key in missing:
            print('  -', key)


if __name__ == '__main__':
    import sys

    if '--sites-only' in sys.argv:
        sites_only()
    else:
        main()
