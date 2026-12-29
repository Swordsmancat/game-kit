"""Small, deterministic relief sprites for the offline survey. Art does not set collisions."""
from dataclasses import dataclass
from random import Random
from math import ceil

from PIL import Image, ImageDraw


@dataclass
class Layer:
    name: str
    x: int
    y: int
    depth: float
    image: Image.Image
    opaque: bool


INK = '#302739'
WOOD = '#714046'
OAK = '#b56742'
GOLD = '#eaa751'
SUN = '#ffdc82'
IVORY = '#fff0b0'


def _canvas(w, h, color=None):
    image = Image.new('RGBA', (w, h), color)
    return image, ImageDraw.Draw(image)


def _grass(draw, w, h, rng, flowers=False):
    for _ in range(w * h // 96):
        x, y = rng.randrange(w), rng.randrange(h)
        shade = rng.choice(['#8faf55', '#b3c65d', '#9cbe5e'])
        draw.ellipse((x - 7, y, x + 10, y + 3), shade)
        draw.line((x - 3, y, x + 5, y), shade)
        draw.line((x - 2, y + 2, x - 3, y), '#6f9f54')
        draw.line((x, y + 1, x + 1, y - 1), '#d3d76a')
        if flowers:
            draw.line((x, y, x, y - 5), '#4b8253')
            draw.ellipse((x - 2, y - 6, x + 2, y - 3), rng.choice((IVORY, '#ed7756', SUN)))
            draw.point((x, y - 4), '#ba5345')


def _surface(kind, w, h, rng):
    bg = dict(grass='#a5bd5e', flowers='#86ab53', cobbles='#d7a56d', sand='#e1b578',
              planks=WOOD, river='#367c88')
    image, d = _canvas(w, h, bg[kind])
    if kind in ('grass', 'flowers'):
        _grass(d, w, h, rng, kind == 'flowers')
    elif kind == 'cobbles':
        for y in range(0, h, 7):
            x = -rng.randrange(12)
            while x < w:
                length = rng.randint(8, 17)
                c = rng.choice(['#e7bc81', '#e6b77d', '#edc689', '#f0c98a'])
                d.rounded_rectangle((x, y, x + length, y + 5), 2, c)
                d.line((x + 2, y, x + length - 2, y), '#f7d797')
                if rng.randrange(6) == 0:
                    d.line((x + 1, y + 4, x + 4, y + 4), '#d9a16c')
                x += length + 1
    elif kind == 'sand':
        for _ in range(w * h // 21):
            x, y = rng.randrange(w), rng.randrange(h)
            d.line((x, y, x + rng.randrange(1, 5), y), rng.choice(['#f7d897', '#ce9762']))
    elif kind == 'planks':
        for x in range(0, w, 7):
            d.rectangle((x, 0, x + 5, h), rng.choice((OAK, '#c47b47', '#b86d45')))
            d.line((x, 0, x, h), '#e7a05c')
            d.line((x + 3, 4, x + 3, rng.randint(5, max(5, h - 4))), '#935345')
            for y in (3, h - 6):
                d.rectangle((x + 2, y, x + 3, y + 1), WOOD)
        for y in (0, h - 4):
            d.rectangle((0, y, w, y + 3), WOOD)
            d.line((0, y, w, y), GOLD)
            for x in range(0, w, 23):
                d.rectangle((x, y - 2, x + 5, y + 4), INK)
                d.rectangle((x, y - 2, x + 4, y + 1), GOLD)
    else:
        d.rectangle((3, 0, max(3, w - 4), h), '#4aa6a3')
        for _ in range(w * h // 65):
            x, y = rng.randrange(w), rng.randrange(h)
            c = rng.choice(('#338e96', '#62bdad', '#8dccb1'))
            d.line((x - 6, y, x + 3, y), c, 2)
            d.line((x + 2, y + 2, x + 5, y + 2), c)
        for side in (1, w - 4):
            for y in range(-5, h, 9):
                d.rounded_rectangle((side - 1, y, side + 3, y + 7), 1, '#405564')
                d.line((side, y, side, y + 4), '#7d8983')
        for _ in range(w * h // 900):
            x, y = rng.choice([8, w - 12]), rng.randrange(h)
            d.ellipse((x - 4, y, x + 5, y + 5), '#256772')
            d.pieslice((x - 4, y - 1, x + 4, y + 3), 35, 350, '#90ba55')
            d.line((x - 2, y - 1, x, y - 1), IVORY)
    return image


def _tree(w, h, rng, style):
    image, d = _canvas(w, h)
    x, y = w // 2, h - 1
    for dx, color, thick in ((0, '#4c3437', 9), (-1, '#8c4e36', 6), (-3, '#c48545', 2)):
        d.line((x + dx, y - 3, x + dx - 1, y - h // 4, x + dx + 3, y - h // 2), color, thick)
        d.line((x + dx, y - h // 5, x + dx - w // 4, y - h // 2), color, thick - 1)
        d.line((x + dx, y - 3, x + dx - 5, y), color, max(1, thick - 3))
    # Interleaved leaf masses. Shift the lit lobes up and left, leave windows between branches.
    ramp = ['#214f4a', '#2d7053', '#559249', '#85b349', '#b7cf56', '#d8dc68']
    clusters = [(50, 52, 29), (30, 42, 23), (76, 45, 22), (19, 54, 18), (66, 30, 24),
                (34, 27, 23), (51, 19, 20), (52, 44, 18)]
    if style == 'poplar':
        ramp = ['#245254', '#3c7356', '#719947', '#9fb64b', '#cad55a', '#eee277']
        clusters = [(47, 60, 25), (40, 51, 20), (60, 44, 17), (45, 33, 18), (53, 23, 13), (50, 13, 9)]
    if style == 'orange':
        ramp = ['#314947', '#406343', '#607f43', '#8ba449', '#bbbc53', '#e1d965']
        clusters = [(42, 57, 24), (64, 55, 22), (21, 40, 20), (78, 36, 20), (52, 29, 30), (43, 48, 19)]
    for ax, ay, prop in clusters:
        cx, cy = ax * w // 100 + rng.randint(-2, 2), ay * h // 100
        radius = max(3, prop * w // 100)
        for level, count in enumerate((12, 10, 7, 4)):
            s = max(2, radius * (11 - 2 * level) // 16)
            for _ in range(count):
                u = cx + rng.randint(-s, s) - level * radius // 9
                v = cy + rng.randint(-s, s) * 2 // 3 - level * radius // 5
                d.ellipse((u - s, v - s * 2 // 3, u + s, v + s * 2 // 3), ramp[level])
        for _ in range(radius):
            u, v = cx + rng.randint(-radius, radius // 2), cy - rng.randint(0, radius)
            c = ramp[rng.choice((2, 3, 4, 4, 5))]
            d.line((u - 2, v, u + 1, v), c)
            d.line((u, v - 1, u + 2, v - 1), c)
        if style == 'orange':
            for _ in range(2):
                u = cx + rng.randint(-radius, radius)
                v = cy + rng.randint(-radius // 2, radius // 2)
                d.ellipse((u - 2, v - 1, u + 2, v + 3), '#a4472f')
                d.ellipse((u - 2, v - 2, u + 2, v + 1), '#ed8231')
                d.line((u - 1, v - 1, u, v - 1), SUN)
    return image


def _lantern(d, x, y):
    d.rectangle((x - 3, y - 5, x + 3, y + 5), INK)
    d.rectangle((x - 2, y - 3, x + 2, y + 3), GOLD)
    d.rectangle((x - 1, y - 3, x, y + 2), IVORY)
    d.line((x - 4, y - 4, x + 4, y - 4), WOOD)
    d.line((x - 2, y - 6, x + 2, y - 6), GOLD)


def _shop(bell, bakery, rng):
    image, d = _canvas(108, 94)
    d.rectangle((6, 43, 101, 93), '#504052')
    d.rectangle((8, 48, 99, 87), '#e7a360')
    d.rectangle((10, 54, 91, 86), '#ffdb91')
    for x in (9, 36, 69, 94):
        d.rectangle((x, 46, x + 4, 87), WOOD)
        d.line((x, 53, x, 83), OAK)
    for x in (16, 74):
        d.rectangle((x - 1, 59, x + 17, 79), WOOD)
        d.rectangle((x, 60, x + 16, 78), INK)
        for u in range(x + 2, x + 15, 5):
            d.rectangle((u, 62, u + 3, 75), GOLD)
            d.rectangle((u, 66, u + 2, 73), IVORY)
        d.line((x, 68, x + 16, 68), OAK)
        d.rectangle((x - 2, 78, x + 18, 82), '#447460')
        for u in range(x - 2, x + 19, 4):
            y = rng.randrange(74, 79)
            d.ellipse((u, y, u + 3, y + 3), rng.choice(['#ce4950', IVORY, GOLD]))
        d.line((x - 2, 83, x + 18, 83), WOOD)
    d.rounded_rectangle((42, 54, 65, 91), 8, WOOD)
    d.rounded_rectangle((44, 56, 63, 93), 7, INK)
    d.rectangle((46, 66, 61, 88), '#36636a')
    for u in (47, 52, 57):
        d.rectangle((u, 67, u + 3, 73), SUN)
        d.line((u, 76, u, 87), '#609982')
    d.rectangle((58, 79, 59, 81), IVORY)
    d.rectangle((39, 89, 67, 93), '#ad8161')
    d.line((40, 89, 67, 89), SUN)
    for x in (39, 68):
        _lantern(d, x, 61)
    roof = ['#2e4256', '#345866', '#438783', '#68ae8e'] if bell else ['#693048', '#a84241', '#d4603d', '#f68a49']
    d.rectangle((5, 44, 102, 53), WOOD)
    for y in range(16, 50, 5):
        margin = 15 - (y - 16) // 2
        for x in range(margin, 104 - margin, 8):
            d.rounded_rectangle((x, y, x + 8, y + 5), 2, roof[0])
            d.rectangle((x, y, x + 6, y + 3), roof[rng.choice([1, 2, 2])])
            d.line((x, y, x, y + 3), roof[3])
    d.rectangle((11, 13, 95, 17), roof[0])
    d.line((12, 13, 95, 13), roof[3], 2)
    if bell:
        d.rectangle((38, 15, 69, 40), WOOD)
        d.rectangle((41, 17, 66, 39), '#ffce7a')
        d.rounded_rectangle((44, 20, 63, 38), 8, INK)
        d.polygon([(32, 20), (54, 4), (75, 20)], roof[0])
        d.line((32, 18, 54, 3, 75, 18), SUN, 2)
        d.rounded_rectangle((49, 23, 58, 33), 4, GOLD)
        d.rectangle((47, 32, 60, 34), SUN)
        d.line((51, 25, 51, 30), IVORY, 2)
        d.rectangle((53, 35, 55, 37), GOLD)
        d.rectangle((53, 0, 54, 4), GOLD)
    else:
        d.rectangle((75, 4, 87, 25), WOOD)
        d.rectangle((75, 6, 83, 23), '#d27a4f')
        for y in (9, 15, 20):
            d.line((75, y, 87, y), '#994548')
        d.rectangle((73, 2, 89, 6), INK)
        d.line((73, 2, 89, 2), SUN)
        if bakery:
            d.rounded_rectangle((34, 25, 72, 44), 7, INK)
            d.rounded_rectangle((36, 26, 70, 42), 6, WOOD, GOLD)
            d.rounded_rectangle((42, 30, 64, 38), 4, GOLD)
            for x in (47, 53, 59):
                d.line((x, 31, x - 2, 34), IVORY, 2)
            for x in (12, 71):
                for j in range(5):
                    u = x + j * 5
                    d.rounded_rectangle((u, 55, u + 4, 64), 2, '#af423d' if j % 2 else GOLD)
                    d.rectangle((u, 53, u + 4, 60), '#e05d36' if j % 2 else IVORY)
    return image


def _stall():
    image, d = _canvas(56, 47)
    for x in (7, 45):
        d.rectangle((x, 14, x + 3, 42), WOOD)
        d.ellipse((x - 2, 38, x + 5, 46), INK)
        d.ellipse((x, 40, x + 3, 44), OAK)
    d.rectangle((4, 29, 51, 41), WOOD)
    for x in range(6, 50, 6):
        d.rectangle((x, 33, x + 4, 39), OAK)
    for j in range(2):
        for x in range(8, 49, 6):
            y = 23 + j * 5
            d.ellipse((x - 2, y, x + 3, y + 4), '#69a04c' if j else '#de7538')
            d.line((x - 1, y, x + 1, y), SUN)
    d.line((4, 33, 51, 33), GOLD, 2)
    for k in range(8):
        x = 7 * k
        d.rounded_rectangle((x, 11, x + 6, 19), 3, '#9f3942' if k % 2 else GOLD)
        d.polygon([(4 + k * 6, 2), (10 + k * 6, 2), (x + 6, 14), (x, 14)], '#e95641' if k % 2 else IVORY)
    d.line((5, 2, 50, 2), SUN, 2)
    return image


def _art(row, w, h, style):
    rng = Random(row['id'])
    if style == 'lantern':
        image, d = _canvas(14, 31)
        d.rectangle((5, 7, 8, 30), INK)
        d.line((5, 11, 5, 28), OAK)
        d.rectangle((3, 27, 10, 30), WOOD)
        _lantern(d, 7, 7)
        return image
    if row['type'] == 'tree':
        return _tree(max(32, w), max(46, h), rng, style)
    if row['type'] == 'building':
        if style == 'stall':
            return _stall().resize((w + 8, h + 7), Image.Resampling.NEAREST)
        return _shop(style == 'bell', style == 'bakery', rng).resize((w + 12, h + 22), Image.Resampling.NEAREST)
    image, d = _canvas(w, h + 6, '#565461')
    for y in range(0, h + 6, 5):
        for x in range(-(y % 2) * 6, w, 12):
            d.rounded_rectangle((x, y, x + 10, y + 3), 1, '#ad9472' if y < h else '#796e65')
            d.line((x + 1, y, x + 9, y), '#d6bf87' if y < h else '#998670')
    return image


def render(scene, grid):
    scale = grid.scale
    width, height = ceil(grid.width * scale), ceil(grid.height * scale)
    terrain = _surface('grass', width, height, Random(0))
    for patch in grid.plan.get('terrain', []):
        x, y, w, h = (round(v * scale) for v in patch['box'])
        terrain.paste(_surface(patch['surface'], max(1, w), max(1, h), Random(f'{x},{y}')), (x, y))
    layers = []
    for row in scene['rows']:
        x, y, w, h = (round(row[key] * scale) for key in ('x', 'y', 'width', 'height'))
        w, h = max(1, w), max(1, h)
        if row['type'] == 'river':
            terrain.paste(_surface('river', w, h, Random(row['id'])), (x, y))
            continue
        image = _art(row, w, h, grid.bodies.get(row['id'], {}).get('art'))
        layers.append(Layer(row['id'], x + (w - image.width) // 2, y + h - image.height,
                            row['y'] + row['height'], image, row['opaque']))
    shadow, d = _canvas(width, height)
    for layer in layers:
        x = layer.x + layer.image.width // 2
        y = layer.y + layer.image.height
        radius = layer.image.width // 2
        d.ellipse((x - radius + 2, y - min(radius, 16), x + radius + 6, y + 4), '#38304660')
    layers.sort(key=lambda layer: (layer.opaque, layer.depth))
    if layers:
        layers.insert(0, Layer('', 0, 0, 0, shadow, False))
    return terrain, layers


def player_atlas():
    """The post runner, four directions × four footfall poses, standing face 16 px above ground."""
    atlas = Image.new('RGBA', (96, 112))
    for direction in range(4):
        for frame, stride in enumerate((0, 2, 0, -2)):
            im, d = _canvas(24, 28)
            d.ellipse((4, 23, 20, 27), '#452f4166')
            for x, lift in ((8, stride), (13, -stride)):
                shift = lift if direction in (0, 1) else 0
                d.rectangle((x + shift, 19, x + 3 + shift, 25 - max(0, lift)), INK)
                d.line((x + shift, 24 - max(0, lift), x + shift + 2, 24 - max(0, lift)), OAK)
            y = 1 if stride == 0 else 0
            d.rounded_rectangle((5, 13 + y, 18, 21 + y), 3, INK)
            d.rectangle((7, 14 + y, 16, 20 + y), '#305074')
            d.line((8, 16 + y, 14, 20 + y), GOLD, 2)
            d.rectangle((4, 16 + y, 9, 21 + y), WOOD)
            d.rectangle((4, 16 + y, 9, 18 + y), GOLD)
            d.rectangle((16, 17 + y, 18, 19 + y), '#ffb675')
            d.rounded_rectangle((5, 4 + y, 18, 14 + y), 4, INK)
            if direction != 2:
                u = 10 if direction < 2 else 7
                d.rectangle((u, 8 + y, 17, 13 + y), '#ffcc8b')
                for x in ([15] if direction < 2 else [9, 15]):
                    d.line((x, 9 + y, x, 11 + y), INK)
            d.rectangle((6, 14 + y, 17, 15 + y), '#ed443c')
            d.rounded_rectangle((4, 1 + y, 18, 8 + y), 3, INK)
            d.rounded_rectangle((5, 2 + y, 17, 7 + y), 2, '#e7413a')
            d.line((6, 3 + y, 12, 3 + y), '#ff9260')
            d.line((7, 7 + y, 20 if direction < 2 else 18, 7 + y), INK, 2)
            d.rectangle((13, 4 + y, 15, 6 + y), SUN)
            d.line((6, 5 + y, 2, y), IVORY, 2)
            if direction == 0:
                im = im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
            atlas.paste(im, (frame * 24, direction * 28))
    return atlas
