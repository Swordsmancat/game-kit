"""采集后执行 python -B measure.py，再执行 python -B motion.py 核验原图和往返动画。"""
import importlib.util
import json
from pathlib import Path
import sys
import warnings

from PIL import ImageChops

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[2] / 'test-results/pixel-environment/twenty-third'
SCENES = ('pond', 'mill')
MODES = ('stock', 'previous', 'stroke', 'shape', 'final')
TURN = (*MODES[1:], 'untracked')


def load_metrics():
    # 上批的读图和动画函数从模块取 OUT、TURN。单独加载一份，保留原模块和上批产物。
    spec = importlib.util.spec_from_file_location('metrics22', HERE.parent / 'twenty-second/measure.py')
    module = importlib.util.module_from_spec(spec)
    write_policy = sys.dont_write_bytecode
    try:
        sys.dont_write_bytecode = True
        spec.loader.exec_module(module)
    finally:
        sys.dont_write_bytecode = write_policy
    module.OUT, module.TURN = OUT, TURN
    return module


metrics = load_metrics()
SIZE, frame = metrics.SIZE, metrics.frame
# twenty-second/motion.py 的平移测量从同目录入口 measure 导入这些函数。
count, luma, signed_steps = metrics.count, metrics.luma, metrics.signed_steps


def identical(a, b, label):
    bounds = ImageChops.difference(a, b).getbbox()
    if bounds is not None:
        raise ValueError(f'{label} 像素不一致，差异范围 {bounds}')


def stills(scene, sky):
    prefix = f'{scene}-{sky}-'
    modes = (*MODES, 'ref') if scene == 'pond' else MODES
    images = {mode: frame(prefix + mode) for mode in modes}
    for mode, saved in (('stock', 'stock'), ('previous', 'final')):
        reference = OUT.parent / 'twenty-second' / (prefix + saved)
        identical(images[mode], frame(reference), f'{prefix}{mode} 对照 {reference}.png')
    return images


def motion(scene, images):
    # 关闭历史不改变静帧。首步两版从完全相同的 final 出发。
    report = metrics.motion(scene, {**images, 'untracked': images['final']})
    for key, tracked in report['final'].items():
        control = report['untracked'][key]
        for metric in ('changes', 'reversals'):
            samples, total = metric + '_px', metric + '_total'
            prefix = metric + '_vs_untracked_'
            tracked[prefix + 'px'] = [a - b for a, b in zip(tracked[samples], control[samples])]
            delta = tracked[total] - control[total]
            tracked[prefix + 'total'] = delta
            tracked[prefix + 'percent'] = metrics.percent(delta, control[total])
            if delta > 0:
                warnings.warn(f'{scene} {key} {metric} 开启追踪后增加 {delta} 次')
    return report


METHOD = {
    'images': 'F72 原图 1440×810，Pillow L 灰度 0–255。全屏含天空、天气和遮挡。百分比以 100 为满，分母为零记 null。',
    'modes': 'stock 框架原版，previous 第二十二批综合，stroke 轮廓重建，shape 明暗形状简化，final 两者结合。池塘 ref 为第十二批高清，只计全屏。两景日夜 stock、previous 逐像素核对第二十二批 stock、final。',
    'global': 'flat5_percent 为完整 5×5 窗内灰度极差 ≤8 的百分比。luma_p05_p95 为灰度第 5、95 百分位。gt12、gt24 为绝对灰差严格超过 12、24。',
    'spatial': 'strong_pairs 数右、下强邻对。singletons 数比四邻均亮或均暗超阈的格。narrow 数两端超阈反向、内部不超阈的横竖窄条，by_width 分宽 1、2、3 格。folds 数 3×3 内三行各恰一条同极性强边且位置左右左或右左右，转置再数一次。各项可重叠。',
    'long_pairs': f'右邻对沿行、下邻对沿列追踪。同极性、均超阈、每步横移至多一格，连续至少 {metrics.LONG} 行或列。含端点，每个合格邻对只计一次。',
    'retention': '先与 previous 取同位置、同方向、同极性且均超阈的邻对交集，再重算长边。long_pairs_kept_percent 为保留数占 previous 长边邻对数的百分比。',
    'differences': '相对 previous。changed_px 数任一 RGB 通道改变的格，百分比按全屏。rgb_gt8、rgb_gt24 看最大通道绝对差。luma_gt24 看绝对灰差，luma_mae 为平均绝对灰差。luma_lost、gained 累加变暗、变亮幅度。contrast_before 为右下邻对绝对灰差总量，lost、gained 累加减弱、增强量，百分比按基准总量。',
    'motion': '晴日冻结 F72，正向 0–8 每步偏航 0.007 弧度。gt16、gt32 各列八步同屏格绝对灰差超阈数及全屏百分比，change_percent 为八步平均。reversals_px 列以帧 1–7 为中心、连续两步均超阈且方向相反的格数。reversal_percent 按前七步跳变总数。vs_previous_percent 为总数相对 previous 增减百分比。',
    'tracking': 'stroke 与 final 在运动中追踪轮廓。untracked 仅关闭 final 的轮廓历史，0 共用 final 静帧。final 下 changes、reversals 的 vs_untracked_px 逐步列 final 减 untracked，total 为净增次数，percent 按 untracked 总数。负数表示减少。同帧 RGB 差异及相邻帧灰差 >24 见 motion.json 的 tracking。',
    'limits': '窄条、孤点和反折可含真实细节。长边可分叉或串接，轻微位移也会打断保留路径。灰度忽略等亮色差。反向可重复计同一格，未补偿视差与遮挡，减少也可能源于细节损失。',
    'preview': '无损 WebP 左 previous 右 final，各 1440×810，每帧 120 毫秒，0–8 再 7–1 循环。倒放不计统计，实际回位另验。',
}


def main():
    report = {'method': METHOD, 'cases': {}, 'motion': {}}
    for scene in SCENES:
        cases = report['cases'][scene] = {}
        for sky in ('sun', 'night'):
            images = stills(scene, sky)
            cases[sky] = metrics.measure(images)
            if sky == 'sun':
                report['motion'][scene] = motion(scene, images)
    (OUT / 'metrics.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf8')


if __name__ == '__main__':
    main()
