"""Inspect, revise or render a Sculta 0.5.1 Y-up building with a matching Finish recipe."""
import argparse
import json
from pathlib import Path
import sys

from finishes import Finish, Pitch, Tracery
from looks import DEFAULT, PERIODS, Parts, read_json, validate_look
from paint import Grid
from raster import Surface


def load_finish(recipe):
    data = read_json(recipe)
    data['roof'] = Pitch(**data['roof'])
    data['flower'] = Tracery(**data['flower'])
    return Finish(**data)


def run(args):
    model = args.model
    recipe = args.recipe or model.with_suffix('.json')
    finish = load_finish(recipe)
    look = read_json(args.look) if args.look else DEFAULT
    if args.edits:
        edits = json.load(sys.stdin) if args.edits == '-' else read_json(Path(args.edits))
    surface = Surface(model)
    parts = Parts(surface, finish)
    validate_look(look, parts.ids)
    if args.inspect or args.edits:
        from revisions import inspect, revise
        if args.inspect:
            result = inspect(Grid(surface, 24, finish), parts, look)
        else:
            result = revise(surface, finish, parts, look, edits, args.out, model, recipe)
        print(json.dumps(result, ensure_ascii=False))
        return
    args.out.mkdir(parents=True, exist_ok=True)
    for density in (16, 24):
        grid = Grid(surface, density, finish)
        owners = parts.map(grid)
        for period in PERIODS:
            path = args.out / f'{model.stem}-{period}-{density}.png'
            indices = grid.indices(period == 'night', **look['lighting'])
            parts.image(indices, owners, look, period).save(path)
            print(path)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--model', type=Path, default=Path(__file__).with_name('shop.glb'))
    parser.add_argument('--recipe', type=Path, help='Defaults to a .json next to the GLB with the same stem.')
    parser.add_argument('--look', type=Path, help='Base look, e.g. a previously selected look.json.')
    parser.add_argument('--out', type=Path, default=Path('.local/pixel-b'))
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--inspect', action='store_true', help='Print visible parts, lighting, colors and edit format as JSON.')
    mode.add_argument('--edits', metavar='FILE', help='Render named revisions from JSON (or - for stdin); use a fresh --out directory.')
    args = parser.parse_args()
    if args.inspect or args.edits:
        sys.stdout.reconfigure(encoding='utf-8')
        sys.stdin.reconfigure(encoding='utf-8-sig')
    try:
        run(args)
    except (ValueError, OSError) as error:
        if not (args.inspect or args.edits):
            parser.error(str(error))
        print(json.dumps({'ok': False, 'error': str(error)}, ensure_ascii=False))
        sys.exit(2)
