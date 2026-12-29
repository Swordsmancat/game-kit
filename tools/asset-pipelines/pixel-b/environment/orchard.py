"""Cut yew, copper beech, water lilies and the wisteria over the east walk."""
from math import cos, sin

import numpy as np
from PIL import Image, ImageDraw
from clock_street import avenue
from .garden import Brush, Foliage
from .terrace import GALLERY

PINE, GREEN, BARK, RUST, RED, CREAM, STONE, IRON = [list(avenue.COLORS).index(key)*7 for key in
    ('pine','leaf','leather','russet','red','sand','rock','iron')]
LILAC = 84

# The stroke order is also the seed order. Editing one cluster must not
# change the colour, silhouette or owner of the next one.
IVY = [(57,273,16),(14,306,25),(70,261,8),(144,258,8),(198,277,9),
       (584,285,9),(661,276,16),(676,302,19),(703,336,26),
       (57,358,18),(119,382,9),(182,423,15),(543,428,15),(649,377,16)]
LILIES = [(73,323,18),(118,352,11),(207,386,19),(257,419,13),(504,412,16),(603,349,23),(631,336,11)]


class Orchard(Foliage):
    def __init__(self,ppm,size,positions,basin,indices=None):
        super().__init__(ppm,size,6996)
        self.positions, self.basin, self.indices = positions, basin, indices
        self.park()
        self.background = np.array(self.image)
        self.draw.rectangle((0,0,*size),255)
        self.vines()
        self.canopy = np.asarray(self.image)
        self.draw.rectangle((0,0,*size),255)
        self.borders()

    def park(self):
        rand = self.rng.uniform
        for row in range(3):
            for x in range(-25,780,53):
                self.clump(x+rand(-14,14),row*49+rand(1,27),rand(47,71),
                           self.rng.choice(['leaf','pine','pine']),-1.75+row*.32)
        # A pale wall and a narrow break in the clipped hedge behind the beech.
        for x,y,d in [(4,153,1),(117,209,-1)]:
            for offset,c,w in [(0,STONE+1,15),(-8,CREAM+4,3),(-24,IRON+3,2),(-17,IRON+1,1)]:
                self.line([(x,y+offset),(x+116,y+offset+58*d)],c,w)
            for i in range(29):
                u,v = x+i*4,y+i*2*d
                self.line([(u,v-26),(u,v-9)],IRON+2)
                if not i%7:
                    self.line([(u,v+6),(u,v-30)],STONE+2,7)
                    self.ell(u,v-30,5,2,CREAM+4)
                    self.ell(u,v-34,1.5,2,CREAM+5)
        for x,y,r,s in [(158,121,48,'pine'),(175,136,34,'leaf'),(475,121,51,'russet'),(558,145,42,'leaf'),(628,173,62,'leaf'),(687,216,48,'pine'),
                        (222,196,29,'pine'),(199,223,18,'leaf'),(163,226,16,'pine'),(8,226,54,'pine'),(3,271,26,'leaf')]:
            self.ell(x,y,r,r*.33,PINE)
            self.line([(x,y),(x+3,y-r)],BARK+1,r*.165)
            self.clump(x,y-r,r,s,.1)
        for x,y,r in [(146,153,20),(183,143,24),(202,141,19),(15,189,24),(475,127,22),(448,123,19)]:
            self.clump(x,y,r,'pine',-.3)
        self.ell(82,229,61,16,PINE)
        self.ell(77,227,45,12,GREEN+1)
        self.ell(67,225,31,8,GREEN+2)
        # Forks precede the leaves. Stagger the lights over a single broad crown.
        for side in (1,-1):
            for i in range(4):
                self.line([(73,222),(73+side*9,183),(71+side*(7+6*i),147-i*5),
                           (70+side*(32+i*12),122-i*8)],BARK+1,7-i)
        for i in range(6):
            self.line([(61+i*5,226),(69+i*3,207),(73+i*2,173),(68+i*2,152)],BARK+3-i//2,5)
        for x,y,r in [(22,122,40),(85,123,47),(122,119,31),(42,95,53),(109,82,46),(9,65,53),(69,59,44)]:
            self.clump(x,y,r,'russet',.25 if y<100 else -.55)
        for x,y,r in [(39,233,20),(101,223,15),(177,220,10),(215,242,12),(653,273,20),(702,289,30)]:
            self.ivy(x,y,r)

    def vines(self):
        rand = self.rng.uniform
        for anchor,n in [(500,14),(530,9),(587,14),(639,21),(688,13)]:
            for j in range(n):
                x = anchor+rand(-20,20)
                y = 80+(x-GALLERY[0])*.5
                h = rand(7,37)
                self.line([(x,y-4),(x-2,y+h*.62),(x-1,y+h)],GREEN+1)
                base = self.rng.choice([LILAC,LILAC,GREEN])
                tone = self.rng.randint(1,3)
                for t in range(int(h),0,-3):
                    a = x+1.4*cos(t*.7)
                    self.ell(a-1,y+t,3.7-2*t/h,2.45,base+tone)
                    self.ell(a-2,y+t-1,1.6,1.1,base+tone+2)
            self.clump(anchor,76+(anchor-GALLERY[0])*.5,15,'leaf',.6)
        for x,y,r in [(494,164,11),(512,174,8),(526,181,9),(602,222,10),(671,258,14),(693,268,12)]:
            self.ivy(x,y,r)

    def borders(self):
        rand = self.rng.uniform
        pen = self.draw
        if self.indices is not None:
            owners = Image.new('L', self.image.size)
            self.draw = Brush(pen, owners)
        for i,(_,_,r) in enumerate(IVY, 1):
            key = f'ivy-{i}'
            if self.indices is not None:
                self.draw.owner = self.indices[key]
            self.ivy(*self.positions[key],r)
        self.foreground = np.array(self.image)
        # Moving border plants sit below the hanging animated wisteria.
        vines = self.canopy != 255
        np.copyto(self.foreground, self.canopy, where=vines)
        if self.indices is not None:
            self.owners = np.array(owners)
            self.owners[vines] = 0
        pen.rectangle((0, 0, *self.image.size), 255)
        for index,(_,_,r) in enumerate(LILIES, 1):
            key = f'lily-{index}'
            x,y = self.positions[key]
            if self.indices is not None:
                self.draw.owner = self.indices[key]
            for i in range(int(r*.42)):
                a,b = x+rand(-r,r),y+rand(-r*.48,r*.48)
                d = rand(3.74,8.33)
                self.ell(a,b+1,d,d*.46,PINE)
                self.ell(a,b,d,d*.4,GREEN+self.rng.randint(2,5))
                self.line([(a,b),(a+d*.79,b-d*.25)],PINE+1)
                if i==1:
                    for j in (2,-2,1,-1,0):
                        self.ell(a+j*1.64,b-2-.34*(2-abs(j)),1.81,2.53,CREAM+6 if j else RED+6)
        pads = np.asarray(self.image)
        self.draw = pen
        self.draw.rectangle((0, 0, *self.image.size), 255)
        for x,y,r,s in [(-16,353,47,'pine'),(7,414,57,'leaf'),(40,467,54,'pine'),(98,479,42,'leaf'),
                        (169,499,44,'russet'),(239,510,46,'pine'),(493,520,49,'pine'),(582,489,57,'leaf'),
                        (654,475,58,'pine'),(708,405,48,'russet'),(719,473,42,'leaf')]:
            self.clump(x,y,r,s,-.29)
        for x,y in [(10,394),(53,454),(120,466),(193,473),(511,470),(568,457),(656,421),(683,404)]:
            for i in range(32):
                a,b = x+rand(-23,23),y+rand(-8,8)
                h = rand(4,20)
                self.line([(a,b),(a+rand(-6,7),b-h)],GREEN+self.rng.randint(1,4),1.42)
                if i%2:
                    self.line([(a,b),(a+1,b-h-3)],GREEN+2)
                    for k in range(3):
                        self.ell(a+sin(k*4)*1.5,b-h-k*2,1.8,1.45,LILAC+3+k)
        # Preserve painter order while retaining the identities of visible lily
        # strokes. A fixed object surrounded by water must never become a raft.
        front = np.asarray(self.image)
        self.floating = (pads != 255) & (front == 255) & self.basin
        np.copyto(self.foreground, pads, where=self.floating)
        np.copyto(self.foreground, front, where=front != 255)
        if self.indices is not None:
            np.copyto(self.owners, np.asarray(owners), where=self.floating)
            self.owners[front != 255] = 0
