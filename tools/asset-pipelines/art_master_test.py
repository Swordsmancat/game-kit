"""Run python -B tools/asset-pipelines/art_master_test.py."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

import art_master
from art_sprite_review import read_palette


class TestMaster(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.source = Path(tmp.name) / 'source.png'
        self.out = Path(tmp.name) / 'master'
        self.parser = argparse.ArgumentParser()
        art_master.register(self.parser.add_subparsers())

    def convert(self, source, height, *options):
        Image.fromarray(source).save(self.source)
        args = self.parser.parse_args(['master', str(self.source), '--out', str(self.out),
                                       '--height', str(height), *options])
        result = args.art_handler(args)
        self.report = json.loads(Path(result['report']).read_text(encoding='utf-8'))
        with Image.open(result['sprite']) as image:
            return np.asarray(image)

    def test_keyed_ring_and_split_teeth_survive_without_hidden_screen_color(self):
        screen = (255, 0, 255)
        raw = np.full((120, 120, 3), screen, np.uint8)
        raw[10:110, 10:110] = (243, 179, 75)
        raw[30:60, 30:60] = (248, 5, 245)
        raw[72:, 53:67] = screen
        out = self.convert(raw, 10, '--canvas', '14x12', '--key', 'magenta')
        self.assertEqual(out.shape, (12, 14, 4))
        self.assertEqual(self.report['visibleXYWH'], [2, 1, 10, 10])
        self.assertEqual(self.report['cropXYWH'], [10, 10, 100, 100])
        self.assertEqual(self.report['sourceSha256'], sha256(self.source.read_bytes()).hexdigest())
        self.assertEqual(self.report['spriteSha256'], sha256((self.out / 'sprite.png').read_bytes()).hexdigest())
        self.assertEqual(self.report['topology'], dict(components=1, holes=1))
        self.assertFalse(out[3:6, 4:7].any())
        self.assertFalse(out[8:11, 6:8].any())
        self.assertTrue((out[10, [5, 8], 3] == 255).all())
        self.assertFalse(out[out[..., 3] == 0].any())
        self.assertEqual(read_palette([self.out / 'palette.json']), [(243, 179, 75)])

    def test_rare_distinct_hues_receive_ink_among_many_warm_shades(self):
        raw = np.zeros((164, 164, 4), np.uint8)
        body = raw[2:-2, 2:-2]
        body[:] = np.linspace((42, 22, 15, 255), (248, 182, 74, 255), 160)
        body[30:40, 90:100] = (16, 235, 253, 255)
        body[100:110, 30:40] = (28, 217, 106, 255)
        out = self.convert(raw, 16, '--colors', '8', '--key', 'alpha')
        self.assertLessEqual(len(self.report['colors']), 8)
        self.assertGreater(int(out[3, 9, 2]) - int(out[3, 9, 0]), 140)
        self.assertGreater(int(out[10, 3, 1]) - int(out[10, 3, 2]), 70)
        self.assertEqual(set(read_palette([self.out / 'palette.json'])), set(map(tuple, out[..., :3].reshape(-1, 3))))

    def test_elbows_stay_connected_without_fusing_independent_parts(self):
        raw = np.zeros((122, 182, 4), np.uint8)
        cut = raw[1:-1, 1:-1]
        cut[:30, :30] = cut[90:, 100:130] = (37, 18, 13, 255)
        for i in range(100):
            cut[12 + 4*i//5, 15+i] = (190, 30, 20, 255)
        cut[:, 160:] = (222, 171, 124, 255)
        out = self.convert(raw, 12)
        groups, count = ndi.label(out[..., 3], np.ones((3, 3)))
        self.assertEqual(count, 2)
        self.assertEqual(groups[1, 1], groups[10, 11])
        self.assertNotEqual(groups[10, 11], groups[10, 16])
        self.assertFalse(out[:, 13:16].any())
        self.assertTrue(np.any(out[5, :, 0] == 190))

    def test_outline_ink_lands_on_opaque_side_and_tip_sets_height(self):
        raw = np.zeros((122, 102, 4), np.uint8)
        cut = raw[1:-1, 1:-1]
        cut[20:] = (30, 20, 44, 255)
        cut[22:-2, 2:-2] = (255, 238, 176, 255)
        cut[0:20, 47] = (30, 20, 44, 255)
        out = self.convert(raw, 12)
        self.assertTrue((out[:2, 4, 3] == 255).all())
        self.assertEqual(Image.fromarray(out).getbbox(), (0, 0, 10, 12))
        self.assertTrue((out[3:-1, 0, :3] == [30, 20, 44]).all())
        self.assertTrue((out[3:-1, 1, :3] == [255, 238, 176]).all())

    def test_protection_locks_subpixel_accents_in_their_original_cells(self):
        raw = np.zeros((82, 82, 4), np.uint8)
        raw[1:-1, 1:-1] = (83, 62, 41, 255)
        raw[15, 20] = (254, 78, 44, 255)
        raw[42, 62] = (5, 221, 245, 255)
        out = self.convert(raw, 8, '--colors', '3', '--protect', '#FE4E2C', '--protect', '05def6', '--protect', 'fe4e2c')
        self.assertEqual(tuple(out[1, 1]), (254, 78, 44, 255))
        self.assertEqual(tuple(out[4, 6]), (5, 222, 246, 255))
        self.assertEqual(self.report['protect'], ['#fe4e2c', '#05def6'])
        self.assertEqual(int((out[..., 0] == 83).sum()), 62)

    def test_impossible_protection_and_bad_size_leave_no_partial_output(self):
        raw = np.zeros((22, 22, 4), np.uint8)
        raw[1:-1, 1:-1] = (6, 28, 49, 255)
        raw[2, 2] = (255, 0, 0, 255)
        raw[3, 3] = (0, 255, 0, 255)
        for options, error in [(('--protect', 'ff0000', '--protect', '00ff00'), 'native cells'),
                               (('--protect', 'ffffff'), 'no visible source'),
                               (('--canvas', '4x1'), 'cannot fit'), (('--canvas', '32'), 'WxH'),
                               (('--colors', '1', '--protect', 'ff0000', '--protect', '00ff00'), 'exceed')]:
            with self.subTest(options=options), self.assertRaisesRegex(ValueError, error):
                self.convert(raw, 2, *options)
            self.assertFalse(self.out.exists())

    def test_native_alpha_preserves_authored_shades_and_refuses_overwrite(self):
        raw = np.zeros((6, 6, 4), np.uint8)
        raw[1:-1, 1:-1] = (86, 30, 44, 255)
        raw[1:3, 1:-1] = (85, 30, 44, 128)
        raw[3, 3] = (255, 0, 255, 127)
        out = self.convert(raw, 4, '--colors', '2', '--protect', '551e2c')
        expected = raw[1:-1, 1:-1].copy()
        expected[..., 3] = 255
        expected[2, 2] = 0
        np.testing.assert_array_equal(out, expected)
        with self.assertRaisesRegex(ValueError, 'new output directory'):
            self.convert(np.zeros_like(raw), 4)
        with Image.open(self.out / 'sprite.png') as original:
            np.testing.assert_array_equal(np.asarray(original), expected)


if __name__ == '__main__':
    unittest.main()
