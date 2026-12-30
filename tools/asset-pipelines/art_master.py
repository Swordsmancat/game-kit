"""Make a native, limited-palette character or icon from an isolated still."""
from __future__ import annotations

from pathlib import Path
import json
import re
from tempfile import TemporaryDirectory

from art_concept import _MAX_SIDE, _still
from art_grid import _sha
from art_matte import _KEYS
from color_oklab import hex_to_rgb, rgb_to_hex


def read_master(path):
    from art_compare import _input

    data = json.loads(path.read_text(encoding='utf-8-sig'))
    if not isinstance(data, dict) or data.get('format') != 'game-kit/art-master/1':
        raise ValueError('Expected master.json from gk:art master')
    sprite = _input(path.parent, data['sprite'])
    if _sha(sprite) != data['spriteSha256']:
        raise ValueError('Stale master sprite. Rebuild the master before selection.')
    return sprite, data


def register(commands):
    p = commands.add_parser('master', help='make a native sprite from an isolated character or icon')
    p.add_argument('source', type=Path, help='single still, transparent or on a flat chroma plate')
    p.add_argument('--height', type=int, required=True, help='visible pixel height, excluding canvas padding')
    p.add_argument('--colors', type=int, default=48, help='visible palette budget including protected colors (1..256)')
    p.add_argument('--key', choices=['alpha', *_KEYS], default='alpha', help='source alpha or screen color')
    p.add_argument('--canvas', metavar='WxH', help='center on a transparent canvas, e.g. 32x32')
    p.add_argument('--protect', metavar='HEX', action='append', default=[],
                   help='keep a source accent as this exact RGB, e.g. 39DEFF (repeatable)')
    p.add_argument('--out', type=Path, required=True, help='new output directory')
    p.set_defaults(art_handler=_run)


def _crop(image, key):
    import numpy as np
    from PIL import Image
    from art_matte import _chroma

    rgba = np.asarray(image)
    if key != 'alpha':
        # Include compressed screen pixels inside holes. Highly saturated screen
        # remnants would otherwise compete with true accents for their own ink.
        near = np.max(np.abs(rgba[..., :3] - np.asarray(_KEYS[key], np.int16)), axis=2) <= 80
        rgba, _ = _chroma(rgba, near, key, 0)
    mask = rgba[..., 3] >= 128
    box = Image.fromarray(mask).getbbox()
    if not box:
        raise ValueError('Empty master after keying and alpha threshold 128')
    if mask.all():
        raise ValueError('No transparent background. Supply an isolated cutout or select the screen with --key')
    x, y, right, bottom = box
    return rgba[y:bottom, x:right], mask[y:bottom, x:right], [x, y, right-x, bottom-y]


def _sizes(shape, height, canvas):
    h, w = shape
    if not 1 <= height <= h:
        raise ValueError(f'--height must be between 1 and the source visible height ({h})')
    width = round(w * height / h)
    if width < 1:
        raise ValueError('Sprite width would collapse. Increase --height')
    size = width, height
    if canvas is not None:
        if not re.fullmatch(r'[0-9]+[xX][0-9]+', canvas):
            raise ValueError('Use --canvas WxH, e.g. 32x32')
        size = tuple(map(int, canvas.lower().split('x')))
        if width > size[0] or height > size[1]:
            raise ValueError(f'--canvas {canvas} cannot fit a {width}x{height} sprite')
    if max(size) > _MAX_SIDE:
        raise ValueError(f'Canvas exceeds {_MAX_SIDE} pixels per side')
    return (height, width), size


def _bridge(mask, support):
    """Rejoin fragments of one source component along its best-supported path."""
    import numpy as np
    from scipy import ndimage as ndi
    from scipy.sparse import csr_matrix
    from scipy.sparse.csgraph import dijkstra

    nodes, count = ndi.label(mask & (support > 0), np.ones((3, 3)))
    if count < 2:
        return
    # Collapse each surviving island to a graph node. Only cells touched by
    # the original stroke may serve as a bridge, even across a long thin cord.
    extra = np.flatnonzero((support > 0) & ~mask)
    nodes.flat[extra] = np.arange(count + 1, count + 1 + len(extra))
    cost = np.r_[np.zeros(count + 1), .05 + (1 - support.flat[extra]) ** 2]
    padded = np.pad(nodes, 1)
    edges = []
    for dy, dx in ((0, 1), (1, 1), (1, 0), (1, -1)):
        other = padded[1+dy:1+dy+mask.shape[0], 1+dx:1+dx+mask.shape[1]]
        use = (nodes > 0) & (other > 0) & (nodes != other)
        edges.append(np.stack((nodes[use], other[use])))
    a, b = np.unique(np.concatenate(edges, axis=1), axis=1)
    graph = csr_matrix((cost[a] + cost[b], (a, b)), shape=(len(cost), len(cost)))
    _, previous = dijkstra(graph, directed=False, indices=1, return_predecessors=True)
    for island in range(2, count + 1):
        node = previous[island]
        while node > count:
            mask.flat[extra[node - count - 1]] = True
            node = previous[node]


def _silhouette(source, cells, area, coverage, locked):
    import numpy as np
    from scipy import ndimage as ndi

    mask = coverage >= .48
    # Keep a notch between adjacent strokes when a cell is visibly less
    # occupied than both its neighbors and the gap opens onto background.
    sides = np.maximum(ndi.minimum_filter(coverage, footprint=[[1, 0, 1]], mode='constant'),
                       ndi.minimum_filter(coverage, footprint=[[1], [0], [1]], mode='constant'))
    open_side = ndi.minimum_filter(coverage, footprint=ndi.generate_binary_structure(2, 1), mode='constant') < .5
    mask[(coverage < .78) & (sides > coverage + .13) & open_side] = False
    # Isolated ridges of coverage can be much thinner than a pixel. Preserve
    # the spine of a stroke away from broad edges, even on a cell boundary.
    for axis in (0, 1):
        line = ndi.minimum_filter1d(coverage, 3, axis=axis, mode='constant') > 0
        cross = np.swapaxes(coverage, 1-axis, 0)
        pad = np.pad(cross, ((1, 1), (0, 0)))
        peak = (cross > pad[:-2]) & (cross >= pad[2:])
        mask |= line & np.swapaxes(peak, 1-axis, 0)
    for cell in locked:
        mask.flat[cell] = True
    # The extreme rows/columns determine the visible size, even for a thin tip.
    for edge, strength in ((mask[0], coverage[0]), (mask[-1], coverage[-1]),
                           (mask[:, 0], coverage[:, 0]), (mask[:, -1], coverage[:, -1])):
        if not edge.any():
            edge[strength.argmax()] = True

    # A broad loop can surround a small opening straddling four sample cells.
    # Preserve one cell for holes covering at least one native pixel in total.
    holes, n = ndi.label(ndi.binary_fill_holes(source) & ~source)
    covered = np.zeros(mask.size, bool)
    for i, box in enumerate(ndi.find_objects(holes, max_label=n), 1):
        ids, hits = np.unique(cells[box][holes[box] == i], return_counts=True)
        share = hits / area[ids]
        covered[ids] = True
        if share.sum() >= 1 and mask.flat[ids].all():
            for cell in ids[np.argsort(-share)]:
                y, x = divmod(int(cell), mask.shape[1])
                if 0 < y < mask.shape[0]-1 and 0 < x < mask.shape[1]-1 and cell not in locked:
                    mask[y, x] = False
                    break
    if ndi.label(mask, np.ones((3, 3)))[1] > 1:
        regions, n = ndi.label(source, np.ones((3, 3)))
        if n == 1:
            _bridge(mask, coverage)
        else:
            for i, box in enumerate(ndi.find_objects(regions), 1):
                ids = cells[box][regions[box] == i]
                if len(ids) < 3:
                    continue
                y, x = np.divmod(ids, mask.shape[1])
                extent = np.s_[y.min():y.max()+1, x.min():x.max()+1]
                support = np.zeros(mask[extent].shape, np.float32)
                np.add.at(support, (y - y.min(), x - x.min()), 1 / area[ids])
                _bridge(mask[extent], support)
    # Discard isolated fractional pinholes from diagonal edges, never genuine
    # source holes or wholly transparent cells.
    false_holes = ndi.binary_fill_holes(mask) & ~mask & ~covered.reshape(mask.shape)
    isolated = ndi.convolve(false_holes.astype(np.uint8), np.ones((3, 3)), mode='constant') == 1
    mask[false_holes & isolated & (coverage > 0)] = True
    return mask


def _reduce(crop, source, shape, budget, protected):
    import numpy as np
    from PIL import Image
    from scipy import ndimage as ndi
    from art_master_colors import anchors, sample

    y, x = np.nonzero(source)
    rgb = crop[y, x, :3]
    if source.shape == shape:
        cells = y * shape[1] + x
        locked = anchors(rgb, cells, protected)
        mask, offsets = source, None
    else:
        axes = [(np.arange(size) + .5) * target / size for size, target in zip(source.shape, shape)]
        projection = axes[0].astype(np.int32)[:, None] * shape[1] + axes[1].astype(np.int32)
        cells = projection[y, x]
        area = np.bincount(projection.ravel())
        coverage = (np.bincount(cells, minlength=area.size) / area).reshape(shape)
        locked = anchors(rgb, cells, protected)
        mask = _silhouette(source, projection, area, coverage, locked)
        offsets = np.square((axes[0] % 1 - .5)[y]) + np.square((axes[1] % 1 - .5)[x])
    rgba, colors = sample(rgb, cells, offsets, mask, budget, protected, locked)
    topology = dict(components=ndi.label(mask, np.ones((3, 3)))[1],
                    holes=ndi.label(ndi.binary_fill_holes(mask) & ~mask)[1])
    return Image.fromarray(rgba), colors, topology


def _review(path, crop, sprite, colors):
    from PIL import Image, ImageDraw
    from art_compare import _font
    from art_sprite_board import _place

    span = max(320, max(sprite.size))
    width = 3 * span + 64
    per_row = (width - 32) // 22
    board = Image.new('RGB', (width, span + 102 + 22 * ((len(colors) + per_row - 1) // per_row)), '#16233a')
    draw, font = ImageDraw.Draw(board), _font()
    zoom = min(16, span // max(sprite.size))
    for i, (label, image, scale, background) in enumerate([
            ('Source', Image.fromarray(crop), min(1, span / max(crop.shape[:2])), '#344e71'),
            (f'Native   {sprite.width} x {sprite.height}', sprite, 1, '#344e71'),
            (f'Master   {zoom}x', sprite, zoom, '#d7dfe9')]):
        x = 16 + i * (span + 16)
        draw.text((x, 10), label, fill='#f2f8ff', font=font)
        draw.rectangle((x, 48, x+span-1, 48+span-1), fill=background)
        _place(board, image, x, 48, span, scale)
    draw.text((16, span + 53), f'{len(colors)} colors', fill='#f2f8ff', font=font)
    for i, color in enumerate(colors):
        x, y = 16 + i % per_row * 22, span + 90 + i // per_row * 22
        draw.rectangle((x, y, x+19, y+19), fill=color)
    board.save(path)


def _run(args):
    from PIL import Image
    from art_cut_io import _write, new_target

    new_target(args.out)
    out = args.out.resolve()
    if not 1 <= args.colors <= 256:
        raise ValueError('--colors must be in 1..256')
    if any(not re.fullmatch(r'#?[0-9a-fA-F]{6}', value) for value in args.protect):
        raise ValueError('--protect requires six-digit RGB hex')
    protected = list(dict.fromkeys(hex_to_rgb(value) for value in args.protect))
    if len(protected) > args.colors:
        raise ValueError('Protected colors exceed --colors')
    image = _still(args.source)
    crop, source, box = _crop(image, args.key)
    shape, canvas = _sizes(source.shape, args.height, args.canvas)
    body, colors, topology = _reduce(crop, source, shape, args.colors, protected)
    x, y = (canvas[0] - body.width) // 2, (canvas[1] - body.height) // 2
    sprite = body
    if canvas != body.size:
        sprite = Image.new('RGBA', canvas)
        sprite.paste(body, (x, y))
    out.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=out.parent) as folder:
        stage = Path(folder) / 'master'
        stage.mkdir()
        sprite.save(stage / 'sprite.png')
        _write(stage / 'palette.json', dict(allColors=colors))
        _review(stage / 'review.png', crop, sprite, colors)
        report = dict(format='game-kit/art-master/1', reviewOnly=True,
                      source=args.source.name, sourceSha256=_sha(args.source), sourceSize=image.size, cropXYWH=box,
                      key=args.key, alphaThreshold=128, height=args.height, canvas=canvas, colorBudget=args.colors,
                      protect=[rgb_to_hex(value) for value in protected], colors=colors, topology=topology,
                      sprite='sprite.png', spriteSha256=_sha(stage / 'sprite.png'), visibleXYWH=[x, y, *body.size],
                      palette='palette.json', paletteSha256=_sha(stage / 'palette.json'), review='review.png')
        _write(stage / 'master.json', report)
        stage.rename(out)
    return dict(kind='offline', out=str(out), report=str(out / 'master.json'), sprite=str(out / 'sprite.png'),
                palette=str(out / 'palette.json'), preview=str(out / 'review.png'), comparisons=[str(out / 'review.png')],
                colors=len(colors), visibleXYWH=report['visibleXYWH'], topology=topology)
