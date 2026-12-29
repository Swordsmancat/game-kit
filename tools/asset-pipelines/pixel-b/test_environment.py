"""Small source edits that can otherwise corrupt pixels outside the requested object."""
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import numpy as np
from PIL import Image

from environment.export import DEFAULT_LOOK, write_json
from environment.changes import EDITS, revise
from environment.project import build, snapshot, submit
from environment.reflections import Echo
from environment.source import SOURCE, Project, pixels
from selection_query import load


class EnvironmentEdits(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.preview = self.root/'preview'
        self.preview.mkdir()
        self.data = dict(kind=SOURCE,id='bank',title='码头',width=160,height=140,ppm=16,level=-.5,
            camera='ortho',look=DEFAULT_LOOK.copy(),terrain=dict(kind='canal',shore=[[0,84],[160,84]],
            landing=[[0,138],[160,138]]),assets={
                'post':dict(kind='post',size=[1,1,1.7]),'roof':dict(kind='roof',size=[5,4,2.5]),
                'grass':dict(kind='plant',motion='grass',image='grass.png',anchor=[1,3]),
                'lily':dict(kind='pad',image='grass.png',anchor=[1,2])},
            objects=[dict(id=k,label=k,asset=k,at=at) for k,at in
                     [('post',[30,115]),('roof',[111,84]),('grass',[50,23]),('lily',[64,116])]],
            patches=[dict(image='ink.png',at=[0,-8],on='post'),dict(image='ink.png',at=[10,46],sky='rain')])
        Image.new('L',(3,4),64).save(self.root/'grass.png')
        Image.new('RGBA',(1,1),(20,48,61,255)).save(self.root/'ink.png')
        self.base = Project(self.data,self.root)
        self.edits = dict(kind=EDITS,base=self.base.revision,protect=['grass'],changes=[dict(id='post',at=[44,115])])

    def test_fixed_posts_floating_plants_and_retouches_have_distinct_coverage(self):
        project, changes = revise(self.base,self.edits)
        info = build(self.preview,self.base,project,None,self.edits,changes)
        scene = load(self.preview/'scene.json')
        mask = pixels(self.preview/'surface.png')[:,:,1]
        bed = pixels(self.preview/'pool-bed.png')
        top = scene['pool']['top']
        self.assertEqual(mask[107,44],5)
        self.assertEqual(bed[107-top,44,0],0)
        self.assertGreater(bed[107-top,30,0],0)
        self.assertEqual(mask[116,54],5)  # The projected post extends beyond its centre.
        self.assertEqual(mask[116,64],4)
        self.assertGreater(bed[116-top,64,0],0)
        self.assertEqual(len(scene['pool']['leaves']),1)
        self.assertTrue((mask==3).any() and (mask==7).any() and len(scene['eaves'])>0)
        self.assertEqual(scene['plants']['sprites'][0][3:5],[50,23])
        self.assertGreater(info['difference']['pixels'],0)
        self.assertEqual(pixels(self.preview/'rain.png')[46,10].tolist(),[20,48,61])
        self.assertEqual(pixels(self.preview/'night.png')[107,44].tolist(),[20,48,61])
        self.assertEqual(pixels(self.preview/'original/night.png')[107,30].tolist(),[20,48,61])
        self.assertEqual(pixels(self.preview/'changes.png')[23,50,3],0)
        selection = self.preview/'selection.json'
        record = load(selection)
        record['edits']['protect'] = []
        write_json(selection,record)
        with self.assertRaisesRegex(ValueError,'STALE'):
            submit(self.root,selection,project,record['edits'],None)

    def test_disallowed_or_stale_input_fails_before_render(self):
        with self.assertRaisesRegex(ValueError,'PROTECTED'):
            revise(self.base,dict(self.edits,protect=['post']))
        with self.assertRaisesRegex(ValueError,'SCOPE'):
            revise(self.base,dict(self.edits,changes=self.edits['changes']*2))
        Image.new('L',(3,4),65).save(self.root/'grass.png')
        with self.assertRaisesRegex(ValueError,'STALE'):
            revise(Project(self.data,self.root),self.edits)
        self.data['assets']['grass']['image']='../outside.png'
        with self.assertRaisesRegex(ValueError,'project-relative'):
            Project(self.data,self.root)

    def test_stale_layer_or_look_cannot_be_used_as_the_original(self):
        build(self.preview,self.base,self.base,None,None,[])
        self.assertIsNone(snapshot(self.base,dict(DEFAULT_LOOK,sky='rain'),self.preview))
        self.assertEqual(snapshot(self.base,None,self.preview)['revision'],self.base.revision)
        Image.new('RGB',(160,140),'black').save(self.preview/'night.png')
        self.assertIsNone(snapshot(self.base,None,self.preview))

    def lamp_project(self, east, *, post=False):
        objects = [dict(id=name,label=name,asset='lamp',at=at) for name,at in
                   [('near',[38,101]), ('far',east)]]
        if post:
            objects.append(dict(id='pier',label='Pier',asset='pier',at=[38,121]))
        data = dict(self.data,height=184,terrain=dict(kind='canal',shore=[[0,110],[160,110]],
                    landing=[[0,178],[160,178]]),patches=[],objects=objects,
                    assets=dict(lamp=dict(kind='lamp'),pier=dict(kind='post',size=[2,2,2.8])))
        return Project(data,self.root)

    def test_off_look_and_exported_rays_stay_bound_to_the_lamp(self):
        project = self.lamp_project([125,58])
        look = dict(DEFAULT_LOOK,off=1)
        built = build(self.preview,project,project,look,None,[])
        hints = built['lightHints']
        self.assertEqual(hints,project.inspect(look)['lightHints'])
        self.assertEqual(hints,snapshot(project,look,self.preview)['lightHints'])
        light = hints['lights']['near']
        for sky in ('sun','rain','after','night'):
            self.assertEqual(light[sky]['reason'],'unpowered')
            self.assertEqual([light[sky][key] for key in ('visiblePixels','waterSamples','wetPixels')],[0,0,0])
        projected = load(self.preview/'projection.json')['west']
        self.assertGreater(projected['clear'],0)
        self.assertEqual(light['whenPowered']['waterSamples'],projected['clear'])
        far = hints['lights']['far']['night']
        self.assertEqual(far['reason'],'bank')
        self.assertGreater(far['visiblePixels'],0)
        self.assertEqual(far['waterSamples'],0)
        light['night'] = light['whenPowered']
        write_json(self.preview/'editor.json',built)
        self.assertIsNone(snapshot(project,look,self.preview))

    def test_reflected_pier_and_offscreen_water_have_different_reasons(self):
        lights = self.lamp_project([125,180],post=True).inspect()['lightHints']['lights']
        blocked = lights['near']['night']
        self.assertGreater(blocked['visiblePixels'],0)
        self.assertGreater(blocked['blockedByGeometry'],0)
        self.assertEqual(blocked['reason'],'geometry')
        self.assertEqual(lights['far']['night']['reason'],'noReceiver')

    def test_cropped_wet_candidates_match_full_filters_at_a_frame_edge(self):
        for ppm in (16,24):
            y,x = np.indices((224,224),'f')
            echo = Echo(ppm,(x+.5)*16/ppm,(y+.5)*16/ppm)
            points = (np.array([17,26,31]),np.array([0,9,17]),np.array([1.4,1.1,1.2]),
                      np.array([[244,163,65],[163,121,78],[200,141,76]],'u1'))
            wet,aperture = (x<72)&(y>68), .5+.45*echo.wave
            full = echo.coverage(points,wet,aperture,echo.image(points))
            self.assertGreater(full[0],0)
            self.assertEqual(echo.coverage(points,wet,aperture),full)

    def test_moving_another_item_cannot_occlude_protected_pixels(self):
        edits = dict(self.edits,protect=['lily'],changes=[dict(id='post',at=[64,119])])
        project, changes = revise(self.base,edits)
        with self.assertRaisesRegex(ValueError,'PROTECTED'):
            build(self.preview,self.base,project,None,edits,changes)


if __name__ == '__main__':
    unittest.main()
