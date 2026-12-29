"""Four-way, spawn-aligned navigation with exact disk-vs-box swept steps."""
from collections import deque
from dataclasses import dataclass
import math

import numpy as np


FACING = {'west': (-1, 0), 'east': (1, 0), 'north': (0, -1), 'south': (0, 1)}


def _require(condition, message):
    if not condition:
        raise ValueError(f'street plan: {message}')


def _number(value, minimum=0):
    return type(value) in (int, float) and minimum <= value < math.inf


def _coords(value, size=2):
    return isinstance(value, list) and len(value) == size and all(_number(n, -math.inf) and math.isfinite(n) for n in value)


def _fields(item, keys, label):
    _require(isinstance(item, dict) and item.keys() <= set(keys.split()), f'unexpected fields in {label}')


class Grid:
    def __init__(self, scene, plan):
        _fields(plan, 'title spawn radius step terrain bodies goals', 'plan')
        self.plan = plan
        self.width, self.height = (scene['board'][key] for key in ('width', 'height'))
        self.radius, self.step = plan.get('radius'), plan.get('step')
        _require(_number(self.radius) and self.radius > 0, 'positive radius required')
        _require(_number(self.step) and self.step > 0, 'positive step required')
        _require(_coords(plan.get('spawn')) and self.inside(*plan['spawn']), 'spawn must be [x, y] inside board')
        _require(isinstance(plan.get('title', ''), str), 'title must be text')
        # Keep the artist's spawn exactly on the grid, including on fractional maps.
        w, h = self.width / self.step, self.height / self.step
        _require(max(w, h) <= 4096 and math.ceil(w) * math.ceil(h) <= 262144, 'increase step to fit 262144 samples and 4096 per axis')
        self.scale = min(16, int(4096 / max(self.width, self.height)))
        _require(self.scale > 0, 'board exceeds 4096 map units')
        sx, sy = plan['spawn']
        col, row = math.floor(sx / self.step), math.floor(sy / self.step)
        _require(sx < self.width and sy < self.height, 'spawn must be inside the board, excluding far edges')
        self.x = sx + np.arange(-col, math.ceil((self.width - sx) / self.step)) * self.step
        self.y = sy + np.arange(-row, math.ceil((self.height - sy) / self.step)) * self.step
        self.cols, self.rows = len(self.x), len(self.y)
        self.start = row * self.cols + col
        self.bodies = plan.get('bodies', {})
        _require(isinstance(self.bodies, dict), 'bodies must map object ids to options')
        for name, body in self.bodies.items():
            _fields(body, 'footprint art', name)
            _require(body.get('art') in (None, 'stall', 'bell', 'lantern', 'bakery', 'poplar', 'orange'), f'{name}: unknown art')
            box = body.get('footprint')
            _require(box is None or _coords(box, 4) and min(box[2:]) > 0, f'{name}: footprint [dx,dy,width,height] or null')
        _require(isinstance(plan.get('terrain', []), list), 'terrain must be an array')
        for patch in plan.get('terrain', []):
            _fields(patch, 'box surface', 'terrain')
            box = patch.get('box')
            _require(_coords(box, 4) and min(box[2:]) > 0 and self.inside(*box[:2]) and
                     box[0] + box[2] <= self.width and box[1] + box[3] <= self.height, 'terrain box must be inside board')
            _require(patch.get('surface') in ('grass', 'cobbles', 'sand', 'planks', 'flowers'), 'unknown surface')
        goals = plan.get('goals')
        _require(isinstance(goals, list) and goals, 'goals must be a non-empty array')
        names = set()
        for goal in goals:
            _fields(goal, 'id kind entity at offset reach label', 'goal')
            name = goal.get('id')
            _require(isinstance(name, str) and name.strip() and name not in names, 'unique goal id required')
            names.add(name)
            _require(isinstance(goal.get('label', ''), str) and _number(goal.get('reach')), f'{name}: label and reach')
            _require(goal.get('kind') in ('door', 'exit', 'interact'), f'{name}: unknown kind')
            if 'entity' in goal:
                _require(isinstance(goal['entity'], str) and goal['entity'].strip() and 'at' not in goal and _coords(goal.get('offset', [0, 0])),
                         f'{name}: use entity id with optional offset')
            else:
                _require('offset' not in goal and _coords(goal.get('at')) and self.inside(*goal['at']) and goal['kind'] != 'door',
                         f'{name}: use at [x,y] for a free point, entity for a door')

    def inside(self, x, y):
        return 0 <= x <= self.width and 0 <= y <= self.height

    def box(self, row):
        """An omitted footprint uses the selector rectangle. Explicit null is scenery only."""
        body = self.bodies.get(row['id'], {})
        x, y, w, h = (row[k] for k in ('x', 'y', 'width', 'height'))
        if 'footprint' in body:
            if body['footprint'] is None:
                return None
            dx, dy, width, height = body['footprint']
            x, y, w, h = x + w / 2 + dx, y + h + dy, width, height
            _require(self.inside(x, y) and self.inside(x + w, y + h), f"{row['id']}: footprint outside board")
        return x, y, x + w, y + h

    def point(self, index):
        return [float(self.x[index % self.cols]), float(self.y[index // self.cols])]


def _clearance(grid, boxes):
    # A swept disk and a rectangle intersect iff the horizontal/vertical segment
    # is closer than radius to the box. Checking only destinations misses thin walls.
    radius = grid.radius
    free = ((grid.x >= radius) & (grid.x <= grid.width - radius) &
            ((grid.y >= radius) & (grid.y <= grid.height - radius))[:, None])
    east = np.ones_like(free)
    south = np.ones_like(free)
    for left, top, right, bottom in boxes.values():
        ix = slice(*grid.x.searchsorted([left - radius - grid.step, right + radius]))
        iy = slice(*grid.y.searchsorted([top - radius - grid.step, bottom + radius]))
        x, y = grid.x[ix], grid.y[iy, None]
        dx = np.maximum(0, x - right)
        dy = np.maximum(0, y - bottom)
        x2 = np.maximum(dx, left - x) ** 2
        y2 = np.maximum(dy, top - y) ** 2
        free[iy, ix] &= x2 + y2 >= radius * radius
        east[iy, ix] &= np.maximum(dx, left - x - grid.step) ** 2 + y2 >= radius * radius
        south[iy, ix] &= x2 + np.maximum(dy, top - y - grid.step) ** 2 >= radius * radius
    east[:, -1] = south[-1, :] = False
    east[:, :-1] &= free[:, :-1] & free[:, 1:]
    south[:-1, :] &= free[:-1, :] & free[1:, :]
    links = east.astype(np.uint8) * 2 + south.astype(np.uint8) * 8
    links[:, 1:] |= east[:, :-1]
    links[1:, :] |= south[:-1, :] * np.uint8(4)
    return free, links


def _bfs(grid, links, free):
    parent = [-1] * free.size
    rank = [free.size] * free.size
    if free.flat[grid.start]:
        parent[grid.start] = grid.start
        rank[grid.start] = 0
        queue = deque([grid.start])
        edges = links.tobytes()
        directions = [(1, -1), (2, 1), (4, -grid.cols), (8, grid.cols)]
        while queue:
            cell = queue.popleft()
            for bit, delta in directions:
                nxt = cell + delta
                if edges[cell] & bit and parent[nxt] == -1:
                    parent[nxt] = cell
                    rank[nxt] = rank[cell] + 1
                    queue.append(nxt)
    return parent, rank


def _clear_line(x, y, target, boxes, owner):
    # Clip a hand-to-anchor segment against physical blockers (including transparent ones).
    # It may end on a counter, but cannot reach through a different wall.
    tx, ty = target
    for name, (l, t, r, b) in boxes.items():
        if name == owner:
            continue
        start, end = 0., 1.
        for a, d, low, high in ((x, tx - x, l, r), (y, ty - y, t, b)):
            if d == 0:
                if not low <= a <= high:
                    break
            else:
                u, v = (low - a) / d, (high - a) / d
                start, end = max(start, min(u, v)), min(end, max(u, v))
                if start > end:
                    break
        else:
            if start < 1 and end > 0:
                return False
    return True


def _goal(grid, spec, objects, boxes, free, rank, parent):
    owner = spec.get('entity')
    result = dict(**spec, reachable=False, path=[], steps=None)
    if owner and owner not in objects:
        return dict(result, reason='missing-entity'), []
    if owner:
        row = objects[owner]
        dx, dy = FACING[row['facing']]
        ox, oy = spec.get('offset', [0, 0])
        tx = row['x'] + row['width'] * (1 + dx) / 2 + ox
        ty = row['y'] + row['height'] * (1 + dy) / 2 + oy
        result['at'] = [tx, ty]
    else:
        tx, ty = spec['at']
    if not grid.inside(tx, ty):
        return dict(result, reason='outside-board'), []
    reach = spec['reach']
    left, right = grid.x.searchsorted(tx - reach), grid.x.searchsorted(tx + reach, side='right')
    top, bottom = grid.y.searchsorted(ty - reach), grid.y.searchsorted(ty + reach, side='right')
    valid = []
    blocked = False
    for j in range(top, bottom):
        y = grid.y[j]
        for i in range(left, right):
            x = grid.x[i]
            if not free[j, i] or math.hypot(x - tx, y - ty) > reach:
                continue
            if owner and (x - tx) * dx + (y - ty) * dy < 0:
                continue
            if not _clear_line(x, y, (tx, ty), boxes, owner):
                blocked = True
                continue
            valid.append(int(j * grid.cols + i))
    end = min(valid, key=rank.__getitem__, default=None)
    if end is None or parent[end] < 0:
        reason = 'disconnected' if valid else 'blocked-interaction' if blocked else 'no-standing-room'
        return dict(result, reason=reason), valid
    path = [grid.point(end)]
    while end != grid.start:
        end = parent[end]
        path.append(grid.point(end))
    return dict(result, reachable=True, path=path[::-1], steps=len(path) - 1), valid


@dataclass
class State:
    free: np.ndarray
    reached: np.ndarray
    hidden: np.ndarray
    links: np.ndarray
    stops: list
    report: dict


def inspect(scene, grid, layers):
    objects = {row['id']: row for row in scene['rows']}
    boxes = {key: box for key, row in objects.items() if (box := grid.box(row)) is not None}
    free, links = _clearance(grid, boxes)
    parent, rank = _bfs(grid, links, free)
    reached = (np.array(parent) >= 0).reshape(free.shape)
    goals, stops = zip(*(_goal(grid, g, objects, boxes, free, rank, parent) for g in grid.plan['goals']))
    # Probe the standing actor's face at the same depth and integer pixels as the viewer.
    hidden = np.zeros_like(free)
    occluders = {}
    pixels_x = np.floor(grid.x * grid.scale + .5).astype(int)
    pixels_y = np.floor(grid.y * grid.scale + .5).astype(int) - 16
    for layer in layers:
        if not layer.opaque:
            continue
        x = pixels_x - layer.x
        y = pixels_y - layer.y
        ix = np.flatnonzero((x >= 0) & (x < layer.image.width))
        iy = np.flatnonzero((y >= 0) & (y < layer.image.height) & (grid.y < layer.depth))
        if len(ix) and len(iy):
            hit = np.asarray(layer.image.getchannel('A'))[np.ix_(y[iy], x[ix])] >= 128
            region = np.ix_(iy, ix)
            hidden[region] |= hit
            occluders[layer.name] = int((hit & reached[region]).sum())
    spawn_ok = bool(free.flat[grid.start])
    path_hidden = {}
    for goal in goals:
        if goal['reachable']:
            path_hidden[goal['id']] = sum(int(hidden[round((y - grid.y[0]) / grid.step), round((x - grid.x[0]) / grid.step)])
                                          for x, y in goal['path'])
    report = dict(ok=spawn_ok and all(g['reachable'] for g in goals), spawnClear=spawn_ok,
                  reachableCells=int(reached.sum()), hiddenCells=int((hidden & reached).sum()),
                  hiddenOnPaths=path_hidden, occluders=occluders, footprints=boxes, goals=goals)
    return State(free, reached, hidden, links, stops, report)


def changes(before, after):
    common = before.reached & after.reached
    old = {g['id'] for g in before.report['goals'] if g['reachable']}
    new = {g['id'] for g in after.report['goals'] if g['reachable']}
    return dict(lostGoals=sorted(old - new), restoredGoals=sorted(new - old),
                lostCells=int((before.reached & ~after.reached).sum()), gainedCells=int((~before.reached & after.reached).sum()),
                changedLinks=int((before.links != after.links).sum()),
                newlyHidden=int((common & ~before.hidden & after.hidden).sum()),
                newlyVisible=int((common & before.hidden & ~after.hidden).sum()))
