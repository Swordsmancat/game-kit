"""python -B experiments/moon-sun/waters/court/build.py (Pillow, numpy, scipy, Node)"""
from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from PIL import Image

from painting import Court, Hall, MODEL, NIGHT, PIPE, RECIPE, ROOT_DIR, load_hall, t
from reflections import count, mix, sources
from fourth.canal.build import Canal
import bridge

OUT = ROOT_DIR/'test-results/moon-sun-waters/court'
ARCHIVE = ROOT_DIR/'test-results/moon-sun-ripples/canal'
DENSITIES = (16,24)
SKIES = ('sun','rain','after','night')
LEGEND = {'water':'#18becf','wet':'#49e3a4','echo':'#ffd15e','solid':'#c353ac','shelter':'#ed854d'}


def delta(a,b):
    return np.any(a!=b,axis=2)


def save(image,name,ppm):
    Image.fromarray(image).save(OUT/f'{name}-{ppm}.png')


def layers(scene,night):
    ppm = scene.ppm
    dry = scene.render('night',stone=False)
    off = scene.render('night',power=False)
    clear = scene.render('night',reflections=False)
    save(dry,'dry',ppm)
    save(off,'unlit',ppm)
    save(clear,'clear',ppm)
    wet,lights,reflected = delta(night,dry),delta(night,off),delta(night,clear)
    lit = lights & scene.water
    mask = mix(night,[16,16,29],.546)
    solid = scene.structure | scene.wall | scene.obstacle
    for name,region in [('solid',solid),('water',scene.water),('wet',scene.wet),('shelter',scene.shelter),('echo',lit)]:
        mask[region] = mix(mask[region],list(bytes.fromhex(LEGEND[name][1:])),.94 if name=='echo' else .77)
    save(mask,'mask',ppm)
    metrics = dict(visibleWater=count(scene.water),wetPaving=count(scene.wet),underCover=count(scene.shelter),
                   dryWetPixels=count(wet),dryWetOutside=count(wet&~scene.wet),dryWetUnderCover=count(wet&scene.shelter),
                   rainUnderCover=count((scene.rain>0)&scene.shelter),waterEcho=count(reflected),
                   echoesOutside=count(reflected&~scene.water),onOffWater=count(lit),onOffPaving=count(lights&scene.wet),
                   architectureWater=count(reflected&~lights),changedEmitters=count(lights&scene.emitters),
                   hotEmittersOff=count(scene.emitters&(off[:,:,0]>189)),rainOnWater=count((scene.rain>0)&scene.water))
    assert not any(metrics[k] for k in ('dryWetOutside','dryWetUnderCover','rainUnderCover','echoesOutside','hotEmittersOff')),metrics
    assert all(metrics[k] for k in ('underCover','dryWetPixels','onOffWater','onOffPaving','architectureWater','rainOnWater'))
    return metrics


def center(mask):
    y,x = np.nonzero(mask)
    return [round(float(x.mean()),3),round(float(y.mean()),3)]


def revision(scene,night,mesh):
    ppm = scene.ppm
    changed = Court(ppm,scene.hall,mesh,t.RECESS)
    moved = changed.render('night')
    save(moved,'moved',ppm)
    differences = delta(night,moved)
    visible = scene.mirror.glints(scene.seeds['west'],'night')>.16
    fixed = scene.mirror.glints(scene.seeds['fixed'],'night')>.16
    hidden = changed.mirror.glints(changed.seeds['west'],'night')
    before = scene.mirror.evidence['west']
    after = changed.mirror.evidence['west']
    stats = dict(fromGround16=t.EDGE,toGround16=t.RECESS,fromWorld=t.point(*t.EDGE).tolist(),toWorld=t.point(*t.RECESS).tolist(),
                 before=before,after=after,sourceCenterPx=center(scene.west),movedSourceCenterPx=center(changed.west),
                 westWater=count(visible),westWaterCenterPx=center(visible),westChanged=count(visible&differences),
                 movedWater=count(hidden),fixedWater=count(fixed),fixedCenterPx=center(fixed),
                 fixedWaterChanged=count(fixed&differences),fixedLampChanged=count(scene.fixed&differences),
                 hallChanged=count(scene.building&differences),shelterChanged=count(scene.shelter&differences),
                 visibleWaterMaskChanged=count(scene.water!=changed.water),
                 otherSeedsChanged={k:count(scene.seeds[k]!=changed.seeds[k]) for k in scene.seeds if k!='west'})
    assert after['samples'] and after['clear']==0 and after['samples']==after['behindLowWall'],stats
    assert before['clear'] and stats['westChanged'] and stats['fixedWater']
    assert not any(stats['otherSeedsChanged'].values())
    assert not any(stats[k] for k in ('movedWater','fixedWaterChanged','fixedLampChanged','hallChanged','shelterChanged','visibleWaterMaskChanged')),stats
    del changed
    restored = Court(ppm,scene.hall,mesh,t.EDGE)
    stats['restoredChanged'] = count(delta(night,restored.render('night')))
    assert stats['restoredChanged']==0
    return stats


def water_level(scene,mesh):
    # Change only the water elevation. The surveyed marker is the fixed east
    # lantern, beyond the parapet and well clear of the opposite lip.
    lower = Court(scene.ppm,scene.hall,mesh,level=t.LEVEL-.25)
    # Rounded rows can change mesh visibility and merge coincident samples.
    # Track every candidate first, then account for the visible subset.
    start = scene.mirror.evidence['fixed']['projectedCenterPx']
    end = lower.mirror.evidence['fixed']['projectedCenterPx']
    expected = 2*(scene.level-lower.level)*np.cos(np.deg2rad(30))*scene.ppm
    stats = dict(original=scene.level,lowered=round(lower.level,3),fixedCenterPx=start,loweredCenterPx=end,
                 footprintPx=center(scene.seeds['fixed']),loweredFootprintPx=center(lower.seeds['fixed']),
                 loweredLamp=lower.mirror.evidence['fixed'],
                 predictedShiftPx=round(float(expected),3),actualShiftPx=round(end[1]-start[1],3),
                 waterMaskChanged=count(scene.water!=lower.water),sourceChanged=count(scene.fixed!=lower.fixed),
                 hallMaskChanged=count(scene.building!=lower.building))
    assert stats['waterMaskChanged'] and stats['sourceChanged']==stats['hallMaskChanged']==0
    assert abs(stats['actualShiftPx']-expected)<1 and start[0]==end[0],stats
    assert abs(stats['loweredFootprintPx'][1]-stats['footprintPx'][1]-expected)<1,stats
    for plate in (scene,lower):
        hits = plate.mirror.evidence['fixed']
        assert hits['samples']==hits['clear']+hits['behindMesh'] and hits['clear']>0
        assert not (plate.seeds['fixed'].any(axis=0)&~plate.fixed.any(axis=0)).any()
    return stats


def plates(ppm,hall,mesh):
    scene = Court(ppm,hall,mesh)
    weather = {}
    for state in SKIES:
        frame = scene.render(state)
        save(frame,state,ppm)
        if state=='sun':
            sun = frame
        else:
            changed = delta(frame,sun)
            weather[state] = {'vsSunWater':count(changed&scene.water),'vsSunStone':count(changed&scene.wet)}
            assert all(weather[state].values())
    figures = layers(scene,frame)
    assert all(scene.mirror.evidence[key]['clear'] for key in ('ruby','blue','lancets','fixed','west'))
    figures.update(size=list(scene.shape[::-1]),mirror=scene.mirror.evidence,weather=weather,
                   level=water_level(scene,mesh),move=revision(scene,frame,mesh))
    print(ppm,'court',figures['visibleWater'],'water pixels;',figures['move']['after']['behindLowWall'],'blocked;',
          figures['move']['restoredChanged'],'changed after restoration',flush=True)
    return figures


def regression():
    inputs = dict(sources(PIPE))
    results = {}
    with TemporaryDirectory(prefix='canal-',dir=OUT) as tmp:
        for ppm in DENSITIES:
            scene = Canal(ppm,inputs)
            changes = {}
            for state in SKIES:
                for first in (False,True):
                    name = ('first-' if first else '')+f'{state}-{ppm}.png'
                    path = Path(tmp)/name
                    Image.fromarray(scene.render(state,first=first)).save(path)
                    with Image.open(path) as fresh, Image.open(ARCHIVE/name) as old:
                        assert old.size==fresh.size and old.mode==fresh.mode=='RGB'
                        changes[name] = count(delta(np.asarray(fresh),np.asarray(old)))
                    assert changes[name]==0, (name,changes[name])
            results[str(ppm)] = changes
            print('canal RGB differences',changes,flush=True)
            del scene
    return results


def main():
    OUT.mkdir(parents=True,exist_ok=True)
    data,mesh = load_hall()
    results = {str(ppm):plates(ppm,Hall(ppm,data),mesh) for ppm in DENSITIES}
    del data,mesh
    report = dict(command='python -B experiments/moon-sun/waters/court/build.py',
        sources={p.relative_to(ROOT_DIR).as_posix():sha256(p.read_bytes()).hexdigest() for p in (MODEL,RECIPE,NIGHT)},
        camera=dict(projectedMetres=[t.WIDTH,t.HEIGHT],originMetres=t.ROOT.tolist(),elevationDegrees=30,azimuthDegrees=45),
        legend=LEGEND,densities=results,
        canal=dict(reference=ARCHIVE.relative_to(ROOT_DIR).as_posix(),level=bridge.WATER,rgbDifferences=regression()),
        methods={
            'sources':'Sculta Vesper Hall academy.glb with Pixel B hall.json and hall-night.json, world-space material votes independently at 16/24 px/m. Original raised gallery, lanterns, walls and plantings. PixelFX weather/rain foreground.',
            'water':'Same Mirror, Echo, waves, flood, Paving, fragments and rain passes as canal. Reflected-eye depth includes the hall, walls and lamps. Visible emitting points only. Painted wave spread and unlit screen-space architecture, not full radiance or a fluid simulation.',
            'mirror':'Errors compare rounded pre-wave rows to independently reflected world positions. behindLowWall counts candidates on open water occluded by parapet faces. firstErrorPx is the legacy estimate for comparison only.',
            'move':'Only west lantern ground anchor changed. Fixed and west footprints use isolated glints >0.16. movedWater counts all nonzero isolated glints. Final-frame comparisons are RGB, including the cold rebuild with the original anchor.',
            'level':'Change water level only. Compare mean rounded east lamp sample row and visible footprint centroid against twice the change times cos(30 deg) and native pixels/metre. Reflected mesh depth may reject a different subset after row rounding.',
            'dry':'Rainy night without wet paving seal or wet stone reflections. Rain and water remain. Shelter is the up-facing gallery platform within the vertical roof footprint.',
            'unlit':'Rainy night without powered panes, fixtures, warm spill or reflected light. Unlit architecture remains in water.',
            'clear':'Rainy night without either architectural or luminous water reflections. Paving, wave texture, rain and direct light remain.',
            'mask':'Visible pool, exposed stone, covered floor, walls/props/foreground. Gold marks the final pool RGB difference with the lights off.',
            'canal':'Both original and revised plates rendered from sources into a temporary directory, decoded and compared to the read-only archive. Counts are differing RGB pixels.'})
    (OUT/'evidence.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf8')


if __name__=='__main__':
    main()
