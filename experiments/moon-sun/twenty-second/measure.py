"""在采集后运行 python experiments/moon-sun/twenty-second/measure.py。

使用 NumPy 和支持动画 WebP 的 Pillow。输入、输出均在
 test-results/pixel-environment/twenty-second/。metrics.json 的 method 说明口径，
cases[场景][天气] 下 global 按画法、differences 按对照组合分列。
motion[场景] 按画法和阈值分列。两个场景各输出一份原尺寸往返对照。
"""
import importlib
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
write_policy = sys.dont_write_bytecode
try:
    sys.dont_write_bytecode = True
    from nineteenth.measure import count, flat_percent, luma, narrow, signed_steps, singleton
    prior = importlib.import_module('twenty-first.measure')
finally:
    sys.dont_write_bytecode = write_policy
    sys.path.pop(0)

OUT = HERE.parents[2] / 'test-results/pixel-environment/twenty-second'
SIZE, PIXELS = prior.SIZE, prior.PIXELS
percent = prior.percent
TURN = ('previous', 'light', 'bridge', 'final')
MODES = ('stock', *TURN)
LONG = 8


def frame(name):
    path = OUT / f'{name}.png'
    with Image.open(path, formats=('PNG',)) as image:
        if image.size != SIZE:
            raise ValueError(f'{path.name} 尺寸为 {image.size}，要求 {SIZE}')
        if image.mode == 'RGB':
            image.load()
            return image
        if image.mode == 'RGBA' and image.getextrema()[3] == (255, 255):
            return image.convert('RGB')
        raise ValueError(f'{path.name} 要求不透明 RGB 原图，实际为 {image.mode}')


def reach(lines):
    # 按行推进。每个强边邻对记录到此为止的最长同极性路径，达到 LONG 即饱和。
    length = np.zeros(lines.shape, dtype=np.uint8)
    length[0] = lines[0] != 0
    for i in range(1, len(lines)):
        prev, current = lines[i - 1], lines[i]
        above, row = length[i - 1], length[i]
        np.copyto(row, above, where=current == prev)
        np.maximum(row[1:], above[:-1], out=row[1:], where=current[1:] == prev[:-1])
        np.maximum(row[:-1], above[1:], out=row[:-1], where=current[:-1] == prev[1:])
        row += current != 0
        np.minimum(row, LONG, out=row)
    return length


def long_edges(lines):
    # 上下两条路径只重合在当前行。每个邻对只计一次，包括路径两端。
    return reach(lines) + reach(lines[::-1])[::-1] >= LONG + 1


def spatial(steps, baseline):
    widths = [0, 0, 0]
    folds = strong = coherent = kept = 0
    for lines, old in zip(steps, baseline):
        strong += count(lines)
        folds += count(prior.folds(lines))
        for i in range(3):
            widths[i] += count(narrow(lines, i + 1))
        coherent += count(long_edges(lines))
        if steps is not baseline:
            # 先逐对取同位置同极性交集，再找长边，排除两条不同路径的孤立交点。
            kept += count(long_edges(np.where(lines == old, lines, np.int8(0))))
    return {
        'strong_pairs': strong, 'singletons': count(singleton((steps[0], steps[1].T))),
        'folds': folds, 'narrow': sum(widths), 'by_width': widths, 'long_pairs': coherent,
    }, kept


def difference(image, baseline, gray, reference, deltas, base_steps):
    rgb = np.asarray(ImageChops.difference(image, baseline)).max(axis=2)
    changed = count(rgb)
    delta = gray - reference
    absolute = np.abs(delta)
    before = lost = gained = 0
    for current, old in zip(deltas, base_steps):
        strength = np.abs(old)
        change = np.abs(current) - strength
        before += int(strength.sum(dtype=np.int64))
        lost += int(np.maximum(-change, 0).sum(dtype=np.int64))
        gained += int(np.maximum(change, 0).sum(dtype=np.int64))
    return {
        'changed_px': changed, 'changed_percent': percent(changed, PIXELS),
        'rgb_gt8_px': count(rgb > 8), 'rgb_gt24_px': count(rgb > 24),
        'luma_gt24_px': count(absolute > 24), 'luma_mae': round(float(absolute.mean()), 5),
        'luma_lost': int(np.maximum(-delta, 0).sum()), 'luma_gained': int(np.maximum(delta, 0).sum()),
        'contrast_before': before, 'contrast_lost': lost, 'contrast_gained': gained,
        'contrast_lost_percent': percent(lost, before), 'contrast_gained_percent': percent(gained, before),
    }


def gray_steps(gray):
    # 每个矩阵的列沿灰差采样方向，行沿长边追踪方向。
    return np.diff(gray, axis=1), np.diff(gray, axis=0).T


def measure(images):
    base = luma(images['previous'])
    base_steps = gray_steps(base)
    baseline = {t: tuple(signed_steps(d, t) for d in base_steps) for t in prior.SPATIAL}
    screen, differences = {}, {}
    for mode in images:
        image = images[mode]
        gray = base if mode == 'previous' else luma(image)
        deltas = base_steps if mode == 'previous' else gray_steps(gray)
        row = screen[mode] = {'flat5_percent': flat_percent(gray),
                              'luma_p05_p95': np.percentile(gray, [5, 95]).tolist()}
        compare = mode not in ('previous', 'ref')
        if compare:
            diff = differences[f'{mode}_vs_previous'] = difference(
                image, images['previous'], gray, base, deltas, base_steps)
        for t, old in baseline.items():
            key = f'gt{t}'
            steps = old if mode == 'previous' else tuple(signed_steps(d, t) for d in deltas)
            row[key], kept = spatial(steps, old if compare else steps)
            if compare:
                diff[key] = {'long_pairs_kept': kept}
    for diff in differences.values():
        for t in baseline:
            key = f'gt{t}'
            before = screen['previous'][key]['long_pairs']
            diff[key]['long_pairs_before'] = before
            diff[key]['long_pairs_kept_percent'] = percent(diff[key]['long_pairs_kept'], before)
    return {'global': screen, 'differences': differences}


def motion(scene, initial):
    preview = f'{scene}-turn.webp'
    report = {'preview': preview}
    pairs, previous, last_step = [], {}, {}
    for mode in TURN:
        report[mode] = {f'gt{t}': {'changes_px': [], 'reversals_px': []} for t in prior.TEMPORAL}
    for i in range(9):
        images = initial if i == 0 else {m: frame(f'{scene}-sun-{m}-turn-{i}') for m in TURN}
        pair = Image.new('RGB', (2 * SIZE[0], SIZE[1]))
        pair.paste(images['previous'], (0, 0))
        pair.paste(images['final'], (SIZE[0], 0))
        pairs.append(pair)
        for mode in TURN:
            gray = luma(images[mode])
            if i:
                delta = gray - previous[mode]
                for t in prior.TEMPORAL:
                    step = signed_steps(delta, t)
                    row = report[mode][f'gt{t}']
                    row['changes_px'].append(count(step))
                    if i > 1:
                        row['reversals_px'].append(count((step != 0) & (step == -last_step[mode, t])))
                    last_step[mode, t] = step
            previous[mode] = gray
    for mode in TURN:
        for key, row in report[mode].items():
            changes = row['changes_px']
            row['changes_percent'] = [percent(n, PIXELS) for n in changes]
            row['changes_total'] = sum(changes)
            row['change_percent'] = percent(sum(changes), PIXELS * len(changes))
            row['eligible_changes'] = sum(changes[:-1])
            row['reversals_total'] = sum(row['reversals_px'])
            row['reversal_percent'] = percent(row['reversals_total'], row['eligible_changes'])
            if mode != 'previous':
                old = report['previous'][key]
                for metric in ('changes', 'reversals'):
                    total = f'{metric}_total'
                    row[f'{metric}_vs_previous_percent'] = percent(row[total] - old[total], old[total])
    pairs[0].save(OUT / preview, save_all=True, lossless=True, method=0, duration=120, loop=0,
                  append_images=pairs[1:] + pairs[-2:0:-1])
    return report


def main():
    report = {
        'method': {
            'images': 'F72 原图 1440×810，Pillow L 灰度 0–255。全屏含天空、天气与遮挡，每景每种天气单列。百分比以 100 为满，零分母记 null。',
            'modes': 'stock 原始，previous 第二十一批综合，light 明暗分区，bridge 跨面衔接，final 两者结合。池塘 ref 为第十二批高清独立参照，只看全屏统计。',
            'global': 'flat5_percent 为完整 5×5 窗口内灰度极差 ≤8 的窗口百分比，luma_p05_p95 为全帧灰度第 5、95 百分位。gt12、gt24 为绝对灰差严格超过 12、24。',
            'spatial': 'strong_pairs 数右、下强灰差邻对，各计一次。singletons 数同时比四邻各亮或各暗超阈的格。narrow 按行和列数两端跳变超阈且反向、内部相邻差不超阈的条，by_width 分列宽 1、2、3 格。folds 数 3×3 窗内三行各恰一条同极性强边且位置为左右左或右左右，转置再数一次。允许重叠，各项不可相加。',
            'long_pairs': f'向右灰差沿行号递增追踪，向下灰差沿列号递增追踪。连续至少 {LONG} 行或列，每步横向偏移至多一格、每一对均超阈且亮暗极性一致。统计属于任意合格路径的邻对数，含端点，同方向同位置只计一次。',
            'retention': 'differences 各阈值下先取与 previous 同位置、同采样方向、同极性且均超阈的邻对，再按相同长度重算路径。long_pairs_kept_percent 为所得邻对数除以 previous 长边邻对数乘 100。微移或单处降至阈下也可能切断整段。允许折返、分叉和相邻纹理串接，斜线可贡献横竖两组邻对。不能据此判断主体轮廓、线条美感或物体身份。',
            'differences': '相对 previous。changed_px 为任一 RGB 通道不同的格数，占比除以全屏格数。rgb_gt8、rgb_gt24 看最大通道绝对差。luma_gt24 看灰度绝对差，luma_mae 为平均绝对灰差，lost、gained 分别累加变暗、变亮幅度。contrast_before 为基准全部右下邻对绝对灰差之和，lost、gained 分别累加每对减弱、增强幅度，百分比均除以基准总量。边缘移动可能同时产生损失和增强。',
            'motion': '晴日冻结 F72，正向 0–8 每步偏航 0.007 弧度，0 取静帧。gt16、gt32 各列八步同屏格绝对灰差超阈格数及全屏百分比，change_percent 为八步平均变化率。reversals_px 列以帧 1–7 为中心前后两步均超阈且反向的格数，reversal_percent 为反转总数除以前七步跳变总数乘 100。两项 vs_previous_percent 为总数相对 previous 的增减百分比。',
            'limits': '灰度忽略等亮色差。窄条、孤点和反折也含细线、高光和纹理。反转可重复计同一格，未补偿运动，混有视差、遮挡和真实细节移动，减少也可能源自细节损失。',
            'preview': '无损 WebP 左 previous 右 final 各 1440×810，每帧 120 毫秒，0–8 再 7–1 循环，倒放不参与统计，不能验证回位。',
        },
        'cases': {}, 'motion': {},
    }
    for scene in ('pond', 'mill'):
        modes = (*MODES, 'ref') if scene == 'pond' else MODES
        report['cases'][scene] = {}
        for sky in ('sun', 'night'):
            images = {m: frame(f'{scene}-{sky}-{m}') for m in modes}
            report['cases'][scene][sky] = measure(images)
            if sky == 'sun':
                report['motion'][scene] = motion(scene, images)
    (OUT / 'metrics.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf8')


if __name__ == '__main__':
    main()
