"""Opaque background reduction adapted from Agent Sprite Forge 1.2.1, shared/forge_hibit.py.
https://github.com/0x0funky/agent-sprite-forge/tree/b04eff2879d7197150dc0cc62ced638d3f0ddeb8

MIT License

Copyright (c) 2026 0x0funky

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
"""
import numpy as np
from PIL import Image

_LUMA = np.array([.30, .59, .11], dtype=np.float32)
_SCALE = np.sqrt(_LUMA)


def _closest(points, centers):
    # Preserve float32 distance and first-index ties, even across block boundaries.
    ids = np.empty(len(points), dtype=np.uint8)
    block = 1_048_576 // len(centers)
    for start in range(0, len(points), block):
        rows = points[start:start + block]
        distance = np.square(rows[:, None, 0] - centers[:, 0])
        for channel in (1, 2):
            delta = rows[:, None, channel] - centers[:, channel]
            np.square(delta, out=delta)
            distance += delta
        ids[start:start + block] = distance.argmin(axis=1)
    return ids


def _palette(pixels, limit):
    rng = np.random.default_rng(0)
    height, width = pixels.shape[:2]
    if height * width > 60_000:
        indices = rng.choice(height * width, 60_000, replace=False)
        sample = pixels[indices // width, indices % width] * _SCALE
    else:
        sample = pixels.reshape(-1, 3) * _SCALE
    centers = np.empty((limit, 3), dtype=np.float32)
    centers[0] = sample[rng.integers(len(sample))]
    nearest = np.full(len(sample), np.inf, dtype=np.float32)
    for i in range(1, limit):
        dist = np.square(sample - centers[i - 1]).sum(axis=1)
        np.minimum(nearest, dist, out=nearest)
        total = nearest.sum()
        if not total:
            centers = centers[:i]
            break
        centers[i] = sample[rng.choice(len(sample), p=nearest / total)]

    previous = None
    for _ in range(12):
        labels = _closest(sample, centers)
        if previous is not None and np.array_equal(labels, previous):
            break
        previous = labels
        # Stable grouping keeps the summation order within each cluster.
        groups = sample[labels.argsort(kind='stable')]
        end = 0
        for i, n in enumerate(np.bincount(labels)):
            if n:
                centers[i] = groups[end:end+n].mean(axis=0)
                end += n
    rgb = np.unique(np.rint(centers / _SCALE).clip(0, 255).astype(np.uint8), axis=0)
    return rgb[np.argsort(rgb.astype(np.float32) @ _LUMA, kind='stable')]


def _vote(source, size, palette):
    width, height = size
    h, w = source.shape[:2]
    result = np.empty((height, width), dtype=np.uint8)
    centers = palette * _SCALE
    # Bound the cell histogram independently of the output height and palette size.
    rows = max(1, 1_048_576 // (width * len(palette)))
    cols = np.arange(w, dtype=np.int64) * width // w
    for top in range(0, height, rows):
        bottom = min(top + rows, height)
        first = (top * h + height - 1) // height
        last = (bottom * h + height - 1) // height
        values = source[first:last].reshape(-1, 3) * _SCALE
        ids = _closest(values, centers).reshape(-1, w)
        y = np.arange(first, last, dtype=np.int64) * height // h - top
        bins = y[:, None] * width + cols
        bins *= len(palette)
        bins += ids
        counts = np.bincount(bins.ravel(), minlength=(bottom - top) * width * len(palette))
        result[top:bottom] = counts.reshape(bottom - top, width, -1).argmax(axis=2)
    return result


def _clean(ids, palette):
    colors = palette * _SCALE
    for _ in range(2):
        pad = np.pad(ids.astype(np.int16), 1, constant_values=-1)
        neighbors = (pad[1:-1, 2:], pad[1:-1, :-2], pad[2:, 1:-1], pad[:-2, 1:-1])
        lone = ids != neighbors[0]
        for other in neighbors[1:]:
            lone &= ids != other
        if not lone.any():
            break
        pos = np.nonzero(lone)
        samples = np.stack([n[pos] for n in neighbors])
        votes = np.stack([(samples == v).sum(axis=0, dtype=np.uint8) for v in samples])
        votes[samples < 0] = 0
        winner = np.take_along_axis(samples, votes.argmax(axis=0)[None], axis=0)[0]
        distance = np.linalg.norm(colors[ids[pos]] - colors[winner], axis=1)
        replace = (votes.max(axis=0) >= 2) & (distance < 90)
        if not replace.any():
            break
        ids[pos[0][replace], pos[1][replace]] = winner[replace]


def render_majority(source, crop, size, colors):
    left, top, right, bottom = crop
    if right - left < size[0] or bottom - top < size[1]:
        raise ValueError('--sampling majority needs at least one source pixel per output cell')
    pixels = np.asarray(source)[top:bottom, left:right]
    palette = _palette(pixels, colors)
    ids = _vote(pixels, size, palette)
    original = Image.fromarray(palette[ids])
    _clean(ids, palette)
    return original, Image.fromarray(palette[ids])
