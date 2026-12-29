"""Run from the repo root with BASE and an existing fresh OUT directory."""
import argparse
from copy import copy
from dataclasses import replace
from hashlib import sha256
import json
from pathlib import Path
import sys
from time import perf_counter_ns
import tracemalloc

import numpy as np
from PIL import Image

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
PIXEL = HERE.parents[1] / 'tools/asset-pipelines/pixel-b'
sys.path[:0] = [str(PIXEL), str(HERE.parent / 'moon-sun/book')]
from pixel_selection import Pixels as PixelView
from selection_query import CONTRACT, DOMAINS, Diagnostic, Probe, bind, evaluate, load
from render import DEFAULT, Grid, Parts, PERIODS, Surface, load_finish
from raster import VIEW
from scallops import main_slope


ROOF = CONTRACT['rules']['roof']
RULE = bind(ROOF)
MATERIAL_ONLY = {**ROOF, 'where': ROOF['where']['all'][1]}
WRONG = bind(MATERIAL_ONLY)
EXPECTED = load(HERE / 'roof.expected.json')


def check(condition, detail):
    if not condition:
        raise ValueError(detail)


def diagnose(code, action):
    try:
        action()
    except Diagnostic as error:
        check(error.code == code, error)
        return vars(error)
    raise ValueError(f'Expected {code}')


def conformance(report):
    data = load(HERE / 'cases.json')
    header = {key: data[key] for key in ('version', 'domain', 'kind')}
    for case in data['cases']:
        key = case['id']
        rule = {**header, 'version': case.get('version', data['version']), 'where': case['where']}
        view = Probe(data['items'], case.get('scope'))
        if 'error' in case:
            error = diagnose(case['error'], lambda: evaluate(bind(rule, case.get('maxNodes')), view))
            report['diagnostics'][key] = error
            result = {'id': key, 'error': error['code']}
        else:
            selection = evaluate(bind(rule), view)
            result = {'id': key, 'yes': np.flatnonzero(selection.yes).tolist(),
                      'unknown': np.flatnonzero(selection.unknown).tolist()}
            check(result['yes'] == case['yes'] and result['unknown'] == case.get('unknown', []), result)
        report['cases'].append(result)

    checks = report['checks']
    nested = {'test': ['fill', 'eq', False]}
    for _ in range(CONTRACT['limits']['depth'] - 1):
        nested = {'not': nested}
    bind({**ROOF, 'where': nested})
    checks['depth'] = diagnose('BUDGET', lambda: bind({**ROOF, 'where': {'not': nested}}))
    checks['extraKey'] = diagnose('INVALID', lambda: bind({**ROOF, 'ignore': True}))
    checks['invalidFact'] = diagnose('INVALID', lambda: Probe([{'score': False}]))
    checks['wrongDomain'] = diagnose('UNSUPPORTED', lambda: evaluate(RULE, view))
    for key, where, code in [
        ('some', {'some': ['neighbor', nested]}, 'UNSUPPORTED'),
        ('hiddenError', {'any': [MATERIAL_ONLY['where'], {'test': ['fill', 'eq', 1]}]}, 'INVALID'),
        ('badComparison', {'test': ['material', 'gt', 'roof']}, 'UNSUPPORTED'),
        ('nonfinite', {'test': ['alignment', 'gt', float('inf')]}, 'INVALID'),
    ]:
        checks[key] = diagnose(code, lambda: bind({**ROOF, 'where': where}))


class Pixels(PixelView):
    def __init__(self, grid, rgba, name):
        super().__init__(grid, name)
        check(np.array_equal(self.scope, rgba[:, :, 3] != 0), f'{name} silhouette mismatch')
        self.rgba = rgba

    def samples(self, expected, mask, wrong):
        grid = self.grid
        labels = {index: label for label, index in grid.labels.items()}
        main, direction = self.roles(), self.direction()
        rows = []
        for key, (x, y) in [('main', xy) for xy in expected['yes']] + list(expected['no'].items()):
            node = grid.node[y, x]
            row = dict(sample=key, xy=[x, y], node=grid.names[node],
                       role='mainCover' if main[node] else 'other', material=labels[grid.index[y, x]],
                       alignment=float(grid.normal[y, x] @ direction), fill=bool(grid.edge[1][y, x]),
                       visible=bool(self.scope[y, x]), selected=bool(mask[y, x]), wrong=bool(wrong[y, x]))
            check(row['visible'] and row['selected'] == (key == 'main'), (self.name, row))
            if key == 'signRoof':
                check(row['wrong'], (self.name, row))
            if key == 'fill':
                check(row['fill'], (self.name, row))
            rows.append(row)
        return rows


def measure(action):
    tracemalloc.start()
    try:
        start = perf_counter_ns()
        result = action()
        ms = (perf_counter_ns() - start) / 1e6
        peak = tracemalloc.get_traced_memory()[1]
    finally:
        tracemalloc.stop()
    return result, {'ms': ms, 'peakBytes': peak}


def controls(view, selection, expected):
    grid, name = view.grid, view.name
    mask = selection.complete(view)

    def rerun(other, tag, rgba=view.rgba):
        changed = Pixels(other, rgba, name + '/' + tag)
        return evaluate(RULE, changed).complete(changed)

    # Grid.node is the only node reference after rasterization. Leave index (material),
    # depth, normals and the tie order of coplanar triangles untouched. Keep sky at 0.
    reordered = copy(grid)
    order = np.arange(len(grid.names))
    order[1:] = order[:0:-1]
    reordered.names = [grid.names[i] for i in order]
    reordered.node = np.argsort(order).astype(grid.node.dtype)[grid.node]
    moved = np.count_nonzero((grid.node != reordered.node) & mask)
    remap_difference = int(np.count_nonzero(mask ^ rerun(reordered, 'remap')))
    check(moved and not remap_difference, name + ' node remap')

    # Give every visible pixel on the sampled ridge node an actual slate RGB.
    x, y = expected['no']['ridge']
    ridge = (grid.node == grid.node[y, x]) & view.scope & ~grid.edge[1]
    rgba = view.rgba.copy()
    for tx, ty in expected['yes']:
        color = rgba[ty, tx, :3]
        if not np.array_equal(rgba[y, x, :3], color):
            break
    check(not np.array_equal(rgba[y, x, :3], color), name + ' unchanged ridge sample')
    rgba[ridge, :3] = color
    recolored = rerun(grid, 'sameRGB', rgba)
    check(not recolored[ridge].any() and np.array_equal(mask, recolored), name + ' ridge selected')

    missing = copy(grid)
    missing.finish = replace(grid.finish, roof=None)
    no_pitch = diagnose('MISSING', lambda: rerun(missing, 'missing'))
    incomplete = copy(grid)
    incomplete.normal = grid.normal.copy()
    incomplete.normal[ty, tx] = np.nan
    partial = Pixels(incomplete, view.rgba, name + '/partial')
    result = evaluate(RULE, partial)
    check(result.unknown.sum() == 1 and result.unknown[ty, tx] and not result.yes[ty, tx]
          and np.array_equal(result.yes | result.unknown, mask), name + ' missing normal')
    return dict(remappedSelected=int(moved), remapDifference=remap_difference,
                sameRGB=dict(ridge=[x, y], slate=[tx, ty], before=view.rgba[y, x, :3].tolist(),
                             after=rgba[y, x, :3].tolist(), pixels=int(ridge.sum()),
                             selected=int(recolored[ridge].sum())), missingPitch=no_pitch,
                missingNormal=dict(xy=[tx, ty], yes=int(result.yes.sum()), unknown=int(result.unknown.sum()),
                                   diagnostic=diagnose('INCOMPLETE', lambda: result.complete(partial))))


def save(image, path):
    with path.open('xb') as stream:
        image.save(stream, format='PNG')


def render_density(base, out, model, source, surface, finish, parts, density, report, previous):
    key = f'{model}-{density}'
    stats = report['measurements'][key] = {}
    grid, stats['grid'] = measure(lambda: Grid(surface, density, finish))
    owners = parts.map(grid)
    expected = EXPECTED[key]
    reference, stats['reference'] = measure(lambda: main_slope(grid))
    reference_count = int(reference.sum())
    first = None
    for period in PERIODS:
        stem = f'{model}-{period}-{density}'
        indices = grid.indices(period == 'night', **DEFAULT['lighting'])
        image = parts.image(indices, owners, DEFAULT, period)
        rgba = np.asarray(image)
        if model == 'shop':
            with Image.open(base / 'shop' / f'{stem}.png') as original:
                difference = int(np.count_nonzero(np.any(np.asarray(original.convert('RGBA')) != rgba, axis=2)))
            check(difference == 0, stem + ' original RGBA mismatch')
            report['checks'][stem + '/baseRGBA'] = difference
        view = Pixels(grid, rgba, f'{stem}@{source}')
        selection, query_stats = measure(lambda: evaluate(RULE, view))
        mask = selection.complete(view)
        diff = mask ^ reference
        counter = evaluate(WRONG, view).complete(view)
        samples = view.samples(expected, mask, counter)
        if diff.any():
            y, x = np.argwhere(diff)[0]
            raise ValueError((stem, int(diff.sum()), int(x), int(y), grid.names[grid.node[y, x]],
                              grid.index[y, x], grid.normal[y, x], grid.edge[1][y, x]))
        row = dict(model=model, period=period, density=density, expected=reference_count, selected=int(mask.sum()),
                   difference=int(diff.sum()), view=view.name, image=stem+'.png',
                   kind=view.kind, status='complete', unknown=int(selection.unknown.sum()))
        _, png_stats = measure(lambda: save(image, out / row['image']))
        stats[period] = dict(query=query_stats, png=png_stats)
        if first is None:
            first = selection
            report['samples'][key] = samples
            checks = report['checks'][key] = controls(view, selection, expected)
            checks['wrongExtra'] = int(np.count_nonzero(counter & ~mask))
            if previous is not None:
                checks['staleDensity'] = diagnose('STALE', lambda: previous.complete(view))
        else:
            checks['dayNightDifference'] = int(np.count_nonzero(first.yes ^ mask))
            check(not checks['dayNightDifference'], stem + ' day/night mismatch')
            checks['stalePeriod'] = diagnose('STALE', lambda: first.complete(view))
        for field, data in (('mask', mask), ('diff', diff), ('wrong', counter)):
            row[field] = f'{stem}-{field}.png'
            save(Image.fromarray(data.astype('u1') * 255), out / row[field])
        report['frames'].append(row)
    return first


def run(base, out):
    report = dict(cases=[], diagnostics={}, checks={}, frames=[], measurements={}, samples={},
                  capabilities=DOMAINS, rule=ROOF,
                  wrongRule=MATERIAL_ONLY, projections={}, camera=VIEW.tolist())
    conformance(report)
    for model, folder in [('shop', PIXEL), ('steep', base / 'steep')]:
        path = folder / f'{model}.glb'
        recipe = path.with_suffix('.json')
        digest = sha256(path.read_bytes())
        digest.update(recipe.read_bytes())
        digest.update(VIEW.tobytes())
        source = digest.hexdigest()
        finish = load_finish(recipe)
        surface, stats = measure(lambda: Surface(path))
        report['projections'][model] = dict(surface=stats, run=finish.roof.run, rise=finish.roof.rise)
        parts = Parts(surface, finish)
        previous = None
        for density in (16, 24):
            previous = render_density(base, out, model, source, surface, finish, parts, density, report, previous)
        del surface, previous
    with (out / 'roof.json').open('x', encoding='utf-8') as stream:
        json.dump(report, stream, ensure_ascii=False, indent=2, allow_nan=False)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base', type=Path)
    parser.add_argument('out', type=Path)
    args = parser.parse_args()
    run(args.base, args.out)
