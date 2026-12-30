"""Cuts at the edge of the rule window must not display the cancelled pose."""
from argparse import Namespace
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from PIL import Image, ImageSequence

from art_transitions import _run


class TransitionTest(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.args = Namespace(pack=self.root, out=self.root/'result', plan=self.root/'rules.json')
        # At 50Hz we see red, green, then blue. The 1ms yellow exposure is lost.
        sheet = Image.new('RGBA', (32, 8))
        frames = []
        for i, (t, ms, color) in enumerate([(0, 21, 'red'), (21, 1, 'yellow'), (22, 38, 'green'), (60, 40, 'blue')]):
            sheet.putpixel((8*i+i, 4), Image.new('RGBA', (1, 1), color).getpixel((0, 0)))
            frames.append(dict(rect=[8*i, 0, 8, 8], durationMs=ms, startMs=t, source_frame=5+i,
                               points={'grip': [i, 4], 'tip': [i+1, 4]}))
        sheet.save(self.root/'sheet.png')
        move = dict(action='slash', direction='left', durationMs=100, loop=False, frames=frames,
                    events=[dict(name='tell', index=1, timeMs=21), dict(name='contact', index=3, timeMs=60)],
                    sheet='sheet.png')
        self.pack = dict(revision='current', moves=[move])
        self.plan = dict(tickHz=50, moves={'slash': {'eventTicks': {'contact': 4, 'recover': 5}}},
                         edges=[dict(name='cancel', **{'from': 'slash'}, to='slash', windowTicks=[2, 4], offset=[-1, 0])])

    def run_plan(self):
        (self.root/'moves.json').write_text(json.dumps(self.pack))
        self.args.plan.write_text(json.dumps(self.plan))
        _run(self.args)
        return json.loads((self.args.out/'report.json').read_text())

    def test_window_excludes_contact_and_preserves_timing_and_offset_on_restart(self):
        result = self.run_plan()
        report = result['moves']['slash']
        self.assertEqual(report['skipped'], [1])
        self.assertIsNone(report['events'][0]['firstTick'])
        self.assertEqual(report['events'][1]['deltaTicks'], -1)
        self.assertEqual(report['unmeasuredEvents'], ['recover'])
        edge, = result['edges']
        self.assertEqual([(p['exit'], p['switchTick']) for p in edge['pairs']], [(0, 2), (2, 3)])
        self.assertEqual(edge['worst']['grip']['jumpPx']['grip'], 3)
        self.assertIsNone(edge['worst']['foot'])
        self.assertIn('contact', edge['outgoingEventsNotShown'])
        with Image.open(self.args.out/edge['preview']) as clip:
            actual = [(im.getbbox()[0], im.getpixel((im.getbbox()[0], 4)), im.info['duration'])
                      for im in ImageSequence.Iterator(clip)]
        self.assertEqual([x for x, _, _ in actual], [1, 3, 0, 2, 3])
        self.assertEqual([ms for _, _, ms in actual], [40, 20, 40, 20, 40])
        self.assertEqual(actual[2][1], (255, 0, 0, 255))

    def test_attach_to_common_pivot_and_compare_only_specified_entries(self):
        self.plan['moves'] = {'a': dict(action='slash', pivot=[3, 4]),
                              'b': dict(action='slash', pivot=[1, 4], points={'0': {'tip': None}})}
        self.plan['edges'] = [{'from': 'a', 'to': 'b', 'exits': [2], 'entries': [0, 3]}]
        result = self.run_plan()['edges'][0]
        self.assertEqual(result['pairs'][0]['jumpPx']['grip'], 0)
        self.assertIsNone(result['pairs'][0]['jumpPx']['tip'])
        self.assertEqual(result['worst']['tip']['sourceFrames'], [7, 8])
        self.assertEqual(result['worst']['tip']['jumpPx']['tip'], 3)

    def test_hit_interrupt_uses_receivers_canvas_and_does_not_show_contact(self):
        hit = Image.new('RGBA', (10, 12))
        hit.putpixel((4, 8), (128, 64, 32, 255))
        hit.save(self.root/'hit.png')
        self.pack['moves'].append(dict(action='hit', direction='right', durationMs=40, loop=False,
                                      sheet='hit.png', frames=[dict(rect=[0, 0, 10, 12], startMs=0,
                                      durationMs=40, points={'grip': [4, 8]})]))
        self.plan['moves'] = {'slash': {'pivot': [2, 4]}, 'hit': {'direction': 'right', 'pivot': [4, 8]}}
        self.plan['edges'] = [{'from': 'slash', 'to': 'hit', 'windowTicks': [3, 4]}]
        edge = self.run_plan()['edges'][0]
        self.assertEqual(edge['worst']['grip']['jumpPx']['grip'], 0)
        with Image.open(self.args.out/edge['preview']) as clip:
            colors = [im.getpixel((4, 8)) for im in ImageSequence.Iterator(clip)]
        self.assertEqual(colors[-2:], [(0, 128, 0, 255), (128, 64, 32, 255)])
        self.assertNotIn((0, 0, 255, 255), colors)

    def test_rigid_length_checks_ink_missing_and_planted_slots(self):
        spec = self.plan['moves']['slash']
        spec['geometry'] = [dict(points=['grip','tip'], lengthPx=1),
                            dict(points=['grip'], at=[0,4], slots=[0,2])]
        spec['points'] = {'1': {'tip': None}, '2': {'tip': [4,4]}}
        with Image.open(self.root/'sheet.png') as file:
            painted = file.copy()
        painted.putpixel((1,4), (255,0,0,255))
        painted.putpixel((20,4), (0,255,0,255))
        painted.save(self.root/'sheet.png')
        span, foot = self.run_plan()['moves']['slash']['geometry']
        self.assertEqual(span['missing'], [1])
        self.assertEqual(span['flagged'], [2,3])
        self.assertEqual(span['samples'][2]['errorPx'], 1)
        self.assertEqual(span['samples'][3]['offInk'], ['tip'])
        self.assertEqual(foot['flagged'], [2])

    def test_reject_stale_or_impossible_plan_without_partial_output(self):
        self.plan['revision'] = 'other'
        with self.assertRaisesRegex(ValueError, 'Stale'):
            self.run_plan()
        self.plan['revision'] = 'current'
        self.plan['edges'].append({'from': 'slash', 'to': 'slash', 'exits': [1]})
        with self.assertRaisesRegex(ValueError, 'never visible'):
            self.run_plan()
        self.assertFalse(self.args.out.exists())
