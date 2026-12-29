"""Read studio requests on stdin. Only the launcher chooses the local model and recipe."""
import base64
from functools import cache
import json
from pathlib import Path
import sys

from looks import DEFAULT, LIMITS, PERIODS, check_fields, lighting, palette_banks, validate_look
from paint import Grid
from pixel_selection import LOOK, Pixels, used_slots
from render import load_inputs
from revisions import bind_look, check_live, fingerprint, presets, ramps_for
from selection_query import loads, require


def encode(array):
    return base64.b64encode(array if array.flags.c_contiguous else array.tobytes()).decode('ascii')


def reply(request, source, parts, grid_for, check_source, *, street=None, views=None):
    def pixels(density, name, light):
        if views is None:
            return Pixels(grid_for(density), name, parts.openings)
        # Reuse both reference plates for validation, preview and street layers.
        # A lighting slider replaces its density's view rather than growing a cache.
        if density not in views or views[density][0] != light:
            views[density] = light, Pixels(grid_for(density), name, parts.openings)
        return views[density][1]

    require(type(request) is dict, 'request', 'an object')
    if 'street' in request:
        check_fields(request, ['street', 'lighting'], 'request')
        require(street is not None, 'street', 'a circuit model', 'UNSUPPORTED')
        density = request['street']
        require(type(density) is int and density in (16, 24), 'street', '16 or 24')
        light = lighting(request.get('lighting'))
        check_source()
        view = pixels(density, 'street', light)
        result = {'source': source, **street().layers(view, light).encoded()}
        check_source()
        return result
    if 'checkSource' in request:
        check_fields(request, ['checkSource'], 'request')
        require(request['checkSource'] == source, 'source', 'worker model and recipe', 'STALE')
        check_source()
        return {'source': source, 'ok': True}
    if 'validate' in request:
        check_fields(request, ['validate'], 'request')
        look = request['validate']
        require(type(look) is dict and look.get('kind') == LOOK, 'validate', LOOK)
        check_source()
        rules = bind_look(look, parts.ids, source)
        # Day has only the geometry subset. Night also checks receiver eligibility.
        for density in (16, 24):
            view = pixels(density, f'validate-{density}', look['lighting'])
            view.resolve(rules, 'night', look['lighting'])
        check_source()
        return {'source': source, 'ok': True}
    look = request.get('look')
    selected = isinstance(look, dict) and look.get('kind') == LOOK
    if 'look' in request and not selected:
        validate_look(look, parts.ids)
        return {p: encode(palette_banks(look, parts.ids, p)) for p in PERIODS}
    density, night = request['density'], request['night']
    if type(density) is not int or density not in (16, 24) or type(night) is not bool:
        raise ValueError('Invalid preview format')
    if selected:
        check_fields(request, ['look', 'density', 'night', 'includeMap'], 'request')
        require(type(request.get('includeMap', False)) is bool, 'includeMap', 'boolean')
        check_source()
        rules = bind_look(look, parts.ids, source)
        light = look['lighting']
    else:
        light = lighting(request['lighting'])
    period = 'night' if night else 'day'
    view = pixels(density, f'{period}-{density}', light)
    grid = view.grid
    indices, masks = view.render(rules if selected else {}, period, light)
    result = {'width': indices.shape[1], 'height': indices.shape[0], 'indices': encode(indices)}
    if selected or request.get('includeMap'):
        owners = parts.map(grid)
    if request.get('includeMap'):
        has_street = False
        if parts.openings and parts.openings.circuits:
            from clock_street import supports
            has_street = supports(source)
        result.update(defaults=DEFAULT, limits=LIMITS, source=source, owners=encode(owners), presets=presets(source, parts.openings),
                      ramps=ramps_for(parts.openings), street=has_street,
                      parts=[{'id': k, 'label': v} for k, v in parts.labels.items()])
    if selected:
        rgba = parts.rgba(indices, owners, look, period, masks)
        result.update(source=source, rgba=encode(rgba), masks=[
            {'id': key, 'mask': encode(mask.view('u1')), 'count': int(mask.sum()), 'slots': used_slots(indices, mask)}
            for key, mask in masks.items()
        ])
        check_source()
    return result


def serve(model, recipe):
    source = fingerprint(model, recipe)
    surface, finish, parts = load_inputs(model, recipe, source)
    grids = {}

    def grid_for(density):
        nonlocal surface
        if density not in grids:
            grids[density] = Grid(surface, density, finish)
            if len(grids) == 2:
                surface = None
        return grids[density]

    def check_source():
        check_live(model, recipe, source)

    @cache
    def street():
        from clock_street import Street
        return Street(model, recipe)

    factory = street if parts.openings and parts.openings.circuits else None
    views = {} if factory else None
    for line in sys.stdin:
        try:
            result = reply(loads(line), source, parts, grid_for, check_source, street=factory, views=views)
        except (ValueError, KeyError, TypeError, RecursionError) as error:
            result = {'error': str(error)}
        print(json.dumps(result), flush=True)


if __name__ == '__main__':
    sys.stdin.reconfigure(encoding='utf-8-sig')
    serve(Path(sys.argv[1]), Path(sys.argv[2]))
