"""Focused offline tests. Run python tools/asset-pipelines/art_grid_test.py."""
import argparse
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import numpy as np
from PIL import Image

import art_grid


class TestGrid(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.parser = argparse.ArgumentParser()
        art_grid.register(self.parser.add_subparsers())
        self.native = np.random.default_rng(17).integers(0, 256, (20, 22, 4), dtype=np.uint8)
        self.native[:3, :, 3] = 0
        self.native[-2:, :, 3] = 0
        self.native[3:-2, :, 3] = 255

    def recover(self, pixels, *options, name='output'):
        source = self.root / f'{name}.png'
        Image.fromarray(pixels).save(source)
        out = self.root / name
        args = self.parser.parse_args(['grid', str(source), '--out', str(out), *options])
        summary = args.art_handler(args)
        return json.loads(Path(summary['report']).read_text(encoding='utf-8'))

    def test_exact_anisotropic_crop_keeps_partial_cells_and_hidden_rgb(self):
        pixels = self.native.repeat(5, axis=0).repeat(8, axis=1)[2:-1, 3:-2]
        result = self.recover(pixels)
        self.assertEqual(result['status'], 'exact')
        self.assertEqual([result['grid'][k]['phase'] for k in 'xy'], [5, 3])
        self.assertEqual(result['maxVisibleError'], 0)
        with Image.open(self.root / 'output/master.png') as master:
            np.testing.assert_array_equal(np.asarray(master), self.native)
        with Image.open(self.root / 'output/ruler.png') as ruler:
            x, y, w, h = result['ruler']['target']
            self.assertIsNone(ruler.crop((x, y, x + w, y + h)).getbbox())

    def test_drifting_grid_and_reuse_without_rescaling_jump(self):
        pixels = self.native.repeat(8, axis=0).repeat(7, axis=1)
        pixels[56:96] = np.roll(pixels[56:96], 2, axis=1)
        pixels[24:27, 20:25, 0] = 0  # small local damage
        result = self.recover(pixels, '--stance', '3', '11', '18')
        self.assertEqual(result['status'], 'estimated')
        self.assertTrue(any(dx > 0 for _, dx, _ in result['grid']['offsets']))
        with Image.open(self.root / 'output/master.png') as master:
            np.testing.assert_array_equal(np.asarray(master), self.native)
        lock = str(self.root / 'output/grid.json')
        jumped = self.recover(np.roll(pixels, -16, axis=0), '--grid-from', lock, name='jump')
        self.assertEqual(jumped['stance']['origin'], [11, 18])
        with Image.open(self.root / 'jump/master.png') as master:
            self.assertEqual(master.getbbox()[3], 16)
        with self.assertRaises(ValueError):
            self.recover(pixels[:-1], '--grid-from', lock, name='bad')
        result['grid']['offsets'][0][1] = 1000
        Path(lock).write_text(json.dumps(result), encoding='utf-8')
        with self.assertRaises(ValueError):
            self.recover(pixels, '--grid-from', lock, name='corrupt')

    def test_native_smooth_and_single_axis_inputs_are_safe(self):
        gradient = np.add.outer(np.arange(128), np.arange(128)).astype(np.uint8)
        for i, pixels in enumerate((self.native, gradient, self.native.repeat(5, axis=1))):
            result = self.recover(pixels, name=str(i))
            self.assertEqual(result['status'], 'unresolved')
            self.assertIsNone(result['master'])
            self.assertFalse((self.root / str(i) / 'master.png').exists())
        self.recover(self.native, '--pitch', '1', '1')
        with self.assertRaises(ValueError):
            self.recover(self.native, '--pitch', '2', '2')
        with Image.open(self.root / 'output/master.png') as master:
            np.testing.assert_array_equal(np.asarray(master), self.native)

    def test_connected_background_and_palette_keep_interior_highlight(self):
        pixels = np.full((9, 9, 4), 255, dtype=np.uint8)
        pixels[1:-1, 1:-1, :3] = 12
        pixels[4, 4] = [255, 255, 255, 149]
        pixels[2, 2:4] = 255
        bible = self.root / 'visual-bible.json'
        bible.write_text(json.dumps({'palette_tokens': {
            'paper': {'role': 'bg', 'hex': ['#ffffff']},
            'figure': {'role': 'actor', 'hex': ['#141414', '#ffffaa']}}}), encoding='utf-8')
        for i, palette in enumerate((bible, self.root / '0/master.png')):
            self.recover(pixels, '--pitch', '1', '1', '--key', 'FFFFFF', '--key-point', '2', '2',
                         '--palette', str(palette), name=str(i))
            with Image.open(self.root / str(i) / 'master.png') as master:
                self.assertEqual(master.getbbox(), (1, 1, 8, 8))
                self.assertEqual(master.getpixel((4, 4)), (255, 255, 170, 149))
                self.assertEqual(master.getpixel((3, 2))[3], 0)
                self.assertEqual(master.getpixel((1, 1)), (20, 20, 20, 255))


if __name__ == '__main__':
    unittest.main()
