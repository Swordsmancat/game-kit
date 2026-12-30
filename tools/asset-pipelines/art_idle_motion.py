"""Draw the master on an integer lattice. Keep its ink and the links between neighbouring dots."""
from __future__ import annotations

from math import sin, tau

import numpy as np
from PIL import Image
from scipy import ndimage as nd

from art_cut_io import _pixels


def _smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def _rig(mask, plan):
    """Bend along the root-to-tip axis. A rigid box instead carries its surroundings at the join."""
    lock = plan['lockY']
    for part in plan['parts']:
        x, y, w, h = part['box']
        rx, ry = part['root']
        if 'weight' in part:
            margin = int(2 * plan['lift'] + 2)
            area = np.s_[max(0, y-margin):min(lock, y+h+margin), max(0, x-margin):min(mask.shape[1], x+w+margin)]
            yy, xx = np.ogrid[area]
            dist = np.maximum(np.maximum(x-xx, xx-x-w+1), np.maximum(y-yy, yy-y-h+1))
            yield part, area, _smooth(1 - dist / margin)
        else:
            area = np.s_[y:y+h, x:x+w]
            yy, xx = np.ogrid[area]
            vx, vy = part['tip'][0] - rx, part['tip'][1] - ry
            along = np.clip(((xx-rx)*vx + (yy-ry)*vy) / (vx*vx + vy*vy), 0, 1)
            # Ease out along cuts through other ink, never along a free silhouette.
            outside = mask.copy()
            outside[area] = False
            distance = nd.distance_transform_edt(~outside)[area]
            yield part, area, along * _smooth(distance / (1 + max(map(abs, part['swing']))))


def _breath(phase, lift, top):
    # Let the ribs lead the head and follow the hips. A tight crop settles down from rest.
    rise = (1 + sin(phase + 0.13 * sin(phase))) * 0.5
    return lift * ((top < lift) - rise)


def _offsets(mask, plan, count, top):
    lock, lift = plan['lockY'], plan['lift']
    t = np.arange(-top, len(mask)-top)[:, None] / (lock - top)
    head = 1 - _smooth((t - 0.46) / 0.19)
    hip = _smooth((t - 0.65) / 0.2)
    stance = 1 - _smooth((t - 0.67) / 0.33)
    rig = list(_rig(mask, plan))
    step = tau / count
    for i in range(count):
        phase = i * step
        chest = _breath(phase, lift, top)
        neck = _breath(phase - 0.48, lift, top)
        waist = _breath(phase + 0.71, lift, top)
        body = stance * (head * neck + (1 - head - hip) * chest + hip * waist)
        field = np.zeros((2, *mask.shape), dtype=np.float32)
        field[1] = body
        gear = []
        for part, area, influence in rig:
            delay = step * part['delay']
            if 'weight' in part:
                dx, dy = part['travel'][i] if 'travel' in part else (0, 0)
                target = dy + _breath(phase - delay, lift, top) * (1 - part['weight'])
                if dx:
                    field[0][area] += influence * (dx - field[0][area])
                field[1][area] += influence * (target - field[1][area])
                gear.append((_box(part), dx, target))
            else:
                if 'curve' in part or 'phase' in part:
                    # Phase shifts the whole gesture. Delay travels from the attachment to the tip.
                    time = i - part.get('phase', 0) - influence * part['delay']
                    if 'curve' in part:
                        curve = np.asarray(part['curve'])
                        start = np.floor(time).astype(int)
                        fraction = time - start
                        wave = curve[start % count] * (1-fraction) + curve[(start+1) % count] * fraction
                    else:
                        wave = np.sin(time * step)
                    bend = influence * wave
                else:
                    bend = influence * np.sin(phase - influence * delay)
                for axis, amount in enumerate(part['swing']):
                    if amount:
                        field[axis][area] += amount * bend
        # A neighbouring region's easing must not shear a hard piece or change its texture.
        for box, dx, target in gear:
            field[0][box] = dx
            field[1][box] = target
        yield field


def _box(part):
    x, y, w, h = part['box']
    return np.s_[y:y+h, x:x+w]


def _links(mask):
    """Transport only real edges. Include diagonal single-pixel chains, never bridge clean air."""
    index = np.arange(mask.size, dtype=np.int32).reshape(mask.shape)
    for a, ink in ((index, mask), (index.T, mask.T)):
        keep = ink[:, :-1] & ink[:, 1:]
        yield a[:, :-1][keep], a[:, 1:][keep]
    for a, ink in ((index, mask), (index[:, ::-1], mask[:, ::-1])):
        keep = ink[:-1, :-1] & ink[1:, 1:] & ~ink[:-1, 1:] & ~ink[1:, :-1]
        yield a[:-1, :-1][keep], a[1:, 1:][keep]


def _paint(pixels, ink, dest, links, lock, rigid):
    h, w = ink.shape
    x, y = dest
    if np.any(ink & ((x < 0) | (x >= w) | (y < 0) | ((y >= lock) & (np.arange(h)[:, None] < lock)))):
        raise ValueError('Motion leaves the canvas or enters locked rows. Add padding or reduce the motion')
    # Keep a source index for each painted dot so that no sampling or repair mixes colours.
    target = np.full(ink.shape, -1, dtype=np.int32)
    target[y[ink], x[ink]] = np.flatnonzero(ink)
    if rigid.size:
        target[y.flat[rigid], x.flat[rigid]] = rigid
    moves = dest.reshape(2, -1)
    for start, end in links:
        gap = np.max(np.abs(moves[:, start] - moves[:, end]), axis=0)
        stretched = gap > 1
        if not stretched.any():
            continue
        if (gap > 2).any():
            raise ValueError('Abrupt displacement across adjacent pixels. Reduce swing or move the part boundary')
        a, b = start[stretched], end[stretched]
        mx, my = (moves[:, a] + moves[:, b]) // 2
        missing = target[my, mx] < 0
        target[my[missing], mx[missing]] = a[missing]
    # Where both axes stretch at once a cell can have an empty centre. Keep original negative
    # space, including one-pixel holes, by testing the projected background before filling.
    holes = nd.binary_fill_holes(target >= 0) & (target < 0)
    if holes.any():
        background = ~ink & (x >= 0) & (x < w) & (y >= 0) & (y < h)
        holes[y[background], x[background]] = False
        if holes.any():
            target[holes] = nd.maximum_filter(target, size=3)[holes]
    frame = pixels.copy()
    frame[ink] = 0
    visible = target >= 0
    frame[visible] = pixels.reshape(-1, 4)[target[visible]]
    return frame, int(holes.sum())


def _accent_frames(pixels, accents, count, lock):
    from art_cut_io import _validate_roi
    from color_oklab import hex_to_rgb

    if not isinstance(accents, list):
        raise ValueError('accents must be a list')
    edits = {}
    for entry in accents:
        if not isinstance(entry, dict) or entry.keys() != {'box', 'frames', 'from', 'to'}:
            raise ValueError('An accent needs box, frames, from and to')
        x0, y0, x1, y1 = _validate_roi(entry['box'], pixels.shape[1::-1])
        if y1 > lock:
            raise ValueError('Accent overlaps locked rows')
        frames = entry['frames']
        if not isinstance(frames, list) or not frames or not all(type(f) is int and 0 <= f < count for f in frames):
            raise ValueError('Accent frames must be zero-based indices within the loop')
        if not all(isinstance(entry[c], str) for c in ('from', 'to')):
            raise ValueError('Use RRGGBB colors for accents')
        source, target = (hex_to_rgb(entry[c]) for c in ('from', 'to'))
        if source == target or not np.any((pixels[..., 3] > 0) & np.all(pixels[..., :3] == target, axis=-1)):
            raise ValueError('Choose a different visible master ink for the accent')
        patch = pixels[y0:y1, x0:x1]
        y, x = np.nonzero((patch[..., 3] > 0) & np.all(patch[..., :3] == source, axis=-1))
        if not len(y):
            raise ValueError('No matching visible accent ink inside the box')
        indices = (y+y0, x+x0)
        for i in frames:
            changes = edits.setdefault(i, [])
            for (rows, cols), _ in changes:
                if np.intersect1d(rows*pixels.shape[1]+cols, indices[0]*pixels.shape[1]+indices[1]).size:
                    raise ValueError('Two accents recolor the same pixel on the same frame')
            changes.append((indices, target))
    return edits


def animate(image, plan, count):
    pixels = np.asarray(image)
    mask = pixels[:, :, 3] > 0
    lock = plan['lockY']
    top = image.getbbox()[1]
    grid = np.indices(mask.shape, dtype=np.int32)[::-1]
    links = list(_links(mask))
    rigid = np.zeros_like(mask)
    for part in plan['parts']:
        if 'weight' in part:
            rigid[_box(part)] = True
    rigid = np.flatnonzero(rigid & mask)
    eight = np.ones((3, 3), bool)
    pieces = nd.label(mask, eight)[1]
    images, rows, report = [], [], []
    elapsed = 0
    accents = _accent_frames(pixels, plan['accents'], count, lock) if 'accents' in plan else {}
    for i, field in enumerate(_offsets(mask, plan, count, top)):
        dest = grid + np.rint(field).astype(np.int32)
        drawing = pixels
        if i in accents:
            drawing = pixels.copy()
            for (y, x), color in accents[i]:
                drawing[y, x, :3] = color
        frame, filled = _paint(drawing, mask, dest, links, lock, rigid)
        ink = frame[:, :, 3] > 0
        components = nd.label(ink, eight)[1]
        if components > pieces or not np.array_equal(frame[lock:], pixels[lock:]):
            raise ValueError(f'Frame {i} would split the sprite or move planted pixels')
        if rigid.size:
            x, y = dest.reshape(2, -1)[:, rigid]
            if not np.array_equal(frame[y, x], drawing.reshape(-1, 4)[rigid]):
                raise ValueError(f'Gear collides in frame {i}. Adjust the boxes or weights')
        points = {}
        for part in plan['parts']:
            x, y = part['root']
            points[part['name']] = dest[:, y, x].tolist()
            if 'tip' in part:
                x, y = part['tip']
                points[part['name'] + '.tip'] = dest[:, y, x].tolist()
        end = round((i + 1) * 1000 / plan['fps'])
        images.append(Image.fromarray(frame))
        rows.append(dict(index=i, source_frame=i, startMs=elapsed, durationMs=end - elapsed, points=points,
                         sha256=_pixels(images[-1])))
        elapsed = end
        report.append(dict(index=i, bounds=images[-1].getbbox(), components=components, filledCenters=filled,
                           movedPixels=int(np.count_nonzero(mask & np.any(grid != dest, axis=0))), points=points))
    distinct = len({row['sha256'] for row in rows})
    if distinct < 2:
        raise ValueError('No visible movement. Increase lift or check the locked rows and gear weights')
    holds = [i for i in range(count) if rows[i]['sha256'] == rows[i-1]['sha256']]
    return images, rows, dict(distinctFrames=distinct, repeatsFromPrevious=holds, sourceComponents=pieces,
                             lockY=lock, feetLocked=True, lockedPixels=int(mask[lock:].sum()),
                             rigidPixels=int(rigid.size), frames=report)
