"""在 measure.py 后运行。核对真实拖动、松手、回位和无损往返动画。"""
from hashlib import sha256
import importlib
import json
from math import isfinite
from statistics import median
import sys
import warnings

import numpy as np
from PIL import Image, ImageChops
from measure import HERE, OUT, SCENES, SIZE, count, frame, identical, luma

# 上批平移统计从入口脚本同目录的 measure 导入 frame 和 OUT，直接使用本批原图。
sys.path.insert(0, str(HERE.parent))
try:
    prior = importlib.import_module('twenty-second.motion')
finally:
    sys.path.pop(0)

MODES = ('previous', 'final')


def verify_page(name, digest):
    path = OUT / f'{name}-verification.json'
    data = json.loads(path.read_text(encoding='utf8'))
    if data['errors']:
        raise ValueError(f'{path.name} 采集报错 {data["errors"]}')
    if data['bundleHash'] != digest or data['scene'] != name:
        raise ValueError(f'{path.name} 与实景包或场景不符')
    if data['frame'] != 72 or tuple(data['dimensions']) != SIZE:
        raise ValueError(f'{path.name} 不是 F72 的 {SIZE} 原图')
    return data


def timing(samples):
    report = {}
    for key in ('ms', 'drag'):
        report[key] = {}
        for mode, times in samples[key].items():
            if times is None and key == 'drag':
                warnings.warn(f'{mode} 无转镜 GPU 计时')
                report[key][mode] = None
            elif not times or not all(isfinite(t) and t > 0 for t in times):
                raise ValueError(f'{key} {mode} 计时异常 {times}')
            else:
                report[key][mode] = round(median(times), 4)
    return report


def emission(scene, sky):
    prefix = f'{scene}-{sky}-'
    hot = np.asarray(frame(prefix + 'links'))[:, :, 2] == 255
    a, b = (frame(prefix + mode) for mode in MODES)
    diff = np.asarray(ImageChops.difference(a, b))[hot]
    result = {'cells': count(hot), 'changed': count(diff.max(axis=1)),
              'luma_gt24': count(np.abs(luma(a)[hot] - luma(b)[hot]) > 24)}
    if not result['cells'] or result['luma_gt24']:
        warnings.warn(f'{prefix}强发光标记或亮度变化需检查 {result}')
    return result


def release(scene, mode):
    origin = frame(f'{scene}-sun-{mode}')
    for suffix in ('back', 'reverse-released'):
        name = f'{scene}-{mode}-{suffix}'
        identical(frame(name), origin, name)
    return {
        'release': prior.changes(frame(f'{scene}-sun-{mode}-turn-8'), frame(f'{scene}-{mode}-release')),
        'reverse_release': prior.changes(frame(f'{scene}-{mode}-reverse-held'), origin),
    }


def verify_turn(scene):
    # 顺放时复用刚读出的 final，与同机位关闭历史的图对照。倒放只验原图。
    tracking = {'same_frame': [], 'final': [], 'untracked': []}
    previous = {}
    w, h = SIZE
    path = OUT / f'{scene}-turn.webp'
    with Image.open(path, formats=('WEBP',)) as im:
        if im.size != (2 * w, h) or im.n_frames != 16 or im.info['loop'] != 0:
            raise ValueError(f'{path.name} 应为 {2*w}×{h}、16 帧、无限循环')
        for i in range(im.n_frames):
            im.seek(i)
            im.load()
            if im.info['duration'] != 120 or ('A' in im.getbands() and im.getextrema()[3] != (255, 255)):
                raise ValueError(f'{path.name} 第 {i} 帧时长或透明度异常')
            step = min(i, 16 - i)
            suffix = f'-turn-{step}' if step else ''
            for side, mode in enumerate(MODES):
                name = f'{scene}-sun-{mode}{suffix}'
                image = frame(name)
                half = im.crop((side * w, 0, (side + 1) * w, h))
                identical(image, half if half.mode == 'RGB' else half.convert('RGB'), f'{path.name} 第 {i} 帧 {name}')
                if mode != 'final' or i > 8:
                    continue
                if i == 0:
                    previous = {'final': image, 'untracked': image}
                    continue
                control = frame(f'{scene}-sun-untracked{suffix}')
                tracking['same_frame'].append(prior.changes(image, control))
                for variant, current in (('final', image), ('untracked', control)):
                    delta = prior.changes(previous[variant], current)
                    if not delta['rgb_changed']:
                        raise ValueError(f'{scene} {variant} 微转第 {i} 步画面未变化')
                    tracking[variant].append(delta)
                    previous[variant] = current
    if not any(row['rgb_changed'] for row in tracking['same_frame']):
        warnings.warn(f'{scene} 八步追踪开关画面完全相同')
    return tracking


def compare(scene, digest):
    report = timing(verify_page(scene, digest)['samples'])
    report['pan'] = prior.pan(scene)
    report['emission'] = {sky: emission(scene, sky) for sky in ('sun', 'night')}
    report['turn'] = {mode: release(scene, mode) for mode in MODES}
    report['tracking'] = verify_turn(scene)
    pan = report['pan']
    if not pan['common_edges']:
        raise ValueError(f'{scene} 平移首帧无共同强边')
    for label, before, after in (
        ('平移反走', pan['previous']['backward'], pan['final']['backward']),
        ('平移强反走', pan['previous']['backward_above'][24], pan['final']['backward_above'][24]),
        ('平移松手', pan['previous']['release']['luma_gt24'], pan['final']['release']['luma_gt24']),
        ('微转松手', report['turn']['previous']['release']['luma_gt24'], report['turn']['final']['release']['luma_gt24']),
    ):
        if after > before:
            warnings.warn(f'{scene} {label}次数增加 {before} → {after}')
    return report


METHOD = {
    'pan': 'F72 相机右移八步，每步 1/8 格。取 previous 和 final 起始灰差均 >24 且同极性的水平邻对 A|B。按各版首帧，左格灰度更接近 B 为通过，平手归 A。backward 数通过后退回次数，affected 数受影响邻对，behind、released_behind 数末步和松手后偏 A 的邻对。第三色和天气也会改变结果。',
    'backward_above': '按退回这一步绝对灰差严格超过 12、24、32 另计次数。',
    'release': '平移、微转和反拖回原位分别统计释放前后任一 RGB 通道变化及绝对灰差 >24 的格数。反拖松手和大角度遮挡回位须与各自起点逐像素一致。',
    'emission': 'links 蓝通道为 255 的强发光中心格。按 previous 与 final 统计最终 RGB 和灰度变化，含邻接及光晕的间接影响。',
    'timing': 'ms 为静止重绘，drag 为转镜，均取毫秒中位数。无转镜 GPU 样本记 null。设备及方法见场景 verification.json。',
    'tracking': '晴日微转第 1–8 步。same_frame 对比每步 final 与 untracked。final、untracked 各对比本步与上一步，起点共用 final。rgb_changed 数任一 RGB 通道不同的格，luma_gt24 数绝对灰差 >24 的格。另见 metrics.json 中 gt16、gt32 的逐步跳变和反向。',
    'verification': 'measure.py 核对上批原版与综合的两景日夜原图。此处核对采集包、平移起点、真实回位和 16 帧往返 WebP，左 previous 右 final，每帧 120 毫秒。',
}


def main():
    if not __debug__:
        raise RuntimeError('平移起点检查依赖 assert，请关闭 Python 优化模式')
    digest = sha256((OUT / 'index.html').read_bytes()).hexdigest()
    verify_page('gallery', digest)
    report = {'bundleHash': digest, 'method': METHOD,
              'scenes': {scene: compare(scene, digest) for scene in SCENES}}
    (OUT / 'motion.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf8')


if __name__ == '__main__':
    main()
