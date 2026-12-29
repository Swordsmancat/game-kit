"""Machine-readable inventory, independent edits, and measured pixel differences from a chosen base."""
from contextlib import nullcontext
from functools import cache
import hashlib
import json
from pathlib import Path
import re

import numpy as np
from PIL import Image, ImageDraw, ImageFont

import circuits
from looks import DEFAULT, LIGHT, LIMITS, PERIODS, check_fields, palette_banks, validate_colors, validate_look
from night_paint import PRESETS
from paint import Grid
from pixel_selection import EDITS, LOOK, MAIN_SLOPE, REVIEW, Pixels, bind_selections, check_palette, used_slots
from selection_query import Diagnostic, load, require
from selection_ticket import compact, gate, impact, mask_info, overlay, part_counts, publish, snapshot, ticket


def inspect(grid, parts, look, rules=None, source=None):
    owners = parts.map(grid)
    view = Pixels(grid, 'inspect', parts.openings)
    labels = list(grid.labels)
    inventory = {}
    slots = {}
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
        indices, masks = view.render(rules, period, look['lighting'])
        if masks:
            rgba = parts.rgba(indices, owners, look, period, masks)
            slots[period] = {k: used_slots(indices, mask) for k, mask in masks.items()}
        else:
            banks = palette_banks(look, parts.ids, period)
        for i, key in enumerate(parts.ids):
            if key not in inventory:
                continue
            if masks:
                colors, counts = np.unique(rgba[owners == i, :3], axis=0, return_counts=True)
                inventory[key][period] = ['#'+colors[j].tobytes().hex() for j in counts.argsort()[::-1][:4]]
            else:
                counts = np.bincount(indices[owners == i], minlength=64)
                inventory[key][period] = ['#'+banks[i, j].tobytes().hex() for j in counts.argsort()[::-1][:4] if counts[j]]
    example = next(iter(inventory))
    details = {} if not masks else {'selections': look['selections'], 'slots': {str(grid.ppm): slots},
                                    'targets': {k: mask_info(v, owners, parts.ids) for k, v in masks.items()}}
    source = source or look.get('source')
    if parts.openings and parts.openings.circuits:
        details['circuits'] = {'defaultPower': True, 'orderedBays': list(parts.openings.circuits.groups),
                               'powerOff': {'night': {'power': False}}, 'powerOn': {'night': {'power': True}},
                               'usage': 'Set all power presets false to close, including entry. Glass styles are dormant while off. Replace a glass style with {} to restore.'}
    return {**details, 'ok': True, 'source': source, 'presets': presets(source, parts.openings),
            'density': 24, 'parts': inventory, 'lighting': look['lighting'],
            'palette': look['palette'], 'ramps': ramps_for(parts.openings),
            'adjustments': look.get('parts', {}), 'ranges': {**LIMITS, 'lighting': [0, 2]},
            'editsExample': {'variants': [{'id': 'warm', 'parts': {example: {'tint': '#b65942', 'amount': .8,
                                                                            'night': {'brightness': 1.1}}}}]},
            'usage': 'Use --edits FILE --out NEW_DIR. Optional --look BASE. Per-variant protect:[partId] rejects actual changes. Day/night override shared part settings. For selections, copy presets with style into pixel-b/edits-v2, --select first, then --edits selection.json. Night receivers activate with empty style. For palette-only edits use a selection style.ramp (or style.night.ramp) mapping source slots to indices 0–63. Unlisted slots stay unchanged. Keep free color adjustments in a separate period.'}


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


def add_selections(base, items, source):
    bind_selections(items)
    combined = {s['id']: s for s in base.get('selections', ())}
    for item in items:
        key = item['id']
        if key in combined:
            require(combined[key]['rule'] == item['rule'], key, 'unchanged rule for existing ID', 'AMBIGUOUS')
        combined[key] = item
    return {**base, 'kind': LOOK, 'source': source, 'selections': list(combined.values())}


def variants(edits, base, ids, source, scoped):
    check_fields(edits, ['variants', 'kind'] if scoped else ['variants'], 'edits')
    if scoped:
        require(edits.get('kind') == EDITS, 'edits.kind', EDITS, 'VERSION')
    items = edits.get('variants')
    if not isinstance(items, list) or not 1 <= len(items) <= 6:
        raise ValueError('Expected 1 to 6 variants')
    seen = {'base'}
    for item in items:
        fields = {'id', 'title', 'protect'}
        if scoped and isinstance(item, dict) and 'selections' in item:
            fields.add('selections')
        else:
            fields.update(('parts', 'lighting'))
            if scoped:
                fields.add('scope')
        check_fields(item, fields, 'variant')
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
        if scoped:
            require(len(set(protected)) == len(protected), key+'.protect', 'unique part IDs')
        if 'selections' in item:
            look = add_selections(base, item['selections'], source)
        else:
            if scoped:
                scope = item.get('scope')
                check_fields(scope, ('part', 'period'), key+'.scope')
                require(scope.get('part') in ids, key+'.scope.part', 'known part ID')
                require('period' not in scope or scope['period'] in PERIODS, key+'.scope.period', 'day or night')
            patch = {k: item[k] for k in ('parts', 'lighting') if k in item}
            check_fields(patch.get('parts', {}), ids, 'parts')
            check_fields(patch.get('lighting', {}), LIGHT, 'lighting')
            look = merge(base, patch)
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


@cache
def shop_source():
    here = Path(__file__).resolve().parent
    return fingerprint(here / 'shop.glb', here / 'shop.json')


def presets(source, openings=None):
    if openings and openings.circuits:
        return list(circuits.PRESETS.values())
    result = [MAIN_SLOPE] if source == shop_source() else []
    if openings:
        result.extend(preset for name, preset in PRESETS.items() if name != 'trim' or openings.frontal)
    return result


def ramps_for(openings):
    if not openings:
        return {}
    return circuits.RAMPS if openings.circuits else ramp_presets()


@cache
def ramp_presets():
    # The CLI example is also the studio's single source for optional swatch maps.
    examples = load(Path(__file__).with_name('night-ramps.json'))
    presets = {}
    for variant in examples['variants']:
        item, = variant['selections']
        presets[item['id']] = {'title': variant['title'], 'ramp': item['style']['night']['ramp']}
    return presets


def check_live(model, recipe, source):
    try:
        current = fingerprint(model, recipe)
    except OSError as error:
        raise Diagnostic('STALE', 'source', 'readable model and recipe') from error
    require(source == current, 'source', 'unchanged model and recipe', 'STALE')


def bind_look(look, ids, source):
    if not isinstance(look, dict) or look.get('kind') != LOOK:
        validate_look(look, ids)
        return {}
    check_fields(look, DEFAULT.keys() | {'source', 'parts', 'selections'}, 'look')
    require(len(compact(look)) <= 32 * 1024, 'look', 'at most 32 KiB of compact JSON', 'BUDGET')
    require(look.get('source') == source, 'look.source', 'current model and recipe', 'STALE')
    validate_colors(look, ids)
    rules = bind_selections(look.get('selections'))
    check_palette(look, rules)
    if any(not isinstance(rule, (str, circuits.CircuitRule)) for rule in rules.values()):
        require(source == shop_source(), 'source', 'bundled material mapping', 'UNSUPPORTED')
    return rules


def write_review(folder, model, review, images):
    looks = {'base': review['base'], **{v['id']: v['look'] for v in review['variants']}}
    def write(path, value, limit, ascii_only=False):
        text = json.dumps(value, ensure_ascii=ascii_only, indent=2)+'\n'
        if review['kind'] == REVIEW:
            data = text.encode('utf-8')
            path.write_bytes(data if len(data) <= limit else compact(value))
        else:
            path.write_text(text, encoding='utf-8')

    for key, look in looks.items():
        dest = folder / key
        dest.mkdir(parents=True)
        write(dest/'look.json', look, 32 * 1024, True)
        for frame, image in images[key].items():
            image.save(dest/f'{model.stem}-{frame}.png')
    rows = {key: {p: frames[p+'-16'] for p in PERIODS} for key, frames in images.items()}
    compare_sheet(rows, rows['base']['day'].size).save(folder/'compare.png')
    write(folder/'review.json', review, 256 * 1024)


def revise(surface, finish, parts, base, edits, folder, model, recipe, source, *, preview=False, approved=None):
    scoped = preview or approved is not None
    v2 = scoped or base['kind'] == LOOK
    candidates = list(variants(edits, base, parts.ids, source, scoped))
    looks = {'base': base, **{v['id']: v['look'] for v in candidates}}
    rules = {key: bind_look(look, parts.ids, source) for key, look in looks.items()}
    if folder.exists() and (v2 or any(folder.iterdir())):
        raise ValueError(f'Refusing to overwrite files. Choose an empty --out directory: {folder}')
    images = {key: {} for key in looks}
    scopes = {}
    views = {}
    visible = set()
    for density in (16, 24):
        grid = Grid(surface, density, finish)
        owners = parts.map(grid)
        visible.update(parts.ids[i] for i in np.unique(owners) if i != 255)
        for period in PERIODS:
            frame = f'{period}-{density}'
            view = Pixels(grid, frame, parts.openings)
            masks = {}
            for key, look in looks.items():
                indices, masks[key] = view.render(rules[key], period, look['lighting'])
                images[key][frame] = parts.image(indices, owners, look, period, masks[key])
            original = np.asarray(images['base'][frame])
            if scoped:
                views[frame] = snapshot(grid, period, original, owners, parts.ids, masks['base'], source)
            for candidate, patch in zip(candidates, edits['variants']):
                key = candidate['id']
                after = np.asarray(images[key][frame])
                changed = np.any(after != original, axis=2)
                report = part_counts(owners, changed, parts.ids)
                if scoped:
                    allowed = impact(views[frame], patch, masks[key], owners, parts.ids, original, after, changed, report,
                                     base_rules=rules['base'], rules=rules[key])
                    if preview:
                        scopes[key, frame] = allowed
                else:
                    forbidden = set(report).intersection(candidate['protect'])
                    if forbidden or not np.array_equal(original[..., 3], after[..., 3]):
                        raise ValueError(f'{key}/{frame}: changed protected parts {sorted(forbidden)} or transparency')
                candidate['changes'][frame] = report
    if scoped:
        gate(views)
        fresh = ticket(base, source, edits, views)
        if approved is not None:
            require(approved['digest'] == fresh['digest'], 'views', 'same selection and rendered changes; rerun --select', 'STALE')
    for candidate, patch in zip(candidates, edits['variants']):
        missing = (set(patch.get('parts', {})) | set(candidate['protect'])) - visible
        if missing:
            raise ValueError(f"{candidate['id']}: no visible pixels for {sorted(missing)}")
        if not any(candidate['changes'].values()):
            raise ValueError(f"{candidate['id']}: no pixels changed from the base look")
    review = {'kind': REVIEW if v2 else 'pixel-b/review-v1', 'source': source, 'base': base, 'variants': candidates}
    if v2:
        require(len(compact(review)) <= 256 * 1024, 'review', 'at most 256 KiB of compact JSON', 'BUDGET')
    with publish(folder) if v2 else nullcontext(folder) as stage:
        if scoped:
            (stage / 'selection.json').write_text(json.dumps(fresh, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
        if preview:
            for candidate in candidates:
                key = candidate['id']
                dest = stage / key
                dest.mkdir()
                for frame, image in images[key].items():
                    original = np.asarray(images['base'][frame])
                    overlay(original, scopes[key, frame]).save(dest / f'scope-{frame}.png')
                    image.save(dest / f'proposal-{frame}.png')
        else:
            write_review(stage, model, review, images)
        if v2:
            check_live(model, recipe, source)
    if preview:
        return {'ok': True, 'out': str(folder), 'selection': str(folder/'selection.json'), 'views': views}
    return {'ok': True, 'out': str(folder), 'compare': str(folder/'compare.png'), 'review': str(folder/'review.json'),
            'variants': [{**{k: v[k] for k in ('id', 'title', 'changes', 'protect')},
                          'look': str(folder/v['id']/'look.json')} for v in candidates]}
