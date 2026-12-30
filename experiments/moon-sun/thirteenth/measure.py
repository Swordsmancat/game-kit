"""Measure browser captures at native pitch, separating reference geometry from wet stone."""
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image

folder = Path(sys.argv[1])
owners = np.asarray(Image.open(folder / 'owners.png'))
regions = dict(lamp=owners > 0, glass=owners == 11, stone=owners == 0)


def frame(name):
    pixels = np.asarray(Image.open(folder / (name+'.png')).convert('RGB'))
    small = pixels[1::3, 1::3]
    assert small.shape[:2] == owners.shape
    assert np.all(pixels.reshape(len(small), 3, small.shape[1], 3, 3) == small[:, None, :, None, :]), name
    return small.astype('i')


def stats(diff):
    return dict(pixels=len(diff), equal=int(np.all(diff == 0, axis=1).sum()),
                mae=round(float(diff.mean()), 3), max=int(diff.max()))


results = {}
for power in ['on', 'off']:
    original = frame('a-'+power)
    results[power] = {}
    for variant in ['b', 'c']:
        diff = np.abs(frame(variant+'-'+power)-original)
        results[power][variant] = {name: stats(diff[mask]) for name, mask in regions.items()}
print(json.dumps(results, indent=2))
(folder/'comparison.json').write_text(json.dumps(results, indent=2)+'\n', encoding='utf8')

turns = [Image.open(folder / f'turn-{i:02}.png').convert('RGB') for i in range(1, 9)]
start = Image.open(folder / 'on.png').convert('RGB')
start = start.crop((start.width-turns[0].width, 0, start.width, start.height))
start.save(folder / 'turn.webp', save_all=True, append_images=turns, loop=0, lossless=True,
           duration=[700]+[130]*7+[700])
