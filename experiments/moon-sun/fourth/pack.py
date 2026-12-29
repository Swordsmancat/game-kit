"""Compare presented pixels, test the split itself, decode videos and publish the offline gallery."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED
import json

import av
import numpy as np
from PIL import Image


OUT = Path(__file__).resolve().parents[3] / 'test-results/moon-sun-ripples'
FIRST = OUT.with_name('moon-sun-fourth')
CANAL, RIVER, PROOF = (OUT/name for name in ('canal','river','proof'))
SKIES = ('sun','rain','after','night')


def rgb(path):
    with Image.open(path) as image:
        return np.array(image.convert('RGB'))


def difference(left, right):
    assert left.shape == right.shape, (left.shape, right.shape)
    return int(np.count_nonzero(np.any(left != right, axis=-1)))


def split(name, left, right, percent, proof=PROOF):
    actual = rgb(proof/f'compare-{name}.png')
    x = round(actual.shape[1] * percent)
    # Exclude only the separator and its interactive grip, never a whole half.
    a = difference(actual[:, :x-18], left[:, :x-18])
    b = difference(actual[:, x+18:], right[:, x+18:])
    assert not (a or b), (name, a, b)
    return [a,b]


def review():
    page = json.loads((PROOF/'review.json').read_text(encoding='utf8'))
    assert not page['errors'] and len(page['plates']) == 10 and len(page['stills']) == 24
    result = {'browser':page['browser'],'native':{},'wipe':{},'clips':{},'archivedRGB':{}}
    for bucket, key in [(CANAL, 'plates'), (RIVER, 'stills')]:
        for name in page[key]:
            diff = difference(rgb(bucket/f'{name}.png'),rgb(PROOF/f'{name}.png'))
            assert not diff, (name,diff)
            result['native'][name] = diff
            if name.startswith('mask-'):
                continue
            before = rgb(bucket/f'first-{name}.png')
            after = rgb(bucket/f'{name}.png')
            assert difference(before,after)>0, name
            if FIRST.exists():
                delta = difference(before,rgb(FIRST/bucket.name/f'{name}.png'))
                result['archivedRGB'][f'{bucket.name}/{name}'] = delta
                assert delta==0, ('First plate changed',bucket.name,name,delta)
            if bucket==CANAL:
                result['wipe']['first-'+name] = split('first-'+name,before,after,.68)
            elif name.endswith(('-72','-98')):
                result['wipe']['river-'+name] = split('river-'+name,before,after,.62)
    for density in (16,24):
        final = rgb(CANAL/f'night-{density}.png')
        for state in ('unlit','dry','flat'):
            name = f'{state}-{density}'
            before = rgb(CANAL/f'{name}.png')
            assert difference(final,before) > 0
            result['wipe'][name] = split(name,before,final,.68)
    final = rgb(RIVER/'night-72.png')
    assert not difference(rgb(PROOF/'export.png'), final), 'Wipe or controls leaked into frame export'
    for name in page['omit']:
        before = rgb(PROOF/f'off-{name}.png')
        result['wipe'][name] = split(name,before,final,.62)
    report = json.loads((RIVER/'measurements.json').read_text())
    if FIRST.exists():
        first = json.loads((FIRST/'river/measurements.json').read_text())
        assert [r['motionSha256'] for r in report['runs']] == [r['motionSha256'] for r in first['runs']]
    result['clips'] = decode(RIVER, report, 'first')
    (PROOF/'matches.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8')
    print(f"Matched {len(result['native'])} native, {len(result['archivedRGB'])} archived and {len(result['wipe'])} split views; decoded {len(result['clips'])} complete VP9 films.")


def decode(folder, report, variant):
    clips = {}
    cues = {c['frame'] for c in report['cues']}
    for sky in SKIES:
        for paired in (False, True):
            state = sky+'-pair' if paired else sky
            count = 0
            with av.open(str(folder/f'{state}.webm')) as clip:
                assert clip.streams.video[0].codec_context.name == 'vp9'
                for index, frame in enumerate(clip.decode(video=0)):
                    assert (frame.width,frame.height) == (960,270 if paired else 540)
                    assert abs(frame.time-index/24) < .001
                    if index in cues:
                        shown = frame.to_ndarray(format='rgb24').astype('i2')
                        if not paired:
                            error = np.abs(shown-rgb(folder/f'{sky}-{index}.png')).mean()
                            assert error < 5, (state,index,error)
                        for i,prefix in enumerate((variant+'-','') if paired else ()):
                            source = rgb(folder/f'{prefix}{sky}-{index}.png')
                            # Edge's nearest-neighbour drawImage takes the upper-left
                            # sample. The subpixel camera offset can split a 2x2 block.
                            view = shown[:,480*i:480*(i+1)]
                            error = np.abs(view-source[::2,::2]).mean()
                            assert error<5, (state,index,i,error)
                    count += 1
            assert count == 144, (state,count)
            clips[state] = {'frames':count,'fps':24}
    return clips


def sheet(folder, target, rows, shrink=1):
    tile = Image.open(folder/f'{rows[0][0]}.png')
    w,h = tile.width//shrink, tile.height//shrink
    tile.close()
    result = Image.new('RGB', (w*len(rows[0]),h*len(rows)))
    for j,row in enumerate(rows):
        for i,name in enumerate(row):
            with Image.open(folder/f'{name}.png') as frame:
                assert frame.size == (w*shrink,h*shrink)
                result.paste(frame.resize((w,h),Image.Resampling.NEAREST),(i*w,j*h))
    result.save(target)


def publish():
    review()
    weather = [('sun','rain'),('after','night')]
    sheet(CANAL,CANAL/'seasons.png',[[f'{key}-16' for key in row] for row in weather])
    sheet(CANAL,CANAL/'light.png',[['unlit-16'],['night-16']])
    sheet(CANAL,CANAL/'revision.png',[['first-night-16'],['night-16']])
    # Two native crops per print: the quay lantern and the recessed storefront.
    for name,box in [('quay',(786,318,1056,651)),('window',(545,287,885,694))]:
        crops = [rgb(CANAL/f'{key}-24.png')[box[1]:box[3],box[0]:box[2]] for key in ('first-night','flat','night')]
        Image.fromarray(np.hstack(crops)).save(CANAL/f'{name}.png')
    sheet(RIVER,RIVER/'revision.png',[[f'first-{sky}-72',f'{sky}-72'] for sky in ('after','night')],2)
    sheet(RIVER,RIVER/'seasons.png',[[f'{key}-72' for key in row] for row in weather],2)
    sheet(RIVER,RIVER/'crossing.png',[[f'{key}-{frame}' for frame in (0,72,98)] for key in ('after','night')],2)
    files = [OUT/'index.html',*sorted(CANAL.glob('*.png')),CANAL/'evidence.json',
             *sorted(RIVER.glob('*.png')),RIVER/'measurements.json',*sorted(RIVER.glob('*.webm')),
             PROOF/'matches.json']
    archive_files(OUT,files)


def archive_files(base, files):
    target = base.with_suffix('.zip')
    vendor = base.parents[1]/'packages/plugin-pixelfx/vendor'
    notices = {f'notices/pixelfx/{name}':vendor/name for name in ('LICENSE','NOTICE.md')}
    notices['notices/three/LICENSE'] = base.parents[1]/'node_modules/three/LICENSE'
    with ZipFile(target,'w') as archive:
        for file in files:
            archive.write(file,file.relative_to(base).as_posix(),ZIP_DEFLATED if file.suffix in ('.json','.html') else ZIP_STORED)
        for name, file in notices.items():
            archive.write(file,name,ZIP_DEFLATED)
    with ZipFile(target) as archive:
        assert len(files)+len(notices) == len(archive.namelist())
        for name,file in notices.items():
            assert archive.read(name) == file.read_bytes()
        for file in files:
            assert archive.read(file.relative_to(base).as_posix()) == file.read_bytes()
    print(f'{len(files)+len(notices)} verified files in {target}, {target.stat().st_size/2**20:.1f} MiB')


if __name__ == '__main__':
    publish()
