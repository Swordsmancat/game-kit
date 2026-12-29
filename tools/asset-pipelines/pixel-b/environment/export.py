"""Produce a relocatable environment from annotated layers or a Pixel B sample."""
import json
from pathlib import Path
import re

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, maximum_filter, uniform_filter1d

from selection_query import load, require, typed
from selection_ticket import publish


SKIES = ('sun', 'rain', 'after', 'night')
SCENE = 'pixel-b/environment-v1'
DEFAULT_LOOK = dict(kind='pixel-b/environment-look-v1', sky='night', off=0,
                    wave=1, speed=1, breakup=1, wind=1, direction=1, sway=1,
                    water=True, plants=True, rain=True, reflection=True)


def validate_look(look, lamp_count):
    require(type(look) is dict and look.keys() == DEFAULT_LOOK.keys() and
            look['kind'] == DEFAULT_LOOK['kind'], '--look', 'a complete pixel-b/environment-look-v1')
    require(look['sky'] in SKIES, 'sky', 'sun, rain, after or night')
    require(type(look['off']) is int and 0 <= look['off'] < (1 << lamp_count), 'off', 'available lamp bits')
    require(type(look['direction']) is int and look['direction'] in (-1, 1), 'direction', '1 or -1')
    for key in ('wave', 'speed', 'breakup', 'wind', 'sway'):
        require(typed(look[key], 'number') and 0 <= look[key] <= 2, key, 'a number from 0 to 2')
    for key in ('water', 'plants', 'rain', 'reflection'):
        require(type(look[key]) is bool, key, 'boolean')


def save(out, name, array):
    if array.dtype != np.uint8:
        array = array.round().clip(0, 255).astype('u1')
    Image.fromarray(array).save(out / f'{name}.png')


def radiance(seed):
    """Preserve the optical centre and broad tail before moving wave samples."""
    mark = maximum_filter(seed, (4, 3))
    core = gaussian_filter(mark, (1.8, .81))
    streak = maximum_filter(mark, (14, 3))
    haze = gaussian_filter(streak, (9, 4.2))
    tail = uniform_filter1d(core, 32, axis=0)
    return (.73*core + .39*streak + .4*tail + .34*haze)*158


def wave_tile():
    rng = np.random.default_rng(2718)

    def band(length, width):
        field = gaussian_filter(rng.normal(size=(256, 512)), (width, length), mode='wrap')
        return field / field.std()

    # Three independent periodic slopes. Never scroll the baked colour plate.
    return np.clip(128+42*np.dstack([band(22, 2.2), band(10, .86), band(5, .44)]), 0, 255).astype('u1')


def dimensions(scene):
    width, height = scene['width'], scene['height']
    require(all(type(x) is int and 0 < x <= 8192 for x in (width, height)), 'frame', 'native pixel dimensions')
    require(typed(scene['ppm'], 'number') and scene['ppm'] > 0 and typed(scene['level'], 'number'),
            'projection', 'positive pixels per metre and water level')
    require(type(scene['lamps']) is list and len(scene['lamps']) <= 2, 'lamps', 'up to two groups')
    for key, n in [('lamps', 2), ('aprons', 3), ('reflections', 2), ('eaves', 4), ('petals', 4)]:
        require(type(scene[key]) is list and all(len(row) == n and all(typed(v, 'number') for v in row)
                                                   for row in scene[key]), key, f'rows of {n} numbers')
    sizes = dict.fromkeys((*SKIES, 'surface'), (width, height))
    for off in range(1, 1 << len(scene['lamps'])):
        for sky in SKIES[1:]:
            sizes[f'{sky}-{off}'] = width, height
    if 'pool' in scene:
        pool = scene['pool']
        top = pool['top']
        require(type(top) is int and 0 <= top < height, 'pool.top', 'first row of the cropped water layers')
        require(len(pool['leaves']) <= 127 and len(pool['drops']) == 3, 'pool', 'floating groups and rain extent')
        for sky in SKIES:
            require(len(pool['palette'][sky]) == 24, sky, 'eight RGB colours for water')
        for key in (*SKIES, 'bed', 'lamps', 'glass'):
            sizes[f'pool-{key}'] = width, height-top
    if 'plants' in scene:
        plants = scene['plants']
        sizes['vegetation'] = width, max(s[6]+s[8] for s in plants['sprites'])
        sizes['vegetation-bare'] = width, plants['rows'] * len(SKIES)
        sizes['vegetation-shade'] = tuple(plants['shade'][2:])
    return sizes


def from_layers(out, source):
    """Repack the same editable layer schema, without a scene-specific drawing adapter."""
    scene = load(source)
    require(type(scene) is dict and scene.get('kind') == SCENE, source, SCENE)
    files = scene.pop('files')
    sizes = dimensions(scene)
    require(type(files) is dict and sizes.keys() <= files.keys() <= sizes.keys() | {'pool-waves'},
            'files', 'the PNG layers for this scene')
    root = source.resolve().parent
    for name, size in sizes.items():
        filename = files[name]
        require(type(filename) is str and re.fullmatch(r'[\w-]+\.png', filename), name, 'a local PNG filename')
        path = root / filename
        require(path.resolve().parent == root, name, 'a file in the scene directory')
        with Image.open(path) as image:
            require(image.format == 'PNG' and image.size == size, name, f'PNG with dimensions {size}')
            overlay = name.rpartition('-')[0] in SKIES
            if overlay:
                require(image.mode == 'RGBA', name, 'an RGBA lamp delta')
                alpha = image.getchannel('A').histogram()
                require(not any(alpha[1:255]), name, 'binary coverage')
            else:
                require(image.mode in ('RGB', 'L'), name, 'opaque RGB or greyscale')
            image.save(out / f'{name}.png')
    return scene


def export_environment(name, out, model, recipe, lamp, look_path):
    require(out is not None, '--out', 'a new directory for the layered scene')
    require(recipe is None, '--recipe', 'omit for environment export')
    require((model is not None) == (name == 'court'), '--model', 'the hall GLB for court only')
    require(lamp is None or name in ('court', 'bridge'), '--lamp', 'a built-in scene')
    look = load(look_path) if look_path else None
    if look_path:
        validate_look(look, 2)
    with publish(out) as stage:
        if name == 'court':
            from .court import produce
        elif name == 'bridge':
            from .bridge_scene import produce
        else:
            produce = None
        if produce:
            scene = produce(stage, model, lamp or 'edge')
        else:
            scene = from_layers(stage, Path(name))
        sizes = dimensions(scene)
        if 'pool' in scene:
            save(stage, 'pool-waves', wave_tile())
            sizes['pool-waves'] = 512, 256
        files = {}
        for key, size in sizes.items():
            with Image.open(stage / f'{key}.png') as image:
                require(image.size == size, key, f'PNG with dimensions {size}')
            files[key] = f'{key}.png'
        if look is None:
            look = scene.get('look', DEFAULT_LOOK)
        validate_look(look, len(scene['lamps']))
        scene.update(kind=SCENE, files=files, look=look)
        for filename, data in [('scene.json', scene), ('look.json', look)]:
            (stage / filename).write_text(json.dumps(data, ensure_ascii=False, allow_nan=False,
                                         separators=(',', ':'))+'\n', encoding='utf8')
    print(out / 'scene.json')
