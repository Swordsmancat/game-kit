"""Measure native foliage captures and crop aligned comparisons without resampling."""
import json
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[3] / 'test-results/pixel-environment/eighteenth'
SIZE = (1440, 810)
CASES = ('home', 'move', 'pair', 'autumn', 'five', 'import', 'ridge', 'control')


def frame(name):
    with Image.open(OUT / f'{name}.png') as image:
        if image.size != SIZE:
            raise ValueError(f'{name}.png: {image.size} != {SIZE}')
        return image.convert('RGB')


def foliage(name):
    image = frame(f'{name}-mask')
    colors = image.getcolors(2)
    if colors is None or any(rgb not in ((0, 0, 0), (255, 255, 255)) for _, rgb in colors):
        raise ValueError(f'{name}-mask.png: expected only black and white')
    return np.asarray(image.getchannel('R')) == 255


def pixels(mask):
    return int(np.count_nonzero(mask))


def bounds(mask):
    box = Image.fromarray(mask).getbbox()
    if box is None:
        raise ValueError('Cannot crop an empty foliage union')
    x0, y0, x1, y1 = box
    pad = max(16, round(max(x1 - x0, y1 - y0) * 0.08))
    return (max(0, x0 - pad), max(0, y0 - pad), min(SIZE[0], x1 + pad), min(SIZE[1], y1 + pad))


def compare(before, after, preview=None):
    left, old = before
    right, new = after
    union = old | new
    common = old & new
    old_area, new_area = pixels(old), pixels(new)
    overlap = pixels(common)
    area = old_area + new_area - overlap
    changed = np.any(np.asarray(left) != np.asarray(right), axis=2)
    inside = pixels(changed & union)
    result = {
        'before_visible_px': old_area, 'after_visible_px': new_area,
        'added_px': new_area - overlap, 'removed_px': old_area - overlap,
        'mask_symmetric_diff_px': area - overlap, 'mask_equal': area == overlap,
        'mask_union_px': area, 'mask_intersection_px': overlap,
        'mask_iou': overlap / area if area else None,
        'rgb_changed_on_intersection_px': pixels(changed & common),
        'rgb_changed_on_union_px': inside, 'rgb_changed_outside_union_px': pixels(changed) - inside,
    }
    if preview:
        box = bounds(union)
        width, height = box[2] - box[0], box[3] - box[1]
        row = Image.new('RGB', (2 * width + 6, height), '#0b1824')
        row.paste(left.crop(box), (0, 0))
        row.paste(right.crop(box), (width + 6, 0))
        row.save(OUT / preview)
        result.update(preview=preview, crop=box)
    return result


def motion(case, initial):
    image, previous = initial
    union = previous.copy()
    visible, changes, returns = [pixels(previous)], [], []
    last_change = None
    names = [f'{case}-turn-{step}' for step in range(1, 9)]
    for name in names:
        current = foliage(name)
        union |= current
        visible.append(pixels(current))
        change = current ^ previous
        changes.append(pixels(change))
        if last_change is not None:
            returns.append(pixels(last_change & change))
        previous, last_change = current, change

    box = bounds(union)
    frames = [image.crop(box)] + [frame(name).crop(box) for name in names]
    preview = f'{case}-turn.webp'
    frames[0].save(OUT / preview, save_all=True, lossless=True, loop=0, duration=110,
                   append_images=frames[1:] + frames[-2:0:-1])
    eligible = sum(changes[:-1])
    return {'visible_px': visible, 'changed_px': changes, 'return_px': returns,
            'returns_total': sum(returns), 'eligible_changes': eligible,
            'return_percent': round(100 * sum(returns) / eligible, 3) if eligible else None,
            'preview': preview, 'crop': box}


def capture(name):
    return frame(name), foliage(name)


def tint(name, mask):
    colors = np.asarray(frame(name))[mask].astype(np.int16)
    return {
        'mean_rgb': np.round(colors.mean(axis=0), 2).tolist(),
        'red_above_green_px': pixels(colors[:, 0] > colors[:, 1]),
        'visible_px': len(colors),
    }


def main():
    home = capture('home')
    report = {
        'method': {
            'mask': '1440×810。第十七批 C 从部件探针中提取红通道等于 70 的格子，生成同样的黑白剪影。pair 合并两棵树。',
            'wind': '池塘相机在 F72–F75 静止，逐帧记录可见剪影变化。遮挡和角色避让也会影响结果。',
            'cases': '各场景从关闭重绘到开启重绘。交并比为交集面积除以并集面积，空并集记 null。',
            'rgb': '原图任一 RGB 通道变化计一格。交集内统计两图均可见的叶片色差，并集内还含轮廓进出，并集外含全部其他区域。',
            'motion': '每步转 0.007 弧度。正向 0–8 帧记录占位面积、相邻帧异或面积和连续两步同格往返面积。往返总数除以前七步异或总数乘 100，零分母记 null。未补偿运动，视差和遮挡也可造成往返，不能据此判定闪烁。',
            'preview': '原尺寸裁切，左上为原点，右下不含。横排从左到右为前后图。动图共用九帧并集裁框，每帧 110 毫秒，按 0–8 再 7–1 循环。',
        },
        'cases': {},
        'reference_to_home': compare(capture('reference'), home, 'reference-home.png'),
        'motion': {}, 'wind': {}, 'reorder': {},
    }
    for case in CASES:
        rendered = home if case == 'home' else capture(case)
        preview = f'base-{case}.png' if case in ('import', 'ridge') else None
        report['cases'][case] = compare(capture(f'{case}-base'), rendered, preview)
        if case == 'autumn':
            report['home_to_autumn'] = compare(home, rendered, 'home-autumn.png')
        if case in ('home', 'import'):
            report['motion'][case] = motion(case, rendered)
            frames = [rendered] + [capture(f'{case}-wind-{i}') for i in range(73, 76)]
            deltas = [pixels(before[1] ^ after[1]) for before, after in zip(frames, frames[1:])]
            if not any(deltas):
                raise ValueError(f'No visible motion in {case}')
            report['wind'][case] = deltas
            box = bounds(np.logical_or.reduce([mask for _, mask in frames]))
            stills = [image.crop(box) for image, _ in frames]
            stills[0].save(OUT / f'{case}-wind.webp', save_all=True, lossless=True, loop=0, duration=155,
                           append_images=stills[1:] + stills[-2:0:-1])
        if case in ('import', 'ridge'):
            suffix = 'order' if case == 'import' else 'ridge-order'
            reordered = capture(suffix)
            report['reorder'][case] = compare(rendered, reordered)
            if report['reorder'][case]['rgb_changed_on_union_px']:
                raise ValueError(f'{case} canopy changed after re-export')
            diff = np.any(np.asarray(rendered[0]) != np.asarray(reordered[0]), axis=2)
            if pixels(diff):
                compare((rendered[0], diff), (reordered[0], diff), f'{case}-bark.png')
    report['import_to_control'] = compare(capture('import'), capture('control'))
    report['holdout'] = {name: compare(capture(name+'-base'), capture(name)) for name in ('holdout', 'holdout-ridge')}
    report['tints'] = {}
    for name in ('home', 'import', 'ridge'):
        before = foliage(name)
        green = tint(name, before)
        red = tint('autumn' if name == 'home' else name+'-autumn', before)
        if not (red['mean_rgb'][0] > red['mean_rgb'][1] and green['mean_rgb'][0] < green['mean_rgb'][1]):
            raise ValueError(f'{name} failed hue transfer: {green} -> {red}')
        report['tints'][name] = {'spring': green, 'autumn': red}
    report['tints']['home']['original_grade'] = tint('autumn-classic', home[1])
    if not all(report['cases'][k]['mask_symmetric_diff_px'] > 0 for k in CASES):
        raise ValueError('Every transfer must change the visible silhouette')
    (OUT / 'metrics.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf8')


if __name__ == '__main__':
    main()
