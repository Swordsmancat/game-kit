"""Original Y-up metre geometry. Output uses the flat, single-material GLB subset read by Pixel B."""
import json
from math import cos, sin, pi
from struct import pack

import numpy as np


class Model:
    def __init__(self):
        self.pieces = {}

    def solid(self, name, material, low, high):
        # Two convex rings. Wind outwards even when the section was drawn in the other plane.
        count = len(low)
        points = np.array([*low, *high], '<f4')
        faces = [(0,i,i+1) for i in range(1,count-1)]
        faces += [(count,count+i+1,count+i) for i in range(1,count-1)]
        for i in range(count):
            j = (i+1) % count
            faces.extend([(i,i+count,j),(j,i+count,j+count)])
        indices = np.asarray(faces, '<u2')
        a,b,c = points[indices[0]]
        if np.cross(b-a,c-a) @ (a-points.mean(axis=0)) < 0:
            indices = indices[:,::-1]
        if name in self.pieces:
            raise ValueError(name)
        self.pieces[name] = material, points, indices

    def box(self, name, material, position, size, taper=1., shear=(0.,0.)):
        x,y,z = position
        w,h,d = np.array(size)/2
        def ring(s, r, dx, dz):
            return [(x+dx+i*w*r,y+s*h,z+dz+j*d*r) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        self.solid(name,material,ring(-1,1,0,0),ring(1,taper,*shear))

    def lathe(self, name, material, origin, axis, radius, end=None, n=12):
        normal = np.asarray(axis)/np.linalg.norm(axis)
        right = np.cross(normal, [0,1,0] if abs(normal[1])<.96 else [1,0,0])
        right /= np.linalg.norm(right)
        up = np.cross(normal,right)
        angle = np.arange(n)[:,None]*(2*pi/n)
        ring = right*np.cos(angle) + up*np.sin(angle)
        self.solid(name,material,origin+ring*radius,np.add(origin,axis)+ring*(radius if end is None else end))

    def glb(self, path, materials):
        used = sorted({material for material,_,_ in self.pieces.values()})
        library = {m['name']:m for m in materials}
        meshes, nodes, views, accessors, binary = [], [], [], [], bytearray()
        def block(data, kind):
            binary.extend(bytes(-len(binary)%4))
            views.append(dict(buffer=0,byteOffset=len(binary),byteLength=data.nbytes))
            binary.extend(data.tobytes())
            a = dict(bufferView=len(views)-1, type=kind, count=len(data), componentType=5123)
            if kind=='VEC3':
                a.update(componentType=5126, min=data.min(0).tolist(), max=data.max(0).tolist())
            accessors.append(a)
            return len(accessors)-1
        for name,(material,points,indices) in self.pieces.items():
            primitive = dict(attributes={'POSITION':block(points,'VEC3')},indices=block(indices.ravel(),'SCALAR'),material=used.index(material))
            nodes.append(dict(mesh=len(meshes),name=name))
            meshes.append(dict(primitives=[primitive]))
        asset = dict(version='2.0',generator='Lantern Street / horology.py',extras={'sculta_yup':True,'sculta_unit':'m'})
        document = dict(asset=asset,scene=0,scenes=[dict(nodes=list(range(len(nodes))))],meshes=meshes,nodes=nodes,
                        materials=[library[m] for m in used],accessors=accessors,bufferViews=views,buffers=[dict(byteLength=len(binary))])
        raw = json.dumps(document,separators=(',',':')).encode()
        raw += b' '*(-len(raw)%4)
        binary.extend(bytes(-len(binary)%4))
        path.write_bytes(pack('<4sIII4s', b'glTF',2,len(raw)+len(binary)+28,len(raw),b'JSON')+raw+pack('<I4s',len(binary),b'BIN\0')+binary)


BAYS = [(-4.25,.91),(-.89,1.06),(2.96,.84)]
FIXTURES = [(5.83,2.67,-1.53),(5.83,2.67,1.53)]
PITCH = dict(group='Slope_',run=5.,rise=2.42,height=5.14,lap=.39,width=.72,stagger=.36)


def finish(pigments):
    return dict(roof=PITCH,flower=dict(group='Dial_face',center=[5.151,2.93,-2.96],scale=.286,petals=8,hub='sun'),
                lights=FIXTURES,lancets='Shopfront_',door_axis=2,door_origin=1.02,board_width=.17,
                pigments=pigments,
                night=dict(kind='pixel-b/apertures-v1',windowFront='+Z',
                           bays={f'Shopfront_{i}_':f'Shopfront_{i}_shelf' for i in range(len(BAYS))},
                           portal='Portico_',landing=['Stone_base4','Stone_pavers'],threshold=[]))


def glazing(model):
    box = model.box
    for i,(x,span) in enumerate(BAYS):
        tag = f'Shopfront_{i}_'
        box(tag+'reveal0','ash',(x,2.95,4.031),(2*span+.44,3.02,.09))
        box(tag+'shelf','ivory',(x,1.35,4.27),(2*span+.69,.16,.69))
        box(tag+'skirt','bronze',(x,1.2,4.23),(2*span+.54,.14,.48))
        box(tag+'mullion','bronze',(x,2.94,4.22),(.1,2.97,.16))
        for j,s in enumerate((-1,1)):
            center = x+s*(span+.06)/2
            box(tag+f'light{j}','aqua',(center,2.94,4.125),(span-.06,2.92,.075))
            box(tag+f'jamb{j}','honey',(x+s*(span+.15),2.92,4.237),(.3,2.99,.48))
            box(tag+f'rib{j}','ivory',(x+s*(span+.046),2.94,4.41),(.096,3.03,.19))
            box(tag+f'foot{j}','old',(x+s*(span+.08),1.02,4.188),(.26,.31,.29))
            for k,y in enumerate([1.81,2.64,3.43,4.22]):
                box(tag+f'crossbar{j}_{k}','bronze',(center,y,4.209),(span,.059,.086))
            # Lozenge-cut glass, a suspended brass bob and the clock on its shelf.
            for k,y in enumerate([1.64,3.83]):
                model.lathe(tag+f'lozenge{j}_{k}','amber',(center,y,4.165),(0,0,.045),.206,n=4)
            if j == i%2:
                box(tag+'chain','gold',(center,2.86,4.26),(.045,1.13,.048))
                model.lathe(tag+'weight','bright',(center,2.17,4.205),(0,0,.11),.158,n=10)
            else:
                box(tag+'case','oak',(center,2,4.253),(.56,.39,.16))
                model.lathe(tag+'crown','wood',(center,2.18,4.18),(0,0,.16),.247)
                model.lathe(tag+'dial','vellum',(center,2.18,4.34),(0,0,.04),.165)
                box(tag+'foot','gold',(center,1.846,4.24),(.64,.064,.24))
    for i,x in enumerate([-5.91,-2.72,1.1,4.66]):
        box(f'Pier_{i}','shade',(x,2.69,4.114),(.32,3.83,.35))
        box(f'Pier_{i}_base','honey',(x,1.13,4.19),(.51,.63,.41))
        box(f'Pier_{i}_cap','ivory',(x,4.41,4.135),(.62,.18,.53))
    # Deep arcade with a narrow cast-iron column in front of the middle light.
    box('Arcade_fascia','wood',(-.55,4.83,5.19),(11.82,.231,.24))
    box('Arcade_lip','gold',(-.55,4.72,5.31),(11.92,.063,.13))
    box('Arcade_lead','patina',(-.55,5.04,4.64),(11.99,.36,1.487))
    for i,x in enumerate([-5.94,-2.66,.917,4.78]):
        tag = f'Arcade_{i}_'
        for y,r,h,material,name in [(.69,.289,.41,'ash','plinth'),(1.1,.219,.14,'gold','foot'),
                                    (1.24,.108,3.09,'iron','stem'),(4.33,.175,.17,'gold','ring'),(4.5,.222,.21,'bronze','cap')]:
            model.lathe(tag+name,material,(x,y,5.18),(0,h,0),r,n=8)
        for j,s in enumerate([-1,1]):
            model.lathe(tag+f'brace{j}','bronze',(x,3.98,5.18),(s*.57,.78,0),.072,n=6)
    for i in range(23):
        box(f'Arcade_tooth{i}','brass',(-6.22+i*.511,4.658,5.21),(.18,.142,.18))


def portal(model):
    box = model.box
    box('Portico_doors','iron',(5.1,2.38,0),(.112,3.18,2.04))
    model.lathe('Dial_moulding','bronze',(5.05,2.93,-2.96),(.082,0,0),.55,n=20)
    model.lathe('Dial_face','iron',(5.132,2.93,-2.96),(.019,0,0),.455,n=20)
    for i in range(12):
        box(f'Portico_plank{i}','wood' if i%3 else 'oak',(5.166,2.275,(i-5.5)*.17),(.097,2.97,.165))
    box('Portico_divide','bronze',(5.242,2.25,0),(.103,2.88,.069))
    box('Portico_arch0','ivory',(5.39,.792,0),(.77,.097,2.27))
    box('Portico_arch1','honey',(5.232,3.948,0),(.37,.31,2.63))
    box('Portico_arch2','ivory',(5.286,4.12,0),(.48,.106,2.92))
    for i,s in enumerate((-1,1)):
        box('Portico_inner'+'LR'[i],'ivory',(5.22,2.28,s*1.14),(.4,3.04,.24))
        box(f'Portico_pull{i}','gold',(5.249,2.07,s*.18),(.12,.318,.074))
        for j,y in enumerate([1.26,2.96]):
            box(f'Portico_strap{i}_{j}','bronze',(5.24,y,s*.83),(.06,.093,.58))
            box(f'Portico_bolt{i}_{j}','bright',(5.293,y,s*.562),(.07,.083,.091))
    for i in range(2):
        right = 7.36+.61*i
        top = .485-.266*i
        box(f'Portico_step{i}','lime',(right-.365,top/2,0),(.73,top,3.75))
        box(f'Portico_edge{i}','ivory',(right,top-.043,0),(.124,.104,3.79))
    for i,(x,y,z) in enumerate(FIXTURES):
        tag = f'Lamp{i}_'
        box(tag+'arm','iron',(5.46,3.234,z),(.95,.11,.103))
        model.lathe(tag+'chain','gold',(x,2.93,z),(0,.31,0),.046)
        model.lathe(tag+'lamp','lamp',(x,2.348,z),(0,.642,0),.17,.22,8)
        model.lathe(tag+'shade','bronze',(x,2.99,z),(0,.193,0),.316,.085,8)
        model.lathe(tag+'base','gold',(x,2.286,z),(0,.063,0),.159,.249,8)
        for j in (-1,1):
            box(tag+f'cage{j}','lead',(x,2.66,z+.185*j),(.075,.648,.041))
    for i,z in enumerate([-3.69,-2.19,2.24,3.72]):
        tag = f'Porch_{i}_'
        for y,w,h,material,name in [(.81,.603,.46,'ash','foot'),(1.27,.51,.135,'honey','shoe'),
                                    (1.405,.297,2.52,'shade','column'),(3.925,.44,.18,'honey','neck'),(4.105,.6,.24,'old','cap')]:
            box(tag+name,material,(6.49,y+h/2,z),(w,h,w))
        box(tag+'band','bronze',(6.49,1.61,z),(.361,.09,.361))
    # The shop's board stands beside the first riser, casting an angled notch into the fan.
    box('Porch_sign','wood',(6.32,1.449,-1.038),(.144,1.297,.646))
    box('Porch_signface','iron',(6.406,1.504,-1.038),(.038,.942,.502))
    model.lathe('Porch_dial','gold',(6.429,1.703,-1.038),(.037,0,0),.18,n=12)
    model.lathe('Porch_eye','iron',(6.467,1.703,-1.038),(.031,0,0),.106,n=12)
    for j in range(2):
        box(f'Porch_note{j}','vellum',(6.432,1.19+j*.155,-1.038),(.028,.047,.327))
    box('Porch_timber','oak',(6,4.49,0),(2.245,.39,8.3))
    box('Porch_roof','patina',(5.92,4.92,0),(2.76,.47,8.81),.83,(-.23,0))
    box('Porch_fascia','gold',(7.04,4.6,0),(.12,.087,8.42))
    for i in range(17):
        box(f'Porch_corbel{i}','wood',(6.82,4.178,(i-8)*.479),(.44,.28,.13))


def turret(model):
    box = model.box
    x,z = 2.88,1.87
    box('Tower_Wall','honey',(x,7.41,z),(4.55,4.6,4.47))
    for i,(y,h,w,mat) in enumerate([(5.41,.21,4.91,'ash'),(5.63,.16,4.68,'ivory'),(6.09,.244,4.728,'wood'),
                                     (6.3,.09,4.86,'gold'),(9.643,.18,4.82,'ivory'),(9.823,.211,5.17,'oak')]):
        box(f'Tower_course{i}',mat,(x,y,z),(w,h,w))
    for i,dx in enumerate((-2.14,2.14)):
        for j,dz in enumerate((-2.12,2.12)):
            for k in range(9):
                box(f'Tower_block{i}_{j}_{k}','ivory' if k%2 else 'lime',(x+dx,6.503+k*.37,z+dz),(.486,.334,.494))
    # Clock faces with raised minute divisions and physical hands at 10:10.
    for i,(cx,cz) in enumerate([(x,4.107),(5.157,z)]):
        outward = np.array((i,0,1-i))
        lateral = np.array((1-i,0,-i))
        center = np.array((cx,7.94,cz))
        tag = f'Clock{i}_'
        for j,(r,d,m) in enumerate([(1.543,.15,'old'),(1.438,.08,'gold'),(1.344,.04,'iron'),(1.149,.04,'lime')]):
            model.lathe(tag+str(j),m,center,outward*d,r,n=48)
            center = center+outward*d
        for j in range(12):
            a = pi*j/6
            along = lateral*sin(a)+[0,cos(a),0]
            model.lathe(tag+f'mark{j}','oak',center+along*.868,along*(.244 if j%3==0 else .151),.072,n=6)
        for j,(a,length) in enumerate([(-pi/3,.622),(pi/3,.89)]):
            model.lathe(tag+f'needle{j}','iron',center+outward*.057,(lateral*sin(a)+[0,cos(a),0])*length,.088,.058,8)
        model.lathe(tag+'hub','gold',center,outward*.19,.159,n=10)
    for i in range(7):
        t=i/7
        w=5.41-3.48*t
        box(f'Cupola_tile{i}','ridge' if i%3 else 'patina',(x,10.12+.307*i,z),(w,.352,w),(w-.561)/w)
    box('Cupola_ring','gold',(x,12.195,z),(2.31,.2,2.31))
    box('Cupola_bell','iron',(x,12.68,z),(1.63,.82,1.63))
    for dx in (-.733,.733):
        for dz in (-.733,.733):
            box(f'Cupola_post{dx}_{dz}','bright',(x+dx,12.68,z+dz),(.128,.83,.128))
    box('Cupola_cap','patina',(x,13.454,z),(2.253,.86,2.253),.24)
    model.lathe('Cupola_rod','gold',(x,13.878,z),(0,.79,0),.072)
    model.lathe('Cupola_ball','bright',(x,14.313,z),(0,.259,0),.19,.107,8)


def shop():
    model = Model()
    box = model.box
    for i,(y,h,w,d,mat) in enumerate([(0,.158,13.86,11.43,'plinth'),(.158,.365,13.74,11.34,'base'),(.523,.139,13.64,11.21,'ash')]):
        box(f'Stone_{i}',mat,(0,y+h/2,0),(w,h,d))
    box('Stone_base4','shade',(0,.707,0),(13.6,.09,11.1))
    box('Stone_pavers','honey',(5.904,.771,0),(1.408,.069,8.67))
    box('Main_Wall','lime',(-.57,2.946,-.19),(11.242,4.46,8.422))
    box('Main_dado','ash',(-.57,1.023,-.19),(11.43,.433,8.61))
    box('Main_lintel','oak',(-.57,4.831,-.19),(11.58,.532,8.74))
    box('Main_band','gold',(-.57,5.129,-.19),(11.78,.079,8.9))
    box('Slope_hip','roof',(-.57,6.35,0),(12.23,2.42,10),.466)
    # Raised, overlapping shingles break the straight horizontal bands towards the western end.
    for i in range(9):
        for j in range(8-i//2):
            x = -6.068+i*.35+j*.724 + .344*(i%2)
            if x < .45:
                y = 5.286+i*.2694
                z = 5-(y-5.14)*2.67/2.42
                box(f'Slope_slate{i}_{j}','rooflit' if (j+3*i)%5==0 else 'roof',(x,y,z+.167),(.688,.268,.069),1,(0,-.298))
    box('Slope_coping','ridge',(-.57,7.598,0),(5.93,.157,4.86))
    box('Slope_flat','iron',(-.57,7.71,0),(5.52,.139,4.52))
    for i in range(7):
        x = -6.427+i*1.025
        model.lathe(f'Slope_rib{i}','bronze',(x,5.145,5.01),(.534*(-.57-x),2.47,-2.658),.042,n=6)
    for i,x in enumerate((-4.02,-2.95)):
        box(f'Chimney_Wall{i}','shade',(x,7.22,-.94),(.759,3.87,.82))
        box(f'Chimney_cap{i}','clay',(x,9.178,-.94),(.998,.243,1.089))
        model.lathe(f'Chimney_pipe{i}','bronze',(x,9.297,-.94),(0,.632+i*.276,0),.271,.343)
        model.lathe(f'Chimney_tip{i}','iron',(x,9.929+i*.276,-.94),(0,.046,0),.261)
    glazing(model)
    portal(model)
    turret(model)
    return model
