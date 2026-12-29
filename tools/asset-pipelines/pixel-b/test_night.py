"""Targeted night-paint regressions. Set PIXEL_B_HALL_DIR to include external Sculta hall exports."""
from base64 import b64decode
from copy import deepcopy
from functools import partial
from hashlib import sha256
import os
from pathlib import Path
import unittest

import numpy as np

from apertures import BUNDLED_MARKERS, measure
from looks import DEFAULT
from paint import Grid
from pixel_selection import Pixels, bind_selections
from preview import reply
from render import load_inputs
from revisions import bind_look, check_live, fingerprint, variants
from selection_query import Diagnostic, load


HERE = Path(__file__).resolve().parent
HALL_DIR = os.environ.get('PIXEL_B_HALL_DIR')
# Approved 1x transparent frames, decoded RGBA, independent of PNG encoder version.
APPROVED = {
    'shop': {16: 'c29dc363d2763561c3d93bede99d9b16eb58c0d2dddc064817287def20c04a62',
             24: '43ae66ca8020d8bd3ea839cd99208b6314ed13f35323d07a2d2435109b4fc23a'},
    'academy': {16: 'dad68cf8841476eb61225854478bbf1d51836d819062054ce904bb606384165e',
                24: 'e5a0994b260efc3cdc9b55543b03cc9df98c1b58e338a3bd73e8e53772bb74f4'},
    'wide': {16: '9ce4ff80afa95b7b6063efdefeae005223a71da98a220c8c0e12ba0d0aa5d733',
             24: '353000d76a3d5fbfc088bef80ad391bb44a67d5db64b1b3e177456ccf23943ff'},
}


class NightTests(unittest.TestCase):
    def test_receiver_is_not_an_arbitrary_query_or_a_day_style(self):
        selection = load(HERE/'night-glass.json')['variants'][0]['selections'][0]
        material = {'domain': 'pixel-b/v1', 'where': {'test': ['material', 'eq', 'ice']}}
        for changes in [{'id': 'night-entry'}, {'style': {'day': {'brightness': 2}}},
                        {'rule': {**selection['rule'], **material}},
                        {'rule': {**selection['rule'], 'where': {'not': selection['rule']['where']}}}]:
            with self.subTest(changes=changes), self.assertRaises(Diagnostic):
                bind_selections([{**selection, **changes}])

    def test_shop(self):
        self._reproduce(HERE/'shop.glb', 'shop')

    @unittest.skipUnless(HALL_DIR, 'external hall GLBs not configured')
    def test_matched_hall_exports(self):
        for stem in ('academy', 'wide'):
            with self.subTest(model=stem):
                self._reproduce(Path(HALL_DIR)/(stem+'.glb'), 'hall')

    def _reproduce(self, model, family):
        recipe = HERE/(family+'.json')
        source = fingerprint(model, recipe)
        surface, finish, parts = load_inputs(model, recipe, source)
        check = partial(check_live, model, recipe, source)
        markers = deepcopy(finish.night or BUNDLED_MARKERS)
        group = next(iter(markers['bays']))
        markers['bays'][group] = markers['landing'][0]
        with self.assertRaises(Diagnostic):
            measure(surface, finish, markers)
        del markers['bays'][group]
        with self.assertRaisesRegex(Diagnostic, 'MISSING'):
            measure(surface, finish, markers)

        def patch(base, name):
            return next(variants(load(HERE/name), base, parts.ids, source, True))['look']

        lit = patch(DEFAULT, family+'-night.json')
        second = patch(lit, 'night-glass.json')
        ramps = load(HERE/'night-ramps.json')['variants']
        combined = {'kind': 'pixel-b/edits-v2', 'variants': [{'id': 'mapped', 'selections': [
            variant['selections'][0] for variant in ramps]}]}
        mapped = next(variants(combined, lit, parts.ids, source, True))['look']
        rules = bind_look(lit, parts.ids, source)
        for density, digest in APPROVED[model.stem].items():
            with self.subTest(density=density):
                grid = Grid(surface, density, finish)
                owners = parts.map(grid)
                with self.assertRaisesRegex(Diagnostic, 'MISSING'):
                    Pixels(grid, 'night').masks(rules)
                worker = partial(reply, source=source, parts=parts, grid_for={density: grid}.get, check_source=check)
                day = worker({'look': lit, 'night': False, 'density': density})
                expected = parts.rgba(grid.indices(False), owners, DEFAULT, 'day')
                self.assertEqual(b64decode(day['rgba']), expected.tobytes())
                self.assertFalse(any(row['count'] for row in day['masks']))
                night = worker({'look': lit, 'night': True, 'density': density, 'includeMap': True})
                original = b64decode(night['rgba'])
                self.assertEqual(sha256(original).hexdigest(), digest)
                masks = {row['id']: np.frombuffer(b64decode(row['mask']), bool).reshape(owners.shape)
                         for row in night['masks']}
                self.assertEqual(set(masks), {p['id'] for p in night['presets'] if p['id'].startswith('night-')})
                glass = masks['night-glass']
                self.assertFalse((glass & grid.role('_crossbar', '_garnet', '_mullion', '_oculus')).any())
                after = b64decode(worker({'look': second, 'night': True, 'density': density})['rgba'])
                diff = (np.frombuffer(original, 'u1') != np.frombuffer(after, 'u1')).reshape(*owners.shape, 4)
                self.assertTrue(diff[glass].any())
                self.assertFalse(diff[~glass].any())
                self.assertFalse(diff[..., 3].any())

                # Compare against the untouched night inks. Identical source indices occur on
                # multiple receivers, and some highlights intentionally keep their original color.
                result = worker({'look': mapped, 'night': True, 'density': density})
                inks = np.frombuffer(b64decode(night['indices']), 'u1').reshape(owners.shape)
                before = np.frombuffer(original, 'u1').reshape(*owners.shape, 4)
                expected = before.copy()
                for variant in ramps:
                    selection, = variant['selections']
                    key = selection['id']
                    region = masks[key]
                    table = selection['style']['night']['ramp']
                    for src, dst in table.items():
                        expected[region & (inks == int(src)), :3] = list(bytes.fromhex(lit['palette'][dst][1:]))
                    self.assertTrue(np.any(expected[region] != before[region]))
                self.assertEqual(b64decode(result['rgba']), expected.tobytes())
                self.assertEqual(b64decode(worker({'look': mapped, 'night': False, 'density': density})['rgba']),
                                 b64decode(day['rgba']))


if __name__ == '__main__':
    unittest.main()
