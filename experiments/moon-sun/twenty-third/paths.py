"""Cross-tabulate the real geometry and motion overlays at the same camera steps."""
import json
import numpy as np
from measure import OUT, SCENES, frame

# The three diagnostic colours are shared by the two overlays, but they
# encode different properties. Reject an unexpected blend or misaligned pair.
COLOURS = np.array([[0, 0, 0], [35, 220, 200], [255, 205, 60], [175, 105, 255]], dtype='uint8')
CHANNEL = np.full(256, -1, np.int8)
CHANNEL[COLOURS[:, 0]] = np.arange(len(COLOURS))


def plane(key):
    image = np.asarray(frame(key))
    codes = CHANNEL[image[:, :, 0]]
    if np.any(codes < 0) or not np.array_equal(COLOURS[codes], image):
        raise ValueError(f'Unexpected palette in {key}')
    return codes


def inspect(scene):
    frames = []
    for i in range(1, 9):
        key = f'{scene}-sun-{{}}-turn-{i}'
        span, age = (plane(key.format(layer)) for layer in ('chains', 'history'))
        counts = np.bincount((span*4+age).ravel(), minlength=16).reshape(4, 4)
        if counts[0, 1:].any() or counts[1:, 0].any():
            raise ValueError(f'Misaligned frames in {scene} step {i}')
        frames.append(counts[1:, 1:])
    total = np.sum(frames, axis=0)
    print(scene, total.tolist(), 'continuous %', (100*total[:, 0]/total.sum(axis=1)).round(2).tolist())
    return {'counts': total.tolist(), 'steps': np.asarray(frames).tolist()}


if __name__ == '__main__':
    report = {'method': '实际拖动先往返 3 像素激活手势，再连续八步微转，每步记录当帧可见近侧格。行依次为同一对实例连续至少 8 格、短于 8 格、两侧夹紧的细线或强发光保护格。列依次为至少连续两次匹配上帧、首次匹配、未匹配。交点取最长方向，等长时固定顺序，不根据历史选方向。按帧相加，遮挡消失和新显露均可能失配。',
              'scenes': {scene: inspect(scene) for scene in SCENES}}
    (OUT/'paths.json').write_text(json.dumps(report, ensure_ascii=False, indent=2)+'\n', encoding='utf8')
