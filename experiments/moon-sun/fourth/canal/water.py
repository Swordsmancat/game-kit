"""Fixed-view water surface, wet flagstones and PixelFX rain shared by the two plates."""
from pathlib import Path
from random import Random
import subprocess

import numpy as np
from PIL import Image, ImageDraw

from paint import pattern
from reflections import mix

HERE = Path(__file__).resolve().parent
SHEEN = {'night':(84,151,183),'sun':(236,216,163),'rain':(145,185,202),'after':(182,223,216)}


def stroke_rain(ppm, shape, water, paving, *, plan=None):
    plan = paving if plan is None else plan
    h,w = shape
    data = subprocess.check_output(['node',str(HERE/'rain.mjs'),str(w),str(h)])
    weather = np.frombuffer(data,'u1').reshape(h,w,4)
    # PixelFX front pass provides the airborne marks. Rings can only strike a visible receiver.
    rain = np.where(weather[:,:,3]>0,weather[:,:,0],0).astype('f')/525
    rng = Random(164)
    image = Image.new('L',(w,h))
    draw = ImageDraw.Draw(image)
    for i in range(1340):
        x,y = rng.randrange(w),rng.randrange(h)
        if not (water[y,x] or plan[y,x]):
            continue
        r = round(rng.uniform(1.2,6.35 if water[y,x] else 3.86)*ppm/16)
        d = max(1,round(r*.376))
        c = rng.randint(38,97)
        if r>4:
            draw.arc((x-r,y-d,x+r,y+d),5,152,c)
            draw.arc((x-r,y-d,x+r,y+d),202,341,c//2)
        else:
            draw.line((x-r,y,x-r//2,y),c)
            draw.line((x+r//2,y,x+r,y),c)
            if i%2:
                draw.point((x,y-2),c+33)
    contacts = np.asarray(image).astype('f')/255
    contacts[~(water|paving)] = 0
    return np.maximum(contacts,rain)


def paint_rain(image,rain,night):
    active = rain>0
    image[active] = mix(image[active],[185,224,247] if night else [227,243,250],rain[active])


def waves(u,v,e,waterline,landing,shade_extra=0):
    edge = v-waterline
    shade = np.clip(1-edge/25,0,1)+np.clip(1-(landing-v)/24,0,1)
    shade += shade_extra
    roll = .63*np.sin(u*.048+np.sin(v*.059))+.42*np.sin(.031*v-.02*u)
    tone = 3.72+roll + (e.swell-.55)*3.8 - shade*1.99
    tone += .84*(e.run>.91)+.97*(e.swell>.829)
    tone -= (edge<6)*.867
    tone += ((edge<1.9)&(e.wave>.4))*1.56
    tone = np.rint(tone).clip(0,7).astype('u1')
    foam = ((edge<3)&(edge>0)&(e.wave>.72))|((e.swell>.826)&(e.wave>.8))
    return tone,foam


def flood(image,pigments,water,tone,foam,under):
    palette = np.frombuffer(bytes.fromhex(pigments),'u1').reshape(-1,3)
    image[water] = palette[tone[water]]
    cast = water & under
    image[cast] = mix(image[cast],palette[0],.48)
    edge = foam & water & ~cast
    image[edge] = mix(image[edge],palette[7],.37)
    return palette


class Paving:
    def __init__(self,a,c,echo):
        t = np.floor(c/.72)
        s = a/1.06+t*.5
        tile = pattern(np.floor(s),t)
        joint = (c/.72%1<.098)|(s%1<.076)
        spec = ((c/.72%1>.84)|(s%1>.91)) & (tile>.25) & ~joint
        pools = .36*np.sin(a*1.39+c*.65)+.27*np.sin(c*1.43-a*.366)+.19*np.cos(a*2.4-c*2)+.18*(tile-.5)
        self.film = ((pools>.11) & (echo.run>.16))|((echo.wave>.86)&(tile>.446))
        # Trim pools in the plane of each slab; longer horizontal sky streaks survive across joints.
        self.pool_lip = ((pools>.11)&(pools<.19)&(echo.run>.49)&~joint) | ((echo.wave>.931)&(pools>.24))
        self.joint = joint
        self.edge = spec
        self.wet_gain = (.129+.28*tile+.34*self.film-.357*joint+.273*spec).clip(0,1)
        self.aperture = np.minimum(1,self.wet_gain*1.23+.093)*(.71+.29*echo.run)

    def wet(self,image,w,mode):
        night = mode=='night'
        a = self.wet_gain[w]
        # Seal the dark joints, catch skylight in the low joints and on the dressed edges.
        body = mix(image[w],[10,22,39] if night else [37,52,72],.39+.27*self.joint[w])
        gloss = (a*.12+self.film[w]*.25+self.edge[w]*.17)*(.86 if night else 1.)
        image[w] = mix(body,SHEEN[mode],gloss)
        rim = self.pool_lip & w
        image[rim] = mix(image[rim],[151,210,232] if night else [230,242,223],.4)
