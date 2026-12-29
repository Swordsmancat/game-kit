"""Project one model once, then paint independent instance and weather variants."""
from copy import copy

import numpy as np

import raster
from circuits import CircuitRule, PRESETS
from looks import DEFAULT, validate_style
from paint import Grid
from pixel_selection import Pixels, bind_selections, used_slots
from render import load_inputs
from revisions import bind_look, fingerprint, shop_source
from selection_query import load, require
from .reflections import Building, mix


LIT = ('rain', 'after', 'night')
SKIES = ('sun', *LIT)
GLASS = ('amber','aqua','ice','wine','coral','lilac','deepglass','inkglass')


class Facade:
    def __init__(self, model, recipe, ppm):
        self.source = fingerprint(model, recipe)
        surface, finish, self.parts = load_inputs(model, recipe, self.source)
        g = self.grid = Grid(surface, ppm, finish)
        self.owners = self.parts.map(g)
        self.pixels = Pixels(g, f'{model.stem}-{ppm}', self.parts.openings)
        self.circuits = bool(self.parts.openings and self.parts.openings.circuits)
        self.shop = self.source == shop_source()
        self.defaults = bind_selections(load(raster.HOME/'shop-night.json')['variants'][0]['selections']) if self.shop else {}
        base = self.base = Building()
        base.mesh = raster.read_scene(model)[0]
        base.depth = g.depth
        base.visible = self.pixels.scope
        self.solid = base.visible & ~g.edge[1]
        if self.shop:
            base.fan = ([5.85,1.74,0.], [], 5.79, 1.056)
            floor = g.role('Paving_','East_Portal_step','East_Portal_edge')
            canopy = ('Canopy_',)
        elif self.circuits:
            floor = g.role('Stone_','Portico_step','Portico_edge')
            canopy = ('Porch_','Arcade_')
        else:
            base.fan = None
            floor = g.role('Paving_','Stone_','Foundation_','_step','_edge')
            canopy = ('Canopy_','Porch_','Arcade_')
        x,y,z = g.world.transpose(2,0,1)
        base.floor = floor & self.solid & (g.normal[:,:,1]>.72) & (y<.87)
        base.cover = np.zeros(x.shape,bool)
        base.roofs = []
        for name, (lo,hi) in getattr(surface,'bounds',{}).items():
            if name.startswith(canopy) and lo[1]>3.05:
                base.roofs.append((lo,hi))
                base.cover |= (x>=lo[0]) & (x<=hi[0]) & (z>=lo[2]) & (z<=hi[2])
        base.cover &= base.floor
        base.rise = raster.VIEW[1,1]*y
        self.stone = g.material('lime','ivory','honey','ash','roof','rooflit','ridge','patina','plinth','base')
        self.cloud = .097+.103*np.maximum(0,g.normal[:,:,1][self.stone])
        self.part_masks = {name: self.owners == i for i,name in enumerate(self.parts.ids)}
        if not self.circuits:
            self.lamp = g.material('lamp')
            self.pane = g.material(*GLASS)
            if self.shop:
                self.pane &= g.role('Lancet_')
                self.pane |= g.role('Lunette_') & ~g.role('_moulding')
            self.dark = {}

    def _unlit(self, light):
        key = light['sun'], light['shadow']
        if key not in self.dark:
            indices = self.grid.indices(True, sun=key[0], shadow=key[1], lamps=0, windows=0)
            if self.shop:
                indices[self.lamp] = 20
                indices[self.pane] = np.where(indices[self.pane] > 55, 35, 33)
            self.dark[key] = indices
        return self.dark[key]

    def _targets(self, frame, rules):
        targets = {key: dict(label=self.parts.labels[key], kind='ramp', skies=list(SKIES), mask=mask, slots={})
                   for key,mask in self.part_masks.items() if mask.any()}
        if frame:
            for kind, masks in [('power',frame.power), ('glass',frame.glass)]:
                for key,mask in masks.items():
                    name = kind+'-'+key
                    if not mask.any():
                        continue
                    if kind == 'power':
                        rule = rules.get(name)
                        info = dict(kind='power', power=dict.fromkeys(LIT, rule.power if rule else True))
                    else:
                        info = dict(kind='ramp', slots={})
                    targets[name] = dict(label=PRESETS[name]['label'], skies=list(LIT), mask=mask, **info)
        for target in targets.values():
            target['mask'].setflags(write=False)
        return targets

    @staticmethod
    def _adjust(targets, adjustments):
        ramps = {sky: {} for sky in SKIES}
        seen = set()
        for i,item in enumerate(adjustments):
            path = f'adjustments[{i}]'
            require(type(item) is dict and type(item.get('target')) is str and item['target'] in targets,
                    path+'.target', 'visible facade target', 'MISSING')
            name = item['target']
            target = targets[name]
            kind = target['kind']
            require(item.keys() == {'target','sky',kind}, path, f'target, sky and {kind}')
            sky = item['sky']
            require(sky in target['skies'], path+'.sky', f'{name}: {target["skies"]}')
            require((name,sky) not in seen, path, 'one adjustment per target and sky', 'AMBIGUOUS')
            seen.add((name,sky))
            if kind == 'power':
                require(type(item[kind]) is bool, path+'.power', 'boolean')
                target['power'][sky] = item[kind]
            else:
                validate_style({'ramp': item[kind]}, path, selection=True)
                ramps[sky][name] = item[kind]
        return ramps

    def paint(self, look, adjustments):
        if look is None:
            look, rules = DEFAULT, self.defaults
        else:
            rules = bind_look(look, self.parts.ids, self.source)
        light = look['lighting']
        house = copy(self.base)
        frame = self.pixels.frame(light) if self.circuits else None
        if frame:
            house.fan = (frame.source,frame.obstacles,frame.run,frame.width)
            lamp, pane, dark = frame.cores, frame.glazing, frame.closed
        else:
            lamp, pane, dark = self.lamp & self.solid, self.pane & self.solid, self._unlit(light)
        lamp.setflags(write=False)
        pane.setflags(write=False)
        luminous = lamp | pane
        targets = house.targets = self._targets(frame, rules)
        ramps = self._adjust(targets, adjustments)
        palette = np.frombuffer(bytes.fromhex(''.join(c[1:] for c in look['palette'])), 'u1').reshape(-1,3)

        def render(period, selected):
            inks,masks = self.pixels.render(selected, period, light)
            rgb = self.parts.rgba(inks, self.owners, look, period, masks)[:,:,:3]
            return inks,rgb

        day,sun = render('day', rules)
        # Unpowered comparison must exclude receiver and glass selections.
        base = {k:v for k,v in look.items() if k != 'selections'}
        house.plates = {'unlit': self.parts.rgba(dark, self.owners, base, 'night')[:,:,:3]}
        house.signals = {'sun': (pane,lamp,True)}
        day_slots = {}
        for name,target in targets.items():
            if 'sun' in target['skies']:
                mask = target['mask']
                target['slots']['sun'] = used_slots(day,mask)
                day_slots[name] = used_slots(day,mask & ~luminous)
        house.plates['sun'] = _adjusted(sun,day,targets,ramps['sun'],palette)
        house.ambient = {'sun': house.plates['sun']}

        nights = {}
        for sky in LIT:
            off = frozenset(name[6:] for name,t in targets.items() if t['kind']=='power' and not t['power'][sky])
            if off not in nights:
                # Replace imported switches before resolving masks, so a dormant glass look revives intact.
                selected = rules
                if frame:
                    selected = {**rules, **{'power-'+key: CircuitRule(key,key not in off) for key in frame.power}}
                night,lit = render('night', selected)
                live = pane
                for key in off - {'entry'}:
                    live = live & ~frame.power[key]
                signals = live, np.zeros_like(lamp) if 'entry' in off else lamp, 'entry' not in off
                slots = {}
                for name,t in targets.items():
                    if t['kind'] == 'ramp':
                        source = night if name in day_slots else frame.open
                        slots[name] = used_slots(source,t['mask'])
                nights[off] = night,lit,signals,slots
            night,lit,house.signals[sky],slots = nights[off]
            for name,inks in slots.items():
                targets[name]['slots'][sky] = (sorted(set(inks).union(day_slots[name]))
                                               if sky != 'night' and name in day_slots else inks)
            b = _adjusted(lit,night,targets,ramps[sky],palette,off)
            if sky == 'night':
                house.plates[sky] = b
                house.ambient[sky] = _adjusted(house.plates['unlit'],dark,targets,ramps[sky],palette,parts_only=True)
                continue
            a = _adjusted(sun,day,targets,ramps[sky],palette,parts_only=True)
            house.ambient[sky] = a
            rgb = mix(b,a,.65 if sky == 'rain' else .82)
            if sky == 'rain':
                rgb[self.stone] = mix(rgb[self.stone],[154,189,198],self.cloud)
            rgb[luminous] = b[luminous]
            house.plates[sky] = rgb
        return house


def _adjusted(rgb, inks, targets, ramps, palette, off=(), *, parts_only=False):
    """Map original inks once. A narrower glass selection takes precedence over its part."""
    if not ramps:
        return rgb
    result = rgb
    for name,target in targets.items():
        if name not in ramps:
            continue
        if 'sun' not in target['skies'] and (parts_only or name[6:] in off):
            continue
        mask = target['mask']
        table = np.full(len(palette),255,'u1')
        for src,dst in ramps[name].items():
            table[int(src)] = dst
        mapped = table[inks[mask]]
        active = mapped != 255
        if active.any():
            if result is rgb:
                result = rgb.copy()
            y,x = np.nonzero(mask)
            result[y[active],x[active]] = palette[mapped[active]]
    return result
