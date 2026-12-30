"""Complement screen-space luminance counts with known motion and exact instance IDs."""
import json
from statistics import median
from PIL import Image, ImageChops
import numpy as np
from measure import OUT, SIZE, frame, classify, count, percent, luma

TRACKING = {'rejected': (255, 110, 66), 'matched': (35, 220, 200), 'changed': (175, 105, 255)}


def ids(key):
    rgb = np.asarray(frame(key)).astype(np.uint32)
    return rgb[:, :, 0] | rgb[:, :, 1] << 8 | rgb[:, :, 2] << 16


def delta(first, second):
    return count(np.asarray(ImageChops.difference(first, second)).max(axis=2))


def pan(scene):
    # The screen moves left exactly one cell across eight frames. A horizontal
    # A|B boundary ends one column to its left. Trace the sample it crosses.
    base = ids(scene+'-stairs-pan-0')
    left, right = base[:, 1:-2], base[:, 2:-1]
    edge = left != right
    isolated = edge & ((left != base[:, :-3]) | (right != base[:, 3:]))
    result = {'edges': count(edge), 'one_cell_or_junction': count(isolated)}
    for mode in ('area', 'stairs', 'stable'):
        name = scene+'-'+mode+'-pan-'
        start = ids(name+'0')
        if mode == 'stable':
            assert np.array_equal(start, base)
        previous = start[:, 1:-2]
        eligible = edge & (previous == left)
        bad = np.zeros_like(edge)
        backward = np.zeros_like(left, dtype=np.uint8)
        other = np.zeros_like(edge)
        for i in range(1, 9):
            image = ids(name+str(i))
            current = image[:, 1:-2]
            backward += (previous == right) & (current == left)
            other |= (current != left) & (current != right)
            if mode == 'stable':
                bad |= current != ids(scene+'-stairs-pan-'+str(i))[:, 1:-2]
            previous = current
        released = ids(name+'release')
        end = released[:, 1:-2]
        if mode == 'stable':
            assert np.array_equal(released, ids(scene+'-stairs-pan-release'))
        result[mode] = {
            'start_matches': count(eligible), 'visited_third_id': count(eligible & other),
            'backward_transitions': int(backward[eligible].sum()), 'affected_edges': count(eligible & (backward > 0)),
            'backward_on_thin_or_junction': int(backward[eligible & isolated].sum()),
            'not_yet_at_right': count(eligible & (current != right)), 'after_release_not_at_right': count(eligible & (end != right)),
            'end_vs_exact_shift': count(image[:, 1:-2] != start[:, 2:-1]),
            'release_vs_exact_shift': count(end != start[:, 2:-1]),
            'changed_on_release': count(image != released), 'ever_different_from_stairs': count(eligible & bad) if mode == 'stable' else None,
        }
    return result


def tracking(scene):
    records = {}
    for key in [f'track-{i}' for i in range(1, 9)]+['animated-tracking']:
        _, row = classify(scene+'-'+key, TRACKING)
        matched = row['matched'] + row['changed']
        row['match_percent'] = percent(matched, matched + row['rejected'])
        records[key] = row
    return records


def compare(scene):
    recording = json.loads((OUT/(scene+'-verification.json')).read_text())
    assert not recording['errors'] and recording['shaderHash'] == json.loads((OUT/'fixture.json').read_text(encoding='utf8'))['shaderHash']
    report = {'shaderHash': recording['shaderHash'], 'static_gpu_ms': {m: round(median(samples), 4) for m, samples in recording['samples']['ms'].items()}}
    report['drag_gpu_ms'] = {k: round(median(v), 4) if v else None for k, v in recording['samples']['drag'].items()}
    prior = {}
    for weather in ('sun', 'night'):
        for m, old in [('stock', 'stock'), ('previous', 'full')]:
            key = f'{scene}-{weather}-'
            with Image.open(OUT.parent/'nineteenth'/(key+old+'.png')) as ref:
                prior[weather+'-'+m] = delta(frame(key+m), ref.convert('RGB'))
        assert prior[weather+'-stock'] == prior[weather+'-previous'] == 0, prior
    report['prior_differences'] = prior
    report['pan'] = pan(scene)
    report['tracking'] = tracking(scene)
    release, held = frame(scene+'-release'), frame(scene+'-sun-stable-turn-8')
    report['turn_release'] = {'rgb_changed': delta(release, held), 'luma_gt24': count(np.abs(luma(release) - luma(held)) > 24)}
    with Image.open(OUT/(scene+'-turn.webp')) as image:
        assert image.n_frames == 16 and image.size == (SIZE[0]*2, SIZE[1])
        for i in range(image.n_frames):
            image.seek(i)
            step = min(i, 16-i)
            for side, mode in enumerate(('stock', 'stable')):
                key = scene+'-sun-'+mode+(f'-turn-{step}' if step else '')
                crop = image.crop((side*SIZE[0], 0, (side+1)*SIZE[0], SIZE[1])).convert('RGB')
                assert delta(frame(key), crop) == 0, (scene, side, i)
    print(scene, report['static_gpu_ms'], report['turn_release'], report['pan'])
    return report


if __name__ == '__main__':
    report = {'method': {
        'pan': 'F72 正交相机水平右移 1 格，每步 1/8 格。用整段版首帧每一行所有相邻异色实例 A|B，追踪 B 向左穿过的格。只去掉左右守卫边，保留单格细线和交点。反走计相邻步 B→A，第三个实例单列。纯覆盖以起始一致的子集作参考。相同实例内部的折面不计。',
        'end': '与首帧左移一格比较的偏差包含边界截断和投影舍入。松手时重新执行无历史结果，比较同一位置的 RGB 或实例变化。',
        'tracking': '逐格统计整段两侧几何匹配。match_percent 含匹配后改选，分母含所有拒绝的竞争格。原图保留位置，未证明所有对应都正确。动画取挥剑定位帧的下一帧。',
        'timing': '静止晴日预热后正反顺序交替六次，微转时另测连续八步，末帧与正常操作的实拍一致。每帧 GPU 毫秒中位数，不含显示器呈现。',
        'verification': '原版与上批综合分别对照独立第十九批原始帧。无损对照 WebP 逐帧核对两侧原图。',
    }, 'scenes': {scene: compare(scene) for scene in ('pond', 'mill')}}
    (OUT/'motion.json').write_text(json.dumps(report, ensure_ascii=False, indent=2)+'\n', encoding='utf8')
