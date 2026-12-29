"""Frame-major columns, view-major rows, a common ground pivot for all parts."""
from __future__ import annotations

import json
from math import ceil, cos, pi, hypot
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from art_turn_render import Surface, camera, pose, _vector


def _rgb(value):
    if not isinstance(value, str) or len(value) != 6:
        raise ValueError('Colours must be six hexadecimal digits')
    return list(bytes.fromhex(value))


def _prepare(model, args):
    width, height = model['cell']
    pivot = model['pivot']
    if not all(isinstance(x, int) and 4 <= x <= 1024 for x in (width, height)):
        raise ValueError('Expected cell width and height in [4,1024]')
    if len(pivot) != 2 or not (0 <= pivot[0] <= width and 0 <= pivot[1] <= height):
        raise ValueError('Expected a pivot inside cell')
    fps = model['fps'] if args.fps is None else args.fps
    if not isinstance(fps, int) or not 1 <= fps <= 60:
        raise ValueError('Expected 1–60 fps')
    materials, parts, frames = model['materials'], model['parts'], model['frames']
    if not isinstance(materials, dict) or not 1 <= len(materials) <= 255:
        raise ValueError('Expected 1–255 materials')
    if not isinstance(parts, dict) or not 1 <= len(parts) <= 255 or parts.keys() & {'rest', 'whole'}:
        raise ValueError('Expected 1–255 named parts, excluding reserved names rest and whole')
    if not isinstance(frames, list) or not frames:
        raise ValueError('Expected an array of poses')
    detach = args.detach if args.detach is not None else model.get('detach', [])
    if not isinstance(detach, list) or len(set(detach)) != len(detach) or set(detach) - parts.keys():
        raise ValueError(f'Expected unique detach names from {list(parts)}')
    for name, offset in model.get('scatter', {}).items():
        if name not in parts or np.max(abs(_vector(offset))) > max(width, height):
            raise ValueError('Scatter expects part names and 3D offsets within one cell')
    groups = ['rest'] if len(detach) < len(parts) else []
    groups.extend(detach)
    if width*height*args.views*len(frames)*(1+len(groups)) > 24_000_000:
        raise ValueError('Large export, reduce views, poses, cell or detached parts')
    names = [None, *materials]
    ramps = np.zeros((len(names), 5, 3), dtype=np.uint8)
    for i, ramp in enumerate(materials.values(), 1):
        if len(ramp) != 5:
            raise ValueError('Expected five colour steps per material')
        ramps[i] = [_rgb(c) for c in ramp]
    glow = np.zeros((len(names), 3), dtype=np.uint8)
    for name in model.get('emissive', []):
        i = names.index(name)
        glow[i] = ramps[i, 2]
    poses = []
    for frame in frames:
        points = {key: _vector(v) for key, v in frame['points'].items()}
        if set(frame.get('support', [])) - points.keys():
            raise ValueError('Unknown supporting joint')
        poses.append((points, pose(parts, points, names)))
    return fps, groups, poses, (ramps, glow, _rgb(model['ink']))


def _animate(path, images, fps, scale):
    while scale > 1 and scale*scale*images[0].width*images[0].height*len(images) > 16_000_000:
        scale -= 1
    def enlarge(image):
        if scale == 1:
            return image
        return image.resize((image.width*scale, image.height*scale), Image.Resampling.NEAREST)
    durations = [round((i+1)*1000/fps) - round(i*1000/fps) for i in range(len(images))]
    enlarge(images[0]).save(path, format='PNG', save_all=True,
                            append_images=[enlarge(im) for im in images[1:]], duration=durations,
                            loop=0, optimize=False, compress_level=4)


def _board(size):
    return Image.new('RGB', size, '#7ca0a2')


def _previews(out, atlas, sheets):
    width, height = atlas['cell']
    views, poses = len(atlas['angles']), len(atlas['frames'][0])
    lit = sheets['whole']['_lit']
    def tile(im, row, col=0):
        return im.crop((col*width, row*height, (col+1)*width, (row+1)*height))

    # Crop the review only once across every pose and view. Exported
    # layers and attachments always use the full, unchanged cell.
    bounds = [tile(lit, row, col).getbbox() for row in range(views) for col in range(poses)]
    px, py = atlas['pivot']
    pad = 8
    left, top = min(a for a, _, _, _ in bounds)-pad, min(b for _, b, _, _ in bounds)-pad
    right, bottom = max(c for _, _, c, _ in bounds)+pad, max(d for _, _, _, d in bounds)+pad
    cw, ch = right-left, bottom-top
    turn = []
    for row in range(views):
        panel = _board((cw*3, ch))
        for col, src in enumerate((sheets['whole'][''], sheets['whole']['_n'], lit)):
            image = tile(src, row).crop((left, top, right, bottom))
            panel.paste(image, (cw*col, 0), image)
        turn.append(panel)
    scale = min(4, max(1, 512//max(cw, ch)))
    _animate(out/'turn.apng', turn, max(3, views/2), scale)
    del turn
    cols = min(views, 8)
    rows = ceil(views/cols)
    action = []
    for col in range(poses):
        panel = _board((cols*cw, rows*ch))
        for row in range(views):
            sprite = tile(lit, row, col).crop((left, top, right, bottom))
            x, y = row%cols*cw, row//cols*ch
            sx, sy = x+px-left, y+py-top
            if left <= px < right and top <= py < bottom:
                ImageDraw.Draw(panel).ellipse((sx-cw//5, sy-ch//20, sx+cw//5, sy+ch//20), '#567480')
            panel.paste(sprite, (x, y), sprite)
        action.append(panel)
    action[0].save(out/'views.png')
    previews = ['views.png', 'turn.apng']
    if poses > 1:
        _animate(out/'action.apng', action, atlas['fps'], min(3, scale))
        previews.append('action.apng')
    del action
    parts = list(atlas['pieces'].values())
    if len(parts) > 1:
        # Pull complete (including previously hidden) parts away from their
        # projected centre, then snap back to exact z-buffered assembly.
        row = round(views/8)
        assembly = tile(lit, row)
        pieces = [(key, tile(sheets[key]['_lit'], row)) for key in parts]
        x0, y0, x1, y1 = assembly.getbbox()
        view = camera(atlas['angles'][row], atlas['elevation'])
        moves = []
        xa, ya, xb, yb = x0, y0, x1, y1
        for name, image in pieces:
            box = image.getbbox()
            if not box:
                continue
            a, b, c, d = box
            dx, dy = (a+c-x0-x1)/2, (b+d-y0-y1)/2
            if name in atlas['scatter']:
                dx, dy = view[:2] @ atlas['scatter'][name] * (1, -1)
            elif name == 'rest':
                dx = dy = 0
            else:
                distance = .65*min(cw, ch)/max(1, hypot(dx, dy))
                dx, dy = dx*distance, dy*distance
            dx, dy = round(dx), round(dy)
            xa, ya = min(xa, a+dx), min(ya, b+dy)
            xb, yb = max(xb, c+dx), max(yb, d+dy)
            moves.append((image, dx, dy))
        explosion = []
        for i in range(24):
            k = (1-cos(pi*min(1, max(0, (min(i, 24-i)-2)/8))))/2
            board = _board((xb-xa+pad*2, yb-ya+pad*2))
            if k == 0:
                board.paste(assembly, (pad-xa, pad-ya), assembly)
            else:
                for image, dx, dy in moves:
                    board.paste(image, (pad-xa+round(k*dx), pad-ya+round(k*dy)), image)
            explosion.append(board)
        _animate(out/'break.apng', explosion, 12, scale)
        previews.append('break.apng')
    return previews


def export(model, args):
    try:
        fps, groups, poses, style = _prepare(model, args)
    except (KeyError, TypeError, AttributeError, IndexError, OverflowError, ValueError) as exc:
        raise ValueError(f'Invalid turn model: {exc}') from exc
    width, height = model['cell']
    pivot = model['pivot']
    size = width*len(poses), height*args.views
    sheets = {}
    owners = Image.new('L', size)
    angles = [i*360/args.views for i in range(args.views)]
    pieces = {i+1: name for i, name in enumerate(groups)}
    sheet_paths = {'whole': 'sprite', **{name: f'pieces/{i:03}' for i, name in pieces.items()}}
    atlas = dict(cell=model['cell'], pivot=pivot, fps=fps, angles=angles, elevation=args.elevation,
                 anglesFrom='S towards E', normalAxes=['right', 'up', 'camera'],
                 pieces=pieces, sheets=sheet_paths, owners='owners.png', frames=[])
    atlas['scatter'] = model.get('scatter', {})
    if 'stride' in model:
        atlas['stride'] = model['stride']
    for row, angle in enumerate(angles):
        view = camera(angle, args.elevation)
        atlas['frames'].append([])
        for col, (points, geometry) in enumerate(poses):
            xy = col*width, row*height
            def store(key, surface):
                for suffix, data in surface.layers(*style).items():
                    layers = sheets.setdefault(key, {})
                    if suffix not in layers:
                        layers[suffix] = Image.new('RGBA', size)
                    layers[suffix].paste(Image.fromarray(data), xy)
            whole = Surface(width, height)
            for index, name in pieces.items():
                part = Surface(width, height)
                for priority, (key, solids) in enumerate(geometry.items(), 1):
                    if (key if key in groups else 'rest') == name:
                        for solid in solids:
                            part.draw(solid, view, pivot, priority)
                whole.merge(part, index)
                if len(groups) > 1:
                    store(name, part)
            if not whole.material.any():
                raise ValueError(f'Empty frame at {angle} degrees, pose {col}')
            store('whole', whole)
            owners.paste(Image.fromarray(whole.owner), xy)
            anchors = {k: np.round(pivot + (view[:2] @ v) * (1, -1), 4).tolist() for k, v in points.items()}
            metadata = {k: v for k, v in model['frames'][col].items() if k in ('support', 'travel')}
            atlas['frames'][-1].append(dict(xy=xy, points=anchors, **metadata))
    if len(groups) == 1:
        sheet_paths[groups[0]] = 'sprite'
    atlas['layers'] = list(sheets['whole'])
    out = Path(args.out)
    out.mkdir(parents=True)
    if len(groups) > 1:
        (out/'pieces').mkdir()
    for key, layers in sheets.items():
        for suffix, sheet in layers.items():
            sheet.save(out/f'{sheet_paths[key]}{suffix}.png')
    owners.save(out/'owners.png')
    atlas['previews'] = _previews(out, atlas, sheets)
    for name, data in [('model', model), ('turn', atlas)]:
        (out/f'{name}.json').write_text(json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False)+'\n', encoding='utf-8')
    return dict(out=str(out), manifest=str(out/'turn.json'), views=args.views, poses=len(poses),
                pieces=groups, previews=[str(out/name) for name in atlas['previews']])
