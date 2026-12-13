"""Validate raw measurement provenance and summarize React render durations."""
import gzip
import hashlib
import json
from pathlib import Path
from statistics import median

HERE = Path(__file__).resolve().parent
manifest = json.loads((HERE / 'manifest.json').read_text())
for name, metadata in manifest['files'].items():
    data = (HERE / name).read_bytes()
    raw = gzip.decompress(data) if name.endswith('.gz') else data
    expected = metadata.get('rawSha256', metadata.get('sha256'))
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError(f'Checksum mismatch: {name}')

summary = {}
for mode in ['original', 'manual', 'compiler']:
    rows = {}
    for scenario in ['city', 'sort', 'hover-1', 'hover-2', 'hover-3']:
        name = f'{mode}-{scenario}.json.gz'
        sample = json.loads(gzip.decompress((HERE / name).read_bytes()))
        if (sample['mode'], sample['scenario']) != (mode, scenario):
            raise ValueError(f'Wrong sample identity: {name}')
        for state in [sample['initial'], sample['final']]:
            if state['pins'] != 20 or state['mapUnavailable'] or state['cards'] != 4:
                raise ValueError(f'Map/card precondition failed: {name}')
            if state['viewport'] != {'width': 1280, 'height': 720}:
                raise ValueError(f'Viewport mismatch: {name}')
        if scenario.startswith('hover'):
            events = sample['events']
            if not {'mouseover', 'mouseout'} <= {e['type'] for e in events}:
                raise ValueError(f'Missing pointer entry/exit: {name}')
            if any(not e['isTrusted'] or e['buttons'] != 0 or
                   e['type'] in ['mousedown', 'mouseup'] for e in events):
                raise ValueError(f'Not free hover: {name}')
            if sample['final']['activePins'] != 0:
                raise ValueError(f'Active pin remained after exit: {name}')
        rows[scenario] = {
            'commits': len(sample['samples']),
            'durationMs': round(sum(s['actualDuration'] for s in sample['samples']), 3),
        }
    rows['hoverMedianMs'] = median(rows[f'hover-{n}']['durationMs'] for n in [1, 2, 3])
    summary[mode] = rows
expected = json.loads((HERE / 'summary.json').read_text())
if summary != expected:
    raise ValueError('Summary differs from raw samples')
print(json.dumps(summary, indent=2))
