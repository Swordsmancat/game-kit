"""Run with python tools/asset-pipelines/art_cut_test.py."""
import argparse
import json
from pathlib import Path
import tempfile
import unittest

from PIL import Image, ImageDraw

import art_cut
from art_cut_review import gait_cycle


def command(*args):
    parser = argparse.ArgumentParser()
    art_cut.register(parser.add_subparsers())
    options = parser.parse_args([str(arg) for arg in args])
    return options.art_handler(options)


def read_atlas(path):
    return json.loads((path / 'atlas.json').read_text('utf-8'))


class CutTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.source = self.root / 'source'
        self.source.mkdir()
        self.cut = self.root / 'cut'
        for i in [1, 10, 2, 3, 4]:
            Image.new('RGBA', (16, 16), (i, 0, 0, 255)).save(self.source / f'pose{i}.png')

    def test_repeats_holds_and_exact_contact(self):
        result = command('cut', self.source, '--select', '0,1,1,2-4', '--fps', 25, '--hold', '5@180',
                         '--contact', '3@110', '--duration-ms', 450, '--out', self.cut)
        self.assertEqual(result['events'], [dict(name='contact', index=3, source_frame=2, timeMs=110)])
        with Image.open(self.cut / 'result.apng') as im:
            self.assertEqual(im.n_frames, 6)
            for i, (pixel, ms) in enumerate(zip([1, 2, 2, 3, 4, 10], [30, 40, 40, 80, 80, 180])):
                im.seek(i)
                self.assertEqual(im.getpixel((0, 0))[0], pixel)
                self.assertEqual(im.info['duration'], ms)
        with self.assertRaisesRegex(ValueError, 'holds'):
            command('cut', self.cut, '--contact', '3@79', '--out', self.root / 'impossible')
        self.assertFalse((self.root / 'impossible').exists())

    def test_sparse_cfr_rounding_uses_playback_order(self):
        result = command('cut', self.source, '--select', '0,2,3', '--out', self.cut)
        self.assertEqual(result['durationMs'], 125)
        with self.assertRaisesRegex(ValueError, 'new output'):
            command('cut', self.source, '--out', self.cut)
        with self.assertRaisesRegex(ValueError, 'outside'):
            command('repair', self.cut, '--frame', 2, '--roi', '14,2,3,4', '--out', self.root / 'bad')

    def test_poster_skipped_and_variable_hold_kept(self):
        path = self.root / 'clip.apng'
        poses = [Image.new('RGBA', (16, 16), (i, 0, 0, 255)) for i in range(5)]
        poses[0].save(path, format='PNG', save_all=True, append_images=poses[1:], default_image=True,
                      duration=[60, 60, 230, 60], loop=1)
        command('cut', path, '--contact', '1@90', '--out', self.cut)
        data = read_atlas(self.cut)
        self.assertEqual([f['durationMs'] for f in data['frames']], [90, 45, 230, 45])
        with Image.open(self.cut / 'result.apng') as im:
            self.assertEqual(im.getpixel((0, 0))[0], 1)
            self.assertEqual(im.info['loop'], 1)

    def test_layer_isolation_stale_revision_and_recut(self):
        atlas = dict(meta=dict(action='swing', frames=5, fps=25, loop=False, cell_width=16, cell_height=16),
                     frames=[dict(index=i, source_frame=20 + i, rgba=f'pose{pose}.png', grip=[i, 1])
                             for i, pose in enumerate([1, 2, 3, 4, 10])])
        (self.source / 'atlas.json').write_text(json.dumps(atlas), encoding='utf-8')
        command('cut', self.source, '--contact', '2@90', '--mark', 'windup@0', '--out', self.cut)
        review, fixed, patch = self.root / 'review', self.root / 'fixed', self.root / 'patch.png'
        command('repair', self.cut, '--frame', 2, '--roi', '1,2,3,4', '--out', review)
        Image.new('RGBA', (3, 4), (0, 0, 0, 0)).save(patch)
        args = ['--selection', review / 'selection.json', '--patch', patch]
        command('repair', self.cut, *args, '--out', fixed)
        source, changed = read_atlas(self.cut), read_atlas(fixed)
        for i, (a, b) in enumerate(zip(source['frames'], changed['frames'])):
            if i != 2:
                self.assertEqual(a, b)
                continue
            self.assertEqual(a['sha256'], b['baseSha256'])
            self.assertEqual(a['durationMs'], b['durationMs'])
            with Image.open(fixed / b['baseRgba']) as original, Image.open(fixed / b['rgba']) as actual:
                expected = original.copy()
                expected.paste((0, 0, 0, 0), (1, 2, 4, 6))
                self.assertEqual(actual.tobytes(), expected.tobytes())
        recut = self.root / 'recut'
        command('cut', fixed, '--select', '1-4', '--out', recut)
        data = read_atlas(recut)
        self.assertEqual(data['frames'][1]['grip'], [2, 1])
        self.assertEqual(data['frames'][1]['baseSha256'], source['frames'][2]['sha256'])
        self.assertEqual(data['meta']['events'], [dict(name='contact', index=1, timeMs=45, source_frame=22)])
        with self.assertRaisesRegex(ValueError, 'STALE'):
            command('repair', recut, *args, '--out', self.root / 'wrong')
        selection = json.loads((review / 'selection.json').read_text('utf-8'))
        selection['roi'][0] += 1
        edited = review / 'moved.json'
        edited.write_text(json.dumps(selection), encoding='utf-8')
        with self.assertRaisesRegex(ValueError, 'STALE'):
            command('repair', self.cut, '--selection', edited, '--patch', patch, '--out', self.root / 'moved')
        Image.new('RGBA', (16, 16), 'green').save(self.cut / source['frames'][4]['rgba'])
        with self.assertRaisesRegex(ValueError, 'STALE'):
            command('repair', self.cut, *args, '--out', self.root / 'changed')

    def test_temporal_spike_is_only_a_hint(self):
        for i in range(9):
            image = Image.new('RGBA', (32, 32))
            if i == 4:
                ImageDraw.Draw(image).rectangle((12, 12, 18, 18), fill='red')
            image.save(self.root / f'{i}.png')
        result = command('cut', self.root, '--out', self.cut)
        self.assertEqual([flag['index'] for flag in result['flags']], [4])
        with Image.open(self.cut / 'result.apng') as im:
            im.seek(4)
            self.assertEqual(im.getpixel((15, 15)), (255, 0, 0, 255))

    def test_gait_requires_two_distinct_sides_and_a_return(self):
        def pose(i, alternate):
            image = Image.new('RGBA', (64, 64))
            draw = ImageDraw.Draw(image)
            draw.rectangle((24, 5, 40, 39), fill='blue')
            if alternate and i % 12 >= 6:
                draw.rectangle((5, 7, 22, 16), fill='yellow')
            x = [40, 34, 28, 22, 16, 18][i % 6]
            y = 57 if i % 6 < 4 else 49
            draw.rectangle((x, y - 5, x + 7, y), fill='red')
            return image

        rows = [dict(durationMs=50)] * 24
        images = [pose(i, True) for i in range(24)]
        measured = gait_cycle(images, rows, 'right')
        start, stop = measured['cycle']
        self.assertEqual(stop - start, 12)
        self.assertEqual(measured['stridePx'], 72)
        self.assertIsNone(gait_cycle(images[:10], rows[:10], 'right')['cycle'])
        self.assertIsNone(gait_cycle([pose(i, False) for i in range(24)], rows, 'right')['cycle'])


if __name__ == '__main__':
    unittest.main()
