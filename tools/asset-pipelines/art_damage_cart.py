"""Hand-painted breaks over the Kingfisher Post cart's southeast projection."""
from __future__ import annotations

from argparse import Namespace
from itertools import combinations

from PIL import Image, ImageDraw

from art_turn_export import _prepare
from art_turn_models import cart
from art_turn_render import Surface, camera


def _open(intact, behind, contour):
    image = intact.copy()
    mask = Image.new('1', image.size)
    ImageDraw.Draw(mask).polygon(contour, fill=1)
    image.paste(behind, mask=mask)
    return image, ImageDraw.Draw(image)


def _lamp(intact, behind):
    # Leave the cap and bracket; the unlit socket and one bent rail hang
    # above the fallen brass cup, with a few shards still caught in the rim.
    image, pen = _open(intact, behind, [(70, 61), (76, 62), (82, 61), (85, 59), (85, 75), (70, 75)])
    pen.polygon([(73, 60), (77, 62), (82, 60), (80, 64), (77, 65), (74, 63)], '#25172a')
    pen.line([(75, 62), (78, 63), (80, 62)], '#9c4f34')
    pen.polygon([(73, 61), (76, 63), (74, 67)], '#56718a')
    pen.line([(73, 62), (74, 65)], '#c5dce0')
    pen.line([(81, 62), (81, 66), (84, 69), (84, 71), (82, 72)], '#141426', width=2)
    pen.line([(81, 63), (81, 65), (83, 67)], '#7694aa')
    pen.line([(78, 64), (78, 66), (77, 67)], '#343753')
    pen.polygon([(75, 95), (82, 92), (85, 93), (86, 96), (79, 99), (75, 98)], '#141426')
    pen.polygon([(76, 96), (84, 94), (85, 95), (79, 98), (76, 97)], '#9c4f34')
    pen.line([(76, 95), (82, 93), (84, 94)], '#fcc952')
    pen.line([(78, 95), (82, 94)], '#51253b')
    pen.polygon([(79, 95), (79, 91), (81, 94)], '#afd4d5')
    pen.polygon([(87, 98), (90, 96), (89, 99)], '#343753')
    pen.line([(87, 98), (89, 97)], '#c5dce0')
    pen.line([(72, 98), (74, 97)], '#56718a')
    return image


def _canopy(intact, behind):
    # A split down the near slope exposes the actual deck planks. Two
    # unequal cloth flaps curl back across a broken, splintered roof rib.
    image, pen = _open(intact, behind, [(51, 39), (54, 42), (54, 45), (60, 49), (56, 49),
        (59, 53), (55, 52), (56, 59), (40, 59), (44, 53), (42, 51), (48, 48), (46, 46), (51, 44)])
    pen.polygon([(51, 39), (54, 43), (53, 46), (58, 49), (51, 48), (47, 47), (51, 44)], '#25172a')
    pen.line([(46, 52), (50, 46), (52, 45)], '#392036', width=3)
    pen.line([(46, 51), (49, 47)], '#af6949')
    pen.line([(49, 47), (51, 46)], '#edb979')
    pen.polygon([(51, 39), (50, 44), (44, 46), (47, 48), (39, 51), (41, 54),
                 (44, 56), (43, 51), (49, 48), (47, 46), (52, 44)], '#5b203a')
    pen.line([(50, 44), (44, 46), (47, 48), (40, 51)], '#ff9851')
    pen.polygon([(54, 44), (60, 48), (56, 49), (59, 53), (55, 52), (53, 61),
                 (51, 57), (53, 52), (51, 50), (56, 49)], '#7a4d52')
    pen.polygon([(57, 50), (58, 53), (55, 52), (53, 59), (53, 54), (54, 51)], '#edb979')
    pen.line([(54, 45), (60, 48), (56, 49)], '#fff6cf')
    pen.line([(42, 55), (44, 59), (43, 61)], '#942940')
    return image


def _wheel(intact, behind):
    # Break through three spokes below the hub. The far wheel and chassis
    # remain behind the cut; the sheared rim lies at a new angle on the road.
    image, pen = _open(intact, behind, [(37, 85), (45, 86), (49, 86), (51, 89), (56, 91),
                                       (59, 90), (63, 101), (37, 103)])
    pen.line([(42, 85), (45, 86), (46, 84)], '#141426', width=2)
    pen.line([(44, 85), (45, 84)], '#e99456')
    pen.line([(51, 88), (48, 90), (49, 91)], '#392036', width=3)
    pen.line([(51, 88), (48, 90)], '#be6841')
    pen.line([(48, 89), (49, 90)], '#ffdf9d')
    pen.polygon([(52, 89), (55, 89), (54, 93), (53, 92), (51, 94)], '#361c30')
    pen.line([(52, 92), (54, 91)], '#e99456')
    pen.line([(57, 89), (58, 92)], '#60303a', width=3)
    pen.line([(57, 92), (59, 91)], '#edb979')
    pen.polygon([(59, 96), (62, 94), (64, 96), (62, 99), (60, 99)], '#141426')
    pen.line([(59, 96), (61, 95), (62, 96)], '#e99456')
    pen.polygon([(29, 94), (34, 92), (38, 96), (44, 98), (50, 98), (51, 102),
                 (47, 104), (39, 103), (33, 100), (30, 97)], '#141426')
    pen.line([(30, 95), (35, 100), (40, 102), (47, 103), (50, 101)], '#445477', width=2)
    pen.line([(32, 94), (37, 98), (43, 100), (49, 100)], '#944737', width=3)
    pen.line([(33, 93), (38, 97), (44, 99), (49, 99)], '#e99456')
    pen.polygon([(37, 97), (41, 91), (43, 92), (42, 93), (40, 98)], '#60303a')
    pen.line([(38, 96), (41, 92)], '#be6841')
    pen.line([(41, 91), (42, 92)], '#ffdf9d')
    pen.line([(45, 98), (46, 95)], '#60303a', width=2)
    pen.line([(45, 95), (46, 95)], '#edb979')
    return image


def cart_drafts():
    model = cart()
    _, _, poses, style = _prepare(model, Namespace(fps=None, detach=[], views=1))
    _, geometry = poses[0]
    view = camera(67.5, 22)  # Row 3 of turn --example cart --views 16.

    def project(exclude=None):
        whole = Surface(*model['cell'])
        for priority, (name, solids) in enumerate(geometry.items(), 1):
            if name != exclude:
                for solid in solids:
                    whole.draw(solid, view, model['pivot'], priority)
        return Image.fromarray(whole.layers(*style)['_lit'])

    intact = project()
    artwork = {'lamp': ('lamp', _lamp), 'canopy': ('roof', _canopy), 'wheel': ('wheelR', _wheel)}

    def load(name):
        hide, paint = artwork[name]
        return paint(intact, project(hide))

    states = [list(pair) for pair in combinations(artwork, 2)] + [list(artwork)]
    return intact, dict(parts={key: key for key in artwork}, states=states), load
