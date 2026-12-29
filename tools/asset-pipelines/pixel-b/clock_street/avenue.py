"""Dressed tramway. The book is the origin of the common Y-up world."""
from math import cos, sin, pi, sqrt
from random import Random

import numpy as np
from PIL import Image, ImageDraw

import raster
from paint import pattern


class Model:
    def __init__(self):
        self.pieces = {}

    def solid(self, name, material, low, high):
        # Two convex rings. Wind outwards even when the section was drawn in the other plane.
        count = len(low)
        points = np.array([*low, *high], '<f4')
        faces = [(0,i,i+1) for i in range(1,count-1)]
        faces += [(count,count+i+1,count+i) for i in range(1,count-1)]
        for i in range(count):
            j = (i+1) % count
            faces.extend([(i,i+count,j),(j,i+count,j+count)])
        indices = np.asarray(faces, '<u2')
        a,b,c = points[indices[0]]
        if np.cross(b-a,c-a) @ (a-points.mean(axis=0)) < 0:
            indices = indices[:,::-1]
        if name in self.pieces:
            raise ValueError(name)
        self.pieces[name] = material, points, indices

    def box(self, name, material, position, size, taper=1., shear=(0.,0.)):
        x,y,z = position
        w,h,d = np.array(size)/2
        def ring(s, r, dx, dz):
            return [(x+dx+i*w*r,y+s*h,z+dz+j*d*r) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        self.solid(name,material,ring(-1,1,0,0),ring(1,taper,*shear))

    def lathe(self, name, material, origin, axis, radius, end=None, n=12):
        normal = np.asarray(axis)/np.linalg.norm(axis)
        right = np.cross(normal, [0,1,0] if abs(normal[1])<.96 else [1,0,0])
        right /= np.linalg.norm(right)
        up = np.cross(normal,right)
        angle = np.arange(n)[:,None]*(2*pi/n)
        ring = right*np.cos(angle) + up*np.sin(angle)
        self.solid(name,material,origin+ring*radius,np.add(origin,axis)+ring*(radius if end is None else end))


ORIGIN = np.array([188,226]) / 16
SIZE = np.array([704,396]) / 16


def ground(u,v):
    return np.array([(u+2*v)/sqrt(2),0.,(2*v-u)/sqrt(2)])


SHOP = ground(322/16,-10/16)


def pavement(ppm):
    w,h = np.rint(SIZE*ppm).astype(int)
    v,u = np.indices((h,w),dtype='f')
    u,v = (u+.5)/ppm-ORIGIN[0],(v+.5)/ppm-ORIGIN[1]
    x,z = (u+2*v)/sqrt(2),(2*v-u)/sqrt(2)
    return x,z


def props():
    model = Model()
    box,rod = model.box,model.lathe
    # Book return slot, luggage, a bench on stone end caps and a timetable post.
    def seat(name,x,z):
        for i in (-1,1):
            box(name+f'leg{i}','iron',(x+i*1.08,.26,z),(.16,.53,.78))
            box(name+f'shoe{i}','rock',(x+i*1.08,.078,z),(.33,.16,.86))
            rod(name+f'side{i}','iron',(x+i*1.08,.35,z-.3),(0,.941,-.132),.069)
        for i in range(4):
            box(name+f'plank{i}','cedar',(x,.557,z+.184*(i-1.5)),(2.84,.107,.155))
        for i in range(3):
            box(name+f'back{i}','cedar',(x,.843+.177*i,z-.35-.044*i),(2.84,.137,.09))
    seat('seat',1.23,8.87)
    seat('queue',27.7,-10.76)
    for j,(x,z,w) in enumerate([(-1.089,8.91,1.02),(-1.94,9.01,.62),(24.34,-10.76,.91),(25.09,-10.45,.57)]):
        box(f'case{j}','leather' if j%2 else 'cedar',(x,.417,z),(w,.81,.55))
        for side in (-1,1):
            box(f'strap{j}_{side}','iron',(x+side*w*.307,.428,z),(.071,.851,.594))
            box(f'buckle{j}_{side}','copper',(x+side*w*.307,.593,z+.305),(.099,.099,.05))
        rod(f'loop{j}','copper',(x-.14,.92,z),(.28,0,0),.05)
    for i,(x,z) in enumerate([(6.04,9.29),(22.82,-9.98)]):
        tag = f'Stop{i}'
        for j,(y,h,r,s,mat) in enumerate([(0,.2,.38,.32,'rock'),(.2,.66,.186,.127,'iron'),(.86,2.43,.092,.077,'iron'),
                                           (3.29,.219,.135,.135,'copper'),(3.51,.57,.07,.07,'iron'),(4.08,.182,.133,.05,'copper')]):
            rod(tag+f'base{j}',mat,(x,y,z),(0,h,0),r,s,8)
        box(tag+'board','iron',(x,2.25,z+.08),(.93,1.319,.124))
        box(tag+'sheet','sand',(x,2.25,z+.149),(.743,1.11,.057))
        for k in range(4):
            box(tag+f'slot{k}','cedar',(x,2.03+.181*k,z+.186),(.61-.077*(k%3),.069,.031))
        for k,(r,m) in enumerate([(.548,'iron'),(.463,'sand'),(.396,'red')]):
            rod(tag+f'sign{k}',m,(x,3.524,z+.116*k),(0,0,.13),r,n=20)
        box(tag+'route','sand',(x,3.52,z+.383),(.563,.116,.063))
    for i,(x,z) in enumerate([(-4.9,8.7),(8.9,7.5),(8.9,8.8),(8.9,10.1),(9.1,-5.9),(10.38,-6.74),
                              (15.75,-8.88),(17.23,-9.12),(20.97,-9.17),(25.75,-9.25),(27.7,-9.25),(29.67,-9.25)]):
        rod(f'bol{i}','iron',(x,0,z),(0,.698,0),.165,.119,8)
        rod(f'cap{i}','copper',(x,.612,z),(0,.138,0),.155,.121,8)
    # Back garden wall, pale coping, and a short wrought fence on each side of the avenue.
    for end,(x,z,n,turn) in enumerate([(-14,-8.8,9,0),(2.9,-26,10,1),(-9.93,-5.74,10,1),
                                        (6.7,-24.32,14,0),(16.9,1.29,7,1),(23,-3.09,8,0)]):
        def at(d,y):
            return x+(1-turn)*d,y,z+turn*d
        def size(w,h,d):
            return (d,h,w) if turn else (w,h,d)
        tag = f'fence{end}'
        for m,y,h,w,mat in [(0,.309,.628,.49,'rock'),(1,.66,.128,.62,'sand'),(2,.9,.07,.089,'iron'),(3,1.54,.083,.081,'iron')]:
            box(tag+f'rail{m}',mat,at(n,y),size(n*2,h,w))
        for m in range(n+1):
            box(tag+f'pier{m}','rock',at(m*2,.87),(.36,1.74,.36))
            box(tag+f'tip{m}','sand',at(m*2,1.795),(.51,.18,.51),.82)
            if m<n:
                for k in range(4):
                    box(tag+f'bar{m}_{k}','iron',at(m*2+(k+1)*.4,1.18),(.068,.89,.068))
    return model


COLORS = {
    'road': ('645c63 72686a 80736e 96816f aa917d c2a68c dfbe92', '15192c 192038 1e2740 25304b 303b56 404d69 556279'),
    'rock': ('564f58 6a6267 827575 a48d7b bca58f d8bb98 ead2aa','16182d 1a213a 252b46 303955 414b69 566381 687698'),
    'sand': ('735b5a 886e67 9e8372 bda184 d2b690 e2c79d f6dca8','1a1d33 252c45 303951 414d68 5c6683 6e7f9c 8a96ad'),
    'iron': ('26233a 343344 413d50 4c4d5d 615c63 867772 9f8874','0d1125 10152d 171d35 1c2844 293350 364365 535b76'),
    'metal': ('484154 544f5b 6c6262 877874 a59b92 cfbd9b e9d098','11132a 141831 1c223d 242e4d 394462 566686 7e8ca4'),
    'cedar': ('45293a 5c383e 794745 97563e b27549 d89553 f1bc64','15162b 1f1930 302039 40293d 573443 744645 945a48'),
    'leather': ('352738 442d3d 58373c 704139 8c5039 ab683f c18548','141426 17182c 221933 33213a 41283b 55313d 704541'),
    'red': ('491f36 692536 912f39 ae3940 d14f47 e16c51 f99d66','201631 321932 492237 62283b 7d343e 9d4847 af5f51'),
    'copper': ('53363d 70423f 845138 a1683b be8846 e7ac54 fbd773','1e1b32 282037 38263c 492f40 69453d 905944 be8053'),
    'leaf': ('20333b 233e42 265148 386650 527d4e 7c9956 a4b85d','0e1427 101c31 14243b 192f45 203d50 28515e 36696d'),
    'pine': ('192d39 1b3a3c 1e4d46 2c6050 3a7659 588e61 7eab66','0c1428 0f1b31 112338 162d44 19384d 214557 285765'),
    'russet': ('4a3343 693e40 864c3c ab6439 ca843d dfaa4c f4cd68','15192c 211c30 2c2137 382a40 4e3548 624554 815958'),
}


def palettes(period):
    for day,night in COLORS.values():
        a,b = (np.frombuffer(bytes.fromhex(ramp),'u1').reshape(-1,3) for ramp in [day,night])
        if period=='day':
            yield a
        elif period=='night':
            yield b
        else:
            yield np.rint(.46*a*[1.13,.937,.896]+.54*b*[1.31,.97,1.133]).clip(0,255).astype('u1')


def shadow(tris, ppm, shape):
    # Parallel rays from Pixel B's key light, on the common plane under both models.
    projected = tris - tris[:,:,1:2]*(raster.SUN[2]/raster.SUN[2,1])
    a,b,c = projected.transpose(1,0,2)
    normals = np.cross(b-a,c-a)
    height,width = shape
    empty = np.zeros_like(projected[:1])
    _,faces = raster.raster(np.concatenate((empty,projected)),np.vstack([[0,0,0],normals]),raster.VIEW,ppm,width,height,ORIGIN*ppm)
    return faces>0


def trees(board,ppm):
    # Windward contour tufts share a branch, a value grouping and a species ramp.
    image = Image.fromarray(board)
    draw = ImageDraw.Draw(image)
    rng = Random(325)
    def project(point):
        return tuple(np.rint((np.asarray(point) @ raster.VIEW[:2].T + ORIGIN)*ppm).astype(int).tolist())
    def ellipse(u,v,r,h,ink):
        draw.ellipse((int(u-r),int(v-h),int(u+r),int(v+h)),fill=ink)
    rows = []
    for a in range(-20,8,3):
        for b in [-22,-16,-11]:
            rows.append((a+rng.random(),b+rng.random(),rng.uniform(1.86,3.38),rng.choice(['leaf','pine','pine'])))
    for a in range(4,29,3):
        rows.append((a,-26+rng.random(),rng.uniform(2.68,3.54),'pine'))
    for b in range(-7,18,3):
        rows.append((-12+rng.random(),b,rng.uniform(2.1,3.55),'leaf'))
    rows += [(3.8,-12.2,2.91,'russet'),(-6,9.49,2.189,'russet'),(.3,15.4,2.55,'leaf'),(4,16,1.58,'pine'),
             (6.53,18.3,2.83,'pine'),(8.5,18.8,1.99,'russet'),(24.3,-18.2,2.04,'leaf'),(27.1,-17.5,2.41,'pine'),
             (23.6,-1.42,1.33,'leaf'),(27.1,-1.26,2.64,'russet'),(30.2,-1.13,2.45,'leaf'),(34,-.94,2.28,'pine'),
             (18.83,6.65,2.17,'pine'),(20.6,8.83,2.68,'leaf'),(20.18,12.22,2.21,'pine'),(19.86,16.7,2.181,'russet')]
    for x,z,r,species in sorted(rows,key=lambda it:it[0]+it[1]):
        wood = list(COLORS).index('leather')*7
        leaf = list(COLORS).index(species)*7
        foot = project((x,0,z))
        ellipse(*foot,r*ppm*.72,r*ppm*.38,leaf)
        height = r*rng.uniform(1.18,1.59)
        top = project((x,height,z))
        draw.line((foot,top),fill=wood+1,width=max(1,round(ppm*r*.167)))
        draw.line((foot,(top[0]-2,top[1])),fill=wood+3,width=max(1,round(ppm*r*.054)))
        for side in [-1,1]:
            a = project((x,height*.43,z))
            b = project((x+side*r*.717,height,z))
            draw.line((a,b),fill=wood+1,width=round(ppm*r*.108))
        for j in range(22):
            a=j*2.4
            t=(1-j/23)**.5
            size=r*ppm*rng.uniform(.22,.437)
            u,v = top[0]+cos(a)*t*r*ppm*.86,top[1]+sin(a)*t*r*ppm*.678-j*.014*r*ppm
            value = int(np.clip(2.2+2.8*(1-t)-.84*sin(a)-.83*cos(a),1,5))
            ellipse(u,v,size,.728*size,leaf+max(0,value-1))
            for k in range(7):
                theta = k*.8975+rng.uniform(-.115,.115)
                cu,cv=u+cos(theta)*size*.777,v+sin(theta)*size*.49
                scale = size*rng.uniform(.29,.508)
                lit = int(theta>3 and theta<4.95)
                ellipse(cu,cv,scale,scale*.731,leaf+value+lit)
                if lit:
                    for s in [1,-1]:
                        ellipse(cu+scale*.63*s,cv-scale*.431,scale*.41,scale*.278,leaf+value+1)
    return np.array(image)


def streetscape(ppm,book,shop):
    x,z = pavement(ppm)
    props_model = props()
    tri,materials = [np.zeros((1,3,3))],[0]
    for label,verts,faces in props_model.pieces.values():
        tri.append(verts[faces])
        materials.extend([list(COLORS).index(label)*7]*len(faces))
    tri = np.concatenate(tri)
    building_shadows = shadow(np.concatenate((book,shop+SHOP)),ppm,x.shape)
    shade = building_shadows | shadow(tri,ppm,x.shape)
    # Circular tangent between the north and east tram lines. u is continuous chainage.
    dx,dz = x-17.3,z+2.5
    line = np.where(dz>0,-dx,np.where(dx>0,-dz,np.hypot(dx,dz))) - 4.6
    chain = np.where(dz>0,-dz,np.where(dx>0,dx+pi*2.3,np.arctan2(-dz,-dx)*4.6))
    across = abs(line)
    street = (across<2.18) & ~((dx>0)&(dz>0))
    inner = (across<1.83) & street
    curb = (across>2.03) & street
    rail = abs(across-.802)
    slab = np.floor(z/.728)
    along = (x+.62*(slab%2))/1.233
    bed = z/.728%1
    stone = np.floor(along)
    identity = pattern(stone,slab)
    seam = (along%1<.053)|(bed<.091)
    value = 3.74+(identity>.812)*.59-(identity<.22)*.54-.78*seam
    value += ((bed>.81)&(identity>.58)&(along%1<.593))*.68
    wall_dist = np.minimum(np.maximum(abs(x)-7.38,abs(z)-5.48),np.maximum(abs(x-SHOP[0])-6.93,abs(z-SHOP[2])-5.72))
    value -= 1.49*np.clip(1-wall_dist/.83,0,1)
    value -= .84*((z<-10)&(x<3))+.74*((z>12)|(x>26))
    value -= np.minimum(.89,np.hypot((x-z-13)/33,(x+z-6)/35)**2)
    board = np.full(x.shape,list(COLORS).index('rock')*7,'u1')
    def ink(mask,label,light):
        board[mask]=list(COLORS).index(label)*7
        np.copyto(value,light,where=mask)
    ties = (chain%1.24)<.264
    cobbles = pattern(np.floor(chain/.691),np.floor(line/.368))
    ink(street,'road',2.78+.87*(cobbles>.76)-.69*(cobbles<.28)-.57*ties)
    ink(street & ~inner,'iron',1.7)
    ink(curb,'sand',4.7-1.59*(chain%1.471<.094))
    ink(inner & (rail<.17),'iron',.7)
    ink(inner & (rail<.087),'metal',4.92+.595*(cobbles>.64))
    ink(inner & (rail<.036),'metal',5.85)
    for a in (-10.2,-5.6,1.45,8.52,12.73,19.33):
        drain = (abs(chain-a)<.52) & (across>1.27) & inner
        ink(drain,'iron',1.01+1.96*(chain%.193<.079))
    # Inlaid yellow waiting strip and leaf litter grouped near the kerb.
    ink((line>2.506)&(line<2.646)&(chain%1.12>.09),'copper',4.3)
    leaf = pattern(np.floor(x*3.9),np.floor(z*4.78))
    fallen = (leaf>.977)&(x*3.9%1<.875)&(z*4.78%1<.648)&~inner
    fallen &= (abs(across-2.71)<1.)|((abs(z)>6.51)&(cobbles>.671))
    ink(fallen,'russet',3.41+1.8*(leaf>.989))
    value -= shade*1.74
    board += np.clip(np.rint(value),0,6).astype('u1')
    board = trees(board,ppm)
    a,b,c = tri.transpose(1,0,2)
    normals = np.cross(b-a,c-a)
    normals[1:] /= np.linalg.norm(normals[1:],axis=1,keepdims=True)
    _,visible = raster.raster(tri,normals,raster.VIEW,ppm,x.shape[1],x.shape[0],ORIGIN*ppm)
    faces = visible>0
    face = visible[faces]
    n = normals[face]
    tone = 2.42+1.03*n[:,1]+.38*n[:,2]+2.71*np.maximum(0,n@raster.SUN[2])
    board[faces] = np.asarray(materials)[face]+np.rint(tone).clip(0,6).astype(int)
    ground_visible = ~faces & (board//7<=list(COLORS).index('metal'))
    return board,x,z,ground_visible


def draw(board,period):
    return np.concatenate(list(palettes(period)))[board]
