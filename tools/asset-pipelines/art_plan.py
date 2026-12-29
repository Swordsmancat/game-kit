"""Read-only sprite discovery and the shared, project-relative PNG work list."""
from __future__ import annotations

import json
import os
from pathlib import Path, PurePosixPath, PureWindowsPath

FORMAT = 'game-kit/sprite-plan/1'


def register(commands):
    p = commands.add_parser('plan', help='start here for sprite revisions: inspect PNGs, pick a pilot and route work without inference')
    p.add_argument('source', type=Path, help='one native sprite or a dedicated tree of native PNGs')
    p.add_argument('--out', type=Path, help='write a new editable sprite plan JSON; otherwise read only')
    p.add_argument('--bible', type=Path, help='respect this Visual Bible sprite mode; never infer style from a renderer')
    p.add_argument('--pilot', help='representative relative path; defaults to a sprite with light details if present')
    p.add_argument('--sequence', action='append', nargs='+', default=[], metavar='NAME_OR_FRAME',
                   help='sequence name followed by two or more ordered PNG paths; repeat as needed')
    p.add_argument('--loop', action='append', default=[], metavar='NAME', help='also inspect last to first for this sequence')
    p.set_defaults(art_handler=_run)


def sprite_path(root, name):
    if not isinstance(name, str) or not name or '\\' in name or ':' in name or PureWindowsPath(name).anchor:
        raise ValueError(f'Expected a relative PNG name: {name!r}')
    path = PurePosixPath(name)
    if path.as_posix() != name or '..' in path.parts or path.suffix.lower() != '.png':
        raise ValueError(f'Expected a normalized relative PNG name: {name!r}')
    target = (root / name).resolve()
    if not target.is_relative_to(root):
        raise ValueError(f'Sprite outside its root: {name}')
    return target


def _validate(root, plan):
    items = plan.get('items')
    if not isinstance(items, list) or not items:
        raise ValueError('Expected at least one sprite in items')
    names = set()
    for item in items:
        if not isinstance(item, dict) or not isinstance(item.get('prompt', ''), str):
            raise ValueError('Each sprite needs a name and optional text prompt')
        name = item.get('name')
        sprite_path(root, name)
        if name.casefold() in names:
            raise ValueError(f'Duplicate sprite path: {name}')
        names.add(name.casefold())
    if plan.get('singleFile') and len(items) != 1:
        raise ValueError('A single-file plan must contain exactly one item')
    if 'pilot' in plan and not any(i['name'] == plan['pilot'] for i in items):
        raise ValueError('Pilot must name an item in this plan')


def read_plan(path):
    plan = json.loads(path.read_text(encoding='utf-8-sig'))
    if not isinstance(plan, dict) or plan.get('format') != FORMAT:
        raise ValueError(f'Expected {FORMAT}')
    directory = plan.get('inputRoot')
    if not isinstance(directory, str) or not directory or PureWindowsPath(directory).anchor:
        raise ValueError('inputRoot must be relative to the plan')
    root = (path.resolve().parent / directory).resolve(strict=True)
    if not root.is_dir():
        raise ValueError('inputRoot must be a directory')
    _validate(root, plan)
    return root, plan


def select(plan, pilot=False, rest=False):
    if not pilot and not rest:
        return plan['items']
    if 'pilot' not in plan:
        raise ValueError('Set pilot in the sprite plan first')
    items = [item for item in plan['items'] if (item['name'] == plan['pilot']) == pilot]
    if not items:
        raise ValueError('No sprites remaining after the pilot')
    return items


def _run(args):
    from PIL import Image, ImageChops
    from art_cut_io import _png, new_target
    from art_grid import _sha
    from art_models import STILLS, inventory
    from sprite_mode import sprite_mode

    source = args.source.resolve(strict=True)
    if args.bible and sprite_mode(json.loads(args.bible.read_text(encoding='utf-8-sig'))) == 'smooth':
        return dict(kind='offline', spriteMode='smooth', plan=None,
                    next=['Use gk:prepare-sprite and gk:audit-visual with this bible. Do not impose a pixel grid.'])
    root = source if source.is_dir() else source.parent
    files = sorted(p for p in source.rglob('*') if p.suffix.lower() in ('.png', '.apng') and p.is_file()) if source.is_dir() else [source]
    if not files:
        raise ValueError('No PNGs. Use a dedicated sprite folder, not a project or scene root.')
    items, failed, pale = [], [], []
    for file in files:
        name = file.relative_to(root).as_posix()
        try:
            if file.suffix.lower() == '.apng':
                raise ValueError('Use cut for an animated source, not still enhancement')
            path = sprite_path(root, name)
            image = _png(path)
            box = image.getbbox()
            if not box:
                raise ValueError('Empty transparent sprite')
            if image.getexif().get(274, 1) != 1:
                raise ValueError('Normalize PNG orientation before selecting a pixel grid')
            r, g, b, a = image.split()
            light = ImageChops.darker(ImageChops.darker(r, g), b)
            if light.getextrema()[1] >= 231 and ImageChops.darker(light.point(lambda v: 255 if v >= 231 else 0), a).getbbox():
                pale.append(name)
            items.append(dict(name=name, size=image.size, box=box, inputSha256=_sha(path)))
        except (OSError, ValueError, SyntaxError, Image.DecompressionBombError) as exc:
            failed.append(dict(name=name, error=str(exc)))
    if failed:
        return dict(kind='offline', failed=failed, next='Separate invalid inputs. Use cut for animations or sheet for an atlas; no plan written.')

    pilot = args.pilot or (pale[0] if pale else items[0]['name'])
    relative = Path(os.path.relpath(root, args.out.resolve().parent)).as_posix() if args.out else '.'
    plan = dict(format=FORMAT, inputRoot=relative, pilot=pilot, items=items)
    if source.is_file():
        plan['singleFile'] = True
    _validate(root, plan)
    if args.sequence or args.loop:
        from art_continuity import _sequences
        plan['sequences'] = [dict(name=seq[0], frames=seq[1:], loop=seq[0] in args.loop) for seq in args.sequence]
        if set(args.loop) - {seq['name'] for seq in _sequences(plan)}:
            raise ValueError('--loop must refer to a declared sequence')
    if args.out:
        if args.out.suffix.lower() != '.json':
            raise ValueError('Choose a new JSON plan path')
        new_target(args.out)
        if args.out.resolve().is_relative_to(root) and source.is_dir():
            raise ValueError('Keep the plan outside the sprite directory')
        args.out.parent.mkdir(parents=True, exist_ok=True)
        with args.out.open('x', encoding='utf-8') as file:
            json.dump(plan, file, indent=2, ensure_ascii=False)
            file.write('\n')
    ready = [key for key in STILLS if inventory(key)['ready']]
    routes = ['Check sampling, scale and occlusion in the game before redrawing. Compare the pilot first.',
              'Existing PNG edit: finish --candidates. Inspect grid before using a known fixed scale.',
              'Illustrated concept with no reliable grid: concept --height H --palette ACTOR compares two samplers.',
              'Native feature edit: retouch --region NAME X Y W H. Use --redraw only for intentional silhouette changes.',
              'Map selected poses with sprite-review, then use ui:audit --sprite-review ... --sprite-scene ... for runtime coverage.']
    if ready:
        routes.append('For a local restyle: batch PLAN --pilot --model MODEL --dry-run. Check rights and the prompt before inference.')
    else:
        routes.append('No local still recipe ready. Use the existing art pipeline or inspect models; do not substitute a model.')
    if pale:
        routes.append('Light detail may be erased by a white key: retain original alpha or inspect matte with a mask.')
    if args.sequence:
        routes.append('Run continuity on the ordered poses, then inspect the declared transitions at game speed.')
    elif len(items) > 1:
        routes.append('Related poses? Declare sequences in playback order; filenames do not establish timing.')
    commands = {}
    if args.out:
        commands['offlinePilot'] = ['finish', str(args.out), '--pilot', '--candidates', 'edits', '--out', 'work/pilot-review']
        if ready:
            commands['localPreflight'] = ['batch', str(args.out), '--pilot', '--model', ready[0], '--dry-run']
        if args.sequence:
            commands['motionReview'] = ['continuity', str(args.out), '--candidates', 'work/review/sprites', '--out', 'work/poses']
    return dict(kind='offline', count=len(items), pilot=pilot, lightDetail=pale, readyStillModels=ready,
                plan=str(args.out) if args.out else None, next=routes, commands=commands)
