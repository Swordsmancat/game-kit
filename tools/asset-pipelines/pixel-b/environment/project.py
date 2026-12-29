"""Environment CLI: build the source, review a local edit, then publish the reviewed bytes."""
import json
from pathlib import Path
import shutil
import sys
from tempfile import TemporaryDirectory

import numpy as np

import raster
from selection_query import load, loads, require
from selection_ticket import publish, signature
from .export import SCENE, SKIES, dimensions, finish, from_layers, save, validate_look, write_json
from .source import Project, bounds, digest, pixels, point

EDITS = 'pixel-b/environment-edits-v1'
TICKET = 'pixel-b/environment-selection-v1'


def revise(base, edits):
    require(type(edits) is dict and edits.keys() == {'kind','base','changes','protect'} and edits['kind'] == EDITS,
            'edits', EDITS)
    require(edits['base'] == base.revision, 'base', 'the current --inspect revision', 'STALE')
    source = base.data
    objects = {item['id']:item for item in source['objects']}
    protect = edits['protect']
    require(type(protect) is list and set(protect) <= objects.keys() and len(set(protect)) == len(protect),
            'protect', 'distinct existing object ids')
    require(type(edits['changes']) is list and edits['changes'], 'changes', 'nonempty changes', 'EMPTY')
    changes = []
    seen = set()
    for change in edits['changes']:
        require(type(change) is dict and change.keys() == {'id','at'} and change['id'] in objects and point(change['at']),
                'changes', 'object id and plan coordinates')
        name = change['id']
        item = objects[name]
        require(name not in seen, name, 'one change per object', 'SCOPE')
        require(not item.get('locked') and name not in protect, name, 'an unprotected movable object', 'PROTECTED')
        require(item['at'] != change['at'], name, 'a different position', 'EMPTY')
        changes.append(dict(id=name, before=item['at'], after=change['at']))
        objects[name] = dict(item, at=change['at'])
        seen.add(name)
    return Project(dict(source, objects=list(objects.values())), base.root), changes


def compare(before, after, was, now, edits, source):
    ids = [o['id'] for o in source['objects']]
    changed = np.zeros(was.shape, bool)
    protected = np.isin(was, [ids.index(name)+1 for name in edits['protect']])
    protected |= np.isin(now, [ids.index(name)+1 for name in edits['protect']])
    # Include all lamp states, even a change only exposed by turning one lamp off.
    for sky in SKIES:
        a, b = pixels(before/f'{sky}.png'), pixels(after/f'{sky}.png')
        changed |= np.any(a != b, axis=2)
        if sky == 'sun':
            continue
        for layer in before.glob(f'{sky}-*.png'):
            da, db = pixels(layer), pixels(after/layer.name)
            active = (da[:,:,3] != 0) | (db[:,:,3] != 0)
            changed[active] |= np.any(np.where(da[active,3:] != 0, da[active,:3], a[active]) !=
                                      np.where(db[active,3:] != 0, db[active,:3], b[active]), axis=1)
    receivers = np.any(pixels(before/'surface.png') != pixels(after/'surface.png'),axis=2)
    conflict = protected & (changed | receivers | (was != now))
    if conflict.any():
        names = {ids[i-1] for i in np.union1d(was[conflict],now[conflict]) if i}
        require(False, sorted(names.intersection(edits['protect'])), 'unchanged coverage and colour', 'PROTECTED')
    for item in edits['changes']:
        idx = ids.index(item['id']) + 1
        require((was == idx).any() and (now == idx).any() and (changed & ((was == idx) | (now == idx))).any(),
                item['id'], 'a visible object and an effective change', 'EMPTY')
    overlay = np.zeros((*changed.shape,4), 'u1')
    overlay[changed] = [255,189,51,160]
    save(after, 'changes', overlay)
    return dict(pixels=int(changed.sum()), bounds=bounds(changed))


def reviewed_files(folder):
    scene = load(folder/'scene.json')
    require(scene.get('kind') == SCENE, 'preview', 'a scene from --select', 'STALE')
    names = [f'{key}.png' for key in dimensions(scene)]
    if 'pool' in scene:
        names.extend(['pool-waves.png', 'projection.json'])
    names.extend(['scene.json','look.json','owners.png','changes.png','editor.json'])
    # Only the fixed runtime and review roster can cross this boundary.
    for name in names:
        path = folder/name
        require(path.is_file() and path.resolve().parent == folder.resolve(), name, 'a local preview file', 'STALE')
    return names


def ticket(folder, edits, project, look):
    files = {name:digest(folder/name) for name in reviewed_files(folder)}
    record = dict(kind=TICKET, edits=edits, result=project.revision, look=look, files=files)
    return dict(record, digest=signature(record))


def build(stage, base, project, look, edits, changes):
    models = {}
    scene, owners = project.render(stage, models)
    finish(stage, scene, look)
    save(stage, 'owners', owners)
    editor = project.inventory(owners)
    if edits:
        original_dir = stage/'original'
        original_dir.mkdir()
        original_scene, original = base.render(original_dir, models)
        finish(original_dir, original_scene, look)
        save(original_dir, 'owners', original)
        write_json(original_dir/'editor.json', base.inventory(original))
        diff = compare(original_dir, stage, original, owners, edits, project.data)
        editor.update(changes=changes, difference=diff, protect=edits['protect'])
    write_json(stage/'editor.json', editor)
    if edits:
        write_json(stage/'selection.json', ticket(stage, edits, project, look))
    return editor


def submit(stage, selection, project, edits, look):
    # Rebind to the live source. The player gets exactly what was inspected, without
    # a third rasterization or a directory walk over user-supplied filenames.
    folder = selection.parent
    expected = ticket(folder, edits, project, look)
    require(load(selection) == expected, 'selection', 'unchanged preview, recipe and settings', 'STALE')
    for name, checksum in expected['files'].items():
        shutil.copyfile(folder/name, stage/name)
        require(digest(stage/name) == checksum, name, 'unchanged preview bytes', 'STALE')
    write_json(stage/'selection.json', expected)
    return load(stage/'editor.json')


def initialize(name, model, lamp, dest):
    if name == 'bridge':
        from .layout import template
        Project(template(lamp), raster.HOME).copy(dest)
    else:
        from .court import template
        shutil.copyfile(model, dest/'hall.glb')
        shutil.copyfile(raster.HOME/'hall.json', dest/'hall.json')
        data = template(lamp)
        Project(data, dest)
        write_json(dest/'source.json', data)


def author(args, base, look, source):
    if args.inspect:
        print(json.dumps(base.inventory(), ensure_ascii=False))
        return
    edits, changes, project = None, [], base
    if args.select:
        edits = loads(sys.stdin.read()) if args.select == '-' else load(Path(args.select))
    if args.edits:
        selection = load(Path(args.edits))
        require(type(selection) is dict and selection.get('kind') == TICKET, '--edits', 'selection.json from --select')
        edits = selection['edits']
    if args.select or args.edits:
        project, changes = revise(base, edits)
    with publish(args.out) as stage:
        if args.edits:
            info = submit(stage, Path(args.edits), project, edits, look)
        else:
            info = build(stage, base, project, look, edits, changes)
        project.copy(stage/'project')
        require(load(source) == base.data and Project(project.data, stage/'project').revision == project.revision and
                project.fingerprint() == project.revision and base.fingerprint() == base.revision,
                'source', 'unchanged project during export', 'STALE')
    if edits:
        print(json.dumps(dict(scene=str(args.out/'scene.json'), revision=project.revision, changes=changes,
                              difference=info['difference'], selection=str(args.out/'selection.json')), ensure_ascii=False))
    else:
        print(args.out/'scene.json')


def run_project(args):
    name = args.environment
    sample = name in ('bridge','court')
    require(not args.street and args.recipe is None, '--environment', 'omit --street and --recipe')
    require((args.model is not None) == (name == 'court'), '--model', 'the hall GLB for court only')
    require(sample or args.lamp is None, '--lamp', 'a built-in scene')
    if args.init:
        require(sample and args.out is None and args.look is None, '--init', 'bridge or court without --out or --look')
        with publish(args.init) as stage:
            initialize(name, args.model, args.lamp or 'edge', stage)
        print(args.init/'source.json')
        return
    require(args.inspect or args.out is not None, '--out', 'a fresh export directory')
    look = load(args.look) if args.look else None
    if args.look:
        validate_look(look, 2)
    if sample:
        with TemporaryDirectory() as temp:
            root = Path(temp)
            initialize(name, args.model, args.lamp or 'edge', root)
            source = root/'source.json'
            author(args, Project(load(source), root), look, source)
        return
    source = Path(name).resolve()
    data = load(source)
    if type(data) is dict and data.get('kind') == SCENE:
        require(not (args.inspect or args.select or args.edits), name, 'project/source.json for layout editing')
        with publish(args.out) as stage:
            finish(stage, from_layers(stage, source), look)
        print(args.out/'scene.json')
        return
    author(args, Project(data, source.parent), look, source)
