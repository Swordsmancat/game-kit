"""Check immutable plates, independent ramps, straight alpha and portable revisions."""
import argparse
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from PIL import Image

import art_layers
from art_cut_io import _png, _write


class LayerTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.parser = argparse.ArgumentParser()
        art_layers.register(self.parser.add_subparsers())
        self.plate = Image.new('RGBA', (4, 1), (19, 37, 61, 127))
        self.plate.putpixel((3, 0), (61, 63, 65, 0))
        self.plate.save(self.root / 'arch.png')
        Image.new('L', (4, 1), 100).save(self.root / 'value.png')
        Image.new('RGB', (4, 1), '#646464').save(self.root / 'cliff.png')
        mask = Image.new('L', (4, 1))
        mask.putdata([0, 128, 255, 255])
        mask.save(self.root / 'scope.png')
        rail = Image.new('RGBA', (4, 1))
        rail.putpixel((1, 0), (37, 85, 218, 255))
        rail.save(self.root / 'rail.png')
        self.plan = dict(layers=[dict(id='cliff', image='cliff.png'),
                                 dict(id='arch', image='arch.png', gray='value.png', mask='scope.png'),
                                 dict(id='rail', image='rail.png', protect=True)],
                         variants={'dawn': {'cliff': [[0, '#000000'], [200, '#0000f0']],
                                            'arch': [[0, '#010203'], [100, '#f14063'], [255, '#ffffff']]}})
        self.path = self.root / 'draft.json'

    def render(self, path, dest):
        args = self.parser.parse_args(['layers', '--plan', str(path), '--out', str(dest)])
        result = args.art_handler(args)
        return json.loads(Path(result['report']).read_text(encoding='utf-8'))['views']

    def test_straight_alpha_and_two_materials_at_same_gray(self):
        out = self.root / 'looks'
        _write(self.path, self.plan)
        base, gray, dawn = self.render(self.path, out)
        self.assertEqual(_png(out / base['layers'][1]['image']).tobytes(), self.plate.tobytes())
        self.assertEqual(_png(out / gray['layers'][1]['image']).getpixel((2, 0)), (100, 100, 100, 127))
        self.assertEqual(_png(out / dawn['layers'][0]['image']).getpixel((2, 0)), (0, 0, 120, 255))
        painted = _png(out / dawn['layers'][1]['image'])
        self.assertEqual([painted.getpixel((x, 0)) for x in range(4)],
                         [(19, 37, 61, 127), (130, 51, 80, 127), (241, 64, 99, 127), (61, 63, 65, 0)])
        self.assertEqual(_png(out / dawn['scene']).getpixel((1, 0)), (37, 85, 218, 255))
        self.assertEqual(_png(out / dawn['scene']).getpixel((2, 0)), (120, 32, 110, 255))
        self.assertEqual(dawn['layers'][1]['changed'], 2)
        (self.root / 'arch.png').unlink()
        replay = self.root / 'replay'
        again = self.render(out / 'plan.json', replay)
        for view in again:
            self.assertEqual((out / view['scene']).read_bytes(), (replay / view['scene']).read_bytes())

    def test_reject_protected_ramp_or_bad_gray_stops(self):
        ramps = self.plan['variants']['dawn']
        ramps['rail'] = ramps['arch']
        _write(self.path, self.plan)
        with self.assertRaisesRegex(ValueError, 'unprotected'):
            self.render(self.path, self.root / 'forbidden')
        del ramps['rail']
        ramps['cliff'][1][0] = 0
        _write(self.path, self.plan)
        with self.assertRaisesRegex(ValueError, 'increasing'):
            self.render(self.path, self.root / 'bad-stops')

    def test_empty_mask_cannot_silently_skip_an_editable_layer(self):
        Image.new('L', (4, 1)).save(self.root / 'scope.png')
        _write(self.path, self.plan)
        with self.assertRaisesRegex(ValueError, 'no visible pixels'):
            self.render(self.path, self.root / 'empty')
