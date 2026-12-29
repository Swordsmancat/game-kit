"""Fixed-view Pixel B water court, authored at 24 pixels per metre."""
from pathlib import Path

import numpy as np

import raster
from render import load_inputs
from selection_query import require
from . import terrace, vegetation
from .export import DEFAULT_LOOK, SKIES, save
from .hints import lamp, measure
from .orchard import CREAM, IVY, LILIES, RED, Orchard
from .painting import WATER, Court, Hall
from .water import export_pool

PPM = 24
TOP = 400


def template(lamp):
    # The pool, boundary walls, park and hanging wisteria belong to the fixed
    # terrain. The two architectural landmarks have their own selectable pixels.
    assets = dict(hall=dict(kind='building', model='hall.glb', recipe='hall.json'),
                  gallery=dict(kind='roof', size=[terrace.LENGTH+2*terrace.END,
                              terrace.DEPTH+2*terrace.OVERHANG, terrace.RIDGE]),
                  lantern=dict(kind='lamp'), ivy=dict(kind='plant', builtin='ivy'),
                  lily=dict(kind='pad', builtin='lily'))
    west = terrace.RECESS if lamp == 'hidden' else terrace.EDGE
    x,_,z = terrace.point(*terrace.GALLERY)
    center = terrace.screen((x+terrace.LENGTH/2,0,z-terrace.DEPTH/2),16)
    objects = [dict(id='west', label='西庭灯', asset='lantern', at=list(west)),
               dict(id='east', label='东庭灯', asset='lantern', at=list(terrace.EAST)),
               dict(id='hall', label='礼堂', asset='hall', at=(terrace.ROOT*16).tolist(), locked=True),
               dict(id='gallery', label='长廊', asset='gallery', at=center.tolist(), locked=True)]
    for asset, label, plants in [('ivy','常春藤',IVY), ('lily','睡莲',LILIES)]:
        for i,(u,v,_) in enumerate(plants, 1):
            objects.append(dict(id=f'{asset}-{i}', label=f'{label} {i}', asset=asset, at=[u,v]))
    return dict(kind='pixel-b/environment-source-v1', id='court', title='镜水庭院',
                width=terrace.WIDTH*PPM, height=terrace.HEIGHT*PPM, ppm=PPM, level=terrace.LEVEL,
                camera='ortho', terrain=dict(kind='court'), assets=assets, objects=objects,
                look=DEFAULT_LOOK.copy())


def validate(source):
    expected = template('edge')
    for key in ('width','height','ppm','camera','level','terrain'):
        require(source[key] == expected[key], key, f'fixed court {expected[key]}')
    assets = source['assets']
    require(assets.keys() == expected['assets'].keys(), 'assets', 'court assets')
    for key, item in expected['assets'].items():
        if key == 'hall':
            hall = assets[key]
            require(type(hall) is dict and hall.keys() == item.keys() and hall['kind'] == 'building',
                    key, 'hall model and recipe')
        else:
            require(assets[key] == item, key, f'court asset {item}')
    objects = {o['id']:o for o in source['objects']}
    require(len(objects) == len(expected['objects']), 'objects', 'one instance of each court object')
    for item in expected['objects']:
        key = item['id']
        require(key in objects and objects[key]['asset'] == item['asset'], key, item['asset'])
        obj = objects[key]
        if item.get('locked'):
            require(obj.get('locked') and obj['at'] == item['at'], key, 'fixed court landmark')
            continue
        u,v = obj['at']
        shore, near = terrace.pool(u)
        if item['asset'] == 'lantern':
            point = terrace.point(u,v)
            require(not (shore <= v < near or terrace.under_roof(point[0],point[2]) or terrace.on_wall(point)),
                    key, 'an open position on the paving')
        elif item['asset'] == 'lily':
            require(shore+terrace.LEVEL*raster.VIEW[1,1]*16 <= v < near, key, 'a position on water')
        else:
            require(min(v-shore, near-v) <= 16, key, 'ivy on the bank or rim')
    require(objects['west']['at'] != objects['east']['at'], 'lamps', 'distinct positions')


def surface(court, pads):
    # R is the projected distance down to each pixel's ground contact.
    # G separates water, exposed stone, shelter, foliage and architecture.
    # B records local details and the air space under the gallery roof.
    y, x = np.ogrid[:court.shape[0], :court.shape[1]]
    solid = court.structure | court.building
    rise = np.where(solid, np.rint(-court.rise * PPM), 0)
    kind = np.zeros(court.shape, 'u1')
    kind[solid] = 5
    kind[court.water] = 1
    kind[court.wet] = 2
    kind[court.shelter] = 3
    kind[court.obstacle] = 4
    tree = court.park & (x < 198) & (y < 352) & ((x < 120) | (y < 292))
    kind[tree] = 6
    np.copyto(rise, 344 - y, where=tree)
    rise[court.obstacle] = 255
    detail = np.zeros(court.shape, 'u1')
    court.hall.stamp(detail, court.hall.door)
    detail[pads] = 2
    start, lip, slope, landing = terrace.gallery_eave(court.ppm)
    edge = lip+slope*(x-start)
    detail[(court.garden.canopy != 255) & (y < edge+court.ppm)] = 3
    detail[court.emitters] = 4
    floor = slope*x+landing+terrace.PLATFORM*raster.VIEW[1,1]*court.ppm
    detail[(x >= start) & (y >= edge) & (y <= floor)] = 255
    return np.dstack((rise.clip(0, 255).astype('u1'), kind, detail))


def plates(out, court, pads):
    court.reflections()
    court.illuminate(0)
    save(out, 'surface', surface(court, pads))
    save(out, 'sun', court.render('sun'))
    fixed = {sky: court.fixed_layers(sky) for sky in SKIES[1:]}
    master = {sky: court.render(sky, fixed=layers) for sky, layers in fixed.items()}
    for sky, image in master.items():
        save(out, sky, image)

    # Re-light before compositing so that wet stone, glass, glints and halo
    # pixels are correct even where both lamps contribute to one pixel.
    for off in (1, 2, 3):
        court.illuminate(off)
        for sky, layers in fixed.items():
            image = court.render(sky, fixed=layers)
            changed = np.any(image != master[sky], axis=2)
            pixels = np.zeros((*court.shape, 4), 'u1')
            pixels[changed, :3] = image[changed]
            pixels[changed, 3] = 255
            save(out, f'{sky}-{off}', pixels)


def pool(out, court, pads, off):
    # Resolve the ray under each lily again. The dry bank and any fixed
    # objects within the basin remain occluders, even when fully surrounded.
    court.obstacle[pads] = False
    court.water[pads] = True
    paths = {}
    court.reflections(paths=paths,inspect=out is None)
    hints = {name:lamp(i,measure(court,paths.get(key)),off)
             for i,(name,key) in enumerate((('west','west'),('east','fixed')))}
    if out is None:
        return None,hints
    x, z = court.x[court.water], court.z[court.water]
    court.inlay = terrace.inlay(x, z)
    s = court.seeds
    glass = (np.maximum(s['lancets'], s['portal']), s['blue'], s['ruby'])
    flowers = pads & np.isin(court.garden.foreground, [CREAM+6, RED+6])
    return export_pool(out, court, WATER, pads, flowers, glass, (s['west'], s['fixed']),
                       [430, 270, 32], top=TOP, inlay=court.inlay),hints


def reflections(court):
    # Choose a surviving ray near each feature's centre. A hidden lamp has no
    # seed, and a foreground lily or stone never receives a water impact.
    targets = []
    def target(y, x):
        if x.size:
            i = np.argmin((x-x.mean())**2 + (y-y.mean())**2)
            targets.append([int(x[i]), int(y[i])])
    seeds = court.seeds
    for key in ('fixed','west'):
        target(*np.nonzero(seeds[key]))
    target(*np.nonzero((seeds['blue']>0) | (seeds['ruby']>0)))
    y,x = np.nonzero(seeds['lancets'])
    for center,_,_,_ in court.hall.eaves:
        bay = abs(x-center) < court.ppm
        target(y[bay],x[bay])
    return targets


def aprons(court):
    # Find an exposed strip of wet paving near the foot of each lamp. The
    # low wall can leave only a narrow ledge, or hide the apron altogether.
    result = []
    for light in court.lights:
        x,_,z = light
        u,v = np.rint(terrace.screen((x,0,z),court.ppm)).astype(int)
        radius = court.ppm
        left,top = max(0,u-radius),max(0,v-radius)
        patch = court.wet[top:v+radius,left:u+radius]
        y,x = np.nonzero(patch)
        if x.size:
            i = np.argmin((x+left-u)**2 + (y+top-v-radius*.43)**2)
            row = patch[y[i]]
            a,b = x[i],x[i]+1
            while a and row[a-1]:
                a -= 1
            while b < len(row) and row[b]:
                b += 1
            result.append([int(left+(a+b)//2),int(top+y[i]),int(min(b-a,32))])
    return result


def _render(out, source, model, recipe, off):
    inputs = load_inputs(model, recipe, None)
    require(inputs[2].openings is not None and 'Foundation_base0' in inputs[0].bounds,
            'hall', 'Vesper Hall foundation and aperture markers')
    positions = {o['id']:o['at'] for o in source['objects']}
    indices = {name:i for i,name in enumerate(positions, 1)}
    lo,hi = inputs[0].bounds['Foundation_base0']
    for key in ('west','east'):
        x,_,z = terrace.point(*positions[key])
        require(not (lo[0] <= x <= hi[0] and lo[2] <= z <= hi[2]), key, 'paving outside the hall')
    hall = Hall(PPM, inputs)
    del inputs
    require(hall.door.sum() > 900, '--model', 'Vesper Hall with its East Portal')
    court = Court(PPM, hall, raster.read_scene(model)[0], positions['west'], positions['east'], indices)
    size = court.shape[::-1]
    original = Orchard(PPM, size, positions, court.basin, indices)
    court.plant(original)
    owners = court.owners
    np.copyto(owners, original.owners, where=court.obstacle)
    visible = np.bincount(owners.ravel(), minlength=len(indices)+1)
    for name,index in indices.items():
        require(visible[index], name, 'visible in the court')
    pads = original.floating
    if out is None:
        _,hints = pool(None, court, pads, off)
        return None,owners,hints
    plates(out, court, pads)
    targets = reflections(court)
    apron = aprons(court)
    water,hints = pool(out, court, pads, off)
    court.plant(vegetation.OrchardLayers(PPM, size, positions, court.basin))
    court.illuminate(0, reflections=False)
    plants = vegetation.export(out, court, original)
    scene = dict(id=source['id'], title=source['title'], width=size[0], height=size[1], ppm=PPM,
                 level=court.level, pool=water, plants=plants,
                 lamps=np.rint(terrace.screen(court.lights,PPM)).astype(int).tolist(),
                 aprons=apron, reflections=targets, flag=[343, 23, 356, 35, 345],
                 petals=[[741, 153, 12, 4], [126, 177, 94, 3]],
                 eaves=[terrace.gallery_eave(PPM), *hall.eaves])
    return scene, owners, hints


def build(out: Path | None, source: dict, root: Path, off: int) -> tuple[dict | None, np.ndarray, dict]:
    asset = source['assets']['hall']
    return _render(out, source, root/asset['model'], root/asset['recipe'], off)
