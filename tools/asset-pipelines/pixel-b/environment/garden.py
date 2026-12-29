"""Indexed foliage passes. All strokes use the final pixel grid, not an enlarged plate."""
from math import sin, cos, pi
from random import Random

import numpy as np
from PIL import Image, ImageDraw
from clock_street import avenue
from .bridge import landing


class Brush:
    """Paint the same snapped strokes into the selectable object plane."""
    def __init__(self, draw, owners):
        self.draw = draw
        self.owners = ImageDraw.Draw(owners)
        self.owner = 0

    def line(self, path, color, width):
        self.draw.line(path, color, width)
        self.owners.line(path, self.owner, width)

    def ellipse(self, bounds, color):
        self.draw.ellipse(bounds, color)
        self.owners.ellipse(bounds, self.owner)


class Foliage:
    def __init__(self, ppm, size, seed):
        self.k = ppm/16
        self.rng = Random(seed)
        self.image = Image.new('L',size,255)
        self.draw = ImageDraw.Draw(self.image)

    def line(self, path, color, width=1):
        self.draw.line([(round(x*self.k),round(y*self.k)) for x,y in path],color,max(1,round(width*self.k)))

    def ell(self, x,y,w,h,c):
        self.draw.ellipse(tuple(round(i*self.k) for i in (x-w,y-h,x+w,y+h)),c)

    def clump(self, x, y, radius, species, bias=0):
        leaf = list(avenue.COLORS).index(species)*7
        rand = self.rng.uniform
        for j in range(19):
            a = j*2.4
            d = (1-j/19)**.5
            u,v = x+radius*.88*cos(a)*d,y+radius*(.625*sin(a)*d-.023*j)
            size = radius*rand(.228,.476)
            val = max(1,min(5,round(1.85+2.18*(1-d)-.63*cos(a)-.77*sin(a)+bias)))
            self.ell(u,v,size,size*.68,leaf+val-1)
            for i in range(8):
                b = pi*i/4+rand(-.216,.22)
                p,q = u+cos(b)*size*.762,v+sin(b)*size*.455
                r = size*rand(.21,.518)
                top = 3 <= b <= 5.17
                self.ell(p,q,r,.746*r,leaf+val+int(top))
                if top:
                    for n in range(2):
                        self.ell(p+r*rand(-1,.68),q-.58*r,r*rand(.18,.414),r*.23,leaf+val+1)

    def ivy(self,x,y,r):
        green = list(avenue.COLORS).index('leaf')*7
        rand = self.rng.uniform
        for i in range(round(r*.65)):
            u = x+rand(-r*.92,r*.92)
            z = y+rand(-.171,.18)*r
            h = rand(.186,1.29)*r
            self.line([(u,z),(u-1,z+h)],green+1)
            for j in range(0,int(h),3):
                self.ell(u+rand(-2,1),z+j,rand(.87,2.43),1.53,green+self.rng.choice([2,3,3,4]))
        self.clump(x,y,r*.81,'leaf',1)
        for i in range(int(r/2)):
            p,q = x+rand(-r*.8,r*.8),y+rand(-r*.78,.2*r)
            self.ell(p,q,1.46,1.382,list(avenue.COLORS).index('red')*7+5)
            self.ell(p-.6,q-.63,.688,.39,list(avenue.COLORS).index('sand')*7+6)


PADS = [(12,349,26),(62,332,11),(341,463,21),(371,454,13),(673,369,26),(623,398,11),(494,420,8)]
IVY = [(16,25),(37,11),(118,13),(182,9),(310,8),(508,7),(645,9),(684,14),(705,21)]


class Garden(Foliage):
    def __init__(self, ppm, shape, furnished, groups):
        super().__init__(ppm,shape[::-1],5104)
        self.groups = groups
        if furnished:
            self.forest()
        self.rear = np.array(self.image)
        self.draw.rectangle((0,0,*self.image.size),255)
        foreground = Image.new('L',self.image.size)
        self.draw = Brush(self.draw,foreground)
        self.quayside(furnished)
        self.front = np.array(self.image)
        self.foreground_ids = np.array(foreground)

    def forest(self):
        rand = self.rng.uniform
        for band in range(3):
            for i in range(-1,14):
                self.clump(i*57+rand(-14,14),rand(0,32)+band*38,rand(42,73),
                           self.rng.choice(['pine','pine','leaf']),-1.9+band*.39)
        # The rear park wall and iron rail appear through the break between shop silhouettes.
        rock,iron,sand = (list(avenue.COLORS).index(name)*7 for name in ['rock','iron','sand'])
        path = [(244,142),(312,176),(405,129)]
        for d,c,w in [(7,rock+1,14),(-2,sand+4,4),(-17,iron+3,2),(-10,iron+1,1)]:
            self.line([(x,y+d) for x,y in path],c,w)
        for i,x in enumerate(range(246,409,4)):
            y = 176-abs(x-312)/2
            self.line([(x,y),(x,y-17)],iron+2)
            if i%7 == 0:
                self.line([(x,y+9),(x,y-22)],rock+2,6)
                self.ell(x,y-22,4.5,2,sand+4)
                self.ell(x,y-25,1.8,2.6,sand+5)
        for x,y,r,s in [(322,114,31,'leaf'),(386,80,42,'russet'),(672,102,61,'leaf'),(18,137,69,'leaf'),
                        (24,221,49,'russet'),(692,212,45,'pine'),(324,202,14,'pine'),(352,189,17,'leaf')]:
            self.ell(x,y+.65*r,.82*r,.265*r,list(avenue.COLORS).index('pine')*7)
            self.line([(x,y+.59*r),(x-3,y-r*.7)],iron+1,r*.163)
            self.clump(x,y-r*.72,r,s)

    def quayside(self, furnished):
        rand = self.rng.uniform
        for idx,(x,y),r in self.groups['ivy']:
            self.draw.owner = idx
            self.ivy(x,y,r)
        self.draw.owner = 0
        if furnished:
            for x,r in [(12,24),(19,17),(187,8),(233,15),(249,19),(270,14)]:
                self.ivy(x,landing(x)+2,r)
        # Record the painted pads separately. Closed holes in the water mask
        # can also be masonry, and must never be exported as floating leaves.
        bank, pen = self.image, self.draw
        self.image = Image.new('L',bank.size,255)
        owners = Image.new('L',bank.size)
        self.draw = Brush(ImageDraw.Draw(self.image),owners)
        leaf,sand,pine = (list(avenue.COLORS).index(s)*7 for s in ['leaf','sand','pine'])
        for idx,(x,y),r in self.groups['lily']:
            self.draw.owner = idx
            for i in range(int(r*.51)):
                u,v = x+rand(-r,r),y+rand(-r*.41,r*.41)
                rad = rand(2.69,7.47)
                self.ell(u,v+1,rad,.446*rad,pine)
                self.ell(u,v,rad,.396*rad,leaf+self.rng.randint(2,5))
                self.line([(u-1,v),(u-rad*.7,v-rad*.276)],pine+1)
                if i%6 == 0 and rad>4:
                    for t in [-1,1,0]:
                        self.ell(u+1.77*t,v-1.33,1.469,2.21,sand+5)
                    self.ell(u-.45,v-1.45,1,.8,sand+3)
        self.pad_ids = np.array(owners)
        self.pads = np.array(self.image)
        self.flowers = (self.pads==sand+5) | (self.pads==sand+3)
        self.image, self.draw = bank, pen
        if not furnished:
            return
        for x,y,r,s in [(-19,464,57,'pine'),(686,490,54,'leaf'),(705,447,37,'russet'),(605,507,44,'pine'),(49,507,40,'russet')]:
            self.clump(x,y,r,s,-.44)
        # Two sweeping willow limbs frame the river without covering the shops.
        for x,y,side in [(725,3,-1),(-18,-12,1)]:
            self.line([(x,y+148),(x+15*side,y+75),(x+52*side,y+23),(x+147*side,y-10)],pine,9)
            for i in range(53):
                u = rand(10,158)
                xx,yy = x+u*side, y+max(0,57-u*.57)
                length = rand(26,105)*(1-u/202)
                self.line([(xx,yy-15),(xx+5*side,yy+length*.5),(xx,yy+length)],pine+1)
                tone = self.rng.randint(1,3)
                for j in range(-12,int(length),4):
                    a = xx+side*4.7*sin(pi*j/length)
                    color = pine+tone+int(j>length*.63)
                    self.line([(a+2,yy+j-2),(a,yy+j+2),(a-1,yy+j+3)],color,2)
            for i in range(5):
                self.clump(x+i*28*side, y-10,rand(25,41),'pine',-.46)
