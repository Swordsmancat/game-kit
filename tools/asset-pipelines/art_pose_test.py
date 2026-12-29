"""Focused pose tests. Run python tools/asset-pipelines/art_pose_test.py."""
import argparse
import json
import math
from pathlib import Path
import tempfile
import unittest

from PIL import Image

import art_pose
from art_atlas import read_atlas


class PoseTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.plan = self.root / 'plan.json'
        self.plan.write_text(json.dumps(dict(
            action='cut', size=[24, 24], hands={'grip': 3}, weaponWidth=3,
            signals={'glove': dict(color='#00ff00', restore='#665544', path=['grip'], width=4)},
            keys=[dict(durationMs=110, points=dict(grip=[10, 10], tip=[19, 10]),
                       between=[dict(durationMs=31, t=.5, points={'grip': [11, 11]})]),
                  dict(durationMs=105, event='contact', points=dict(grip=[10, 10], tip=[1, 10]))])), encoding='utf8')
        self.parser = argparse.ArgumentParser()
        art_pose.register(self.parser.add_subparsers())

    def pose(self, out, *args):
        parsed = self.parser.parse_args(['pose', '--out', str(self.root / out), *map(str, args)])
        return parsed.art_handler(parsed)

    def test_breakdown_and_glove_return(self):
        draft = self.pose('draft', '--plan', self.plan)
        self.assertEqual(draft['missing'], [0, 1, 2])
        self.assertFalse((self.root / 'draft/atlas.json').exists())
        points = json.loads(Path(draft['prompts']).read_text())['drawings'][1]['points']
        self.assertEqual(points['tip'], [11, 20])
        drawings = self.root / 'paint'
        drawings.mkdir()
        # Two identical neighboring drawings still have individual playback times.
        for i in (0, 2):
            image = Image.new('RGBA', (24, 24))
            image.paste('#123456', (1, 9, 20, 12))
            image.putpixel((10, 10), (0, 255, 0, 255))
            image.save(drawings / f'{i:03}.png')
        partial = self.pose('keys', '--plan', draft['plan'], '--returns', drawings)
        self.assertEqual(partial['missing'], [1])
        mid = json.loads(Path(partial['prompts']).read_text())['drawings'][1]
        self.assertEqual(mid['before']['rgba'], 'source/000.png')
        self.assertEqual(mid['after']['rgba'], 'source/002.png')
        image.resize((48, 48), Image.Resampling.NEAREST).save(drawings / '001.png')
        done = self.pose('filled', '--plan', partial['plan'], '--returns', drawings)
        with Image.open(done['result']) as apng:
            self.assertEqual(apng.n_frames, 3)
            for i, ms in enumerate((110, 31, 105)):
                apng.seek(i)
                self.assertEqual(apng.info['duration'], ms)
                self.assertEqual(apng.getpixel((10, 10)), (102, 85, 68, 255))
        glove = json.loads(Path(done['prompts']).read_text())['drawings'][0]['hands'][0]
        patches = self.root / 'hands'
        patches.mkdir()
        with Image.open(self.root / 'filled' / glove['input']) as crop:
            Image.new('RGBA', crop.size, '#eeffee').save(patches / glove['returnFile'])
        blade = json.loads(Path(done['prompts']).read_text())['drawings'][0]['weapon']
        with Image.open(self.root / 'filled' / blade['input']) as crop:
            Image.new('RGBA', crop.size, '#aaccff').save(patches / blade['returnFile'])
        fixed = self.pose('fixed', '--plan', done['plan'], '--returns', patches)
        _, frames = read_atlas(Path(fixed['atlas']))
        with Image.open(self.root / 'fixed' / frames[0]['baseRgba']) as base:
            self.assertEqual(base.getpixel((10, 10)), (102, 85, 68, 255))
            self.assertEqual(base.getpixel((19, 10)), (18, 52, 86, 255))
        self.assertNotIn('baseRgba', frames[1])
        with Image.open(fixed['result']) as apng:
            self.assertEqual(apng.getpixel((10, 10)), (238, 255, 238, 255))
            self.assertEqual(apng.getpixel((11, 10)), (18, 52, 86, 255))
            self.assertEqual(apng.getpixel((19, 10)), (170, 204, 255, 255))
            apng.seek(1)
            self.assertEqual(apng.getpixel((10, 10)), (102, 85, 68, 255))
        with self.assertRaisesRegex(ValueError, 'Unmatched'):
            self.pose('stale', '--plan', fixed['plan'], '--returns', patches)
        self.assertFalse((self.root / 'stale').exists())

    def test_confusable_signal_is_not_silently_published(self):
        drawings = self.root / 'paint'
        drawings.mkdir()
        image = Image.new('RGBA', (24, 24))
        image.putpixel((10, 10), (2, 253, 4, 255))
        image.save(drawings / '000.png')
        with self.assertRaisesRegex(ValueError, 'reserved color'):
            self.pose('rejected', '--plan', self.plan, '--returns', drawings)
        self.assertFalse((self.root / 'rejected').exists())

    def test_knight_replay_and_ground_contact(self):
        first = self.pose('first', '--example', 'knight')
        rebuilt = self.pose('second', '--plan', first['plan'])
        self.assertEqual(Path(first['result']).read_bytes(), Path(rebuilt['result']).read_bytes())
        meta, frames = read_atlas(Path(rebuilt['atlas']))
        contact = next(e for e in meta['events'] if e['name'] == 'contact')
        hit = contact['index']
        self.assertEqual(contact['timeMs'], sum(f['durationMs'] for f in frames[:hit]))
        self.assertEqual(frames[hit]['points']['tip'], frames[hit+1]['points']['tip'])
        self.assertEqual(frames[hit]['points']['tip'][1], frames[hit]['points']['toe'][1])
        with Image.open(rebuilt['result']) as apng:
            for frame in frames:
                apng.seek(frame['index'])
                p = frame['points']
                for name in ('grip', 'tip', 'rear', 'heel'):
                    self.assertEqual(apng.getpixel(tuple(p[name]))[3], 255)
                self.assertAlmostEqual(math.dist(p['grip'], p['rear']), 10, delta=.75)
                self.assertAlmostEqual(math.dist(p['grip'], p['tip']), 55, delta=1)
        with self.assertRaisesRegex(ValueError, 'new output'):
            self.pose('first', '--plan', first['plan'])


if __name__ == '__main__':
    unittest.main()
