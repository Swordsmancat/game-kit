"""Read-only motion review of explicitly comparable regions in a frame sequence."""
import json
from pathlib import Path


def register(commands):
    cmd = commands.add_parser('stability', help='locate adjacent pixel jumps and residual drift after declared motion')
    cmd.add_argument('source', type=Path, nargs='?', help='PNG frame directory, motion atlas, APNG, animated WebP or GIF')
    group = cmd.add_mutually_exclusive_group(required=True)
    group.add_argument('--example', choices=['snow-kiln'], help='snow plates with known drift, flash and exclusions')
    group.add_argument('--plan', type=Path, help='JSON tracks with masks, offsets or projected samples and exclusions')
    group.add_argument('--fixed', type=int, nargs=4, metavar=('X', 'Y', 'W', 'H'), help='single stationary pixel region')
    cmd.add_argument('--fps', type=float, help='fallback for untimed source frames')
    cmd.add_argument('--out', required=True, type=Path, help='new directory')
    cmd.set_defaults(art_handler=_run)


def _point(value):
    if value is not None and (not isinstance(value, list) or len(value) != 2 or any(type(v) is not int for v in value)):
        raise ValueError('Expected [x,y] in integer screen pixels, or null for missing correspondence')


def _validate(plan, count, size):
    from art_cut_io import _validate_roi
    if not isinstance(plan, dict) or not isinstance(plan.get('tracks'), list) or not plan['tracks']:
        raise ValueError('Expected a nonempty tracks list')
    if set(plan) - {'tracks', 'jump', 'note'} or not isinstance(plan.get('note', ''), str):
        raise ValueError('Use tracks, optional jump and note in the stability plan')
    if type(plan.setdefault('jump', 32)) is not int or not 1 <= plan['jump'] <= 255:
        raise ValueError('jump must be an integer 1..255')
    ids = set()
    for track in plan['tracks']:
        if not isinstance(track, dict) or set(track) - {'name', 'mode', 'box', 'mask', 'masks', 'exclude', 'offsets', 'samples'}:
            raise ValueError('Expected a named track with a mode, region and optional motion or exclusions')
        name, mode = track.get('name'), track.get('mode')
        if not isinstance(name, str) or not name.strip() or name in ids or mode not in ('fixed', 'pan', 'turn', 'object'):
            raise ValueError('Expected unique track names and a fixed, pan, turn or object mode')
        ids.add(name)
        if 'box' in track:
            _validate_roi(track['box'], size)
        if ('offsets' in track and mode not in ('pan', 'object') or
                'samples' in track and (mode not in ('turn', 'object') or 'offsets' in track or 'box' in track) or
                mode == 'turn' and 'box' in track):
            raise ValueError(f'{name}: use offsets for pan, samples for turn, and one of the two for object')
        if mode == 'object' and 'offsets' in track and 'box' not in track:
            raise ValueError(f'{name}: give the tracked object a box')
        for key in ('offsets', 'samples'):
            if key not in track:
                continue
            rows = track[key]
            if not isinstance(rows, list) or len(rows) != count:
                raise ValueError(f'{name}: {key} needs {count} entries, use null for missing frames')
            length = None
            for row in rows:
                if key == 'offsets':
                    _point(row)
                elif row is not None:
                    if not isinstance(row, list) or not row or length is not None and len(row) != length:
                        raise ValueError(f'{name}: samples must keep the same point slots in every frame')
                    length = len(row)
                    for point in row:
                        _point(point)
        for key in ('exclude', 'masks'):
            values = track.get(key, {})
            if not isinstance(values, dict) or any(not k.isdecimal() or str(int(k)) != k or int(k) >= count or
                                                   not isinstance(v, str) or not v.strip() for k, v in values.items()):
                raise ValueError(f'{name}: {key} maps frame indices to reasons or mask paths')


def _run(args):
    from art_cut_io import load, new_target, _write
    from art_scene_review import mask, publish
    from art_stability_pixels import compare, premultiplied
    import numpy as np

    out = args.out
    new_target(out)
    if args.example:
        if args.source or args.fps is not None:
            raise ValueError('The example supplies its own frames and timing')
        from art_snow import sequence
        frames, plan = sequence()
        source = dict(name='雪窑', fps=8, frames=[dict(durationMs=125, source_frame=i) for i in range(len(frames))])
    else:
        if not args.source:
            raise ValueError('Pass a frame sequence with --plan or --fixed')
        frames, source, _ = load(args.source, args.fps, None)
        plan = (json.loads(args.plan.read_text(encoding='utf-8-sig')) if args.plan else
                dict(tracks=[dict(name='固定区', mode='fixed', box=args.fixed)]))
    if len(frames) < 2:
        raise ValueError('At least two frames required')
    size = frames[0].size
    _validate(plan, len(frames), size)
    (out / 'frames').mkdir(parents=True)
    masks, paths = {}, {}
    def copy_mask(name):
        if not isinstance(name, str):
            raise ValueError('Expected mask PNG path')
        if name not in paths:
            path = f'mask-{len(paths):03}.png'
            value = mask(args.plan.resolve().parent, name, size)
            value.save(out / path)
            paths[name] = path
            masks[path] = np.asarray(value) > 0
        return paths[name]
    reviews = []
    for track in plan['tracks']:
        if 'mask' in track:
            track['mask'] = copy_mask(track['mask'])
        if 'masks' in track:
            track['masks'] = {key: copy_mask(name) for key, name in track['masks'].items()}
        reviews.append(dict(name=track['name'], mode=track['mode'], pairs=[]))
    slots = []
    counts = dict(jump=0, drift=0, quiet=0, excluded=0, unknown=0)
    for i, (image, row) in enumerate(zip(frames, source['frames'])):
        filename = f'frames/{i:04}.png'
        image.save(out / filename, compress_level=2)
        slots.append(dict(index=i, rgba=filename, durationMs=row['durationMs'], source_frame=row['source_frame']))
        curr = premultiplied(image)
        if i:
            for k, (track, review) in enumerate(zip(plan['tracks'], reviews)):
                pair = compare(track, i-1, prev, curr, masks, plan['jump'])
                if 'overlay' in pair:
                    path = f'change-{k:02}-{i:04}.png'
                    pair.pop('overlay').save(out / path)
                    pair['overlay'] = path
                review['pairs'].append(pair)
                counts[pair['state']] += 1
        prev = curr
    meta = dict(action=source.get('action', source['name']), loop=source.get('loop', False), fps=source['fps'],
                cell_width=size[0], cell_height=size[1], frames=len(slots))
    for key in ('credit', 'license', 'plugin', 'plugin_license'):
        if key in source:
            meta[key] = source[key]
    _write(out / 'atlas.json', dict(meta=meta, frames=slots))
    report = dict(kind='offline', reviewOnly=True, size=size, source=source['name'], frames=slots, tracks=reviews,
                  jump=plan['jump'], counts=counts, note=plan.get('note', ''))
    return publish(out, __file__, plan, report, counts=counts, frames=len(frames))
