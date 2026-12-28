"""Read studio requests on stdin. Only the launcher chooses the local model and recipe."""
import base64
import json
from pathlib import Path
import sys

from looks import DEFAULT, LIMITS, PERIODS, Parts, lighting, palette_banks, validate_look
from paint import Grid
from raster import Surface
from render import load_finish
from revisions import fingerprint


def encode(array):
    return base64.b64encode(array if array.flags.c_contiguous else array.tobytes()).decode('ascii')


def serve(model, recipe):
    finish = load_finish(recipe)
    source = fingerprint(model, recipe)
    surface = Surface(model)
    parts = Parts(surface, finish)
    grids = {}
    for line in sys.stdin:
        try:
            request = json.loads(line)
            if 'look' in request:
                look = validate_look(request['look'], parts.ids)
                result = {p: encode(palette_banks(look, parts.ids, p)) for p in PERIODS}
            else:
                density, night = request['density'], request['night']
                if density not in (16, 24) or type(night) is not bool:
                    raise ValueError('Invalid preview format')
                light = lighting(request['lighting'])
                if density not in grids:
                    grids[density] = Grid(surface, density, finish)
                    if len(grids) == 2:
                        surface = None
                grid = grids[density]
                indices = grid.indices(night, **light)
                result = {'width': indices.shape[1], 'height': indices.shape[0], 'indices': encode(indices)}
                if request.get('includeMap'):
                    result.update(defaults=DEFAULT, limits=LIMITS, source=source, owners=encode(parts.map(grid)),
                                  parts=[{'id': k, 'label': v} for k, v in parts.labels.items()])
        except (ValueError, KeyError, TypeError) as error:
            result = {'error': str(error)}
        print(json.dumps(result), flush=True)


if __name__ == '__main__':
    serve(Path(sys.argv[1]), Path(sys.argv[2]))
