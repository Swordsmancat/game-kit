"""A uses only the flattened lighting plate. B resolves visible materials and shades in world space."""
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter, label, maximum_filter, minimum_filter, distance_transform_edt
from raster import PPM, VIEW, OX, OY, W, H

# Shared swatches. First two rows are continuous, from violet umber to warm limestone.
SWATCHES = '''
1c192d 30243c 413149 533e52 684e5a 805e60 956f68 a98070
ba927c cca285 deb692 eec79a f6d6a3 ffe2b2 ffedc9 fff5de
15172d 222441 323052 424064 535172 646181 777396 9388a4
46404f 5e535d 74666b 9e8b7f 7363ae c69cdb 4865bc 283a72
101e36 162d45 183b51 1b4b61 23596a 2b6b74 358280 48988a
ad365a e75757 f77a5c 2d76a0 32a1b2 47c3bf 78e1ce c4ffe1
442635 602f39 7c3d39 994d3d c27144 ff9b71 1d2850 314d99
603c38 815139 a26a3c c88b44 e6ab52 ffc963 ffe18b fff7bb
'''.split()
PAL = np.frombuffer(bytes.fromhex(''.join(SWATCHES)), 'u1').reshape(-1,3)


def lab(rgb):
    c = rgb.astype(float)/255
    lin = np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4)
    lms = lin @ np.array([[.4122214708,.2119034982,.0883024619], [.5363325363,.6806995451,.2817188376], [.0514459929,.1073969566,.6299787005]])
    return np.cbrt(lms) @ np.array([[.2104542553,1.9779984951,.0259040371],[.793617785,-2.428592205,.7827717662],[-.0040720468,.4505937099,-.808675766]])


TREE = cKDTree(lab(PAL))


def outline(mask):
    # Same 2x2 closing and opening on both silhouettes. Fill newly covered edge
    # pixels with the nearest real foreground color, never the transparent matte.
    closed = minimum_filter(maximum_filter(mask, 2), 2, origin=-1)
    final = clean_silhouette(maximum_filter(minimum_filter(closed, 2), 2, origin=-1))
    holes = final & ~mask
    if holes.any():
        near = distance_transform_edt(~mask,return_distances=False,return_indices=True)
        return ~final, holes, tuple(near[:,holes])
    return ~final, holes, None


def silhouette(colors, edge):
    outside, holes, near = edge
    if near is not None:
        colors[holes] = colors[near]
    # Preserve the index even when the artist assigns two swatches the same RGB.
    colors[outside] = 255
    return colors.astype('u1', copy=False)


def colorize(indices, palette=PAL):
    mask = indices != 255
    rgba = np.zeros((*mask.shape,4), 'u1')
    rgba[mask,:3] = palette[indices[mask]]
    rgba[mask,3] = 255
    return Image.fromarray(rgba)


def reduce(plate, ppm):
    small = np.asarray(plate.resize((W*ppm,H*ppm), Image.Resampling.LANCZOS))
    mask = small[:,:,3] >= 88
    colors = np.zeros(mask.shape, 'u1')
    colors[mask] = TREE.query(lab(small[mask,:3]))[1]
    return colorize(silhouette(colors, outline(mask)))


def cells(field, k):
    h,w = field.shape
    return field.reshape(h//k,k,w//k,k).transpose(0,2,1,3).reshape(-1,k*k)


def pattern(i,j):
    # A spatial hash, held constant across lights, image origin and edited meshes.
    a = (i.astype('int64')*1907 + j.astype('int64')*7639) & 0xffff
    return (((a ^ (a>>5))*33173) & 65535) / 65536.


def clean_silhouette(mask):
    groups, _ = label(mask, np.ones((3,3)))
    keep = np.bincount(groups.ravel())[1:].argmax()+1
    return groups == keep


class Grid:
    def __init__(self, src, ppm, finish):
        self.ppm = ppm
        self.finish = finish
        k = PPM//ppm
        assert k*ppm == PPM
        h,w = H*ppm,W*ppm
        # Choose a visible surface, not a mean of membership codes. A centred tie-break
        # keeps thin trim in front of recessed glazing without erasing the larger plane.
        parts = cells(src.nodes,k)
        mat = src.mat[parts]
        valid = mat!=0
        self.labels = {name:i for i,name in enumerate(src.labels)}
        self.names = src.names
        rank = np.ones(len(src.names),'f')
        for j,name in enumerate(src.names):
            if any(t in name for t in ('_hand','_vane','_tip','_pin','_knob','_pull','_bolt')): rank[j]=5
            elif any(t in name for t in ('_mullion','_spine','_ray','_sun','_hub','_lozenge','_quarry','_glint','_needle')): rank[j]=2.25
            elif any(t in name for t in ('_joints','_sjoints','_slate','_sflashing','_joint','_hour','_stud')): rank[j]=.58
            elif any(t in name for t in ('_garnet','_eye','_foil','_bright','_crest','_slead','_sgilt','_rib')): rank[j]=1.43
        coverage = Image.fromarray(src.mask.astype('u1')*255).resize((w,h),Image.Resampling.LANCZOS)
        mask = np.asarray(coverage)>=88
        assert valid.any(axis=1).reshape(h,w)[mask].all()
        self.edge = outline(mask)
        y,x = np.indices((k,k))
        centre = (1.0-((x.ravel()+.5)/k-.5)**2*1.7-((y.ravel()+.5)/k-.5)**2*1.7)
        row = np.arange(len(mat))[:,None]*len(src.labels)
        bins = mat + row
        votes = np.bincount(bins.ravel(),weights=(rank[parts]*centre).ravel())
        score = (votes[bins] + centre*.42 + rank[parts]*.26) * valid
        pick = score.argmax(1).reshape(h,w)
        yy,xx = np.indices((h,w))
        sy,sx = yy*k + pick//k, xx*k + pick%k
        self.node = src.nodes[sy,sx]
        self.index = src.material[sy,sx]
        self.normal = src.normal[sy,sx]
        self.depth = src.depth[sy,sx]
        # Average the illumination only within the same visible plane, not across trim.
        sel = (parts==self.node.reshape(-1,1)) & (np.abs(cells(src.depth,k)-self.depth.reshape(-1,1))<2.0/ppm)
        weights = sel*centre
        denom = weights.sum(1)
        def mean(v):
            return ((cells(v,k)*weights).sum(1)/denom).reshape(h,w)
        self.sun = mean(src.sun)
        self.ao = mean(src.ao)
        self.world = np.dstack(((sx+.5)/PPM-OX,(sy+.5)/PPM-OY,self.depth)) @ VIEW
        self.centers = ((xx+.5)/ppm-OX, (yy+.5)/ppm-OY)

    def material(self,*tags):
        return np.isin(self.index, [self.labels[t] for t in tags if t in self.labels])

    def role(self,*parts):
        return np.array([any(p in n for p in parts) for n in self.names])[self.node]

    def tiles(self):
        return self.role(self.finish.roof.group) & self.material('roof','rooflit','roofdark','ridge')

    def indices(self, night, *, sun=1, shadow=1, lamps=1, windows=1):
        mat,role = self.material,self.role
        finish = self.finish
        k = self.ppm
        x,y,z = self.world.transpose(2,0,1)
        nx,ny,nz = self.normal.transpose(2,0,1)
        facing = nz - nx*.26
        ao = self.ao if shadow == 1 else np.minimum(1, self.ao * shadow)
        # Shallow trim gets narrow contact shadows on the receiving surface. Check
        # depth discontinuities against the expected slope at neighbouring samples.
        occ = np.zeros_like(ao)
        normal_camera = self.normal @ VIEW.T
        for dx,dy in [(-1,0),(0,-1),(1,0),(0,1)]:
            delta = np.roll(self.depth,(-dy,-dx),(0,1))-self.depth
            rise = (delta*normal_camera[:,:,2] + (dx*normal_camera[:,:,0]+dy*normal_camera[:,:,1])/k)
            occ = np.maximum(occ,np.clip((rise-.052)*7,0,1)*(delta<1.42))
        occ *= shadow
        sun = self.sun if sun == 1 else self.sun * sun
        value = 6.95 + .97*facing + 1.28*ny + 4.52*sun - 4.8*ao - 1.14*occ
        value += .075*y
        result = np.zeros(self.index.shape,'i')
        def put(area, index):
            np.copyto(result,np.asarray(index,dtype='i'),where=area)
        def steps(mask, ramp, t):
            put(mask,np.take(ramp, np.rint(t).astype('i').clip(0,len(ramp)-1)))
        stone = mat('lime','honey','ivory','shade','ash','old')
        value += 2.0*mat('ivory')+.64*mat('honey')-1.55*mat('shade')-2.75*mat('ash')-3.4*mat('old')
        # Follow each upright wall in model space. Broken seams, sparse chips, no global dither.
        masonry = role('Wall','_masonry','_block','_buttress','_drum','_base4') & stone & (np.abs(ny)<.14)
        u = np.where(np.abs(nx)>.68, -z, x)
        bed = (y-.86)/.565
        course = np.floor(bed)
        joint = (u+.38*(course%2))/.87
        block = np.floor(joint)
        p = pattern(block,course)
        variation = (p>.83)*.52-(p<.18)*.57
        variation += ((bed%1>.82)&(p>.68)&(joint%1<.67))*.66
        variation -= (((bed%1<.12)&(p<.48))|((joint%1<.082)&(p<.29)))*.96
        value += masonry*variation*np.where(role('_buttress','_block'),.64,1.)
        value += (role('_edge','_shelf','_course','_moulding0','_jamb') & (ny>=0))*.48
        # Cool reflected light on the east side and warm reflected light near the paving.
        value += np.clip((2.5-y)*.34,0,.65)
        if night:
            glass = mat('deepglass','inkglass','wine','ice','coral','aqua','amber','lilac','lamp')
            glow = gaussian_filter((glass*(1.+mat('lamp')*2)).astype('f'),.34*k)
            glow *= windows
            steps(stone,range(16,24),(value-1.85)*.66)
            steps(stone & (glow>.125),[1,2,3,4,5,6,7,8,9,10,11],value*.52+glow*2.8-1.1)
            warm = finish.lamp_light((x,y,z),(nx,ny,nz),ao) * lamps
            steps(stone & (warm>.12),[17,18,19,20,21,22,23],value*.54-1.6+warm*2.35)
            steps(stone & (warm>.245),[2,3,4,5,6,7,8,9,10,11,12],value*.37+warm*5.9-1.9)
        else:
            steps(stone,range(16),value)
        steps(mat('base','plinth'),[16,17,18,19,20,21,22],.20*value+mat('base')*1.3-(1 if night else 0))
        # Slate overlaps follow the true pitch. Vary whole shingles, with intermittent
        # lip highlights and narrow verdigris flecks. Ribs follow the authored lead strips.
        roof = self.tiles()
        pitch = finish.roof
        slope = ((y-pitch.height)*pitch.rise + (pitch.run-z)*pitch.run)/np.hypot(pitch.rise,pitch.run)
        t = slope/pitch.lap
        strip = np.floor(t)
        q = (x-pitch.stagger*(strip%2))/pitch.width
        tile = np.floor(q)
        v = pattern(tile+11,strip)
        fleck = pattern(tile,strip+23)
        edge = (t%1<np.minimum(.38,3.8/k)) | role('_sflashing')
        wet = (t%1>.65)&(q%1<.68)&(v>.74)
        rt = 1.46+sun*2.72-ao*1.9 - .5*occ + .45*mat('rooflit')
        rt += .80*(v>.72)-.62*(v<.21) + (1.03 if k>8 else .4)*wet
        rt += np.clip((slope-2.8)*.25,-.62,.66)
        rt -= 1.17*edge + .94*((q%1<1.1/k)&(fleck<.54))
        rt += .77*((t%1>.79)&(fleck<.42)&(q%1>.13))
        rt -= .42*(t<1.2)
        rt += 1.62*role('_slead','_seave')
        tile_ramp = (16,32,33,34,35,36,37,38,39,46)
        steps(mat('ridge','roof','roofdark','rooflit','patina'),tile_ramp,
              2.0+3.85*sun+1.22*facing+1.58*mat('patina','ridge')-2*ao-(1.5 if night else 0))
        steps(roof,tile_ramp,rt+1.45-(1.77 if night else 0))
        steps(mat('gold','bright','bronze'),[0,1,48,56,57,58,59,60,61,62,63],
              4.8+4.2*sun+facing+1.7*mat('bright')-2.0*mat('bronze')-2.2*ao-(2.3 if night else 0))
        steps(mat('iron','lead'),[16,17,18,24,25,26],1.25+sun*1.75+facing-.67*ao-(1 if night else 0))
        boards = np.floor((finish.door_origin-self.world[:,:,finish.door_axis])/finish.board_width)
        grain = pattern(boards,np.floor(y/.47))
        steps(mat('wood','oak'),[0,48,49,50,51,52],2.48+sun*2+mat('wood')-2*ao+.69*(grain>.78)+(warm*3.2-1.47 if night else 0))
        put(role('_divide','_strap'),0)
        put(role('_pull'),58 if night else 59)
        put(role('_bolt'),61 if night else 62)
        put(role('_dial2'),16)
        put(role('_hour'),57 if night else 59)
        put(role('_hand','_knob','_vane','_pin'),61 if night else 62)
        steps(role('_coping') & mat('bright'),[2,3,57,58,59,60,61,62],3.6+2.9*sun-ao-(3 if night else 0))
        # Reserve facets for saturated panes. Keep the lead distinct from the glass.
        for tag,day,dusk in [('deepglass',54,31),('inkglass',31,30),('aqua',44,45),('ice',46,47),('wine',40,41),
                              ('coral',42,53),('lilac',28,29),('amber',61,63),('lamp',62,63)]:
            put(mat(tag),dusk if night else day)
        put(mat('aqua') & role('_glint') & ((y*1.72)%1>.63),46 if night else 45)
        put(role('_boss'),63)
        steps(role(finish.lancets) & role('_rib','_mullion') & mat('ivory','lime'),range(16),value*.71-(1.4 if night else 0))
        put(role('_lamp') & mat('lamp') & (ny<0),60)
        put(mat('lamp') & (nx>.8),63)
        for name, swatches in finish.pigments:
            lit = 2.3 + .53*ny + .35*facing + 2.85*sun - 1.75*ao - .44*occ
            if night:
                lit += np.minimum(warm*2.6+glow*1.8,2.0) - 1.32
            steps(mat(name),swatches,lit)
        # Intersect the aperture before simplifying subpixel tracery. The stone
        # frame and objects between the camera and the window remain untouched.
        flower = finish.flower
        zz,yy = flower.local(self.centers,VIEW)
        radius = np.hypot(zz,yy)
        rose = role(flower.group) & (radius<1.57) & ~role('_moulding')
        angle = np.arctan2(yy,zz)*(flower.petals/2)/np.pi
        axis = np.rint(angle)
        delta = (angle-axis)*(2*np.pi/flower.petals)
        along = radius*np.cos(delta)
        across = np.abs(radius*np.sin(delta))
        width = np.interp(along,[0,.31,.65,1.06,1.24,1.49,1.6],[0,0,.204,.337,.30,0,0])
        inset = width-across*(flower.petals/8)
        leaf = rose & (inset>0)
        warm = (axis%2==0)
        put(rose,54 if night else 17)
        put(leaf, np.where(warm,41 if night else 40,45 if night else 43))
        put(leaf & (inset>.086),np.where(warm,53 if night else 42,46 if night else 45))
        put(leaf & (inset>.18) & (np.abs(along-1.)<.29),np.where(warm,63 if night else 61,47 if night else 46))
        put(rose & (np.abs(radius-1.30)<.11) & (np.abs(delta)>.323*8/flower.petals),46 if night else 44)
        if flower.hub == 'crescent':
            put(rose & (radius<.62),59 if night else 60)
            put(rose & (radius<.55),54)
            moon = (radius<.46) & (np.hypot(zz+.19,yy-.085)>.385)
            put(rose & moon,63 if night else 62)
        elif flower.hub == 'sun':
            put(rose & (radius<.405),59 if night else 60)
            put(rose & (radius<.312),54)
            put(rose & (radius<.14+.09*np.cos(4*np.arctan2(yy,zz))),63)
        else:
            raise ValueError(flower.hub)
        put(rose & (radius>1.492),58 if night else 59)
        put(role('_petal') & ~rose,4 if night else 6)
        return silhouette(result,self.edge)
