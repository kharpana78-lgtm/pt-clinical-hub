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

# Body region -> the region page that owns it. '' means the site has no page.
SITE_OF_REGION = {
    'ankle': 'ankle',
    'lower-leg': 'ankle',
    'knee': 'knee',
    'thigh': 'hip',
    'hip': 'hip',
    'lumbar': 'lumbar',
    'shoulder': 'shoulder',
    'upper-limb': 'shoulder',
    'cervical': 'cervical',
    'head': '',
}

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


def region_for(x: float, y: float, z: float) -> str:
    lateral = abs(x)
    if lateral > 0.17 and 0.90 <= y < 1.46:
        return 'upper-limb'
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
        region = region_for(x, y, z)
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
    main()
