"""Lossless replacements, overlap policy and independent damage drafts."""
import argparse
from itertools import combinations
import json
from pathlib import Path
import tempfile
import unittest

import numpy as np
from PIL import Image

import art_damage


def _run(out, *flags):
    parser = argparse.ArgumentParser()
    art_damage.register(parser.add_subparsers())
    args = parser.parse_args(['damage', '--out', str(out), *flags])
    args.art_handler(args)
    return json.loads((out / 'report.json').read_text(encoding='utf-8'))


def _read(path):
    with Image.open(path) as image:
        return image.copy()


def _state(out, report, *names):
    row = next(s for s in report['states'] if set(s['parts']) == set(names))
    return _read(out / row['image'])


class DamageTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.out = self.root / 'out'
        self.base = Image.new('RGBA', (7, 3), (1, 2, 3, 255))
        self.base.save(self.root / 'base.png')

    def _draft(self, name, edits):
        image = self.base.copy()
        for x, colour in edits.items():
            image.putpixel((x, 1), colour)
        image.save(self.root / (name + '.png'))
        return image

    def _make(self, parts, **options):
        path = self.root / 'plan.json'
        path.write_text(json.dumps(dict(base='base.png', parts={k: k + '.png' for k in parts}, **options)))
        return _run(self.out, '--plan', str(path))

    def test_erasure_and_translucency_survive_sparse_patch_round_trip(self):
        clear, dim = (0, 0, 0, 0), (1, 2, 3, 82)
        broken = self._draft('break', {1: clear, 5: dim})
        copper = (198, 112, 28, 255)
        self._draft('wire', {3: copper})
        report = self._make(['wire', 'break'])
        self.assertEqual(_state(self.out, report, 'break').tobytes(), broken.tobytes())
        broken.putpixel((3, 1), copper)
        joined = _state(self.out, report, 'break', 'wire')
        self.assertEqual(joined.tobytes(), broken.tobytes())
        # Consumer applies exported replacements without using authored drafts.
        result = _read(self.out / report['base'])
        for patch in report['patches']:
            x, y, _, _ = patch['xywh']
            result.paste(_read(self.out / patch['image']), (x, y), _read(self.out / patch['mask']))
        self.assertEqual(result.tobytes(), broken.tobytes())

    def test_conflicts_detected_even_when_not_in_requested_states(self):
        self._draft('glass', {2: (0, 0, 0, 0)})
        self._draft('rim', {2: (51, 62, 73, 130)})
        with self.assertRaisesRegex(ValueError, r'glass.*rim.*\[2, 1\]'):
            self._make(['glass', 'rim'], states=[])
        self.assertFalse(self.out.exists())
        with self.assertRaisesRegex(ValueError, 'priority'):
            self._make(['glass', 'rim'], priority=['glass', 'glass'])
        with self.assertRaisesRegex(ValueError, 'state'):
            self._make(['glass', 'rim'], states=[['glass', 'typo']])

    def test_priority_overrides_arrival_and_identical_overlap_is_not_a_conflict(self):
        clear, brass = (0, 0, 0, 0), (255, 200, 100, 128)
        self._draft('high', {0: clear, 2: brass})
        self._draft('middle', {0: brass, 2: brass, 4: clear})
        self._draft('low', {0: clear, 4: brass})
        report = self._make(['high', 'middle', 'low'], priority=['low', 'middle', 'high'])
        result = _state(self.out, report, 'high', 'middle', 'low')
        self.assertEqual([result.getpixel((x, 1)) for x in (0, 2, 4)], [clear, brass, clear])
        counts = sorted((p['overlapPixels'], p['conflictPixels']) for p in report['overlaps'])
        self.assertEqual(counts, [(1, 0), (2, 1), (2, 2)])
        self.assertEqual(report['states'][-1]['reverseDiffPixels'], 0)

    def test_joint_can_restore_base_erase_and_add_without_swallowing_third_part(self):
        clear, brass, wood = (0, 0, 0, 0), (255, 200, 100, 128), (98, 60, 48, 255)
        self._draft('a', {0: clear, 1: brass, 2: brass})
        self._draft('b', {0: brass, 1: wood, 3: wood})
        self._draft('c', {6: clear})
        joint = self._draft('joint', {1: clear, 2: brass, 3: wood, 4: brass})
        report = self._make(['a', 'b', 'c'], joints=[dict(parts=['b', 'a'], image='joint.png')])
        self.assertEqual(_state(self.out, report, 'a', 'b').tobytes(), joint.tobytes())
        joint.putpixel((6, 1), clear)
        self.assertEqual(_state(self.out, report, 'a', 'b', 'c').tobytes(), joint.tobytes())
        copy = self.root / 'reopened'
        fresh = _run(copy, '--plan', str(self.out / 'plan.json'))
        self.assertEqual(_state(copy, fresh, 'c', 'b', 'a').tobytes(), joint.tobytes())

    def test_conflict_with_joint_itself_needs_policy_for_the_larger_set(self):
        clear, brass = (0, 0, 0, 0), (255, 200, 100, 255)
        for name, changes in [('a', {1: brass}), ('b', {1: clear}), ('c', {5: clear}), ('ab', {5: brass})]:
            self._draft(name, changes)
        with self.assertRaisesRegex(ValueError, r'\[5, 1\]'):
            self._make(['a', 'b', 'c'], joints=[dict(parts=['a', 'b'], image='ab.png')])
        self._draft('abc', {5: (11, 22, 33, 100)})
        report = self._make(['a', 'b', 'c'], joints=[dict(parts=['a', 'b', 'c'], image='abc.png'),
                                                     dict(parts=['a', 'b'], image='ab.png')])
        result = _state(self.out, report, 'a', 'b', 'c')
        self.assertEqual(result.getpixel((5, 1)), (11, 22, 33, 100))

    def test_explicit_states_do_not_expand_to_unrequested_combinations(self):
        for i, part in enumerate('abcde'):
            self._draft(part, {i: (0, 0, 0, 0)})
        report = self._make('abcde', states=[['e', 'b']])
        self.assertEqual([s['parts'] for s in report['states'] if len(s['parts']) > 1], [['e', 'b']])
        result = _state(self.out, report, 'e', 'b')
        self.assertEqual([result.getpixel((i, 1))[3] for i in range(5)], [255, 0, 255, 255, 0])

    def test_cart_all_combinations_keep_the_other_breaks(self):
        report = _run(self.out, '--example', 'cart')
        base = np.asarray(_state(self.out, report))
        names = ('lamp', 'canopy', 'wheel')
        images = {k: np.asarray(_state(self.out, report, k)) for k in names}
        changed = {k: np.any(image != base, axis=2) for k, image in images.items()}
        for name in names:
            self.assertGreater(len(np.unique(images[name][changed[name]], axis=0)), 3)
        for n in (2, 3):
            for active in combinations(names, n):
                result = np.asarray(_state(self.out, report, *active))
                for name in active:
                    mask = changed[name]
                    np.testing.assert_array_equal(result[mask], images[name][mask])
        self.assertTrue(np.any((base[..., 3] > 0) & (images['wheel'][..., 3] == 0)))


if __name__ == '__main__':
    unittest.main()
