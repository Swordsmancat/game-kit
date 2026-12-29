"""Fast checks on small visible-surface arrays. No model projection or browser required."""
from copy import deepcopy
from functools import partial
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest

import numpy as np

from finishes import Pitch
from looks import DEFAULT, Parts, validate_look
from pixel_selection import LOOK, MAIN_SLOPE, Pixels
from preview import reply
from revisions import bind_look, check_live, fingerprint, presets, shop_source, variants
from selection_query import Diagnostic, load, loads
from selection_ticket import check_ticket, gate, impact, part_counts, publish, ticket


HERE = Path(__file__).resolve().parent
ROOF = load(HERE / 'shop-select.json')
WINDOWS = load(HERE / 'shop-windows.json')


def visible_grid(density):
    # Main slope, ridge, small sign roof, silhouette fill, window, wall, background.
    names = ['sky', 'Slope_sslate', 'Crest_ridge', 'Pediment_tile', 'Lancet_glass', 'Wall']
    labels = ['sky', 'roof', 'glass', 'lime']
    finish = SimpleNamespace(roof=Pitch('Slope_', 4, 3, 5), parts={
        'roof': {'label': 'Roof', 'materials': ['roof']},
        'windows': {'label': 'Glass', 'materials': ['glass']},
        'stone': {'label': 'Wall', 'materials': ['lime']},
    })
    surface = SimpleNamespace(names=names, labels=labels, mat=np.array([0, 1, 1, 1, 2, 3]))
    node = np.array([[1, 2, 3, 1, 4, 5, 0]])
    fill = np.zeros_like(node, dtype=bool)
    fill[0, 3] = True
    normal = np.tile([0., .8, .6], (*node.shape, 1))
    grid = SimpleNamespace(ppm=density, finish=finish, names=names, node=node, edge=(node == 0, fill, None),
                           labels={k: i for i, k in enumerate(labels)}, index=surface.mat[node], normal=normal)
    return grid, Parts(surface, finish)


class SelectionTests(unittest.TestCase):
    def setUp(self):
        self.grid, self.parts = visible_grid(16)
        self.owners = self.parts.map(self.grid)
        self.indices = np.array([[35, 35, 35, 35, 40, 1, 255]], dtype='u1')
        self.source = shop_source()
        self.item = ROOF['variants'][0]['selections'][0]
        self.look = {**DEFAULT, 'kind': LOOK, 'source': self.source, 'selections': [self.item]}

    def masks(self, look):
        return Pixels(self.grid, 'day-16').masks(bind_look(look, self.parts.ids, self.source))

    def test_same_swatch_on_ridge_sign_and_fill_does_not_expand_scope(self):
        masks = self.masks(self.look)
        self.assertEqual(masks['main-slope'].tolist(), [[True, False, False, False, False, False, False]])
        for period in ('day', 'night'):
            expected = self.parts.rgba(self.indices, self.owners, DEFAULT, period)
            whole = {**DEFAULT, 'parts': {'roof': self.item['style']}}
            expected[0, 0] = self.parts.rgba(self.indices, self.owners, whole, period)[0, 0]
            actual = self.parts.rgba(self.indices, self.owners, self.look, period, masks)
            np.testing.assert_array_equal(actual, expected)

    def test_ramp_uses_original_indices_current_palette_and_only_the_selected_period(self):
        look = deepcopy(self.look)
        look['palette'][0] = '#553a36'
        look['selections'][0]['style'] = {'night': {'ramp': {'35': 0, '0': 63}}}
        masks = self.masks(look)
        for period in ('day', 'night'):
            expected = self.parts.rgba(self.indices, self.owners, DEFAULT, period)
            if period == 'night':
                expected[0, 0, :3] = [85, 58, 54]
            actual = self.parts.rgba(self.indices, self.owners, look, period, masks)
            np.testing.assert_array_equal(actual, expected)
        # A missing key is identity. A later edit replaces the table, never the source inks.
        revised = {**self.item, 'style': {'ramp': {'0': 63}, 'day': {'ramp': {'35': 63}}}}
        patch = {'kind': ROOF['kind'], 'variants': [{'id': 'swap', 'selections': [revised],
                                                     'protect': ['stone', 'windows']}]}
        new = next(variants(patch, look, self.parts.ids, self.source, True))['look']
        original = self.parts.rgba(self.indices, self.owners, DEFAULT, 'night')
        np.testing.assert_array_equal(self.parts.rgba(self.indices, self.owners, new, 'night', self.masks(new)), original)
        original[0, 0, :3] = list(bytes.fromhex(DEFAULT['palette'][63][1:]))
        np.testing.assert_array_equal(self.parts.rgba(self.indices, self.owners, new, 'day', self.masks(new)), original)

    def test_rejects_invalid_ramps_and_interpolation_in_a_mapped_period(self):
        look = deepcopy(self.look)
        for bad in (None, [], {}, {'07': 1}, {'64': 0}, {'-1': 2}, {'0': -1}, {'0': 64}, {'0': True},
                    {'1': 3.5}, {'1': '3'}, {'1': '#f1a498'}):
            look['selections'][0]['style'] = {'night': {'ramp': bad}}
            with self.subTest(ramp=bad), self.assertRaisesRegex(Diagnostic, 'ramp'):
                self.masks(look)
        ramp = {'ramp': {'35': 40}}
        with self.assertRaisesRegex(ValueError, 'unknown fields'):
            validate_look({**DEFAULT, 'parts': {'roof': ramp}}, self.parts.ids)
        look['selections'][0]['style'] = {'tint': '#556677', 'night': ramp}
        with self.assertRaisesRegex(Diagnostic, 'PALETTE'):
            self.masks(look)
        look['selections'][0]['style'] = {'night': ramp}
        look['parts'] = {'stone': {'day': {'brightness': .6}}}
        masks = self.masks(look)
        expected = self.parts.rgba(self.indices, self.owners, {**DEFAULT, 'parts': look['parts']}, 'day')
        np.testing.assert_array_equal(self.parts.rgba(self.indices, self.owners, look, 'day', masks), expected)
        look['parts']['stone']['brightness'] = .6
        with self.assertRaisesRegex(Diagnostic, 'PALETTE.*night/parts.stone'):
            self.masks(look)
        del look['parts']
        look['selections'].append(load(HERE/'night-glass.json')['variants'][0]['selections'][0])
        with self.assertRaisesRegex(Diagnostic, 'PALETTE.*night/night-glass'):
            self.masks(look)

    def test_unstyled_preset_preserves_existing_part_overrides(self):
        base = {**DEFAULT, 'parts': {'roof': {'tint': '#af8650'}}}
        look = {**self.look, **base, 'kind': LOOK, 'selections': [{**MAIN_SLOPE, 'style': {}}]}
        np.testing.assert_array_equal(self.parts.rgba(self.indices, self.owners, look, 'night', self.masks(look)),
                                      self.parts.rgba(self.indices, self.owners, base, 'night'))

    def test_rejects_ambiguous_empty_and_incomplete_selections(self):
        absent = {**self.item['rule'], 'where': {'test': ['material', 'eq', 'absent']}}
        for code, items in [('AMBIGUOUS', [self.item, self.item]),
                            ('AMBIGUOUS', [self.item, {**self.item, 'id': 'other'}]),
                            ('EMPTY', [{**self.item, 'rule': absent}])]:
            with self.subTest(items=items), self.assertRaisesRegex(Diagnostic, code):
                self.masks({**self.look, 'selections': items})
        self.grid.normal[0, 0] = np.nan
        with self.assertRaisesRegex(Diagnostic, 'INCOMPLETE'):
            self.masks(self.look)

    def test_validate_import_also_checks_second_density(self):
        other, _ = visible_grid(24)
        other.normal[0, 0] = (0, 1, 0)
        check = partial(check_live, HERE / 'shop.glb', HERE / 'shop.json', self.source)
        with self.assertRaisesRegex(Diagnostic, 'EMPTY.*24'):
            reply({'validate': self.look}, self.source, self.parts, {16: self.grid, 24: other}.get, check)

    def test_strict_json_and_version_boundaries(self):
        with self.assertRaisesRegex(Diagnostic, 'unique property'):
            loads('{"style":{"amount":1,"amount":0}}')
        with self.assertRaisesRegex(ValueError, 'unknown fields'):
            validate_look({**self.look, 'kind': DEFAULT['kind']}, self.parts.ids)
        with self.assertRaisesRegex(Diagnostic, 'STALE'):
            self.masks({**self.look, 'source': '0' * 64})
        other = 'a' * 64
        self.assertEqual(presets(other), [])
        with self.assertRaisesRegex(Diagnostic, 'UNSUPPORTED'):
            bind_look({**self.look, 'source': other}, self.parts.ids, other)
        for bad in ({'path': 'somewhere'}, {'style': {'amount': 1}}, {'rule': {**self.item['rule'], 'version': 2}}):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                self.masks({**self.look, 'selections': [{**self.item, **bad}]})

    def test_legacy_patch_preserves_selected_parent(self):
        patch = {'variants': [{'id': 'glass', 'parts': {'windows': {'night': {'brightness': 1.25}}}}]}
        revised = next(variants(patch, self.look, self.parts.ids, self.source, False))['look']
        for period in ('day', 'night'):
            before = self.parts.rgba(self.indices, self.owners, self.look, period, self.masks(self.look))
            after = self.parts.rgba(self.indices, self.owners, revised, period, self.masks(revised))
            changed = np.any(before != after, axis=2)
            expected = self.owners == self.parts.ids.index('windows') if period == 'night' else np.zeros_like(changed)
            np.testing.assert_array_equal(changed, expected)

    def test_scope_violations_report_period_and_actual_owner(self):
        before = self.parts.rgba(self.indices, self.owners, DEFAULT, 'night')
        patch = WINDOWS['variants'][0]
        for period, column, owner in [('night', 5, 'stone'), ('day', 4, 'windows')]:
            view = {'density': 16, 'period': period, 'variants': {}}
            after = before.copy()
            after[0, column, 0] += 1
            changed = np.any(before != after, axis=2)
            counts = part_counts(self.owners, changed, self.parts.ids)
            impact(view, patch, {}, self.owners, self.parts.ids, before, after, changed, counts)
            with self.assertRaisesRegex(Diagnostic, f'SCOPE.*{period}-16.*{owner}'):
                gate({period+'-16': view})

    def test_second_candidate_cannot_hide_protected_or_unchanged_target(self):
        masks = self.masks(self.look)
        before = self.parts.rgba(self.indices, self.owners, DEFAULT, 'day')
        after = self.parts.rgba(self.indices, self.owners, self.look, 'day', masks)
        for code, protected, second in [('PROTECTED', ['roof'], after), ('EMPTY', [], before)]:
            view = {'density': 16, 'period': 'day', 'variants': {}}
            for name, protect, rgba in [('first', [], after), ('second', protected, second)]:
                patch = {**ROOF['variants'][0], 'id': name, 'protect': protect}
                changed = np.any(before != rgba, axis=2)
                counts = part_counts(self.owners, changed, self.parts.ids)
                impact(view, patch, masks, self.owners, self.parts.ids, before, rgba, changed, counts)
            with self.subTest(code=code), self.assertRaisesRegex(Diagnostic, f'{code}.*second'):
                gate({'day-16': view})

    def test_ticket_rejects_changed_base_recipe_and_view(self):
        original = ticket(DEFAULT, self.source, ROOF, {'day-16': {'count': 1}})
        for key in ['base', 'recipe', 'view']:
            changed = deepcopy(original)
            base = DEFAULT
            if key == 'base':
                base = {**DEFAULT, 'parts': {'roof': {'brightness': .5}}}
            elif key == 'recipe':
                changed['recipe']['variants'][0]['selections'][0]['style']['amount'] = .8
            else:
                changed['views']['day-16']['count'] = True
            with self.subTest(key=key), self.assertRaisesRegex(Diagnostic, 'STALE'):
                check_ticket(changed, base, self.source)

    def test_live_source_change_aborts_publication_and_export(self):
        with TemporaryDirectory() as parent:
            model, recipe, output = (Path(parent) / name for name in ('model', 'finish', 'out'))
            model.write_bytes(b'model')
            recipe.write_bytes(b'original')
            source = fingerprint(model, recipe)
            check = partial(check_live, model, recipe, source)
            with self.assertRaisesRegex(Diagnostic, 'STALE'), publish(output) as stage:
                (stage / 'selection.json').write_bytes(b'{}')
                recipe.write_bytes(b'changed!')
                check()
            self.assertFalse(output.exists())
            with self.assertRaisesRegex(Diagnostic, 'STALE'):
                reply({'checkSource': source}, source, self.parts, None, check)


if __name__ == '__main__':
    unittest.main()
