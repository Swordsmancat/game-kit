"""Run python -B tools/asset-pipelines/art_concept_test.py."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import numpy as np
from PIL import Image

import art_concept


class TestConcept(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.source = self.root / 'input.png'
        self.out = self.root / 'review'
        self.parser = argparse.ArgumentParser()
        art_concept.register(self.parser.add_subparsers())
        self.paper = self.root / 'paper.png'
        Image.new('RGB', (1, 1), 'white').save(self.paper)
        self.inks = self.root / 'inks.json'
        self.inks.write_text(json.dumps({'black': [0, 0, 0], 'gray': [128, 128, 128],
                                        'outline': [33, 27, 53]}), encoding='utf-8')

    def convert(self, pixels, *options):
        Image.fromarray(pixels).save(self.source)
        args = self.parser.parse_args(['concept', str(self.source), '--out', str(self.out),
                                       '--palette', str(self.paper), '--palette', str(self.inks), *options])
        result = args.art_handler(args)
        return json.loads(Path(result['concept']).read_text(encoding='utf-8'))

    def sprite(self, name):
        with Image.open(self.out / 'sprites' / name) as image:
            return np.asarray(image.convert('RGBA'))

    def test_independent_heights_share_contour_and_change_only_body_colors(self):
        pixels = np.zeros((22, 30, 4), np.uint8)
        cut = pixels[2:20, 3:27]
        cut[..., 3] = 255
        cut[:, 1::2, :3] = 255
        cut[6:12, 6:12] = 0
        result = self.convert(pixels, '--height', '11', '8', '--outline', '211B35')
        self.assertEqual(result['sourceSha256'], sha256(self.source.read_bytes()).hexdigest())
        self.assertEqual(result['cropXYWH'], [3, 2, 24, 18])
        with Image.open(self.out / result['indexed']) as image:
            self.assertEqual(image.mode, 'P')
            np.testing.assert_array_equal(np.asarray(image.convert('RGBA')), cut)
        palette = {(0, 0, 0), (128, 128, 128), (255, 255, 255), (33, 27, 53)}
        for height, width in [(11, 16), (8, 12)]:
            sample = result['samples'][str(height)]
            lc = self.sprite(f'lanczos/{height}.png')
            mode = self.sprite(f'mode/{height}.png')
            self.assertEqual(mode.shape, (height + 2, width, 4))
            np.testing.assert_array_equal(lc[..., 3], mode[..., 3])
            self.assertEqual(Image.fromarray(mode).getbbox(), (1, 1, width - 1, height + 1))
            visible = mode[..., 3] != 0
            self.assertEqual(sample['commonMaskPixels'], int(visible.sum()))
            changed = np.any(lc != mode, axis=2)
            self.assertEqual(sample['changedColorPixels'], int(changed.sum()))
            self.assertTrue(changed[2, 4])  # alternating stripes pool to one ink but filter to gray
            self.assertEqual(tuple(lc[2, 4]), (128, 128, 128, 255))
            for image in (mode, lc):
                self.assertTrue(set(map(tuple, image[visible, :3])) <= palette)
                self.assertEqual(tuple(image[1, 2]), (33, 27, 53, 255))
                self.assertEqual(int(image[1, 1, 3]), 0)  # no diagonal outline
                self.assertEqual(image[..., 3].max(), 255)
            np.testing.assert_array_equal(mode[1], lc[1])

    def test_explicit_key_keeps_highlight_and_unmodified_different_baseline(self):
        pixels = np.full((12, 13, 3), 255, np.uint8)
        pixels[2:10, 1:12] = 0
        pixels[4, 4:6] = 255
        pixels[8, 8] = 255
        old = np.full((4, 5, 4), [78, 34, 52, 141], np.uint8)
        old[0, 0, 3] = 0
        baseline = self.root / 'historical.png'
        Image.fromarray(old).save(baseline)
        result = self.convert(pixels, '--key', 'FFFFFF', '--key-point', '4', '4', '--baseline', str(baseline),
                              '--height', '8', '--padding', '0')
        self.assertEqual(result['matte']['keyPoints'], [[4, 4]])
        self.assertEqual(result['samples']['8']['changedColorPixels'], 0)
        np.testing.assert_array_equal(self.sprite('baseline.png'), old)
        for name in ('lanczos/8.png', 'mode/8.png'):
            sprite = self.sprite(name)
            self.assertEqual(sprite.shape, (8, 11, 4))
            self.assertFalse(sprite[2, 3:5, 3].any())
            self.assertEqual(tuple(sprite[6, 7]), (255, 255, 255, 255))

    def test_weighted_full_size_quantization_before_filtering(self):
        # Weighted RGB picks red (error 2*10^2) over green (4*8^2), unlike plain Euclidean.
        self.inks.write_text('{"red":[110,100,100],"green":[100,108,100]}', encoding='utf-8')
        pixels = np.zeros((10, 10, 4), np.uint8)
        pixels[1:-1, 1:-1] = [100, 100, 100, 255]
        self.convert(pixels, '--height', '4')
        for name in ('lanczos/4.png', 'mode/4.png'):
            self.assertEqual(tuple(self.sprite(name)[2, 2]), (110, 100, 100, 255))

    def test_all_256_inks_and_transparency_are_lossless(self):
        pixels = np.full((17, 16, 4), 255, np.uint8)
        pixels[:16, :, :3] = np.arange(256, dtype=np.uint8).reshape(16, 16, 1)
        pixels[16, 0] = 0
        self.inks.write_text(json.dumps({f'ink{i}': [i, i, i] for i in range(255)}), encoding='utf-8')
        result = self.convert(pixels, '--height', '17', '--padding', '0')
        with Image.open(self.out / result['indexed']) as image:
            np.testing.assert_array_equal(np.asarray(image.convert('RGBA')), pixels)
        np.testing.assert_array_equal(self.sprite('mode/17.png'), pixels)

    def test_bad_matte_geometry_and_palette_never_publish(self):
        opaque = np.full((10, 10, 4), 255, np.uint8)
        cut = opaque.copy()
        cut[:, 0, 3] = 0
        for image, options in [
            (opaque, ['--height', '4']),
            (opaque, ['--height', '4', '--key', 'FFFFFF']),
            (opaque, ['--height', '4', '--key', '000000']),
            (cut, ['--height', '4', '--key-point', '3', '2']),
            (cut, ['--height', '4', '--key', 'FFFFFF', '--key-point', '15', '2']),
            (cut, ['--height', '4', '--outline', '020202']),
            (cut, ['--height', '2', '--outline', '211B35']),
            (cut, ['--height', '4', '4']), (cut, ['--height', '11']),
            (cut, ['--height', '4', '--padding', '-1']),
            (cut, ['--height', '4', '--padding', '1000000000']),
            (cut[:, :2], ['--height', '3']),
        ]:
            with self.subTest(options=options), self.assertRaises(ValueError):
                self.convert(image, *options)
            self.assertFalse(self.out.exists())

    def test_sparse_matte_cannot_silently_publish_a_shorter_second_pair(self):
        pixels = np.zeros((12, 12, 4), np.uint8)
        pixels[5:11, 1:11] = 255
        pixels[1, 1] = 255
        with self.assertRaisesRegex(ValueError, 'height'):
            self.convert(pixels, '--height', '10', '5')
        self.assertFalse(self.out.exists())


if __name__ == '__main__':
    unittest.main()
