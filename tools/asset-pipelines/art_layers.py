"""Independent grayscale ramps for ordered RGBA plates. Originals always remain the default."""
import json
from pathlib import Path
import re


def register(commands):
    cmd = commands.add_parser('layers', help='recolor grayscale background layers with masks and protected foregrounds')
    source = cmd.add_mutually_exclusive_group(required=True)
    source.add_argument('--example', choices=['snow-kiln'], help='export two looks and an editable snow kiln plan')
    source.add_argument('--plan', type=Path, help='JSON with ordered layers and variants, PNG paths relative to the plan')
    cmd.add_argument('--out', required=True, type=Path, help='new directory')
    cmd.set_defaults(art_handler=_run)


def _lut(stops):
    import numpy as np
    if not isinstance(stops, list) or len(stops) < 2:
        raise ValueError('Each ramp needs at least two [gray, "#RRGGBB"] stops')
    levels, colors = [], []
    for stop in stops:
        if (not isinstance(stop, list) or len(stop) != 2 or type(stop[0]) is not int or not 0 <= stop[0] <= 255
                or levels and stop[0] <= levels[-1] or not isinstance(stop[1], str)
                or not re.fullmatch(r'#[0-9a-fA-F]{6}', stop[1])):
            raise ValueError('Expected increasing [gray (0..255), "#RRGGBB"] stops')
        levels.append(stop[0])
        colors.append(list(bytes.fromhex(stop[1][1:])))
    return np.stack([np.rint(np.interp(range(256), levels, channel)) for channel in zip(*colors)], axis=1).astype('uint8')


def _validate(plan):
    if not isinstance(plan, dict) or not isinstance(plan.get('layers'), list) or not plan['layers']:
        raise ValueError('Expected a list of layers in back-to-front order')
    ids, editable = set(), set()
    for row in plan['layers']:
        if not isinstance(row, dict) or set(row) - {'id', 'image', 'gray', 'mask', 'protect'}:
            raise ValueError('Layer keys: id, image, gray, mask, protect')
        key = row.get('id')
        if not isinstance(key, str) or not key.strip() or key in ids or type(row.get('protect', False)) is not bool:
            raise ValueError('Expected unique layer ids and boolean protect flags')
        ids.add(key)
        if not row.get('protect'):
            editable.add(key)
        elif 'mask' in row or 'gray' in row:
            raise ValueError(f'{key}: a protected layer does not use a gray map or mask')
    if not editable or not isinstance(plan.get('variants'), dict) or not plan['variants']:
        raise ValueError('Expected at least one editable layer and one variant')
    for name, ramps in plan['variants'].items():
        if not name.strip() or not isinstance(ramps, dict) or set(ramps) != editable:
            raise ValueError(f'{name}: supply ramps for exactly the unprotected layers {sorted(editable)}')


def _run(args):
    from PIL import Image, ImageChops
    from art_cut_io import new_target
    from art_scene_review import image, mask, publish
    import numpy as np

    out = args.out
    new_target(out)
    if args.example:
        from art_snow import layers
        plan, root = layers()
    else:
        plan = json.loads(args.plan.read_text(encoding='utf-8-sig'))
        root = args.plan.resolve().parent
    _validate(plan)
    views = [dict(name='原彩', layers=[]), dict(name='灰度底稿', layers=[])]
    views.extend(dict(name=name, ramps=ramps, layers=[]) for name, ramps in plan['variants'].items())
    (out / 'source').mkdir(parents=True)
    size = None
    plates, scenes = [], []
    for i, row in enumerate(plan['layers']):
        original = image(root, row['image'], size)
        if size is None:
            size = original.size
            scenes = [Image.new('RGBA', size) for _ in views]
        scenes[0].alpha_composite(original)
        stem = f'source/{i:02}'
        row['image'] = stem + '.png'
        original.save(out / row['image'])
        alpha = original.getchannel('A')
        protected = row.get('protect', False)
        info = dict(id=row['id'], protected=protected, translucent=sum(alpha.histogram()[1:255]))
        plates.append(info)
        base = dict(image=row['image'], changed=0)
        views[0]['layers'].append(base)
        if protected:
            for j, view in enumerate(views[1:], 1):
                scenes[j].alpha_composite(original)
                view['layers'].append(base)
            continue
        gray = image(root, row['gray'], size).convert('L') if 'gray' in row else original.convert('L')
        row['gray'] = stem + '-gray.png'
        gray.save(out / row['gray'])
        weight = alpha.point([0] + [255] * 255)
        if 'mask' in row:
            coverage = row['mask'](original) if args.example else mask(root, row['mask'], size)
            row['mask'] = stem + '-mask.png'
            coverage.save(out / row['mask'])
            weight = ImageChops.multiply(weight, coverage)
            info['mask'] = row['mask']
        info['editable'] = sum(weight.histogram()[1:])
        if not info['editable']:
            raise ValueError(f'{row["id"]}: no visible pixels inside the mask')
        rgba = np.asarray(original)
        values = np.asarray(gray)
        for j, view in enumerate(views[1:]):
            if j == 0:
                color = gray.convert('RGBA')
            else:
                table = _lut(view['ramps'][row['id']])
                color = Image.fromarray(table[values]).convert('RGBA')
            color.putalpha(alpha)
            mixed = Image.composite(color, original, weight)
            scenes[j + 1].alpha_composite(mixed)
            changed = int(np.any(np.asarray(mixed) != rgba, axis=2).sum())
            path = f'look-{j:02}-{i:02}.png'
            mixed.save(out / path)
            view['layers'].append(dict(image=path, changed=changed))
    for j, view in enumerate(views):
        if j >= 2 and not any(layer['changed'] for layer in view['layers']):
            raise ValueError(f'{view["name"]}: no layer changed')
        view['scene'] = f'scene-{j:02}.png'
        scenes[j].save(out / view['scene'])
        view['bytes'] = sum((out / row['image']).stat().st_size for row in view['layers'])
    report = dict(kind='offline', reviewOnly=True, size=size, layers=plates, views=views)
    return publish(out, __file__, plan, report, variants=list(plan['variants']), original=views[0]['scene'])
