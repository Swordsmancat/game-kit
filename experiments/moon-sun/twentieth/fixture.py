"""Score the real GPU choices against known projected geometry, in logical cells."""
import json
from pathlib import Path
import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[3] / 'test-results/pixel-environment/twentieth'
MODES = ['area', 'structure', 'stairs', 'stable']


def steps(edge):
    # Adjacent full plateau lengths on a descending arc should not increase.
    # For slope .21 the only ideal straight runs are four or five pixels.
    return np.diff(np.flatnonzero(np.diff(edge)))


def score(choices, shifts, diameter):
    y = np.arange(4, 44) + .5
    x = np.arange(6, 154) + .5
    forward = shifts[:17]
    rod = choices[:, 4:44, :40] == 2
    slit = choices[:, 4:44, 56:85] == 1
    # The analytic rod and opening are fully inside these two scan windows.
    result = {}
    for feature, mask, centre, start in [('rod', rod, 21, 0), ('slit', slit, 66, 56)]:
        width = mask.sum(axis=2)
        error = np.where(mask, np.abs(np.arange(mask.shape[2]) + start + .5 + shifts[:, None, None] -
                                       (centre + .21 * y[:, None])), np.inf).min(axis=2)
        left = np.where(mask, np.arange(mask.shape[2]), 1000).min(axis=2)
        right = np.where(mask, np.arange(mask.shape[2]), -1000).max(axis=2)
        breaks = ((left[:, 1:] > right[:, :-1]+1) | (right[:, 1:] < left[:, :-1]-1))
        result[feature] = {'missing': int((width == 0).sum()), 'disconnected': int(breaks.sum()),
                           'wide': int((width > 1).sum()), 'max_distance_visible': round(float(error[width > 0].max()), 5) if mask.any() else None,
                           'mean_width': round(float(width.mean()), 4), 'projected_width': diameter}
    for kind, start in [('straight', 48), ('ripple', 96), ('arc', 144)]:
        band = choices[:, start:start+48, 6:154] == 2
        edge = band.sum(axis=1) + start
        u = x + shifts[:, None]
        expected = 48+np.sqrt(136**2-(u-80)**2) if kind == 'arc' else start+5+.21*u
        projection = expected if kind == 'straight' else expected+.17*np.sin(u*1.55)
        jitter = np.diff(edge[:len(forward)], axis=0)
        # Count motion against the known ideal direction of the same boundary,
        # excluding only columns that actually straddle the extremum.
        reverse = jitter < 0 if kind != 'arc' else np.where(x < 78, jitter < 0, (x >= 80) & (jitter > 0))
        if kind == 'arc':
            uneven = sum(int((np.diff(steps(half)) > 0).sum()) for row in edge for half in (row[74:], row[73::-1]))
        else:
            uneven = sum(int((~np.isin(steps(row), [4, 5])).sum()) for row in edge)
        result[kind] = {'irregular_steps': uneven, 'backwards': int(reverse.sum()),
                        'holes': int((np.diff(band.astype(np.int8), axis=1) > 0).sum()),
                        'max_projection_error': round(float(abs(edge-projection).max()), 5),
                        'ideal_mae': round(float(abs(edge-expected).mean()), 5),
                        'return_disagreement': int((edge[0] != edge[-1]).sum())}
    u = np.arange(160) + .5 + shifts[:, None]
    wall = choices[:, 207, :] == 3
    offset = u - (53. + shifts[:, None]*9.)
    inside = (offset >= 1/3) & (offset < 26-1/3)
    outside = (offset < -1/3) | (offset >= 26+1/3)
    reveal = inside[:-1] & outside[1:]
    result['occlusion'] = {'fully_covered_errors': int((inside & ~wall).sum()),
                           'stale_front': int((outside & wall).sum()), 'revealed': int(reveal.sum()),
                           'reveal_errors': int(((choices[1:, 207] != np.where(u[1:] % 12 < 4, 2, 1)) &
                                                 reveal & (abs(u[1:] - np.round(u[1:])) > 1/3)).sum())}
    return result


def main():
    cfg = json.loads((OUT/'fixture-input.json').read_text())
    shifts = np.array(cfg['shifts'][:33])
    raw = np.fromfile(OUT/'fixture.rgba', dtype='u1').reshape(len(cfg['widths']), len(cfg['shifts']), cfg['h'], cfg['w'], 4)
    if not np.isin(raw, [1, 2, 3]).all():
        raise ValueError('Invalid fixture surface ID')
    report = {'shaderHash': cfg['shaderHash'], 'method': '3×3 同一组着色器。横移 0–2 格再回位，每步 1/8 格，每宽度 33 帧。细杆与缝每帧各 40 行，断开按相邻行缺失或横距超过一格。直线与扰动线统计长度非 4、5 的完整台阶，弧线统计从顶向外变长的完整台阶。反走只计正向 16 步，按光滑目标判断。误差用格为单位。', 'widths': {}}
    for d, samples in zip(cfg['widths'], raw):
        report['widths'][d] = {mode: score(samples[:33, ..., i], shifts, d) for i, mode in enumerate(MODES)}
    report['oscillation'] = {'method': '短边区域横移 ±0.035 格共 9 帧。计同格连续两次换面后回到起始面的次数，输入确有往复运动。'}
    for i, mode in enumerate(MODES):
        patch = raw[0, 33:, :48, 105:145, i]
        report['oscillation'][mode] = int(((patch[2:] == patch[:-2]) & (patch[2:] != patch[1:-1])).sum())
    print(report['oscillation'])
    assert report['oscillation']['stable'] < report['oscillation']['stairs']
    (OUT/'fixture.json').write_text(json.dumps(report, ensure_ascii=False, indent=2)+'\n', encoding='utf8')
    # Rows follow the mode order. Crop the thin shapes and the two corrugated runs.
    colors = np.array([[0, 0, 0], [21, 41, 52], [239, 196, 112], [98, 203, 172]], dtype='u1')
    strip = np.concatenate([np.concatenate([a[:48, :96], a[96:144], a[144:192]], axis=1)[::-1] for a in raw[0, 0].transpose(2, 0, 1)])
    image = Image.fromarray(colors[strip]); image.resize((image.width*3, image.height*3), Image.Resampling.NEAREST).save(OUT/'fixture.png')
    for d, results in report['widths'].items():
        for mode, row in results.items():
            print(d, mode, *(row[k]['missing'] for k in ('rod', 'slit')), *(row[k]['irregular_steps'] for k in ('straight', 'ripple', 'arc')), row['ripple']['backwards'], row['arc']['backwards'])
            assert not any(row['occlusion'][k] for k in ('fully_covered_errors', 'stale_front', 'reveal_errors'))
            assert row['occlusion']['revealed'] > 0
            for k in ('straight', 'ripple', 'arc'):
                assert row[k]['max_projection_error'] < 1 and not row[k]['holes']
        for feature in ('rod', 'slit'):
            assert results['stable'][feature]['missing'] == results['stable'][feature]['disconnected'] == 0
        for kind in ('ripple', 'arc'):
            assert results['stairs'][kind]['irregular_steps'] < results['area'][kind]['irregular_steps']
        assert results['stable']['straight']['irregular_steps'] == 0


if __name__ == '__main__':
    main()
