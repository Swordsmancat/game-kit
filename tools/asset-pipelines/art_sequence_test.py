"""Pixel-only edits must retain the original layer, repeated poses and event clock."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from PIL import Image

from art_cut_io import load
from art_sequence import export


class SequenceTest(unittest.TestCase):
    def test_reedit_preserves_source_layer_and_timing_when_passing_to_repair(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            original = Image.new('RGBA', (11, 12), 'white')
            original.save(root/'original.png')
            original.putpixel((1, 1), (6, 5, 4, 255))
            original.save(root/'current.png')
            original.save(root/'hold.png')
            source = dict(meta=dict(action='parry', direction='left', frames=2, fps=24, loop=False,
                                    cell_width=11, cell_height=12, license='test',
                                    events=[{'name': 'contact', 'index': 1, 'timeMs': 30}]),
                          frames=[dict(index=0, source_frame=8, rgba='current.png', baseRgba='original.png',
                                       durationMs=30, points={'grip': [1, 1]}),
                                  dict(index=1, source_frame=8, rgba='hold.png', durationMs=101)])
            (root/'atlas.json').write_text(json.dumps(source))
            images, info, bases = load(root, None, None)
            images[0].putpixel((1, 1), (2, 3, 4, 0))
            out = root/'published'
            export(out, images, info, bases, operation='matte')
            new, edited, layers = load(out, None, None)
            self.assertEqual(edited['license'], 'test')
            self.assertEqual(edited['events'][0]['timeMs'], 30)
            self.assertEqual(edited['frames'][0]['points']['grip'], [1, 1])
            self.assertEqual([f['source_frame'] for f in edited['frames']], [8, 8])
            self.assertEqual(layers[0].getpixel((1, 1)), (255, 255, 255, 255))
            self.assertEqual(new[0].getpixel((1, 1)), (2, 3, 4, 0))
            self.assertEqual(new[1].getpixel((1, 1)), (6, 5, 4, 255))
            self.assertEqual([f['durationMs'] for f in load(out/'result.apng', None, None)[1]['frames']], [30, 101])
