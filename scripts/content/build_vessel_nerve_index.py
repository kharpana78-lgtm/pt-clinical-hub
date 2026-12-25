"""Indexes the nervous and vascular meshes so the 3D viewer can search them.

Run: python3 scripts/content/build_vessel_nerve_index.py
Reads public/anatomy/manifest.json (from the asset build) and writes
src/data/vessels-nerves.json: id, name, layer, region, site, y.

Three white-matter surfaces in nerves.glb come from an upstream model with no
licence line of its own, so they are left out of the index and the viewer.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / 'public' / 'anatomy' / 'manifest.json'
OUT = ROOT / 'src' / 'data' / 'vessels-nerves.json'

DROP = {
    'White matter of telencephalon.l',
    'White matter of telencephalon.r',
    'White matter of spinal cord',
}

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


def region_for(x: float, y: float, z: float) -> str:
    lateral = abs(x)
    if lateral > 0.17 and 0.55 <= y < 1.46:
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
    manifest = json.loads(MANIFEST.read_text(encoding='utf8'))
    rows = manifest['structures'] if isinstance(manifest, dict) else manifest
    out = []
    dropped = 0
    for row in rows:
        name = row.get('name', '')
        if name in DROP:
            dropped += 1
            continue
        x, y, z = row['centre_m']
        region = region_for(x, y, z)
        side = ''
        display = name
        if name.endswith('.l'):
            side, display = 'left', name[:-2]
        elif name.endswith('.r'):
            side, display = 'right', name[:-2]
        out.append(
            {
                'id': row['id'],
                'en': display,
                'side': side,
                'layer': 'nerves' if row.get('system') == 'nervous' else 'vessels',
                'kind': row.get('kind', ''),
                'region': region,
                'site': SITE_OF_REGION.get(region, ''),
                'y': round(y, 3),
            }
        )
    out.sort(key=lambda item: item['en'].lower())
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf8')
    print(f'vessels-nerves.json: {len(out)} structures ({dropped} white-matter rows dropped)')


if __name__ == '__main__':
    main()
