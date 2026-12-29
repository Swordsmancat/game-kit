"""Instance-local weather overrides on the same projected clock shop."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import numpy as np

from environment.facade import Facade
from environment.changes import EDITS, revise
from environment.project import build, snapshot
from environment.source import Project, SOURCE
from environment.export import DEFAULT_LOOK
from looks import DEFAULT
from pixel_selection import LOOK
from selection_query import load


HERE = Path(__file__).resolve().parent


class FacadeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.facade = Facade(HERE/'clock.glb', HERE/'clock.json', 16)

    def test_relighting_restores_imported_glass_for_one_sky(self):
        mint = load(HERE/'clock-mint.json')['variants'][0]['selections']
        switches = load(HERE/'clock-power.json')['variants'][0]['selections']
        middle = next(item for item in switches if item['id'] == 'power-middle')
        look = dict(DEFAULT, kind=LOOK, source=self.facade.source, selections=mint+[middle])
        closed = self.facade.paint(look, [])
        reopened = self.facade.paint(look, [dict(target='power-middle', sky='night', power=True)])
        expected = self.facade.paint(dict(look, selections=mint), [])
        mask = closed.targets['power-middle']['mask']
        self.assertFalse(closed.signals['night'][0][mask].any())
        self.assertTrue(reopened.signals['night'][0][mask].any())
        self.assertTrue(closed.signals['night'][2])
        np.testing.assert_array_equal(reopened.plates['night'], expected.plates['night'])
        np.testing.assert_array_equal(closed.plates['night'][~mask], expected.plates['night'][~mask])
        for sky in ('sun','rain','after'):
            np.testing.assert_array_equal(closed.plates[sky], reopened.plates[sky])
        np.testing.assert_array_equal(self.facade.paint(look, []).plates['night'], closed.plates['night'])

    def test_visible_circuit_bounds_are_portable_after_placement(self):
        data = dict(kind=SOURCE,id='clock',title='Clock',width=720,height=420,ppm=16,level=-.5,
                    camera='ortho',look=DEFAULT_LOOK,terrain=dict(kind='canal',shore=[[0,320],[720,320]],
                    landing=[[0,400],[720,400]]),assets={'clock':dict(kind='building',model='clock.glb',recipe='clock.json')},
                    objects=[dict(id='clock',asset='clock',label='Clock',at=[420,240])])
        project = Project(data,HERE)
        house = self.facade.paint(None,[]).place([420,240],16,(420,720))
        house.idx = 1
        owners = np.zeros((420,720),'u1')
        owners[house.area] = house.visible[house.crop]
        info = json.loads(json.dumps(project.inventory(owners,[house])))
        middle = next(t for t in info['objects'][0]['targets'] if t['id']=='power-middle')
        x,y,r,b = middle['bounds']
        self.assertGreater(middle['pixels'],0)
        self.assertGreaterEqual(int(owners[y:b,x:r].sum()),middle['pixels'])

    def test_reusing_a_grouped_sky_does_not_restore_a_switched_off_window(self):
        data = dict(kind=SOURCE,id='clock',title='Clock',width=368,height=360,ppm=16,level=-.5,
                    camera='ortho',look=DEFAULT_LOOK,terrain=dict(kind='canal',shore=[[0,300],[368,300]],
                    landing=[[0,350],[368,350]]),assets={'clock':dict(kind='building',model='clock.glb',recipe='clock.json')},
                    objects=[dict(id='clock',asset='clock',label='Clock',at=[184,180])])
        base = Project(data,HERE)
        edits = dict(kind=EDITS,base=base.revision,protect=[],
                     changes=[dict(id='clock',target='power-middle',sky='night',power=False)])
        candidate,changes = revise(base,edits)
        with TemporaryDirectory() as temp:
            out = Path(temp)
            info = build(out,base,candidate,None,edits,changes)
            before = snapshot(base,None,out/'original')['lightHints']['lights']['clock/power-middle']
            self.assertGreater(before['night']['visiblePixels'],0)
            self.assertGreater(before['night']['wetPixels'],0)
            self.assertEqual(before['night']['waterSamples'],0)
            self.assertEqual(before['night']['reason'],'bank')
            after = info['lightHints']['lights']['clock/power-middle']
            self.assertEqual(after['night']['reason'],'unpowered')
            self.assertEqual(after['night']['wetPixels'],0)
            for sky in ('rain','after'):
                self.assertEqual(after[sky],before[sky])
                self.assertGreater(after[sky]['visiblePixels'],0)
            self.assertEqual(snapshot(candidate,None,out)['lightHints'],info['lightHints'])

    def test_stale_import_cannot_repaint_shared_geometry(self):
        look = dict(DEFAULT,kind=LOOK,source='stale',selections=load(HERE/'clock-mint.json')['variants'][0]['selections'])
        with self.assertRaisesRegex(ValueError,'STALE'):
            self.facade.paint(look,[])
        with self.assertRaisesRegex(ValueError,'MISSING'):
            self.facade.paint(None,[dict(target='power-unknown',sky='night',power=False)])

    def test_local_day_ink_does_not_bleed_into_wet_weather(self):
        original = self.facade.paint(DEFAULT, [])
        roof = original.targets['roof']
        ramp = {str(i): (i+1)%64 for i in roof['slots']['sun']}
        changed = self.facade.paint(DEFAULT, [dict(target='roof', sky='sun', ramp=ramp)])
        diff = np.any(changed.plates['sun'] != original.plates['sun'], axis=2)
        self.assertTrue(diff.any())
        self.assertFalse(diff[~roof['mask']].any())
        for sky in ('rain','after','night'):
            np.testing.assert_array_equal(original.ambient[sky], changed.ambient[sky])
            np.testing.assert_array_equal(original.plates[sky], changed.plates[sky])
