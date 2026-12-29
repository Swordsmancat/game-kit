"""python -B experiments/moon-sun/fourth/canal/build.py (Pillow, numpy, scipy, Node)"""
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation, gaussian_filter

HERE = Path(__file__).resolve().parent
ROOT_DIR = HERE.parents[3]
PIPE = ROOT_DIR/'tools/asset-pipelines/pixel-b'
APPROVED = HERE.parents[1]/'selected/book'
OUT = ROOT_DIR/'test-results/moon-sun-ripples/canal'
sys.path.insert(0,str(PIPE))

from clock_street import avenue
from paint import pattern
import raster
import bridge as b
from garden import Garden
from mirror import Mirror
from water import Paving, flood, paint_rain, stroke_rain, waves
from reflections import Building, Echo, count, fragments, mix, samples, sources


WATER = {
    'sun': '173547 215557 27716d 2b8780 41a29a 5eb5a4 8ccdc2 d6f3ce',
    'rain': '1a3048 244354 315669 3c677b 497a8e 588d9f 88b4bc c5dae1',
    'after': '192d43 224659 286171 26778a 388e95 5ca5a3 91cabc d7efce',
    'night': '0b1227 101e35 112b43 113750 154461 235672 418198 90c1c8'
}

HUES = ['rock','rock','sand','iron','road','copper','iron','cedar','red','pine','sand']
LEGEND = {'water':'#18becf','wet':'#49e3a4','echo':'#ffd15e','solid':'#c353ac','shelter':'#ed854d'}


def rgb(h):
    return tuple(bytes.fromhex(h[1:]))


class Canal:
    def __init__(self, ppm, inputs):
        self.ppm = ppm
        self.shape = b.HEIGHT*ppm, b.WIDTH*ppm
        self.shops = [Building(kind,ppm,data,APPROVED) for kind,data in inputs.items()]
        v,u = np.indices(self.shape,'f')
        u,v = (u+.5)*16/ppm,(v+.5)*16/ppm
        self.u,self.v = u,v
        self.shore = b.shoreline(u)
        self.landing = b.landing(u)
        self.waterline = self.shore-b.WATER*16*.866
        self.garden = Garden(ppm)
        self.base = (v<self.shore)|(v>=self.landing)
        self.wall = (v>=self.shore)&(v<self.waterline)
        du,dv = u/16-b.ROOT[0], v/16-b.ROOT[1]
        self.x,self.z = (du+2*dv)/np.sqrt(2),(2*dv-du)/np.sqrt(2)
        self.shop = np.zeros(self.shape,bool)
        self.shelter = np.zeros_like(self.shop)
        panes,lamps,step = (self.shop.copy() for _ in range(3))
        self.rise = np.zeros(self.shape,'f')
        paint = np.zeros((*self.shape,3),'u1')
        for shop in self.shops:
            for plate,mask in [(self.shop,shop.visible),(self.shelter,shop.cover),(panes,shop.pane),
                               (lamps,shop.lamp),(step,shop.floor),(self.rise,shop.rise),(paint,shop.plates['night'])]:
                shop.stamp(plate,mask)
        model,self.posts = b.bridge()
        depth,node,self.mat,self.normal,part,self.mirrored,tri,names = b.project(model,ppm,b.ROOT,self.shape[::-1],underside_level=b.WATER)
        self.structure = node>0
        self.deck = part('deck','cornice') & (self.normal[:,:,1]>.66)
        self.ironwork = self.structure & ~self.deck & ~part('quay','crate','moor')
        self.arch = part('voussoir','lip','dial')
        self.pier = part('pier')
        self.bridge = self.deck|self.ironwork
        self.lantern = self.structure & (self.mat==b.GLASS)
        self.world = np.dstack([du,dv,depth]) @ raster.VIEW
        self.deck_pos = self.world[self.structure]
        self.light_shade(node)
        self.bank = (self.garden.rear==255) & self.base & ~self.shop
        self.obstacle = self.garden.front!=255
        self.water = ~self.base & ~self.wall & ~self.shop & ~self.structure & ~self.obstacle
        self.wet = (((self.bank|step) & ~self.structure)|self.deck) & ~self.obstacle & ~self.shelter
        self.shelter &= ~self.obstacle & ~self.structure
        self.pier &= ~self.obstacle
        self.ironwork &= ~self.obstacle
        self.deck &= ~self.obstacle
        self.bridge &= ~self.obstacle
        self.lantern &= ~self.obstacle
        self.panes,self.lamps = panes,lamps
        self.echo = Echo(ppm,u,v,self.waterline,b.WATER)
        self.shadows(tri,names)
        self.waves()
        self.paving()
        self.reflections(paint)
        self.rain = stroke_rain(ppm,self.shape,self.water,self.wet)
        self.rain[self.shelter] = 0
        self.emissive = self.lamps | self.lantern | self.panes
        self.glow = gaussian_filter(self.emissive.astype('f'),self.ppm*.479)
        self.halo = (self.glow>.019) & (self.shop|self.structure) & ~self.shelter & ~self.wet & ~self.emissive

    def shadows(self,tri,names):
        # Re-project all the solids against the Pixel B key on the street plane.
        ground = [tri]
        for name, shop in zip(('shop','clock'),self.shops):
            ground.append(raster.read_scene(PIPE/f'{name}.glb')[0]+shop.pos)
        mesh = np.concatenate(ground)
        a,p,q = mesh.transpose(1,0,2)
        piers = np.zeros(len(mesh),bool)
        piers[:len(tri)] = np.char.startswith(names,'pier')
        self.mirror = Mirror(self,mesh,np.cross(p-a,q-a),root=b.ROOT,level=b.WATER,
                             obstacle=self.structure|self.obstacle,reflected=self.mirrored,
                             blockers={'behindReflectedPier':piers},foreground=self.pier)
        light = raster.SUN[2]
        projected = mesh-mesh[:,:,1:2]*(light/light[1])
        a,p,q = projected.transpose(1,0,2)
        normal = np.cross(p-a,q-a)
        _,face = raster.raster(projected,normal,raster.VIEW,self.ppm,self.shape[1],self.shape[0],b.ROOT*self.ppm)
        self.shadow = face>0

    def light_shade(self,node):
        mat = self.mat[self.structure]
        n = self.normal[self.structure]
        x,y,z = self.deck_pos.T
        identity = node[self.structure]
        cast = np.maximum(0,n@raster.SUN[2])
        tone = 2.36+.63*n[:,2]+1.29*n[:,1]+2.67*cast
        tone += .73*(mat==b.BLOCK)+.79*(mat==b.TRIM)
        tone += .72*(pattern(identity,identity+91)>.68)-.74*(pattern(identity+7,identity)<.24)
        tone -= .61*(y<-.47)+1.02*(y< -1.12)
        stone = mat==b.MASONRY
        row = np.floor(y/.372)
        block = z/1.014+row*.5
        tone[stone] -= ((block%1<.064)|(y/.372%1<.165))[stone]*.96
        tone[stone] += (pattern(row,np.floor(block))[stone]>.71)*.64
        # Dark, damp underside with a carved light-catching bevel on the arch ring.
        arch = self.arch[self.structure]
        tone += .58*arch - .79*(arch & (n[:,1]<-.12))
        self.brightness = tone
        self.sun,self.noct = (np.stack(list(avenue.palettes(s))) for s in ('day','night'))
        self.post_light = np.zeros_like(tone)
        self.bank_light = np.zeros(self.shape,'f')
        for pos in self.posts:
            distance = np.sum((self.deck_pos-pos)**2,axis=1)
            self.post_light += np.maximum(0,1-np.sqrt(distance)/4.84)**1.56
            if pos[1]<4:
                self.bank_light += np.maximum(0,1-np.hypot(self.x-pos[0],self.z-pos[2])/3.07)**1.6
        self.post_light = self.post_light.clip(0,1)
        self.bank_light *= .73
        self.spill = np.zeros(self.shape,'f')
        valid = self.base & ~self.shop
        pos = np.stack([self.x[valid],np.zeros(count(valid)),self.z[valid]],axis=1)
        for shop in self.shops:
            self.spill[valid] += shop.light(pos)*.105
        self.bank_light = np.maximum(self.spill,self.bank_light)

    def waves(self):
        e = self.echo
        u,v = self.u,self.v
        x = self.x
        beam = x+b.WATER*1.225
        shade = np.clip(1.3-abs(beam)/5.45,0,1)*1.25
        self.water_tone,self.foam = waves(u,v,e,self.waterline,self.landing,shade)
        self.under = self.mirrored[e.water_y,e.water_x]
        # Short contact ripples where the footings actually meet the surface, not the entire arch.
        foot = self.pier & (self.world[:,:,1]<-.84)
        inner = binary_dilation(foot,iterations=round(.124*self.ppm))
        wash = binary_dilation(foot,iterations=round(.326*self.ppm))
        self.froth = (inner & (e.run>.33)) | (wash & ~inner & (e.wave>.781))

    def paving(self):
        x,z = self.x,self.z
        u,v = self.u,self.v
        # Keep the slabs in the world axes over the curved deck, rather than stamping screen diamonds.
        self.wall_d = np.where(v>=self.landing,v-self.landing,self.shore-v)
        row = np.floor(z/.74)
        along = x/1.26 + row*.5
        drow = z/.74%1
        grain = pattern(row,np.floor(along))
        seam = (along%1<.051)|(drow<.081)
        edge = (drow>.86)&(along%1<.866)
        tone = 3.62+.71*(grain>.67)-.62*(grain<.28)-1.18*seam+.69*(edge & (grain>.22))
        tone -= np.clip((np.abs(u-350)/360)**2*.84,0,.8)+1.56*self.shadow
        for shop in self.shops:
            gap = np.maximum(abs(x-shop.pos[0])-7,abs(z-shop.pos[2])-5.57)
            tone -= 1.47*np.clip(1-gap,0,1)
        self.road_tone = np.rint(tone).clip(0,6).astype('u1')
        self.trim = (self.wall_d>=0)&(self.wall_d<5.3)
        self.trim_tone = np.where((u%14<1)|(self.wall_d<1.2),2,np.where(self.wall_d>4.2,5,4))
        # Use the model's surface coordinates for the wet raised treads.
        dx,_,dz = self.world.transpose(2,0,1)
        a,c = np.where(self.deck,dx,x),np.where(self.deck,dz,z)
        self.stone = Paving(a,c,self.echo)

    def reflections(self,paint):
        e = self.echo
        panes = samples(paint,self.panes,self.rise)
        lamps = samples(paint,self.lamps,self.rise)
        posts = samples(np.full_like(paint,255),self.lantern,-self.world[:,:,1]*.866)
        self.glass_wet = e.image(panes,False)
        self.lamp_wet = e.image(lamps,False)
        self.window_wet = np.maximum(self.glass_wet,self.lamp_wet)
        self.first_water = np.maximum.reduce([e.image(group,True) for group in (panes,lamps,posts)])
        mirror = self.mirror
        windows = mirror.project(panes,'windows')
        bulbs = mirror.project(lamps,'shop')
        rail = mirror.project(posts,'posts')
        self.glass_water = mirror.glints(windows,'night')
        self.lamp_water = mirror.glints(bulbs,'night')
        self.post_water = mirror.glints(rail,'night')
        self.specular = {'night':np.maximum.reduce([self.glass_water,self.lamp_water,self.post_water])}
        for state in ('rain','after'):
            self.specular[state] = mirror.glints(mirror.flat,state)
        # A lamp's deck image starts at its own parapet height. Project toward the camera,
        # keeping the stone piers and the dry vertical faces out of both receiver sets.
        y,x,h,color = posts
        self.post_wet = e.image((y,x,np.minimum(h,2.61),color),False)

        # A recessed source can illuminate the street yet be invisible in the
        # river. Verify the rejected subset in isolation, without bright peers.
        mirror.check_obstructions(panes)

    def bridge_plate(self,pal,night,power):
        mat = self.mat[self.structure]
        light = self.brightness
        if night:
            light = light-.41+1.09*(mat==b.TRIM)+.74*(mat==b.BLOCK)
        image = pal[[list(avenue.COLORS).index(s) for s in HUES]][mat,np.rint(light).clip(0,6).astype('i')]
        if power:
            amount = np.rint(self.post_light*9)/9
            image = mix(image,[255,162,69],amount*(.91 if night else .29))
            lamp = mat==b.GLASS
            image[lamp] = np.where((self.normal[self.structure][lamp,0]>.14)[:,None], [255,205,86],[255,249,175])
        return image

    def flood(self,image,state,first):
        water = self.water
        palette = flood(image,WATER[state],water,self.water_tone,self.foam,self.under)
        cast = water & self.under
        edge = self.froth & water
        image[edge] = mix(image[edge],palette[7],.61)
        if not first:
            self.mirror.ambient(image,state)
            return
        # A few broken uprights hold the silhouette of the buildings between wind streaks.
        y,x = np.nonzero(water)
        uv = self.echo.water_x[y,x]
        vv = (self.waterline[y,x]*self.ppm/16-(self.echo.water_y[y,x]-self.waterline[y,x]*self.ppm/16)*.93-3.35*self.ppm).astype('i')
        shadow = image[vv.clip(0,len(image)-1),uv]
        image[water] = mix(image[water],shadow,np.where(cast[water],.037,.19)*(self.echo.run[water]+.4))

    def surfaces(self,state,first):
        mode = 'night' if state in ('night','dry','unlit') else state
        power = state not in ('sun','unlit')
        night = mode=='night'
        pal = mix(self.noct,self.sun,{'sun':1,'night':0,'rain':.605,'after':.83}[mode])
        def ramp(label):
            return pal[list(avenue.COLORS).index(label)]
        image = ramp('rock')[self.road_tone]
        image[self.trim] = ramp('sand')[self.trim_tone[self.trim]]
        # Capped ashlar blocks with a dark tide stain and a thin wet contact.
        u = self.u[self.wall]
        h = -self.wall_d[self.wall]
        bed = h/5.23
        along = u/14.55+.477*np.floor(bed)
        tone = 2.58 + .86*pattern(np.floor(along),np.floor(bed))-1.39*(bed%1<.236)-1.11*(along%1<.07)
        tone -= .88*(h>14.72)+.77*(h>18.2)+.59*(h<3.01)
        tone += 1.43*(h<1.7)
        image[self.wall] = ramp('rock')[np.rint(tone).clip(0,6).astype('i')]
        rear,front = self.garden.rear,self.garden.front
        visible = rear!=255
        image[visible] = pal.reshape(-1,3)[rear[visible]]
        for shop in self.shops:
            shop.stamp(image,shop.plates['unlit' if night else 'sun'])
        self.flood(image,mode,first)
        if power:
            image[self.bank] = mix(image[self.bank],[239,149,71],self.bank_light[self.bank]*(1 if night else .55))
            for shop in self.shops:
                shop.stamp(image,shop.plates[mode])
        image[self.structure] = self.bridge_plate(pal,night,power)
        image[self.obstacle] = pal.reshape(-1,3)[front[self.obstacle]]
        return image

    def render(self,state,echoes=True,*,first=False,flat=False):
        mode = 'night' if state in ('night','dry','unlit') else state
        power = state not in ('sun','unlit')
        night = mode=='night'
        wet = state not in ('sun','dry')
        image = self.surfaces(state,first)
        if wet:
            self.stone.wet(image,self.wet,mode)
        if power:
            if echoes:
                e = self.echo
                water = self.first_water if first else self.mirror.flat if flat else self.specular[mode]
                fragments(image,water,self.water, .95 if night else .71, e.swell)
                if wet:
                    stone = np.maximum(self.window_wet,self.post_wet)*self.stone.aperture
                    fragments(image,stone,self.wet,.96 if night else .89,e.swell)
            # Keep atmospheric light separate from actual pavement and water receivers.
            image[self.halo] = mix(image[self.halo],[248,142,49],self.glow[self.halo]*.335)
        if state in ('rain','night','dry','unlit'):
            paint_rain(image,self.rain,night)
        return image

    def save(self):
        def write(name,image):
            Image.fromarray(image).save(OUT/f'{name}-{self.ppm}.png')
        comparisons = {}
        for state in ('sun','rain','after','night'):
            old = self.render(state,first=True)
            current = self.render(state)
            change = np.any(old!=current,axis=2)
            comparisons[state] = dict(water=count(change & self.water),outside=count(change & ~self.water))
            assert comparisons[state]['water'] and not comparisons[state]['outside']
            write('first-'+state,old)
            write(state,current)
        night = current
        dry,off = self.render('dry'),self.render('unlit')
        write('dry',dry)
        write('unlit',off)
        write('flat',self.render('night',flat=True))
        unreflected = self.render('night',False)
        delta = np.any(night!=unreflected,axis=2)
        wet = np.any(night!=dry,axis=2)
        switched = np.any(night!=off,axis=2)
        optics = self.mirror.evidence
        skipped = self.window_wet>.035
        metrics = dict(size=[self.shape[1],self.shape[0]],visibleWater=count(self.water),wetPaving=count(self.wet),
                       bridgeDeck=count(self.deck),bridgeBody=count(self.ironwork),piers=count(self.pier),
                       underCover=count(self.shelter),shopCores=count(self.lamps),shopPanes=count(self.panes),
                       activeCoresOff=count(self.lamps & (off[:,:,0]>189)),
                       hotEmittersOff=count(self.emissive & (off[:,:,0]>189)),
                       darkenedEmitters=count(switched & (self.panes|self.lamps|self.lantern)),
                       onOffWater=count(switched & self.water),onOffPaving=count(switched & self.wet),
                       dryWetPixels=count(wet),deckWetPixels=count(wet & self.deck),
                       dryWetOutside=count(wet & ~self.wet),dryWetUnderCover=count(wet & self.shelter),
                       waterEcho=count(delta & self.water),pavingEcho=count(delta & self.wet),
                       echoesOutside=count(delta & ~(self.water|self.wet)),pierEcho=count(delta & self.pier),
                       dryWaterChanges=count(wet & self.water),dryWallChanges=count(wet & self.wall & ~self.wet),
                       echoesUnderCover=count(delta & self.shelter),echoesOnBridgeBody=count(delta & self.ironwork),
                       rainUnderCover=count((self.rain>0) & self.shelter),
                       offWaterOutsideEcho=count(switched & self.water & ~delta),
                       foggedGlassOrCoreLeak=count(self.emissive & (off[:,:,0].astype('i')-off[:,:,2]>89)),
                       comparisons=comparisons,mirror=optics,postWater=count((self.post_water>.16)&self.water),
                       windowWater=count((self.glass_water>.16)&self.water),windowPaving=count((self.glass_wet>.16)&self.wet),
                       lampWater=count((self.lamp_water>.16)&self.water),lampPaving=count((self.lamp_wet>.16)&self.wet),
                       windowHitsRejectedByCover=count(skipped & self.shelter),rainMarks=count(self.rain>0))
        # Exact compositing A/B, not scene-wide luma or palette matching.
        assert not any(metrics[key] for key in ('dryWetOutside','echoesOutside','pierEcho','echoesOnBridgeBody',
                                                'hotEmittersOff','rainUnderCover','offWaterOutsideEcho'))
        assert all(metrics[key] for key in ('waterEcho','pavingEcho','deckWetPixels','underCover','postWater',
                                            'windowPaving','lampPaving','windowHitsRejectedByCover'))
        assert optics['posts']['clear'] and optics['windows']['behindQuay']
        mask = mix(night,[16,16,29],.546)
        layers = [(self.water,'water'),(self.ironwork,'solid'),(self.wet,'wet'),(self.shelter,'shelter'),(delta,'echo')]
        for m,key in layers:
            mask[m] = mix(mask[m],rgb(LEGEND[key]),.77 if key!='echo' else .94)
        write('mask',mask)
        print(self.ppm, metrics,flush=True)
        return metrics


if __name__=='__main__':
    OUT.mkdir(exist_ok=True,parents=True)
    inputs = dict(sources(PIPE))
    results = {str(ppm):Canal(ppm,inputs).save() for ppm in (16,24)}
    evidence = dict(densities=results,legend=LEGEND,methods={
        'camera':'Orthographic Pixel B, 44 x 30 projected metres. Independent native world, mesh and aperture grids at 16 and 24 pixels/metre.',
        'sources':'Approved selected/book day and night plates; production shop and clock GLBs and Finish recipes, production CircuitFrame. Original tide bridge mesh and gardens. PixelFX weather/rain foreground plus receiver contacts.',
        'echo':'Water reflects about world Y=-1.58 m. Reflected-eye depth rejects hidden emitters; the far quay is tested at the street-plane crossing. Waves break the surviving light into local streaks. Stone still uses the first painting.',
        'night-unlit':'Same rain and camera; lamps and aperture materials switched off, no direct portal fans, no reflected lamp layer. Other bright surfaces can still catch skylight.',
        'night-dry':'Same rainy atmosphere, clock, lights and water. Only paving seal, puddles and their echoes are disabled.',
        'echo-only':'Count exact RGB differences against a fresh rainy-night composition disabling only the lamp and window reflection layers. Window/lamp footprint counts use strength above 0.16 before final modulation; shelter probe above 0.035.',
        'mirror':'Compare first and revised seed rows to independently reflected world points (pixels; all in-frame candidates, before clipping and waves). Counts behind each obstruction may overlap. flat is a diagnostic with sharp unbroken lamp seeds only; the surrounding water remains textured.',
        'comparisons':'Full-frame RGB difference vs regenerated first plate. No change outside visible water, including all stone and wet paving.',
        'cover':'Upward tread samples within the vertical footprint of the canvas and porch/arcade meshes. Pier, deck, rails and lamp ownership come from depth-tested triangles.'})
    (OUT/'evidence.json').write_text(json.dumps(evidence,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
