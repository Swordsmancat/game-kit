"""Fixed-view Pixel B water court, authored at 24 pixels per metre."""
from pathlib import Path

import numpy as np

import raster
from render import load_inputs
from selection_query import require
from . import terrace, vegetation
from .export import SKIES, save
from .orchard import CREAM, RED, Orchard
from .painting import WATER, Court, Hall
from .water import export_pool

PPM = 24
TOP = 400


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
    detail[court.obstacle & (x > 690) & (y < 141+(x-737)*.5)] = 3
    detail[court.emitters] = 4
    detail[(x >= 710) & (y >= .5*x-233) & (y <= .5*x-109)] = 255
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


def pool(out, court, pads):
    # Resolve the ray under each lily again. The dry bank and any fixed
    # objects within the basin remain occluders, even when fully surrounded.
    court.obstacle[pads] = False
    court.water[pads] = True
    court.reflections()
    x, z = court.x[court.water], court.z[court.water]
    court.inlay = terrace.inlay(x, z)
    s = court.seeds
    glass = (np.maximum(s['lancets'], s['portal']), s['blue'], s['ruby'])
    flowers = pads & np.isin(court.garden.foreground, [CREAM+6, RED+6])
    return export_pool(out, court, WATER, pads, flowers, glass, (s['west'], s['fixed']),
                       [430, 270, 32], top=TOP, inlay=court.inlay)


def produce(out: Path, model: Path | None, lamp: str) -> dict:
    require(model is not None, '--model', 'the Vesper Hall GLB for the water court')
    recipe = raster.HOME / 'hall.json'
    hall = Hall(PPM, load_inputs(model, recipe, None))
    require(hall.door.sum() > 900, '--model', 'Vesper Hall with its East Portal')
    hidden = lamp == 'hidden'
    west = terrace.RECESS if hidden else terrace.EDGE
    court = Court(PPM, hall, raster.read_scene(model)[0], west)
    height, width = court.shape
    original = Orchard(PPM, (width, height))
    court.plant(original)
    pads = original.floating & court.basin
    plates(out, court, pads)
    water = pool(out, court, pads)

    court.plant(vegetation.OrchardLayers(PPM, (width, height)))
    court.illuminate(0, reflections=False)
    plants = vegetation.export(out, court, original)
    # Prioritize rain impacts on exposed highlights. The western light still
    # glows behind the parapet, but there is no longer a reflected target.
    targets = [[809, 520]]
    if not hidden:
        targets.append([245, 490])
    targets.extend([[605, 607], [372, 522], [435, 560], [501, 588]])
    return dict(id='court', title='镜水庭院', width=width, height=height, ppm=PPM,
                level=court.level, pool=water, plants=plants,
                lamps=[[165, 323] if hidden else [252, 350], [822, 381]],
                aprons=[[185, 370, 12] if hidden else [254, 420, 18], [810, 449, 32]],
                reflections=targets, flag=[343, 23, 356, 35, 345],
                petals=[[741, 153, 12, 4], [126, 177, 94, 3]],
                eaves=[[709, 123, .5, -87], [370, 242, .5, 211],
                       [431, 272, .5, 211], [502, 307, .5, 211]])
