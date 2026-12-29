"""Frame sources, lossless playback and revision-bound local repairs for gk:art cut."""
from __future__ import annotations

from hashlib import sha256
import json
import math
from pathlib import Path
import re
from struct import pack

from PIL import Image, ImageChops, PngImagePlugin

from art_compare import _input


def new_target(out: Path) -> None:
    if out.exists() or out.is_symlink():
        raise ValueError(f'Choose a new output directory: {out}')


def _write(path: Path, data: dict) -> None:
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False, allow_nan=False) + '\n', encoding='utf-8')


def _digest(data: dict) -> str:
    return sha256(json.dumps(data, sort_keys=True, allow_nan=False).encode()).hexdigest()


def _pixels(image: Image.Image) -> str:
    return sha256(image.tobytes()).hexdigest()


def _png(path: Path, size=None) -> Image.Image:
    with Image.open(path, formats=['PNG']) as image:
        if image.n_frames != 1 or (size and image.size != size):
            raise ValueError(f'Expected one PNG frame of size {size}, got {image.size} at {path}')
        return image.convert('RGBA')


def _atlas(path: Path) -> dict:
    data = json.loads(path.read_text(encoding='utf-8-sig'))
    if not isinstance(data, dict) or not isinstance(data.get('meta'), dict):
        raise ValueError(f'Invalid motion atlas: {path}')
    meta, frames = data['meta'], data.get('frames')
    if not isinstance(frames, list) or not frames or len(frames) != meta.get('frames'):
        raise ValueError('Atlas frame count does not match metadata')
    for i, row in enumerate(frames):
        if (not isinstance(row, dict) or row.get('index') != i or not isinstance(row.get('rgba'), str)
                or type(row.get('source_frame')) is not int or row['source_frame'] < 0):
            raise ValueError(f'Invalid atlas frame {i}')
    if not isinstance(meta.get('action'), str) or type(meta.get('loop')) is not bool:
        raise ValueError('Atlas needs an action name and loop flag')
    return data


def load(path: Path, fallback_fps: float | None, reference: Path | None) -> tuple[list, dict, dict]:
    path = path.resolve()
    if path.is_dir() and (path / 'atlas.json').is_file():
        path /= 'atlas.json'
    images, rows, bases = [], [], {}
    source = dict(action=path.stem, loop=False, name=path.name)
    fps = fallback_fps
    if path.is_dir():
        files = sorted((p for p in path.iterdir() if p.is_file() and p.suffix.lower() == '.png'),
                       key=lambda p: ([int(s) if s.isdecimal() else s for s in re.split(r'(\d+)', p.name.lower())], p.name))
        for i, file in enumerate(files):
            images.append(_png(file, images[0].size if i else None))
            rows.append(dict(source_frame=i, file=file.name))
    elif path.suffix.lower() == '.json':
        atlas = _atlas(path)
        meta, frames = atlas['meta'], atlas['frames']
        if fps is None:
            fps = meta.get('fps')
        size = meta.get('cell_width'), meta.get('cell_height')
        for k in ('action', 'loop', 'direction', 'credit', 'license', 'plugin', 'plugin_license',
                  'events', 'anchors', 'reference', 'gait', 'repairs', 'operations'):
            if k in meta:
                source[k] = meta[k]
        events = source.get('events', [])
        if not isinstance(events, list) or any(
            not isinstance(e, dict) or not isinstance(e.get('name'), str)
            or type(e.get('index')) is not int or not 0 <= e['index'] < len(frames) for e in events
        ):
            raise ValueError('Expected named atlas events with a zero-based playback index')
        source['atlasSha256'] = _digest(atlas)
        for i, row in enumerate(frames):
            images.append(_png(_input(path.parent, row['rgba']), size))
            if 'baseRgba' in row:
                if not isinstance(row['baseRgba'], str):
                    raise ValueError('Expected a relative baseRgba path')
                bases[i] = _png(_input(path.parent, row['baseRgba']), size)
            rows.append(dict(row, file=row['rgba']))
    else:
        with Image.open(path, formats=['PNG', 'GIF', 'WEBP']) as image:
            first = int(image.info.get('default_image', False))
            source['loop'] = image.info.get('loop') == 0
            for i in range(first, image.n_frames):
                image.seek(i)
                images.append(image.convert('RGBA'))
                rows.append(dict(source_frame=i - first, file=path.name, imageIndex=i, durationMs=image.info.get('duration')))
    if not rows:
        raise ValueError(f'No frames in {path}')
    if fps is None:
        fps = 24
    if type(fps) not in (int, float) or not math.isfinite(fps) or not 0 < fps <= 1000:
        raise ValueError('Expected a finite fps in (0, 1000]')
    elapsed = 0
    timed = all(row.get('durationMs') is not None for row in rows)
    if all(row.get('durationMs') is None for row in rows):
        source['timing'] = 'fps'
    for i, (row, image) in enumerate(zip(rows, images)):
        ms = row.get('durationMs')
        if ms is None:
            ms = 1000 / fps
        if type(ms) not in (int, float) or not math.isfinite(ms) or not 1 <= ms <= 65535:
            raise ValueError(f'Invalid duration of frame {i}, expected 1..65535 ms')
        row.update(index=i, durationMs=round(elapsed + ms) - round(elapsed), sha256=_pixels(image))
        elapsed += ms
    if timed and 'atlasSha256' not in source:
        fps = len(rows) * 1000 / elapsed
    source.update(width=images[0].width, height=images[0].height, frames=rows, fps=fps)
    if reference:
        source['reference'] = dict(name=reference.name, sha256=sha256(reference.read_bytes()).hexdigest())
    return images, source, bases


def save_apng(path: Path, frames: list[dict], loop: bool) -> None:
    """Reuse the exported RGBA PNG data. Do not let an encoder merge deliberate holds."""
    put = PngImagePlugin.putchunk
    seq = 0
    with path.open('xb') as dest:
        for i, row in enumerate(frames):
            with (path.parent / row['rgba']).open('rb') as src, PngImagePlugin.ChunkStream(src) as chunks:
                signature = src.read(8)
                while True:
                    kind, _, length = chunks.read()
                    data = src.read(length)
                    chunks.crc(kind, data)
                    if kind == b'IHDR':
                        if i == 0:
                            header = data
                            dest.write(signature)
                            put(dest, kind, data)
                            put(dest, b'acTL', pack('>II', len(frames), 0 if loop else 1))
                        if header != data or data[8:10] != b'\x08\x06':
                            raise ValueError('APNG frames must have matching 8-bit RGBA PNG headers')
                        put(dest, b'fcTL', pack('>I', seq), data[:8], pack('>IIHHBB', 0, 0, row['durationMs'], 1000, 0, 0))
                        seq += 1
                    elif kind == b'IDAT':
                        if i == 0:
                            put(dest, kind, data)
                        else:
                            put(dest, b'fdAT', pack('>I', seq), data)
                            seq += 1
                    elif kind == b'IEND':
                        break
        put(dest, b'IEND')


def publish(out: Path, source: dict, meta: dict, frames: list[dict], images: list,
            bases: dict | None = None, change: tuple | None = None) -> dict:
    from art_cut_review import inspect_clip, neighbors, repair_sheet

    out.mkdir(parents=True)
    (out / 'frames').mkdir()
    w, h = images[0].size
    count = len(frames)
    columns = math.ceil(math.sqrt(count))
    rows = math.ceil(count / columns)
    sheet = Image.new('RGBA', (w * columns, h * rows))
    for i, (image, row) in enumerate(zip(images, frames, strict=True)):
        x, y = i % columns * w, i // columns * h
        sheet.paste(image, (x, y))
        name = f'frames/{i:04}.png'
        image.save(out / name, compress_level=2)
        row.update(rgba=name, rect=dict(x=x, y=y, w=w, h=h))
        if change and change[0] == i:
            row['sha256'] = _pixels(image)
        elif 'sha256' not in row:
            row['sha256'] = source['frames'][row['inputIndex']]['sha256']
        if bases and i in bases:
            row.update(baseRgba=f'frames/{i:04}-base.png', baseSha256=_pixels(bases[i]))
            bases[i].save(out / row['baseRgba'])
    sheet.save(out / 'sheet.png', compress_level=2)
    del sheet
    save_apng(out / 'result.apng', frames, meta['loop'])
    meta.update(frames=count, cell_width=w, cell_height=h, atlas='atlas.json', sheet='sheet.png',
                columns=columns, rows=rows, sheet_width=w * columns, sheet_height=h * rows,
                result='result.apng', durationMs=sum(row['durationMs'] for row in frames),
                sourceSha256=_digest(source))
    if change:
        index, box, before, patch = change
        after = images[index].crop(box)
        patch.save(out / 'patch.png')
        before.save(out / 'before.png')
        repair_sheet(out, before, after)
        neighbors(out / 'neighbors.png', images, index, box, meta['loop'])
    _write(out / 'source.json', source)
    atlas = dict(meta=meta, frames=frames)
    atlas['revision'] = _digest(atlas)
    report = inspect_clip(out, images, frames, meta)
    gait = meta['gait']
    summary = dict(frames=count, durationMs=meta['durationMs'], revision=atlas['revision'],
                   events=meta['events'], gait={k: v for k, v in gait.items() if k != 'feet'} if gait else None,
                   flags=report['flags'], repairs=meta.get('repairs', []))
    _write(out / 'review.json', {**summary, **report})
    _write(out / 'atlas.json', atlas)
    return dict(out=str(out), **summary)


def _validate_roi(box, size) -> tuple:
    if not isinstance(box, list) or len(box) != 4 or any(type(n) is not int for n in box):
        raise ValueError('Expected a pixel ROI X,Y,W,H')
    x, y, w, h = box
    if not (0 <= x < x + w <= size[0] and 0 <= y < y + h <= size[1]):
        raise ValueError(f'ROI outside {size[0]}x{size[1]} canvas')
    return x, y, x + w, y + h


def repair(args) -> dict:
    from art_cut_review import neighbors

    path = args.input.resolve()
    if path.is_dir():
        path /= 'atlas.json'
    root = path.parent
    atlas = _atlas(path)
    meta, frames = atlas['meta'], atlas['frames']
    revision = _digest(dict(meta=meta, frames=frames))
    if revision != atlas.get('revision'):
        raise ValueError('STALE cut manifest or missing revision. Run cut again.')
    source = json.loads(_input(root, 'source.json').read_text(encoding='utf-8'))
    if _digest(source) != meta.get('sourceSha256'):
        raise ValueError('STALE source sequence. Run cut again.')
    size = meta['cell_width'], meta['cell_height']
    images, bases = [], {}
    for i, row in enumerate(frames):
        images.append(_png(_input(root, row['rgba']), size))
        if _pixels(images[i]) != row['sha256']:
            raise ValueError(f'STALE frame {i}. Run cut again.')
        if 'baseRgba' in row:
            bases[i] = _png(_input(root, row['baseRgba']), size)
            if _pixels(bases[i]) != row['baseSha256']:
                raise ValueError(f'STALE source layer of frame {i}')
    out = args.out
    if args.selection:
        selection = json.loads(args.selection.read_text(encoding='utf-8'))
        if not isinstance(selection, dict) or selection.get('revision') != revision:
            raise ValueError('STALE selection. Review this cut again.')
        checksum = selection.pop('sha256', None)
        if checksum != _digest(selection):
            raise ValueError('STALE selection. Review the frame and ROI again.')
        index, roi = selection['index'], selection['roi']
    else:
        index, roi = args.frame, [int(n) for n in args.roi.split(',')]
    if type(index) is not int or not 0 <= index < len(frames):
        raise ValueError(f'Expected playback slot 0..{len(frames) - 1}')
    box = _validate_roi(roi, size)
    before = images[index].crop(box)
    if not args.selection:
        out.mkdir(parents=True)
        selection = dict(revision=revision, index=index, source_frame=frames[index]['source_frame'], roi=roi)
        selection['sha256'] = _digest(selection)
        _write(out / 'selection.json', selection)
        before.save(out / 'before.png')
        neighbors(out / 'neighbors.png', images, index, box, meta['loop'])
        return dict(out=str(out), selection=str(out / 'selection.json'), **selection)
    patch = _png(args.patch, before.size)
    after = Image.alpha_composite(before, patch) if args.overlay else patch
    if not ImageChops.difference(before, after).getbbox(alpha_only=False):
        raise ValueError('The patch does not change this frame')
    bases.setdefault(index, images[index])
    images[index] = images[index].copy()
    images[index].paste(after, box)
    meta.setdefault('repairs', []).append(dict(**selection, mode='overlay' if args.overlay else 'replace',
                                               patchSha256=_pixels(patch)))
    return publish(out, source, meta, frames, images, bases, (index, box, before, patch))
