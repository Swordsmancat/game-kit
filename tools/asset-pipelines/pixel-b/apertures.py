"""Explicit Sculta paired-lancet and +X portal markers, measured before occlusion."""
from dataclasses import dataclass

import numpy as np

from circuit_plan import CircuitPlan, measure_circuits
from selection_query import require, typed


# Versioned with the painter. Keep the bundled finish bytes and hence existing
# v2 source identities intact; other finishes declare their own `night` data.
BUNDLED_MARKERS = {
    'kind': 'pixel-b/apertures-v1', 'windowFront': '+X',
    'bays': {'Lancet_0_': 'Lancet_0_Panelshelf', 'Lancet_1_': 'Lancet_1_Panelshelf'},
    'portal': 'East_Portal_', 'landing': ['Paving_base4', 'Paving_east'], 'threshold': ['Paving_floor'],
}


@dataclass(frozen=True)
class Bay:
    group: str
    sill: str
    center: float
    half_span: float
    offset: float
    bottom: float
    top: float
    depth: float


@dataclass(frozen=True)
class Openings:
    frontal: bool
    bays: tuple[Bay, ...]
    portal: str
    landing: tuple[str, ...]
    threshold: tuple[str, ...]
    center: float
    half_span: float
    bottom: float
    depth: float
    circuits: CircuitPlan | None = None


def measure(surface, finish, markers):
    """Only these two families are supported. A missing marker is not a wildcard."""
    require(type(markers) is dict, 'night', 'an aperture declaration', 'MISSING')
    require(markers.keys() == BUNDLED_MARKERS.keys(), 'night', ', '.join(BUNDLED_MARKERS))
    require(markers['kind'] == BUNDLED_MARKERS['kind'], 'night.kind', BUNDLED_MARKERS['kind'], 'VERSION')
    require(markers['windowFront'] in ('+X', '+Z') and finish.door_axis == 2,
            'night', '+X or +Z glazing with a +X portal', 'UNSUPPORTED')
    frontal = markers['windowFront'] == '+X'
    front, lateral = (0, 2) if frontal else (2, 0)
    require(type(finish.lancets) is str and finish.lancets.endswith('_'), 'lancets', 'a window family')
    require(finish.lights and all(type(p) in (tuple, list) and len(p) == 3 and
            all(typed(v, 'number') for v in p) for p in finish.lights), 'lights', 'fixture positions', 'MISSING')
    bounds = surface.bounds

    def anchor(name):
        require(type(name) is str and name in bounds, 'night', f'existing anchor {name!r}', 'MISSING')
        low, high = bounds[name]
        require(np.isfinite(low).all() and np.isfinite(high).all() and (high > low).all(),
                name, 'a finite solid')
        return low, high

    groups = markers['bays']
    required = {n.removesuffix('light0') for n in bounds if n.startswith(finish.lancets) and n.endswith('_light0')}
    require(type(groups) is dict and groups and groups.keys() == required,
            'night.bays', f'all paired openings: {sorted(required)}', 'MISSING')
    bays = []
    for group, sill in groups.items():
        left, right = sorted((anchor(group+'light0'), anchor(group+'light1')), key=lambda b: b[0][lateral])
        low, high = left[0], right[1]
        center = (low[lateral] + high[lateral]) / 2
        half = high[lateral] - center
        offset = center - (low[lateral] + left[1][lateral]) / 2
        require(left[1][lateral] < right[0][lateral] and 0 < offset < half and
                half - offset > high[front] - low[front] and
                np.allclose(left[1]-left[0], right[1]-right[0], atol=1e-5) and
                np.allclose(low[[1, front]], right[0][[1, front]], atol=1e-5), group, 'two aligned upright lights')
        head = anchor(group+'crossbar0_3')[0][1]
        require(low[1] < head < high[1], group, 'upper rail within the lights')
        a, b = anchor(sill)
        require(sill.endswith('shelf') and a[lateral] < center < b[lateral] and b[1] < low[1]
                and b[front] > high[front], sill, 'a projecting sill beneath this opening')
        for tag in ('reveal0', 'jamb0', 'rib0'):
            anchor(group+tag)
        if frontal:
            require(sill == group+'Panelshelf', sill, 'matching panel')
            for tag in ('Panelbrackets', 'Panelunder', 'keystone'):
                anchor(group+tag)
        bays.append(Bay(group, sill, center, half, offset, low[1], high[1] if frontal else head, high[front]))
    require(len(set(groups.values())) == len(groups), 'night.bays', 'one sill per opening', 'AMBIGUOUS')

    portal = markers['portal']
    require(type(portal) is str and portal.endswith('_'), 'night.portal', 'a portal group')
    low, high = anchor(portal+'doors')
    center, half = (low[2]+high[2])/2, (high[2]-low[2])/2
    require(half > high[0]-low[0] and high[1]-low[1] > half, portal, 'upright doors facing +X')
    for tag in ('innerL', 'innerR', 'arch0', 'plank0'):
        anchor(portal+tag)
    previous = high[0]
    for step in ('0', '1'):
        a, b = anchor(portal+'step'+step)
        lip, end = anchor(portal+'edge'+step)
        require(previous < b[0] and a[2] < center < b[2] and lip[0] < b[0] < end[0],
                portal+'step'+step, 'outward tread and nosing')
        previous = b[0]
    for name, tags in [('landing', ('base4', 'east' if frontal else 'pavers')),
                       ('threshold', ('floor',) if frontal else ())]:
        nodes = markers[name]
        require(type(nodes) is list and len(nodes) == len(tags) and all(type(n) is str for n in nodes)
                and {n.rsplit('_', 1)[-1] for n in nodes} == set(tags), 'night.'+name, f'declared {tags}')
        for node in nodes:
            a, b = anchor(node)
            require(a[2] < center < b[2] and b[0] > high[0] and abs(b[1]-low[1]) < .15,
                    node, 'a horizontal receiver at the door')
    circuits = measure_circuits(finish, bays, surface, anchor) if finish.circuits is not None else None
    return Openings(frontal, tuple(bays), portal, tuple(markers['landing']), tuple(markers['threshold']),
                    center, half, low[1], high[0], circuits)
