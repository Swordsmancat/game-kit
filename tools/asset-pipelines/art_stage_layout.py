"""Axis-aligned stage layout. World +y points down; all rectangles are half-open xywh."""
from __future__ import annotations

from itertools import combinations
from math import ceil, floor


def placed(actor, key):
    x, y, w, h = actor[key]
    return x + actor['at'][0], y + actor['at'][1], w, h


def project(box, camera):
    x, y, w, h = box
    s = camera['pixelsPerUnit']
    return (x - camera['x']) * s + camera['size'][0] / 2, (y - camera['y']) * s + camera['size'][1] / 2, w * s, h * s


def _intersection(a, b):
    x, y = max(a[0], b[0]), max(a[1], b[1])
    w = min(a[0] + a[2], b[0] + b[2]) - x
    h = min(a[1] + a[3], b[1] + b[3]) - y
    if w > 1e-9 and h > 1e-9:
        return x, y, w, h


def _contains(outer, inner):
    return all(outer[i] - 1e-9 <= inner[i] and inner[i] + inner[i + 2] <= outer[i] + outer[i + 2] + 1e-9
               for i in (0, 1))


def _union_area(rects):
    """Union of clipped HUD regions: overlapping controls only hide a pixel once."""
    xs = sorted({edge for x, _, w, _ in rects for edge in (x, x + w)})
    area = 0
    for left, right in zip(xs, xs[1:]):
        bottom = 0
        for top, end in sorted((y, y + h) for x, y, w, h in rects if x <= left < x + w):
            area += (right - left) * max(0, end - max(bottom, top))
            bottom = max(bottom, end)
    return area


def inspect_screen(view, camera, actors):
    screen = (0, 0, *view['size'])
    hud = view['hud']
    issues = []
    for item in hud:
        if not _contains(screen, item['box']):
            issues.append(dict(code='hud-clipped', hud=item['id']))
    for a, b in combinations(hud, 2):
        if _intersection(a['box'], b['box']):
            issues.append(dict(code='hud-overlap', hud=[a['id'], b['id']]))
    boxes = []
    for actor in actors:
        box = project(placed(actor, 'box'), camera)
        visible = _intersection(box, screen)
        hits = {}
        if visible:
            for item in hud:
                overlap = _intersection(visible, item['box'])
                if overlap:
                    hits[item['id']] = overlap
        area = box[2] * box[3]
        clipped = 0
        if not _contains(screen, box):
            clipped = max(0, area - visible[2] * visible[3]) if visible else area
            issues.append(dict(code='actor-clipped', actor=actor['id']))
        if hits:
            issues.append(dict(code='hud-occlusion', actor=actor['id'], hud=list(hits)))
        boxes.append(dict(id=actor['id'], box=box, clippedArea=clipped, hudIntersections=hits,
                          lostFraction=min(1, (clipped + _union_area(hits.values())) / area)))
    return boxes, issues


def _suggest(actor, plan, cameras):
    """Nearest integer anchor for this actor alone, with every other actor held fixed.

    Intersect the allowed rectangles and expand each obstacle by the local box.
    The closest free grid point lies at the old anchor rounded, an outer limit,
    or just outside a blocked interval. Search those x columns, merging y spans.
    """
    def bounds(region, local, avoid=False):
        x, y, w, h = region
        dx, dy, dw, dh = local
        if avoid:  # A touching edge is safe, so the excluded region is open.
            return floor(x - dx - dw) + 1, floor(y - dy - dh) + 1, ceil(x + w - dx) - 1, ceil(y + h - dy) - 1
        return ceil(x - dx), ceil(y - dy), floor(x + w - dx - dw), floor(y + h - dy - dh)

    body, foot = actor['box'], actor['footprint']
    left, top, right, bottom = bounds(plan['ground'], foot)
    obstacles = {bounds(zone, foot, True) for zone in plan['forbidden']}
    for other in plan['actors']:
        if other is not actor:
            for key in ('box', 'footprint'):
                obstacles.add(bounds(placed(other, key), actor[key], True))
    for view, camera in cameras:
        s = camera['pixelsPerUnit']
        width, height = (v / s for v in camera['size'])
        ox, oy = camera['x'] - width / 2, camera['y'] - height / 2
        l, t, r, b = bounds((ox, oy, width, height), body)
        left, top, right, bottom = max(l, left), max(t, top), min(r, right), min(b, bottom)
        if left > right or top > bottom:
            return None
        for item in view['hud']:
            x, y, w, h = item['box']
            obstacles.add(bounds((ox + x / s, oy + y / s, w / s, h / s), body, True))

    x0, y0 = actor['at']
    columns = {left, right, round(x0)}
    for l, _, r, _ in obstacles:
        columns.update((l - 1, r + 1))
    best = None
    for x in columns:
        if not left <= x <= right:
            continue
        start = top
        spans = sorted((t, b) for l, t, r, b in obstacles if l <= x <= r and b >= top and t <= bottom and t <= b)
        for t, b in [*spans, (bottom + 1, bottom + 1)]:
            if start < t:
                y = min(t - 1, max(start, round(y0)))
                candidate = ((x - x0) ** 2 + (y - y0) ** 2, x, y)
                if best is None or candidate < best:
                    best = candidate
            start = max(start, b + 1)
    return best[1:] if best else None


def inspect_layout(plan, cameras, shots):
    issues = []
    affected = {issue['actor'] for shot in shots for issue in shot['issues'] if 'actor' in issue}
    for actor in plan['actors']:
        foot = placed(actor, 'footprint')
        if not _contains(plan['ground'], foot):
            issues.append(dict(code='off-ground', actor=actor['id']))
            affected.add(actor['id'])
        for i, zone in enumerate(plan['forbidden']):
            if _intersection(foot, zone):
                issues.append(dict(code='forbidden', actor=actor['id'], zone=i))
                affected.add(actor['id'])
    for a, b in combinations(plan['actors'], 2):
        for key in ('box', 'footprint'):
            if _intersection(placed(a, key), placed(b, key)):
                issues.append(dict(code=key + '-overlap', actors=[a['id'], b['id']]))
                affected.update((a['id'], b['id']))
    suggestions = {a['id']: _suggest(a, plan, cameras) for a in plan['actors'] if a['id'] in affected}
    return dict(ground=plan.get('ground'), forbidden=plan['forbidden'],
                actors=[dict(id=a['id'], at=a['at'], box=placed(a, 'box'), footprint=placed(a, 'footprint'))
                        for a in plan['actors']], issues=issues, suggestedAt=suggestions)
