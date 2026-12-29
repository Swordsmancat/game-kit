"""Build 24 px/m playable layers from the accepted Pixel B court, without touching the folio."""
import json
from pathlib import Path
import subprocess
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'waters/court'))
from painting import Court, Hall, Grid, load_hall, raster, t, ROOT_DIR
from reflections import samples

OUT = ROOT_DIR / 'test-results/moon-sun-stroll/art'
PPM = 24
RATIO = PPM / 16
ORIGIN = t.ROOT * PPM
COS = -raster.VIEW[1, 1]


def point(x, z, origin=ORIGIN):
    return (origin + PPM * (raster.VIEW @ [x, 0, z])[:2]).round(3).tolist()


def layout():
    # Coordinates are the projection of the contact on Y=0. Heights are separate.
    gallery = np.array(t.GALLERY) * RATIO
    def walk(x, z):
        return point(x, z, gallery)
    def box(x, z, w, d, project=point):
        return [project(x + a*w/2, z + b*d/2) for a, b in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    def gallery_box(x, z, w, d):
        return box(x, z, w, d, walk)
    length = t.BAY*t.BAYS
    cover = gallery_box(length/2, -t.DEPTH/2, length+1.64, t.DEPTH+1.72)
    steps = [gallery_box(length/2, -t.DEPTH/2, length+1.6, t.DEPTH+d) for d in (1.6,1.16,.82)]
    # West and east planting beds close the paths. Only the actual stair flight cuts
    # the plinth. Short rails stop a sideways jump from the landing to the pavement.
    shore = [[x*RATIO, float(t.pool(x)[0])*RATIO] for x in (62,197,349,469,559,650)]
    floor = [[93,366],[75,308],[140,295],[191,341],[228,352],[276,327],[328,322],
             [387,319],[542,324],[646,275],[716,244],walk(0,-3.7),[1029,333],
             [1029,383],[977,404],[949,427],[876,429],[876,459],*reversed(shore[1:-1]),[93,426]]
    blocks = [[point(x,z) for x,z in [(-7.385,-4.75),(-6.67,-5.46),(6.67,-5.46),
        (7.385,-4.75),(7.385,-1.86),(6.10,-1.86),(6.10,1.86),(7.385,1.86),
        (7.385,4.75),(6.67,5.46),(-6.67,5.46),(-7.385,4.75)]],
        box(7.88,-1.9,1.45,.17), box(7.88,1.9,1.45,.17),
        [[85,409],[233,409],[233,425],[85,425]],[[93,334],[122,324],[136,343],[119,354],[93,349]],
        # Ivy overhangs the stone. Its stem, not the projecting leaves, blocks boots.
        [[290,410],[299,408],[306,413],[296,416]]]
    for bay in range(t.BAYS+1):
        for side in [0, -t.DEPTH]:
            blocks.append(gallery_box(bay*t.BAY,side,.87,.87))
    for a in (.13, 1.85, 9.8, 15.9):
        blocks.append(gallery_box(a,.12,1.24,.73))
    benches = []
    for bay in (1,3,4):
        x = (bay+.5)*t.BAY
        blocks.append(gallery_box(x,-2.2,2.5,.89))
        # Sit at the open end, in the gap between the near column and the vines.
        benches.append(dict(seat=walk(x+.73,-1.53), approach=walk(x+.73,-1.22),
                            center=walk(x,-2.2)))
    lamps = []
    for anchor in (t.EDGE,t.EAST):
        x,_,z = t.point(*anchor)
        blocks.append(box(x,z,.91,.91))
        lamps.append(point(x,z))
    portal = point(6.64,0)
    return dict(floor=floor,blocks=blocks,spawn=[736,463],shore=shore,lamps=lamps,benches=benches,
        cover=cover,gallery=steps,door=portal,waterDrop=round(-t.LEVEL*COS*PPM,3),
        stairs=[box((6.08+end)/2,0,end-6.08,3.84) for end in (8.87,8.52,8.17,7.82,7.47)])


def save(name, pixels):
    Image.fromarray(pixels).save(OUT / (name+'.png'))


class Layers(Court):
    def shade(self, mesh, nodes, mat, norm, position):
        self.shading = (mesh,nodes,mat,norm,position)
        super().shade(*self.shading)

    def reflections(self,world):
        self.world = world
        super().reflections(world)

    def emit(self, grid):
        # No baked streaks under the animated rain. Keep the original wet receivers.
        self.rain.fill(0)
        rise = self.world[:,:,1] * COS
        self.hall.stamp(rise, -self.hall.rise)
        # R is the vertical distance to that pixel's projected ground contact.
        # G identifies water, wet/dry stone, covered plinth, masonry and foreground.
        # B selects the door panels and nearby vegetation that can move with the breeze.
        height = -rise
        rise = np.where(self.structure|self.building, np.rint(rise * PPM), 0)
        y,x = np.indices(self.shape)
        types = np.zeros(self.shape,'u1')
        types[self.structure | self.building] = 5
        types[self.water] = 1
        types[self.wet] = 2
        types[self.shelter] = 3
        types[self.obstacle] = 4
        # The beech canopy is drawn in the back pass, but its trunk is inside the walk.
        tree = self.park & (x<198) & (y<352) & ((x<120) | (y<292))
        types[tree] = 6
        rise[tree] = 344-y[tree]
        rise[self.obstacle] = 255
        door = np.zeros(self.shape, bool)
        parts = grid.role('East_Portal_') & (grid.material('wood','oak') |
            grid.role('_pull','_bolt','_divide','_strap','_fleur','_door','_plank'))
        self.hall.stamp(door,parts)
        assert door.sum()>900
        detail = np.zeros(self.shape,'u1')
        detail[door] = 1
        detail[self.obstacle & (y>427) & (x>68) & (x<984) & (y<612) & (y>self.waterline*RATIO+9) & (y<self.landing*RATIO-6)] = 2
        detail[self.obstacle & (x>690) & (y<141+(x-737)*.5)] = 3
        detail[self.emitters] = 4
        save('surface',np.dstack([rise.clip(0,255).astype('u1'),types,detail]))
        # Both lamps are independent. Re-run light transport for all combinations,
        # packing only changed pixels (including wet stone and the displaced glints).
        master = {s:self.render(s) for s in ('sun','rain','after','night')}
        for state,image in master.items():
            save(state,image)
        refs = ROOT_DIR / 'test-results/moon-sun-waters/court'
        if (refs/'sun-24.png').is_file():
            assert np.array_equal(master['sun'],np.asarray(Image.open(refs/'sun-24.png')))
        lights = self.lights
        paint = np.zeros((*self.shape,3),'u1')
        self.hall.stamp(paint,self.hall.plates['night'])
        paint[self.glass] = 255
        for off in (1,2,3):
            self.glass = (self.west & (off&1==0)) | (self.fixed & (off&2==0))
            self.lights = [lamp for i,lamp in enumerate(lights) if not (off>>i)&1]
            self.shade(*self.shading)
            self.emitters = self.panes|self.rose|self.lamps|self.glass
            self.glow = gaussian_filter(self.emitters.astype('f'),PPM*.55)
            self.halo = (self.glow>.014) & ~(self.emitters|self.water|self.wet|self.shelter|self.obstacle)
            self.wet_image = self.echo.image(samples(paint,self.emitters,height),False)*self.stone.aperture
            self.amber = np.maximum.reduce([self.seeds[name] for name in ('lancets','portal')] +
                [self.seeds[key] for i,key in enumerate(('west','fixed')) if not (off>>i)&1])
            for state in ('rain','after','night'):
                image = self.render(state)
                changed = np.any(image!=master[state],axis=2)
                assert (changed & self.water).any() and (changed & self.wet).any()
                pixels = np.zeros((*self.shape,4),'u1')
                pixels[changed,:3] = image[changed]
                pixels[changed,3] = 255
                save(f'{state}-{off}',pixels)


def main():
    OUT.mkdir(parents=True,exist_ok=True)
    data,mesh = load_hall()
    grid = Grid(data[0],PPM,data[1])
    court = Layers(PPM,Hall(PPM,data),mesh)
    court.emit(grid)
    (OUT/'garden.json').write_text(json.dumps(layout(),indent=1)+'\n',encoding='utf8')
    raw = subprocess.check_output(['node', str(HERE/'rain.mjs')])
    alpha = np.frombuffer(raw,'u1').reshape(16,8,156,320).transpose(0,2,1,3).reshape(2496,2560)
    rain = Image.fromarray(alpha).convert('P')
    rain.putpalette([187,221,249]*256)
    rain.save(OUT/'rainfall.png', transparency=bytes(range(256)))
    print('Court, projected contacts, movable lights and 128 PixelFX rain frames exported.')


if __name__ == '__main__':
    main()
