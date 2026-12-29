"""S4 shop consumer. Run from the repo root with BASE FIRST OUT RECIPE."""
import argparse
from dataclasses import dataclass, replace
from hashlib import sha256
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image

sys.dont_write_bytecode = True
from roof import (DEFAULT, PERIODS, PIXEL, ROOF, RULE, VIEW, Grid, Parts, Pixels, Surface,
                  diagnose, load_finish, main_slope, save)
from selection_query import Diagnostic, evaluate, load, require
from looks import lighting, palette_banks, validate_look
from paint import PAL, silhouette
from raster import OX, OY


def write_json(path, data):
    with path.open('x', encoding='utf-8') as stream:
        json.dump(data, stream, indent=2, ensure_ascii=False, allow_nan=False)


def png(path):
    with Image.open(path) as image:
        return np.asarray(image.convert('RGBA'))


def count(mask):
    return int(np.count_nonzero(mask))


def signature(data):
    return sha256(json.dumps(data, sort_keys=True, allow_nan=False).encode()).hexdigest()


@dataclass(frozen=True, eq=False)
class Frame:
    period: str
    view: Pixels
    owners: np.ndarray
    indices: np.ndarray
    roof: np.ndarray
    windows: np.ndarray
    anchor: list

    @property
    def density(self):
        return self.view.grid.ppm

    @property
    def filename(self):
        return f'shop-{self.period}-{self.density}.png'

    def allowed(self, edit):
        if edit['part'] == 'roof':
            return self.roof
        return self.windows if self.period == edit['period'] else np.zeros_like(self.windows)


def source_frames(base, first, surface, finish, parts, source):
    frozen = load(first / 'roof.json')
    evidence = load(first / 'evidence.json')
    require(frozen['rule'] == ROOF and frozen['camera'] == VIEW.tolist(), 'roof.json', 'S3 rule and camera', 'STALE')
    shop = [row for row in frozen['frames'] if row['model'] == 'shop']
    rows = {(row['density'], row['period']): row for row in shop}
    require(len(shop) == len(rows) == 4, 'shop', 'four unique S3 frames')
    rule = finish.parts['windows']
    inventory = load(base / 'inspect.json')
    for density in (16, 24):
        grid = Grid(surface, density, finish)
        anchor = [v * density for v in evidence['camera']['anchorMetres']]
        require(anchor == [OX * density, OY * density], 'anchor', 'S0 world origin', 'STALE')
        owners = parts.map(grid)
        windows = owners == parts.ids.index('windows')
        # Check the official owner map independently against the lancet nodes and glass materials.
        lancets = np.array([name.startswith(finish.lancets) for name in grid.names])[grid.node]
        glass = silhouette((lancets & grid.material(*rule['materials'])).astype('u1'), grid.edge) == 1
        require(windows.any() and np.array_equal(windows, glass), 'windows', 'visible lancet glass')
        if density == inventory['density']:
            expected = inventory['parts']['windows']
            require(count(windows) == expected['pixels'] and set(rule['materials']) == set(expected['materials']),
                    'windows', 'S0 inspected part', 'STALE')
        reference = main_slope(grid)
        require(reference.any(), 'roof', 'visible main slope', 'EMPTY')
        require(np.all(owners[reference] == parts.ids.index('roof')), 'roof', 'roof owners only')
        for period in PERIODS:
            stem = f'shop-{period}-{density}'
            row = rows[density, period]
            name = f'{stem}@{source}'
            require(row['view'] == name and row['status'] == 'complete' and row['unknown'] == 0
                    and row['selected'] == count(reference), stem, 'S3 view and selection', 'STALE')
            with Image.open(first / row['mask']) as mask:
                require(np.array_equal(np.asarray(mask), reference.astype('u1') * 255), stem, 'S3 main_slope', 'STALE')
            indices = grid.indices(period == 'night', **DEFAULT['lighting'])
            rgba = np.asarray(parts.image(indices, owners, DEFAULT, period))
            original = base / 'shop' / f'{stem}.png'
            require(sha256(original.read_bytes()).hexdigest() == evidence['baselineSha256'][f'shop/{stem}.png']
                    and np.array_equal(rgba, png(original)) and np.array_equal(rgba, png(first / row['image'])),
                    stem, 'S0 and S3 RGBA', 'STALE')
            yield Frame(period, Pixels(grid, rgba, name), owners, indices, reference, windows, anchor)


def look_for(edit, ids):
    part = edit['part']
    require(isinstance(edit['protect'], list) and all(p in ids for p in edit['protect']),
            part + '.protect', 'known part IDs')
    if part == 'roof':
        require(edit.keys() == {'part', 'style', 'protect'}, part, 'roof style and protection')
        style = edit['style']
    else:
        require(part == 'windows' and edit.keys() == {'part', 'period', 'brightness', 'protect'}
                and edit['period'] == 'night', part, 'night window brightness and protection')
        style = {'night': {'brightness': edit['brightness']}}
    return validate_look({**DEFAULT, 'parts': {part: style}}, ids)


@dataclass(frozen=True, eq=False)
class Preview:
    view: Pixels
    recipe: str
    mask: np.ndarray
    rgba: np.ndarray

    def submit(self, frame, edit):
        require(frame.view is self.view, 'view', self.view.name, 'STALE')
        require(signature(edit) == self.recipe, 'recipe', self.recipe, 'STALE')
        return self.rgba


def preview(frame, edit, ids):
    look = look_for(edit, ids)
    allowed = frame.allowed(edit)
    mask = allowed
    if edit['part'] == 'roof':
        mask = evaluate(RULE, frame.view).complete(frame.view)
        require(np.array_equal(mask, allowed), frame.view.name, 'S3 mask and main_slope', 'STALE')
    rgba = frame.view.rgba
    if mask.any():
        bank = palette_banks(look, ids, frame.period)[ids.index(edit['part'])]
        rgba = rgba.copy()
        rgba[mask, :3] = bank[frame.indices[mask]]
        rgba.flags.writeable = False
    return Preview(frame.view, signature(edit), mask, rgba)


def stale_checks(frames, previews, edit, ids):
    old = previews[0]
    dense = next(f for f in frames if f.period == frames[0].period and f.density != frames[0].density)
    brightness = edit['style']['brightness']
    revised = {**edit, 'style': {**edit['style'], 'brightness': brightness * .8}}
    for reason, frame, recipe in [('density', dense, edit), ('recipe', frames[0], revised)]:
        error = diagnose('STALE', lambda: old.submit(frame, recipe))
        fresh = preview(frame, recipe, ids)
        # A pixel ID includes its grid density. The two resolutions share no pixel IDs.
        same_grid = old.view.grid is fresh.view.grid
        common = count(old.mask & fresh.mask) if same_grid else 0
        delta = dict(reason=reason, code=error['code'], before=old.view.name, after=fresh.view.name,
                     added=count(fresh.mask) - common, removed=count(old.mask) - common,
                     selectedBefore=count(old.mask), selectedAfter=count(fresh.mask))
        if same_grid:
            delta.update(before=old.recipe, after=fresh.recipe, field='roof.style.brightness',
                         values=[brightness, revised['style']['brightness']], view=old.view.name,
                         changed=count(np.any(old.rgba != fresh.rgba, axis=2)))
        else:
            delta.update(field='density', values=[frames[0].density, dense.density], pixelId='density,x,y')
        yield delta


def impact(frame, after, edit, ids):
    before = frame.view.rgba
    require(after.shape == before.shape, frame.filename, 'unchanged canvas', 'SCOPE')
    # Pixel centres are offset by half a pixel from the raster's world origin.
    anchor = [.5 - float(axis[0, 0]) * frame.density for axis in frame.view.grid.centers]
    require(anchor == frame.anchor, frame.filename, 'unchanged S0 anchor', 'SCOPE')
    changed = np.any(before != after, axis=2)
    counts = np.bincount(frame.owners[changed], minlength=len(ids))
    parts = {key: int(counts[i]) for i, key in enumerate(ids) if counts[i]}
    allowed = frame.allowed(edit)
    darkened = 0
    if edit['part'] == 'windows':
        darkened = count(np.any(after[allowed, :3] < before[allowed, :3], axis=1))
    return dict(period=frame.period, density=frame.density, view=frame.view.name, anchor=frame.anchor,
                selected=count(allowed), changed=count(changed), outside=count(changed & ~allowed),
                alpha=count(before[..., 3] != after[..., 3]), darkened=darkened, parts=parts,
                protected={p: parts[p] for p in edit['protect'] if p in parts})


def gate(frames, images, edit, ids):
    rows = [impact(f, image, edit, ids) for f, image in zip(frames, images, strict=True)]
    for code, failures in [
        ('SCOPE', [r for r in rows if r['outside'] or r['alpha'] or r['darkened']]),
        ('PROTECTED', [r for r in rows if r['protected']]),
        ('EMPTY', [r for r in rows if r['selected'] and not r['changed']]),
    ]:
        if failures:
            error = Diagnostic(code, edit['part'], 'RGB changes within the allowed, unprotected selection')
            error.violations = failures
            raise error
    return rows


def global_window(frame, parts, chosen, light):
    indices = frame.view.grid.indices(frame.period == 'night', **light)
    # Relight the chosen parent, retaining its local roof palette wherever indices change.
    affected = indices != frame.indices
    rgba = frame.view.rgba.copy()
    banks = palette_banks(look_for(chosen, parts.ids), parts.ids, frame.period)
    roof = affected & frame.roof
    other = affected & ~frame.roof
    rgba[roof, :3] = banks[parts.ids.index('roof'), indices[roof]]
    rgba[other, :3] = PAL[indices[other]]
    return rgba


def stage(out, frames, images, rows, edit, originals):
    step = edit['part']
    dest = out / step
    dest.mkdir()
    (out / f'restored-{step}').mkdir()
    if step == 'roof':
        (out / 'base').mkdir()
    write_json(dest / 'recipe.json', edit)
    chosen = load(dest / 'recipe.json')
    require(chosen == edit, step, 'staged recipe', 'STALE')
    parents = []
    for frame, image, row, original in zip(frames, images, rows, originals, strict=True):
        name = frame.filename
        before = 'base' if step == 'roof' else 'roof'
        if before == 'base':
            save(Image.fromarray(frame.view.rgba), out / before / name)
        save(Image.fromarray(image), dest / name)
        actual = png(dest / name)
        require(np.array_equal(actual, image), name, 'staged RGBA')
        # Reverse the accepted edits in order, restoring only the pixels each edit owned.
        restored = actual.copy()
        mask = frame.allowed(edit)
        restored[mask] = frame.view.rgba[mask]
        require(np.array_equal(restored, frame.view.rgba), name, 'parent RGBA after undo')
        if step == 'windows':
            restored[frame.roof] = original.view.rgba[frame.roof]
        difference = count(np.any(restored != original.view.rgba, axis=2))
        require(difference == 0, name, 'S0 RGBA after undo')
        row.update(step=step, variant='base', before=f'{before}/{name}', after=f'{step}/{name}',
                   restored=f'restored-{step}/{name}', restoredDifference=difference)
        save(Image.fromarray(restored), out / row['restored'])
        if step == 'roof':
            view = Pixels(frame.view.grid, actual, f'{frame.view.name}/roof@{signature(chosen)}')
            parents.append(replace(frame, view=view))
    return chosen, parents


def run(base, first, out, recipe):
    require(not any(out.iterdir()), 'out', 'empty staging directory')
    require(recipe['version'] == 1, 'recipe.version', '1', 'VERSION')
    edits = {key: recipe[key] for key in ('version', 'roof', 'windows', 'globalWindow')}
    roof, windows = edits['roof'], edits['windows']
    require(roof['part'] == 'roof' and windows['part'] == 'windows', 'recipe', 'roof then windows')
    light = lighting({**DEFAULT['lighting'], 'windows': edits['globalWindow']})
    model = PIXEL / 'shop.glb'
    path = model.with_suffix('.json')
    digest = sha256(model.read_bytes())
    digest.update(path.read_bytes())
    digest.update(VIEW.tobytes())
    surface, finish = Surface(model), load_finish(path)
    parts = Parts(surface, finish)
    frames = list(source_frames(base, first, surface, finish, parts, digest.hexdigest()))
    del surface
    previews = [preview(f, roof, parts.ids) for f in frames]
    images = [p.submit(f, roof) for f, p in zip(frames, previews, strict=True)]
    rows = gate(frames, images, roof, parts.ids)
    checks = {'stale': list(stale_checks(frames, previews, roof, parts.ids))}
    chosen, parents = stage(out, frames, images, rows, roof, frames)
    relit = [global_window(f, parts, chosen, light) for f in parents]
    failure = checks['globalWindow'] = diagnose('SCOPE', lambda: gate(parents, relit, windows, parts.ids))
    # Retain only diagnostic overlays, never the rejected candidate.
    for frame, image in zip(parents, relit, strict=True):
        spill = np.any(image != frame.view.rgba, axis=2) & ~frame.allowed(windows)
        if not spill.any():
            continue
        row = next(v for v in failure['violations'] if v['view'] == frame.view.name)
        require(count(spill) == row['outside'], frame.filename, 'measured spill')
        overlay = frame.view.rgba.copy()
        overlay[:, :, :3] //= 3
        overlay[spill, :3] = [255, 82, 108]
        row['overlay'] = 'spill-' + frame.filename
        save(Image.fromarray(overlay), out / row['overlay'])
    del relit
    continued = [preview(f, windows, parts.ids).submit(f, windows) for f in parents]
    follow = gate(parents, continued, windows, parts.ids)
    stage(out, parents, continued, follow, windows, frames)
    write_json(out / 'report.json', dict(frames=rows + follow, checks=checks, recipe=edits, rule=ROOF))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ('base', 'first', 'out', 'recipe'):
        parser.add_argument(key, type=Path)
    args = parser.parse_args()
    try:
        run(args.base, args.first, args.out, load(args.recipe))
    except Diagnostic as error:
        print(json.dumps(vars(error), allow_nan=False))
        sys.exit(2)
