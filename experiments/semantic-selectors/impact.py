"""Compare decoded S4 outputs against the original exports and pre-selector witnesses."""
from itertools import product

import numpy as np
from PIL import Image

from run import HERE, digest, load


def check(ok, message):
    if not ok:
        raise ValueError(message)


def rgba(path):
    with Image.open(path) as img:
        return np.asarray(img.convert('RGBA'))


def difference(left, right):
    check(left.shape == right.shape, 'Frame size changed')
    return np.any(left != right, axis=2)


def lamp_envelope(base, frame, scene):
    """Use annotated offsets and radii, independently of the selected indices."""
    source = next(f for f in scene['frames'] if (f['theme'], f['variant']) == (frame['period'], frame['variant']))
    path = base / 'tidemill' / source['lit']
    h, w = scene['height'], scene['width']
    allowed = np.zeros((h, w), dtype=bool)
    if frame['period'] == 'night':
        y, x = np.ogrid[:h, :w]
        anchors = {layer['id']: layer['at'] for layer in source['layers']}
        for lamp, _, (dx, dy), _, _, (rx, ry), verdict in load(HERE / 'lights.expected.json')['night']:
            if verdict == 'select':
                ax, ay = anchors[lamp]
                allowed |= (x - ax - dx)**2 / rx**2 + (y - ay - dy)**2 / ry**2 < 1
    return path, allowed


def book_witnesses(base, first, density):
    """The stock full-part revision changes only the roof by day and adds windows by night."""
    review = base / 'review'
    changes = next(v['changes'] for v in load(review / 'review.json')['variants'] if v['id'] == 'terracotta')
    witnesses = {}
    for period in ('day', 'night'):
        key = f'{period}-{density}'
        filename = f'shop-{key}.png'
        original = base / 'shop' / filename
        painted = rgba(review / 'terracotta' / filename)
        changed = difference(rgba(original), painted)
        with Image.open(first / f'shop-{key}-mask.png') as img:
            slope = np.asarray(img.convert('L')) != 0
        check(not np.any(slope & ~changed), f'{key} main slope outside S0 roof')
        if period == 'day':
            whole_roof = changed
        windows = changed & ~whole_roof
        check(not np.any(whole_roof & ~changed) and changes[key]['roof'] == int(whole_roof.sum())
              and int(windows.sum()) == changes[key].get('windows', 0), f'{key} ambiguous legacy revision')
        witnesses[period] = original, painted, slope, windows
    return witnesses


def index_frames(report, required):
    out = {}
    for row in report['frames']:
        key = row['step'], row['period'], row['variant'], row['density']
        check(key in required and key not in out, f'Unexpected or repeated frame {key}')
        out[key] = row
    check(out.keys() == required, f'Missing frames {required - out.keys()}')
    return out


def inspect_frames(base, first, stage, lamp, book):
    scene = load(base / 'tidemill/scene.json')
    periods = ('night', 'day')
    rows = index_frames(lamp, set(product(['lamp'], periods, ('base', 'moon'), [0])))
    rows.update(index_frames(book, set(product(['roof', 'windows'], periods, ['base'], (16, 24)))))
    evidence = []
    for density in (0, 16, 24):
        if density:
            witnesses = book_witnesses(base, first, density)
        for (step, period, variant, ppm), row in rows.items():
            if ppm != density:
                continue
            root = stage / ('lamp' if step == 'lamp' else 'book')
            key = f'{step}-{period}-{variant}-{density}'
            paths = {name: root / row[name] for name in ['before', 'after', 'restored']}
            before, after, restored = (rgba(paths[name]) for name in ('before', 'after', 'restored'))
            if step == 'lamp':
                original, allowed = lamp_envelope(base, row, scene)
                paths['original'] = paths['before']
            else:
                original, painted, slope, windows = witnesses[period]
                parent = rows['roof', period, variant, density]
                paths['original'] = root / parent['before']
                if step == 'roof':
                    allowed = slope
                    check(np.array_equal(after[slope], painted[slope]), f'{key} differs from reference tint')
                else:
                    allowed = windows
                    check(np.array_equal(before, rgba(root / parent['after'])), f'{key} lost selected parent')
                    check(np.all(after[allowed, :3] >= before[allowed, :3]), f'{key} darkened a pane')
            source = rgba(original)
            if step != 'windows':
                check(np.array_equal(source, before), f'{key} unexpected starting point')
            changed = difference(before, after)
            count = int(changed.sum())
            outside = int(np.count_nonzero(changed & ~allowed))
            alpha = int(np.count_nonzero(before[:, :, 3] != after[:, :, 3]))
            rollback = int(difference(source, restored).sum())
            check(not (outside or alpha or rollback), f'{key} outside={outside}, alpha={alpha}, rollback={rollback}')
            check((count > 0) == (step == 'roof' or period == 'night'), f'{key} wrong period or no effect')
            check((count, outside, alpha) == (row['changed'], row['outside'], row['alpha']), f'{key} report mismatch')
            paths['diff'] = root / f'{key}-change.png'
            Image.fromarray(changed.astype('u1') * 255).save(paths['diff'])
            # Separate the review overlay from the binary, native-resolution difference image.
            overlay = before.copy()
            overlay[:, :, :3] //= 3
            overlay[changed, :3] = [80, 243, 188]
            paths['overlay'] = root / f'{key}-overlay.png'
            Image.fromarray(overlay).save(paths['overlay'])
            # The same crop is used on both sides and in both periods, even for a no-op day.
            h, w = changed.shape
            focus = None
            if count:
                y, x = np.nonzero(changed)
                focus = [float((x.min()+x.max()+1)/(2*w)), float((y.min()+y.max()+1)/(2*h))]
            files = {k: p.relative_to(stage).as_posix() for k, p in paths.items()}
            evidence.append(dict(step=step, period=period, variant=variant, density=density,
                                 view=row['view'], focus=focus, allowed=int(allowed.sum()), changed=count, outside=outside,
                                 alpha=alpha, rollback=rollback, files=files,
                                 sha256={k: digest(path) for k, path in paths.items()}))
    return evidence
