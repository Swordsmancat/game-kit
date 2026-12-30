"""Read back the review captures without scaling or applying a display filter."""
import json
from pathlib import Path

import numpy as np
from PIL import Image

out = Path(__file__).resolve().parents[3] / 'test-results/pixel-environment/fourteenth'


def frame(name):
    with Image.open(out / f'{name}.png') as image:
        assert image.size == (1440, 810)
        return image.convert('RGB')


def pair(a, b):
    image = Image.new('RGB', (2 * a.width + 12, a.height), '#0b1824')
    image.paste(a)
    image.paste(b, (a.width + 12, 0))
    return image


def continuity(image):
    # Every orthogonal pair counted once. A singleton is an interior pixel
    # with no identical four-connected neighbour, including intentional marks.
    rgb = np.asarray(image, dtype=np.int32)
    values = (rgb[:, :, 0] << 16) | (rgb[:, :, 1] << 8) | rgb[:, :, 2]
    h = values[:, :-1] == values[:, 1:]
    v = values[:-1] == values[1:]
    joined = h[1:-1, :-1] | h[1:-1, 1:] | v[:-1, 1:-1] | v[1:, 1:-1]
    return dict(colors=int(np.unique(values).size), equal_percent=round(100 * (h.sum()+v.sum())/(h.size+v.size), 2),
                singletons=int((~joined).sum()))


def delta(a, b):
    d = np.abs(np.asarray(a, dtype=np.int16) - np.asarray(b, dtype=np.int16))
    return dict(changed=int(np.any(d, axis=2).sum()), mean_absolute_rgb=round(float(d.mean()), 3))


def turns():
    # Screen-space bright-dark-bright (or inverse) at the same pixel. The
    # moving silhouette itself can cause a reversal. This is not a flicker test
    # in object space; keep the paired lossless sequence for visual inspection.
    frames = []
    values = []
    roi = (300, 185, 715, 455)
    for i in range(8):
        a, b = [frame(f'{prefix}turn-{i}').crop(roi) for prefix in ('base-', '')]
        frames.append(pair(a, b))
        values.append([np.asarray(x.convert('L'), dtype=np.int16) for x in (a, b)])
    diffs = np.diff(np.asarray(values), axis=0)
    reverse = ((diffs[1:] > 32) & (diffs[:-1] < -32)) | ((diffs[1:] < -32) & (diffs[:-1] > 32))
    frames[0].save(out / 'turn.webp', save_all=True, append_images=frames[1:], duration=160, loop=0, lossless=True)
    with Image.open(out / 'turn.webp') as motion:
        assert motion.n_frames == len(frames)
        for i, original in enumerate(frames):
            motion.seek(i)
            assert motion.convert('RGB').tobytes() == original.tobytes()
    return dict(zip(('base', 'all'), reverse.sum(axis=(0, 2, 3)).tolist()))


def main():
    report = {}
    for sky in ('night', 'sun'):
        a, b = frame('base-'+sky), frame(sky)
        report[sky] = dict(base=continuity(a), all=continuity(b), difference=delta(a, b))
        for label, region in [('water', (465, 295, 945, 615)), ('lamp', (80, 364, 560, 684)),
                              ('hero', (302, 172, 702, 472))]:
            pair(a.crop(region), b.crop(region)).save(out / f'{label}-{sky}.png')
    reference = frame('base-night')
    full = frame('night')
    report['effects'] = {name: dict(alone=delta(reference, frame(name)), omitted=delta(full, frame('without-'+name)))
                         for name in ('coverage', 'palette', 'clusters', 'stairs', 'strokes')}
    for name in ('palette', 'palette-clusters', 'without-clusters', 'rain', 'after'):
        report[name] = continuity(frame(name))
    report['screen_reversals'] = turns()
    assert report['night']['all']['colors'] <= 206 and report['sun']['all']['colors'] <= 206
    assert report['without-clusters']['singletons'] > report['night']['all']['singletons']
    (out / 'continuity.json').write_text(json.dumps(report, indent=2), encoding='utf8')
    print(json.dumps(report, ensure_ascii=False))


if __name__ == '__main__':
    main()
