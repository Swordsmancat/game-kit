"""Consumer checks for the planted idle, including tight, one-pixel attachments."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

import art_cut
import art_idle
import art_set
from art_cut_io import load


class IdleTest(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.parser = argparse.ArgumentParser()
        commands = self.parser.add_subparsers()
        for module in (art_idle, art_cut, art_set):
            module.register(commands)
        # A tight top ear, diagonal one-dot thread, asymmetric feet and a hammer flush right.
        self.path = self.root / 'sprite.png'
        image = Image.new('RGBA', (36, 42))
        pen = ImageDraw.Draw(image)
        pen.rectangle((12, 7, 23, 32), fill='teal')
        pen.rectangle((13, 0, 15, 9), fill='ivory')
        pen.rectangle((17, 9, 20, 10), fill='salmon')
        pen.rectangle((12, 33, 14, 38), fill='gold')
        pen.rectangle((20, 33, 22, 37), fill='gold')
        pen.line((11, 14, 2, 5), fill='red')
        pen.rectangle((23, 23, 30, 24), fill='peru')
        pen.rectangle((30, 20, 35, 26), fill='navy')
        pen.rectangle((31, 22, 34, 24), fill='cyan')
        image.save(self.path)
        self.image = image
        self.plan = dict(fps=7, direction='right', lockY=33, lift=2, parts=[
            dict(name='ear', box=[11, 0, 6, 10], root=[14, 8], tip=[14, 0], swing=[1.4, 0], delay=1),
            dict(name='scarf', box=[1, 4, 11, 12], root=[11, 14], tip=[2, 5], swing=[0, 2], delay=2),
            dict(name='grip', box=[23, 20, 13, 7], root=[24, 23], weight=0.5, delay=1)])
        self.file = self.root / 'parts.json'
        self.out = self.root / 'candidate'

    def command(self, *tokens):
        args = self.parser.parse_args(list(map(str, tokens)))
        return args.art_handler(args)

    def idle(self):
        self.file.write_text(json.dumps(self.plan), encoding='utf8')
        return self.command('idle', self.path, '--plan', self.file, '--frames', 8, '--out', self.out)

    def test_delayed_ends_keep_their_roots_and_rigid_weight_while_feet_stay_planted(self):
        result = self.idle()
        json.dumps(result, allow_nan=False)
        images, atlas, _ = load(self.out, None, None)
        preview, timed, _ = load(self.out / 'result.apng', None, None)
        self.assertEqual(atlas['reference']['sha256'], sha256(self.path.read_bytes()).hexdigest())
        self.assertEqual(len({im.tobytes() for im in images}), 8)
        self.assertEqual(sum(r['durationMs'] for r in timed['frames']), round(8000 / 7))
        palette = {color for _, color in self.image.getcolors()}
        with Image.open(self.out / 'idle.png') as strip:
            self.assertEqual(strip.size, (36 * 8, 42))
            for i, (frame, playback, row) in enumerate(zip(images, preview, atlas['frames'], strict=True)):
                self.assertEqual(frame.tobytes(), strip.crop((i*36, 0, i*36+36, 42)).tobytes())
                self.assertEqual(frame.tobytes(), playback.tobytes())
                self.assertEqual(frame.crop((0, 33, 36, 42)).tobytes(), self.image.crop((0, 33, 36, 42)).tobytes())
                self.assertTrue(all(color in palette for _, color in frame.getcolors()))
                mask = np.asarray(frame)[:, :, 3] > 0
                self.assertEqual(nd.label(mask, np.ones((3, 3)))[1], 1)
                self.assertTrue(np.array_equal(nd.binary_fill_holes(mask), mask))
                for pt in row['points'].values():
                    self.assertGreater(frame.getpixel(tuple(pt))[3], 0)
                dy = row['points']['grip'][1] - 23
                self.assertEqual(frame.crop((30, 20+dy, 36, 27+dy)).tobytes(), self.image.crop((30, 20, 36, 27)).tobytes())
        pts = [r['points'] for r in atlas['frames']]
        self.assertEqual(np.ptp([p['grip'][1] for p in pts]), 1)
        self.assertEqual(np.ptp([p['ear'][1] for p in pts]), 2)
        ear = [p['ear.tip'][0]-p['ear'][0] for p in pts]
        scarf = [p['scarf.tip'][1]-p['scarf'][1] for p in pts]
        self.assertGreater(ear[2], ear[0])
        self.assertGreater(scarf[4], scarf[2])
        motion = json.loads((self.out / 'motion.json').read_text())
        self.assertEqual(motion['frames'][4]['points']['grip'], pts[4]['grip'])

    def test_cut_and_set_preserve_reordered_anchors_and_clock(self):
        self.idle()
        cut, pack = self.root / 'trim', self.root / 'package'
        self.command('cut', self.out, '--select', '7,0,1', '--hold', '1@221', '--out', cut)
        self.command('set', self.root / 'actor.json', '--master', self.path, '--pick', cut, '--out', pack)
        move, = json.loads((pack / 'moves.json').read_text())['moves']
        self.assertEqual((move['action'], move['direction'], move['loop']), ('idle', 'right', True))
        self.assertEqual([r['source_frame'] for r in move['frames']], [7, 0, 1])
        self.assertEqual(move['frames'][1]['durationMs'], 221)
        original = json.loads((self.out / 'atlas.json').read_text())
        self.assertEqual(move['frames'][0]['points'], original['frames'][7]['points'])

    def test_default_locks_visible_feet_above_padding_and_refuses_overwrite(self):
        self.command('idle', self.path, '--out', self.out)
        images, _, _ = load(self.out, None, None)
        self.assertGreater(len({i.getbbox()[1] for i in images}), 1)
        for im in images:
            self.assertEqual(im.crop((0, 35, 36, 42)).tobytes(), self.image.crop((0, 35, 36, 42)).tobytes())
        with self.assertRaisesRegex(ValueError, 'new output'):
            self.idle()

    def test_disagreeing_gear_cannot_tear_the_handle(self):
        self.plan['parts'].append(dict(name='head', box=[30, 20, 6, 7], root=[31, 22], weight=1))
        with self.assertRaisesRegex(ValueError, 'Overlapping gear'):
            self.idle()
        self.assertFalse(self.out.exists())

    def test_hanging_gear_moves_as_one_piece_and_brings_its_highlight(self):
        track = [[0, 0], [-1, 0], [-2, -1], [-2, 0], [-1, 0], [0, 0], [0, 1], [0, 0]]
        self.plan['parts'][-1].update(box=[30, 20, 6, 7], root=[30, 23], weight=1, travel=track)
        self.plan['accents'] = [{'box': [31, 22, 1, 2], 'frames': [2], 'from': '00ffff', 'to': 'ffd700'}]
        self.idle()
        frames, atlas, _ = load(self.out, None, None)
        for i, (frame, (dx, dy)) in enumerate(zip(frames, track, strict=True)):
            expected = self.image.crop((30, 20, 36, 27))
            if i == 2:
                expected.paste('gold', (1, 2, 2, 4))
            self.assertEqual(frame.crop((30+dx, 20+dy, 36+dx, 27+dy)).tobytes(), expected.tobytes())
            self.assertEqual(atlas['frames'][i]['points']['grip'], [30+dx, 23+dy])
            self.assertEqual(nd.label(np.asarray(frame)[:, :, 3] > 0, np.ones((3, 3)))[1], 1)

    def test_bad_gear_track_or_clipping_does_not_publish(self):
        for track in ([[0, 0]], [[0.5, 0]]*8, [[1, 0]]*8, [[0, 8]]*8):
            self.plan['parts'][-1]['travel'] = track
            with self.assertRaises(ValueError):
                self.idle()
            self.assertFalse(self.out.exists())

    def test_single_flick_wraps_at_seam_and_color_follows_moving_gear(self):
        self.plan['parts'][0].update(curve=[0, 0, 0, 0, 0, 0, 1, 0], phase=1)
        self.plan['accents'] = [{'box': [31, 22, 2, 2], 'frames': [1, 3], 'from': '00ffff', 'to': 'ffd700'}]
        self.idle()
        frames, source, _ = load(self.out, None, None)
        for i, frame in enumerate(frames):
            pts = source['frames'][i]['points']
            self.assertEqual(pts['ear.tip'][0], 15 if i == 0 else 14)
            y = 22 + pts['grip'][1] - 23
            self.assertEqual(frame.getpixel((31, y))[:3], (255, 215, 0) if i in (1, 3) else (0, 255, 255))
            self.assertEqual(frame.getpixel((33, y))[:3], (0, 255, 255))

    def test_reject_bad_ink_foot_repaint_and_partial_curve(self):
        entry = {'box': [31, 22, 2, 2], 'frames': [1], 'from': '00ffff', 'to': 'ffd700'}
        for values in ([entry, entry], [entry | {'frames':[8]}], [entry | {'to':'010203'}],
                       [entry | {'box':[13,33,2,2]}], [entry | {'from':'ffeecc'}]):
            self.plan['accents'] = values
            with self.assertRaises(ValueError):
                self.idle()
        self.plan['accents'] = []
        self.plan['parts'][0]['curve'] = [0, 1]
        with self.assertRaisesRegex(ValueError, 'curve'):
            self.idle()
        self.assertFalse(self.out.exists())

    def test_reject_bad_rigs_and_clipping_without_publishing(self):
        for part in (dict(delay=-1), dict(weight=0.1), dict(tip=[0, 0]), dict(swing=[0, 6]),
                     dict(box=[11, 0, 6, 35]), dict(swing=[float('nan'), 1])):
            with self.subTest(part=part):
                ear = self.plan['parts'][0]
                self.plan['parts'][0] = ear | part
                with self.assertRaises(ValueError):
                    self.idle()
                self.assertFalse(self.out.exists())
                self.plan['parts'][0] = ear
        for color in ('white', (0, 0, 0, 0)):
            Image.new('RGBA', self.image.size, color).save(self.path)
            with self.assertRaisesRegex(ValueError, 'transparent'):
                self.idle()
            self.assertFalse(self.out.exists())
