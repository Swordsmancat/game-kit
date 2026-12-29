"""Production Pixel B sources and the fixed-view reflection study."""
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, maximum_filter, uniform_filter1d

from bridge import BOOK, CLOCK, ROOT
from circuits import CircuitFrame
from clock_street import spill, avenue
from paint import Grid, colorize, pattern
from render import load_inputs
from revisions import fingerprint
import raster


def count(mask):
    return int(np.count_nonzero(mask))


def mix(a,b,t):
    t = np.asarray(t, 'f')[...,None]
    return np.rint(a*(1-t) + np.asarray(b,'f')*t).clip(0,255).astype('u1')


class Building:
    def __init__(self, kind, ppm, data, approved):
        surface, finish, parts = data
        g = Grid(surface, ppm, finish)
        self.origin = origin = BOOK if kind == 'shop' else CLOCK
        self.offset = np.rint((origin - [raster.OX,raster.OY])*ppm).astype(int)
        self.pos = avenue.ground(*(origin-ROOT))
        if kind == 'shop':
            # Reuse the approved transparent paintings, not a regraded screenshot of the old street.
            def read(time):
                with Image.open(approved/f'shop-{time}-{ppm}.png') as file:
                    return np.array(file)
            day, night = read('day'),read('night')
            lamp = g.material('lamp')
            pane = g.role('Lancet_') & g.material('amber','aqua','ice','wine','lilac','coral','deepglass','inkglass')
            rose = g.role('Lunette_') & ~g.role('_moulding')
            unlit = g.indices(True,lamps=0,windows=0)
            unlit[lamp] = 20
            unlit[pane | rose] = np.where(unlit[pane | rose] > 55, 35, 33)
            pane |= rose
            self.fan = ([5.85,1.74,0.], [], 5.79, 1.056)
            floor = g.role('Paving_','East_Portal_step','East_Portal_edge')
            canopy = ('Canopy_',)
        else:
            frame = CircuitFrame(g,parts.openings)
            day,night = (np.asarray(colorize(a)) for a in (frame.day, frame.open))
            lamp,pane,unlit = frame.cores,frame.glazing,frame.closed
            self.fan = (frame.source,frame.obstacles,frame.run,frame.width)
            floor = g.role('Stone_','Portico_step','Portico_edge')
            canopy = ('Porch_','Arcade_')
        off = np.asarray(colorize(unlit))
        self.plates = dict(sun=day[:,:,:3],night=night[:,:,:3],unlit=off[:,:,:3])
        self.visible = day[:,:,3]>0
        assert np.array_equal(day[:,:,3], night[:,:,3]) and np.array_equal(off[:,:,3], night[:,:,3])
        solid = self.visible & ~g.edge[1]
        self.pane, self.lamp = pane & solid, lamp & solid
        self.floor = floor & solid & (g.normal[:,:,1]>.72) & (g.world[:,:,1]<.87)
        # Top-down footprint of the actual canvas, porch canopy and heavy arcade fascia.
        x,y,z = g.world.transpose(2,0,1)
        self.cover = np.zeros(x.shape,bool)
        for name, (lo,hi) in surface.bounds.items():
            if name.startswith(canopy) and lo[1]>3.05:
                self.cover |= (x>=lo[0]) & (x<=hi[0]) & (z>=lo[2]) & (z<=hi[2])
        self.cover &= self.floor
        self.rise = -.8660254*y
        for state,amount in [('rain',.65),('after',.82)]:
            rgba = mix(self.plates['night'],self.plates['sun'],amount)
            if state=='rain':
                # Soft cloud illumination on upward stone and ceramic surfaces; keep the shop interiors.
                sky = np.maximum(0,g.normal[:,:,1])
                solid_ink = g.material('lime','ivory','honey','ash','roof','rooflit','ridge','patina','plinth','base')
                rgba[solid_ink] = mix(rgba[solid_ink],[154,189,198],.097+.103*sky[solid_ink])
            rgba[self.lamp | self.pane] = self.plates['night'][self.lamp | self.pane]
            self.plates[state] = rgba

    def stamp(self, image, layer):
        x,y = self.offset
        h,w = self.visible.shape
        crop = slice(max(0,-y),h)
        area = image[max(0,y):y+h,x:x+w]
        mask = self.visible[crop]
        area[mask] = layer[crop][mask]

    def light(self, pos):
        return spill(pos-self.pos,*self.fan)


def sources(pipe):
    for kind in ('shop','clock'):
        model, recipe = pipe/f'{kind}.glb',pipe/f'{kind}.json'
        yield kind, load_inputs(model,recipe,fingerprint(model,recipe))


def samples(image, mask, rise):
    y,x = np.nonzero(mask)
    return (y,x, -rise[y,x],image[y,x])


class Echo:
    """Project the actual visible source pixels, then break them into horizontal glints.

    This is a painted fixed-camera rough-surface approximation. Its broadened water lobe
    begins after the revetment; it is deliberately not a plane mirror or a ray tracer.
    """
    def __init__(self, ppm, u, v, waterline, level):
        self.level = level
        self.ppm = ppm
        self.shore = waterline
        def streak(width, length, key):
            return pattern(np.floor((u+5*np.sin(v*.493+key))/width),np.floor(v/length)+key).astype('f')
        curl = np.sin(v*.172+u*.038)*2.5+np.sin(v*.479-u*.047)*1.53
        chop = (streak(17,1.3,17)-.5)*9+(streak(39,2.3,98)-.5)*5
        self.wave = streak(11,1.06,51)
        self.run = streak(22,2,93)
        self.swell = self.wave*.39 + self.run*.24 + .19 + .11*np.sin(v*.51+u*.049)+.078*np.cos(v*.168-u*.071)
        self.ripple = curl+chop
        # Long crests break the silhouette across the whole width of a pane, unlike grain.
        bands = streak(41,1.22,83)
        trough = np.sin(v*1.37 + u*.051 + 1.8*np.sin(v*.28-u*.017))
        fold = self.swell*.53+bands*.32+.15*(.5+.5*trough)
        self.rake = np.select([fold<.393,fold<.49,fold<.574,fold<.655],[.033,.22,.57,.86],1.18)
        self.shape = u.shape
        self.wet_x = np.rint((u+self.ripple*.44)*ppm/16-.5).astype('i').clip(0,len(u[0])-1)
        self.wet_y = np.rint((v+5*(self.run-.5))*ppm/16-.5).astype('i').clip(0,len(u)-1)
        self.water_x = np.rint((u+self.ripple)*ppm/16-.5).astype('i').clip(0,len(u[0])-1)
        self.water_y = np.rint((v+7*(self.wave-.5))*ppm/16-.5).astype('i').clip(0,len(u)-1)

    def image(self, points, water):
        ppm = self.ppm
        k = ppm/16
        y,x,heights,colors = points
        feet = y+heights*ppm
        if water:
            low = np.maximum(self.shore[0,x]*k + k*3, feet - self.level*.866*ppm)
            axes = self.water_y, self.water_x
            stretch = 1.48
            width = 2.65
        else:
            low = feet
            axes = self.wet_y,self.wet_x
            stretch = 1.08
            width = 1.8
        # Intermediate image retains setbacks and the mullions; different lights have different x profiles.
        sy = np.rint(low+heights*ppm*stretch).astype('i')
        signal = np.zeros(self.shape,'f')
        value = np.clip((colors[:,0]*.66+colors[:,1]*.34-99)/101,.12,1.)
        valid = (sy>=0)&(sy<len(signal))
        np.maximum.at(signal, (sy[valid], x[valid]), value[valid])
        signal = maximum_filter(signal,(round(k*3),round(k*width)))
        sharp = gaussian_filter(signal,(k*1.3,k*.53))
        spread = uniform_filter1d(sharp,round(k*(49 if water else 24)),axis=0)
        streak = maximum_filter(signal,(round(k*(23 if water else 13)),round(k*2)))
        broad = gaussian_filter(streak,(k*(15 if water else 8.5),k*(4.5 if water else 3.31)))
        if water:
            field = (.55*sharp+.36*spread+.38*broad+.35*streak)[axes]
            return np.where(field>.055,field*self.rake,0).clip(0,1)
        field = (.74*sharp+.57*spread+.69*broad+.35*streak)[axes]
        return np.where(field>.045,field*(.5+self.wave*.61+self.run*.31),0).clip(0,1)


def fragments(image, strength, mask, gain, crest):
    target = mask & (strength>.012)
    light = strength[target]
    tint = np.stack([247+light*8,96+light*95,46+light*49],axis=1)
    tint[crest[target]+light>1.72] = [255,233,146]
    image[target] = mix(image[target],tint,light*gain)
