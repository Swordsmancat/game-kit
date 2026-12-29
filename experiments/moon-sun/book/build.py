"""Run after npm run pixel:b -- --out test-results/moon-sun/book/B0."""
from base64 import b64encode
from hashlib import sha256
import json
from pathlib import Path
import platform
from shutil import copyfile
import sys

import numpy as np
import PIL
from PIL import Image
import scipy

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
SOURCE = ROOT / 'tools/asset-pipelines/pixel-b'
OUT = ROOT / 'test-results/moon-sun/book'
sys.path.insert(0, str(SOURCE))

from looks import DEFAULT, PERIODS, Parts
from paint import Grid, PAL
from raster import OX, OY, SUN, VIEW, Surface
from render import load_finish
from scallops import RAMP, courses, main_slope, paint
from street import ORIGIN, SIZE, plate
from warmth import paint as storefront


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def delta(base, candidate, allowed):
    changed = np.any(base != candidate, axis=2)
    counts = {
        'changed': int(changed.sum()),
        'outside': int((changed & ~allowed).sum()),
        'alpha': int(np.count_nonzero(base[:, :, 3] != candidate[:, :, 3])),
    }
    if not counts['changed'] or counts['outside'] or counts['alpha']:
        raise ValueError(f'Invalid difference: {counts}')
    return changed, counts


def evidence(indices, changed, color, file):
    proof = indices.copy()
    proof[changed] = len(PAL)
    proof[indices == 255] = len(PAL) + 1
    palette = np.vstack((PAL * .28 + [37, 48, 51], color, [0, 0, 0])).astype('u1')
    image = Image.fromarray(proof)
    image.putpalette(palette.tobytes())
    image.save(file, transparency=len(PAL) + 1)


def street(scene, sprite, offset, path):
    # Only transparent margins can fall outside the panel.
    view = scene.copy()
    view.paste(sprite, offset, sprite)
    view.save(path)
    x, y = offset
    original = np.asarray(sprite)
    visible = original[:, :, 3] != 0
    crop = np.asarray(view.crop((x, y, x + sprite.width, y + sprite.height)))
    if not np.array_equal(crop[visible], original[visible, :3]):
        raise ValueError(f'{path.name}: building clipped or changed by scenery')
    return view


def storefront_delta(grid, parts, owners, regions, original, sprite):
    allowed = np.zeros_like(owners, dtype=bool)
    for region in regions.values():
        allowed |= region
    changed, stats = delta(original, np.asarray(sprite), allowed)
    stats['byPart'] = {key: int((changed & (owners == i)).sum()) for i, key in enumerate(parts.ids)}
    stats['byRegion'] = {key: int((changed & region).sum()) for key, region in regions.items()}
    # Check the protected objects independently of the art pass. The two
    # nosings belong to stone, not steps; the open-book emblem spans owners.
    protected = {key: owners == parts.ids.index(key) for key in
                 ('moon', 'foliage', 'planters', 'lamps', 'lanterns', 'awning', 'chimney', 'sign')}
    protected.update({
        'openBooks': grid.role('Folio_'),
        'hardware': grid.role('_strap', '_pull', '_bolt', '_divide', '_fleur'),
        'oculi': grid.role('_oculus', '_foil', '_boss'),
        'lowerSteps': grid.role(*(f'East_Portal_{kind}{i}' for kind in ('step', 'edge') for i in (2, 3, 4))),
        'risers': grid.role('East_Portal_step', 'East_Portal_edge') & (grid.normal[:, :, 1] < .1),
        'silhouetteFills': grid.edge[1],
    })
    stats['protected'] = {key: int((changed & region).sum()) for key, region in protected.items()}
    if any(stats['protected'].values()) or sum(stats['byRegion'].values()) != stats['changed']:
        raise ValueError(f'B3 touches a protected detail or overlaps regions: {stats}')
    return changed, stats


def render(surface, parts, finish, k, contact, pair):
    grid = Grid(surface, k, finish)
    owners = parts.map(grid)
    slope = main_slope(grid)
    layers, shade = courses(grid, slope)
    grouped = np.zeros_like(slope)
    grouped[slope] = shade
    mask = OUT / 'masks'
    for name, region in [('slope', slope), ('shade', grouped)]:
        Image.fromarray(region).save(mask / f'{name}-{k}.png')
    offset = round((ORIGIN[0] - OX) * k), round((ORIGIN[1] - OY) * k)
    record = {
        'canvas': [slope.shape[1], slope.shape[0]], 'anchor': [OX * k, OY * k],
        'streetCanvas': [v * k for v in SIZE], 'streetOffset': offset,
        'mainSlope': int(slope.sum()), 'groupedShade': int(grouped.sum()),
    }
    for period in PERIODS:
        night = period == 'night'
        name = f'shop-{period}-{k}.png'
        indices = grid.indices(night, **DEFAULT['lighting'])
        baseline = Image.open(OUT / 'B0' / name)
        original = np.asarray(baseline)
        if not np.array_equal(original, np.asarray(parts.image(indices, owners, DEFAULT, period))):
            raise ValueError(f'{name}: regenerate B0 with the current CLI')
        if not np.isin(indices[slope], RAMP).all() or not (owners[slope] == parts.ids.index('roof')).all():
            raise ValueError('Unexpected material in the visible slate field')
        scene = plate(k, finish, night)
        frames = {'B0': baseline}
        for label, values in layers.items():
            painted = paint(indices, slope, values, period, grouped if label == 'B2' else None)
            frames[label] = parts.image(painted, owners, DEFAULT, period)
            frames[label].save(OUT / label / name)
        painted, regions = storefront(grid, parts, owners, slope, indices, night)
        frames['B3'] = parts.image(painted, owners, DEFAULT, period)
        frames['B3'].save(OUT / 'B3' / name)
        record[period] = {'pngSHA256': {}}
        for j, (label, sprite) in enumerate(frames.items()):
            folder = OUT / label
            record[period]['pngSHA256'][label] = digest(folder / name)
            view = street(scene, sprite, offset, folder / f'street-{period}-{k}.png')
            if k == 24 and not night and label != 'B3':
                contact.paste(view, (j * view.width, 0))
            if k == 16 and label in ('B0', 'B3'):
                pair.paste(view, (view.width if label == 'B3' else 0, view.height if night else 0))
            if label == 'B0':
                evidence(indices, slope, [101, 213, 175], folder / f'diff-{period}-{k}.png')
                continue
            if label == 'B3':
                changed, stats = storefront_delta(grid, parts, owners, regions, original, sprite)
            else:
                changed, stats = delta(original, np.asarray(sprite), slope)
            record[period][f'{label}-B0'] = stats
            evidence(indices, changed, [255, 152, 87], folder / f'diff-{period}-{k}.png')
        changed, stats = delta(np.asarray(frames['B1']), np.asarray(frames['B2']), grouped)
        record[period]['B2-B1'] = stats
        evidence(indices, changed, [255, 152, 87], OUT / 'B2' / f'group-{period}-{k}.png')
    return record


def pack_downloads():
    # Chrome treats sibling file:// paths as opaque origins and navigates
    # away instead of downloading. Load these exact bytes only on local save.
    paths = [OUT / 'compare.png', OUT / 'storefront.png', OUT / 'evidence.json']
    for k in (16, 24):
        paths.append(OUT / 'masks' / f'slope-{k}.png')
        for period in PERIODS:
            paths.append(OUT / 'B2' / f'group-{period}-{k}.png')
            for label in ('B0', 'B1', 'B2', 'B3'):
                paths.extend(OUT / label / f'{kind}-{period}-{k}.png' for kind in ('shop', 'street', 'diff'))
    urls = {}
    for file in sorted(paths):
        mime = 'image/png' if file.suffix == '.png' else 'application/json'
        urls[file.relative_to(OUT).as_posix()] = f'data:{mime};base64,' + b64encode(file.read_bytes()).decode('ascii')
    (OUT / 'downloads.js').write_text('window.bookDownloads = ' + json.dumps(urls) + '\n', encoding='utf-8')


def main():
    for folder in ('B1', 'B2', 'B3', 'masks'):
        (OUT / folder).mkdir(parents=True, exist_ok=True)
    files = [SOURCE / 'shop.glb', SOURCE / 'shop.json', *SOURCE.glob('*.py'), *HERE.glob('*.py'), HERE / 'index.html']
    report = {
        'commands': ['npm run pixel:b -- --out test-results/moon-sun/book/B0', 'python experiments/moon-sun/book/build.py'],
        'versions': {'python': platform.python_version(), 'numpy': np.__version__, 'PIL': PIL.__version__, 'scipy': scipy.__version__},
        'inputSHA256': {file.relative_to(ROOT).as_posix(): digest(file) for file in sorted(files)},
        'camera': {'azimuth': 45, 'elevation': 30, 'view': VIEW.tolist()},
        'lighting': DEFAULT['lighting'], 'sunDirection': SUN[2].tolist(),
        'slateRamp': [DEFAULT['palette'][i] for i in RAMP],
        'selection': 'Slope_sslate* and Slope_sflashing* visible roof / rooflit / roofdark faces with dot(normal, pitchNormal) > .999, excluding silhouette fills',
        'comparison': 'B1-B0 and B2-B0 outside mainSlope. B2-B1 outside groupedShade. B3-B0 outside selected surface regions. Counts compare full RGBA including transparent pixels.',
        'B3': 'Straight slate and lead, roof gilding, stone, glazing and bars, timbers, door and stacks. Night only: threshold, landing under the door and lancets, steps 0/1 including nosings. byPart, byRegion and protected count actual changes. No alpha blending.',
    }
    finish = load_finish(SOURCE / 'shop.json')
    surface = Surface(SOURCE / 'shop.glb')
    parts = Parts(surface, finish)
    contact = Image.new('RGB', (SIZE[0] * 24 * 3, SIZE[1] * 24))
    pair = Image.new('RGB', (SIZE[0] * 16 * 2, SIZE[1] * 16 * 2))
    for k in (16, 24):
        report[k] = render(surface, parts, finish, k, contact, pair)
        print(k, report[k])
    contact.save(OUT / 'compare.png')
    pair.save(OUT / 'storefront.png')
    (OUT / 'evidence.json').write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    copyfile(HERE / 'index.html', OUT / 'index.html')
    pack_downloads()


if __name__ == '__main__':
    main()
