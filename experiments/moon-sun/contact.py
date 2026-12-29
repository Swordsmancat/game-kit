"""Check the delivered stills against the live viewer, and the movies at playback cadence."""
import json
from pathlib import Path
import av
import numpy as np
from PIL import Image, ImageDraw, ImageFont

out = Path(__file__).resolve().parents[2] / 'test-results' / 'moon-sun'
grove = out / 'grove'
manifest = json.loads((grove / 'frames.json').read_text())
original = out / 'reference' / 'frames.json'
report = {'frames': manifest['frames'], 'fps': manifest['fps'], 'matches': {}, 'clips': {}}
if original.exists():
    old = json.loads(original.read_text())
    for light in ['day','night']:
        assert old['runs'][0][light] == manifest['runs'][0][light], 'W0 drift: ' + light
        report['matches'][light] = manifest['runs'][0][light]

first = out / 'reference' / 'first'
if (first / 'frames.json').exists():
    prior = json.loads((first / 'frames.json').read_text())
    for run in prior['runs']:
        version = run['variant']
        for light in ['day', 'night']:
            assert run[light] == manifest['runs'][version][light], f'W{version} drift: {light}'
            report['matches'][f'w{version}-{light}'] = run[light]

pair = Image.new('RGB', (960,540))
sheet = Image.new('RGB', (3*480+4*10, 2*270+2*38+10), '#f6f1e5')
text = ImageDraw.Draw(sheet)
font = ImageFont.load_default(size=16)
for row, light in enumerate(['day','night']):
    last = None
    for version, label in enumerate(['ORIGINAL', 'GRASS', 'GRASS + MATERIALS', 'WOODLAND']):
        stem = f'w{version}-{light}'
        still = Image.open(grove / f'{stem}.png').convert('RGB')
        width,height = still.size
        assert (width,height)==(960,540)
        for suffix in ['', '-swing']:
            name = stem + suffix + '.png'
            actual = np.asarray(Image.open(out / 'proof' / name).convert('RGB'))
            expected = np.asarray(Image.open(grove / name).convert('RGB'))
            assert np.array_equal(actual, expected), f'Viewer/record mismatch: {name}'
        native = still.resize((480,270), Image.Resampling.NEAREST)
        if version < 3:
            x,y = 10+version*490, row*308
            text.text((x, y+9), f'W{version}   /   {light.upper()}    {label}', fill='#1c473b', font=font)
            sheet.paste(native,(x,y+38))
        if version >= 2:
            pair.paste(native,((version-2)*480,row*270))
        count = 0
        with av.open(str(grove / f'{stem}.webm')) as container:
            for frame in container.decode(video=0):
                assert abs(frame.time-count/manifest['fps']) < .001, (stem, count, frame.time)
                assert (frame.width,frame.height)==(width,height)
                if count in (0,90):
                    source = still if count==0 else Image.open(grove / f'{stem}-swing.png').convert('RGB')
                    error = np.abs(frame.to_ndarray(format='rgb24').astype(np.int16) - np.asarray(source))
                    assert error.mean()<4, (stem,count,error.mean())
                count+=1
        assert count == manifest['frames'], (stem,count)
        pixels = np.asarray(still)
        changed = None if last is None else int(np.any(pixels!=last,axis=2).sum())
        assert last is None or changed>0, 'No visible change: ' + stem
        report['clips'][stem]={'decoded':count,'changedFromPreviousAt2x':changed}
        last=pixels
sheet.save(grove / 'compare.png')
pair.save(grove / 'daybreak.png')
(grove / 'review.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report,indent=2))
