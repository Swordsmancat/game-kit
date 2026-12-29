"""Paged sprite sheets. Marks never cover the unannotated native or enlarged view."""
from PIL import Image, ImageDraw

from art_compare import _font

_INK = '#16233a'
_MUTED = '#b8ccde'
_WHITE = '#f2f8ff'
_EDGES = {'nubs': '#ff626b', 'strips': '#ffcb55', 'holes': '#42ebff'}


def _label(draw, font, x, y, text, width, fill=_WHITE):
    text = ' '.join(text.splitlines())
    if text.endswith('.png'):
        text = text[:-4]
    if font.getlength(text) > width:
        # Preserve the pose suffix and as much of the actor path as fits.
        lo, hi = 0, len(text)
        while lo < hi:
            mid = (lo + hi) // 2
            if font.getlength('... ' + text[mid:]) > width:
                lo = mid + 1
            else:
                hi = mid
        text = '... ' + text[lo:]
    draw.text((x, y), text, font=font, fill=fill)


def _place(board, image, x, y, span, scale):
    if scale != 1:
        size = tuple(max(1, int(edge * scale)) for edge in image.size)
        image = image.resize(size, Image.Resampling.NEAREST if scale > 1 else Image.Resampling.LANCZOS)
    left = x + (span - image.width) // 2
    top = y + (span - image.height) // 2
    board.paste(image, (left, top), image)
    return left, top


def _tile(board, x, y, span, name, image, font, item=None, features=None):
    draw = ImageDraw.Draw(board)
    _label(draw, font, x, y, name, span)
    native = max(image.size)
    scale = min(16, span // native) if native <= span else span / native
    y += 34
    draw.rectangle((x, y, x+span-1, y+span-1), fill='#344e71')
    _place(board, image, x, y, span, scale)
    y += span + 8
    zoom = f'{scale}x' if scale >= 1 else 'fit'
    _label(draw, font, x, y, f'{image.width} x {image.height}    /    {zoom}', span, _MUTED)
    y += 36
    draw.rectangle((x, y, x+span-1, y+span-1), fill='#d7dfe9')
    if item is not None:
        left, top = _place(board, image, x, y, span, scale)
        for kind, points in item['craft']['edges'].items():
            for px, py in points:
                xx, yy = left + px*scale, top + py*scale
                draw.rectangle((xx, yy, xx+scale-1, yy+scale-1), outline=_EDGES[kind], width=max(1, scale//4))
        for xx, yy, w, h in features.values():
            draw.rectangle((left+xx*scale, top+yy*scale, left+(xx+w)*scale-1, top+(yy+h)*scale-1), outline='#48f1a6')
    else:
        _place(board, image, x, y, span, scale)
    y += span + 9
    if item is None:
        _label(draw, font, x, y, 'Reference', span, _MUTED)
    else:
        passed = item['craft']['passed']
        n = item['craft']['frame']['uniqueColors']
        label = f'{n} colors   /   ' + ('Craft OK' if passed else 'Check craft')
        _label(draw, font, x, y, label, span, '#90ebcf' if passed else '#ffcb80')
    if native > span:
        return
    # A true native view under each tile, with a common canvas baseline.
    board.paste(image, (x + (span-image.width)//2, board.height-22-image.height), image)


def draw_boards(stage, source, variants, items, features):
    font = _font()
    span = max(224, max(max(image.size) for image in variants.values()))
    if span > 1024:
        raise ValueError('Use a native sprite up to 1024px per axis for 1x review')
    # Two groups of paired treatments per page, or four poses in game order.
    per_page = 4 if span <= 512 else 2
    pages = []
    # Keep same-height pairs adjacent even when a historical baseline precedes them.
    start = 0
    while start < len(items):
        count = per_page + int(start == 0 and items[0]['name'] == 'baseline.png')
        group = items[start:start+count]
        start += len(group)
        total = len(group) + int(source is not None)
        tallest = max(variants[row['name']].height for row in group)
        if source is not None and max(source.size) <= span:
            tallest = max(tallest, source.height)
        width = max(604, 20 + (span+20)*total)
        board = Image.new('RGB', (width, 2*span + tallest + 225), _INK)
        draw = ImageDraw.Draw(board)
        draw.text((20, 12), 'Sprite review    /    Enlarged, marked, then native 1x', font=font, fill=_WHITE)
        x = 20
        for key, tint in [*_EDGES.items(), ('regions', '#48f1a6')]:
            draw.rectangle((x, 53, x+12, 65), fill=tint)
            draw.text((x+20, 45), key, font=font, fill=_MUTED)
            x += 119
        x = (width - (span+20)*total + 20)//2
        if source is not None:
            _tile(board, x, 83, span, 'Source', source, font)
            x += span + 20
        for row in group:
            _tile(board, x, 83, span, row['name'], variants[row['name']], font, row, features)
            x += span + 20
        page = f'comparison-{len(pages)+1:03}.png' if pages else 'comparison.png'
        board.save(stage / page)
        pages.append(page)
    return pages
