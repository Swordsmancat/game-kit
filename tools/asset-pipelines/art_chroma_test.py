"""Deterministic offline color, selection and source-layer cases."""
import argparse
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import numpy as np
from PIL import Image

import art_chroma
from color_oklab import rgb_to_oklab


_BASE = (154, 116, 108)
_CAST = (126, 129, 95)


class TestChroma(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.source = self.root / 'frames'
        self.source.mkdir()
        self.config = self.root / 'marks' / 'parts.json'
        self.config.parent.mkdir()
        self.parser = argparse.ArgumentParser()
        art_chroma.register(self.parser.add_subparsers())

    def review(self, plan, *options, name='result', source=None):
        self.config.write_text(json.dumps(plan), encoding='utf-8')
        out = self.root / name
        args = self.parser.parse_args(['chroma', str(source or self.source), '--parts', str(self.config),
                                       '--out', str(out), *options])
        summary = args.art_handler(args)
        return json.loads(Path(summary['report']).read_text(encoding='utf-8'))

    def sequence(self, colors):
        frames = []
        for i, color in enumerate(colors):
            a = np.full((12, 14, 4), [13, 25, 47, 0], dtype='uint8')
            a[2:6, 2:8] = (*color, 255)
            a[2, 2, 3] = 87
            a[3, 3] = (50, 114, 212, 0)
            a[7:10, 4:10] = (*color, 255)
            Image.fromarray(a).save(self.source / f'{i}.png')
            frames.append(a)
        return frames

    def read_frame(self, index, name='result', field='rgba'):
        out = self.root / name
        atlas = json.loads((out / 'atlas.json').read_text(encoding='utf-8'))
        with Image.open(out / atlas['frames'][index][field]) as im:
            return np.asarray(im)

    def test_diagnose_then_fix_only_stationary_mask_preserving_alpha_and_lightness(self):
        originals = self.sequence([_BASE, _CAST, _BASE])
        mask = Image.new('L', (6, 4))
        mask.paste(255, (0, 0, 4, 4))
        mask.resize((48, 32), Image.Resampling.NEAREST).save(self.config.parent / 'glove.png')
        plan = {'parts': {'glove': {'frames': {str(i): {'box': [2, 2, 6, 4], 'mask': 'glove.png'}
                                                for i in range(3)}}}}
        audit = self.review(plan, name='audit')['parts']['glove']
        self.assertFalse((self.root / 'audit/atlas.json').exists())
        self.assertEqual([j['index'] for j in audit['before']['jumps']], [1, 2])
        self.assertEqual(audit['before'], audit['after'])
        fixed = self.review(plan, '--apply')['parts']['glove']
        self.assertLess(fixed['after']['dispersion'], fixed['before']['dispersion'] * .1)
        self.assertFalse(fixed['after']['jumps'])
        self.assertEqual(fixed['frames'][1]['changed'], 15)
        result = self.read_frame(1)
        chosen = np.zeros(result.shape[:2], dtype=bool)
        chosen[2:6, 2:6] = True
        chosen[3, 3] = False
        np.testing.assert_array_equal(result[:, :, 3], originals[1][:, :, 3])
        np.testing.assert_array_equal(result[~chosen], originals[1][~chosen])
        self.assertLess(abs(rgb_to_oklab(tuple(result[2, 2, :3]))[0] - rgb_to_oklab(_CAST)[0]), .003)
        for i in (0, 2):
            np.testing.assert_array_equal(self.read_frame(i), originals[i])
        np.testing.assert_array_equal(self.read_frame(1, field='baseRgba'), originals[1])

    def test_exclusions_and_absent_regions_do_not_bridge_or_repaint(self):
        frames = self.sequence([_BASE, _CAST, _BASE, _CAST, _BASE, _CAST, _BASE])
        plan = {'exclude': {'1': 'sword flash'}, 'parts': {'coat': {
            'box': [2, 2, 6, 4], 'frames': {'3': None, '4': {'box': [0, 0, 1, 1]}},
            'exclude': {'5': 'costume change'}}}}
        part = self.review(plan, '--apply')['parts']['coat']
        self.assertIsNone(part['before']['maxJump'])
        self.assertEqual([row['index'] for row in part['frames'] if row['status'] == 'missing'], [3, 4])
        self.assertEqual(part['frames'][5]['reason'], 'costume change')
        for i, pixels in enumerate(frames):
            np.testing.assert_array_equal(self.read_frame(i), pixels)

    def test_white_glint_and_moving_box_are_protected_without_explicit_exclusions(self):
        frames = self.sequence([_BASE, _CAST, _BASE])
        frames[1][4, 5] = (255, 255, 255, 255)
        Image.fromarray(frames[1]).save(self.source / '1.png')
        plan = {'parts': {'glove': {'box': [2, 2, 6, 4]},
                          'boot': {'box': [4, 7, 3, 3], 'frames': {'1': {'box': [7, 7, 3, 3]}}}}}
        parts = self.review(plan, '--apply')['parts']
        self.assertEqual(parts['boot']['frames'][1]['status'], 'motion')
        self.assertGreater(parts['glove']['frames'][1]['changed'], 0)
        result = self.read_frame(1)
        np.testing.assert_array_equal(result[4, 5], frames[1][4, 5])
        np.testing.assert_array_equal(result[7:], frames[1][7:])

    def test_reference_and_actor_palette_keep_apng_timing_and_earliest_atlas_base(self):
        apng = self.root / 'timed.apng'
        images = [Image.new('RGBA', (10, 10), (*c, 255)) for c in (_BASE, _CAST, _BASE)]
        images[0].save(apng, save_all=True, append_images=images[1:], duration=[37, 81, 102], loop=0)
        images[0].save(self.config.parent / 'master.png')
        bible = self.root / 'visual-bible.json'
        bible.write_text(json.dumps({'palette_tokens': {'ink': {'role': 'actor', 'hex': ['#9a746c']},
                                                        'wall': {'role': 'bg', 'hex': ['#7e815f']}}}), encoding='utf-8')
        plan = {'master': 'master.png', 'parts': {'scarf': {'box': [0, 0, 6, 6], 'reference': {'box': [1, 1, 3, 3]}}}}
        part = self.review(plan, '--palette', str(bible), '--apply', source=apng)['parts']['scarf']
        self.assertEqual(part['frames'][1]['outsidePaletteAfter'], 0)
        self.assertEqual(part['after']['meanReferenceError'], 0)
        np.testing.assert_array_equal(self.read_frame(1)[0, 0], (*_BASE, 255))
        np.testing.assert_array_equal(self.read_frame(1)[7, 7], (*_CAST, 255))
        images[1].save(self.root / 'new.png')
        self.review(plan, '--apply', '--palette', str(self.root / 'new.png'), source=self.root / 'result', name='again')
        np.testing.assert_array_equal(self.read_frame(1, 'again', 'baseRgba'), np.asarray(images[1]))
        with Image.open(self.root / 'again/result.apng') as im:
            for i, ms in enumerate((37, 81, 102)):
                im.seek(i)
                self.assertEqual(im.info['duration'], ms)

    def test_saturated_master_stays_in_gamut_at_original_lightness(self):
        self.sequence([_BASE, _BASE, _BASE])
        Image.new('RGB', (1, 1), (0, 0, 255)).save(self.config.parent / 'blue.png')
        plan = {'master': 'blue.png', 'parts': {'coat': {'box': [2, 2, 6, 4], 'reference': {'box': [0, 0, 1, 1]}}}}
        part = self.review(plan, '--apply')['parts']['coat']
        self.assertLess(part['after']['meanReferenceError'], part['before']['meanReferenceError'])
        result = self.read_frame(1)
        self.assertLess(abs(rgb_to_oklab(tuple(result[2, 2, :3]))[0] - rgb_to_oklab(_BASE)[0]), .003)
        self.assertEqual(result[2, 2, 3], 87)

    def test_ambiguous_masks_bounds_and_invalid_exclusions_fail_before_export(self):
        self.sequence([_BASE, _CAST, _BASE])
        Image.new('L', (3, 4), 255).save(self.config.parent / 'bad.png')
        box = {'box': [2, 2, 6, 4]}
        for parts in ({'a': box, 'b': box}, {'a': box, 'b': dict(box, exclude={'0': 'flash'})},
                      {'a': {'box': [12, 4, 5, 2]}}, {'a': {'mask': 'bad.png'}},
                      {'a': dict(box, exclude={'3': 'flash'})}):
            with self.subTest(parts=parts), self.assertRaises(ValueError):
                self.review({'parts': parts}, '--apply')
            self.assertFalse((self.root / 'result').exists())


if __name__ == '__main__':
    unittest.main()
