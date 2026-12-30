import argparse
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from PIL import Image, ImageDraw

import art_backdrop
import art_dailies
import art_direction
import art_idle
import art_master
import art_pose
import art_set


class ProductionTest(unittest.TestCase):
    def setUp(self):
        work = TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root = Path(work.name)
        self.parser = argparse.ArgumentParser()
        commands = self.parser.add_subparsers()
        for module in (art_direction, art_idle, art_backdrop, art_dailies, art_master, art_pose, art_set):
            module.register(commands)

    def make(self, target, *command):
        args = self.parser.parse_args([*map(str, command), '--out', str(self.root / target)])
        return args.art_handler(args)

    def test_center_crop_and_left_facing_placement(self):
        base = ['direction', '--look', 'frost', '--light', 'gold', '--scene', 'cave', '--facing', 'left']
        result = self.make('brief', *base)
        self.assertEqual(result['centerCrop'], [0, 80, 1536, 944])
        self.assertEqual(result['foot'], [512, 288])
        self.assertEqual(self.make('wide', *base, '--source-size', '1600x720')['centerCrop'], [160, 0, 1440, 720])
        with self.assertRaises(ValueError):
            self.make('clipped', *base, '--foot', '10,40')
        with self.assertRaises(ValueError):
            self.make('action', *base, '--action', 'swing')
        self.assertFalse((self.root/'clipped').exists())

    def test_changed_master_cannot_mix_old_grip_or_idle_with_new_outfit(self):
        path = self.root / 'input.png'
        sprite = Image.new('RGBA', (40, 64))
        sprite.paste('#127577', (8, 4, 32, 59))
        sprite.paste('#ffc211', (15, 21, 30, 24))
        sprite.save(path)
        self.make('native', 'master', path, '--height', 55, '--canvas', '40x64')
        self.make('idle', 'idle', self.root/'native/sprite.png')
        plan = dict(action='strike', size=[40, 64], reference='native/master.json', keys=[
            dict(durationMs=90, rgba='input.png', points=dict(grip=[16, 22], tip=[29, 22])),
            dict(durationMs=70, rgba='input.png', points=dict(grip=[16, 23], tip=[29, 25]), event='contact')])
        (self.root/'strike.json').write_text(json.dumps(plan))
        self.make('pose', 'pose', '--plan', self.root/'strike.json')
        self.make('clean', 'pose', '--plan', self.root/'pose/plan.json')
        catalog = ['set', self.root/'actor.json', '--master']
        self.make('export', *catalog, self.root/'native/master.json', '--pick', self.root/'idle', '--pick', self.root/'clean')
        moves = json.loads((self.root/'export/moves.json').read_text())['moves']
        self.assertEqual({m['action'] for m in moves}, {'idle', 'strike'})
        self.assertEqual(next(m for m in moves if m['action'] == 'strike')['events'][0]['timeMs'], 90)
        sprite.paste('#b22b12', (8, 15, 31, 20))
        sprite.save(path)
        for name in ('clean', 'idle'):
            with self.assertRaisesRegex(ValueError, 'different master'):
                self.make('mixed', *catalog, path, '--pick', self.root/name)
        sprite.save(self.root/'native/sprite.png')
        with self.assertRaisesRegex(ValueError, 'Stale master'):
            self.make('stale', 'pose', '--plan', self.root/'strike.json')

    def test_motion_registration_and_repair_provenance(self):
        hero, scene = self.root/'sprite.png', self.root/'sky.png'
        sprite = Image.new('RGBA', (40, 64))
        draw = ImageDraw.Draw(sprite)
        draw.rectangle((8, 6, 31, 28), fill='#edf1f5')
        draw.rectangle((12, 27, 27, 56), fill='#157074')
        draw.rectangle((20, 16, 23, 18), fill='#232444')
        sprite.save(hero)
        plate = Image.new('RGB', (320, 180), '#843443')
        ImageDraw.Draw(plate).rectangle((0, 154, 319, 179), fill='#302336')
        plate.save(scene)
        self.make('idle', 'idle', hero, '--frames', 8)
        base = ['backdrop', scene, '--size', '160x90', '--actor', hero]
        self.make('a', *base, '--foot', '40,77')
        self.make('b', *base, '--foot', '48,77')
        check = ['dailies', hero, '--idle', self.root/'idle', '--backdrop']
        self.make('first', *check, self.root/'a')
        report = json.loads((self.root/'first/dailies.json').read_text('utf8'))
        left, top, _, _ = report['crop']
        with Image.open(self.root/'first/motion.apng') as motion:
            self.assertEqual(motion.n_frames, 8)
            for i in range(8):
                motion.seek(i)
                self.assertEqual(motion.getpixel((40-left, 76-top)), (21, 112, 116, 255))
                self.assertEqual(motion.info['duration'], 125)
        prev = ['--previous', self.root/'first', '--note', 'move away from post']
        updated = self.make('second', *check, self.root/'b', *prev)
        self.assertFalse(updated['change']['sameFoot'])
        self.assertIsNotNone(updated['change']['worldChangeBox'])
        with self.assertRaisesRegex(ValueError, 'No change'):
            self.make('same', *check, self.root/'a', *prev)
        sprite.save(self.root/'first/world.png')
        with self.assertRaises(ValueError):
            self.make('bad', *check, self.root/'b', *prev)
        self.assertFalse((self.root/'bad').exists())
        sprite.putpixel((21, 17), (200, 40, 50, 255))
        sprite.save(hero)
        with self.assertRaisesRegex(ValueError, 'backdrop'):
            self.make('stale', *check, self.root/'a')
        self.make('c', *base, '--foot', '40,77')
        with self.assertRaisesRegex(ValueError, 'idle'):
            self.make('stale', *check, self.root/'c')
