"""Learn an ink set and sample a representative source color per native cell."""
from __future__ import annotations

import numpy as np
from scipy import ndimage as ndi
from scipy.optimize import linear_sum_assignment
from scipy.sparse import csr_matrix
from scipy.spatial import cKDTree
from scipy.spatial.distance import cdist

from art_chroma_pixels import _lab, _srgb
from color_oklab import rgb_to_hex


def _histogram(rgb, budget):
    # Keep authored low-color sprites exact, including two colors in the same 5-bit bin.
    packed = rgb[:, 0].astype(np.int32) << 16 | rgb[:, 1].astype(np.int32) << 8 | rgb[:, 2]
    codes, inverse, counts = np.unique(packed, return_inverse=True, return_counts=True)
    samples = ((codes[:, None] >> [16, 8, 0]) & 255).astype(np.uint8)
    inverse = inverse.ravel()
    if len(codes) <= budget:
        return samples, counts, inverse
    # Collapse near-duplicate paint and compression noise before fitting the palette.
    bins = ((codes >> 9) & 0x7c00) | ((codes >> 6) & 0x3e0) | ((codes >> 3) & 31)
    mass = np.bincount(bins, counts)
    used = mass > 0
    means = np.column_stack([np.bincount(bins, counts * channel)[used] / mass[used] for channel in samples.T])
    lookup = np.cumsum(used) - 1
    return means.round().astype(np.uint8), mass[used], lookup[bins][inverse]


def _inks(rgb, budget, protected):
    samples, mass, inverse = _histogram(rgb, budget)
    lab = _lab(samples)
    fixed = len(protected)
    if len(samples) <= budget and not protected:
        return lab, samples, inverse
    # An existing ink can be locked without consuming another palette slot.
    exact = dict.fromkeys(protected)
    if len(samples) <= budget:
        exact.update(dict.fromkeys(map(tuple, samples)))
    if len(samples) <= budget and len(exact) <= budget:
        palette = np.asarray(list(exact), np.uint8)
    else:
        # Farthest-point seeds consider chroma and sublinear area. A small, distinct
        # hue can claim a slot before the eighth shade of a large neutral surface.
        weight = mass ** .28 * (1 + 4 * np.linalg.norm(lab[:, 1:], axis=1))
        seeds = list(_lab(np.asarray(protected))) if fixed else [lab[mass.argmax()]]
        distance = cKDTree(seeds).query(lab)[0] ** 2
        while len(seeds) < budget and distance.max() > .01 ** 2:
            seed = lab[np.argmax(distance * weight)]
            seeds.append(seed)
            distance = np.minimum(distance, np.square(lab - seed).sum(axis=1))
        centers = np.asarray(seeds)
        for _ in range(10):
            assignment = cKDTree(centers).query(lab)[1]
            area = np.bincount(assignment, mass, minlength=len(centers))
            moving = area > 0
            moving[:fixed] = False
            if not moving.any():
                break
            sums = np.column_stack([np.bincount(assignment, mass * axis, minlength=len(centers)) for axis in lab.T])
            delta = sums[moving] / area[moving, None] - centers[moving]
            centers[moving] += delta
            if np.abs(delta).max() < .001:
                break
        palette = _srgb(centers)
        if fixed:
            palette[:fixed] = protected
    colors = _lab(palette)
    return colors, palette, cKDTree(colors).query(lab)[1][inverse]


def anchors(rgb, cells, protected):
    """Lock one distinct source-supported cell per swatch, including subpixel accents."""
    if not protected:
        return {}
    # A hand-picked RGB may vary slightly across a painted patch. Prefer exact
    # hits, then the strongest similar patch. Never paint an absent color at random.
    packed = rgb[:, 0].astype(np.int32) << 16 | rgb[:, 1].astype(np.int32) << 8 | rgb[:, 2]
    candidates = []
    tree = None
    for color, target in zip(protected, _lab(np.asarray(protected))):
        r, g, b = color
        exact = packed == (r << 16 | g << 8 | b)
        if exact.any():
            support = np.bincount(cells[exact])
        else:
            if tree is None:
                samples, _, inverse = _histogram(rgb, 0)
                tree = cKDTree(_lab(samples))
            nearby = tree.query_ball_point(target, .045)
            if not nearby:
                raise ValueError(f'--protect {rgb_to_hex(color)} has no visible source match within 0.045 OKLab')
            weights = np.zeros(len(samples))
            weights[nearby] = 1 / (1 + np.square((tree.data[nearby] - target) / .015).sum(axis=1))
            support = np.bincount(cells, weights[inverse])
        # At most P-1 other protected swatches can compete for our best P cells.
        top = np.flatnonzero(support)
        if top.size > len(protected):
            top = top[np.argpartition(-support[top], len(protected) - 1)[:len(protected)]]
        candidates.append((top, support[top]))
    options = np.unique(np.concatenate([ids for ids, _ in candidates]))
    score = np.full((len(protected), len(options)), -float(len(protected)))
    for i, (ids, values) in enumerate(candidates):
        score[i, np.searchsorted(options, ids)] = values / values.max()
    rows, columns = linear_sum_assignment(score, maximize=True)
    if len(rows) < len(protected) or (score[rows, columns] < 0).any():
        raise ValueError('Protected accents share too few native cells. Increase --height or use fewer --protect colors')
    return dict(zip(options[columns].tolist(), rows.tolist()))


def _contour(choice, mask, cells, index, lightness):
    # Recover fine outline ink that landed partly on the discarded side of
    # an edge. Leave single-cell cords and hair in their own body colors.
    inner = ndi.binary_erosion(mask)
    edge = mask & ~inner & ndi.binary_dilation(inner)
    # A two-cell stem at a junction has interior pixels at its ends only.
    for axis in (0, 1):
        thin = ~ndi.maximum_filter1d(inner, 3, axis=axis, mode='constant')
        edge &= ~(thin & ndi.minimum_filter1d(mask, 3, axis=1-axis, mode='constant'))
    if not edge.any():
        return
    hist = csr_matrix((np.ones(len(cells), np.int32), (cells, index)), shape=(mask.size, len(lightness)))
    border = np.flatnonzero(edge)
    outside = np.pad(~mask, 1).ravel()
    y, x = np.unravel_index(border, mask.shape)
    padded = (y + 1) * (mask.shape[1] + 2) + x + 1
    counts = hist[border]
    for step, offset in ((1, 1), (-1, -1), (mask.shape[1], mask.shape[1]+2), (-mask.shape[1], -mask.shape[1]-2)):
        include = outside[padded + offset]
        counts = counts + hist[np.where(include, border + step, border)].multiply(include[:, None])
    order = lightness.argsort()
    for start in range(0, len(border), 4096):
        part = slice(start, start + 4096)
        cumulative = counts[part, :][:, order].toarray().cumsum(axis=1)
        choice[border[part]] = order[(cumulative >= .15 * cumulative[:, -1:]).argmax(axis=1)]


def sample(rgb, cells, offsets, mask, budget, protected, locked):
    lab, palette, index = _inks(rgb, budget, protected)
    visible = np.flatnonzero(mask)
    choice = np.zeros(mask.size, np.int32)
    if offsets is None:
        choice[cells] = index
    else:
        # Near shades vote together, with extra weight at the center of each
        # cell. Only colors actually present in the cell can win its body vote.
        hist = csr_matrix((np.exp(-4 * offsets), (cells, index)), shape=(mask.size, len(lab)))
        kernel = np.exp(-.5 * np.square(cdist(lab, lab) / .07))
        vivid = 1 + 4 * np.linalg.norm(lab[:, 1:], axis=1)
        for start in range(0, len(visible), 4096):
            ids = visible[start:start+4096]
            counts = hist[ids].toarray()
            votes = (counts @ kernel) ** .7 * counts ** .3 * vivid
            choice[ids] = votes.argmax(axis=1)
        _contour(choice, mask, cells, index, lab[:, 0])
    for cell, ink in locked.items():
        choice[cell] = ink
    rgba = np.zeros((*mask.shape, 4), np.uint8)
    rgba[mask, :3] = palette[choice[visible]]
    rgba[mask, 3] = 255
    used = dict.fromkeys(rgb_to_hex(palette[i]) for i in np.unique(choice[visible]))
    return rgba, list(used)
