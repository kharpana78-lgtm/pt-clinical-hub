"""Import muscle origin / insertion / action from OpenStax Anatomy and Physiology 2e.

Source: OpenStax, Anatomy and Physiology 2e, chapter 11 (The Muscular System),
sections 11.3, 11.4 and 11.5. Licence CC BY 4.0.

Rules this importer follows, and which the site depends on:
  * every field is the table's own words, nothing added from memory;
  * a field the table does not give is left out, not filled in;
  * OpenStax tables carry Origin, Insertion and Movement only. There is no
    innervation column anywhere in chapter 11, so `nerve` stays empty for these
    muscles rather than being guessed;
  * a muscle already covered by the Humanome OIA dataset keeps the Humanome
    text; the OpenStax row is not merged into it;
  * every imported entry records the source it came from.

The table pages are stored verbatim under scripts/content/data/ so the import is
reproducible without a network fetch.
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / 'src' / 'data' / 'muscles.json'
SRC = Path(__file__).parent / 'data'

PAGES = {
    'os-1.json': '11.3 Axial Muscles of the Head, Neck, and Back',
    'os-2.json': '11.4 Axial Muscles of the Abdominal Wall and Thorax',
    'os-3.json': '11.5 Muscles of the Pectoral Girdle and Upper Limbs',
}
SOURCE = 'OpenStax, Anatomy and Physiology 2e (CC BY 4.0)'

# These rows in the OpenStax table are the hand muscles. The site also carries
# the foot muscles of the same name, and its lookup matches on containment, so an
# unqualified key would give the foot muscle the hand muscle's origin. Qualifying
# the key keeps the hand data on the hand and leaves the foot empty.
HAND_ONLY = {
    'Lumbricals',
    'Opponens digiti minimi',
    'Abductor digiti minimi',
    'Flexor digiti minimi brevis',
    'Palmar interossei',
    'Dorsal interossei',
}


def norm(value: str) -> str:
    value = value.lower().replace('(', ' ').replace(')', ' ')
    value = re.sub(r'\bmuscles?\b', '', value)
    return re.sub(r'\s+', ' ', value).strip()


def cell(row, *names):
    for name in names:
        value = row.get(name)
        if value:
            return value
    return ''


def main() -> None:
    table = json.loads(DATA.read_text(encoding='utf-8'))
    known = {norm(key) for key in table}
    added = {}

    for filename, section in PAGES.items():
        payload = json.loads((SRC / filename).read_text(encoding='utf-8'))
        for table_block in payload.get('tables', []):
            rows = table_block.get('rows') or []
            if not rows:
                continue
            header = [h.strip() for h in rows[0]]
            for raw in rows[1:]:
                row = dict(zip(header, raw))
                prime = cell(row, 'Prime mover')
                if not prime:
                    continue
                origin = cell(row, 'Origin')
                insertion = cell(row, 'Insertion')
                movement = cell(row, 'Movement') or cell(row, 'Target motion direction')
                for part in [p.strip() for p in re.split(r';| and ', prime) if p.strip()]:
                    key = norm(part)
                    if not key or key in known:
                        continue
                    key_name = f'{part} of hand' if part in HAND_ONLY else part
                    entry = added.setdefault(
                        key_name,
                        {'origin': [], 'insertion': [], 'action': [], 'nerve': '', 'source': f'{SOURCE}, §{section}'},
                    )
                    if origin and origin not in entry['origin']:
                        entry['origin'].append(origin)
                    if insertion and insertion not in entry['insertion']:
                        entry['insertion'].append(insertion)
                    if movement and movement not in entry['action']:
                        entry['action'].append(movement)

    for name, entry in added.items():
        table[name] = entry
    DATA.write_text(json.dumps(table, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'added {len(added)} muscles from OpenStax; muscles.json now holds {len(table)}')


if __name__ == '__main__':
    main()
