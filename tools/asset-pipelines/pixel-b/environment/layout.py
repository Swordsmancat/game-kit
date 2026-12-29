"""Plan coordinates to model instances, receiver footprints and anchored garden layers."""
import numpy as np
from PIL import Image

import raster
from clock_street import avenue
from selection_query import require, typed
from . import bridge as b
from .export import DEFAULT_LOOK, SKIES, save
from .garden import Garden, IVY, PADS
from .reflections import Building
from .source import SOURCE, point


def template(lamp):
    data = dict(kind=SOURCE, id='bridge', title='雨后桥头', width=b.WIDTH*24, height=b.HEIGHT*24,
                camera='ortho', ppm=24, level=b.WATER, terrain=dict(kind='canal', bridge=True),
                assets={'lantern':dict(kind='lamp')}, objects=[], look=DEFAULT_LOOK.copy())
    def place(name, asset, label, at):
        data['objects'].append(dict(id=name, asset=asset, label=label, at=list(at)))
    for name, label, at in [('shop','月叶书店',b.BOOK), ('clock','铜摆钟表铺',b.CLOCK)]:
        data['assets'][name] = dict(kind='building',model=f'{name}.glb',recipe=f'{name}.json')
        place(name,name,label,(at*16).tolist())
    place('west','lantern','西岸灯',b.WEST[lamp])
    place('east','lantern','东岸灯',b.EAST)
    for builtin, kind, label, entries in [('ivy','plant','垂藤',[(x,float(b.shoreline(x)-1),r) for x,r in IVY]),
                                          ('lily','pad','睡莲',PADS)]:
        for i,(x,y,r) in enumerate(entries,1):
            name = f'{builtin}-{r}'
            data['assets'][name] = dict(kind=kind,builtin=builtin,radius=r)
            place(f'{builtin}-{i}',name,f'{label} {i}',[x,y])
    return data


def validate(data):
    terrain = data['terrain']
    if terrain.get('bridge') is True:
        require(terrain.keys() == {'kind','bridge'} and data['level'] < -1.02, 'bridge',
                'the bridge banks and water below the first pier course (-1.02 m)')
    else:
        require(terrain.keys() == {'kind','shore','landing'}, 'canal', 'shore and landing polylines')
        for key in ('shore','landing'):
            line = terrain[key]
            require(type(line) is list and len(line)>=2 and all(point(p) for p in line) and
                    all(a[0] < c[0] for a,c in zip(line,line[1:])), key, 'plan points in increasing x order')
    for name,asset in data['assets'].items():
        kind = asset['kind']
        if kind == 'lamp':
            require(len(asset) == 1, name, 'a lamp')
        elif kind == 'building':
            require(asset.keys() == {'kind','model','recipe'}, name, 'a Pixel B GLB and its Finish recipe')
        elif kind in ('roof','post'):
            size = asset.get('size')
            require(asset.keys() == {'kind','size'} and type(size) is list and len(size)==3 and
                    all(typed(x,'number') and .1 <= x <= 256 for x in size), name, 'width, depth and height in metres')
        elif kind in ('pad','plant'):
            if 'builtin' in asset:
                require(asset.keys() == {'kind','builtin','radius'} and asset['builtin'] == ('ivy' if kind=='plant' else 'lily')
                        and type(asset['radius']) is int and 4 <= asset['radius'] <= 128, name, 'ivy or lily with plan radius 4–128')
            else:
                fields = {'kind','image','anchor'}
                if kind == 'plant':
                    fields.add('motion')
                    require(asset.get('motion') in ('vine','grass'), name, 'vine or grass')
                require(asset.keys() == fields and point(asset['anchor']) and all(type(x) is int for x in asset['anchor']),
                        name, 'indexed PNG with integer pixel anchor')
        else:
            raise ValueError(f'Unknown canal asset type {kind}')


def banks(terrain,u):
    if terrain.get('bridge'):
        return b.shoreline(u), b.landing(u)
    return tuple(np.interp(u,*zip(*terrain[key])) for key in ('shore','landing'))


class Layout:
    def __init__(self, data, root, models):
        self.ppm, self.level = data['ppm'], data['level']
        self.shape = data['height'], data['width']
        self.terrain = data['terrain']
        self.furnished = self.terrain.get('bridge', False)
        self.shops, self.lamps, self.solids, self.roofs, self.sprites = [], [], [], [], []
        garden = {'ivy':[], 'lily':[]}
        images = []
        for idx,obj in enumerate(data['objects'],1):
            at = obj['at']
            asset = data['assets'][obj['asset']]
            kind = asset['kind']
            if kind == 'building':
                files = root/asset['model'], root/asset['recipe'], self.ppm
                if files not in models:
                    models[files] = Building(*files)
                house = models[files].place(at,self.ppm,self.shape)
                house.idx = idx
                self.shops.append(house)
                if house.roofs:
                    low,high = np.asarray(house.roofs).transpose(1,0,2)
                    self.roofs.append((low.min(0)+house.pos,high.max(0)+house.pos))
            elif kind == 'lamp':
                u,v = at
                shore,landing = banks(self.terrain,u)
                require(v < shore or v >= landing, obj['id'], 'a paved lamp base outside the canal', 'SCOPE')
                self.lamps.append((idx,at))
            elif kind in ('roof','post'):
                self.solids.append((idx,kind,b.point(*at),asset['size']))
            elif 'builtin' in asset:
                garden[asset['builtin']].append((idx,at,asset['radius']))
            else:
                images.append((idx,at,asset))
        require(len({tuple(at) for _,at in self.lamps}) == len(self.lamps), 'lamps', 'distinct positions')
        self.garden = Garden(self.ppm,self.shape,self.furnished,garden)
        for idx,at,asset in images:
            self.place_image(idx,at,asset,root/asset['image'])

    def geometry(self):
        model,posts = b.bridge([at for _,at in self.lamps],self.level,self.furnished)
        for idx,kind,pos,(w,d,h) in self.solids:
            name = f'item{idx}_'
            if kind == 'roof':
                model.box(name+'tiles',b.JADE,pos+[0,h,0],(w,.18,d))
                model.box(name+'rim',b.BRASS,pos+[0,h-.105,0],(w+.03,.064,d+.03))
                box = np.array([w,.18,d])*.5
                self.roofs.append((pos+[0,h,0]-box,pos+[0,h,0]+box))
            else:
                base = min(0,self.level)
                model.box(name+'stone',b.MASONRY,pos+[0,(base+h)/2,0],(w,h-base,d))
                model.box(name+'cap',b.TRIM,pos+[0,h,0],(w*1.08,.125,d*1.08))
        return model, posts

    def place_image(self,idx,at,asset,path):
        with Image.open(path) as image:
            require(image.format == 'PNG' and image.mode in ('P','L'), path, 'an indexed Pixel B garden PNG')
            ink = np.asarray(image)
            h,w = ink.shape
        ax,ay = asset['anchor']
        x,y = (np.rint(np.array(at)*self.ppm/16).astype(int)-[ax,ay]).tolist()
        require(0 <= ax < w and 0 <= ay < h and 0 <= x <= self.shape[1]-w and 0 <= y <= self.shape[0]-h,
                path, 'anchor in sprite and sprite inside frame')
        mask = ink!=255
        require(mask.any() and ink[mask].max() < 7*len(avenue.COLORS), path, 'garden palette indices or 255')
        area = np.s_[y:y+h,x:x+w]
        if asset['kind']=='pad':
            self.garden.pad_ids[area][mask] = idx
            self.garden.pads[area][mask] = ink[mask]
            self.garden.flowers[area][mask] = np.isin(ink[mask],[17,19])
        else:
            kind = asset['motion']
            require(ay > 0 if kind == 'grass' else ay < h-1, path, 'a positive distance to the tip')
            self.sprites.append((idx,kind,x,y,x+ax,y+ay,ink))

    def coverage(self, scene, steps):
        # A plan point at water level appears below its ground projection.
        shift = -self.level*raster.VIEW[1,1]*np.sqrt(2)
        x,z = scene.x+shift,scene.z+shift
        if self.furnished:
            scene.covered = scene.water & (abs(x)<=b.CORNICE+b.CORNICE_WIDTH/2) & (z>=0) & (z<=b.SPAN)
        else:
            scene.covered = np.zeros(self.shape,bool)
        floor = scene.bank | steps | scene.deck
        self.eaves = []
        for lo,hi in self.roofs:
            scene.covered |= scene.water & (x>=lo[0]) & (x<=hi[0]) & (z>=lo[2]) & (z<=hi[2])
            scene.shelter |= floor & (scene.x>=lo[0]) & (scene.x<=hi[0]) & (scene.z>=lo[2]) & (scene.z<=hi[2])
            # Two drips along the exposed +Z edge. Its projected landing line has slope 1/2.
            for t in (.17,.83):
                p = np.array([lo[0]+(hi[0]-lo[0])*t,lo[1],hi[2]])
                u,v = (b.ROOT+raster.VIEW[:2]@p)*self.ppm
                landing = v - raster.VIEW[1,1]*lo[1]*self.ppm
                if 0 <= u < self.shape[1] and 0 <= v < self.shape[0]:
                    self.eaves.append([round(u),round(v),.5,round(landing-u*.5)])
        scene.shelter &= ~scene.obstacle

    def vegetation(self, out, owners, surface, masters, deltas, palettes):
        if not self.sprites:
            return None
        width = self.shape[1]
        footprint = np.zeros(self.shape,bool)
        sprites, images = [], []
        row = 0
        for idx,kind,x,y,ax,ay,ink in self.sprites:
            h,w = ink.shape
            mask = ink!=255
            footprint[y:y+h,x:x+w][mask] = True
            owners[y:y+h,x:x+w][mask] = idx
            sprites.append([kind,x,y,ax,ay,0,row,w,h])
            images.append(ink)
            row += h
        require(row<=8192, 'plants','a vegetation atlas at most 8192 rows tall')
        require(not np.isin(surface[:,:,1][footprint],[1,7]).any() and not (footprint & deltas).any(),
                'plants','fixed background pixels clear of water and lamp deltas','SCOPE')
        surface[footprint] = [255,4,0]
        atlas = np.full((row,width),255,'u1')
        rows = (int(footprint.sum())+width-1)//width
        bare = np.zeros((rows*len(SKIES),width,3),'u1')
        for i,sky in enumerate(SKIES):
            bare[i*rows:(i+1)*rows].reshape(-1,3)[:footprint.sum()] = masters[sky][footprint]
        for sprite,ink in zip(sprites,images):
            _,x,y,_,_,_,v,w,h = sprite
            atlas[v:v+h,:w] = ink
            mask = ink!=255
            for sky in SKIES:
                masters[sky][y:y+h,x:x+w][mask] = palettes[sky][ink[mask]]
        save(out,'vegetation',atlas)
        save(out,'vegetation-bare',bare)
        # Grass and hanging vines have no tree crown or moving canopy shadow.
        save(out,'vegetation-shade',np.zeros((1,1,3),'u1'))
        return dict(sprites=sprites,rows=rows,shade=[0,0,1,1],crown=[0,0,1,1],
                    palettes={k:v.tolist() for k,v in palettes.items()})
