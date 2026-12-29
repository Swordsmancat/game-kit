"""Offline, paged original/result sheets and real-time side-by-side APNGs."""
from __future__ import annotations

from contextlib import contextmanager
from fractions import Fraction
from pathlib import Path, PureWindowsPath
import re
from struct import pack
from tempfile import NamedTemporaryFile

from PIL import Image, ImageDraw, ImageFont, PngImagePlugin

_PER_PAGE = 4
_WIDTH, _HEIGHT, _GAP = 1072, 320, 16
_ROW = _HEIGHT + 80
_PAPER, _TEXT, _CAPTION = '#f5f6f8', '#182332', '#465769'
_RESERVED = re.compile(r'compare(?:-\d+)?\.png|compare-motion-\d+\.apng', re.I)


def _input(root: Path, name: str | Path) -> Path:
    relative = PureWindowsPath(name)
    if relative.anchor or '..' in relative.parts or ':' in str(name):
        raise ValueError(f'Expected a run-relative image path: {name}')
    path = (root / name).resolve()
    if not path.is_relative_to(root) or (path.parent == root and _RESERVED.fullmatch(path.name)):
        raise ValueError(f'Unsafe or reserved image path: {name}')
    return path


@contextmanager
def _output(path: Path):
    if path.is_symlink():
        raise ValueError(f'Refusing linked comparison output: {path.name}')
    # Replace the directory entry, never truncate an existing file through a link.
    with NamedTemporaryFile(dir=path.parent, delete_on_close=False) as stream:
        yield stream
        stream.close()
        Path(stream.name).replace(path)


def _font():
    for face in ('msyh.ttc', 'PingFang.ttc', 'NotoSansCJK-Regular.ttc', 'DejaVuSans.ttf'):
        try:
            return ImageFont.truetype(face, 18)
        except OSError:
            continue
    return ImageFont.load_default(size=18)


def _row(index, name, font):
    row = Image.new('RGB', (_WIDTH, _ROW), _PAPER)
    draw = ImageDraw.Draw(row)
    # Keep the relative path where possible and the filename on long paths.
    label = ' '.join(name.splitlines())
    if font.getlength(label) > _WIDTH - 100:
        low, high = 0, len(label)
        while low < high:
            mid = (low + high) // 2
            if font.getlength('... ' + label[mid:]) > _WIDTH - 100:
                low = mid + 1
            else:
                high = mid
        label = '... ' + label[low:]
    draw.text((_GAP, 6), f'{index:03}    {label}', font=font, fill=_TEXT)
    return row


def _viewport(row, font, column, columns, caption):
    width = (_WIDTH - (columns + 1) * _GAP) // columns
    x = _GAP + column * (width + _GAP)
    ImageDraw.Draw(row).text((x, 35), caption, font=font, fill=_CAPTION)
    tile = Image.new('RGB', (width, _HEIGHT), '#c6ccd4')
    draw = ImageDraw.Draw(tile)
    for y in range(0, _HEIGHT, 16):
        for left in range(y % 32, width, 32):
            draw.rectangle((left, y, left + 15, y + 15), fill='#d7dce2')
    return tile, (x, 64)


def _fit(image, background):
    scale = min(background.width / image.width, background.height / image.height)
    size = tuple(max(1, round(edge * scale)) for edge in image.size)
    if image.mode not in ('RGB', 'RGBA') or 'transparency' in image.info:
        image = image.convert('RGBA')
    if size != image.size:
        image = image.resize(size, Image.Resampling.NEAREST if scale > 1 else Image.Resampling.LANCZOS)
    tile = background.copy()
    pos = ((tile.width - image.width) // 2, (tile.height - image.height) // 2)
    tile.paste(image, pos, image if image.mode == 'RGBA' else None)
    return tile


def _place(row, image, font, column, columns, caption):
    background, pos = _viewport(row, font, column, columns, caption)
    row.paste(_fit(image, background), pos)


def _motion(stream, preview, result, first, count, sheet_row, samples, font):
    # Pillow's save_all retains every frame and can merge identical poses. Stream
    # the initial pair, then only the changing right viewport, using Pillow's PNG encoder.
    background, pos = _viewport(preview, font, 1, 2, f'MOTION   {count} frames')
    chunk = PngImagePlugin.putchunk
    seq = 0
    for index in range(count):
        result.seek(first + index)
        if index in samples:
            _place(sheet_row, result, font, samples.index(index) + 1, len(samples) + 1,
                   f'FRAME   {index + 1} / {count}')
        tile = _fit(result, background)
        if index == 0:
            preview.paste(tile, pos)
            stream.write(b'\x89PNG\r\n\x1a\n')
            chunk(stream, b'IHDR', pack('>IIBBBBB', *preview.size, 8, 2, 0, 0, 0))
            chunk(stream, b'acTL', pack('>II', count, result.info.get('loop', 0)))
        frame = tile if index else preview
        offset = pos if index else (0, 0)
        delay = Fraction(result.info['duration'] / 1000).limit_denominator(65535)
        chunk(stream, b'fcTL', pack('>IIIIIHHBB', seq, *frame.size, *offset,
                                    delay.numerator, delay.denominator, 0, 0))
        seq += 1
        for kind, data, _ in PngImagePlugin.getchunks(frame):
            if kind == b'IDAT':
                if index == 0:
                    chunk(stream, kind, data)
                else:
                    chunk(stream, b'fdAT', pack('>I', seq), data)
                    seq += 1
    chunk(stream, b'IEND')


def compare(directory: Path, items: list[dict], *, original_root: Path | None = None) -> list[str]:
    """Return run-relative sheet filenames first, then motion previews by original job number."""
    from art_plan import sprite_path
    root = directory.resolve()
    pairs = []
    for index, item in enumerate(items, 1):
        if item['status'] != 'done':
            continue
        if not item.get('source') or not item.get('result'):
            raise ValueError(f'Missing comparison path for job {index}')
        source = sprite_path(original_root, item['source']) if original_root else _input(root, item['source'])
        pairs.append((index, item['name'], source, _input(root, item['result'])))
    if not pairs:
        raise ValueError('No completed image pairs to compare')

    font = _font()
    pages = (len(pairs) + _PER_PAGE - 1) // _PER_PAGE
    sheets, motions = [], []
    for start in range(0, len(pairs), _PER_PAGE):
        page = len(sheets) + 1
        batch = pairs[start:start + _PER_PAGE]
        sheet = Image.new('RGB', (_WIDTH, 44 + len(batch) * _ROW), _PAPER)
        header = f'OFFLINE   |   {len(pairs)} / {len(items)} completed     |     Page {page} / {pages}'
        ImageDraw.Draw(sheet).text((_GAP, 10), header, font=font, fill=_CAPTION)
        for slot, (index, name, source, result) in enumerate(batch):
            row = _row(index, name, font)
            with Image.open(result) as after:
                first = int(after.info.get('default_image', False))
                count = getattr(after, 'n_frames', 1) - first
                samples = sorted({0, count // 2, count - 1})
                preview = row.copy() if count > 1 else row
                with Image.open(source) as before:
                    _place(preview, before, font, 0, 2, f'ORIGINAL   {before.width} x {before.height}')
                    if count > 1:
                        _place(row, before, font, 0, len(samples) + 1, 'ORIGINAL')
                if count > 1:
                    motion = f'compare-motion-{index:03}.apng'
                    with _output(root / motion) as stream:
                        _motion(stream, preview, after, first, count, row, samples, font)
                    motions.append(motion)
                else:
                    after.seek(first)
                    _place(row, after, font, 1, 2, f'RESULT   {after.width} x {after.height}')
            sheet.paste(row, (0, 44 + slot * _ROW))
        filename = 'compare.png' if page == 1 else f'compare-{page:03}.png'
        with _output(root / filename) as stream:
            sheet.save(stream, format='PNG')
        sheets.append(filename)
    return sheets + motions
