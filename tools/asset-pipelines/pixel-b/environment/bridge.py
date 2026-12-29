"""The tide clock bridge. Axis +Z runs from the shops to the near bank, Y up."""
from math import cos, sin, pi
from random import Random

import numpy as np
from clock_street.avenue import ground, Model
import raster

WIDTH, HEIGHT = 44, 30
SPAN = 24
WATER = -1.58
ROOT = np.array([364, 273]) / 16
PLINTH = ground(*ROOT)
BOOK, CLOCK = (np.array(origin) / 16 for origin in [(172, 210), (506, 200)])
# Positions on the paving plan. The recessed post stays lit above the quay,
# but its reflected rays hit the masonry before reaching the water.
WEST = {'edge': (63, 269), 'hidden': (77, 225)}
EAST = (621, 282)
CORNICE = 2.08
CORNICE_WIDTH = .68
MASONRY, BLOCK, TRIM, DARK, SLATE, BRASS, IRON, TIMBER, RED, JADE, GLASS = range(11)


def point(u, v):
    return ground(u/16, v/16) - PLINTH


def shoreline(u):
    # The two short tangents at the abutments are perpendicular to the bridge.
    return np.interp(u, [-32, 124, 231, 337, 407, 517, 580, 740], [231, 309, 313, 259.5, 294.5, 314, 314, 234])


def landing(u):
    foot = ROOT*16 + SPAN*16/np.sqrt(2)*np.array([-1, .5])
    return np.interp(u, [-20, 46, 147, 247, 350], [407, 385.5, 436, 454, 512]) + (foot[1] - foot[0]*.5 - 362.5)


def crown(s):
    return .045 + 3.36*sin(pi*s/SPAN)


def bridge(anchors, level, furnished):
    model = Model()
    rng = Random(753)
    rod = model.lathe
    lamps = []

    def band(name, mat, x, width, path):
        model.solid(name, mat, *[[(x+d, h, z) for z, h in path] for d in (-width/2, width/2)])

    def lantern(name, x, y, z):
        lamps.append((x, y+2.8, z))
        for i, (a, b, r, t, m) in enumerate([
                (0, .24, .33, .27, DARK), (.24, .35, .29, .26, BRASS), (.35, .74, .167, .105, IRON),
                (.74, .87, .139, .132, BRASS), (.87, 2.06, .108, .074, IRON), (2.06, 2.21, .15, .17, BRASS),
                (2.21, 2.43, .154, .358, IRON), (2.43, 2.52, .347, .315, BRASS),
                (2.52, 3.21, .288, .405, GLASS), (3.21, 3.32, .48, .49, DARK), (3.32, 3.59, .49, .124, JADE),
                (3.59, 3.83, .142, .04, BRASS)]):
            rod(name+str(i), m, (x, y+a, z), (0, b-a, 0), r, t, 8)
        for i in range(4):
            a = pi*.5*i
            rod(name+'rib'+str(i), IRON, (x+.3*cos(a), y+2.51, z+.3*sin(a)),
                (.122*cos(a), .72, .122*sin(a)), .032, n=6)

    if furnished:
        span(model, band, lantern, rng, level)
    fixed = len(lamps)
    for i,at in enumerate(anchors):
        lantern(f'quay{i}_', *point(*at))
    return model, np.asarray(lamps[fixed:] + lamps[:fixed]).reshape(-1,3)


def span(model, band, lantern, rng, water):
    box, rod = model.box, model.lathe
    # Open central vault and two small flood arches. Individually dressed, flared voussoirs.
    for j, (mid, r, rise, n, rim) in enumerate([(2, 1.09, 1.34, 7, .29), (12, 7.63, 3.42, 25, .68), (22, 1.09, 1.34, 7, .29)]):
        def curve(i, k=0):
            angle = pi*i/n
            return mid-(r+k)*cos(angle), -1.26+(rise+k)*sin(angle)
        for i in range(n):
            a, b = curve(i), curve(i+1)
            band(f'vault{j}.{i}', MASONRY, 0, 4.23, [a, b, (b[0], crown(b[0])-.22), (a[0], crown(a[0])-.22)])
            key = i == n//2
            w = rim*(1.32 if key else 1.)
            color = TRIM if key or i%6 == 1 else rng.choice([BLOCK, BLOCK, MASONRY])
            band(f'voussoir{j}.{i}', color, 0, 4.63 if key else 4.48,
                 [curve(i+.035, -.08), curve(i+.965, -.08), curve(i+.965, w), curve(i+.035, w)])
            band(f'lip{j}.{i}', TRIM if i%5 else BLOCK, 0, 4.55,
                 [curve(i+.03, w-.02), curve(i+.97, w-.02), curve(i+.97, w+.078), curve(i+.03, w+.078)])
    for i, (a, b) in enumerate([(0, .91), (3.09, 4.37), (19.63, 20.91), (23.09, 24)]):
        m = (a+b)/2
        h = crown(m)
        band(f'pier{i}', MASONRY, 0, 4.26, [(a, water), (b, water), (b, crown(b)-.22), (a, crown(a)-.22)])
        for j,(lo,hi,r,mat) in enumerate([(water,-1.02,1.19,DARK), (-1.02,-.75,1.29,BLOCK),
                                          (-.75,h-.48,.98,MASONRY), (h-.48,h-.25,1.15,TRIM)]):
            box(f'pier{i}base{j}', mat, (0,(lo+hi)/2,m), (4.97*r,hi-lo,(b-a)*r))
        for side in (-1,1):
            rod(f'pier{i}buttress{side}', BLOCK, (side*2.23, -.85, m), (0,h+.56,0), .56, .44, 8)
            rod(f'pier{i}belt{side}', TRIM, (side*2.23, h-.48, m), (0,.19,0), .577,.508, 8)
    # Brass tide marker on the keystone.
    for i,(d,r,mat) in enumerate([(2.31,.445,DARK),(2.39,.384,BRASS),(2.46,.279,JADE),(2.52,.121,TRIM)]):
        rod(f'dial{i}', mat, (d,2.54,12),(.09,0,0),r,n=14)
    for i in range(48):
        a,b = i*.5,(i+1)*.5
        def ribbon(name, mat, x, w, lo, hi):
            band(name+str(i), mat,x,w,[(a,crown(a)+lo),(b,crown(b)+lo),(b,crown(b)+hi),(a,crown(a)+hi)])
        ribbon('bed', DARK,0,4.63,-.42,-.17)
        ribbon('deck', SLATE,0,4.59,-.172,0)
        for x in (-CORNICE,CORNICE):
            ribbon(f'cornice{x}', BLOCK if i%3 else TRIM,x,CORNICE_WIDTH,-.224,.132)
            ribbon(f'base{x}', DARK,x,.36,.132,.24)
            ribbon(f'rail{x}', IRON,x,.134,.81,.94)
            ribbon(f'cap{x}', BRASS,x,.143,.94,1.016)
            ribbon(f'lower{x}', IRON,x,.079,.426,.48)
            rod(f'spindle{x}.{i}', IRON, (x,crown(a)+.22,a), (0,.68,0), .047,n=6)
            if i%2:
                rod(f'bead{x}.{i}', BRASS,(x,crown(a)+.56,a),(0,.157,0),.094,.086,6)
    for x in (-CORNICE,CORNICE):
        for i in range(7):
            s = i*4
            tag = f'railing{x}.{i}'
            h = crown(s)
            for j,(level,size,w,m) in enumerate([(.19,.24,.678,BLOCK),(.705,.79,.417,MASONRY),
                                                  (1.13,.115,.489,DARK),(1.236,.118,.594,TRIM)]):
                box(tag+str(j), m, (x,h+level,s), (w,size,w))
            if i in (1,5) or (i == 3 and x > 0):
                lantern(tag+'post', x,h+1.28,s)
            else:
                rod(tag+'tip', BRASS, (x,h+1.294,s),(0,.245,0),.195,.03,8)

    # Quay fittings. Curved chains sag between iron stanchions; open gaps at the shop exits.
    for j,(a,b,n,near) in enumerate([(8,66,3,False),(120,181,3,False),(299,322,1,False),
                                     (470,508,2,False),(605,696,4,False),(146,244,4,True)]):
        for i in range(n+1):
            u = a+(b-a)*i/n
            x,_,z = point(u,landing(u)+4 if near else shoreline(u)-5)
            tag = f'moor{j}.{i}'
            for k,(m,y,h,r,t) in enumerate([(DARK,0,.14,.28,.27),(IRON,.14,.72,.16,.109),(BRASS,.86,.112,.177,.145)]):
                rod(tag+str(k),m,(x,y,z),(0,h,0),r,t,8)
            if i:
                for k in range(5):
                    def knot(v):
                        return np.array([x0+(x-x0)*v,.726-.309*sin(pi*v),z0+(z-z0)*v])
                    p,q = knot(k/5), knot((k+1)/5)
                    rod(tag+'line'+str(k),IRON,p,q-p,.037,n=5)
            x0,z0 = x,z
    lantern('near_', *point(39,417))
    # Chestnut tea crates with fitted hoops and a wax seal.
    for i,(u,v,size) in enumerate([(81,277,1.01),(97,276,.664),(662,255,1.08),(672,257,.71),(159,463,.83),(172,466,1.02)]):
        tag = f'crate{i}'
        x,_,z = point(u,v)
        box(tag,TIMBER,(x,size*.425,z),(size,size*.85,size))
        for side in (-1,1):
            box(tag+str(side),BRASS,(x+side*.31*size,size*.424,z),(.074,.888*size,1.045*size))
        box(tag+'seal',RED,(x,size*.55,z+.502*size),(.224,.212,.033))


def project(model, ppm, origin, size, *, underside_level=None):
    tri, ids, mats, groups = [np.zeros((1,3,3))], [0], [0], ['']
    for name,(m,vertices,faces) in model.pieces.items():
        tri.append(vertices[faces])
        ids.extend([len(mats)]*len(faces))
        mats.append(m)
        groups.append(name)
    tri = np.concatenate(tri)
    a,b,c = tri.transpose(1,0,2)
    normals = np.cross(b-a,c-a)
    normals[1:] /= np.linalg.norm(normals[1:],axis=1,keepdims=True)
    indices = np.asarray(ids)
    def view(camera, origin):
        depth, face = raster.raster(tri,normals,camera,ppm,*size,origin*ppm)
        return depth, face, indices[face]
    depth, face, node = view(raster.VIEW,origin)
    # Reflect the model *before* rasterization to retain the intrados and underside of the cornice.
    reflected = raster.VIEW * [1,-1,1]
    underside = None
    if underside_level is not None:
        _,mirror,_ = view(reflected, origin+2*underside_level*raster.VIEW[:2,1])
        underside = mirror>0
    material = np.asarray(mats)
    part = lambda *names: np.array([g.startswith(names) for g in groups])[node]
    return depth, node, material[node], normals[face], part, underside, tri, np.asarray(groups)[indices]
