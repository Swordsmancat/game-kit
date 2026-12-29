"""Offline painted key poses, arc guides and masked hand retakes for gk:art."""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
import re
from tempfile import TemporaryDirectory


def register(commands):
    p = commands.add_parser('pose', help='prepare key poses and inbetweens, or collect painted RGBA poses')
    source = p.add_mutually_exclusive_group(required=True)
    source.add_argument('--example', choices=['knight'], help='draw the original two-handed strike and save its plan')
    source.add_argument('--plan', type=Path, help='pose plan.json. Image paths are relative to the plan')
    p.add_argument('--returns', type=Path, help='directory of frame or enlarged hand PNGs named in prompts.json')
    p.add_argument('--out', required=True, type=Path, help='new output directory')
    p.set_defaults(art_handler=_pose)


def _validate_points(points, size, *, partial=False):
    if not isinstance(points, dict) or (not partial and not {'grip', 'tip'} <= points.keys()):
        raise ValueError('Each key needs points.grip and points.tip')
    for name, xy in points.items():
        if (not isinstance(xy, (list, tuple)) or len(xy) != 2 or
                any(type(v) is not int or not 0 <= v < limit for v, limit in zip(xy, size))):
            raise ValueError(f'{name} must be [x, y] in the native cell {size}, got {xy}')
    if not partial and tuple(points['grip']) == tuple(points['tip']):
        raise ValueError('The blade tip cannot coincide with its grip')


def _breakdown(a, b, t, turns, overrides):
    """Interpolate a weapon in polar space so the blade does not fold into the hand."""
    if overrides.keys() - a.keys():
        raise ValueError('Breakdown point overrides must name existing joints')
    points = {k: [round(x+(y-x)*t) for x, y in zip(a[k], b[k])] for k in a if k != 'tip'}
    points.update(overrides)
    if 'tip' not in points:
        def polar(p):
            x, y = p['grip']
            u, v = p['tip']
            return math.atan2(v-y, u-x), math.hypot(u-x, v-y)
        start, length = polar(a)
        end, final = polar(b)
        angle = start + t * (math.remainder(end-start, math.tau) + turns*math.tau)
        radius = length + (final-length)*t
        x, y = points['grip']
        points['tip'] = [round(x + radius*math.cos(angle)), round(y + radius*math.sin(angle))]
    return points


def _timeline(plan):
    keys, size = plan.get('keys'), plan.get('size')
    if not isinstance(size, list) or len(size) != 2 or any(type(v) is not int or v < 1 for v in size):
        raise ValueError('Expected size [width,height] in native pixels')
    if not isinstance(plan.get('action'), str) or not plan['action'].strip() or type(plan.get('loop', False)) is not bool:
        raise ValueError('Expected an action name and optional boolean loop')
    if not isinstance(keys, list) or len(keys) < 2 or not all(isinstance(k, dict) for k in keys):
        raise ValueError('Provide at least two key poses')
    for k in keys:
        if 't' in k:
            raise ValueError('Only between drawings use t')
        _validate_points(k.get('points'), size)
        if k['points'].keys() != keys[0]['points'].keys():
            raise ValueError('Use the same named points at every key')
    rows = []
    for i, key in enumerate(keys):
        between = key.get('between', [])
        if not isinstance(between, list) or (between and i == len(keys)-1 and not plan.get('loop')):
            raise ValueError('between needs an array of drawings and a following key')
        turns = key.get('turns', 0)
        if type(turns) is not int:
            raise ValueError('turns must be a signed integer number of extra rotations')
        rows.append((key, key['points'], i))
        previous = 0
        for drawing in between:
            t = drawing.get('t') if isinstance(drawing, dict) else None
            if type(t) not in (int, float) or not previous < t < 1:
                raise ValueError('Each between drawing needs increasing t strictly between 0 and 1')
            previous = t
            overrides = drawing.get('points', {})
            _validate_points(overrides, size, partial=True)
            points = _breakdown(key['points'], keys[(i+1) % len(keys)]['points'], t, turns, overrides)
            _validate_points(points, size)
            rows.append((drawing, points, i))
    if 'reference' in plan and not isinstance(plan['reference'], str):
        raise ValueError('reference must be a relative PNG path')
    for drawing, _, _ in rows:
        if 'rgba' in drawing and not isinstance(drawing['rgba'], str):
            raise ValueError('rgba must be a relative PNG path')
        ms = drawing.get('durationMs')
        if type(ms) is not int or not 1 <= ms <= 65535:
            raise ValueError('Every pose needs durationMs in whole milliseconds from 1 to 65535')
        if 'event' in drawing and (not isinstance(drawing['event'], str) or not drawing['event'].strip()):
            raise ValueError('event must be a nonempty name')
    return rows


def _validate_guides(plan, rows):
    signals, hands = plan.get('signals', {}), plan.get('hands', {'grip': 5})
    if not isinstance(signals, dict) or not isinstance(hands, dict):
        raise ValueError('Expected signals and hands keyed by name')
    names = rows[0][1].keys()
    if 'weaponWidth' in plan:
        width = plan['weaponWidth']
        if type(width) is not int or not 1 <= width <= max(plan['size']):
            raise ValueError('weaponWidth must be a positive pixel width within the cell')
    bones = plan.get('bones', [])
    if not isinstance(bones, list) or any(not isinstance(path, list) or len(path) < 2 or
            any(not isinstance(k, str) or k not in names for k in path) for path in bones):
        raise ValueError('bones must be an array of paths through named points')
    colors = set()
    for name, signal in signals.items():
        if not isinstance(signal, dict) or any(not re.fullmatch('#[0-9a-fA-F]{6}', str(signal.get(k)))
                                               for k in ('color', 'restore')):
            raise ValueError(f'Signal {name} needs color and restore in #rrggbb')
        path, width = signal.get('path'), signal.get('width')
        if (not isinstance(path, list) or not path or any(not isinstance(k, str) or k not in names for k in path)
                or type(width) is not int or not 1 <= width <= max(plan['size'])):
            raise ValueError(f'Signal {name} needs path of named joints and a positive width')
        color = signal['color'].lower()
        if color in colors:
            raise ValueError('Signal colors must be distinct')
        colors.add(color)
    for name, radius in hands.items():
        if name not in names or type(radius) is not int or not 1 <= radius <= max(plan['size']):
            raise ValueError(f'Hand {name} needs a matching joint and a positive integer radius')
    return signals, hands


def _pose(args: argparse.Namespace) -> dict:
    if args.out.exists() or args.out.is_symlink():
        raise ValueError(f'Choose a new output directory: {args.out}')
    if args.example:
        if args.returns:
            raise ValueError('Collect returns against --plan <example>/plan.json')
        import art_pose_knight
        plan = art_pose_knight.recipe()
    else:
        plan = json.loads(args.plan.read_text(encoding='utf-8-sig'))
        if not isinstance(plan, dict):
            raise ValueError('Expected a JSON pose plan')
    rows = _timeline(plan)
    if args.example:
        # Retain only the two solved joints as overrides. Re-editing a key still
        # lets the other poses follow the newly drawn blade arc.
        for drawing, points, _ in rows:
            drawing['image'] = art_pose_knight.paint(points)
            if 't' in drawing:
                drawing['points'] = {k: points[k] for k in ('rear', 'farElbow')}
    signals, hands = _validate_guides(plan, rows)
    from art_pose_sheet import collect
    args.out.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=args.out.parent) as tmp:
        staging = Path(tmp) / 'pose'
        result = collect(args, plan, rows, signals, hands, staging)
        staging.rename(args.out)
    return result
