"""Generate pixel textures separately from the shared corner contour."""
from __future__ import annotations

import random

import numpy as np
from PIL import Image, ImageColor, ImageDraw


def _paving(size):
    # Duplicate the periodic sample at either end. Joints running through an
    # edge stay in place across variants; only chips on the stone faces vary.
    period = size - 1
    rows, cols = max(2, round(period / 6)), max(1, round(period / 10))
    texture = Image.new('L', (size, size))
    pixels = texture.load()
    for y in range(size):
        row, v = divmod((y + 2) % period * rows, period)
        shift = period * (row * 3 + 1) // (cols * 5)
        for x in range(size):
            col, u = divmod((x + shift) % period * cols, period)
            if u < cols or v < rows:
                continue
            if u < 2 * cols and (v < 2 * rows or v >= period - rows):
                continue
            if v < 2 * rows:
                pixels[x, y] = 4 if (row + col) % 3 else 3
            elif v >= period - rows or u >= period - cols:
                pixels[x, y] = 1
            else:
                pixels[x, y] = 2
    return texture


def _texture(kind, size, rng, paving):
    if kind == 'stone':
        image = paving.copy()
        for _ in range(size * size // 14):
            x, y = rng.randrange(1, size-2), rng.randrange(1, size-1)
            if image.getpixel((x, y)) == 2:
                tone = rng.choice([1, 3, 3])
                image.putpixel((x, y), tone)
                if image.getpixel((x+1, y)) == 2:
                    image.putpixel((x+1, y), tone)
        return image

    image = Image.new('L', (size, size), 2)
    draw = ImageDraw.Draw(image)
    for _ in range(max(3, size * size // 62)):
        x, y = rng.randrange(3, size-3), rng.randrange(3, size-3)
        if kind == 'grass':
            if rng.random() < .35:
                draw.ellipse((x-2, y-1, x+2, y+1), fill=1)
                draw.line((x-1, y-1, x+1, y-1), fill=2)
            else:
                draw.line((x-1, y+1, x+1, y+1), fill=1)
                draw.line((x, y, x-1, y-2), fill=3)
                draw.line((x+1, y, x+2, y-1), fill=3)
                if rng.random() < .13:
                    draw.line((x-1, y-2, x, y-2), fill=4)
                    draw.point((x, y+1), fill=0)
        elif kind == 'water':
            width = rng.randint(1, min(5, x-1, size-x-2))
            tone = 1 if rng.random() < .45 else 3
            draw.line((x-width, y, x+width-1, y), fill=tone)
            draw.line((x, y-1, x+width, y-1), fill=tone)
            if tone == 3 and rng.random() < .45:
                draw.line((x-1, y, x, y), fill=4)
        else:
            draw.line((x-1, y, x+1, y), fill=rng.choice([1, 3]))
            draw.point((x-2, y+1), fill=rng.choice([0, 4]))
    return image


def _dilate(mask):
    result = mask.copy()
    result[1:] |= mask[:-1]
    result[:-1] |= mask[1:]
    result[:, 1:] |= mask[:, :-1]
    result[:, :-1] |= mask[:, 1:]
    return result


class Painter:
    def __init__(self, plan):
        self.plan = plan
        size = plan['tileSize']
        # The two rings of a bank can see two pixels into a neighbouring
        # terrain. Clamp that support to the shared edge, not the far vertices.
        axis = np.clip((np.arange(size) - 2) / (size - 5), 0, 1)
        u, v = np.meshgrid(axis, axis)
        bubble = 16 * u * v * (1-u) * (1-v)
        u += bubble * np.sin(v * 2 * np.pi) / size
        v += bubble * np.sin(u * 2 * np.pi) / size
        self.weights = np.stack([(1-u)*(1-v), u*(1-v), u*v, (1-u)*v])
        self.center = .16 * bubble
        self.key = None
        self.textures = {}
        self.paving = None

    def _shape(self, key):
        # Interpolate one indicator per terrain, not the numeric material IDs.
        # In an alternating saddle connect the first material in lexical order
        # through the centre, so opposite shores never meet at a single pixel.
        symbols = sorted(set(key))
        scores = np.stack([self.weights[[c == k for c in key]].sum(axis=0) for k in symbols])
        if key[:2] == key[2:] and len(symbols) == 2:
            scores[0] += self.center
        labels = scores.argmax(axis=0)
        rim = np.zeros(labels.shape, bool)
        vertical = labels[:-1] != labels[1:]
        horizontal = labels[:, :-1] != labels[:, 1:]
        rim[1:] |= vertical
        rim[:-1] |= vertical
        rim[:, 1:] |= horizontal
        rim[:, :-1] |= horizontal
        self.bank = _dilate(rim)
        self.masks = [(k, labels == i) for i, k in enumerate(symbols)]
        self.rings = np.where(rim, 5, 6)
        self.key = key

    def paint(self, key, variant):
        if key != self.key:
            self._shape(key)
        size = self.plan['tileSize']
        tile = np.empty((size, size, 3), np.uint8)
        for k, mask in self.masks:
            if (k, variant) not in self.textures:
                mat = self.plan['materials'][k]
                if mat['texture'] == 'stone' and self.paving is None:
                    self.paving = _paving(size)
                rng = random.Random(f"{self.plan['seed']}:{k}:{variant}")
                texture = _texture(mat['texture'], size, rng, self.paving)
                palette = np.array([ImageColor.getrgb(c) for c in mat['colors'] + mat['rim']], np.uint8)
                self.textures[k, variant] = np.asarray(texture), palette
            texture, palette = self.textures[k, variant]
            tones = np.where(self.bank, self.rings, texture)
            tile[mask] = palette[tones[mask]]
        return tile, self.bank


def review(topology, atlas, marks):
    """A separated contact sheet with zero-based IDs and exact suspect pixels."""
    size = topology['tileSize']
    width, height = topology['atlasSize']
    zoom = 2 if max(width, height) <= 1024 else 1
    span = size * zoom
    dx, dy = max(span, 28) + 4, span + 17
    sheet = Image.new('RGB', (width // size * dx, height // size * dy), '#141f2b')
    draw = ImageDraw.Draw(sheet)
    for tile in topology['tiles']:
        x, y, _, _ = tile['rect']
        left, top = x // size * dx + 2, y // size * dy + 2
        pixels = atlas[y:y+size, x:x+size, :3]
        i = tile['id']
        color = '#b4cecf'
        if i in marks:
            pixels = pixels.copy()
            pixels[marks[i]] = [255, 21, 126]
            color = '#ff4d69'
            draw.rectangle((left-1, top-1, left+span, top+span), outline=color)
        cell = Image.fromarray(pixels)
        if zoom > 1:
            cell = cell.resize((span, span), Image.Resampling.NEAREST)
        sheet.paste(cell, (left, top))
        draw.text((left, top + span), str(i), fill=color)
    return sheet
