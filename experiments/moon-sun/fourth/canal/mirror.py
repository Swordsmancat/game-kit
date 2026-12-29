"""Orthographic reflected-eye depth and visible-source sampling for Pixel B plates."""
import numpy as np
from scipy.ndimage import gaussian_filter, maximum_filter, uniform_filter1d


import raster
from reflections import count, mix


class Mirror:
    def __init__(self, scene, mesh, normals, *, root, level, obstacle, reflected,
                 blockers, foreground=None, calm=1., reflectance=1.):
        self.foreground = foreground
        self.root,self.level = root,level
        self.calm,self.reflectance = calm,reflectance
        self.ppm = scene.ppm
        self.shape = scene.shape
        self.water = scene.water
        self.wave = scene.echo
        self.cos = -raster.VIEW[1, 1]
        self.quay = scene.waterline
        self.evidence = {}
        # Look upwards from the reflected eye. At fixed image XY the first hit
        # is the lowest world Y; it can be a tread or cornice, not just a pier.
        camera = raster.VIEW * [1, -1, 1]
        origin = root + 2 * level * raster.VIEW[:2, 1]
        depth, face = raster.raster(mesh, normals, camera, self.ppm, *self.shape[::-1], origin*self.ppm)
        self.height = (scene.v/16-origin[1])*self.cos - .5*depth
        self.geometry = (face > 0) & (self.height >= level)
        self.blockers = {key:selector[face] & self.geometry for key,selector in blockers.items()}
        self.height[~self.geometry] = np.inf
        # A ray leaving the water towards the far bank first has to clear
        # the vertical quay. Test where the reflected ray crosses street level.
        self.wall = scene.v < self.quay - level*16*self.cos
        self.rows = scene.v*self.ppm/16 - .5
        self.wall_rows = 2*self.quay*self.ppm/16 - self.rows - 1
        self.cut = obstacle
        self.owner = reflected
        self.flat = np.zeros(self.shape, 'f')

    def project(self, points, name):
        y, x, rise, colors = points
        h = rise/self.cos
        projected = y + 2*(rise-self.level*self.cos)*self.ppm
        row = np.rint(projected).astype('i')
        valid = (row >= 0) & (row < self.shape[0])
        j = row.clip(0, self.shape[0]-1)
        # Source positions are quantised to a visible front pixel. Allow for
        # a subtexel offset on sloping glass, not an intervening slab.
        in_front = h <= self.height[j,x] + 1.6/self.ppm
        clear = valid & ~self.wall[j,x] & in_front & self.water[j,x]
        strength = np.clip((colors[:,0]*.66 + colors[:,1]*.34 - 99)/101, .12, 1.)
        seed = np.zeros(self.shape, 'f')
        np.maximum.at(seed,(row[clear],x[clear]),strength[clear])
        np.maximum(self.flat,seed,out=self.flat)

        # Independent check: invert the original camera, mirror in world
        # metres, then re-project. Compare unperturbed *source* rows, not the
        # centroid of the cropped, wind-broken light trail.
        v = (y+.5)/self.ppm-self.root[1]
        depth = (h-v*raster.VIEW[1,1])/raster.VIEW[2,1]
        world = np.column_stack(((x+.5)/self.ppm-self.root[0],v,depth)) @ raster.VIEW
        world[:,1] = 2*self.level-world[:,1]
        expected = (world @ raster.VIEW[1] + self.root[1])*self.ppm-.5
        original = np.rint(np.maximum((self.quay[0,x]+3)*self.ppm/16,
                                     y+(rise-self.level*.866)*self.ppm)+rise*self.ppm*1.48)
        def error(rows):
            delta = np.abs(rows[valid]-expected[valid])
            return {'mean':round(float(delta.mean()),3), 'max':round(float(delta.max()),3)}
        record = dict(samples=len(y),inFrame=count(valid),clear=count(clear),flatPixels=count(seed),
                      projectedCenterPx=[float(x[valid].mean()),float(row[valid].mean())],
                      behindQuay=count(valid & self.wall[j,x]),behindMesh=count(valid & ~in_front),
                      firstErrorPx=error(original),errorPx=error(row))
        if self.foreground is not None:
            record['behindPier'] = count(valid & self.foreground[j,x])
        for key,mask in self.blockers.items():
            record[key] = count(valid & ~in_front & mask[j,x] & ~self.wall[j,x] & self.water[j,x])
        assert record['errorPx']['max'] <= .501 and not seed[~self.water | self.wall].any()
        self.evidence[name] = record
        return seed

    def check_obstructions(self, panes):
        y,x,rise,_ = panes
        row = np.rint(y + 2*(rise-self.level*self.cos)*self.ppm).astype('i')
        # Isolate windows whose projected rays terminate behind the top of
        # the far quay. The old painting pushed these into the river.
        hidden = (row >= 0) & (row < (self.quay[0,x]/16-self.level*self.cos)*self.ppm-.5)
        assert hidden.any()
        seed = self.project(tuple(a[hidden] for a in panes),'recessed')
        assert not self.glints(seed,'night').any()

    def optics(self, state):
        # Short, grouped facets in still water; rain breaks up (not translates)
        # the bright core. The same field bends the silhouette and its lights.
        rough = {'sun':.50, 'after':.33, 'night':.78, 'rain':1.}[state]*self.calm
        e = self.wave
        k = self.ppm/16
        x = np.rint((.25+.43*rough)*e.ripple*k).astype('i') + np.arange(self.shape[1],dtype='i')
        y = np.rint(self.rows+(2+rough*5)*(e.wave-.5)*k).astype('i')
        return rough, (y.clip(0,self.shape[0]-1),x.clip(0,self.shape[1]-1))

    def glints(self, seed, state):
        rough, axes = self.optics(state)
        k = self.ppm/16
        mark = maximum_filter(seed,(max(2,round(k*2.5)),round(k*2)))
        core = gaussian_filter(mark,(k*1.2,k*.53))
        flecks = maximum_filter(mark,(round(k*(5+8*rough)),round(k*2)))
        tail = uniform_filter1d(core,round(k*(12+21*rough)),axis=0)
        haze = gaussian_filter(flecks,(k*(4+5*rough),k*2.8))
        light = (.73*core + .39*flecks + .4*tail + .34*haze)[axes]
        light *= (1-rough)*(.57+.55*self.wave.rake) + rough*self.wave.rake
        # Do not carry a crest from behind a wall onto open water.
        valid = self.water & ~self.wall[axes] & (light>.042)
        return np.where(valid,light,0).clip(0,1)

    def ambient(self, image, state):
        rough, axes = self.optics(state)
        # Resolve the *unlit* architecture on the reflected ray before the
        # lamp pass; blank water must not read back its own previous colour.
        y,x = np.nonzero(self.water)
        j,i = axes[0][y,x],axes[1][y,x]
        wall = self.wall[j,i]
        solid = self.geometry[j,i]
        reserved = self.owner[j,i] if self.owner is not None else np.zeros_like(solid)
        height = np.where(solid,self.height[j,i],0)
        original = self.rows[j,i] - 2*(height-self.level)*self.cos*self.ppm
        source = np.rint(np.where(wall,self.wall_rows[j,i],original)).astype('i')
        source = source.clip(0,self.shape[0]-1)
        visible = wall | (solid & ~reserved & ~self.water[source,i] & ~self.cut[source,i])
        gain = (.31-.105*rough)*(.56+.68*self.wave.run[y,x])
        image[y,x] = mix(image[y,x],image[source,i],visible*(gain*self.reflectance).clip(max=1.))
