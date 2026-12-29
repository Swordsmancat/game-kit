"""Exercise the production clock pair at both logical densities, without a street or GL backend."""
from base64 import b64decode
from dataclasses import replace
from functools import partial
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from PIL import Image
import unittest

import numpy as np

from apertures import measure
from circuit_plan import BAYS
from looks import DEFAULT, LIGHT
from paint import Grid, colorize
from pixel_selection import Pixels, bind_selections
from preview import reply
from render import load_inputs
from revisions import bind_look, check_live, fingerprint, presets, ramps_for, variants
from selection_query import Diagnostic, load
from selection_ticket import check_ticket, gate, impact, part_counts, ticket


HERE = Path(__file__).resolve().parent
MODEL, RECIPE = HERE/'clock.glb', HERE/'clock.json'
POWER, OPEN, MINT, RESTORE = (load(HERE/f'clock-{name}.json') for name in ('power', 'open', 'mint', 'restore'))
# Decoded RGBA of the approved transparent building alone, not the street composites.
APPROVED = {
    16: dict(day='e12f5a3a808099bc5852a9c62364582e68a78ac706946179f547d1cc9577e67b',
             open='b16ead087ed83801aa5058ee5a47d74b0c8b63ce8a6d4c0def18e447923ba2a6',
             closed='69d971ea7a800f917ff317140b47f4a1c283fbd268c0c7870715678c87a69545',
             mint='2c70c04d914d84a39aa9761343af85eccce820476481c8e2302a96192e081f06'),
    24: dict(day='4cab02892c2db47eca6dbedc0151d7ca474cb6802226f9e1f6980e5875fa6548',
             open='51c89aa0abe7eb24c23f145e55338d7ce7fb963bf97249cb3b1a3a970139ec0c',
             closed='b5f39969cca57dd6f502e4a23227052745446e8fc982dcf945e8b30ef540ea2a',
             mint='2eb07fd7b70e34eb2d6432c24efffa9c3c94bee0b8f4ea145077d9b6838696d1'),
}


class CircuitTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source = fingerprint(MODEL, RECIPE)
        cls.surface, cls.finish, cls.parts = load_inputs(MODEL, RECIPE, cls.source)
        cls.views = {ppm: Pixels(Grid(cls.surface, ppm, cls.finish), str(ppm), cls.parts.openings) for ppm in APPROVED}

    def edit(self, edits, base=DEFAULT, index=0):
        return list(variants(edits, base, self.parts.ids, self.source, True))[index]['look']

    def rules(self, look):
        return bind_look(look, self.parts.ids, self.source)

    def test_approved_default_and_reversible_shutdown(self):
        closed = self.edit(POWER)
        reopened = self.edit(OPEN, closed)
        for ppm, view in self.views.items():
            with self.subTest(ppm=ppm):
                worker = partial(reply, source=self.source, parts=self.parts, views={},
                                 grid_for={ppm: view.grid}.get, check_source=partial(check_live, MODEL, RECIPE, self.source))
                for night, state in [(False, 'day'), (True, 'open')]:
                    response = worker({'density': ppm, 'night': night, 'lighting': LIGHT, 'includeMap': True})
                    self.assertTrue(response['street'])
                    self.assertEqual(response['ramps']['glass-middle']['ramp'],
                                     MINT['variants'][0]['selections'][0]['style']['night']['ramp'])
                    indices = np.frombuffer(b64decode(response['indices']), 'u1').reshape(view.grid.node.shape)
                    self.assertEqual(sha256(colorize(indices).tobytes()).hexdigest(), APPROVED[ppm][state])
                day = worker({'density': ppm, 'night': False, 'look': closed})
                self.assertFalse(any(row['count'] for row in day['masks']))
                self.assertEqual(sha256(b64decode(day['rgba'])).hexdigest(), APPROVED[ppm]['day'])
                for look, state in [(closed, 'closed'), (reopened, 'open'), (self.edit(MINT), 'mint')]:
                    night = worker({'density': ppm, 'night': True, 'look': look})
                    self.assertEqual(sha256(b64decode(night['rgba'])).hexdigest(), APPROVED[ppm][state])
                frame = view.frame(LIGHT)
                self.assertEqual(frame.shadow.sum(), {16: 17, 24: 44}[ppm])
                np.testing.assert_array_equal(frame.open[frame.shadow], frame.closed[frame.shadow])
                self.assertEqual(frame.cores.sum(), {16: 36, 24: 89}[ppm])
                self.assertTrue(np.isin(frame.closed[frame.cores], [19, 21]).all())
                self.assertTrue(np.isin(frame.closed[frame.glazing], [33, 35]).all())

    def test_display_switches_never_touch_foreground_piers_or_entrance(self):
        for ppm, view in self.views.items():
            frame = view.frame(LIGHT)
            counts = {16: (416, 531, 450), 24: (1024, 1269, 1010)}[ppm]
            owners = self.parts.map(view.grid)
            for off in range(8):
                with self.subTest(ppm=ppm, off=off):
                    look = DEFAULT
                    expected = {}
                    for i, key in enumerate(BAYS):
                        if off & (1 << i):
                            look = self.edit(POWER, look, i+1)
                            expected[key] = counts[i]
                    indices, _ = view.render(self.rules(look), 'night', LIGHT)
                    np.testing.assert_array_equal(indices, frame.windows(off))
                    self.assertEqual(part_counts(owners, indices != frame.open, self.parts.ids), expected)
                    self.assertFalse(np.array_equal(indices, frame.closed))

    def test_glass_dormant_when_unlit_in_either_selection_order(self):
        mint = self.edit(MINT)
        closed = self.edit(POWER, mint)
        reverse = self.edit(MINT, self.edit(POWER))
        reopened = self.edit(OPEN, closed)
        restored = self.edit(RESTORE, reopened)
        for ppm, view in self.views.items():
            owners = self.parts.map(view.grid)
            frame = view.frame(LIGHT)
            for look, state in [(mint, 'mint'), (closed, 'closed'), (reverse, 'closed'),
                                (reopened, 'mint'), (restored, 'open')]:
                with self.subTest(ppm=ppm, state=state):
                    indices, masks = view.render(self.rules(look), 'night', LIGHT)
                    result = self.parts.rgba(indices, owners, look, 'night', masks)
                    self.assertEqual(sha256(result).hexdigest(), APPROVED[ppm][state])
                    mask = masks['glass-middle']
                    if state == 'closed':
                        self.assertFalse(mask.any())
                    else:
                        self.assertEqual(mask.sum(), {16: 267, 24: 724}[ppm])
                    if state == 'mint':
                        np.testing.assert_array_equal(mask, frame.pane != frame.open)
                        self.assertEqual(result.tobytes(), colorize(frame.pane).tobytes())

    def test_partial_reopen_scope_protection_and_stale_rejection(self):
        partial_off = self.edit(POWER, index=2)
        reopened = self.edit(OPEN, partial_off)
        view = self.views[16]
        owners = self.parts.map(view.grid)
        before, _ = view.render(self.rules(partial_off), 'night', LIGHT)
        after, masks = view.render(self.rules(reopened), 'night', LIGHT)
        changes = part_counts(owners, before != after, self.parts.ids)
        patch = OPEN['variants'][0]
        data = {'density': 16, 'period': 'night', 'variants': {}}
        for protected in ([], ['middle']):
            allowed = impact(data, {**patch, 'protect': protected}, masks, owners, self.parts.ids,
                             np.asarray(colorize(before)), np.asarray(colorize(after)), before != after, changes,
                             base_rules=self.rules(partial_off), rules=self.rules(reopened))
            np.testing.assert_array_equal(allowed, view.frame(LIGHT).bays['middle'])
            if protected:
                with self.assertRaisesRegex(Diagnostic, 'PROTECTED.*middle'):
                    gate({'night-16': data})
            else:
                gate({'night-16': data})
        original = ticket(partial_off, self.source, OPEN, {'night-16': data})
        with self.assertRaisesRegex(Diagnostic, 'STALE'):
            check_ticket(original, self.edit(POWER), self.source)
        with self.assertRaisesRegex(Diagnostic, 'STALE'):
            self.rules({**reopened, 'source': '0'*64})

    def test_entry_spill_preserves_two_independent_colour_strengths(self):
        from clock_street import Street
        street = Street(MODEL, RECIPE)
        # The two entries have different light levels and separately authored dusk falloffs.
        approved = {
            16: ('39a2cd4097e9b31c3c060b49ddb8f93d3a0e80fe75bcea807ccaaacfc4e52229',
                 '29d30cc4917505318c0adb3c36475d3d8d2236cc2543b0e4e70bdf31fa91f753',
                 '8475fa2004c165f54b1974762974a042d14e308b869778a5801decaed1e2a416'),
            24: ('c23ebccf0f4db75cc105239d6fb0ce2ae8f6b797dad8e089769002ccfa6036ed',
                 '2e745075cac52eb8a8ae4991c3abf594fb49adb94486f21cf6099c34ca8a8ce6',
                 '94a62e20a8eda79fd08c308d923df166f05991f2c89cca70ab02fbb960c02ce1'),
        }
        with TemporaryDirectory() as directory:
            folder = Path(directory)
            for density, view in self.views.items():
                layers = street.layers(view, LIGHT)
                frame = view.frame(LIGHT)
                colorize(frame.day).save(folder/f'clock-day-{density}.png')
                for closed in (False, True):
                    colorize(frame.closed if closed else frame.open).save(folder/f'clock-night-{density}.png')
                    layers.export(folder, self.edit(POWER) if closed else DEFAULT, density)
                    for period in (('night',) if closed else ('dusk', 'night')):
                        with Image.open(folder/f'street-{period}-{density}.png') as image:
                            digest = sha256(image.convert('RGBA').tobytes()).hexdigest()
                        self.assertEqual(digest, approved[density][2 if closed else int(period == 'night')])

    def test_invalid_annotations_rules_and_wrong_finish_are_rejected(self):
        config = self.finish.circuits
        for patch in [{'obstacles': ['Porch_missing']}, {'bays': {**config['bays'], 'left': config['bays']['right']}},
                      {'lamps': config['lamps'][::-1]}, {'receivers': ['Shopfront_']}]:
            with self.subTest(patch=patch), self.assertRaises(Diagnostic):
                measure(self.surface, replace(self.finish, circuits={**config, **patch}), self.finish.night)
        preset = POWER['variants'][0]['selections'][0]
        for patch in [{'style': {'night': {'power': 0}}}, {'style': {'day': {'power': False}}},
                      {'id': 'power-right'}, {'rule': {**preset['rule'], 'version': True}}]:
            with self.subTest(patch=patch), self.assertRaises(Diagnostic):
                bind_selections([{**preset, **patch}])
        view = self.views[16]
        with self.assertRaisesRegex(Diagnostic, 'MISSING'):
            Pixels(view.grid, 'unmarked').masks(bind_selections([preset]))
        with self.assertRaisesRegex(Diagnostic, 'UNSUPPORTED'):
            view.masks(bind_selections(load(HERE/'night-glass.json')['variants'][0]['selections']))
        glass = MINT['variants'][0]['selections'][0]
        self.assertIn({k: glass[k] for k in ('id', 'label', 'rule')}, presets(self.source, self.parts.openings))
        self.assertEqual(ramps_for(self.parts.openings)[glass['id']]['ramp'], glass['style']['night']['ramp'])


if __name__ == '__main__':
    unittest.main()
