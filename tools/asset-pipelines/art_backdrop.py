"""Reduce a side-view painting and review the same framing with a native actor."""
from __future__ import annotations

from pathlib import Path


def register(commands):
    p = commands.add_parser('backdrop', help='reduce a side-view scene, check crop and preview an actor at native scale')
    p.add_argument('source', type=Path, help='one opaque still')
    p.add_argument('--size', default='640x360', help='output WIDTHxHEIGHT, default 640x360')
    p.add_argument('--colors', type=int, default=48, help='scene palette budget 2..256, default 48')
    p.add_argument('--sampling', choices=('lanczos', 'nearest', 'majority'), default='lanczos',
                   help='majority indexes the full crop before voting, without grading or extra lighting')
    p.add_argument('--palette-fit', choices=('balanced', 'area'),
                   help='area gives broad sky and shadow planes priority over small highlights')
    p.add_argument('--protect', action='append', default=[], metavar='RRGGBB',
                   help='reserve a scene palette color, e.g. a tiny sun against a warm sky, repeatable')
    p.add_argument('--focus', default='0.5,0.5', help='cover crop alignment X,Y in 0..1, from top left to bottom right')
    p.add_argument('--keep', action='append', default=[], metavar='X,Y,W,H',
                   help='keep this source-pixel box in frame if possible, repeat for more landmarks')
    p.add_argument('--actor', type=Path, help='single actor PNG at 1x, pair with --foot')
    p.add_argument('--foot', help='output X,Y at center of visible bounds and first row below actor')
    p.add_argument('--detail', type=float, help='fine texture 0..1, default .55')
    p.add_argument('--lights', type=float, help='automatic light preservation 0..1, default .90')
    p.add_argument('--light', action='append', default=[], metavar='X,Y,W,H',
                   help='protect this output-pixel light from smoothing and staging, repeat for more lights')
    p.add_argument('--glow', action='append', default=[], metavar='X,Y,RX,RY,HEX,POWER',
                   help='light from an existing lamp or sky opening, elliptical output radii and power 0..1, repeatable')
    p.add_argument('--relief', type=float, help='preserve material boundaries against smoothed detail, 0..1')
    p.add_argument('--far', type=float, help='quiet upper background texture 0..1, default .60')
    p.add_argument('--stage', type=float, help='quiet the actor area or lower play band 0..1, default .85')
    p.add_argument('--patch', type=Path, help='native-size PNG with binary alpha, applied after palette reduction')
    p.add_argument('--out', type=Path, required=True, help='new output directory')
    p.set_defaults(art_handler=_run)


def _numbers(text, name, count=2, convert=int):
    try:
        values = [convert(s) for s in text.split(',')]
        if len(values) == count:
            return values
    except ValueError:
        pass
    raise ValueError(f'Expected {count} {convert.__name__} values for {name} (got {text!r})')


def _boxes(entries, name, size):
    boxes = []
    for text in entries:
        x, y, w, h = _numbers(text, name, 4)
        if min(x, y) < 0 or min(w, h) < 1 or x + w > size[0] or y + h > size[1]:
            raise ValueError(f'{name} needs X,Y,W,H inside {size}')
        boxes.append([x, y, w, h])
    return boxes


def _glows(entries, size):
    from color_oklab import hex_to_rgb

    glows = []
    for entry in entries:
        parts = entry.split(',')
        if len(parts) != 6:
            raise ValueError('--glow expects X,Y,RX,RY,HEX,POWER')
        x, y, rx, ry = map(int, parts[:4])
        power = float(parts[5])
        if not (0 <= x < size[0] and 0 <= y < size[1] and 0 < rx <= size[0] and 0 < ry <= size[1]
                and 0 <= power <= 1):
            raise ValueError('--glow needs an in-frame source, positive radii within the viewport and power 0..1')
        glows.append(dict(center=[x, y], radii=[rx, ry], rgb=hex_to_rgb(parts[4]), power=power))
    return glows


def _crop(source, size, focus, keep):
    scale = max(size[0] / source.width, size[1] / source.height)
    span = [full if n / full == scale else n / scale for n, full in zip(size, source.size)]
    requested = [(full - length) * f for full, length, f in zip(source.size, span, focus)]
    origin = requested.copy()
    for axis in range(2):
        if keep:
            low = max(b[axis] + b[axis + 2] for b in keep) - span[axis]
            high = min(b[axis] for b in keep)
            # Incompatible landmarks leave that axis at the requested focus.
            if low <= high:
                origin[axis] = min(high, max(low, origin[axis]))
    x, y = origin
    right, bottom = min(source.width, x + span[0]), min(source.height, y + span[1])
    subjects = []
    for a, b, w, h in keep:
        clipped = a < x or b < y or a + w > right or b + h > bottom
        subjects.append(dict(sourceXYWH=[a, b, w, h], clipped=clipped,
                             outputXYWH=[round(t * scale, 3) for t in (a - x, b - y, w, h)]))
    # The crop discards strips along one axis. Count bright samples outside
    # even when the artist has not annotated landmarks on the source.
    cuts = [(0, 0, round(x), source.height), (0, 0, source.width, round(y)),
            (round(right), 0, source.width, source.height), (0, round(bottom), source.width, source.height)]
    bright = [sum(source.crop(r).convert('L').histogram()[180:]) if r[2] > r[0] and r[3] > r[1] else 0 for r in cuts]
    return dict(focus=focus, scale=scale, requestedOrigin=requested, sourceLTRB=[x, y, right, bottom],
                removedLTRB=[x, y, source.width - right, source.height - bottom], brightRemovedLTRB=bright, keep=subjects)


def _placement(args, size):
    from PIL import Image
    from art_cut_io import _png
    from art_grid import _sha

    if (args.actor is None) != (args.foot is None):
        raise ValueError('Use --actor and --foot together')
    if args.actor is None:
        return None, None, None
    x, y = _numbers(args.foot, '--foot')
    actor = _png(args.actor)
    alpha = actor.getchannel('A')
    bounds = alpha.getbbox()
    if bounds is None:
        raise ValueError('Empty actor alpha')
    left, top, right, bottom = bounds
    offset = (x - (left + right) // 2, y - bottom)
    matte = Image.new('L', size)
    if -actor.width < offset[0] < size[0] and -actor.height < offset[1] < size[1]:
        matte.paste(alpha, offset)
    visible = sum(matte.histogram()[1:])
    clipped = sum(alpha.histogram()[1:]) - visible
    box = [left + offset[0], top + offset[1], right - left, bottom - top]
    placement = dict(actor=args.actor.name, actorSha256=_sha(args.actor), foot=[x, y], pasteXY=list(offset),
                     boundsXYWH=box, visiblePixels=visible, clippedPixels=clipped, clipped=clipped > 0)
    return actor, matte, placement


def _review(source, crop, images, lights, checks):
    from PIL import Image, ImageDraw

    w, h = images['scene'].size
    column = max(228, w)
    rows = len(images) // 2
    top = 138
    board = Image.new('RGB', (2 * column + 36, top + rows * (h + 34) + 12), '#10151e')
    draw = ImageDraw.Draw(board)
    pad = 12
    # Full source inset shows cut edges even when every declared box fits.
    k = min(column / source.width, 102 / source.height, 1)
    thumb = source.resize((max(1, round(source.width * k)), max(1, round(source.height * k))))
    board.paste(thumb, (pad, 24))
    draw.text((pad, 5), 'SOURCE  /  cyan crop  /  green keep', fill='#cfd9e6')

    def frame(box, color):
        x, y, right, bottom = box
        draw.rectangle((pad + round(k*x), 24 + round(k*y), pad + round(k*right), 24 + round(k*bottom)), outline=color)
    frame(crop['sourceLTRB'], '#50ddff')
    for item in crop['keep']:
        x, y, width, height = item['sourceXYWH']
        frame((x, y, x + width, y + height), '#ff635d' if item['clipped'] else '#7df398')
    tx = 2 * pad + column
    draw.text((tx, 6), f'{w} x {h}   /   1x   /   offline', fill='#f1d9a4')
    draw.text((tx, 25), 'Source cut, L T R B', fill='#cfd9e6')
    draw.text((tx, 42), '   '.join(f'{v:.1f}' for v in crop['removedLTRB']), fill='#e5ecf5')
    draw.text((tx, 60), f'Protected light boxes  {len(lights)}', fill='#cfd9e6')
    for i, warning in enumerate(checks['warnings']):
        draw.text((tx, 78 + 15*i), warning, fill='#ff8c7e')
    if w >= 460:
        metrics = ['Far detail', 'Stage detail', 'Light peak']
        names = ['farDetail', 'stageDetail', 'lightPeak']
        if checks['original'].get('silhouette'):
            metrics.append('Weak contour')
        for j, label in enumerate(['Native', 'Original', f"{checks['colorsUsed']} colors"]):
            sx = tx + 202 + 84*j
            draw.text((sx, 6), label, fill='#f1d9a4')
            if j == 0:
                values = metrics
            else:
                row = checks['original' if j == 1 else 'adjusted']
                values = ['-' if row[k] is None else f'{row[k]:.2f}' for k in names]
                if row.get('silhouette'):
                    values.append(f"{row['silhouette']['weakFraction']:.1%}")
            for k, value in enumerate(values):
                draw.text((sx, 25 + k * 17), value, fill='#cfd9e6')
        draw.text((tx + 202, 100), 'Bright pixels cut, L T R B', fill='#cfd9e6')
        draw.text((tx + 202, 116), '   '.join(map(str, crop['brightRemovedLTRB'])), fill='#e5ecf5')
    for i, (name, image) in enumerate(images.items()):
        x = pad + (column + pad) * (i % 2)
        y = top + (h + 34) * (i // 2)
        draw.text((x, y), name + '.png', fill='#e5ecf5')
        board.paste(image, (x, y + 20))
    return board


def _run(args):
    from PIL import Image
    from art_backdrop_pixels import finish_scene, reduce_scene, silhouette
    from art_cut_io import _write, new_target
    from art_grid import _load, _sha
    from color_oklab import hex_to_rgb

    out = args.out
    new_target(out)
    size = _numbers(args.size.lower().replace('x', ','), '--size')
    if min(size) < 1 or max(size) > 4096 or size[0] * size[1] > 2048 ** 2:
        raise ValueError('--size needs positive dimensions up to 4096 per side and 4 megapixels total')
    if not 2 <= args.colors <= 256:
        raise ValueError('--colors must be 2..256')
    protected = list(dict.fromkeys(hex_to_rgb(c) for c in args.protect))
    if len(protected) > args.colors:
        raise ValueError('More --protect colors than the scene palette allows')
    focus = _numbers(args.focus, '--focus', convert=float)
    majority = args.sampling == 'majority'
    controls = {}
    for name, default in dict(detail=.55, far=.60, stage=.85, lights=.90, relief=0).items():
        value = getattr(args, name)
        if majority:
            if value is not None:
                raise ValueError(f'--sampling majority cannot use --{name}')
        else:
            controls[name] = default if value is None else value
            setattr(args, name, controls[name])
    if majority:
        if args.palette_fit or protected or args.light or args.glow:
            raise ValueError('--sampling majority cannot use --palette-fit, --protect, --light or --glow')
    elif args.palette_fit is None:
        args.palette_fit = 'balanced'
    if not all(0 <= v <= 1 for v in (*focus, *controls.values())):
        raise ValueError('--focus, --detail, --far, --stage, --relief and --lights must be in 0..1')
    source = _load(args.source)
    if source.getchannel('A').getextrema()[0] < 255:
        raise ValueError('Flatten the scene on its intended opaque background first')
    source = source.convert('RGB')
    lights = _boxes(args.light, '--light', size)
    keep = _boxes(args.keep, '--keep', source.size)
    glows = _glows(args.glow, size)
    crop = _crop(source, size, focus, keep)
    actor, matte, placement = _placement(args, size)
    box = placement['boundsXYWH'] if placement and placement['visiblePixels'] else None
    patch = None
    if args.patch:
        from art_cut_io import _png
        patch = _png(args.patch, tuple(size))
        alpha = patch.getchannel('A').histogram()
        if not alpha[255] or any(alpha[1:255]):
            raise ValueError('--patch needs visible pixels and binary alpha')
    if majority:
        from art_backdrop_majority import render_majority
        crop['sourceLTRB'] = [round(v) for v in crop['sourceLTRB']]
        original, reduced = render_majority(source, crop['sourceLTRB'], size, args.colors)
        scene, checks = finish_scene(original, reduced, box, args.colors, patch)
    else:
        original = source.resize(size, Image.Resampling[args.sampling.upper()], box=crop['sourceLTRB'])
        scene, checks = reduce_scene(original, actor, box, args, lights, glows, protected, patch)
    images = dict(original=original, scene=scene)
    warnings = []
    if any(item['clipped'] for item in crop['keep']):
        warnings.append('LANDMARK_CLIPPED')
    if crop['scale'] > 1:
        warnings.append('SOURCE_UPSCALED')
    if actor is not None:
        if placement['clipped']:
            warnings.append('ACTOR_CLIPPED')
        for name, image, key in [('original-world', original, 'original'), ('world', scene, 'adjusted')]:
            world = image.copy()
            if placement['visiblePixels']:
                world.paste(actor, tuple(placement['pasteXY']), actor)
            images[name] = world
            checks[key]['silhouette'] = silhouette(world, matte)
        before, after = (checks[key]['silhouette'] for key in ('original', 'adjusted'))
        if after is None:
            warnings.append('NO_VISIBLE_CONTOUR')
        elif after['weakFraction'] > before['weakFraction']:
            warnings.append('MORE_WEAK_EDGES')
    checks['warnings'] = warnings
    review = _review(source, crop, images, lights, checks)
    images['review'] = review
    files = {k: k + '.png' for k in images}
    report = dict(format='art-backdrop/v1', kind='offline', reviewOnly=True, source=args.source.name,
                  sourceSha256=_sha(args.source), sourceSize=list(source.size), size=size, crop=crop,
                  controls=dict(controls, colors=args.colors, sampling=args.sampling, paletteFit=args.palette_fit,
                                lightXYWH=lights, glows=glows,
                                protectedRGB=protected), placement=placement,
                  files=files, checks=checks,
                  scope='Cover crop and declared boxes only. Verify ground contact, focal lights and depth visually.',
                  measures='Detail is mean absolute 3x3 luma residual. Weak edges have under 12% luma contrast across the alpha 128 contour. '
                           'Bright cuts count grayscale 180+ in rounded source strips. Light peak is the highest luma where protection exceeds 50%.')
    out.mkdir(parents=True)
    for name, image in images.items():
        image.save(out / files[name])
    if args.patch:
        report['patch'] = dict(name=args.patch.name, sha256=_sha(args.patch), paintedPixels=alpha[255])
    _write(out / 'backdrop.json', report)
    return dict(kind='offline', reviewOnly=True, out=str(out), report=str(out / 'backdrop.json'),
                scene=str(out / 'scene.png'), world=str(out / 'world.png') if placement else None,
                review=str(out / 'review.png'), placement=placement, checks=checks)
