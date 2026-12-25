"""Adds muscle anatomy from the Humanome OIA dataset (CC BY-SA 4.0).

Run: python3 scripts/content/import_humanome.py /tmp/humanome.csv

Source: Humanome Editorial Team, "2027 Muscular System OIA Master Dataset &
Lab Practical Pack", Zenodo, https://doi.org/10.5281/zenodo.25195287, CC BY-SA 4.0.

Rules:
  - Never overwrite a muscle we already hold. The curated table wins.
  - Split the combined "Action & Innervation" column at "| Nerve:".
  - Keep the source's wording; do not paraphrase anatomy.
"""
import csv
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MUSCLES = ROOT / 'src' / 'data' / 'muscles.json'
STRUCTURES = ROOT / 'src' / 'data' / 'structures.json'


def norm(value: str) -> str:
    return re.sub(r'\s+', ' ', value.lower().replace('(', ' ').replace(')', ' ')).replace(' muscle', '').strip()


def main(source: str) -> None:
    rows = list(csv.DictReader(open(source, encoding='utf8')))
    table = json.loads(MUSCLES.read_text(encoding='utf8'))
    existing = {norm(key) for key in table}

    def known(name: str) -> bool:
        key = norm(name)
        if key in existing:
            return True
        stripped = re.sub(r'^.*?\s(?:head|part|portion|slip)\s+of\s+', '', key)
        if stripped in existing:
            return True
        return any(len(candidate) >= 4 and candidate in key for candidate in existing)

    added = 0
    for row in rows:
        name = (row.get('Muscle') or '').strip()
        if not name or known(name):
            continue
        action_field = row.get('Action & Innervation') or ''
        action, _, nerve = action_field.partition('| Nerve:')
        actions = [part.strip() for part in re.split(r';\s*', action.strip()) if part.strip()]
        table[name] = {
            'origin': [part.strip() for part in re.split(r';\s*', row.get('Origin') or '') if part.strip()],
            'insertion': [part.strip() for part in re.split(r';\s*', row.get('Insertion') or '') if part.strip()],
            'action': actions,
            'nerve': nerve.strip(),
        }
        existing.add(norm(name))
        added += 1

    MUSCLES.write_text(json.dumps(table, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
    structures = json.loads(STRUCTURES.read_text(encoding='utf8'))
    muscles = [row for row in structures if row.get('layer') == 'muscles']
    covered = sum(1 for row in muscles if known(row['en']))
    print(f'added {added} muscles; {covered} of {len(muscles)} muscle structures now have detail')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '/tmp/humanome.csv')
