"""Compare common screen edges, release jumps and the actual captured motion."""
from hashlib import sha256
import json
from statistics import median

import numpy as np
from PIL import Image, ImageChops
from measure import OUT, SIZE, frame, count, luma, signed_steps

MODES = ('previous', 'final')


def changes(a, b):
    return {'rgb_changed': count(np.asarray(ImageChops.difference(a, b)).max(axis=2)),
            'luma_gt24': count(np.abs(luma(a) - luma(b)) > 24)}


def identical(a, b, label):
    assert ImageChops.difference(a, b).getbbox() is None, label


def pan(scene):
    start = {m: frame(f'{scene}-{m}-pan-0') for m in MODES}
    groups = [signed_steps(np.diff(luma(im), axis=1), 24) for im in start.values()]
    mask = (groups[0] != 0) & (groups[0] == groups[1])
    result = {'common_edges': count(mask)}
    for mode, first in start.items():
        identical(first, frame(f'{scene}-sun-{mode}'), (scene, mode, 'initial pan'))
        prefix = f'{scene}-{mode}-pan-'
        y = luma(first)
        a, b = y[:, :-1][mask], y[:, 1:][mask]
        def target_side(sample):
            return np.abs(sample - b) < np.abs(sample - a)

        prior = np.zeros(a.shape, dtype=bool)
        last = a
        backward = np.zeros(a.shape, dtype=np.uint8)
        by_strength = {12: 0, 24: 0, 32: 0}
        for i in range(1, 9):
            moved = frame(prefix+str(i))
            sample = luma(moved)[:, :-1][mask]
            current = target_side(sample)
            reverted = prior & ~current
            backward += reverted
            magnitude = np.abs(sample[reverted] - last[reverted])
            for threshold in by_strength:
                by_strength[threshold] += count(magnitude > threshold)
            prior, last = current, sample
        released = frame(prefix+'release')
        stopped = target_side(luma(released)[:, :-1][mask])
        result[mode] = {'backward': int(backward.sum()), 'affected': count(backward),
                        'backward_above': by_strength, 'behind': count(~prior), 'released_behind': count(~stopped),
                        'release': changes(moved, released)}
    return result


def verify_page(name):
    data = json.loads((OUT/f'{name}-verification.json').read_text(encoding='utf8'))
    assert not data['errors'] and data['bundleHash'] == sha256((OUT/'index.html').read_bytes()).hexdigest()
    return data


def compare(scene):
    samples = verify_page(scene)['samples']
    report = {key: {m: round(median(times), 4) if times else None for m, times in samples[key].items()}
              for key in ('ms', 'drag')}
    report['pan'] = pan(scene)
    report['emission'] = {}
    for sky in ('sun', 'night'):
        key = f'{scene}-{sky}-'
        for mode, saved in [('stock', 'stock'), ('previous', 'stable')]:
            with Image.open(OUT.parent/'twenty-first'/(key+saved+'.png')) as old:
                identical(frame(key+mode), old.convert('RGB'), key+mode)
        hot = np.asarray(frame(key+'links'))[:, :, 2] == 255
        a, b = (frame(key+m) for m in MODES)
        report['emission'][sky] = {'cells': count(hot), 'changed': count(np.asarray(ImageChops.difference(a, b))[hot].max(axis=1)),
                                   'luma_gt24': count(np.abs(luma(a)-luma(b))[hot] > 24)}
    report['turn'] = {}
    for mode in MODES:
        origin = frame(f'{scene}-sun-{mode}')
        for suffix in ('back', 'reverse-released'):
            identical(frame(f'{scene}-{mode}-{suffix}'), origin, (scene, mode, suffix))
        report['turn'][mode] = {
            'release': changes(frame(f'{scene}-sun-{mode}-turn-8'), frame(f'{scene}-{mode}-release')),
            'reverse_release': changes(frame(f'{scene}-{mode}-reverse-held'), origin)}
    with Image.open(OUT/f'{scene}-turn.webp') as im:
        w, h = SIZE
        assert im.n_frames == 16 and im.size == (2*w, h)
        for i in range(im.n_frames):
            im.seek(i)
            step = min(i, 16-i)
            for side, mode in enumerate(MODES):
                key = f'{scene}-sun-{mode}'+(f'-turn-{step}' if step else '')
                identical(frame(key), im.crop((side*w, 0, (side+1)*w, h)).convert('RGB'), (key, i))
    print(scene, report)
    return report


if __name__ == '__main__':
    report = {'bundleHash': verify_page('gallery')['bundleHash'], 'method': {
        'pan': 'F72 右移相机八步，每步 1/8 格。只取两版首帧灰差均 >24 且同极性的水平邻对 A|B。按各版自身首帧灰度，左格更接近 B 为已通过，平手归 A。backward 数通过后退回次数，affected 数受影响邻对，behind 数八步后仍偏 A 的邻对。第三色和天气也会改变结果。',
        'backward_above': '在全部反走中另数退回这一步灰差严格超过 12、24、32 的次数，不改变首帧共同邻对的筛选。',
        'release': '平移、微转和反拖回原位分别统计释放前后 RGB 变化和绝对灰差 >24 的成图像素。转镜另验反拖和大角度遮挡回位后原图完全一致。',
        'emission': '按强发光中心格统计最终 RGB 和灰差变化，包含邻接、分组和光晕的间接影响。',
        'timing': 'ms 为正反交替六次，drag 为转镜八步，均取毫秒中位数。设备及计时方法见对应场景 verification.json。',
        'verification': '核对上批原版和综合的日夜帧、两景微移起点、16 帧往返无损 WebP 左右两半。'},
        'scenes': {scene: compare(scene) for scene in ('pond', 'mill')}}
    (OUT/'motion.json').write_text(json.dumps(report, ensure_ascii=False, indent=2)+'\n', encoding='utf8')
