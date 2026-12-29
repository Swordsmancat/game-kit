"""Two independent shop sprites on the bundled tramway. No screenshot or fixed light masks."""
import base64
from functools import cache
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image

import raster
from circuits import clear_rays
from looks import LIGHT
from paint import Grid, colorize
from pixel_selection import Pixels, bind_selections
from revisions import fingerprint
from selection_query import load, require
from . import avenue


HERE = Path(__file__).resolve().parent.parent


@cache
def clock_source():
    return fingerprint(HERE/'clock.glb', HERE/'clock.json')


def supports(source):
    return source == clock_source()


def twilight(day, night):
    rgb = np.asarray(day)[:, :, :3]
    lit = np.asarray(night)[:, :, :3]
    warm = ((lit[:, :, 0] > 190) & (lit[:, :, 1] > 112)) | ((lit[:, :, 1] > 198) & (lit[:, :, 2] > 159))
    color = np.rint(rgb*[.571, .424, .388] + lit*[.647, .55, .655]).clip(0, 255)
    result = day.copy()
    result.paste(Image.fromarray(np.where(warm[:, :, None], lit, color).astype('u1')), mask=day.getchannel('A'))
    return result


def spill(pos, source, obstacles, run, width):
    distance = pos[:, 0] - source[0]
    side = np.abs(pos[:, 2] - source[2])
    weight = np.clip((width+.247*distance-side)/(.24+.135*distance), 0, 1) * np.clip((run-distance)*.57, 0, 1)
    weight[distance < 0] = 0
    active = weight > 0
    weight[active] *= clear_rays(pos[active], source, obstacles)
    return np.rint(weight*5).astype('u1')


def png(image):
    buffer = BytesIO()
    image.save(buffer, format='PNG')
    return base64.b64encode(buffer.getbuffer()).decode('ascii')


class Layers:
    """The stage is fixed; the foreground sprite and its entry circuit stay editable."""
    def __init__(self, ppm, frame, book, book_mesh, clock_mesh, stem):
        self.stem = stem
        board, x, z, visible = avenue.streetscape(ppm, book_mesh, clock_mesh)
        positions = np.column_stack((x[visible], np.zeros(visible.sum()), z[visible]))
        # Portal fans through the visible pavement only. Props intercept the pools.
        book_light = spill(positions, [5.85, 1.74, 0.], [], 5.79, 1.056)
        clock_light = spill(positions-avenue.SHOP, frame.source, frame.obstacles, frame.run, frame.width)
        coords = np.nonzero(visible)
        self.pools = []
        for levels, hue, dusk, night in [(book_light, [221, 137, 75], .082, .123),
                                         (clock_light, [211, 124, 65], .076, .113)]:
            area = levels > 0
            self.pools.append((tuple(axis[area] for axis in coords), levels[area, None], hue, dusk, night))
        self.board = board
        self.book = book
        stamp = np.array([raster.OX, raster.OY])
        self.left = tuple(np.rint((avenue.ORIGIN-stamp)*ppm).astype(int))
        self.right = tuple(np.rint((avenue.ORIGIN+avenue.SHOP @ raster.VIEW[:2].T-stamp)*ppm).astype(int))

    def background(self, period, power=True):
        image = avenue.draw(self.board, period)
        if period != 'day':
            for coords, levels, hue, dusk, night in self.pools[:2 if power else 1]:
                weight = levels*(dusk if period == 'dusk' else night)
                image[coords] = np.rint(image[coords]*(1-weight)+weight*hue)
        plate = Image.fromarray(image)
        plate.paste(self.book[period], self.left, self.book[period])
        return plate

    def export(self, stage, look, density):
        power = all(item['style']['night']['power'] for item in look.get('selections', ()) if item['id']=='power-entry')
        with Image.open(stage/f'{self.stem}-day-{density}.png') as day, Image.open(stage/f'{self.stem}-night-{density}.png') as night:
            for period, sprite in [('day', day), ('dusk', twilight(day, night)), ('night', night)]:
                plate = self.background(period, power)
                plate.paste(sprite, self.right, sprite)
                plate.save(stage/f'street-{period}-{density}.png')

    def receivers(self, frame, mesh):
        """Reference masks for the lit porch, including surfaces screened by the arcade."""
        plate = np.zeros((*self.board.shape, 4), 'u1')
        x, y = self.right
        height, width = frame.entry.shape
        # Copy visible rows of the building onto the stage; the sprite has transparent padding.
        start, end = max(0, -y), min(height, len(plate)-y)
        local = plate[y+start:y+end, x:x+width]
        pier, door = frame.occlusion(mesh, 'middle')
        for mask, color in [(frame.entry, (255, 200, 74)), (pier | door, (204, 122, 248)),
                            (frame.shadow, (84, 127, 240)), (frame.glass['middle'], (115, 255, 222))]:
            local[mask[start:end]] = (*color, 255)
        paving = np.zeros(self.board.shape, bool)
        paving[self.pools[1][0]] = True
        paving[y+start:y+end, x:x+width] &= frame.grid.edge[0][start:end]
        plate[paving] = (240, 128, 85, 255)
        return Image.fromarray(plate)

    def encoded(self):
        return {'anchor': [int(n) for n in self.right], 'day': png(self.background('day')),
                'open': png(self.background('night')), 'shut': png(self.background('night', False))}


class Street:
    def __init__(self, model, recipe):
        from render import load_inputs
        require(supports(fingerprint(model, recipe)), 'street', 'bundled clock model and recipe', 'UNSUPPORTED')
        self.stem = model.stem
        self.mesh = raster.read_scene(model)
        book, recipe = HERE/'shop.glb', HERE/'shop.json'
        self.book_mesh = raster.read_scene(book)[0]
        self.book, self.finish, self.parts = load_inputs(book, recipe, fingerprint(book, recipe))
        self.rules = bind_selections(load(HERE/'shop-night.json')['variants'][0]['selections'])
        self.stages = {}

    def layers(self, view, lighting):
        ppm = view.grid.ppm
        if ppm not in self.stages:
            grid = Grid(self.book, ppm, self.finish)
            pixels = Pixels(grid, 'street-book', self.parts.openings)
            book = {period: colorize(pixels.render(self.rules, period, LIGHT)[0]) for period in ('day', 'night')}
            book['dusk'] = twilight(book['day'], book['night'])
            self.stages[ppm] = Layers(ppm, view.frame(lighting), book, self.book_mesh, self.mesh[0], self.stem)
            if len(self.stages) == 2:
                self.book = self.book_mesh = None
        return self.stages[ppm]
