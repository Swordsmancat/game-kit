"""Native-density hall, reflected-eye scene and compositing passes for the water court."""
from pathlib import Path
import json
import sys

import numpy as np
from scipy.ndimage import gaussian_filter

HERE = Path(__file__).resolve().parent
ROOT_DIR = HERE.parents[3]
MOON = HERE.parents[1]
PIPE = ROOT_DIR/'tools/asset-pipelines/pixel-b'
MODEL = ROOT_DIR/'.local/hd-pixel/sculta/vesper/academy.glb'
RECIPE = PIPE/'hall.json'
NIGHT = PIPE/'hall-night.json'
sys.path[:0] = [str(PIPE), str(MOON/'fourth/canal'), str(MOON)]

import raster
from clock_street import avenue
from looks import LIGHT
from paint import Grid, colorize, pattern
from pixel_selection import Pixels, bind_selections
from render import load_inputs
from revisions import fingerprint
from bridge import project
from mirror import Mirror
from reflections import Echo, fragments, mix, samples
from water import Paving, flood, paint_rain, stroke_rain, waves
from orchard import Orchard
import terrace as t


WATER = {
    'sun':'154454 196664 208884 38a997 69c7ac 88d4b7 a9e0bc e2f5ca',
    'rain':'18344a 234a5f 315c70 437387 52889a 699daa 98c2c2 d8eae1',
    'after':'173448 1d495e 236873 298992 45aaab 74c0b8 9adacc e4f8d5',
    'night':'0d1730 0e223c 122e4a 123f5b 15526d 286b80 4b93a7 a0d2d2',
}


def palette(period):
    violet = '392e50 5b4166 7e5985 a175a2 bd90bf e4b6d2 ffe6db' if period=='day' else '16162f 282347 3a305d 4b4374 66558b 9274a9 c4a4c9'
    return np.stack([*avenue.palettes(period), np.frombuffer(bytes.fromhex(violet),'u1').reshape(-1,3)])


SUN, NIGHT_SKY = palette('day'),palette('night')


def load_hall():
    return load_inputs(MODEL,RECIPE,fingerprint(MODEL,RECIPE)),raster.read_scene(MODEL)[0]


class Hall:
    def __init__(self,ppm,data):
        surface,finish,parts = data
        g = Grid(surface,ppm,finish)
        rules = bind_selections(json.loads(NIGHT.read_text(encoding='utf8'))['variants'][0]['selections'])
        night,_ = Pixels(g,f'hall-{ppm}',parts.openings).render(rules,'night',LIGHT)
        self.visible = night!=255
        solid = self.visible & ~g.edge[1]
        self.floor = solid & g.role('Foundation_','East_Portal_step','East_Portal_edge') & (g.normal[:,:,1]>.65)
        self.rose = solid & g.role('East_Rose_') & ~g.role('_moulding')
        self.pane = solid & g.role('South_','Spire_') & g.material('aqua','amber','lilac','inkglass','deepglass','ice','wine','coral')
        self.lamp = solid & g.material('lamp')
        self.rise = g.world[:,:,1]*raster.VIEW[1,1]
        self.offset = np.rint((t.ROOT-[raster.OX,raster.OY])*ppm).astype('i')
        dark = g.indices(True,lamps=0,windows=0)
        dark[self.lamp] = 20
        windows = self.rose | self.pane
        dark[windows] = np.where(night[windows]>54,35,33)
        self.plates = {key:np.asarray(colorize(a))[:,:,:3] for key,a in
                       [('sun',g.indices(False)),('night',night),('unlit',dark)]}
        for state,day in [('rain',.61),('after',.86)]:
            plate = mix(self.plates['night'],self.plates['sun'],day)
            if state=='rain':
                plate = mix(plate,[121,162,181],.11+.067*np.maximum(0,g.normal[:,:,1]))
            luminous = windows | self.lamp
            plate[luminous] = self.plates['night'][luminous]
            self.plates[state] = plate

    def stamp(self,dest,layer):
        x,y = self.offset
        h,w = self.visible.shape
        mask = self.visible[max(-y,0):]
        dest[max(0,y):y+h,x:x+w][mask] = layer[max(-y,0):][mask]


class Court:
    def __init__(self,ppm,hall,building,west=t.EDGE,level=t.LEVEL):
        self.ppm,self.hall = ppm,hall
        self.shape = t.HEIGHT*ppm,t.WIDTH*ppm
        self.level = level
        self.garden = Orchard(ppm,self.shape[::-1])
        v,u = np.indices(self.shape,'f')
        self.u,self.v = u,v = (u+.5)*16/ppm,(v+.5)*16/ppm
        self.shore,self.landing = t.pool(u)
        self.waterline = self.shore+level*raster.VIEW[1,1]*16
        self.echo = Echo(ppm,u,v,self.waterline,level)
        self.tone,self.foam = waves(u,v,self.echo,self.waterline,self.landing)
        du,dv = u/16-t.ROOT[0],v/16-t.ROOT[1]
        self.x,self.z = (du+2*dv)/np.sqrt(2),(2*dv-du)/np.sqrt(2)
        model,self.lights = t.court(west)
        depth,node,mat,norm,part,_,tri,names = project(model,ppm,t.ROOT,self.shape[::-1])
        self.obstacle = self.garden.foreground!=255
        self.building = np.zeros(self.shape,bool)
        hall.stamp(self.building,hall.visible)
        self.building &= ~self.obstacle
        self.structure = solid = (node>0) & ~self.obstacle & ~self.building
        self.wall = (v>=self.shore) & (v<self.waterline) & (v<self.landing)
        self.park = (self.garden.background!=255) & ~self.building & ~self.obstacle & ~solid
        self.water = (v>=self.waterline)&(v<self.landing)&~self.obstacle&~self.building&~solid&~self.park
        self.ground = ~(self.structure|self.water|self.wall|self.park|self.building|self.obstacle)
        self.block = part('parapet') & solid
        self.glass = solid & (mat==t.GLASS)
        self.west = self.glass & part('west')
        self.fixed = self.glass & part('fixed')
        # Receiver samples on the actual raised platform; the roof's vertical
        # footprint is wider than the colonnade. The two outside ledges get wet.
        world = np.dstack([du,dv,depth]) @ raster.VIEW
        steps = solid & part('step') & (norm[:,:,1]>.66)
        x,_,z = t.point(*t.GALLERY)
        self.shelter = steps & (world[:,:,0]>=x-.82)&(world[:,:,0]<=x+t.BAY*t.BAYS+.82) & (abs(world[:,:,2]-z+t.DEPTH/2)<=t.DEPTH/2+.86)
        terrace = np.zeros(self.shape,bool)
        hall.stamp(terrace,hall.floor)
        self.wet = (self.ground|steps|(terrace & self.building)) & ~self.shelter
        self.stone = Paving(np.where(steps,world[:,:,0],self.x),np.where(steps,world[:,:,2],self.z),self.echo)
        # Choose contacts on a fixed plan, then clip against visible receivers.
        paving = ((v<self.shore)|(v>=self.landing)) & ~self.building & ~self.obstacle
        self.rain = stroke_rain(ppm,self.shape,self.water,self.wet,plan=paving)
        self.rain[self.shelter] = 0
        mesh = np.concatenate([tri,building])
        a,p,q = mesh.transpose(1,0,2)
        barrier = np.zeros(len(mesh),bool)
        barrier[:len(tri)] = np.char.startswith(names,'parapet')
        self.mirror = Mirror(self,mesh,np.cross(p-a,q-a),root=t.ROOT,level=level,
                             obstacle=self.obstacle,reflected=None,
                             blockers={'behindLowWall':barrier},calm=.53,reflectance=2.22)
        self.shade(mesh,node[solid],mat[solid],norm[solid],world[solid])
        # Inset rhombi on the pool floor. Keep the joints in world axes,
        # with a small refractive offset from the common wave field.
        wet = self.water
        x = self.x[wet]+self.echo.ripple[wet]*.013
        z = self.z[wet]+(self.echo.wave[wet]-.5)*.126
        dx,dz = abs(x/1.92%1-.5),abs(z/1.92%1-.5)
        self.inlay = np.where((dx>.476)|(dz>.46),-1.,np.where(dx+dz<.214,.91,0))
        self.reflections(world)

    def shade(self,mesh,nodes,mat,norm,position):
        sun = raster.SUN[2]
        flat = mesh-mesh[:,:,1:2]*(sun/sun[1])
        a,p,q = flat.transpose(1,0,2)
        _,faces = raster.raster(flat,np.cross(p-a,q-a),raster.VIEW,self.ppm,*self.shape[::-1],t.ROOT*self.ppm)
        self.shadow = faces>0
        self.indices = np.array([list(avenue.COLORS).index(name) for name in t.HUES])[mat]
        self.facet = 1.79+.93*norm[:,2]+1.49*norm[:,1]+2.53*np.maximum(0,norm@sun)
        self.facet += .72*(mat==t.TRIM)+.76*(pattern(nodes+141,nodes)>.76)
        x,y,z = position.T
        xx,_,zz = t.point(*t.GALLERY)
        gallery = (x>=xx-.94)&(x<=xx+t.BAYS*t.BAY+1)&(z>=zz-t.DEPTH-1)&(z<=zz+1)
        self.facet -= 1.42*(gallery & (z<zz-.43) & (y<5.86))
        roof = gallery & (y>6.18) & (mat==t.TILES)
        slates = (7.91-y)/.165
        tile = (x-xx)/.37 + .5*np.floor(slates)
        texture = pattern(np.floor(tile),np.floor(slates))
        self.facet[roof] = (3.35-1.12*(tile%1<.165)-1.34*(slates%1>.66)+.72*(texture>.73)-.46*(texture<.26))[roof]
        floor = self.shelter[self.structure]
        across = (x-xx)/(t.BAY/3)
        deep = (z-zz)/.96
        diagonal = abs(across%1-.5)+abs(deep%1-.5)
        steps = 3.96-.91*(z<zz-1.12)-1.33*((deep%1<.09)|(across%1<.09))-.69*(diagonal<.32)
        steps -= .48*(pattern(np.floor(across),np.floor(deep))<.32)
        self.facet[floor] = steps[floor]
        self.pool_light = np.zeros(self.shape,'f')
        self.bounce = np.zeros(len(mat),'f')
        for light in self.lights:
            self.bounce += np.maximum(0,1-np.linalg.norm(position-light,axis=1)/4.9)**1.8
            self.pool_light += np.maximum(0,1-np.hypot(self.x-light[0],self.z-light[2])/3.24)**1.63
        self.pool_light += .57*np.maximum(0,1-abs(self.z)/3.56)*np.clip((12-self.x)/4,0,1)*(self.x>7.8)
        x,z = self.x,self.z
        row = np.floor(z/.72)
        along = x/1.06+row*.5
        grain = pattern(np.floor(along),row)
        seam = (along%1<.066)|(z/.72%1<.095)
        self.paving = 3.85+.72*(grain>.72)-.66*(grain<.24)-1.38*seam+.74*self.stone.edge
        self.paving -= np.clip((np.abs(self.u-350)/340)**2*.98,0,1)+1.53*np.clip(1-np.maximum(abs(x)-7.46,abs(z)-5.5),0,1)
        self.border = np.maximum(self.shore-self.v,self.v-self.landing)

    def reflections(self,world):
        hall = self.hall
        paint = np.zeros((*self.shape,3),'u1')
        hall.stamp(paint,hall.plates['night'])
        paint[self.glass] = 255
        rise = world[:,:,1]*raster.VIEW[1,1]
        hall.stamp(rise,hall.rise)
        def layer(data):
            mask = np.zeros(self.shape,bool)
            hall.stamp(mask,data)
            return mask & self.building
        self.panes,self.rose,self.lamps = layer(hall.pane),layer(hall.rose),layer(hall.lamp)
        self.emitters = self.panes|self.rose|self.lamps|self.glass
        self.glow = gaussian_filter(self.emitters.astype('f'),self.ppm*.55)
        self.halo = (self.glow>.014) & ~(self.emitters|self.water|self.wet|self.shelter|self.obstacle)
        # Lead tracery stays dark. Sample lit petal inks, including the pale
        # cores, instead of assigning the entire rose a single amber pigment.
        petals = self.rose & (paint.max(axis=2)>168)
        blue = petals & (paint[:,:,2]>paint[:,:,0])
        self.seeds = {key:self.mirror.project(samples(paint,mask,rise),key) for key,mask in [
            ('west',self.west),('fixed',self.fixed),('lancets',self.panes),('ruby',petals&~blue),
            ('blue',blue),('portal',self.lamps)]}
        self.wet_image = self.echo.image(samples(paint,self.emitters,rise),False)*self.stone.aperture
        self.amber = np.maximum.reduce([self.seeds[k] for k in ('west','fixed','lancets','portal')])

    def ground_plate(self,mode,pal):
        def ramp(key):
            return pal[list(avenue.COLORS).index(key)]
        cast = self.shadow*{'sun':1.74,'rain':.52,'after':1.39,'night':.71}[mode]
        base = ramp('rock')[np.rint(self.paving-cast).clip(0,6).astype('i')]
        # Two dressed courses with a thin dark inlay surround the shallow basin.
        d = self.border
        coping = (d>=0)&(d<10)
        tone = np.select([d<1.1,d<2.15,d<5.92,d<7.42],[2,6,5,2],4)
        tone = tone-.79*(self.u%15<1)-cast
        base[coping] = ramp('sand')[np.rint(tone[coping]).clip(0,6).astype('i')]
        depth = -d[self.wall]
        side = 2.64-1.36*(depth>4.15)-1.03*(self.u[self.wall]%15<1)+.78*(depth<1.22)
        base[self.wall] = ramp('rock')[np.rint(side).clip(0,6).astype('i')]
        base[self.park] = pal.reshape(-1,3)[self.garden.background[self.park]]
        return base

    def render(self,state,*,reflections=True,stone=True,power=True):
        night = state=='night'
        power &= state!='sun'
        pal = mix(NIGHT_SKY,SUN,{'sun':1,'night':0,'rain':.615,'after':.856}[state])
        image = self.ground_plate(state,pal)
        objects = pal[self.indices,np.rint(self.facet).clip(0,6).astype('i')]
        image[self.structure] = objects
        self.hall.stamp(image,self.hall.plates['unlit' if night else 'sun'])
        palette = flood(image,WATER[state],self.water,self.tone,self.foam,False)
        if not night:
            ink = np.where((self.inlay<0)[:,None],palette[0],palette[7])
            image[self.water] = mix(image[self.water],ink,abs(self.inlay)*{'sun':.23,'rain':.063,'after':.15}[state])
        if reflections:
            self.mirror.ambient(image,state)
        if power:
            self.hall.stamp(image,self.hall.plates[state])
            image[self.structure] = mix(objects,[255,159,74],self.bounce*(.92 if night else .36))
            image[self.glass] = np.where((self.echo.run[self.glass]>.4)[:,None],[255,248,178],[255,204,92])
            image[self.ground] = mix(image[self.ground],[255,164,64],self.pool_light[self.ground]*(1 if night else .46))
            image[self.halo] = mix(image[self.halo],[255,154,82],self.glow[self.halo]*.57)
        if state!='sun' and stone:
            self.stone.wet(image,self.wet,state)
            if power:
                fragments(image,self.wet_image,self.wet,.97 if night else .72,self.echo.swell)
        if power and reflections:
            warm = self.mirror.glints(self.amber,state)
            cold = self.mirror.glints(self.seeds['blue'],state)
            ruby = self.mirror.glints(self.seeds['ruby'],state)
            fragments(image,warm,self.water,.94 if night else .71,self.echo.swell)
            blue = (cold>ruby*.94)&self.water
            red = (ruby>0)&~blue&self.water
            image[blue] = mix(image[blue],[90,255,238],cold[blue]*(.95 if night else .76))
            image[red] = mix(image[red],[255,134,97],ruby[red]*(.98 if night else .82))
        image[self.obstacle] = pal.reshape(-1,3)[self.garden.foreground[self.obstacle]]
        if state in ('rain','night'):
            paint_rain(image,self.rain,night)
        return image
