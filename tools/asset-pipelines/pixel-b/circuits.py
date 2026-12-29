"""Night supply and visible glass are separate controls. Never recolor an unpowered pane."""
from dataclasses import dataclass
from functools import cached_property

import numpy as np

from circuit_plan import BAYS, DOMAIN
from looks import LIGHT, validate_style
from night_paint import GLASS, NightPaint
import raster
from selection_query import require


MINT = dict(zip(GLASS, (34, 35, 37, 38, 45, 46, 47)))
_LABELS = {'left': '左橱窗', 'middle': '中橱窗', 'right': '右橱窗', 'entry': '门灯与入口'}
PRESETS = {
    action+'-'+key: {'id': action+'-'+key, 'label': _LABELS[key]+suffix,
                     'rule': {'version': 1, 'domain': DOMAIN, 'kind': 'pixel',
                              'where': {'test': [action, 'eq', key]}}}
    for action, keys, suffix in [('power', _LABELS, '供电'), ('glass', BAYS, '玻璃')] for key in keys
}
RAMPS = {'glass-'+key: {'title': '薄荷青', 'ramp': {str(i): j for i, j in MINT.items()}} for key in BAYS}


@dataclass(frozen=True)
class CircuitRule:
    key: str
    power: bool | None  # None denotes a glass style, not a switch.


def bind_circuit(item, path):
    preset = PRESETS.get(item['id'])
    rule, style = item['rule'], item['style']
    require(type(rule.get('version')) is int and rule['version'] == 1, path+'.rule.version', '1', 'VERSION')
    require(preset and rule == preset['rule'], path+'.rule', 'exact circuit preset from --inspect', 'UNSUPPORTED')
    action, _, key = rule['where']['test']
    if action == 'power':
        require(type(style) is dict and style.keys() == {'night'} and type(style['night']) is dict
                and style['night'].keys() == {'power'} and type(style['night']['power']) is bool,
                path+'.style', 'night.power: true or false')
        return CircuitRule(key, style['night']['power'])
    validate_style(style, path+'.style', selection=True)
    require(not style.get('day'), path+'.style', 'shared or night-only glass adjustments')
    return CircuitRule(key, None)


def clear_rays(pos, source, obstacles):
    """Segment/slab intersection, excluding the receiver and light endpoints."""
    blocked = np.zeros(len(pos), bool)
    direction = np.asarray(source) - pos
    direction[direction == 0] = 1.e-10
    for lo, hi in obstacles:
        near, far = (lo-pos)/direction, (hi-pos)/direction
        start = np.maximum(.001, np.minimum(near, far).max(axis=1))
        end = np.minimum(.999, np.maximum(near, far).min(axis=1))
        blocked |= start < end
    return ~blocked


def _remap(indices, mask, ramp):
    table = np.arange(256, dtype='u1')
    for src, dst in ramp.items():
        table[src] = dst
    indices[mask] = table[indices[mask]]


def finish_tiles(grid, indices):
    # Only the main slope is fired clay; the cupola keeps its patina.
    ramp = dict(zip((16, 32, 33, 34, 35, 36, 37, 38, 39, 46), grid.finish.circuits['tileRamp']))
    _remap(indices, grid.tiles(), ramp)
    return indices


class CircuitFrame:
    """One projection and lighting setup. All switch states reuse two indexed reference plates."""
    def __init__(self, grid, openings, light=LIGHT):
        require(openings and openings.circuits, 'circuits', 'annotated display and porch groups', 'MISSING')
        self.grid, self.door, self.light = grid, openings, light
        self.plan = openings.circuits
        config = grid.finish.circuits
        dx, dy = config['portalOffset']
        self.source = [openings.depth+dx, openings.bottom+dy, openings.center]
        self.obstacles = self.plan.obstacles
        self.run, self.width = config['run'], openings.half_span
        self.visible = ~grid.edge[0] & ~grid.edge[1]
        self.bays = {key: self._family(group) for key, group in self.plan.groups.items()}
        displays = np.logical_or.reduce(tuple(self.bays.values()))
        self.cores = self._family(*config['lamps']) & grid.material('lamp')
        self.glazing = displays & grid.material('aqua', 'amber')
        require(self.cores.any(), 'circuits.lamps', 'visible lamp cores', 'EMPTY')
        self.closed = self._unpowered()
        self.open = self._powered(displays)
        self.power = {**self.bays, 'entry': (self.open != self.closed) & ~displays}

    @cached_property
    def day(self):
        return finish_tiles(self.grid, self.grid.indices(False, **self.light))

    @property
    def pane(self):
        result = self.open.copy()
        _remap(result, self.glass['middle'], MINT)
        return result

    def _family(self, *groups):
        return np.array([name.startswith(groups) for name in self.grid.names])[self.grid.node] & self.visible

    def _unpowered(self):
        # Zero incident light does not disable the glass and lamp material emissions.
        grid = self.grid
        indices = grid.indices(True, **{**self.light, 'lamps': 0, 'windows': 0})
        indices[self.glazing] = np.where(grid.material('amber')[self.glazing], 35, 33)
        indices[self.cores] = np.where(grid.normal[self.cores, 1] > .1, 21, 19)
        enamel = self._family(grid.finish.circuits['enamel'])
        indices[enamel] = np.where(indices[enamel] >= 54, 21, 34)
        return finish_tiles(grid, indices)

    def _powered(self, displays):
        grid, config = self.grid, self.grid.finish.circuits
        x, y, z = grid.world.transpose(2, 0, 1)
        wall = config['facade']
        # Restrict the camera-space wash to the declared physical facade, then trace
        # lamp visibility at the porch. Never brighten a rear tower or the road here.
        receivers = displays | self._family(self.door.portal, config['porch'], config['arcade'],
                                            *config['lamps'], *config['receivers'])
        front = (x > wall['frontX']) & (abs(z) < wall['sideZ'])
        side = (z > wall['sideZ']) & (abs(x) < wall['halfLength'])
        receivers &= (y < wall['height']) & (front | side)
        receivers |= self.cores | self.glazing
        near = receivers & (x > config['porchX']) & (abs(z) < wall['sideZ'])
        pos = grid.world[near]
        lamps = np.asarray(grid.finish.lights)
        nearest = np.sum((pos-lamps[1])**2, axis=1) < np.sum((pos-lamps[0])**2, axis=1)
        receivers[near] = clear_rays(pos, lamps[nearest.astype(int)], self.obstacles)
        live = grid.indices(True, **self.light)
        live[~receivers] = self.closed[~receivers]

        paint = NightPaint(grid, self.door, self.light)
        glass, self.returns, entry = (paint.masks[name] for name in ('glass', 'returns', 'entry'))
        require(not (glass & ~self.glazing).any() and not (self.returns & ~displays).any()
                and not (entry & displays).any(), 'circuits', 'separate displays and entrance', 'AMBIGUOUS')
        self.glass = {key: glass & mask for key, mask in self.bays.items()}
        floor = entry & paint.up & (x > config['floorX'])
        self.shadow = floor.copy()
        self.shadow[floor] = ~clear_rays(grid.world[floor], self.source, self.obstacles)
        self.entry = entry & ~self.shadow
        targets = glass | self.returns | self.entry
        live[targets] = paint.inks[targets]
        live[self.shadow] = self.closed[self.shadow]
        return live

    def switched(self, off):
        if not off:
            return self.open
        if len(off) == len(self.power):
            return self.closed
        result = self.open.copy()
        for key in off:
            mask = self.power[key]
            result[mask] = self.closed[mask]
        return result

    def windows(self, off):
        """One bit per unlit display in left-to-right order. The entrance stays on."""
        require(type(off) is int and 0 <= off < 8, 'windows', 'three-bit mask')
        return self.switched({key for i, key in enumerate(BAYS) if off & (1 << i)})

    def occlusion(self, mesh, key):
        """Project the glass and door alone for the optional street receiver overlay."""
        grid, config = self.grid, self.grid.finish.circuits
        triangles, normals, ids, names = mesh[:4]

        def hidden(groups):
            face = np.flatnonzero(np.array([n.startswith(groups) for n in names])[ids])
            h, w = grid.node.shape
            depth, _ = raster.raster(triangles[face], normals[face], raster.VIEW, grid.ppm, w, h,
                                     (raster.OX*grid.ppm, raster.OY*grid.ppm))
            return (depth > -100) & (grid.depth > depth+.035) & ~self._family(*groups)

        panes = tuple(self.plan.groups[key]+tag for tag in ('light', 'lozenge', 'quarry'))
        pier = hidden(panes) & self._family(config['arcade'])
        door = hidden((self.door.portal+'plank',)) & self._family(config['porch'], *config['lamps'])
        return pier, door
