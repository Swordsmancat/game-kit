"""From the repo root: python experiments/moon-sun/transfer/hall/build.py"""
from hashlib import sha256
import json
from pathlib import Path
import platform
from shutil import copyfile
import subprocess
import sys

import numpy as np
import PIL
from PIL import Image
import scipy

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
RENDERER = ROOT / '.local/hd-pixel/sculta/pixels'
OUT = ROOT / 'test-results/moon-sun-transfer/hall'
AUDIT = 'tools/asset-pipelines/audit_pixel_craft.mjs'
MODELS = {'normal': 'academy', 'wide': 'wide'}
DENSITIES = (16, 24)

# Use the original hall renderer in place, including its source camera,
# z-buffer, material votes and night illumination. Keep its directory read-only.
sys.dont_write_bytecode = True
sys.path.insert(0, str(RENDERER))
from finishes import HALL
from paint import Grid
from raster import OX, OY, SOURCE, Surface, VIEW
from light import apertures, paint


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def count(mask):
    return int(np.count_nonzero(mask))


def check_surfaces(grid, base, lit, areas):
    changed = np.any(lit != base, axis=2)
    eligible = np.zeros_like(changed)
    regions = {}
    for name, mask in areas.items():
        if (mask & eligible).any():
            raise ValueError(f'Overlapping receivers: {name}')
        eligible |= mask
        regions[name] = {'eligible': count(mask), 'changed': count(mask & changed)}
        if not regions[name]['changed']:
            raise ValueError(f'No visible transfer on {name}')

    # Recheck from raw, frontmost node IDs, not just the painter's regions.
    # Crossing a shared material boundary must not recolour another object.
    role = grid.role
    up = grid.normal[:, :, 1] > .6
    steps = role('_step', '_edge')
    portal = role('East_Portal_')
    plane = role('Foundation_')
    middle = role('South_Middle_', 'South_Sills_Middle')
    protected = {
        'roof': role('Roof_', '_coping') | grid.material('roof', 'rooflit', 'roofdark', 'ridge'),
        'tower': role('Spire_Bell_'),
        'clock': role('_dial', '_hour', '_hand', '_knob'),
        'rose': role('_Rose_'),
        'oculi': role('_oculus', '_foil', '_boss'),
        'lamps': role('_lamp', '_mount', '_rimL', '_rimR'),
        'hardware': role('_pull', '_bolt', '_divide', '_strap', '_fleur', 'collar'),
        'windowDetails': role('_garnet', '_crossbar', '_mullion', '_keystone'),
        'walls': role('_Stone_', '_Buttress', '_Gable_'),
        'lowerSteps': steps & ~role('_step0', '_step1', '_edge0', '_edge1'),
        'risersAndSides': (steps | plane) & ~up,
        'unrelatedParts': ~role('South_', 'East_Portal_', 'Foundation_'),
        'transparentOrFilled': ~grid.mask | (base[:, :, 3] == 0),
    }
    coverage = {key: count(mask & (base[:, :, 3] != 0)) for key, mask in protected.items()}
    violation = {key: count(changed & mask) for key, mask in protected.items()}
    stats = {
        'changed': count(changed), 'outside': count(changed & ~eligible),
        'alpha': count(lit[:, :, 3] != base[:, :, 3]), 'byRegion': regions,
        'protected': violation, 'protectedVisiblePixels': coverage,
    }
    if stats['outside'] or stats['alpha'] or any(violation.values()):
        raise ValueError(f'Night differences crossed a protection: {stats}')

    # Measure *actual* changes on glazing, stone and the shared sill separately.
    # The latter has the same dimensions in both GLBs, unlike the window frame.
    return changed, stats, {
        'glass': changed & middle & role('_light', '_lozenge', '_quarry'),
        'return': changed & middle & role('_jamb', '_reveal', '_rib'),
        'sill': changed & role('South_Sills_Middleshelf'),
        'otherBays': changed & role('South_') & ~middle,
        'entry': changed & (portal | plane),
        'outsideEditRGBA': lit[changed & ~middle],
    }


def render(grid, model, key, bays, entrance, report):
    paths = {kind: OUT / f'{key}-{kind}.png' for kind in ('day', 'base', 'lit', 'diff')}
    stats = {'canvas': [grid.mask.shape[1], grid.mask.shape[0]], 'anchor': [OX * grid.ppm, OY * grid.ppm]}
    for night, tag, kind in [(False, 'day', 'day'), (True, 'night', 'base')]:
        source = RENDERER / 'results/sprites' / f'B-{model}-{tag}-{grid.ppm}.png'
        expected = np.asarray(Image.open(source))
        delta = count(np.any(np.asarray(grid.paint(night)) != expected, axis=2))
        if delta:
            raise ValueError(f'{source.name}: source renderer drift ({delta} pixels)')
        copyfile(source, paths[kind])
        report['inputs'][source.relative_to(ROOT).as_posix()] = digest(source)
        if digest(paths[kind]) != digest(source):
            raise ValueError(f'Copied baseline differs: {kind}')
        stats[kind] = {'changed': delta, 'matchesSourceBytes': True}
    base = expected
    lit, areas = paint(grid, base, bays, entrance)
    Image.fromarray(lit).save(paths['lit'])
    changed, stats['night'], masks = check_surfaces(grid, base, np.asarray(Image.open(paths['lit'])), areas)
    diff = base.copy()
    diff[:, :, :3] //= 3
    diff[changed, :3] = [255, 172, 72]
    Image.fromarray(diff).save(paths['diff'])
    stats['pngSHA256'] = {p.name: digest(p) for p in paths.values()}
    report['frames'][key] = stats
    print(key, stats['night']['changed'], 'night pixels changed; 0 outside, 0 alpha, 0 day', flush=True)
    return masks


def compare(a, b):
    if not np.array_equal(a['outsideEditRGBA'], b['outsideEditRGBA']):
        raise ValueError('Middle-window edit recoloured other receivers')
    tracking = {'changedReceiverColorsOutsideBay': 0}
    for key in ('glass', 'return', 'sill', 'otherBays', 'entry'):
        before, after = a[key], b[key]
        tracking[key] = {'normal': count(before), 'wide': count(after),
                         'gained': count(after & ~before), 'lost': count(before & ~after)}
        if key in ('entry', 'otherBays'):
            if not np.array_equal(before, after):
                raise ValueError(f'Window edit moved unrelated lighting: {key}')
        elif np.array_equal(before, after) or (key == 'glass' and count(after) <= count(before)):
            raise ValueError(f'Lighting failed to follow the widened opening: {key}')
    return tracking


def craft():
    files = [f'{model}-{k}-{kind}.png' for model in MODELS for k in DENSITIES for kind in ('day', 'base', 'lit')]
    code = f"""
        import {{ auditPixelCraft }} from './{AUDIT}';
        const reports = process.argv.slice(1).map(path => auditPixelCraft(path, {{role: 'architecture', checkSpecks: true}}));
        console.log(JSON.stringify({{node:process.version,reports}}));
    """
    args = [(OUT / name).relative_to(ROOT).as_posix() for name in files]
    data = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', code, *args], cwd=ROOT))
    specks = {}
    for name, audit in zip(files, data['reports'], strict=True):
        audit['target'] = name
        if not audit['passed']:
            raise ValueError(audit)
        specks[name] = audit['frames'][0]['specksRatio']
    for name in files:
        if name.endswith('-lit.png') and specks[name] > specks[name.replace('-lit.', '-base.')]:
            raise ValueError(f'{name}: more isolated marks than the unedited night sprite')
    return data


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    inputs = [HERE / 'build.py', HERE / 'light.py', ROOT / AUDIT,
              *(RENDERER / f'{name}.py' for name in ('raster', 'paint', 'finishes')),
              *(SOURCE / f'{model}.glb' for model in MODELS.values())]
    report = {
        'command': 'python experiments/moon-sun/transfer/hall/build.py',
        'versions': {'python': platform.python_version(), 'numpy': np.__version__,
                     'scipy': scipy.__version__, 'pillow': PIL.__version__},
        'inputs': {p.relative_to(ROOT).as_posix(): digest(p) for p in inputs},
        'camera': {'azimuth': 45, 'elevation': 30, 'view': VIEW.tolist()},
        'recipe': 'Original B day and night bytes. Replace night swatches only on lower lancets, inward returns, sills, door foot and jamb, threshold, landing and two upper tread tops. Existing lanterns retained; no additive pass.',
        'comparison': 'Full RGBA vs original B sprites, separately for each GLB. Protected counts are changes. Window tracking counts gained/lost changed pixels at the same camera, not raw model differences.',
        'limitations': 'One fixed view; Y up, gallery +Z, portal +X. Requires this family of named parts. Local painted spill, not a dynamic lighting simulation.',
        'models': {}, 'frames': {}, 'windowTracking': {},
    }
    masks = {}
    for variant, model in MODELS.items():
        path = SOURCE / f'{model}.glb'
        bays, entrance = apertures(path, HALL)
        report['models'][variant] = {'glb': path.name, 'entrance': vars(entrance),
                                     'bays': [vars(b) for b in bays]}
        scene = Surface(path)
        for k in DENSITIES:
            masks[variant, k] = render(Grid(scene, k, HALL), model, f'{variant}-{k}', bays, entrance, report)
        del scene
    for k in DENSITIES:
        report['windowTracking'][k] = compare(masks['normal', k], masks['wide', k])
        print(k, report['windowTracking'][k])
    report['craft'] = craft()
    (OUT / 'evidence.json').write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    print('Architecture + specks:', len(report['craft']['reports']), 'passed')


if __name__ == '__main__':
    main()
