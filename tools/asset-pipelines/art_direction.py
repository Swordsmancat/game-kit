"""A shared side-view brief, with composition in the image generator's coordinate system."""
from __future__ import annotations

from pathlib import Path
from tempfile import TemporaryDirectory

from art_matte import _KEYS
from color_oklab import rgb_to_hex


def register(commands):
    p = commands.add_parser('direction', help='write coordinated pixel-art prompt files offline, without generating images')
    p.add_argument('--look', required=True, help='palette families, forms and distinctive motifs')
    p.add_argument('--light', required=True, help='key light, direction and shadow hue')
    p.add_argument('--hero', help='silhouette, equipment, grip and protected accent')
    p.add_argument('--scene', help='landmark, traversable surface and depth cues')
    p.add_argument('--icon', help='object, shape, negative spaces and accent')
    p.add_argument('--action', help='one motion beat with contact and recovery, using the hero reference')
    p.add_argument('--facing', choices=('left', 'right'), default='right')
    p.add_argument('--key', choices=_KEYS, default='magenta')
    p.add_argument('--size', default='640x360', help='game viewport WIDTHxHEIGHT')
    p.add_argument('--source-size', default='1536x1024', help='requested landscape source WIDTHxHEIGHT')
    p.add_argument('--height', type=int, default=96, help='visible actor height in game pixels')
    p.add_argument('--icon-size', type=int, default=32, help='square inventory slot edge')
    p.add_argument('--foot', help='actor center X and ground Y in game pixels, e.g. 100,282')
    p.add_argument('--out', required=True, type=Path)
    p.set_defaults(art_handler=_run)


def _size(value):
    w, h = map(int, value.lower().split('x'))
    if min(w, h) < 1:
        raise ValueError('Expected positive WIDTHxHEIGHT')
    return w, h


def _run(args):
    from art_cut_io import _digest, _write, new_target
    new_target(args.out)
    if not (args.hero or args.scene or args.icon) or (args.action and not args.hero):
        raise ValueError('Supply at least one of --hero, --scene, --icon. An action needs --hero.')
    for field in ('look', 'light', 'hero', 'scene', 'icon', 'action'):
        value = getattr(args, field)
        if value is not None and not value.strip():
            raise ValueError(f'Empty --{field}')
    w, h = _size(args.size)
    sw, sh = _size(args.source_size)
    x, y = (map(int, args.foot.split(',')) if args.foot else
            (round(w * (0.2 if args.facing == 'right' else 0.8)), round(h * 0.8)))
    if min(args.height, args.icon_size) < 1 or not 0 <= x < w or not args.height <= y <= h:
        raise ValueError('Place the foot inside the viewport with headroom for the full actor')
    scale = min(sw / w, sh / h)
    dx, dy = (sw - scale * w) / 2, (sh - scale * h) / 2
    view = [round(dx), round(dy), round(sw - dx), round(sh - dy)]
    shared = (f'Original side-view pixel game art. {args.look.strip()}\nLighting: {args.light.strip()}\n'
              'Group adjacent pixels into deliberate planes of light, midtone and shadow. Separate touching '
              'materials by value. Save the brightest accents for recognition. No gradients, airbrush, '
              'decorative noise, UI, frame, letters, numbers, signature or watermark.')
    matte = (f'Float one whole isolated subject centered with margin on a flat solid {rgb_to_hex(_KEYS[args.key])} '
             'background, including through gaps. Keep this key color off the subject. No ground, cast shadow, '
             'halo, secondary views, duplicate parts or props outside the silhouette.')
    prompts = {}
    if args.hero:
        prompts['hero'] = (f'{shared}\n{args.hero.strip()}\nFull body facing {args.facing}, level orthographic '
                           f'profile. One relaxed ready pose for a {args.height}-pixel-tall sprite. Show the feet '
                           'on a common baseline. Separate hands from gear and loose ends from the torso. '
                           'Design the face and signature color as connected shapes readable at game size. ' + matte)
    if args.scene:
        def percent(offset, coordinate, extent):
            return f'{(offset + coordinate * scale) / extent:.1%}'
        left, top = percent(dx, 0, sw), percent(dy, 0, sh)
        right, bottom = percent(dx, w, sw), percent(dy, h, sh)
        lane = ', '.join(percent(dx, max(0, min(w, x + n * args.height)), sw) for n in (-0.6, 0.6))
        prompts['scene'] = (f'{shared}\n{args.scene.strip()}\nEmpty side-scrolling environment, orthographic '
                            f'elevation at {sw}x{sh}. After center crop only x {left} to {right}, y {top} to '
                            f'{bottom} will remain. Keep landmark and its highest tip comfortably inside. '
                            f'Run a continuous level walkable edge across the image at {percent(dy, y, sh)} from top. '
                            f'Reserve an empty standing area between x {lane} from y {percent(dy, y-args.height, sh)} '
                            'to that edge. Quiet mid-value shapes in that area, no props, sparkling reflections or '
                            'tangents. Group light around the landmark outside it. Use broad low-contrast distant '
                            'silhouettes, a legible middle plane, and sparse foreground texture below the path. '
                            'No characters, people or animals.')
    if args.icon:
        prompts['icon'] = (f'{shared}\n{args.icon.strip()}\nSingle square inventory icon for a {args.icon_size} by '
                           f'{args.icon_size} pixel slot. Favor a bold contour, open cutouts, distinct small accents '
                           'and one clean highlight. Omit texture smaller than a logical pixel. ' + matte)
    if args.action:
        prompts['action'] = (f'Use the chosen full-body master as the identity and scale reference. Facing '
                             f'{args.facing}. {args.action.strip()} Keep its colors, attachment points and '
                             'proportions. Locked camera, same ground line, planted support foot. One action only, '
                             'show the whole arc without cropping, no cuts, effects or camera motion. ' + matte)
    spec = dict(format='game-kit/direction/1', viewport=[w, h], sourceSize=[sw, sh], centerCrop=view,
                foot=[x, y], height=args.height, facing=args.facing, iconSize=args.icon_size, key=args.key,
                prompts=prompts)
    out = args.out.resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=out.parent) as temp:
        stage = Path(temp) / 'brief'
        stage.mkdir()
        for name, prompt in prompts.items():
            (stage / f'{name}-prompt.txt').write_text(prompt + '\n', encoding='utf-8')
        _write(stage / 'direction.json', spec)
        stage.rename(out)
    return dict(brief=str(out / 'direction.json'), revision=_digest(spec),
                prompts=[str(out / f'{name}-prompt.txt') for name in prompts], centerCrop=view, foot=[x, y])
