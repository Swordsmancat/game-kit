"""Compare declared pose changes against the original motion, without publishing sprites."""
from __future__ import annotations

from functools import lru_cache
import math
from pathlib import Path
from tempfile import TemporaryDirectory


def register(commands):
    p = commands.add_parser('continuity', help='Compare sprite poses and transitions offline against their originals.')
    p.add_argument('plan', type=Path, help='Sprite plan with named sequences of ordered frame paths and optional loop')
    p.add_argument('--candidates', required=True, type=Path, help='Directory mirroring inputRoot, e.g. work/sprites')
    p.add_argument('--out', required=True, type=Path, help='New directory for review sheets and report.json')
    p.set_defaults(art_handler=_run)


def _sequences(plan):
    declared = {item['name'] for item in plan['items']}
    sequences = plan.get('sequences')
    if not isinstance(sequences, list) or not sequences:
        raise ValueError('Specify a nonempty sequences array in the sprite plan')
    names = set()
    for seq in sequences:
        if not isinstance(seq, dict) or seq.keys() - {'name', 'frames', 'loop'}:
            raise ValueError('Expected sequence name, frames and optional loop')
        name, frames = seq.get('name'), seq.get('frames')
        if not isinstance(name, str) or not name.strip() or name in names:
            raise ValueError(f'Expected a unique sequence name: {name!r}')
        names.add(name)
        if not isinstance(seq.get('loop', False), bool):
            raise ValueError(f'{name}: loop must be true or false')
        if not isinstance(frames, list) or len(frames) < 2:
            raise ValueError(f'{name}: specify at least two ordered frame slots (repeats allowed)')
        for frame in frames:
            if not isinstance(frame, str) or frame not in declared:
                raise ValueError(f'{name}: undeclared sprite {frame!r}')
    return sequences


class _Pose:
    def __init__(self, image):
        import numpy as np
        from color_oklab import rgb_to_oklab

        self.pixels = np.asarray(image)
        alpha = self.pixels[:, :, 3]
        self.mask = alpha > 0
        area = int(self.mask.sum())
        if not area:
            raise ValueError('Empty alpha mask')
        # Estimate support from the solid body, not a faint antialiased fringe or shadow.
        solid = alpha >= (int(alpha.max()) + 1) // 2
        y = int(np.flatnonzero(solid.any(axis=1))[-1])
        x = float(np.median(np.flatnonzero(solid[y])))
        mean = np.average(self.pixels[:, :, :3].reshape(-1, 3), axis=0, weights=alpha.ravel())
        self.lab = rgb_to_oklab(mean)
        self.stats = dict(size=image.size, box=image.getbbox(), area=area, support=[x, y],
                          meanRgb=[round(float(c), 2) for c in mean])


def _delta(a, b):
    """Top-left canvas coordinates. Outside the common rectangle only one mask can be present."""
    import numpy as np

    if a is None or b is None:
        return None
    if a is b:  # Intentional repeated slot.
        return dict(maskIoU=1, supportDeltaPx=[0, 0], colorDelta=0, changedPx=0, motion=0)
    h, w = map(min, a.mask.shape, b.mask.shape)
    both = a.mask[:h, :w] & b.mask[:h, :w]
    overlap = int(both.sum())
    union = a.stats['area'] + b.stats['area'] - overlap
    exclusive = union - overlap
    # A missing silhouette pixel contributes one full unit. Inside the overlap count
    # visible RGBA differences, so a blink can change motion without changing the mask.
    diff = np.subtract(a.pixels[:h, :w][both], b.pixels[:h, :w][both], dtype=np.int16)
    peak = np.abs(diff, out=diff).max(axis=1)
    return dict(maskIoU=round(overlap / union, 5),
                supportDeltaPx=[end - start for start, end in zip(a.stats['support'], b.stats['support'])],
                colorDelta=round(math.dist(a.lab, b.lab), 5),
                changedPx=exclusive + int(np.count_nonzero(peak)),
                motion=round((exclusive + float(peak.sum()) / 255) / union, 5))


def _pose_warnings(old, new, delta):
    if old.stats['size'] != new.stats['size']:
        yield 'canvas-change'
    if math.hypot(*delta['supportDeltaPx']) >= 1:
        yield 'support-shift'
    if delta['maskIoU'] < .9:
        yield 'silhouette-change'
    if delta['colorDelta'] >= .05:
        yield 'color-drift'


def _edge_warnings(old, new):
    # Compare *changes* rather than flagging big strides, intentional flashes or holds.
    if old['changedPx'] and not new['changedPx']:
        yield 'frozen-edge'
    elif abs(old['motion'] - new['motion']) >= .2 or (not old['changedPx'] and new['changedPx']):
        yield 'motion-change'
    if abs(old['colorDelta'] - new['colorDelta']) >= .05:
        yield 'color-jump-change'
    if math.dist(old['supportDeltaPx'], new['supportDeltaPx']) >= 1:
        yield 'support-motion-change'
    if abs(old['maskIoU'] - new['maskIoU']) >= .12:
        yield 'silhouette-motion-change'


def _sheet(path, name, slots, pairs, statuses, font):
    from PIL import Image, ImageDraw

    cell = 176
    extent = max((max(p.stats['size']) for pair in pairs for p in pair if p), default=1)
    scale = (cell - 12) / extent
    if scale > 1:
        scale = int(scale)
    page = Image.new('RGB', (114 + cell * len(slots), 82 + 2 * cell), '#182331')
    draw = ImageDraw.Draw(page)
    draw.text((10, 6), f'OFFLINE REVIEW   /   {name}', font=font, fill='white')
    for row, label in enumerate(('Original', 'Candidate')):
        y = 74 + row * cell
        draw.text((8, y + cell // 2 - 12), label, font=font, fill='white')
        for col, (slot, pair, status) in enumerate(zip(slots, pairs, statuses)):
            x = 108 + col * cell
            if row == 0:
                seam = '  loop' if slot == 0 and col else ''
                draw.text((x + 4, 32), f'#{slot}{seam}', font=font, fill='white')
                draw.text((x + 4, 51), status, font=font, fill='#ffd274' if status != 'updated' else '#89decd')
            draw.rectangle((x, y, x + cell - 4, y + cell - 4), fill='#435267')
            pose = pair[row]
            if pose is None:
                draw.text((x + 18, y + 68), 'Unavailable', font=font, fill='#ffbd95')
                continue
            image = Image.fromarray(pose.pixels)
            size = tuple(max(1, round(n * scale)) for n in image.size)
            if size != image.size:
                image = image.resize(size, Image.Resampling.NEAREST if scale > 1 else Image.Resampling.BOX)
            page.paste(image, (x + 4, y + 4), image)
    page.save(path)


def _sequence(out, index, seq, pair, frames, warnings, font):
    name, order = seq['name'], seq['frames']
    loop = seq.get('loop', False)
    slots = list(range(len(order)))
    if loop:
        slots.append(0)
    edges, sheets = [], []
    # Overlap pages by one slot, keeping every edge visible exactly once.
    for start in range(0, len(slots) - 1, 5):
        page = slots[start:start + 6]
        pairs = [pair(order[i]) for i in page]
        statuses = [frames[order[i]]['status'] for i in page]
        filename = f'sequence-{index:03}-{len(sheets):03}.png'
        _sheet(out / filename, name, page, pairs, statuses, font)
        sheets.append(filename)
        for col in range(1, len(page)):
            old, new = (_delta(a, b) for a, b in zip(pairs[col - 1], pairs[col]))
            i, j = page[col - 1], page[col]
            edges.append(dict(start=i, end=j, seam=j == 0, original=old, candidate=new))
            if old is not None and new is not None:
                warnings.extend(dict(sequence=name, edge=i, code=code) for code in _edge_warnings(old, new))
    if {'updated', 'unchanged'} <= {frames[key]['status'] for key in order}:
        warnings.append(dict(sequence=name, code='mixed-updates'))
    return dict(name=name, frames=order, loop=loop, edges=edges, comparisons=sheets)


def _run(args):
    from PIL import Image
    from art_compare import _font
    from art_cut_io import _png, _write, new_target
    from art_plan import read_plan, sprite_path
    from art_grid import _sha

    new_target(args.out)
    root, plan = read_plan(args.plan)
    sequences = _sequences(plan)
    originals = {item['name']: item.get('inputSha256') for item in plan['items']}
    candidates = args.candidates.resolve()
    if root == candidates or not candidates.is_dir():
        raise ValueError('Choose a separate candidate directory')
    out = args.out.resolve()
    if out.is_relative_to(root) or out.is_relative_to(candidates):
        raise ValueError('Choose an output outside inputRoot and --candidates')
    frames, failed, warnings = {}, [], []

    @lru_cache(maxsize=2)
    def pair(name):
        poses = []
        for side, directory in (('original', root), ('candidate', candidates)):
            path = sprite_path(directory, name)
            try:
                if side == 'original' and originals[name] is not None and _sha(path) != originals[name]:
                    raise ValueError('Original sprite changed; supply the planned baseline')
                poses.append(_Pose(_png(path)))
            except (OSError, ValueError, SyntaxError, Image.DecompressionBombError) as exc:
                if name not in frames:
                    failed.append(dict(frame=name, side=side, reason='missing' if not path.is_file() else str(exc)))
                poses.append(None)
        if name not in frames:
            old, new = poses
            delta = _delta(old, new)
            status = 'unavailable'
            if delta is not None:
                status = 'updated' if delta['changedPx'] or old.stats['size'] != new.stats['size'] else 'unchanged'
                warnings.extend(dict(frame=name, code=code) for code in _pose_warnings(old, new, delta))
            frames[name] = dict(status=status, original=old and old.stats, candidate=new and new.stats, delta=delta)
        return poses

    font = _font()
    out.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=out.parent) as temp:
        stage = Path(temp) / 'review'
        stage.mkdir()
        results = [_sequence(stage, i, seq, pair, frames, warnings, font) for i, seq in enumerate(sequences)]
        counts = {key: sum(frame['status'] == key for frame in frames.values())
                  for key in ('updated', 'unchanged', 'unavailable')}
        counts['outsideSequences'] = len(plan['items']) - len(frames)
        counts['declaredEdges'] = sum(len(seq['edges']) for seq in results)
        counts['comparedEdges'] = sum(edge['original'] is not None and edge['candidate'] is not None
                                      for seq in results for edge in seq['edges'])
        action = ('Supply the unavailable poses and rerun before judging the affected edges.' if failed else
                  'Review each strip, then play the declared edges and loop seams at game speed to check '
                  'color, silhouette and foot placement.')
        summary = dict(kind='offline', reviewOnly=True, counts=counts, failed=failed, warnings=warnings, next=action)
        _write(stage / 'report.json', dict(format='game-kit/sprite-continuity/1', **summary, frames=frames,
               sequences=results, coordinates='Top-left; box excludes right/bottom. Support estimates the median x '
               'on the lowest row at half peak alpha, not a game pivot.',
               metrics='Mask: nonzero alpha. Color: OKLab distance of alpha-weighted mean RGB. Motion: mean max '
               'channel difference (0..1) over mask union, counting silhouette differences as 1.'))
        stage.rename(out)
    return dict(**summary, out=str(out), report=str(out / 'report.json'),
                comparisons=[str(out / s) for r in results for s in r['comparisons']])
