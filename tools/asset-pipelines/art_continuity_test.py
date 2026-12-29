"""Sequence review distinguishes a changed drawing from a changed transition."""
from argparse import Namespace
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from PIL import Image

from art_continuity import _run


class ContinuityTest(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.source = self.root / 'originals'
        self.args = Namespace(plan=self.root / 'plan.json', candidates=self.root / 'sprites', out=self.root / 'review')
        self.names = ['wolf/idle.png', 'wolf/walk1.png', 'wolf/walk2.png']
        self.seq = dict(name='wolf/run', frames=self.names.copy(), loop=True)
        self.plan = dict(format='game-kit/sprite-plan/1', inputRoot='originals',
                         items=[dict(name=name) for name in self.names], sequences=[self.seq])
        for folder in (self.source, self.args.candidates):
            (folder / 'wolf').mkdir(parents=True)
            for i in range(3):
                self.draw(i, folder=folder)

    def draw(self, i, *, folder=None, x=None, y=5, color='red', background=(0, 0, 0, 0)):
        image = Image.new('RGBA', (20, 16), background)
        left = 2 + 3 * i if x is None else x
        image.paste(color, (left, y, left + 6, y + 8))
        image.save((folder or self.args.candidates) / self.names[i])

    def review(self):
        self.args.plan.write_text(json.dumps(self.plan), encoding='utf-8')
        self.summary = _run(self.args)
        return json.loads(Path(self.summary['report']).read_text(encoding='utf-8'))

    def test_recolored_idle_with_old_walk_is_review_not_failure(self):
        self.draw(0, color='blue')
        report = self.review()
        self.assertEqual(self.summary['failed'], [])
        self.assertTrue(report['reviewOnly'])
        self.assertEqual(report['kind'], 'offline')
        self.assertEqual(report['counts']['unchanged'], 2)
        self.assertEqual(report['counts']['updated'], 1)
        self.assertIn(dict(sequence='wolf/run', code='mixed-updates'), self.summary['warnings'])
        self.assertIn(dict(frame=self.names[0], code='color-drift'), report['warnings'])
        frame = report['frames'][self.names[0]]
        self.assertEqual(frame['delta']['maskIoU'], 1)
        self.assertEqual(frame['candidate']['meanRgb'], [0, 0, 255])
        edge = report['sequences'][0]['edges'][0]
        self.assertGreater(edge['candidate']['colorDelta'], .1)
        self.assertEqual(edge['original']['colorDelta'], 0)
        with Image.open(self.summary['comparisons'][0]) as sheet:
            colors = {rgb for _, rgb in sheet.getcolors(sheet.width * sheet.height)}
            self.assertTrue({(255, 0, 0), (0, 0, 255)} <= colors)

    def test_support_and_silhouette_shift_inside_unchanged_canvas(self):
        self.draw(1, x=7, y=6)
        report = self.review()
        row = report['frames'][self.names[1]]
        self.assertEqual(row['original']['size'], row['candidate']['size'])
        self.assertEqual(row['delta']['supportDeltaPx'], [2, 1])
        self.assertLess(row['delta']['maskIoU'], .5)
        self.assertEqual(row['delta']['colorDelta'], 0)
        self.assertIn(dict(sequence='wolf/run', edge=0, code='support-motion-change'), report['warnings'])
        self.assertIn(dict(frame=self.names[1], code='silhouette-change'), report['warnings'])

    def test_missing_pose_leaves_both_incident_edges_unmeasured_without_splicing(self):
        (self.args.candidates / self.names[1]).unlink()
        self.plan['items'].append(dict(name='unrelated.png'))
        report = self.review()
        self.assertEqual(self.summary['failed'], [dict(frame=self.names[1], side='candidate', reason='missing')])
        self.assertEqual(report['counts']['outsideSequences'], 1)
        self.assertEqual(report['counts']['unavailable'], 1)
        self.assertEqual(report['counts']['unchanged'], 2)
        self.assertEqual(report['counts']['declaredEdges'], 3)
        self.assertEqual(report['counts']['comparedEdges'], 1)
        a, b, seam = report['sequences'][0]['edges']
        self.assertIsNone(a['candidate'])
        self.assertIsNone(b['candidate'])
        self.assertGreater(a['original']['changedPx'], 0)
        self.assertEqual((seam['start'], seam['end']), (2, 0))
        self.assertGreater(seam['candidate']['changedPx'], 0)

    def test_repeated_missing_original_and_empty_candidate_are_not_successes(self):
        (self.source / self.names[0]).unlink()
        Image.new('RGBA', (20, 16)).save(self.args.candidates / self.names[1])
        self.seq['frames'].extend(self.names)
        report = self.review()
        self.assertEqual([(f['frame'], f['side']) for f in report['failed']],
                         [(self.names[0], 'original'), (self.names[1], 'candidate')])
        self.assertEqual(report['counts']['unavailable'], 2)
        self.assertIsNone(report['frames'][self.names[0]]['delta'])

    def test_only_changed_loop_seam_freezes_across_page_boundary(self):
        self.seq['frames'] = [self.names[i] for i in (0, 0, 1, 2, 1, 2)]
        self.draw(2, x=2)
        report = self.review()
        seq = report['sequences'][0]
        self.assertEqual([(e['start'], e['end']) for e in seq['edges']],
                         [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (5, 0)])
        self.assertTrue(seq['edges'][-1]['seam'])
        self.assertEqual(seq['edges'][-1]['candidate']['changedPx'], 0)
        self.assertEqual([w['edge'] for w in report['warnings'] if w['code'] == 'frozen-edge'], [5])

    def test_normal_large_strides_and_holds_are_not_problems(self):
        self.seq.update(frames=[self.names[i] for i in (0, 2, 2, 1, 0)], loop=False)
        for i in range(3):
            self.draw(i, color=(251, 3, 0, 255))
        report = self.review()
        self.assertFalse(report['failed'] or report['warnings'])
        self.assertEqual(report['counts']['updated'], 3)
        edges = report['sequences'][0]['edges']
        self.assertEqual([e['candidate']['supportDeltaPx'][0] for e in edges], [6, 0, -3, -3])
        self.assertEqual(edges[0]['candidate']['maskIoU'], 0)
        self.assertEqual(edges[1]['candidate']['motion'], 0)

    def test_invisible_rgb_does_not_count_as_an_update(self):
        self.draw(1, background=(255, 255, 255, 0))
        report = self.review()
        self.assertEqual(report['counts']['unchanged'], 3)
        self.assertEqual(report['warnings'], [])

    def test_bad_sequence_cannot_infer_or_escape_its_declared_order(self):
        for seq in (dict(frames=['../escape.png', self.names[0]]), dict(frames=self.names[:1]),
                    dict(frames=[self.names[0], 'wolf/other.png']), dict(loop='false')):
            with self.subTest(seq=seq), self.assertRaises(ValueError):
                self.plan['sequences'] = [{**self.seq, **seq}]
                self.review()
        self.assertFalse(self.args.out.exists())

    def test_output_must_be_new_and_outside_inputs(self):
        for out in (self.root, self.source / 'review', self.args.candidates / 'review'):
            with self.subTest(out=out), self.assertRaises(ValueError):
                self.args.out = out
                self.review()
        self.assertFalse((self.source / 'review').exists())
        self.assertFalse((self.args.candidates / 'review').exists())
