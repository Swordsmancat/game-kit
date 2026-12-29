"""A shared, spawn-aligned street lattice. Only verified doorways join its room interiors."""
from collections import defaultdict
from dataclasses import dataclass
from math import ceil, isclose
from types import SimpleNamespace

import numpy as np

from street.navigation import FACING, Grid, _bfs, _clearance, _coords, _number


@dataclass
class Room:
    name: str
    origin: list
    scene: dict
    grid: Grid

    def __post_init__(self):
        x, y = self.origin
        self.end = [x + self.grid.width, y + self.grid.height]
        self.spawn = [a + b for a, b in zip(self.origin, self.grid.plan['spawn'])]
        self.boxes = {}
        for row in self.scene['rows']:
            if (box := self.grid.box(row)) is not None:
                self.boxes[row['id']] = [v + self.origin[i % 2] for i, v in enumerate(box)]
        if unknown := self.grid.bodies.keys() - {row['id'] for row in self.scene['rows']}:
            raise ValueError(f'{self.name}: unknown bodies {sorted(unknown)}')

    def edge(self, side):
        axis = int(side in ('north', 'south'))
        sign = FACING[side][axis]
        line = (self.end if sign > 0 else self.origin)[axis]
        return axis, sign, line


def _xy(axis, normal, along):
    return [normal, along] if axis == 0 else [along, normal]


def _surfaces(room, side, start, end):
    # Sample every interval between paint changes, not just the centre of a wide door.
    axis, sign, _ = room.edge(side)
    line = (room.grid.width, room.grid.height)[axis] if sign > 0 else 0
    patches = []
    cuts = {start, end}

    def patch(box, surface):
        if box[axis] <= line <= box[axis] + box[axis + 2]:
            a = max(start, box[1 - axis])
            b = min(end, box[1 - axis] + box[3 - axis])
            if a < b:
                cuts.update((a, b))
                patches.append((a, b, surface))

    for paint in room.grid.plan.get('terrain', []):
        patch(paint['box'], paint['surface'])
    for row in room.scene['rows']:
        if row['type'] == 'river':
            patch([row[key] for key in ('x', 'y', 'width', 'height')], 'river')
    boundaries = sorted(cuts)
    return sorted({next((s for lo, hi, s in reversed(patches) if lo <= a and b <= hi), 'grass')
                   for a, b in zip(boundaries, boundaries[1:])})


def _doors(rooms, specs):
    groups = defaultdict(list)
    edges = defaultdict(list)
    for room, spec in zip(rooms.values(), specs):
        if not isinstance(spec['doors'], list):
            raise ValueError(f'{room.name}: doors must be an array')
        for door in spec['doors']:
            if (not isinstance(door, dict) or door.keys() - {'id', 'side', 'start', 'width', 'material', 'external'}
                    or not all(isinstance(door.get(k), str) and door[k].strip() for k in ('id', 'side', 'material'))
                    or door['side'] not in FACING or type(door.get('external', False)) is not bool
                    or not _number(door.get('start')) or not _number(door.get('width')) or door['width'] <= 0):
                raise ValueError(f'{room.name}: expected door id, side, start, positive width, material and optional external flag')
            side, start = door['side'], door['start']
            axis, _, line = room.edge(side)
            end = start + door['width']
            if end > (room.grid.height if axis == 0 else room.grid.width):
                raise ValueError(f"{room.name}: door {door['id']} outside {side} edge")
            at = _xy(axis, line, room.origin[1 - axis] + start)
            groups[door['id']].append(dict(door, room=room.name, at=at, surfaces=_surfaces(room, side, start, end)))
            edges[room.name, side].append((start, end))
    for (name, side), spans in edges.items():
        spans.sort()
        if any(a[1] > b[0] for a, b in zip(spans, spans[1:])):
            raise ValueError(f'{name}: overlapping doors on {side}')

    for key, ends in groups.items():
        a = ends[0]
        issues = []
        external = any(e.get('external') for e in ends)
        if external and len(ends) == 1:
            axis, sign, line = rooms[a['room']].edge(a['side'])
            pos = a['at'][1 - axis]
            for other in rooms.values():
                facing = other.origin if sign > 0 else other.end
                if (facing[axis] == line and other.origin[1 - axis] < pos + a['width'] and other.end[1 - axis] > pos):
                    issues.append('external-neighbor')
                    break
        elif external or len(ends) != 2 or ends[0]['room'] == ends[1]['room']:
            issues.append('invalid-pair')
        else:
            b = ends[1]
            if any(x + y for x, y in zip(FACING[a['side']], FACING[b['side']])):
                issues.append('orientation')
            if a['at'] != b['at']:
                issues.append('position')
            if a['width'] != b['width']:
                issues.append('width')
        if any(e['material'] != a['material'] or e['surfaces'] != [e['material']] for e in ends):
            issues.append('material')
        yield dict(id=key, ends=ends, external=external, matched=not issues, issues=issues,
                   passable=False, reachable=False, path=[])


def _walls(rooms, doors):
    openings = defaultdict(list)
    for door in doors:
        if door['matched']:
            for e in door['ends']:
                openings[e['room'], e['side']].append(e)
    for room in rooms.values():
        yield from room.boxes.values()
        for side in FACING:
            axis, _, line = room.edge(side)
            start = room.origin[1 - axis]
            for e in sorted(openings[room.name, side], key=lambda d: d['start']):
                pos = e['at'][1 - axis]
                yield _xy(axis, line, start) + _xy(axis, line, pos)
                start = pos + e['width']
            yield _xy(axis, line, start) + _xy(axis, line, room.end[1 - axis])


def _lattice(rooms, doors):
    first = next(iter(rooms.values()))
    radius, step = first.grid.radius, first.grid.step
    # Leave room for a complete disk to exit the world. Never use this margin as a route.
    pad = (ceil(2 * radius / step) + 1) * step
    low = [min(r.origin[i] for r in rooms.values()) - pad for i in (0, 1)]
    size = [max(r.end[i] for r in rooms.values()) + pad - low[i] for i in (0, 1)]
    goals = []
    for room in rooms.values():
        if room.grid.step != step or room.grid.radius != radius:
            raise ValueError(f'{room.name}: use the same radius and step in all rooms')
        for v, u in zip(room.spawn, first.spawn):
            distance = (v - u) / step
            if not isclose(distance, round(distance), rel_tol=0, abs_tol=1e-8):
                raise ValueError(f'{room.name}: spawn is off the first room step lattice')
        goals.append(dict(id=room.name, kind='exit', at=[v - u for v, u in zip(room.spawn, low)], reach=0))
    grid = Grid(dict(board=dict(width=size[0], height=size[1])),
                dict(step=step, radius=radius, spawn=goals[0]['at'], goals=goals))
    boxes = {i: [v - low[j % 2] for j, v in enumerate(box)] for i, box in enumerate(_walls(rooms, doors))}
    free, swept = _clearance(grid, boxes)
    # All subsequent paths and seam positions are in the artist's world coordinates.
    for values, at, index in zip((grid.x, grid.y), first.spawn, (grid.start % grid.cols, grid.start // grid.cols)):
        values[:] = at + (np.arange(len(values)) - index) * step
    return grid, free, swept


def _interiors(rooms, grid, free, swept):
    links = np.zeros_like(swept)
    local = np.zeros_like(free)
    for room in rooms.values():
        # Assign seam centres to the positive side, including decimal-step roundoff.
        eps = grid.step * 1e-9
        x, right = grid.x.searchsorted([room.origin[0] - eps, room.end[0] - eps])
        y, bottom = grid.y.searchsorted([room.origin[1] - eps, room.end[1] - eps])
        region = np.s_[y:bottom, x:right]
        edges = links[region]
        edges[:] = swept[region]
        # The four bit flags are west, east, north and south in street.navigation.
        edges[:, 0] &= 14
        edges[:, -1] &= 13
        edges[0, :] &= 11
        edges[-1, :] &= 7
        col, row = (round((p - values[0]) / grid.step) for p, values in zip(room.spawn, (grid.x, grid.y)))
        room.start = int(row * grid.cols + col)
        view = SimpleNamespace(cols=edges.shape[1], start=int((row - y) * edges.shape[1] + col - x))
        parents, _ = _bfs(view, edges, free[region])
        local[region] = (np.asarray(parents) >= 0).reshape(edges.shape)
        room.region = region
    return links, local


def _join(door, rooms, grid, swept, links, local):
    """Restore only swept seam edges. Also test each approach without detouring via another room."""
    ends = door['ends']
    a = ends[0]
    axis, sign, line = rooms[a['room']].edge(a['side'])
    normal, along = (grid.x, grid.y) if axis == 0 else (grid.y, grid.x)
    inside = int(normal.searchsorted(line - grid.step * 1e-9)) - int(sign > 0)
    delta = sign * (1 if axis == 0 else grid.cols)
    bit, reverse = ((2, 1) if axis == 0 else (8, 4))
    if sign < 0:
        bit, reverse = reverse, bit
    steps = 1
    if door['external']:
        while sign * (normal[inside + steps * sign] - line) < grid.radius:
            steps += 1
    start = a['at'][1 - axis]
    lanes = []
    for j in range(*along.searchsorted([start, start + a['width']])):
        x, y = _xy(axis, inside, j)
        cell = y * grid.cols + x
        if not all(swept.flat[cell + k * delta] & bit for k in range(steps)):
            continue
        if not door['external']:
            links.flat[cell] |= bit
            links.flat[cell + delta] |= reverse
        lanes.append(cell)
    door['clearLanes'] = len(lanes)
    if not lanes:
        door['issues'].append('blocked-seam')
    for index, end in enumerate(ends):
        if any(local.flat[c + index * delta] for c in lanes):
            continue
        if lanes:
            door['issues'].append('blocked-approach:' + end['room'])
        region = rooms[end['room']].region
        rows, cols = np.nonzero(local[region])
        if len(cols):
            xs, ys = grid.x[region[1]][cols], grid.y[region[0]][rows]
            n, t = (xs, ys) if axis == 0 else (ys, xs)
            k = np.argmin((n - line) ** 2 + (t - np.clip(t, start, start + a['width'])) ** 2)
            end['nearestApproach'] = [float(xs[k]), float(ys[k])]
    through = [c for c in lanes if all(local.flat[c + i * delta] for i in range(len(ends)))]
    if not door['issues'] and not through:
        door['issues'].append('disjoint-approaches')
    door['passable'] = not door['issues']
    return through or lanes, delta, steps


def survey(specs):
    rooms = {}
    for spec in specs:
        name = spec['id']
        if not isinstance(name, str) or not name.strip() or name in rooms or not _coords(spec['origin']):
            raise ValueError('Expected unique room ids and [x,y] origins')
        room = Room(name, spec['origin'], spec['map'], Grid(spec['map'], spec['plan']))
        for other in rooms.values():
            if all(room.origin[i] < other.end[i] and other.origin[i] < room.end[i] for i in (0, 1)):
                raise ValueError(f'Overlapping rooms: {name} and {other.name}')
        rooms[name] = room
    doors = list(_doors(rooms, specs))
    grid, free, swept = _lattice(rooms, doors)
    links, local = _interiors(rooms, grid, free, swept)
    graph = defaultdict(set)
    crossings = {}
    for door in doors:
        if not door['matched']:
            continue
        if not door['external']:
            a, b = (e['room'] for e in door['ends'])
            graph[a].add(b)
            graph[b].add(a)
        crossings[door['id']] = _join(door, rooms, grid, swept, links, local)
    queue = [next(iter(rooms))]
    seen = set(queue)
    for name in queue:
        queue.extend(graph[name] - seen)
        seen.update(graph[name])
    parent, rank = _bfs(grid, links, free)

    def path(cell):
        points = []
        while parent[cell] >= 0:
            points.append(grid.point(cell))
            if cell == grid.start:
                break
            cell = parent[cell]
        return points[::-1]

    for door in doors:
        if door['matched']:
            lanes, delta, steps = crossings[door['id']]
            # A door may be declared first on the far side. Approach it from the nearer side.
            offsets = (0,) if door['external'] else (0, delta)
            choice = min(((rank[c + d], c + d, delta if d == 0 else -delta)
                          for c in lanes for d in offsets if parent[c + d] >= 0), default=None)
            if choice is not None:
                _, best, direction = choice
                door['reachable'] = True
                door['path'] = path(best) + [grid.point(best + k * direction) for k in range(1, steps + 1)]
    results = [dict(id=r.name, spawn=r.spawn, spawnClear=bool(free.flat[r.start]), footprints=r.boxes,
                    connected=r.name in seen, reachable=parent[r.start] >= 0, path=path(r.start)) for r in rooms.values()]
    connected = len(seen) == len(rooms)
    reached = all(r['reachable'] for r in results)
    ok = connected and reached and all(d['passable'] and d['reachable'] for d in doors)
    report = dict(ok=ok, radius=grid.radius, step=grid.step, topologyConnected=connected,
                  navigationConnected=reached, rooms=results, doors=doors)
    return report, _preview(rooms, report, grid, free, np.asarray(parent).reshape(free.shape) >= 0)


def _preview(rooms, report, grid, free, reached):
    from PIL import Image, ImageDraw
    from street.paint import render

    scale = grid.scale
    size = ceil(grid.width * scale), ceil(grid.height * scale)
    image = Image.new('RGBA', (max(480, size[0]), size[1] + 24), '#211e32')
    first = next(iter(rooms.values()))
    offset = [a - b for a, b in zip(first.spawn, grid.plan['spawn'])]

    def pixel(point):
        return tuple(round((v - u) * scale) for v, u in zip(point, offset))

    draw = ImageDraw.Draw(image)
    for r in rooms.values():
        r.grid.scale = scale
        scene, layers = render(r.scene, r.grid)
        for layer in layers:
            scene.alpha_composite(layer.image, (layer.x, layer.y))
        image.alpha_composite(scene, pixel(r.origin))
        draw.rectangle(pixel(r.origin) + pixel(r.end), outline='#262036', width=2)
    cells = np.zeros((*free.shape, 4), dtype=np.uint8)
    for r in rooms.values():
        region = r.region
        cells[region][~free[region]] = (103, 21, 48, 122)
        cells[region][free[region] & ~reached[region]] = (254, 128, 22, 144)
    unit = grid.step * scale
    image.alpha_composite(Image.fromarray(cells).transform(size, Image.Transform.AFFINE,
        (1 / unit, 0, .5 - (grid.x[0] - offset[0]) / grid.step, 0, 1 / unit, .5 - (grid.y[0] - offset[1]) / grid.step)))
    for entry in [*report['rooms'], *report['doors']]:
        if len(entry['path']) > 1:
            points = [pixel(p) for p in entry['path']]
            draw.line(points, '#154e55', 4)
            draw.line(points, '#9affd3', 2)
    for i, room in enumerate(report['rooms'], 1):
        for box in room['footprints'].values():
            draw.rectangle(pixel(box[:2]) + pixel(box[2:]), outline='#f8b8ad')
        x, y = pixel(room['spawn'])
        radius = max(2, round(scale * grid.radius))
        draw.ellipse((x - radius, y - radius, x + radius, y + radius), '#83ffce' if room['reachable'] else '#ff3857', '#241d33')
        draw.text((x + radius, y), f'R{i}', '#fffadc', stroke_width=1, stroke_fill='#211e32')
    for i, door in enumerate(report['doors'], 1):
        color = '#fc4264' if not door['passable'] else '#80dbff' if door['external'] else '#5fffc1'
        for e in door['ends']:
            axis, sign, _ = rooms[e['room']].edge(e['side'])
            p = pixel(e['at'])
            a = _xy(axis, p[axis] - sign * 3, p[1 - axis])
            b = _xy(axis, a[axis], a[1 - axis] + round(scale * e['width']))
            draw.line([tuple(a), tuple(b)], '#231e35', 6)
            draw.line([tuple(a), tuple(b)], color, 4)
            label = _xy(axis, a[axis] - sign * 13, (a[1 - axis] + b[1 - axis]) // 2)
            draw.text(tuple(label), f'D{i}', '#ffffff', anchor='mm', stroke_width=1, stroke_fill='#211e32')
            if 'nearestApproach' in e:
                x, y = pixel(e['nearestApproach'])
                for dy in (-4, 4):
                    draw.line((x - 4, y - dy, x + 4, y + dy), '#fc4264', 3)
    draw.text((8, size[1] + 5), 'R spawn   D door   mint: route   blue: exit   red: break   orange: unreachable', '#fffadc')
    return image
