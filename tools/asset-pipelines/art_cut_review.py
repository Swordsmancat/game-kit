"""Side-view contact evidence and non-destructive review images."""
from __future__ import annotations

from itertools import groupby
from statistics import median

import numpy as np
from PIL import Image, ImageDraw, ImageChops
from scipy.ndimage import uniform_filter


def _scaled(image, edge):
    scale = min(1, edge / max(image.size))
    if scale == 1:
        return image
    return image.resize(tuple(max(1, round(n * scale)) for n in image.size), Image.Resampling.BOX)


def _foot(image):
    """Locate the bottom band relative to the trunk. Ignore RGB behind transparent pixels."""
    small = _scaled(image, 160)
    a = np.asarray(small)
    if a[:, :, 3].min() < 128:
        mask = a[:, :, 3] >= 128
    else:
        border = np.concatenate((a[0], a[-1], a[:, 0], a[:, -1]))
        mask = np.max(np.abs(a - np.median(border, axis=0)), axis=2) > 40
    y, x = np.nonzero(mask)
    if len(y) < 20:
        return None
    top, sole = np.quantile(y, [0.002, 0.998])
    h = sole - top
    trunk = x[(y > top + 0.24 * h) & (y < top + 0.5 * h)]
    if h < 10 or not len(trunk):
        return None
    sx, sy = image.width / small.width, image.height / small.height
    foot = x[y >= sole - max(1, 0.06 * h)]
    return dict(sole=round(float((sole + 1) * sy - 1), 2), height=round(float(h * sy), 2),
                offset=round(float((np.median(foot) - np.median(trunk)) * sx), 2))


def _delta(a, b):
    return float(np.abs(a - b).mean())


def gait_cycle(images, rows, direction):
    """Require three successive stances and a visual return stronger than the half-cycle."""
    feet = [_foot(image) for image in images]
    result = dict(cycle=None, confidence=0, stridePx=None, direction=direction, feet=feet)
    if len(images) < 7 or any(f is None for f in feet):
        return dict(result, reason='Too few frames or an unreadable silhouette')
    ground = float(np.percentile([f['sole'] for f in feet], 85))
    height = median(f['height'] for f in feet)
    result['groundPx'] = round(ground, 2)
    # A backward sweep near the ground is support. A forward reset or flight breaks it.
    steps = [(a['offset'] - b['offset']) if min(a['sole'], b['sole']) >= ground - max(1, height * 0.015)
             else 0 for a, b in zip(feet, feet[1:])]
    if not direction:
        direction = 'right' if sum(np.sign(s) for s in steps if abs(s) > 0.01 * height) >= 0 else 'left'
    sign = 1 if direction == 'right' else -1
    stances = []
    for active, group in groupby(range(len(steps)), lambda i: 0.01 * height <= sign * steps[i] <= 0.3 * height):
        if active:
            indices = list(group)
            if len(indices) >= 2 and abs(sum(steps[i] for i in indices)) >= 0.09 * height:
                stances.append(indices)
    result.update(direction=direction, supportIntervals=[[s[0], s[-1] + 1] for s in stances])
    if len(stances) < 3:
        return dict(result, reason='Fewer than three distinct support phases')
    poses = [np.asarray(_scaled(im.convert('RGBa'), 48), dtype=np.float32) for im in images]
    normal = median(_delta(a, b) for a, b in zip(poses, poses[1:]))
    candidates = []
    for a, b, c in zip(stances, stances[1:], stances[2:]):
        left, right = b[0] - a[0], c[0] - b[0]
        balance = min(left, right) / max(left, right)
        if balance < 0.65:
            continue
        start, middle = a[0], b[0]
        # Contact detection can lead or lag a pose by a frame. Find the best local return.
        for stop in range(max(middle + 2, c[0] - 1), min(len(poses), c[0] + 2)):
            length = min(len(poses) - stop, left, right)
            full = median(_delta(poses[start + k], poses[stop + k]) for k in range(length))
            half = median(_delta(poses[start + k], poses[middle + k]) for k in range(length))
            # An abrupt landing can be legitimate. Compare the wrap to the actual next
            # pose, so a one-frame freeze never wins over a perfect periodic return.
            wrap = _delta(poses[stop - 1], poses[start])
            natural = _delta(poses[stop - 1], poses[stop])
            seam = wrap / max(normal, 0.001)
            gap = abs(wrap - natural) / max(normal, 0.001)
            contrast = max(0, 1 - full / half) if half > max(0.001, normal * 0.25) else 0
            confidence = balance * contrast / max(1, gap * 2)
            candidates.append((confidence, start, stop, full, half, seam, a + b))
    if not candidates:
        return dict(result, reason='Irregular support spacing')
    confidence, start, stop, full, half, seam, support = max(candidates)
    result.update(confidence=round(confidence, 3), returnDelta=round(full, 3),
                  halfDelta=round(half, 3), seamRatio=round(seam, 3))
    if confidence < 0.4 or full > normal:
        return dict(result, reason='Weak same-side return, ambiguous half-step or abrupt seam')
    speed = median(sign * steps[i] / rows[i]['durationMs'] for i in support)
    duration = sum(row['durationMs'] for row in rows[start:stop])
    slip = [abs(sign * steps[i] - speed * rows[i]['durationMs']) for i in support]
    return dict(result, cycle=[start, stop], stridePx=round(speed * duration, 2),
                supportSlipPxPerFrame=round(median(slip), 2), durationMs=duration)


def _panel(items, columns, size):
    width, height = size
    rows = (len(items) + columns - 1) // columns
    sheet = Image.new('RGB', (columns * width, rows * (height + 21)), '#17202b')
    draw = ImageDraw.Draw(sheet)
    for i, (title, image) in enumerate(items):
        x, y = i % columns * width, i // columns * (height + 21)
        tile = Image.new('RGB', size, '#384352' if i % 2 == 0 else '#647282')
        tile.paste(image, mask=image.getchannel('A'))
        sheet.paste(tile, (x, y))
        draw.text((x + 4, y + height + 3), title, fill='#f2f2ea')
    return sheet


def _zoom(items):
    w, h = items[0][1].size
    scale = max(1, min(16, 360 // max(w, h)))
    size = w * scale, h * scale
    return _panel([(name, image.resize(size, Image.Resampling.NEAREST)) for name, image in items], len(items), size)


def neighbors(path, images, index, box, loop):
    indices = [j % len(images) for j in range(index - 1, index + 2) if loop or 0 <= j < len(images)]
    _zoom([(f'#{i}', images[i].crop(box)) for i in indices]).save(path)


def repair_sheet(out, before, after):
    diff = ImageChops.difference(before, after)
    mask = np.max(np.asarray(diff), axis=2) > 0
    highlight = Image.new('RGBA', before.size, '#ffbd52')
    highlight.putalpha(Image.fromarray(mask.astype('uint8') * 255))
    highlight.save(out / 'diff.png')
    _zoom([('Before', before), ('After', after), (f'{int(mask.sum())} px', highlight)]).save(out / 'repair.png')


def _outliers(out, images, frames, loop):
    """Rank isolated one-frame changes. Moving arcs and cloth can also score highly."""
    count = len(images)
    if count < 3:
        return []
    small = [np.asarray(_scaled(im.convert('RGBa'), 192), dtype=np.int16) for im in images]
    h, w, _ = small[0].shape
    band = max(2, min(h, w) // 12)
    candidates = []
    for i in range(0 if loop else 1, count if loop else count - 1):
        prev, cur, nxt = small[i - 1], small[i], small[(i + 1) % count]
        # Excess motion via the middle frame discounts ordinary monotone interpolation.
        residual = np.abs(prev - cur) + np.abs(cur - nxt) - np.abs(prev - nxt)
        peaks = uniform_filter(residual.max(axis=2).astype(np.float32), band)
        y, x = np.unravel_index(peaks.argmax(), peaks.shape)
        candidates.append((float(peaks[y, x]), i, int(x), int(y)))
    typical = median(c[0] for c in candidates)
    spread = max(8, median(abs(c[0] - typical) for c in candidates) * 1.4826)
    flags = []
    width, height = images[0].size
    for score, i, x, y in sorted(candidates, reverse=True):
        z = (score - typical) / spread
        if z < 2.5:
            break
        box = (max(0, (x - band) * width // w), max(0, (y - band) * height // h),
               min(width, (x + band) * width // w), min(height, (y + band) * height // h))
        name = f'check-{i:04}.png'
        neighbors(out / name, images, i, box, loop)
        flags.append(dict(index=i, source_frame=frames[i]['source_frame'], score=round(z, 2),
                          roi=[box[0], box[1], box[2] - box[0], box[3] - box[1]], neighbors=name))
    return flags


def inspect_clip(out, images, frames, meta):
    flags = _outliers(out, images, frames, meta['loop'])
    small = [_scaled(image, 160) for image in images]
    w, h = small[0].size
    columns = min(len(images), 6)
    _panel([(f"#{r['index']}   src {r['source_frame']}   {r['durationMs']} ms", image)
            for r, image in zip(frames, small)], columns, (w, h)).save(out / 'sequence.png')
    deltas, diffs = [], []
    previous = small[-1] if meta['loop'] else small[0]
    for i, image in enumerate(small):
        diff = ImageChops.difference(previous.convert('RGBa'), image.convert('RGBa'))
        signal = np.asarray(diff).max(axis=2)
        delta = round(float(signal.mean()), 3)
        deltas.append(delta)
        diffs.append((f'#{i}   {delta:.2f}', Image.fromarray(signal).convert('RGBA')))
        previous = image
    _panel(diffs, columns, (w, h)).save(out / 'diff-sheet.png')
    report = dict(flags=flags, deltaFromPrevious=deltas, contact=next(
        (event for event in meta['events'] if event['name'] == 'contact'), None))
    if meta['loop'] and len(images) > 1:
        normal = median(deltas[1:])
        report['seamRatio'] = round(deltas[0] / normal, 3) if normal else None
        last, first = images[-1], images[0]
        overlay = Image.blend(last.convert('RGBa'), first.convert('RGBa'), 0.5).convert('RGBA')
        _panel([('Last', last), ('Wrap', overlay), ('First', first)], 3, first.size).save(out / 'seam.png')
    if meta['gait'] or meta['action'] in ('run', 'walk'):
        ground = (meta['gait'] or {}).get('groundPx')
        if ground is None:
            feet = [_foot(image) for image in images]
            ground = max((f['sole'] for f in feet if f), default=images[0].height - 1)
        legs = []
        for i, image in enumerate(images):
            y = max(0, int(ground - image.height * 0.35))
            crop = _scaled(image.crop((0, y, image.width, min(image.height, int(ground + 4)))), 260)
            line = round((ground - y) * crop.width / image.width)
            ImageDraw.Draw(crop).line((0, line, crop.width, line), fill='#ef8657')
            legs.append((f'#{i}', crop))
        _panel(legs, columns, legs[0][1].size).save(out / 'legs.png')
        report['groundPx'] = ground
    return report
