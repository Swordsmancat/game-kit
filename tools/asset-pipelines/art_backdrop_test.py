"""Edge cases for cropping, scene reduction, and actor compositing."""
import argparse
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import numpy as np
from PIL import Image

import art_backdrop


class BackdropTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.src = self.root / 'port.png'
        self.actor = self.root / 'actor.png'
        self.parser = argparse.ArgumentParser()
        art_backdrop.register(self.parser.add_subparsers())
        Image.new('RGB', (48, 36), '#152541').save(self.src)

    def render(self, *flags, name='candidate'):
        args = self.parser.parse_args(['backdrop', str(self.src), '--size', '48x27', '--out', str(self.root / name), *flags])
        result = args.art_handler(args)
        json.dumps(result, allow_nan=False)
        return json.loads(Path(result['report']).read_text(encoding='utf-8'))

    def test_majority_preserves_dominant_ink_and_high_contrast_speck(self):
        image = Image.new('RGB', (10, 5), '#132551')
        image.paste('#fff8ad', (0, 0, 10, 1))
        image.paste('#fff8ad', (3, 1, 5, 3))
        image.paste('#fff8ad', (8, 3, 10, 4))
        image.save(self.src)
        self.render('--size', '4x2', '--sampling', 'majority', '--colors', '2')
        with Image.open(self.root / 'candidate/scene.png') as scene:
            expected = Image.new('RGB', (4, 2), '#132551')
            expected.putpixel((1, 0), (255, 248, 173))
            self.assertEqual(scene.tobytes(), expected.tobytes())

    def test_majority_cleans_only_unconnected_low_contrast_dots(self):
        image = Image.new('RGB', (5, 3), '#142448')
        image.putpixel((0, 0), (31, 43, 93))
        image.paste('#1f2b5d', (3, 1, 5, 2))
        image.save(self.src)
        self.render('--size', '5x3', '--sampling', 'majority')
        with Image.open(self.root / 'candidate/scene.png') as scene:
            image.putpixel((0, 0), (20, 36, 72))
            self.assertEqual(scene.tobytes(), image.tobytes())

    def test_majority_paints_at_output_size_after_downsampling(self):
        patch = Image.new('RGBA', (8, 6))
        patch.putpixel((7, 5), (250, 200, 100, 255))
        path = self.root / 'glint.png'
        patch.save(path)
        self.render('--size', '8x6', '--sampling', 'majority', '--patch', str(path))
        with Image.open(self.root / 'candidate/scene.png') as scene:
            self.assertEqual(scene.getpixel((7, 5)), (250, 200, 100))
            self.assertEqual(scene.getpixel((6, 5)), (21, 37, 65))

    def test_majority_rejects_empty_cells_and_ignored_grading(self):
        for flags in [('--size', '64x36'), ('--stage', '.5'), ('--palette-fit', 'area')]:
            with self.assertRaisesRegex(ValueError, 'majority'):
                self.render('--sampling', 'majority', *flags)

    def test_nearest_keeps_cropped_pixel_bands_without_inventing_ink(self):
        source = Image.new('RGB', (144, 90), '#203040')
        source.paste('#ffce72', (0, 9, 144, 12))
        source.paste('#ffce72', (69, 9, 72, 90))
        source.save(self.src)
        report = self.render('--sampling', 'nearest', '--focus', '0.5,1', '--light', '0,0,48,27', '--colors', '2')
        expected = Image.new('RGB', (48, 27), '#203040')
        expected.paste('#ffce72', (0, 0, 48, 1))
        expected.paste('#ffce72', (23, 0, 24, 27))
        for filename in ('original.png', 'scene.png'):
            with Image.open(self.root / 'candidate' / filename) as result:
                self.assertEqual(result.tobytes(), expected.tobytes())
        self.assertEqual(report['controls']['sampling'], 'nearest')

    def test_landmark_shifts_cover_window_by_minimum_and_keeps_light(self):
        source = Image.new('RGB', (48, 36), '#152541')
        source.paste('#ffe971', (37, 2, 40, 5))
        source.save(self.src)
        report = self.render('--focus', '.5,1', '--keep', '36,1,6,6', '--colors', '4')
        self.assertEqual(report['crop']['removedLTRB'], [0, 1, 0, 8])
        with Image.open(self.root / 'candidate' / 'scene.png') as image:
            self.assertEqual(image.mode, 'RGB')
            self.assertGreater(image.getpixel((38, 2))[1], 195)
            self.assertLessEqual(len(image.getcolors()), 4)
        self.assertFalse((self.root / 'candidate' / 'world.png').exists())
        self.assertIsNone(report['placement'])

    def test_incompatible_landmarks_report_cut_and_use_focus(self):
        source = Image.new('RGB', (48, 36), '#152541')
        source.paste('#fefeff', (1, 3, 6, 6))
        source.save(self.src)
        report = self.render('--size', '32x36', '--focus', '1,0', '--keep', '1,3,6,6', '--keep', '43,3,5,6')
        self.assertEqual(report['crop']['removedLTRB'], [16, 0, 0, 0])
        self.assertEqual(report['crop']['brightRemovedLTRB'], [15, 0, 0, 0])
        self.assertEqual([r['clipped'] for r in report['crop']['keep']], [True, False])
        self.assertIn('LANDMARK_CLIPPED', report['checks']['warnings'])

    def test_padding_does_not_move_feet_or_count_as_clipping(self):
        actor = Image.new('RGBA', (12, 15))
        actor.paste('#d4464f', (3, 4, 9, 11))
        actor.putpixel((5, 5), (10, 60, 150, 128))
        actor.save(self.actor)
        report = self.render('--actor', str(self.actor), '--foot', '3,27')
        self.assertEqual(report['placement']['pasteXY'], [-3, 16])
        self.assertEqual(report['placement']['clippedPixels'], 0)
        out = self.root / 'candidate'
        with Image.open(out / 'scene.png') as image, Image.open(out / 'world.png') as world:
            expected = image.convert('RGBA')
            expected.alpha_composite(actor, (-3, 16))
            self.assertEqual(world.tobytes(), expected.convert('RGB').tobytes())

    def test_partial_and_complete_actor_clipping(self):
        actor = Image.new('RGBA', (6, 4), '#fefefe')
        actor.putpixel((0, 0), (0, 0, 0, 0))
        actor.save(self.actor)
        report = self.render('--actor', str(self.actor), '--foot', '2,20')
        self.assertEqual(report['placement']['clippedPixels'], 3)
        self.assertIn('ACTOR_CLIPPED', report['checks']['warnings'])
        report = self.render('--actor', str(self.actor), '--foot', '2,50', name='outside')
        self.assertEqual(report['placement']['visiblePixels'], 0)
        self.assertIsNone(report['checks']['adjusted']['silhouette'])

    def test_busy_band_quiets_while_marked_light_survives(self):
        image = Image.new('RGB', (64, 40))
        for y in range(40):
            for x in range(64):
                image.putpixel((x, y), (15, 22, 31) if (x + y) % 2 else (46, 61, 89))
        image.putpixel((11, 19), (255, 235, 70))
        image.save(self.src)
        report = self.render('--size', '64x40', '--colors', '6', '--lights', '0', '--light', '11,19,1,1')
        before, after = (report['checks'][key] for key in ('original', 'adjusted'))
        self.assertLess(after['farDetail'], before['farDetail'] / 2)
        self.assertLess(after['stageDetail'], before['stageDetail'] / 2)
        with Image.open(self.root / 'candidate' / 'scene.png') as scene:
            self.assertGreater(scene.getpixel((11, 19))[1], 205)

    def test_separation_raises_dark_background_without_baking_actor(self):
        Image.new('RGBA', (6, 9), '#050808').save(self.actor)
        report = self.render('--actor', str(self.actor), '--foot', '21,21')
        before, after = (report['checks'][key]['silhouette'] for key in ('original', 'adjusted'))
        self.assertLess(after['weakFraction'], before['weakFraction'])
        with Image.open(self.root / 'candidate' / 'scene.png') as scene:
            self.assertTrue(np.all(np.asarray(scene)[15, 18:24] == scene.getpixel((2, 15))))

    def test_area_keeps_dim_planes_around_a_reserved_lantern(self):
        src = Image.new('RGB', (48, 27), '#201148')
        src.paste('#25154d', (24, 0, 48, 27))
        src.putpixel((10, 15), (255, 194, 85))
        src.save(self.src)
        self.render('--palette-fit', 'area', '--colors', '3', '--protect', 'ffc255',
                    '--stage', '0', '--far', '0', '--light', '0,0,48,27')
        with Image.open(self.root / 'candidate/scene.png') as scene:
            self.assertEqual(scene.tobytes(), src.tobytes())

    def test_reserve_small_sun_and_sky_even_when_both_are_in_one_histogram_bin(self):
        src = Image.new('RGB', (48, 27), '#f9f2e0')
        src.putpixel((12, 10), (255, 247, 231))
        src.save(self.src)
        self.render('--light', '12,10,1,1', '--colors', '2', '--protect', 'fff7e7',
                    '--protect', 'FFF7E7', '--protect', 'f9f2e0')
        with Image.open(self.root / 'candidate/scene.png') as scene:
            self.assertEqual(scene.getpixel((12, 10)), (255, 247, 231))
            self.assertEqual(scene.getpixel((11, 10)), (249, 242, 224))
        with self.assertRaisesRegex(ValueError, 'protect'):
            self.render('--colors', '2', '--protect', 'ff00cc', '--protect', '000011',
                        '--protect', '333333', name='overflow')

    def test_colored_source_stays_local_and_keeps_the_dark_frame_edge(self):
        report = self.render('--glow', '3,5,12,5,ff8400,0.55', '--relief', '.6', '--colors', '12')
        with Image.open(self.root / 'candidate/scene.png') as scene:
            core, near, edge = [scene.getpixel(xy) for xy in [(3, 5), (7, 5), (3, 11)]]
            self.assertGreater(core[0], near[0])
            self.assertGreater(near[0], edge[0] + 25)
            self.assertEqual(edge, scene.getpixel((47, 26)))
            self.assertEqual(core[2], edge[2])
            self.assertLessEqual(report['checks']['colorsUsed'], 12)
        for glow in ('3,5,0,4,ff8400,1', '48,2,5,5,ff8400,.4', '4,5,5,5,ff8400,nan'):
            with self.assertRaises(ValueError):
                self.render('--glow', glow, name='invalid')

    def test_painted_light_is_visible_in_the_scene_and_occluded_by_the_actor(self):
        Image.new('RGBA', (4, 6), '#110622').save(self.actor)
        patch = self.root / 'reflection.png'
        reflection = Image.new('RGBA', (48, 27))
        reflection.paste('#ffce8b', (9, 19, 19, 20))
        reflection.save(patch)
        report = self.render('--actor', str(self.actor), '--foot', '15,20', '--patch', str(patch))
        self.assertEqual(report['patch']['paintedPixels'], 10)
        with Image.open(self.root / 'candidate/scene.png') as bg, Image.open(self.root / 'candidate/world.png') as world:
            self.assertEqual(bg.getpixel((15, 19)), (255, 206, 139))
            self.assertEqual(world.getpixel((15, 19)), (17, 6, 34))
            self.assertEqual(world.getpixel((12, 19)), (255, 206, 139))
            self.assertEqual(report['checks']['colorsUsed'], len(bg.getcolors()))
        for pixel in ((240, 140, 20, 255), (240, 140, 20, 128)):
            reflection.putpixel((10, 19), pixel)
            reflection.save(patch)
            with self.assertRaises(ValueError):
                self.render('--patch', str(patch), '--colors', '2', name='rejected')
            self.assertFalse((self.root / 'rejected').exists())

    def test_invalid_inputs_never_publish_a_directory(self):
        Image.new('RGBA', (2, 2)).save(self.actor)
        for options in [('--actor', str(self.actor)), ('--foot', '1,2'), ('--actor', str(self.actor), '--foot', '1,2'),
                        ('--size', '0x4'), ('--colors', '1'), ('--focus', 'nan,1'), ('--stage', '-1'),
                        ('--keep', '1,2,48,2'), ('--light', '0,0,3,28')]:
            with self.subTest(options), self.assertRaises(ValueError):
                self.render(*options)
        Image.new('RGBA', (2, 2), (20, 50, 100, 254)).save(self.src)
        with self.assertRaisesRegex(ValueError, 'opaque'):
            self.render()
        self.assertFalse((self.root / 'candidate').exists())

    def test_single_pixel_output_and_no_overwrite(self):
        self.render('--size', '1x1')
        out = self.root / 'candidate' / 'scene.png'
        with Image.open(out) as scene:
            self.assertEqual(scene.getpixel((0, 0)), (21, 37, 65))
        with self.assertRaisesRegex(ValueError, 'new output'):
            self.render()
        with Image.open(out) as scene:
            self.assertEqual(scene.size, (1, 1))
