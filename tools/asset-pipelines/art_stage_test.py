"""Boundary cases for the offline stage preflight. Run with unittest."""
import argparse
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from PIL import Image

import art_stage


class StageTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.src = self.root / 'scene'
        self.src.mkdir()
        self.image = Image.new('RGBA', (16, 12), '#193547')
        self.layer = dict(id='sky', origin=[-8, -6], image='sky.png')
        self.actor = dict(id='crab', at=[3, 2], box=[-2, -4, 4, 4], footprint=[-2, -1, 4, 2])
        self.view = dict(id='wide', size=[16, 12], scale=1)
        self.plan = dict(camera=dict(x=[0], y=[0], zoom=[1]), layers=[self.layer], views=[self.view],
                         actors=[self.actor], ground=[-6, 1, 12, 3])
        self.parser = argparse.ArgumentParser()
        art_stage.register(self.parser.add_subparsers())

    def review(self, name='review'):
        self.image.save(self.src / 'sky.png')
        source = self.src / 'stage.json'
        before = json.dumps(self.plan)
        source.write_text(before, encoding='utf-8')
        args = self.parser.parse_args(['stage', '--plan', str(source), '--out', str(self.root / name)])
        result = args.art_handler(args)
        self.assertEqual(source.read_text(encoding='utf-8'), before)
        return json.loads(Path(result['report']).read_text(encoding='utf-8'))

    def test_two_axis_parallax_extreme_and_exposed_pixels(self):
        self.layer['parallax'] = [.5, 2]
        self.plan['camera'] = dict(x=[0, 4], y=[-1, 0], zoom=[1, 2])
        self.plan['actors'] = []
        report = self.review()
        camera = report['worst']
        self.assertEqual((camera['x'], camera['y'], camera['zoom']), (4, -1, 1))
        self.assertEqual(report['padSourceLTRB']['sky'], [0, 2, 2, 0])
        worst = next(s for s in report['shots'] if s['camera'] == camera)
        self.assertEqual(worst['exposedPixels'], 16 * 12 - 14 * 10)
        with Image.open(self.root / 'review' / worst['check']) as check:
            self.assertEqual(check.getpixel((15, 0)), (250, 29, 164, 255))

    def test_hidden_hole_not_excused_by_hud_but_backing_can_fill_it(self):
        self.image.putpixel((1, 1), (255, 255, 255, 0))
        self.view['hud'] = [dict(id='hp', box=[0, 0, 4, 4])]
        self.assertEqual(self.review()['shots'][0]['exposedPixels'], 1)
        Image.new('RGBA', (16, 12), '#ffffff').save(self.src / 'base.png')
        self.plan['layers'].insert(0, dict(self.layer, id='base', image='base.png'))
        self.assertTrue(self.review('backed')['ok'])

    def test_repeat_wrap_seams_and_invisible_rgb(self):
        self.plan['actors'] = []
        self.layer.update(repeat='xy', origin=[1, 1])
        self.image.putpixel((15, 2), (255, 0, 0, 255))
        self.image.putpixel((3, 11), (255, 0, 0, 0))
        self.image.putpixel((3, 0), (0, 0, 255, 0))
        report = self.review()
        self.assertEqual(report['padSourceLTRB']['sky'], [0, 0, 0, 0])
        self.assertEqual([(s['axis'], s['mismatches']) for s in report['seams']], [('x', 1), ('y', 0)])
        with Image.open(self.root / 'review' / report['shots'][0]['preview']) as scene:
            self.assertEqual(scene.getpixel((8, 9)), (255, 0, 0, 255))
        self.image.putpixel((7, 0), (0, 0, 0, 0))
        self.assertEqual(self.review('vertical')['seams'][1]['worstAt'], 7)

    def test_compact_hud_overlap_and_all_view_safe_anchor(self):
        self.view['hud'] = [dict(id='action', box=[13, 4, 3, 4])]
        self.plan['views'].append(dict(id='compact', size=[12, 12], hud=[dict(id='action', box=[9, 4, 3, 4])]))
        report = self.review()
        wide, compact = report['shots']
        self.assertFalse(wide['issues'])  # touching edges are safe
        self.assertEqual(compact['actors'][0]['lostFraction'], .5)
        self.assertEqual(compact['issues'], [dict(code='hud-occlusion', actor='crab', hud=['action'])])
        self.assertEqual(report['worst']['view'], 'compact')
        self.assertEqual(report['layout']['suggestedAt']['crab'], [1, 2])
        self.actor['at'] = [1, 2]
        self.assertTrue(self.review('moved')['ok'])

    def test_clipping_and_overlapping_hud_regions_count_once(self):
        self.view.update(size=[8, 12], hud=[dict(id='a', box=[5, 4, 2, 2]), dict(id='b', box=[6, 4, 2, 2])])
        shot = self.review()['shots'][0]
        self.assertEqual({issue['code'] for issue in shot['issues']}, {'actor-clipped', 'hud-occlusion', 'hud-overlap'})
        self.assertEqual(shot['actors'][0]['clippedArea'], 4)
        self.assertEqual(shot['actors'][0]['lostFraction'], 10 / 16)

    def test_footprint_must_fit_entire_ground_outside_forbidden(self):
        self.plan['ground'] = [-6, 1, 10, 3]
        self.plan['forbidden'] = [[-6, 1, 10, 3]]
        layout = self.review()['layout']
        self.assertEqual({i['code'] for i in layout['issues']}, {'off-ground', 'forbidden'})
        self.assertIsNone(layout['suggestedAt']['crab'])
        self.plan['forbidden'] = [[-6, 1, 4, 3]]
        self.assertEqual(self.review('free')['layout']['suggestedAt']['crab'], [2, 2])

    def test_fractional_effective_scale_not_rounded_and_exact_zoom_passes(self):
        self.view.update(scale=2, size=[32, 24])
        self.plan['camera']['zoom'] = [1.25, 1.5]
        self.actor['at'] = [0, 2]
        report = self.review()
        self.assertFalse(report['ok'])
        fractional, exact = report['shots']
        self.assertEqual(fractional['issues'][0], dict(code='pixel-scale', role='world', id='wide', scale=[2.5, 2.5]))
        self.assertFalse(exact['issues'])

    def test_example_reopens_and_allows_single_layout_correction(self):
        out = self.root / 'example'
        args = self.parser.parse_args(['stage', '--example', '--out', str(out)])
        result = args.art_handler(args)
        report = json.loads(Path(result['report']).read_text(encoding='utf-8'))
        self.assertEqual(report['kind'], 'offline')
        self.assertTrue(result['reviewOnly'])
        self.assertEqual(report['worst']['view'], 'compact')
        with self.assertRaisesRegex(ValueError, 'new output'):
            args.art_handler(args)
        source = Path(result['plan'])
        plan = json.loads(source.read_text(encoding='utf-8'))
        boss = next(a for a in plan['actors'] if a['id'] == 'bell-crab')
        boss['at'] = report['layout']['suggestedAt'][boss['id']]
        revised = out / 'revised.json'
        revised.write_text(json.dumps(plan), encoding='utf-8')
        args = self.parser.parse_args(['stage', '--plan', str(revised), '--out', str(self.root / 'fixed')])
        self.assertTrue(args.art_handler(args)['ok'])


if __name__ == '__main__':
    unittest.main()
