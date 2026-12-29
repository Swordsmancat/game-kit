"""Local night paint. Inputs are *visible* model samples, metres, Y up.

The gallery faces +Z and the portal faces +X. These are separate apertures:
no light from the side windows is projected through the corner onto the steps.
"""
from dataclasses import dataclass

import numpy as np

from paint import PAL
from raster import read_scene


@dataclass(frozen=True)
class Bay:
    group: str
    shelf: str
    center: float
    half_span: float
    offset: float
    bottom: float
    top: float
    depth: float


@dataclass(frozen=True)
class Entrance:
    group: str
    center: float
    half_span: float
    bottom: float
    depth: float


def apertures(path, finish):
    # Measure full solids before occlusion. Glazing at the near end of each bay
    # is partially hidden by a pier, so visible pixel extrema are not anchors.
    tris, _, ids, names, _, _ = read_scene(path)
    nodes = {name: i for i, name in enumerate(names)}

    def bounds(name):
        points = tris[ids == nodes[name]].reshape(-1, 3)
        return points.min(0), points.max(0)

    bays = []
    for name in names:
        if not name.startswith(finish.lancets) or not name.endswith('_light0'):
            continue
        group = name.removesuffix('light0')
        left, inner = bounds(name)
        _, right = bounds(group + 'light1')
        # The last transverse rail separates the illuminated lower diamonds
        # from the cooler crown. The tracery and oculus above are never painted.
        rail = max(bounds(n)[0][1] for n in names if n.startswith(group + 'crossbar0_'))
        center = (left[0] + right[0]) / 2
        bay = group.removeprefix(finish.lancets).rstrip('_')
        bays.append(Bay(group, finish.lancets + 'Sills_' + bay + 'shelf', center,
                        right[0] - center, center - (left[0] + inner[0]) / 2,
                        left[1], rail, right[2]))

    doors, = (name for name in names if name.endswith('_doors'))
    low, high = bounds(doors)
    entrance = Entrance(doors.removesuffix('doors'), (low[2] + high[2]) / 2,
                        (high[2] - low[2]) / 2, low[1], high[0])
    return bays, entrance


def ink(ramp, value):
    return PAL[np.take(ramp, np.rint(value).astype(int), mode='clip')]


def paint(grid, original, bays, entrance):
    # Pick one absolute palette colour per recipient; never add to a baked
    # light or blend the night sprite as if it were an albedo layer.
    result = original.copy()
    visible = grid.mask & (original[:, :, 3] == 255)
    areas = {}
    x, y, z = grid.world.transpose(2, 0, 1)
    nx, ny, nz = grid.normal.transpose(2, 0, 1)
    ao = grid.ao
    role = grid.role
    top = ny > .6
    stone = grid.material('ivory', 'honey', 'shade', 'lime')
    panes = grid.material('inkglass', 'aqua', 'lilac', 'ice', 'amber')
    diamonds = role('_quarry')
    jewels = role('_lozenge')

    def put(label, mask, colors):
        areas[label] = mask
        result[mask, :3] = colors

    panes &= role('_light') | diamonds | jewels
    returns = stone & role('_reveal', '_jamb', '_rib')
    for bay in bays:
        group = visible & role(bay.group)
        lower = (y >= bay.bottom) & (y < bay.top)
        glass = group & lower & panes
        # Retain the two lights and the diamond lattice. Thin metalwork,
        # garnets, the lead between them and the blue cap stay at base colour.
        width = bay.half_span - bay.offset
        u = abs(abs(x[glass] - bay.center) - bay.offset) / width
        v = (y[glass] - bay.bottom) / (bay.top - bay.bottom)
        heat = 3.7 - 1.6 * u - 1.3 * abs(v - .58) + 1.35 * diamonds[glass] + 2.6 * jewels[glass]
        put(bay.group + 'glass', glass, ink([49, 51, 52, 60, 61, 62, 63], heat))

        # Light falls across the reveal to the inward facets, not through
        # the frame. On the sill the two pools part below the mullion.
        delta = x - bay.center
        across = abs(delta)
        inward = -np.sign(delta) * nx
        edge = across - bay.half_span
        frame = group & returns & lower
        frame &= (inward > .38) & (edge < .48) & (z > bay.depth)
        glint = 8.7 + 1.8 * inward[frame] - 4.2 * ao[frame] - 4 * np.maximum(0, edge[frame])
        put(bay.group + 'return', frame, ink(range(1, 13), glint))
        shelf = visible & role(bay.shelf) & top & (edge < .19) & (across > .07)
        falloff = abs(across[shelf] - bay.offset) / (width + .19)
        put(bay.group + 'sill', shelf, ink([5, 6, 7, 8, 9, 10, 11, 12], 6 - 3 * falloff - 3 * ao[shelf]))

    # A slit below solid boards, with a short reflection up the two jambs.
    # The original lanterns win wherever they have the stronger contribution.
    lamp = grid.finish.lamp_light((x, y, z), (nx, ny, nz), ao)
    portal = visible & role(entrance.group)
    span = abs(z - entrance.center)
    rise = y - entrance.bottom
    run = x - entrance.depth
    leaf = portal & role('_plank') & (rise < .3) & (nx > .8)
    foot = 6.5 - 15 * rise[leaf] - 1.2 * grid.material('oak')[leaf] - 2.2 * ao[leaf]
    put('doorFoot', leaf, ink([49, 50, 51, 52, 59, 60, 61, 62], foot))
    jamb = portal & stone & role('_inner', '_arch') & ~top & (rise > .01)
    bounce = .92 - .44 * rise - .9 * abs(span - entrance.half_span) - .22 * run
    jamb &= (bounce > np.maximum(.14, lamp)) & (span < entrance.half_span + .35)
    glow = 3 + 8 * bounce[jamb] + ny[jamb] - 3.5 * ao[jamb]
    put('doorJamb', jamb, ink(range(1, 13), glow))

    # Keep a bright seam under the door; widen and fade over the actual
    # walking planes. Only the upward bevels of the nosings catch the spill.
    fan = np.clip((entrance.half_span + .26 * run - span) / (.2 + .18 * np.maximum(0, run)), 0, 1)
    floor = visible & top & (run >= 0)
    threshold = portal & role('_arch') & (rise < .1)
    landing = role('Foundation_base4', 'Foundation_pavers')
    nosing = role('_edge')
    for key, face in [('threshold', threshold), ('landing', landing),
                      ('step0', portal & role('_step0', '_edge0')),
                      ('step1', portal & role('_step1', '_edge1'))]:
        mask = floor & face
        distance = run[mask]
        # Treat each narrow tread and its lip as one depth band. Otherwise
        # the last sample before the lip can alternate inks along the bevel.
        if key.startswith('step'):
            distance = np.mean(distance)
        spill = fan[mask] * (1.14 - .31 * distance) * (1 - .45 * ao[mask])
        wins = spill > np.maximum(.12, lamp[mask])
        mask[mask] = wins
        strength = 1.25 + 8 * spill[wins] + .95 * nosing[mask] + .9 * threshold[mask]
        put(key, mask, ink([19, 4, 5, 6, 7, 58, 59, 60, 61, 62, 63], strength))
    return result, areas
