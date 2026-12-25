"""Builds the open-source reference library.

Run: python3 scripts/content/build_library.py

Every block comes from a source whose licence allows commercial use: Europe PMC
articles filtered to CC BY and CC BY-SA only. NonCommercial sources are excluded
on purpose - the whole Oregon State and OpenStax anatomy texts are CC BY-NC-SA,
so they cannot be used here even though they are free to read.

Each block keeps its own attribution and licence, and the manifest carries the
same data in machine-readable form, because share-alike text stays share-alike.
"""
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'src' / 'data' / 'library.json'

API = 'https://www.ebi.ac.uk/europepmc/webservices/rest/search'

REGION_KEYWORDS = {
    'shoulder': ['rotator cuff', 'shoulder', 'subacromial', 'glenohumeral'],
    'knee': ['knee', 'anterior cruciate', 'patellofemoral', 'meniscus', 'meniscal'],
    'hip': ['hip', 'gluteal', 'femoroacetabular', 'greater trochanter'],
    'lumbar': ['low back', 'lumbar', 'radiculopathy', 'stenosis', 'back pain'],
    'cervical': ['neck', 'cervical', 'cervicogenic'],
    'ankle': ['ankle', 'achilles', 'plantar', 'heel'],
}

REGIONS = {
    'shoulder': '(TITLE:"rotator cuff" OR TITLE:"shoulder pain" OR TITLE:"subacromial")',
    'knee': '(TITLE:"anterior cruciate" OR TITLE:"patellofemoral" OR TITLE:"meniscal" OR TITLE:"knee osteoarthritis")',
    'hip': '(TITLE:"hip osteoarthritis" OR TITLE:"gluteal tendinopathy" OR TITLE:"femoroacetabular" OR TITLE:"total hip")',
    'lumbar': '(TITLE:"low back pain" OR TITLE:"lumbar" OR TITLE:"radiculopathy")',
    'cervical': '(TITLE:"neck pain" OR TITLE:"cervical" OR TITLE:"cervicogenic")',
    'ankle': '(TITLE:"ankle sprain" OR TITLE:"achilles" OR TITLE:"plantar heel" OR TITLE:"ankle")',
}

ALLOWED_LICENCES = {'cc by', 'cc by-sa', 'cc by 4.0', 'cc by-sa 4.0'}


def fetch(query: str, page_size: int = 12) -> list[dict]:
    params = {
        'query': f'{query} AND (LICENSE:"cc by" OR LICENSE:"cc by-sa") AND (SRC:MED OR SRC:PMC)',
        'format': 'json',
        'pageSize': str(page_size),
        'resultType': 'core',
        'sort': 'CITED desc',
    }
    url = f'{API}?{urllib.parse.urlencode(params)}'
    with urllib.request.urlopen(url, timeout=40) as response:
        payload = json.loads(response.read().decode('utf8'))
    return payload.get('resultList', {}).get('result', [])


def clean(text: str) -> str:
    text = re.sub(r'<[^>]+>', ' ', text or '')
    return re.sub(r'\s+', ' ', text).strip()


def main() -> None:
    sources: list[dict] = []
    blocks: list[dict] = []
    seen: set[str] = set()

    for region, query in REGIONS.items():
        try:
            results = fetch(query)
        except Exception as error:  # noqa: BLE001 - a dead source must not stop the build
            print(f'{region}: fetch failed ({error})')
            continue
        kept = 0
        for row in results:
            licence = (row.get('license') or '').lower().strip()
            if licence not in ALLOWED_LICENCES:
                continue
            abstract = clean(row.get('abstractText', ''))
            if len(abstract) < 500:
                continue
            title = clean(row.get('title', '')).lower()
            if not any(word in title for word in REGION_KEYWORDS[region]):
                continue
            key = row.get('doi') or row.get('id') or row.get('title', '')
            if key in seen:
                continue
            seen.add(key)
            source_id = f"src-{row.get('source', 'MED').lower()}-{row.get('id', len(sources))}"
            doi = row.get('doi')
            sources.append(
                {
                    'id': source_id,
                    'title': clean(row.get('title', '')),
                    'authors': clean(row.get('authorString', ''))[:200],
                    'journal': clean(row.get('journalInfo', {}).get('journal', {}).get('title', '')),
                    'year': row.get('pubYear', ''),
                    'licence': licence.upper(),
                    'url': f'https://doi.org/{doi}' if doi else f"https://europepmc.org/article/{row.get('source', 'MED')}/{row.get('id', '')}",
                    'pmid': row.get('pmid', ''),
                }
            )
            blocks.append(
                {
                    'id': f'{region}-{len(blocks) + 1}',
                    'region': region,
                    'sourceId': source_id,
                    'heading': clean(row.get('title', ''))[:160],
                    'text': abstract[:1600],
                }
            )
            kept += 1
        print(f'{region}: kept {kept} of {len(results)}')
        time.sleep(1)

    payload = {
        'generated': time.strftime('%Y-%m-%d'),
        'licencePolicy': 'CC BY and CC BY-SA only. NonCommercial sources are excluded.',
        'sources': sources,
        'blocks': blocks,
    }
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=1) + '\n', encoding='utf8')
    publish(payload)
    print(f'library.json: {len(blocks)} blocks from {len(sources)} sources')


PUBLIC_FULL = ROOT / 'public' / 'library.json'
PUBLIC_MANIFEST = ROOT / 'public' / 'library-manifest.json'


def publish(payload: dict) -> None:
    """Serve the same data as plain files, so anyone (or any agent) can read it."""
    PUBLIC_FULL.parent.mkdir(parents=True, exist_ok=True)
    PUBLIC_FULL.write_text(json.dumps(payload, ensure_ascii=False, indent=1) + '\n', encoding='utf8')
    regions = {}
    for block in payload['blocks']:
        regions[block['region']] = regions.get(block['region'], 0) + 1
    manifest = {
        'name': 'Open reference library',
        'generated': payload['generated'],
        'licencePolicy': payload['licencePolicy'],
        'counts': {'sources': len(payload['sources']), 'blocks': len(payload['blocks']), 'byRegion': regions},
        'full': 'library.json',
        'sources': [
            {
                'id': s['id'],
                'title': s['title'],
                'authors': s.get('authors', ''),
                'journal': s.get('journal', ''),
                'year': s.get('year', ''),
                'licence': s['licence'],
                'url': s['url'],
                'pmid': s.get('pmid', ''),
            }
            for s in payload['sources']
        ],
    }
    PUBLIC_MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + '\n', encoding='utf8')


if __name__ == '__main__':
    main()
