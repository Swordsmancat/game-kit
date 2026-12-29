"""Local receiver relationships. No colour, painted frames or witness masks enter this module."""
from copy import copy
from dataclasses import dataclass

import numpy as np

from openings import REASONS, fields
from selection_query import require, typed


# These are decision reasons, not colour or intensity indices.
SURFACE, OPENING, FIXTURE, ORIENTATION, WEAK, RETAIN = range(1, 7)
REASON = ('范围外', '整面保留', '开口可达', '原灯补足', '朝向或边界不符', '未过亮度门槛', '原有灯光优先')
FIELDS = {'surface': (), 'inward': ('minCosine',), 'shelf': (),
          'gradient': ('peak', 'across', 'rise', 'start', 'depth', 'min', 'gain'),
          'fan': ('spread', 'penumbra', 'softening', 'peak', 'depth', 'occlusion', 'min', 'gain')}


def bind_links(profile):
    fields(profile, 'extraReturns links', 'relations')
    links = {}
    for i, link in enumerate(profile['links']):
        path = f'links[{i}]'
        fields(link, 'roles field', path)
        field = link['field']
        require(field in FIELDS, path, 'known light field', 'UNSUPPORTED')
        numbers = FIELDS[field]
        if field in ('gradient', 'fan'):
            fields(link, 'lamps', path)
            require(link['lamps'] in ('include', 'protect'), path, 'include or protect fixtures')
        if field == 'gradient':
            fields(link, 'origin', path)
            require(link['origin'] in ('center', 'edge'), path, 'center or edge')
            if 'uprightMargin' in link:
                numbers += ('uprightMargin', 'minRise')
        for key in numbers:
            fields(link, key, path)
            v = link[key]
            require(typed(v, 'number') and v >= 0, path+'.'+key, 'nonnegative finite value')
        if field == 'fan':
            require(link['penumbra'] > 0 and link['occlusion'] <= 1, path, 'positive soft edge and bounded occlusion')
        for role in link['roles']:
            require(role in REASONS, path, 'named receiver', 'UNSUPPORTED')
            require(role not in links, role, 'one light relationship per receiver', 'AMBIGUOUS')
            require(field == 'surface' or role in {'inward': ('return',), 'shelf': ('sill',),
                    'gradient': ('return', 'sill', 'jamb'), 'fan': ('threshold', 'landing', 'step0', 'step1')}[field],
                    path, 'field applicable to this surface')
            links[role] = link
    require(links.keys() == REASONS.keys(), 'relations', f'links for {sorted(REASONS.keys() - links.keys())}', 'MISSING')
    return links


def supports(grid, prior, spec, extra_returns):
    """Keep the existing pane, foot and walking planes. Recover whole named stone faces
    before applying opening height, inward normals or light competition.
    """
    result = copy(prior)
    codes = prior.codes.copy()
    visible = ~grid.edge[0] & ~grid.edge[1]
    win, door = spec['windows'], spec['portal']
    sills = {bay['group']: [bay['sill'], *bay['supports']] for bay in win['bays']}
    lip = prior.mask(['threshold'])
    for i, (group, _, role) in enumerate(prior.parts, 1):
        if role == 'sill':
            membership = np.array([name in sills[group] for name in grid.names])
            faces = visible & membership[grid.node]
        elif role in ('return', 'jamb'):
            names = win['returns'] + extra_returns if role == 'return' else door['jambs']
            prefixes = tuple(group + tag for tag in names)
            for prefix in prefixes:
                require(any(name.startswith(prefix) for name in grid.names), prefix, 'existing stone family', 'MISSING')
            membership = np.array([name.startswith(prefixes) for name in grid.names])
            stone = win['stone'] if role == 'return' else door['stone']
            faces = visible & membership[grid.node] & grid.material(*stone) & ~lip
        else:
            continue
        require(not ((codes != 0) & (codes != i) & faces).any(), group+role, 'disjoint surfaces', 'AMBIGUOUS')
        require(not ((codes == i) & ~faces).any(), group+role, 'complete receiver family')
        codes[faces] = i
    codes.flags.writeable = False
    result.codes = codes
    return result


@dataclass(frozen=True)
class Controls:
    fixtures: float = 1
    opening: float = 1
    occlusion: float = 1
    spread: float = 1

    def __post_init__(self):
        for key, value in vars(self).items():
            require(typed(value, 'number') and value >= 0, key, 'finite nonnegative factor')
        require(self.occlusion <= 1, 'occlusion', 'factor between zero and one')


def decide(signal, lamps, link):
    """A protected existing lamp wins ties. Supplementary lamps can admit a dim surface."""
    passed = signal > link['min']
    if link['lamps'] == 'include':
        return np.where(passed, OPENING, np.where(lamps > link['min'], FIXTURE, WEAK))
    return np.where(~passed, WEAK, np.where(signal > lamps, OPENING, RETAIN))


@dataclass(frozen=True)
class Patch:
    index: np.ndarray
    role: str
    axis: int
    span: dict
    position: np.ndarray
    normal: np.ndarray
    ao: np.ndarray
    lamp: np.ndarray

    def resolve(self, link, windows, controls):
        field = link['field']
        if field == 'surface':
            return SURFACE
        span = self.span
        lateral = 2 - self.axis
        delta = self.position[:, lateral] - span['center']
        across = abs(delta)
        edge = across - span['width']/2
        rise = self.position[:, 1] - span['bottom']
        run = self.position[:, self.axis] - span['depth']
        if field == 'inward':
            inward = -np.sign(delta) * self.normal[:, lateral]
            lower = (rise >= 0) & (self.position[:, 1] < span['top'])
            allowed = lower & (inward > link['minCosine']) & (edge < windows['returnMargin']) & (run > 0)
            return np.where(allowed, OPENING, ORIENTATION)
        if field == 'shelf':
            allowed = (self.normal[:, 1] > .6) & (edge < windows['sillMargin']) & (across > windows['centerGap'])
            return np.where(allowed, OPENING, ORIENTATION)

        if field == 'gradient':
            distance = across if link['origin'] == 'center' else abs(edge)
            signal = (link['peak'] - link['across'] * distance - link['rise'] * np.maximum(0, rise-link['start'])
                      - link['depth'] * run)
        else:
            # The cone expands per sample. Attenuation is common to the tread and its bevel.
            boundary = link['spread'] * controls.spread * run - edge
            softness = link['penumbra'] + link['softening'] * np.maximum(0, run)
            facing = np.clip(boundary / softness, 0, 1)
            depth = run.mean() if self.role in ('step0', 'step1') else run
            signal = facing * (link['peak'] - link['depth'] * depth) * (1 - link['occlusion'] * controls.occlusion * self.ao)
        reasons = decide(controls.opening * signal, self.lamp * (controls.fixtures * link['gain']), link)
        if 'uprightMargin' in link:
            upright = (self.normal[:, 1] <= .6) & (rise > link['minRise']) & (edge < link['uprightMargin'])
            reasons[~upright] = ORIENTATION
        return reasons


class Lighting:
    """Only collect samples on structural receivers. All controls reuse the same anchors."""
    def __init__(self, grid, receivers, anchors, windows, links):
        self.shape = grid.node.shape
        self.windows, self.links = windows, links
        self.patches = []
        bays, door = anchors
        spans = {a['group']: a for a in (*bays, door)}
        for i, (group, _, role) in enumerate(receivers.parts, 1):
            index = np.flatnonzero(receivers.codes == i)
            if not index.size:
                continue
            span = spans[group]
            if links[role]['field'] == 'surface':
                self.patches.append(Patch(index, role, span['axis'], span, None, None, None, None))
                continue
            position = grid.world.reshape(-1, 3)[index]
            normal = grid.normal.reshape(-1, 3)[index]
            ao = grid.ao.ravel()[index]
            lamp = None
            if 'lamps' in links[role]:
                require(len(grid.finish.lights) > 0, 'finish.lights', 'fixture origins', 'MISSING')
                lamp = grid.finish.lamp_light(position.T, normal.T, ao)
                require(np.isfinite(lamp).all(), group, 'finite lamp contributions')
            self.patches.append(Patch(index, role, span['axis'], span, position, normal, ao, lamp))

    def evaluate(self, period, controls=Controls()):
        require(period in ('day', 'night'), 'period', 'day or night')
        outcome = np.zeros(self.shape, 'u1')
        if period == 'night':
            for patch in self.patches:
                outcome.ravel()[patch.index] = patch.resolve(self.links[patch.role], self.windows, controls)
        return outcome


def permitted(outcome):
    return (outcome > 0) & (outcome <= FIXTURE)
