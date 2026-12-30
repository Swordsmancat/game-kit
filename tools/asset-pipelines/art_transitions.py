"""Review only transitions allowed by a game's plan against a selected gk:art set."""
from __future__ import annotations

from bisect import bisect_right
from functools import lru_cache
from itertools import groupby
import json
import math
from pathlib import Path
from tempfile import TemporaryDirectory


def register(commands):
    p = commands.add_parser('transitions', help='check legal move switches, attachment jumps and fixed-step event timing')
    p.add_argument('pack', type=Path, help='set export directory or moves.json')
    p.add_argument('--plan', type=Path, required=True, help='tickHz, moves and legal edges (exits or windowTicks)')
    p.add_argument('--out', type=Path, required=True, help='new directory for report, strips and real-time previews')
    p.set_defaults(art_handler=_run)


def _xy(value, label):
    if not isinstance(value, list) or len(value) != 2 or any(type(v) is not int for v in value):
        raise ValueError(f'{label} must be an integer [x,y]')
    return tuple(value)


def _slots(values, count, label):
    if not isinstance(values, list) or not values or any(type(i) is not int or not 0 <= i < count for i in values):
        raise ValueError(f'{label} must list slots in 0..{count-1}')
    return list(dict.fromkeys(values))


def _geometry(move, specs):
    """Only declared rigid spans or planted points. A missing landmark is not a pass."""
    if not isinstance(specs, list):
        raise ValueError('geometry must be an array')
    result = []
    for spec in specs:
        if not isinstance(spec, dict):
            raise ValueError('Expected a geometry check')
        keys = spec.get('points')
        if (not isinstance(keys, list) or len(keys) not in (1, 2) or
                not all(isinstance(key, str) and key for key in keys) or len(set(keys)) != len(keys)):
            raise ValueError('Specify one planted point or two different rigid endpoints')
        tolerance = spec.get('tolerancePx', 0)
        planted = len(keys) == 1
        expected = 0 if planted else spec.get('lengthPx')
        if (any(type(v) not in (int, float) or not math.isfinite(v) or v < 0 for v in (expected, tolerance))
                or (not planted and not expected)):
            raise ValueError('Expected positive lengthPx and nonnegative tolerancePx')
        origin = _xy(spec.get('at'), 'at') if planted else None
        slots = _slots(spec['slots'], len(move.frames), 'slots') if 'slots' in spec else range(len(move.frames))
        checks = []
        for i in slots:
            points = move.points[i]
            missing = [k for k in keys if k not in points]
            if missing:
                checks.append(dict(slot=i, missing=missing))
                continue
            x, y, right, bottom = move.rects[i]
            off_ink = []
            for key in keys:
                u, v = points[key]
                if not (0 <= u < right-x and 0 <= v < bottom-y and move.sheet.getpixel((x+u, y+v))[3]):
                    off_ink.append(key)
            distance = math.dist(points[keys[0]], origin if planted else points[keys[1]])
            error = abs(distance - expected)
            checks.append(dict(slot=i, distancePx=round(distance, 3), errorPx=round(error, 3),
                               offInk=off_ink, outsideTolerance=error > tolerance))
        result.append(dict(points=keys, samples=checks, missing=[r['slot'] for r in checks if 'missing' in r],
                           flagged=[r['slot'] for r in checks if r.get('offInk') or r.get('outsideTolerance')]))
    return result


class _Move:
    def __init__(self, root, pack, name, spec, hz):
        from PIL import Image
        from art_compare import _input

        if not isinstance(spec, dict):
            raise ValueError(f'Invalid move {name}')
        matches = [m for m in pack if m['action'] == spec.get('action', name) and
                   ('direction' not in spec or m.get('direction') == spec['direction'])]
        if len(matches) != 1:
            raise ValueError(f'Expected one selected action for {name}; specify action and direction')
        move, = matches
        self.hz = hz
        self.frames = move['frames']
        self.loop = move['loop']
        self.starts = []
        self.name = name
        self.rects = []
        self.points = []
        self.ticks = []
        self.events = []
        self.path = _input(root, move['sheet'])
        self.credit = {k: move[k] for k in ('credit', 'license', 'plugin', 'plugin_license') if k in move}
        with Image.open(self.path, formats=['PNG']) as file:
            if file.n_frames != 1 or file.mode != 'RGBA':
                raise ValueError(f'Expected one RGBA sheet for {name}')
            file.load()
            self.sheet = file
        elapsed = 0
        patches = spec.get('points', {})
        if not isinstance(patches, dict) or patches.keys() - {str(i) for i in range(len(self.frames))}:
            raise ValueError(f'{name}: point overrides must use existing playback slots')
        anchors = move.get('anchors') or {}
        self.pivot = _xy(spec.get('pivot', anchors.get('pivot', [0, 0])), 'pivot')
        self.has_pivot = 'pivot' in spec or 'pivot' in anchors
        for i, frame in enumerate(self.frames):
            duration = frame['durationMs']
            if type(duration) is not int or duration <= 0 or frame['startMs'] != elapsed:
                raise ValueError(f'Inconsistent clock at {name} #{i}')
            self.starts.append(elapsed)
            self.ticks.append((elapsed * hz + 999) // 1000)
            elapsed += duration
            x, y, w, h = frame['rect']
            if not (0 <= x < x+w <= self.sheet.width and 0 <= y < y+h <= self.sheet.height):
                raise ValueError(f'{name} #{i} is outside the sheet')
            self.rects.append((x, y, x+w, y+h))
            if i and self.size != (w, h):
                raise ValueError(f'Expected untrimmed set cells in {name}')
            self.size = w, h
            overlay = patches.get(str(i), {})
            if not isinstance(overlay, dict):
                raise ValueError(f'{name} #{i} needs a point map')
            points = {**frame.get('points', {}), **overlay}
            self.points.append({k: _xy(v, k) for k, v in points.items() if v is not None})
        if not self.frames or elapsed != move['durationMs']:
            raise ValueError(f'Invalid length of {name}')
        self.duration = elapsed
        self.ticks.append((elapsed * hz + 999) // 1000)
        self.skipped = [i for i, (a, b) in enumerate(zip(self.ticks, self.ticks[1:])) if a == b]
        expected = spec.get('eventTicks', {})
        if not isinstance(expected, dict) or any(type(t) is not int or t < 0 for t in expected.values()):
            raise ValueError('eventTicks maps event names to nonnegative game ticks')
        for event in move.get('events', []):
            key, i = event['name'], event['index']
            _slots([i], len(self.frames), 'event')
            if event['timeMs'] != self.starts[i]:
                raise ValueError(f'{name}: {key} does not match its frame')
            tick = self.ticks[i]
            visible = i not in self.skipped
            target = expected.get(key)
            self.events.append(dict(name=key, slot=i, timeMs=self.starts[i], firstTick=tick if visible else None,
                                    lateMs=round(tick*1000/hz-self.starts[i], 3) if visible else None,
                                    ruleTick=target, deltaTicks=tick-target if visible and target is not None else None))
        self.missing = sorted(expected.keys() - {e['name'] for e in self.events})
        self.geometry = _geometry(self, spec.get('geometry', []))

    def sample(self, time):
        # In units of 1/hz milliseconds: no accumulation or rounded frame-rate drift.
        length = self.duration * self.hz
        if self.loop:
            time %= length
        if not 0 <= time < length:
            return None
        return bisect_right(self.starts, time // self.hz) - 1

    def span(self, *, switch=None, entry=None):
        steps = max(1, round(self.hz / 3))
        if switch is not None:
            times = (t*1000 for t in range(switch-steps, switch))
        else:
            times = (self.starts[entry]*self.hz + t*1000 for t in range(steps))
        return [slot for t in times if (slot := self.sample(t)) is not None]

    def summary(self):
        return dict(events=self.events, unmeasuredEvents=self.missing, skipped=self.skipped, geometry=self.geometry,
                    pivot=self.pivot if self.has_pivot else None, durationMs=self.duration, ticks=self.ticks[-1])


def _exits(edge, move):
    # On switch tick t the destination takes over. The source was last visible at t-1.
    if ('exits' in edge) == ('windowTicks' in edge):
        raise ValueError('Specify exactly one of exits or windowTicks per edge')
    if 'windowTicks' in edge:
        first, end = _xy(edge['windowTicks'], 'windowTicks')
        if not 1 <= first < end <= move.ticks[-1]+1:
            raise ValueError(f'windowTicks must be a nonempty half-open range within [1,{move.ticks[-1]+1})')
        return [(i, min(b, end-1)) for i, (a, b) in enumerate(zip(move.ticks, move.ticks[1:]))
                if max(a+1, first) <= min(b, end-1)]
    values = edge['exits']
    slots = range(len(move.frames)) if values == '*' else _slots(values, len(move.frames), 'exits')
    if values != '*' and set(slots).intersection(move.skipped):
        raise ValueError(f'{move.name}: specified exit is never visible at {move.hz} Hz')
    return [(i, move.ticks[i+1]) for i in slots if move.ticks[i] != move.ticks[i+1]]


def _preview(path, a, b, pair, render):
    from art_cut_io import save_apng
    from art_cut_review import _panel, _scaled
    from PIL import Image

    i, j = pair['exit'], pair['entry']
    old, new = render(False, i), render(True, j)
    onion = Image.blend(old.convert('RGBa'), new.convert('RGBa'), 0.5).convert('RGBA')
    items = [(title, _scaled(pic, 320)) for title, pic in ((f'Out #{i}', old), ('Overlay', onion), (f'In #{j}', new))]
    _panel(items, 3, items[0][1].size).save(path.with_suffix('.png'))
    # Preserve the sampled holds, show roughly a third of a second on each side.
    samples = [(True, slot) for slot in a.span(switch=pair['switchTick'])]
    samples.extend((False, slot) for slot in b.span(entry=j))
    frames, elapsed = [], 0
    with TemporaryDirectory(dir=path.parent) as tmp:
        for n, ((before, slot), group) in enumerate(groupby(samples)):
            file = Path(tmp) / f'{n}.png'
            render(not before, slot).save(file, compress_level=1)
            until = elapsed + sum(1 for _ in group)
            frames.append(dict(rgba=str(file.relative_to(path.parent)),
                               durationMs=round(until*1000/a.hz)-round(elapsed*1000/a.hz)))
            elapsed = until
        save_apng(path.with_suffix('.apng'), frames, True)


def _edge(out, index, edge, moves, keys):
    from PIL import Image, ImageChops, ImageStat

    a, b = moves[edge['from']], moves[edge['to']]
    if a.size != b.size and not (a.has_pivot and b.has_pivot):
        raise ValueError('Give both moves a pivot when their canvases differ')
    if a.has_pivot != b.has_pivot:
        raise ValueError('Use either two explicit pivots or the same cell origin')
    dx, dy = _xy(edge.get('offset', [0, 0]), 'offset')
    dx += a.pivot[0] - b.pivot[0]
    dy += a.pivot[1] - b.pivot[1]
    aw, ah = a.size
    bw, bh = b.size
    width, height = max(aw, dx+bw)-min(dx, 0), max(ah, dy+bh)-min(dy, 0)
    if width > 2*(aw+bw) or height > 2*(ah+bh):
        raise ValueError('Separation too large for a local transition; check offset and pivot units')

    def render(incoming, slot):
        move = b if incoming else a
        image = move.sheet.crop(move.rects[slot])
        if image.size == (width, height):
            return image
        canvas = Image.new('RGBA', (width, height))
        pos = (max(dx, 0), max(dy, 0)) if incoming else (max(-dx, 0), max(-dy, 0))
        canvas.paste(image, pos)
        return canvas

    @lru_cache(maxsize=64)
    def thumb(incoming, slot):
        image = render(incoming, slot).convert('RGBa')
        image.thumbnail((128, 128), Image.Resampling.BOX)
        return image

    exits = _exits(edge, a)
    entries = _slots(edge.get('entries', [0]), len(b.frames), 'entries')
    pairs = []
    for i, tick in exits:
        for j in entries:
            jumps = {}
            for key in keys:
                start, end = a.points[i].get(key), b.points[j].get(key)
                jumps[key] = None if start is None or end is None else round(
                    math.hypot(end[0]+dx-start[0], end[1]+dy-start[1]), 3)
            diff = ImageChops.difference(thumb(False, i), thumb(True, j))
            pairs.append(dict(exit=i, entry=j, switchTick=tick, jumpPx=jumps,
                              sourceFrames=[a.frames[i].get('source_frame'), b.frames[j].get('source_frame')],
                              imageDelta=round(sum(ImageStat.Stat(diff).mean)/4, 3)))
    thumb.cache_clear()
    worst = {}
    for key in keys:
        measured = [p for p in pairs if p['jumpPx'][key] is not None]
        worst[key] = max(measured, key=lambda p: p['jumpPx'][key], default=None)
    peak = max(pairs, key=lambda p: (max((v for v in p['jumpPx'].values() if v is not None), default=-1), p['imageDelta']))
    stem = f'edge-{index:02}'
    _preview(out / stem, a, b, peak, render)
    tick = peak['switchTick']
    return dict(name=edge.get('name', f'{a.name} -> {b.name}'), pairs=pairs, worst=worst,
                before=a.name, after=b.name, translation=[dx, dy], size=[width, height],
                maxImageDelta=max(pairs, key=lambda p: p['imageDelta']), previewPair=peak,
                outgoingEventsNotShown=[e['name'] for e in a.events if e['firstTick'] is None or e['firstTick'] >= tick],
                preview=stem+'.apng', overlay=stem+'.png')


def _run(args):
    from art_cut_io import new_target, _write

    new_target(args.out)
    path = (args.pack / 'moves.json' if args.pack.is_dir() else args.pack).resolve()
    pack = json.loads(path.read_text(encoding='utf-8-sig'))
    plan = json.loads(args.plan.read_text(encoding='utf-8-sig'))
    if not isinstance(plan, dict) or not isinstance(pack, dict) or not isinstance(pack.get('moves'), list):
        raise ValueError('Expected a set export and a transition plan')
    if 'revision' in plan and plan['revision'] != pack['revision']:
        raise ValueError('Stale transition plan: selected package changed')
    hz = plan.get('tickHz')
    keys = plan.get('points', ['foot', 'heel', 'toe', 'grip', 'tip'])
    if type(hz) is not int or not 1 <= hz <= 1000:
        raise ValueError('Specify integer tickHz in 1..1000')
    if not isinstance(keys, list) or not keys or not all(isinstance(k, str) and k for k in keys):
        raise ValueError('Specify point names to compare')
    if not isinstance(plan.get('moves'), dict) or not isinstance(plan.get('edges'), list) or not plan['edges']:
        raise ValueError('Provide a moves map and nonempty edges list')
    moves = {k: _Move(path.parent, pack['moves'], k, v, hz) for k, v in plan['moves'].items()}
    args.out.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=args.out.parent) as tmp:
        out = Path(tmp) / 'review'
        out.mkdir()
        results = []
        for i, edge in enumerate(plan['edges']):
            if not isinstance(edge, dict) or edge.get('from') not in moves or edge.get('to') not in moves:
                raise ValueError(f'Edge #{i} needs named moves from and to')
            results.append(_edge(out, i, edge, moves, keys))
        summaries = {k: m.summary() for k, m in moves.items()}
        from art_transition_review import page
        report = dict(revision=pack['revision'], tickHz=hz, moves=summaries, edges=results)
        _write(out / 'report.json', report)
        page(out, moves, report)
        _write(out / 'plan.json', dict(plan, revision=pack['revision']))
        out.rename(args.out)
    return dict(out=str(args.out), moves=summaries, edges=[dict(name=r['name'], pairs=len(r['pairs']),
                preview=r['preview'], peak=r['previewPair']) for r in results])
