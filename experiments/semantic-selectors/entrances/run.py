"""Compare semantic night selections with the retained book and two hall studies."""
import argparse
from hashlib import file_digest, sha256
import json
import os
from pathlib import Path
import re
import sys

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
PIPE = Path('tools/asset-pipelines/pixel-b')
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / PIPE))

from finishes import HALL
from openings import GLASS, QUERIES, NightView, Receivers, bounds, measure
from paint import Grid
from raster import Surface, VIEW
from render import load_finish
from selection_query import Diagnostic, bind, evaluate, load, require
from selection_ticket import signature
import witness


LABELS = {'book': '月叶书店', 'normal': '钟塔礼堂 · 原窗', 'wide': '钟塔礼堂 · 宽窗'}
DENSITIES = (16, 24)


def sources():
    files = witness.files() | set(PIPE.glob('*.py')) | {PIPE.parent / 'selection/contract.json'}
    files.update(p.relative_to(ROOT) for p in HERE.iterdir() if p.suffix in ('.json', '.py', '.html'))
    hashes = {}
    for path in sorted(files):
        with path.open('rb') as stream:
            hashes[path.as_posix()] = file_digest(stream, 'sha256').hexdigest()
    return hashes


def count(mask):
    return int(np.count_nonzero(mask))


def reject(checks, label, code, action):
    try:
        action()
    except Diagnostic as error:
        if error.code != code:
            raise
        checks.append(dict(name=label, code=code, detail=f'{error.path} · {error.expected}'))
    else:
        raise ValueError(f'{label} 应拒绝，却接受了输入')


def invalid_annotations(solids, spec, checks):
    def probe(name, code, **changes):
        broken = dict(spec, windows={**spec['windows'], **changes})
        reject(checks, name, code, lambda: measure(solids, broken))

    reject(checks, '缺失整份标注', 'MISSING', lambda: measure(solids, None))
    first, middle, last = spec['windows']['bays']
    probe('缺失窗台标注', 'MISSING', bays=[first, {k: v for k, v in middle.items() if k != 'sill'}, last])
    probe('失效的窗头锚点', 'INVALID', head=['crossbar0_99', 'min'])
    probe('重复窗洞', 'AMBIGUOUS', bays=[first, middle, middle])
    probe('遗漏中窗整组标注', 'MISSING', bays=[first, last])
    probe('窗台错配到邻窗', 'INVALID', bays=[dict(first, sill=middle['sill']), dict(middle, sill=first['sill']), last])
    probe('标错墙面朝向', 'INVALID', front='+X')


def partition(grid, mask):
    ids, counts = np.unique(grid.node[mask], return_counts=True)
    return {grid.names[i]: int(n) for i, n in zip(ids, counts)}


def compare(out, tag, key, grid, mask, expected, protected, changed, receivers):
    actual_path, ref_path = (f'{tag}-{key}-{suffix}.png' for suffix in ('mask', 'reference'))
    for dest, pixels in ((actual_path, mask), (ref_path, expected)):
        Image.fromarray(np.multiply(pixels, 255, dtype='u1')).save(out / dest)
    extra, missed = mask & ~expected, expected & ~mask
    reasons = receivers.reasons(mask)
    require(sum(r['count'] for r in reasons) == count(mask), tag, 'reason for each hit')
    return dict(mask=actual_path, expected=ref_path, count=count(mask), eligible=count(expected),
                extra=count(extra), missed=count(missed), protected=count(mask & protected), reasons=reasons,
                extraByNode=partition(grid, extra), missedByNode=partition(grid, missed),
                changedInReference=count(expected & changed), missedChanges=count(missed & changed),
                hitsOnOtherChanges=count(extra & changed), digest=sha256(mask).hexdigest())


def tracking_parts(receivers, selected, bays):
    middle = bays[1]['group']
    other = [b['group'] for b in bays if b['group'] != middle]
    return dict(glass=selected['glass'] & receivers.mask(['pane'], [middle]),
                side=selected['side'] & receivers.mask(['return'], [middle]),
                sill=selected['side'] & receivers.mask(['sill'], [middle]),
                other=(selected['glass'] | selected['side']) & receivers.mask(['pane', 'return', 'sill'], other),
                entry=selected['entry'])


def track(density, normal, wide):
    row = dict(density=density)
    for part, old in normal.items():
        new = wide[part]
        gained, lost = count(new & ~old), count(old & ~new)
        if part in ('entry', 'other'):
            require(gained == lost == 0, part, 'unchanged non-middle receivers')
        elif part == 'side':
            require(gained and lost, part, 'inward faces moved with middle bay')
        else:
            require(gained > 0, part, 'middle aperture expansion')
        row[part] = dict(gained=gained, lost=lost)
    return row


def controls(grid, visible, expected):
    # Deliberately overbroad alternatives, evaluated against the same reference.
    coarse = dict(glass=grid.material(*GLASS), side=grid.material('ivory', 'honey', 'lime', 'shade'),
                  entry=grid.role('East_Portal_'))
    return {k: dict(extra=count(visible & area & ~expected[k]), missed=count(expected[k] & ~area))
            for k, area in coarse.items()}


def frame_pair(out, study, key, grid, spec, anchors, rules, previews, tracking):
    model = witness.MODELS[key]
    prefix = f'{key}-{grid.ppm}'
    bays, portal = anchors
    receivers = Receivers(grid, spec, anchors)
    proof = witness.inspect(key, grid, model)
    changed = np.any(proof['base'] != proof['night'], axis=2)
    spill = proof['expected']['side'] | proof['expected']['entry']
    visible = ~grid.edge[0] & ~grid.edge[1]
    protected = {**proof['protected'], **proof['excluded'], 'outside': ~visible}
    forbidden = np.logical_or.reduce(list(protected.values()))
    empty = np.zeros_like(visible)
    for period in ('night', 'day'):
        night = period == 'night'
        tag = f'{prefix}-{period}'
        view = NightView(grid, receivers, tag, period)
        results = {k: evaluate(rule, view) for k, rule in rules.items()}
        selected = {k: result.complete(view) for k, result in results.items()}
        image = proof['base' if night else 'day']
        filename = tag + '.png'
        Image.fromarray(image).save(out / filename)
        items = {}
        union = np.zeros_like(visible)
        for target, mask in selected.items():
            require(mask.any() == night, tag+'/'+target, 'night hits and empty day')
            require(not (union & mask).any(), tag, 'mutually exclusive intents')
            union |= mask
            ref = proof['expected'][target] if night else empty
            items[target] = compare(out, tag, target, grid, mask, ref, forbidden, changed if night else empty, receivers)
        guards = {k: dict(visible=count(v & ~grid.edge[0]), hits=count(union & v)) for k, v in protected.items()}
        require(not (union & forbidden).any(), tag, f'no protected hits: {guards}')
        require(not (selected['glass'] & spill).any(), tag, 'glass isolated from existing spill')
        require(not (selected['side'] & proof['expected']['entry']).any(), tag, 'no wrap around corner')
        require(not (selected['entry'] & grid.role(spec['windows']['family'])).any(), tag, 'portal only')
        row = dict(key=key, label=LABELS[key], period=period, density=grid.ppm, image=filename,
                   anchors=[*bays, portal], items=items, protectedRegions=guards)
        if night:
            row['excluded'] = {k: dict(eligible=count(v), changed=count(v & changed)) for k, v in proof['excluded'].items()}
            row['historicalChanges'] = count(changed)
            row['existingSpill'] = count(spill & changed)
            row['glassOnExistingSpill'] = count(selected['glass'] & spill & changed)
            row['negativeControls'] = controls(grid, visible, proof['expected'])
            for target, wrong in row['negativeControls'].items():
                require(wrong['extra'] > items[target]['extra'], tag, 'broader unqualified selection leaks')
            if key in ('normal', 'wide'):
                tracking[key, grid.ppm] = tracking_parts(receivers, selected, bays)
            print(tag, '  '.join(f"{k}={v['count']} extra={v['extra']} missed={v['missed']}" for k, v in items.items()), flush=True)
        study['frames'].append(row)
        if key == 'normal' and grid.ppm == 16 and night:
            previews['old'] = results['side']
            reject(study['checks'], '未知受光面', 'UNSUPPORTED', lambda: evaluate(bind(dict(
                QUERIES[1]['rule'], where={'test': ['role', 'eq', 'undefined']})), view))
        elif key == 'normal' and grid.ppm == 16:
            reject(study['checks'], '夜间预览用于白天', 'STALE', lambda: previews['old'].complete(view))
        elif key == 'normal' and night:
            reject(study['checks'], '更换像素密度', 'STALE', lambda: previews['old'].complete(view))
        elif key == 'wide' and night and grid.ppm == 16:
            reject(study['checks'], '换窗后提交旧引用', 'STALE', lambda: previews.pop('old').complete(view))


def fingerprint(model, spec, queries, inputs):
    return signature([inputs[model.as_posix()], spec, queries, VIEW.tolist()])


def audit(out, batch):
    before = sources()
    witness.verify()
    specs = load(HERE / 'openings.json')
    study = dict(title='跨建筑夜间入口选区', batch=batch, queries=QUERIES, annotations=specs,
                 frames=[], checks=[], inputs=before, tracking=[], sources={})
    rules = {q['id']: bind(q['rule']) for q in QUERIES}
    checks, tracking, previews = study['checks'], {}, {}
    shop = load_finish(PIPE / 'shop.json')
    cases = [('book', 'book', shop), ('normal', 'hall', HALL), ('wide', 'hall', HALL)]
    for key, annotation, finish in cases:
        spec, model = specs[annotation], witness.MODELS[key]
        solids = bounds(model)
        anchors = measure(solids, spec)
        if key == 'normal':
            invalid_annotations(solids, spec, checks)
        study['sources'][key] = dict(model=model.as_posix(), annotation=annotation,
            fingerprint=fingerprint(model, spec, QUERIES, before))
        surface = Surface(model)
        for density in DENSITIES:
            grid = Grid(surface, density, finish)
            frame_pair(out, study, key, grid, spec, anchors, rules, previews, tracking)
        del surface, grid
    for density in DENSITIES:
        study['tracking'].append(track(density, tracking['normal', density], tracking['wide', density]))
    middle = {row['key']: row['anchors'][1] for row in study['frames'] if row['key'] != 'book'}
    require(np.isclose(middle['wide']['width']/middle['normal']['width'], 1.2), 'middle', '20% wider')
    # The exported endpoints are float32. Compare the midpoint at the span's
    # precision, since relative tolerance at a zero-centred opening is zero.
    tolerance = np.spacing(np.float32(middle['wide']['width']))
    require(abs(middle['wide']['center'] - middle['normal']['center']) <= tolerance, 'middle', 'fixed center')

    def check_preview(model, spec, queries):
        require(fingerprint(model, spec, queries, before) == study['sources']['normal']['fingerprint'],
                'preview', 'same model, annotations, queries and projection', 'STALE')

    model, spec = witness.MODELS['normal'], specs['hall']
    check_preview(model, spec, QUERIES)
    reject(checks, '旧预览配新模型', 'STALE', lambda: check_preview(witness.MODELS['wide'], spec, QUERIES))
    reject(checks, '更改标注', 'STALE', lambda: check_preview(model, specs['book'], QUERIES))
    reject(checks, '更换查询', 'STALE', lambda: check_preview(model, spec, QUERIES[:1]))
    checks.extend([
        dict(name='昼夜及保护区', code='OK', detail='白天全部为空。屋面、钟面、花窗、装饰、下级台阶及补点等保护范围零命中。'),
        dict(name='仅选玻璃', code='OK', detail='所有夜间样本与原有窗侧、窗台和正门落光零交集。'),
        dict(name='换窗及转角', code='OK', detail='中窗加宽 20%，窗侧和窗台跟随，另外两窗与入口选区逐像素不变。'),
        dict(name='宽泛选择反例', code='OK', detail='仅看玻璃材质、石材或整组门洞都会多选，逐帧计数见 negativeControls。')])
    affected = [q['label'] for q in QUERIES if any(row['items'][q['id']][k] for row in study['frames'] for k in ('extra', 'missed'))]
    exact = [q['label'] for q in QUERIES if q['label'] not in affected]
    study['verdict'] = ('、'.join(exact) + '与参照一致。' if exact else '')
    study['verdict'] += ('、'.join(affected) + '仍有差异，暂不接入改稿。' if affected
                         else '验证仅覆盖当前两栋建筑及固定视角。')
    after = sources()
    require(before == after, 'inputs', 'unchanged study, models, render tools and art', 'STALE')
    checks.append(dict(name='输入只读', code='OK', detail=f'核对 {len(before)} 个输入文件，运行前后 SHA-256 全部相同。'))
    payload = json.dumps(study, ensure_ascii=False, allow_nan=False, indent=2)
    (out / 'evidence.json').write_text(payload+'\n', encoding='utf8')
    html = (HERE / 'report.html').read_text('utf8').replace('/*EVIDENCE*/', payload.replace('<', '\\u003c'))
    (out / 'index.html').write_text(html, encoding='utf8')
    print(study['verdict'], study['tracking'], len(before), 'unchanged inputs')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('batch', help='new study ID')
    batch = parser.parse_args().batch
    if not re.fullmatch('[A-Za-z0-9][A-Za-z0-9_-]*', batch):
        parser.error('Choose a simple batch ID')
    os.chdir(ROOT)
    out = Path('.local/semantic-selectors') / batch
    final = Path('test-results/semantic-selectors') / batch
    if out.exists() or final.exists():
        parser.error('Choose a fresh batch ID')
    out.mkdir(parents=True)
    audit(out, batch)
    final.parent.mkdir(parents=True, exist_ok=True)
    out.rename(final)
    print(final / 'index.html')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
