"""Selected pixels and previews for chroma. Loaded only when the command runs."""
from __future__ import annotations

from dataclasses import dataclass
import json
import math

import numpy as np
from PIL import Image, ImageDraw

from art_cut_io import _validate_roi
from color_oklab import hex_to_rgb, rgb_to_oklab


GATES = dict(maxShiftPx=1, minOverlap=.8, maxLightnessDelta=.075, maxChromaDelta=.12)


def _lab(rgb):
    colors, index = np.unique(rgb, axis=0, return_inverse=True)
    return np.array([rgb_to_oklab(c) for c in colors.tolist()])[index.ravel()]


@dataclass
class Region:
    indices: np.ndarray
    rgb: np.ndarray
    alpha: np.ndarray
    lab: np.ndarray
    mean: list
    center: tuple
    box: tuple


def sample(image, selection, root):
    if not isinstance(selection, dict) or not selection or set(selection) - {'box', 'mask'}:
        raise ValueError('Expected a part selection with box [x,y,w,h] or mask PNG')
    box = _validate_roi(selection['box'], image.size) if 'box' in selection else (0, 0, *image.size)
    x, y = box[:2]
    area = image.crop(box) if 'box' in selection else image
    data = np.asarray(area)
    visible = data[:, :, 3] > 0
    if 'mask' in selection:
        if not isinstance(selection['mask'], str) or not selection['mask'].strip():
            raise ValueError('Expected a mask path')
        path = root / selection['mask']
        with Image.open(path, formats=['PNG']) as mask:
            # Pose exports some context masks at integral zoom, with a separate placement box.
            scale = mask.width // area.width if 'box' in selection else 1
            if mask.n_frames != 1 or not scale or mask.size != (area.width * scale, area.height * scale):
                raise ValueError(f'Expected one mask for {area.size} at {path}')
            channel = None
            if 'A' in mask.getbands() or 'transparency' in mask.info:
                channel = mask.convert('RGBA').getchannel('A')
            if channel is None or channel.getextrema() == (255, 255):
                channel = mask.convert('L')
            if scale != 1:
                channel = channel.resize(area.size, Image.Resampling.NEAREST)
            visible &= np.asarray(channel) > 0
    iy, ix = np.nonzero(visible)
    if not len(ix):
        return None
    rgba = data[iy, ix]
    rgb, alpha = rgba[:, :3], rgba[:, 3]
    lab = _lab(rgb)
    ix += x
    iy += y
    bounds = int(ix.min()), int(iy.min()), int(ix.max()) + 1, int(iy.max()) + 1
    return Region(iy * image.width + ix, rgb, alpha, lab, np.average(lab, axis=0, weights=alpha).tolist(),
                  (float(ix.mean()), float(iy.mean())), bounds)


class Palette:
    def __init__(self, path):
        from scipy.spatial import cKDTree
        from art_grid import _colors, _load
        from unify_2d_assets import collect_role_palette

        if path.suffix.lower() == '.json':
            try:
                colors = collect_role_palette(json.loads(path.read_text(encoding='utf-8-sig')), 'actor')
            except (AttributeError, TypeError) as exc:
                raise ValueError('Invalid visual bible palette') from exc
        else:
            colors = [hex_to_rgb(c) for c in _colors(_load(path))]
        if not colors:
            raise ValueError('No usable colors in palette')
        self.rgb = np.asarray(colors, dtype=np.uint8)
        self.lab = np.array([rgb_to_oklab(c) for c in colors])
        self.tree = cKDTree(self.lab)

    def snap(self, target):
        return self.rgb[self.tree.query(target)[1]]


# Inverse OKLab: l' m' s' from Lab, then linear sRGB from LMS.
_LMS = np.array([[1, .3963377774, .2158037573], [1, -.1055613458, -.0638541728],
                 [1, -.0894841775, -1.2914855480]])
_RGB = np.array([[4.0767416621, -3.3077115913, .2309699292], [-1.2684380046, 2.6097574011, -.3413193965],
                 [-.0041960863, -.7034186147, 1.7076147010]])


def _srgb(lab):
    def linear(values):
        return (values @ _LMS.T) ** 3 @ _RGB.T

    def outside(colors):
        return np.any((colors < -1e-6) | (colors > 1.000001), axis=1)

    rgb = linear(lab)
    clip = outside(rgb)
    if clip.any():
        # Reduce chroma along the target hue until in gamut; channel clipping alone changes L.
        trial = lab[clip]
        ab = trial[:, 1:].copy()
        low, high = np.zeros(len(trial)), np.ones(len(trial))
        for _ in range(10):
            mid = (low + high) * .5
            trial[:, 1:] = ab * mid[:, None]
            over = outside(linear(trial))
            high[over] = mid[over]
            low[~over] = mid[~over]
        trial[:, 1:] = ab * low[:, None]
        rgb[clip] = linear(trial)
    rgb = np.clip(rgb, 0, 1)
    return np.rint(np.where(rgb <= .0031308, rgb * 12.92, 1.055 * rgb ** (1 / 2.4) - .055) * 255).astype('uint8')


def _stable(region, neighbors):
    """Only equal-alpha correspondences in near-static, similarly lit material qualify."""
    if not neighbors or any(n is None for n in neighbors):
        return 'no-neighbors', None, None
    keep = np.ones(len(region.indices), dtype=bool)
    matches = []
    for other in neighbors:
        if math.dist(region.center, other.center) > GATES['maxShiftPx']:
            return 'motion', None, None
        idx = np.searchsorted(other.indices, region.indices).clip(max=len(other.indices) - 1)
        overlap = other.indices[idx] == region.indices
        if overlap.sum() < GATES['minOverlap'] * max(len(region.indices), len(other.indices)):
            return 'motion', None, None
        keep &= overlap & (region.alpha == other.alpha[idx])
        matches.append(other.lab[idx])
    # A flash can cover just a handful of pixels inside an otherwise stationary glove.
    for i, first in enumerate(matches):
        for second in (region.lab, *matches[:i]):
            delta = first - second
            keep &= np.abs(delta[:, 0]) <= GATES['maxLightnessDelta']
            keep &= np.sum(delta[:, 1:] ** 2, axis=1) <= GATES['maxChromaDelta'] ** 2
    if not keep.any():
        return 'appearance', None, None
    return 'stable', keep, matches


def process(region, neighbors, row, reference, palette, apply):
    status, keep, matches = _stable(region, neighbors)
    row.update(status=status, pixels=len(region.rgb), before=region.mean, after=region.mean,
               maxLightnessChange=0, bounds=region.box)
    if palette:
        outside = np.any(palette.snap(region.lab) != region.rgb, axis=1)
        row['outsidePaletteBefore'] = row['outsidePaletteAfter'] = int(outside.sum())
    if keep is None:
        return None, None, None
    row['stable'] = int(keep.sum())
    if not apply:
        return keep, None, None
    target = region.lab[keep]
    target[:, 1:] = np.median([target[:, 1:]] + [m[keep, 1:] for m in matches], axis=0)
    if reference is not None:
        # Anchor the part cast without flattening local shades to one color.
        target[:, 1:] += reference[1:] - np.average(target[:, 1:], axis=0, weights=region.alpha[keep])
    if not palette and np.array_equal(target, region.lab[keep]):
        return keep, None, None
    rgb = palette.snap(target) if palette else _srgb(target)
    changed = np.any(rgb != region.rgb[keep], axis=1)
    if not changed.any():
        return keep, None, None
    edits = np.flatnonzero(keep)[changed]
    rgb = rgb[changed]
    diff = _lab(rgb) - region.lab[edits]
    row.update(changed=len(edits), maxLightnessChange=float(np.abs(diff[:, 0]).max()),
               after=(region.mean + (region.alpha[edits] @ diff) / region.alpha.sum()).tolist())
    if palette:
        row['outsidePaletteAfter'] -= int(outside[edits].sum())
    return keep, edits, rgb


class Preview:
    """One tile per playback slot, with a common enlargement for the before/after pair."""
    def __init__(self, count, apply):
        self.apply = apply
        self.columns = min(count, 4)
        self.width = 300 if apply else 204
        self.board = Image.new('RGB', (max(360, self.columns * self.width), 28 + 125 * math.ceil(count / self.columns)), '#17202b')
        self.draw = ImageDraw.Draw(self.board)
        self.draw.text((6, 6), ('Original / Candidate / ' if apply else 'Original / ') +
                       'Mask: grey protected, mint stable, gold edited', fill='#e1e4ea')

    def add(self, row, image=None, region=None, stable=None, edits=None, pixels=None):
        index = row['index']
        x, y = index % self.columns * self.width + 4, 28 + 125 * (index // self.columns)
        title = f"#{index}  {row['status']}  {row['stable']} px"
        if self.apply:
            title += f"   {row['changed']} edited"
        self.draw.text((x, y), title, fill='#ffce78' if row['changed'] else '#bac9de')
        if region is None:
            return
        left, top, right, bottom = region.box
        before = image.crop(region.box)
        w, h = before.size
        scale = 94 / max(w, h)
        size = max(1, round(w * scale)), max(1, round(h * scale))
        marked = np.zeros((h, w, 4), dtype='uint8')
        iy, ix = np.divmod(region.indices, image.width)
        iy -= top
        ix -= left
        marked[iy, ix] = (135, 146, 168, 255)
        if stable is not None:
            marked[iy[stable], ix[stable]] = (82, 219, 182, 255)
        if edits is not None:
            marked[iy[edits], ix[edits]] = (253, 188, 75, 255)
        tiles = [before]
        if self.apply:
            tiles.append(Image.fromarray(pixels[top:bottom, left:right]) if pixels is not None else before)
        tiles.append(Image.fromarray(marked))
        for tile in tiles:
            self.draw.rectangle((x, y + 18, x + 94, y + 112), fill='#384352')
            zoom = tile.resize(size, Image.Resampling.NEAREST)
            self.board.paste(zoom, (x + (94 - size[0]) // 2, y + 18 + (94 - size[1]) // 2), zoom)
            x += 98
