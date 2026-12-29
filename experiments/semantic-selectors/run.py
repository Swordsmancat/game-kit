"""Replay the read-only S0–S3 study from the repository root, in a fresh batch."""
import argparse
from hashlib import sha256
from importlib.metadata import version
from itertools import product
import json
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
PIPE = Path('tools/asset-pipelines')
BOOK = PIPE / 'pixel-b'
EDITS = BOOK / 'shop-edits.json'


def load(file):
    return json.loads(file.read_text(encoding='utf-8-sig'))


def digest(file):
    return sha256(file.read_bytes()).hexdigest()


def sources():
    files = [*BOOK.glob('*.py'), *BOOK.glob('shop.*'), EDITS, PIPE / 'pxl_cli.mjs',
             *(PIPE / 'scene').glob('*.mjs'), PIPE / 'scene/viewer.html', PIPE / 'scene/selection-panel.js',
             *(PIPE / 'selection').glob('*.mjs'), PIPE / 'selection/contract.json',
             *(PIPE / 'scene/examples/tidemill').glob('*.mjs'), Path('experiments/moon-sun/book/scallops.py'),
             *(file.relative_to(ROOT) for file in HERE.iterdir() if file.is_file())]
    return {p.as_posix(): digest(p) for p in sorted(files)}


def unchanged(before, after, what):
    changed = [k for k in before.keys() | after.keys() if before.get(k) != after.get(k)]
    if changed:
        raise ValueError(f'{what} changed: {sorted(changed)}')


def snapshot(folder):
    return {p.relative_to(folder).as_posix(): digest(p) for p in sorted(folder.rglob('*')) if p.is_file()}


def slope(base, reuse):
    # Paired Sculta study, independent of the ignored local authoring directory.
    with tarfile.open(HERE / 'steep.tar.gz') as archive:
        if not reuse:
            (base / 'steep').mkdir()
        for name in ('steep.glb', 'steep.json'):
            path = base / 'steep' / name
            data = archive.extractfile(name).read()
            if reuse:
                if path.read_bytes() != data:
                    raise ValueError(f'Mismatched slope fixture: {name}')
            else:
                path.write_bytes(data)


def normal(folder, npm):
    folder.mkdir()
    shutil.copyfile(EDITS, folder / EDITS.name)
    jobs = [(['pxl:scene', '--', '--example', 'tidemill', '--out', folder / 'tidemill'], None),
            (['--silent', 'pixel:b', '--', '--inspect'], 'inspect.json'),
            (['pixel:b', '--', '--out', folder / 'shop'], None),
            (['--silent', 'pixel:b', '--', '--edits', EDITS, '--out', folder / 'review'], 'review-receipt.json')]
    for args, output in jobs:
        result = subprocess.run([npm, 'run', *args], check=True, stdout=subprocess.PIPE if output else None)
        if output:
            (folder / output).write_bytes(result.stdout)


def compare_normal(base, repeat, before):
    # The receipt labels the output directory. Check each path before comparing the relative names.
    def receipts(folder):
        receipt = load(folder / 'review-receipt.json')
        for obj, field in [(receipt, k) for k in ('out', 'compare', 'review')] + [(v, 'look') for v in receipt['variants']]:
            p = Path(obj[field])
            if not p.exists():
                raise ValueError(f'Broken receipt path: {p}')
            obj[field] = p.relative_to(folder).as_posix()
        return {'review': receipt, 'inspect': load(folder / 'inspect.json')}

    unchanged(receipts(base), receipts(repeat), 'Normal CLI results')
    files = {k: v for k, v in before.items() if not k.startswith('steep/')}
    other = snapshot(repeat)
    for name in ['review-receipt.json', 'inspect.json']:
        files.pop(name)
        other.pop(name)
    unchanged(files, other, 'Normal exports')
    return len(files)


def compare_cases(lights, roof):
    expected = []
    for case in load(HERE / 'cases.json')['cases']:
        outcome = {'error': case['error']} if 'error' in case else {'yes': case['yes'], 'unknown': case.get('unknown', [])}
        expected.append({'id': case['id'], **outcome})
    for name, data in [('JS', lights), ('NumPy', roof)]:
        if data['cases'] != expected:
            raise ValueError(f"{name} diverged from shared cases: {data['cases']}")
    for case in expected:
        if 'error' in case:
            key = case['id']
            if lights['diagnostics'][key]['path'] != roof['diagnostics'][key]['path']:
                raise ValueError(f'Diagnostic locations differ: {key}')
    return len(expected)


def roof_evidence(out, frames):
    samples = load(HERE / 'roof.expected.json')
    expected = set(product(('shop', 'steep'), ('day', 'night'), (16, 24)))
    masks = {}
    for frame in frames:
        model, period, density = (frame[k] for k in ('model', 'period', 'density'))
        expected.remove((model, period, density))
        key = f'{model}-{density}'
        with Image.open(out / frame['image']) as image:
            shape = (image.height, image.width)
        def binary(field):
            with Image.open(out / frame[field]) as img:
                pixels = np.asarray(img.convert('L'))
            if pixels.shape != shape or np.any((pixels != 0) & (pixels != 255)):
                raise ValueError(f'Invalid {field} in {key}')
            return pixels != 0
        mask, wrong = binary('mask'), binary('wrong')
        if frame['difference'] or binary('diff').any() or frame['selected'] != mask.sum():
            raise ValueError(f'Full image disagreement in {key}')
        points = samples[key]
        if not all(mask[y, x] for x, y in points['yes']) or any(mask[y, x] for x, y in points['no'].values()):
            raise ValueError(f'Independent landmarks disagree in {key}')
        if not np.array_equal(mask, masks.setdefault(key, mask)):
            raise ValueError(f'Illumination changed membership in {key}')
        frame['extra'] = int((wrong & ~mask).sum())
        frame['missed'] = int((mask & ~wrong).sum())
        frame['errors'] = [label for label, (x, y) in points['no'].items() if wrong[y, x]]
        if not frame['extra'] or not frame['errors']:
            raise ValueError(f'Negative control missed no exclusion landmark in {key}')
        if period == 'day':
            overlay = np.zeros((*shape, 4), dtype=np.uint8)
            overlay[mask] = (54, 253, 185, 158)
            Image.fromarray(overlay).save(out / f'{key}-selected.png')
            overlay[wrong & ~mask] = (255, 77, 98, 240)
            overlay[mask & ~wrong] = (255, 200, 67, 235)
            Image.fromarray(overlay).save(out / f'{key}-errors.png')
    if expected:
        raise ValueError(f'Missing frames: {expected}')
    return samples


def evidence(base, out, original, before, npm, repeat):
    lights, roof = (load(out / name) for name in ('lights.json', 'roof.json'))
    count = compare_cases(lights, roof)
    positives = [i for i, row in enumerate(load(HERE / 'lights.expected.json')['night']) if row[-1] == 'select']
    if [r['index'] for r in lights['rows'] if r['selected']] != positives:
        raise ValueError('Night lights differ from the annotated scene')
    samples = roof_evidence(out, roof['frames'])
    unchanged(before, snapshot(base), 'Read-only inputs')
    normal(repeat, npm)
    n = compare_normal(base, repeat, before)
    unchanged(original, sources(), 'Sources and recipes')
    scene = load(base / 'tidemill/scene.json')
    shutil.copyfile(base / 'tidemill/frames/night/base/lit.png', out / 'night.png')
    meta = {
        'batch': base.parent.name, 'sharedCases': count, 'nightExpected': positives,
        'sourceSha256': original, 'baselineSha256': before,
        'unchanged': {'byteIdentical': n, 'jsonCompared': ['inspect.json', 'review-receipt.json']},
        'versions': {'python': platform.python_version(), 'os': platform.platform(),
                     **{key: version(key) for key in ['Pillow', 'numpy', 'scipy']},
                     **{key: subprocess.check_output([cmd, '--version'], text=True).strip() for key, cmd in [('node', 'node'), ('npm', npm)]}},
        'scene': {'size': [scene['width'], scene['height']], 'frames': [[f['theme'], f['variant']] for f in scene['frames']]},
        'camera': {'projection': 'orthographic', 'azimuthDeg': 45, 'elevationDeg': 30,
                   'anchorMetres': [10, 17], 'pixelsPerMetre': [16, 24], 'periods': ['day', 'night']},
        'pitch': {k: load(p)['roof'] for k, p in [('shop', BOOK / 'shop.json'), ('steep', base / 'steep/steep.json')]},
    }
    (out / 'evidence.json').write_text(json.dumps(meta, ensure_ascii=False, indent=2) + '\n', 'utf8')
    payload = dict(meta=meta, contract=load(PIPE / 'selection/contract.json'), lights=lights, roof=roof, samples=samples)
    html = (HERE / 'review.html').read_text('utf8').replace('/*EVIDENCE*/', json.dumps(payload, ensure_ascii=False).replace('<', '\\u003c'))
    (out / 'index.html').write_text(html, 'utf8')
    print(f'{count} shared cases, lights {positives}, {len(roof["frames"])} roof frames, {n} identical files + 2 CLI receipts')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('batch', help='Unused batch ID, e.g. batch-02')
    parser.add_argument('--existing-base', action='store_true', help='Use an already captured S0 baseline in this batch')
    args = parser.parse_args()
    if not re.fullmatch('[A-Za-z0-9][A-Za-z0-9_-]*', args.batch):
        parser.error('Choose a simple batch ID')
    os.chdir(ROOT)
    os.environ['PYTHONDONTWRITEBYTECODE'] = '1'
    npm = shutil.which('npm.cmd' if os.name == 'nt' else 'npm')
    if not npm:
        parser.error('npm is required for the normal export commands')
    batch = Path('.local/semantic-selectors') / args.batch
    base = batch / 'base'
    final = Path('test-results/semantic-selectors') / args.batch
    if final.exists() or (batch.exists() and not args.existing_base):
        parser.error('Batch already exists, choose a new ID')
    original = sources()
    if not args.existing_base:
        batch.mkdir(parents=True)
        normal(base, npm)
    slope(base, args.existing_base)
    before = snapshot(base)
    attempt = Path(tempfile.mkdtemp(prefix='attempt-', dir=batch)).resolve().relative_to(ROOT)
    out = attempt / 'candidate'
    out.mkdir()
    print(f'Checking in {attempt}', flush=True)
    subprocess.run(['node', HERE / 'lights.mjs', base, out], check=True)
    subprocess.run([sys.executable, HERE / 'roof.py', base, out], check=True)
    evidence(base, out, original, before, npm, attempt / 'rebuild')
    final.parent.mkdir(parents=True, exist_ok=True)
    out.rename(final)
    print(final / 'index.html')


if __name__ == '__main__':
    main()
