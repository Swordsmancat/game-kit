"""Corner Wang tiles. Only the four vertex labels determine the terrain contour."""
from __future__ import annotations

import argparse
from itertools import product
import json
import math
from pathlib import Path
import random
import re


def register(commands):
    p = commands.add_parser('tiles', help='build corner terrain tiles or check a painted atlas offline',
        epilog='Each character in corners names one material at a vertex. The output has one fewer row and '
               'column. Edit plan.json to change the layout, seed, variants, tileSize and material ramps. '
               'Keep the atlas layout when painting; only change opaque interiors away from banks and edges.')
    source = p.add_mutually_exclusive_group(required=True)
    source.add_argument('--example', action='store_true', help='export a river bend, meadow and paved crossings')
    source.add_argument('--plan', type=Path, help='JSON vertex grid and materials, as in the exported plan.json')
    p.add_argument('--atlas', type=Path, help='check and use this edited PNG instead of generating the tiles')
    p.add_argument('--out', type=Path, required=True, help='new output directory')
    p.set_defaults(art_handler=_run)


def _example():
    return dict(tileSize=24, variants=4, seed=852, coverage='all', lumaThreshold=28,
                materials={
                    'g': dict(name='Meadow', texture='grass', rim=['#865534', '#d5b859'],
                              colors=['#39683e', '#5e9447', '#79ac4b', '#accd55', '#ffdf85']),
                    'w': dict(name='River', texture='water', rim=['#1d4b61', '#59b7af'],
                              colors=['#205872', '#237791', '#2b90a2', '#51b9b5', '#ade2ce']),
                    's': dict(name='Stone', texture='stone', rim=['#614a42', '#af8860'],
                              colors=['#856952', '#ab8e6b', '#cfb38a', '#e8cc99', '#f9e1ac']),
                }, corners=[
                    'ggggggggwwwwggggggsgg',
                    'gggggggggwwwwgggggsgg',
                    'ggggggggggwwwwggggsgg',
                    'gggggggggggwwwwggssgg',
                    'gggsssggggggwwwgssggg',
                    'ggssgssgggggwwwssgggg',
                    'sssgggssssssssssggggg',
                    'gggggggggsgwwwggggggg',
                    'gggggggggsgwwwggggggg',
                    'ggggggggsswwwwggggggg',
                    'gggggggsswwwwggggwwgg',
                    'ggggggsswwwwgggggwwgg',
                    'ggggggsgwwwgggggggggg',
                ])


def _validate(plan):
    if not isinstance(plan, dict):
        raise ValueError('Expected a tiles plan object')
    for key, default, low, high in [('tileSize', 24, 12, 128), ('variants', 3, 1, 16),
                                    ('lumaThreshold', 28, 1, 255)]:
        value = plan.setdefault(key, default)
        if type(value) is not int or not low <= value <= high:
            raise ValueError(f'{key} must be an integer from {low} to {high}')
    if type(plan.setdefault('seed', 0)) is not int:
        raise ValueError('seed must be an integer')
    if plan.setdefault('coverage', 'all') not in ('all', 'used'):
        raise ValueError('coverage must be all or used')
    if 'atlas' in plan and not (isinstance(plan['atlas'], str) and plan['atlas'].strip()):
        raise ValueError('atlas must be a PNG path')
    materials = plan.get('materials')
    if not isinstance(materials, dict) or not materials:
        raise ValueError('Expected materials keyed by one character each')
    for key, mat in materials.items():
        if len(key) != 1 or key.isspace() or not isinstance(mat, dict):
            raise ValueError(f'Invalid material {key!r}: use a single non-blank character and an object')
        if mat.get('texture') not in ('grass', 'water', 'stone', 'grain'):
            raise ValueError(f'{key}: choose texture grass, water, stone or grain')
        for field, count in [('colors', 5), ('rim', 2)]:
            palette = mat.get(field)
            if not isinstance(palette, list) or len(palette) != count or any(
                    not isinstance(c, str) or not re.fullmatch('#[0-9a-fA-F]{6}', c) for c in palette):
                raise ValueError(f'{key}.{field} must contain {count} #RRGGBB values')
    grid = plan.get('corners')
    if not isinstance(grid, list) or len(grid) < 2 or not isinstance(grid[0], str) or len(grid[0]) < 2:
        raise ValueError('corners must be at least two strings of at least two vertices')
    for y, row in enumerate(grid):
        if not isinstance(row, str) or len(row) != len(grid[0]) or set(row) - materials.keys():
            raise ValueError(f'corners[{y}] must have {len(grid[0])} known material keys')
    if (len(grid) - 1) * (len(grid[0]) - 1) * plan['tileSize'] ** 2 > 16_777_216:
        raise ValueError('Scene exceeds 16 megapixels; split the vertex grid along shared vertices')


def _edges(key):
    nw, ne, se, sw = key
    return dict(n=nw + ne, e=ne + se, s=sw + se, w=nw + sw)


def _layout(plan):
    grid, variants, size = plan['corners'], plan['variants'], plan['tileSize']
    cells = [[top[x:x+2] + bottom[x:x+2][::-1] for x in range(len(top) - 1)]
             for top, bottom in zip(grid, grid[1:])]
    if plan['coverage'] == 'all':
        count = len(plan['materials']) ** 4
        keys = (''.join(c) for c in product(sorted(plan['materials']), repeat=4))
    else:
        keys = sorted({key for row in cells for key in row})
        count = len(keys)
    if count * variants > 4096 or count * variants * size ** 2 > 16_777_216:
        raise ValueError('Atlas exceeds 4096 tiles or 16 megapixels; reduce variants, tileSize or use coverage: used')
    columns = math.ceil(math.sqrt(count / variants)) * variants
    rows = math.ceil(count * variants / columns)
    tiles, first = [], {}
    for key in keys:
        first[key] = len(tiles)
        edges = _edges(key)
        for variant in range(variants):
            i = len(tiles)
            tiles.append(dict(id=i, corners=key, edges=edges, variant=variant,
                              rect=[i % columns * size, i // columns * size, size, size]))
    rng = random.Random(plan['seed'])
    return dict(atlas='atlas.png', atlasSize=[columns * size, rows * size], tileSize=size,
                cornerOrder=['nw', 'ne', 'se', 'sw'], edgeOrder='n/s left to right, e/w top to bottom',
                materials=plan['materials'], tiles=tiles,
                map=[[first[key] + rng.randrange(variants) for key in row] for row in cells])


def _borders(pixels):
    return dict(n=pixels[0], e=pixels[:, -1], s=pixels[-1], w=pixels[:, 0])


def _luma(rgb):
    # Integer Rec.709 approximation; do not multiply in uint8.
    import numpy as np
    return (rgb[..., :3] @ np.array([54, 183, 19], np.int32) + 128) >> 8


def _inspect(tile, pixels, expected, bank, profiles, threshold):
    import numpy as np

    # One canonical strip per axis and ordered pair covers even variants not in the scene.
    edge = np.zeros(bank.shape, bool)
    edge_masks = _borders(edge)
    sides = []
    for side, actual in _borders(pixels).items():
        profile = ('horizontal' if side in 'ns' else 'vertical', tile['edges'][side])
        if profile not in profiles:
            profiles[profile] = _borders(expected)[side].copy()
        diff = (actual[:, :3] != profiles[profile]).any(axis=1) | (actual[:, 3] != 255)
        if diff.any():
            sides.append(side)
            edge_masks[side] |= diff
    if not sides and np.array_equal(pixels[..., :3], expected) and (pixels[..., 3] == 255).all():
        return None, None
    missing = pixels[..., 3] != 255
    broken = bank & (missing | (pixels[..., :3] != expected).any(axis=-1))
    codes = []
    if sides:
        codes.append('edgeMismatch')
        if any(line.any() for line in _borders(missing).values()):
            codes.append('missingEdge')
        if edge[[0, 0, -1, -1], [0, -1, 0, -1]].any():
            codes.append('cornerMismatch')
    if missing[1:-1, 1:-1].any():
        codes.append('hole')
    if broken.any():
        codes.append('bankMismatch')
    delta = _luma(pixels) - _luma(expected)
    delta[missing] = 0
    # Detect a recoloured interior even when the artist preserved every border pixel.
    inner = delta[1:-1, 1:-1]
    jump = max(abs(float(inner.mean())), *(abs(float(line.mean())) for line in _borders(inner).values()),
               *(int(abs(line).max()) for line in _borders(delta).values()))
    if jump >= threshold:
        codes.append('brightnessJump')
    if codes:
        issue = dict(tile=tile['id'], codes=codes, sides=sides, edgePixels=int(edge.sum()),
                     bankPixels=int(broken.sum()), transparentPixels=int(missing.sum()),
                     maxLumaShift=round(jump, 2))
        return issue, edge | missing | broken | (abs(delta) >= threshold)
    return None, None


def _scene(topology, atlas, threshold):
    import numpy as np
    grid, size = topology['map'], topology['tileSize']
    scene = np.empty((len(grid) * size, len(grid[0]) * size, 4), np.uint8)
    seams, checks, worst = [], 0, 0
    for row, ids in enumerate(grid):
        for col, i in enumerate(ids):
            x, y, _, _ = topology['tiles'][i]['rect']
            left, top = col * size, row * size
            cell = scene[top:top + size, left:left + size]
            cell[:] = atlas[y:y+size, x:x+size]
            for side, offset in [('w', col), ('n', row)]:
                if not offset:
                    continue
                checks += 1
                if side == 'w':
                    neighbor, a, b = ids[col-1], scene[top:top+size, left-1], cell[:, 0]
                else:
                    neighbor, a, b = grid[row-1][col], scene[top-1, left:left+size], cell[0]
                mismatch = (a != b).any(axis=-1) | (a[:, 3] != 255)
                if mismatch.any():
                    jump = int(abs(_luma(a) - _luma(b)).max())
                    worst = max(worst, jump)
                    seams.append(dict(cell=[col, row], side=side, tile=i, neighbor=neighbor,
                                      offsets=np.flatnonzero(mismatch).tolist(), maxLumaDelta=jump,
                                      brightnessJump=jump >= threshold))
    return scene, dict(checked=checks, maxLumaDelta=worst, mismatches=seams)


def _run(args: argparse.Namespace) -> dict:
    from art_cut_io import new_target, _png, _write
    from art_tiles_paint import Painter, review
    import numpy as np
    from PIL import Image

    out = args.out
    new_target(out)
    plan = _example() if args.example else json.loads(args.plan.read_text(encoding='utf-8-sig'))
    _validate(plan)
    topology = _layout(plan)
    width, height = topology['atlasSize']
    source = args.atlas
    if not source and 'atlas' in plan:
        source = args.plan.parent / plan['atlas']
    if source:
        atlas = np.asarray(_png(source, (width, height)))
        plan['atlas'] = 'atlas.png'
    else:
        atlas = np.zeros((height, width, 4), np.uint8)
    painter = Painter(plan)
    profiles, issues, marks = {}, [], {}
    size, threshold = plan['tileSize'], plan['lumaThreshold']
    for tile in topology['tiles']:
        x, y, _, _ = tile['rect']
        pixels = atlas[y:y+size, x:x+size]
        expected, bank = painter.paint(tile['corners'], tile['variant'])
        if not source:
            pixels[..., :3] = expected
            pixels[..., 3] = 255
        issue, mask = _inspect(tile, pixels, expected, bank, profiles, threshold)
        if issue:
            issues.append(issue)
            marks[tile['id']] = mask
    scene, seams = _scene(topology, atlas, threshold)
    report = dict(ok=not issues and not seams['mismatches'], editedAtlas=bool(source),
                  tileCount=len(topology['tiles']), edgeProfiles=len(profiles), variants=plan['variants'],
                  lumaThreshold=threshold, tiles=issues, seams=seams)
    out.mkdir(parents=True)
    _write(out / 'plan.json', plan)
    _write(out / 'topology.json', topology)
    _write(out / 'report.json', report)
    Image.fromarray(atlas).save(out / 'atlas.png')
    Image.fromarray(scene).save(out / 'scene.png')
    review(topology, atlas, marks).save(out / 'review.png')
    return dict(out=str(out), report=str(out / 'report.json'), scene=str(out / 'scene.png'), ok=report['ok'],
                tiles=report['tileCount'], suspectTiles=len(issues), badSeams=len(seams['mismatches']))
