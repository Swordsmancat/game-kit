"""Absolute night inks on visible receivers, not an additive pass on an already lit sprite."""
import numpy as np

from paint import pattern
from selection_query import require


DOMAIN = 'pixel-b/night-v1'
LABELS = {'glass': '夜窗玻璃', 'trim': '夜窗横档与宝石', 'returns': '窗侧与窗台落光', 'entry': '门框、门底与近阶落光'}
PRESETS = {name: {'id': 'night-'+name, 'label': label,
                  'rule': {'version': 1, 'domain': DOMAIN, 'kind': 'pixel',
                           'where': {'test': ['receiver', 'eq', name]}}} for name, label in LABELS.items()}


def bind_receiver(item, path):
    rule = item['rule']
    require(type(rule.get('version')) is int and rule['version'] == 1, path+'.rule.version', '1', 'VERSION')
    receiver = item['id'].removeprefix('night-')
    preset = PRESETS.get(receiver)
    require(preset and item['id'] == preset['id'] and rule == preset['rule'], path+'.rule',
            'exact declared night receiver preset from --inspect', 'UNSUPPORTED')
    require(not item['style'].get('day'), path+'.style', 'shared or night-only adjustments')
    return receiver


def _ink(ramp, value):
    return np.take(ramp, np.rint(value).astype(int), mode='clip')


GLASS = [49, 51, 52, 60, 61, 62, 63]
STONE = range(1, 13)


class NightPaint:
    def __init__(self, grid, openings, light):
        self.grid, self.door = grid, openings
        self.visible = ~grid.edge[0] & ~grid.edge[1]
        self.inks = np.full(grid.node.shape, 255, 'u1')
        self.masks = {}
        self.x, self.y, self.z = grid.world.transpose(2, 0, 1)
        self.nx, self.ny, self.nz = grid.normal.transpose(2, 0, 1)
        self.up = self.ny > .6
        self.ao = grid.ao if light['shadow'] == 1 else np.minimum(1, grid.ao * light['shadow'])
        self.light = light
        self.glass = grid.material('inkglass', 'aqua', 'lilac', 'ice', 'amber')
        self.stone = grid.material('ivory', 'honey', 'shade', 'lime')
        if openings.frontal:
            self._front_windows()
        else:
            self._side_windows()
        self._entry()

    def _nodes(self, names):
        return np.array([n in names for n in self.grid.names])[self.grid.node] & self.visible

    def _family(self, group, *tags):
        prefixes = tuple(group + tag for tag in tags)
        return np.array([n.startswith(prefixes) for n in self.grid.names])[self.grid.node] & self.visible

    def _lamp(self, mask):
        return self.grid.finish.lamp_light(self.grid.world[mask].T, self.grid.normal[mask].T,
                                           self.ao[mask]) * self.light['lamps']

    def _put(self, name, mask, ink):
        require(not (self.inks[mask] != 255).any(), name, 'one night receiver per face', 'AMBIGUOUS')
        self.inks[mask] = ink
        if name in self.masks:
            self.masks[name] |= mask
        else:
            self.masks[name] = mask

    def _front_windows(self):
        grid, y, z = self.grid, self.y, self.z
        for bay in self.door.bays:
            glass = self._family(bay.group, 'light', 'quarry', 'lozenge') & self.glass
            trim = ((self._family(bay.group, 'crossbar') & grid.material('gold')) |
                    (self._family(bay.group, 'garnet') & grid.material('coral')))
            require(glass.any() and trim.any(), bay.group, 'visible pane and trim', 'EMPTY')
            self._put('trim', trim, np.where(grid.role('_garnet')[trim], 53, 57))
            # Narrow drawn canes on the pane are distinct from the projecting gold rails.
            yy, zz = y[glass], z[glass]
            bar = (abs((yy - 1.91 + .188) % .376 - .188) < .54/grid.ppm) & (yy > 1.82) & (yy < 3.14)
            foot = yy < 1.57 + .36 * pattern(np.floor(zz/.15), np.zeros_like(zz))
            heat = 5.38 - abs(yy-2.44)*1.68 - 3.7*abs(abs(zz-bay.center)-.32)
            heat += grid.role('_lozenge')[glass]*.9 - foot*2.45
            self._put('glass', glass, np.where(bar, 57, _ink(GLASS, heat)))
            side = self._family(bay.group, 'jamb', 'reveal', 'keystone', 'Panelshelf', 'Panelbrackets', 'Panelunder')
            side &= self.stone | grid.material('ash')
            signal = 1.25 - abs(z[side]-bay.center) - .68*np.maximum(0, y[side]-3)
            self._warm_stone('returns', side, signal)

    def _warm_stone(self, name, area, signal):
        # This facade admits light from the fixture as well as the opening.
        reflect = np.maximum(self._lamp(area)*1.72, np.clip(signal, 0, 1))
        warm = reflect > .22
        area[area] = warm
        grid, pitch = self.grid, self.grid.finish.roof
        x, y, z = grid.world[area].T
        clearance = pitch.height + pitch.rise*(1-abs(z)/pitch.run) - y
        shade = (clearance < 1.17)*2.4 + (clearance < .68)*1.5
        shade += (y > 4.45)*2.26
        value = 8.35 + 4*grid.sun[area]*self.light['sun'] + 1.25*self.nz[area] + 1.55*self.ny[area] - 6.2*self.ao[area]
        value += 1.7*grid.material('ivory')[area] - 1.7*grid.material('shade')[area]
        value -= 2.3*grid.material('ash')[area]
        value += 1.9*(name == 'entry') + .9*(y < 2.15)
        value -= shade + 1.2*(x < 6.09)*(name == 'returns')
        self._put(name, area, _ink(STONE, .54*value + 5.1*reflect[warm] - 1.9))

    def _side_windows(self):
        # A gallery perpendicular to the portal. Each bay owns its sill and
        # returns; no transmission through the corner onto the portal steps.
        grid, y = self.grid, self.y
        diamonds, jewels = grid.role('_quarry'), grid.role('_lozenge')
        for bay in self.door.bays:
            lower = (y >= bay.bottom) & (y < bay.top)
            glass = lower & self.glass & self._family(bay.group, 'light', 'quarry', 'lozenge')
            require(glass.any(), bay.group, 'visible pane', 'EMPTY')
            width = bay.half_span - bay.offset
            delta = self.x - bay.center
            across = abs(delta)
            u = abs(across[glass]-bay.offset)/width
            v = (y[glass]-bay.bottom)/(bay.top-bay.bottom)
            heat = 3.7 - 1.6*u - 1.3*abs(v-.58) + 1.35*diamonds[glass] + 2.6*jewels[glass]
            self._put('glass', glass, _ink(GLASS, heat))
            inward = -np.sign(delta)*self.nx
            edge = across - bay.half_span
            frame = lower & self.stone & self._family(bay.group, 'reveal', 'jamb', 'rib')
            frame &= (inward > .38) & (edge < .48) & (self.z > bay.depth)
            glint = 8.7 + 1.8*inward[frame] - 4.2*self.ao[frame] - 4*np.maximum(0, edge[frame])
            self._put('returns', frame, _ink(STONE, glint))
            sill = self._nodes((bay.sill,)) & self.up & (edge < .19) & (across > .07)
            falloff = abs(across[sill]-bay.offset)/(width+.19)
            self._put('returns', sill, _ink(range(5, 13), 6 - 3*falloff - 3*self.ao[sill]))

    def _entry(self):
        door, grid = self.door, self.grid
        group = door.portal
        span = abs(self.z-door.center)
        rise = self.y-door.bottom
        run = self.x-door.depth
        boards = self._family(group, 'plank') & grid.material('wood', 'oak')
        floor = self.up & (run >= 0)
        threshold = self._family(group, 'arch') & floor & (rise < .1)
        landing = self._nodes(door.landing) & floor
        if door.frontal:
            slab = self._nodes(door.threshold)
            threshold |= slab
            landing &= (self.x > 6) & (span < 3.86)
            jamb = self._family(group, 'arch', 'inner', 'outer') & self.stone & ~threshold
            self._warm_stone('entry', jamb, 1.22 - span[jamb]*.46 - .5*(rise[jamb]-.032))
            leaf = boards & (rise < .302)
            y = self.y[leaf]
            tone = 2.8 + 3.4*grid.sun[leaf]*self.light['sun'] + 1.7*self.nz[leaf] + 1.3*self.ny[leaf]
            tone = tone - 4.9*self.ao[leaf] + np.clip(2.7-y, 0, 1.25)
            tone += 3.1*self._lamp(leaf) - 1.08
            heat = tone + 2.25 - 1.58*grid.material('oak')[leaf] + 3.65
            self._put('entry', leaf, _ink([0, 48, 49, 50, 51, 58, 52, 59, 60, 61, 62], heat))
            # Short cast measured on the visible door and window surfaces.
            require(boards.any(), group, 'visible planks', 'EMPTY')
            depth = np.median(self.x[boards])
            panes = self.masks['glass'] | self.masks['trim']
            offset = np.mean(span[panes])
        else:
            leaf = boards & (rise < .3) & (self.nx > .8)
            foot = 6.5 - 15*rise[leaf] - 1.2*grid.material('oak')[leaf] - 2.2*self.ao[leaf]
            self._put('entry', leaf, _ink([49, 50, 51, 52, 59, 60, 61, 62], foot))
            jamb = self._family(group, 'inner', 'arch') & self.stone & ~self.up & (rise > .01)
            jamb &= span < door.half_span+.35
            bounce = .92 - .44*rise[jamb] - .9*abs(span[jamb]-door.half_span) - .22*run[jamb]
            wins = bounce > np.maximum(.14, self._lamp(jamb))
            jamb[jamb] = wins
            self._put('entry', jamb, _ink(STONE, 3 + 8*bounce[wins] + self.ny[jamb] - 3.5*self.ao[jamb]))

        steps = [floor & self._nodes((group+'step'+n, group+'edge'+n)) for n in ('0', '1')]
        nosing = self._family(group, 'edge')
        for face in (threshold, landing, *steps):
            require(face.any(), group, 'visible walking planes', 'EMPTY')
            if door.frontal:
                dx = self.x[face]-depth
                fan = np.clip((grid.finish.door_origin+.26*dx-span[face])/(.24+.17*dx), 0, 1)
                fan *= np.clip(1.14-.31*dx, 0, 1)
                dz = abs(span[face]-offset)
                wing = np.clip(1.12-dz/(1.02+.39*dx), 0, 1)
                wing *= (.78-.17*dx)*np.where(dz < .09, .48, 1)
                strength = np.maximum(fan, wing)*(1-.45*self.ao[face])
                heat = 1.7 + 7.1*strength + 1.7*self.ny[face]
                heat += 1.25*nosing[face] + 1.6*slab[face]
                ink = _ink([17, 18, 19, 20, 4, 5, 58, 59, 60, 61, 62, 63], heat)
            else:
                distance = run[face]
                fan = np.clip((door.half_span+.26*distance-span[face])/(.2+.18*distance), 0, 1)
                # A tread and its bevel share a depth band. Existing lamps win ties.
                if face is not threshold and face is not landing:
                    distance = distance.mean()
                spill = fan*(1.14-.31*distance)*(1-.45*self.ao[face])
                wins = spill > np.maximum(.12, self._lamp(face))
                face[face] = wins
                heat = 1.25 + 8*spill[wins] + .95*nosing[face] + .9*threshold[face]
                ink = _ink([19, 4, 5, 6, 7, 58, 59, 60, 61, 62, 63], heat)
            self._put('entry', face, ink)
