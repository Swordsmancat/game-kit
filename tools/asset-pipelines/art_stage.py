"""Offline orthographic stage preflight. Views and HUD use output pixels, everything else world units."""
from __future__ import annotations

from itertools import product
import json
import math
from pathlib import Path

from art_stage_layout import inspect_layout, inspect_screen, placed, project


def register(commands):
    parser = commands.add_parser('stage', help='check parallax coverage, pixel scale and combat layout across cameras')
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument('--plan', type=Path, help='stage JSON; PNG paths are relative to this file')
    source.add_argument('--example', action='store_true', help='draw an editable layered pixel-art duel and check it')
    parser.add_argument('--out', type=Path, required=True, help='new output directory')
    parser.set_defaults(art_handler=_run)


def _numbers(values, name, length=None):
    if not isinstance(values, list) or not values or (length and len(values) != length) or any(
            type(n) not in (int, float) or not math.isfinite(n) for n in values):
        raise ValueError(f'{name}: expected {length or "one or more"} finite numbers')
    return values


def _rect(box, name):
    if min(_numbers(box, name, 4)[2:]) <= 0:
        raise ValueError(f'{name}: expected [x,y,width,height] with positive dimensions')


def _items(rows, name, required=False):
    if not isinstance(rows, list) or (required and not rows):
        raise ValueError(f'{name}: expected a {"nonempty " if required else ""}list')
    ids = set()
    for row in rows:
        key = row.get('id') if isinstance(row, dict) else None
        if not isinstance(key, str) or not key.strip() or key in ids:
            raise ValueError(f'{name}: expected unique nonempty string ids')
        ids.add(key)
        yield row


def _validate(plan, root):
    from art_cut_io import _png
    import numpy as np

    if not isinstance(plan, dict) or not isinstance(plan.get('camera'), dict):
        raise ValueError('Expected a stage with a camera object containing x, y, zoom sample lists')
    assets = {}

    def load(item):
        name = item.get('image')
        if not isinstance(name, str) or not name:
            raise ValueError(f'{item["id"]}: expected a PNG image path')
        if name not in assets:
            try:
                assets[name] = np.asarray(_png(root / name))
            except OSError as exc:
                raise ValueError(f'{name}: cannot load stage PNG: {exc}') from exc

    for key in ('x', 'y', 'zoom'):
        values = _numbers(plan['camera'].get(key), 'camera.' + key)
        if key == 'zoom' and min(values) <= 0:
            raise ValueError('camera.zoom must be positive')
    for view in _items(plan.get('views'), 'views', required=True):
        w, h = _numbers(view.get('size'), 'size', 2)
        if type(w) is not int or type(h) is not int or min(w, h) <= 0 or w * h > 33_554_432:
            raise ValueError('View size must be integer pixels, positive and at most 32 Mi pixels')
        if _numbers([view.setdefault('scale', 1)], 'scale')[0] <= 0:
            raise ValueError('scale must be positive')
        for hud in _items(view.setdefault('hud', []), 'hud'):
            _rect(hud.get('box'), 'hud.box')
            if 'image' in hud:
                load(hud)
    for layer in _items(plan.get('layers'), 'layers', required=True):
        _numbers(layer.get('origin'), 'origin', 2)
        _numbers(layer.setdefault('parallax', [1, 1]), 'parallax', 2)
        if _numbers([layer.setdefault('pixelSize', 1)], 'pixelSize')[0] <= 0:
            raise ValueError('pixelSize must be positive')
        for key, default in [('repeat', 'none'), ('cover', 'xy')]:
            if layer.setdefault(key, default) not in ('none', 'x', 'y', 'xy'):
                raise ValueError(f'{key}: expected none, x, y or xy')
        load(layer)
    if 'ground' in plan or plan.get('actors'):
        _rect(plan.get('ground'), 'ground')
    if not isinstance(plan.setdefault('forbidden', []), list):
        raise ValueError('forbidden must be a list of rectangles')
    for zone in plan['forbidden']:
        _rect(zone, 'forbidden')
    for actor in _items(plan.setdefault('actors', []), 'actors'):
        _numbers(actor.get('at'), 'at', 2)
        for key in ('box', 'footprint'):
            _rect(actor.get(key), key)
        if 'image' in actor:
            load(actor)
    return assets


def _seams(layer, pixels):
    """Strict opposing edge comparison in premultiplied RGBA; not a perceptual tiling score."""
    import numpy as np

    for axis in 'xy':
        if axis not in layer['repeat']:
            continue
        edges = pixels[:, [0, -1]].transpose(1, 0, 2) if axis == 'x' else pixels[[0, -1]]
        rgba = edges.astype(np.int32)
        rgba[:, :, :3] *= rgba[:, :, 3:]
        rgba[:, :, 3] *= 255
        delta = np.abs(rgba[0] - rgba[1]).max(axis=1)
        yield dict(layer=layer['id'], axis=axis, mismatches=int(np.count_nonzero(delta)),
                   samples=len(delta), maxDelta=float(delta.max()) / 255, worstAt=int(delta.argmax()))


def _blit(scene, pixels, box, repeat='none'):
    """Inverse sample only visible pixels. Modulo happens in source space, even for negative pans."""
    import numpy as np
    from PIL import Image

    indices, offset = [], []
    for i, axis in enumerate('xy'):
        start, span = box[i], box[i + 2]
        wrap = axis in repeat
        lo = 0 if wrap else max(0, math.ceil(start - .5))
        hi = scene.size[i] if wrap else min(scene.size[i], math.ceil(start + span - .5))
        if hi <= lo:
            return
        length = pixels.shape[1 - i]
        seq = np.floor((np.arange(lo, hi) + .5 - start) * (length / span)).astype(np.int64)
        if wrap:
            seq %= length
        else:
            seq.clip(0, length - 1, out=seq)
        indices.append(seq)
        offset.append(lo)
    scene.alpha_composite(Image.fromarray(pixels[np.ix_(indices[1], indices[0])]), dest=tuple(offset))


def _compose(plan, assets, size, projections):
    from PIL import Image

    scene = Image.new('RGBA', tuple(size))
    for layer, row in zip(plan['layers'], projections):
        _blit(scene, assets[layer['image']], row['tileBox'], layer['repeat'])
    return scene


def _probe(plan, assets, opaque, view, camera):
    size, scale = view['size'], camera['pixelsPerUnit']
    backed = False
    boxes, issues = inspect_screen(view, camera, plan['actors'])
    layers = []
    risk = max((b['lostFraction'] for b in boxes), default=0)

    def check_scale(role, key, sx, sy):
        if sx != sy or not float(sx).is_integer() or not float(sy).is_integer():
            issues.append(dict(code='pixel-scale', role=role, id=key, scale=[sx, sy]))

    check_scale('world', view['id'], scale, scale)
    for layer in plan['layers']:
        pixels = assets[layer['image']]
        step = scale * layer['pixelSize']
        x, y = (size[i] / 2 + (layer['origin'][i] - camera[axis] * layer['parallax'][i]) * scale
                for i, axis in enumerate('xy'))
        box = (x, y, pixels.shape[1] * step, pixels.shape[0] * step)
        check_scale('layer', layer['id'], step, step)
        pad = [0, 0, 0, 0]
        for i, axis in enumerate('xy'):
            if axis in layer['cover'] and axis not in layer['repeat']:
                for side, gap in ((i, box[i]), (i + 2, size[i] - box[i] - box[i + 2])):
                    pad[side] = max(0, math.ceil(gap / step - 1e-9))
                    risk = max(risk, min(1, gap / size[i]))
        if any(pad):
            issues.append(dict(code='layer-gap', layer=layer['id'], padSourceLTRB=pad))
        layers.append(dict(id=layer['id'], tileBox=box, padSourceLTRB=pad))
        if not backed and layer['image'] in opaque:
            backed = all(axis in layer['repeat'] or (box[i] <= 0 and box[i] + box[i + 2] >= size[i])
                         for i, axis in enumerate('xy'))

    # An opaque full-screen layer guarantees coverage. Only rasterize uncertain
    # samples, before actors or HUD could hide a hole, and the selected previews.
    scene, exposed = None, 0
    if not backed:
        scene = _compose(plan, assets, size, layers)
        histogram = scene.getchannel('A').histogram()
        count = size[0] * size[1]
        exposed = count - histogram[255]
        if exposed:
            issues.append(dict(code='exposed', pixels=exposed, fullyClear=histogram[0]))
            risk = max(risk, exposed / count)
    for role, items in [('actor', plan['actors']), ('hud', view['hud'])]:
        for item in items:
            if 'image' in item:
                pixels = assets[item['image']]
                w, h = item['box'][2:]
                factor = scale if role == 'actor' else 1
                check_scale(role, item['id'], w * factor / pixels.shape[1], h * factor / pixels.shape[0])
    return scene, dict(camera=camera, layers=layers, actors=boxes, exposedPixels=exposed,
                       issues=issues, worstFraction=risk)


def _preview(out, index, plan, assets, view, scene, shot):
    from PIL import ImageDraw

    camera = shot['camera']
    if scene is None:
        scene = _compose(plan, assets, camera['size'], shot['layers'])
    mask = scene.getchannel('A').point(lambda a: 255 if a < 255 else 0) if shot['exposedPixels'] else None

    def outline(box, color):
        x, y, w, h = box
        draw.rectangle((math.floor(x), math.floor(y), math.ceil(x + w) - 1, math.ceil(y + h) - 1), outline=color)

    draw = ImageDraw.Draw(scene)
    for actor, row in zip(plan['actors'], shot['actors']):
        if 'image' in actor:
            _blit(scene, assets[actor['image']], row['box'])
        else:
            outline(row['box'], '#5cf5fe')
    for item in view['hud']:
        if 'image' in item:
            _blit(scene, assets[item['image']], item['box'])
        else:
            outline(item['box'], '#ffdc63')
    preview, check = f'view-{index}.png', f'view-{index}-check.png'
    scene.save(out / preview)
    if mask is not None:
        scene.paste('#fa1da4', mask=mask)
    if 'ground' in plan:
        outline(project(plan['ground'], camera), '#72ff72')
    for zone in plan['forbidden']:
        outline(project(zone, camera), '#ff5038')
    for actor, row in zip(plan['actors'], shot['actors']):
        outline(row['box'], '#5cf5fe')
        outline(project(placed(actor, 'footprint'), camera), '#ffffff')
    for item in view['hud']:
        outline(item['box'], '#ffdc63')
    for row in shot['actors']:
        for rect in row['hudIntersections'].values():
            outline(rect, '#ff5038')
    shot.update(preview=preview, check=check)
    scene.save(out / check)


def _run(args):
    from art_cut_io import _write, new_target

    out = args.out
    new_target(out)
    if args.example:
        from art_stage_example import draw_example
        out.mkdir(parents=True)
        path = out / 'plan.json'
        plan = draw_example(out)
        _write(path, plan)
    else:
        path = args.plan
        try:
            plan = json.loads(path.read_text(encoding='utf-8-sig'))
        except OSError as exc:
            raise ValueError(f'Cannot read stage plan: {exc}') from exc
    assets = _validate(plan, path.parent)
    if not args.example:
        out.mkdir(parents=True)
    seams = [row for layer in plan['layers'] for row in _seams(layer, assets[layer['image']])]
    opaque = {name for name in {layer['image'] for layer in plan['layers']} if assets[name][:, :, 3].min() == 255}
    cameras, shots, worst_by_view = [], [], {}
    samples = plan['camera']
    for index, view in enumerate(plan['views']):
        best = None
        for x, y, zoom in product(samples['x'], samples['y'], samples['zoom']):
            camera = dict(view=view['id'], size=view['size'], x=x, y=y, zoom=zoom, pixelsPerUnit=zoom * view['scale'])
            cameras.append((view, camera))
            scene, shot = _probe(plan, assets, opaque, view, camera)
            shots.append(shot)
            score = (shot['worstFraction'], len(shot['issues']))
            if best is None or score > best:
                best, frame, worst = score, scene, shot
        _preview(out, index, plan, assets, view, frame, worst)
        worst_by_view[view['id']] = worst
    layout = inspect_layout(plan, cameras, shots)
    worst = max(worst_by_view.values(), key=lambda row: (row['worstFraction'], len(row['issues'])))
    ok = not (layout['issues'] or any(s['issues'] for s in shots) or any(s['mismatches'] for s in seams))
    pads = {layer['id']: [max(s['layers'][i]['padSourceLTRB'][j] for s in shots) for j in range(4)]
            for i, layer in enumerate(plan['layers'])}
    report = dict(kind='offline', reviewOnly=True, ok=ok, worst=worst['camera'], worstByView={key: s['camera'] for key, s in worst_by_view.items()},
                  padSourceLTRB=pads, seams=seams, layout=layout, shots=shots,
                  scope='Sampled 2D cameras only. Edge mismatches need visual review. Actor and HUD boxes include transparent pixels.',
                  advice='Extend layer art by source pixels L,T,R,B. suggestedAt is an independent integer anchor per actor; null means no fit with others fixed. No rules or inputs changed.')
    _write(out / 'report.json', report)
    return dict(kind='offline', reviewOnly=True, out=str(out), plan=str(path), report=str(out / 'report.json'), ok=ok, cameras=len(shots),
                worst=worst['camera'], preview=str(out / worst['preview']), check=str(out / worst['check']))
