"""采集完成后在仓库根目录运行 python experiments/moon-sun/twenty-first/measure.py。

依赖 NumPy、Pillow（含动画 WebP）。读取 test-results/pixel-environment/twenty-first/
下的原尺寸 PNG，在同一目录写 metrics.json 和 {pond,mill}-turn.webp。
JSON 的 method 说明单位与限制。cases[场景][天气] 下 global 和 surface 按画法、
gt12/gt24 分列，origins 按阈值分列，differences 按对照组合分列。motion[场景]
按画法、gt16/gt32 分列。百分比为 0–100，分母为零记 null。
"""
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
    from nineteenth.measure import count, cross, flat_percent, luma, narrow, signed_steps, singleton
finally:
    sys.dont_write_bytecode = write_policy
    sys.path.pop(0)

OUT = HERE.parents[2] / 'test-results/pixel-environment/twenty-first'
SIZE = (1440, 810)
PIXELS = SIZE[0] * SIZE[1]
MODES = ('stock', 'previous', 'groups', 'clean', 'stable', 'paint', 'lit')
TURN = ('previous', 'clean', 'stable')
SPATIAL = (12, 24)
TEMPORAL = (16, 32)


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


def percent(n, total):
    return round(100 * n / total, 5) if total else None


def surface(prefix):
    rgb = np.asarray(frame(f'{prefix}-surface'))
    if np.any((rgb != 0) & (rgb != 255)):
        raise ValueError(f'{prefix}-surface 含非二值通道')
    valid = rgb[:, :, 2] == 255
    right = (rgb[:, :-1, 0] == 255) & valid[:, :-1] & valid[:, 1:]
    down = (rgb[:-1, :, 1] == 255) & valid[:-1, :] & valid[1:, :]
    return valid, (right, down)


def components(image, valid, links, tolerance):
    # 用横向连续段压缩四邻图。两行之间每段重复的纵向连接只需合并一次。
    rgb = np.asarray(image, dtype=np.int16)
    horizontal, vertical = (
        link & (np.abs(np.diff(rgb, axis=axis)).max(axis=2) <= tolerance)
        for link, axis in zip(links, (1, 0)))
    starts = valid.copy()
    starts[:, 1:] &= ~horizontal
    labels = starts.cumsum(dtype=np.int32).reshape(valid.shape)
    parent = np.arange(int(labels[-1, -1]) + 1, dtype=np.int32)
    vertical[:, 1:] &= ~(vertical[:, :-1] & horizontal[:-1] & horizontal[1:])
    a, b = labels[:-1][vertical], labels[1:][vertical]
    while a.size:
        # 每轮只将大编号根接到小编号根，压平路径后继续合并仍分离的端点。
        np.minimum.at(parent, np.maximum(a, b), np.minimum(a, b))
        while True:
            roots = parent[parent]
            if np.array_equal(roots, parent):
                break
            parent = roots
        a, b = parent[a], parent[b]
        separate = a != b
        a, b = a[separate], b[separate]
    areas = np.bincount(parent[labels[valid]])
    histogram = np.bincount(areas, minlength=5)
    small = histogram[1:5].tolist()
    small_px = sum(i * n for i, n in enumerate(small, 1))
    return {'total': count(areas), 'by_size_1_to_4': small, 'small': sum(small),
            'small_px': small_px, 'small_percent': percent(small_px, int(areas.sum()))}


def full_square(links):
    # 完整 3×3 内六条横边和六条竖边均可连通。
    right, down = links
    rows = right[:, :-1] & right[:, 1:]
    cols = down[:-1] & down[1:]
    return (rows[:-2] & rows[1:-1] & rows[2:] & cols[:, :-2] & cols[:, 1:-1] & cols[:, 2:])


def folds(lines):
    # 三行各有一条同极性强边，位置为左、右、左或右、左、右。
    left, right = lines[:, :-1], lines[:, 1:]
    single = (left == 0) != (right == 0)
    polarity = left + right
    return (single[:-2] & single[1:-1] & single[2:] &
            (polarity[:-2] == polarity[1:-1]) & (polarity[1:-1] == polarity[2:]) &
            (left[:-2] == left[2:]) & (left[:-2] != left[1:-1]))


def spatial(gray, links, threshold, origins):
    signals = {mode: tuple(signed_steps(np.diff(y, axis=axis), threshold) for axis in (1, 0))
               for mode, y in gray.items()}
    screen, inside = {}, {}
    left, right, up, down = cross(links)
    connected = left & right & up & down
    square = full_square(links)
    for mode, steps in signals.items():
        if mode == 'ink':
            continue
        spots = singleton(steps)
        screen[mode] = {'strong_pairs': sum(count(s) for s in steps), 'singletons': count(spots),
                        'folds': 0, 'narrow': 0, 'by_width': [0, 0, 0]}
        if mode != 'ref':
            inside[mode] = {'strong_pairs': sum(count((s != 0) & link) for s, link in zip(steps, links)),
                            'singletons': count(spots & connected), 'folds': 0,
                            'narrow': 0, 'by_width': [0, 0, 0]}

    for axis, link in enumerate(links):
        lines = {mode: s[axis].T if axis else s[axis] for mode, s in signals.items()}
        edges = link.T if axis else link
        for mode in screen:
            turns = folds(lines[mode])
            screen[mode]['folds'] += count(turns)
            if mode in inside:
                inside[mode]['folds'] += count(turns & (square.T if axis else square))
        path = edges
        for width in (1, 2, 3):
            # 第一个下标对应条前的边。宽 w 的窄条必须连续通过 w+1 条边。
            path = path[:, :-1] & edges[:, width:]
            runs = {mode: narrow(line, width) for mode, line in lines.items()}
            for scope, table in (('global', screen), ('surface', inside)):
                for mode, row in table.items():
                    n = count(runs[mode] if scope == 'global' else runs[mode] & path)
                    row['narrow'] += n
                    row['by_width'][width - 1] += n
            remaining = runs['previous'] & path
            for stage in ('paint', 'lit', 'ink'):
                origins[stage] += count(remaining & runs[stage])
                remaining &= ~runs[stage]
            origins['other'] += count(remaining)
    return screen, inside


def difference(image, baseline, gray, reference, valid, links):
    rgb = np.asarray(ImageChops.difference(image, baseline)).max(axis=2)
    changed = count(rgb)
    delta = gray - reference
    before = lost = gained = 0
    for axis, link in zip((1, 0), links):
        old = np.abs(np.diff(reference, axis=axis))[link]
        change = np.abs(np.diff(gray, axis=axis))[link] - old
        before += int(old.sum())
        lost += int(np.maximum(-change, 0).sum())
        gained += int(np.maximum(change, 0).sum())
    return {
        'changed_px': changed, 'changed_percent': percent(changed, PIXELS),
        'outside_surface_px': count((rgb != 0) & ~valid),
        'rgb_gt8_px': count(rgb > 8), 'rgb_gt24_px': count(rgb > 24),
        'luma_gt24_px': count(np.abs(delta) > 24), 'luma_mae': round(float(np.abs(delta).mean()), 5),
        'luma_lost': int(np.maximum(-delta, 0).sum()), 'luma_gained': int(np.maximum(delta, 0).sum()),
        'surface_contrast_before': before, 'surface_contrast_lost': lost,
        'surface_contrast_gained': gained, 'surface_contrast_lost_percent': percent(lost, before),
    }


def measure(prefix, images):
    if ImageChops.difference(images['clean'], images['stable']).getbbox() is not None:
        raise ValueError(f'{prefix} 停镜 clean 和 stable 的 RGB 不一致')
    valid, links = surface(prefix)
    ink = frame(f'{prefix}-ink')
    r, g, b = ink.split()
    if ImageChops.difference(r, g).getbbox() or ImageChops.difference(r, b).getbbox():
        raise ValueError(f'{prefix}-ink 应为灰度强度图')
    frame(f'{prefix}-edits')
    gray = {mode: luma(image) for mode, image in images.items() if mode != 'stable'}
    screen = {mode: {} for mode in gray}
    inside = {mode: {'components': components(images[mode], valid, links, 8)}
              for mode in gray if mode != 'ref'}
    gray['ink'] = luma(ink)
    origins = {}
    for t in SPATIAL:
        key = f'gt{t}'
        sources = dict.fromkeys(('paint', 'lit', 'ink', 'other'), 0)
        whole, strict = spatial(gray, links, t, sources)
        origins[key] = sources
        for mode, row in whole.items():
            screen[mode][key] = row
        for mode, row in strict.items():
            inside[mode][key] = row
    for mode in screen:
        y = gray[mode]
        screen[mode].update(flat5_percent=flat_percent(y), luma_p05_p95=np.percentile(y, [5, 95]).tolist())
    # 仅在逐通道校验通过后复用停镜统计。
    screen['stable'], inside['stable'] = screen['clean'], inside['clean']
    differences = {}
    for mode, base in (('previous', 'stock'), ('groups', 'previous'),
                       ('clean', 'groups'), ('clean', 'previous')):
        differences[f'{mode}_vs_{base}'] = difference(
            images[mode], images[base], gray[mode], gray[base], valid, links)
    differences['stable_vs_previous'] = differences['clean_vs_previous']
    return {
        'clean_equals_stable': True, 'eligible_px': count(valid),
        'connected_pairs': {'right': count(links[0]), 'down': count(links[1])},
        'global': screen, 'surface': inside, 'origins': origins, 'differences': differences,
        'regions': components(frame(f'{prefix}-regions'), valid, links, 0),
    }


def motion(scene, initial):
    preview = f'{scene}-turn.webp'
    report = {'preview': preview, 'clean_vs_stable_px': [], 'clean_vs_stable_percent': [],
              'clean_vs_stable_luma_gt24_px': []}
    pairs, previous, last_step = [], {}, {}
    for mode in TURN:
        report[mode] = {f'gt{t}': {'changes_px': [], 'reversals_px': []} for t in TEMPORAL}
    for i in range(9):
        images = initial if i == 0 else {
            mode: frame(f'{scene}-sun-{mode}-turn-{i}') for mode in TURN}
        pair = Image.new('RGB', (2 * SIZE[0], SIZE[1]))
        pair.paste(images['previous'], (0, 0))
        pair.paste(images['stable'], (SIZE[0], 0))
        pairs.append(pair)
        changed = count(np.asarray(ImageChops.difference(images['clean'], images['stable'])).max(axis=2))
        report['clean_vs_stable_px'].append(changed)
        report['clean_vs_stable_percent'].append(percent(changed, PIXELS))
        for mode in TURN:
            gray = luma(images[mode])
            if i:
                delta = gray - previous[mode]
                for t in TEMPORAL:
                    step = signed_steps(delta, t)
                    row = report[mode][f'gt{t}']
                    row['changes_px'].append(count(step))
                    if i > 1:
                        row['reversals_px'].append(count((step != 0) & (step == -last_step[mode, t])))
                    last_step[mode, t] = step
            previous[mode] = gray
        report['clean_vs_stable_luma_gt24_px'].append(count(np.abs(previous['clean'] - previous['stable']) > 24))
    for mode in TURN:
        for row in report[mode].values():
            row['eligible_changes'] = sum(row['changes_px'][:-1])
            row['reversals_total'] = sum(row['reversals_px'])
            row['reversal_percent'] = percent(row['reversals_total'], row['eligible_changes'])
    pairs[0].save(OUT / preview, save_all=True, lossless=True, method=0, duration=120, loop=0,
                  append_images=pairs[1:] + pairs[-2:0:-1])
    return report


def main():
    report = {
        'method': {
            'images': '1440×810 原图，Pillow L 灰度 0–255。百分比零分母记 null。每景每种天气单独统计。',
            'modes': 'stock 框架，previous 第二十批跨帧版，groups 面内分组，clean 加边界规整，stable 再加跨帧。停镜逐通道检查 clean 和 stable 完全一致。paint 无光底色，lit 连续合光，ink 轮廓强度。edits 仅核对图像格式。池塘 ref 为第十二批独立参照，只看全屏。',
            'global': '全屏含天空、天气和遮挡。flat5_percent 为完整 5×5 灰度极差 ≤8 的比例，luma_p05_p95 为全屏灰度分位数。gt12、gt24 均为严格大于该灰差阈值。',
            'surface': '所有画法用同一张 surface 的屏幕位置，B=255 才可用，R、G=255 分别表示与右、下可用邻格相连。画面边界外不计。stock 与上批选面可能不同，套用此掩码不保证是 stock 自身同面。',
            'spatial': 'strong_pairs 为右、下各计一次的强灰差邻对。singletons 为同时比四邻各亮或暗超阈的一格。narrow 沿行、列分别数宽 1–3 格、两端跳变均超阈且方向相反、内部相邻差均不超阈的条，by_width 按 1、2、3 格分列。面内要求孤格四条边或窄条两端及所有内部边全部相连。条数允许重叠，不能与孤格相加。',
            'origins': '仅分解 previous 面内窄条。按相同起点、方向和宽度，依次查 paint、lit、ink 强度图中同阈值窄条，忽略亮暗极性。首次命中归该项，均未命中归 other。四项互斥，允许中途消失。ink 是轮廓强度重合，未测实际混合贡献。首次越阈和重合均不能证明成因。',
            'components': '在可处理格上，仅沿可连四邻且 RGB 各通道差均 ≤8 的边求连通块。total 为块数，by_size_1_to_4 按面积 1–4 格分列，small 为四档合计，small_px 为其面积，small_percent 除以可处理格数。渐变可传递连通，截断处可分裂。regions 仅对伪色图做同法精确同色统计，伪色碰撞或复用会影响结果，不能当作内部组数。',
            'folds': '3×3 窗口内三行各恰好一条同极性强边，边位为左右左或右左右，转置后再数一次。面内需窗口十二条邻边全部可连。只指示局部一格反折，包含纹理与刻意细节，未追踪整段轮廓。',
            'differences': 'A_vs_B 以 B 为基准。changed_px 为任一 RGB 通道不同的格数，百分比除以全屏。outside_surface_px 为改动中 B 通道掩码排除的格数。rgb_gt8、rgb_gt24 看最大通道绝对差。luma_gt24 看灰度绝对差，luma_mae 为全屏平均绝对灰差。luma_lost、gained 分别累加变暗、变亮幅度。surface_contrast 沿可连右下邻对累加绝对灰差，before 为基准总量，lost、gained 分别累加衰减和增强量，损失百分比除以基准总量。移动边缘也可同时产生损失和增强。',
            'motion': '晴日正向 0–8，0 取停镜帧。gt16、gt32 各列八步同屏格灰差绝对值超阈格数，及以帧 1–7 为中心连续两步均超阈且方向相反的格数。反转率为反转总数除以前七步跳变总数，同格可重复计。clean_vs_stable 列九帧任一 RGB 通道不同的格数、全屏占比及灰度差 >24 的格数。',
            'limits': '屏幕反转混入视差、遮挡和真实运动，不能证明跟踪稳定或无拖影。灰度忽略等亮色差。窄条、反折和小块减少也可能损失高光、纹理和细线，需结合原尺画面判断。',
            'preview': '无损循环 WebP，左 previous 右 stable 各 1440×810，每帧 120 毫秒，0–8 再 7–1。倒放不参与统计，不能验证回位。',
        },
        'cases': {}, 'motion': {},
    }
    for scene in ('pond', 'mill'):
        modes = (*MODES, 'ref') if scene == 'pond' else MODES
        report['cases'][scene] = {}
        for sky in ('sun', 'night'):
            prefix = f'{scene}-{sky}'
            images = {mode: frame(f'{prefix}-{mode}') for mode in modes}
            report['cases'][scene][sky] = measure(prefix, images)
            if sky == 'sun':
                report['motion'][scene] = motion(scene, images)
    (OUT / 'metrics.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf8')


if __name__ == '__main__':
    main()
