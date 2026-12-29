"""Visible-pixel facts and named selections for versioned material and aperture mappings."""
import re

import numpy as np

import circuits
from looks import LIGHT, PERIODS, period_style, validate_style
from night_paint import DOMAIN, PRESETS, NightPaint, bind_receiver
from selection_query import CONTRACT, Diagnostic, bind, evaluate, require, typed


LOOK = 'pixel-b/v2'
EDITS = 'pixel-b/edits-v2'
TICKET = 'pixel-b/selection-v2'
REVIEW = 'pixel-b/review-v2'
MAIN_SLOPE = {'id': 'main-slope', 'label': '主屋坡面', 'rule': CONTRACT['rules']['roof']}


def bind_selections(items):
    require(type(items) is list and 1 <= len(items) <= 16, 'selections', '1 to 16 named selections')
    rules = {}
    for i, item in enumerate(items):
        path = f'selections[{i}]'
        require(type(item) is dict and item.keys() == {'id', 'label', 'rule', 'style'},
                path, 'exactly id, label, rule, style')
        key, label = item['id'], item['label']
        require(type(key) is str and re.fullmatch('[a-z][a-z0-9_-]{0,39}', key), path+'.id', 'selection ID')
        require(key not in rules, path+'.id', 'unique selection ID', 'AMBIGUOUS')
        require(type(label) is str and 1 <= len(label) <= 40 and label.strip(), path+'.label', '1 to 40 characters')
        if isinstance(item['rule'], dict) and item['rule'].get('domain') == circuits.DOMAIN:
            rules[key] = circuits.bind_circuit(item, path)
            continue
        validate_style(item['style'], path+'.style', selection=True)
        if isinstance(item['rule'], dict) and item['rule'].get('domain') == DOMAIN:
            rules[key] = bind_receiver(item, path)
            continue
        require(all(key != preset['id'] for preset in PRESETS.values()), path+'.rule',
                'exact night receiver rule for this preset ID', 'UNSUPPORTED')
        rule = bind(item['rule'])
        require((rule.domain, rule.kind) == (Pixels.domain, Pixels.kind), path+'.rule', 'pixel-b/v1 pixel', 'UNSUPPORTED')
        rules[key] = rule
    return rules


def _adjusted(params):
    return (('tint' in params and params.get('amount', 1) != 0) or
            any(params.get(k, 1) != 1 for k in ('brightness', 'contrast', 'saturation')))


def check_palette(look, rules):
    """A mapped period uses the look's palette everywhere. Never recolor other regions to fit it."""
    for period in PERIODS:
        locked = False
        conflict = None
        for item in look['selections']:
            if period == 'day' and isinstance(rules[item['id']], (str, circuits.CircuitRule)):
                continue  # Night receivers have an empty daytime mask.
            params = period_style(item['style'], period)
            if 'ramp' in params:
                locked = True
            elif params and _adjusted(params):
                conflict = item['id']
        if locked:
            require(not conflict, f'{period}/{conflict}', '原色板映射与自由调色不能用于同一时段', 'PALETTE')
            for part, style in look.get('parts', {}).items():
                require(not _adjusted(period_style(style, period)), f'{period}/parts.{part}',
                        '原色板映射与部件调色不能用于同一时段', 'PALETTE')


def used_slots(indices, mask):
    return np.flatnonzero(np.bincount(indices[mask])).tolist()


class Pixels:
    domain, kind = 'pixel-b/v1', 'pixel'

    def __init__(self, grid, name, openings=None):
        self.name, self.grid = name, grid
        self.openings = openings
        self._paint = {}
        self._plates = {}
        self._frames = {}
        self._empty = None
        self.scope = ~grid.edge[0]
        self._masks = {}

    def direction(self):
        pitch = self.grid.finish.roof
        require(pitch is not None, 'finish.roof', 'pitch', 'MISSING')
        for key in ('run', 'rise'):
            length = getattr(pitch, key, None)
            require(length is not None, 'finish.roof.' + key, 'length in metres', 'MISSING')
            require(typed(length, 'number') and length > 0, 'finish.roof.' + key, 'positive metres')
        require(CONTRACT['mapping']['pitchAxis'] == '+Z', 'mapping.pitchAxis', '+Z', 'UNSUPPORTED')
        return np.array([0, pitch.run, pitch.rise]) / np.hypot(pitch.run, pitch.rise)

    def roles(self):
        prefixes = tuple(CONTRACT['mapping']['mainCover'])
        return np.array([name.startswith(prefixes) for name in self.grid.names])

    def compare(self, field, op, value):
        grid = self.grid
        if field == 'alignment':
            dot = grid.normal @ self.direction()
            return (dot > value if op == 'gt' else dot == value), ~np.isfinite(dot)
        if field == 'material':
            return grid.index == grid.labels.get(value, -1), None
        if field == 'role':
            if value not in ('mainCover', 'other'):
                return np.zeros(self.scope.shape, bool), None
            return self.roles()[grid.node] == (value == 'mainCover'), None
        if field == 'fill':
            return grid.edge[1] == value, None
        raise Diagnostic('UNSUPPORTED', field, 'pixel fact')

    def masks(self, rules):
        return self.resolve(rules, 'night', LIGHT)[1]

    def frame(self, light):
        signature = tuple(light[k] for k in LIGHT)
        if signature not in self._frames:
            self._frames[signature] = circuits.CircuitFrame(self.grid, self.openings, light)
        return self._frames[signature]

    def render(self, rules, period, light):
        """Produce indexed inks and masks, reusing the same plates across candidate looks."""
        signature = (period, *(light[k] for k in LIGHT))
        if signature not in self._plates:
            if self.openings and self.openings.circuits:
                if period == 'night':
                    plate = self.frame(light).open
                else:
                    plate = circuits.finish_tiles(self.grid, self.grid.indices(False, **light))
            else:
                plate = self.grid.indices(period == 'night', **light)
            self._plates[signature] = plate
        indices = self._plates[signature]
        return self.resolve(rules, period, light, indices) if rules else (indices, {})

    def _switch(self, rules, period, light, indices):
        require(self.openings and self.openings.circuits, 'circuits', 'declared circuits', 'MISSING')
        require(all(isinstance(rule, circuits.CircuitRule) for rule in rules.values()),
                'circuits', 'only circuit presets with this finish', 'UNSUPPORTED')
        if self._empty is None:
            self._empty = np.zeros_like(self.scope)
        if period == 'day':
            return indices, dict.fromkeys(rules, self._empty)
        frame = self.frame(light)
        off = {rule.key for rule in rules.values() if rule.power is False}
        # Resolve all power switches first. Glass color is downstream of supply,
        # independent of selection order, and dormant until its bay is relit.
        masks = {}
        for name, rule in rules.items():
            if rule.power is not None:
                masks[name] = frame.power[rule.key]
            else:
                masks[name] = self._empty if rule.key in off else frame.glass[rule.key]
        return frame.switched(off) if indices is not None else None, masks

    def resolve(self, rules, period, light, indices=None):
        """Resolve masks and local inks together, without mutating the shared base indices."""
        if (self.openings and self.openings.circuits) or any(isinstance(rule, circuits.CircuitRule) for rule in rules.values()):
            return self._switch(rules, period, light, indices)
        masks = {}
        occupied = np.zeros_like(self.scope) if len(rules) > 1 else None
        paint = None
        for key, rule in rules.items():
            if isinstance(rule, str):
                require(self.openings is not None, 'night', 'annotated apertures', 'MISSING')
                require(rule != 'trim' or self.openings.frontal, key, 'declared receiver', 'UNSUPPORTED')
                if period == 'day':
                    if self._empty is None:
                        self._empty = np.zeros_like(self.scope)
                    masks[key] = self._empty
                    continue
                if paint is None:
                    signature = light['lamps'], light['shadow'], light['sun']
                    if signature not in self._paint:
                        self._paint[signature] = NightPaint(self.grid, self.openings, light)
                    paint = self._paint[signature]
                    if indices is not None:
                        indices = indices.copy()
                mask = paint.masks[rule]
                if indices is not None:
                    indices[mask] = paint.inks[mask]
            else:
                if rule not in self._masks:
                    self._masks[rule] = evaluate(rule, self).complete(self)
                mask = self._masks[rule]
            require(mask.any(), f'{self.name}/{key}', 'visible pixels', 'EMPTY')
            if occupied is not None:
                require(not (occupied & mask).any(), f'{self.name}/{key}', 'non-overlapping selections', 'AMBIGUOUS')
                occupied |= mask
            masks[key] = mask
        return indices, masks
