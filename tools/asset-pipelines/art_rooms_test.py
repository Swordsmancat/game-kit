"""Run `python tools/asset-pipelines/art_rooms_test.py`."""
import argparse
import json
from pathlib import Path
import tempfile
import unittest

import art_rooms
from street.rooms import survey


def wall(name, x, y, width, height):
    return dict(id=name, type='wall', x=x, y=y, width=width, height=height,
                marked=False, opaque=False, facing='south')


def pair(radius=.4, step=.25):
    rooms = []
    for name, x, side in [('yard', 0, 'east'), ('hall', 6, 'west')]:
        scene = dict(board=dict(width=6, height=6, near=1), rows=[])
        walk = dict(spawn=[3, 3], radius=radius, step=step,
                    goals=[dict(id='centre', kind='exit', at=[3, 3], reach=0)])
        rooms.append(dict(id=name, origin=[x, 0], map=scene, plan=walk,
                          doors=[dict(id='arch', side=side, start=1, width=4, material='grass')]))
    return rooms


class RoomsTest(unittest.TestCase):
    def test_offset_width_and_material_mismatches_seal_the_edge(self):
        for edit, issue in [(dict(start=2), 'position'), (dict(width=3), 'width'),
                            (dict(material='sand'), 'material')]:
            with self.subTest(edit=edit):
                rooms = pair()
                rooms[1]['doors'][0].update(edit)
                report, _ = survey(rooms)
                self.assertIn(issue, report['doors'][0]['issues'])
                self.assertFalse(report['topologyConnected'])
                self.assertFalse(report['navigationConnected'])
        rooms = pair()
        rooms[0]['plan']['terrain'] = [dict(surface='sand', box=[5, 1.25, 1, .125])]
        report, _ = survey(rooms)
        self.assertIn('material', report['doors'][0]['issues'])
        self.assertEqual(report['doors'][0]['ends'][0]['surfaces'], ['grass', 'sand'])

    def test_wall_behind_door_and_footprint_override(self):
        rooms = pair(radius=.1, step=1)
        rooms[1]['map']['rows'] = [wall('divider', .45, 0, .1, 6)]
        report, _ = survey(rooms)
        door = report['doors'][0]
        self.assertTrue(report['topologyConnected'])
        self.assertGreater(door['clearLanes'], 0)
        self.assertIn('blocked-approach:hall', door['issues'])
        self.assertEqual(door['ends'][1]['nearestApproach'][0], 7)
        self.assertFalse(report['navigationConnected'])
        rooms[1]['plan']['bodies'] = {'divider': dict(footprint=None)}
        self.assertTrue(survey(rooms)[0]['ok'])

    def test_swept_step_cannot_skip_thin_wall_on_doorway(self):
        rooms = pair(radius=.1, step=1)
        rooms[0]['map']['rows'] = [wall('screen', 5.4, 0, .1, 6)]
        report, _ = survey(rooms)
        self.assertIn('blocked-seam', report['doors'][0]['issues'])
        self.assertFalse(report['navigationConnected'])

    def test_wide_door_leads_to_narrow_passage(self):
        rooms = pair()
        rooms[1]['map']['rows'] = [wall('upper', 1, 0, 1, 2.75), wall('lower', 1, 3.25, 1, 2.75)]
        report, _ = survey(rooms)
        self.assertTrue(report['topologyConnected'])
        self.assertFalse(report['doors'][0]['passable'])
        self.assertFalse(report['rooms'][1]['reachable'])
        for room in rooms:
            room['plan']['radius'] = .25
        report, _ = survey(rooms)
        self.assertTrue(report['ok'])
        self.assertIn([7.5, 3], report['rooms'][1]['path'])

    def test_exits_are_terminals_not_routes_around_walls(self):
        rooms = pair()
        rooms[1]['map']['rows'] = [wall('divider', 1, 0, .25, 6)]
        rooms[0]['doors'].append(dict(id='south', side='south', start=2, width=2, material='grass', external=True))
        rooms[1]['doors'].append(dict(id='north', side='north', start=2, width=2, material='grass', external=True))
        report, _ = survey(rooms)
        _, south, north = report['doors']
        self.assertTrue(south['passable'])
        self.assertGreaterEqual(south['path'][-1][1], 6 + report['radius'])
        self.assertTrue(north['passable'])
        self.assertFalse(north['reachable'])
        self.assertFalse(report['navigationConnected'])
        rooms[0]['doors'][0]['external'] = True
        rooms[1]['doors'].pop(0)
        self.assertIn('external-neighbor', survey(rooms)[0]['doors'][0]['issues'])

    def test_three_rooms_vertical_connection_and_reverse_door_order(self):
        rooms = pair()
        rooms[1]['doors'].append(dict(id='steps', side='north', start=1, width=2, material='grass'))
        attic = pair()[0]
        attic.update(id='attic', origin=[5, -6], doors=[dict(id='steps', side='south', start=2, width=2, material='grass')])
        report, _ = survey([rooms[0], attic, rooms[1]])
        self.assertTrue(report['ok'])
        path = report['rooms'][1]['path']
        self.assertEqual(path[0], [3, 3])
        self.assertEqual(path[-1], [8, -3])
        self.assertTrue(all(abs(x - u) + abs(y - v) == .25 for (x, y), (u, v) in zip(path, path[1:])))

    def test_ferry_plan_replay_with_relative_inputs(self):
        parser = argparse.ArgumentParser()
        art_rooms.register(parser.add_subparsers())
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp) / 'sample'
            args = parser.parse_args(['rooms', '--example', 'ferry', '--out', str(folder)])
            result = args.art_handler(args)
            self.assertTrue(result['ok'])
            plan = json.loads((folder / 'plan.json').read_text(encoding='utf-8'))
            for key in ('map', 'plan'):
                source = folder / f'input-{key}.json'
                source.write_text(json.dumps(plan['rooms'][0][key]), encoding='utf-8')
                plan['rooms'][0][key] = source.name
            custom = folder / 'custom.json'
            custom.write_text(json.dumps(plan), encoding='utf-8')
            replay = Path(temp) / 'replay'
            args = parser.parse_args(['rooms', '--plan', str(custom), '--out', str(replay)])
            args.art_handler(args)
            self.assertEqual((folder / 'report.json').read_bytes(), (replay / 'report.json').read_bytes())
            with self.assertRaisesRegex(ValueError, 'new output directory'):
                args.art_handler(args)


if __name__ == '__main__':
    unittest.main()
