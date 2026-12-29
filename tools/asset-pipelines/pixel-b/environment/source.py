"""Declarative project inputs. All authoring files move with the project directory."""
from functools import cache
from hashlib import file_digest
from pathlib import Path
import re
from shutil import copyfile

import numpy as np
from PIL import Image

import raster
from selection_query import require, typed
from selection_ticket import signature
from .export import SKIES, save, validate_look, write_json

SOURCE = 'pixel-b/environment-source-v1'
EDITOR = 'pixel-b/environment-editor-v1'


def key(value):
    return isinstance(value, str) and re.fullmatch(r'[\w-]{1,64}', value)


def point(value):
    return type(value) is list and len(value) == 2 and all(typed(x, 'number') and abs(x) < 32768 for x in value)


def digest(path):
    with path.open('rb') as f:
        return file_digest(f, 'sha256').hexdigest()


@cache
def generator():
    # Source tickets also expire when the authoring rules or supplied night inks change.
    home = raster.HOME
    files = [path for folder in (home, home/'environment', home/'clock_street')
             for path in folder.glob('*.py') if not path.name.startswith('test_')]
    files.extend(home.glob('*-night.json'))
    return signature({path.relative_to(home).as_posix(): digest(path) for path in files})


def local(root, name, suffix):
    require(isinstance(name, str) and all(re.fullmatch(r'[\w .-]+', p) and p.strip(' .') and
            not p.endswith((' ', '.')) for p in name.split('/')) and name.lower().endswith(suffix)
            and name.lower() != 'source.json', 'asset', f'a project-relative {suffix} path')
    path = (root / name).resolve()
    require(path.is_relative_to(root) and path.is_file(), name, 'an existing file inside the project')
    return path


def validate(source):
    fields = {'kind','id','title','width','height','ppm','level','camera','terrain','assets','objects','look'}
    require(type(source) is dict and source.get('kind') == SOURCE and fields <= source.keys() <= fields | {'patches'},
            'source', SOURCE)
    require(key(source['id']) and isinstance(source['title'], str) and source['title'].strip(), 'scene', 'id and title')
    w, h, ppm = source['width'], source['height'], source['ppm']
    require(all(type(x) is int and 0 < x <= 8192 for x in (w,h,ppm)) and ppm in (16,24) and
            source['camera'] == 'ortho' and typed(source['level'], 'number') and -64 < source['level'] <= 0,
            'projection', 'native width and height, ortho, 16 or 24 px/m, nonpositive water level in metres')
    terrain, assets, objects = source['terrain'], source['assets'], source['objects']
    require(type(terrain) is dict and terrain.get('kind') in ('canal','court'), 'terrain', 'canal or court')
    require(type(assets) is dict and all(key(k) and type(a) is dict and isinstance(a.get('kind'),str)
            for k,a in assets.items()), 'assets', 'named asset definitions')
    require(type(objects) is list and 0 < len(objects) <= 255, 'objects', '1 to 255 instances')
    ids = set()
    lamps = 0
    for obj in objects:
        required = {'id','asset','label','at'}
        require(type(obj) is dict and required <= obj.keys() <= required | {'locked'} and
                key(obj['id']) and obj['id'] not in ids and key(obj['asset']) and obj['asset'] in assets and
                isinstance(obj['label'],str) and obj['label'].strip() and type(obj.get('locked',False)) is bool and
                point(obj['at']), 'objects', 'unique id, known asset, label and plan coordinates')
        ids.add(obj['id'])
        lamps += assets[obj['asset']]['kind'] == 'lamp'
    require(lamps <= 2, 'lamps', 'up to two switchable lights')
    validate_look(source['look'], lamps)
    patches = source.get('patches', [])
    require(type(patches) is list, 'patches', 'a list of hand-painted layers')
    for patch in patches:
        require(type(patch) is dict and {'image','at'} <= patch.keys() <= {'image','at','on','sky'} and
                point(patch['at']) and ('on' not in patch or patch['on'] in ids) and
                ('sky' not in patch or patch['sky'] in SKIES), 'patches', 'image and plan position, optional object and sky')
    if terrain['kind'] == 'court':
        from . import court
        court.validate(source)
    else:
        from . import layout
        layout.validate(source)


class Project:
    def __init__(self, data, root):
        validate(data)
        self.data, self.root = data, root.resolve()
        self.files = {}
        for asset in [*data['assets'].values(), *data.get('patches', [])]:
            for field, suffix in (('model','.glb'), ('recipe','.json'), ('image','.png')):
                if field in asset:
                    name = asset[field]
                    self.files[name] = local(self.root, name, suffix)
        require(len({s.casefold() for s in self.files}) == len(self.files), 'assets', 'unique portable filenames')
        self.revision = self.fingerprint()

    def fingerprint(self):
        return signature([generator(), self.data, {k:digest(p) for k,p in self.files.items()}])

    def copy(self, dest):
        dest.mkdir(exist_ok=True)
        for name, path in self.files.items():
            target = dest / name
            target.parent.mkdir(parents=True, exist_ok=True)
            copyfile(path, target)
        write_json(dest/'source.json', self.data)

    def inventory(self, owners=None):
        data = self.data
        info = {k:data[k] for k in ('id','title','width','height','ppm','level','camera')}
        objects = []
        for i, item in enumerate(data['objects'], 1):
            obj = dict(item, kind=data['assets'][item['asset']]['kind'])
            if owners is not None:
                visible = owners == i
                obj.update(pixels=int(visible.sum()), bounds=bounds(visible))
            objects.append(obj)
        return dict(info, kind=EDITOR, revision=self.revision, objects=objects)

    def render(self, out, models):
        if self.data['terrain']['kind'] == 'court':
            from .court import build
            scene, owners = build(out, self.data, self.root)
        else:
            from .bridge_scene import build
            scene, owners = build(out, self.data, self.root, models)
        scene.update({k:self.data[k] for k in ('id','title','look')})
        if self.data.get('patches'):
            apply_patches(self, out, owners, scene)
        return scene, owners


def bounds(mask):
    y, x = np.flatnonzero(mask.any(axis=1)), np.flatnonzero(mask.any(axis=0))
    return [int(x[0]), int(y[0]), int(x[-1])+1, int(y[-1])+1] if len(x) else None


def pixels(path):
    with Image.open(path) as image:
        return np.asarray(image)


def apply_patches(project, out, owners, scene):
    """Opaque retouches on fixed receivers only. Live water and moving foliage own their pixels."""
    data = project.data
    objects = {obj['id']:(i,obj['at']) for i,obj in enumerate(data['objects'],1)}
    surface = pixels(out/'surface.png')
    static = ~np.isin(surface[:,:,1], [1,4,6,7])
    if 'plants' in scene:
        atlas = pixels(out/'vegetation.png')
        for _,x,y,_,_,u,v,w,h in scene['plants']['sprites']:
            a,b,c,d = max(0,-x), max(0,-y), min(w,data['width']-x), min(h,data['height']-y)
            if a < c and b < d:
                static[y+b:y+d,x+a:x+c] &= atlas[v+b:v+d,u+a:u+c] == 255
    for patch in data['patches']:
        idx, origin = objects.get(patch.get('on'), (0,[0,0]))
        x,y = np.rint(np.add(origin, patch['at'])*data['ppm']/16).astype(int)
        with Image.open(project.files[patch['image']]) as image:
            w,h = image.size
            require(image.format == 'PNG' and image.mode == 'RGBA' and 0 <= x <= data['width']-w and
                    0 <= y <= data['height']-h, patch['image'], 'an in-frame RGBA PNG')
            rgba = np.asarray(image)
        region = np.s_[y:y+h, x:x+w]
        mask = rgba[:,:,3] == 255
        require(np.all(mask | (rgba[:,:,3] == 0)), patch['image'], 'binary alpha')
        if idx:
            mask &= owners[region] == idx
        require(mask.any() and static[region][mask].all(), patch['image'], 'visible fixed pixels', 'SCOPE')
        for sky in ([patch['sky']] if 'sky' in patch else SKIES):
            plate = pixels(out/f'{sky}.png').copy()
            plate[region][mask] = rgba[mask,:3]
            save(out, sky, plate)
            if sky == 'sun':
                continue
            for off in range(1, 1 << len(scene['lamps'])):
                name = f'{sky}-{off}'
                delta = pixels(out/f'{name}.png').copy()
                delta[region][mask] = 0
                save(out, name, delta)
