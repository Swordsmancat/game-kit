"""Targeted regressions for the native board and browser handoff."""
import argparse
import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from PIL import Image, PngImagePlugin

from art_sprite_review import register, read_palette


class SpriteReview(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.out = self.root / 'out'
        self.png = self.root / 'actor.png'
        self.palette = self.root / 'bible.json'
        self.palette.write_text(json.dumps({'palette_tokens': {
            'sky': {'role': 'bg', 'hex': ['#987abc']},
            'hero': {'role': 'actor', 'hex': ['#211b35', '#ffffff']},
        }}))
        src = Image.new('RGBA', (8, 7), (1, 2, 3, 0))
        src.paste('#211b35', (2, 1, 6, 6))
        src.putpixel((4, 3), (0, 0, 0, 0))
        src.putpixel((3, 2), (250, 130, 12, 255))
        text = PngImagePlugin.PngInfo()
        text.add_text('comment', 'review this exact PNG')
        src.save(self.png, pnginfo=text)

    def assemble(self, *paths):
        parser = argparse.ArgumentParser()
        register(parser.add_subparsers())
        cmd = ['sprite-review', '--palette', str(self.palette), '--out', str(self.out)]
        for path in paths:
            cmd.extend(['--sprite', path, str(self.png)])
        args = parser.parse_args(cmd)
        return args.art_handler(args)

    def test_inherit_actor_only_and_deduplicate_without_hidden_rgb(self):
        self.assertEqual(read_palette([self.palette, self.png]), [(33, 27, 53), (255, 255, 255), (250, 130, 12)])
        self.palette.write_text('{"ink":[-1,0,0]}')
        with self.assertRaises(ValueError):
            read_palette([self.palette])

    def test_rejects_reference_with_more_than_256_inks_but_not_transparent_noise(self):
        image = Image.new('RGBA', (257, 1))
        for i in range(257):
            image.putpixel((i, 0), (i % 256, i // 256, 42, 255))
        image.save(self.png)
        with self.assertRaisesRegex(ValueError, '256'):
            read_palette([self.png])
        image.putpixel((256, 0), (0, 1, 42, 0))
        image.save(self.png)
        self.assertEqual(read_palette([self.png]), [(i, 0, 42) for i in range(256)])

    def test_preserves_served_png_even_on_palette_and_craft_warnings(self):
        name = 'actors/龙 1.png'
        report = self.assemble(name)
        item, = json.loads(Path(report['report']).read_text(encoding='utf-8'))['items']
        self.assertEqual(item['sha256'], hashlib.sha256(self.png.read_bytes()).hexdigest())
        self.assertEqual((self.out / 'sprites' / name).read_bytes(), self.png.read_bytes())
        self.assertEqual(item['offPalettePx'], 1)
        self.assertIn([4, 3], item['craft']['edges']['holes'])
        self.assertFalse(item['craft']['passed'])
        self.assertEqual(read_palette([self.out / 'palette.json']), read_palette([self.palette]))
        with self.assertRaises(ValueError):
            self.assemble(name)

    def test_reject_aliases_and_escapes_before_publishing(self):
        for paths in [('hero.png', 'Hero.png'), ('idle.png', 'idle.png'), ('../miss.png',), ('/miss.png',)]:
            with self.subTest(paths=paths), self.assertRaises(ValueError):
                self.assemble(*paths)
            self.assertFalse(self.out.exists())


if __name__ == '__main__':
    unittest.main()
