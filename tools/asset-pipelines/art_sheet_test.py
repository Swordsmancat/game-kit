"""Run with python tools/asset-pipelines/art_sheet_test.py."""
import argparse
import hashlib
import json
from pathlib import Path
import tempfile
import unittest

from PIL import Image, ImageDraw

import art_sheet
from art_cut_io import load


class SheetTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.source = self.root / 'swing.png'
        self.out = self.root / 'review'
        self.fix = self.root / 'fix.json'

    def sheet(self, *extra, out=None, cols=2, rows=1):
        parser = argparse.ArgumentParser()
        art_sheet.register(parser.add_subparsers())
        args = parser.parse_args(['sheet', str(self.source), '--cols', str(cols), '--rows', str(rows),
                                  '--out', str(out or self.out), *map(str, extra)])
        return args.art_handler(args)

    def assignments(self, edits):
        data = json.loads((self.out / 'assignments.json').read_text('utf-8'))
        data['assign'] = edits
        self.fix.write_text(json.dumps(data), encoding='utf-8')

    def test_crossing_preserves_alpha_and_excludes_neighbor_inside_crop(self):
        image = Image.new('RGBA', (22, 10))
        draw = ImageDraw.Draw(image)
        draw.rectangle((1, 2, 6, 8), fill='red')
        blade = (20, 55, 110, 96)
        draw.line((7, 5, 12, 5), fill=blade)
        draw.rectangle((14, 1, 18, 6), fill='green')
        draw.point((11, 2), fill='green')
        image.save(self.source)
        self.sheet('--x-edges', 0, 10, 22)
        frames, data, _ = load(self.out, None, None)
        first, second = data['frames']
        self.assertEqual(first['overhang'], [0, 0, 3, 0])
        self.assertEqual(first['outsidePixels'], 3)
        self.assertEqual(first['cropForeignPixels'], 1)
        self.assertEqual(second['foreignPixels'], 3)
        self.assertEqual(frames[0].size, (13, 10))
        self.assertEqual(frames[0].getpixel((12, 5)), blade)
        self.assertEqual(frames[1].getpixel((2, 5))[3], 0)
        self.assertEqual(frames[0].getpixel((11, 2)), (0, 0, 0, 0))
        self.assertEqual(frames[1].getpixel((1, 2)), image.getpixel((11, 2)))

    def test_joined_bodies_need_complete_nonoverlapping_split(self):
        image = Image.new('RGBA', (20, 10))
        ImageDraw.Draw(image).rectangle((1, 2, 18, 6), fill='red')
        image.save(self.source)
        result = self.sheet()
        report = json.loads((self.out / 'report.json').read_text('utf-8'))
        self.assertIn('possible-merge', report['components'][0]['flags'])
        self.assertEqual(result['unresolved'], [1])
        self.assertEqual(result['empty'], [])
        self.assertFalse((self.out / 'atlas.json').exists())
        left = dict(component=1, frame=0, box=[0, 0, 8, 10])
        right = dict(component=1, frame=1, box=[8, 0, 12, 10])
        target = self.root / 'split'
        for invalid in ([left], [left, dict(right, box=[7, 0, 13, 10])]):
            self.assignments(invalid)
            with self.assertRaises(ValueError):
                self.sheet('--fix', self.fix, out=target)
            self.assertFalse(target.exists())
        self.assignments([left, right])
        with self.assertRaisesRegex(ValueError, 'grid'):
            self.sheet('--x-edges', 0, 9, 20, '--fix', self.fix, out=target)
        self.sheet('--fix', self.fix, out=target)
        frames, data, _ = load(target, None, None)
        self.assertEqual(frames[0].getbbox(), (3, 2, 10, 7))
        self.assertEqual(frames[1].getbbox(), (0, 2, 11, 7))
        self.assertEqual(data['frames'][1]['translation'], [-8, 0])
        self.assertEqual(sum(row['pixels'] for row in data['frames']), 90)

    def test_faint_edge_fragment_can_be_reassigned_or_discarded_not_inpainted(self):
        image = Image.new('RGB', (20, 10), 'white')
        draw = ImageDraw.Draw(image)
        draw.rectangle((2, 2, 6, 6), fill='navy')
        draw.point((11, 0), fill=(220, 222, 216))
        image.save(self.source)
        self.sheet('--key', 'FFFFFF')
        report = json.loads((self.out / 'report.json').read_text('utf-8'))
        speck = next(p for p in report['components'] if p['pixels'] == 1)
        self.assertTrue({'near-key', 'fragment', 'source-edge'} <= set(speck['flags']))
        for owner in (0, None):
            self.assignments([dict(component=speck['component'], frame=owner)])
            target = self.root / str(owner)
            result = self.sheet('--key', 'FFFFFF', '--fix', self.fix, out=target)
            frames, data, _ = load(target, None, None)
            self.assertEqual(result['empty'], [1])
            self.assertIsNone(frames[1].getbbox())
            self.assertEqual(data['frames'][0]['pixels'], 25 if owner is None else 26)
            if owner == 0:
                self.assertEqual(frames[0].getpixel((11, 0)), (220, 222, 216, 255))
            else:
                self.assertEqual(result['discardedPixels'], 1)

    def test_colored_key_hole_and_vertical_overhang(self):
        image = Image.new('RGB', (12, 22), 'magenta')
        draw = ImageDraw.Draw(image)
        draw.rectangle((2, 3, 8, 8), fill='black')
        draw.point((4, 4), fill='magenta')
        draw.line((5, 9, 5, 12), fill='orange')
        image.save(self.source)
        self.sheet('--key', 'FF00FF', '--key-point', 4, 4, '--y-edges', 0, 10, 22, cols=1, rows=2)
        frames, data, _ = load(self.out, None, None)
        self.assertEqual(data['frames'][0]['overhang'], [0, 0, 0, 3])
        self.assertEqual(frames[0].getpixel((4, 4))[3], 0)
        self.assertEqual(frames[0].getpixel((5, 12)), (255, 165, 0, 255))
        self.assertIsNone(frames[1].getbbox())

    def test_historical_placement_is_not_an_ownership_mask(self):
        image = Image.new('RGB', (32, 12), 'white')
        draw = ImageDraw.Draw(image)
        draw.rectangle((2, 3, 6, 8), fill='black')
        draw.line((7, 4, 17, 4), fill='navy')
        draw.rectangle((20, 3, 26, 9), fill='red')
        image.save(self.source)
        timing = self.root / 'frames.json'
        source_hash = hashlib.sha256(self.source.read_bytes()).hexdigest()
        clip = dict(loop=True, frames=[
            dict(index=1, ms=40, sourceCrop=[1, 2, 14, 8], paste=[3, 3]),
            dict(index=2, ms=125, sourceCrop=[19, 2, 10, 9], paste=[1, 1]),
        ], sha256=source_hash)
        timing.write_text(json.dumps(dict(cell=[19, 12], pivot=[10, 11], actions=dict(swing=clip))), 'utf-8')
        self.sheet('--key', 'FFFFFF', '--timing', timing, '--align')
        frames, data, _ = load(self.out, None, None)
        first, second = data['frames']
        self.assertTrue(data['loop'])
        self.assertEqual([(r['source_frame'], r['durationMs']) for r in (first, second)], [(0, 40), (1, 125)])
        self.assertEqual(first['points']['pivot'], [10, 11])
        self.assertEqual(data['anchors']['pivot'], [10, 11])
        self.assertEqual(first['referenceOutsidePixels'], 3)
        self.assertEqual(first['outsidePixels'], 2)
        self.assertEqual(frames[0].size, (20, 12))
        self.assertEqual(frames[0].getpixel((19, 5)), (0, 0, 128, 255))
        self.assertEqual(frames[0].getpixel((3, 3)), (255, 255, 255, 0))
        self.assertEqual(frames[1].getbbox(), (2, 2, 9, 9))
        image.putpixel((13, 4), (255, 0, 0))
        image.save(self.source)
        with self.assertRaisesRegex(ValueError, 'SHA-256'):
            self.sheet('--timing', timing, '--align', out=self.root / 'stale')


if __name__ == '__main__':
    unittest.main()
