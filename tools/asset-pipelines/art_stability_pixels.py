"""Compare only declared correspondences. Coordinates and overlays refer to the later frame."""
import numpy as np
from PIL import Image
from scipy.ndimage import binary_erosion


def premultiplied(frame):
    return np.asarray(frame.convert('RGBa'), dtype=np.int16)


def _delta(a, b):
    return np.abs(a - b).max(axis=-1)


def _drift(a, b, support, changed):
    """Try a residual shift on the same interior for every candidate. Reject ambiguous matches."""
    if min(support.shape) < 5:
        return None
    # Only evaluate changed interior samples. A second pass checks for damage to adjacent stable pixels.
    safe = binary_erosion(support, np.ones((5, 5), dtype=bool))
    y, x = np.nonzero(changed & safe)
    if len(x) < 8:
        return None
    ref = a[y, x]
    scores = sorted((int(_delta(ref, b[y+dy, x+dx]).sum()), dx, dy)
                    for dy in range(-2, 3) for dx in range(-2, 3))
    (best, dx, dy), (second, _, _) = scores[:2]
    if best * 2 >= second:
        return None
    y, x = np.nonzero(safe)
    ref = a[y, x]
    before = int(_delta(ref, b[y, x]).sum())
    after = int(_delta(ref, b[y+dy, x+dx]).sum())
    if after * 4 <= before:
        return dict(px=[dx, dy], samples=len(x), before=before, after=after)
    return None


def _aligned(track, i, size):
    w, h = size
    x, y, width, height = track.get('box', [0, 0, w, h])
    if track['mode'] == 'fixed':
        a = b = (0, 0)
    else:
        offsets = track.get('offsets')
        if not offsets or offsets[i] is None or offsets[i+1] is None:
            return None
        a, b = offsets[i], offsets[i+1]
    left, top = max(x, -a[0], -b[0]), max(y, -a[1], -b[1])
    right, bottom = min(x+width, w-a[0], w-b[0]), min(y+height, h-a[1], h-b[1])
    if left >= right or top >= bottom:
        return None
    def crop(p):
        return np.s_[top+p[1]:bottom+p[1], left+p[0]:right+p[0]]
    return crop(a), crop(b), [b[0]-a[0], b[1]-a[1]]


def _samples(track, i, size):
    rows = track.get('samples')
    if not rows or not rows[i] or not rows[i+1]:
        return None
    w, h = size
    def inside(p):
        return p is not None and 0 <= p[0] < w and 0 <= p[1] < h
    pairs = [(p, q) for p, q in zip(rows[i], rows[i+1]) if inside(p) and inside(q)]
    if not pairs:
        return None
    first, second = zip(*pairs)
    def index(points):
        x, y = np.asarray(points).T
        return y, x
    return index(first), index(second), None


def compare(track, i, a, b, masks, jump):
    row = dict(pair=[i, i+1])
    for frame in row['pair']:
        reason = track.get('exclude', {}).get(str(frame))
        if reason:
            return dict(row, state='excluded', reason=f'第 {frame} 帧 · {reason}')
    mode = track['mode']
    sparse = mode == 'turn' or 'samples' in track
    size = a.shape[1], a.shape[0]
    indices = (_samples if sparse else _aligned)(track, i, size)
    if indices is None:
        return dict(row, state='unknown', reason='缺少同点投影或共同可见范围' if sparse else '缺位移或没有重叠区域')
    src, dst, shift = indices
    prev, curr = a[src], b[dst]
    visible = (prev[..., 3] > 0) & (curr[..., 3] > 0)
    for frame, region in ((i, src), (i+1, dst)):
        for path in (track.get('mask'), track.get('masks', {}).get(str(frame))):
            if path is not None:
                visible &= masks[path][region]
    if not visible.any():
        return dict(row, state='unknown', reason='两帧没有可比的可见像素')
    delta = _delta(prev, curr)
    delta[~visible] = 0
    changes = delta >= jump
    row.update(state='quiet', shift=shift, compared=int(visible.sum()), changed=int(changes.sum()), peak=int(delta.max()))
    if sparse:
        row['samples'] = True
    else:
        row['region'] = [dst[1].start, dst[0].start, curr.shape[1], curr.shape[0]]
    if not row['changed']:
        return row
    drift = None if sparse or row['changed'] < 8 else _drift(prev, curr, visible, changes)
    if sparse:
        y, x = (axis[changes] for axis in dst)
    else:
        y, x = np.nonzero(changes)
        x += dst[1].start
        y += dst[0].start
    peak = int(delta[changes].argmax())
    row.update(state='drift' if drift else 'jump', drift=drift, at=[int(x[peak]), int(y[peak])],
               bounds=[int(x.min()), int(y.min()), int(x.max()-x.min()+1), int(y.max()-y.min()+1)])
    overlay = np.zeros((size[1], size[0], 4), dtype='uint8')
    overlay[y, x] = (255, 61, 124, 224)
    row['overlay'] = Image.fromarray(overlay)
    return row
