"""python -B experiments/moon-sun/third/street/build.py"""
import hashlib
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
OUT = ROOT/'test-results/moon-sun-third/street'
APPROVED = HERE.parents[1]/'selected/book'
PIPE = ROOT/'tools/asset-pipelines/pixel-b'
sys.path.insert(0,str(PIPE))

from apertures import measure
from looks import LIGHT
from night_paint import GLASS, PRESETS
from paint import Grid, colorize
from pixel_selection import Pixels, bind_selections
import raster
from render import load_finish

import avenue
import horology


RULES = bind_selections([{**PRESETS[key],'style':{}} for key in ('glass','returns','entry')])
MINT = dict(zip(GLASS,[34,35,37,38,45,46,47]))


def count(mask):
    return int(np.count_nonzero(mask))


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def remap(src,mask,ramp):
    lut = np.arange(256,dtype='u1')
    for i,j in ramp.items():
        lut[i] = j
    result = src.copy()
    result[mask] = lut[src[mask]]
    return result


def from_nodes(grid,*groups):
    return np.array([name.startswith(groups) for name in grid.names])[grid.node] & ~grid.edge[0] & ~grid.edge[1]


def projected(grid,mesh,groups):
    # Counterfactual visibility by rasterising the selected solids alone, at pixel centres.
    tris,normals,ids,names = mesh[:4]
    selected = np.array([name.startswith(groups) for name in names])[ids]
    face = np.flatnonzero(selected)
    h,w = grid.node.shape
    depth,_ = raster.raster(tris[face],normals[face],raster.VIEW,grid.ppm,w,h,
                                (raster.OX*grid.ppm,raster.OY*grid.ppm))
    return (depth>-100)&(grid.depth>depth+.035)&~from_nodes(grid,*groups)


def clear_rays(pos,source,obstacles):
    # Segment vs solid slabs. Arrays contain only potential receiving surfaces.
    blocked = np.zeros(len(pos),bool)
    direction = np.asarray(source)-pos
    direction[direction==0] = 1.e-10
    for lo,hi in obstacles:
        near,far = (lo-pos)/direction,(hi-pos)/direction
        start = np.maximum(.001,np.minimum(near,far).max(axis=1))
        end = np.minimum(.999,np.maximum(near,far).min(axis=1))
        blocked |= start<end
    return ~blocked


def power(grid,marker,mesh,bounds):
    # Physical lamp energy, material emission and the three approved aperture treatments
    # are separate. Grid.indices(windows=0,lamps=0) alone still emits bright glass.
    view = Pixels(grid,'clock',marker)
    daylight = grid.indices(False)
    day,empty = view.resolve(RULES,'day',LIGHT,daylight)
    assert not any(m.any() for m in empty.values()) and np.array_equal(day,daylight)
    base = grid.indices(True,lamps=0,windows=0)
    live = grid.indices(True)
    shafts = from_nodes(grid,'Lamp') & grid.material('lamp')
    glazing = from_nodes(grid,*(b.group for b in marker.bays)) & grid.material('aqua','amber')
    inactive = base.copy()
    inactive[glazing] = np.where(grid.material('amber')[glazing],35,33)
    inactive[shafts] = np.where(grid.normal[shafts,1]>.1,21,19)
    # Clamp the built-in camera-space window wash to receiving material on the same facade.
    # Direct spill from the two lanterns is additionally clipped by the porch piers.
    receivers = from_nodes(grid,marker.portal,'Porch_','Stone_','Lamp','Arcade_','Main_',*(b.group for b in marker.bays))
    x,y,z = grid.world.transpose(2,0,1)
    receivers &= (y<4.41) & (((x>5.036)&(abs(z)<4.02))|((z>4.02)&(abs(x)<6.19)))
    receivers |= shafts | glazing
    obstacles = [b for name,b in bounds.items() if name.startswith('Porch_') and name.endswith(('column','foot','shoe','sign'))]
    near = receivers & (x>6.08)&(abs(z)<4.02)
    pos = grid.world[near]
    lamp = np.asarray(grid.finish.lights)[(pos[:,2]>0).astype(int)]
    receivers[near] = clear_rays(pos,lamp,obstacles)
    ordinary = np.where(receivers,live,inactive)
    lit,masks = view.resolve(RULES,'night',LIGHT,ordinary)
    glass,returns,entry = (masks['night-'+name] for name in ('glass','returns','entry'))
    # Clear the portal fan against its own lamp-independent source, including the treads.
    floor = entry & (grid.normal[:,:,1]>.6) & (x>6.05)
    source = [marker.depth+.09,marker.bottom+1.38,marker.center]
    shadow = floor.copy()
    shadow[floor] = ~clear_rays(grid.world[floor],source,obstacles)
    lit[shadow] = inactive[shadow]
    entry = entry & ~shadow
    # Patinated cupola, deep fired-clay main slope. Only the slope's tile indices change.
    tiles = grid.tiles()
    clay = dict(zip([16,32,33,34,35,36,37,38,39,46],[0,1,48,49,50,51,52,58,59,60]))
    day,ordinary,lit,inactive = (remap(plate,tiles,clay) for plate in (day,ordinary,lit,inactive))
    # Blue enamel catches sky rather than emitting at closing time. Dial and ornament stay fixed.
    enamel = from_nodes(grid,'Dial_face')
    for plate in (ordinary,lit,inactive):
        plate[enamel] = np.where(plate[enamel]>=54,21,34)
    bays = sorted(marker.bays,key=lambda item:item.center)
    assert len(bays)==3 and len({bay.center for bay in bays})==3
    middle = bays[1]
    assert glazing[glass].all()
    pane = glass & from_nodes(grid,middle.group)
    mint = remap(lit,pane,MINT)
    reverse = remap(mint,pane,{v:k for k,v in MINT.items()})
    assert pane.any() and np.array_equal(lit,reverse) and np.array_equal(mint!=lit,pane)
    glass_groups = tuple(middle.group+n for n in ('light','lozenge','quarry'))
    occluded = projected(grid,mesh,glass_groups) & ~pane
    pier = occluded & from_nodes(grid,'Arcade_')
    door_block = projected(grid,mesh,(marker.portal+'plank',)) & from_nodes(grid,'Porch_','Lamp')
    protected = from_nodes(grid,'Tower_','Clock','Cupola_','Chimney_','Slope_','Dial_face')
    steps = from_nodes(grid,marker.portal+'step',marker.portal+'edge') & entry
    assert not ((lit!=inactive)&protected).any()
    assert all(mask.any() for mask in (pier,door_block,entry,steps,returns,shafts,shadow))
    assert set(inactive[shafts])<={19,21} and not (inactive[shadow]!=lit[shadow]).any()
    report = dict(
        apertureCentersMetres=[round(float(b.center),3) for b in bays],
        paneGroup=middle.group,glassByBay=[count(glass & from_nodes(grid,b.group)) for b in bays],
        projectedMiddleHiddenByNearerSurfaces=count(occluded),middleHiddenByArcade=count(pier),
        projectedDoorBehindPorchOrLamp=count(door_block),doorInKeyShadow=count(from_nodes(grid,marker.portal+'plank') & (grid.sun<.04)),
        returns=count(returns),entry=count(entry),entryTopSteps=count(steps),floorScreenedFromPortal=count(shadow),
        screenedFloorChanges=count(shadow & (inactive!=lit)),
        openToClosedStepChanges=count(steps & (lit!=inactive)),visibleLampCores=count(shafts),
        coresStillEmittingWithOnlyNightPaintRemoved=count(shafts & (ordinary!=inactive)),
        baseIlluminationBeyondEmitters=count(~(shafts|glazing) & (ordinary!=inactive)),
        unpoweredHotCores=count(shafts & np.isin(inactive,[60,61,62,63])),
        remainingGlassEmitters=count(glazing & np.isin(inactive,GLASS)),
        coveredPaneChanges=count(occluded & (mint!=lit)),undoChanges=count(lit!=reverse),
        dayNightReceiverChanges=count(daylight!=view.resolve(RULES,'day',LIGHT,daylight)[0]),
        preservedTowerRoofChimneyPixels=count(protected),protectedPowerChanges=count(protected & (lit!=inactive)))
    return dict(day=day,open=lit,closed=inactive,pane=mint),report,pane,entry,pier,door_block,shadow,obstacles


def sunset(day,night):
    # Shared dusk palette, with illuminated windows and warm bulbs reaching their night tones first.
    rgba = np.array(day)
    rgb = np.asarray(day)[:,:,:3]
    after = np.asarray(night)[:,:,:3]
    windows = ((after[:,:,0]>190)&(after[:,:,1]>112))|((after[:,:,1]>198)&(after[:,:,2]>159))
    twilight = rgb*[.571,.424,.388]+after*[.647,.55,.655]
    rgba[:,:,:3] = np.where(windows[:,:,None],after,np.rint(twilight).clip(0,255))
    return Image.fromarray(rgba)


def place(frame,origin,sprite):
    x,y = origin
    h,w = sprite.shape[:2]
    off = max(0,-y)
    layer = frame[y+off:y+h,x:x+w]
    layer[...] = sprite[off:off+len(layer)]
    return frame


def spill(pos,source,obstacles,run,width):
    dist = pos[:,0]-source[0]
    side = np.abs(pos[:,2]-source[2])
    weight = np.clip((width+.247*dist-side)/(.24+.135*dist),0,1)*np.clip((run-dist)*.57,0,1)
    weight[dist<0] = 0
    active = weight>0
    weight[active] *= clear_rays(pos[active],source,obstacles)
    return np.rint(weight*5).astype('u1')


def ground_light(board,x,z,visible,ppm,marker,obstacles):
    # These are only extensions of the two entry fans onto the paving beyond their plinths.
    # Use the geometry of the approved book portal rather than its sprite bounding box.
    positions = np.column_stack((x[visible],np.zeros(count(visible)),z[visible]))
    book_source = [5.85,1.74,0.]
    gate = [marker.depth+.09,marker.bottom+1.38,marker.center]
    book = spill(positions,book_source,[],5.79,1.056)
    clock = spill(positions-avenue.SHOP,gate,obstacles,5.12,marker.half_span)
    assert not (book*clock).any()
    def version(level):
        strength = np.zeros(board.shape,'u1')
        strength[visible] = level
        return strength
    return version(book),version(clock)


def render(ppm,src,openings,finish,mesh,book_mesh):
    grid = Grid(src,ppm,finish)
    states,proof,pane,entry,pier,door_block,screened,obstacles = power(grid,openings,mesh,src.bounds)
    board,x,z,visible,shadow = avenue.streetscape(ppm,book_mesh,mesh[0])
    book_light,clock_light = ground_light(board,x,z,visible,ppm,openings,obstacles)
    shape = board.shape
    stamp = np.array([raster.OX,raster.OY])
    left = np.rint((avenue.ORIGIN-stamp)*ppm).astype(int)
    right = np.rint((avenue.ORIGIN+avenue.SHOP @ raster.VIEW[:2].T-stamp)*ppm).astype(int)
    def embed(pixels,origin=right):
        return place(np.zeros((*shape,*pixels.shape[2:]),pixels.dtype),origin,pixels)
    anchors = {}
    for when in ['day','night']:
        anchors[when] = Image.open(APPROVED/f'shop-{when}-{ppm}.png').convert('RGBA')
    anchors['dusk'] = sunset(anchors['day'],anchors['night'])
    shop = {key:colorize(indices) for key,indices in states.items()}
    shop['dusk'] = sunset(shop['day'],shop['open'])
    book_mask = embed(np.asarray(anchors['night'])[:,:,3]>0,left)
    clock_mask = embed(~grid.edge[0])
    assert not (book_mask&clock_mask).any()
    bare = ~(book_mask|clock_mask)
    street = {}
    for period in ['day','dusk','night']:
        image = avenue.draw(board,period)
        if period!='day':
            area = book_light>0
            weight = book_light[area,None]*(.082 if period=='dusk' else .123)
            image[area] = np.rint(image[area]*(1-weight)+weight*[221,137,75])
        street[period] = image
    frames = {}
    for key in ('day','dusk','open','closed','pane'):
        period = key if key in ['day','dusk'] else 'night'
        frame = street[period].copy()
        if key not in ('day','closed'):
            area = clock_light>0
            weight = clock_light[area,None]*(.076 if period=='dusk' else .113)
            frame[area] = np.rint(frame[area]*(1-weight)+weight*[211,124,65])
        for anchor,origin,mask in [(anchors[period],left,book_mask),(shop[key],right,clock_mask)]:
            yy,xx = np.where(mask)
            frame[yy,xx] = np.asarray(anchor)[yy-origin[1],xx-origin[0],:3]
        frames[key] = frame
        Image.fromarray(frame).save(OUT/f'{key}-{ppm}.png')
    # Three display circuits beside a separate, still-operating doorway. Each circuit
    # owns the visible family including its jamb, sill, display and glass, never a
    # rectangle cut from the output. Foreground piers and entrance light stay lit.
    circuits = [embed(from_nodes(grid,b.group)) for b in sorted(openings.bays,key=lambda b:b.center)]
    assert all(c.any() for c in circuits) and not (sum(circuits)>1).any()
    assert all(not (c & (book_mask | embed(entry) | embed(pier))).any() for c in circuits)
    assert not (embed(pane) & ~circuits[1]).any()
    counts = []
    for off in range(1,8):
        area = np.logical_or.reduce([c for i,c in enumerate(circuits) if off & (1<<i)])
        mix = frames['open'].copy()
        mix[area] = frames['closed'][area]
        edits = np.any(mix!=frames['open'],axis=2)
        assert not (edits & ~area).any() and edits.any()
        counts.append(count(edits))
        assert counts[-1] == sum(counts[(1<<i)-1] for i in range(3) if off & (1<<i))
        Image.fromarray(mix).save(OUT/f'windows-{off}-{ppm}.png')
    proof['displayCircuits'] = dict(order='left to right; one bit per unlit bay',changedFromOpen=counts)
    delta = np.any(frames['pane']!=frames['open'],axis=2)
    shut = np.any(frames['closed']!=frames['open'],axis=2)
    assert np.array_equal(delta,embed(pane))
    assert not (shut & (book_mask | (bare & (clock_light==0)))).any()
    assert (bare & (clock_light>0)).any() and (bare & (book_light>0)).any()
    diff = np.zeros((*shape,4),'u1')
    diff[delta] = [115,255,222,255]
    Image.fromarray(diff).save(OUT/f'diff-{ppm}.png')
    # Transparent evidence overlays. Gold marks accepted entry faces, violet nearer solids.
    proof_map = np.zeros_like(diff)
    proof_map[embed(entry)] = [255,200,74,255]
    proof_map[embed(pier|door_block)] = [204,122,248,255]
    proof_map[embed(screened)] = [84,127,240,255]
    proof_map[bare & (clock_light>0)] = [240,128,85,255]
    proof_map[delta] = [115,255,222,255]
    Image.fromarray(proof_map).save(OUT/f'receivers-{ppm}.png')
    anchor_delta = {}
    for period,key in [('day','day'),('night','open'),('night','closed'),('night','pane')]:
        original = np.asarray(anchors[period])
        yy,xx = np.where(original[:,:,3]>0)
        anchor_delta[key] = count(np.any(original[yy,xx,:3]!=frames[key][yy+left[1],xx+left[0]],axis=1))
    assert not any(anchor_delta.values())
    return dict(size=list(shape[::-1]),detailCrop=[int(v*ppm/16) for v in [360,135,180,155]],
                paneBox=Image.fromarray(delta).getbbox(),paneChanged=count(delta),outsidePaneChanged=count(delta & ~embed(pane)),
                closedChanged=count(shut),unrelatedStreetChanged=count(shut&bare&(clock_light==0)),
                approvedBookPixels=count(book_mask),approvedBookChanged=anchor_delta,buildingShadowsOnStreet=count(bare & visible & shadow),
                bookPavingSpill=count(bare & (book_light>0)),clockPavingSpill=count(bare & (clock_light>0)),
                extinguishedClockPavingPixels=count(shut & bare),**proof)


def main():
    OUT.mkdir(parents=True,exist_ok=True)
    book = raster.read_scene(PIPE/'shop.glb')
    model = horology.shop()
    model.glb(OUT/'clock.glb',book[-1])
    data = horology.finish(load_finish(PIPE/'shop.json').pigments)
    (OUT/'clock.json').write_text(json.dumps(data,indent=2)+'\n',encoding='utf8')
    finish = load_finish(OUT/'clock.json')
    src = raster.Surface(OUT/'clock.glb',with_bounds=True)
    openings = measure(src,finish,finish.night)
    mesh = raster.read_scene(OUT/'clock.glb')
    evidence = dict(camera={'azimuth':45,'elevation':30,'units':'metres, Y up'},
                    nightReceivers=list(RULES),middlePaneRamp=MINT,
                    method='Pixel B Surface / Grid / apertures-v1 / night-v1. Local power and occlusion gates. Dusk uses a separate day/night colour mix.',
                    assets={str(p.relative_to(ROOT).as_posix()):sha(p) for p in [PIPE/'shop.glb',PIPE/'shop.json',OUT/'clock.glb',OUT/'clock.json',*sorted(APPROVED.glob('shop-*.png'))]})
    for ppm in (16,24):
        evidence[str(ppm)] = render(ppm,src,openings,finish,mesh,book[0])
        print(ppm,json.dumps(evidence[str(ppm)],indent=2))
    (OUT/'evidence.json').write_text(json.dumps(evidence,indent=2)+'\n',encoding='utf8')


if __name__=='__main__':
    main()
