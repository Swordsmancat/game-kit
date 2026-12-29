"""Rehearse local night revisions with production receipts. Publish one new, isolated batch."""
import argparse
from hashlib import file_digest
import json
import os
from pathlib import Path
import platform
import re
import subprocess
import sys

import numpy as np
import PIL
import scipy

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
RELIGHT = HERE.parent / 'relight'
ENTRANCES = HERE.parent / 'entrances'
sys.dont_write_bytecode = True
sys.path[:0] = [str(ROOT/'tools/asset-pipelines/pixel-b'), str(ENTRANCES), str(RELIGHT)]

import run as geometry
import witness
from evidence import OLD, check_pair, compare_windows
from openings import QUERIES, measure
from rounds import PIPE, Source, lit, rounds, write
from selection_query import load, require
from selection_ticket import publish

AUDIT = PIPE.parent / 'audit_pixel_craft.mjs'


def inputs(prior):
    manifest = geometry.sources()
    paths = {AUDIT, OLD/'evidence.json', PIPE.parent/'vendor/codixel/core/pixel.js', *witness.MODELS.values()}
    for folder in (HERE, RELIGHT):
        paths.update(p.relative_to(ROOT) for p in folder.iterdir() if p.suffix in ('.py', '.json', '.html', '.mjs'))
    for family in ('shop', 'hall'):
        paths.update((PIPE / f'{family}.json', PIPE / f'{family}-night.json'))
    for model in witness.MODELS.values():
        paths.update(lit(model).glob('*.*'))
    for row in prior['frames']:
        for item in row['items'].values():
            paths.update(OLD/item[k] for k in ('scope', 'reference'))
    for path in sorted(paths):
        if path.as_posix() not in manifest:
            with path.open('rb') as stream:
                manifest[path.as_posix()] = file_digest(stream, 'sha256').hexdigest()
    return manifest


def craft(out, frames):
    script = f"""
        import {{ auditPixelCraft }} from './{AUDIT.as_posix()}';
        const reports = process.argv.slice(1).map(path => auditPixelCraft(path, {{role:'architecture',checkSpecks:true}}));
        console.log(JSON.stringify({{node:process.version,reports}}));
    """
    samples = [item for frame in frames for item in (frame, frame['bounded'])]
    paths = [item['after'] for item in samples]
    data = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', script, *(out/p for p in paths)]))
    for item, result in zip(samples, data['reports'], strict=True):
        result['target'] = item['after']
        item['colors'] = result['frames'][0]['uniqueColors']
        item['issues'] = [issue['code'] for issue in result['issues']]
        if not result['passed'] and (item['after'].startswith('palette/') or item['issues'] != ['COLOR_BLOAT']):
            raise ValueError(result)
    write(out/'craft.json', data)
    return sum(not f['issues'] for f in frames), sum(not f['bounded']['issues'] for f in frames)


def study(out, batch):
    witness.verify()
    previous = load(OLD/'evidence.json')
    before = inputs(previous)
    specs = load(ENTRANCES/'openings.json')
    profiles = load(RELIGHT/'relations.json')
    require(previous['queries'] == QUERIES and profiles == previous['profiles'], 'study', 'same rules and lighting', 'STALE')
    prior = {(f['key'], f['density'], f['period']): f for f in previous['frames']}
    report = dict(batch=batch, inputs=before, versions=dict(python=platform.python_version(), numpy=np.__version__,
                  pillow=PIL.__version__, scipy=scipy.__version__), styles=load(HERE/'styles.json'),
                  sources={}, protection={}, frames=[], checks=[])
    report['ramps'] = load(HERE/'ramps.json')
    report['swatches'] = load(lit(witness.MODELS['book'])/'look.json')['palette']
    write(out/'ramps.json', dict(palette=report['swatches'], indices=report['ramps']))
    tracking = {}
    for key, model in witness.MODELS.items():
        group = 'book' if key == 'book' else 'hall'
        family = 'shop' if key == 'book' else 'hall'
        source = Source.open(model, family)
        spec = specs[group]
        anchors = measure(source.surface.bounds, spec)
        print(key, 'preview and apply', flush=True)
        tickets = rounds(source, out, key, family, report['styles'], report['checks'])
        report['sources'][key] = dict(model=model.as_posix(), recipe=source.recipe.as_posix(), source=source.source,
                                      base=lit(model).as_posix(), tickets={k: v['digest'] for k, v in tickets.items()})
        for density in geometry.DENSITIES:
            tracking[key, density] = check_pair(out, report, key, source, density, tickets, spec, anchors, profiles[group], prior)
        del source
    report['tracking'] = []
    for k in geometry.DENSITIES:
        regular, bounded = (compare_windows(k, a, b) for a, b in zip(tracking['normal', k], tracking['wide', k], strict=True))
        require(regular == bounded, str(k), 'same gained and lost samples with either palette')
        report['tracking'].append(regular)
    frames = report['frames']
    expected = {(k, d, p, s) for k in witness.MODELS for d in geometry.DENSITIES for p in ('day', 'night')
                for s in ('glass', 'entry', 'warm', 'side') if k != 'book' or s != 'side'}
    require(len(frames) == len(expected) and {(f['key'], f['density'], f['period'], f['step']) for f in frames} == expected,
            'frames', 'complete review matrix')
    passed, bounded_passed = craft(out, frames)
    require(before == inputs(previous), 'inputs', 'all source files unchanged', 'STALE')
    report['summary'] = dict(inputs=len(before), frames=len(frames), craftPassed=passed, boundedPassed=bounded_passed,
                             rejected=len(report['checks']),
                             rounds=sum(len(v['tickets']) for v in report['sources'].values()),
                             **{k: sum(f[k] for f in frames) for k in ('outside', 'alpha', 'protected', 'undo')})
    write(out/'evidence.json', report)
    page = (HERE/'report.html').read_text(encoding='utf8')
    data = json.dumps(report, ensure_ascii=False, allow_nan=False).replace('<', '\\u003c')
    (out/'index.html').write_text(page.replace('/*EVIDENCE*/', data), encoding='utf8')
    print(report['tracking'], report['summary'], flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('batch')
    batch = parser.parse_args().batch
    if not re.fullmatch('[A-Za-z0-9][A-Za-z0-9_-]*', batch):
        parser.error('Choose a simple batch ID')
    os.chdir(ROOT)
    final = Path('test-results/semantic-selectors') / batch
    with publish(final) as stage:
        study(stage, batch)
    print(final / 'index.html')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf8')
    main()
