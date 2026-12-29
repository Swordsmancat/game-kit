"""The kestrel knight. Draw directly on the final grid from a set of acting keys."""
from __future__ import annotations

from math import cos, dist, radians, sin

from pixel_forge import PixelCanvas, PixelPalette, add, aim, axis, blend, segment


_PALETTE = PixelPalette({
    '#': '151429',
    'abcde': '24213b 393452 514e70 716b8c 9e93a6',  # undercoat
    'ijklmno': '283453 3a5672 54839a 7cb5ba b0dbd1 e1f1db fff7d7',  # cold steel
    'fgh': '563043 914638 ca6e36',
    'GHI': 'eda642 ffda75 fff5b8',
    'rstuv': '531e42 962041 d9393e f7663e ffa354',  # mantle
    'xy': '23caca 9bffec',
    '1234': 'de00ff 00ff30 003aff ffff00',  # temporary signals
})

# Ground is y=140. Coordinates specify ground contacts, not a fitted bounding box.
# Key timing is separate from the fraction of the arc used for each breakdown.
# beat, ms, hip, collar, front toe, elbow, grip, blade angle, trailing hem, breakdowns
_KEYS = [
    ('Guard', 130, (76, 108), (78, 85), (103, 140), (77, 100), (97, 93), -48, (43, 113), [(0.4, 55)]),
    ('Sink', 75, (72, 112), (75, 89), (103, 140), (73, 99), (93, 86), -76, (44, 111), [(0.5, 55)]),
    ('Lift', 60, (69, 107), (68, 83), (102, 138), (75, 88), (90, 70), -118, (40, 110), [(0.55, 55)]),
    ('Coil', 75, (68, 105), (64, 82), (102, 135), (72, 72), (76, 53), -164, (34, 107), [(0.6, 62)]),
    ('Load', 122, (69, 106), (65, 83), (105, 134), (54, 70), (57, 53), -193, (31, 100), []),
    ('Plant', 46, (78, 109), (78, 85), (114, 140), (66, 72), (69, 54), -174, (24, 94), [(0.52, 32)]),
    ('Drive', 29, (85, 111), (91, 88), (114, 140), (99, 78), (99, 62), -108, (29, 82), [(0.52, 26)]),
    ('Cut', 25, (88, 115), (102, 95), (114, 140), (110, 93), (122, 87), -17, (38, 77), []),
    ('Contact', 108, (89, 118), (106, 102), (114, 140), (109, 115), (126, 110), 33, (47, 77), []),
    ('Compress', 61, (90, 120), (108, 105), (114, 140), (108, 120), (123, 114), 28, (56, 86), []),
    ('Recoil', 58, (88, 116), (103, 99), (114, 140), (104, 113), (123, 105), 25, (56, 102), [(0.55, 61)]),
    ('Gather', 78, (84, 112), (94, 91), (114, 140), (95, 106), (115, 101), 11, (53, 118), [(0.5, 70)]),
    ('Return', 75, (79, 109), (84, 86), (108, 137), (84, 103), (104, 98), -19, (51, 120), [(0.6, 72)]),
    ('Settle', 100, (76, 108), (78, 85), (103, 140), (77, 100), (97, 93), -48, (45, 116), []),
]


def recipe():
    keys = []
    for beat, ms, hip, neck, toe, elbow, grip, angle, hem, breakdowns in _KEYS:
        angle = radians(angle)
        points = dict(hip=hip, neck=neck, toe=toe, heel=(55, 140), elbow=elbow, grip=grip,
                      tip=add(grip, round(55*cos(angle)), round(55*sin(angle))), hem=hem)
        key = dict(note=beat, durationMs=ms, points=points)
        if beat == 'Contact':
            key['event'] = 'contact'
        if breakdowns:
            key['between'] = [dict(t=t, durationMs=d) for t, d in breakdowns]
        keys.append(key)
    return dict(action='attack', size=[186, 146], loop=False, keys=keys,
                description='Kestrel knight, beaked ivory helm, red split mantle. Face right. '
                            'Near hand at crossguard, far hand one fist closer to pommel. '
                            'Both boots return to the guard stance. Ground y=140.',
                bones=[['toe', 'hip', 'heel'], ['hip', 'neck', 'hem'], ['elbow', 'grip'], ['farElbow', 'rear']],
                signals={
                    'near sleeve': dict(color='#de00ff', restore='#514e70', path=['neck', 'elbow'], width=9),
                    'far sleeve': dict(color='#00ff30', restore='#393452', path=['neck', 'farElbow'], width=8),
                    'near gauntlet': dict(color='#003aff', restore='#7cb5ba', path=['grip'], width=7),
                    'far gauntlet': dict(color='#ffff00', restore='#54839a', path=['rear'], width=7),
                }, hands={'grip': 5, 'rear': 4}, weaponWidth=16)


def _joint(start, end, reach, side):
    # A foreshortened two-link limb with equal upper and lower segments.
    mid = blend(start, end, .5)
    half2 = (start[0]-mid[0])**2 + (start[1]-mid[1])**2
    return axis(mid, aim(start, end))(0, side * max(0, reach*reach-half2)**.5)


class _Brush:
    def __init__(self, canvas, transform):
        self.canvas = canvas
        self.at = transform

    def __call__(self, color, *points):
        self.canvas.poly(color, *(self.at(x, y) for x, y in points))

    def line(self, color, *points, w=1):
        self.canvas.line(color, *(self.at(x, y) for x, y in points), w=w)


def _leg(c, hip, foot, far):
    ankle = add(foot, -8, -5)
    knee = _joint(hip, ankle, 18 if far else 16, -1)
    trouser = _Brush(c, segment(hip, knee))
    trouser('#', (-6, 0), (5, -.2), (7, .36), (5, 1.12), (-4, 1.18), (-7, .5))
    trouser('a' if far else 'b', (-6, .25), (5, 0), (6, .4), (4, 1), (-3, 1.1), (-6, .5))
    trouser('b' if far else 'c', (0, .18), (4, 0), (5, .37), (2, .7), (4, .7), (2, 1), (-2, .7))
    trouser.line('#', (-4, .68), (1, .8), (-1, .88))
    shin = _Brush(c, segment(knee, ankle))
    shin('#', (-4, -.2), (5, -.1), (3, 1.2), (-3, 1.2), (-5, .37))
    shin('i' if far else 'j', (-4, 0), (4, 0), (2, 1), (-2, 1), (-4, .4))
    shin('k' if far else 'l', (0, .2), (3, .1), (2, .86), (1, .68))
    shin.line('b', (-3, .44), (2, .56))
    shin.line('g' if far else 'G', (-3, .35), (3, .46))
    cap = _Brush(c, axis(knee))
    cap('#', (-4, -4), (2, -5), (6, 0), (2, 5), (-4, 3))
    cap('j' if far else 'l', (-3, -3), (2, -4), (5, 0), (2, 3), (-3, 2))
    cap('k' if far else 'n', (1, -3), (4, 0), (1, 1), (-2, -2))
    boot = _Brush(c, axis(foot))
    boot('#', (-12, -7), (-5, -6), (-3, -4), (0, -3), (1, -1), (0, 0), (-12, 0))
    boot('a' if far else 'b', (-11, -5), (-6, -5), (-4, -3), (-1, -2), (-1, -1), (-11, -1))
    boot.line('i' if far else 'k', (-11, -1), (-6, -1), (-5, -2), (-1, -2))
    boot.line('k' if far else 'm', (-5, -4), (-2, -3))


def _mantle(c, neck, hem, hip):
    # Two different delayed hems. The lower panel drags as the collar comes forward.
    tail = _Brush(c, segment(neck, hem))
    tail('#', (-5, -.05), (7, 0), (12, .48), (10, .73), (15, .96), (4, .84),
         (-2, 1.05), (-8, .84), (-10, .58), (-7, .26))
    tail('r', (-5, 0), (7, .06), (11, .5), (9, .73), (13, .92), (3, .8), (-2, 1), (-8, .8), (-9, .5))
    tail('s', (-5, 0), (3, .08), (8, .59), (10, .85), (4, .73), (-2, .94), (-7, .77), (-8, .55))
    tail('t', (-4, .01), (0, .04), (5, .43), (4, .71), (0, .81), (-4, .8), (-1, .59), (-6, .32))
    tail('u', (0, .07), (4, .13), (8, .43), (8, .6), (6, .46))
    tail('r', (-3, .36), (0, .58), (-5, .8))
    tail.line('h', (-6, .76), (-2, .9), (3, .75), (9, .81))
    tail.line('H', (-3, .84), (-2, .9), (0, .85))
    tab = _Brush(c, segment(hip, add(hem, 7, 14)))
    tab('r', (-3, 0), (7, 0), (4, .7), (-4, 1), (-2, .7), (-5, .4))
    tab('s', (0, .05), (4, .19), (1, .72), (-2, .83))


def _coat(c, hip, neck):
    chest = _Brush(c, segment(neck, hip))
    chest('#', (-9, -.2), (7, -.1), (11, .35), (7, .87), (11, 1.5), (-1, 1.32), (-12, 1.56), (-8, .87), (-12, .25))
    chest('i', (-9, -.13), (6, 0), (9, .35), (5, .88), (9, 1.39), (0, 1.26), (-10, 1.44), (-6, .9))
    chest('k', (0, .03), (7, .1), (9, .33), (5, .68), (-4, .37))
    chest('m', (1, .1), (7, .16), (9, .33), (6, .44), (4, .25))
    for v in (.54, .69):
        chest.line('b', (-5, v-.13), (2, v+.06), (6, v))
        chest.line('l', (0, v-.05), (3, v), (6, v-.07))
    chest('b', (-6, .95), (2, 1), (-2, 1.25), (-9, 1.4))
    chest.line('G', (-9, 1.36), (-3, 1.21), (0, 1.09))
    chest('f', (-8, .75), (7, .88), (7, 1.04), (-8, .93))
    chest.line('h', (-7, .77), (7, .91))
    c.rivet(chest.at(3, .95), 'f', 'G', 'I')
    collar = _Brush(c, axis(neck))
    collar('r', (-9, -5), (7, -4), (10, 0), (4, 6), (-7, 2))
    collar('t', (-10, -5), (7, -4), (9, 0), (5, 3), (-8, 0))
    collar.line('v', (-7, -3), (5, 0), (9, -1))


def _helm(c, neck, pitch):
    h = _Brush(c, axis(add(neck, 2+pitch*6, -11+pitch*5), pitch*.72))
    h('#', (-9, 0), (-8, -6), (-4, -10), (5, -10), (10, -6), (10, 1), (6, 9), (-2, 8), (-9, 5))
    h('j', (-8, 0), (-7, -6), (-4, -9), (4, -9), (9, -5), (8, -1), (-1, 3), (-8, 5))
    h('l', (-7, -2), (-6, -6), (-3, -9), (4, -9), (8, -6), (8, -2), (1, 0))
    h('n', (-6, -5), (-3, -9), (4, -9), (8, -5), (7, -3), (1, -7))
    h('o', (0, -8), (5, -8), (8, -5), (4, -6))
    # Swept bronze crest and temple hinge.
    h('g', (-12, -14), (-4, -12), (3, -9), (7, -4), (2, -6), (-6, -8))
    h('G', (-12, -14), (-4, -12), (2, -10), (6, -6), (0, -9), (-7, -10))
    h.line('I', (-10, -14), (-4, -12), (1, -10))
    h('a', (0, -2), (9, -3), (8, 3), (5, 8), (1, 6))
    h('t', (1, 0), (9, -2), (5, 2), (3, 2))
    h.line('I', (4, 1), (8, -1))
    h('m', (-5, -3), (0, -2), (3, 4), (6, 7), (1, 7), (-3, 4))
    h('o', (-1, 0), (3, 4), (2, 6), (0, 4))
    h('g', (9, -3), (15, 1), (13, 5), (12, 3), (7, 3))
    h('H', (9, -3), (15, 1), (7, 2))
    h.line('I', (9, -3), (14, 0))
    h('o', (-4, -4), (4, -4), (11, -6), (9, -3), (3, -2))
    c.rivet(h.at(-4, 0), 'i', 'G', 'I')
    h.line('l', (-8, 3), (-5, 2))


def _arm(c, start, elbow, wrist, far):
    upper = _Brush(c, segment(start, elbow))
    upper('#', (-5, 0), (6, -.14), (5, .6), (4, 1.17), (-4, 1.17), (-6, .45))
    upper('a', (-4, 0), (4, 0), (4, .6), (3, 1.1), (-3, 1.09), (-5, .4))
    upper('2' if far else '1', (-3, 0), (4, .01), (2, .9), (-2, .75))
    upper.line('b', (-4, .51), (1, .73), (4, .6))
    bracer = _Brush(c, segment(elbow, wrist))
    bracer('#', (-4, -.15), (3, -.24), (5, .1), (3, 1.15), (-4, 1))
    bracer('i' if far else 'j', (-3, -.08), (3, -.13), (4, .12), (2, .92), (-3, .85))
    bracer('j' if far else 'l', (-1, .02), (3, 0), (2, .69), (0, .61))
    bracer.line('k' if far else 'n', (2, 0), (2, .45))
    bracer.line('g' if far else 'G', (-3, .61), (2, .71))
    if not far:
        p = _Brush(c, axis(start))
        p('#', (-10, 2), (-7, -5), (-2, -7), (4, -5), (7, 3), (1, 7), (-9, 6))
        p('j', (-9, 2), (-6, -4), (-2, -6), (3, -4), (6, 2), (1, 6), (-8, 5))
        p('l', (-8, 1), (-5, -4), (-2, -5), (3, -3), (4, 1), (0, 3))
        p('n', (-7, -1), (-4, -5), (1, -4), (3, -2), (0, -2), (-3, 0))
        p.line('G', (-8, 3), (0, 5), (5, 2))
        p.line('I', (0, 5), (3, 3))
        c.rivet(p.at(0, 0), 'i', 'G', 'I')


def _blade(c, grip, tip):
    blade = _Brush(c, axis(grip, aim(grip, tip), dist(grip, tip)/55))
    blade('#', (-18, -3), (9, -3), (9, 3), (-18, 3))
    blade('g', (-17, -2), (8, -2), (8, 1), (-17, 1))
    blade.line('h', (-16, -1), (7, -1))
    c.rivet(blade.at(-17, 0), 'f', 'G', 'I')
    blade('i', (7, -6), (40, -5), (55, 0), (42, 6), (14, 6), (9, 4))
    blade('l', (10, -5), (40, -4), (55, 0), (42, 5), (16, 5), (11, 3))
    blade('n', (12, 1), (53, 0), (42, 5), (16, 5), (11, 3))
    blade('o', (27, 4), (45, 3), (54, 0), (42, 5), (18, 5))
    blade('j', (10, -4), (43, -3), (52, 0), (20, 2), (13, 1))
    blade('i', (10, -3), (39, -2), (47, 0), (20, 1))
    blade.line('x', (14, -1), (40, -1))
    blade.line('y', (19, -1), (28, -1))
    blade.line('o', (30, -4), (40, -4), (51, -1))
    for side in (-1, 1):
        blade('f', (5, 0), (5, side*8), (12, side*12), (9, side*6), (15, 0))
        blade('G', (6, 0), (6, side*7), (11, side*11), (8, side*6), (14, 0))
        blade.line('I', (6, side*6), (11, side*10))
    blade('g', (5, 0), (10, -5), (16, 0), (10, 5))
    blade('i', (7, 0), (10, -3), (13, 0), (10, 3))
    c.rivet(blade.at(10, 0), 'i', 'x', 'o')
    for x, key, light in [(-10, '4', 'l'), (0, '3', 'n')]:
        blade('#', (x-4, -3), (x+1, -5), (x+4, -3), (x+4, 2), (x, 5), (x-4, 3))
        blade('j', (x-3, -2), (x+1, -4), (x+3, -2), (x+3, 2), (x, 4), (x-3, 2))
        blade(key, (x-3, -1), (x, -3), (x+3, -2), (x+2, 2), (x-2, 2))
        blade.line(light, (x-2, -2), (x+1, -3), (x+2, -2))
        blade.line('i', (x-1, 1), (x+1, 0), (x+3, 1))
        blade.line(light, (x+1, 1), (x+2, 2))


def paint(points):
    """Resolve the trailing hand against the hilt before drawing either arm."""
    hip, neck = points['hip'], points['neck']
    grip, tip = points['grip'], points['tip']
    rear = axis(grip, aim(grip, tip))(-10, 0)
    shoulder = add(neck, 4, 2)
    far_elbow = _joint(shoulder, rear, 14, 1)
    points.update(rear=list(map(round, rear)), farElbow=list(map(round, far_elbow)))
    c = PixelCanvas(_PALETTE, half_size=100)
    c.origin = 0
    _mantle(c, neck, points['hem'], hip)
    _leg(c, add(hip, 3, 0), points['toe'], True)
    _leg(c, add(hip, -4, 0), points['heel'], False)
    _arm(c, shoulder, far_elbow, rear, True)
    _coat(c, hip, neck)
    _helm(c, neck, (neck[0]-hip[0]-2)/23)
    _arm(c, add(neck, -5, 2), points['elbow'], grip, False)
    _blade(c, grip, tip)
    ink, (x, y) = c.finish(pad=0)
    return _PALETTE.to_rgba(ink.crop((x, y, x+186, y+146)))
