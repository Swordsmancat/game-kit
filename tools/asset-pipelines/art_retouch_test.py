"""Run with python -B tools/asset-pipelines/art_retouch_test.py."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from PIL import Image

import art_retouch


INK = (32, 46, 62, 255)
PALE = (255, 248, 241, 255)
GOLD = (232, 161, 63, 255)
EYE = ('--region', 'eye', 2, 1, 3, 2)
ALL = ('--region', 'body', 0, 0, 8, 7)


def command(*args):
    parser = argparse.ArgumentParser()
    art_retouch.register(parser.add_subparsers())
    options = parser.parse_args(['retouch', *map(str, args)])
    return options.art_handler(options)


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


class RetouchTest(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        root = Path(directory.name)
        self.source = root / 'actor.png'
        self.original = Image.new('RGBA', (8, 7))
        self.original.paste(INK, (1, 1, 7, 6))
        self.original.putpixel((3, 2), PALE)
        self.original.save(self.source)
        self.palette = root / 'swatches.png'
        Image.new('RGB', (1, 1), GOLD[:3]).save(self.palette)
        self.base = root / 'base.png'
        self.base.write_bytes(self.source.read_bytes())
        self.preview = root / 'inspect'
        self.selection = self.preview / 'selection.json'
        self.patch = root / 'patch.png'
        self.out = root / 'versions' / 'new'

    def inspect(self, *regions):
        return command(self.source, '--palette', self.base, '--palette', self.palette, *regions, '--out', self.preview)

    def apply(self, *args):
        return command('--selection', self.selection, *args, '--out', self.out)

    def reject(self, message, *args):
        with self.assertRaisesRegex(ValueError, message):
            self.apply(*args)
        self.assertFalse(self.out.exists())

    def runs(self, *rows):
        selection = read(self.selection)
        selection['runs'] = rows
        self.selection.write_text(json.dumps(selection), encoding='utf-8')

    def index(self, color):
        return read(self.selection)['palette'].index(list(color[:3]))

    def assert_result(self, expected):
        path = self.out / 'sprites' / self.source.name
        with Image.open(path) as actual:
            self.assertEqual(actual.size, expected.size)
            self.assertEqual(actual.convert('RGBA').tobytes(), expected.tobytes())
        revision = read(self.out / 'revision.json')
        self.assertEqual(revision['sha256'], sha256(path.read_bytes()).hexdigest())
        self.assertEqual((self.out / revision['source']['path']).resolve(), self.source.resolve())
        self.assertEqual(revision['source']['sha256'], sha256(self.source.read_bytes()).hexdigest())
        self.assertEqual(revision['selection']['sha256'], sha256(self.selection.read_bytes()).hexdigest())
        return revision

    def test_overlapping_regions_protection_and_exact_mask(self):
        self.inspect(*EYE, '--region', 'brow', 3, 1, 4, 1, '--protect', 'pupil', 3, 1, 1, 1)
        candidate = self.original.copy()
        candidate.putpixel((2, 2), GOLD)
        candidate.putpixel((6, 1), PALE)
        candidate.putpixel((4, 1), PALE)
        candidate.save(self.patch)
        self.apply('--patch', self.patch)
        revision = self.assert_result(candidate)
        self.assertEqual(revision['changed'], 3)
        self.assertFalse(revision['maskChanged'])
        self.assertEqual(revision['features']['eye']['changed'], 2)
        self.assertEqual(revision['features']['brow']['changed'], 2)
        self.assertEqual(revision['patch']['sha256'], sha256(self.patch.read_bytes()).hexdigest())
        self.assertEqual((self.preview / 'source.png').read_bytes(), self.source.read_bytes())

    def test_exact_crop_replaces_at_native_offset_and_reports_detail_loss(self):
        self.inspect(*EYE)
        Image.new('RGBA', (3, 2), INK).save(self.patch)
        result = self.apply('--patch', self.patch)
        expected = self.original.copy()
        expected.putpixel((3, 2), INK)
        stats = self.assert_result(expected)['features']['eye']
        self.assertEqual((stats['before']['light'], stats['after']['light'], stats['lostLight']), (1, 0, 1))
        self.assertEqual(stats['lostDetailEdges'], 3)
        self.assertTrue(any('eye' in warning for warning in result['warnings']))

    def test_same_area_redraw_requires_permission_and_warns_about_contact(self):
        self.inspect(*ALL)
        expected = self.original.copy()
        expected.paste((0, 0, 0, 0), (1, 1, 3, 2))
        expected.paste(GOLD, (6, 6, 8, 7))
        expected.save(self.patch)
        self.reject('--redraw', '--patch', self.patch)
        self.runs([1, 1, 2, None], [6, 6, 2, self.index(GOLD)])
        self.reject('--redraw')
        self.apply('--redraw')
        revision = self.assert_result(expected)
        self.assertTrue(revision['maskChanged'])
        self.assertEqual(revision['changed'], 4)
        stats = revision['features']['body']
        self.assertEqual((stats['lostTransparent'], stats['gainedTransparent']), (2, 2))
        self.assertNotEqual(revision['estimatedOriginBefore'], revision['estimatedOriginAfter'])
        self.assertTrue(any('hit mask' in w for w in revision['warnings']))
        self.assertTrue(any('anchor' in w for w in revision['warnings']))

    def test_unauthorized_full_canvas_and_run_changes_never_publish(self):
        self.inspect(*EYE, '--protect', 'spark', 3, 2, 1, 1)
        for point, message in [((1, 1), 'outside'), ((3, 2), 'protected')]:
            candidate = self.original.copy()
            candidate.putpixel((2, 2), GOLD)
            candidate.putpixel(point, GOLD)
            candidate.save(self.patch)
            self.reject(message, '--patch', self.patch, '--redraw')
        self.runs([2, 2, 3, self.index(GOLD)])
        self.reject('protected', '--redraw')
        self.reject('either', '--patch', self.patch)
        self.reject('locked', '--region', 'extra', 1, 1, 2, 2)

    def test_patch_mask_palette_and_noops(self):
        self.inspect(*ALL)
        for color, message, args in [((0, 0, 0, 0), '--redraw', []), ((*GOLD[:3], 254), 'Soft alpha', ['--redraw']),
                                     ((9, 10, 11, 255), 'palette', ['--redraw']), (PALE, 'No visible', [])]:
            candidate = self.original.copy()
            candidate.putpixel((3, 2), color)
            candidate.save(self.patch)
            self.reject(message, '--patch', self.patch, *args)
        candidate = self.original.copy()
        candidate.putpixel((0, 0), (*GOLD[:3], 0))
        candidate.save(self.patch)
        self.reject('No visible', '--patch', self.patch)
        Image.new('RGBA', self.original.size).save(self.patch)
        self.reject('entire', '--patch', self.patch, '--redraw')

    def test_stale_original_snapshot_palette_and_edited_limits(self):
        self.inspect(*EYE, '--protect', 'spark', 3, 2, 1, 1)
        self.runs([2, 2, 1, self.index(GOLD)])
        for path in (self.source, self.preview / 'source.png', self.palette):
            data = path.read_bytes()
            Image.new('RGBA', self.original.size, GOLD).save(path)
            self.reject('STALE')
            path.write_bytes(data)
        selection = read(self.selection)
        for key, value in [('regions', {'all': [0, 0, 8, 7]}), ('protect', {}), ('palette', [[1, 2, 3]])]:
            self.selection.write_text(json.dumps({**selection, key: value}), encoding='utf-8')
            self.reject('STALE')

    def test_hidden_soft_source_and_palette_inputs(self):
        self.original.putpixel((0, 0), (*GOLD[:3], 1))
        self.original.save(self.source)
        with self.assertRaisesRegex(ValueError, 'Soft alpha'):
            self.inspect(*EYE)
        self.source.write_bytes(self.base.read_bytes())
        Image.new('RGBA', (1, 1)).save(self.palette)
        with self.assertRaisesRegex(ValueError, 'No visible'):
            self.inspect(*ALL)
        self.assertFalse(self.preview.exists())

    def test_rectangle_and_run_boundaries(self):
        for bounds in [(-1, 0, 2, 2), (0, 0, 0, 2), (0, 6, 1, 2), (7, 0, 2, 1)]:
            with self.assertRaisesRegex(ValueError, 'outside'):
                self.inspect('--region', 'eye', *bounds)
        with self.assertRaisesRegex(ValueError, 'distinct'):
            self.inspect(*EYE, *EYE)
        with self.assertRaisesRegex(ValueError, 'No editable'):
            self.inspect(*EYE, '--protect', 'face', 0, 0, 8, 7)
        self.inspect(*EYE, '--region', 'cheek', 1, 3, 3, 2)
        Image.new('RGBA', (3, 2), GOLD).save(self.patch)
        self.reject('full canvas', '--patch', self.patch)
        for run, message in [([7, 6, 2, 0], 'outside'), ([2, 2, 0, 0], 'outside'), ([2, 2, 1.5, 0], 'ROI'),
                             ([2, 2, 1, -1], 'index'), ([2, 2, 1, False], 'index'), ([2, 2, 1, 3], 'index')]:
            self.runs(run)
            self.reject(message)
        self.runs([2, 2, 2, 0], [3, 2, 1, 1])
        self.reject('Overlapping')


if __name__ == '__main__':
    unittest.main()
