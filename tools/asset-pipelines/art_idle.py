"""A planted idle from one transparent pixel master, with optional follow-through."""
from __future__ import annotations

import json
from pathlib import Path
from tempfile import TemporaryDirectory


def register(commands):
    parser = commands.add_parser('idle', help='breathe on a transparent native sprite, keeping the feet planted')
    parser.add_argument('sprite', type=Path, help='single transparent PNG at game resolution')
    parser.add_argument('--frames', type=int, default=8, help='drawings per looping breath (default 8)')
    parser.add_argument('--plan', type=Path, help='JSON with fps, direction, lift, lockY and parts. Each part needs '
                        'name, box [x,y,w,h], root [x,y], optional delay in frames, and either weight (0..1) '
                        'and optional per-frame travel [[dx,dy],...] for rigid gear, or tip [x,y] and '
                        'swing [dx,dy] for a flexible end. Add a curve of '
                        'one signed amplitude per frame, phase in frames, or palette swaps in accents')
    parser.add_argument('--out', required=True, type=Path, help='new output directory')
    parser.set_defaults(art_handler=_idle)


def _number(value, low, high):
    return type(value) in (int, float) and low <= value <= high


def _plan(data, count, image):
    from art_cut_io import _validate_roi

    if not isinstance(data, dict) or data.keys() - {'fps', 'direction', 'lockY', 'lift', 'parts', 'accents'}:
        raise ValueError('Idle plan accepts fps, direction, lockY, lift, parts and accents')
    bounds = image.getbbox()
    if not bounds or image.getchannel('A').getextrema()[0] != 0:
        raise ValueError('Expected a visible sprite on a transparent background')
    _, top, _, bottom = bounds
    height = bottom - top
    plan = dict(fps=8, lockY=bottom - max(1, round(height * 0.12)), lift=max(1, round(height / 48)),
                parts=[]) | data
    if not _number(plan['fps'], 1, 1000) or ('direction' in plan and plan['direction'] not in ('left', 'right')):
        raise ValueError('Expected fps in [1,1000] and optional direction left or right')
    lock = plan['lockY']
    if type(lock) is not int or not top + 3 <= lock < bottom:
        raise ValueError('lockY must pin at least one visible row and leave at least three free above')
    if not _number(plan['lift'], 1, (lock - top) / 3):
        raise ValueError('lift must be at least one pixel and at most a third of the moving height')
    if not isinstance(plan['parts'], list):
        raise ValueError('Expected an array of idle parts')
    names = set()
    gear = []
    for part in plan['parts']:
        name = part.get('name') if isinstance(part, dict) else None
        if not isinstance(name, str) or not name.strip() or name in names or name.endswith('.tip'):
            raise ValueError('Idle parts need unique nonempty names without the reserved .tip suffix')
        names.add(name)
        x0, y0, x1, y1 = _validate_roi(part.get('box'), image.size)
        if y1 > lock:
            raise ValueError(f'{name} box overlaps the locked foot rows')
        if not _number(part.setdefault('delay', 0), 0, count) or part['delay'] == count:
            raise ValueError(f'{name} delay must be in frames within one cycle')
        keys = part.keys() - {'name', 'box', 'root', 'delay'}
        if keys in ({'weight'}, {'weight', 'travel'}):
            if not _number(part['weight'], 0, 1):
                raise ValueError(f'{name} weight must be in [0,1]')
            if 'travel' in part:
                track = part['travel']
                if (not isinstance(track, list) or len(track) != count or
                        not all(isinstance(pt, list) and len(pt) == 2 and
                                all(type(v) is int and abs(v) < limit for v, limit in zip(pt, image.size))
                                for pt in track)):
                    raise ValueError(f'{name} travel needs {count} integer [dx,dy] pairs within the canvas')
            motion = part['weight'], part['delay'], part.get('travel')
            for a, b, c, d, other in gear:
                if motion != other and a < x1 and x0 < c and b < y1 and y0 < d:
                    raise ValueError('Overlapping gear boxes must share weight, delay and travel')
            gear.append((x0, y0, x1, y1, motion))
        elif {'tip', 'swing'} <= keys <= {'tip', 'swing', 'phase', 'curve'}:
            if not _number(part.get('phase', 0), -count, count):
                raise ValueError(f'{name} phase must be in frames within one cycle')
            if 'curve' in part:
                curve = part['curve']
                if (not isinstance(curve, list) or len(curve) != count
                        or not all(_number(v, -1, 1) for v in curve) or min(curve) == max(curve)):
                    raise ValueError(f'{name} curve needs {count} varying amplitudes in [-1,1]')
            swing = part['swing']
            if (not isinstance(swing, list) or len(swing) != 2 or not any(swing) or
                    not all(_number(v, -limit, limit) for v, limit in zip(swing, image.size))):
                raise ValueError(f'{name} swing needs a nonzero pixel vector [dx,dy]')
            if part['tip'] == part.get('root'):
                raise ValueError(f'{name} needs different root and tip points')
        else:
            raise ValueError(f'{name} needs either weight for gear or tip and swing for a loose end')
        for key in ('root', 'tip') if 'tip' in part else ('root',):
            pt = part.get(key)
            if (not isinstance(pt, list) or len(pt) != 2 or any(type(v) is not int for v in pt)
                    or not (x0 <= pt[0] < x1 and y0 <= pt[1] < y1) or not image.getpixel(tuple(pt))[3]):
                raise ValueError(f'{name} {key} must be a visible [x,y] pixel inside its box')
    return plan


def _idle(args):
    from PIL import Image
    from art_cut_io import _png, _write, new_target
    from art_idle_motion import animate
    from art_sequence import export

    new_target(args.out)
    if not 3 <= args.frames <= 256:
        raise ValueError('Expected 3..256 frames per breath')
    image = _png(args.sprite)
    w, h = image.size
    if w * h * args.frames > 24_000_000:
        raise ValueError('Use a smaller native sprite or fewer frames')
    data = json.loads(args.plan.read_text(encoding='utf-8-sig')) if args.plan else {}
    plan = _plan(data, args.frames, image)
    from art_grid import _sha
    reference = dict(name=args.sprite.name, sha256=_sha(args.sprite), master=True)
    images, rows, checks = animate(image, plan, args.frames)
    source = dict(action='idle', loop=True, fps=plan['fps'], width=w, height=h, reference=reference,
                  direction=plan.get('direction'), frames=rows, idle=plan)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=args.out.parent) as tmp:
        out = Path(tmp) / 'idle'
        result = export(out, images, source, {}, operation='idle')
        strip = Image.new('RGBA', (w * args.frames, h))
        for i, frame in enumerate(images):
            strip.paste(frame, (i * w, 0))
        strip.save(out / 'idle.png')
        _write(out / 'plan.json', plan)
        _write(out / 'motion.json', dict(revision=result['revision'], reference=reference, **checks))
        out.rename(args.out)
    return dict(result, out=str(args.out), strip='idle.png', result='result.apng', atlas='atlas.json',
                motion='motion.json', lockY=plan['lockY'], distinctFrames=checks['distinctFrames'])
