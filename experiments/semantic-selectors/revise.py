"""Replay the isolated S4 edit, failure and recovery study from a verified first batch."""
import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import sys

sys.dont_write_bytecode = True
from impact import check, inspect_frames
from run import HERE, ROOT, digest, load, snapshot, sources, unchanged

LOCAL = Path('.local/semantic-selectors')
RESULTS = Path('test-results/semantic-selectors')


def dump(path, value):
    with path.open('x', encoding='utf8') as file:
        json.dump(value, file, ensure_ascii=False, indent=2, allow_nan=False)
        file.write('\n')


def live_inputs(base, first):
    return {**sources(), **{(base / name).as_posix(): value for name, value in snapshot(base).items()},
            **{p.as_posix(): digest(p) for pattern in ['*.json', 'shop-*-mask.png'] for p in first.glob(pattern)}}


def guard(base, first, expected):
    unchanged(expected, live_inputs(base, first), 'STALE: source, selection or recipe')


def start(base, first):
    evidence = load(first / 'evidence.json')
    check(evidence['batch'] == first.name, 'First-batch ID mismatch')
    unchanged(evidence['baselineSha256'], snapshot(base), 'STALE: first-batch originals')
    current = live_inputs(base, first)
    for name, expected in evidence['sourceSha256'].items():
        # S4 has its own consumers. Only the input assets, rules, witnesses and renderers
        # must be identical to those used to produce the read-only reference images.
        if name.startswith('experiments/semantic-selectors/') and not name.endswith('.json'):
            continue
        check(current.get(name) == expected, f'STALE: {name} no longer matches {first.name}')
    return current


def validate_checks(lamp, book):
    for key, code in [('empty', 'EMPTY'), ('unique', 'AMBIGUOUS'), ('protected', 'PROTECTED')]:
        check(lamp[key]['code'] == code, f'{key} should reject with {code}')
    for data in [lamp, book]:
        check(data['stale'] and all(c['code'] == 'STALE' and c['before'] != c['after'] for c in data['stale']),
              'Stale selections may not be committed')
    rejected = book['globalWindow']
    check(rejected['code'] == 'SCOPE' and {x['density'] for x in rejected['violations']} == {16, 24},
          'Global illumination must escape the target at both densities')
    for v in rejected['violations']:
        check(v['period'] == 'night' and v['outside'] == sum(v['parts'].values()) > 0 and v['protected'],
              'Expected measured night spill affecting protected parts')


def attempt(base, first, work, final, inputs, recipe, rejected=None):
    """Both consumers stage privately. A single rename is the only publication operation."""
    check(not final.exists(), 'Use an unoccupied batch ID')
    stage = work / 'candidate'
    (stage / 'lamp').mkdir(parents=True)
    (stage / 'book').mkdir()
    path = stage / 'edits.json'
    dump(path, recipe)
    pending = digest(path)
    subprocess.run(['node', '--experimental-strip-types', HERE / 'revise-lights.mjs',
                    base, first, stage / 'lamp', path], check=True)
    lamp = load(stage / 'lamp/report.json')
    check(len(lamp['frames']) == 4, 'First candidate did not finish staging')
    result = subprocess.run([sys.executable, HERE / 'revise_book.py', base, first, stage / 'book', path],
                            stdout=subprocess.PIPE, encoding='utf8')
    if result.returncode == 2:
        reason = json.loads(result.stdout)
        check(not any((stage / 'book').iterdir()), 'Rejected operation wrote candidate files')
        guard(base, first, inputs)
        failure = dict(code=reason['code'], failedCandidate=2, firstStaged=len(lamp['frames']),
                       published=final.exists(), originalUnchanged=True, detail=reason, recipe=recipe)
        dump(work / 'rejection.json', failure)
        return failure
    if result.returncode:
        raise RuntimeError(f'Book consumer exited {result.returncode}: {result.stdout}')
    book = load(stage / 'book/report.json')
    validate_checks(lamp['checks'], book['checks'])
    frames = inspect_frames(base, first, stage, lamp, book)
    check(rejected is not None, 'Protection test unexpectedly succeeded')
    proof = dict(version=1, batch=final.name, first=first.name, inputs=inputs, recipe=recipe, frames=frames,
                 rejected=rejected, lamp=lamp['checks'], book=book['checks'])
    dump(stage / 'revision.json', proof)
    html = (HERE / 'revision.html').read_text('utf8')
    payload = json.dumps(proof, ensure_ascii=False, allow_nan=False).replace('<', '\\u003c')
    (stage / 'index.html').write_text(html.replace('/*REVISION*/', payload), 'utf8')
    check(digest(path) == pending, 'STALE: staged recipe changed after preview')
    guard(base, first, inputs)
    check(not final.exists(), 'Batch created by another process')
    stage.rename(final)
    return proof


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('batch', help='New S4 batch ID')
    parser.add_argument('--first', default='s0-s3-final', help='Verified S0–S3 batch ID')
    args = parser.parse_args()
    if not all(re.fullmatch('[A-Za-z0-9][A-Za-z0-9_-]*', key) for key in (args.batch, args.first)):
        parser.error('Use simple batch IDs')
    os.chdir(ROOT)
    os.environ['PYTHONDONTWRITEBYTECODE'] = '1'
    base, first = LOCAL / args.first / 'base', RESULTS / args.first
    work, final = LOCAL / args.batch, RESULTS / args.batch
    if work.exists() or final.exists():
        parser.error('Choose a new batch ID. Existing batches remain untouched.')
    if not base.is_dir() or not (first / 'evidence.json').is_file():
        parser.error('Run experiments/semantic-selectors/run.py with a fresh ID, then supply that ID via --first')
    inputs = start(base, first)
    recipe = load(HERE / 'edits.json')
    check(recipe['version'] == 1, 'Unsupported revision recipe')
    conflict = {**recipe, 'roof': {**recipe['roof'], 'protect': [*recipe['roof']['protect'], 'roof']}}
    print('Staging a pair with a real protection conflict on candidate 2', flush=True)
    rejected = attempt(base, first, work / 'rejected', final, inputs, conflict)
    check(rejected['code'] == 'PROTECTED' and not rejected['published'], f'Partial publication: {rejected}')
    print('PROTECTED: no candidates published. Checking the accepted pair and continuation', flush=True)
    report = attempt(base, first, work / 'accepted', final, inputs, recipe, rejected)
    check('frames' in report, f'Expected success, got {report}')
    for frame in report['frames']:
        print(frame['step'], frame['period'], frame['density'] or frame['variant'],
              f"changed={frame['changed']}, outside={frame['outside']}, alpha={frame['alpha']}, rollback={frame['rollback']}")
    print(final / 'index.html')


if __name__ == '__main__':
    main()
