"""Pixel B building layers, projected light samples and wet stone highlights."""
import numpy as np
from scipy.ndimage import gaussian_filter, maximum_filter, uniform_filter1d

import raster
from clock_street import spill, avenue
from paint import pattern
from .bridge import ROOT
from .source import bounds


FRAGMENT_THRESHOLD = .012


def count(mask):
    return int(np.count_nonzero(mask))


def mix(a,b,t):
    t = np.asarray(t, 'f')[...,None]
    return np.rint(a*(1-t) + np.asarray(b,'f')*t).clip(0,255).astype('u1')


class Building:
    """A painted facade with shared projection data and instance-local placement."""

    def place(self, at, ppm, shape):
        from copy import copy
        instance = copy(self)
        origin = np.asarray(at)/16
        instance.pos = avenue.ground(*(origin-ROOT))
        x,y = np.rint((origin - [raster.OX,raster.OY])*ppm).astype(int)
        h,w = self.visible.shape
        left, top = max(0,x), max(0,y)
        right, bottom = min(shape[1],x+w), min(shape[0],y+h)
        if left >= right or top >= bottom:
            raise ValueError('Building outside the frame')
        instance.area = np.s_[top:bottom, left:right]
        instance.crop = np.s_[top-y:bottom-y,left-x:right-x]
        return instance

    def stamp(self, image, layer):
        mask = self.mask
        image[self.area][mask] = layer[self.crop][mask]

    def light(self, pos):
        return spill(pos-self.pos,*self.fan) if self.fan else 0


def samples(image, mask, rise):
    y,x = np.nonzero(mask)
    return (y,x, -rise[y,x],image[y,x])


class Echo:
    """Shared wave field and displaced wet-stone reflection of visible pixels."""
    def __init__(self, ppm, u, v):
        self.ppm = ppm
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

    def _marks(self, points):
        y,x,heights,colors = points
        feet = y+heights*self.ppm
        sy = np.rint(feet+heights*self.ppm*1.08).astype('i')
        value = np.clip((colors[:,0]*.66+colors[:,1]*.34-99)/101,.12,1.)
        valid = (sy>=0)&(sy<self.shape[0])
        return sy[valid],x[valid],value[valid]

    def image(self, points):
        return self._field(*self._marks(points))

    def _field(self, y, x, values, area=None):
        k = self.ppm/16
        if area is None:
            area = np.s_[:,:]
            j,i = self.wet_y,self.wet_x
        else:
            rows,cols = area
            j = (self.wet_y[area]-rows.start).clip(0,rows.stop-rows.start-1)
            i = (self.wet_x[area]-cols.start).clip(0,cols.stop-cols.start-1)
            y,x = y-rows.start,x-cols.start
        signal = np.zeros(j.shape,'f')
        np.maximum.at(signal, (y,x), values)
        signal = maximum_filter(signal,(round(k*3),round(k*1.8)))
        sharp = gaussian_filter(signal,(k*1.3,k*.53))
        spread = uniform_filter1d(sharp,round(k*24),axis=0)
        streak = maximum_filter(signal,(round(k*13),round(k*2)))
        broad = gaussian_filter(streak,(k*8.5,k*3.31))
        field = (.74*sharp+.57*spread+.69*broad+.35*streak)[j,i]
        return np.where(field>.045,field*(.5+self.wave[area]*.61+self.run[area]*.31),0).clip(0,1)

    def coverage(self, points, wet, aperture, field=None):
        if field is None:
            y,x,values = self._marks(points)
            if not len(y):
                return 0,None
            # Support of the broadest filters (maximums + four sigmas), plus displacement.
            # Keep true image edges for scipy's reflected padding.
            def span(axis, extent, margin):
                halo = margin*self.ppm//16
                return slice(max(0,int(axis.min())-halo),min(extent,int(axis.max())+halo+1))
            area = span(y,self.shape[0],48),span(x,self.shape[1],24)
            if not wet[area].any():
                return 0,None
            field = self._field(y,x,values,area)
        else:
            area = tuple(slice(0,size) for size in self.shape)
        mask = wet[area] & (field*aperture[area]>FRAGMENT_THRESHOLD)
        rect = bounds(mask)
        if rect:
            top,left = area[0].start,area[1].start
            rect = [rect[0]+left,rect[1]+top,rect[2]+left,rect[3]+top]
        return count(mask),rect


def fragments(image, strength, mask, gain, crest):
    target = mask & (strength>FRAGMENT_THRESHOLD)
    light = strength[target]
    tint = np.stack([247+light*8,96+light*95,46+light*49],axis=1)
    tint[crest[target]+light>1.72] = [255,233,146]
    image[target] = mix(image[target],tint,light*gain)
