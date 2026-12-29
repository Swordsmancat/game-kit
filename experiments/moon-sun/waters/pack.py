"""Verify offline views, bridge regression and paired takes before publishing the folio."""
from pathlib import Path
import json
import sys

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from fourth.pack import SKIES, archive_files, decode, difference, rgb, sheet, split

OUT = HERE.parents[2] / 'test-results/moon-sun-waters'
COURT, POND, PROOF = (OUT / name for name in ('court','pond','proof'))
ARCHIVE = OUT.with_name('moon-sun-ripples')


def load(path):
    return json.loads(path.read_text(encoding='utf8'))


def agree(actual, source):
    delta = difference(rgb(actual), rgb(source))
    assert not delta, (actual, source, delta)
    return delta


def bridge():
    saved = load(PROOF/'bridge/proof/review.json')
    report = load(PROOF/'river/measurements.json')
    runs = load(ARCHIVE/'river/measurements.json')['runs']
    assert not saved['errors'] and len(saved['plates']) == 10 and len(saved['stills']) == 24
    assert [r['weather'] for r in report['runs']] == list(SKIES)
    matches = {}
    for ref, current in zip(runs, report['runs'], strict=True):
        assert current['motionSha256'] == ref['motionSha256']
        assert current['framesPngSha256'] == ref['framesPngSha256'], ('Bridge rendering changed',ref['weather'])
        matches[ref['weather']] = report['frames']
    frames = {}
    for folder, key in [('canal','plates'), ('river','stills')]:
        for name in saved[key]:
            file = name+'.png'
            archived = ARCHIVE/folder/file
            # Browser screenshots from the rebuilt gallery vs. accepted source PNGs.
            agree(PROOF/'bridge/proof'/file,archived)
            if folder == 'river':
                for prefix in ('','first-'):
                    frames[prefix+name] = agree(PROOF/'river'/(prefix+file), ARCHIVE/folder/(prefix+file))
            if not name.startswith('mask') and (folder == 'canal' or name.endswith('-72')):
                agree(OUT/'bridge'/file,archived)
    return {'framesPerMatchingStream':matches,'poseRGB':frames,'viewRGB':len(saved['plates'])+len(saved['stills'])}


def match():
    page = load(PROOF/'review.json')
    assert not page['errors'] and page['animated'] == list(SKIES)
    assert len(page['plates']) == 12 and len(page['stills']) == 48
    assert set(page['omit']) == {'lamps','wet','reflections'}
    report = load(POND/'measurements.json')
    assert [r['weather'] for r in report['runs']] == list(SKIES)
    result = {'browser':page['browser'], 'native':{}, 'wipe':{}, 'bridge':bridge()}
    for bucket,key in [(COURT,'plates'),(POND,'stills')]:
        for name in page[key]:
            file = name+'.png'
            result['native'][name] = agree(PROOF/file, bucket/file)
    for density in (16,24):
        night = rgb(COURT/f'night-{density}.png')
        for state in ('moved','unlit','dry','clear'):
            name = f'{state}-{density}'
            left = rgb(COURT/f'{name}.png')
            assert difference(left,night), name
            result['wipe'][name] = split(name,left,night,.68,PROOF)
    for sky in SKIES:
        for frame in (72,98):
            name = f'{sky}-{frame}'
            low, high = (rgb(POND/f'{prefix}{name}.png') for prefix in ('low-',''))
            assert difference(low, high), name
            result['wipe'][name] = split('pond-'+name, low, high, .62, PROOF)
    full = rgb(POND/'night-72.png')
    for layer in page['omit']:
        result['wipe'][layer] = split(layer,rgb(PROOF/f'off-{layer}.png'),full,.62,PROOF)
    agree(PROOF/'export.png',POND/'night-72.png')
    agree(PROOF/'low-return.png',POND/'low-night-98.png')
    result['clips'] = decode(POND,report,'low')
    (PROOF/'matches.json').write_text(json.dumps(result,indent=2)+'\n', encoding='utf8')
    print('Matched:',len(result['native']),'native,',len(result['wipe']),'splits,',len(result['clips']),'decoded films. Bridge:',result['bridge']['framesPerMatchingStream'])


def publish():
    match()
    weather = [('sun','rain'),('after','night')]
    sheet(COURT,COURT/'seasons.png',[[f'{key}-16' for key in row] for row in weather])
    sheet(POND,POND/'seasons.png',[[f'{key}-72' for key in row] for row in weather],2)
    sheet(POND,POND/'tide.png',[[f'{key}-72',f'low-{key}-72'] for key in ('after','night')],2)
    sheet(POND,POND/'route.png',[[f'{sky}-{f}' for f in (0,72,98,143)] for sky in ('after','night')],2)
    crops = [rgb(COURT/f'{key}-24.png')[207:623,24:474] for key in ('night','moved')]
    Image.fromarray(np.hstack(crops)).save(COURT/'lamp.png')
    files = [OUT/'index.html', COURT/'evidence.json', POND/'measurements.json',
             PROOF/'matches.json',PROOF/'review.json',PROOF/'river/measurements.json',
             *sorted((OUT/'bridge').glob('*.png')), *sorted(COURT.glob('*.png')),
             *sorted(POND.glob('*.png')), *sorted(POND.glob('*.webm'))]
    archive_files(OUT,files)


if __name__ == '__main__':
    publish()
