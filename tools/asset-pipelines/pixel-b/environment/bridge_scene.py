"""Canal, bookshop and tide-clock bridge at a fixed orthographic camera."""
import numpy as np
from scipy.ndimage import binary_dilation, gaussian_filter

import raster
from clock_street import avenue
from paint import pattern
from selection_query import require
from . import bridge as b
from .export import SKIES, save
from .hints import DARK, lamp, measure
from .layout import Layout, banks
from .mirror import Mirror
from .reflections import Echo, fragments, mix, samples
from .water import Paving, export_pool, flood, waves


WATER = {
    'sun': '173547 215557 27716d 2b8780 41a29a 5eb5a4 8ccdc2 d6f3ce',
    'rain': '1a3048 244354 315669 3c677b 497a8e 588d9f 88b4bc c5dae1',
    'after': '192d43 224659 286171 26778a 388e95 5ca5a3 91cabc d7efce',
    'night': '0b1227 101e35 112b43 113750 154461 235672 418198 90c1c8'
}

HUES = ['rock','rock','sand','iron','road','copper','iron','cedar','red','pine','sand']
DAYLIGHT = {'sun':1,'night':0,'rain':.605,'after':.83}


class Canal:
    def __init__(self, layout, *, off=0, inspect=False):
        self.layout = layout
        self.hints = {}
        self.ppm = ppm = layout.ppm
        self.shape = layout.shape
        self.shops = layout.shops
        self.keys = ('west','fixed')[:len(layout.lamps)]
        self.owners = np.zeros(self.shape,'u1')
        v,u = np.indices(self.shape,'f')
        u,v = (u+.5)*16/ppm,(v+.5)*16/ppm
        self.u,self.v = u,v
        self.shore,self.landing = banks(layout.terrain,u)
        self.waterline = self.shore+layout.level*16*raster.VIEW[1,1]
        self.garden = layout.garden
        self.base = (v<self.shore)|(v>=self.landing)
        self.wall = (v>=self.shore)&(v<self.waterline)&(v<self.landing)
        du,dv = u/16-b.ROOT[0], v/16-b.ROOT[1]
        self.x,self.z = (du+2*dv)/np.sqrt(2),(2*dv-du)/np.sqrt(2)
        self.shop = np.zeros(self.shape,bool)
        self.shelter = np.zeros_like(self.shop)
        panes,lamps,step = (self.shop.copy() for _ in range(3))
        self.rise = np.zeros(self.shape,'f')
        model,self.posts = layout.geometry()
        depth,node,self.mat,self.normal,part,self.mirrored,tri,names = b.project(
            model,ppm,b.ROOT,self.shape[::-1],underside_level=None if inspect else layout.level)
        # Compare all buildings and procedural solids in the same camera depth buffer.
        for shop in self.shops:
            z = shop.depth[shop.crop] + shop.pos @ raster.VIEW[2]
            closer = shop.visible[shop.crop] & (z > depth[shop.area])
            self.owners[shop.area][closer] = shop.idx
            depth[shop.area][closer] = z[closer]
        for shop in self.shops:
            shop.mask = self.owners[shop.area] == shop.idx
            pane,lamp,_ = shop.signals['sun']
            for plate,mask in [(self.shop,shop.visible),(self.shelter,shop.cover),(panes,pane),
                               (lamps,lamp),(step,shop.floor),(self.rise,shop.rise)]:
                shop.stamp(plate,mask)
        self.structure = (node>0) & ~self.shop
        self.mat[self.shop] = 0
        for i,(idx,_) in enumerate(layout.lamps):
            self.owners[part(f'quay{i}_') & self.structure] = idx
        for idx,*_ in layout.solids:
            self.owners[part(f'item{idx}_') & self.structure] = idx
        self.deck = part('deck','cornice') & self.structure & (self.normal[:,:,1]>.66)
        self.arch = part('voussoir','lip','dial')
        self.world = np.dstack([du,dv,depth]) @ raster.VIEW
        self.deck_pos = self.world[self.structure]
        self.bank = (self.garden.rear==255) & self.base & ~self.shop & ~self.structure
        self.obstacle = self.garden.front!=255
        self.water = ~self.base & ~self.wall & ~self.shop & ~self.structure & ~self.obstacle
        require(self.water.any(), 'terrain', 'visible water inside the frame')
        self.pads = self.water & (self.garden.pads!=255)
        self.owners[self.obstacle] = self.garden.foreground_ids[self.obstacle]
        self.owners[self.pads] = self.garden.pad_ids[self.pads]
        for idx,_,x,y,_,_,ink in layout.sprites:
            h,w = ink.shape
            self.owners[y:y+h,x:x+w][ink!=255] = idx
        if inspect and not self.keys and not any(t['kind']=='power' for shop in self.shops for t in shop.targets.values()):
            return
        layout.coverage(self,step)
        self.wet = (self.bank|step|self.deck) & ~self.obstacle & ~self.shelter
        self.pier = part('pier') & self.structure & ~self.obstacle
        visible = ~self.obstacle & ~self.structure
        self.panes,self.lamps = panes & visible,lamps & visible
        glass = (self.mat==b.GLASS) & ~self.obstacle
        self.switches = [glass & part(f'quay{i}_') for i in range(len(self.keys))]
        self.steady = glass & ~part('quay')
        for i,mask in enumerate(self.switches):
            require(mask.any(), self.keys[i], 'a visible lamp core inside the frame','EMPTY')
        self.echo = Echo(ppm,u,v)
        self.shadows(tri,names,inspect)
        # Use the model's surface coordinates for wet raised treads.
        dx,_,dz = self.world.transpose(2,0,1)
        self.stone = Paving(np.where(self.deck,dx,self.x),np.where(self.deck,dz,self.z),self.echo)
        self.reflections(off,inspect)
        if inspect:
            if self.apertures:
                for group in self.groups(SKIES):
                    self.illuminate(group,inspect=True)
            return
        self.waves()
        self.paving()
        self.light_shade(node)

    def shadows(self,tri,names,inspect):
        # Re-project all the solids against the Pixel B key on the street plane.
        ground = [tri]
        for shop in self.shops:
            ground.append(shop.mesh+shop.pos)
        mesh = np.concatenate(ground)
        a,p,q = mesh.transpose(1,0,2)
        piers = np.zeros(len(mesh),bool)
        piers[:len(tri)] = np.char.startswith(names,'pier')
        self.mirror = Mirror(self,mesh,np.cross(p-a,q-a),root=b.ROOT,level=self.layout.level,
                             obstacle=self.structure|self.obstacle,reflected=self.mirrored,
                             blockers={'behindReflectedPier':piers},foreground=self.pier)
        if inspect:
            return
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
        # Separate the two quay fixtures from the always-on bridge lights.
        # Evaluate spill in world metres and only on the actual receivers.
        x,z = self.x[self.bank],self.z[self.bank]
        pos = np.stack([x,np.zeros(len(x)),z],axis=1)
        self.spills = [shop.light(pos)*.105 for shop in self.shops]
        self.bounces = []
        for posts in [self.posts[len(self.keys):], *[self.posts[i:i+1] for i in range(len(self.keys))]]:
            deck = np.zeros_like(tone)
            bank = np.zeros(len(x),'f')
            for pos in posts:
                distance = np.linalg.norm(self.deck_pos-pos,axis=1)
                deck += np.maximum(0,1-distance/4.84)**1.56
                if pos[1]<4:
                    bank += np.maximum(0,1-np.hypot(x-pos[0],z-pos[2])/3.07)**1.6
            self.bounces.append((deck,bank*.73))

    def waves(self):
        e = self.echo
        u,v = self.u,self.v
        beam = self.x-self.layout.level*raster.VIEW[1,1]*np.sqrt(2)
        shade = np.clip(1.3-abs(beam)/5.45,0,1)*1.25 if self.layout.furnished else self.covered*.7
        self.shade = shade[self.water]
        self.water_tone,self.foam = waves(u,v,e,self.waterline,self.landing,shade)
        i = np.rint((u+e.ripple)*self.ppm/16-.5).astype('i').clip(0,self.shape[1]-1)
        j = np.rint((v+7*(e.wave-.5))*self.ppm/16-.5).astype('i').clip(0,self.shape[0]-1)
        self.under = self.mirrored[j,i]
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

    def reflections(self,off,inspect):
        # Rain impacts and surface geometry follow the fixtures even during a blackout.
        self.rise[self.structure] = self.deck_pos[:,1]*raster.VIEW[1,1]
        self.seeds, self.wet_lights = {}, []
        self.apertures = []
        self.power = {}
        for shop in self.shops:
            for name,target in shop.targets.items():
                if target['kind']!='power':
                    continue
                scope = shop.name+'/'+name
                mask = target['mask'][shop.crop] & (self.owners[shop.area]==shop.idx)
                if mask.any():
                    self.apertures.append((scope,shop.area,mask))
                    self.power[scope] = target['power']
                    self.hints[scope] = dict(sun=DARK)
        for key,mask in [('posts',self.steady), *zip(self.keys,self.switches)]:
            if inspect and key=='posts':
                continue
            y,x = np.nonzero(mask)
            h = -self.rise[y,x]
            color = np.full((len(x),3),255,'u1')
            paths = {} if key!='posts' else None
            self.seeds[key] = self.mirror.project((y,x,h,color),key,paths=paths,inspect=inspect)
            wet = None if inspect else self.echo.image((y,x,np.minimum(h,2.61),color))
            if key == 'posts':
                self.post_wet = wet
            else:
                index = self.keys.index(key)
                name = self.layout.lamp_ids[index]
                self.hints[name] = lamp(index, measure(self,paths.get(key),field=wet,max_rise=2.61),off)
                self.wet_lights.append(wet)

    def signals(self,sky,inspect):
        panes, lamps = np.zeros_like(self.shop), np.zeros_like(self.shop)
        paint = np.zeros((*self.shape,3),'u1')
        spill = 0
        for i,shop in enumerate(self.shops):
            pane,lamp,entry = shop.signals[sky]
            shop.stamp(panes,pane)
            shop.stamp(lamps,lamp)
            shop.stamp(paint,shop.plates[sky])
            if entry and not inspect:
                spill = spill + self.spills[i]
        panes &= self.panes
        lamps &= self.lamps
        return panes,lamps,paint,spill

    def illuminate(self,group,*,inspect=False):
        panes,lamps,paint,self.spill = self.signals(group[0],inspect)
        if not inspect:
            self.live = panes | lamps
            self.partial = bool(self.apertures) and not np.array_equal(self.live,self.panes|self.lamps)
            self.static = self.seeds['posts'].copy()
            self.static_wet = self.post_wet.copy()
        paths = {}
        for name,mask in [('windows',panes),('shop',lamps)]:
            points = samples(paint,mask,self.rise)
            keys = [name if sky=='night' else f'{name}-{sky}' for sky in group]
            seed = self.mirror.project(points,keys[0],apertures=self.apertures,
                                       paths=paths if self.apertures else None,inspect=inspect)
            if inspect:
                continue
            for key in keys[1:]:
                self.mirror.evidence[key] = self.mirror.evidence[keys[0]]
            np.maximum(self.static,seed,out=self.static)
            np.maximum(self.static_wet,self.echo.image(points),out=self.static_wet)
            if name=='windows' and not hasattr(self,'rain_anchor'):
                self.rain_anchor = seed if np.array_equal(panes,self.panes) else self.mirror.project(
                    samples(paint,self.panes,self.rise),'fixtures')
        for scope,power in self.power.items():
            hint = measure(self,paths.get(scope)) if any(power[sky] for sky in group) else DARK
            for sky in group:
                self.hints[scope][sky] = hint if power[sky] else DARK

    def switch(self,off):
        self.glass = self.steady.copy()
        deck,bank = self.bounces[0]
        self.post_light,self.bank_light = deck.copy(),bank.copy()
        self.amber = self.static.copy()
        self.stone_light = self.static_wet.copy()
        for i,key in enumerate(self.keys):
            if off & (1<<i):
                continue
            self.glass |= self.switches[i]
            self.post_light += self.bounces[i+1][0]
            self.bank_light += self.bounces[i+1][1]
            np.maximum(self.amber,self.seeds[key],out=self.amber)
            np.maximum(self.stone_light,self.wet_lights[i],out=self.stone_light)
        self.post_light = np.rint(self.post_light.clip(0,1)*9)/9
        np.maximum(self.bank_light,self.spill,out=self.bank_light)
        self.stone_light *= self.stone.aperture
        self.emitters = self.live | self.glass
        self.glow = gaussian_filter(self.emitters.astype('f'),self.ppm*.479)
        # Powered enclosures retain their authored trim light behind the dividing piers.
        # Outside them only the remaining emitters feed the diffuse wash.
        if self.partial:
            trim = gaussian_filter((self.panes|self.lamps|self.glass).astype('f'),self.ppm*.479)
            for _,area,mask in self.apertures:
                if (mask & self.live[area]).any():
                    self.glow[area][mask] = trim[area][mask]
        self.halo = (self.glow>.019) & (self.shop|self.structure) & ~(self.shelter|self.wet|self.emitters|self.obstacle)

    def bridge_plate(self,pal,night,power):
        mat = self.mat[self.structure]
        light = self.brightness
        if night:
            light = light-.41+1.09*(mat==b.TRIM)+.74*(mat==b.BLOCK)
        image = pal[[list(avenue.COLORS).index(s) for s in HUES]][mat,np.rint(light).clip(0,6).astype('i')]
        if power:
            image = mix(image,[255,162,69],self.post_light*(.91 if night else .29))
            lamp = self.glass[self.structure]
            image[lamp] = np.where((self.normal[self.structure][lamp,0]>.14)[:,None], [255,205,86],[255,249,175])
        return image

    def render(self,mode,*,reflections=True,stone=True,power=True):
        power &= mode!='sun'
        night = mode=='night'
        pal = mix(self.noct,self.sun,DAYLIGHT[mode])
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
            shop.stamp(image,shop.ambient[mode])
        if reflections:
            palette = flood(image,WATER[mode],self.water,self.water_tone,self.foam,self.under)
            edge = self.froth & self.water
            image[edge] = mix(image[edge],palette[7],.61)
            self.mirror.ambient(image,mode)
        if power:
            image[self.bank] = mix(image[self.bank],[239,149,71],self.bank_light*(1 if night else .55))
            for shop in self.shops:
                shop.stamp(image,shop.plates[mode])
        image[self.structure] = self.bridge_plate(pal,night,power)
        if stone and mode!='sun':
            self.stone.wet(image,self.wet,mode)
            if power:
                fragments(image,self.stone_light,self.wet,.96 if night else .89,self.echo.swell)
        if power:
            if reflections:
                glints = self.mirror.glints(self.amber,mode)
                fragments(image,glints,self.water,.95 if night else .71,self.echo.swell)
            image[self.halo] = mix(image[self.halo],[248,142,49],self.glow[self.halo]*.335)
        image[self.obstacle] = pal.reshape(-1,3)[front[self.obstacle]]
        image[self.pads] = pal.reshape(-1,3)[self.garden.pads[self.pads]]
        return image

    def surface(self):
        rise = np.rint(-self.rise*self.ppm).clip(0,255).astype('u1')
        types = np.zeros(self.shape,'u1')
        types[self.structure | self.shop | self.wall] = 5
        types[self.water] = 1
        types[self.covered] = 7
        types[self.wet] = 2
        types[self.shelter] = 3
        types[self.obstacle | self.pads] = 4
        rise[types==4] = 255
        fixtures = self.panes | self.lamps | self.steady
        for mask in self.switches:
            fixtures |= mask
        return np.dstack([rise,types,4*fixtures.astype('u1')])

    def groups(self,skies):
        groups = {}
        for sky in ('night','rain','after'):
            if sky not in skies:
                continue
            # Group identical emitter states. Non-luminous paint never changes the optical field.
            identity = []
            for shop in self.shops:
                pane,lamp,entry = shop.signals[sky]
                identity.extend((entry,np.packbits(pane).tobytes(),shop.plates[sky][pane|lamp].tobytes()))
            groups.setdefault(tuple(identity),[]).append(sky)
        return groups.values()

    def emit(self,out,skies):
        surface = self.surface()
        master = {'sun':self.render('sun')} if 'sun' in skies else {}
        deltas = np.zeros(self.shape,bool) if self.layout.sprites else None
        self.fields = {}
        for group in self.groups(skies):
            self.illuminate(group)
            self.fields.update(dict.fromkeys(group,self.static))
            for off in range(1 << len(self.keys)):
                self.switch(off)
                for sky in group:
                    image = self.render(sky)
                    if not off:
                        master[sky] = image
                        continue
                    changed = np.any(image!=master[sky],axis=2)
                    delta = np.zeros((*self.shape,4),'u1')
                    delta[changed,:3] = image[changed]
                    delta[changed,3] = 255
                    save(out,f'{sky}-{off}',delta)
                    if deltas is not None:
                        deltas |= changed
        palettes = {sky:mix(self.noct,self.sun,DAYLIGHT[sky]).reshape(-1,3) for sky in SKIES}
        plants = self.layout.vegetation(out,self.owners,surface,master,deltas,palettes)
        if not (out/'surface.png').exists():
            save(out,'surface',surface)
        for sky,image in master.items():
            save(out,sky,image)
        return plants


def build(out, data, root, models, skies, previous, off):
    layout = Layout(data, root, models)
    canal = Canal(layout,off=off)
    plants = canal.emit(out,skies)
    lights = [canal.seeds[key] for key in canal.keys]
    height, width = canal.shape
    top = int(canal.water.any(axis=1).argmax())
    pool = export_pool(out,canal,WATER,canal.pads,canal.garden.flowers,canal.fields,lights,
                       [top,height-top,min(32,(width-1)//2)],top=top,shade=canal.shade,previous=previous)
    lamps = np.rint((b.ROOT + canal.posts[:len(lights)] @ raster.VIEW[:2].T)*layout.ppm).astype('i').tolist()
    aprons = []
    for _,at in layout.lamps:
        x,y = np.asarray(at)*layout.ppm/16
        # Project the ground spill onto visible wet paving, not the full lamp bounding box.
        v,u = np.nonzero(canal.wet & (abs(canal.u-at[0])<21) & (abs(canal.v-at[1])<12))
        if len(u):
            i = np.argmin((u-x)**2 + (v-y-layout.ppm*.25)**2)
            aprons.append([int(u[i]),int(v[i]),round(layout.ppm*.5)])
    reflections = []
    for seed in (() if previous else (*reversed(lights),canal.seeds['posts'],canal.rain_anchor)):
        y,x = np.nonzero((seed>0) & ~canal.covered & ~canal.pads)
        if len(x):
            i = np.argmin((x-x.mean())**2 + (y-y.mean())**2)
            reflections.append([int(x[i]),int(y[i])])
    scene = dict(width=width,height=height,ppm=layout.ppm,level=layout.level,pool=pool,
                 lamps=lamps,aprons=aprons,reflections=previous['reflections'] if previous else reflections,
                 eaves=layout.eaves,petals=[])
    if plants:
        scene['plants'] = plants
    return scene, canal.owners, canal.shops, canal.hints
