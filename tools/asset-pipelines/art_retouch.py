"""Inspect and revise one native sprite, with explicit permission to change its mask."""
from __future__ import annotations

import json
import os
from pathlib import Path
from shutil import copyfile
from tempfile import TemporaryDirectory

from art_grid import _colors, _sha, _stance


FORMAT = 'game-kit/retouch-selection/1'


def register(commands):
    p = commands.add_parser('retouch', help='inspect named regions, then apply indexed runs or a native PNG to a new sprite')
    p.add_argument('source', nargs='?', type=Path, help='one native PNG for inspection')
    p.add_argument('--palette', action='append', type=Path, help='palette JSON, Visual Bible or PNG, repeat to combine')
    rect = ('NAME', 'X', 'Y', 'W', 'H')
    p.add_argument('--region', action='append', nargs=5, metavar=rect,
                   help='editable rectangle, repeat for a union. Use 0 0 WIDTH HEIGHT for the entire canvas')
    p.add_argument('--protect', action='append', nargs=5, metavar=rect, help='locked rectangle, overrides every region')
    p.add_argument('--selection', type=Path, help='selection.json with optional runs [x,y,length,zero-based palette index or null]')
    p.add_argument('--patch', type=Path, help='replace using a full canvas PNG or the exact crop of a single region instead of runs')
    p.add_argument('--redraw', action='store_true', help='permit binary silhouette changes when applying an edit, including null erasures')
    p.add_argument('--out', type=Path, required=True, help='new inspection or revision directory')
    p.set_defaults(art_handler=retouch)


def _relative(path, root):
    path = path.absolute()
    # Preserve the path the artist will edit, including any symlink.
    name = os.path.relpath(path, root) if path.anchor.casefold() == root.anchor.casefold() else path
    return Path(name).as_posix()


def _reference(path, root):
    return dict(path=_relative(path, root), sha256=_sha(path))


def _check(path, digest):
    if not path.is_file() or _sha(path) != digest:
        raise ValueError(f'STALE input {path}. Inspect the source, palette and limits again.')


def _rectangles(rows):
    result = {}
    for name, *coords in rows or []:
        if not name.strip() or name in result:
            raise ValueError(f'Expected a distinct nonempty rectangle name, got {name!r}')
        result[name] = list(map(int, coords))
    return result


def _masks(size, regions, protect):
    import numpy as np
    from art_cut_io import _validate_roi

    def mask(rectangles):
        result = np.zeros(size[::-1], dtype=bool)
        for roi in rectangles.values():
            x, y, right, bottom = _validate_roi(roi, size)
            result[y:bottom, x:right] = True
        return result

    editable, locked = mask(regions), mask(protect)
    editable[locked] = False
    if not editable.any():
        raise ValueError('No editable pixels remain after protection')
    return editable, locked


def _native(path):
    from art_cut_io import _png
    image = _png(path)
    if image.getexif().get(274, 1) != 1:
        raise ValueError(f'Normalize PNG orientation before editing {path}')
    if max(image.size) > 1024:
        raise ValueError('Use a native sprite up to 1024px per axis for retouching')
    if any(image.getchannel('A').histogram()[1:255]):
        raise ValueError(f'Soft alpha in {path}. Use only transparent or opaque pixels.')
    return image


def _view(path, image, editable, locked, *, palette=(), changes=None):
    """Pair a clean, nearest-neighbor enlargement with a pixel map on the same axes."""
    import numpy as np
    from PIL import Image, ImageColor, ImageDraw

    pixels = np.full((*editable.shape, 3), (38, 47, 62), dtype='uint8')
    marks = [('Editable', editable, '#617e9c'), ('Protected', locked, '#c97bec')]
    if changes is not None:
        changed, lost, gained = changes
        marks += [('Recolored', changed & ~(lost | gained), '#ffbf45'),
                  ('Erased', lost, '#fd636a'), ('Added', gained, '#40e3b5')]
    scale = max(1, min(24, 720 // max(image.size)))
    w, h = image.width * scale, image.height * scale
    width = max(470, 2 * w + 88)
    columns = (width - 24) // 51
    rows = (len(palette) + columns - 1) // columns
    sheet = Image.new('RGB', (width, h + 70 + rows * 23), '#131a26')
    draw = ImageDraw.Draw(sheet)
    for i, (label, mask, color) in enumerate(marks):
        pixels[mask] = ImageColor.getrgb(color)
        x = 12 + i * 91
        draw.rectangle((x, 10, x + 11, 21), color)
        draw.text((x + 16, 9), label, fill='#faf7ef')
    clean = Image.new('RGB', image.size, '#39455a')
    clean.paste(image, mask=image.getchannel('A'))
    for left, tile in ((36, clean), (w + 78, Image.fromarray(pixels))):
        sheet.paste(tile.resize((w, h), Image.Resampling.NEAREST), (left, 55))
        step = max(1, (30 + scale - 1) // scale)
        for x in range(0, image.width, step):
            draw.text((left + x * scale, 36), str(x), fill='#b1c6e3')
        for y in range(0, image.height, step):
            draw.text((left - 30, 55 + y * scale), str(y), fill='#b1c6e3')
    for i, color in enumerate(palette):
        x, y = 12 + (i % columns) * 51, h + 65 + (i // columns) * 23
        draw.rectangle((x, y, x + 15, y + 15), color, outline='#a0acbf')
        draw.text((x + 20, y + 1), str(i), fill='#faf7ef')
    sheet.save(path)


def _inspect(args, stage, out):
    from art_cut_io import _digest, _write
    from art_plan import sprite_path
    from art_sprite_review import read_palette

    if not args.source or not args.palette or not args.region or args.patch or args.redraw:
        raise ValueError('Inspect SOURCE.png with --palette and --region. Use --patch or --redraw only with --selection.')
    sprite_path(args.source.parent.resolve(), args.source.name)
    source = _reference(args.source, out)
    snapshot = stage / 'source.png'
    copyfile(args.source, snapshot)
    _check(snapshot, source['sha256'])
    before = _native(snapshot)
    if not before.getbbox():
        raise ValueError('Empty source sprite')
    regions, protect = _rectangles(args.region), _rectangles(args.protect)
    editable, locked = _masks(before.size, regions, protect)
    palettes = [_reference(path, out) for path in args.palette]
    palette = read_palette(args.palette)
    _view(stage / 'inspection.png', before, editable, locked, palette=palette)
    selection = dict(format=FORMAT, source=source, size=before.size, paletteSources=palettes, palette=palette,
                     regions=regions, protect=protect,
                     next='Edit only runs. Each [x,y,length,index] goes right from a zero-based canvas pixel. '
                          'Use a zero-based palette index or null to erase with --redraw. Alternatively leave runs empty '
                          'and pass --patch with a full canvas PNG or the exact crop of a single region.')
    selection['sha256'] = _digest(selection)
    selection['runs'] = []
    _write(stage / 'selection.json', selection)
    return dict(kind='offline', report=str(out / 'selection.json'), inspection=str(out / 'inspection.png'),
                editablePixels=int(editable.sum()), next=selection['next'])


def _load(path, out):
    from art_cut_io import _digest
    data = json.loads(path.read_text(encoding='utf-8-sig'))
    if not isinstance(data, dict) or data.get('format') != FORMAT:
        raise ValueError(f'Expected {FORMAT}')
    runs = data.pop('runs', None)
    if data.pop('sha256', None) != _digest(data):
        raise ValueError('STALE selection or changed limits. Inspect again to change regions, protection or palette.')
    if not isinstance(runs, list):
        raise ValueError('Expected a runs array in selection.json')
    for ref in [data['source'], *data['paletteSources']]:
        original = path.parent / ref['path']
        _check(original, ref['sha256'])
        ref['path'] = _relative(original, out)
    snapshot = path.parent / 'source.png'
    _check(snapshot, data['source']['sha256'])
    return data, runs, _native(snapshot)


def _paint(old, runs, palette, redraw):
    import numpy as np
    from art_cut_io import _validate_roi
    edited = old.copy()
    used = np.zeros(edited.shape[:2], dtype=bool)
    for run in runs:
        if not isinstance(run, list) or len(run) != 4:
            raise ValueError('Expected each run as [x,y,length,palette index or null]')
        x, y, length, index = run
        _validate_roi([x, y, length, 1], old.shape[1::-1])
        if index is None and not redraw:
            raise ValueError('Erasing pixels with null requires --redraw')
        if index is not None and (type(index) is not int or not 0 <= index < len(palette)):
            raise ValueError(f'Invalid palette index {index!r}. Use 0..{len(palette) - 1} or null.')
        if used[y, x:x + length].any():
            raise ValueError(f'Overlapping runs on row {y}')
        used[y, x:x + length] = True
        edited[y, x:x + length] = (0, 0, 0, 0) if index is None else (*palette[index], 255)
    return edited


def _patch(old, path, regions):
    import numpy as np
    from art_cut_io import _validate_roi
    patch = _native(path)
    size = old.shape[1::-1]
    if patch.size == size:
        return np.asarray(patch)
    if len(regions) == 1:
        roi, = regions.values()
        if patch.size == tuple(roi[2:]):
            x, y, right, bottom = _validate_roi(roi, size)
            edited = old.copy()
            edited[y:bottom, x:right] = patch
            return edited
    raise ValueError('Expected a full canvas PNG or the exact crop of a single region')


def _changes(old, new, editable, locked, redraw):
    import numpy as np
    changed = np.any(old != new, axis=2)
    for invalid, reason in ((locked, 'protected pixels'), (~editable, 'pixels outside the editable regions')):
        conflict = changed & invalid
        if conflict.any():
            y, x = np.unravel_index(conflict.argmax(), conflict.shape)
            raise ValueError(f'Edit changes {reason} at ({x}, {y})')
    visible, now = old[..., 3] > 0, new[..., 3] > 0
    lost, gained = visible & ~now, now & ~visible
    if not redraw and (lost.any() or gained.any()):
        raise ValueError('Alpha changed. Restore the exact mask or explicitly request --redraw.')
    if not now.any():
        raise ValueError('The revision erases the entire sprite')
    changed &= visible | now
    if not changed.any():
        raise ValueError('No visible change to the sprite')
    return changed, lost, gained


def _details(pixels):
    """Pale pixels follow art_plan. Detail counts unlike visible horizontal/vertical pairs once."""
    import numpy as np
    visible = pixels[..., 3] > 0
    light = visible & (pixels[..., :3].min(axis=2) >= 231)
    edges = []
    for axis in (0, 1):
        rows = pixels.swapaxes(0, axis)
        mask = visible.swapaxes(0, axis)
        edges.append(mask[:-1] & mask[1:] & np.any(rows[:-1, :, :3] != rows[1:, :, :3], axis=2))
    stats = dict(visible=int(visible.sum()), transparent=int(visible.size - visible.sum()),
                 light=int(light.sum()), detailEdges=sum(int(m.sum()) for m in edges))
    return stats, light, edges


def _feature(roi, old, new, changes):
    x, y, w, h = roi
    box = slice(y, y + h), slice(x, x + w)
    before, light, edges = _details(old[box])
    after, now, remaining = _details(new[box])
    changed, lost, gained = (int(m[box].sum()) for m in changes)
    return dict(roi=roi, before=before, after=after, changed=changed, lostVisible=lost, gainedVisible=gained,
                lostTransparent=gained, gainedTransparent=lost, lostLight=int((light & ~now).sum()),
                gainedLight=int((now & ~light).sum()),
                lostDetailEdges=sum(int((a & ~b).sum()) for a, b in zip(edges, remaining)))


def _revise(args, stage, out):
    import numpy as np
    from PIL import Image
    from art_cut_io import _write
    from art_sprite_review import publish_review
    from color_oklab import rgb_to_hex

    if args.source or args.region or args.protect or args.palette:
        raise ValueError('Source, regions, protection and palette are locked by --selection. Inspect again to change them.')
    path = args.selection.resolve()
    selection = _reference(path, out)
    data, runs, before = _load(path, out)
    if bool(args.patch) == bool(runs):
        raise ValueError('Supply either --patch or nonempty runs in selection.json')
    regions = data['regions']
    editable, locked = _masks(before.size, regions, data['protect'])
    palette = [tuple(rgb) for rgb in data['palette']]
    patch = _reference(args.patch, out) if args.patch else None
    old = np.asarray(before)
    new = _patch(old, args.patch, regions) if patch else _paint(old, runs, palette, args.redraw)
    changes = _changes(old, new, editable, locked, args.redraw)
    edited = Image.fromarray(new)
    outside = set(_colors(edited)).difference(map(rgb_to_hex, palette))
    if outside:
        raise ValueError(f'Visible color {min(outside)} outside the selected palette')
    features = {name: _feature(roi, old, new, changes) for name, roi in regions.items()}
    changed, lost, gained = (int(mask.sum()) for mask in changes)
    warnings = []
    origin = _stance(old, None, 'estimated')['origin']
    after = _stance(new, None, 'estimated')['origin'] if lost or gained else origin
    if lost or gained:
        warnings.append('Silhouette changed. Check the hit mask, overlap with adjacent sprites and clipping in the game.')
    if after != origin:
        warnings.append(f'Estimated bottom anchor moved from {origin} to {after}. Verify the authored pivot and ground contact.')
    for name, stats in features.items():
        if stats['lostLight'] or stats['lostDetailEdges']:
            warnings.append(f'{name} lost highlights or color boundaries. Compare the feature at native size and zoom.')
    _view(stage / 'difference.png', edited, editable, locked, changes=changes)
    name = Path(data['source']['path']).name
    review = publish_review(stage, {name: edited}, palette, source=before, features=regions)
    item = review['items'][0]
    revision = dict(format='game-kit/retouch-revision/1', kind='offline', name=name, sha256=item['sha256'],
                    source=data['source'], paletteSources=data['paletteSources'], paletteSha256=review['paletteSha256'],
                    reviewSha256=_sha(stage / 'review.json'),
                    selection=selection, patch=patch, runs=runs, redraw=args.redraw, protect=data['protect'],
                    changed=changed, lostVisible=lost, gainedVisible=gained, maskChanged=bool(lost or gained),
                    estimatedOriginBefore=origin, estimatedOriginAfter=after, features=features,
                    metrics='Light requires all RGB channels >= 231. Detail edges join unequal visible neighbors within the region.',
                    warnings=warnings, next='Compare difference.png and comparison.png at game size. Check review.json for craft '
                                            'warnings and replay the sprite with real hit testing before approval.')
    _write(stage / 'revision.json', revision)
    return dict(kind='offline', report=str(out / 'review.json'), revision=str(out / 'revision.json'),
                difference=str(out / 'difference.png'), changed=changed, warnings=warnings,
                craftPassed=review['craftPassed'], reviewWarnings=item['warnings'], next=revision['next'])


def retouch(args):
    from art_cut_io import new_target
    new_target(args.out)
    out = args.out.resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=out.parent) as temporary:
        stage = Path(temporary) / 'retouch'
        stage.mkdir()
        result = _revise(args, stage, out) if args.selection else _inspect(args, stage, out)
        stage.rename(out)
    return result
