"""Fixed-view water, wet flagstones, and unperturbed layers for the player."""
import json

import numpy as np
from scipy.ndimage import distance_transform_edt, find_objects, label

from paint import pattern
from .export import radiance, save
from .reflections import mix
from .source import pixels

SHEEN = {'night':(84,151,183),'sun':(236,216,163),'rain':(145,185,202),'after':(182,223,216)}


GLASS_SKIES = ('night','rain','after')


def export_pool(out, scene, colors, pads, flowers, glass, lamps, drops, *, top=None, inlay=0, shade=0, previous=None):
    """Pack only water receivers, including the bed beneath authored floating leaves."""
    wet = scene.water
    mirror = scene.mirror
    if top is None:
        top = int(wet.any(axis=1).argmax())
    groups, _ = label(pads, np.ones((3,3)))
    leaves = [[x.start,y.start,x.stop,y.stop] for y,x in find_objects(groups)]
    shape = (scene.shape[0]-top, scene.shape[1], 3)
    active = wet[top:]
    bed = np.zeros(shape,'f')
    if not previous:
        u,v = scene.u[wet],scene.v[wet]
        edge = v-scene.waterline[wet]
        shadow = _shade(v,edge,scene.landing[wet],shade)
        tone = 3.72+.63*np.sin(u*.048+np.sin(v*.059))+.42*np.sin(.031*v-.02*u)
        tone -= shadow*1.99+(edge<6)*.867
        bed[active,0] = np.clip(tone*40+38,1,255)
        bed[active,1] = distance_transform_edt(wet)[wet]*13
        bed[active,2] = 128+inlay*127
        save(out,'pool-bed',bed)

    row,col,visible = mirror.ambient_source()
    palette = {}
    dark = np.zeros(shape,'u1')
    for sky,pigments in colors.items():
        if not (out/f'pool-{sky}.png').exists():
            image = scene.render(sky,reflections=False,stone=False,power=False)
            dark[active] = image[row,col]*visible[:,None]
            save(out,f'pool-{sky}',dark)
        palette[sky] = list(bytes.fromhex(pigments))

    # Broaden only surviving rays. Keep both switchable lamp channels
    # independent of the windows and of one another, even when they overlap.
    reject = ~active | mirror.wall[top:]
    def light(seed):
        field = radiance(seed)[top:]
        field[reject] = 0
        return field
    pool = dict(top=top,leaves=leaves,palette=palette,drops=drops)
    if isinstance(glass,dict):
        # The canal has one warm family. Pack separate weather channels only when needed.
        if previous:
            prior = pixels(out/'original'/'pool-glass.png')
            bed[:] = prior if previous['pool'].get('glassBySky') else prior[:,:,:1]
        for i,sky in enumerate(GLASS_SKIES):
            if sky not in glass:
                continue
            same = next((j for j,key in enumerate(GLASS_SKIES[:i]) if glass.get(key) is glass[sky]),None)
            bed[:,:,i] = light(glass[sky]).round().clip(0,255) if same is None else bed[:,:,same]
        if np.array_equal(bed[:,:,0],bed[:,:,1]) and np.array_equal(bed[:,:,0],bed[:,:,2]):
            bed[:,:,1:] = 0
        else:
            pool['glassBySky'] = True
    else:
        bed.fill(0)
        for channel,seed in enumerate(glass):
            bed[:,:,channel] = light(seed)
    save(out,'pool-glass',bed)
    if not previous:
        # With fewer than two groups the unused channels must not retain window light.
        bed.fill(0)
        for channel,seed in enumerate(lamps):
            bed[:,:,channel] = light(seed)
        bed[:,:,2] = groups[top:] + 128*(pads[top:] & flowers[top:])
        save(out,'pool-lamps',bed)
    else:
        records = json.loads((out/'original'/'projection.json').read_text(encoding='utf8'))
        records.update(mirror.evidence)
        mirror.evidence = records
    (out/'projection.json').write_text(json.dumps(mirror.evidence,allow_nan=False,indent=2)+'\n',encoding='utf8')
    return pool


def _shade(v,edge,landing,shade_extra):
    shade = np.clip(1-edge/25,0,1)+np.clip(1-(landing-v)/24,0,1)
    shade += shade_extra
    return shade


def waves(u,v,e,waterline,landing,shade_extra=0):
    edge = v-waterline
    shade = _shade(v,edge,landing,shade_extra)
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
