"""Finish selected sprite work against native PNGs. Never install results into a game."""
from __future__ import annotations

from pathlib import Path
from tempfile import TemporaryDirectory

from art_grid import _key, _sha
from art_plan import read_plan, select, sprite_path


def register(commands):
    p = commands.add_parser('finish', help='recover native PNGs from batch runs or existing edits; produce an offline review')
    p.add_argument('plan', type=Path)
    inputs = p.add_mutually_exclusive_group(required=True)
    inputs.add_argument('--run', type=Path, action='append', help='completed batch directory; repeat for pilot and remaining work')
    inputs.add_argument('--candidates', type=Path, help='edited PNG tree mirroring the relative paths in the plan')
    p.add_argument('--out', type=Path, required=True, help='new output outside the source and candidate trees')
    p.add_argument('--pilot', action='store_true', help='review the named pilot only')
    p.add_argument('--palette', type=Path, help='one actor Visual Bible or reference PNG for this selection')
    p.add_argument('--pitch', type=int, nargs=2, metavar=('X', 'Y'), help='known block size of existing aligned edits')
    p.add_argument('--key', help='clear border-connected RGB hex, e.g. FFFFFF; default for generated plates only')
    p.add_argument('--alpha', choices=['source', 'candidate'], help='source preserves even pale edges; default source for generated, candidate for edited PNGs')
    p.set_defaults(art_handler=_run)


def _runs(paths):
    from art_jobs import read_run
    sources = {}
    for path in paths:
        directory, record = read_run(path)
        if record['settings'].get('action'):
            raise ValueError('Use cut for motion, not finish')
        for row in record['items']:
            name = row['name']
            if name in sources:
                raise ValueError(f'Ambiguous result across runs: {name}')
            sources[name] = directory, row
    return sources


def _result(sources, name, original, original_hash):
    from art_compare import _input
    from art_cut_io import _png
    if name not in sources:
        raise ValueError('Not present in the supplied runs')
    directory, row = sources[name]
    if row['status'] != 'done' or not row['attempts']:
        raise ValueError(f"Unfinished job: {row['status']}")
    attempt = row['attempts'][-1]
    if (attempt['state'] != 'done' or row['source'] != f"{attempt['folder']}/source.png"
            or row['result'] != f"{attempt['folder']}/result.png"):
        raise ValueError('Result does not belong to the completed attempt')
    source = _input(directory, row['source'])
    path = _input(directory, row['result'])
    if _sha(source) != attempt['sourceSha256']:
        raise ValueError('Source snapshot changed')
    if 'inputSha256' in row:
        if row['inputSha256'] != original_hash:
            raise ValueError('Run belongs to a different original')
    elif _png(source) != original:
        raise ValueError('Original pixels differ from the run snapshot')
    digest = _sha(path)
    if 'resultSha256' in attempt and digest != attempt['resultSha256']:
        raise ValueError('Result changed; supply reviewed edits separately via --candidates')
    return path, digest, attempt.get('pixelScale'), attempt['size']


def _sample(image, size, scale, args):
    import numpy as np
    from art_grid_fit import detect, fixed_grid, sample
    pixels = np.array(image) if args.key else np.asarray(image)
    if args.key:
        _key(pixels, args.key, [])
    if scale:
        # Undo the exact integer enlargement and centered padding used for this job.
        width, height = (edge * scale for edge in size)
        x, y = (image.width - width) // 2, (image.height - height) // 2
        if x < 0 or y < 0:
            raise ValueError('Generated canvas smaller than recorded source layout')
        content = pixels[y:y + height, x:x + width]
        spill = int(np.count_nonzero(pixels[..., 3]) - np.count_nonzero(content[..., 3]))
        pixels, pitch, method = content, (scale, scale), 'recorded'
    else:
        spill = 0
        pitch = args.pitch or ((1, 1) if image.size == size else None)
        method = 'manual' if args.pitch else 'native'
    if pitch:
        if (pixels.shape[1], pixels.shape[0]) != tuple(a * b for a, b in zip(size, pitch)):
            raise ValueError('Pitch does not reproduce the native canvas; inspect grid and padding')
        if tuple(pitch) == (1, 1):
            return pixels.copy(), method, pitch, spill
        grid = fixed_grid((pixels.shape[1], pixels.shape[0]), pitch)
    else:
        method, grid = detect(pixels)
        if method == 'unresolved':
            raise ValueError('Grid unresolved; inspect grid or supply a known --pitch X Y. For an illustration use concept with a target height and actor palette.')
        pitch = [grid[k]['pitch'] for k in 'xy']
        if tuple(len(grid[k]['lines']) - 1 for k in 'xy') != size:
            raise ValueError('Recovered grid differs from native canvas; align explicitly before finishing')
    return sample(pixels, grid), method, pitch, spill


def _finish(root, item, sources, palette, args, stage):
    import numpy as np
    from PIL import Image
    from art_chroma_pixels import _lab
    from art_cut_io import _png

    name = item['name']
    path = sprite_path(root, name)
    original_hash = _sha(path)
    if item.get('inputSha256', original_hash) != original_hash:
        raise ValueError('Original sprite changed; create a new plan')
    original = _png(path)
    if not original.getbbox():
        raise ValueError('Empty original')
    if args.run:
        raw, digest, scale, target = _result(sources, name, original, original_hash)
    else:
        raw = sprite_path(args.candidates, name)
        digest, scale, target = _sha(raw), None, None
    image = _png(raw, tuple(target) if target else None)
    rgba, method, pitch, spill = _sample(image, original.size, scale, args)
    old_alpha = np.asarray(original)[..., 3]
    new_alpha = rgba[..., 3]
    lost = int(np.count_nonzero((old_alpha > 0) & (new_alpha == 0)))
    gained = int(np.count_nonzero((new_alpha > 0) & (old_alpha == 0)))
    if not new_alpha.any():
        raise ValueError('No visible candidate after keying; check the background and matte')
    if args.alpha == 'source':
        if not np.any((old_alpha > 0) & (new_alpha > 0)):
            raise ValueError('Candidate and source do not overlap; check sprite registration')
        new_alpha[:] = old_alpha
    if palette:
        visible = new_alpha > 0
        rgba[visible, :3] = palette.snap(_lab(rgba[visible, :3]))
    candidate = Image.fromarray(rgba)
    target = stage / 'sprites' / name
    target.parent.mkdir(parents=True, exist_ok=True)
    candidate.save(target)
    warnings = []
    if lost or gained:
        warnings.append('check-matte')
    if spill:
        warnings.append('outside-native-canvas')
    if not np.array_equal(new_alpha, old_alpha):
        warnings.append('check-hit-mask')
    return dict(name=name, sha256=_sha(target), inputSha256=original_hash, candidateSha256=digest,
                grid=method, pitch=pitch, size=original.size, before=original.getbbox(), after=candidate.getbbox(),
                lostBeforeMask=lost, gainedBeforeMask=gained, outsideCanvasPx=spill, warnings=warnings)


def _dimensions(box):
    x, y, right, bottom = box
    return f'{right-x}x{bottom-y}'


def _run(args):
    from PIL import Image
    from art_chroma_pixels import Palette
    from art_compare import compare
    from art_cut_io import new_target, _write
    from color_oklab import hex_to_rgb

    root, plan = read_plan(args.plan)
    chosen = select(plan, args.pilot)
    if args.pitch and (args.run or min(args.pitch) <= 0):
        raise ValueError('Use a positive --pitch X Y only for --candidates')
    args.alpha = args.alpha or ('source' if args.run else 'candidate')
    if args.run and args.key is None:
        args.key = 'FFFFFF'
    if args.key is not None:
        hex_to_rgb(args.key)
    if args.candidates:
        args.candidates = args.candidates.resolve(strict=True)
        if not args.candidates.is_dir() or args.candidates == root:
            raise ValueError('Choose a separate directory of edited PNGs')
    out = args.out.resolve()
    new_target(args.out)
    inputs = args.run or [args.candidates]
    if (not plan.get('singleFile') and out.is_relative_to(root)) or any(out.is_relative_to(p.resolve()) for p in inputs):
        raise ValueError('Keep output outside the source and candidate trees')
    sources = _runs(args.run) if args.run else None
    palette = Palette(args.palette) if args.palette else None
    items, failed = [], []
    out.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=out.parent) as temporary:
        stage = Path(temporary) / 'review'
        stage.mkdir()
        rows = []
        for item in chosen:
            name = item['name']
            try:
                info = _finish(root, item, sources, palette, args, stage)
            except (OSError, ValueError, KeyError, SyntaxError, Image.DecompressionBombError) as exc:
                failed.append(dict(name=name, error=str(exc)))
                rows.append(dict(status='failed'))
                continue
            items.append(info)
            label = f"{name}    visible: {_dimensions(info['before'])} -> {_dimensions(info['after'])}"
            rows.append(dict(status='done', name=label, source=name, result='sprites/' + name))
        pages = compare(stage, rows, original_root=root) if items else []
        report = dict(format='game-kit/sprite-review/1', kind='offline', reviewOnly=True,
                      scope='pilot' if args.pilot else 'plan', declared=len(chosen), items=items, failed=failed,
                      alpha=args.alpha, key=args.key, paletteSha256=_sha(args.palette) if palette else None,
                      comparisons=pages, next='Inspect masks and changes at game size. Verify served bytes and replay the scene before approval.')
        _write(stage / 'review.json', report)
        stage.rename(out)
    return dict(kind='offline', scope=report['scope'], done=len(items), failed=failed, report=str(out / 'review.json'),
                warnings=[i['name'] for i in items if i['warnings']], comparisons=[str(out / p) for p in pages])
