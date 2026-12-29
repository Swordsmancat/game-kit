"""Join street maps without changing their selector data or foot collision rules."""
from __future__ import annotations

import argparse
from pathlib import Path


def register(commands):
    parser = commands.add_parser('rooms', help='check adjoining street maps, door seams and swept walking routes')
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument('--example', choices=['ferry'], help='join the ferry district to the quay')
    source.add_argument('--plan', type=Path, help='room placements, street maps, street plans and boundary doors JSON')
    parser.add_argument('--out', type=Path, required=True, help='new output directory')
    parser.set_defaults(art_handler=_run)


def _example():
    from street.ferry import example

    scene, _, plan = example()
    quay = dict(board=dict(width=14, height=12, near=2), rows=[
        dict(id='office', type='building', x=4, y=.5, width=5, height=3, facing='south', marked=False, opaque=True),
        dict(id='crates', type='wall', x=2, y=8, width=3, height=2, facing='south', marked=False, opaque=True),
        dict(id='canal', type='river', x=9, y=8, width=5, height=4, facing='south', marked=False, opaque=False),
    ])
    walk = dict(title='驳船埠', radius=plan['radius'], step=plan['step'], spawn=[7, 6],
                terrain=[dict(surface='cobbles', box=[0, 4.5, 11, 3]), dict(surface='planks', box=[11, 4.5, 3, 3])],
                goals=[dict(id='office', kind='door', entity='office', reach=.85)])
    return dict(rooms=[
        dict(id='ferry', origin=[0, 0], map=scene, plan=plan, doors=[
            dict(id='east', side='east', start=8, width=3, material='cobbles')]),
        dict(id='quay', origin=[32, 3.5], map=quay, plan=walk, doors=[
            dict(id='east', side='west', start=4.5, width=3, material='cobbles'),
            dict(id='boat', side='east', start=4.5, width=3, material='planks', external=True)]),
    ])


def _load(path):
    from art_street import _input, _read

    plan = _read(path)
    if set(plan) != {'rooms'} or not isinstance(plan['rooms'], list) or not plan['rooms']:
        raise ValueError('Expected a non-empty rooms array')
    for room in plan['rooms']:
        if not isinstance(room, dict) or set(room) != {'id', 'origin', 'map', 'plan', 'doors'}:
            raise ValueError('Each room needs id, origin, map, plan and doors')
        for key, reader in [('map', _input), ('plan', _read)]:
            if isinstance(room[key], str):
                room[key] = reader(path.parent / room[key])
            if not isinstance(room[key], dict):
                raise ValueError(f'Expected room {key} to be a JSON object or relative path')
    return plan


def _run(args: argparse.Namespace) -> dict:
    from art_cut_io import new_target, _write
    from art_street import _project
    from street.rooms import survey

    new_target(args.out)
    plan = _load(args.plan) if args.plan else _example()
    maps = [room['map'] for room in plan['rooms']]
    if any(not isinstance(scene.get('rows'), list) for scene in maps):
        raise ValueError('Expected selector maps with rows, not edit previews')
    # Validate all boards and selector rows together, using the same rules as street.
    _project(maps[0], maps[1:])
    report, image = survey(plan['rooms'])
    args.out.mkdir(parents=True)
    _write(args.out / 'plan.json', plan)
    _write(args.out / 'report.json', report)
    image.save(args.out / 'rooms.png')
    return dict(out=str(args.out), report=str(args.out / 'report.json'), preview=str(args.out / 'rooms.png'),
                ok=report['ok'], topologyConnected=report['topologyConnected'],
                navigationConnected=report['navigationConnected'],
                blockedDoors=[door['id'] for door in report['doors'] if not door['passable']],
                unreachableRooms=[room['id'] for room in report['rooms'] if not room['reachable']])
