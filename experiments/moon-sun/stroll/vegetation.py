"""Replay the orchard's actual brush strokes, retaining the layers behind them."""
import json

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter

from plates import Court, Hall, PPM, ROOT_DIR, load_hall
import painting
from orchard import Orchard, RUST
from painting import NIGHT_SKY, SUN, mix

OUT = ROOT_DIR / 'test-results/moon-sun-motion/art'
SKIES = {'sun': 1, 'rain': .615, 'after': .856, 'night': 0}


class Stamp:
    """Record after Foliage snaps to the native grid, before clipping to the screen."""
    def __init__(self, kind, anchor):
        self.kind, self.anchor = kind, anchor
        self.lines = []
        self.ovals = []

    def line(self, path, color, width):
        self.lines.append((path, color, width))

    def ellipse(self, bounds, color):
        self.ovals.append((bounds, color))

    def raster(self):
        bounds = [box for box, _ in self.ovals]
        for path, _, w in self.lines:
            bounds.extend((x-w, y-w, x+w, y+w) for x, y in path)
        x, y, right, bottom = zip(*bounds)
        x, y = min(x), min(y)
        tile = Image.new('L', (max(right)-x+1, max(bottom)-y+1), 255)
        pen = ImageDraw.Draw(tile)
        for path, color, w in self.lines:
            pen.line([(a-x, b-y) for a, b in path], color, w)
        for (a, b, c, d), color in self.ovals:
            pen.ellipse((a-x, b-y, c-x, d-y), color)
        return x, y, tile


class OrchardLayers(Orchard):
    # Divert selected strokes instead of skipping them. The original RNG advances
    # through every leaf, including those hidden by the next one in painter order.
    def park(self):
        self.stamps = []
        self.stage = 'park'
        self.crown = False
        super().park()

    def vines(self):
        self.stage = 'vines'
        super().vines()

    def borders(self):
        self.stage = 'borders'
        super().borders()
        self.draw = self.fixed

    def start(self, kind, anchor):
        self.draw = Stamp(kind, [round(v*self.k) for v in anchor])
        self.stamps.append(self.draw)

    def clump(self, x, y, radius, species, bias=0):
        self.crown = self.stage == 'park' and species == 'russet' and x < 160
        if self.crown:
            self.fixed = self.draw
        elif self.stage == 'vines' and isinstance(self.draw, Stamp):
            # A leafy cap is painted over each group of hanging racemes.
            self.start('cap', (x, y))
        super().clump(x, y, radius, species, bias)
        if isinstance(self.draw, Stamp):
            self.draw = self.fixed
        self.crown = False

    def line(self, path, color, width=1):
        if self.stage == 'vines' and len(path) == 3:
            if not isinstance(self.draw, Stamp):
                self.fixed = self.draw
            self.start('vine', path[0])
        elif self.stage == 'borders' and (width == 1.42 or isinstance(self.draw, Stamp)):
            # The last pass in borders pairs a leaning blade and a flower stem.
            # Each has its own planted end, even when the two start together.
            if not isinstance(self.draw, Stamp):
                self.fixed = self.draw
            self.start('grass', path[0])
        super().line(path, color, width)

    def ell(self, x, y, w, h, c):
        if self.crown:
            # Foliage.clump lays down a broad mass, then eight smaller lobes
            # with little flecks on their upper lips. Keep each fleck on its lobe.
            if h == w*.68:
                self.fork = (x, y)
                self.start('bough', self.fork)
            elif h == w*.746 and (self.draw.kind == 'leaf' or x < self.fork[0] and y <= self.fork[1]):
                self.start('leaf', self.fork)
        super().ell(x, y, w, h, c)


def separate():
    data, mesh = load_hall()
    hall = Hall(PPM, data)
    # Court takes its surface visibility, stone lighting and z-buffer from the
    # orchard at construction. Reveal the actual masonry and forks in that pass.
    painting.Orchard = OrchardLayers
    try:
        court = Court(PPM, hall, mesh)
    finally:
        painting.Orchard = Orchard
    court.rain.fill(0)
    return court


def export():
    court = separate()
    h, w = court.shape
    back = Image.fromarray(court.garden.background.copy())
    front = Image.fromarray(court.garden.foreground.copy())
    coverage = Image.new('L', (w, h))
    tiles = []
    for stamp in court.garden.stamps:
        x, y, tile = stamp.raster()
        if x > w+32 or y > h+12 or x+tile.width < -12:
            continue
        opaque = tile.point([255]*255+[0])
        layer = back if stamp.kind in ('bough', 'leaf') else front
        layer.paste(tile, (x, y), opaque)
        coverage.paste(255, (x, y, x+tile.width, y+tile.height), opaque)
        tiles.append(([stamp.kind, x, y, *stamp.anchor], tile))

    # A rest pose must reconstruct even the partially occluded source strokes.
    original = Orchard(PPM, (w, h))
    assert np.array_equal(back, original.background)
    assert np.array_equal(front, original.foreground)
    covered = np.asarray(coverage) != 0
    assert not np.any(covered & court.water)

    # Project the actual crown texture into a foreshortened, broken cast shadow
    # on the open paving east of the tree. The second channel marks receivers.
    crown = np.asarray(back)[:240, :264].astype(int) - RUST
    strength = np.array([15, 44, 9, 57, 30, 0, 0], 'u1')
    shade = Image.fromarray(np.where((crown >= 0) & (crown <= 6), strength[crown.clip(0, 6)], 0))
    shade = shade.resize((204, 98), Image.Resampling.NEAREST)
    patch = np.zeros((98, 204, 3), 'u1')
    # The crown runs out of frame on the left. Taper that cut edge before
    # projecting it back into the frame by the trunk.
    patch[:, :, 0] = gaussian_filter(np.asarray(shade), .72)*np.minimum(1, np.arange(shade.width)/24)
    sx, sy = 118, 302
    patch[:, :, 1] = (court.ground & ~court.shadow)[sy:sy+patch.shape[0], sx:sx+patch.shape[1]]*255
    Image.fromarray(patch).save(OUT/'vegetation-shade.png')

    # Pack clean colours in screen order. One row per source scanline would
    # waste most of four full buffers on empty sky, architecture and water.
    count = int(covered.sum())
    rows = (count+w-1)//w
    bare = np.zeros((len(SKIES), rows*w, 3), 'u1')
    palettes = {}
    for i, (sky, amount) in enumerate(SKIES.items()):
        bare[i, :count] = court.render(sky)[covered]
        palettes[sky] = mix(NIGHT_SKY, SUN, amount).reshape(-1, 3).tolist()
    Image.fromarray(bare.reshape(-1, w, 3)).save(OUT/'vegetation-bare.png')

    # Pack the indexed sprites in shelves by height, retaining painter order
    # in the manifest. 255 is the transparent index throughout the source art.
    u = v = bottom = 0
    for record, tile in sorted(tiles, key=lambda item: -item[1].height):
        if u+tile.width > w:
            u, v = 0, bottom
        record.extend([u, v, tile.width, tile.height])
        bottom = max(bottom, v+tile.height)
        u += tile.width
    sheet = Image.new('L', (w, bottom), 255)
    for record, tile in tiles:
        sheet.paste(tile, (record[5], record[6]))
    sheet.save(OUT/'vegetation.png')
    manifest = dict(palettes=palettes, sprites=[record for record, _ in tiles], rows=rows,
                    shade=[sx, sy, patch.shape[1], patch.shape[0]])
    (OUT/'vegetation.json').write_text(json.dumps(manifest, separators=(',', ':')), encoding='utf8')
    print(f'{len(tiles)} orchard sprites, {count} exposed pixels, original rest pose matched.')


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    export()
