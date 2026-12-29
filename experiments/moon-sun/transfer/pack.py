"""Check the distributed frames, make native contact sheets and pack the offline folio."""
from pathlib import Path
from zipfile import ZipFile, ZIP_STORED, ZIP_DEFLATED
import json
import av
import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[3] / 'test-results/moon-sun-transfer'
RIDGE = OUT / 'ridge'
HALL = OUT / 'hall'
PROOF = OUT / 'proof'


def sheet(rows, target, shrink=False):
    with Image.open(rows[0][0]) as image:
        w, h = image.size
    if shrink:
        w, h = w // 2, h // 2
    result = Image.new('RGB', (w * len(rows[0]), h * len(rows)), '#172436')
    for y, row in enumerate(rows):
        for x, source in enumerate(row):
            with Image.open(source) as image:
                if shrink:
                    image = image.resize((w, h), Image.Resampling.NEAREST)
                result.paste(image, (x*w, y*h), image if image.mode == 'RGBA' else None)
    result.save(target)


def verify():
    proof = {'clips': {}, 'stills': {}}
    for version in (2, 3):
        for phase in ('day', 'night'):
            stem = f'w{version}-{phase}'
            with av.open(str(RIDGE / f'{stem}.webm')) as film:
                frames = 0
                for index, frame in enumerate(film.decode(video=0)):
                    assert (frame.width, frame.height) == (960, 540)
                    assert abs(frame.time-index/24) < .001
                    frames += 1
                assert frames == 144
                proof['clips'][stem] = {'frames': frames, 'fps': 24}
            for label in ('', '-turn', '-swing', '-wide'):
                name = stem + label + '.png'
                actual, expected = [np.asarray(Image.open(folder / name).convert('RGB')) for folder in (PROOF, RIDGE)]
                changed = int(np.any(actual != expected, axis=2).sum())
                assert changed == 0, (name, changed)
                proof['stills'][name] = changed
    (RIDGE / 'review.json').write_text(json.dumps(proof, indent=2)+'\n', encoding='utf-8')
    print('4 complete VP9 films, 16 live RGB captures identical to renderer')


def pair(phase, label=''):
    return [RIDGE / f'w{version}-{phase}{label}.png' for version in (2, 3)]


verify()
for name in ('normal', 'wide'):
    for k in (16, 24):
        sheet([[HALL / f'{name}-{k}-{key}.png' for key in ('base', 'lit')]], HALL / f'{name}-{k}-pair.png')
sheet([pair('day'), pair('night', '-swing')], RIDGE / 'pass.png', True)
sheet([[RIDGE / f'w3-patch-{state}.png' for state in row] for row in [('original', 'up'), ('down', 'side')]], RIDGE / 'edit.png', True)
sheet([[RIDGE / f'w3-{phase}{label}.png' for label in ('','-walk','-turn','-swing','-wide')] for phase in ('day','night')], PROOF / 'route.png', True)
files = [OUT / 'index.html', *sorted(HALL.glob('*.png')), HALL / 'evidence.json', *sorted(RIDGE.glob('*.png')),
         *sorted(RIDGE.glob('*.webm')), RIDGE / 'measurements.json', RIDGE / 'review.json']
package = OUT.with_suffix('.zip')
with ZipFile(package, 'w') as archive:
    for item in files:
        archive.write(item, item.relative_to(OUT).as_posix(), ZIP_DEFLATED if item.suffix in ('.json','.html') else ZIP_STORED)
with ZipFile(package) as archive:
    assert len(archive.namelist()) == len(files)
    for item in files:
        assert archive.read(item.relative_to(OUT).as_posix()) == item.read_bytes()
print('Verified', len(files), 'files in', package)
