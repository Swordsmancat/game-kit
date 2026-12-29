"""The courtyard lamp keeper. Indexed pixel drawings on a 64 px stage."""

import json
from pathlib import Path

from PIL import Image, ImageDraw


OUT = Path(__file__).resolve().parents[3] / 'test-results' / 'moon-sun-stroll'
CELL = 64
ROOT = 32, 54

# Waxed saffron hood, hair and leather, skin, indigo wool, verdigris silk,
# brass and lit glass. Shared shadow colours tie the different materials together.
COLORS = {
    'X': '19182e', 'x': '332037', 'v': '60243a', 'r': '9b3435', 's': 'cb4e2c',
    'o': 'ea722e', 'a': 'fa9e39', 'y': 'ffcb59', 'h': 'fff195',
    'd': '472337', 'b': '733634', 'c': 'ac5531', 'n': 'df8340',
    'f': 'c3684c', 'p': 'ffab6e', 'k': 'ffd895', 'w': 'fff5c9',
    '1': '232340', '2': '2d3354', '3': '344d6c', '4': '426d86',
    '5': '668fa1', '6': 'abc1c0', 't': '185366', 'T': '167681',
    'j': '29a19b', 'J': '61d6b2', 'i': 'cbffe0',
    'u': '895044', 'g': 'c68843', 'G': 'ffcc73', 'H': 'fff5b5',
    'l': 'ffac2d', 'L': 'ffe662', '*': 'ffffdf',
}
INK = {key: (*bytes.fromhex(value), 255) for key, value in COLORS.items()}

# Each cowl is drawn looking slightly down from the courtyard camera. The
# brass pin on the right temple is attached separately so it turns out of view.
HOODS = (
    """
........xxxxxx
......xxyaaaasx
.....xhyyaaaoosxx
....xhyyyyaaaossrx
...xyyaaayyaaossrvx
..xyaaaayhhyaaossrvx
..xyaayhyyyyhyaosrvx
.xyaayyaaaoooyyaosrvx
.xaayyovvxxxxvsyaosrx
.xaayvdccbbdddxryasrx
.xoyvdcnbdbbdbdxryorx
.xoyxbcbfppbfbdxvyorx
.xsaxdbpXXkpXXpdbyaox
.xrsxbfpX2kkX2pfdsosx
..xrvdcpppkkpppcbrsx
..xvrdbcfpkkpfcbdvx
...xxvdxbffffbxdxx
.....xxxvrrrrvxx
""",
    """
......xxxxxxx
....xxoyyyyyaaxx
...xayhhyyyaaaosx
..xoyyyyyaayyyaosx
..xayaaaaayhyyhyosx
.xyaaaaaayyaaasyyax
.xaaaooayyaorrvsoyhx
.xoaaooyyorddbbdrayx
.xooooayardcndbbdxox
.xsoosayvdbccdbcbvx
.xsossayxbcbffpbfpx
.xrsssoaXdbfXXpkpXx
..xrrssoxdbpX2pkpXx
..xvrrsoxcpffpkkkpx
...xvvrsxdbcpkkkpx
....xxvrvdbbfppfx
......xxxvdrvvxx
.........xxxxx
""",
    """
......xxxxxxxx
....xxyaayyyaaxx
...xoyhhyyyyyaasx
..xoyyyyaaaaayyyox
.xayyaaaoooaaoyhysx
.xyaaaaoossooaoayhax
.xaaaaoosrrsooaosyhx
.xoaaossrvvrsooasroyx
.xoooosrrsvxvsoasxvax
.xssoossoosrxvsoaxdcx
.xrssooaosrrxvsoaxcbx
..xrrsoossrvxvroaxcfx
..xvrrssrvvrxvrsafXXx
...xvvrrrvrsoxrsbfXkpX
....xxvvrsoosrxscppkx
......xvrrsvvvxdbpkpx
.......xxxxxrvxdbffx
...........xxxxxxx
""",
    """
......xxxxxxxx
....xxoayyhhyyxx
...xayhhyyyyyaaox
..xayyyyyaaaaoyyox
.xoyyaaaaooooaoyyax
.xyaaaaosssooooayahx
.xaaaooooooooossyoyx
.xoaaaooooaooosryoax
.xsoooooooossorvsoox
.xroosssooosrrvssoox
.xvsssoosssrvvrsosrx
.xrssoaaosrrsoossrvx
xvsooyoosooaaosrvrx
xrarvsosoooosrrvrx
xosrvrrsssrrrsvsx
xrvxxxvvvrrrvvxx
xgx....xxxxxxx
""",
    """
.......xxxxxxx
.....xxoyyyyyaxx
....xyhhyyyyyaaox
...xyyyyyaaaaaaosx
..xyyaaaaaaooooosrx
..xyaaaaaaooooooorx
.xyaaaaooosoooaaoosx
.xaaaoooossoooyaaosx
.xoooooossooaaoaosrx
.xsoossssoaaaosossrx
.xrsoossoyyyoossrrvx
..xrsooayyaoosrrrvx
..xvrssoaaosrvvrrvx
...xvrrssosrvvrrvx
....xvrrrsoosvrvx
.....xxvvsoosvxx
.......xxvsrvx
.........xgxx
""",
)

# Outer cape, contrasting split lining and the tunic beneath it. The rose
# window star embroidered between the shoulders is seen on the return trip.
COATS = (
    """
.......XXXXXXXXX
.....X3TjjTTTTtt2X
....X4jJjTTttttt32X
...X3jTt22211112t32X
...X4Tt21ugGgu12tt2X
..X3Tt21dXgHgXb12t32X
..X4t21cb2XgX2bc12t2X
..XTt21b2334322c12ttX
.X3T21db2334322cb12t2X
.X4t21b23ttTtt22d12t2X
.XT21Xd3TtjTjtT2dX12tX
X3t21XbddugGguddbX1222X
X421X1buuugHguuub1X122X
Xt21X1223ttTtt2211X112X
X2uX122233343322211Xu1X
XgX1X2223332332221X1XgX
XX1X.Xg322222222gX.X1XX
.X....XgguuuuuggX....X
.......XXXXXXXXX
""",
    """
........XXXXXXXX
......X3jJjTTTtt2X
.....X4jjTTttttt32X
....X4jTt3221111t32X
....XjTt321uugGg12tX
...X4Ttt21dcXgHg12t2X
...XjTt321bcbXgX21t2X
..X4Tt321X2bc32231t2X
..XjTt321X23bctT212tX
.X4Tt3321X3ttbcT212t2X
.XTTt3221X3Tjtbc21122X
.XTtt3211XdduuuGgd122X
X3tt3221X1bbbuuHgdb12X
X4t33221X1233ttT2211uX
X3t3221X12233343221XgX
X2u221X12233322221XX
Xg2uuX11Xggu222ugX
X1XggX1X.XXuggugX
.X.XXXX....XXXXX
""",
    """
.......XXXXXXXXXX
.....X4jjJjTTttt2X
....XjJjTTtttt322X
....XjTTtt3221122X
...X4TTtt3221dbXt2X
...XjTTt3221dbb12tX
..X4TTtt321XcbX32t2X
..XjTtt3321XbdX32t2X
..XTt3t3321XbX3T212X
.X4Tt3tt321XbX3T212X
.XjTt3t3221XdX32211X
.XTtt33221Xddduugd1X
X4Tt332221X1bbuugdbX
X3tt33221X1223tT211X
Xt33t3221X12333321X
X2u32221X12233322uX
Xg2uu21X1Xug322ugX
X1XgguuX1XXgguugX
.X.XXXXXX..XXXXX
""",
    """
.......XXXXXXXXX
.....X4jjJjTtttt2X
....X4jJjTTttttt32X
...X4jTTttt3222222X
...XTt33ttt2222t3t2X
..X3Tt3tTt32223tt32X
..X4Tt33t322g2tTt32X
..XTTt32222uGg3Tt32X
.X3Tt3222ugGJHgt332X
.X4Tt33t32ugGg3t322X
.XTttt3t322g233t322X
X3Ttt3tt3322t3t33212X
X4t333tT3322tt332212X
Xt3323tT3322t333211uX
X2233ttt3322333221ugX
Xu222333322333221ugX
Xgguu2222233321uggX
.XXXgguu22222ugXX
....XXgguuuggXX
......XXXXXXX
""",
    """
.......XXXXXXXXX
.....X4jjJjTTTtt2X
....X4jJjTTttttt32X
...X4jTTtt322222tt2X
...XTTt33tt2222ttt2X
..X4Tt33tTt3u3ttt322X
..XjTt33tT32G22ttt32X
..XTt332t32gHg23tt32X
.X3Tt32222gGJGg223322X
.X4Tt33t2gGJiJGg23322X
.XTtt3tt32gGJGg23t322X
X3Ttt3tT332gHg233t3221X
X4t333tT3322G2233tt321X
Xt3323tT3322u2233tt321X
X2233ttt3322222333t321X
Xu2223333223332233322uX
Xgguu22222333332222uggX
.XXXgguu222333222ugXXX
....XXgguuu222uggXX
......XXXgguggXX
.........XXXXX
""",
)

# Boots are registered to the centre of the sole, not the heel. Show the
# gaiter cuff, a turned-up welt, and a lighter worn toe on the forward boot.
BOOTS = (
    (2, ('XbcbX', 'XnccX', 'XdbdX', 'XbcbdX', 'XcncbX', 'Xubbux', '.XXXX')),
    (2, ('XbcbX', 'XnccX', 'XdbdX', 'XbcbbX', 'XbcgnbX', 'XduubdX', '.XXXXX')),
    (2, ('XbcbX', 'XnccX', 'XdbdX', 'XbcbdbbX', 'XbbccngcX', 'XddubbudX', 'XXX.XXXX')),
    (2, ('XbcbX', 'XnccbXX', 'XdbdbccX', 'XbcdbcdX', 'XbbddXX', 'XduuX', '.XXX')),
    (2, ('XbcbX', 'XnccX', 'XdbdX', 'XbcbX', 'XbbbX', 'XuduX', '.XXX')),
)

BAG = ('..XXX...', '.XcncXXX', 'XncccnncX', 'XcbcccccX', 'XbcbbbbbX', 'XcbgGgdbX',
       'XcbxgXcbX', 'XbcbbbbdX', '.XbbdddX', '..XXXXX')
LANTERN = ('...xgx...', '..xgGcx..', '.xGGgcbx.', 'xgGyyagbx', 'xgLHHHlgx', 'xgH**HLgx',
           'xgH***Lgx', 'xglH*Hlgx', 'xcGlllabx', '.xuggubx.', '...xgx...')


def stamp(image, x, y, rows, flip=1, inks=INK):
    pixels = image.load()
    for j, row in enumerate(rows):
        for i, key in enumerate(row):
            if key != '.':
                pixels[x + flip * i, y + j] = inks[key]


def stroke(draw, key, width, *points):
    draw.line(points, fill=INK[key], width=width, joint='curve')


# Forward heel displacement, clearance, knee. The loaded foot travels back
# three ground pixels per frame for a 24 px cycle (one metre on this set).
STRIDE = ((6, 0, 4), (3, 0, 4), (0, 0, 2), (-3, 0, 0),
          (-6, 1, -2), (-5, 3, 0), (0, 4, 4), (5, 2, 6))
# Signed facing on the ground plane, projected depth is half the ground run.
DIAG = 2 ** -0.5
DIRECTIONS = ((0, 1), (DIAG, DIAG), (1, 0), (DIAG, -DIAG),
              (0, -1), (-DIAG, -DIAG), (-1, 0), (-DIAG, DIAG))
# Shoulder, hand and satchel blocking. The keeper carries the lamp in the
# right hand, opening the elbow on the far side so the glass clears the cape.
GRIP = ((-13, 34), (-7, 37), (11, 36), (13, 33),
        (15, 32), (15, 31), (-13, 31), (-13, 34))
POUCH = ((7, 40), (7, 38), None, (-8, 37),
         (-8, 40), (-6, 41), (0, 41), (6, 41))
REACH = ((10, 35), (14, 29), (16, 28), (14, 22),
         (-14, 21), (-15, 24), (-16, 29), (-15, 30))


def leg(image, view, flip, hip, knee, foot, near, swing, seated):
    draw = ImageDraw.Draw(image)
    x, y = foot
    ankle = x, y - 4
    for width, ink in ((6, 'X'), (4, '3' if near else '2')):
        stroke(draw, ink, width, hip, knee, ankle)
    stroke(draw, '4' if near else '3', 2, (knee[0] - 1, knee[1] - 1), (x - 1, y - 5))
    ox, boot = BOOTS[view]
    if seated and view < 3:
        stamp(image, knee[0] - 3, knee[1] - 3, ('.XXXX.', 'X4553X', 'X3443X', 'X3332X', 'X2322X'))
        if view == 0:
            boot = ('XnccX', 'XdbdX', 'XbcbX', 'XngcX', 'XduuX', 'XxddX', '.XXX')
    elif swing and view == 2:
        boot = ('XbcbX', 'XnccX', 'XdbdX', 'XbcbX', 'XbbccbXX', '.XduungcX', '..XXXXXX')
    elif swing and view == 4:
        boot = ('XbcbX', 'XnccX', 'XdbdX', 'XuduX', 'XxddX', 'Xudux', '.XXX')
    inks = INK if near else INK | {'b': INK['d'], 'c': INK['b'], 'n': INK['u'], 'g': INK['c']}
    stamp(image, x - ox * flip, y - 6, boot, flip, inks)


def sleeve(image, shoulder, grip, side, raised, near):
    draw = ImageDraw.Draw(image)
    x, y = grip
    sx, sy = shoulder
    elbow = ((sx + x) // 2 - side, (sy + y) // 2 + (3 if raised else 2))
    cuff = (x - side * 2, y + (1 if raised else -1))
    for width, ink in ((6, 'X'), (4, '3' if near else '2')):
        stroke(draw, ink, width, shoulder, elbow, cuff)
    stroke(draw, 'T' if near else 't', 2, (sx, sy - 1), (elbow[0], elbow[1] - 1), (cuff[0], cuff[1] - 1))
    stamp(image, cuff[0] - side, cuff[1] - 2, ('gX', 'Gg', 'gX', 'uX'), side)
    if raised:
        stamp(image, x - side, y - 2, ('.xx.', 'xpkx', 'xkpkx', 'xfpx', '.xx'), side)
    else:
        stamp(image, x - side, y - 1, ('xppx', 'xkpf', 'xffx', '.xx'), side)


def lantern(image, grip, sway):
    x, y = grip
    cx, cy = x + sway, y + 8
    draw = ImageDraw.Draw(image)
    for sign, ink in ((-1, 'G'), (1, 'u')):
        stroke(draw, ink, 1, (x + sign, y), (cx + sign * 2, y + 2), (cx + sign, y + 4))
    stamp(image, cx - 4, cy - 5, LANTERN)
    return cx, cy


def coat(image, view, flip, bx, by, wave, lift):
    # Start the fold below the embroidery. The loose hem follows the
    # crossing legs a beat later, without crawling up the brooch.
    for j, row in enumerate(COATS[view].strip().splitlines()):
        weight = max(0, j - 10)
        shift = round(weight * wave / 10)
        tuck = round(weight * lift / 10)
        stamp(image, bx - 11 * flip + shift, by + 27 + j - tuck, (row,), flip)


def frame(direction, column):
    image = Image.new('RGBA', (CELL, CELL))
    dx, dz = DIRECTIONS[direction]
    view = min(direction, 8 - direction)
    flip = -1 if direction > 4 else 1
    walk = 2 <= column <= 9
    sit, reach = column == 10, column == 11
    phase = column - 2 if walk else 0
    bob = (0, 1, 0, -1, 0, 1, 0, -1)[phase]
    lean = (0, 1, 1, 1, 0, -1, -1, -1)[phase]
    swing = (-2, -2, -1, 1, 2, 2, 1, -1)[phase] if walk else 0
    wave = (1, 2, 2, 1, -1, -2, -2, -1)[phase] if walk else 0
    lift = (1, 0, 0, 1)[phase % 4] if walk else 0
    offset = -9 if sit else 2 if reach else 1 if walk else 0
    bx = ROOT[0] + round(dx * offset - dz * lean)
    by = bob + round((dz * offset + dx * lean) / 2) + (6 if sit else 0)
    breath = int(column == 1)

    def ground(lateral, forward, height):
        return (ROOT[0] + round(dx * forward - dz * lateral),
                ROOT[1] + round((dz * forward + dx * lateral) / 2) - height)

    legs = []
    for side in (-1, 1):
        beat = (phase + (4 if side < 0 else 0)) % 8
        step, clearance, bend = STRIDE[beat] if walk else (0, 0, 0)
        foot = ground(3 * side, step, clearance)
        knee = ground(3 * side, bend - 2 if sit else bend, 9 + clearance // 2)
        hip = ground(2 * side, -9 if sit else 0, 10 if sit else 15 - bob)
        legs.append((dx * side * 3 + dz * step, hip, knee, foot, walk and beat in (4, 5, 6)))

    def paint_legs():
        for index, (_, hip, knee, foot, raised) in enumerate(sorted(legs)):
            leg(image, view, flip, hip, knee, foot, index or view in (0, 4), raised, sit)

    if not sit or view >= 3:
        paint_legs()

    def shoulder(side):
        return bx - round(5 * side * dz), 30 + by + round(2 * side * dx) - breath

    gx, gy = GRIP[direction]
    # Lower the light to clear the reaching hand as it crosses the body.
    if reach and direction in (6, 7):
        gy += 5
        gx += 3
    grip = (bx + gx + round(swing * dx),
            gy + by + round(swing * dz / 2) - breath - (5 if sit else 2 if reach else 0))
    if reach:
        fx, fy = REACH[direction]
        free = bx + fx, by + fy
    elif sit:
        free = bx + round(6 * dx + 4 * dz), by + 38 + round(3 * dz - 2 * dx)
    else:
        free = (bx + round(8 * dz - 2 * swing * dx),
                by + 38 - round(3 * dx + swing * dz) - breath)
    free_side = 1 if free[0] > bx else -1
    lamp_side = 1 if gx > 0 else -1
    lamp_near = direction in (0, 1, 2, 3, 7)
    free_near = direction in (0, 5, 6, 7) or reach and direction in (1, 2)
    crossing = reach and direction == 7
    sway = (-1, -1, -1, 0, 1, 1, 1, 0)[phase] * flip if walk else 0

    if not free_near:
        sleeve(image, shoulder(-1), free, free_side, reach, False)
    if not lamp_near:
        sleeve(image, shoulder(1), grip, lamp_side, False, False)
        core = lantern(image, grip, sway)
    coat(image, view, flip, bx, by, wave - round(2 * dx) if walk else 0, lift + 4 * sit)
    if sit and view < 3:
        paint_legs()
    if POUCH[direction]:
        px, py = POUCH[direction]
        px += bx + round(wave / 2)
        py += by - 2 * sit
        stamp(image, px - 4, py - 4, BAG)
    if free_near and not crossing:
        sleeve(image, shoulder(-1), free, free_side, reach, True)
    if lamp_near:
        sleeve(image, shoulder(1), grip, lamp_side, False, True)
        core = lantern(image, grip, sway)
    if crossing:
        sleeve(image, shoulder(-1), free, free_side, True, True)

    hx = bx - 10 * flip + (round(dx) if reach else 0)
    hy = 13 + by - breath
    stamp(image, hx, hy, HOODS[view].strip().splitlines(), flip)
    if view in (2, 3, 4):
        tip = {2: 3, 3: 1, 4: 10}[view]
        tx = hx + flip * (tip - 1) + round(wave / 2)
        ty = hy + (12 if view == 2 else 15 if view == 3 else 17)
        stamp(image, tx, ty, ('.g.', 'uGg', '.v.', 'rsr', 'sor', 'rv.'), flip)
    if direction in (0, 1, 2, 3):
        pin_x = (2, 6, 10, 16)[direction]
        stamp(image, hx + pin_x - 1, hy + 10, ('.g.', 'GiG', 'gJg', '.u.'))
    return image, core


def build():
    atlas = Image.new('RGBA', (12 * CELL, 8 * CELL))
    cores = []
    for row in range(8):
        line = []
        for col in range(12):
            sprite, center = frame(row, col)
            atlas.paste(sprite, (col * CELL, row * CELL))
            line.append(center if sprite.getpixel(center) == INK['*'] else None)
        cores.append(line)
    art = OUT / 'art'
    art.mkdir(parents=True, exist_ok=True)
    atlas.save(art / 'traveler.png')
    (art / 'traveler.json').write_text(json.dumps(cores), encoding='utf8')

    proof = OUT / 'proof'
    proof.mkdir(parents=True, exist_ok=True)
    poses = [[(row, col) for row in range(8)] for col in (0, 2, 10, 11)]
    gait = [[(row, col) for col in range(2, 10)] for row in range(8)]
    for name, grid, scale, bg in (('traveler', poses, 4, '#897e82'),
                                  ('traveler-walk', gait, 3, '#536581')):
        sheet = Image.new('RGB', (8 * 50, len(grid) * 52), bg)
        for j, line in enumerate(grid):
            for i, (row, col) in enumerate(line):
                x, y = col * CELL, row * CELL
                crop = atlas.crop((x + 7, y + 8, x + 57, y + 60))
                sheet.paste(crop, (i * 50, j * 52), crop)
        size = sheet.width * scale, sheet.height * scale
        sheet.resize(size, Image.Resampling.NEAREST).save(proof / f'{name}.png')
    print('Lamp cores visible by direction:', [sum(point is not None for point in line) for line in cores])


if __name__ == '__main__':
    build()
