"""Part-level looks shared by the offline renderer, the studio and the revision CLI."""
import json
import re

import numpy as np
from PIL import Image

from paint import SWATCHES, silhouette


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


def validate_look(look, ids):
    check_fields(look, DEFAULT.keys() | {'parts'}, 'look')
    if look.get('kind') != DEFAULT['kind']:
        raise ValueError('Expected a pixel-b/v1 look')
    lighting(look.get('lighting'))
    palette = look.get('palette')
    if not isinstance(palette, list) or len(palette) != len(SWATCHES):
        raise ValueError('Expected 64 #rrggbb swatches')
    for color in palette:
        check_color(color)
    parts = look.get('parts', {})
    check_fields(parts, ids, 'parts')
    for name, style in parts.items():
        allowed = LIMITS.keys() | {'tint'}
        check_fields(style, allowed.union(PERIODS), name)
        for period in PERIODS:
            period_style = style.get(period, {})
            check_fields(period_style, allowed, f'{name}.{period}')
            values = {**style, **period_style}
            if 'tint' in values:
                check_color(values['tint'])
            elif 'amount' in values:
                raise ValueError(f'{name}.{period}: amount requires tint')
            for key, limits in LIMITS.items():
                if key in values:
                    validate_number(values[key], *limits, f'{name}.{key}')
    return look


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def palette_banks(look, ids, period):
    """One row per part, indexed by the original material swatch. Preserve the light ramp."""
    palette = np.frombuffer(bytes.fromhex(''.join(c[1:] for c in look['palette'])), 'u1').reshape(-1, 3)
    banks = np.broadcast_to(palette, (len(ids), *palette.shape))
    if not look.get('parts'):
        return banks
    banks = banks.copy()
    weights = np.array([.2126, .7152, .0722])
    gray = (palette @ weights)[:, None]
    for name, style in look['parts'].items():
        params = {**style, **style.get(period, {})}
        rgb = palette
        if 'tint' in params:
            color = np.frombuffer(bytes.fromhex(params['tint'][1:]), 'u1').astype(float)
            # Interpolate from black through the requested hue to white at the source luma.
            pivot = color @ weights
            ramp = np.where(gray < pivot, color * gray / max(pivot, 1e-8),
                            255 - (255-color) * (255-gray) / max(255-pivot, 1e-8))
            rgb = palette + (ramp - palette) * params.get('amount', 1)
        rgb = gray + (rgb-gray) * params.get('saturation', 1)
        rgb = ((rgb-128) * params.get('contrast', 1) + 128) * params.get('brightness', 1)
        banks[ids.index(name)] = np.rint(rgb.clip(0, 255)).astype('u1')
    return banks


class Parts:
    """First matching node prefix AND material rule wins. Unmapped materials remain selectable."""
    def __init__(self, surface, finish):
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

    def image(self, indices, part_map, look, period):
        banks = palette_banks(look, self.ids, period)
        visible = indices != 255
        rgba = np.zeros((*indices.shape, 4), 'u1')
        rgba[visible, :3] = banks[part_map[visible], indices[visible]]
        rgba[visible, 3] = 255
        return Image.fromarray(rgba)
