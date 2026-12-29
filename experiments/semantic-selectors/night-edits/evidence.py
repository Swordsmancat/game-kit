"""Judge production revisions against the earlier, separate receiver study and retained paintings."""
from hashlib import sha256
from pathlib import Path

import numpy as np
from PIL import Image

import lighting
import run as geometry
import witness
from openings import QUERIES, NightView, Receivers
from paint import Grid
from pixel_selection import Pixels
from revisions import bind_look
from rounds import lit
from selection_query import bind, evaluate, load, require
from swatches import trial


OLD = Path('test-results/semantic-selectors/relight-final')
PARENT = {'single': None, 'follow': 'glass', 'window': 'warm'}
RULES = {q['id']: bind(q['rule']) for q in QUERIES}
count = geometry.count


def read(path, mode='RGBA'):
    with Image.open(path) as image:
        require(image.mode == mode, str(path), mode)
        return np.asarray(image)


def same(a, b, tag):
    require(np.array_equal(a, b), tag, 'pixel identity', 'STALE')


def independent(grid, ref, spec, anchors, profile, prior):
    receivers = lighting.supports(grid, Receivers(grid, spec, anchors), spec, profile['extraReturns'])
    engine = lighting.Lighting(grid, receivers, anchors, spec['windows'], lighting.bind_links(profile))
    period = prior['period']
    codes = engine.evaluate(period)
    light = lighting.permitted(codes)
    protected = {**ref['protected'], **ref['excluded'], 'preservedLight': codes == lighting.RETAIN,
                 'transparentOrFill': grid.edge[0] | grid.edge[1]}
    forbidden = np.logical_or.reduce(list(protected.values()))
    view = NightView(grid, receivers, 'independent-'+period, period)
    masks = {}
    for target, rule in RULES.items():
        mask = evaluate(rule, view).complete(view) & light
        expected = ref['expected'][target] if period == 'night' else np.zeros_like(mask)
        same(mask, expected, target+'/retained')
        for field in ('reference', 'scope'):
            same(mask, read(OLD / prior['items'][target][field], 'L') != 0, target+'/'+field)
        require(not (mask & forbidden).any(), target, 'no protected samples')
        masks[target] = mask
    require(sum(map(count, masks.values())) == count(light), period, 'one owner per allowed sample')
    return masks, forbidden, receivers, anchors[0], {name: count(area) for name, area in protected.items()}


def restore(grid, owners, source, path, period):
    # Start from the saved parent recipe, not from an image or a stored selection mask.
    look = load(path)
    rules = bind_look(look, source.parts.ids, source.source)
    light = look['lighting']
    indices = grid.indices(period == 'night', **light)
    view = Pixels(grid, 'restore', source.parts.openings)
    indices, masks = view.resolve(rules, period, light, indices)
    return source.parts.rgba(indices, owners, look, period, masks), masks, indices


def color_shift(target, original, after, mask):
    # Mean display RGB and encoded Rec.709 luma are descriptive, not physical illumination.
    a, b = (rgba[mask, :3].mean(axis=0) for rgba in (original, after))
    delta = b - a
    luma = float(delta @ [.2126, .7152, .0722])
    if target == 'glass':
        require(delta[2] > delta[0] and delta[1] > delta[0], target, 'cooler glazing')
    else:
        require(luma > 0 and delta[0] > delta[2], target, 'brighter, warmer receivers')
    return dict(before=a.round(2).tolist(), after=b.round(2).tolist(), lumaDelta=round(luma, 2))


def inspect_step(out, key, tag, folder, name, ticket, patch, base, original, restored, allowed, forbidden, receivers):
    step = patch['id']
    target = 'entry' if step == 'warm' else step
    frame = ticket['views'][tag]
    period = frame['period']
    approved = frame['variants'][step]
    receiver, = patch['selections']
    meta = approved['targets'][receiver['id']]
    dest = folder / name
    path = dest / step / base.name
    look = load(path.with_name('look.json'))
    parent = load(base.with_name('look.json'))
    parent['selections'] = [receiver if s['id'] == receiver['id'] else s for s in parent['selections']]
    require(look == parent, step, 'only the named receiver style may change')
    preview = folder / (name+'-preview') / step
    scope = preview / f'scope-{tag}.png'
    after = read(path)
    same(after, read(preview / f'proposal-{tag}.png'), step+'/preview')
    require(frame['before'] == sha256(original).hexdigest() and approved['after'] == sha256(after).hexdigest(),
            step, 'approved before and after RGBA')
    require(meta['digest'] == sha256(allowed).hexdigest() and meta['count'] == count(allowed), step, 'independent scope')
    expected = original.copy()
    expected[..., :3] //= 3
    expected[allowed, :3] = (255, 189, 51)
    same(expected, read(scope), step+'/preview scope')
    changed = np.any(original != after, axis=2)
    errors = dict(outside=count(changed & ~allowed), protected=count(changed & forbidden),
                  alpha=count(original[..., 3] != after[..., 3]), undo=count(np.any(restored != original, axis=2)))
    require(not any(errors.values()), step+'/'+tag, str(errors))
    require(count(changed) == meta['changed'] == sum(approved['changes'].values()) and
            changed.any() == (period == 'night'), step+'/'+tag, 'measurable night-only edit')
    expected[allowed, :3] = original[allowed, :3] // 3
    expected[changed, :3] = (100, 235, 196)
    diff = dest / step / f'diff-{tag}.png'
    Image.fromarray(expected).save(diff)

    def link(p):
        return p.relative_to(out).as_posix()

    item = dict(key=key, label=geometry.LABELS[key], density=frame['density'], period=period, step=step,
                title=patch['title'], before=link(base), after=link(path), diff=link(diff), scope=link(scope),
                look=link(path.with_name('look.json')), review=link(dest/'review.json'), receiver=receiver['id'],
                allowed=meta['count'], changed=count(changed), regions=receivers.reasons(changed),
                ticket=link(dest/'selection.json'), digest=approved['after'], **errors)
    if period == 'night':
        item['color'] = color_shift(target, original, after, allowed)
    return item, after, changed


def check_pair(out, report, key, source, density, tickets, spec, anchors, profile, prior):
    grid = Grid(source.surface, density, source.finish)
    owners = source.parts.map(grid)
    ref = witness.inspect(key, grid, source.model)
    folder = out / key
    swatches = load(lit(source.model)/'look.json')['palette']
    require(swatches == report['swatches'], key, 'shared 64-swatch palette')
    palette = np.frombuffer(bytes.fromhex(''.join(c[1:] for c in swatches)), 'u1').reshape(-1, 3)
    for period in ('day', 'night'):
        tag = f'{period}-{density}'
        sprite = f'{source.model.stem}-{tag}.png'
        baseline = ref[period]
        same(baseline, read(lit(source.model) / sprite), key+'/'+tag+'/approved')
        masks, forbidden, receivers, bays, coverage = independent(grid, ref, spec, anchors, profile, prior[key, density, period])
        report['protection'][key+'-'+tag] = coverage
        results, edits = {None: baseline}, {}
        limited, changes, paths = {None: baseline}, {}, {}
        for name, ticket in tickets.items():
            base = folder / name / 'base' / sprite
            original = read(base)
            same(original, results[PARENT[name]], str(base))
            restored, restored_masks, inks = restore(grid, owners, source, base.with_name('look.json'), period)
            for target, mask in masks.items():
                receiver = report['styles'][target]['receiver']
                same(mask, restored_masks[receiver], str(base)+'/'+target)
            for patch in ticket['recipe']['variants']:
                step = patch['id']
                area = masks['entry' if step == 'warm' else step]
                item, results[step], edits[step] = inspect_step(out, key, tag, folder, name, ticket, patch, base,
                                                              original, restored, area, forbidden, receivers)
                parent = PARENT[name]
                bounded, limited[step], changes[step] = trial(out, item, baseline, limited[parent], inks, masks,
                                                            palette, report['ramps'], forbidden)
                bounded['before'] = paths[parent] if parent else item['before']
                paths[step] = bounded['after']
                same(limited[step], read(out / paths[step]), 'palette/'+step+'/saved')
                if period == 'night':
                    target = 'entry' if step == 'warm' else step
                    bounded['color'] = color_shift(target, limited[parent], limited[step], area)
                item['bounded'] = bounded
                report['frames'].append(item)
        for images, delta in ((results, edits), (limited, changes)):
            combined = images['glass'].copy()
            combined[delta['entry']] = images['entry'][delta['entry']]
            same(images['warm'], combined, tag+'/independent composition')
            same(delta['entry'], delta['warm'], tag+'/same entry change')
            changed = np.any(images['side' if key != 'book' else 'warm'] != baseline, axis=2)
            same(changed, np.logical_or.reduce(list(delta.values())), tag+'/accumulated changes')
        if period == 'night':
            print(key, density, {k: count(v) for k, v in edits.items()}, flush=True)
            if key != 'book':
                fixed = geometry.tracking_parts(receivers, masks, bays)
                unchanged = fixed['other'] | fixed['entry']
                return [(geometry.tracking_parts(receivers, delta, bays), unchanged, baseline[unchanged], images['side'][unchanged])
                        for images, delta in ((results, edits), (limited, changes))]


def compare_windows(density, normal, wide):
    old, new = normal[0], wide[0]
    record = geometry.track(density, old, new)
    for name, a, b in zip(('scope', 'before', 'after'), normal[1:], wide[1:], strict=True):
        same(a, b, 'other windows and entrance/'+name)
    record['returns'] = record['side']
    a, b = old['side'] | old['sill'], new['side'] | new['sill']
    record['side'] = dict(gained=count(b & ~a), lost=count(a & ~b))
    record['fixedSamples'] = count(normal[1])
    return record
