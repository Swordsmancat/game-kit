"""Model handoff, local corrections, and native-grid review sheets for gk:art pose."""
from __future__ import annotations

from hashlib import sha256
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageColor, ImageDraw

from art_compare import _input
from art_cut_io import save_apng


_NEAREST = Image.Resampling.NEAREST
_ZOOM = 8


def _write(path, data):
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False, allow_nan=False) + '\n', encoding='utf-8')


def _read(path: Path, size) -> Image.Image:
    with Image.open(path, formats=['PNG']) as im:
        scale = im.width // size[0]
        if (im.n_frames != 1 or not scale or im.size != (scale*size[0], scale*size[1])
                or ('A' not in im.getbands() and 'transparency' not in im.info)):
            raise ValueError(f'{path} must be one transparent PNG at {size} or an integer multiple')
        rgba = im.convert('RGBA')
        if scale > 1:
            rgba = rgba.resize(size, _NEAREST)
        return rgba


def _restore(image, signals, index):
    """Use exact reserved paint. Never silently consume a nearby genuine accent."""
    if not signals:
        return image, {}
    pixels = np.array(image)
    rgb = pixels[:, :, :3]
    visible = pixels[:, :, 3] > 0
    counts = {}
    for name, signal in signals.items():
        marker = ImageColor.getrgb(signal['color'])
        mask = visible & np.all(rgb == marker, axis=2)
        counts[name] = int(mask.sum())
        rgb[mask] = ImageColor.getrgb(signal['restore'])
    for name, signal in signals.items():
        marker = np.array(ImageColor.getrgb(signal['color']), dtype=np.int16)
        residue = visible & np.all(np.abs(rgb - marker) <= 8, axis=2)
        if residue.any():
            raise ValueError(f'Frame {index}: {residue.sum()} pixels near reserved color of {name}. '
                             'Clean the returned paint or change the signal palette.')
    return Image.fromarray(pixels), counts


def _guide(size, points, signals, bones):
    im = Image.new('RGBA', size)
    draw = ImageDraw.Draw(im)
    for joints in bones:
        draw.line([tuple(points[k]) for k in joints], '#948bbb', 3)
    for signal in signals.values():
        path = [tuple(points[k]) for k in signal['path']]
        width, color = signal['width'], signal['color']
        draw.line(path, color, width, joint='curve')
        for x, y in path:
            x0, y0 = x-width//2, y-width//2
            draw.ellipse((x0, y0, x0+width-1, y0+width-1), fill=color)
    draw.line([tuple(points[k]) for k in ('grip', 'tip')], '#faf2dc')
    for name, (x, y) in points.items():
        draw.point((x, y), fill='#ffa634' if name == 'tip' else '#ffffff')
    return im


def _regions(image, frame, hands, signals, weapon_width):
    # A marked glove may occupy just a few pixels of a large context crop.
    for n, (joint, radius) in enumerate(hands.items()):
        x, y = frame['points'][joint]
        r = radius + 5
        box = (max(0, x-r), max(0, y-r), min(image.width, x+r+1), min(image.height, y+r+1))
        left, top = box[:2]
        source = image.crop(box)
        mask = Image.new('L', source.size)
        ImageDraw.Draw(mask).ellipse((x-left-radius, y-top-radius, x-left+radius, y-top+radius), fill=255)
        colors = [ImageColor.getrgb(s['color']) for s in signals.values() if s['path'] == [joint]]
        if colors:
            rgb = np.asarray(source)
            marked = np.zeros(mask.size[::-1], dtype=bool)
            for color in colors:
                marked |= np.all(rgb[:, :, :3] == color, axis=2)
            mask = Image.fromarray(np.where(marked & (rgb[:, :, 3] > 0), np.asarray(mask), 0).astype('uint8'))
        yield f'hand{n}', joint, source, box, mask, _ZOOM
    if weapon_width:
        # Support corrections along the requested axis without repainting the grip.
        mask = Image.new('L', image.size)
        draw = ImageDraw.Draw(mask)
        grip, tip = (tuple(frame['points'][k]) for k in ('grip', 'tip'))
        draw.line((grip, tip), 255, width=weapon_width)
        draw.circle(tip, radius=weapon_width//2, fill=255)
        for joint, radius in {'grip': 5, **hands}.items():
            draw.circle(tuple(frame['points'][joint]), radius=radius, fill=0)
        box = mask.getbbox()
        if box:
            yield 'weapon', 'tip', image.crop(box), box, mask.crop(box), 1


def _retake(image, frame, hands, signals, weapon_width, returns, out):
    def regions(base):
        for target, joint, source, box, mask, zoom in _regions(base, frame, hands, signals, weapon_width):
            name = f'{frame["index"]:03}-{target}'
            folder = 'weapon' if target == 'weapon' else 'hands'
            # Bind the returned drawing to the exact crop, selection and placement.
            digest = sha256(source.tobytes())
            digest.update(mask.tobytes())
            digest.update(str(box).encode())
            filename = f'{name}-{digest.hexdigest()[:12]}.png' if mask.getbbox() else None
            info = dict(joint=joint, box=box, input=f'{folder}/{name}.png',
                        mask=f'{folder}/{name}-mask.png', returnFile=filename)
            yield source, mask, zoom, info

    # Make every selection on the unmodified drawing, including adjacent hands.
    applied = {}
    if returns:
        assigned = None
        for source, mask, _, info in regions(image):
            patch = returns.pop(info['returnFile'], None)
            if not patch:
                continue
            if assigned is None:
                assigned = Image.new('1', image.size)
                image = image.copy()
            box = info['box']
            if np.any(np.asarray(assigned.crop(box)) & (np.asarray(mask) > 0)):
                raise ValueError(f'{patch.name} overlaps another local edit. Narrow the masks first.')
            assigned.paste(1, box, mask)
            image.paste(_read(patch, source.size), box, mask)
            applied[info['input']] = patch.name
    crops = []
    for source, mask, zoom, info in regions(image):
        size = tuple(v*zoom for v in mask.size)
        (mask.resize(size, _NEAREST) if zoom > 1 else mask).save(out / info['mask'])
        (source.resize(size, _NEAREST) if zoom > 1 else source).save(out / info['input'])
        info['applied'] = applied.get(info['input'])
        crops.append(info)
    return image, crops


def _sheet(images, frames, zoom):
    w = max(im.width for im in images)*zoom
    h = max(im.height for im in images)*zoom
    cols = min(len(images), math.ceil(math.sqrt(len(images)*h/w)))
    cw, ch = max(135, w+8), h+28
    board = Image.new('RGB', (cols*cw, math.ceil(len(images)/cols)*ch), '#111323')
    draw = ImageDraw.Draw(board)
    for i, (im, frame) in enumerate(zip(images, frames)):
        x, y = i % cols*cw, i // cols*ch
        draw.rectangle((x+2, y+2, x+cw-3, y+h+6), '#535370')
        layer = im.resize((im.width*zoom, im.height*zoom), _NEAREST) if zoom != 1 else im
        board.paste(layer, (x+(cw-layer.width)//2, y+4+(h-layer.height)//2), layer)
        mark = 'K' if frame['key'] else '+'
        draw.text((x+6, y+h+9), f"{frame['index']:02}  {mark}    {frame['durationMs']} ms   {frame.get('event', '')}",
                  fill='#ffcf7b' if frame['key'] else '#a3bac9')
    return board


def _trajectory(out, size, frames, images):
    zoom = max(1, min(6, 1024//max(size)))
    path = Image.new('RGB', tuple(n*zoom for n in size), '#24263e')
    draw = ImageDraw.Draw(path)
    for frame, image in zip(frames, images):
        if image is not None and (frame.get('event') or frame['index'] == 0):
            ghost = image.resize(path.size, _NEAREST)
            path.paste(ghost, mask=ghost.getchannel('A').point(lambda a: a//3))
    for key, color in [('grip', '#61e6d1'), ('tip', '#ffbc5c')]:
        coords = [tuple(v*zoom+zoom//2 for v in f['points'][key]) for f in frames]
        draw.line(coords, fill=color, width=2)
        visits = {}
        for i, coord in enumerate(coords):
            visits.setdefault(coord, []).append(str(i))
        for (x, y), indices in visits.items():
            draw.ellipse((x-3, y-3, x+3, y+3), fill=color)
            if key == 'tip':
                label = '/'.join(indices)
                draw.text((x+4, y-13), label, fill=color)
    path.save(out / 'trajectory.png')


def _atlas(out, plan, frames, images, time_ms, events):
    w, h = plan['size']
    count = len(frames)
    cols = math.ceil(math.sqrt(count))
    rows = math.ceil(count/cols)
    sheet = Image.new('RGBA', (w*cols, h*rows))
    for i, (image, frame) in enumerate(zip(images, frames)):
        x, y = i % cols*w, i // cols*h
        sheet.paste(image, (x, y))
        frame['rect'] = dict(x=x, y=y, w=w, h=h)
    sheet.save(out / 'sheet.png')
    loop = plan.get('loop', False)
    save_apng(out / 'result.apng', frames, loop)
    meta = dict(action=plan['action'], frames=count, fps=count*1000/time_ms, loop=loop,
                result='result.apng', sheet='sheet.png', atlas='atlas.json', columns=cols, rows=rows,
                cell_width=w, cell_height=h, sheet_width=sheet.width, sheet_height=sheet.height,
                durationMs=time_ms, events=events)
    if plan.get('masterSha256'):
        meta['reference'] = dict(name=plan['reference'], master=True, sha256=plan['masterSha256'])
    _write(out / 'atlas.json', dict(meta=meta, frames=frames))


def collect(args, plan, rows, signals, hands, out):
    size = tuple(plan['size'])
    root = args.plan.resolve().parent if args.plan else None
    returns = {}
    if args.returns:
        folder = args.returns.resolve()
        returns = {p.name: _input(folder, p.name) for p in folder.iterdir() if p.suffix.lower() == '.png'}
        if not returns:
            raise ValueError('No returned PNG drawings were found')
    out.mkdir(parents=True)
    for name in ('guides', 'source', 'frames', 'hands'):
        (out / name).mkdir()
    if plan.get('weaponWidth'):
        (out / 'weapon').mkdir()
    if plan.get('reference'):
        ref = _input(root, plan['reference'])
        if ref.suffix.lower() == '.json':
            from art_master import read_master
            ref, master = read_master(ref)
            if tuple(master['canvas']) != size:
                raise ValueError('Match the pose cell to the master canvas. Use --canvas to reserve action space.')
            plan['masterSha256'] = master['spriteSha256']
        if plan.get('masterSha256'):
            from shutil import copyfile
            from art_grid import _sha
            if _sha(ref) != plan['masterSha256']:
                raise ValueError('Stale pose reference. Rebuild from master.json.')
            copyfile(ref, out / 'reference.png')
        else:
            _read(ref, size).save(out / 'reference.png')
        plan['reference'] = 'reference.png'
    elif plan.get('masterSha256'):
        raise ValueError('Missing bound pose reference')
    elif args.example:
        plan['reference'] = 'frames/000.png'
    frames, images, guides, requests, events, missing, warnings = [], [], [], [], [], [], []
    elapsed = 0
    for i, (drawing, points, key) in enumerate(rows):
        name = f'{i:03}.png'
        duration = drawing['durationMs']
        frame = dict(index=i, source_frame=i, startMs=elapsed, durationMs=duration, key='t' not in drawing,
                     points=points, weaponLength=round(math.dist(points['grip'], points['tip']), 2))
        if 'event' in drawing:
            frame['event'] = drawing['event']
            events.append(dict(name=drawing['event'], index=i, timeMs=elapsed))
        elapsed += duration
        frames.append(frame)
        guide = _guide(size, points, signals, plan.get('bones', []))
        guide.save(out / 'guides' / name)
        request = dict(index=i, keyIndex=key, note=drawing.get('note', ''), points=points,
                       guide=f'guides/{name}', returnFile=name)
        if 't' in drawing:
            request['fraction'] = drawing['t']
        requests.append(request)
        returned = returns.pop(name, None)
        if returned:
            image = _read(returned, size)
        elif args.example:
            image = drawing.pop('image')
        elif 'rgba' in drawing:
            image = _read(_input(root, drawing['rgba']), size)
        else:
            missing.append(i)
            images.append(None)
            guides.append(guide)
            continue
        before = image
        image, crops = _retake(image, frame, hands, signals, plan.get('weaponWidth'), returns, out)
        # Retakes copy only when painted. Carry the first clean underdrawing
        # across successive local passes, but reset it on a full-frame redraw.
        previous = drawing.pop('baseRgba', None)
        if previous and not returned:
            base = _read(_input(root, previous), size)
        elif image is not before:
            base, _ = _restore(before, signals, i)
        else:
            base = None
        if base is not None:
            frame['baseRgba'] = drawing['baseRgba'] = f'source/{i:03}-base.png'
            base.save(out / frame['baseRgba'])
        if len(crops) > len(hands):
            request['weapon'] = crops.pop()
        request['hands'] = crops
        drawing['rgba'] = f'source/{name}'
        image.save(out / drawing['rgba'])
        guides.append(image)
        image, frame['signalPixels'] = _restore(image, signals, i)
        if not image.getbbox() or image.getextrema()[3][0] == 255:
            raise ValueError(f'Expected a visible subject and transparent background in {name}')
        for joint in ('grip', 'tip'):
            if image.getpixel(tuple(points[joint]))[3] == 0:
                warnings.append(f'{i}: transparent {joint}')
        images.append(image)
        frame['rgba'] = f'frames/{name}'
        image.save(out / frame['rgba'])
    if returns:
        raise ValueError(f'Unmatched returned PNGs: {sorted(returns)}')
    for request in requests:
        k = request['keyIndex']
        a = k if 'fraction' in request else k-1
        b = k+1
        keys = plan['keys']
        for field, index in [('before', a), ('after', b)]:
            if plan.get('loop') or 0 <= index < len(keys):
                neighbor = keys[index % len(keys)]
                request[field] = dict(rgba=neighbor.get('rgba'), note=neighbor.get('note', ''))
    _write(out / 'plan.json', plan)
    _write(out / 'prompts.json', dict(
        action=plan['action'], description=plan.get('description', ''), size=size,
        reference=plan.get('reference'), signals=signals, missing=missing, drawings=requests,
        prompt='Use the reference for scale, identity and style. Complete keys first. For a fraction draw one '
               'new pose between before and after. Keep the same camera and canvas, x right, y down. Align '
               'the holding hand and blade end to grip and tip. Preserve limb identity using the exact signal '
               'colors. No guide lines, labels or background. Return separate RGBA PNGs, native or integer scale.',
        weaponPrompt='Use the weapon crop at 1x. Align the blade to grip and tip, subtracting the box origin '
                     'for local coordinates. Return the full crop. Only white mask pixels will be replaced.',
        handPrompt='Use the hand input at 8x, paint the fingers and thumb around the shaft in finished colors. '
                   'Only white mask pixels will be replaced. Return the full crop at the same size. '
                   'Skip a null returnFile, which indicates no editable glove pixels.'))
    _trajectory(out, size, frames, images)
    zoom = max(1, min(3, 380//max(size)))
    _sheet([im if im is not None else guides[i] for i, im in enumerate(images)], frames, zoom).save(out / 'contact.png')
    if signals and any(images):
        _sheet(guides, frames, zoom).save(out / 'signals.png')
    if hands and any(images):
        crops, labels = [], []
        for request, frame, image in zip(requests, frames, images):
            if image is not None:
                for hand in request['hands']:
                    crops.append(image.crop(hand['box']))
                    labels.append(frame)
        _sheet(crops, labels, _ZOOM).save(out / 'hands.png')
    result = dict(out=str(args.out), plan=str(args.out / 'plan.json'), prompts=str(args.out / 'prompts.json'),
                  frames=len(rows), missing=missing, warnings=warnings, durationMs=elapsed, events=events)
    if not missing:
        _atlas(out, plan, frames, images, elapsed, events)
        result.update(atlas=str(args.out / 'atlas.json'), result=str(args.out / 'result.apng'))
    return result
