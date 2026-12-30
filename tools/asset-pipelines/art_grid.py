"""Offline reconstruction of a 1x RGBA master and a matching drawing guide."""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path


def register(commands):
    p = commands.add_parser('grid', help='recover the pixel grid of a still and prepare a 1x drawing ruler')
    p.add_argument('source', type=Path)
    p.add_argument('--out', type=Path, required=True, help='new directory')
    mode = p.add_mutually_exclusive_group()
    mode.add_argument('--pitch', type=int, nargs=2, metavar=('X', 'Y'), help='known block size, 1 1 to keep native pixels')
    mode.add_argument('--grid-from', type=Path, help='lock sampling and stance to a previous grid.json of the same canvas')
    p.add_argument('--phase', type=int, nargs=2, metavar=('X', 'Y'), help='first grid boundary with --pitch, default 0 0')
    p.add_argument('--stance', type=int, nargs=3, metavar=('TOP_Y', 'ORIGIN_X', 'GROUND_Y'),
                   help='1x head and foot boundaries and horizontal pivot, default estimated from alpha')
    p.add_argument('--key', help='clear border-connected background near RGB hex. FF00FF also keys enclosed magenta')
    p.add_argument('--keep-enclosed', action='store_true', help='keep enclosed magenta except at explicit --key-point seeds')
    p.add_argument('--key-point', type=int, nargs=2, action='append', default=[], metavar=('X', 'Y'),
                   help='also clear this enclosed background region with --key, repeat in source pixels')
    p.add_argument('--palette', type=Path, help='snap colors to an actor visual bible JSON or a transparent master PNG')
    p.set_defaults(art_handler=_run)


def _sha(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def _load(path):
    from PIL import Image
    with Image.open(path) as image:
        if getattr(image, 'n_frames', 1) != 1:
            raise ValueError('Use one still per run and --grid-from to lock subsequent frames')
        return image.convert('RGBA')


def _key(image, color, points, *, enclosed_magenta=False):
    import numpy as np
    from scipy.ndimage import binary_propagation
    from color_oklab import hex_to_rgb

    key = hex_to_rgb(color)
    delta = np.subtract(image[..., :3], key, dtype=np.int16)
    distance = np.abs(delta, out=delta).max(axis=2)
    del delta
    near = distance <= 24
    seeds = np.zeros_like(near)
    for x, y in points:
        if not 0 <= x < near.shape[1] or not 0 <= y < near.shape[0] or not near[y, x]:
            raise ValueError(f'--key-point {x} {y} must be on the keyed source color')
        seeds[y, x] = True
    exterior = binary_propagation(seeds, mask=near | (image[..., 3] == 0), border_value=1)
    if enclosed_magenta and key == (255, 0, 255):
        # Reserve only an explicit chroma key seen on the opaque plate edge.
        # Do not seed pale highlights, tinted details or soft alpha.
        opaque = image[..., 3] == 255
        exact = opaque & (distance == 0)
        if exact[0].any() or exact[-1].any() or exact[:, 0].any() or exact[:, -1].any():
            exact &= ~exterior
            # Extend through slight color noise only on a noisy plate. Flat
            # backgrounds leave even adjacent non-key swatches untouched.
            if exact.any() and (exterior & opaque & (distance > 0) & (distance <= 8)).any():
                exact = binary_propagation(exact, mask=opaque & (distance <= 8))
            exterior |= exact
    image[exterior, 3] = 0


def _colors(image):
    from color_oklab import rgb_to_hex
    pixels = image.get_flattened_data() if hasattr(image, 'get_flattened_data') else image.getdata()
    return sorted({rgb_to_hex((r, g, b)) for r, g, b, a in pixels if a})


def _snap(rgba, path):
    import numpy as np
    from scipy.spatial import cKDTree
    from color_oklab import hex_to_rgb, rgb_to_oklab
    from unify_2d_assets import collect_role_palette

    if path.suffix.lower() == '.json':
        bible = json.loads(path.read_text(encoding='utf-8'))
        try:
            colors = collect_role_palette(bible, 'actor')
        except (AttributeError, TypeError) as exc:
            raise ValueError('Invalid visual bible palette') from exc
    else:
        colors = [hex_to_rgb(c) for c in _colors(_load(path))]
    if not colors:
        raise ValueError('No usable colors in palette')
    tree = cKDTree([rgb_to_oklab(c) for c in colors])
    visible = rgba[..., 3] > 0
    pixels, inverse = np.unique(rgba[visible, :3], axis=0, return_inverse=True)
    if pixels.size:
        _, indices = tree.query([rgb_to_oklab(c) for c in pixels.tolist()])
        rgba[visible, :3] = np.asarray(colors, dtype=np.uint8)[indices[inverse]]


def _stance(rgba, landmarks, method):
    import numpy as np
    h, w = rgba.shape[:2]
    if landmarks is None:
        alpha = rgba[..., 3]
        limit = min(128, int(alpha.max()))
        if limit == 0:
            raise ValueError('No visible pixels. Check the color key or lock stance with --grid-from')
        rows, cols = np.nonzero(alpha >= limit)
        top, ground = int(rows.min()), int(rows.max()) + 1
        feet = cols[rows >= ground - max(1, (ground - top) // 10)]
        center = int(feet.min() + feet.max() + 1) // 2
    else:
        top, center, ground = landmarks
        if not 0 <= top < ground <= h or not 0 <= center <= w:
            raise ValueError(f'Stance must be within the 1x canvas {w} x {h}')
    return dict(topY=top, groundY=ground, height=ground - top, origin=[center, ground], method=method)


def _ruler(master, stance, out):
    from PIL import Image, ImageDraw
    # The right-hand target is a clean transparent rectangle of the same size.
    # All guides remain outside both editable panels, even at full canvas height.
    w, h = master.size
    right = w + 15
    canvas = Image.new('RGBA', (2 * w + 20, h + 10))
    canvas.paste(master, (5, 5))
    draw = ImageDraw.Draw(canvas)
    ground, top = 5 + stance['groundY'], 5 + stance['topY']
    for y in range(ground, top, -4):
        tick = 4 if (ground - y) % 16 == 0 else 2
        draw.line((w + 10 - tick, y, w + 9 + tick, y), '#738b9d')
    for left in (5, right):
        for y, tint in ((top, '#1bb7d1'), (ground, '#f08430')):
            draw.line((left - 5, y, left - 1, y), tint)
            draw.line((left + w, y, left + w + 4, y), tint)
        pivot = left + stance['origin'][0]
        draw.line((pivot, h + 5, pivot, h + 9), '#f08430')
    canvas.save(out / 'ruler.png')
    return dict(reference=[5, 5, w, h], target=[right, 5, w, h])


def _locked(path, size):
    data = json.loads(path.read_text(encoding='utf-8'))
    try:
        if data['format'] != 'art-grid/v1' or not data['master'] or data['sourceSize'] != list(size):
            raise ValueError('Expected a resolved grid.json with identical source dimensions')
        grid = data['grid']
        if not isinstance(grid['offsets'], list):
            raise ValueError('Invalid grid offsets')
        replication = grid.get('replication', [1, 1])
        for key, length, count, step in zip('xy', size, data['size'], replication, strict=True):
            axis = grid[key]
            lines = axis['lines']
            if not (type(step) is int and 1 <= step <= axis['pitch'] <= length and 0 <= axis['phase'] <= axis['pitch']
                    and len(lines) == count + 1 and lines[0] == 0 and lines[-1] == length
                    and all(type(x) is int and x % step == 0 for x in lines)
                    and all(a < b for a, b in zip(lines, lines[1:]))):
                raise ValueError('Invalid grid boundaries')
        stance = data['stance']
        x, ground = stance['origin']
        landmarks = [stance['topY'], x, ground]
        if not all(type(n) is int for n in landmarks) or ground != stance['groundY']:
            raise ValueError('Invalid master stance')
        return grid, landmarks
    except (KeyError, IndexError, TypeError) as exc:
        raise ValueError('Invalid grid.json') from exc


def _run(args: argparse.Namespace) -> dict:
    import numpy as np
    from PIL import Image
    from art_grid_fit import detect, diagnostics, fixed_grid, sample

    if args.phase and not args.pitch:
        raise ValueError('--phase requires --pitch')
    if args.grid_from and args.stance:
        raise ValueError('--grid-from already locks the stance')
    if args.keep_enclosed and not args.key:
        raise ValueError('--keep-enclosed requires --key')
    out = args.out
    if out.exists():
        raise ValueError(f'Choose a new output directory: {out}')
    source = _load(args.source)
    rgba = np.array(source) if args.key else np.asarray(source)
    if args.key:
        _key(rgba, args.key, args.key_point, enclosed_magenta=not args.keep_enclosed)
    elif args.key_point:
        raise ValueError('--key-point requires --key')
    landmarks = args.stance
    if args.grid_from:
        grid, landmarks = _locked(args.grid_from, source.size)
        status = 'locked'
    elif args.pitch:
        grid = fixed_grid(source.size, args.pitch, args.phase or (0, 0))
        status = 'manual'
    else:
        status, grid = detect(rgba)

    report = dict(format='art-grid/v1', status=status, source=args.source.name, sourceSha256=_sha(args.source),
                  sourceSize=list(source.size), key=args.key, grid=grid, master=None, overlay='overlay.png')
    result = None
    if args.key_point:
        report['keyPoints'] = args.key_point
    if args.keep_enclosed:
        report['keepEnclosed'] = True
    if status != 'unresolved':
        result = sample(rgba, grid)
        stance = _stance(result, landmarks, 'locked' if args.grid_from else 'manual' if landmarks else 'alpha')
        master = result
        if args.palette:
            master = result.copy()
            _snap(master, args.palette)
        image = Image.fromarray(master)
        report.update(master='master.png', stance=stance, size=list(image.size), difference='difference.png',
                      palette=dict(source=args.palette.name if args.palette else None, colors=_colors(image)))
        if args.grid_from:
            report['lockedFromSha256'] = _sha(args.grid_from)
        if args.palette:
            report['palette']['sourceSha256'] = _sha(args.palette)
            report['sample'] = 'sample.png'
    else:
        report['reason'] = 'Insufficient evidence on one or both axes. Keep the original or specify a known --pitch.'
        report['next'] = 'For an illustrated reference, compare concept SOURCE --height H --palette ACTOR --out NEW. This creates new pixels, not a recovered grid.'

    out.mkdir(parents=True)
    report.update(diagnostics(rgba, grid, result, out))
    if result is not None:
        image.save(out / report['master'])
        report['masterSha256'] = _sha(out / report['master'])
        report['ruler'] = dict(image='ruler.png', **_ruler(image, stance, out))
        if args.palette:
            Image.fromarray(result).save(out / report['sample'])
    path = out / 'grid.json'
    path.write_text(json.dumps(report, ensure_ascii=False, allow_nan=False) + '\n', encoding='utf-8')
    summary = {k: v for k, v in report.items() if k not in ('grid', 'palette')}
    return dict(summary, report=str(path), pitch=[grid[k].get('pitch') for k in 'xy'],
                shiftedCells=len(grid['offsets']))
