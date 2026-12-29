"""Pixel B building layers, projected light samples and wet stone highlights."""
import numpy as np
from scipy.ndimage import gaussian_filter, maximum_filter, uniform_filter1d

import raster
from clock_street import spill, avenue
from paint import pattern
from .bridge import ROOT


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

    def image(self, points):
        ppm = self.ppm
        k = ppm/16
        y,x,heights,colors = points
        feet = y+heights*ppm
        sy = np.rint(feet+heights*ppm*1.08).astype('i')
        signal = np.zeros(self.shape,'f')
        value = np.clip((colors[:,0]*.66+colors[:,1]*.34-99)/101,.12,1.)
        valid = (sy>=0)&(sy<len(signal))
        np.maximum.at(signal, (sy[valid], x[valid]), value[valid])
        signal = maximum_filter(signal,(round(k*3),round(k*1.8)))
        sharp = gaussian_filter(signal,(k*1.3,k*.53))
        spread = uniform_filter1d(sharp,round(k*24),axis=0)
        streak = maximum_filter(signal,(round(k*13),round(k*2)))
        broad = gaussian_filter(streak,(k*8.5,k*3.31))
        field = (.74*sharp+.57*spread+.69*broad+.35*streak)[self.wet_y,self.wet_x]
        return np.where(field>.045,field*(.5+self.wave*.61+self.run*.31),0).clip(0,1)


def fragments(image, strength, mask, gain, crest):
    target = mask & (strength>.012)
    light = strength[target]
    tint = np.stack([247+light*8,96+light*95,46+light*49],axis=1)
    tint[crest[target]+light>1.72] = [255,233,146]
    image[target] = mix(image[target],tint,light*gain)
