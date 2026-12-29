"""Export the water before wave sampling, including the bed hidden under pads."""
import json

import numpy as np
from scipy.ndimage import (binary_fill_holes, distance_transform_edt, find_objects,
                           gaussian_filter, label, maximum_filter, uniform_filter1d)
from PIL import Image

from plates import Layers, Hall, PPM, ROOT_DIR, load_hall
from painting import WATER
from orchard import CREAM, RED

OUT = ROOT_DIR / 'test-results/moon-sun-motion/art'
TOP = 400


def write(key, values):
    Image.fromarray(values[TOP:].round().clip(0, 255).astype('u1')).save(OUT / f'pool-{key}.png')


def radiance(seed):
    # Broaden the unobstructed projected seeds before any time-dependent
    # sampling. Keep the long faint tails even when the window core splits.
    mark = maximum_filter(seed, (4, 3))
    core = gaussian_filter(mark, (1.8, .81))
    streak = maximum_filter(mark, (14, 3))
    haze = gaussian_filter(streak, (9, 4.2))
    tail = uniform_filter1d(core, 32, axis=0)
    return (.73*core + .39*streak + .4*tail + .34*haze)*158


def export():
    OUT.mkdir(parents=True, exist_ok=True)
    data, mesh = load_hall()
    court = Layers(PPM, Hall(PPM, data), mesh)
    mirror = court.mirror
    pads = binary_fill_holes(court.water) & ~court.water
    assert np.all(court.obstacle[pads]) and not court.water[:TOP].any()
    groups, total = label(pads, np.ones((3, 3)))
    assert total > 0
    leaves = [[x.start, y.start, x.stop, y.stop] for y, x in find_objects(groups)]
    # The game's original mask keeps only visible receivers. Re-open the
    # underlying pool when exporting reflection rays and contacts for motion.
    court.obstacle[pads] = False
    court.water[pads] = True
    court.reflections(court.world)
    wet = court.water
    x, z = court.x[wet], court.z[wet]
    dx, dz = abs(x/1.92 % 1-.5), abs(z/1.92 % 1-.5)
    court.inlay = np.where((dx > .476) | (dz > .46), -1., np.where(dx+dz < .214, .91, 0))
    u, v = court.u[wet], court.v[wet]
    edge = v-court.waterline[wet]
    shade = np.clip(1-edge/25, 0, 1)+np.clip(1-(court.landing[wet]-v)/24, 0, 1)
    tone = 3.72+.63*np.sin(u*.048+np.sin(v*.059))+.42*np.sin(.031*v-.02*u)
    tone -= shade*1.99+(edge < 6)*.867
    bed = np.zeros((*court.shape, 3), 'f')
    bed[wet, 0] = np.clip(tone*40+38, 1, 255)
    bed[wet, 1] = np.minimum(255, distance_transform_edt(wet)[wet]*13)
    bed[wet, 2] = 128+court.inlay*127
    write('bed', bed)

    # Mirror.ambient's original unbroken source, with no glass light or rain
    # in the albedo. The ray behind a quay ends on masonry, never on glass.
    court.rain.fill(0)
    wall = mirror.wall[wet]
    solid = mirror.geometry[wet]
    elevation = np.where(solid, mirror.height[wet], 0)
    original = mirror.rows[wet]-2*(elevation-court.level)*mirror.cos*PPM
    row = np.rint(np.where(wall, mirror.wall_rows[wet], original)).astype('i').clip(0, len(wet)-1)
    col = np.nonzero(wet)[1]
    visible = wall | (solid & ~wet[row, col] & ~court.obstacle[row, col])
    palette = {}
    for sky, colors in WATER.items():
        src = court.render(sky, reflections=False, stone=False, power=False)
        dark = np.zeros_like(src)
        dark[wet] = src[row, col]*visible[:, None]
        write(sky, dark)
        palette[sky] = list(bytes.fromhex(colors))

    s = court.seeds
    glass = np.dstack([radiance(np.maximum(s['lancets'], s['portal'])),
                       radiance(s['blue']), radiance(s['ruby'])])
    blooms = pads & np.isin(court.garden.foreground, [CREAM+6, RED+6])
    lamps = np.dstack([radiance(s['west']), radiance(s['fixed']), groups+128*blooms])
    glass[~wet | mirror.wall] = 0
    lamps[~wet | mirror.wall, :2] = 0
    write('glass', glass)
    write('lamps', lamps)
    # Independent periodic height fields. The two wind directions meet in
    # the runtime; no seam, scrolling colour, or animated screen-space grain.
    rng = np.random.default_rng(2718)
    def sea(length, width):
        band = gaussian_filter(rng.normal(size=(256, 512)), (width, length), mode='wrap')
        return band / band.std()
    slopes = np.dstack([sea(22, 2.2), sea(10, .86), sea(5, .44)])
    Image.fromarray(np.clip(128+slopes*42, 0, 255).astype('u1')).save(OUT/'pool-waves.png')
    stats = dict(top=TOP, leaves=leaves, palette=palette)
    (OUT / 'pool.json').write_text(json.dumps(stats), encoding='utf8')
    print('Unbroken pool', int(wet.sum()), 'pixels,', len(leaves), 'floating groups,',
          int(visible.sum()), 'unlit rays, west/east peaks', lamps.max(axis=(0, 1))[:2])


if __name__ == '__main__':
    export()
