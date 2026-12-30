"""Native F72 crops and lossless paired motion from the Edge review."""
import json
from pathlib import Path

import numpy as np
from PIL import Image

out = Path(__file__).resolve().parents[3] / 'test-results/pixel-environment/fifteenth'
areas = {'stone': (105, 415, 315, 655), 'lamp': (295, 468, 413, 708), 'dial': (320, 185, 680, 475)}


def frame(name):
    with Image.open(out / f'{name}.png') as image:
        assert image.size == (1440, 810)
        return image.convert('RGB')


def pair(a, b):
    result = Image.new('RGB', (2*a.width+8, a.height), '#09141f')
    result.paste(a)
    result.paste(b, (a.width+8, 0))
    return result


def counts(image):
    rgb = np.asarray(image, dtype=np.int32)
    values = (rgb[:, :, 0] << 16) | (rgb[:, :, 1] << 8) | rgb[:, :, 2]
    h = values[:, :-1] == values[:, 1:]
    v = values[:-1] == values[1:]
    joined = h[1:-1, :-1] | h[1:-1, 1:] | v[:-1, 1:-1] | v[1:, 1:-1]
    # Count short light/dark runs bounded by two opposite contrast steps.
    # This includes intentional highlights, strokes and reeds in the same crop.
    gray = np.asarray(image.convert('L'), dtype=np.int16)
    short = 0
    for plane in (gray, gray.T):
        delta = np.diff(plane, axis=1)
        for n in (1, 2, 3):
            a, b = delta[:, :-n], delta[:, n:]
            ends = ((a > 24) & (b < -24)) | ((a < -24) & (b > 24))
            for i in range(1, n):
                ends &= np.abs(delta[:, i:i-n]) <= 24
            short += int(ends.sum())
    return dict(singletons=int((~joined).sum()), short=short,
                equal_percent=round(float(100*(h.sum()+v.sum())/(h.size+v.size)), 2))


def changed(a, b):
    return int(np.any(np.asarray(a) != np.asarray(b), axis=2).sum())


def motion(label, poses, crop):
    frames, luma = [], []
    for pose in poses:
        a, b = [frame(f'{prefix}{label}-{pose}').crop(crop) for prefix in ('base-', '')]
        frames.append(pair(a, b))
        luma.append([np.asarray(x.convert('L'), dtype=np.int16) for x in (a, b)])
    frames[0].save(out / f'{label}.webp', save_all=True, append_images=frames[1:], duration=180, loop=0, lossless=True)
    with Image.open(out / f'{label}.webp') as image:
        assert image.n_frames == len(frames)
        for i, original in enumerate(frames):
            image.seek(i)
            assert image.convert('RGB').tobytes() == original.tobytes()
    delta = np.diff(np.asarray(luma), axis=0)
    reversals = ((delta[1:] > 32) & (delta[:-1] < -32)) | ((delta[1:] < -32) & (delta[:-1] > 32))
    return dict(zip(('base', 'all'), reversals.sum(axis=(0, 2, 3)).tolist()))


def main():
    report = {'rectangles': areas}
    for sky in ('sun', 'night'):
        a, b = frame('base-'+sky), frame(sky)
        entry = {'changed': changed(a, b)}
        for part, roi in areas.items():
            left, right = a.crop(roi), b.crop(roi)
            entry[part] = dict(base=counts(left), all=counts(right), changed=changed(left, right))
        report[sky] = entry
        roi = (88, 166, 708, 716)
        pair(a.crop(roi), b.crop(roi)).save(out / f'paired-{sky}.png')
    a, b = frame('base-night'), frame('night')
    report['effects'] = {key: dict(alone=changed(a, frame(key)), omitted=changed(b, frame('without-'+key)))
                         for key in ('regions', 'edges', 'paths', 'detail', 'anchor')}
    report['effects']['far-detail'] = dict(alone=changed(frame('base-far-night'), frame('far-detail')),
                                           omitted=changed(frame('far-night'), frame('far-without-detail')))
    assert min(report['effects']['far-detail'].values()) > 0
    roi = (156, 405, 430, 698)
    base = frame('base-sun')
    west = [base, *(frame('west-'+name) for name in ('regions', 'edges', 'all'))]
    report['west'] = [counts(img.crop(roi)) for img in west]
    # The far bank and the eastern arc must remain intact in the west-only build.
    for image in west[1:]:
        assert image.crop((490, 0, 1440, 810)).tobytes() == base.crop((490, 0, 1440, 810)).tobytes()
    panel = Image.new('RGB', (4*282-8, 293), '#09141f')
    for index, image in enumerate(west):
        panel.paste(image.crop(roi), (282*index, 0))
    panel.save(out / 'west.png')
    report['turn_reversals'] = motion('turn', range(8), areas['dial'])
    motion('cross', (60, 64, 68, 72, 76), (300, 145, 780, 505))
    (out / 'continuity.json').write_text(json.dumps(report, indent=2), encoding='utf8')
    print(json.dumps(report))


if __name__ == '__main__':
    main()
