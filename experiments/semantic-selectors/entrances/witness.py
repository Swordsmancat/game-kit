"""Read-only references for the two retained night studies. No selector imports."""
from copy import copy
from functools import cache
from hashlib import file_digest
import json
from pathlib import Path
from runpy import run_path

import numpy as np
from PIL import Image

from finishes import HALL


ROOT = Path(__file__).resolve().parents[3]
BOOK = Path('experiments/moon-sun/selected/book')
STUDIES = Path('test-results/moon-sun/book')
HALL_IMAGES = Path('test-results/moon-sun-transfer/hall')
LIGHT = Path('experiments/moon-sun/transfer/hall/light.py')
SCULTA = Path('.local/hd-pixel/sculta')
MODELS = {'book': Path('tools/asset-pipelines/pixel-b/shop.glb'),
          'normal': SCULTA / 'vesper/academy.glb', 'wide': SCULTA / 'vesper/wide.glb'}
# The book report signs the sprites but omits the one-bit masks. Pin those
# separately so that even eligibility changes on same-colour pixels are caught.
MASK_SHA256 = {
    16: 'ef16b2f13b9eefeb1f96bf9768996cd1844c5dcbb8d7d16c1d1dc9f61590f69c',
    24: 'efb4f6a5c75bb61b01795e1ba881123aaa2d25ce94c659ad3d583fab4355869d',
}


@cache
def _report(folder):
    return json.loads((ROOT / folder / 'evidence.json').read_text(encoding='utf-8-sig'))


def _equal(label, actual, expected):
    if actual != expected:
        raise ValueError(f'{label} 实测 {actual}，留存值 {expected}')


def _empty(label, mask):
    count = np.count_nonzero(mask)
    if count:
        y, x = np.unravel_index(mask.argmax(), mask.shape)
        raise ValueError(f'{label} 共 {count} 像素，首处 (x={x}, y={y})')


def _hashes():
    book, hall = _report(BOOK), _report(HALL_IMAGES)
    hashes = {}
    for report in (book, hall):
        for name, digest in report['inputs'].items():
            path = Path(name.replace('\\', '/'))
            hashes[path] = digest
    for ppm, digest in MASK_SHA256.items():
        frame = book[str(ppm)]
        hashes[BOOK / f'eligible-{ppm}.png'] = digest
        day, night = f'shop-day-{ppm}.png', f'shop-night-{ppm}.png'
        hashes[BOOK / day] = hashes[STUDIES / 'B0' / day] = frame['day']['sha256']
        hashes[BOOK / night] = frame['night']['sha256']
        for version in ('B0', 'B3'):
            hashes[STUDIES / version / night] = frame['sourceSHA256'][version]
        for key, info in hall['models'].items():
            model = MODELS[key]
            _equal(key, model.name, info['glb'])
            tag = f'{key}-{ppm}'
            frame = hall['frames'][tag]
            for kind in ('day', 'base', 'lit'):
                name = f'{tag}-{kind}.png'
                hashes[HALL_IMAGES / name] = frame['pngSHA256'][name]
                if kind != 'lit':
                    period = 'night' if kind == 'base' else 'day'
                    source = SCULTA / 'pixels/results/sprites' / f'B-{model.stem}-{period}-{ppm}.png'
                    _equal(name, hashes[HALL_IMAGES / name], hashes[source])
    # A copied hall baseline remains verifiable even when the old renderer
    # and its duplicate PNGs are absent. The models and replay are required.
    optional = SCULTA / 'pixels'
    return {p: h for p, h in hashes.items() if optional not in p.parents or (ROOT / p).is_file()}


def files() -> set[Path]:
    return {BOOK / 'evidence.json', HALL_IMAGES / 'evidence.json', *_hashes()}


def verify() -> None:
    for path, digest in _hashes().items():
        with (ROOT / path).open('rb') as stream:
            _equal(f'{path} SHA256', file_digest(stream, 'sha256').hexdigest(), digest)


def _image(path, size, mode='RGBA'):
    with Image.open(ROOT / path) as image:
        _equal(str(path), (image.mode, image.size), (mode, tuple(size)))
        return np.asarray(image)


def _union(label, regions, shape):
    total = np.zeros(shape, bool)
    for key, area in regions.items():
        _empty(f'{label} {key} 与其他区域重叠', total & area)
        total |= area
    return total


def _book_parts(grid, changed, tag, counts):
    # Reconstruct first-match ownership from visible node names and materials.
    # In particular an arch can belong to door, stone or metal, and a tread's
    # nosing belongs to stone even though the tread itself belongs to steps.
    parts = grid.finish.parts
    owners = np.zeros(grid.node.shape, 'u1')
    ids = {key: i for i, key in enumerate(parts, 1)}
    for key, rule in parts.items():
        member = owners == 0
        if 'prefixes' in rule:
            prefixes = tuple(rule['prefixes'])
            member &= np.array([name.startswith(prefixes) for name in grid.names])[grid.node]
        if 'materials' in rule:
            member &= grid.material(*rule['materials'])
        owners[member] = ids[key]
    totals = np.bincount(owners[changed], minlength=len(ids) + 1)
    _equal(f'{tag} 无归属变化', totals[0], 0)
    _equal(f'{tag} 部件变化', {k: int(totals[i]) for k, i in ids.items()}, counts)

    def part(key):
        return owners == ids[key]

    return part


def _book(grid, tag, size, stats, day, night, changed):
    k = grid.ppm
    original = _image(STUDIES / 'B0' / f'shop-day-{k}.png', size)
    _empty(f'{tag} 白天偏离 B0', np.any(day != original, axis=2))
    eligible = _image(BOOK / f'eligible-{k}.png', size, '1')
    b3 = _image(STUDIES / 'B3' / f'shop-night-{k}.png', size)
    _empty(f'{tag} 选区内偏离 B3', eligible & np.any(night != b3, axis=2))

    part = _book_parts(grid, changed, tag, stats['byPart'])
    role = grid.role
    up = grid.normal[:, :, 1] > .6
    y = grid.world[:, :, 1]
    lancet = eligible & role('Lancet_')
    glass = lancet & role('_light', '_quarry', '_lozenge') & grid.material('inkglass', 'aqua', 'lilac', 'ice', 'amber')
    excluded = {'crossbar': lancet & role('_crossbar') & part('metal'),
                'garnet': lancet & role('_garnet') & grid.material('coral')}
    # B3's glazing includes the projecting gold bars and decorative garnets.
    # The low arch lip, including its bronze course, belongs to the threshold.
    glazing = lancet & ((part('windows') & role('_light', '_quarry', '_lozenge', '_garnet')) |
                        (part('metal') & role('_crossbar')))
    side = lancet & part('stone') & role('_reveal', '_jamb', '_Panel', '_keystone', '_rib', '_mullion')
    threshold = eligible & (role('Paving_floor') | (role('East_Portal_arch') & up & (y < .94)))
    entry = {
        'portal': eligible & part('stone') & role('East_Portal_arch', 'East_Portal_inner', 'East_Portal_outer') & ~threshold,
        'doorFoot': eligible & role('East_Portal_plank') & part('door') & (y < 1.12),
        'threshold': threshold,
        'landing': eligible & role('Paving_east', 'Paving_base4') & up,
        'step0': eligible & role('East_Portal_step0', 'East_Portal_edge0') & up,
        'step1': eligible & role('East_Portal_step1', 'East_Portal_edge1') & up,
    }
    regions = {'glazing': glazing, 'windowReturns': side, **entry}
    _empty(f'{tag} 旧分区与留存掩膜不符', eligible ^ _union(tag, regions, eligible.shape))
    _equal(f'{tag} 分区变化', {k: int(np.count_nonzero(v & changed)) for k, v in regions.items()}, stats['byRegion'])
    expected = dict(glass=glass, side=side, entry=_union(tag, entry, eligible.shape))
    steps = role('East_Portal_step', 'East_Portal_edge')
    protected = {key: part(key) for key in ('roof', 'moon', 'foliage', 'planters', 'lamps', 'lanterns', 'awning', 'chimney', 'sign')}
    protected.update(openBooks=role('Folio_'), hardware=role('_strap', '_pull', '_bolt', '_divide', '_fleur'),
                     oculi=role('_oculus', '_foil', '_boss'), lowerSteps=steps & ~role('_step0', '_step1', '_edge0', '_edge1'),
                     risers=steps & ~up, silhouetteFills=grid.edge[1])
    return expected, excluded, protected, eligible


@cache
def _light():
    # Execute only the original in-memory helper, never the hall build script.
    return run_path(str(ROOT / LIGHT))


@cache
def _openings(model):
    return _light()['apertures'](model, HALL)


def _hall(key, model, grid, tag, stats, base, night, changed):
    source = _report(HALL_IMAGES)['models'][key]
    bays, entrance = _openings(model)
    _equal(f'{tag} 长窗锚点', [vars(b) for b in bays], source['bays'])
    _equal(f'{tag} 门洞锚点', vars(entrance), source['entrance'])
    # The earlier painter expects mask AND opaque sprite samples. A shallow
    # view gives it exactly that intersection without changing the shared Grid.
    view = copy(grid)
    view.mask = ~grid.edge[0] & ~grid.edge[1]
    replay, areas = _light()['paint'](view, base, bays, entrance)
    _empty(f'{tag} 原画法回放偏离留存夜图', np.any(replay != night, axis=2))
    eligible = _union(tag, areas, changed.shape)
    counts = {name: dict(eligible=int(np.count_nonzero(mask)), changed=int(np.count_nonzero(mask & changed)))
              for name, mask in areas.items()}
    _equal(f'{tag} 可选和实改像素', counts, stats['byRegion'])
    expected = {name: np.zeros_like(changed) for name in ('glass', 'side', 'entry')}
    for bay in bays:
        expected['glass'] |= areas[bay.group + 'glass']
        expected['side'] |= areas[bay.group + 'return'] | areas[bay.group + 'sill']
    for name in ('doorFoot', 'doorJamb', 'threshold', 'landing', 'step0', 'step1'):
        expected['entry'] |= areas[name]

    role = grid.role
    steps = role('_step', '_edge')
    protected = {
        'roof': role('Roof_', '_coping') | grid.material('roof', 'rooflit', 'roofdark', 'ridge'),
        'tower': role('Spire_Bell_'), 'clock': role('_dial', '_hour', '_hand', '_knob'),
        'rose': role('_Rose_'), 'oculi': role('_oculus', '_foil', '_boss'),
        'lamps': role('_lamp', '_mount', '_rimL', '_rimR'),
        'hardware': role('_pull', '_bolt', '_divide', '_strap', '_fleur', 'collar'),
        'windowDetails': role('_garnet', '_crossbar', '_mullion', '_keystone'),
        'walls': role('_Stone_', '_Buttress', '_Gable_'),
        'lowerSteps': steps & ~role('_step0', '_step1', '_edge0', '_edge1'),
        'risersAndSides': (steps | role('Foundation_')) & (grid.normal[:, :, 1] <= .6),
        'unrelatedParts': ~role('South_', 'East_Portal_', 'Foundation_'),
        'transparentOrFilled': ~view.mask | (base[:, :, 3] == 0),
    }
    opaque = base[:, :, 3] != 0
    coverage = {k: int(np.count_nonzero(v & opaque)) for k, v in protected.items()}
    _equal(f'{tag} 受保护可见像素', coverage, stats['protectedVisiblePixels'])
    return expected, {}, protected, eligible


def inspect(key, grid, model: Path) -> dict:
    tag = f'{key}-{grid.ppm}'
    _equal(f'{tag} 模型', model.resolve(), (ROOT / MODELS[key]).resolve())
    if key == 'book':
        frame = _report(BOOK)[str(grid.ppm)]
        paths = (BOOK / f'shop-day-{grid.ppm}.png', STUDIES / 'B0' / f'shop-night-{grid.ppm}.png',
                 BOOK / f'shop-night-{grid.ppm}.png')
    else:
        frame = _report(HALL_IMAGES)['frames'][tag]
        paths = (HALL_IMAGES / f'{tag}-{kind}.png' for kind in ('day', 'base', 'lit'))
        for kind in ('day', 'base'):
            _equal(f'{tag} {kind}', frame[kind], {'changed': 0, 'matchesSourceBytes': True})
    _equal(f'{tag} 白天变化', frame['day']['changed'], 0)
    size = frame['canvas']
    _equal(f'{tag} 画布', list(grid.node.shape[::-1]), size)
    day, base, night = (_image(path, size) for path in paths)
    stats = frame['night']
    changed = np.any(base != night, axis=2)
    _equal(f'{tag} 夜间变化', np.count_nonzero(changed), stats['changed'])
    alpha = np.multiply(~grid.edge[0], 255, dtype='u1')
    for label, image in (('白天', day), ('原夜', base), ('选稿', night)):
        _empty(f'{tag} {label} 透明度与轮廓不符', image[:, :, 3] != alpha)
    if key == 'book':
        expected, excluded, protected, eligible = _book(grid, tag, size, stats, day, night, changed)
    else:
        expected, excluded, protected, eligible = _hall(key, model, grid, tag, stats, base, night, changed)
    combined = _union(tag, {**expected, **excluded}, changed.shape)
    _empty(f'{tag} 三类选区与排除项未精确还原可选范围', combined ^ eligible)
    _empty(f'{tag} 可选区越出真实可见表面', eligible & (grid.edge[0] | grid.edge[1]))
    _empty(f'{tag} 夜间变化越界', changed & ~eligible)
    for name, mask in protected.items():
        _empty(f'{tag} 可选区侵入保护项 {name}', eligible & mask)
    _equal(f'{tag} 保护项变化', {k: int(np.count_nonzero(changed & protected[k])) for k in stats['protected']}, stats['protected'])
    _equal(f'{tag} 越界与透明度变化', (stats['outside'], stats['alpha']), (0, 0))
    return dict(day=day, base=base, night=night, expected=expected, protected=protected, excluded=excluded)
