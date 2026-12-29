"""Reusable CPU projections. Only numeric arrays and JSON cross the authoring boundary."""
import json
import shutil

import numpy as np

from selection_query import load, require
from selection_ticket import signature
from .export import SKIES
from .facade import Facade
from .reflections import Building


GEOMETRY = ('mesh','depth','visible','floor','cover','rise')


def store(path,house):
    arrays = {k:getattr(house,k) for k in GEOMETRY}
    arrays['roofs'] = np.asarray(house.roofs)
    if house.fan:
        source,blockers,run,width = house.fan
        arrays.update(source=source,blockers=np.asarray(blockers),fan=[run,width])
    meta = {}
    for i,(name,target) in enumerate(house.targets.items()):
        meta[name] = {k:v for k,v in target.items() if k!='mask'}
        arrays[f'm{i}'] = target['mask']
    arrays['targets'] = json.dumps(meta)
    for sky in SKIES:
        pane,lamp,entry = house.signals[sky]
        arrays[sky] = house.plates[sky]
        arrays['ambient-'+sky] = house.ambient[sky]
        arrays['pane-'+sky] = pane
        arrays['lamp-'+sky] = lamp
        arrays['entry-'+sky] = entry
    np.savez_compressed(path,**arrays)


def restore(path):
    house = Building()
    with np.load(path,allow_pickle=False) as arrays:
        for k in GEOMETRY:
            setattr(house,k,arrays[k])
        house.roofs = list(arrays['roofs'])
        house.fan = (arrays['source'],arrays['blockers'],*arrays['fan']) if 'fan' in arrays else None
        house.targets = json.loads(str(arrays['targets']))
        for i,target in enumerate(house.targets.values()):
            target['mask'] = arrays[f'm{i}']
        house.plates = {s:arrays[s] for s in SKIES}
        house.ambient = {s:arrays['ambient-'+s] for s in SKIES}
        house.signals = {s:(arrays['pane-'+s],arrays['lamp-'+s],bool(arrays['entry-'+s])) for s in SKIES}
    return house


def filename(asset,obj,ppm):
    style = signature([asset,ppm,obj.get('look'),obj.get('adjustments',[])])
    return f'facade-{style}.npz'


def files(data):
    if data['terrain']['kind']!='canal':
        return []
    return sorted({filename(asset,obj,data['ppm']) for obj in data['objects']
                   if (asset:=data['assets'][obj['asset']])['kind']=='building'})


class Projections:
    def __init__(self,out=None,previous=None,base=None):
        self.out,self.previous,self.base = out,previous,base
        self.models = base.models if base else {}
        self.painted = {}
        self.reused = []

    def paint(self,root,asset,obj,ppm):
        name = filename(asset,obj,ppm)
        if name in self.painted:
            return self.painted[name]
        if self.previous and (self.previous/name).is_file():
            house = self.base.painted[name] if self.base is not None else restore(self.previous/name)
            shutil.copyfile(self.previous/name,self.out/name)
            self.reused.append(name)
        else:
            model = root/asset['model'],root/asset['recipe'],ppm
            if model not in self.models:
                self.models[model] = Facade(*model)
            look = load(root/obj['look']) if 'look' in obj else None
            require('look' not in obj or type(look) is dict,obj['id']+'.look','a Pixel B look')
            house = self.models[model].paint(look,obj.get('adjustments',[]))
            if self.out:
                store(self.out/name,house)
        self.painted[name] = house
        return house
