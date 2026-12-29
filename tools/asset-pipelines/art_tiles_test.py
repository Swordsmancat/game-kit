"""Run `python tools/asset-pipelines/art_tiles_test.py`."""
import argparse
import json
from pathlib import Path
import tempfile
import unittest

import numpy as np
from PIL import Image, ImageColor
from scipy.ndimage import label

import art_tiles


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def config():
    return dict(tileSize=17, variants=3, seed=341, corners=['kkk', 'qqq', 'qkk'], materials={
        'k': dict(texture='grain', colors=['#004200', '#006000', '#008000', '#00a000', '#00c000'],
                  rim=['#003000', '#00b000']),
        'q': dict(texture='water', colors=['#000042', '#000060', '#000080', '#0000a0', '#0000c0'],
                  rim=['#000030', '#0000b0']),
    })


class TilesTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.parser = argparse.ArgumentParser()
        art_tiles.register(self.parser.add_subparsers())

    def render(self, name, plan=None, atlas=None):
        out = self.root / name
        command = ['tiles', '--out', str(out)]
        if plan is None:
            command.append('--example')
        else:
            path = self.root / f'{name}.json'
            path.write_text(json.dumps(plan), encoding='utf-8')
            command.extend(['--plan', str(path)])
        if atlas:
            command.extend(['--atlas', str(atlas)])
        args = self.parser.parse_args(command)
        args.art_handler(args)
        return out

    def test_all_shared_edges_match_across_rotations_variants_and_distant_corners(self):
        out = self.render('bend')
        topology = read(out / 'topology.json')
        with Image.open(out / 'atlas.png') as image:
            atlas = np.asarray(image)
        profiles, interiors = {}, {}
        size = topology['tileSize']
        for item in topology['tiles']:
            x, y, w, h = item['rect']
            tile = atlas[y:y+h, x:x+w]
            nw, ne, se, sw = item['corners']
            for axis, pair, line in [('x', nw+ne, tile[0]), ('x', sw+se, tile[-1]),
                                     ('y', nw+sw, tile[:, 0]), ('y', ne+se, tile[:, -1])]:
                self.assertTrue(np.all(line[:, 3] == 255))
                self.assertTrue(np.array_equal(profiles.setdefault((axis, pair), line), line))
            if len(set(item['corners'])) == 1:
                interiors.setdefault(nw, set()).add(tile[1:-1, 1:-1].tobytes())
        self.assertEqual(len(profiles), 2 * len(topology['materials']) ** 2)
        self.assertTrue(all(len(interiors[k]) > 1 for k in topology['materials']))
        grid = read(out / 'plan.json')['corners']
        with Image.open(out / 'scene.png') as image:
            scene = np.asarray(image)
        for row, ids in enumerate(topology['map']):
            for col, i in enumerate(ids):
                tile = topology['tiles'][i]
                self.assertEqual(tile['corners'], grid[row][col:col+2] + grid[row+1][col:col+2][::-1])
                x, y, w, h = tile['rect']
                left, top = col * size, row * size
                self.assertTrue(np.array_equal(scene[top:top+h, left:left+w], atlas[y:y+h, x:x+w]))
        report = read(out / 'report.json')
        self.assertTrue(report['ok'])
        self.assertEqual(report['seams']['maxLumaDelta'], 0)

    def test_rim_wraps_an_elbow_and_saddle_has_one_unbroken_diagonal(self):
        plan = dict(config(), corners=['qkkq', 'kkqk'], coverage='used')
        out = self.render('corners', plan)
        with Image.open(out / 'atlas.png') as image:
            atlas = np.asarray(image)
        tiles = {}
        for item in read(out / 'topology.json')['tiles']:
            x, y, w, h = item['rect']
            tiles[item['corners']] = atlas[y:y+h, x:x+w, :3]
        elbow = tiles['qkkk']
        rim_rgb = ImageColor.getrgb(plan['materials']['q']['rim'][0])
        rim = (elbow == rim_rgb).all(axis=-1)
        self.assertTrue(rim[0].any() and rim[:, 0].any())
        self.assertFalse(rim[-1].any() or rim[:, -1].any())
        self.assertEqual(label(rim, np.ones((3, 3)))[1], 1)
        saddle = tiles['kqkq']
        self.assertEqual(label(saddle[..., 1] > 0)[1], 1)
        self.assertEqual(label(saddle[..., 2] > 0)[1], 2)

    def test_recheck_finds_edited_seam_rim_and_unused_variant_but_permits_texture(self):
        plan = config()
        out = self.render('base', plan)
        topology = read(out / 'topology.json')
        items = topology['tiles']
        with Image.open(out / 'atlas.png') as image:
            edited = np.array(image)
        first = topology['map'][0][0]
        x, y, w, h = items[first]['rect']
        edited[y+h//2, x+w-1, 3] = 0
        edited[y+2, x+w-1] = [255, 255, 255, 255]
        pure, dark, elbow = [next(t for t in items if t['corners'] == key) for key in ['kkkk', 'qqqq', 'qkkk']]
        x, y, _, _ = pure['rect']
        edited[y+8, x+8] = [35, 119, 60, 255]
        x, y, _, _ = dark['rect']
        edited[y+1:y+h-1, x+1:x+w-1] = 255
        x, y, _, _ = elbow['rect']
        rim = (edited[y+1:y+h-1, x+1:x+w-1, :3] == [0, 0, 48]).all(axis=-1)
        dy, dx = np.argwhere(rim)[0]
        edited[y+1+dy, x+1+dx] = [0, 0, 128, 255]
        edited[y, x] = 0
        Image.fromarray(edited).save(self.root / 'retouched.png')
        result = self.render('checked', dict(plan, atlas='retouched.png'))
        report = read(result / 'report.json')
        self.assertFalse(report['ok'])
        codes = {issue['tile']: issue['codes'] for issue in report['tiles']}
        self.assertTrue({'missingEdge', 'bankMismatch', 'brightnessJump'} <= set(codes[first]))
        self.assertNotIn(pure['id'], codes)
        self.assertEqual(codes[dark['id']], ['brightnessJump'])
        self.assertIn('bankMismatch', codes[elbow['id']])
        self.assertIn('cornerMismatch', codes[elbow['id']])
        seam = next(s for s in report['seams']['mismatches'] if s['cell'] == [1, 0])
        self.assertEqual((seam['side'], seam['offsets']), ('w', [2, h//2]))
        self.assertTrue(seam['brightnessJump'])
        with Image.open(result / 'atlas.png') as image:
            self.assertTrue(np.array_equal(edited, np.asarray(image)))

    def test_invalid_grid_or_atlas_cannot_silently_fill_in_missing_tiles(self):
        for corners in [['kk', 'k'], ['kk', 'kx']]:
            with self.assertRaisesRegex(ValueError, 'corners'):
                self.render('invalid', dict(config(), corners=corners))
        path = self.root / 'short.png'
        Image.new('RGBA', (17, 17)).save(path)
        with self.assertRaisesRegex(ValueError, 'size'):
            self.render('short', config(), path)
        self.assertFalse((self.root / 'short').exists())


if __name__ == '__main__':
    unittest.main()
