"""Apply instance edits without mutating the source, then compare actual visible receivers."""
import numpy as np

from looks import validate_style
from selection_query import load, require
from .export import SKIES, save
from .source import Project, bounds, key, pixels, point, target_mask
from .water import GLASS_SKIES

EDITS = 'pixel-b/environment-edits-v1'


def part_id(value):
    # Pixel B names ungrouped surfaces material:<name>.
    return isinstance(value,str) and bool(value) and '/' not in value


def revise(base, edits):
    require(type(edits) is dict and edits.keys()=={'kind','base','changes','protect'} and edits['kind']==EDITS,
            'edits',EDITS)
    require(edits['base']==base.revision,'base','the current --inspect revision','STALE')
    source = base.data
    objects = {o['id']:o for o in source['objects']}
    protect = edits['protect']
    require(type(protect) is list and all(isinstance(s,str) and s.partition('/')[0] in objects and
            ('/' not in s or part_id(s.partition('/')[2])) for s in protect) and len(set(protect))==len(protect),
            'protect','distinct objects or instance/target names')
    require(type(edits['changes']) is list and edits['changes'],'changes','nonempty changes','EMPTY')
    changes,seen = [],set()
    for change in edits['changes']:
        require(type(change) is dict and key(change.get('id')) and change['id'] in objects,'changes','object id')
        name = change['id']
        item = objects[name]
        require(not item.get('locked') and name not in protect,name,'an unprotected instance','PROTECTED')
        if 'at' in change:
            require(change.keys()=={'id','at'} and point(change['at']),name,'plan coordinates')
            require(name not in seen,name,'one move per object','SCOPE')
            require(not any(p.startswith(name+'/') for p in protect),name,'no protected parts on a moving object','PROTECTED')
            require(item['at']!=change['at'],name,'a different position','EMPTY')
            changes.append(dict(id=name,before=item['at'],after=change['at']))
            objects[name] = dict(item,at=change['at'])
            seen.add(name)
            continue
        kind = 'power' if 'power' in change else 'ramp'
        require(change.keys()=={'id','target','sky',kind} and part_id(change['target']) and change['sky'] in SKIES and
                source['assets'][item['asset']]['kind']=='building',name,'a building target, sky and power or ramp')
        target,sky = change['target'],change['sky']
        path = name+'/'+target
        require(path not in protect,path,'an unprotected target','PROTECTED')
        require((path,sky) not in seen,path,'one adjustment per weather','SCOPE')
        seen.add((path,sky))
        if kind=='power':
            require(type(change[kind]) is bool and sky!='sun',path,'boolean power in rain, after or night')
        else:
            validate_style({'ramp':change[kind]},path,selection=True)
        prior = {(c['target'],c['sky']):c for c in item.get('adjustments',[])}
        old = prior.get((target,sky),{})
        value = change[kind] if kind=='power' else {**old.get('ramp',{}),**change[kind]}
        require(value!=old.get(kind),path,'a different setting','EMPTY')
        prior[target,sky] = dict(target=target,sky=sky,**{kind:value})
        objects[name] = dict(item,adjustments=list(prior.values()))
        changes.append(change)
    return Project(dict(source,objects=list(objects.values())),base.root),changes


def _difference(before,after,sky,lamps):
    a,b = (pixels(folder/f'{sky}.png') for folder in (before,after))
    changed = np.any(a!=b,axis=2)
    if sky!='sun':
        for off in range(1,1<<lamps):
            da,db = (pixels(folder/f'{sky}-{off}.png') for folder in (before,after))
            active = (da[:,:,3]!=0) | (db[:,:,3]!=0)
            changed[active] |= np.any(np.where(da[active,3:]!=0,da[active,:3],a[active]) !=
                                      np.where(db[active,3:]!=0,db[active,:3],b[active]),axis=1)
    return changed


def _overlay(folder,name,mask,color):
    rgba = np.zeros((*mask.shape,4),'u1')
    rgba[mask] = [*color,160]
    save(folder,name,rgba)


def compare(before,after,was,now,edits,info,skies):
    old = load(before/'editor.json')
    ids = [o['id'] for o in info['objects']]
    original,scene = load(before/'scene.json'),load(after/'scene.json')
    local = all('target' in c for c in edits['changes'])
    first = pixels(before/'targets.png') if old.get('targets') else None
    last = pixels(after/'targets.png') if info.get('targets') else None

    def region(name):
        if '/' in name:
            a = target_mask(old,first,name)
            b = target_mask(info,last,name)
        else:
            idx = ids.index(name)+1
            a,b = was==idx,now==idx
        return a,b

    changed = np.zeros(was.shape,bool)
    direct,reflected = changed.copy(),changed.copy()
    surface = pixels(after/'surface.png')
    receivers = np.any(pixels(before/'surface.png')!=surface,axis=2)
    if local:
        old_glass,glass = (pixels(folder/'pool-glass.png') for folder in (before,after))
        top = scene['pool']['top']
    for sky in skies:
        diff = _difference(before,after,sky,len(scene['lamps']))
        for item in edits['changes']:
            if item.get('sky')!=sky:
                continue
            name = item['id']+'/'+item['target']
            a,b = region(name)
            require((diff & a & b).any(),f'{name} {sky} {bounds(a)}','an effective visible change','EMPTY')
            direct |= diff & (a|b)
        if local:
            # Compare the undisturbed optical signal, not wave coordinates at one arbitrary time.
            mirror = np.any(pixels(before/f'pool-{sky}.png')!=pixels(after/f'pool-{sky}.png'),axis=2)
            if sky!='sun':
                ch = GLASS_SKIES.index(sky)
                mirror |= old_glass[:,:,ch if original['pool'].get('glassBySky') else 0] != glass[:,:,ch if scene['pool'].get('glassBySky') else 0]
            reflected[top:] |= mirror
        changed |= diff
    for item in edits['changes']:
        if 'at' in item:
            a,b = region(item['id'])
            require(a.any() and b.any() and (changed & (a|b)).any(),item['id'],'a visible object and an effective change','EMPTY')
            direct |= changed & (a|b)
    for name in edits['protect']:
        a,b = region(name)
        conflict = (a ^ b) | ((a | b) & (changed | receivers))
        if conflict.any():
            require(False,f'{name} {bounds(conflict)}','unchanged coverage and colour','PROTECTED')
    if local:
        # A reflection below floating leaves belongs to the water, not to the leaves.
        changed |= reflected & np.isin(surface[:,:,1],[1,7])
    related = changed & ~direct
    _overlay(after,'changes',changed,[255,189,51])
    _overlay(after,'direct',direct,[255,189,51])
    _overlay(after,'related',related,[72,225,222])
    return dict(pixels=int(changed.sum()),bounds=bounds(changed),direct=int(direct.sum()),related=int(related.sum()),
                wet=int((related & (surface[:,:,1]==2)).sum()),water=int((related & np.isin(surface[:,:,1],[1,7])).sum()),
                reflection=int(reflected.sum()))
