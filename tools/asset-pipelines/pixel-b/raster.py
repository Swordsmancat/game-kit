"""Offline orthographic passes for the two Sculta 0.5.1 Vesper Hall exports, metres, Y up."""
import json
from pathlib import Path
from struct import unpack_from

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.spatial.transform import Rotation

HOME = Path(__file__).resolve().parent
SOURCE = HOME.parent / 'vesper'
PPM = 96
W, H = 20, 22
OX, OY = 10, 17


def unit(v):
    return v / np.linalg.norm(v)


def basis(axis):
    forward = unit(axis)
    right = unit(np.cross([0, 1, 0], forward))
    return np.array([right, np.cross(right, forward), forward])


VIEW = basis(np.array([np.sqrt(3/8), .5, np.sqrt(3/8)]))
SUN = basis(np.array([-.43, 1., .76]))


def read_scene(path):
    data = path.read_bytes()
    size = unpack_from('<I', data, 12)[0]
    gltf = json.loads(data[20:20+size])
    assert gltf['asset']['extras']['sculta_yup'] and gltf['asset']['extras']['sculta_unit'] == 'm'

    def array(i, columns):
        a = gltf['accessors'][i]
        b = gltf['bufferViews'][a['bufferView']]
        dtype = {5126:'<f4', 5123:'<u2', 5125:'<u4'}[a['componentType']]
        assert 'byteStride' not in b and not a.get('sparse')
        offset = 28 + size + b.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(data, dtype, a['count']*columns, offset).reshape(-1, columns)

    meshes = []
    for mesh in gltf['meshes']:
        p, = mesh['primitives']
        meshes.append((array(p['attributes']['POSITION'], 3), array(p['indices'], 1).reshape(-1, 3), p['material']))
    names, materials, tris, ids = ['sky'], [0], [np.zeros((1,3,3))], [np.zeros(1, np.uint16)]
    for node in gltf['nodes']:
        if 'mesh' not in node:
            assert set(node) <= {'children', 'name'}
            continue
        pos, indices, mat = meshes[node['mesh']]
        positions = pos * node.get('scale', [1.,1.,1.])
        if 'rotation' in node:
            positions = Rotation.from_quat(node['rotation']).apply(positions)
        world = positions + node.get('translation', [0.,0.,0.])
        ids.append(np.full(len(indices), len(names), np.uint16))
        names.append(node['name'])
        materials.append(mat + 1)
        tris.append(world[indices])
    triangles = np.concatenate(tris)
    a,b,c = triangles.transpose(1,0,2)
    normals = np.cross(b-a, c-a)
    normals[1:] /= np.linalg.norm(normals[1:], axis=1, keepdims=True)
    return triangles, normals, np.concatenate(ids), names, np.array(materials, 'u1'), gltf['materials']


def raster(tris, normals, camera, ppm, width, height, origin):
    """Parallel scanlines. Half-open spans avoid cracks and establish a common pixel centre."""
    depth = np.full(width*height, -100., np.float32)
    owner = np.zeros(width*height, np.int32)
    visible = np.flatnonzero(normals @ camera[2] > 1e-7)
    for start in range(0, len(visible), 4096):
        faces = visible[start:start+4096]
        v = tris[faces] @ camera.T
        v[:,:,:2] *= ppm
        v[:,:,:2] += np.array(origin) - .5
        corners = np.take_along_axis(v, np.argsort(v[:,:,1])[:,:,None], axis=1)
        (x0,y0,z0), (x1,y1,z1), (x2,y2,z2) = corners.transpose(1,2,0)
        low, high = (np.ceil(y).astype('i').clip(0,height) for y in (y0,y2))
        lengths = high-low
        row = np.repeat(np.arange(len(faces)), lengths)
        y = np.arange(len(row)) + (high-np.cumsum(lengths))[row]
        first = y < y1[row]
        ax,ay,bx,by = (np.where(first, i[row], j[row]) for i,j in [(x0,x1),(y0,y1),(x1,x2),(y1,y2)])
        xlong = x0[row] + (y-y0[row])*((x2-x0)/(y2-y0))[row]
        xshort = ax + (y-ay)*(bx-ax)/(by-ay)
        left = np.ceil(np.minimum(xlong, xshort)).astype('i').clip(0,width)
        right = np.ceil(np.maximum(xlong, xshort)).astype('i').clip(0,width)
        counts = right-left
        scan = np.repeat(np.arange(len(row)), counts)
        x = np.arange(len(scan)) + (right-np.cumsum(counts))[scan]
        pixels = y[scan]*width+x
        n = normals[faces] @ camera.T
        dx,dy = (-n[:,:2]/(ppm*n[:,2:])).T
        zleft = z0[row] + dy[row]*(y-y0[row]) - dx[row]*x0[row]
        z = (zleft[scan] + dx[row][scan]*x).astype('f')
        np.maximum.at(depth, pixels, z)
        nearest = depth[pixels] == z
        owner[pixels[nearest]] = faces[row[scan[nearest]]]
    return depth.reshape(height,width), owner.reshape(height,width)


def cavity(depth, mask):
    """Paired depth gradients cancel flat slopes. Limit the contribution of distant occluders."""
    occ = np.zeros_like(depth)
    for k, weight in [(3,.3), (9,.32), (23,.24), (49,.14)]:
        for dx,dy in [(k,0),(0,k),(int(k*.707),int(k*.707)),(-int(k*.707),int(k*.707))]:
            def slope(sign):
                d = np.roll(depth, (sign*dy,sign*dx), (0,1))-depth
                return d / np.sqrt(d*d+(k/PPM)**2) * np.clip(1-np.abs(d)*.65, 0, 1)
            occ += (weight/4)*np.maximum(0, slope(-1)+slope(1))
    occ[~mask] = 0
    return gaussian_filter(occ, 1.35).clip(0,1)


class Surface:
    def __init__(self, path, *, with_bounds=False):
        tris, normals, ids, self.names, self.mat, mats = read_scene(path)
        if with_bounds:
            # Each mesh contributes one contiguous triangle run, including occluded faces.
            starts = np.r_[0, np.flatnonzero(ids[1:] != ids[:-1]) + 1]
            if len(set(self.names)) != len(self.names) or not np.array_equal(ids[starts], np.arange(len(self.names))):
                raise ValueError('AMBIGUOUS: night anchors require unique, nonempty mesh nodes')
            low = np.minimum.reduceat(tris.min(axis=1), starts, axis=0)
            high = np.maximum.reduceat(tris.max(axis=1), starts, axis=0)
            self.bounds = dict(zip(self.names, zip(low, high)))
        self.labels = ['sky'] + [m['name'] for m in mats]
        self.albedo = np.array([[0,0,0]]+[m['pbrMetallicRoughness']['baseColorFactor'][:3] for m in mats], 'f')
        self.emission = np.array([[0,0,0]]+[m.get('emissiveFactor',[0,0,0]) for m in mats], 'f')
        self.depth, face = raster(tris, normals, VIEW, PPM, W*PPM, H*PPM, (OX*PPM,OY*PPM))
        self.nodes = ids[face]
        self.mask = face > 0
        self.material = self.mat[self.nodes]
        self.normal = normals.astype('f')[face]
        self.ao = cavity(self.depth, self.mask)
        y,x = np.where(self.mask)
        world = np.column_stack(((x+.5)/PPM-OX,(y+.5)/PPM-OY,self.depth[y,x])) @ VIEW
        # Independent light camera, with four bilinear samples at the shadow discontinuity.
        size = 28*PPM
        center = np.array([0,8,0]) @ SUN.T
        origin = size/2 - PPM*center[:2]
        shadow,_ = raster(tris, normals, SUN, PPM, size, size, origin)
        u,v,z = (world @ SUN.T).T
        u,v = u*PPM+origin[0]-.5, v*PPM+origin[1]-.5
        xx,yy = np.floor(u).astype('i'), np.floor(v).astype('i')
        assert min(xx.min(),yy.min())>=0 and max(xx.max(),yy.max()) < size-1
        dot = np.maximum(0, normals[face[y,x]] @ SUN[2])
        bias = np.minimum(.045, .004 + .008/np.maximum(.05,dot))
        light = np.zeros_like(dot)
        for du in range(2):
            for dv in range(2):
                lit = z+bias >= shadow[yy+dv,xx+du]
                light += lit*(1-np.abs(u-xx-du))*(1-np.abs(v-yy-dv))
        self.sun = np.zeros_like(self.depth)
        self.sun[y,x] = dot*light

    def lit(self, night):
        idx = self.material[self.mask]
        normal = self.normal[self.mask]
        ao = self.ao[self.mask,None]
        direct = self.sun[self.mask,None]
        albedo = self.albedo[idx]
        # Cooler bounce at the foot, open sky higher up. Keep the unlit gable legible.
        yy,xx = np.nonzero(self.mask)
        level = (yy+.5)/PPM-OY
        elevation = (level*VIEW[1,1] + self.depth[yy,xx]*VIEW[2,1]).astype('f')[:,None]
        sky = (.7 + .30*normal[:,1:2] + .10*normal[:,0:1] + .018*elevation) * (1-.95*ao)
        fill = np.array([.49,.46,.59], 'f') * sky
        key = np.array([1.13,.95,.74], 'f') * direct * (1-.29*ao)
        emissive = self.emission[idx]
        if night:
            fill *= np.array([.28,.34,.57], 'f')
            key *= np.array([.22,.36,.59], 'f')
        rgb = albedo*(fill+key) + emissive*(2.8 if night else 1.45)
        # Light behind the glazing and a soft wash on nearby stone at dusk.
        if night:
            glass = np.isin(idx,[self.labels.index(m) for m in ('aqua','ice','coral','wine','amber','inkglass','lilac','deepglass','lamp')])
            rgb[glass] += albedo[glass]*[1.76,1.15,.82]
            glow = np.zeros_like(self.depth)
            glow[self.mask] = glass*(.14 + albedo[:,1])
            fog = Image.fromarray(glow).resize((W*24,H*24), Image.Resampling.BOX)
            wash = Image.fromarray(gaussian_filter(np.asarray(fog),6)).resize((W*PPM,H*PPM),Image.Resampling.BILINEAR)
            rgb += np.asarray(wash)[self.mask,None]*np.array([.41,.151,.049], 'f')
            pos = np.column_stack(((xx+.5)/PPM-OX,level,self.depth[yy,xx])) @ VIEW
            light = np.array([6.358,2.66,2.162]) - pos
            light[:,2] = 2.162*np.sign(pos[:,2])-pos[:,2]
            bounce = np.maximum(0, (normal*light).sum(1))/(.17+(light*light).sum(1))
            rgb += albedo*bounce[:,None]*(1-.77*ao)*[.63,.31,.095]
        srgb = np.where(rgb<.0031308,12.92*rgb,1.055*rgb**(1/2.4)-.055)
        rgba = np.zeros((*self.mask.shape,4), 'u1')
        rgba[self.mask,:3] = np.rint(255*srgb.clip(0,1)).astype('u1')
        rgba[self.mask,3] = 255
        return Image.fromarray(rgba)
