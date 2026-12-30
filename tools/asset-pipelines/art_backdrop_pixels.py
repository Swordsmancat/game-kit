"""Depth restraint, light protection and deterministic color reduction for backdrop."""
from __future__ import annotations

import numpy as np
from PIL import Image
from scipy.ndimage import binary_erosion, gaussian_filter, uniform_filter
from scipy.spatial import cKDTree


def _luma(rgb):
    return rgb @ np.array([.2126, .7152, .0722], dtype=np.float32)


def _ramp(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def _stage(shape, box):
    """Feather a broad playing area, never trace a halo around the silhouette."""
    h, w = shape
    y, x = np.ogrid[:h, :w]
    if box is None:
        return _ramp(1 - abs((y.astype('f') + .5) / h - .62) / .22)
    left, top, width, height = box
    dx = abs(x.astype('f') + .5 - left - width / 2) - width / 2
    dy = abs(y.astype('f') + .5 - top - height / 2) - height / 2
    return 1 - _ramp((np.maximum(dx, dy) - .08 * height) / max(2, .65 * height))


def _grade(rgb, actor, box, args, lights):
    y = _luma(rgb)
    h, w = y.shape
    # Larger bright pools are typically light sources. A lone glint on a tile or
    # a reflection behind the actor should receive much less protection.
    light = _ramp((y - 122) / 85)
    density = uniform_filter(light, size=max(3, 2 * (min(h, w) // 90) + 1))
    stage = _stage(y.shape, box)
    light = np.maximum(_ramp(density / .25), light * .37) * args.lights
    light *= 1 - args.stage * stage
    for x, row, width, height in lights:
        light[row:row + height, x:x + width] = 1

    # This is a screen-space heuristic for side views. Give quiet upper planes
    # less texture while keeping strong silhouettes and the deck below them.
    upper = _ramp((.8 - np.arange(h, dtype='f')[:, None] / h) / .22)
    broad = gaussian_filter(rgb, (3, 3, 0))
    flat = 1 - _ramp(np.abs(_luma(broad) - y) / 52)
    far = upper * (.38 + .62 * flat)
    quiet = np.maximum(far * args.far, stage * args.stage) * (1 - light)
    local = gaussian_filter(rgb, (.78, .78, 0))
    # Steepen the step at a material edge instead of sharpening its texture.
    amount = (.90 - 1.18 * args.detail - .13 * (1 - flat)) * (1 - light) + quiet * .58
    reduced = rgb + (local - rgb) * np.minimum(1, amount)[..., None]
    reduced += (broad - reduced) * (quiet * .43)[..., None]
    if box and args.stage:
        # Match the material behind the actor across the play band. A local
        # lift restricted to the actor's rectangle leaves a conspicuous patch.
        pixels = np.asarray(actor)
        solid = pixels[..., 3] >= 128
        edge = solid & ~binary_erosion(solid)
        if edge.any():
            rim = np.median(_luma(pixels[edge, :3]))
            sign = 1 if rim < 128 else -1
            left, top, width, height = box
            sample = np.median(broad[max(0, top):top + height, max(0, left):left + width], axis=(0, 1))
            similar = 1 - _ramp((abs(broad - sample).max(axis=2) - 12) / 48)
            distance = abs((np.arange(h, dtype='f')[:, None] + .5 - top) / height - .5)
            band = similar * (1 - _ramp((distance - .48) / 1.1))
            lift = np.clip(50 - sign * (_luma(broad) - rim), 0, 25)
            lift *= .42 + .58 * _ramp((y if sign == 1 else 255 - y) / 23)
            reduced += (sign * lift * band * args.stage * (1 - light))[..., None]
    return np.clip(reduced, 0, 255), (far, stage, light)


def _index(rgb, colors, light, protected, *, area):
    """Fit a weighted histogram, then map unbinned pixels without dither."""
    # Use a separate luminance axis to keep the values of the planes distinct.
    space = np.array([[.42, .76, .18], [.59, 0, -.59], [-.35, .70, -.35]], dtype='f').T
    pixels = rgb.reshape(-1, 3)
    # Four-level bins separate close dark planes in area mode. Each pixel
    # then counts once, even in a light box. Explicit reserved inks stay fixed.
    bits = 6 if area else 5
    bins = (pixels.astype(np.int32) >> (8 - bits)) @ [1 << (2 * bits), 1 << bits, 1]
    weight = None if area else 1 + 4 * light.ravel()
    masses = np.bincount(bins, weight)
    used = masses > 0
    points = np.stack([np.bincount(bins, c if area else weight * c)[used] for c in pixels.T], axis=1) / masses[used, None]
    # Sublinear area weighting prevents a large sky from consuming the ramps
    # needed by a small saturated sign, without giving noise equal priority.
    weights = masses[used] if area else masses[used] ** .72
    values = points @ space
    fixed = len(protected)
    count = min(colors, len(points) + fixed)
    palette = np.empty((count, 3))
    priority = weights ** (.5 if area else .43)
    nearest = np.full(len(points), np.inf)
    seed = weights.argmax()
    for i in range(count):
        palette[i] = protected[i] if i < fixed else points[seed]
        delta = values - (palette[i] @ space if i < fixed else values[seed])
        np.minimum(nearest, np.einsum('ij,ij->i', delta, delta), out=nearest)
        seed = (nearest * priority).argmax()
    for _ in range(12 if area else 7):
        ids = cKDTree(palette @ space).query(values)[1]
        total = np.bincount(ids, weights, minlength=count)
        active = total > 0
        active[:fixed] = False
        if not active.any():
            break
        for i in range(3):
            sums = np.bincount(ids, weights * points[:, i], minlength=count)
            palette[active, i] = sums[active] / total[active]
    palette = palette.round().astype('uint8')
    ids = cKDTree(palette @ space).query(pixels @ space)[1].astype('uint8').reshape(light.shape)
    return palette, ids


def _clean(ids, palette, regions, args, fixed):
    """Merge weak singletons into a supported neighbor. Keep connected lines."""
    far, stage, light = regions
    padded = np.pad(ids, 1, mode='edge')
    neighbors = [padded[i:i + ids.shape[0], j:j + ids.shape[1]]
                 for i in range(3) for j in range(3) if (i, j) != (1, 1)]
    support = np.zeros(ids.shape, dtype='uint8')
    for other in neighbors:
        support += ids == other
    quiet = np.maximum(args.far * far, stage * args.stage)
    at = np.nonzero((support == 0) | ((support == 1) & (quiet > .48)))
    samples = np.stack([n[at] for n in neighbors])
    votes = np.zeros(samples.shape[1], dtype='uint8')
    winner = np.zeros_like(votes)
    for candidate in samples:
        count = (samples == candidate).sum(axis=0, dtype='uint8')
        np.copyto(winner, candidate, where=count > votes)
        np.maximum(votes, count, out=votes)
    delta = np.abs(palette[ids[at]].astype('i') - palette[winner]).max(axis=1)
    limit = (60 + 65 * quiet[at] - 30 * args.detail) * (1 - .84 * light[at])
    merge = (votes >= 3 + support[at]) & (delta < limit) & (light[at] < 1)
    if fixed:
        merge &= ids[at] >= fixed
    ids[at] = np.where(merge, winner, ids[at])


def _levels(image, regions):
    y = _luma(np.asarray(image))
    detail = abs(y - uniform_filter(y, size=3))
    far, stage, light = regions
    return dict(farDetail=round(float(np.average(detail, weights=far)), 3),
                stageDetail=round(float(np.average(detail, weights=np.broadcast_to(stage, y.shape))), 3),
                lightPeak=round(float(y[light > .5].max()), 3) if (light > .5).any() else None)


def _illuminate(rgb, light, glows):
    # Work only inside the light bounds, before indexing. A bright core leaves less
    # room for added light, so the relief of a lampshade survives the highlight.
    height, width = light.shape
    for glow in glows:
        x, y = glow['center']
        rx, ry = glow['radii']
        area = np.s_[max(0, y-ry):min(height, y+ry+1), max(0, x-rx):min(width, x+rx+1)]
        yy, xx = np.ogrid[area]
        distance = ((xx-x).astype('f')/rx)**2 + ((yy-y).astype('f')/ry)**2
        falloff = np.maximum(0, 1-distance)**2 / (1 + 4*distance)
        energy = falloff * glow['power']
        pixels = rgb[area]
        pixels += (1 - pixels / 255) * energy[..., None] * np.asarray(glow['rgb'], dtype='f')
        np.maximum(light[area], energy, out=light[area])


def reduce_scene(original, actor, box, args, lights, glows, protected, patch):
    native = np.asarray(original, dtype='f')
    rgb, regions = _grade(native, actor, box, args, lights)
    if args.relief:
        # Retain coherent edges at two scales, not isolated texture or a bright rim.
        mid = gaussian_filter(native, (1.1, 1.1, 0))
        delta = mid - gaussian_filter(mid, (3.5, 3.5, 0))
        support = _ramp((np.abs(_luma(delta)) - 2) / 12)
        strength = args.relief * support * (1 - args.stage * regions[1]) * (1 - regions[2])
        rgb += (native - rgb + np.clip(delta, -14, 14)) * strength[..., None]
        np.clip(rgb, 0, 255, out=rgb)
    _illuminate(rgb, regions[2], glows)
    palette, ids = _index(rgb, args.colors, regions[2], protected, area=args.palette_fit == 'area')
    _clean(ids, palette, regions, args, len(protected))
    return finish_scene(original, Image.fromarray(palette[ids]), box, args.colors, patch, regions)


def finish_scene(original, scene, box, limit, patch, regions=None):
    if regions is None:
        shape = (scene.height, scene.width)
        upper = np.arange(scene.height)[:, None] < .6 * scene.height
        regions = np.broadcast_to(upper, shape), _stage(shape, box), np.broadcast_to(False, shape)
    if patch is not None:
        scene.paste(patch, mask=patch)
    colors = scene.getcolors(limit)
    if colors is None:
        raise ValueError('Painted scene exceeds --colors. Reuse the background palette or free a color')
    checks = dict(colorsUsed=len(colors), original=_levels(original, regions),
                  adjusted=_levels(scene, regions))
    return scene, checks


def silhouette(world, matte):
    """Sample actual composited luma across each in-frame silhouette edge."""
    solid = np.asarray(matte) >= 128
    y = _luma(np.asarray(world))
    delta = np.concatenate([abs(np.diff(y, axis=axis)[np.diff(solid, axis=axis)]) for axis in (0, 1)])
    if not delta.size:
        return None
    return dict(edges=int(delta.size), meanLumaDelta=round(float(delta.mean()), 3),
                weakFraction=round(float(np.mean(delta < 255 * .12)), 4))
