"""Measure F72 captures at native resolution. Run from any working directory."""
import json
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[3] / 'test-results/pixel-environment/sixteenth'
WIDTH, HEIGHT = 1440, 810
# PNG coordinates have integer pixel centres, y down and depth in GB codes.
VIEWPORT = np.array([
    [WIDTH / 2, 0, 0, (WIDTH - 1) / 2],
    [0, -HEIGHT / 2, 0, (HEIGHT - 1) / 2],
    [0, 0, 65535 / 2, 65535 / 2],
    [0, 0, 0, 1],
])


def image(name, mode='L'):
    with Image.open(OUT / f'{name}.png') as png:
        if png.size != (WIDTH, HEIGHT):
            raise ValueError(f'{name}.png: {png.size}, expected {(WIDTH, HEIGHT)}')
        return np.asarray(png.convert(mode), dtype=np.int16 if mode == 'L' else np.uint8)


@dataclass
class Surface:
    group: np.ndarray
    depth: np.ndarray
    projection: np.ndarray
    inverse: np.ndarray
    codes_per_pixel: float


def surface(key, cameras):
    rgb = image(f'meta-{key}', 'RGB')
    depth = (rgb[:, :, 1].astype(np.int32) << 8) | rgb[:, :, 2]
    projection = VIEWPORT @ np.asarray(cameras[key], dtype=float).reshape(4, 4, order='F')
    inverse = np.linalg.inv(projection)
    # Convert world distance along the orthographic view ray to screen-pixel units.
    units = np.linalg.norm(inverse[:3, :3], axis=0)
    return Surface(rgb[:, :, 0], depth, projection, inverse, float(units[0] / units[2]))


def summary(hist, threshold):
    n = int(hist.sum())
    above = int(hist[threshold + 1:].sum())
    return {
        'pairs': n,
        'mean_abs': round(float(hist @ np.arange(256)) / n, 4) if n else None,
        'p95_abs': int(np.searchsorted(hist.cumsum(), 0.95 * n)) if n else None,
        f'gt_{threshold}': above,
        f'gt_{threshold}_percent': round(100 * above / n, 4) if n else None,
    }


def contrast(group, luma):
    inside = np.zeros(256, dtype=np.int64)
    rim = np.zeros_like(inside)
    for g, light in ((group, luma), (group.T, luma.T)):
        a, b = g[:, :-1], g[:, 1:]
        delta = np.abs(np.diff(light, axis=1))
        inside += np.bincount(delta[(a != 0) & (a == b)], minlength=256)
        rim += np.bincount(delta[a != b], minlength=256)
    return {'inside': summary(inside, 24), 'rim': summary(rim, 24)}


def interior(s):
    """Reject silhouettes, steep slopes and depth breaks even within one group."""
    valid = np.zeros_like(s.group, dtype=bool)
    centre = s.group[1:-1, 1:-1]
    z = s.depth[1:-1, 1:-1]
    keep = centre != 0
    for dy, dx in ((0, 1), (1, 0), (1, 1), (1, -1)):
        a = np.s_[1+dy:HEIGHT-1+dy, 1+dx:WIDTH-1+dx]
        b = np.s_[1-dy:HEIGHT-1-dy, 1-dx:WIDTH-1-dx]
        keep &= (s.group[a] == centre) & (s.group[b] == centre)
        da, db = s.depth[a] - z, s.depth[b] - z
        keep &= (np.abs(da) <= 2 * s.codes_per_pixel) & (np.abs(db) <= 2 * s.codes_per_pixel)
        keep &= np.abs(da + db) <= max(2, 0.5 * s.codes_per_pixel)
    valid[1:-1, 1:-1] = keep
    return valid


def matches(src, dst, src_inside, dst_inside):
    y, x = np.nonzero(src_inside)
    z = src.depth[y, x]
    # Both cameras are orthographic, so the homogeneous divisor is always one.
    transform = dst.projection @ src.inverse
    u, v, d = (a*x + b*y + c*z + t for a, b, c, t in transform[:3])
    i, j = np.rint(u).astype(np.intp), np.rint(v).astype(np.intp)
    visible = (i > 0) & (i < WIDTH-1) & (j > 0) & (j < HEIGHT-1)
    k = np.flatnonzero(visible)
    k = k[dst_inside[j[k], i[k]] & (dst.group[j[k], i[k]] == src.group[y[k], x[k]])]
    tx, ty = i[k], j[k]
    # Compare depth at the fractional landing point, without filtering pixel colours.
    depth = dst.depth
    du = (depth[ty, tx+1] - depth[ty, tx-1]) * 0.5
    dv = (depth[ty+1, tx] - depth[ty-1, tx]) * 0.5
    estimate = depth[ty, tx] + du * (u[k]-tx) + dv * (v[k]-ty)
    k = k[np.abs(estimate - d[k]) <= max(2, 0.5 * dst.codes_per_pixel)]
    return (y[k], x[k]), (j[k], i[k])


def motion(cameras, src):
    totals = {key: np.zeros(256, dtype=np.int64) for key in ('old', 'turn')}
    before = {key: image(f'{key}-0') for key in totals}
    src_inside = interior(src)
    steps = []
    for index in range(1, 9):
        dst = surface(str(index), cameras)
        dst_inside = interior(dst)
        start, end = matches(src, dst, src_inside, dst_inside)
        step = {'from': index-1, 'to': index, 'source_target_pixels': int(np.count_nonzero(src.group)),
                'source_interior': int(src_inside.sum()), 'matched': len(start[0])}
        for key, total in totals.items():
            after = image(f'{key}-{index}')
            delta = np.abs(after[end] - before[key][start])
            hist = np.bincount(delta, minlength=256)
            total += hist
            step[key] = summary(hist, 32)
            before[key] = after
        steps.append(step)
        src, src_inside = dst, dst_inside
    return {'pooled': {key: summary(hist, 32) for key, hist in totals.items()}, 'steps': steps}


def chains(edge):
    """Follow unbranched signed boundaries advancing one column and zero or one row."""
    straight = (edge[:-1] != 0) & (edge[:-1] == edge[1:])
    diagonal = (edge[:-1, :-1] != 0) & (edge[:-1, :-1] == edge[1:, 1:])
    # Drop both alternatives at a fork or merge instead of favouring long runs.
    unique = diagonal & ~straight[:, :-1] & ~straight[:, 1:]
    straight[:, :-1] &= ~diagonal
    straight[:, 1:] &= ~diagonal
    link = np.zeros_like(edge, dtype=np.int8)
    link[:-1] = straight
    link[:-1, :-1][unique] = 2
    start = link != 0
    start[1:] &= ~straight
    start[1:, 1:] &= ~unique
    for x, y in zip(*np.nonzero(start)):
        rows = [y]
        while link[x, y]:
            y += int(link[x, y]) - 1
            rows.append(y)
            x += 1
        if len(rows) >= 24 and y - rows[0] >= 4:
            yield x + 1 - len(rows), np.asarray(rows)


def stairs(s, light):
    result = {}
    for axis, z, luma in (('x', s.depth, light), ('y', s.depth.T, light.T)):
        delta = np.diff(z, axis=0).T
        edge = np.sign(delta).astype(np.int8)
        edge[np.abs(delta) < 4 * s.codes_per_pixel] = 0
        visible = np.abs(np.diff(luma, axis=0)).T >= 12
        lengths = np.zeros(edge.shape[0] + 1, dtype=np.int64)
        segments = 0
        for direction in (1, -1):
            for start, rows in chains(edge[:, ::direction]):
                span = len(rows) - 1
                rise = rows[-1] - rows[0]
                if axis == 'y' and rise == span:
                    continue  # Count exact 45-degree lines on the x scan only.
                offset = np.arange(len(rows))
                if np.max(np.abs((rows-rows[0])*span - rise*offset)) > span:
                    continue
                if visible[:, ::direction][start+offset, rows].sum() * 2 < len(rows):
                    continue
                # First and last plateaus may be truncated by the segment ends.
                runs = np.diff(np.flatnonzero(np.diff(rows)))
                lengths += np.bincount(runs, minlength=len(lengths))
                segments += 1
        n = int(lengths.sum())
        result[axis] = {'segments': segments, 'steps': n,
                        'length_px_counts': {str(i): int(lengths[i]) for i in np.flatnonzero(lengths)},
                        'two_px_percent': round(100 * int(lengths[2]) / n, 4) if n else None}
    return result


def comparison():
    def rgb(name):
        return Image.fromarray(image(name, 'RGB'))

    def pair(names, box):
        x0, y0, x1, y1 = box
        width, height = x1-x0, y1-y0
        row = Image.new('RGB', (width*len(names)+6*(len(names)-1), height), '#0b1824')
        for i, name in enumerate(names):
            row.paste(rgb(name).crop(box), (i*(width+6), 0))
        return row

    for area, box in [('sword', (165, 277, 484, 560)), ('willow', (987, 236, 1430, 559)),
                      ('bank', (180, 20, 503, 219))]:
        pair(['sun-a', 'sun-b', 'sun-full'], box).save(OUT / f'{area}.png')
    for name, frames, box, duration in [
            ('orbit', [(f'old-{i}', f'turn-{i}') for i in range(9)], (960, 216, 1432, 578), 110),
            ('cross', [(f'old-cross-{i}', f'cross-{i}') for i in (60, 64, 68, 72, 76)], (226, 136, 775, 581), 167)]:
        pictures = [pair(paths, box) for paths in frames]
        pictures[0].save(OUT / f'{name}.webp', save_all=True, append_images=pictures[1:]+pictures[-2:0:-1],
                         lossless=True, duration=duration, loop=0)

    def changed(left, right):
        return int(np.count_nonzero(np.any(image(left, 'RGB') != image(right, 'RGB'), axis=2)))

    def short(name):
        b = image(name) > 127
        return sum(int(np.count_nonzero((a[:, 1:-1] != a[:, :-2]) & (a[:, 1:-1] != a[:, 2:]))) for a in (b, b.T))

    timings = json.loads((OUT / 'timings.json').read_text(encoding='utf8'))
    return {
        'changed_pixels': {a: changed(a, b) for a, b in [('sun-b', 'sun-a'), ('sun-full', 'sun-a'),
            ('sun-iso', 'sun-c'), ('night-full', 'night-a'), ('layer-shadow', 'raw-shadow'),
            ('without-shadow', 'sun-full'), ('without-spacing', 'sun-full'), ('without-outline', 'sun-full')]},
        'single_cell_sun_runs_xy': {name: short(name) for name in ('raw-shadow', 'layer-shadow')},
        'renderer': timings['renderer'],
        'timing_method': 'F72 晴天，高清。两轮反序，每轮 6 步，转镜事件处理开始至单像素同步读回。包含同步成本，不代表播放帧率。',
        'median_ms': {name: round(float(np.median(values)), 2) for name, values in timings['ms'].items()},
    }


def main():
    cameras = json.loads((OUT / 'cameras.json').read_text(encoding='utf8'))
    original = surface('0', cameras)
    iso = surface('iso', cameras)
    report = {
        'method': {
            'luma': 'Pillow L 灰度 0–255，取绝对差。均值、P95 和超过阈值的占比均按像素对计算。无样本时统计量为空。',
            'contrast': '原机位 a/b/full 与标准机位 c/d/iso 依次为十五批、仅成组明暗和全开。向右及向下各计一次。inside 为非零同组，rim 为异组，含目标与非目标交界。组号只在局部判等。',
            'depth': '正交投影，GB 高低字节。深度差按逆矩阵换为横向一像素对应的世界距离。',
            'motion': '晴日冻结 F72，old 为十五批，turn 为十六批全开。逐步将源像素中心重投影至下一帧，取最近像素，两个版本共用配对。pooled 合并八步，允许同一表面重复计入。',
            'filter': '两端 3×3 均须同一非零组，邻点深度差≤2 像素，四向对称二阶差≤0.5 像素。用目标中心差分斜率校正亚像素落点，深度误差≤0.5 像素。两项 0.5 阈值至少取 2 个深度码。',
            'motion_limits': '排除轮廓和明显遮挡会漏计细叶、陡面及新显露区域。近共面遮挡与最近像素采样仍可能带来差异，跳变不等同于闪烁。',
            'stairs': '只用晴日十五批 a/c。沿 x 或 y 扫描深度突变≥4 像素的同向边，逐列持平或单向走一格，分叉断开。连续≥24 格、升降≥4 格、偏离端点直线≤1 格，且至少一半跨边灰度差≥12。统计相邻换行间的主轴长度，去掉首尾残段。',
            'stairs_limits': '两机位独立筛选，样本可能不同。曲线的局部直段可能入选，低反差、近水平或近垂直、断裂和分叉的边可能漏掉。未识别特定物体，分布不能单独归因于投影。',
        },
        'contrast': {}, 'stairs': {}, 'comparison': comparison(),
    }
    for sky in ('sun', 'night'):
        values = {}
        for s, variants in ((original, ('a', 'b', 'full')), (iso, ('c', 'd', 'iso'))):
            for key in variants:
                light = image(f'{sky}-{key}')
                values[key] = contrast(s.group, light)
                if sky == 'sun' and key == variants[0]:
                    report['stairs'][key] = stairs(s, light)
        report['contrast'][sky] = values
    report['motion'] = motion(cameras, original)
    (OUT / 'evidence.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
    print(json.dumps(report['motion']['pooled']))
    print(json.dumps(report['comparison'], ensure_ascii=False))
    for sky, variants in report['contrast'].items():
        print(sky, {k: (v['inside']['mean_abs'], v['rim']['mean_abs']) for k, v in variants.items()})


if __name__ == '__main__':
    main()
