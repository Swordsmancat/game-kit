"""Part-level looks shared by the offline renderer, the studio and the revision CLI."""
import re

import numpy as np
from PIL import Image

from apertures import measure
from paint import SWATCHES, silhouette
from selection_query import require


LIGHT = dict(sun=1, shadow=1, lamps=1, windows=1)
LIMITS = {'amount': [0, 1], 'brightness': [0, 2], 'saturation': [0, 2], 'contrast': [0, 2]}
DEFAULT = {'kind': 'pixel-b/v1', 'palette': ['#'+s for s in SWATCHES], 'lighting': LIGHT}
PERIODS = ('day', 'night')


def check_fields(data, fields, where):
    if not isinstance(data, dict):
        raise ValueError(f'{where}: expected an object')
    extra = data.keys() - set(fields)
    if extra:
        raise ValueError(f'{where}: unknown fields {sorted(extra)}')


def validate_number(value, low, high, key):
    if type(value) not in (int, float) or not low <= value <= high:
        raise ValueError(f'{key} must be between {low} and {high}')


def lighting(values):
    check_fields(values, LIGHT, 'lighting')
    if values.keys() != LIGHT.keys():
        raise ValueError('Expected sun, shadow, lamps and windows')
    for key, value in values.items():
        validate_number(value, 0, 2, key)
    return values


def check_color(color):
    if not isinstance(color, str) or not re.fullmatch(r'#[0-9a-fA-F]{6}', color):
        raise ValueError(f'Expected #rrggbb, got {color!r}')


def period_style(style, period):
    if 'day' not in style and 'night' not in style:
        return style
    values = {k: v for k, v in style.items() if k not in PERIODS}
    values.update(style.get(period, {}))
    return values


def validate_style(style, name, *, selection=False):
    allowed = LIMITS.keys() | {'tint'}
    if selection:
        allowed.add('ramp')
    for block in (None, *PERIODS):
        if block and block not in style:
            continue
        where = f'{name}.{block}' if block else name
        params = style[block] if block else style
        check_fields(params, allowed if block else allowed.union(PERIODS), where)
        if 'ramp' not in params:
            continue
        ramp = params['ramp']
        require(type(ramp) is dict and ramp, where+'.ramp', 'nonempty swatch map')
        for src, dst in ramp.items():
            require(type(src) is str and re.fullmatch(r'0|[1-9][0-9]?', src) and int(src) < len(SWATCHES),
                    where+'.ramp', 'source indices 0–63 without leading zeros')
            require(type(dst) is int and 0 <= dst < len(SWATCHES), where+'.ramp.'+src, 'integer index 0–63')
    for period in PERIODS:
        values = period_style(style, period)
        if 'ramp' in values:
            require(len(values) == 1, f'{name}.{period}', 'ramp alone, without color adjustments', 'PALETTE')
            continue
        if 'tint' in values:
            check_color(values['tint'])
        elif 'amount' in values:
            raise ValueError(f'{name}.{period}: amount requires tint')
        for key, limits in LIMITS.items():
            if key in values:
                validate_number(values[key], *limits, f'{name}.{key}')


def validate_look(look, ids):
    check_fields(look, DEFAULT.keys() | {'parts'}, 'look')
    if look.get('kind') != DEFAULT['kind']:
        raise ValueError('Expected a pixel-b/v1 look')
    validate_colors(look, ids)
    return look


def validate_colors(look, ids):
    lighting(look.get('lighting'))
    palette = look.get('palette')
    if not isinstance(palette, list) or len(palette) != len(SWATCHES):
        raise ValueError('Expected 64 #rrggbb swatches')
    for color in palette:
        check_color(color)
    parts = look.get('parts', {})
    check_fields(parts, ids, 'parts')
    for name, style in parts.items():
        validate_style(style, name)


WEIGHTS = np.array([.2126, .7152, .0722])


def styled(palette, gray, style, period):
    params = period_style(style, period)
    rgb = palette
    if 'tint' in params:
        color = np.frombuffer(bytes.fromhex(params['tint'][1:]), 'u1').astype(float)
        # Interpolate from black through the requested hue to white at the source luma.
        pivot = color @ WEIGHTS
        ramp = np.where(gray < pivot, color * gray / max(pivot, 1e-8),
                        255 - (255-color) * (255-gray) / max(255-pivot, 1e-8))
        rgb = palette + (ramp - palette) * params.get('amount', 1)
    rgb = gray + (rgb-gray) * params.get('saturation', 1)
    rgb = ((rgb-128) * params.get('contrast', 1) + 128) * params.get('brightness', 1)
    return np.rint(rgb.clip(0, 255)).astype('u1')


def palette_banks(look, ids, period):
    """One row per part, indexed by the original material swatch. Preserve the light ramp."""
    palette = np.frombuffer(bytes.fromhex(''.join(c[1:] for c in look['palette'])), 'u1').reshape(-1, 3)
    banks = np.broadcast_to(palette, (len(ids), *palette.shape))
    if not look.get('parts'):
        return banks
    banks = banks.copy()
    gray = (palette @ WEIGHTS)[:, None]
    for name, style in look['parts'].items():
        banks[ids.index(name)] = styled(palette, gray, style, period)
    return banks


class Parts:
    """First matching node prefix AND material rule wins. Unmapped materials remain selectable."""
    def __init__(self, surface, finish, markers=None):
        self.openings = measure(surface, finish, markers) if markers is not None else None
        self.labels = {key: rule['label'] for key, rule in finish.parts.items()}
        owners = [None]
        for node, name in enumerate(surface.names[1:], 1):
            material = surface.labels[surface.mat[node]]
            for key, rule in finish.parts.items():
                if 'prefixes' in rule and not name.startswith(tuple(rule['prefixes'])):
                    continue
                if 'materials' not in rule or material in rule['materials']:
                    owners.append(key)
                    break
            else:
                key = 'material:' + material
                self.labels[key] = material
                owners.append(key)
        self.ids = list(self.labels)
        if len(self.ids) > 255:
            raise ValueError('A sprite can have at most 255 parts')
        self.owner = np.array([255 if k is None else self.ids.index(k) for k in owners], dtype='u1')

    def map(self, grid):
        return silhouette(self.owner[grid.node], grid.edge)

    def rgba(self, indices, part_map, look, period, masks=None):
        banks = palette_banks(look, self.ids, period)
        visible = indices != 255
        rgba = np.zeros((*indices.shape, 4), 'u1')
        rgba[visible, :3] = banks[part_map[visible], indices[visible]]
        rgba[visible, 3] = 255
        # A selection adjusts the owner's current palette, including any part overrides.
        for target in look.get('selections', ()):
            if masks is None or target['id'] not in masks:
                raise ValueError(f"MISSING mask for {target['id']}")
            mask = masks[target['id']]
            style = period_style(target['style'], period)
            if style and 'power' not in style and mask.any():
                ramp = style.get('ramp')
                if ramp is not None:
                    # Read the original ink once. A→B and B→C must never turn A into C.
                    slots = np.arange(len(SWATCHES), dtype='u1')
                    for src, dst in ramp.items():
                        slots[int(src)] = dst
                    rgba[mask, :3] = banks[0, slots[indices[mask]]]
                    continue
                colors = banks if look.get('parts') else banks[0]
                adjusted = styled(colors, (colors @ WEIGHTS)[..., None], style, period)
                if look.get('parts'):
                    rgba[mask, :3] = adjusted[part_map[mask], indices[mask]]
                else:
                    rgba[mask, :3] = adjusted[indices[mask]]
        return rgba

    def image(self, indices, part_map, look, period, masks=None):
        return Image.fromarray(self.rgba(indices, part_map, look, period, masks))
