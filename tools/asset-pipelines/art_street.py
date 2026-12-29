"""Offline, top-down selector-map review. All coordinates are in map units."""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import subprocess


_HERE = Path(__file__).with_name('street')


def register(commands):
    parser = commands.add_parser('street', help='walk a selector-map and review navigation and occlusion changes offline')
    parser.add_argument('--before', type=Path, help='selector-map JSON (omit all inputs for the ferry district)')
    parser.add_argument('--plan', type=Path, help='terrain, foot radius, spawn, entity footprints and goals JSON')
    parser.add_argument('--after', type=Path, action='append', default=[], help='repeat for a map or selector-map edit preview relative to --before')
    parser.add_argument('--radius', type=float, help='override the plan foot radius on every map')
    parser.add_argument('--out', required=True, type=Path, help='new output directory')
    parser.set_defaults(art_handler=_run)


def _read(path):
    value = json.loads(path.read_text(encoding='utf-8-sig'))
    if not isinstance(value, dict):
        raise ValueError(f'{path}: expected a JSON object')
    return value


def _input(path):
    value = _read(path)
    data = value.get('data', value)
    if not isinstance(data, dict):
        raise ValueError(f'{path}: expected selector-map data')
    return data.get('map', data.get('preview', data))


def _project(before, edits):
    proc = subprocess.run(['node', str(_HERE / 'selector.mjs')], input=json.dumps([before, *edits], allow_nan=False),
                          capture_output=True, encoding='utf-8')
    if proc.returncode:
        raise ValueError(f'selector-map: {proc.stderr.strip()}')
    return json.loads(proc.stdout)


def _run(args: argparse.Namespace) -> dict:
    if args.out.exists():
        raise ValueError('--out must be a new directory')
    if bool(args.before) != bool(args.plan) or args.after and not args.before:
        raise ValueError('Provide --before and --plan together before adding --after candidates')
    if args.before:
        before, edits, plan = _input(args.before), [_input(path) for path in args.after], _read(args.plan)
        labels = ['改前', *(path.stem for path in args.after)]
    else:
        from street.ferry import example
        before, edits, plan = example()
        labels = ['原街区', '摊车堵桥', '树冠长大']
    if args.radius is not None:
        plan['radius'] = args.radius
    maps = [before, *_project(before, edits)]

    from street.navigation import Grid, changes, inspect
    from street.paint import render, player_atlas
    from street.review import page, save_image

    grid = Grid(before, plan)
    for scene in maps[1:]:
        if scene['board'] != before['board']:
            raise ValueError('Candidates must have the same board as --before')
    known = {row['id'] for scene in maps for row in scene['rows']}
    unknown = grid.bodies.keys() - known
    if unknown:
        raise ValueError(f'Unknown bodies in plan: {sorted(unknown)}')
    for scene in maps:
        for row in scene['rows']:
            grid.box(row)
    args.out.mkdir(parents=True)

    def write(name, data):
        (args.out / name).write_text(json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + '\n', encoding='utf-8')

    write('plan.json', plan)
    reports, views = [], []
    atlas = player_atlas()
    for i, (scene, label) in enumerate(zip(maps, labels)):
        stem = f'candidate-{i}' if i else 'before'
        write(stem + '.json', scene)
        terrain, layers = render(scene, grid)
        state = inspect(scene, grid, layers)
        if i == 0:
            baseline = state
        delta = changes(baseline, state)
        reports.append(dict(label=label, map=stem + '.json', **state.report, changes=delta))
        views.append(save_image(args.out, stem, terrain, layers, grid, state, baseline, atlas))
    report = dict(title=plan.get('title', '街区踏查'), radius=grid.radius, step=grid.step, spawn=plan['spawn'],
                  grid=[grid.cols, grid.rows], origin=[grid.x[0], grid.y[0]], maps=reports)
    write('report.json', report)
    page(args.out, _HERE / 'review.html', views, report, atlas, grid)
    return dict(out=str(args.out), index=str(args.out / 'index.html'), report=str(args.out / 'report.json'),
                maps=[dict(map=r['map'], ok=r['ok'], unreachable=[g['id'] for g in r['goals'] if not g['reachable']],
                           changes=r['changes']) for r in reports])
