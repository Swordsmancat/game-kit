"""A planted lane at Moonleaf. Ground coordinates are metres in shop.glb.

Same projected ground axes as the atelier street study. No background image,
other models, or edits to the shop sprites. Ground shadows are painted cues.
"""
from math import sqrt

import numpy as np
from PIL import Image, ImageDraw

from paint import pattern
from raster import SUN, VIEW


SIZE = (24, 18)
ORIGIN = (12, 12.5)
LANTERN = (10.1, -4.2)


def palette(colors):
    return np.frombuffer(bytes.fromhex(colors), 'u1').reshape(-1, 3)


def ramp(colors, levels):
    return colors[np.rint(levels).astype(int).clip(0, len(colors) - 1)]


def paving(x, z, length, width):
    course = x / width
    along = z / length + .5 * (np.floor(course) % 2)
    block = pattern(np.floor(along), np.floor(course))
    s, t = along % 1, course % 1
    value = 3. + (block > .79) - (block < .21)
    value += .89 * ((s > .13) & (t < .115) & (block > .35))
    value -= 1.16 * ((s < .058) | (t > .918))
    return value


def ground(k, finish, night):
    v, u = np.indices((SIZE[1] * k, SIZE[0] * k), dtype='f')
    u = (u + .5) / k - ORIGIN[0]
    v = (v + .5) / k - ORIGIN[1]
    x, z = (u + 2 * v) / sqrt(2), (2 * v - u) / sqrt(2)
    moss, walk, road = (palette(s) for s in (
        ('0e1e35 142a41 19364c 1e4052 285361 326268 3f7576',
         '24233e 2d2e4c 353754 3d425f 474d69 535973 62667b',
         '161930 1d223a 252c46 2c344e 343d5c 424963 4d566f') if night else
        ('204a54 29615e 397569 518970 669e77 7fac78 a1b776',
         '786578 917d84 a7908e bfa798 ccb69f ddc7ad e8d1b2',
         '423f5a 515069 605e77 706e84 7e7d8e 928b94 a19a9e')))
    patch = np.sin(z * 1.4 + .76 * np.cos(.95 * x)) + np.cos(x * 1.52 + .41 * np.sin(z * 2))
    shade = np.sin(x * .53) + np.cos(z * .81) + .77 * patch
    garden = (x < 8.25) & ((x < -8.7) | (z < -6.87) | (z > 8.05))
    lane = (x > 11.58) | (z > 10.5)
    garden &= ~lane & ~((z > 7) & (np.abs(x - 2) < 1.35))
    stones = paving(x, z, 1.31, .77)
    curb = np.maximum(x - 11.58, z - 10.5)
    stone_light = stones + .23 * shade
    street = ramp(walk, stone_light)
    street[garden] = ramp(moss, 3.4 + .73 * shade[garden])
    street[lane] = ramp(road, paving(x[lane], z[lane], .77, .44) + .23 * shade[lane])
    border = (curb > -.45) & ~lane
    groove = np.where(x - 11.58 > z - 10.5, z, x) % 1.05
    street[border] = ramp(walk, (4.3 + (curb > -.14) - 2 * (curb < -.38) - 2 * (groove < .08))[border])
    street[lane & (curb < .16)] = road[0]
    street[lane & (curb > .22) & (curb < .34)] = road[4]

    # The foundation and stair extents come from Paving_base0 and East_Portal_step0..4.
    along_x, _, along_z = -SUN[2] / SUN[2, 1]
    contact = ((abs(x) < 7.63) & (abs(z) < 5.69)) | ((x < 8.98) & (x > 7.3) & (abs(z) < 2.23))
    shade_box = (abs(x - .9 * along_x) < 7.38 + .9 * along_x) & (abs(z - .9 * along_z) < 5.48 - .9 * along_z)
    shade_box |= (x > 7.4) & (x < 9.2) & (abs(z + .21) < 2.37)
    street[shade_box] = ramp(walk, stone_light[shade_box] - 1.44)
    street[contact] = ramp(walk, stone_light[contact] - 2.5)
    if night:
        # Separate plate for the pools of reflected lamplight on the pavement.
        warmth = np.zeros_like(x)
        for a, h, b in (*finish.lights, (LANTERN[0], 2.5, LANTERN[1])):
            warmth = np.maximum(warmth, 1 - ((x - a) ** 2 + (z - b) ** 2) / h**2)
        lit = (warmth > 0) & ~garden
        strength = np.round(warmth[lit] * 5)[:, None] * .15
        warm_stone = ramp(palette('422e41 593e4b 765359 90655c a97861 c18d67 dbab77'), stone_light[lit] - contact[lit])
        street[lit] = street[lit] * (1 - strength) + warm_stone * strength
    return Image.fromarray(street), garden


def boughs(draw, k, night):
    # Layer the large, cool masses first. Close sprigs echo the roof's scallops.
    foliage = palette('0c192e 112438 17334a 22475a 2c5867 366773 598384' if night else
                      '173747 204c52 2c605b 407862 649466 88ab69 bfd17e')
    colors = [tuple(c) for c in foliage]
    tips = ('#ac7d72', '#8f7976') if night else ('#fec878', '#e5885d')
    rng = np.random.default_rng(134)
    groups = [(1, 1, 5.2), (7.1, -.8, 3.3), (16.4, -.9, 4.2), (22.6, 1.4, 5.1),
              (24.1, 6.1, 4.2), (.1, 7.7, 3.2), (1.7, 17.3, 2.7)]
    clusters = []
    for cx, cy, size in groups:
        for _ in range(round(size * size * 2.2)):
            a, b = rng.uniform(-1, 1, 2)
            if a * a + b * b < 1:
                clusters.append((cy + .7 * b * size, cx + a * size, rng.uniform(.43, 1.23)))
    for cy, cx, radius in sorted(clusters):
        x, y, r = (round(t * k) for t in (cx, cy, radius))
        draw.ellipse((x-r-2, y-r, x+r+2, y+r//2+1), colors[0])
        draw.ellipse((x-r, y-r, x+r, y+r//3), colors[1])
        draw.ellipse((x-r, y-r, x+r-2, y+r//8), colors[2])
        draw.ellipse((x-r, y-r-1, x+r//2, y-r//4), colors[3])
        for _ in range(22):
            a, b = rng.uniform(-1, 1, 2)
            if a*a + b*b > .95:
                continue
            u, v = x + round(a*r), y + round((b*.74 - .33)*r)
            leaf = max(1, round(r * rng.uniform(.09, .25)))
            tone = round(3.3 - 1.44*b - .72*a)
            draw.ellipse((u-leaf, v-leaf, u+leaf, v+leaf//2), colors[tone-1])
            draw.line((u-leaf, v-1, u, v-leaf), colors[tone], max(1, leaf//2))
        if rng.random() < .21:
            for i in range(3):
                a, b = rng.uniform(-.38, .38, 2)
                u, v = x+round(a*r), y+round((b-.65)*r)
                draw.line((u-1, v, u+1, v), tips[i % 2], 2)


def lantern(draw, k, night):
    u, v, _ = VIEW @ [LANTERN[0], 0, LANTERN[1]]
    x, y = round((u + ORIGIN[0]) * k), round((v + ORIGIN[1]) * k)
    iron, edge, brass = ('#13172d', '#3b3a53', '#996044') if night else ('#252440', '#514458', '#c18d52')
    def band(y0, y1, w, color):
        r = round(w*k)
        draw.rectangle((x-r, y-round(y1*k), x+r, y-round(y0*k)), color)
    draw.ellipse((x-k//3, y-k//6, x+k//3, y+k//6), iron)
    band(0, 2.18, .087, iron)
    band(.05, .36, .18, iron)
    band(.14, .31, .14, edge)
    band(.38, .44, .14, brass)
    band(1.86, 2.14, .16, edge)
    band(2.04, 2.14, .24, brass)
    band(2.16, 2.72, .23, iron)
    band(2.23, 2.65, .16, '#ffa850' if night else '#e8b36e')
    band(2.29, 2.64, .09, '#fff3a2' if night else '#ffdc8b')
    draw.polygon([(x-round(.32*k), y-round(2.72*k)), (x+round(.32*k), y-round(2.72*k)), (x, y-round(3*k))], iron)
    band(3, 3.1, .05, brass)


def plate(k, finish, night):
    image, garden = ground(k, finish, night)
    draw = ImageDraw.Draw(image)
    rng = np.random.default_rng(42)
    for u, v in rng.random((470, 2)):
        x, y = int(u * image.width), int(v * image.height)
        if garden[y, x]:
            draw.line((x-2, y, x+2, y), '#254659' if night else '#397863', 2)
            draw.line((x-1, y, x-3, y-2), '#426873' if night else '#a0c374')
        elif u < .22 and v > .68:
            draw.line((x-2, y, x+2, y-1), '#70515a' if night else '#d08a54', 2)
    boughs(draw, k, night)
    lantern(draw, k, night)
    return image
