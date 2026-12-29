"""Review and slice a single source PNG without clipping a pose at the grid lines."""
from __future__ import annotations

import hashlib
import json
from pathlib import Path


def register(commands):
    p = commands.add_parser('sheet', help='Inspect a source sheet and extract aligned RGBA frames for cut.')
    p.set_defaults(art_handler=_run)
    p.add_argument('source', type=Path, help='One original PNG, row-major order')
    p.add_argument('--out', type=Path, required=True, help='New directory')
    p.add_argument('--cols', type=int, required=True)
    p.add_argument('--rows', type=int, required=True)
    for axis in ('x', 'y'):
        p.add_argument(f'--{axis}-edges', type=int, nargs='+', metavar='PX',
                       help='All grid boundaries including 0 and the image extent; default evenly spaced')
    p.add_argument('--key', help='Clear border-connected background near RRGGBB, e.g. FFFFFF; default use alpha')
    p.add_argument('--key-point', type=int, nargs=2, action='append', default=[], metavar=('X', 'Y'),
                   help='Also clear an enclosed keyed region, as in grid; repeatable')
    p.add_argument('--action', help='Action name in the timing file and atlas; default PNG stem')
    p.add_argument('--timing', type=Path, help='JSON frames with ms or durationMs, optionally under actions.<name>')
    p.add_argument('--align', action='store_true',
                   help='Reuse cell and per-frame paste minus sourceCrop from --timing, never its clipping bounds')
    p.add_argument('--fix', type=Path, help='Edited assignments.json: assign a component or its source rectangles')


def _edges(values, count, extent):
    if not 1 <= count <= extent:
        raise ValueError(f'Expected 1..{extent} cells on this axis')
    if values is None:
        return [round(i * extent / count) for i in range(count + 1)]
    if (len(values) != count + 1 or values[0] != 0 or values[-1] != extent
            or any(a >= b for a, b in zip(values, values[1:]))):
        raise ValueError(f'Expected {count + 1} increasing boundaries from 0 to {extent}')
    return values


def _read(path):
    data = json.loads(path.read_text(encoding='utf-8-sig'))
    if not isinstance(data, dict):
        raise ValueError(f'Expected a JSON object: {path}')
    return data


def _vector(values, length, name):
    if not isinstance(values, list) or len(values) != length or any(type(v) is not int for v in values):
        raise ValueError(f'Expected {length} integers in {name}')
    return values


def _rect(values, size):
    x, y, w, h = _vector(values, 4, 'source rectangle [x,y,width,height]')
    if min(x, y) < 0 or min(w, h) <= 0 or x + w > size[0] or y + h > size[1]:
        raise ValueError(f'Rectangle outside source: {values}')
    return values


def _region(box):
    x, y, w, h = box
    return slice(y, y + h), slice(x, x + w)


def _bounds(region):
    y, x = region
    return [x.start, y.start, x.stop - x.start, y.stop - y.start]


def _timing(args, cells, size, digest):
    action = args.action or args.source.stem
    meta = dict(action=action, frames=len(cells), loop=False, fps=24, sourceSha256=digest)
    rows = [dict(index=i, source_frame=i, cell=cell, translation=[-cell[0], -cell[1]])
            for i, cell in enumerate(cells)]
    canvas = [max(c[j] for c in cells) for j in (2, 3)]
    if not args.timing:
        if args.align:
            raise ValueError('--align requires --timing')
        return meta, rows, canvas

    data = _read(args.timing)
    actions = data.get('actions', {action: data})
    clip = actions.get(action) if isinstance(actions, dict) else None
    if not isinstance(clip, dict) or not isinstance(clip.get('frames'), list) or len(clip['frames']) != len(rows):
        raise ValueError(f'Expected {len(rows)} timing frames for {action}')
    if clip.get('sha256', digest) != digest:
        raise ValueError('Timing source SHA-256 does not match the input PNG')
    meta['loop'] = clip.get('loop', False)
    if type(meta['loop']) is not bool:
        raise ValueError('Expected boolean loop')
    if data.get('facing') in ('left', 'right'):
        meta['direction'] = data['facing']
    if args.align:
        canvas = _vector(data.get('cell'), 2, 'cell')
        if min(canvas) <= 0:
            raise ValueError('Expected a positive cell size')
        if 'pivot' in data:
            meta['pivot'] = _vector(data['pivot'], 2, 'pivot')
    elapsed = 0
    for i, (row, timing) in enumerate(zip(rows, clip['frames'])):
        ms = timing.get('ms', timing.get('durationMs')) if isinstance(timing, dict) else None
        if type(ms) is not int or not 1 <= ms <= 65535:
            raise ValueError(f'Expected 1..65535 ms at frame {i}')
        row.update(startMs=elapsed, durationMs=ms)
        elapsed += ms
        if args.align:
            x, y, w, h = _rect(timing.get('sourceCrop'), size)
            px, py = _vector(timing.get('paste'), 2, 'paste')
            if min(px, py) < 0 or px + w > canvas[0] or py + h > canvas[1]:
                raise ValueError(f'Historical paste outside cell at frame {i}')
            row.update(translation=[px - x, py - y], referenceCrop=timing['sourceCrop'])
    meta.update(durationMs=elapsed, fps=1000 * len(rows) / elapsed)
    return meta, rows, canvas


def _components(rgba, cells, key):
    """Vote with connected foreground pixels, never the component's rectangular footprint."""
    import numpy as np
    from scipy import ndimage

    labels, count = ndimage.label(rgba[..., 3], structure=np.ones((3, 3), bool))
    votes = [[] for _ in range(count + 1)]
    cores = [0] * (count + 1)
    primary = []
    for index, cell in enumerate(cells):
        tile = labels[_region(cell)]
        ids, areas = np.unique(tile, return_counts=True)
        parts = [(int(n), int(c)) for c, n in zip(ids, areas) if c]
        for pixels, ident in parts:
            votes[ident].append((index, pixels))
        biggest = max(parts, default=(0, 0))[1]
        primary.append(biggest)
        # A body in both interiors is suspicious even if one character is much smaller.
        h, w = tile.shape
        if biggest and np.any(tile[h // 4:h - h // 4, w // 4:w - w // 4] == biggest):
            cores[biggest] += 1

    parts = []
    height, width = labels.shape
    for ident, region in enumerate(ndimage.find_objects(labels, max_label=count), 1):
        box = _bounds(region)
        x, y, w, h = box
        coverage = votes[ident]
        winner, best = max(coverage, key=lambda item: item[1])
        area = sum(n for _, n in coverage)
        flags = []
        if len(coverage) > 1:
            flags.append('crossing')
            if cores[ident] > 1:
                flags.append('possible-merge')
            if 4 * best < 3 * area:
                flags.append('ambiguous')
        cx, cy, cw, ch = cells[winner]
        if x <= cx or y <= cy or x + w >= cx + cw or y + h >= cy + ch:
            flags.append('cell-edge')
        if x == 0 or y == 0 or x + w == width or y + h == height:
            flags.append('source-edge')
        if primary[winner] != ident or area <= max(4, cw * ch // 1024):
            flags.append('fragment')
            if key is not None:
                colors = rgba[region][..., :3][labels[region] == ident]
                if np.max(np.abs(colors.astype(np.int16) - key)) <= 48:
                    flags.append('near-key')
        parts.append(dict(component=ident, box=box, pixels=area, flags=flags, proposed=winner,
                          coverage=[dict(frame=i, pixels=n) for i, n in coverage]))
    return labels, parts


def _assign(labels, parts, frame_count, fixes):
    """Positive values encode frame+1. Zero is background or pending; -1 is an explicit discard."""
    import numpy as np

    manual = {}
    for fix in fixes:
        if not isinstance(fix, dict) or 'frame' not in fix or set(fix) - {'component', 'frame', 'box'}:
            raise ValueError('Expected {component, frame, optional box} in assign')
        ident, frame = fix.get('component'), fix['frame']
        if type(ident) is not int or not 1 <= ident <= len(parts):
            raise ValueError(f'Unknown component: {ident}')
        if frame is not None and (type(frame) is not int or not 0 <= frame < frame_count):
            raise ValueError(f'Expected a zero-based frame or null to discard component {ident}')
        manual.setdefault(ident, []).append(fix)

    lookup = np.zeros(len(parts) + 1, dtype=np.int32)
    pending = []
    for part in parts:
        ident = part['component']
        if ident in manual:
            part['assign'] = manual[ident]
        elif 'possible-merge' in part['flags'] or 'ambiguous' in part['flags']:
            pending.append(ident)
        else:
            lookup[ident] = part['proposed'] + 1
            part['frame'] = part['proposed']
    owners = lookup[labels]
    for ident, edits in manual.items():
        box = parts[ident - 1]['box']
        for fix in edits:
            region = _region(_rect(fix.get('box', box), labels.shape[::-1]))
            mask = labels[region] == ident
            target = owners[region]
            if not mask.any() or target[mask].any():
                raise ValueError(f'Empty or overlapping assignment on component {ident}')
            target[mask] = -1 if fix['frame'] is None else fix['frame'] + 1
        region = _region(box)
        if np.any((labels[region] == ident) & (owners[region] == 0)):
            raise ValueError(f'Assignments must cover all of component {ident}')
    return owners, pending


def _layout(meta, rows, canvas, owners):
    import numpy as np
    from scipy.ndimage import find_objects

    # All shifts are integer translations. Grow one common canvas, including empty slots.
    left = top = 0
    right, bottom = canvas
    for i, (row, region) in enumerate(zip(rows, find_objects(owners, max_label=len(rows))), 1):
        tile = owners[_region(row['cell'])]
        inside = int(np.count_nonzero(tile == i))
        row['foreignPixels'] = int(np.count_nonzero(tile > 0)) - inside
        row.update(sourceCrop=None, pixels=0, outsidePixels=0, overhang=[0, 0, 0, 0])
        if region is None:
            continue
        box = _bounds(region)
        x, y, w, h = box
        cx, cy, cw, ch = row['cell']
        overhang = [max(0, v) for v in (cx - x, cy - y, x + w - cx - cw, y + h - cy - ch)]
        area = int(np.count_nonzero(owners[region] == i))
        row.update(sourceCrop=box, pixels=area, outsidePixels=area - inside, overhang=overhang,
                   cropForeignPixels=int(np.count_nonzero(owners[region] > 0)) - area)
        if 'referenceCrop' in row:
            ref = owners[_region(row['referenceCrop'])]
            common = int(np.count_nonzero(ref == i))
            row.update(referenceOutsidePixels=area - common,
                       referenceForeignPixels=int(np.count_nonzero(ref > 0)) - common)
        dx, dy = row['translation']
        left, top = min(left, x + dx), min(top, y + dy)
        right, bottom = max(right, x + dx + w), max(bottom, y + dy + h)
    meta.update(cell_width=right - left, cell_height=bottom - top, commonShift=[-left, -top])
    if 'pivot' in meta:
        meta['pivot'] = [meta['pivot'][0] - left, meta['pivot'][1] - top]
        meta['anchors'] = dict(pivot=meta['pivot'])
    for row in rows:
        dx, dy = row['translation']
        row['translation'] = [dx - left, dy - top]
        if row['sourceCrop']:
            x, y, _, _ = row['sourceCrop']
            row['paste'] = [x + dx - left, y + dy - top]
        if 'pivot' in meta:
            row['points'] = dict(pivot=meta['pivot'])


def _mark_pending(rows, parts, pending):
    for ident in pending:
        for vote in parts[ident - 1]['coverage']:
            row = rows[vote['frame']]
            row['pendingPixels'] = row.get('pendingPixels', 0) + vote['pixels']


def _overlay(image, rows, parts):
    from PIL import Image, ImageDraw

    result = Image.new('RGB', image.size, '#253247')
    result.paste(image, mask=image.getchannel('A'))
    draw = ImageDraw.Draw(result)
    for row in rows:
        x, y, w, h = row['cell']
        color = '#00a0d0' if row['pixels'] else '#ed3442'
        draw.rectangle((x, y, x + w - 1, y + h - 1), outline=color)
        draw.text((x + 2, y + 2), str(row['index']), fill=color, stroke_width=1, stroke_fill='black')
    for part in parts:
        flags = part['flags']
        x, y, w, h = part['box']
        if 'assign' in part:
            color, label = '#a056ff', 'fixed'
        elif 'frame' not in part:
            color, label = '#ff2535', '?'
        elif 'source-edge' in flags:
            color, label = '#ff2691', 'edge'
        elif 'crossing' in flags:
            color, label = '#ff8c00', f">{part['frame']}"
        elif 'fragment' in flags:
            color, label = '#f7c800', '*'
        else:
            color, label = '#139f70', ''
        draw.rectangle((x, y, x + w - 1, y + h - 1), outline=color)
        if w >= 18 or label:
            draw.text((x, max(0, y - 13)), f"C{part['component']}{label}", fill=color,
                      stroke_width=1, stroke_fill='black')
    return result


def _export(out, meta, rows, rgba, owners):
    import numpy as np
    from PIL import Image

    (out / 'frames').mkdir()
    for row in rows:
        i = row['index']
        frame = np.zeros((meta['cell_height'], meta['cell_width'], 4), dtype=np.uint8)
        # Keep keyed RGB in the comparison crop, but never leak a neighbor's pixels.
        crops = [box for box in (row.get('referenceCrop'), row['sourceCrop']) if box]
        if crops:
            x0 = min(x for x, _, _, _ in crops)
            y0 = min(y for _, y, _, _ in crops)
            x1 = max(x + w for x, _, w, _ in crops)
            y1 = max(y + h for _, y, _, h in crops)
            dx, dy = row['translation']
            src = rgba[y0:y1, x0:x1]
            dest = frame[y0 + dy:y1 + dy, x0 + dx:x1 + dx]
            keep = (owners[y0:y1, x0:x1] == i + 1) | (src[..., 3] == 0)
            np.copyto(dest, src, where=keep[..., None])
        row['rgba'] = f'frames/{i:04}.png'
        Image.fromarray(frame).save(out / row['rgba'], compress_level=2)
    _write(out / 'atlas.json', dict(meta=meta, frames=rows))


def _write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + '\n', encoding='utf-8')


def _run(args):
    import numpy as np
    from PIL import Image
    from art_cut_io import new_target
    from art_grid import _key, _sha
    from color_oklab import hex_to_rgb

    out = args.out
    new_target(out)
    try:
        with args.source.open('rb') as f:
            # IHDR bit depth: Pillow silently truncates 16-bit channels on conversion to RGBA.
            depth = f.read(25)[24:25]
            with Image.open(f, formats=['PNG']) as source:
                if source.n_frames != 1:
                    raise ValueError('Expected a single PNG sheet, not an animation')
                if depth == b'\x10':
                    raise ValueError('Expected at most 8 bits per channel')
                image = source.convert('RGBA')
    except OSError as exc:
        raise ValueError(f'Cannot read PNG sheet: {args.source}') from exc
    xs = _edges(args.x_edges, args.cols, image.width)
    ys = _edges(args.y_edges, args.rows, image.height)
    cells = [[x, y, x2 - x, y2 - y] for y, y2 in zip(ys, ys[1:]) for x, x2 in zip(xs, xs[1:])]
    digest = _sha(args.source)
    meta, rows, canvas = _timing(args, cells, image.size, digest)
    key = hex_to_rgb(args.key) if args.key is not None else None
    if args.key_point and key is None:
        raise ValueError('--key-point requires --key')
    config = dict(sourceSha256=digest, xEdges=xs, yEdges=ys, key=key, keyPoints=args.key_point)
    revision = hashlib.sha256(json.dumps(config, sort_keys=True).encode()).hexdigest()
    fixes = dict(revision=revision, assign=[])
    if args.fix:
        fixes = _read(args.fix)
        if fixes.get('revision') != revision or not isinstance(fixes.get('assign'), list):
            raise ValueError('Use assignments.json from this source, grid and key')

    if key is not None:
        rgba = np.array(image)
        _key(rgba, args.key, args.key_point)
    else:
        rgba = np.asarray(image)
    labels, parts = _components(rgba, cells, key)
    owners, pending = _assign(labels, parts, len(rows), fixes['assign'])
    _layout(meta, rows, canvas, owners)
    _mark_pending(rows, parts, pending)
    summary = dict(status='needs-assignment' if pending else 'candidate', frames=len(rows),
                   components=len(parts), crossings=sum('crossing' in p['flags'] for p in parts),
                   fragments=sum('fragment' in p['flags'] for p in parts),
                   sourceEdges=sum('source-edge' in p['flags'] for p in parts),
                   discardedPixels=int(np.count_nonzero(owners < 0)), unresolved=pending,
                   empty=[r['index'] for r in rows if not r['pixels'] and not r.get('pendingPixels')])
    out.mkdir(parents=True)
    _overlay(image, rows, parts).save(out / 'overlay.png')
    _write(out / 'assignments.json', fixes)
    if not pending:
        _export(out, meta, rows, rgba, owners)
    _write(out / 'report.json', dict(summary=summary, source=args.source.name, revision=revision,
                                     config=config, meta=meta, frames=rows, components=parts))
    return dict(out=str(out), **summary)
