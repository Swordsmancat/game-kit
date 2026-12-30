"""Review an idle in its actual backdrop crop. Preserve frame timing, placement and revision evidence."""
from __future__ import annotations

import json
from pathlib import Path
from tempfile import TemporaryDirectory

from art_grid import _sha


def register(commands):
    p = commands.add_parser('dailies', help='review the master, idle and backdrop together at native scale')
    p.add_argument('hero', type=Path, help='the original master PNG used for both idle and backdrop')
    p.add_argument('--idle', required=True, type=Path, help='idle output directory')
    p.add_argument('--backdrop', required=True, type=Path, help='backdrop output directory with actor')
    p.add_argument('--icon', type=Path, help='optional inventory PNG')
    p.add_argument('--direction', type=Path, help='check intended height, slot, viewport, facing and foot against direction.json')
    p.add_argument('--previous', type=Path, help='previous dailies output directory for a revision comparison')
    p.add_argument('--note', help='what looked wrong and what changed')
    p.add_argument('--out', type=Path, required=True)
    p.set_defaults(art_handler=_run)


def _record(path):
    obj = json.loads(path.read_text(encoding='utf-8-sig'))
    if not isinstance(obj, dict):
        raise ValueError(f'Expected an object in {path}')
    return obj


def _compare(stage, previous, revision, inputs, note, world):
    from PIL import Image, ImageChops
    from art_cut_io import _digest, _pixels, _png
    old = _record(previous / 'dailies.json')
    if old.get('format') != 'game-kit/dailies/1' or _digest(old['inputs']) != old['revision']:
        raise ValueError('Invalid previous dailies record')
    before = _png(previous / 'world.png', world.size)
    if _pixels(before) != old['inputs']['world']:
        raise ValueError('Previous world.png changed since review')
    if revision == old['revision']:
        raise ValueError('No change to compare')
    changes = sorted(k for k in inputs.keys() | old['inputs'].keys() if inputs.get(k) != old['inputs'].get(k))
    diff = ImageChops.difference(before.convert('RGB'), world.convert('RGB'))
    diff.save(stage / 'difference.png')
    board = Image.new('RGB', (world.width, world.height * 2))
    board.paste(before)
    board.paste(world, (0, world.height))
    board.save(stage / 'before-after.png')
    return dict(previous=old['revision'], note=note, changed=changes, worldChangeBox=diff.getbbox(),
                sameFoot=inputs['foot'] == old['inputs']['foot'])


def _inspect(stage, args):
    from PIL import Image
    from art_cut_io import _digest, _pixels, _png, _write, load, save_apng
    hero = _png(args.hero)
    bounds = hero.getbbox()
    if not bounds:
        raise ValueError('Empty master')
    actor = _sha(args.hero)
    backdrop = _record(args.backdrop / 'backdrop.json')
    placement = backdrop['placement']
    if not placement or placement['actorSha256'] != actor:
        raise ValueError('Rebuild backdrop with this exact --actor')
    if not placement['visiblePixels']:
        raise ValueError('Reposition the actor inside the viewport before review')
    frames, source, _ = load(args.idle / 'atlas.json', None, None)
    if (source['action'] != 'idle' or not source['loop'] or (source.get('reference') or {}).get('sha256') != actor
            or frames[0].size != hero.size or len(frames) < 2):
        raise ValueError('Rebuild the looping idle from this exact master at its original size')
    scene = _png(args.backdrop / 'scene.png')
    x, y = placement['pasteXY']
    world = scene.copy()
    world.alpha_composite(hero, (x, y))
    if _pixels(world) != _pixels(_png(args.backdrop / 'world.png', scene.size)):
        raise ValueError('Backdrop composition has changed. Rebuild it before reviewing.')
    world.save(stage / 'world.png')
    inputs = dict(master=actor, scene=_pixels(scene), world=_pixels(world), foot=placement['foot'],
                  motion=_digest([(r['sha256'], r['durationMs']) for r in source['frames']]))
    warnings = [dict(check=label) for label in backdrop['checks']['warnings']]
    icon = None
    if args.icon:
        icon = _png(args.icon)
        if not icon.getbbox():
            raise ValueError('Empty icon')
        inputs['icon'] = _sha(args.icon)
        board = Image.new('RGB', (icon.width * 5, icon.height * 2), '#252333')
        large = icon.resize((icon.width * 2, icon.height * 2), Image.Resampling.NEAREST)
        board.paste(icon, (0, 0), icon)
        board.paste(large, (icon.width, 0), large)
        board.paste('#ece2cf', (3*icon.width, 0, board.width, board.height))
        board.paste(large, (3*icon.width, 0), large)
        board.save(stage / 'icon.png')
    if args.direction:
        spec = _record(args.direction)
        if spec.get('format') != 'game-kit/direction/1':
            raise ValueError('Expected direction.json')
        actual = dict(viewport=list(scene.size), height=bounds[3]-bounds[1], foot=placement['foot'],
                      facing=source.get('direction'))
        if icon:
            actual['iconSize'] = icon.width if icon.width == icon.height else list(icon.size)
        for key, value in actual.items():
            if spec[key] != value:
                warnings.append(dict(check=key, expected=spec[key], actual=value))
        inputs['direction'] = _digest(spec)
    # Use a fixed registered crop throughout. Recentring each drawing would hide sliding feet.
    box = max(0, x-8), max(0, y-8), min(scene.width, x+hero.width+8), min(scene.height, y+hero.height+8)
    bg = scene.crop(box)
    seam = Image.new('RGB', (3*bg.width, bg.height))
    rows = []
    foot = (0, max(0, bounds[3]-2), hero.width, hero.height)
    support = _pixels(hero.crop(foot))
    for i, (im, row) in enumerate(zip(frames, source['frames'], strict=True)):
        visible = im.getbbox()
        if not visible:
            raise ValueError(f'Empty idle frame {i}')
        l, t, r, b = visible
        if x+l < 0 or y+t < 0 or x+r > scene.width or y+b > scene.height:
            warnings.append(dict(check='clipped', frame=i))
        if _pixels(im.crop(foot)) != support:
            warnings.append(dict(check='foot-or-hem-changed', frame=i))
        tile = bg.copy()
        tile.alpha_composite(im, (x-box[0], y-box[1]))
        name = f'{i:04d}.png'
        tile.save(stage / name)
        rows.append(dict(rgba=name, durationMs=row['durationMs']))
        if i < 2:
            seam.paste(tile, ((i+1)*bg.width, 0))
        if i == len(frames)-1:
            seam.paste(tile, (0, 0))
    if len({r['sha256'] for r in source['frames']}) == 1:
        warnings.append(dict(check='static-idle'))
    save_apng(stage / 'motion.apng', rows, True)
    seam.save(stage / 'seam.png')
    revision = _digest(inputs)
    change = _compare(stage, args.previous, revision, inputs, args.note, world) if args.previous else None
    report = dict(format='game-kit/dailies/1', reviewOnly=True, revision=revision, inputs=inputs,
                  change=change, warnings=warnings, crop=box, frames=rows,
                  inspect=['world.png: hero, foot line and landmark at native size',
                           'motion.apng: weight, loose parts and grip at actual speed',
                           'seam.png: last, first and second frames at fixed placement'])
    _write(stage / 'dailies.json', report)
    return dict(report=str(args.out.resolve() / 'dailies.json'), revision=revision, warnings=warnings, change=change)


def _run(args):
    from art_cut_io import new_target
    new_target(args.out)
    if bool(args.previous) != bool(args.note and args.note.strip()):
        raise ValueError('Use --previous and a nonempty --note together')
    args.out.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=args.out.parent) as temp:
        stage = Path(temp) / 'dailies'
        stage.mkdir()
        result = _inspect(stage, args)
        stage.rename(args.out)
    return result
