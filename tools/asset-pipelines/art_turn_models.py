"""Original Kingfisher Post examples. Each builds ordinary editable model data."""
from __future__ import annotations

from math import cos, sin, pi, sqrt, hypot


# Five hand-picked steps per surface, from cool shadow to sunlit edge.
_RAMPS = {
    'night': '181528 22223a 303352 445477 657998',
    'iron': '262238 343753 526387 7694aa afd4d5',
    'steel': '393651 56718a 8cb3bc c5dce0 fff4de',
    'sea': '12213c 153956 166071 26898a 5ec1ae',
    'mint': '144052 21747a 38aa9b 77d8ac c0eebd',
    'red': '481d38 942940 ce393c f56138 ff9851',
    'wine': '341932 5b203a 90263a b64144 da5e43',
    'gold': '51253b 9c4f34 e49235 fcc952 fff099',
    'cream': '7a4d52 bb8064 edb979 ffdf9d fff6cf',
    'oak': '361c30 60303a 944737 be6841 e99456',
    'bark': '25172a 392036 602e34 8c4935 af6949',
    'coal': '0e1321 141529 1b1c32 22243e 333250',
    'glass': '159992 32d6b1 78f9cd b2ffdf e6ffeb',
    'amber': 'ed7529 ffab32 ffdd79 fff2a9 fffcd3',
}


def _model(parts, frames, detach, cell, pivot, fps):
    used = {item['material'] for solids in parts.values() for item in solids}
    return dict(cell=cell, pivot=pivot, fps=fps, ink='141426',
                materials={k: v.split() for k, v in _RAMPS.items() if k in used},
                emissive=[k for k in ('glass', 'amber') if k in used],
                parts=parts, frames=frames, detach=detach)


class _Part(list):
    def _add(self, kind, mat, center, radii, **params):
        self.append({'material': mat, 'center': center, kind: radii, **params})

    def box(self, mat, center, radii, **params):
        self._add('box', mat, center, radii, **params)

    def oval(self, mat, center, radii, **params):
        self._add('ellipsoid', mat, center, radii, **params)

    def tube(self, mat, center, r, half, **params):
        self._add('cylinder', mat, center, (r, r, half), **params)

    def rod(self, mat, a, b, r, **params):
        delta = [v-u for u, v in zip(a, b)]
        self.tube(mat, [(u+v)/2 for u, v in zip(a, b)], r, hypot(*delta)/2, axis=delta, **params)


def _elbow(a, b, length, bend):
    # Equal length two-link IK in the walking plane. Knees face forward,
    # elbows backward. The target stays locked through the support phase.
    dy, dz = b[1]-a[1], b[2]-a[2]
    k = bend * sqrt(length**2 / (dy*dy + dz*dz) - .25)
    return (a[0], (a[1]+b[1])/2 - k*dz, (a[2]+b[2])/2 + k*dy)


def _step(t):
    sway, wave = sin(2*pi*t), cos(2*pi*t)
    bob = -cos(4*pi*t)
    body = (1.45*sway, .6, 22+bob)
    points = {'hips': body, 'head': (sway, 2.3, 51+bob),
              'tail': (3*sway+5, -20+wave, 33+bob+2.4*sway)}
    support = []
    for side, sign in [('R', -1), ('L', 1)]:
        u = (t if sign == -1 else t+.5) % 1
        if u <= .5:
            reach, lift = 8-32*u, 0
            support.append('sole'+side)
        else:
            f = 2*u-1
            reach = -8 + 16*(2*f*f*(3-2*f)-f)
            lift = 5.8*sin(pi*f)**2
        points['sole'+side] = (4.4*sign, reach, lift)
        ankle = points['ankle'+side] = (4.4*sign, reach, lift+3)
        hip = points['hip'+side] = (4.4*sign, .8, body[2])
        points['knee'+side] = _elbow(hip, ankle, 10.6, 1)
        x = sign*12 + sway
        shoulder = points['shoulder'+side] = (x, 1.2 + 1.6*sign*wave, body[2]+15)
        if side == 'R':
            hand = points['grip'] = (x, 8-4*wave, body[2]+3-wave)
            shaft = (-7, 8+2*sway, 17)
            points['hammer'] = [u+18.5*v/hypot(*shaft) for u, v in zip(hand, shaft)]
        else:
            hand = points['fist'] = (x, 2+9*wave, body[2]+.5+1.5*wave)
        points['elbow'+side] = _elbow(shoulder, hand, 9.6, -1)
    return dict(points=points, support=support, travel=32*t)


def guard():
    coat, helm, arms, legs, hammer = (_Part() for _ in range(5))
    for side, sign in [('R', -1), ('L', 1)]:
        thigh = dict(joint='hip'+side, to='knee'+side)
        shin = dict(joint='knee'+side, to='ankle'+side)
        sole = dict(joint='sole'+side)
        legs.oval('night', (0, 0, 5.4), (3.6, 3.8, 7.6), **thigh)
        legs.tube('bark', (0, 0, 5.6), 3.2, 5.7, **shin)
        legs.tube('oak', (0, 0, 2.1), 3.8, 1.55, **shin)
        legs.tube('gold', (0, 0, 3.6), 3.5, .75, **shin)
        legs.oval('iron', (0, 2.5, 0), (3.2, 2, 3.4), joint='knee'+side)
        legs.box('coal', (0, 1.7, 1), (3.35, 5.4, 1), **sole)
        legs.oval('bark', (0, 1.8, 3.1), (3.55, 5.8, 2.8), **sole)
        legs.oval('iron', (0, 5, 2.9), (3.4, 3.1, 2.1), **sole)
        shoulder = dict(joint='shoulder'+side)
        upper = dict(**shoulder, to='elbow'+side)
        wrist = 'grip' if side == 'R' else 'fist'
        lower = dict(joint='elbow'+side, to=wrist)
        arms.oval('night', (0, 0, 5), (3.7, 3.7, 7.1), **upper)
        arms.oval('sea', (0, 0, -.5), (4.8, 5.2, 4.5), **shoulder)
        arms.oval('gold' if sign < 0 else 'mint', (0, 0, -2), (4.95, 5.35, 1.6), **shoulder)
        arms.tube('iron', (0, 0, 4.5), 3.65, 3.9, **lower)
        arms.tube('gold', (0, 0, 6.8), 3.9, .9, **lower)
        arms.oval('bark', (0, 0, 0), (3.9, 3.8, 3.8), joint=wrist)
        arms.oval('oak', (0, 2.4, .6), (3.2, 2.3, 2.8), joint=wrist)
    body = dict(joint='hips')
    coat.oval('sea', (0, 0, 1), (10.6, 8, 7), **body)
    coat.oval('sea', (0, .6, 10), (10.6, 7.1, 10.3), **body)
    coat.rod('cream', (7, 5, 15), (-6, 6, 5), 1.9, **body)
    coat.oval('bark', (0, 0, 4.1), (10.8, 8.4, 2.8), **body)
    coat.box('gold', (0, 8.2, 4.1), (2.7, .9, 2.3), **body)
    coat.box('oak', (0, -7.1, 9.2), (7.7, 3, 7.1), **body)
    coat.box('bark', (0, -10, 11.5), (7.8, .7, 3.4), **body)
    coat.box('gold', (0, -10.7, 8.9), (1.6, .4, 2), **body)
    coat.tube('cream', (0, -8.5, 16), 3.3, 9, axis=(1, 0, 0), **body)
    for x in (-5.6, 5.6):
        coat.tube('bark', (x, -8.5, 16), 3.55, 1, axis=(1, 0, 0), **body)
    coat.oval('wine', (0, 1.9, 18.4), (11, 10.4, 5.3), **body)
    coat.oval('red', (0, 1.6, 20.6), (11.9, 10.7, 4), **body)
    coat.box('red', (0, 0, 11), (3.6, 1.2, 11.5), joint='head', to='tail')
    coat.box('gold', (0, 0, 21), (3.7, 1.3, .8), joint='head', to='tail')
    head = dict(joint='head')
    helm.oval('sea', (0, 0, 2.3), (13.6, 12.7, 12.8), **head)
    helm.oval('coal', (0, 5.4, .3), (11.6, 9, 8.7), **head)
    for x in (-5, 5):
        helm.oval('glass', (x, 13.35, .3), (1.65, 1.65, 3.55), **head)
        helm.tube('iron', (x*2.5, 0, -.3), 5.5, 1.55, axis=(1, 0, 0), **head)
        helm.tube('gold', (x*2.86, 0, -.3), 3.4, 1.15, axis=(1, 0, 0), **head)
    helm.oval('gold', (0, 1, 5.6), (14.7, 14, 2.5), **head)
    helm.oval('sea', (0, .5, 7.5), (14.25, 13, 8.9), **head)
    helm.oval('gold', (0, 12.7, 7.7), (3.5, 2.1, 4), **head)
    helm.oval('red', (0, 14.2, 7.9), (1.8, 1.25, 2.6), **head)
    helm.tube('gold', (0, -1, 16.2), 3.8, 1.7, **head)
    helm.oval('red', (0, -5, 19.3), (3.65, 4.4, 9.2), axis=(0, -8, 4), **head)
    helm.oval('red', (0, -15, 18.6), (3.25, 4.1, 10.7), axis=(0, -8, -4), **head)
    helm.oval('cream', (0, -23, 14), (2.6, 3.3, 5.4), axis=(0, -4, -3), **head)
    held = dict(joint='grip', to='hammer')
    hammer.tube('oak', (0, 0, 5.5), 1.75, 14.5, **held)
    hammer.tube('gold', (0, 0, -8.5), 2.55, 1.55, **held)
    hammer.tube('gold', (0, 0, 11.5), 2.65, 2, **held)
    hammer.box('iron', (0, 0, 18.5), (4.4, 8, 5.1), **held)
    for sign in (-1, 1):
        hammer.box('gold', (0, 6.25*sign, 18.5), (5.3, 1.6, 5.9), **held)
        hammer.box('steel', (0, 8.7*sign, 18.5), (4.5, 1.1, 5), **held)
    hammer.tube('gold', (0, 0, 18.5), 3.7, 4.9, axis=(1, 0, 0), **held)
    hammer.tube('glass', (0, 0, 18.5), 2, 5.25, axis=(1, 0, 0), **held)
    model = _model(dict(legs=legs, coat=coat, arms=arms, helmet=helm, hammer=hammer),
                   [_step(i/12) for i in range(12)], ['hammer'], (96, 128), (48, 89), 15)
    model['stride'] = 32
    model['scatter'] = {'hammer': (-49, -22, 26)}
    return model


def cart():
    frame, trunk, roof, lamp, flag = (_Part() for _ in range(5))
    points = {'axle': (0, 0, 15), 'lamp': (-26, 26, 42)}
    parts = dict(frame=frame, trunk=trunk, roof=roof, lamp=lamp, flag=flag)
    frame.box('bark', (0, 0, 18.5), (18, 23, 2.5))
    frame.tube('iron', points['axle'], 2.8, 23, axis=(1, 0, 0))
    for side, sign in [('R', -1), ('L', 1)]:
        x = sign*21
        points['hub'+side] = (x, 0, 15)
        points['handle'+side] = (sign*12, -49, 30)
        frame.rod('oak', (sign*12, -15, 18), (sign*12, -49, 30), 1.95)
        frame.rod('gold', (sign*12, -41, 27), (sign*12, -44, 28), 2.3)
        frame.rod('bark', (sign*12, -44, 28), (sign*12, -51, 31), 2.4)
        frame.rod('bark', (sign*12, -19, 19), (sign*12, -24, 1.2), 1.75)
        frame.box('iron', (sign*12, -24, 1.5), (2.4, 3.1, 1.5))
        wheel = parts['wheel'+side] = _Part()
        hub = dict(axis=(1, 0, 0))
        wheel.tube('night', (x, 0, 15), 15, 2.15, hole=.82, **hub)
        wheel.tube('oak', (x, 0, 15), 13.2, 2.3, hole=.78, **hub)
        for a in range(5):
            wheel.tube('oak', (x, 0, 15), 1.24, 11.2, axis=(0, cos(a*pi/5), sin(a*pi/5)))
        wheel.tube('bark', (x, 0, 15), 4.7, 3.1, **hub)
        wheel.tube('gold', (x+3*sign, 0, 15), 3.65, 1.45, **hub)
        wheel.tube('iron', (x+4.5*sign, 0, 15), 1.9, .75, **hub)
    trunk.box('sea', (0, 0, 32.5), (16, 21, 12.5))
    for z in (22, 43):
        trunk.box('oak', (0, 0, z), (17.5, 22.5, 2))
        trunk.box('gold', (0, 0, z+1.7), (17.75, 22.75, .75))
    for sign in (-1, 1):
        for end in (-1, 1):
            trunk.box('oak', (sign*15, end*20, 32), (2.4, 2.35, 9))
            trunk.box('gold', (sign*15, end*20, 39), (2.65, 2.6, 1.55))
        # A wax-sealed envelope on each flank.
        trunk.box('cream', (sign*16, 0, 34), (.65, 10, 5.4))
        for end in (-1, 1):
            trunk.rod('oak', (sign*16.8, end*9, 39), (sign*16.8, 0, 32), .84)
        trunk.tube('red', (sign*17, 0, 32), 2.35, .9, axis=(1, 0, 0))
    trunk.box('gold', (0, 21, 34), (10, 1.1, 3.9))
    trunk.box('coal', (0, 22, 34), (8.3, .6, 1.9))
    for i in range(5):
        trunk.box('oak' if i%2 else 'bark', (0, -21, 25+3.6*i), (12, 1, 1.7))
    trunk.box('iron', (0, -22.2, 38), (3.8, 1.4, 3.4))
    trunk.tube('gold', (0, -24, 36), 2.55, 1.2, axis=(0, 1, 0))
    # The planks and four locating pins are covered when the canopy is on.
    for i in range(5):
        trunk.box('oak' if i%2 else 'bark', (0, 8*(i-2), 45.5), (15.5, 3.95, .42))
    for sign in (-1, 1):
        trunk.box('iron', (sign*11, 0, 46), (1.65, 19.9, .5))
        for end in (-1, 1):
            trunk.tube('gold', (sign*11, end*16, 46.6), 1.65, .72)
    roof.box('bark', (0, 0, 46), (19, 24, 1.6))
    for sign in (-1, 1):
        slope = (sign*20, 0, -9)
        for i in range(9):
            cloth = 'red' if i%2 == 0 else 'cream'
            roof.box(cloth, (sign*10, 5.5*(i-4), 51.5), (1.65, 2.75, 11.6), axis=slope)
            roof.oval(cloth, (sign*20, 5.5*(i-4), 45.7), (1.6, 2.75, 4.15))
        roof.box('oak', (0, sign*24, 49), (12, .95, 2.45))
        roof.box('oak', (0, sign*24, 53), (6.5, .95, 2.25))
        for end in (-1, 1):
            roof.rod('gold', (0, end*25, 56.7), (sign*21, end*25, 47), 1.3)
    roof.rod('gold', (0, -26, 57), (0, 26, 57), 1.6)
    lamp.rod('iron', (-15, 19, 42), (-24, 24, 51), 1.6)
    lamp.rod('iron', (-24, 24, 51), (-26, 26, 49), 1.4)
    lamp.oval('amber', points['lamp'], (4.7, 4.7, 6.2))
    lamp.tube('gold', (-26, 26, 47), 5.3, 1.65)
    lamp.tube('bark', (-26, 26, 49), 3.3, 1)
    lamp.tube('gold', (-26, 26, 37), 4.8, 1.25)
    for dx in (-1, 1):
        lamp.rod('bark', (-26+dx*4, 26, 37), (-26+dx*4, 26, 47), .85)
    flag.tube('bark', (13, -18, 56), 1.45, 13.2)
    flag.oval('gold', (13, -18, 70), (2.6, 2.6, 2.6))
    flag.box('sea', (13, -25, 62.5), (1.15, 6.7, 5))
    flag.box('mint', (13, -33, 62.5), (1.15, 1.65, 5))
    flag.tube('cream', (13, -24.5, 62.5), 2.55, 1.42, axis=(1, 0, 0))
    model = _model(parts, [dict(points=points)], ['wheelR', 'wheelL', 'roof', 'lamp', 'flag'],
                   (128, 152), (64, 91), 6)
    model['scatter'] = dict(wheelR=(-31, -7, -22), wheelL=(38, 15, -29), roof=(0, 0, 38),
                            lamp=(7, 73, 37), flag=(-39, -29, 13))
    return model
