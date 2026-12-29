"""Run with python tools/asset-pipelines/art_matte_test.py."""
import argparse
import json
from pathlib import Path
import tempfile
import unittest

from PIL import Image, ImageDraw

import art_matte


def command(*args):
    parser = argparse.ArgumentParser()
    art_matte.register(parser.add_subparsers())
    options = parser.parse_args(['matte', *map(str, args)])
    return options.art_handler(options)


def report(folder):
    return json.loads((folder / 'matte.json').read_text('utf-8'))


def frame(folder, index=0, field='rgba'):
    row = json.loads((folder / 'atlas.json').read_text('utf-8'))['frames'][index]
    with Image.open(folder / row[field]) as image:
        return image.convert('RGBA')


class MatteTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.raw = self.root / 'raw.png'
        self.mask = self.root / 'mask.png'
        self.out = self.root / 'out'

    def test_no_safe_screen_and_hidden_color_not_counted(self):
        master = Image.new('RGBA', (10, 10), (255, 0, 255, 0))
        master.putpixel((3, 3), (0, 255, 0, 255))
        master.putpixel((3, 4), (0, 0, 255, 40))
        master.save(self.raw)
        self.assertEqual(command(self.raw, '--out', self.out)['recommendation'], 'magenta')
        master.putpixel((4, 4), (255, 0, 255, 255))
        master.save(self.raw)
        result = command(self.raw, '--out', self.root / 'bad')
        self.assertEqual(result['status'], 'unsuitable')
        self.assertIsNone(result['recommendation'])

    def test_white_hair_arm_gap_and_original_layer(self):
        source = Image.new('RGBA', (16, 16), 'white')
        draw = ImageDraw.Draw(source)
        draw.rectangle((2, 1, 12, 13), fill='#294970')
        draw.rectangle((3, 1, 6, 3), fill='#fffdf9')  # white hair open to the outside
        draw.rectangle((8, 5, 10, 9), fill='white')  # arm gap
        draw.point((4, 6), fill='white')  # intentional highlight
        source.save(self.raw)
        old = Image.new('RGBA', source.size)
        old.paste(source.crop((2, 1, 13, 14)), (2, 1))
        old.paste((0, 0, 0, 0), (3, 1, 7, 4))
        old.putpixel((5, 10), (15, 41, 52, 184))
        old.save(self.mask)
        originals = [path.read_bytes() for path in (self.raw, self.mask)]
        audit = self.root / 'audit'
        command(self.raw, '--key', 'white', '--mask', self.mask, '--out', audit)
        self.assertEqual(report(audit)['frames'][0]['paleGapPixels'], 12)
        self.assertEqual(frame(audit).tobytes(), old.tobytes())
        command(self.raw, '--key', 'white', '--mask', self.mask, '--protect', 0, 3, 1, 4, 3,
                '--hole', 0, 9, 7, '--out', self.out)
        expected = old.copy()
        expected.paste(source.crop((3, 1, 7, 4)), (3, 1))
        expected.paste((0, 0, 0, 0), (8, 5, 11, 10))
        self.assertEqual(frame(self.out).tobytes(), expected.tobytes())
        self.assertEqual(frame(self.out, field='baseRgba').tobytes(), source.tobytes())
        self.assertEqual(originals, [path.read_bytes() for path in (self.raw, self.mask)])
        row = report(self.out)['frames'][0]
        self.assertEqual((row['raisedPixels'], row['loweredPixels']), (12, 15))
        self.assertEqual(row['pockets']['retainedPixels'], 1)
        self.assertEqual(row['paleGapPixels'], 0)
        with Image.open(self.out / row['check']) as sheet:
            self.assertNotEqual(sheet.getpixel((41, 7)), sheet.getpixel((41, 23)))
            self.assertEqual(sheet.getpixel((3, 17)), (10, 225, 228))

    def test_white_cannot_be_keyed_or_flooded_from_border(self):
        source = Image.new('RGB', (16, 16), 'white')
        source.save(self.raw)
        Image.new('L', source.size, 0).save(self.mask)
        for args in [('--key', 'white'), ('--key', 'magenta'),
                     ('--key', 'white', '--mask', self.mask, '--hole', 0, 0, 0),
                     ('--key', 'alpha', '--clear', 0, 2, 2, 3, 3, '--protect', 0, 4, 4, 1, 1),
                     ('--key', 'alpha', '--protect', 1, 2, 2, 3, 3)]:
            with self.subTest(args=args), self.assertRaises(ValueError):
                command(self.raw, *args, '--out', self.out)
            self.assertFalse(self.out.exists())

    def test_soft_screen_unmix_touches_and_reimport(self):
        source = Image.new('RGBA', (16, 16), '#00ff00')
        draw = ImageDraw.Draw(source)
        draw.rectangle((4, 3, 12, 12), fill='red')
        draw.point((3, 6), fill=(128, 127, 0))  # half red over green
        draw.point((2, 10), fill=(64, 191, 64))  # half gray over green
        draw.rectangle((6, 5, 8, 7), fill='#00ff00')
        draw.point((10, 0), fill='yellow')
        source.save(self.raw)
        command(self.raw, '--key', 'green', '--protect', 0, 7, 6, 1, 1, '--out', self.out)
        result = frame(self.out)
        self.assertEqual(result.getpixel((3, 6)), (255, 0, 0, 128))
        self.assertEqual(result.getpixel((2, 10)), (128, 128, 128, 128))
        self.assertEqual(result.getpixel((6, 5))[3], 0)
        self.assertEqual(result.getpixel((7, 6)), (0, 255, 0, 255))
        self.assertEqual(report(self.out)['frames'][0]['touch']['top'], 1)
        again = self.root / 'again'
        command(self.out / 'atlas.json', '--key', 'alpha', '--clear', 0, 10, 0, 1, 1, '--out', again)
        self.assertEqual(frame(again).getpixel((10, 0))[3], 0)
        self.assertEqual(frame(again, field='baseRgba').tobytes(), source.tobytes())

    def test_stabilize_static_spike_not_tip_flash_or_fade(self):
        frames = []
        for i in range(3):
            image = Image.new('RGBA', (16, 16), (48, 38, 28, 255))
            draw = ImageDraw.Draw(image)
            draw.point((2, 2), fill=(31, 34, 39, 190 if i == 1 else 160))
            draw.point((2, 8), fill=(31, 34, 39, 255 if i == 1 else 0))
            draw.point((7, 2), fill=(200 if i == 1 else 31, 34, 39, 190 if i == 1 else 160))
            draw.rectangle((9, 10, 12, 12), fill=(31, 34, 39, 190 if i == 1 else 160))
            frames.append(image)
        frames[0].save(self.raw, save_all=True, append_images=frames[1:], duration=[60, 115, 75])
        command(self.raw, '--key', 'alpha', '--stabilize', '--out', self.out)
        row = report(self.out)['frames'][1]
        self.assertEqual(row['transientPixels'], 1)
        self.assertEqual(row['stabilizedPixels'], 1)
        with Image.open(self.out / row['beforeStabilization']) as original:
            self.assertEqual(original.tobytes(), frames[1].tobytes())
        expected = frames[1].copy()
        expected.putpixel((2, 2), (31, 34, 39, 160))
        self.assertEqual(frame(self.out, 1).tobytes(), expected.tobytes())
        atlas = json.loads((self.out / 'atlas.json').read_text('utf-8'))
        self.assertEqual([row['durationMs'] for row in atlas['frames']], [60, 115, 75])

    def test_gray_mask_sequence_order_and_mismatch(self):
        raw = self.root / 'frames'
        raw.mkdir()
        for i in (10, 2):
            Image.new('RGB', (8, 9), (i, 0, 0)).save(raw / f'{i}.png')
        masks = self.root / 'masks'
        masks.mkdir()
        Image.new('L', (8, 9), 140).save(masks / 'first.png')
        with self.assertRaisesRegex(ValueError, 'frame count'):
            command(raw, '--key', 'white', '--mask', masks, '--out', self.out)
        Image.new('L', (8, 9), 190).save(masks / 'second.png')
        command(raw, '--key', 'white', '--mask', masks, '--mask-channel', 'gray', '--out', self.out)
        self.assertEqual(frame(self.out).getpixel((2, 2)), (2, 0, 0, 140))
        self.assertEqual(frame(self.out, 1).getpixel((2, 2)), (10, 0, 0, 190))


if __name__ == '__main__':
    unittest.main()
