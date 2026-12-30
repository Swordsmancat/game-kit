"""Infer periodic pixel edges and sample the interiors of locally displaced cells."""
from __future__ import annotations

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, maximum_filter1d


def _visible(rgba):
    # Ignore hidden RGB in the edge detector, but keep the original bytes for sampling.
    value = rgba.astype(np.float32)
    value[..., :3] *= value[..., 3:] / 255
    return value


def fixed_axis(length, pitch, phase):
    if not 1 <= pitch <= length or not 0 <= phase < pitch:
        raise ValueError('Expected pitch within the image and 0 <= phase < pitch')
    return dict(pitch=pitch, phase=phase, lines=[0, *range(phase or pitch, length, pitch), length])


def fixed_grid(size, pitch, phase=(0, 0)):
    x, y = (fixed_axis(*axis) for axis in zip(size, pitch, phase, strict=True))
    return dict(x=x, y=y, offsets=[])


def _axis(value, *, inside_replica=False):
    """X edge coordinates are pixel *boundaries*, with the first possible change at 1."""
    d = np.abs(np.diff(value, axis=1)).max(axis=2)
    coords = np.flatnonzero(d.any(axis=0)) + 1
    if coords.size >= 4:
        # Exact replication has no off-grid transitions. GCD avoids a Fourier harmonic
        # winning the tie, including after a crop that changes the first cell's phase.
        step = int(np.gcd.reduce(np.diff(coords)))
        if step > 1:
            return dict(fixed_axis(value.shape[1], step, int(coords[0] % step)),
                        confidence='exact', coherence=1.0), None

    strong = d >= 24
    # A clean pixel drawing can have a coarser rhythm too, with deliberate
    # single-pixel accents. Only question exact replication when most changes
    # on the smaller canvas are sub-threshold shading or noise on BOTH axes.
    if inside_replica and 2 * np.count_nonzero(strong) >= np.count_nonzero(d):
        return dict(confidence='low', reason='sharp native detail'), None
    peaks = strong & (d >= maximum_filter1d(d, 3, axis=1))
    rows, cols = np.nonzero(peaks)
    cols += 1
    length = value.shape[1]
    if np.unique(cols).size < 7 or length < 14:
        return dict(confidence='low', reason='too few repeated edges'), None

    # Zero-padding resolves fractional pitches. Square-root weights limit the influence
    # of a single strong silhouette relative to the weaker interior detail.
    weights = np.sqrt(d[peaks])
    signal = np.bincount(cols, weights, minlength=length)
    n = 16 * length
    spectrum = np.fft.rfft(signal, n)
    start = int(np.ceil(n / min(length / 6, 64)))
    # A harmonic may be stronger than the fundamental when regions drift. Weight
    # each frequency by how often a run of that width actually occurs on a scanline.
    gaps = np.diff(cols)[np.diff(rows) == 0]
    counts = np.r_[0, np.cumsum(np.bincount(gaps, minlength=length))]
    periods = n / np.arange(start, len(spectrum))
    runs = counts[(periods * 1.23).astype(int) + 1] - counts[np.ceil(periods * .77).astype(int)]
    support = runs / max(1, gaps.size)
    best = int(np.argmax(np.abs(spectrum[start:]) * np.minimum(1, support / .25)))
    adjacent = float(support[best])
    k = start + best
    pitch = n / k
    phase = -np.angle(spectrum[k]) * pitch / (2 * np.pi)
    coherence = abs(spectrum[k]) / signal.sum()
    sharp = float(d[peaks].sum() / d[d >= 8].sum())
    # Independent checks rule out broad gradients, isolated line pairs and smooth
    # textures with a strong low-frequency pattern. Scores are evidence, not odds.
    checks = [(coherence >= .2, 'weak phase agreement'), (adjacent >= .2, 'few one-cell runs'),
              (sharp >= max(.42, 1.6 / pitch), 'soft transitions'), (np.ptp(cols) >= pitch * 5, 'short edge span')]
    reasons = [reason for passed, reason in checks if not passed]
    # Keep the canvas extent. Include partial cells when at least half is present.
    lines = np.rint(phase + pitch * np.arange(round((length - phase) / pitch) + 1)).astype(int)
    lines[0], lines[-1] = 0, length
    info = dict(pitch=round(pitch, 6), phase=round(float(phase % pitch), 6),
                lines=lines.tolist(), coherence=round(float(coherence), 4),
                adjacentRuns=round(adjacent, 4), sharpness=round(sharp, 4),
                confidence='low' if reasons else 'estimated')
    if reasons:
        info['reason'] = ', '.join(reasons)
    return info, (rows, cols, weights)


def _shift(edges, x, y):
    """Average signed edge residuals near each cell, allowing different shifts per row."""
    if edges is None:
        return np.zeros((len(y) - 1, len(x) - 1), np.int32)
    rows, cols, weights = edges
    boundary = np.searchsorted(x[1:] + x[:-1], 2 * cols)
    index = np.searchsorted(y[1:], rows, side='right') * len(x) + boundary

    def spread(values):
        sums = np.bincount(index, values, minlength=(len(y) - 1) * len(x))
        nearby = gaussian_filter(sums.reshape(-1, len(x)), .85)
        return nearby[:, 1:] + nearby[:, :-1]

    # A small zero-shift prior suppresses extrapolation into regions with no edges.
    offset = spread(weights * (cols - x[boundary])) / (spread(weights) + 2)
    limit = np.diff(x) // 3
    return np.rint(offset).clip(-limit, limit).astype(np.int32)


def detect(rgba):
    value = _visible(rgba)
    ax, ex = _axis(value)
    ay, ey = _axis(value.transpose(1, 0, 2))
    grid = dict(x=ax, y=ay, offsets=[])
    if 'low' in (ax['confidence'], ay['confidence']):
        return 'unresolved', grid
    if ex is None and ey is None:
        sx, sy = ax['pitch'], ay['pitch']
        if ax['phase'] or ay['phase'] or value.shape[1] % sx or value.shape[0] % sy:
            return 'exact', grid
        # Fit once on the unreplicated pixels. Crops and one-axis evidence
        # cannot supersede a complete exact grid.
        reduced = value[::sy, ::sx]
        ax, ex = _axis(reduced, inside_replica=True)
        if ax['confidence'] != 'estimated':
            return 'exact', grid
        ay, ey = _axis(reduced.transpose(1, 0, 2), inside_replica=True)
        if ay['confidence'] != 'estimated':
            return 'exact', grid
        grid = dict(x=ax, y=ay, offsets=[], replication=[sx, sy])
    x, y = np.asarray(ax['lines']), np.asarray(ay['lines'])
    dx = _shift(ex, x, y).ravel()
    dy = _shift(ey, y, x).T.ravel()
    if 'replication' in grid:
        # Persist all positions in source pixels, including when locked to
        # a later frame with no useful edges of its own.
        for axis, factor in zip((ax, ay), grid['replication']):
            axis['pitch'] = round(axis['pitch'] * factor, 6)
            axis['phase'] = round(axis['phase'] * factor, 6)
            axis['lines'] = [p * factor for p in axis['lines']]
        dx *= sx
        dy *= sy
    changed = np.flatnonzero((dx != 0) | (dy != 0))
    # Sparse records hold the row-major 1x index and signed source-pixel shifts.
    grid['offsets'] = np.column_stack((changed, dx[changed], dy[changed])).tolist()
    return 'estimated', grid


def _samples(lines, pitch, offsets, step):
    start = lines[:-1]
    end = lines[1:] - 1
    center = (start + end) // 2 + offsets
    # Each distinct input pixel gets one vote, regardless of magnification.
    radius = min(2, int(pitch // (6 * step)))
    return (center[..., None] + np.arange(-radius, radius + 1) * step).clip(start[..., None], end[..., None])


def sample(rgba, grid):
    x, y = (np.asarray(grid[key]['lines']) for key in 'xy')
    size = len(y) - 1, len(x) - 1
    rx, ry = grid.get('replication', (1, 1))
    dx = dy = 0
    if grid['offsets']:
        records = np.asarray(grid['offsets'])
        if records.ndim != 2 or records.shape[1] != 3 or records.dtype.kind != 'i':
            raise ValueError('Expected integer offset triples [index, dx, dy]')
        ids, sx, sy = records.T
        if ids.min() < 0 or ids.max() >= np.prod(size) or np.any(np.diff(ids) <= 0):
            raise ValueError('Expected unique ordered offsets inside the master grid')
        if (rx > 1 and (sx % rx).any()) or (ry > 1 and (sy % ry).any()):
            raise ValueError('Sample shift does not align with the replication scale')
        for steps, shifts in ((np.diff(x)[ids % size[1]], sx), (np.diff(y)[ids // size[1]], sy)):
            if np.any((shifts < -(steps // 3)) | (shifts > steps // 3)):
                raise ValueError('Sample shift exceeds a third of its cell')
        dx, dy = np.zeros((2, *size), np.int32)
        dx.flat[ids], dy.flat[ids] = sx, sy
    xs = _samples(x, grid['x']['pitch'], dx, rx)
    ys = _samples(y[:, None], grid['y']['pitch'], dy, ry)
    if xs.shape[-1] == ys.shape[-1] == 1:
        return rgba[ys[..., 0], xs[..., 0]]
    interior = rgba[ys[..., :, None], xs[..., None, :]]
    # Odd windows have a true median and retain single-cell contrast. Transparent
    # samples must not tint visible edge pixels with arbitrary hidden RGB.
    result = np.median(interior, axis=(-3, -2)).astype(np.uint8)
    mixed = (interior[..., 3].min(axis=(-2, -1)) == 0) & (result[..., 3] > 0)
    if mixed.any():
        cells = interior[mixed]
        rgb = np.where(cells[..., 3:] == 0, np.nan, cells[..., :3])
        result[mixed, :3] = np.nanmedian(rgb, axis=(1, 2))
    return result


def diagnostics(rgba, grid, result, out):
    """Show fitted boundaries and a visible-channel residual on the source canvas."""
    overlay = Image.new('RGB', (rgba.shape[1], rgba.shape[0]), '#c6ccd4')
    source = Image.fromarray(rgba)
    overlay.paste(source, mask=source.getchannel('A'))
    draw = ImageDraw.Draw(overlay, 'RGBA')
    x, y = (grid[key].get('lines', []) for key in 'xy')
    tint = (255, 148, 24, 90) if result is None else (0, 154, 187, 88)
    for col in x[1:-1]:
        draw.line((col, 0, col, overlay.height), tint)
    for row in y[1:-1]:
        draw.line((0, row, overlay.width, row), tint)
    for index, dx, dy in grid['offsets']:
        j, i = divmod(index, len(x) - 1)
        draw.point(((x[i] + x[i + 1] - 1) // 2 + dx, (y[j] + y[j + 1] - 1) // 2 + dy), '#ff4276')
    overlay.save(out / 'overlay.png')
    if result is None:
        return {}
    xx = np.repeat(np.arange(len(x) - 1), np.diff(x))
    yy = np.repeat(np.arange(len(y) - 1), np.diff(y))
    error = np.abs(_visible(rgba) - _visible(result)[np.ix_(yy, xx)]).max(axis=2)
    Image.fromarray(error.round().astype(np.uint8)).save(out / 'difference.png')
    return dict(maxVisibleError=float(error.max()), pixelsOver12=int(np.count_nonzero(error > 12)))
