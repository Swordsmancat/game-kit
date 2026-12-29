"""Targeted offline regression cases for gk:art turn."""
import argparse
import json
from math import dist, radians, sin, cos
from pathlib import Path
import tempfile
import unittest

import numpy as np
from PIL import Image, ImageSequence

import art_turn
from art_turn_models import guard, cart, _step


def _run(out, *flags):
    parser = argparse.ArgumentParser()
    art_turn.register(parser.add_subparsers())
    args = parser.parse_args(['turn', '--out', str(out), *flags])
    args.art_handler(args)
    return json.loads((out/'turn.json').read_text())


def _read(file):
    with Image.open(file) as im:
        return np.asarray(im)


class TurnTests(unittest.TestCase):
    def test_guard_keeps_contact_and_rigid_bones_through_wrap(self):
        frames = guard()['frames']
        grounded = {}
        for frame in [*frames, _step(1)]:
            points = frame['points']
            self.assertGreaterEqual(len(frame['support']), 1)
            for foot in frame['support']:
                x, y, z = points[foot]
                self.assertEqual(z, 0)
                position = (x, y + frame['travel'])
                if foot in grounded:
                    self.assertLess(dist(grounded[foot], position), 1e-6)
                grounded[foot] = position
            for side, hand in [('L', 'fist'), ('R', 'grip')]:
                if 'sole'+side not in frame['support']:
                    self.assertGreater(points['sole'+side][2], 0)
                    grounded.pop('sole'+side, None)
                for a, b, length in [('hip'+side, 'knee'+side, 10.6), ('knee'+side, 'ankle'+side, 10.6),
                                     ('shoulder'+side, 'elbow'+side, 9.6), ('elbow'+side, hand, 9.6),
                                     ('grip', 'hammer', 18.5)]:
                    self.assertAlmostEqual(dist(points[a], points[b]), length)
        for key, point in frames[0]['points'].items():
            self.assertLess(dist(_step(1)['points'][key], point), 1e-6)

    def test_handedness_and_original_speed(self):
        with tempfile.TemporaryDirectory() as directory:
            out = Path(directory)/'poses'
            model = guard()
            # Opposite contacts and passing poses, including both lifted feet.
            model['frames'] = model['frames'][::3]
            source = Path(directory)/'walk.json'
            source.write_text(json.dumps(model))
            m = _run(out, '--model', str(source))
            hammer = _read(out/(m['sheets']['hammer']+'.png'))
            body = _read(out/(m['sheets']['rest']+'.png'))
            self.assertEqual(len(m['frames']), 8)
            for index, row in enumerate(m['frames']):
                yaw = radians(45*index)
                for frame, pose in zip(row, model['frames'], strict=True):
                    x, y = frame['points']['grip']
                    rx, ry, _ = pose['points']['grip']
                    self.assertAlmostEqual(x, m['pivot'][0]+rx*cos(yaw)+ry*sin(yaw), places=3)
                    u, v = frame['xy']
                    for layer in (body, hammer):
                        self.assertEqual(layer[v+int(y), u+int(x), 3], 255)
            for index, hand_sign in [(0, -1), (4, 1)]:
                for frame in m['frames'][index]:
                    points = frame['points']
                    self.assertEqual(np.sign(points['grip'][0]-points['fist'][0]), hand_sign)
            with Image.open(out/'action.apng') as image:
                self.assertEqual(image.n_frames, len(model['frames']))
                self.assertEqual(sum(f.info['duration'] for f in ImageSequence.Iterator(image)),
                                 round(1000*len(model['frames'])/model['fps']))

    def test_cart_hidden_surfaces_and_exact_reassembly(self):
        with tempfile.TemporaryDirectory() as directory:
            out = Path(directory)/'cart'
            m = _run(out, '--example', 'cart', '--views', '4', '--detach', 'wheelR', '--detach', 'lamp')
            mask = _read(out/'owners.png')
            for suffix in m['layers']:
                sprite = _read(out/('sprite'+suffix+'.png'))
                assembled = np.zeros_like(sprite)
                for owner, name in m['pieces'].items():
                    layer = _read(out/(m['sheets'][name]+suffix+'.png'))
                    visible = mask == int(owner)
                    assembled[visible] = layer[visible]
                    if name == 'wheelR' and not suffix:
                        self.assertTrue((~visible & (layer[..., 3] == 255)).any())
                np.testing.assert_array_equal(assembled, sprite)
            normal = _read(out/'sprite_n.png')
            np.testing.assert_array_equal(normal[..., 3] == 255, mask != 0)
            vectors = normal[mask != 0, :3]/127.5 - 1
            self.assertGreaterEqual(vectors[:, 2].min(), 0)
            np.testing.assert_allclose(np.linalg.norm(vectors, axis=1), 1, atol=.007)
            for row, sign in [(0, -1), (2, 1)]:
                p = m['frames'][row][0]['points']
                self.assertEqual(np.sign(p['lamp'][0] - p['axle'][0]), sign)
                self.assertEqual(np.sign(p['hubR'][0] - p['hubL'][0]), sign)
            with Image.open(out/'break.apng') as image:
                self.assertGreater(image.n_frames, 2)

    def test_flat_cap_normals_and_coplanar_order(self):
        model = cart()
        model.update(cell=(24, 24), pivot=(12, 12), scatter={}, parts={k: [dict(material=mat, center=[0]*3,
                     cylinder=[6, 6, 2], hole=.6)] for k, mat in [('first', 'red'), ('second', 'gold')]})
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory)/'ring.json'
            source.write_text(json.dumps(model))
            for name in model['parts']:
                out = Path(directory)/name
                _run(out, '--model', str(source), '--views', '4', '--elevation', '60', '--detach', name)
                normals = _read(out/'sprite_n.png')
                self.assertEqual(normals[12, 12, 3], 0)
                np.testing.assert_allclose(normals[9, 16], [128, 191, 238, 255], atol=1)
                self.assertEqual(bytes(_read(out/'sprite.png')[9, 16, :3]).hex(), model['materials']['red'][2])

    def test_bad_detach_or_existing_destination_never_writes(self):
        with tempfile.TemporaryDirectory() as directory:
            out = Path(directory)/'result'
            with self.assertRaises(ValueError):
                _run(out, '--example', 'cart', '--detach', 'wheell')
            self.assertFalse(out.exists())
            out.mkdir()
            (out/'sprite.png').write_bytes(b'original')
            with self.assertRaises(FileExistsError):
                _run(out, '--example', 'cart')
            self.assertEqual((out/'sprite.png').read_bytes(), b'original')


if __name__ == '__main__':
    unittest.main()
