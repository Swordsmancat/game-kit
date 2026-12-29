"""Pilot selection, batch preflight, native registration and isolated review errors."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from PIL import Image

import art_finish
import art_plan
from art_jobs import new_run, preview


class SpritePlanTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.original = self.root / 'source'
        self.edits = self.root / 'edits'
        self.plan = self.root / 'work/plan.json'
        self.parser = argparse.ArgumentParser()
        cmds = self.parser.add_subparsers()
        art_plan.register(cmds)
        art_finish.register(cmds)
        self.names = ['a/idle.png', '水/idle.png']
        for index, name in enumerate(self.names):
            sprite = Image.new('RGBA', (10, 12))
            sprite.paste('navy', (1 + index, 1, 9, 11))
            if index:
                sprite.putpixel((5, 1), (255, 255, 255, 255))
            for base in (self.original, self.edits):
                (base / name).parent.mkdir(parents=True)
                sprite.save(base / name)
        self.settings = dict(model='krea2-turbo', type='icon', width=64, height=64, prompt='common')

    def command(self, *tokens):
        args = self.parser.parse_args(list(map(str, tokens)))
        return args.art_handler(args)

    def make_plan(self, *tokens):
        result = self.command('plan', self.original, '--out', self.plan, *tokens)
        self.assertEqual(result['pilot'], self.names[1])
        return json.loads(self.plan.read_text(encoding='utf8'))

    def finish(self, *tokens, folder='review'):
        result = self.command('finish', self.plan, '--candidates', self.edits, '--out', self.root / folder, *tokens)
        return json.loads(Path(result['report']).read_text(encoding='utf8'))

    def test_native_and_nonpixel_paths_do_not_force_inference_or_writes(self):
        self.assertEqual(self.command('plan', self.original)['lightDetail'], [self.names[1]])
        self.assertEqual(set(self.root.iterdir()), {self.original, self.edits})
        bible = self.root / 'art.json'
        bible.write_text('{"style_anchor":{"sprite_mode":"smooth"}}')
        result = self.command('plan', self.original, '--bible', bible, '--out', self.plan)
        self.assertEqual(result['spriteMode'], 'smooth')
        self.assertFalse(self.plan.exists())
        layers = [Image.new('RGB', (4, 4), color) for color in ['blue', 'green']]
        layers[0].save(self.original / 'loop.png', save_all=True, append_images=layers[1:])
        result = self.command('plan', self.original, '--out', self.plan)
        self.assertEqual([e['name'] for e in result['failed']], ['loop.png'])
        self.assertFalse(self.plan.exists())

    def test_pilot_specific_prompt_and_rest_fail_closed_on_old_source(self):
        plan = self.make_plan('--sequence', 'enter', *self.names, '--loop', 'enter')
        self.assertEqual(plan['sequences'], [dict(name='enter', frames=self.names, loop=True)])
        plan['items'][1]['prompt'] = 'keep pale tip'
        self.plan.write_text(json.dumps(plan), encoding='utf8')
        def inspect(**opts):
            directory, record = new_run(self.plan, True, self.settings, self.root / 'job', **opts)
            result = preview(record)
            self.assertFalse(directory.exists())
            return result
        pilot, = inspect(pilot=True, pixel_scale=5)['images']
        self.assertEqual((pilot['name'], pilot['prompt'], pilot['pixelScale']), (self.names[1], 'common keep pale tip', 5))
        self.assertEqual([row['name'] for row in inspect(rest=True)['images']], self.names[:1])
        self.assertIn('crop', inspect(pilot=True, pixel_scale=6)['failed'][0]['error'])
        Image.new('RGB', (10, 12), 'green').save(self.original / self.names[1])
        self.assertIn('changed', inspect(pilot=True)['failed'][0]['error'])
        result = self.finish()
        self.assertEqual(result['failed'][0]['name'], self.names[1])
        self.assertEqual(result['items'][0]['name'], self.names[0])

    def test_mixed_paths_shared_palette_and_manual_grid_keep_alpha_and_report_footprint(self):
        self.make_plan()
        palette = self.root / 'palette.png'
        Image.new('RGB', (1, 1), 'orange').save(palette)
        for name in self.names:
            with Image.open(self.edits / name) as im:
                im.putpixel((5, 11), (9, 10, 11, 120))
                up = im.resize((30, 24), Image.Resampling.NEAREST)
            up.save(self.edits / name)
        report = self.finish('--palette', palette, '--pitch', '3', '2')
        self.assertEqual(report['failed'], [])
        self.assertEqual(report['declared'], 2)
        self.assertEqual(report['kind'], 'offline')
        self.assertEqual([i['name'] for i in report['items']], self.names)
        for item in report['items']:
            target = self.root / 'review/sprites' / item['name']
            self.assertEqual(item['sha256'], sha256(target.read_bytes()).hexdigest())
            self.assertIn('check-hit-mask', item['warnings'])
            self.assertEqual(item['before'][3], 11)
            self.assertEqual(item['after'][3], 12)
            with Image.open(target) as im:
                self.assertEqual(im.getpixel((5, 11)), (255, 165, 0, 120))
                self.assertEqual(im.size, (10, 12))
        self.assertTrue((self.root / 'review/compare.png').is_file())
        self.assertNotEqual(report['items'][0]['sha256'], report['items'][1]['sha256'])
        with self.assertRaises(ValueError):
            self.finish()

    def test_partial_output_cannot_hide_an_unresolved_or_missing_target(self):
        self.make_plan()
        (self.edits / self.names[1]).unlink()
        report = self.finish()
        self.assertEqual([row['name'] for row in report['failed']], [self.names[1]])
        self.assertEqual([row['name'] for row in report['items']], [self.names[0]])
        Image.new('RGB', (100, 120), 'blue').save(self.edits / self.names[1])
        first = self.finish('--pilot', folder='pilot')
        self.assertIn('unresolved', first['failed'][0]['error'])
        self.assertFalse((self.root / 'pilot/sprites').exists())
        fixed = self.finish('--pilot', '--pitch', '10', '10', folder='fixed')
        self.assertEqual(fixed['scope'], 'pilot')
        self.assertEqual([row['name'] for row in fixed['items']], [self.names[1]])

    def test_refuses_unsafe_and_ambiguous_names_before_writes(self):
        plan = self.make_plan()
        del plan['pilot']
        for name in ('../escape.png', 'X:/path.png', 'a/../y.png', 'a//y.png', 'A/IDLE.PNG'):
            with self.subTest(name=name):
                plan['items'][1]['name'] = name
                self.plan.write_text(json.dumps(plan), encoding='utf8')
                with self.assertRaises(ValueError):
                    self.finish()
                self.assertFalse((self.root / 'review').exists())


if __name__ == '__main__':
    unittest.main()
