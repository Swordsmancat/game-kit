"""Measure native F72 captures and build lossless A/B/C comparisons."""
import json
from itertools import combinations
from pathlib import Path
from statistics import median

import numpy as np
from PIL import Image
from scipy import ndimage

OUT = Path(__file__).resolve().parents[3] / 'test-results/pixel-environment/seventeenth'
SIZE = (1440, 810)
VARIANTS = 'abc'
STEPS = range(9)
BOXES = {'willow': (980, 160, 1440, 612), 'west': (297, 453, 418, 596),
         'north': (811, 0, 921, 116), 'east': (1051, 78, 1168, 213)}
# Leave room for camera movement. Only lamp IDs are partitioned by column.
LAMP_COLUMNS = {'west': (0, 600), 'north': (600, 1000), 'east': (1000, SIZE[0])}
WILLOW, SHADE, GLASS = (70, 192, 148), (225, 142, 68), (255, 245, 192)
PALETTE = {(0, 0, 0), WILLOW, SHADE, GLASS}


def pixels(mask):
    return int(np.count_nonzero(mask))


def frame(name):
    with Image.open(OUT / f'{name}.png') as image:
        if image.size != SIZE:
            raise ValueError(f'{name}.png: {image.size} != {SIZE}')
        return image.convert('RGB')


def parts(name):
    image = frame(name)
    colors = image.getcolors(len(PALETTE))
    if colors is None or any(rgb not in PALETTE for _, rgb in colors):
        raise ValueError(f'{name}.png: unexpected part color')
    # The red channel uniquely identifies each validated RGB triplet.
    ids = np.asarray(image.getchannel('R'))
    masks = {'willow': ids == WILLOW[0]}
    for lamp, (left, right) in LAMP_COLUMNS.items():
        region = ids[:, left:right]
        shade = region == SHADE[0]
        glass = region == GLASS[0]
        masks[f'{lamp}_shade'] = shade
        masks[f'{lamp}_glass'] = glass
        masks[f'{lamp}_lamp'] = shade | glass
    return masks


def triptych(images, area, scale):
    left, top, right, bottom = BOXES[area]
    width, height = right - left, bottom - top
    row = Image.new('RGB', (3 * width + 12, height), '#0b1824')
    for i, key in enumerate(VARIANTS):
        row.paste(images[key].crop(BOXES[area]), (i * (width + 6), 0))
    if scale == 1:
        return row
    return row.resize((scale * row.width, scale * height), Image.Resampling.NEAREST)


def comparisons():
    previews = {'sun': [('willow', 'willow', 2), ('lamp', 'west', 4)],
                'silhouette': [('willow-mask', 'willow', 2), ('lamp-mask', 'west', 4)],
                'night': [('lamp-night', 'west', 4)], 'far': []}
    changed = {}
    for scene, crops in previews.items():
        images = {key: frame(f'{scene}-{key}') for key in VARIANTS}
        for filename, area, scale in crops:
            triptych(images, area, scale).save(OUT / f'{filename}.png')
        rgb = {key: np.asarray(image) for key, image in images.items()}
        changed[scene] = {}
        for a, b in combinations(VARIANTS, 2):
            diff = np.any(rgb[a] != rgb[b], axis=2)
            counts = {'full': pixels(diff)}
            if scene != 'far':
                for area, (x0, y0, x1, y1) in BOXES.items():
                    counts[area] = pixels(diff[y0:y1, x0:x1])
            changed[scene][f'{a}_to_{b}'] = counts
    return changed


def turn_previews():
    willow, lamp = [], []
    for step in STEPS:
        images = {key: frame(f'turn-{key}-{step}') for key in VARIANTS}
        willow.append(triptych(images, 'willow', 1))
        lamp.append(triptych(images, 'west', 4))
    for name, frames in [('willow', willow), ('lamp', lamp)]:
        frames[0].save(OUT / f'{name}-turn.webp', save_all=True, lossless=True,
                       append_images=frames[1:] + frames[-2:0:-1], duration=110, loop=0)


def edge_runs(edges):
    """Each row holds signed boundary crossings along a single grid line."""
    padded = np.pad(edges, ((0, 0), (1, 1)))
    left, right = padded[:, :-1], padded[:, 1:]
    change = left != right
    starts = np.nonzero(change & (right != 0))[1]
    stops = np.nonzero(change & (left != 0))[1]
    lengths = stops - starts
    histogram = np.bincount(lengths)
    return {'edge_px': int(lengths.sum()), 'runs': len(lengths),
            'length_px_counts': {str(i): int(histogram[i]) for i in np.flatnonzero(histogram)}}


def willow_shape(mask):
    filled = ndimage.binary_fill_holes(mask).astype(np.int8)
    area = pixels(mask)
    return {'visible_px': area, 'enclosed_gap_px': pixels(filled) - area,
            'horizontal': edge_runs(np.diff(filled, axis=0)),
            'vertical': edge_runs(np.diff(filled, axis=1).T)}


def glass_shape(mask):
    labels, count = ndimage.label(mask)
    sizes = np.bincount(labels.ravel())[1:]
    return {'visible_px': int(sizes.sum()), 'components': count,
            'largest_px': int(sizes.max(initial=0)), 'singletons': pixels(sizes == 1)}


def coverage(before, after):
    return {name: {'added_px': pixels(after[name] & ~mask),
                   'removed_px': pixels(mask & ~after[name])}
            for name, mask in before.items()}


def motion(key):
    series = [parts(f'mask-{key}-{i}') for i in STEPS]
    report = {}
    for name in series[0]:
        areas, changes, returns = [], [], []
        previous = last_change = None
        for masks in series:
            current = masks[name]
            areas.append(pixels(current))
            if previous is not None:
                change = current ^ previous
                changes.append(pixels(change))
                if last_change is not None:
                    returns.append(pixels(change & last_change))
                last_change = change
            previous = current
        eligible = sum(changes[:-1])
        report[name] = {'visible_px': areas, 'changed_px': changes, 'return_px': returns,
                        'returns_total': sum(returns), 'eligible_changes': eligible,
                        'return_percent': round(100 * sum(returns) / eligible, 3) if eligible else None}
    return report


def main():
    timings = json.loads((OUT / 'timings.json').read_text(encoding='utf8'))
    masks = {key: parts(f'parts-{key}') for key in VARIANTS}
    report = {
        'method': {
            'images': 'F72，1440×810。横排从左至右 A、B、C。剪影取 silhouette，受光取 sun、night。柳冠 2 倍、西岸灯 4 倍，最近邻放大。',
            'changed_pixels': '按原图 RGB 任一通道不同计一格。full 为全屏，局部框含背景，坐标左上起算、右下不含。far 拉远只计全屏。',
            'parts': '按 parts / mask 严格 RGB 分区。柳冠取全屏。各灯按半开列区间归属，shade 含罩顶、灯肋、托盘，glass 为可见玻璃，lamp 为二者并集。',
            'coverage': '从前版到后版，分别计各部件新占和退出的屏幕格。罩与玻璃互换会同时影响两个部件，不改变并集。',
            'willow': '填平未四连通至屏幕边缘的非柳叶区域后，沿相邻行列交界统计同向连续水平或竖直边长，不计画框本身。含外部可达的叶隙与离散叶片，短边也可能是正常斜线。',
            'glass': '玻璃按上下左右四连通统计可见面积、块数、最大块面积和单格块数。灯肋本身会分隔开口，不能仅凭块数判定破碎。',
            'motion': '晴日固定 F72，方位从原机位每步增加 0.007 弧度。visible_px 对应 0–8 帧，changed_px 为相邻两帧部件占位异或，return_px 为以 1–7 帧为中心的同格连续两次翻转。',
            'return_percent': '七组三帧窗口内往返次数之和除以各窗口第一步变化数之和，再乘 100。可重复计同一格，分母为零记 null。未做运动补偿，细线扫过、视差、遮挡都能产生往返，不能据此认定闪烁。',
            'webp': '柳冠原尺寸，西岸灯 4 倍。每帧 110 ms，按 0–8 再 7–1 循环。倒放只用于观看，统计仅用正向九帧。',
            'timings': '取 timings.json 各版全部同步读回样本的中位数，单位毫秒。含同步等待成本，不能直接换算播放帧率。',
        },
        'rectangles': BOXES,
        'lamp_columns': LAMP_COLUMNS,
        'changed_pixels': comparisons(),
        'willow': {key: willow_shape(data['willow']) for key, data in masks.items()},
        'glass': {key: {lamp: glass_shape(data[f'{lamp}_glass']) for lamp in LAMP_COLUMNS}
                  for key, data in masks.items()},
        'coverage': {f'{a}_to_{b}': coverage(masks[a], masks[b]) for a, b in combinations(VARIANTS, 2)},
        'motion': {key: motion(key) for key in VARIANTS},
        'renderer': timings['renderer'],
        'samples': {key: len(timings['ms'][key]) for key in VARIANTS},
        'median_ms': {key: median(timings['ms'][key]) if timings['ms'][key] else None for key in VARIANTS},
    }
    turn_previews()
    (OUT / 'evidence.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
    print(json.dumps({'sun': report['changed_pixels']['sun'], 'median_ms': report['median_ms']}))


if __name__ == '__main__':
    main()
