"""Complement screen-space luminance counts with known motion and pre-ink palette codes."""
import json
from hashlib import sha256
from statistics import median
from PIL import Image, ImageChops
import numpy as np
from measure import OUT, SIZE, frame, surface, count, percent, luma

TRACKING = {'rejected': (255, 115, 60), 'matched': (35, 220, 200), 'changed': (175, 105, 255)}


def ids(key):
    rgb = np.asarray(frame(key)).astype(np.uint32)
    return rgb[:, :, 0] | rgb[:, :, 1] << 8 | rgb[:, :, 2] << 16


def delta(first, second):
    return count(np.asarray(ImageChops.difference(first, second)).max(axis=2))


def pan(scene):
    # The screen moves left exactly one cell across eight frames. A horizontal
    # A|B boundary ends one column to its left. Trace the sample it crosses.
    _, (right, _) = surface(scene+'-sun')
    result = {}
    for mode in ('previous', 'clean', 'stable'):
        name = scene+'-'+mode+'-pan-'
        start = ids(name+'0')
        left, target = start[:, :-1], start[:, 1:]
        edge = right & (left != target)
        if mode == 'stable':
            assert np.array_equal(start, ids(scene+'-clean-pan-0'))
        previous = left
        backward = np.zeros_like(left, dtype=np.uint8)
        other = np.zeros_like(edge)
        for i in range(1, 9):
            image = ids(name+str(i))
            current = image[:, :-1]
            backward += (previous == target) & (current == left)
            other |= (current != left) & (current != target)
            previous = current
        released = ids(name+'release')
        if mode == 'stable':
            assert np.array_equal(released, ids(scene+'-clean-pan-release'))
        result[mode] = {
            'edges': count(edge), 'visited_third_tone': count(edge & other),
            'backward': int(backward[edge].sum()), 'affected_edges': count(edge & (backward > 0)),
            'not_at_target': count(edge & (current != target)),
            'released_not_at_target': count(edge & (released[:, :-1] != target)),
            'changed_on_release': count(image != released),
        }
    return result


def tracking(scene):
    records = {}
    for key in [f'track-{i}' for i in range(1, 9)]+['animated-tracking']:
        rgb = np.asarray(frame(scene+'-'+key))
        row = {label: count(np.all(rgb == colour, axis=2)) for label, colour in TRACKING.items()}
        assert sum(row.values()) == count(rgb.max(axis=2))
        matched = row['matched'] + row['changed']
        row['match_percent'] = percent(matched, matched + row['rejected'])
        records[key] = row
    return records


def compare(scene):
    recording = json.loads((OUT/(scene+'-verification.json')).read_text())
    assert not recording['errors'] and recording['bundleHash'] == sha256((OUT/'index.html').read_bytes()).hexdigest()
    report = {'bundleHash': recording['bundleHash'], 'static_gpu_ms': {m: round(median(samples), 4) for m, samples in recording['samples']['ms'].items()}}
    report['drag_gpu_ms'] = {k: round(median(v), 4) if v else None for k, v in recording['samples']['drag'].items()}
    prior = {}
    for weather in ('sun', 'night'):
        for m, old in [('stock', 'stock'), ('previous', 'stable')]:
            key = f'{scene}-{weather}-'
            with Image.open(OUT.parent/'twentieth'/(key+old+'.png')) as ref:
                prior[weather+'-'+m] = delta(frame(key+m), ref.convert('RGB'))
        assert prior[weather+'-stock'] == prior[weather+'-previous'] == 0, prior
    report['prior_differences'] = prior
    report['pan'] = pan(scene)
    report['tracking'] = tracking(scene)
    for mode in ('clean', 'stable'):
        release, held = frame(scene+'-'+mode+'-release'), frame(scene+'-sun-'+mode+'-turn-8')
        report[mode+'_release'] = {'rgb_changed': delta(release, held), 'luma_gt24': count(np.abs(luma(release) - luma(held)) > 24)}
    assert delta(frame(scene+'-clean-release'), frame(scene+'-stable-release')) == 0
    with Image.open(OUT/(scene+'-turn.webp')) as image:
        assert image.n_frames == 16 and image.size == (SIZE[0]*2, SIZE[1])
        for i in range(image.n_frames):
            image.seek(i)
            step = min(i, 16-i)
            for side, mode in enumerate(('previous', 'stable')):
                key = scene+'-sun-'+mode+(f'-turn-{step}' if step else '')
                crop = image.crop((side*SIZE[0], 0, (side+1)*SIZE[0], SIZE[1])).convert('RGB')
                assert delta(frame(key), crop) == 0, (scene, side, i)
    print(scene, report['static_gpu_ms'], report['stable_release'], report['pan'])
    return report


if __name__ == '__main__':
    report = {'method': {
        'pan': '晴日 F72 右移相机八步，每步 1/8 格。取各版首帧同面水平相邻色阶 A|B，B 应左移到 A。记录 B→A 次数、八步后未到 B、松手后仍未到 B。色阶是描边前的明度和两个色度编号，跨实例或折面不计。previous 分母不同，clean 与 stable 首帧相同。包含真实第三色经过、投影和光照改变。',
        'release': '平移松手统计全屏色阶变化。转镜松手另统计成图 RGB 变化及灰差超过 24 格数，含几何和色阶历史。释放后两版必须相同。',
        'tracking': '青色与紫色为几何和色块支撑通过，紫色为最终沿用。分母为可处理格，含拒绝的橙色格。挥剑机位另取一帧。匹配不保证真实正确。',
        'timing': '静止六次交替正反顺序，转镜八步，GPU 重绘时间毫秒中位数。',
        'verification': '原版与上批综合对照独立第二十批原始帧，核对无损往返 WebP 所有帧左右两侧。',
    }, 'scenes': {scene: compare(scene) for scene in ('pond', 'mill')}}
    (OUT/'motion.json').write_text(json.dumps(report, ensure_ascii=False, indent=2)+'\n', encoding='utf8')
