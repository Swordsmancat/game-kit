"""Check browser readbacks against native frames, decode the films and publish the review archive."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED
import json

import av
import numpy as np
from PIL import Image


OUT = Path(__file__).resolve().parents[3] / 'test-results/moon-sun-third'
STREET, WOODS, PROOF = [OUT / key for key in ('street', 'woods', 'proof')]


def pixels(path):
    with Image.open(path) as image:
        return np.array(image.convert('RGB'))


def different(left, right):
    assert left.shape == right.shape
    return int(np.any(left != right, axis=-1).sum())


def sheet(rows, path, scale=1, crop=None):
    with Image.open(rows[0][0]) as source:
        w, h = source.size if crop is None else (crop[2]-crop[0], crop[3]-crop[1])
    size = (round(w*scale), round(h*scale))
    output = Image.new('RGB', (size[0]*len(rows[0]), size[1]*len(rows)))
    for y, row in enumerate(rows):
        for x, target in enumerate(row):
            with Image.open(target) as image:
                tile = image.crop(crop) if crop else image
                assert tile.size == (w,h)
                output.paste(tile.resize(size, Image.Resampling.NEAREST), (size[0]*x,size[1]*y))
    output.save(path)


def check_street():
    results = {}
    for density in (16,24):
        images = {state: pixels(STREET / f'{state}-{density}.png')
                  for state in ('day','dusk','open','closed','pane')}
        base = images['open']
        assert base.shape == (int(24.75*density), 44*density, 3)
        counts = {key: different(base, frame) for key, frame in images.items() if key != 'open'}
        assert all(counts.values()) and different(images['day'],images['dusk'])
        groups = [np.any(pixels(STREET/f'windows-{i}-{density}.png') != base, axis=-1) for i in (1,2,4)]
        assert not (sum(groups)>1).any() and all(mask.any() for mask in groups)
        for code in (3,5,6,7):
            affected = np.logical_or.reduce([mask for i,mask in enumerate(groups) if code & (1<<i)])
            expected = np.where(affected[:,:,None], images['closed'], base)
            assert np.array_equal(pixels(STREET/f'windows-{code}-{density}.png'),expected)
        changed = np.any(base != images['pane'], axis=-1)
        assert not (changed & ~groups[1]).any()
        with Image.open(STREET / f'diff-{density}.png') as diff:
            assert np.array_equal(np.array(diff.getchannel('A')) > 0, changed), 'Retouch overlay mismatch'
        y, x = np.nonzero(changed)
        bounds = [int(x.min()), int(y.min()), int(x.max()+1), int(y.max()+1)]
        results[str(density)] = {'changesFromOpen':counts,'windowBox':bounds}
    assert different(pixels(PROOF/'open-16.png'),pixels(STREET/'open-16.png')) == 0
    return results


def check_woods():
    review = json.loads((PROOF/'review.json').read_text(encoding='utf-8'))
    assert not review['errors']
    stills, clips = {}, {}
    for name in review['stills']:
        changed = different(pixels(PROOF / f'{name}.png'),pixels(WOODS / f'{name}.png'))
        assert not changed, (name,changed)
        stills[name] = changed
    for sky in ('day','night'):
        for mode in ('base','clear'):
            stem = f'{sky}-{mode}'
            count = 0
            with av.open(str(WOODS / f'{stem}.webm')) as film:
                assert film.streams.video[0].codec_context.name == 'vp9'
                for index, frame in enumerate(film.decode(video=0)):
                    assert (frame.width, frame.height) == (960,540)
                    assert abs(frame.time-index/24) < .001
                    count += 1
            assert count == 144, (stem,count)
            clips[stem] = {'frames':count, 'fps':24}
    return {'stills':stills,'clips':clips}


def publish():
    result = {'street':check_street(),'woods':check_woods()}
    (PROOF/'matches.json').write_text(json.dumps(result, indent=2)+'\n',encoding='utf-8')
    sheet([[STREET/f'{state}-16.png'] for state in ('open','closed')],STREET/'late.png')
    sheet([[STREET/f'{state}-16.png' for state in row] for row in (('day','dusk'),('open','closed'))],
          STREET/'hours.png')
    x0,y0,x1,y1 = result['street']['24']['windowBox']
    x, y = (x0+x1)//2, (y0+y1)//2
    sheet([[STREET/f'{key}-24.png' for key in ('open','pane')]],STREET/'repair.png',
          2, (x-124,y-98,x+124,y+98))
    sheet([[WOODS/f'{sky}-{mode}-46.png' for mode in ('base','clear')] for sky in ('day','night')],
          WOODS/'passage.png',.5)
    sheet([[WOODS/f'{sky}-clear-{key}.png' for key in (0,46,98,143)] for sky in ('day','night')],
          PROOF/'route.png',.5)
    files = [OUT/'index.html', *sorted(STREET.glob('*.png')), STREET/'evidence.json', STREET/'clock.glb', STREET/'clock.json',
             *sorted(WOODS.glob('*.png')), *sorted(WOODS.glob('*.webm')), WOODS/'measurements.json', PROOF/'matches.json']
    package = OUT.with_suffix('.zip')
    with ZipFile(package,'w') as archive:
        for path in files:
            archive.write(path,path.relative_to(OUT).as_posix(),ZIP_DEFLATED if path.suffix in ('.html','.json') else ZIP_STORED)
    with ZipFile(package) as archive:
        assert len(files) == len(archive.namelist())
        for path in files:
            assert archive.read(path.relative_to(OUT).as_posix()) == path.read_bytes()
    print(result['street'])
    print(f"{len(result['woods']['stills'])} live frames match. Four full VP9 films. {len(files)} files verified in {package}")


if __name__ == '__main__':
    publish()
