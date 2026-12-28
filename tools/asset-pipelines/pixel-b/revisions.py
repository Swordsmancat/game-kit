"""Machine-readable inventory, independent edits, and measured pixel differences from a chosen base."""
import hashlib
import json
import re

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from looks import LIGHT, LIMITS, PERIODS, check_fields, palette_banks, validate_look
from paint import Grid


def inspect(grid, parts, look):
    owners = parts.map(grid)
    labels = list(grid.labels)
    inventory = {}
    for i, key in enumerate(parts.ids):
        mask = owners == i
        y, x = np.nonzero(mask)
        if not len(y):
            continue
        inventory[key] = {
            'label': parts.labels[key], 'pixels': len(y),
            'boundsXYWH': [int(x.min()), int(y.min()), int(np.ptp(x))+1, int(np.ptp(y))+1],
            'materials': [labels[j] for j in np.unique(grid.index[mask]) if j],
        }
    for period in PERIODS:
        indices = grid.indices(period == 'night', **look['lighting'])
        banks = palette_banks(look, parts.ids, period)
        for i, key in enumerate(parts.ids):
            if key not in inventory:
                continue
            counts = np.bincount(indices[owners == i], minlength=64)
            inventory[key][period] = ['#'+banks[i, j].tobytes().hex() for j in counts.argsort()[::-1][:4] if counts[j]]
    example = next(iter(inventory))
    return {'ok': True, 'density': 24, 'parts': inventory, 'lighting': look['lighting'],
            'adjustments': look.get('parts', {}), 'ranges': {**LIMITS, 'lighting': [0, 2]},
            'editsExample': {'variants': [{'id': 'warm', 'parts': {example: {'tint': '#b65942', 'amount': .8,
                                                                            'night': {'brightness': 1.1}}}}]},
            'usage': 'Use --edits FILE --out NEW_DIR. Optional --look BASE. Per-variant protect:[partId] rejects actual changes. Day/night override shared part settings.'}


def merge(source, patch):
    """JSON merge patch: null removes a local override, arrays and scalars replace."""
    result = dict(source) if isinstance(source, dict) else {}
    for key, value in patch.items():
        if value is None:
            if key not in result:
                raise ValueError(f'Cannot remove missing override {key}')
            del result[key]
        else:
            result[key] = merge(result.get(key), value) if isinstance(value, dict) else value
    return result


def variants(edits, base, ids):
    check_fields(edits, ['variants'], 'edits')
    items = edits.get('variants')
    if not isinstance(items, list) or not 1 <= len(items) <= 6:
        raise ValueError('Expected 1 to 6 variants')
    seen = {'base'}
    for item in items:
        check_fields(item, ['id', 'title', 'parts', 'lighting', 'protect'], 'variant')
        key = item.get('id')
        if (not isinstance(key, str) or not re.fullmatch('[a-z][a-z0-9_-]{0,39}', key)
                or key in seen or re.fullmatch(r'con|prn|aux|nul|com\d|lpt\d', key)):
            raise ValueError(f'Invalid or duplicate variant id: {key!r}')
        seen.add(key)
        title = item.get('title', key)
        if not isinstance(title, str) or not 1 <= len(title) <= 40:
            raise ValueError(f'{key}: expected title of 1 to 40 characters')
        protected = item.get('protect', [])
        if not isinstance(protected, list) or not all(p in ids for p in protected):
            raise ValueError(f'{key}: protect must list valid part IDs')
        patch = {k: item[k] for k in ('parts', 'lighting') if k in item}
        check_fields(patch.get('parts', {}), ids, 'parts')
        check_fields(patch.get('lighting', {}), LIGHT, 'lighting')
        look = validate_look(merge(base, patch), ids)
        yield {'id': key, 'title': title, 'look': look, 'protect': protected, 'changes': {}}


def compare_sheet(rows, size):
    gap = 10
    width, height = size
    count = len(rows)
    sheet = Image.new('RGB', (2*width+3*gap, (height+32+gap)*count+gap), '#1b2029')
    pen = ImageDraw.Draw(sheet)
    font = ImageFont.load_default(size=17)
    for n, (key, images) in enumerate(rows.items()):
        y = gap + n*(height+32+gap)
        for j, period in enumerate(PERIODS):
            x = gap + j*(width+gap)
            caption = f'{n}. {key}' if n else 'Original'
            pen.text((x+5, y+4), f'{caption}   /   {period}', font=font, fill='#f6d091')
            sprite = images[period]
            sheet.paste(sprite, (x, y+32), sprite)
    return sheet


def fingerprint(model, recipe):
    digest = hashlib.sha256()
    for file in (model, recipe):
        with file.open('rb') as stream:
            for block in iter(lambda: stream.read(65536), b''):
                digest.update(block)
    return digest.hexdigest()


def revise(surface, finish, parts, base, edits, folder, model, recipe):
    candidates = list(variants(edits, base, parts.ids))
    if folder.exists() and any(folder.iterdir()):
        raise ValueError(f'Refusing to overwrite files. Choose an empty --out directory: {folder}')
    looks = {'base': base, **{v['id']: v['look'] for v in candidates}}
    images = {key: {} for key in looks}
    visible = set()
    for density in (16, 24):
        grid = Grid(surface, density, finish)
        owners = parts.map(grid)
        visible.update(parts.ids[i] for i in np.unique(owners) if i != 255)
        for period in PERIODS:
            frame = f'{period}-{density}'
            cache = {}
            for key, look in looks.items():
                light = look['lighting']
                signature = tuple(light[k] for k in LIGHT)
                if signature not in cache:
                    cache[signature] = grid.indices(period == 'night', **light)
                images[key][frame] = parts.image(cache[signature], owners, look, period)
            original = np.asarray(images['base'][frame])
            for candidate in candidates:
                key = candidate['id']
                after = np.asarray(images[key][frame])
                changed = np.any(after != original, axis=2)
                counts = np.bincount(owners[changed], minlength=len(parts.ids))
                report = {part: int(counts[i]) for i, part in enumerate(parts.ids) if counts[i]}
                forbidden = set(report).intersection(candidate['protect'])
                if forbidden or not np.array_equal(original[..., 3], after[..., 3]):
                    raise ValueError(f'{key}/{frame}: changed protected parts {sorted(forbidden)} or transparency')
                candidate['changes'][frame] = report
    for candidate, patch in zip(candidates, edits['variants']):
        missing = (set(patch.get('parts', {})) | set(candidate['protect'])) - visible
        if missing:
            raise ValueError(f"{candidate['id']}: no visible pixels for {sorted(missing)}")
        if not any(candidate['changes'].values()):
            raise ValueError(f"{candidate['id']}: no pixels changed from the base look")
    # Commit only after all candidates pass the protected-region checks.
    for key, look in looks.items():
        dest = folder / key
        dest.mkdir(parents=True)
        (dest/'look.json').write_text(json.dumps(look, indent=2)+'\n', encoding='utf-8')
        for frame, image in images[key].items():
            image.save(dest/f'{model.stem}-{frame}.png')
    rows = {key: {p: frames[p+'-16'] for p in PERIODS} for key, frames in images.items()}
    compare_sheet(rows, rows['base']['day'].size).save(folder/'compare.png')
    review = {'kind': 'pixel-b/review-v1', 'source': fingerprint(model, recipe), 'base': base, 'variants': candidates}
    (folder/'review.json').write_text(json.dumps(review, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
    return {'ok': True, 'out': str(folder), 'compare': str(folder/'compare.png'), 'review': str(folder/'review.json'),
            'variants': [{**{k: v[k] for k in ('id', 'title', 'changes', 'protect')},
                          'look': str(folder/v['id']/'look.json')} for v in candidates]}
