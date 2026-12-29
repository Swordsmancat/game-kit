"""Run `python tools/asset-pipelines/art_street_test.py`."""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile
import unittest

import art_street
from street.navigation import Grid, inspect


def wall(x, y, width, height, name='wall'):
    return dict(id=name, type='wall', x=x, y=y, width=width, height=height,
                marked=False, opaque=False, facing='south')


def route(*walls, radius=.15, goal=None):
    scene = dict(board=dict(width=6, height=5, near=1), rows=walls)
    target = goal or dict(id='east', kind='exit', at=[5.5, 2.5], reach=0)
    plan = dict(step=1, spawn=[.5, 2.5], radius=radius, goals=[target])
    return inspect(scene, Grid(scene, plan), []).report['goals'][0]


class StreetTest(unittest.TestCase):
    def test_disk_clearance_and_thin_barrier_between_nodes(self):
        gap = wall(2, 0, 2, 2.25), wall(2, 2.75, 2, 2.25, 'south')
        self.assertEqual(route(*gap, radius=.25)['steps'], 5)
        self.assertFalse(route(*gap, radius=.26)['reachable'])
        self.assertEqual(route(wall(2.1, 0, .05, 5))['reason'], 'disconnected')
        path = route(wall(2.1, 1, .05, 3))['path']
        self.assertEqual(len(path) - 1, 9)
        self.assertTrue(any(y in (.5, 4.5) for x, y in path))

    def test_interaction_cannot_cross_wall_or_ignore_reach(self):
        goal = dict(id='post', kind='interact', at=[3, 2.5], reach=1.5)
        self.assertEqual(route(wall(2, 0, 2, 5), goal=goal)['reason'], 'blocked-interaction')
        door = dict(id='office', kind='door', entity='wall', reach=.5)
        self.assertEqual(route(wall(2, 0, 1, 2), goal=door)['path'][-1], [2.5, 2.5])
        self.assertEqual(route(wall(2, 0, 1, 2), goal=dict(door, reach=.4))['reason'], 'no-standing-room')
        self.assertEqual(route(goal=door)['reason'], 'missing-entity')

    def test_real_selector_preview_and_stale_revision(self):
        root = Path(__file__).resolve().parents[2]
        path = root / 'packages/plugin-selector/examples/map.json'
        command = ['node', str(root / 'scripts/game-kit.mjs'), 'selector-map', '--map', str(path),
                   '--intent', '树', '--edit', json.dumps({'op': 'set', 'values': {'x': 11}})]
        preview = json.loads(subprocess.check_output(command))['data']['preview']
        before = art_street._input(path)
        projected, = art_street._project(before, [preview])
        self.assertEqual(next(row['x'] for row in projected['rows'] if row['id'] == 'willow'), 11)
        with self.assertRaisesRegex(ValueError, 'STALE'):
            art_street._project(dict(before, revision=before['revision'] + 1), [preview])

    def test_bridge_closure_and_tree_only_edit(self):
        parser = argparse.ArgumentParser()
        art_street.register(parser.add_subparsers())
        with tempfile.TemporaryDirectory() as temp:
            out = Path(temp) / 'review'
            args = parser.parse_args(['street', '--out', str(out)])
            args.art_handler(args)
            baseline, blocked, grown = art_street._read(out / 'report.json')['maps']
            self.assertTrue(baseline['ok'])
            self.assertEqual(blocked['changes']['lostGoals'], ['bell', 'east', 'fruit'])
            self.assertEqual(grown['footprints'], baseline['footprints'])
            self.assertEqual(grown['goals'], baseline['goals'])
            self.assertEqual(grown['changes']['changedLinks'], 0)
            self.assertGreater(grown['changes']['newlyHidden'], 0)
            with self.assertRaisesRegex(ValueError, 'new directory'):
                args.art_handler(args)


if __name__ == '__main__':
    unittest.main()
