"""Measure native F72 shader captures and pair the frozen-animation yaw sweeps."""
import json
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[3] / 'test-results/pixel-environment/nineteenth'
SIZE = (1440, 810)
STAGES = ('base', 'light', 'bands', 'full')
TURN = ('stock', 'full')


def frame(name):
    with Image.open(OUT / f'{name}.png') as image:
        if image.size != SIZE:
            raise ValueError(f'{name}.png: {image.size} != {SIZE}')
        return image.convert('RGB')


def luma(image):
    return np.asarray(image.convert('L'), dtype=np.int16)


def count(mask):
    return int(np.count_nonzero(mask))


def signed_steps(delta, threshold):
    return (delta > threshold).astype(np.int8) - (delta < -threshold)


def breaks(prefix):
    depth = luma(frame(f'{prefix}-depth'))
    normal = np.asarray(frame(f'{prefix}-normal'), dtype=np.int16)
    flags = []
    for axis in (1, 0):
        z = np.abs(np.diff(depth, axis=axis)) >= 4
        n = np.any(np.abs(np.diff(normal, axis=axis)) >= 48, axis=2)
        flags.append(z.astype(np.uint8) | (n.astype(np.uint8) << 1))
    return flags


def flat_percent(gray):
    # Separable extrema over complete 5x5 windows. No padded border samples.
    low = high = gray
    for axis in (0, 1):
        low = np.lib.stride_tricks.sliding_window_view(low, 5, axis=axis).min(axis=-1)
        high = np.lib.stride_tricks.sliding_window_view(high, 5, axis=axis).max(axis=-1)
    spread = high - low
    return round(100 * count(spread <= 8) / spread.size, 3)


def global_metrics(gray, steps, geometry):
    result = {
        'flat5_percent': flat_percent(gray),
        'luma_p05_p95': np.percentile(gray, [5, 95]).tolist(),
        'strong_pairs': sum(count(s) for s in steps),
    }
    if geometry is not None:
        result['strong_at_break'] = sum(count((s != 0) & (g != 0)) for s, g in zip(steps, geometry))
    return result


def cross(pairs):
    x, y = pairs
    return x[1:-1, :-1], x[1:-1, 1:], y[:-1, 1:-1], y[1:, 1:-1]


def singleton(pairs):
    left, right, up, down = cross(pairs)
    return (left != 0) & (left == up) & (left == -right) & (left == -down)


def narrow(steps, width):
    first, last = steps[:, :-width], steps[:, width:]
    mask = (first != 0) & (first == -last)
    for i in range(1, width):
        mask &= steps[:, i:i-width] == 0
    return mask


def probes(signals, geometry, edges):
    left, right, up, down = cross(geometry)
    yield 'singletons', None, 1, {k: singleton(v) for k, v in signals.items()}, (
        left | right | up | down), edges[1:-1, 1:-1]

    # In both orientations rows run along the scan direction. The output column
    # indexes the boundary just before the first cell of a narrow run.
    for axis, direction in enumerate(('x', 'y')):
        lines = {k: v[axis] if axis == 0 else v[axis].T for k, v in signals.items()}
        flags = geometry[0] if axis == 0 else geometry[1].T
        ink = edges if axis == 0 else edges.T
        for width in (1, 2, 3):
            boundary = flags[:, :-width] | flags[:, width:]
            contour = ink[:, 1:-width]
            for i in range(1, width):
                boundary |= flags[:, i:i-width]
                contour = contour | ink[:, 1+i:i-width]
            masks = {k: narrow(v, width) for k, v in lines.items()}
            yield 'narrow', direction, width, masks, boundary, contour


def add_origins(rows, direction, width, masks, boundary, contour):
    seen = np.zeros_like(masks['full'])
    for stage in STAGES:
        present = masks[stage]
        first = present & ~seen
        seen |= present
        remaining = first & masks['full']
        clear = remaining & (boundary == 0)
        neither, z, n, both = np.bincount(boundary[first], minlength=4).tolist()
        row = rows[stage]
        for key, value in {
            'total': count(present), 'first': neither + z + n + both,
            'first_depth': z + both, 'first_normal_only': n, 'first_clear': neither,
            'in_full': count(remaining), 'in_full_clear': count(clear),
            'in_full_on_contour': count(remaining & contour),
        }.items():
            row[key] = row.get(key, 0) + value
        if row['in_full_clear'] and 'example_clear' not in row:
            y, x = divmod(int(clear.argmax()), clear.shape[1])
            if direction == 'y':
                x, y = y, x + 1
            elif direction == 'x':
                x += 1
            else:
                x, y = x + 1, y + 1
            row['example_clear'] = {'x': x, 'y': y, 'axis': direction, 'width': width}


def measure(prefix, modes, initial):
    geometry = breaks(prefix)
    edges = np.asarray(frame(f'{prefix}-edges')).max(axis=2) > 0
    results, signals = {}, {}
    for mode in (*modes, *STAGES[:-1]):
        image = initial[mode] if mode in initial else frame(f'{prefix}-{mode}')
        gray = luma(image)
        signals[mode] = tuple(signed_steps(np.diff(gray, axis=axis), 24) for axis in (1, 0))
        if mode in modes:
            results[mode] = global_metrics(gray, signals[mode], None if mode == 'ref' else geometry)

    origins = {kind: {stage: {} for stage in STAGES} for kind in ('singletons', 'narrow')}
    for kind, direction, width, masks, boundary, contour in probes(signals, geometry, edges):
        add_origins(origins[kind], direction, width, masks, boundary, contour)
        for mode, row in results.items():
            row[kind] = row.get(kind, 0) + count(masks[mode])
            if mode != 'ref':
                key = f'{kind}_clear'
                row[key] = row.get(key, 0) + count(masks[mode] & (boundary == 0))
    return {'global': results, 'break_pairs': sum(count(g) for g in geometry), 'origins': origins}


def motion(scene, initial):
    preview = f'{scene}-turn.webp'
    report = {'preview': preview}
    pairs = []
    for column, mode in enumerate(TURN):
        previous = last_step = None
        changes, reversals = [], []
        for i in range(9):
            image = initial[mode] if i == 0 else frame(f'{scene}-sun-{mode}-turn-{i}')
            if column == 0:
                pairs.append(Image.new('RGB', (2 * SIZE[0] + 8, SIZE[1]), '#09141f'))
            pairs[i].paste(image, (column * (SIZE[0] + 8), 0))
            gray = luma(image)
            if previous is not None:
                step = signed_steps(gray - previous, 32)
                changes.append(count(step))
                if last_step is not None:
                    reversals.append(count((step != 0) & (step == -last_step)))
                last_step = step
            previous = gray
        eligible = sum(changes[:-1])
        report[mode] = {
            'changes_px': changes, 'reversals_px': reversals, 'reversals_total': sum(reversals),
            'eligible_changes': eligible,
            'reversal_percent': round(100 * sum(reversals) / eligible, 3) if eligible else None,
        }
    pairs[0].save(OUT / preview, save_all=True, lossless=True, method=0, duration=110, loop=0,
                  append_images=pairs[1:] + pairs[-2:0:-1])
    return report


def main():
    report = {
        'method': {
            'images': 'F72，1440×810 原图，Pillow L 灰度 0–255。全屏含天空、天气与遮挡。只在同景同天气下比较。',
            'modes': 'A stock 分光源，B combine 合光逐格，C joint 合光邻域，full 综合。池塘 ref 为独立的第十二批高清美术参照，不与诊断图逐格配对。',
            'global': 'flat5_percent 为完整 5×5 窗口内灰度极差 ≤8 的窗口百分比。luma_p05_p95 为全帧灰度分位数。strong_pairs 为灰度差 >24 的相邻对，向右、向下各计一次。strong_at_break 为其中跨断层的对数，break_pairs 为全部断层对数。',
            'singletons': '内部一格同时比上、下、左、右各亮 >24 或各暗 >24。',
            'narrow': '沿行或列扫描，宽 1–3 格，两端灰度跳变方向相反且绝对值均 >24，内部相邻差均 ≤24。按条计数，横竖独立，孤格也能命中，两指标不可相加。',
            'origins': '按 base 材质底色含纹理、light 连续受光面、bands 过滤分档面、full 成图依次检查。total 是该阶段总数，first 是首次命中，in_full 是首次命中且成图也命中的数量，允许中途消失。孤格按坐标、窄条按起点方向和宽度匹配，忽略亮暗极性。',
            'breaks': '深度显示灰度差 ≥4（24 米映射到 0–255，两端截断）或法线显示 RGB 任一通道差 ≥48 标为断层。检查孤格四邻或窄条两端及内部。first_depth 含两者重叠，first_normal_only 仅法线，clear 表示均未检出。量化、斜面、深度截断会误判，clear 不能证明同一表面。',
            'contour': 'in_full_on_contour 为 in_full 中孤格或条内至少一格 edges 最大通道 >0 的数量。example_clear 给出 in_full_clear 的一个原图位置，左上为 (0,0)，窄条由此沿轴正向延伸。',
            'limits': '首次越阈只定位现象，明暗变化也会使已有纹理越阈。full 还含轮廓、雾、光束等处理。轮廓重合不能证明成因。灰度忽略等亮色差，细线、高光与接触影也会命中。平区增加或反转减少可能来自细节丢失，需看原图。',
            'motion': '晴日冻结 F72，每步偏航 +0.007 弧度。正向 0–8 同屏坐标统计 8 次相邻灰度差 >32 的格数和 7 次连续两步都超过阈值且反向的格数。反转总数除以前七步跳变总数乘 100，零分母记 null。同格可重复计入。未补偿运动，视差、遮挡、真实细线移过也会反转，不能据此判定闪烁或拖影。',
            'preview': '无损原图左 stock 右 full，每帧 110 毫秒，0–8 再 7–1 循环。倒放只供观察，不参与统计，不能验证回位。',
        },
        'cases': {}, 'motion': {},
    }
    for scene in ('pond', 'mill'):
        modes = ['stock', 'combine', 'joint', 'full']
        if scene == 'pond':
            modes.append('ref')
        initial = {mode: frame(f'{scene}-sun-{mode}') for mode in TURN}
        report['cases'][scene] = {
            'sun': measure(f'{scene}-sun', modes, initial),
            'night': measure(f'{scene}-night', modes, {}),
        }
        report['motion'][scene] = motion(scene, initial)
    (OUT / 'metrics.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf8')


if __name__ == '__main__':
    main()
