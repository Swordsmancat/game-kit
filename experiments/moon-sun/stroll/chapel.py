"""The vesper chapel. All artwork and walk masks are drawn in native screen pixels."""
from math import cos, sin, pi, tau, sqrt
from pathlib import Path
from random import Random
import json

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


OUT = Path(__file__).resolve().parents[3] / 'test-results/moon-sun-stroll/art'
SIZE = 768, 512
CX = 384
FLOOR = [(252, 178), (516, 178), (760, 300), (760, 337),
         (478, 478), (290, 478), (8, 337), (8, 300)]
ROWS = (280, 315, 350, 385)
STONE = ['#11182f', '#1b223e', '#272c4b', '#353958', '#484b6c', '#5e6081',
         '#777798', '#9292ad', '#acacbf', '#ced1d4']
BRASS = ['#472637', '#784238', '#ad6945', '#d99758', '#f1c97a', '#fff1bc']
WOOD = ['#160f23', '#261629', '#402036', '#582a3a', '#74353e', '#994d43', '#bf6c4b', '#e49560']
INK = '#0e142b'


def oval(d, x, y, rx, ry, fill, outline=None):
    d.ellipse((x-rx, y-ry, x+rx, y+ry), fill, outline)


def diamond(x, y, w, h):
    return [(x, y-h), (x+w, y), (x, y+h), (x-w, y)]


def star(d, x, y, w, h, color):
    d.polygon([(x, y-h), (x+1, y-1), (x+w, y), (x+1, y+1),
               (x, y+h), (x-1, y+1), (x-w, y), (x-1, y-1)], color)


def pointed(d, x, base, spring, w, color):
    crown = [(x+i, spring-round(1.4*sqrt(w*w-i*i)*(.99-abs(i)*.32/w))) for i in range(-w, w+1)]
    d.polygon([(x-w, base), *crown, (x+w, base)], color)


def lancet(d, x, base, height, width, warm):
    spring = base-height+round(width*1.45)
    for offset, index in ((10, 1), (8, 5), (7, 4), (5, 3), (4, 6), (3, 2), (1, 0)):
        pointed(d, x, base+offset//2, spring, width+offset, STONE[index])
    pointed(d, x, base, spring, width, '#294164')
    palettes = (['#235476', '#2d8296', '#43bdc3', '#84e6da', '#ecffde'],
                ['#863357', '#bd4c54', '#eb8250', '#ffbf66', '#ffeb96'])
    oval(d, x, spring+1, width-3, width-3, INK, '#af795c')
    for i in range(4):
        dx, dy = round(cos(i*pi/2)*width*.42), round(sin(i*pi/2)*width*.42)
        oval(d, x+dx, spring+1+dy, width//5, width//5, palettes[i % 2][2+i//2])
    star(d, x, spring+1, 3, 4, '#ffefbb')
    for side in (-1, 1):
        xx = x+side*(width//2+1)
        top = spring+width+2
        r = width//2-2
        pointed(d, xx, base, top+5, r+2, INK)
        pointed(d, xx, base-1, top+5, r, palettes[warm][0])
        for j, y in enumerate(range(top+9, base-1, 14)):
            p = palettes[(warm + (j % 4 == 0)) % 2]
            center = min(3, 1+int(j > 0)+int(j > 2))
            for s in (-1, 1):
                d.polygon([(xx+s*r, y), (xx, y+7), (xx+s*r, min(y+14, base))],
                          palettes[1-warm][1 if j % 3 else 2], '#362440')
                d.line((xx+s*(r-1), y+4, xx+s*(r-1), min(y+8, base)), palettes[warm][2])
            d.polygon(diamond(xx, y, r, 7), p[center], '#43304a')
            d.polygon(diamond(xx, y-1, max(1, r-2), 4), p[center+1])
            d.line((xx-1, y+5, xx+1, y+5), p[1])
            d.point((xx, y-3), '#fffbcc')
        d.line((xx-r-1, top+5, xx-r-1, base-1), '#26203a')
    for k, index in enumerate((0, 6, 5, 4, 2, 1)):
        d.line((x-width-9, base+k, x+width+9, base+k), STONE[index])


def masonry(d, width, bottom, rng):
    for row, y in enumerate(range(bottom, -1, -14)):
        for x in range(-32*(row % 2)//2, width, 32):
            c = rng.choice(('#343754', '#303451', '#333754', '#2d3350', '#2b304e'))
            d.rectangle((x, y-13, x+31, y), '#212841')
            d.rectangle((x, y-13, x+30, y-1), c)
            d.line((x+1, y-13, x+28, y-13), '#40415e')
            for _ in range(2):
                u, v = x+rng.randrange(24), y-rng.randrange(2, 13)
                d.line((u, v, u+rng.randrange(2, 7), v), rng.choice(('#393c59', '#292e49')))
    for rise, levels in [(0, [0, 1, 2, 4, 4, 5, 2, 1]), (23, [1, 3, 4, 5, 3, 4, 6, 1]),
                         (151, [1, 2, 4, 5, 3, 5, 6, 1])]:
        for k, level in enumerate(levels):
            y = bottom-rise-k
            d.line((0, y, width, y), STONE[level])
    for u in range(8, width, 16):
        d.polygon(diamond(u, bottom-15, 6, 7), STONE[2], STONE[4])
        d.polygon(diamond(u, bottom-16, 3, 4), STONE[1])


def rose():
    # Eight leaded petals share the courtyard's four amber and four sea-glass lights.
    pane = Image.new('RGB', (161, 161), INK)
    d = ImageDraw.Draw(pane)
    for r, k in ((80, 0), (78, 6), (77, 4), (74, 2), (72, 7), (71, 5), (69, 1), (66, 0)):
        oval(d, 80, 80, r, r, STONE[k])

    def polar(angle, radius, offset=0):
        return (80+round(cos(angle)*radius-sin(angle)*offset),
                80+round(sin(angle)*radius+cos(angle)*offset))

    for j in range(48):
        a = tau*j/48
        d.line([polar(a, 73), polar(a, 78)], STONE[2])
        d.line([polar(a+.021, 74), polar(a+.021, 77)], STONE[6])
        b = tau*(j+1)/48
        d.polygon([polar(a, 60), polar((a+b)/2, 65), polar(b, 60), polar((a+b)/2, 58)],
                  ('#67bcce', '#376eac', '#92609a', '#ffbe71', '#866594', '#3d84a8')[j % 6])
    for radius, color in ((67, '#ecc285'), (64, '#567199'), (58, '#a96a50')):
        oval(d, 80, 80, radius, radius, None, color)
    for i in range(8):
        a = i*pi/4
        f = a+pi/8
        p = (['#562142', '#b73c50', '#f0614c', '#ff9e4b', '#ffdd74', '#ffffbe'],
             ['#1b3766', '#126797', '#149eb1', '#41d6cb', '#a3fff2', '#f1fff3'])[i % 2]
        for rad, width, c in ((28, 8, '#284570'), (42, 6, '#447fb6')):
            d.polygon([polar(f, rad-10), polar(f, rad, -width), polar(f, rad+9), polar(f, rad, width)], c, INK)
        x, y = polar(f, 48)
        oval(d, x, y, 7, 7, '#153562', '#b38777')
        oval(d, x, y, 5, 5, '#4d9dbc', INK)
        star(d, x, y, 4, 5, '#fff9c8')
        for j, (r0, r1, w) in enumerate(((13, 59, 15), (15, 57, 13), (18, 55, 11),
                                         (18, 53, 9), (21, 50, 6), (24, 46, 3))):
            points = [polar(a, r0+(r1-r0)*t/28, w*sin(pi*t/28)**.65*(.48+.92*t/28))
                      for t in range(29)]
            points.extend(polar(a, r0+(r1-r0)*t/28, -w*sin(pi*t/28)**.65*(.48+.92*t/28))
                          for t in range(28, -1, -1))
            d.polygon(points, p[j])
        for r, w in ((30, 9), (44, 11)):
            d.line([polar(a, r, -w), polar(a, r-4), polar(a, r, w)], p[1])
        d.line([polar(a, 17), polar(a, 26)], p[1])
        for sign in (-1, 1):
            d.line([polar(a, 50, 8*sign), polar(a, 54, 4*sign)], p[4])
    for r, c in ((17, INK), (15, '#f0bd69'), (14, '#834349'), (13, '#193050'), (11, '#254870')):
        oval(d, 80, 80, r, r, c)
    oval(d, 78, 80, 8, 9, '#ffd77c')
    oval(d, 81, 78, 8, 8, '#254870')
    star(d, 84, 78, 5, 7, '#fffed2')
    return pane


def walls(image, rng, pane):
    d = ImageDraw.Draw(image)
    masonry(d, 768, 178, rng)
    for s in (-1, 1):
        lancet(d, CX+s*103, 140, 112, 12, 0)
    rim = Image.new('L', pane.size)
    ImageDraw.Draw(rim).ellipse((0, 0, 160, 160), 255)
    image.paste(pane, (CX-80, 1), rim)
    # The choir spans the clipped back corner. Shear masonry along each long wall.
    for side in (-1, 1):
        panel = Image.new('RGB', (253, 305), INK)
        face = ImageDraw.Draw(panel)
        masonry(face, 253, 304, rng)
        for bay, x in enumerate((45, 135, 225)):
            for off, k in ((14, 0), (12, 5), (10, 3), (8, 4), (5, 2), (3, 0)):
                pointed(face, x, 273, 174, 23+off, STONE[k])
            lancet(face, x, 265, 126, 17, int(bay != 1))
            for off, k in ((9, 2), (6, 5), (4, 3), (2, 4), (0, 1)):
                pointed(face, x, 98, 60, 31+off, STONE[k])
            for i in range(-2, 3):
                pointed(face, x+i*12, 95, 67+abs(i)*9, 5, STONE[3])
                pointed(face, x+i*12, 95, 67+abs(i)*9, 3, STONE[0])
            face.line((x-45, 102, x+45, 102), STONE[6], 3)
        pixels = np.asarray(panel)
        y, u = np.ogrid[:305, :253]
        shear = Image.fromarray(pixels[np.minimum(304, y+126-u//2), u])
        if side < 0:
            shear = shear.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        image.paste(shear, (0 if side < 0 else 516, 0))


def floor_tiles(image, rng):
    d = ImageDraw.Draw(image)
    d.polygon(FLOOR, '#232b45')
    # 1.41 m cut marble tiles, with the same 2:1 edges as the court.
    for row, y in enumerate(range(178, 493, 12)):
        for x in range(row % 2*24, 792, 48):
            if y+12 < 178+max(0, abs(x-CX)-132)//2 or y-12 > 478-max(0, abs(x-CX)-94)//2:
                continue
            tone = rng.choice((0, 0, 1, 1, 1, 2, 3))+(row % 2)
            colors = ('#384260', '#404966', '#464f6f', '#495273', '#515a79', '#596482')
            d.polygon(diamond(x, y, 24, 12), colors[tone], '#27314c')
            d.line([(x-21, y), (x, y-10), (x+20, y)], colors[tone+1])
            for _ in range(rng.randrange(1, 4)):
                a = rng.randrange(-13, 14)
                b = rng.randrange(-3, 4)
                d.line((x+a, y+b, x+a+rng.randrange(2, 7), y+b-1), colors[tone+rng.choice((-1, 1))] if tone else colors[1])
            if rng.random() < .25:
                u, v = x+rng.randint(-4, 5), y+rng.randint(-4, 3)
                d.line([(u-10, v+1), (u-4, v), (u+1, v-2), (u+3, v-2), (u+8, v-4)], colors[min(5, tone+1)])
                d.line((u+1, v-1, u+8, v-2), colors[max(0, tone-1)])
            if not row % 4 and x % 96 == 0:
                d.polygon(diamond(x, y, 12, 6), '#313956', '#67728a')
                d.polygon(diamond(x, y, 6, 3), '#8c8181')
                d.polygon(diamond(x, y, 3, 2), '#474b68')


def runner(d, rng):
    for w, c in ((64, '#24263f'), (62, '#15233c'), (60, '#96654c'), (59, '#e2ad68'),
                 (57, '#1e3456'), (48, '#b0774f'), (47, '#e3ae6b'), (46, '#381a38'),
                 (44, '#61213e'), (41, '#8b2f48'), (40, '#72213d'), (39, '#822845')):
        d.rectangle((CX-w, 201, CX+w, 478), c)
    for s in (-1, 1):
        xx = CX+s*53
        for y in range(207, 476, 12):
            d.line([(xx, y-6), (xx+s*4, y-2), (xx, y+2), (xx-s*4, y+6)], '#b38558')
            d.polygon(diamond(xx-s, y-2, 2, 2), '#f5cd77')
            d.line((xx+7*s, y+2, xx+7*s, y+4), '#f9d481')
            d.polygon(diamond(CX+36*s, y, 3, 4), '#a9444d')
    for _ in range(380):
        x, y = rng.randint(347, 419), rng.randint(206, 477)
        d.line((x, y, x+rng.randint(1, 4), y), rng.choice(('#782541', '#8d2e44', '#7d2640')))
    for y in (248, 344, 440):
        for w, c in ((36, '#a94248'), (32, '#b05546'), (27, '#ac4949')):
            d.polygon(diamond(CX, y, w, w//2), None, c)
        for k in range(8):
            a = k*pi/4
            x, v = CX+round(cos(a)*13), y+round(sin(a)*7)
            d.polygon(diamond(x, v, 6, 3), '#b25347')
        oval(d, CX, y, 10, 5, '#621e39', '#c06b47')
        star(d, CX, y, 8, 5, '#e09b59')
        d.polygon(diamond(CX, y+24, 3, 4), '#c57047')
        d.polygon(diamond(CX, y-24, 3, 4), '#c57047')


def pillar(d, x, y, h):
    def band(rise, width, depth, level):
        v = y-rise
        for k in range(depth):
            oval(d, x, v-k, width, width//2, STONE[level])
        oval(d, x, v-depth+1, width, width//2, STONE[level+2])
        for u in range(-width+1, width):
            edge = round(sqrt(width**2-u**2)*.5)
            k = level+int(-width*.76 < u < 0)+int(-width*.57 < u < -width*.33)-int(u > width*.6)
            d.line((x+u, v-depth+edge+2, x+u, v+edge), STONE[k])
        d.line((x-width+3, v-depth+4, x-width//2, v-depth+width//2), STONE[level+3])

    for rise, r, depth, k in ((5, 17, 4, 1), (9, 16, 3, 3), (12, 14, 7, 2), (18, 15, 3, 4),
                              (21, 12, 3, 2), (24, 13, 3, 4)):
        band(rise, r, depth, k)
    for u in range(-11, 12):
        v = round(sqrt(121-u*u)/2)
        k = (2, 4, 5, 3, 6, 6, 5, 4, 6, 7, 6, 5, 4, 5, 5, 4, 3, 4, 4, 3, 2, 3, 1)[u+11]
        d.line((x+u, y-26+v, x+u, y-h+v), STONE[k])
    for z in (31, h-22):
        band(z, 12, 2, 2)
        band(z+2, 12, 2, 4)
        d.arc((x-11, y-z-9, x+11, y-z+2), 14, 160, '#be875d')
    for z in range(54, h-23, 33):
        d.arc((x-11, y-z-6, x+11, y-z+4), 0, 180, STONE[3])
    band(h-9, 14, 3, 2)
    band(h-5, 17, 6, 3)
    band(h, 18, 4, 4)
    band(h+4, 20, 4, 2)
    for u in (-12, -6, 0, 6, 12):
        a = y-h+abs(u)//4
        d.polygon([(x+u-3, a), (x+u+3, a), (x+u, a+12-abs(u)//2)], STONE[7], STONE[3])
        d.line((x+u-1, a+1, x+u, a+5), BRASS[3])
    d.rectangle((x-12, -8, x+12, y-h-9), STONE[2])
    for dx, level in ((-11, 5), (-9, 4), (0, 5), (2, 3), (8, 4)):
        d.line((x+dx, 0, x+dx, y-h-10), STONE[level], 2)


def flame(d, flames, x, y, offset=0):
    flames.append((x, y))
    d.polygon([(x-1, y+2), (x-2, y), (x+offset, y-4), (x+2, y), (x+1, y+2)], '#ff983b')
    d.line((x, y+1, x, y-2), '#ffffd1')
    d.point((x+1, y), '#ffed96')


def candles(d, rng, flames, x, y, count):
    for j in range(count):
        u = x+(j-count//2)*6
        h = rng.randint(6, 14)
        v = y+int(j % 2 == 0)*2
        oval(d, u, v, 4, 2, '#613438', '#341f32')
        oval(d, u, v-1, 3, 1, '#cd8154')
        d.rectangle((u-2, v-h, u+1, v-2), '#d6946a')
        d.rectangle((u-1, v-h, u, v-2), '#ffda91')
        d.line((u-2, v-h, u+1, v-h), '#fffac6')
        d.point((u, v-h-1), '#734437')
        flame(d, flames, u, v-h-4, rng.randrange(-1, 2))


def sconce(d, flames, x, y):
    d.polygon(diamond(x, y+6, 6, 15), '#251e33', '#936247')
    d.polygon(diamond(x, y+11, 3, 6), BRASS[2])
    for v, r, c in ((6, 4, 1), (4, 6, 3), (3, 7, 4)):
        oval(d, x, y+v, r, 2, BRASS[c], BRASS[0])
    d.polygon([(x-6, y-7), (x+6, y-7), (x+4, y+2), (x-4, y+2)], '#ffb556', '#612f39')
    flame(d, flames, x, y-2)
    d.polygon([(x-8, y-7), (x, y-14), (x+8, y-7)], BRASS[1], '#352035')
    d.line((x-6, y-7, x+5, y-7), BRASS[4])
    d.line((x-4, y-8, x, y-14), BRASS[3])
    oval(d, x, y-15, 1, 2, BRASS[4])


def flowers(d, rng, x, y, size, hanging=False):
    leaves = ['#142238', '#16354a', '#205060', '#34696d', '#579083']
    for i in range(size*2):
        u = rng.randint(-size, size)
        xx = x+u
        yy = y+rng.randint(-size//3, size//3)+abs(u)//5
        if hanging:
            yy += rng.randint(0, size//2)
        d.line((x, y+2, xx, yy), leaves[1])
        k = rng.randint(1, 3)
        oval(d, xx, yy, 4, 2, leaves[k])
        d.line((xx-2, yy-1, xx+1, yy-2), leaves[k+1])
    for _ in range(size//2):
        u = rng.randint(-size, size)
        yy = y+rng.randint(-size//3, size//4)
        if hanging:
            count = rng.randint(2, 9)
            colors = ('#352e54', '#5e4877', '#946993', '#c590b4')
        else:
            count = rng.randint(1, 3)
            colors = rng.choice((('#80334f', '#ba4960', '#f47b6b', '#ffd7a6'),
                                 ('#69597a', '#9a92ab', '#efd7c7', '#fff6cd')))
        for j in range(count):
            xx = x+u+rng.randint(-1, 1)
            r = 2 if j < count-1 else 1
            v = yy+j*2+abs(u)//5
            oval(d, xx, v, r, r, colors[0])
            d.line((xx-r, v, xx+r-1, v-1), colors[1], 2)
            d.point((xx, v-1), colors[r+1])


def book(d, x, y):
    for sign in (-1, 1):
        for dy, color in ((2, '#422036'), (1, '#ba7250'), (0, '#ffdaa0')):
            d.polygon([(x, y+dy), (x+sign*9, y+dy-1), (x+sign*8, y+dy-7),
                       (x+sign*4, y+dy-8), (x, y+dy-6)], color)
        for j in (0, 2):
            d.line((x+sign*2, y-j-2, x+sign*6, y-j-3), '#a56752')
    d.line((x, y, x, y-6), '#c89766')
    d.line((x, y, x-1, y+5), '#972a48')


def sanctuary(d, rng, blocks, flames):
    for i in range(3):
        v, w = 226-i*8, 122-i*9
        outline = [(CX-w, 178), (CX+w, 178), (CX+w, v-14), (CX+w-28, v),
                   (CX-w+28, v), (CX-w, v-14)]
        if i == 0:
            blocks.append(outline)
        for dy, k in ((0, 1), (-1, 3), (-3, 5), (-4, 8), (-5, 6)):
            d.polygon([(a, b+dy) for a, b in outline], STONE[k])
        for u in range(-64, 81, 32):
            d.line((CX+u, v-4, CX+u-6, v-7), STONE[4])
        d.rectangle((CX-38, v-10, CX+38, v-1), '#53203e')
        d.rectangle((CX-36, v-9, CX+36, v-5), '#9e3449')
        for s in (-1, 1):
            d.line((CX+s*34, v-9, CX+s*34, v-2), '#dc9954', 2)
            d.line((CX+s*34, v-4, CX+s*34, v-2), '#986047', 2)
    for s in (-1, 1):
        x = CX+s*89
        oval(d, x, 186, 15, 6, STONE[3])
        for rise, width, k in ((0, 9, 2), (2, 8, 4), (5, 5, 3), (8, 8, 5), (12, 10, 6), (15, 11, 4)):
            oval(d, x, 184-rise, width, 3, STONE[k], STONE[k-2])
        for _ in range(9):
            u = x+rng.randrange(-13, 14)
            v = 154+rng.randint(-10, 4)
            d.line((x, 164, u, v), '#345457')
            d.polygon([(u, v+4), (u-3, v-1), (u, v), (u+2, v-3), (u+3, v+1)], '#deced7')
            d.line((u, v+2, u+2, v), '#ffb565')
        flowers(d, rng, x, 162, 15)
        candles(d, rng, flames, CX+s*73, 198, 5)
        candles(d, rng, flames, CX+s*101, 205, 3)
    d.polygon([(326, 190), (442, 190), (449, 196), (433, 198), (341, 198)], STONE[4])
    d.rectangle((331, 170, 437, 194), STONE[2])
    for y, k, w in ((194, 2, 59), (193, 5, 59), (192, 7, 57), (190, 4, 56), (189, 5, 54)):
        d.line((CX-w, y, CX+w, y), STONE[k])
    for x in range(338, 431, 13):
        pointed(d, x, 188, 180, 6, STONE[6])
        pointed(d, x, 188, 180, 4, STONE[3])
        d.polygon(diamond(x, 182, 2, 4), BRASS[3])
    for y, k, w in ((175, 2, 57), (174, 4, 59), (172, 6, 59), (171, 8, 60)):
        d.line((CX-w, y, CX+w, y), STONE[k], 2)
    d.polygon([(324, 170), (337, 163), (431, 163), (444, 170)], '#c2bec6')
    d.polygon([(364, 163), (404, 163), (404, 190), (384, 198), (364, 190)], '#163254', '#dda553')
    for s in (-1, 1):
        d.line((CX+s*16, 163, CX+s*16, 189), '#578396', 2)
        d.line((CX+s*14, 171, CX+s*14, 189), '#eca761')
        candles(d, rng, flames, CX+s*37, 168, 3)
    oval(d, CX, 182, 8, 8, '#295376', '#d69b59')
    star(d, CX, 182, 6, 8, '#ffe59b')
    book(d, CX, 168)


def pew(d, x, y, rng, blocks, occluders, open_book):
    left, right = x-66, x+66
    blocks.append([(left, y-11), (right, y-11), (right, y), (left, y)])
    # Velvet cushions just crest the backs. Carved arms curve toward the chancel.
    d.rectangle((left+4, y-23, right-4, y-20), WOOD[1])
    for u in range(left+6, right-8, 24):
        d.rounded_rectangle((u, y-23, u+22, y-18), 2, '#742440', WOOD[1])
        d.line((u+3, y-22, u+18, y-22), '#ad4650')
    for u in (left+5, right-5):
        d.polygon([(u-4, y-19), (u-3, y-26), (u+3, y-26), (u+4, y-19)], WOOD[5], WOOD[0])
        d.line((u-2, y-25, u+2, y-25), WOOD[7])
    d.rectangle((left+2, y-20, right-2, y-3), WOOD[0])
    for dy, k in ((19, 6), (18, 5), (17, 1), (16, 4), (14, 3), (10, 2), (6, 1), (4, 2)):
        d.line((left+3, y-dy, right-3, y-dy), WOOD[k])
    for u in range(left+9, right-12, 23):
        d.rectangle((u, y-16, u+20, y-7), WOOD[2], WOOD[4])
        d.rectangle((u+1, y-15, u+19, y-9), WOOD[3], WOOD[1])
        d.polygon(diamond(u+10, y-12, 4, 2), WOOD[5])
        d.point((u+10, y-12), BRASS[3])
        d.line((u+2, y-14, u+5, y-14), WOOD[4])
        d.line((u+18, y-10, u+15, y-10), WOOD[2])
        d.line((u+20, y-15, u+20, y-8), WOOD[5])
        d.line((u, y-6, u+18, y-6), WOOD[4])
    for _ in range(8):
        u = rng.randint(left+6, right-17)
        d.line((u, y-19, u+rng.randint(2, 10), y-19), WOOD[7])
    for u in (left+4, right-4):
        d.rectangle((u-4, y-21, u+4, y), WOOD[3], WOOD[0])
        d.rectangle((u-3, y-18, u+2, y-4), WOOD[4])
        d.line((u-3, y-18, u-3, y-5), WOOD[6])
        d.polygon(diamond(u, y-12, 3, 6), WOOD[2])
        d.polygon(diamond(u, y-12, 1, 3), BRASS[3])
        for v, k in ((3, 5), (2, 2), (20, 5), (21, 6)):
            d.line((u-4, y-v, u+4, y-v), WOOD[k])
        oval(d, u, y-23, 3, 3, WOOD[4], WOOD[1])
        oval(d, u-1, y-24, 1, 1, BRASS[3])
    lip = [(left, y), (left, y-21), (left+2, y-26), (left+8, y-26), (left+8, y-23)]
    if open_book:
        book(d, x+20, y-19)
        lip.extend([(x+11, y-23), (x+12, y-27), (x+28, y-27), (x+29, y-23)])
    lip.extend([(right-8, y-23), (right-8, y-26), (right-2, y-26), (right, y-21),
                (right, y), (right-8, y), (right-8, y-3), (left+8, y-3), (left+8, y)])
    occluders.append({'polygon': lip, 'baseY': y-4})


def foreground(rng):
    front = Image.new('RGBA', SIZE)
    d = ImageDraw.Draw(front)
    for s in (-1, 1):
        def edge(u, z=0):
            return CX+s*u, 478-(u-94)//2-z

        d.polygon([edge(94), edge(410), (CX+s*410, 512), (CX+s*94, 512)], '#10162c')
        for u in range(94, 402, 28):
            x, y = edge(u)
            d.polygon([edge(u), edge(u+27), edge(u+27, -56), edge(u, -56)], rng.choice(STONE[:2]))
            d.line((x, y, x, y+56), '#0b1024')
        for dy, k in ((-6, 1), (-4, 3), (-3, 4), (-1, 6), (0, 3), (1, 4), (3, 5), (4, 3), (5, 5), (6, 7)):
            d.line([edge(94, dy), edge(405, dy)], STONE[k], 2)
        for u in range(100, 395, 15):
            x, y = edge(u)
            d.polygon([(x-3, y-4), (x, y-14), (x+3, y-4)], STONE[1])
            d.line((x, y-12, x, y-7), STONE[4])
        d.line([edge(94, 12), edge(395, 12)], STONE[2], 4)
        d.line([edge(94, 14), edge(395, 14)], STONE[6], 2)
        for u in (128, 179, 245, 277, 355, 380):
            flowers(d, rng, *edge(u, rng.randint(1, 10)), rng.randint(19, 31), True)
        for u in (94, 224, 317):
            x, y = edge(u, -8)
            d.rectangle((x-12, y-22, x+12, y+24), STONE[1])
            d.rectangle((x-10, y-23, x-6, y+24), STONE[3])
            for dy, k, w in ((1, 4, 13), (-2, 4, 14), (-18, 2, 14), (-20, 4, 15), (-22, 5, 15)):
                d.line((x-w, y+dy, x+w, y+dy), STONE[k], 2)
            d.polygon(diamond(x, y-23, 16, 7), STONE[5], STONE[7])
            d.polygon(diamond(x, y-23, 10, 5), STONE[3], STONE[4])
            oval(d, x, y-26, 5, 3, BRASS[1], BRASS[0])
            d.polygon(diamond(x, y-31, 4, 8), BRASS[2], BRASS[0])
            d.line((x, y-37, x-2, y-30), BRASS[4])
            flowers(d, rng, x+6*s, y-5, 12, True)
        # Deep shadow below the cutaway, framing the return threshold.
        for u in range(172, 420, 31):
            x, y = edge(u, -58)
            oval(d, x, y, 42, 32, '#0d1227')
            flowers(d, rng, x, y-20, 31, True)
        d.rectangle((CX+s*94-12, 478, CX+s*94+12, 511), '#171b34')
    return front


def light(rgb, x, y, w, h, color):
    left, top = max(0, x-w), max(0, y-h)
    right, bottom = min(SIZE[0], x+w+1), min(SIZE[1], y+h+1)
    v, u = np.ogrid[top:bottom, left:right]
    t = np.maximum(0, 1-((u-x)/w)**2-((v-y)/h)**2).astype('f')
    rgb[top:bottom, left:right] += (t*t)[..., None]*np.asarray(color, dtype='f')


def bake_floor(image, pane, rng):
    pavement = Image.new('RGB', SIZE)
    floor_tiles(pavement, rng)
    d = ImageDraw.Draw(pavement)
    runner(d, rng)
    for dy, k in ((0, 5), (1, 3), (3, 5), (6, 4), (9, 7), (11, 3), (13, 4), (15, 6)):
        d.line((290, 478-dy, 478, 478-dy), STONE[k])
    for u in (311, 349, 395, 446):
        d.line((u, 464, u+6, 476), STONE[2])
    pixels = np.asarray(pavement, dtype='f')
    y, x = np.ogrid[:512, :768]
    # Longer paths through the transepts cast slanted bands of coloured light.
    for side in (-1, 1):
        for j in range(3):
            u = CX+side*(177+90*j)
            v = 200+45*j
            light(pixels, u-27*side, v+19, 84, 42, (46, 24, 4) if j != 1 else (0, 34, 47))
            across = (x-u)*side+(y-v)*2
            along = (y-v)*2-(x-u)*side
            falloff = np.clip(1-abs(along-148)/135, 0, 1)
            shadow = np.maximum(0, 1-abs(across)/37)**.5
            q = (np.abs(across+16) % 33 < 14) & (np.abs(across)%33 > 2)
            cut = np.where(((along+across) % 44 < 24) ^ (across > 0), .44, .86)
            tone = (151, 85, 29) if j != 1 else (11, 112, 144)
            pixels += (falloff*shadow*(.22+q*cut))[..., None]*tone
    # Project the actual leadwork across the aisle. Worn velvet picks up less light than stone.
    u = np.round((x-CX-(y-290)*.38+18)*.47+80).astype(int)
    v = np.round((y-290)*.95+80).astype(int)
    projection = np.asarray(pane, dtype='f')[v.clip(0, 160), u.clip(0, 160)]
    incidence = np.clip((69-np.hypot(u-80, v-80))*.28, 0, 1)
    pixels += projection*(incidence*np.where(abs(x-CX) < 62, .19, .38))[..., None]
    light(pixels, CX-14, 284, 214, 100, (5, 19, 27))
    light(pixels, CX, 228, 158, 46, (58, 32, 7))
    light(pixels, CX, 479, 143, 74, (94, 44, 6))
    beam = np.clip(1-(478-y)/68, 0, 1)*np.clip((63-abs(x-CX+(478-y)*.28))*.21, 0, 1)
    pixels += beam[..., None]*(88, 64, 25)
    shadows = Image.new('L', SIZE)
    shadow = ImageDraw.Draw(shadows)
    for s in (-1, 1):
        for row in ROWS:
            mid = CX+s*144
            shadow.polygon([(mid-69, row-8), (mid+69, row-8), (mid+69+s*11, row+10),
                            (mid-69+s*11, row+10)], 115)
        for z in (132, 222, 312):
            oval(shadow, CX+s*z, 178+(z-132)//2, 38, 22, 156)
    shadow.polygon([(259, 177), (509, 177), (509, 215), (477, 230), (291, 230), (259, 215)], 110)
    soft = np.asarray(shadows.filter(ImageFilter.GaussianBlur(5)), dtype='f')
    pixels *= (1-(soft*.64+np.asarray(shadows)*.36)/255)[..., None]
    for s in (-1, 1):
        for row in ROWS:
            light(pixels, CX+s*144, row-2, 91, 10, (-18, -17, -23))
    mask = Image.new('L', SIZE)
    ImageDraw.Draw(mask).polygon(FLOOR, 255)
    image.paste(Image.fromarray(pixels.clip(0, 255).astype('uint8')), (0, 0), mask)


def finish(image, front, flames, rng):
    image.paste(front, mask=front)
    rgb = np.asarray(image, dtype='f')
    y, x = np.ogrid[:512, :768]
    light(rgb, CX, 84, 161, 153, (4, 22, 27))
    light(rgb, CX, 175, 93, 57, (24, 6, 3))
    light(rgb, CX, 486, 104, 40, (89, 53, 14))
    for s in (-1, 1):
        for j in range(3):
            u = CX+s*(177+90*j)
            v = 200+45*j
            light(rgb, u, v-86, 48, 92, (37, 16, 0) if j != 1 else (0, 23, 37))
            across = x-u+s*(y-v+59)*.71
            for delta, width in ((-14, 4), (2, 10), (10, 4)):
                rays = np.clip(1-abs(across+delta)/width, 0, 1)**.4
                rays *= np.clip((y-v+114)/69, 0, 1)*np.clip((v+88-y)/91, 0, 1)
                rgb += rays[..., None]*((16, 10, 3) if j != 1 else (4, 17, 21))
        light(rgb, CX+s*103, 96, 42, 76, (4, 20, 30))
    for u, v in flames:
        if u in (72, 162, 252, 516, 606, 696):
            light(rgb, u, v, 62, 73, (58, 27, 5))
            light(rgb, u, v, 27, 34, (56, 27, 3))
        light(rgb, u, v, 21, 22, (24, 11, 2))
        light(rgb, u, v, 8, 9, (61, 34, 9))
    # Broken shafts carry the window colours into the dusty nave.
    for start, width, strength in ((-55, 18, .45), (-43, 3, .28), (-18, 7, .28), (11, 32, .51),
                                   (26, 3, .33), (38, 5, .2), (54, 13, .35)):
        beam = np.maximum(0, 1-abs(x-CX-start+(y-85)*.32)/(width+y*.015))
        rgb += (np.sqrt(beam)*np.clip((y-87)/65, 0, 1)*np.clip((384-y)/206, 0, 1)*strength)[..., None]*(22, 58, 69)
    for _ in range(95):
        v = rng.randrange(81, 304)
        u = CX+rng.randint(-72, 78)-round((v-85)*.32)
        rgb[v, u] += rng.randint(28, 100)
    # The lateral bays fall into shade first. The bottom wall is a cutaway.
    distance = np.maximum(0, abs(x-CX)-94)*.5+y-466
    shade = np.clip((abs(x-CX)/427)**2*.43+np.maximum(0, 117-y)/310, 0, .68)
    shade += .64*np.clip((distance+3)/77, 0, 1)
    shade *= 1-.94*np.exp(-((x-CX)/123)**2)
    bright = np.clip((rgb.max(axis=2)-149)/83, 0, 1)
    rgb *= (1-np.minimum(.84, shade)*(1-.67*bright))[..., None]
    rgb += np.minimum(.8, shade)[..., None]*(6, 9, 19)
    return Image.fromarray(rgb.clip(0, 255).astype('uint8'))


def build():
    rng = Random(3724)
    image = Image.new('RGB', SIZE, '#11172e')
    blocks, flames, occluders = [], [], []
    pane = rose()
    walls(image, rng, pane)
    bake_floor(image, pane, rng)
    d = ImageDraw.Draw(image)
    for s in (-1, 1):
        for bay in range(3):
            x = CX+s*(132+90*bay)
            y = 178+45*bay
            pillar(d, x, y+3, 161)
            sconce(d, flames, x, y-54)
            blocks.append([(x-17, y-9), (x+17, y-9), (x+17, y-2), (x+8, y+5), (x-8, y+5), (x-17, y-2)])
    sanctuary(d, rng, blocks, flames)
    for j, y in enumerate(ROWS):
        for s in (-1, 1):
            pew(d, CX+s*144, y, rng, blocks, occluders, (s, j) in ((1, 0), (-1, 2)))
    front = foreground(rng)
    chapel = finish(image, front, flames, rng)
    overlay = Image.new('RGBA', SIZE)
    overlay.paste(chapel, mask=front.getchannel('A'))
    data = {'floor': FLOOR, 'blocks': blocks, 'spawn': [384, 450], 'exit': [384, 468],
            'altar': [384, 246], 'flames': flames, 'occluders': occluders}
    OUT.mkdir(parents=True, exist_ok=True)
    chapel.save(OUT/'chapel.png')
    overlay.save(OUT/'chapel-front.png')
    (OUT/'chapel.json').write_text(json.dumps(data, separators=(',', ':')), encoding='utf-8')


if __name__ == '__main__':
    build()
