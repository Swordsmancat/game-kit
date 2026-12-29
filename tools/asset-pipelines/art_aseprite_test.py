"""Round trip replacement including erasure and partial opacity through local Aseprite."""
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from unittest import TestCase, main, skipUnless

from PIL import Image

from art_aseprite import import_sprite
from sync_aseprite import find_aseprite_binary


@skipUnless(find_aseprite_binary(), 'Aseprite required for local round trip')
class EditorTest(TestCase):
    def test_replacement_and_original(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = Image.new('RGBA', (5, 3), 'yellow')
            source.save(root / 'original.png')
            patch = source.copy()
            patch.putpixel((2, 1), (0, 0, 0, 0))
            patch.putpixel((3, 1), (255, 0, 0, 113))
            patch.save(root / 'changed.png')
            frames = [dict(rgba='original.png', durationMs=71),
                      dict(rgba='changed.png', durationMs=137, baseRgba='original.png')]
            meta = dict(action='swing', cell_width=5, cell_height=3, fps=24, loop=False, frames=2)
            (root / 'atlas.json').write_text(json.dumps(dict(meta=meta, frames=frames)), encoding='utf8')
            target = root / 'editable.aseprite'
            import_sprite(root, target, None)
            for options, expected in [([], patch), (['--all-layers', '--layer', 'Source'], source)]:
                image = root / ('source.png' if options else 'repaired.png')
                subprocess.run([str(find_aseprite_binary()), '-b', *options, str(target), '--sheet', str(image),
                                '--sheet-type', 'horizontal', '--data', str(root/'readback.json'), '--format',
                                'json-array', '--list-tags'], check=True, capture_output=True)
                readback = json.loads((root/'readback.json').read_text(encoding='utf8'))
                self.assertEqual([f['duration'] for f in readback['frames']], [71, 137])
                self.assertEqual(readback['meta']['frameTags'][0]['name'], 'swing')
                with Image.open(image) as strip:
                    self.assertEqual(strip.crop((0, 0, 5, 3)).convert('RGBA').tobytes(), source.tobytes())
                    self.assertEqual(strip.crop((5, 0, 10, 3)).convert('RGBA').tobytes(), expected.tobytes())


if __name__ == '__main__':
    main()
