"""Compare two color samplers under a single Codixel silhouette, offline."""
from __future__ import annotations

import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from art_grid import _key, _sha


_MAX_SIDE = 1024
_WEIGHTS = (2, 4, 3)


def register(commands):
    p = commands.add_parser('concept', help='compare Lanczos and mode from one full-size indexed crop')
    p.add_argument('source', type=Path, help='transparent still or a flat plate with --key')
    p.add_argument('--height', type=int, nargs='+', required=True,
                   help='visible heights including outline, excluding padding, up to eight sizes')
    p.add_argument('--palette', type=Path, required=True, action='append',
                   help='reference PNG or palette JSON, repeat to combine in order')
    p.add_argument('--key', help='clear border-connected background near RGB hex, e.g. FFFFFF')
    p.add_argument('--key-point', type=int, nargs=2, action='append', default=[], metavar=('X', 'Y'),
                   help='also clear this enclosed region with --key, repeat in source pixels')
    p.add_argument('--outline', help='one four-connected outer pixel in a palette RGB hex, e.g. 211B35')
    p.add_argument('--padding', type=int, default=1, help='transparent border per side, default 1')
    p.add_argument('--baseline', type=Path, help='historical PNG at its own size and colors, comparison only')
    p.add_argument('--out', type=Path, required=True, help='new output directory')
    p.set_defaults(art_handler=_run)


def _still(path, *, baseline=False):
    from PIL import Image
    try:
        with Image.open(path, formats=['PNG'] if baseline else None) as image:
            if baseline and max(image.size) > _MAX_SIDE:
                raise ValueError(f'Baseline exceeds {_MAX_SIDE} pixels per side')
            if image.width * image.height > 2048 ** 2:
                raise ValueError('Use a concept plate of at most 4 megapixels')
            if getattr(image, 'n_frames', 1) != 1:
                raise ValueError(f'Expected a single still: {path}')
            return image.convert('RGBA')
    except Image.DecompressionBombError as exc:
        raise ValueError(f'Image too large: {path}') from exc


def _crop(args):
    import numpy as np
    from PIL import Image

    image = _still(args.source)
    if args.key is not None:
        rgba = np.array(image)
        _key(rgba, args.key, args.key_point)
        image = Image.fromarray(rgba)
    elif args.key_point:
        raise ValueError('--key-point requires --key')
    if image.getextrema()[3][0] > 0:
        raise ValueError('No transparent background. Supply an explicit --key or a cutout with transparency')
    box = image.getbbox()
    if not box:
        raise ValueError('Empty concept after keying. Inspect the matte')
    x, y, right, bottom = box
    crop = image if image.size == (right - x, bottom - y) else image.crop(box)
    matte = dict(key=args.key, keyPoints=args.key_point, method='grid-key' if args.key is not None else 'source-alpha',
                 indexedAlpha='nonzero becomes opaque', modeCoverage=0.5)
    return crop, dict(source=args.source.name, sourceSha256=_sha(args.source), sourceSize=image.size,
                      cropXYWH=[x, y, crop.width, crop.height], matte=matte)


def _sizes(args, crop):
    if args.padding < 0 or len(args.height) > 8 or len(set(args.height)) != len(args.height):
        raise ValueError('Use nonnegative --padding and up to eight distinct --height values')
    rim = 2 if args.outline is not None else 0
    sizes = []
    for height in args.height:
        h = height - rim
        if not 1 <= h <= crop.height:
            raise ValueError(f'--height {height} must leave a positive body no taller than the crop ({crop.height})')
        w = round(crop.width * h / crop.height)
        if w == 0:
            raise ValueError(f'Body width collapses at --height {height}. Choose a larger height')
        if max(w, h) + rim + 2 * args.padding > _MAX_SIDE:
            raise ValueError(f'Canvas including padding exceeds {_MAX_SIDE} pixels per side')
        sizes.append((w, h))
    return sizes


def _pool(work, stage, crop, palette, sizes):
    from PIL import Image
    from art_cut_io import _png

    crop.save(work / 'crop.png')
    result = subprocess.run(['node', str(Path(__file__).resolve().with_suffix('.mjs'))], cwd=work,
                            input=json.dumps(dict(palette=palette, sizes=sizes)), capture_output=True,
                            encoding='utf-8', errors='replace')
    if result.returncode:
        raise RuntimeError(f'Codixel conversion failed: {result.stderr.strip()}')
    table = json.loads(result.stdout)
    (work / 'crop.png').rename(stage / 'crop.png')
    target = stage / 'indexed.png'
    if table['mode'] == 'RGBA':
        (work / 'indexed.png').rename(target)
        return _png(target, crop.size), table['mode']
    indexed = Image.frombytes('P', crop.size, (work / 'indexed.bin').read_bytes())
    indexed.putpalette(bytes(table['rgb']))
    if 'transparent' in table:
        indexed.info['transparency'] = table['transparent']
    indexed.save(target)
    # Pillow always uses nearest-neighbor on P-mode data, even with LANCZOS requested.
    return indexed.convert('RGBA'), table['mode']


def _snap(pixels, palette):
    import numpy as np

    # Same squared RGB distance and first-color tie break as P.nearest. Limit the
    # temporary distance matrix independently of the image size and color count.
    colors = np.asarray(palette, dtype=np.int32)
    weights = np.asarray(_WEIGHTS, dtype=np.int32)
    output = np.empty_like(pixels)
    batch = 262144 // len(colors)
    for start in range(0, len(pixels), batch):
        delta = pixels[start:start + batch, None, :] - colors
        distances = np.einsum('ijk,k,ijk->ij', delta, weights, delta)
        output[start:start + batch] = colors[distances.argmin(axis=1)]
    return output


def _pair(indexed, mode, height, padding, outline, palette, variants):
    import numpy as np
    from PIL import Image

    box = mode.getbbox()
    if not box or box[3] - box[1] != mode.height:
        raise ValueError(f'Mode coverage lost the silhouette or its full height at {height}px. '
                         'Inspect the crop or choose a different height')
    pooled = np.asarray(mode)
    mask = pooled[..., 3] > 0
    filtered = indexed.resize(mode.size, Image.Resampling.LANCZOS)
    rgb = _snap(np.asarray(filtered)[mask, :3], palette)
    changed = int(np.count_nonzero(np.any(rgb != pooled[mask, :3], axis=1)))

    border = padding + int(outline is not None)
    canvas = np.pad(pooled, ((border, border), (border, border), (0, 0)))
    body = canvas[..., 3] > 0
    if outline is not None:
        from scipy.ndimage import binary_dilation
        canvas[binary_dilation(body) & ~body] = (*outline, 255)
    mode_name = f'mode/{height}.png'
    lanczos_name = f'lanczos/{height}.png'
    lanczos = canvas.copy()
    lanczos[body, :3] = rgb
    variants[lanczos_name] = Image.fromarray(lanczos)
    variants[mode_name] = sprite = Image.fromarray(canvas)
    x, y, right, bottom = sprite.getbbox()
    return dict(inner=mode.size, size=sprite.size, visibleSize=[right - x, bottom - y],
                commonMaskPixels=int(np.count_nonzero(canvas[..., 3])), changedColorPixels=changed,
                lanczos=lanczos_name, mode=mode_name)


def _run(args):
    from art_cut_io import _png, _write, new_target
    from art_sprite_review import publish_review, read_palette
    from color_oklab import hex_to_rgb

    new_target(args.out)
    out = args.out.resolve()
    crop, source = _crop(args)
    sizes = _sizes(args, crop)
    palette = read_palette(args.palette)
    outline = hex_to_rgb(args.outline) if args.outline is not None else None
    if outline is not None and outline not in palette:
        raise ValueError('--outline must belong to the supplied palette')
    variants, samples = {}, {}
    baseline = None
    if args.baseline:
        old = _still(args.baseline, baseline=True)
        if not old.getbbox():
            raise ValueError('Empty historical baseline')
        variants['baseline.png'] = old
        baseline = dict(name='baseline.png', source=args.baseline.name, sourceSha256=_sha(args.baseline),
                        size=old.size, comparisonOnly=True)

    out.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=out.parent) as temporary:
        work = Path(temporary)
        stage = work / 'review'
        stage.mkdir()
        full, encoding = _pool(work, stage, crop, palette, sizes)
        for i, height in enumerate(args.height):
            mode = _png(work / f'mode-{i}.png', sizes[i])
            samples[str(height)] = _pair(full, mode, height, args.padding, outline, palette, variants)
        review = publish_review(stage, variants, palette, source=crop)
        report = dict(format='game-kit/art-concept/1', reviewOnly=True, **source,
                      crop='crop.png', cropSha256=_sha(stage / 'crop.png'), indexed='indexed.png',
                      indexedSha256=_sha(stage / 'indexed.png'), indexedMode=encoding, palette='palette.json',
                      paletteSha256=_sha(stage / 'palette.json'),
                      paletteSources=[dict(name=p.name, sha256=_sha(p)) for p in args.palette],
                      outline=args.outline, padding=args.padding, baseline=baseline, samples=samples,
                      colorWeightsRGB=_WEIGHTS, commonMask='Codixel mode with optional four-neighbor outline',
                      review='review.json', next='Compare the pair at each native size. Retouch colors within the '
                      'mask or redraw the silhouette. Check in-game overlap and picking before approval.')
        _write(stage / 'concept.json', report)
        stage.rename(out)
    return dict(kind='offline', report=str(out / 'review.json'), concept=str(out / 'concept.json'),
                comparisons=[str(out / name) for name in review['comparisons']], craftPassed=review['craftPassed'],
                warnings=[i['name'] for i in review['items'] if i['warnings']], indexed=str(out / 'indexed.png'), samples=samples)
