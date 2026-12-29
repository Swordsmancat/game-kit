"""Reference-only replays under new inputs. No dependency on the proposed light model."""
from copy import copy
from dataclasses import replace
from functools import cache
from pathlib import Path
from runpy import run_path
import sys

import numpy as np

import witness


BOOK = Path('experiments/moon-sun/book')


@cache
def stone_painter():
    sys.path.insert(0, str(BOOK.resolve()))
    try:
        return run_path(str(BOOK / 'warmth.py'))['_stone']
    finally:
        sys.path.pop(0)


def altered(grid, kind):
    changed = copy(grid)
    if kind == 'off':
        changed.finish = replace(grid.finish, lights=())
    elif kind == 'raised':
        higher = tuple((x, y + .8, z) for x, y, z in grid.finish.lights)
        changed.finish = replace(grid.finish, lights=higher)
    elif kind == 'clear':
        changed.ao = np.zeros_like(grid.ao)
    else:
        raise ValueError(kind)
    return changed


def book(grid, stone, expected):
    # The original stone painter assigns disjoint warm/cold palette ranges.
    # Reconstruct its full domain from part ownership, including faces that
    # were cold in the retained frame and can become warm after moving a light.
    role = grid.role
    visible = ~grid.edge[0] & ~grid.edge[1]
    threshold = role('East_Portal_arch') & (grid.world[..., 1] < .94) & (grid.normal[..., 1] > .6)
    domain = visible & stone & ~threshold & ~role('_oculus', '_mullion', '_rib')
    windows = domain & role('Lancet_')
    jamb = domain & role('East_Portal_arch', 'East_Portal_outer', 'East_Portal_inner')
    target = windows | jamb
    palette = stone_painter()(grid, target, True)
    warm = np.zeros_like(visible)
    warm[target] = (palette >= 1) & (palette <= 12)
    return dict(glass=expected['glass'], side=windows & warm,
                entry=(jamb & warm) | (expected['entry'] & ~jamb))


def hall(grid, model, base):
    view = copy(grid)
    view.mask = ~view.edge[0] & ~view.edge[1]
    bays, portal = witness._openings(model)
    _, regions = witness._light()['paint'](view, base, bays, portal)
    return dict(glass=np.logical_or.reduce([regions[b.group+'glass'] for b in bays]),
                side=np.logical_or.reduce([regions[b.group+role] for b in bays for role in ('return', 'sill')]),
                entry=np.logical_or.reduce([regions[k] for k in ('doorFoot', 'doorJamb', 'threshold', 'landing', 'step0', 'step1')]))
