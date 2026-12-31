"""Motion counterexamples with sparse projections, masks and variable frame timing."""
import argparse
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import numpy as np
from PIL import Image

import art_stability
from art_cut_io import _png, _write


class StabilityTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.parser = argparse.ArgumentParser()
        art_stability.register(self.parser.add_subparsers())
        self.a = Image.new('RGBA', (24, 20), '#15243a')

    def inspect(self, source, path, dest):
        args = self.parser.parse_args(['stability', str(source), '--plan', str(path), '--out', str(dest)])
        result = args.art_handler(args)
        return json.loads(Path(result['report']).read_text(encoding='utf-8'))

    def review(self, images, tracks):
        path = self.root / 'plan.json'
        _write(path, dict(tracks=tracks))
        source = self.root / 'sequence'
        source.mkdir()
        for i, image in enumerate(images):
            image.save(source / f'{i}.png')
        report = self.inspect(source, path, self.root / 'review')
        return [row['pairs'] for row in report['tracks']]

    def test_two_axis_pan_discards_new_edge_and_locates_residual_drift(self):
        base = Image.fromarray(np.random.default_rng(30).integers(0, 255, (26, 32, 3), dtype='uint8'))
        images = [base.crop((x, y, x+24, y+20)) for x, y in [(0, 3), (4, 2), (7, 1)]]
        pan, fixed, missing = self.review(images, [
            dict(name='world', mode='pan', offsets=[[0, 0], [-4, 1], [-6, 2]]),
            dict(name='raw', mode='fixed'),
            dict(name='absent', mode='pan', offsets=[[0, 0], [24, 0], None])])
        self.assertEqual((pan[0]['changed'], pan[0]['compared']), (0, 20*19))
        self.assertEqual(pan[1]['drift']['px'], [-1, 0])
        self.assertEqual(pan[1]['drift']['after'], 0)
        self.assertGreater(fixed[0]['changed'], 300)
        self.assertEqual([p['state'] for p in missing], ['unknown', 'unknown'])

    def test_projections_skip_occlusions_and_do_not_assume_matching_pixels(self):
        b = self.a.copy()
        self.a.putpixel((2, 1), (250, 215, 90, 255))
        b.putpixel((12, 6), (250, 215, 90, 255))
        b.putpixel((12, 7), (40, 84, 190, 255))
        samples = [[[2, 1], [3, 1], None, [1, 2]], [[12, 6], [12, 7], [7, 1], [70, 1]]]
        turn, no_turn, no_actor, actor = self.review([self.a, b], [
            dict(name='roof', mode='turn', samples=samples), dict(name='blind', mode='turn'),
            dict(name='blind actor', mode='object'),
            dict(name='actor', mode='object', box=[2, 1, 1, 1], offsets=[[0, 0], [10, 5]])])
        self.assertEqual((turn[0]['compared'], turn[0]['changed'], turn[0]['at']), (2, 1, [12, 7]))
        self.assertEqual(no_turn[0]['state'], 'unknown')
        self.assertEqual(no_actor[0]['state'], 'unknown')
        self.assertEqual(actor[0]['state'], 'quiet')
        overlay = _png(self.root / 'review' / turn[0]['overlay'])
        self.assertEqual(overlay.getbbox(), (12, 7, 13, 8))

    def test_hidden_rgb_and_alpha_fade_respect_masks_and_exclusions(self):
        b = self.a.copy()
        self.a.putpixel((4, 2), (128, 12, 30, 0))
        b.putpixel((4, 2), (206, 41, 121, 0))
        b.putpixel((5, 2), (21, 36, 58, 80))
        b.putpixel((6, 2), (240, 250, 255, 255))
        mask = Image.new('L', b.size, 255)
        mask.putpixel((6, 2), 0)
        mask.save(self.root / 'cloud.png')
        changes, intended = self.review([self.a, b, self.a], [
            dict(name='fade', mode='fixed', masks={'1': 'cloud.png'}),
            dict(name='pulse', mode='fixed', exclude={'1': 'lantern'})])
        for pair in changes:
            self.assertEqual((pair['changed'], pair['at'], pair['peak']), (1, [5, 2], 175))
        self.assertEqual([p['state'] for p in intended], ['excluded', 'excluded'])
        output = self.root / 'review'
        replay = self.inspect(output, output / 'plan.json', self.root / 'replay')
        self.assertEqual(replay['tracks'][0]['pairs'], changes)

    def test_apng_clock_and_flash(self):
        src = self.root / 'clip.apng'
        b = self.a.copy()
        b.putpixel((13, 6), (250, 250, 250, 255))
        self.a.save(src, save_all=True, append_images=[b, self.a], duration=[50, 200, 90], loop=0)
        path = self.root / 'track.json'
        _write(path, dict(tracks=[dict(name='changed', mode='fixed')]))
        report = self.inspect(src, path, self.root / 'review')
        self.assertEqual([f['durationMs'] for f in report['frames']], [50, 200, 90])
        self.assertEqual([(p['pair'], p['bounds']) for p in report['tracks'][0]['pairs']],
                         [([0, 1], [13, 6, 1, 1]), ([1, 2], [13, 6, 1, 1])])

    def test_wholly_hidden_or_missing_projections_are_unmeasured(self):
        empty = Image.new('RGBA', self.a.size)
        fixed, turn = self.review([empty, empty, self.a], [
            dict(name='blank', mode='fixed'),
            dict(name='occluded', mode='turn', samples=[[[1, 2]], [None], [[2, 3]]])])
        self.assertEqual([p['state'] for p in fixed + turn], ['unknown'] * 4)
