"""Validate the opt-in three-display, +X porch layout against the actual mesh."""
from dataclasses import dataclass

from selection_query import require, typed


DOMAIN = 'pixel-b/circuits-v1'
BAYS = ('left', 'middle', 'right')


@dataclass(frozen=True)
class CircuitPlan:
    groups: dict
    obstacles: tuple


def measure_circuits(finish, bays, surface, anchor):
    data = finish.circuits
    fields = {'kind', 'bays', 'lamps', 'porch', 'arcade', 'receivers', 'obstacles', 'facade', 'porchX',
              'floorX', 'portalOffset', 'run', 'tileRamp', 'enamel'}
    require(type(data) is dict and data.keys() == fields, 'circuits', ', '.join(sorted(fields)))
    require(data['kind'] == DOMAIN, 'circuits.kind', DOMAIN, 'VERSION')
    require(finish.night['windowFront'] == '+Z' and len({bay.center for bay in bays}) == len(bays) == 3,
            'circuits.bays', 'three distinct side displays', 'UNSUPPORTED')
    groups = dict(zip(BAYS, (bay.group for bay in sorted(bays, key=lambda bay: bay.center))))
    require(data['bays'] == groups, 'circuits.bays', f'measured left-to-right groups {groups}', 'AMBIGUOUS')

    for name in ('lamps', 'receivers', 'obstacles'):
        items = data[name]
        require(type(items) is list and items and all(type(item) is str and item for item in items)
                and len(set(items)) == len(items), 'circuits.'+name, 'distinct mesh annotations')
    prefixes = (*groups.values(), finish.night['portal'], data['arcade'], data['porch'],
                *data['lamps'], *data['receivers'])
    for prefix in prefixes:
        require(type(prefix) is str and prefix.endswith('_') and any(n.startswith(prefix) for n in surface.bounds),
                'circuits', f'existing mesh family {prefix!r}', 'MISSING')
    for name in surface.bounds:
        require(sum(name.startswith(p) for p in prefixes) <= 1, name, 'disjoint circuit families', 'AMBIGUOUS')
    require(len(data['lamps']) == len(finish.lights) == 2, 'circuits.lamps', 'two portal fixtures')
    for prefix, position in zip(data['lamps'], finish.lights):
        bulbs = [name for i, name in enumerate(surface.names)
                 if name.startswith(prefix) and surface.labels[surface.mat[i]] == 'lamp']
        require(len(bulbs) == 1, prefix, 'one lamp core per fixture', 'MISSING')
        low, high = anchor(bulbs[0])
        require((low < position).all() and (high > position).all(), prefix, 'a light source inside its bulb')
    require(all(name.startswith(data['porch']) for name in data['obstacles']),
            'circuits.obstacles', 'porch solids')
    obstacles = tuple(anchor(name) for name in data['obstacles'])
    anchor(data['enamel'])
    ramp = data['tileRamp']
    require(type(ramp) is list and len(ramp) == 10 and all(type(slot) is int and 0 <= slot < 64 for slot in ramp),
            'circuits.tileRamp', 'ten roof swatches')
    facade = data['facade']
    require(type(facade) is dict and facade.keys() == {'height', 'frontX', 'sideZ', 'halfLength'},
            'circuits.facade', 'height, frontX, sideZ, halfLength')
    offset = data['portalOffset']
    require(type(offset) is list and len(offset) == 2, 'circuits.portalOffset', '[depth, elevation]')
    require(all(typed(n, 'number') and n > 0 for n in (*offset, *facade.values(), data['porchX'], data['floorX'],
                                                       data['run'])), 'circuits', 'positive distances in metres')
    return CircuitPlan(groups, obstacles)
