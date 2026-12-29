"""Shared palette inheritance, native craft evidence and explicit sprite-to-game name mapping."""
from __future__ import annotations

import json
from pathlib import Path
from shutil import copyfile
import subprocess
from tempfile import TemporaryDirectory

from art_grid import _load, _sha
from art_plan import sprite_path
from color_oklab import hex_to_rgb, rgb_to_hex


def _palette_colors(path):
    if path.suffix.lower() == '.png':
        image = _load(path)
        # Read at most 257 distinct inks. Ignore RGB under transparent pixels.
        pixels = image.load()
        colors = set()
        for y in range(image.height):
            for x in range(image.width):
                r, g, b, a = pixels[x, y]
                if a:
                    colors.add((r, g, b))
                    if len(colors) > 256:
                        raise ValueError(f'Choose a reference with at most 256 visible colors: {path}')
        return sorted(colors)
    data = json.loads(path.read_text(encoding='utf-8-sig'))
    if not isinstance(data, dict):
        raise ValueError(f'Expected an actor bible or named colors: {path}')
    if 'allColors' in data or 'palette_tokens' in data:
        from unify_2d_assets import collect_role_palette
        try:
            return collect_role_palette(data, 'actor')
        except (TypeError, AttributeError, ValueError) as exc:
            raise ValueError(f'Invalid actor palette: {path}') from exc
    colors = []
    for key, value in data.items():
        if isinstance(value, str):
            colors.append(hex_to_rgb(value))
        elif isinstance(value, list) and len(value) == 3 and all(type(n) is int and 0 <= n <= 255 for n in value):
            colors.append(tuple(value))
        else:
            raise ValueError(f'Invalid RGB color {key!r} in {path}')
    return colors


def read_palette(paths):
    """Keep input order for ties and for the zero-based run indices in a retouch selection."""
    unique = {}
    for path in paths:
        colors = _palette_colors(path)
        if not colors:
            raise ValueError(f'No visible actor colors in {path}')
        unique.update(dict.fromkeys(colors))
    if any(not 0 <= value <= 255 for rgb in unique for value in rgb):
        raise ValueError('Invalid RGB component in actor palette')
    if not 1 <= len(unique) <= 256:
        raise ValueError('Choose an actor palette with 1 to 256 distinct RGB colors')
    return list(unique)


def _craft(stage, names):
    command = Path(__file__).with_name('art_sprite_craft.mjs').resolve()
    proc = subprocess.run(['node', str(command)], cwd=stage / 'sprites', input=json.dumps(names),
                          capture_output=True, encoding='utf-8')
    if proc.returncode:
        raise RuntimeError(f'Pixel audit failed: {proc.stderr.strip()}')
    return json.loads(proc.stdout)


def publish_review(stage, variants, palette, *, source, features=None, originals=None):
    from art_cut_io import _write
    from art_sprite_board import draw_boards

    root = (stage / 'sprites').resolve()
    names = list(variants)
    if not names or len(set(name.casefold() for name in names)) != len(names):
        raise ValueError('Supply distinct sprite names')
    for name, image in variants.items():
        path = sprite_path(root, name)
        if not image.getbbox():
            raise ValueError(f'Empty sprite: {name}')
        path.parent.mkdir(parents=True, exist_ok=True)
        if originals is None:
            image.save(path)
        else:
            # The response audit compares file bytes, including PNG metadata.
            copyfile(originals[name], path)
    # allColors is accepted by grid, finish and chroma without a palette conversion.
    _write(stage / 'palette.json', {'allColors': [rgb_to_hex(c) for c in palette]})
    allowed = set(palette)
    items = []
    for (name, image), craft in zip(variants.items(), _craft(stage, names), strict=True):
        if features:
            for label, (x, y, w, h) in features.items():
                if x < 0 or y < 0 or min(w, h) < 1 or x+w > image.width or y+h > image.height:
                    raise ValueError(f'Feature {label} lies outside {name}')
        counts = image.getcolors(257)
        if counts is not None:
            off = sum(n for n, (r, g, b, a) in counts if a and (r, g, b) not in allowed)
        else:
            pixels = image.load()
            off = sum(1 for y in range(image.height) for x in range(image.width)
                      if (pixel := pixels[x, y])[3] and pixel[:3] not in allowed)
        warnings = [] if craft['passed'] else ['inspect-craft']
        if off:
            warnings.append('outside-actor-palette')
        items.append(dict(name=name, sha256=_sha(root / name), size=image.size, after=image.getbbox(),
                          offPalettePx=off, craft=craft, warnings=warnings))
    pages = draw_boards(stage, source, variants, items, features or {})
    report = dict(format='game-kit/sprite-review/1', kind='offline', scope='candidates', reviewOnly=True,
                  declared=len(items), items=items, failed=[], comparisons=pages, features=features or {},
                  paletteSha256=_sha(stage / 'palette.json'), craftPassed=all(i['craft']['passed'] for i in items),
                  next='Inspect the native view and marked pixels. Use sprite-review to map chosen poses to their runtime paths. Check the scene before adoption.')
    _write(stage / 'review.json', report)
    return report


def register(commands):
    p = commands.add_parser('sprite-review', help='assemble chosen poses by game path for craft and browser review')
    p.add_argument('--sprite', nargs=2, metavar=('GAME_PATH.png', 'CANDIDATE.png'), action='append', required=True)
    p.add_argument('--palette', type=Path, action='append', required=True, help='actor bible, PNG or named RGB JSON, repeat to combine')
    p.add_argument('--out', type=Path, required=True)
    p.set_defaults(art_handler=_run)


def _run(args):
    from art_cut_io import _png, _write, new_target

    new_target(args.out)
    out = args.out.resolve()
    palette = read_palette(args.palette)
    variants, originals = {}, {}
    for name, filename in args.sprite:
        sprite_path(out / 'sprites', name)
        if name in variants:
            raise ValueError(f'Duplicate sprite path: {name}')
        path = Path(filename)
        variants[name] = _png(path)
        originals[name] = path
    out.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=out.parent) as temp:
        stage = Path(temp) / 'review'
        stage.mkdir()
        report = publish_review(stage, variants, palette, source=None, originals=originals)
        _write(stage / 'sources.json', {i['name']: dict(file=originals[i['name']].name, sha256=i['sha256'])
                                        for i in report['items']})
        stage.rename(out)
    return dict(kind='offline', report=str(out / 'review.json'), done=len(variants),
                comparisons=[str(out / page) for page in report['comparisons']],
                craftPassed=report['craftPassed'], warnings=[i['name'] for i in report['items'] if i['warnings']])
