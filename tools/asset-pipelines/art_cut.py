"""Offline motion editing. Input indices and playback slots are both zero based."""
from __future__ import annotations

import argparse
from itertools import accumulate
from pathlib import Path
import re
from statistics import median


def register(commands) -> None:
    p = commands.add_parser('cut', help='Select, time and review an offline sprite animation.')
    p.set_defaults(art_handler=_cut)
    p.add_argument('input', type=Path, help='atlas.json, frame directory, PNG/APNG, GIF or WebP')
    p.add_argument('--out', type=Path, required=True, help='New output directory')
    p.add_argument('--action', help='Aseprite tag, defaults to source action or filename')
    p.add_argument('--direction', choices=('left', 'right'), help='Facing direction for side-view gait')
    p.add_argument('--reference', type=Path, help='Record the reference artwork digest')
    p.add_argument('--fps', type=float, help='Rate for untimed frames (default atlas fps or 24)')
    p.add_argument('--loop', action=argparse.BooleanOptionalAction, default=None)
    g = p.add_mutually_exclusive_group()
    g.add_argument('--select', help='Zero-based input positions, inclusive ranges and repeats: 0,4-8,8')
    g.add_argument('--gait', action='store_true', help='Select one supported two-step cycle or keep all frames')
    p.add_argument('--mark', action='append', default=[], metavar='NAME@SLOT', help='Zero-based output event, repeatable')
    p.add_argument('--hold', action='append', default=[], metavar='SLOT@MS', help='Lock a frame duration, repeatable')
    p.add_argument('--contact', metavar='SLOT@MS', help='Align the onset of a selected frame to an exact time')
    p.add_argument('--duration-ms', type=int, help='Total playback time including locked holds')

    p = commands.add_parser('repair', help='Inspect a cut region or apply its reviewed patch to a new directory.')
    p.set_defaults(art_handler=_repair)
    p.add_argument('input', type=Path, help='Cut directory or its atlas.json')
    p.add_argument('--out', type=Path, required=True, help='New review or repaired cut directory')
    g = p.add_mutually_exclusive_group(required=True)
    g.add_argument('--frame', type=int, help='Zero-based playback slot to inspect')
    g.add_argument('--selection', type=Path, help='Review selection.json to apply')
    p.add_argument('--roi', metavar='X,Y,W,H', help='Pixel rectangle for --frame')
    p.add_argument('--patch', type=Path, help='Single ROI-sized PNG replacing the region, including alpha')
    p.add_argument('--overlay', action='store_true', help='Alpha-composite the patch instead of replacing the ROI')


def _indices(spec: str | None, count: int) -> list[int]:
    if spec is None:
        return list(range(count))
    result = []
    for token in spec.split(','):
        if not re.fullmatch(r'\d+(-\d+)?', token):
            raise ValueError('Expected --select 0,4-8,8 (zero-based inclusive ranges)')
        first, _, last = token.partition('-')
        start, stop = int(first), int(last or first)
        if not 0 <= start <= stop < count:
            raise ValueError(f'Invalid input range {token} for {count} frames')
        result.extend(range(start, stop + 1))
    return result


def _split(value: str, count: int) -> tuple[int, int]:
    if not re.fullmatch(r'\d+@\d+', value):
        raise ValueError(f'Expected SLOT@MS, got {value!r}')
    slot, ms = map(int, value.split('@'))
    if slot >= count:
        raise ValueError(f'Playback slot {slot} outside 0..{count - 1}')
    return slot, ms


def _stretch(durations: list[int], locked: set[int], start: int, end: int, target: int) -> None:
    """Round cumulative time within each segment so the last boundary lands exactly."""
    if sum(durations[start:end]) == target:
        return
    slots = [i for i in range(start, end) if i not in locked]
    free = target - sum(durations[i] for i in range(start, end) if i in locked)
    if free < len(slots) or (not slots and free):
        raise ValueError('Cannot meet contact or total time while preserving holds and positive durations')
    # Reserve one millisecond per frame before distributing the balance.
    weight = sum(durations[i] for i in slots)
    elapsed = previous = 0
    for i in slots:
        elapsed += durations[i]
        boundary = round(elapsed * (free - len(slots)) / weight)
        durations[i] = 1 + boundary - previous
        previous = boundary


def _timeline(args, source: dict, order: list[int]) -> tuple[list[dict], list[dict]]:
    count = len(order)
    rows = [source['frames'][i] for i in order]
    if source.get('timing') == 'fps':
        # Sparse selections must not accumulate rounding errors from unrelated positions.
        fps = source['fps']
        durations = [round((i + 1) * 1000 / fps) - round(i * 1000 / fps) for i in range(count)]
    else:
        durations = [row['durationMs'] for row in rows]
    typical = median(durations)
    locked = {i for i, ms in enumerate(durations) if ms >= typical * 1.5 or rows[i].get('hold')}
    for i in range(1, count):
        if rows[i]['sha256'] == rows[i - 1]['sha256']:
            locked.update((i - 1, i))
    holds = set()
    for spec in args.hold:
        i, ms = _split(spec, count)
        if i in holds or not 1 <= ms <= 65535:
            raise ValueError('A slot can have one hold of 1..65535 ms')
        holds.add(i)
        durations[i] = ms
    locked.update(holds)
    total = sum(durations) if args.duration_ms is None else args.duration_ms
    marks = []
    for spec in args.mark:
        name, _, slot = spec.partition('@')
        if not name.strip() or name == 'contact' or not slot.isdecimal() or int(slot) >= count:
            raise ValueError(f'Expected NAME@SLOT within the selected clip. Use --contact for contact: {spec}')
        marks.append((name, int(slot)))
    if args.contact is not None:
        slot, ms = _split(args.contact, count)
        _stretch(durations, locked, 0, slot, ms)
        _stretch(durations, locked, slot, count, total - ms)
        marks.append(('contact', slot))
    elif args.duration_ms is not None:
        _stretch(durations, locked, 0, count, total)
    if any(ms > 65535 for ms in durations):
        raise ValueError('A frame cannot exceed 65535 ms')
    starts = list(accumulate(durations, initial=0))
    # Keep authored geometry (grip, pivot, endpoint, slices, etc.) on its pose.
    derived = {'index', 'inputIndex', 'file', 'imageIndex', 'raw', 'rgba', 'baseRgba', 'baseSha256',
               'rect', 'sha256', 'startMs', 'durationMs', 'hold'}
    frames = []
    for i, pos in enumerate(order):
        row = {k: v for k, v in rows[i].items() if k not in derived}
        row.update(index=i, inputIndex=pos, startMs=starts[i], durationMs=durations[i], hold=i in locked)
        frames.append(row)
    events = [dict(name=name, index=i, source_frame=rows[i]['source_frame'], timeMs=starts[i])
              for name, i in sorted(marks, key=lambda pair: pair[1])]
    return frames, events


def _cut(args: argparse.Namespace) -> dict:
    from art_cut_io import load, publish, new_target
    from art_cut_review import gait_cycle

    new_target(args.out)
    images, source, bases = load(args.input, args.fps, args.reference)
    direction = args.direction or source.get('direction')
    gait = gait_cycle(images, source['frames'], direction) if args.gait else None
    chosen = gait and gait['cycle']
    order = list(range(*chosen)) if chosen else _indices(args.select, len(images))
    frames, events = _timeline(args, source, order)
    replaced = {event['name'] for event in events}
    for event in source.get('events', []):
        if event['name'] in replaced:
            continue
        for i, row in enumerate(frames):
            # A repeated pose holds its onset. Re-entering it later is a new event.
            if order[i] == event['index'] and (not i or order[i - 1] != order[i]):
                events.append(dict(event, index=i, source_frame=row['source_frame'], timeMs=row['startMs']))
    events.sort(key=lambda event: event['timeMs'])
    if chosen:
        gait['sourceDurationMs'] = gait['durationMs']
        gait['durationMs'] = sum(row['durationMs'] for row in frames)
    elif not args.gait and args.select is None and args.direction is None and not (
            args.hold or args.contact or args.duration_ms is not None):
        gait = source.get('gait')
    meta = {k: source[k] for k in ('fps', 'credit', 'license', 'plugin', 'plugin_license', 'anchors', 'reference',
                                    'operations') if k in source}
    meta.update(action=args.action or source['action'], direction=direction or (gait and gait['direction']),
                loop=(bool(chosen) or source['loop']) if args.loop is None else args.loop,
                events=events, gait=gait)
    return publish(args.out, source, meta, frames, [images[i] for i in order],
                   {i: bases[pos] for i, pos in enumerate(order) if pos in bases})


def _repair(args: argparse.Namespace) -> dict:
    from art_cut_io import new_target, repair

    new_target(args.out)
    if args.frame is not None:
        if not args.roi or args.patch or args.overlay:
            raise ValueError('Use --frame with --roi X,Y,W,H for a review')
    elif args.roi or not args.patch:
        raise ValueError('Use --selection with --patch for a repair')
    return repair(args)
