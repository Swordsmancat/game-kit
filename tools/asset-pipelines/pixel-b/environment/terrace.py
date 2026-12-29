"""Vesper Hall's garden. Layout marks use the 16 px/m plan, solids are Y-up metres."""
from math import cos, pi, sin

import numpy as np
import raster
from clock_street.avenue import Model, ground

WIDTH, HEIGHT = 44, 30
ROOT = np.array([334,268])/16
LEVEL = -.42
EDGE = (168,273)
RECESS = (110,255)
EAST = (548,293)
HUES = ('rock','sand','iron','copper','pine','sand','cedar','metal','road')
STONE, TRIM, IRON, GILT, TILES, GLASS, WOOD, LEAD, ASH = range(len(HUES))
GALLERY = (491,167)
BAY = 3.22
BAYS = 6
DEPTH = 3.8
LENGTH = BAY*BAYS
END = .82
OVERHANG = .86
RIDGE = 7.9
PITCH = 1.65
PLATFORM = .63
WALLS = (
    ('parapet', (69,279), (150,279), 5), ('east', (590,294), (662,294), 5),
    ('front', (51,370), (186,437.5), 8), ('return', (542,440), (670,376), 8),
)


def point(u,v):
    return ground(*(np.array([u,v])/16-ROOT))


def screen(xyz, ppm):
    return (ROOT + np.asarray(xyz) @ raster.VIEW[:2].T)*ppm


def eave(x, y, z, floor, ppm):
    # Rain starts at the lip and lands along the parallel line below it.
    u, v = screen((x,y,z), ppm)
    slope = raster.VIEW[1,0]/raster.VIEW[0,0]
    _, target = screen((x,floor,z), ppm)
    return [round(u), round(v), float(slope), round(target-slope*u)]


def gallery_eave(ppm):
    x,_,z = point(*GALLERY)
    return eave(x-END, RIDGE-PITCH, z+OVERHANG, 0, ppm)


def under_roof(x, z):
    a,_,b = point(*GALLERY)
    return (x>=a-END) & (x<=a+LENGTH+END) & (abs(z-b+DEPTH/2)<=DEPTH/2+OVERHANG)


def on_wall(p):
    for _,start,end,_ in WALLS:
        a = point(*start)
        axis = point(*end)-a
        t = np.clip((p-a) @ axis / (axis @ axis), 0, 1)
        if np.linalg.norm(p-a-t*axis) < .48:
            return True
    return False


def pool(u):
    # A clipped octagon receding under the south windows. The two coping
    # courses run parallel to the masonry plinth but leave a walk around it.
    far = np.interp(u,[-10,62,197,349,469,559,650,714], [335,284,284,365,329,306,306,354])
    near = np.interp(u,[-10,55,221,409,521,650,714], [305,359,442,469,436,372,330])
    return far,near


def inlay(x, z):
    """Dark tile joints and pale rhombi, before or after refraction."""
    dx, dz = abs(x/1.92 % 1-.5), abs(z/1.92 % 1-.5)
    return np.where((dx > .476) | (dz > .46), -1., np.where(dx+dz < .214, .91, 0))


def gallery(model):
    x,_,z = point(*GALLERY)
    length = LENGTH
    mid = x+length/2
    box,rod = model.box,model.lathe
    for i,(y,h,d,m) in enumerate([(.105,.21,DEPTH+1.6,STONE),(.27,.12,DEPTH+1.16,TRIM),
                                  (.43,.2,DEPTH+.72,ASH),(PLATFORM-.05,.1,DEPTH+.82,TRIM)]):
        box('step'+str(i),m,(mid,y,z-DEPTH/2),(length+1.6,h,d))
    for i in range(BAYS+1):
        a = x+BAY*i
        for side in (0,1):
            b = z-DEPTH*side
            name = f'column{i}.{side}.'
            box(name+'shoe',STONE,(a,.803,b),(.82,.35,.82))
            box(name+'rim',TRIM,(a,.997,b),(.861,.141,.861),.87)
            for j,(lo,hi,r,s,m) in enumerate([(1.05,1.23,.36,.29,STONE),(1.23,1.33,.315,.31,TRIM),
                                                (1.33,3.94,.238,.191,TRIM),(3.94,4.12,.278,.27,ASH),
                                                (4.12,4.42,.277,.465,TRIM)]):
                rod(name+str(j),m,(a,lo,b),(0,hi-lo,0),r,s,8)
            box(name+'cap',TRIM,(a,4.46,b),(.92,.146,.92))
        if i==BAYS:
            continue
        c = a+BAY/2
        for n in range(13):
            def arc(j,w):
                t = j*pi/13
                return c-(1.3+w)*cos(t),4.52+(1.1+w)*sin(t)
            w = .381 if n==6 else .26
            section = [arc(n+.025,0),arc(n+.975,0),arc(n+.975,w),arc(n+.025,w)]
            model.solid(f'arch{i}.{n}',TRIM if n%3 else STONE,
                        *[[(p,h,z+d) for p,h in section] for d in (-w,w)])
        for j in range(7):
            rod(f'fence{i}.{j}',IRON,(a+.43+.393*j,PLATFORM,z-DEPTH),(0,1.28,0),.047,n=5)
        box('rail'+str(i),GILT,(c,1.91,z-DEPTH),(BAY,.104,.113))
        if i in (1,3,4):
            for j,d in enumerate((-.83,.83)):
                box(f'bench{i}.foot{j}',STONE,(c+d,.91,z-2.21),(.24,.56,.645))
            for j in range(4):
                box(f'bench{i}.seat{j}',WOOD,(c,1.22,z-2.5+j*.19),(2.48,.135,.17))
            box(f'bench{i}.back',WOOD,(c,1.64,z-2.574),(2.48,.65,.13))
    for j,(h,w,d,m) in enumerate([(5.845,.18,.54,ASH),(5.993,.132,.72,TRIM),(6.15,.227,1.,WOOD)]):
        box('cornice'+str(j),m,(mid,h,z),(length+1.27,w,d))
    # Exposed rafters, lead seams and two slate roof planes over the covered walk.
    for j in range(BAYS*4+1):
        a = x+j*BAY/4
        box('rafter'+str(j),WOOD,(a,6.13,z-DEPTH/2),(.122,.194,DEPTH+1.79))
    for side in (1,-1):
        def roof(t):
            return RIDGE-PITCH*t,z-DEPTH/2+side*(DEPTH/2+OVERHANG)*t
        for j in range(10):
            edge = [roof(j/10),roof((j+1)/10)]
            section = edge+[(p-.116,d) for p,d in reversed(edge)]
            model.solid(f'slate{side}.{j}',TILES if j<9 else LEAD,
                        *[[(a,p,d) for p,d in section] for a in (x-END,x+length+END)])
        for j in range(BAYS*2+1):
            a = x+BAY*j/2
            rod(f'seam{side}.{j}',LEAD,(a,RIDGE+.027,z-DEPTH/2),(0,-PITCH,side*(DEPTH/2+OVERHANG)),.052,n=5)
    rod('ridge',GILT,(x-1.,7.94,z-DEPTH/2),(length+2.,0,0),.104,n=8)


def wall(model,tag,start,end,n):
    a,b = point(*start),point(*end)
    axis = (b-a)/np.linalg.norm(b-a)
    normal = np.array([-axis[2],0,axis[0]])
    for i in range(n):
        for j,(bottom,top,r,m) in enumerate([(0,.245,.44,ASH),(.245,1.54,.354,STONE),
                                                (1.54,1.72,.423,ASH),(1.72,1.88,.48,TRIM)]):
            p,q = (a+(b-a)*f/n for f in (i,i+1))
            model.solid(f'{tag}block{i}.{j}',m,*[[v+normal*d+[0,y,0] for d,y in
                        [(-r,bottom),(r,bottom),(r,top),(-r,top)]] for v in (p,q)])
        centre = (p+q)*.5+normal*.355
        for j,(w,h,d,m) in enumerate([(.424,.46,.034,ASH),(.331,.353,.052,TRIM),(.183,.197,.076,GILT)]):
            model.solid(f'{tag}inlay{i}.{j}',m,*[[centre+normal*depth+axis*dx+[0,.897+dy,0]
                        for dx,dy in [(0,h),(-w,0),(0,-h),(w,0)]] for depth in (0,d)])
    for i in (0,n):
        x,_,z = a+(b-a)*i/n
        for j,(y,h,r,m) in enumerate([(1.02,2.04,.921,STONE),(2.12,.18,1.016,TRIM)]):
            model.box(f'{tag}pier{i}.{j}',m,(x,y,z),(r,h,r))
        model.lathe(f'{tag}finial{i}',GILT,(x,2.21,z),(0,.36,0),.185,.048,8)


def lamp(model,tag,position):
    x,_,z = point(*position)
    rod = model.lathe
    for i,(lo,hi,r,s,m) in enumerate([(0,.18,.53,.53,STONE),(.18,.32,.48,.376,TRIM),(.32,.74,.34,.255,STONE),
            (.74,.86,.329,.329,GILT),(.86,1.075,.31,.143,IRON),(1.075,2.02,.117,.092,IRON),
            (2.02,2.17,.182,.178,GILT),(2.17,2.36,.185,.433,IRON),(2.36,2.48,.472,.426,GILT),
            (2.48,3.18,.405,.545,GLASS),(3.18,3.31,.65,.65,GILT),(3.31,3.71,.66,.21,TILES),
            (3.71,3.85,.224,.122,GILT),(3.85,4.15,.112,.019,GILT)]):
        rod(tag+str(i),m,(x,lo,z),(0,hi-lo,0),r,s,8)
    for i in range(6):
        a = pi*i/3
        rod(tag+'rib'+str(i),IRON,(x+.416*cos(a),2.47,z+.416*sin(a)),(.15*cos(a),.735,.15*sin(a)),.034,n=5)
    return np.array([x,2.83,z])


def court(west, east):
    model = Model()
    gallery(model)
    for args in WALLS:
        wall(model,*args)
    lamps = [lamp(model,tag,pos) for tag,pos in [('west',west),('fixed',east)]]
    return model,lamps
