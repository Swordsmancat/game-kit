"""Inspect, revise or render a Sculta 0.5.1 Y-up building with a matching Finish recipe."""
import argparse
from contextlib import nullcontext
import json
from pathlib import Path
import sys

from apertures import BUNDLED_MARKERS
from finishes import Finish, Pitch, Tracery
from looks import DEFAULT, PERIODS, Parts
from paint import Grid
from pixel_selection import LOOK, Pixels, used_slots
from raster import Surface
from revisions import bind_look, check_live, fingerprint, inspect, revise, shop_source
from selection_query import load, loads, require
from selection_ticket import check_ticket, publish


def load_finish(recipe):
    data = load(recipe)
    require('night' not in data or type(data['night']) is dict, 'night', 'aperture markers')
    if 'circuits' in data:
        require('night' in data and type(data['circuits']) is dict, 'circuits', 'circuit and aperture markers')
    data['roof'] = Pitch(**data['roof'])
    data['flower'] = Tracery(**data['flower'])
    return Finish(**data)


def load_inputs(model, recipe, source):
    finish = load_finish(recipe)
    markers = finish.night
    if source and source == shop_source() and markers is None:
        markers = BUNDLED_MARKERS
    surface = Surface(model, with_bounds=markers is not None)
    return surface, finish, Parts(surface, finish, markers)


def run(args):
    model = args.model
    recipe = args.recipe or model.with_suffix('.json')
    out = args.out or Path('.local/pixel-b')
    look = load(args.look) if args.look else DEFAULT
    selected = isinstance(look, dict) and look.get('kind') == LOOK
    export_street = getattr(args, 'street', False)
    if export_street:
        require(args.out is not None and not out.exists(), '--out', 'a new directory for --street')
    source = fingerprint(model, recipe) if selected or args.select or args.edits or args.inspect or export_street else None
    approved = None
    if args.select or args.edits:
        path = args.select or args.edits
        edits = loads(sys.stdin.read()) if path == '-' else load(Path(path))
        if args.edits and isinstance(edits, dict) and 'kind' in edits:
            approved = edits
            edits = check_ticket(approved, look, source)
        if args.select or approved is not None:
            require(args.out is not None and not out.exists(), '--out', 'a new directory')
    if selected:
        require(look.get('source') == source, 'look.source', 'current model and recipe', 'STALE')
    surface, finish, parts = load_inputs(model, recipe, source)
    if args.select or args.edits:
        result = revise(surface, finish, parts, look, edits, out, model, recipe, source,
                        preview=bool(args.select), approved=approved)
        print(json.dumps(result, ensure_ascii=False))
        return
    rules = bind_look(look, parts.ids, source)
    if args.inspect:
        result = inspect(Grid(surface, 24, finish), parts, look, rules, source)
        if rules:
            # A shadow swatch may occur only at the lower density.
            grid = Grid(surface, 16, finish)
            view = Pixels(grid, 'inspect-16', parts.openings)
            result['slots']['16'] = {}
            for period in PERIODS:
                indices, masks = view.render(rules, period, look['lighting'])
                result['slots']['16'][period] = {k: used_slots(indices, mask) for k, mask in masks.items()}
        check_live(model, recipe, source)
        print(json.dumps(result, ensure_ascii=False))
        return
    street = None
    if export_street:
        require(parts.openings and parts.openings.circuits, '--street', '--clock with its circuit recipe', 'UNSUPPORTED')
        from clock_street import Street
        street = Street(model, recipe)
    with publish(out) if selected or street else nullcontext(out) as stage:
        stage.mkdir(parents=True, exist_ok=True)
        for density in (16, 24):
            grid = Grid(surface, density, finish)
            owners = parts.map(grid)
            view = Pixels(grid, f'export-{density}', parts.openings)
            if street:
                layers = street.layers(view, look['lighting'])
            for period in PERIODS:
                name = f'{model.stem}-{period}-{density}.png'
                indices, masks = view.render(rules, period, look['lighting'])
                parts.image(indices, owners, look, period, masks).save(stage / name)
            if street:
                layers.export(stage, look, density)
                layers.receivers(view.frame(look['lighting']), street.mesh).save(stage/f'street-receivers-{density}.png')
        if selected or street:
            check_live(model, recipe, source)
    for density in (16, 24):
        for period in PERIODS:
            print(out / f'{model.stem}-{period}-{density}.png')
        if street:
            for period in ('day', 'dusk', 'night', 'receivers'):
                print(out / f'street-{period}-{density}.png')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    model = parser.add_mutually_exclusive_group()
    model.add_argument('--model', type=Path)
    model.add_argument('--clock', dest='model', action='store_const', const=Path(__file__).with_name('clock.glb'),
                       help='Use the bundled clock shop with independent display and entrance lighting.')
    parser.add_argument('--recipe', type=Path, help='Defaults to a .json next to the GLB with the same stem.')
    parser.add_argument('--look', type=Path, help='Base look, e.g. a previously selected look.json.')
    parser.add_argument('--out', type=Path, help='Output directory, defaults to .local/pixel-b for ordinary renders.')
    parser.add_argument('--lamp', choices=('edge', 'hidden'), help='Source lighting position for a sample environment.')
    parser.add_argument('--environment', metavar='SCENE', help='Bridge, court (with --model), a project source.json or a layered scene.json.')
    parser.add_argument('--reuse', type=Path, help='Prior environment export directory for --inspect or --select. Rebuild if stale.')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--init', type=Path, help='Copy the environment source and its assets to a new project directory.')
    mode.add_argument('--street', action='store_true',
                      help='Also export the street at day, dusk and night. Use --clock and a new --out; --look allowed.')
    mode.add_argument('--inspect', action='store_true', help='Print the building inventory or environment source anchors and revision as JSON.')
    mode.add_argument('--select', metavar='FILE', help='Preview building or environment edits and save selection.json in a new --out directory.')
    mode.add_argument('--edits', metavar='FILE', help='Apply selection.json or legacy building variants to a fresh --out directory.')
    args = parser.parse_args()
    machine = args.inspect or args.select or args.edits
    if machine:
        sys.stdout.reconfigure(encoding='utf-8')
        sys.stdin.reconfigure(encoding='utf-8-sig')
    try:
        if args.environment is not None:
            from environment.project import run_project
            run_project(args)
        else:
            require(args.init is None, '--init', '--environment bridge or court')
            require(args.reuse is None, '--reuse', '--environment with --select or --inspect')
            require(args.lamp is None, '--lamp', '--environment bridge or court')
            if args.model is None:
                args.model = Path(__file__).with_name('shop.glb')
            run(args)
    except (ValueError, OSError, KeyError, TypeError, RecursionError) as error:
        if not machine:
            parser.error(str(error))
        print(json.dumps({'ok': False, 'error': str(error)}, ensure_ascii=False))
        sys.exit(2)
