"""Environment CLI: build the source, review a local edit, then publish the reviewed bytes."""
import json
from pathlib import Path
import shutil
import sys
from tempfile import TemporaryDirectory

import raster
from selection_query import load, loads, require
from selection_ticket import publish, signature
from .export import SCENE, SKIES, dimensions, finish, from_layers, save, validate_look, write_json
from .changes import compare, revise
from .projections import Projections, files as facade_files
from .source import Project, digest, pixels

TICKET = 'pixel-b/environment-selection-v1'


def roster(scene,editor):
    require(scene.get('kind') == SCENE, 'preview', 'a scene from --select', 'STALE')
    names = [f'{key}.png' for key in dimensions(scene)]
    if 'pool' in scene:
        names.extend(['pool-waves.png', 'projection.json'])
    names.extend(['scene.json','look.json','owners.png','editor.json'])
    if editor.get('targets'):
        names.append('targets.png')
    return names


def reviewed_files(folder,project):
    names = roster(load(folder/'scene.json'),load(folder/'editor.json'))
    names.extend(['changes.png','direct.png','related.png','export.json',*facade_files(project.data)])
    # Only the fixed runtime and review roster can cross this boundary.
    for name in names:
        path = folder/name
        require(path.is_file() and path.resolve().parent == folder.resolve(), name, 'a local preview file', 'STALE')
    return names


def ticket(folder, edits, project, look):
    files = {name:digest(folder/name) for name in reviewed_files(folder,project)}
    record = dict(kind=TICKET, edits=edits, result=project.revision, look=look, files=files)
    return dict(record, digest=signature(record))


def record(folder,project,scene,editor):
    write_json(folder/'editor.json',editor)
    names = roster(scene,editor) + facade_files(project.data)
    files = {name:digest(folder/name) for name in names}
    stamp = dict(revision=project.revision,look=scene['look'],files=files)
    write_json(folder/'export.json',dict(stamp,digest=signature(stamp)))


def snapshot(base,look,folder=None,dest=None):
    if folder is None:
        if base.root.name!='project':
            return None
        folder = base.root.parent
    if not (folder/'export.json').is_file():
        return None
    try:
        stamp = load(folder/'export.json')
        if type(stamp) is not dict or stamp.pop('digest',None)!=signature(stamp) or stamp['revision']!=base.revision:
            return None
        if stamp['look']!=(look or base.data['look']):
            return None
        scene,info = load(folder/'scene.json'),load(folder/'editor.json')
        if type(scene) is not dict or type(info) is not dict or info['revision']!=base.revision or scene['look']!=stamp['look']:
            return None
        hints = info.get('lightHints')
        if hints is not None and (type(hints) is not dict or hints.get('revision')!=base.revision or
                                  hints.get('off')!=scene['look']['off'] or type(hints.get('lights')) is not dict):
            return None
        names = roster(scene,info)
        def matches(name):
            path = folder/name
            return path.is_file() and not path.is_symlink() and digest(path)==stamp['files'][name]
        if set(scene['files'])!={n[:-4] for n in names if n.endswith('.png') and n not in ('targets.png','owners.png')} or not all(matches(name) for name in names):
            return None
        facades = [n for n in facade_files(base.data) if matches(n)]
    except (OSError,ValueError,KeyError,TypeError):
        # Damaged authoring evidence is a cache miss. Source errors still propagate on rebuild.
        return None
    for field in ('changes','protect','difference','reuse'):
        info.pop(field,None)
    if dest:
        for name in names+facades:
            if name!='editor.json':
                shutil.copyfile(folder/name,dest/name)
                require(digest(dest/name)==stamp['files'][name],name,'stable original during copy','STALE')
        write_json(dest/'editor.json',info)
        # The comparison copy has its own editor metadata without the prior review overlays.
        stamp['files']['editor.json'] = digest(dest/'editor.json')
        write_json(dest/'export.json',dict(stamp,digest=signature(stamp)))
    return info


def build(stage,base,project,look,edits,changes,reuse=None):
    original_dir = stage/'original' if edits else None
    cold,previous,skies = None,None,SKIES
    copied = []
    if edits:
        original_dir.mkdir()
        if snapshot(base,look,reuse,original_dir) is None:
            cold = Projections(original_dir)
            scene,original,info = base.render(original_dir,cold,look=look)
            finish(original_dir,scene,look)
            save(original_dir,'owners',original)
            record(original_dir,base,scene,info)
        else:
            original = pixels(original_dir/'owners.png')
            scene = load(original_dir/'scene.json')
        # Geometry edits and packed vegetation can invalidate receiver locations or the bare atlas.
        if all('target' in c for c in changes) and 'plants' not in scene:
            skies = tuple(s for s in SKIES if any(c['sky']==s for c in changes))
            previous = scene
            for layer in scene['files']:
                if layer in ('pool-bed','pool-lamps','pool-waves','surface') or any(
                        s not in skies and (layer==s or layer.startswith(s+'-') or layer=='pool-'+s) for s in SKIES):
                    shutil.copyfile(original_dir/(layer+'.png'),stage/(layer+'.png'))
                    copied.append(layer)
    models = Projections(stage,original_dir,cold)
    scene,owners,editor = project.render(stage,models,skies,previous,changes,look=look)
    finish(stage,scene,look)
    save(stage,'owners',owners)
    if edits:
        diff = compare(original_dir,stage,original,owners,edits,editor,skies)
        editor.update(changes=changes,difference=diff,protect=edits['protect'],
                      reuse=dict(original=cold is None,layers=copied,facades=models.reused))
    record(stage,project,scene,editor)
    if edits:
        write_json(stage/'selection.json',ticket(stage,edits,project,look))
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
        if look is not None:
            validate_look(look,sum(base.data['assets'][obj['asset']]['kind']=='lamp' for obj in base.data['objects']))
        print(json.dumps(snapshot(base,look,args.reuse) or base.inspect(look),ensure_ascii=False))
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
            info = build(stage,base,project,look,edits,changes,args.reuse)
        project.copy(stage/'project')
        require(load(source) == base.data and Project(project.data, stage/'project').revision == project.revision and
                project.fingerprint() == project.revision and base.fingerprint() == base.revision,
                'source', 'unchanged project during export', 'STALE')
    if edits:
        print(json.dumps(dict(scene=str(args.out/'scene.json'), revision=project.revision, changes=changes,
                              difference=info['difference'],reuse=info['reuse'],selection=str(args.out/'selection.json')),ensure_ascii=False))
    else:
        print(args.out/'scene.json')


def run_project(args):
    name = args.environment
    sample = name in ('bridge','court')
    require(args.reuse is None or args.select or args.inspect,'--reuse','--select or --inspect')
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
