"""Local read-only pixel-b adapter. Geometry is in model metres, Y up."""
import numpy as np

from pixel_selection import Pixels
from raster import read_scene
from selection_query import require


GLASS = ('inkglass', 'aqua', 'lilac', 'ice', 'amber')
REASONS = {'pane': '玻璃与菱形嵌片', 'return': '窗洞侧面', 'sill': '窗台',
           'jamb': '门框下段', 'foot': '门板下缘', 'threshold': '门槛', 'landing': '入口平台',
           'step0': '第一级踏面与踏鼻', 'step1': '第二级踏面与踏鼻'}


def query(key, label, description, roles):
    tests = [{'test': ['role', 'eq', role]} for role in roles]
    terms = [{'any': tests}, {'test': ['fill', 'eq', False]}]
    if 'pane' in roles:
        terms.append({'any': [{'test': ['material', 'eq', m]} for m in GLASS]})
    return dict(id=key, label=label, description=description,
                rule=dict(version=1, domain=Pixels.domain, kind=Pixels.kind, where={'all': terms}))


QUERIES = [
    query('glass', '长窗玻璃', '只取标注窗洞内的玻璃和菱形嵌片。横档、珊瑚装饰、窗框和已有落光保持独立。', ['pane']),
    query('side', '窗侧与窗台', '按每扇窗的朝向、洞口和窗台归属选面。展开命中理由可分辨窗侧和窗台。', ['return', 'sill']),
    query('entry', '入口与近阶', '从门洞向外选门框下段、门板下缘、门槛、平台和头两级踏面，排除垂直踢面与更低台阶。',
          ['jamb', 'foot', 'threshold', 'landing', 'step0', 'step1'])
]


def bounds(path):
    # read_scene emits one contiguous run of triangles per mesh, including sky.
    triangles, _, ids, names, _, _ = read_scene(path)
    starts = np.r_[0, np.flatnonzero(ids[1:] != ids[:-1]) + 1]
    require(np.array_equal(ids[starts], np.arange(len(names))), 'mesh', 'one solid per node')
    require(len(set(names)) == len(names), 'mesh.name', 'unique names', 'AMBIGUOUS')
    lo = np.minimum.reduceat(triangles.min(axis=1), starts, axis=0)
    hi = np.maximum.reduceat(triangles.max(axis=1), starts, axis=0)
    return dict(zip(names, zip(lo, hi)))


def fields(obj, keys, path):
    require(isinstance(obj, dict), path, 'annotation', 'MISSING')
    for key in keys.split():
        require(key in obj, f'{path}.{key}', 'annotation', 'MISSING')


def measure(solids, spec):
    """Bind named anchors before inspecting any visible samples, including on day views."""
    fields(spec, 'windows portal', 'openings')
    win, door = spec['windows'], spec['portal']
    fields(win, 'front family head returns stone faces sillFaces bays', 'windows')
    fields(door, 'front group jambs stone threshold landing landingHalfWidth jambHalfWidth footHeight footFaces', 'portal')
    require(door['footFaces'] in ('front', 'exposed'), 'portal.footFaces', 'declared leaf orientation')
    require(win['bays'] and door['landing'], 'openings', 'window and landing annotations', 'MISSING')
    require(win['faces'] in ('exposed', 'inward') and win['sillFaces'] in ('exposed', 'up'),
            'windows.faces', 'declared receiver orientation')
    if win['faces'] == 'inward':
        fields(win, 'returnMargin', 'windows')
    if win['sillFaces'] == 'up':
        fields(win, 'sillMargin centerGap', 'windows')

    def axis(part):
        require(part['front'] in ('+X', '+Z'), 'front', 'visible +X or +Z')
        return 0 if part['front'] == '+X' else 2

    def anchor(name):
        require(name in solids, name, 'existing solid anchor', 'INVALID')
        return solids[name]

    def aperture(label, group, front, low, high):
        lateral = 2 - front
        width = high[lateral] - low[lateral]
        require(width > high[front] - low[front] and high[1] > low[1], group, 'upright aperture facing front')
        return dict(label=label, group=group, axis=front, center=(low[lateral]+high[lateral])/2,
                    width=width, bottom=low[1], depth=high[front])

    front = axis(win)
    head, end = win['head']
    require(end in ('min', 'max'), 'windows.head', 'min or max')
    bays, used = [], set()
    for bay in win['bays']:
        fields(bay, 'label group sill supports', 'windows.bays')
        group = bay['group']
        require(group not in used and bay['sill'] not in used, group, 'unique bay and sill', 'AMBIGUOUS')
        used.update((group, bay['sill']))
        left, right = (anchor(group + tag) for tag in ('light0', 'light1'))
        low, high = np.minimum(left[0], right[0]), np.maximum(left[1], right[1])
        span = aperture(bay['label'], group, front, low, high)
        span['top'] = anchor(group + head)[int(end == 'max')][1]
        require(span['bottom'] < span['top'] <= high[1], group, 'head within the aperture')
        a, b = anchor(bay['sill'])
        require(a[2-front] < span['center'] < b[2-front] and b[1] < span['bottom'],
                bay['sill'], 'sill below this aperture')
        for name in bay['supports']:
            anchor(name)
        bays.append(span)

    required = {name.removesuffix('light0') for name in solids
                if name.startswith(win['family']) and name.endswith('_light0')}
    declared = {b['group'] for b in bays}
    require(declared <= required, 'windows.family', 'declared facade contains all named windows')
    require(declared == required, 'windows.bays', f'annotations for {sorted(required - declared)}', 'MISSING')
    group = door['group']
    portal = aperture('正门', group, axis(door), *anchor(group+'doors'))
    portal['top'] = anchor(group+'innerL')[1][1]
    for name in door['threshold'] + door['landing'] + [group+s for s in ('step0', 'edge0', 'step1', 'edge1')]:
        anchor(name)
    return bays, portal


class Receivers:
    """One reason and owner per visible sample. No reference masks, colours or lighting inputs."""
    def __init__(self, grid, spec, anchors):
        bays, portal = anchors
        self.parts = []
        self.codes = np.zeros(grid.node.shape, 'u1')
        visible = ~grid.edge[0] & ~grid.edge[1]
        y, up = grid.world[:, :, 1], grid.normal[:, :, 1] > .6
        names = {name: i for i, name in enumerate(grid.names)}

        def exact(tags):
            return np.isin(grid.node, [names[name] for name in tags])

        def family(group, tags):
            prefixes = tuple(group + tag for tag in tags)
            matches = np.array([n.startswith(prefixes) for n in grid.names])
            require(matches.any(), group, f'receiver family {tags}')
            return matches[grid.node]

        def add(owner, role, area):
            area &= visible
            require(not self.codes[area].any(), owner['group'] + role, 'one receiver per face', 'AMBIGUOUS')
            self.parts.append((owner['group'], owner['label'], role))
            self.codes[area] = len(self.parts)

        win = spec['windows']
        stone = grid.material(*win['stone'])
        for bay, span in zip(win['bays'], bays, strict=True):
            group, front = span['group'], span['axis']
            delta = grid.world[:, :, 2-front] - span['center']
            edge = abs(delta) - span['width']/2
            opening = (y >= span['bottom']) & (y < span['top'])
            add(span, 'pane', opening & family(group, ['light', 'quarry', 'lozenge']))
            sides = stone & family(group, win['returns']) & (y < span['top'])
            if win['faces'] == 'inward':
                inward = -np.sign(delta) * grid.normal[:, :, 2-front]
                sides &= opening & (inward > .38) & (edge < win['returnMargin'])
                sides &= grid.world[:, :, front] > span['depth']
            add(span, 'return', sides)
            sill = exact([bay['sill'], *bay['supports']])
            if win['sillFaces'] == 'up':
                sill &= up & (edge < win['sillMargin']) & (abs(delta) > win['centerGap'])
            add(span, 'sill', sill)

        door = spec['portal']
        group, front = portal['group'], portal['axis']
        across = abs(grid.world[:, :, 2-front] - portal['center'])
        run = grid.world[:, :, front] - portal['depth']
        rise = y - portal['bottom']
        floor = up & (run >= 0)
        jamb = family(group, door['jambs']) & grid.material(*door['stone'])
        add(portal, 'jamb', jamb & ~up & (rise > .01) & (y < portal['top']) & (across < door['jambHalfWidth']))
        foot = family(group, ['plank']) & (rise < door['footHeight'])
        if door['footFaces'] == 'front':
            foot &= grid.normal[:, :, front] > .8
        add(portal, 'foot', foot)
        # A named threshold can extend inside the opening. Only the exposed
        # arch lip and the exterior walking planes require a forward offset.
        lip = floor & family(group, ['arch']) & (rise < .1)
        add(portal, 'threshold', lip | exact(door['threshold']))
        add(portal, 'landing', floor & exact(door['landing']) & (across < door['landingHalfWidth']))
        for step in ('0', '1'):
            add(portal, 'step'+step, floor & exact([group+'step'+step, group+'edge'+step]))
        self.codes.flags.writeable = False

    def mask(self, roles, groups=None):
        matches = [role in roles and (groups is None or group in groups) for group, _, role in self.parts]
        return np.array([False, *matches])[self.codes]

    def reasons(self, mask):
        counts = np.bincount(self.codes[mask], minlength=len(self.parts)+1)
        return [dict(label=label+' · '+REASONS[role], group=group, role=role, count=int(counts[i]))
                for i, (group, label, role) in enumerate(self.parts, 1) if counts[i]]


class NightView(Pixels):
    def __init__(self, grid, receivers, name, period):
        super().__init__(grid, name)
        self.receivers = receivers
        if period == 'day':
            self.scope.fill(False)

    def compare(self, field, op, value):
        if field == 'role':
            require(value in REASONS, 'role', 'known receiver', 'UNSUPPORTED')
            return self.receivers.mask((value,)), None
        return super().compare(field, op, value)
