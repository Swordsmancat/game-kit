"""Offline part-level OKLab drift review and opt-in, motion-gated stabilization."""
from __future__ import annotations

import argparse
from functools import lru_cache
import json
import math
from pathlib import Path


def register(commands) -> None:
    p = commands.add_parser('chroma', help='Review color drift inside marked sprite parts; no repaint by default.')
    p.add_argument('source', type=Path, help='Frame directory, APNG or motion atlas')
    p.add_argument('--parts', type=Path, required=True, help='JSON with named parts, masks or X,Y,W,H boxes and exclusions')
    p.add_argument('--out', type=Path, required=True, help='New directory')
    p.add_argument('--fps', type=float, help='Rate for untimed frames (default atlas fps or 24)')
    p.add_argument('--jump', type=float, default=0.025, help='Report adjacent mean a,b changes at least this large (default 0.025)')
    p.add_argument('--palette', type=Path, help='Check against actor visual bible JSON or master PNG; snap stable pixels on apply')
    p.add_argument('--apply', action='store_true', help='Export a new sequence, changing stable selected pixels only')
    p.set_defaults(art_handler=_run)


def _slots(table, count, kind):
    if not isinstance(table, dict):
        raise ValueError(f'{kind} must be keyed by zero-based playback index')
    for key, value in table.items():
        if not key.isdecimal() or int(key) >= count or str(int(key)) != key:
            raise ValueError(f'Invalid {kind} index {key!r} for {count} frames')
        if kind == 'exclude' and not (isinstance(value, str) and value.strip()):
            raise ValueError(f'Give a reason to exclude frame {key}')


def _plan(path, count):
    plan = json.loads(path.read_text(encoding='utf-8-sig'))
    if not isinstance(plan, dict) or set(plan) - {'parts', 'master', 'exclude'}:
        raise ValueError('Expected a parts object and optional master and exclude')
    parts = plan.get('parts')
    if not isinstance(parts, dict) or not parts:
        raise ValueError('Expected non-empty named parts')
    _slots(plan.get('exclude', {}), count, 'exclude')
    for name, part in parts.items():
        if not name.strip() or not isinstance(part, dict) or set(part) - {'box', 'mask', 'frames', 'reference', 'exclude'}:
            raise ValueError(f'Invalid part {name!r}; use box, mask, frames, reference or exclude')
        if not ({'box', 'mask', 'frames'} & part.keys()):
            raise ValueError(f'{name} needs a box, mask or frames')
        _slots(part.get('frames', {}), count, 'frames')
        _slots(part.get('exclude', {}), count, 'exclude')
        if 'reference' in part and 'master' not in plan:
            raise ValueError('Part reference needs a master image')
    if 'master' in plan and not (isinstance(plan['master'], str) and plan['master'].strip()
                                 and any('reference' in part for part in parts.values())):
        raise ValueError('Use a master image path with at least one part reference')
    return plan


def _regions(image, i, plan, root):
    from art_chroma_pixels import sample
    import numpy as np

    key = str(i)
    occupied = np.zeros(image.width * image.height, dtype=bool) if len(plan['parts']) > 1 else None
    for name, part in plan['parts'].items():
        reason = plan.get('exclude', {}).get(key) or part.get('exclude', {}).get(key)
        default = {k: part[k] for k in ('box', 'mask') if k in part}
        selection = part.get('frames', {}).get(key, default or None)
        if selection is None or (reason and (occupied is None or key in plan.get('exclude', {}))):
            yield name, (None, reason)
            continue
        # An individually protected part still reserves its pixels against other selections.
        region = sample(image, selection, root)
        if region is not None and occupied is not None:
            if occupied[region.indices].any():
                raise ValueError(f'Overlapping visible parts at frame {i}: {name}. Narrow the masks.')
            occupied[region.indices] = True
        yield name, (None, reason) if reason else (region, None)


def _metrics(rows, field, jump, loop, reference):
    import numpy as np

    samples = [r[field][1:] for r in rows if field in r]
    pairs = []
    for i in range(0 if loop and len(rows) > 1 else 1, len(rows)):
        if field in rows[i - 1] and field in rows[i]:
            pairs.append((i, math.dist(rows[i - 1][field][1:], rows[i][field][1:])))
    result = dict(measured=len(samples), pairs=len(pairs),
                  dispersion=round(float(np.sqrt(np.var(samples, axis=0).sum())), 6) if len(samples) > 1 else None,
                  maxJump=round(max(d for _, d in pairs), 6) if pairs else None,
                  jumps=[dict(index=i, delta=round(d, 6)) for i, d in pairs if d >= jump])
    if reference is not None:
        result['meanReferenceError'] = (round(sum(math.dist(ab, reference[1:]) for ab in samples) / len(samples), 6)
                                        if samples else None)
    return result


def _neighbors(i, count, loop):
    # Repeat the first/last triplet at open ends rather than copying a single bad neighbor.
    if loop and count > 2:
        return [(i - 1) % count, (i + 1) % count]
    start = max(0, min(i - 1, count - 3))
    return [j for j in range(start, min(count, start + 3)) if j != i]


def _run(args: argparse.Namespace) -> dict:
    from art_cut_io import load, new_target, _write
    from art_chroma_pixels import GATES, Palette, Preview, sample, process
    from art_grid import _load
    from PIL import Image
    import numpy as np

    out = args.out
    new_target(out)
    if not math.isfinite(args.jump) or args.jump <= 0:
        raise ValueError('--jump must be finite and positive')
    images, source, bases = load(args.source, args.fps, None)
    count, loop = len(images), source['loop']
    plan = _plan(args.parts, count)
    root = args.parts.parent
    palette = Palette(args.palette) if args.palette else None
    parts = {}
    master = _load(root / plan['master']) if 'master' in plan else None
    for n, (name, part) in enumerate(plan['parts'].items()):
        ref = None
        if 'reference' in part:
            crop = sample(master, part['reference'], root)
            if crop is None:
                raise ValueError(f'Empty master reference for {name}')
            ref = crop.mean
        parts[name] = dict(reference=ref, preview=f'part-{n:02}.png', frames=[])
    previews = {name: Preview(count, args.apply) for name in parts}
    result = images.copy() if args.apply else None

    @lru_cache(maxsize=3)
    def regions(i):
        return dict(_regions(images[i], i, plan, root))

    changed = 0
    for i, image in enumerate(images):
        current = regions(i)
        adjacent = [regions(j) for j in _neighbors(i, count, loop)]
        pixels = None
        for name, (region, reason) in current.items():
            info = parts[name]
            row = dict(index=i, source_frame=source['frames'][i]['source_frame'], changed=0, stable=0)
            info['frames'].append(row)
            if region is None:
                row['status'] = 'excluded' if reason else 'missing'
                if reason:
                    row['reason'] = reason
                previews[name].add(row)
                continue
            neighbors = [frame[name][0] for frame in adjacent]
            stable, edits, rgb = process(region, neighbors, row, info['reference'], palette, args.apply)
            if row['changed']:
                if pixels is None:
                    pixels = np.array(image)
                pixels.reshape(-1, 4)[region.indices[edits], :3] = rgb
                changed += row['changed']
            previews[name].add(row, image, region, stable, edits, pixels)
        if pixels is not None:
            bases.setdefault(i, image)
            result[i] = Image.fromarray(pixels)

    for info in parts.values():
        for field in ('before', 'after'):
            info[field] = _metrics(info['frames'], field, args.jump, loop, info['reference'])
    summary = dict(out=str(out), frames=count, changed=changed, applied=args.apply, report=str(out / 'chroma.json'))
    if args.apply:
        from art_sequence import export
        summary.update(export(out, result, source, bases, operation='chroma'))
    else:
        out.mkdir(parents=True)
    for name, preview in previews.items():
        preview.board.save(out / parts[name]['preview'])
    _write(out / 'chroma.json', dict(format='art-chroma/v1', source=source['name'], loop=loop, applied=args.apply,
                                     changed=changed, jump=args.jump, gates=GATES, plan=plan, parts=parts,
                                     palette=args.palette.name if args.palette else None))
    return summary
