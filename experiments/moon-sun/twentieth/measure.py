"""Measure twentieth-batch PNGs and export native stock/stable turn comparisons."""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from nineteenth.measure import count, global_metrics, luma, narrow, signed_steps, singleton

OUT = HERE.parents[2] / 'test-results/pixel-environment/twentieth'
SIZE = (1440, 810)
PIXELS = SIZE[0] * SIZE[1]
MODES = ('stock', 'previous', 'area', 'structure', 'stairs', 'stable')
TURN = ('stock', 'area', 'stairs', 'stable')
THRESHOLDS = (16, 32)
COVERAGE = {'instance_or_background': (255, 145, 40), 'surface': (35, 220, 200),
            'material': (175, 105, 255)}
DECISIONS = {'area': (35, 220, 200), 'structure': (255, 205, 60),
             'stairs': (250, 80, 75), 'history': (175, 105, 255)}
PATHS = {'x': (35, 220, 200), 'y': (255, 205, 60),
         'thin_or_gap': (240, 90, 180), 'corrected': (255, 255, 255)}


def frame(name):
    path = OUT / f'{name}.png'
    with Image.open(path, formats=('PNG',)) as image:
        if image.size != SIZE:
            raise ValueError(f'{path.name}: {image.size} != {SIZE}')
        if image.mode == 'RGB':
            image.load()
            return image
        return image.convert('RGB')


def percent(n, total):
    return round(100 * n / total, 5) if total else None


def classify(name, palette, gray_limit=256):
    rgb = np.asarray(frame(name))
    r, g, b = rgb.transpose(2, 0, 1)
    background = (r == g) & (r == b)
    if gray_limit < 256:
        background &= r < gray_limit
    labels = np.zeros_like(r)
    for i, (red, green, blue) in enumerate(palette.values(), 1):
        labels[(r == red) & (g == green) & (b == blue)] = i
    invalid = (labels == 0) & ~background
    if invalid.any():
        y, x = divmod(int(invalid.argmax()), SIZE[0])
        raise ValueError(f'{name}.png: unexpected RGB {rgb[y, x].tolist()} at ({x}, {y})')
    totals = np.bincount(labels.ravel(), minlength=len(palette) + 1).tolist()
    return labels, dict(zip(('background', *palette), totals))


def coverage(prefix):
    report, masks = {}, {}
    for mode in ('competition', 'reference'):
        labels, classes = classify(f'{prefix}-{mode}', COVERAGE)
        masks[mode] = (labels == 1) | (labels == 2)
        n = classes['instance_or_background'] + classes['surface']
        report[mode] = {'classes_px': classes, 'geometry_px': n, 'geometry_percent': percent(n, PIXELS)}
    current, dense = masks.values()
    both = count(current & dense)
    a = report['competition']['geometry_px']
    b = report['reference']['geometry_px']
    different = a + b - 2 * both
    report['disagreement'] = {
        'both_px': both, 'competition_only_px': a - both, 'reference_only_px': b - both,
        'xor_px': different, 'frame_percent': percent(different, PIXELS),
        'union_percent': percent(different, a + b - both),
        'missed_reference_percent': percent(b - both, b),
    }
    return report, masks


def spatial(gray, geometry=None):
    steps = tuple(signed_steps(np.diff(gray, axis=axis), 24) for axis in (1, 0))
    row = global_metrics(gray, steps, None)
    row['singletons'] = count(singleton(steps))
    row['narrow'] = 0
    if geometry is not None:
        occupied = np.zeros_like(gray, dtype=bool)
        hits = dict.fromkeys(geometry, 0)
    for horizontal, lines in ((True, steps[0]), (False, steps[1].T)):
        for width in (1, 2, 3):
            runs = narrow(lines, width)
            if geometry is None:
                row['narrow'] += count(runs)
                continue
            # narrow indexes the pair before each run. Only the run interior counts.
            y, x = np.nonzero(runs)
            row['narrow'] += len(x)
            inside = occupied if horizontal else occupied.T
            for i in range(1, width + 1):
                inside[y, x + i] = True
            for mode, mask in geometry.items():
                cells = mask if horizontal else mask.T
                overlap = cells[y, x + 1]
                for i in range(2, width + 1):
                    overlap |= cells[y, x + i]
                hits[mode] += count(overlap)
    if geometry is not None:
        row['narrow_px'] = count(occupied)
        row['overlap'] = {}
        for mode, mask in geometry.items():
            common = count(occupied & mask)
            row['overlap'][mode] = {
                'runs': hits[mode], 'runs_percent': percent(hits[mode], row['narrow']),
                'common_px': common, 'narrow_percent': percent(common, row['narrow_px']),
                'geometry_percent': percent(common, count(mask)),
            }
    return row


def difference(gray, baseline):
    delta = np.abs(gray - baseline)
    strong = count(delta > 24)
    return {'changed_px': count(delta), 'gt24_px': strong, 'gt24_percent': percent(strong, PIXELS)}


def measure(prefix, images):
    if ImageChops.difference(images['stairs'], images['stable']).getbbox() is not None:
        raise ValueError(f'{prefix}: static stairs and stable differ in RGB')
    frame(f'{prefix}-flat')
    coverage_report, geometry = coverage(prefix)
    results = {}
    stock = previous = None
    for mode, image in images.items():
        if mode == 'stable':
            # The RGB equality check above also guarantees equal luma and spatial metrics.
            results[mode] = {**results['stairs'], 'vs_prior': {
                'changed_px': 0, 'gt24_px': 0, 'gt24_percent': 0.0}}
            continue
        gray = luma(image)
        results[mode] = spatial(gray, geometry if mode == 'stock' else None)
        if mode == 'stock':
            stock = gray
        elif mode != 'ref':
            results[mode]['vs_stock'] = difference(gray, stock)
            if mode in ('area', 'structure', 'stairs'):
                results[mode]['vs_prior'] = difference(gray, previous)
        previous = gray
    return {
        'global': results, 'coverage': coverage_report,
        'decisions_px': classify(f'{prefix}-decisions', DECISIONS)[1],
        'paths_px': classify(f'{prefix}-paths', PATHS, gray_limit=128)[1],
    }


def motion(scene, initial):
    preview = f'{scene}-turn.webp'
    report = {'preview': preview, 'stairs_vs_stable_px': [], 'stairs_vs_stable_percent': []}
    pairs, previous, last_step = [], {}, {}
    for mode in TURN:
        report[mode] = {f'gt{t}': {'changes_px': [], 'reversals_px': []} for t in THRESHOLDS}
    for i in range(9):
        images = initial if i == 0 else {
            mode: frame(f'{scene}-sun-{mode}-turn-{i}') for mode in TURN}
        pair = Image.new('RGB', (2 * SIZE[0], SIZE[1]))
        pair.paste(images['stock'], (0, 0))
        pair.paste(images['stable'], (SIZE[0], 0))
        pairs.append(pair)
        changed = count(np.asarray(ImageChops.difference(images['stairs'], images['stable'])).max(axis=2))
        report['stairs_vs_stable_px'].append(changed)
        report['stairs_vs_stable_percent'].append(percent(changed, PIXELS))
        for mode in TURN:
            gray = luma(images[mode])
            if i:
                delta = gray - previous[mode]
                for t in THRESHOLDS:
                    step = signed_steps(delta, t)
                    row = report[mode][f'gt{t}']
                    row['changes_px'].append(count(step))
                    if i > 1:
                        row['reversals_px'].append(count((step != 0) & (step == -last_step[mode, t])))
                    last_step[mode, t] = step
            previous[mode] = gray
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
            'images': 'F72，1440×810 原图。Pillow L 灰度 0–255，含天空、天气与遮挡。百分比零分母记 null。池塘 night 为雨夜，山道 night 为入夜。',
            'modes': 'stock 框架，previous 第十九批，area 纯覆盖，structure 连续结构，stairs 整段台阶，stable 加历史。静止时校验 stairs 与 stable 的 RGB 完全一致。pond 的 ref 仅为第十二批美术参照，不做逐格配对。flat 只校验原图。',
            'global': 'strong_pairs 为灰度差 >24 的相邻对，向右、向下各计一次。flat5_percent 为完整 5×5 窗口灰度极差 ≤8 的比例。luma_p05_p95 为全屏灰度分位数。vs_stock 和 vs_prior 分别对照框架和上一阶段，顺序 previous → area → structure → stairs → stable。changed_px 为灰度有变化的格数，gt24 为绝对差 >24 的格数及占全屏百分比。',
            'singletons': '内部一格同时比上、下、左、右各亮 >24 或各暗 >24。',
            'narrow': '沿行或列扫描，宽 1–3 格，两端灰度跳变方向相反且绝对值均 >24，内部相邻差均 ≤24。横竖独立按条计，孤点也能命中，二者不可相加。',
            'coverage': 'competition 为当前覆盖，reference 为更密的离线采样。实例或背景不同、同实例表面断开合计为几何竞争，百分比分母为全屏。同面材质或底色差只作标记。',
            'disagreement': '两张几何竞争二值掩码取异或，分别除以全屏和并集。missed_reference_percent 为仅密采样命中数占密采样几何竞争数的百分比。密采样也可能漏采，不代表真值。',
            'overlap': 'stock 窄条内部至少一格几何竞争即计一条 runs，除以总条数。narrow_px 为去重后的条内格数，common_px 为它与几何竞争的交集，分别除以窄条面积和竞争面积。未向边界外扩张。空间重合无法证明成因。',
            'palettes_rgb': {'competition_and_reference': COVERAGE, 'decisions': DECISIONS, 'paths': PATHS},
            'decisions_px': '纯覆盖、结构、台阶、历史改选按最终不同的最新一步着色。仅计可见色码，无法还原被覆盖的中间步骤。',
            'paths_px': '沿 X、沿 Y、薄线或孔隙、台阶纠正，按可见色码计格，非路径条数。',
            'motion': '晴日冻结 F72，偏航每步 +0.007 弧度。正向 0–8 帧按固定屏幕坐标，gt16 和 gt32 分别统计 8 次相邻灰度绝对差严格大于阈值的格数，以及以帧 1–7 为中心连续两步都超阈且反向的格数。反转总数除以前七步跳变总数，同格可重复计。stairs_vs_stable 为逐帧任一 RGB 通道不同的格数及占全屏百分比。',
            'limits': '屏幕反转混入运动、视差、遮挡和细线移过。结构级时序匹配另测。灰度忽略等亮色差，细节丢失也会减少跳变或窄条。仅作诊断，不能作为验收结论，需看原尺全景和微转。',
            'preview': '左 stock 右 stable，原尺寸无损循环 WebP，每帧 120 毫秒，0–8 再 7–1。倒放只供观察，不参与统计，不能验证回位。',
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
