"""Offline examples from the four original snow-kiln plates, without a game runtime."""
from pathlib import Path

import numpy as np
from PIL import Image

from art_cut_io import _png

ROOT = Path(__file__).resolve().parent / 'snow-kiln'


def _kiln_mask(original):
    # Preserve the warm brick, lanterns, fire and reflected light on this specific plate.
    rgba = np.asarray(original)
    return Image.fromarray(np.where((rgba[:, :, 0] <= rgba[:, :, 2]) & (rgba[:, :, 3] > 0), 255, 0).astype('uint8'))


def layers():
    plates = [dict(id='远山', image='scene-sky.png'), dict(id='窑屋', image='scene-far.png', mask=_kiln_mask),
              dict(id='雪道', image='scene-floor.png', protect=True), dict(id='近栏', image='scene-front.png', protect=True)]
    variants = {
        '松烟青': {
            '远山': [[0, '#081228'], [48, '#133742'], [88, '#315b66'], [153, '#6fb9a1'], [255, '#fffbd2']],
            '窑屋': [[0, '#0a0a21'], [39, '#182538'], [86, '#395c61'], [168, '#75b2bc'], [255, '#ebfff1']]},
        '晚霞紫': {
            '远山': [[0, '#15112e'], [48, '#403559'], [88, '#885374'], [153, '#f29b7b'], [255, '#fff5cc']],
            '窑屋': [[0, '#100e20'], [39, '#272038'], [86, '#59466e'], [168, '#a781a1'], [255, '#ffdfbd']]}}
    return dict(layers=plates, variants=variants), ROOT


def sequence():
    sky, kiln, floor, front = [_png(ROOT / f'scene-{name}.png') for name in ('sky', 'far', 'floor', 'front')]
    frames, pan = [], []
    for i in range(16):
        x = 2 * i
        pan.append([-x, 0])
        # An extra pixel on the mountain plate, a one-frame roof flash and an intentional fire pulse.
        left = x + (i == 10)
        scene = sky.crop((left, 0, left + 608, 360))
        scene.alpha_composite(kiln, (-x, 0))
        if i == 5:
            scene.paste('#faffff', (149-x, 98, 165-x, 101))
        if i in (8, 9):
            box = (91-x, 206, 134-x, 231)
            scene.paste(scene.crop(box).point(lambda v: min(255, v * 1.45)), box)
        scene.alpha_composite(floor)
        scene.alpha_composite(front, (-32-i, 0))
        frames.append(scene)
    tracks = [dict(name='窑顶瓦脊', mode='pan', box=[40, 85, 150, 60], offsets=pan),
              dict(name='远山林线', mode='pan', box=[306, 106, 210, 92], offsets=pan),
              dict(name='雪道冰棱', mode='fixed', box=[38, 290, 518, 36]),
              dict(name='窑火明灭', mode='pan', box=[88, 199, 50, 37], offsets=pan, exclude={'8': '添柴', '9': '添柴'}),
              dict(name='近栏雪帽', mode='object', box=[595, 258, 13, 14], offsets=[[-i, 0] for i in range(len(frames))]),
              dict(name='转镜反例 · 缺投影', mode='turn')]
    return frames, dict(tracks=tracks, jump=32, note='雪窑分层试片。第 5 帧瓦脊闪白，第 10 帧远山多移一格。添柴有意变亮，未提供转镜投影。')
