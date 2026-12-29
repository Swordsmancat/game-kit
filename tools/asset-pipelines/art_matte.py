"""Offline backdrop planning, soft chroma extraction and review of existing mattes."""
from __future__ import annotations

import json
from pathlib import Path


_KEYS = {'magenta': (255, 0, 255), 'green': (0, 255, 0), 'blue': (0, 0, 255)}
_NEAR = 24  # Maximum RGB channel error, including for manually seeded white pockets.


def register(commands):
    p = commands.add_parser('matte', help='Plan a backdrop from a master, or extract and review an animation matte.')
    p.set_defaults(art_handler=_run)
    p.add_argument('input', type=Path, help='Master or raw sequence: PNG, APNG, frame directory or atlas.json')
    p.add_argument('--out', required=True, type=Path, help='New output directory')
    p.add_argument('--fps', type=float, help='Rate for untimed frames (default atlas fps or 24)')
    p.add_argument('--key', choices=(*_KEYS, 'white', 'alpha'),
                   help='Omit to rank backdrops. White requires an existing --mask; alpha reviews input transparency.')
    p.add_argument('--mask', type=Path, help='Existing matte in playback order: baseline for chroma, starting point for white')
    p.add_argument('--mask-channel', choices=('rgba', 'alpha', 'gray'),
                   help='Use existing RGBA (default), alpha only or opaque grayscale with source RGB')
    for name, help_text in [('protect', 'Restore source RGBA'), ('clear', 'Cut transparent negative space')]:
        p.add_argument('--' + name, type=int, nargs=5, action='append', default=[],
                       metavar=('FRAME', 'X', 'Y', 'W', 'H'), help=help_text + ' (zero-based, repeatable)')
    p.add_argument('--hole', type=int, nargs=3, action='append', default=[], metavar=('FRAME', 'X', 'Y'),
                   help='Clear one enclosed white region by a seed in raw pixels (zero-based, repeatable)')
    p.add_argument('--stabilize', action='store_true', help='Dampen only isolated, stationary soft-alpha spikes')


def _write(out, report):
    (out / 'matte.json').write_text(json.dumps(report, indent=2, ensure_ascii=False, allow_nan=False) + '\n',
                                    encoding='utf-8')


def _dominance(rgb, name):
    """Signed separation of the key channels; gray has zero dominance for every key."""
    import numpy as np
    r, g, b = (rgb[..., i] for i in range(3))
    if name == 'magenta':
        return np.minimum(r, b).astype(np.int16) - g
    if name == 'green':
        return g.astype(np.int16) - np.maximum(r, b)
    return b.astype(np.int16) - np.maximum(r, g)


def _over(image, color):
    from PIL import Image
    panel = Image.new('RGB', image.size, color)
    panel.paste(image, mask=image.getchannel('A'))
    return panel


def _recommend(out, images, source):
    import numpy as np
    from PIL import Image, ImageDraw

    scores = {name: dict(rgb=rgb, conflicts=0, edgeRisk=0, peak=None, frame=None) for name, rgb in _KEYS.items()}
    visible = 0
    for index, image in enumerate(images):
        pixels = np.asarray(image)
        fg = pixels[pixels[..., 3] > 0, :3]
        if not len(fg):
            continue
        visible += len(fg)
        for name, score in scores.items():
            d = _dominance(fg, name)
            peak = int(d.max())
            if score['peak'] is None or peak > score['peak']:
                score.update(peak=peak, frame=index)
            score['conflicts'] += int(np.count_nonzero(d >= 64))
            score['edgeRisk'] += int(np.count_nonzero(d > 12))
    options = [name for name, row in scores.items() if visible and not row['conflicts']]
    best = min(options, key=lambda k: (scores[k]['edgeRisk'], scores[k]['peak']), default=None)
    status = 'unsuitable' if not best else 'review' if scores[best]['edgeRisk'] else 'recommended'
    w, h = images[0].size
    span = max(160, w)
    sheet = Image.new('RGB', (3 * span, h * 2 + 24), '#20222b')
    draw = ImageDraw.Draw(sheet)
    for col, (name, row) in enumerate(scores.items()):
        x = span * col
        i = row['frame'] or 0
        draw.text((x + 3, 4), f'{name}  #{i}' + ('  *' if name == best else ''), fill='white')
        sample = images[i]
        sheet.paste(_over(sample, row['rgb']), (x, 24))
        overlay = np.array(_over(sample, '#54565e'))
        pix = np.asarray(sample)
        d = _dominance(pix, name)
        overlay[(pix[..., 3] > 0) & (d > 12)] = (255, 192, 32)
        overlay[(pix[..., 3] > 0) & (d >= 64)] = (255, 48, 48)
        sheet.paste(Image.fromarray(overlay), (x, h + 24))
    out.mkdir(parents=True)
    sheet.save(out / 'keys.png')
    _write(out, dict(status=status, recommendation=best, visibleSamples=visible, master=source['name'],
                     frames=len(images), keys=scores, preview='keys.png',
                     legend='Visible RGB including soft alpha. Peak frame per key. Amber dominance >12; red >=64 rules a key out.'))
    return dict(out=str(out), status=status, recommendation=best, report='matte.json', preview='keys.png')


def _touch(mask):
    return dict(top=int(mask[0].sum()), bottom=int(mask[-1].sum()), left=int(mask[:, 0].sum()), right=int(mask[:, -1].sum()))


def _pockets(near, seeds, index):
    """Four-connected pockets only. A seed can never flood the outside of a white plate."""
    import numpy as np
    from scipy.ndimage import label, find_objects

    labels, n = label(near)
    inside = np.ones(n + 1, dtype=bool)
    inside[0] = False
    for side in (labels[0], labels[-1], labels[:, 0], labels[:, -1]):
        inside[side] = False
    erase = np.zeros(n + 1, dtype=bool)
    for x, y in seeds:
        group = labels[y, x]
        if not inside[group]:
            raise ValueError(f'--hole {index} {x} {y} must be inside an enclosed white region')
        erase[group] = True
    counts = np.bincount(labels.ravel(), minlength=n + 1)
    ids = np.flatnonzero(inside)
    largest = []
    if ids.size:
        boxes = find_objects(labels)
        for group in ids[np.argsort(-counts[ids])[:12]]:
            ys, xs = boxes[group - 1]
            seed = xs.start + int(np.argmax(labels[ys.start, xs] == group)), ys.start
            largest.append(dict(pixels=int(counts[group]), seed=seed,
                                box=[xs.start, ys.start, xs.stop - xs.start, ys.stop - ys.start]))
    return inside[labels], erase[labels] if seeds else None, dict(count=int(ids.size), largest=largest)


def _chroma(raw, near, name, index):
    """Unmix a narrow transition band, not a global hue/saturation correction."""
    import numpy as np
    from scipy.ndimage import binary_dilation

    total = 2 * sum(near.shape)
    if sum(_touch(near & (raw[..., 3] > 0)).values()) * 4 < total:
        raise ValueError(f'Frame {index}: expected {name} on at least 25% of the border; use --key white --mask for white plates')
    result = raw.copy()
    result[near] = 0
    y, x = np.nonzero(binary_dilation(near, iterations=2) & ~near & (raw[..., 3] > 0))
    if not len(x):
        return result, 0
    # With a neutral foreground, excess key chroma is the background contribution.
    # A colored foreground can cancel that excess. Prefer a nearby interior color
    # when its line to the screen color actually passes through the observed RGB.
    key = np.asarray(_KEYS[name], dtype=np.float32)
    rgb = raw[y, x, :3]
    d = _dominance(rgb, name)
    coverage = np.where(d > 12, 255 - d, 255).astype(np.float32)
    delta = rgb - key
    error = np.full(len(x), 5, dtype=np.float32)
    for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)):
        neighbor = raw[(y + dy).clip(0, raw.shape[0] - 1), (x + dx).clip(0, raw.shape[1] - 1)]
        strength = _dominance(neighbor, name)
        use = (neighbor[:, 3] == 255) & (strength <= 0) & (strength + 12 < d)
        if not use.any():
            continue
        sel = np.flatnonzero(use)
        vector = neighbor[sel, :3] - key
        diff = delta[sel]
        fraction = (diff * vector).sum(axis=1) / (vector * vector).sum(axis=1)
        residual = np.abs(diff - fraction[:, None] * vector).max(axis=1)
        fit = (fraction < 1) & (residual < error[sel])
        error[sel[fit]] = residual[fit]
        coverage[sel[fit]] = 255 * fraction[fit]
    # The minimum possible coverage keeps the unassociated RGB in gamut.
    coverage = np.maximum(np.abs(delta).max(axis=1), np.rint(coverage))
    mixed = coverage < 255
    y, x, a = y[mixed], x[mixed], coverage[mixed]
    result[y, x, :3] = np.rint(key + delta[mixed] * (255 / a[:, None])).clip(0, 255).astype(np.uint8)
    result[y, x, 3] = np.rint(raw[y, x, 3] * a / 255).astype(np.uint8)
    return result, len(a)


def _edits(args, images):
    w, h = images[0].size
    edits = [dict(protect=[], clear=[], hole=[]) for _ in images]
    for key in ('protect', 'clear', 'hole'):
        for i, x, y, *size in getattr(args, key):
            width, height = size or (1, 1)
            if not (0 <= i < len(images) and 0 <= x < x + width <= w and 0 <= y < y + height <= h):
                raise ValueError(f'--{key} outside frame range or canvas {w}x{h}')
            edits[i][key].append([x, y, *size])
    return edits


def _baseline(raw, image, mask, channel, near):
    import numpy as np
    from PIL import Image
    if mask is None:
        if near is None:
            return image
        # For chroma without a previous attempt, compare with a hard cut of the same screen.
        hard = raw.copy()
        hard[near] = 0
        return Image.fromarray(hard)
    if channel == 'rgba':
        return mask
    if channel == 'gray':
        pixels = np.asarray(mask)
        if (pixels[..., 3] != 255).any() or (pixels[..., :2] != pixels[..., 1:3]).any():
            raise ValueError('--mask-channel gray requires an opaque grayscale mask')
    baseline = image.copy()
    baseline.putalpha(mask.getchannel('R' if channel == 'gray' else 'A'))
    return baseline


def _prepare(args, i, image, mask, edits):
    import numpy as np
    from PIL import Image
    raw = np.asarray(image)
    near = enclosed = clear = None
    row = dict(index=i, edits=edits, despilledPixels=0)
    foreground = raw[..., 3] >= 128
    if args.key != 'alpha':
        key = np.array(_KEYS.get(args.key, (255, 255, 255)), dtype=np.int16)
        near = np.max(np.abs(raw[..., :3] - key), axis=2) <= _NEAR
        foreground &= ~near
        enclosed, clear, row['pockets'] = _pockets(near | (raw[..., 3] == 0), edits['hole'], i)
    row['rawTouch'] = _touch(foreground)
    baseline = _baseline(raw, image, mask, args.mask_channel or 'rgba', near)
    if args.key in _KEYS:
        result, row['despilledPixels'] = _chroma(raw, near, args.key, i)
    elif not any(edits.values()):
        result = None
    else:
        result = np.array(baseline)
    if edits['clear'] and clear is None:
        clear = np.zeros(raw.shape[:2], dtype=bool)
    for x, y, w, h in edits['clear']:
        clear[y:y+h, x:x+w] = True
    if clear is not None:
        result[clear] = 0
    for x, y, w, h in edits['protect']:
        region = np.s_[y:y+h, x:x+w]
        if clear is not None and clear[region].any():
            raise ValueError(f'Frame {i}: --protect overlaps --clear or --hole')
        result[region] = raw[region]
    alpha = np.asarray(baseline.getchannel('A')) if result is None else result[..., 3]
    if enclosed is not None:
        row['pockets']['retainedPixels'] = int(np.count_nonzero(enclosed & (alpha >= 128)))
    lost = foreground & (alpha < 128)
    if args.key == 'white':
        # A missing pale lock can be nearly identical to the screen, even open to it.
        # Mark short gaps bounded by opaque pixels; never fill a possible arm gap.
        from scipy.ndimage import maximum_filter1d
        solid = alpha >= 128
        gap = np.zeros_like(solid)
        reach = max(4, min(24, min(solid.shape) // 40))
        for axis in (0, 1):
            left = maximum_filter1d(solid, 2*reach+1, axis=axis, origin=reach, mode='constant')
            right = maximum_filter1d(solid, 2*reach+1, axis=axis, origin=-reach, mode='constant')
            gap |= left & right
        gap &= near & ~solid & (raw[..., 3] >= 128)
        if clear is not None:
            gap &= ~clear
        row['paleGapPixels'] = int(gap.sum())
        lost |= gap
    row['suspectLossPixels'] = int(np.count_nonzero(lost))
    candidate = baseline
    if result is not None:
        candidate = Image.fromarray(result) if (raw != result).any() else image
    # Store a bit per pixel until the final overlay, not another full RGB image.
    return candidate, baseline, row, np.packbits(lost) if row['suspectLossPixels'] else None


def _temporal(images, candidates, i, row, enabled):
    import numpy as np
    from scipy.ndimage import maximum_filter
    center = candidates[i]
    prev, cur, after = [np.asarray(im.getchannel('A'), dtype=np.int16) for im in candidates[i-1:i+2]]
    # Report one-frame appearances and disappearances, but never filter them.
    support = cur >= 128
    a, b = prev >= 128, after >= 128
    row['transientPixels'] = int(np.count_nonzero((a == b) & (a != support)))
    target = (prev + after + 1) // 2
    jump = np.abs(target - cur)
    soft = (cur > 0) & (cur < 255) & (prev > 0) & (prev < 255) & (after > 0) & (after < 255)
    maybe = soft & (a == support) & (b == support) & (np.abs(prev - after) <= 4) & (jump >= 6) & (jump <= 48)
    if not maybe.any():
        row['stationarySpikes'] = 0
        return center
    # A stationary 3x3 must agree in source color. Reject moving contours and
    # coordinated opacity changes (fades) rather than taking a temporal median.
    y, x = np.nonzero(maybe)
    moving = (a != support) | (b != support)
    original = np.asarray(images[i])
    for other in (images[i-1], images[i+1]):
        neighbor = np.asarray(other)
        for channel in range(3):
            moving |= np.abs(original[..., channel].astype(np.int16) - neighbor[..., channel]) > 6
    surrounding = np.ones((3, 3), dtype=bool)
    surrounding[1, 1] = False
    quiet = ~maximum_filter(moving, size=3)[y, x]
    quiet &= maximum_filter(jump, footprint=surrounding, mode='constant')[y, x] <= 5
    # Explicitly restored pixels are locked, including partially transparent ones.
    for left, top, w, h in row['edits']['protect']:
        quiet &= ~((x >= left) & (x < left + w) & (y >= top) & (y < top + h))
    row['stationarySpikes'] = int(quiet.sum())
    if not enabled or not quiet.any():
        return center
    pixels = np.array(center)
    yy, xx = y[quiet], x[quiet]
    pixels[yy, xx, 3] = target[yy, xx]
    row['stabilizedPixels'] = row['stationarySpikes']
    from PIL import Image
    return Image.fromarray(pixels)


def _review(out, raw, baseline, final, row, previous, lost):
    import numpy as np
    from PIL import Image
    from scipy.ndimage import binary_erosion
    before = np.asarray(baseline.getchannel('A'))
    alpha = np.asarray(final.getchannel('A'))
    solid = alpha >= 128
    edge = solid & ~binary_erosion(solid)
    pale = (np.asarray(final)[..., :3] >= 231).all(axis=2) & edge
    row.update(beforeTouch=_touch(before >= 128), touch=_touch(solid), paleEdgePixels=int(pale.sum()),
               solidPixels=int(solid.sum()), softPixels=int(((alpha > 0) & (alpha < 255)).sum()),
               raisedPixels=int((alpha > before).sum()), loweredPixels=int((alpha < before).sum()))
    if previous is not None:
        delta = np.abs(alpha.astype(np.int16) - previous)
        row['alphaJumps'] = int((delta >= 64).sum())
    original = _over(raw, '#646570')
    overlay = np.array(original)
    if lost is not None:
        overlay[np.unpackbits(lost, count=alpha.size).reshape(alpha.shape).view(bool)] = (185, 81, 255)
    overlay[pale] = (255, 195, 20)
    overlay[alpha < before] = (255, 45, 65)
    overlay[alpha > before] = (10, 225, 228)
    w, h = raw.size
    sheet = Image.new('RGB', (w * 3, h * 2))
    sheet.paste(original)
    sheet.paste(Image.fromarray(overlay), (0, h))
    for col, image in enumerate((baseline, final), 1):
        sheet.paste(_over(image, '#171820'), (col * w, 0))
        sheet.paste(_over(image, '#f3f3ef'), (col * w, h))
    row['check'] = f"checks/{row['index']:04d}.png"
    sheet.save(out / row['check'], compress_level=1)
    return alpha


def _run(args):
    from art_cut_io import load, new_target
    out = args.out
    new_target(out)
    if not args.key and (args.mask or args.protect or args.clear or args.hole or args.stabilize):
        raise ValueError('Specify --key to process a matte; without it only backdrop planning is performed')
    if args.key == 'white' and not args.mask:
        raise ValueError('White is never chroma-keyed: supply an existing --mask and mark corrections explicitly')
    if args.mask_channel and not args.mask:
        raise ValueError('--mask-channel requires --mask')
    if args.key == 'alpha' and args.mask:
        raise ValueError('--key alpha uses the input alpha, not an external --mask')
    if args.hole and args.key != 'white':
        raise ValueError('--hole is for white masks; chroma clears enclosed key pixels automatically')
    images, source, bases = load(args.input, args.fps, None)
    if not args.key:
        return _recommend(out, images, source)

    from art_sequence import export
    edits = _edits(args, images)
    rows, candidates, baselines, losses = [], [], [], []
    if args.mask:
        masks, mask_source, _ = load(args.mask, args.fps, None)
        if len(masks) != len(images) or images[0].size != masks[0].size:
            raise ValueError('--mask must match input frame count and canvas, in playback order')
    for i, image in enumerate(images):
        candidate, baseline, row, lost = _prepare(args, i, image, masks[i] if args.mask else None, edits[i])
        losses.append(lost)
        candidates.append(candidate)
        baselines.append(baseline)
        rows.append(row)
    output = []
    for i, candidate in enumerate(candidates):
        rows[i]['stabilizedPixels'] = 0
        if 0 < i < len(images) - 1:
            candidate = _temporal(images, candidates, i, rows[i], args.stabilize)
        if candidate is not images[i]:
            bases.setdefault(i, images[i])
        output.append(candidate)
    summary = export(out, output, source, bases, operation='matte')
    (out / 'checks').mkdir()
    previous = None
    for i, row in enumerate(rows):
        if row['stabilizedPixels']:
            row['beforeStabilization'] = f'checks/{i:04d}-unstabilized.png'
            candidates[i].save(out / row['beforeStabilization'])
        previous = _review(out, images[i], baselines[i], output[i], row, previous, losses[i])
    touched = [row['index'] for row in rows if any(row['touch'].values())]
    raw_touched = [row['index'] for row in rows if any(row['rawTouch'].values())]
    report = dict(key=args.key, rgb=_KEYS.get(args.key), stabilize=args.stabilize, frames=rows,
                  touching=touched, rawTouching=raw_touched, threshold=128, nearTolerance=_NEAR,
                  legend='Raw / baseline / result on dark; overlay / baseline / result on light. Red: alpha lowered; cyan: raised; amber: pale edge; violet: possible lost foreground. Raw touch excludes near-backdrop pixels. All indices zero based.')
    if args.mask:
        report.update(mask=mask_source['name'], maskChannel=args.mask_channel or 'rgba',
                      timingMismatch=any(a['durationMs'] != b['durationMs'] for a, b in zip(source['frames'], mask_source['frames'])))
    else:
        report['baseline'] = 'source' if args.key == 'alpha' else 'hard key'
    _write(out, report)
    return {**summary, 'matte': 'matte.json', 'touchingFrames': len(touched), 'rawTouchingFrames': len(raw_touched),
            'stabilizedPixels': sum(row['stabilizedPixels'] for row in rows)}
