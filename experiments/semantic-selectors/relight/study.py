"""Re-evaluate the retained entrances without writing to a renderer, model or painting."""
import argparse
from copy import deepcopy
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
sys.dont_write_bytecode = True
sys.path[:0] = [str(ROOT / 'tools/asset-pipelines/pixel-b'), str(HERE.parent / 'entrances')]

import run as prior
import witness
import replay
from lighting import (Controls, Lighting, REASON, FIXTURE, OPENING, RETAIN, WEAK,
                      bind_links, decide, permitted, supports)
from looks import Parts
from openings import QUERIES, NightView, Receivers, bounds, measure
from paint import Grid
from raster import Surface
from render import load_finish
from selection_query import bind, evaluate, load, require
from selection_ticket import signature


OLD = Path('test-results/semantic-selectors/entrance-final/evidence.json')
ANNOTATIONS = Path('experiments/semantic-selectors/entrances/openings.json')
SCENARIOS = {'off': '关闭原灯', 'raised': '原灯抬高 0.8 m', 'clear': '移除环境遮蔽',
             'straight': '门缝不向两侧扩散', 'dark': '反射与扇形落光归零'}
COLORS = ['000000', '87baff', '59e0b8', 'fed17c', '8290aa', 'aa87ee', 'ff7895']
DIFF = ['000000', '59e0b8', 'ff7895', 'fed17c']


def inputs():
    hashes = prior.sources()
    for path in [OLD, replay.BOOK / 'scallops.py', *(p.relative_to(ROOT) for p in HERE.iterdir()
                                                 if p.suffix in ('.py', '.html', '.json'))]:
        with path.open('rb') as stream:
            hashes[path.as_posix()] = file_digest(stream, 'sha256').hexdigest()
    return hashes


def png(out, name, array, colors=None):
    if array.dtype == np.bool_:
        array = np.multiply(array, 255, dtype='u1')
    image = Image.fromarray(array)
    if colors:
        image.putpalette(bytes.fromhex(''.join(colors)))
        image.info['transparency'] = 0
    image.save(out / name)
    return name


def difference(out, name, actual, reference, grid):
    more, less = actual & ~reference, reference & ~actual
    pixels = np.zeros(actual.shape, 'u1')
    pixels[actual] = 1
    pixels[more] = 2
    pixels[less] = 3
    return dict(image=png(out, name+'.png', pixels, DIFF), extra=prior.count(more), missed=prior.count(less),
                extraByNode=prior.partition(grid, more), missedByNode=prior.partition(grid, less))


def delta(current, baseline):
    return dict(gained=prior.count(current & ~baseline), lost=prior.count(baseline & ~current))


def reject_cases(checks, profile):
    def check(name, expected, patch):
        invalid = deepcopy(profile)
        patch(invalid['links'])
        prior.reject(checks, name, expected, lambda: bind_links(invalid))

    check('缺少踏面关系', 'MISSING', lambda links: links.pop())
    check('重复指定踏面灯光', 'AMBIGUOUS', lambda links: links.append(links[-1]))
    check('无法识别的灯光', 'UNSUPPORTED', lambda links: links[-1].update(field='unbound'))
    check('缺少原灯取舍', 'MISSING', lambda links: links[-1].pop('lamps'))
    check('无效的衰减', 'INVALID', lambda links: links[-1].update(depth=float('nan')))
    check('扇形边缘宽度为零', 'INVALID', lambda links: links[-1].update(penumbra=0))
    check('遮蔽超出范围', 'INVALID', lambda links: links[-1].update(occlusion=1.1))
    prior.reject(checks, '未知的灯强', 'INVALID', lambda: Controls(fixtures=float('inf')))
    prior.reject(checks, '负的灯强', 'INVALID', lambda: Controls(fixtures=-1))
    lamp = np.array([.2, .3, .1, .3])
    signal = np.array([.2, .2, .1, .4])
    for policy, values in [('protect', [RETAIN, RETAIN, WEAK, OPENING]), ('include', [OPENING, OPENING, WEAK, OPENING])]:
        result = decide(signal, lamp, {'min': .1, 'lamps': policy})
        require(np.array_equal(result, values), policy, 'fixture wins ties when protected and threshold is strict')
    checks.append(dict(name='同强与阈值边界', code='OK', detail='保留原灯时同强归原灯，等于最低阈值时不进入新范围。'))


def variations(grid, structure, anchors, spec, links, engine, reference, key, stone):
    for name in SCENARIOS:
        if name in ('off', 'raised', 'clear'):
            variant = replay.altered(grid, name)
            if name == 'off':
                codes = engine.evaluate('night', Controls(fixtures=0))
            else:
                codes = Lighting(variant, structure, anchors, spec['windows'], links).evaluate('night')
            oracle = (replay.book(variant, stone, reference['expected']) if stone is not None else
                      replay.hall(variant, witness.MODELS[key], reference['base']))
        else:
            controls = Controls(spread=0) if name == 'straight' else Controls(opening=0)
            codes, oracle = engine.evaluate('night', controls), None
        yield name, permitted(codes), oracle


def evaluate_pair(out, report, old, key, grid, spec, profile, anchors, rules, stone, tracking):
    prefix = f'{key}-{grid.ppm}'
    original = Receivers(grid, spec, anchors)
    candidates = supports(grid, original, spec, profile['extraReturns'])
    links = bind_links(profile)
    engine = Lighting(grid, candidates, anchors, spec['windows'], links)
    ref = witness.inspect(key, grid, witness.MODELS[key])
    if stone is not None:
        recorded = replay.book(grid, stone, ref['expected'])
        for k, mask in recorded.items():
            require(np.array_equal(mask, ref['expected'][k]), prefix+'/'+k, 'old warm stone palette matches retained eligibility')
    changed = np.any(ref['base'] != ref['night'], axis=2)
    protected = {**ref['protected'], **ref['excluded'], 'outside': grid.edge[0] | grid.edge[1]}
    forbidden = np.logical_or.reduce(list(protected.values()))
    geometry = NightView(grid, candidates, prefix+'-receivers', 'night')
    support = {k: evaluate(rule, geometry).complete(geometry) for k, rule in rules.items()}
    combined = np.logical_or.reduce(list(support.values()))
    require(prior.count(combined) == sum(map(prior.count, support.values())), prefix, 'disjoint structural targets')
    require(not (combined & forbidden).any(), prefix, 'protected surfaces excluded before lighting')
    for period in ('day', 'night'):
        tag = prefix+'-'+period
        before = old[key, grid.ppm, period]
        day = period == 'day'
        view = NightView(grid, original, tag, period)
        outcome = engine.evaluate(period)
        allowed = permitted(outcome)
        require(not (allowed & ~combined).any(), tag, 'lighting cannot escape structural candidates')
        require(np.array_equal(outcome > 0, np.zeros_like(combined) if day else combined), tag, 'one decision per candidate')
        masks = {k: area & allowed for k, area in support.items()}
        image = png(out, tag+'.png', ref['day' if day else 'base'])
        row = dict(key=key, label=before['label'], density=grid.ppm, period=period, image=image, items={},
                   protected={name: prior.count(area & allowed) for name, area in protected.items()})
        for target, mask in masks.items():
            base = evaluate(rules[target], view).complete(view)
            previous = before['items'][target]
            require(sha256(base).hexdigest() == previous['digest'], tag, 'reproduction of preceding selection', 'STALE')
            expected = np.zeros_like(mask) if day else ref['expected'][target]
            part = tag+'-'+target
            surface = support[target]
            require(not (expected & ~surface).any(), part, 'every reference sample has a receiver')
            require(not (mask & ~expected & changed).any(), part, 'no other painted region selected')
            prior_diff = difference(out, part+'-prior', base, expected, grid)
            require(all(prior_diff[n] == previous[n] for n in ('extra', 'missed')), part, 'same reference as prior study')
            diff = difference(out, part+'-diff', mask, expected, grid)
            reasons = np.where(surface, outcome, 0).astype('u1', copy=False)
            totals = np.bincount(reasons.ravel(), minlength=len(REASON))
            item = dict(count=prior.count(mask), candidate=prior.count(surface), eligible=prior.count(expected),
                        changed=prior.count(changed & expected), missedChanges=prior.count(changed & expected & ~mask),
                        priorCount=prior.count(base), prior=prior_diff, current=diff, reasons=totals[1:].tolist(),
                        assignments=candidates.reasons(mask), variants={},
                        scope=png(out, part+'-scope.png', mask), reference=png(out, part+'-reference.png', expected),
                        surface=png(out, part+'-surface.png', surface.astype('u1'), COLORS[:2]),
                        decisions=png(out, part+'-decisions.png', reasons, COLORS))
            row['items'][target] = item
        report['frames'].append(row)
        if day:
            continue
        if key in ('normal', 'wide'):
            tracking[key, grid.ppm] = prior.tracking_parts(candidates, masks, anchors[0])
        if key == 'normal' and grid.ppm == 16:
            prior.reject(report['checks'], '缺少原灯锚点', 'MISSING', lambda: Lighting(
                replay.altered(grid, 'off'), candidates, anchors, spec['windows'], links))
            prior.reject(report['checks'], '未知时段', 'INVALID', lambda: engine.evaluate('dusk'))
            prior.reject(report['checks'], '受光关系引用旧视图', 'STALE', lambda: evaluate(rules['entry'], geometry).complete(view))
            lamp = signature([profile, grid.finish.lights, vars(Controls())])
            prior.reject(report['checks'], '修改灯位后使用旧预览', 'STALE', lambda: require(
                lamp == signature([profile, replay.altered(grid, 'raised').finish.lights, vars(Controls())]),
                'preview', 'same light positions', 'STALE'))
        for name, varied, oracle in variations(grid, candidates, anchors, spec, links, engine, ref, key, stone):
            require(not (varied & ~combined).any(), name, 'all light changes stay inside allowed receiver families')
            if name == 'straight':
                require(not (varied & ~allowed).any(), name, 'narrower fan cannot gain receivers')
            if name == 'dark':
                require(not (varied & ~allowed).any(), name, 'removing bounce cannot light new surfaces')
            if name == 'off':
                for i, (_, _, role) in enumerate(candidates.parts, 1):
                    faces = candidates.codes == i
                    policy = links[role].get('lamps')
                    if policy == 'include':
                        require(not (faces & varied & ~allowed).any(), role, 'switching off supplementary lamps cannot add light')
                    elif policy == 'protect':
                        require(not (faces & allowed & ~varied).any(), role, 'switching off existing lamps cannot exclude more')
                    else:
                        require(not (faces & (varied ^ allowed)).any(), role, 'unlinked fixtures have no effect')
            for target, area in support.items():
                baseline = masks[target]
                selection = varied & area
                if target == 'glass':
                    require(np.array_equal(selection, baseline), name, 'pane glass selection remains independent')
                details = delta(selection, baseline)
                if oracle is not None:
                    details['replayExtra'] = prior.count(selection & ~oracle[target])
                    details['replayMissed'] = prior.count(oracle[target] & ~selection)
                if details['gained'] or details['lost']:
                    overlay = np.zeros_like(outcome)
                    overlay[selection & ~baseline] = 1
                    overlay[baseline & ~selection] = 2
                    details['image'] = png(out, f'{tag}-{target}-{name}.png', overlay, [DIFF[0], DIFF[1], DIFF[2]])
                    details['byNode'] = prior.partition(grid, selection ^ baseline)
                row['items'][target]['variants'][name] = details
        require(np.array_equal(engine.evaluate('night'), outcome), tag, 'restoring controls restores every reason')
        print(prefix, [(k, v['candidate'], v['count'], v['current']['extra'], v['current']['missed'])
                       for k, v in row['items'].items()], flush=True)


def audit(out, batch):
    before = inputs()
    witness.verify()
    baseline = load(OLD)
    specs, profiles = load(ANNOTATIONS), load(HERE / 'relations.json')
    require(baseline['queries'] == QUERIES and specs == baseline['annotations'], 'baseline', 'same semantic experiment', 'STALE')
    frames = {(row['key'], row['density'], row['period']): row for row in baseline['frames']}
    report = dict(batch=batch, queries=QUERIES, profiles=profiles, reasons=list(REASON[1:]), colors=COLORS[1:],
                  scenarios=SCENARIOS, frames=[], checks=[], inputs=before)
    reject_cases(report['checks'], profiles['hall'])
    rules = {q['id']: bind(q['rule']) for q in QUERIES}
    tracking = {}
    finishes = {'book': load_finish(prior.PIPE / 'shop.json'), 'hall': prior.HALL}
    for key, model in witness.MODELS.items():
        reference = baseline['sources'][key]
        annotation = reference['annotation']
        spec, profile, finish = specs[annotation], profiles[annotation], finishes[annotation]
        require(prior.fingerprint(model, spec, QUERIES, before) == reference['fingerprint'], key, 'unchanged sample', 'STALE')
        solids = bounds(model)
        anchors = measure(solids, spec)
        if key == 'normal':
            prior.invalid_annotations(solids, spec, report['checks'])
        surface = Surface(model)
        parts = Parts(surface, finish) if finish.parts else None
        for density in prior.DENSITIES:
            grid = Grid(surface, density, finish)
            stone = parts.map(grid) == parts.ids.index('stone') if parts else None
            evaluate_pair(out, report, frames, key, grid, spec, profile, anchors, rules, stone, tracking)
        del surface, grid, parts
    report['tracking'] = [prior.track(d, tracking['normal', d], tracking['wide', d]) for d in prior.DENSITIES]
    cases = [item for frame in report['frames'] for item in frame['items'].values()]
    report['summary'] = {kind: dict(extra=sum(v[kind]['extra'] for v in cases), missed=sum(v[kind]['missed'] for v in cases),
                         exact=sum(not (v[kind]['extra'] or v[kind]['missed']) for v in cases)) for kind in ('prior', 'current')}
    variants = [v for item in cases for v in item['variants'].values()]
    replays = [v for v in variants if 'replayExtra' in v]
    require(len(cases) == 36 and len(replays) == 54, 'study', 'full day/night matrix and three alternate inputs')
    for name in SCENARIOS:
        require(any(item['variants'][name]['gained'] or item['variants'][name]['lost'] for item in cases if item['variants']),
                name, 'at least one observable difference')
    report['summary'].update(replays=len(replays), replayExact=sum(not (v['replayExtra'] or v['replayMissed']) for v in replays),
                             interventions=len(variants), unchangedInputs=len(before))
    require(before == inputs(), 'sources', 'unchanged baseline, models, studies and paintings', 'STALE')
    data = json.dumps(report, ensure_ascii=False, allow_nan=False, indent=2)
    (out / 'evidence.json').write_text(data+'\n', encoding='utf8')
    page = (HERE / 'report.html').read_text(encoding='utf8').replace('/*EVIDENCE*/', data.replace('<', '\\u003c'))
    (out / 'index.html').write_text(page, encoding='utf8')
    print(report['summary'], report['tracking'])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('batch')
    batch = parser.parse_args().batch
    os.chdir(ROOT)
    if not re.fullmatch('[A-Za-z0-9][A-Za-z0-9_-]*', batch):
        parser.error('Choose a simple batch ID')
    stage = Path('.local/semantic-selectors') / batch
    final = Path('test-results/semantic-selectors') / batch
    if stage.exists() or final.exists():
        parser.error('Choose a new batch ID')
    stage.mkdir(parents=True)
    audit(stage, batch)
    final.parent.mkdir(parents=True, exist_ok=True)
    stage.rename(final)
    print(final / 'index.html')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf8')
    main()
