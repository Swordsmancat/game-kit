"""Offline control only. Use the original night inks and independent, verified receiver masks."""
from hashlib import sha256

import numpy as np
from PIL import Image

from selection_query import require


# An operation replaces only its own samples. Regenerate the parent from the
# original inks to check reversibility even where highlights share a swatch.
SEQUENCE = {'glass': ('glass',), 'entry': ('entry',), 'warm': ('glass', 'entry'), 'side': ('glass', 'entry', 'side')}


def render(baseline, inks, masks, palette, ramps, sequence):
    result = baseline.copy()
    for target in sequence:
        area = masks[target]
        if not area.any():
            continue
        source = inks[area]
        require(np.array_equal(palette[source], baseline[area, :3]), target, 'selected original palette inks')
        mapping = np.full(len(palette), -1, dtype='i2')
        for key, value in ramps[target].items():
            require(0 <= value < len(palette), target, 'existing output swatch')
            mapping[int(key)] = value
        destination = mapping[source]
        require((destination >= 0).all(), target, 'a mapping for every selected ink')
        result[area, :3] = palette[destination]
    return result


def trial(out, frame, baseline, original, inks, masks, palette, ramps, forbidden):
    step = frame['step']
    sequence = SEQUENCE[step]
    target = sequence[-1]
    area = masks[target]
    restored = render(baseline, inks, masks, palette, ramps, sequence[:-1])
    after = render(original, inks, masks, palette, ramps, (target,))
    changed = np.any(after != original, axis=2)
    counts = {name: int(np.count_nonzero(mask)) for name, mask in {
        'changed': changed, 'outside': changed & ~area, 'protected': changed & forbidden,
        'alpha': original[..., 3] != after[..., 3], 'undo': np.any(restored != original, axis=2),
    }.items()}
    require(all(v == 0 for k, v in counts.items() if k != 'changed'), step, str(counts))
    require(bool(counts['changed']) == (frame['period'] == 'night'), step, 'visible changes only at night')
    folder = out / 'palette' / frame['key'] / step
    folder.mkdir(parents=True, exist_ok=True)
    tag = f"{frame['period']}-{frame['density']}"

    def save(name, rgba):
        path = folder / f'{name}-{tag}.png'
        Image.fromarray(rgba).save(path)
        return path.relative_to(out).as_posix()

    mark = original.copy()
    mark[..., :3] //= 3
    mark[area, :3] = (255, 189, 51)
    scope = save('scope', mark)
    mark[area, :3] = original[area, :3] // 3
    mark[changed, :3] = (100, 235, 196)
    record = dict(after=save('after', after), scope=scope, diff=save('diff', mark),
                  digest=sha256(after).hexdigest(), sequence=sequence, **counts)
    return record, after, changed
