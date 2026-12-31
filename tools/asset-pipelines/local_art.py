"""Game Kit local art · offline sprite tools and local ComfyUI. Outputs are review candidates."""
from __future__ import annotations

import argparse
import asyncio
import json
from pathlib import Path
import subprocess
import sys

import art_backdrop
import art_chroma
import art_concept
import art_continuity
import art_cut
import art_damage
import art_dailies
import art_direction
import art_finish
import art_grid
import art_idle
import art_layers
import art_master
import art_matte
import art_plan
import art_pose
import art_retouch
import art_rooms
import art_set
import art_sheet
import art_sprite_review
import art_stability
import art_stage
import art_street
import art_tiles
import art_transitions
import art_turn
from art_comfy import HOME, PYTHON, PORT, offline_env, serve
from art_models import MODELS, STILLS, PROMPTS, inventory
from art_motion import ACTIONS, build_graph


def arguments():
    parser = argparse.ArgumentParser(prog='gk:art', description=__doc__)
    commands = parser.add_subparsers(dest='command', required=True)
    art_plan.register(commands)
    art_direction.register(commands)
    art_master.register(commands)
    art_idle.register(commands)
    art_backdrop.register(commands)
    art_layers.register(commands)
    art_stability.register(commands)
    art_dailies.register(commands)
    art_concept.register(commands)
    art_retouch.register(commands)
    art_sprite_review.register(commands)
    commands.add_parser('models', help='inspect installed recipes and missing files without loading weights')
    server = commands.add_parser('serve', help='keep a shared offline server open until Ctrl+C')
    server.add_argument('--motion', action='store_true', help='allow the local H3Anim node')
    single = commands.add_parser('enhance', help='create one new still from an existing image')
    batch = commands.add_parser('batch', help='process an image directory or a sprite plan with individual prompts')
    subset = batch.add_mutually_exclusive_group()
    subset.add_argument('--pilot', action='store_true', help='sprite plan: generate only its representative')
    subset.add_argument('--rest', action='store_true', help='sprite plan: skip the already reviewed pilot')
    batch.add_argument('--pixel-scale', type=int, help='sprite plan: integer nearest-neighbor scale, default fit with padding')
    art_finish.register(commands)
    art_continuity.register(commands)
    motion = commands.add_parser('animate', help='generate H3Anim frames, APNG, atlas and sheet')
    aseprite = commands.add_parser('aseprite', help='import an animation or PNG into a new editable Aseprite file')
    aseprite.add_argument('source', type=Path, help='animation or offline atlas directory, atlas.json, PNG or APNG')
    aseprite.add_argument('--out', type=Path, required=True, help='new .aseprite file')
    aseprite.add_argument('--tag', help='animation tag, default: atlas action or filename stem')
    resume = commands.add_parser('resume', help='retry unfinished items in an existing run')
    comparison = commands.add_parser('compare', help='rebuild comparisons offline for a run')
    comparison.add_argument('run', type=Path, nargs='?', help='default: newest .local/art run')
    resume.add_argument('run', type=Path)
    for p in (single, batch, motion, resume, server):
        p.add_argument('--port', type=int, default=PORT, help=f'loopback only, default {PORT}')
        p.add_argument('--low-vram', action='store_true', help='use low VRAM mode without node cache')
    for p in (single, batch, motion, resume):
        p.add_argument('--timeout', type=int, default=1800, help='per prompt seconds')
        p.add_argument('--retries', type=int, default=0, choices=range(4), help='extra connection/timeout attempts')
    for p in (single, batch, motion):
        p.add_argument('source', type=Path)
        p.add_argument('--out', type=Path, help='new run directory, default .local/art/<timestamp>-<model>')
        p.add_argument('--prompt', default='', help='describe desired changes and details to preserve')
        p.add_argument('--seed', type=int, default=2761)
        p.add_argument('--width', type=int)
        p.add_argument('--height', type=int)
        p.add_argument('--dry-run', action='store_true', help='inspect input sizes and local recipe without inference or writes')
    for p in (single, batch):
        p.add_argument('--model', choices=STILLS, default='krea2-turbo')
        p.add_argument('--type', choices=PROMPTS, default='icon' if p is batch else 'character')
        p.add_argument('--strength', type=float, help='image denoising strength (0, 1], except Klein')
    motion.add_argument('--action', choices=ACTIONS, default='run')
    motion.add_argument('--frames', type=int, help='5 + 17k at 24 fps, e.g. 22, 39, 56, 73')
    for module in (art_grid, art_sheet, art_matte, art_cut, art_chroma, art_pose, art_set, art_transitions,
                   art_turn, art_damage, art_street, art_rooms, art_stage, art_tiles):
        module.register(commands)
    args = parser.parse_args()
    if not 1 <= getattr(args, 'port', PORT) <= 65535:
        parser.error('Expected a port from 1 through 65535')
    if getattr(args, 'timeout', 1) < 1:
        parser.error('--timeout must be positive')
    return args


def settings(args):
    if not 0 <= args.seed < 2**64:
        raise ValueError('Expected an unsigned 64-bit seed')
    if (args.width is None) != (args.height is None):
        raise ValueError('Specify --width and --height together')
    common = dict(width=args.width, height=args.height, seed=args.seed, prompt=args.prompt.strip())
    if args.command == 'animate':
        if args.width is None:
            common.update(width=512, height=512)
        common.update(action=args.action, frames=args.frames if args.frames is not None else
                      (56 if args.action == 'attack' else 73))
        build_graph('reference.png', 'game-kit/art', **common)
        return dict(model='minimax-h3', **common)
    if args.width is not None and any(n < 64 or n % 16 for n in (args.width, args.height)):
        raise ValueError('Still dimensions must be multiples of 16, at least 64')
    strength = args.strength
    if STILLS[args.model].family == 'klein':
        if strength is not None:
            raise ValueError('Klein uses reference conditioning. Omit --strength.')
    elif strength is None:
        strength = 0.45 if args.type == 'scene' else 0.35
    elif not 0 < strength <= 1:
        raise ValueError('Expected 0 < --strength <= 1')
    common['prompt'] = (PROMPTS[args.type] + ' ' + common['prompt']).strip()
    return dict(model=args.model, type=args.type, strength=strength, **common)


def run(args):
    if hasattr(args, 'art_handler'):
        return args.art_handler(args)
    if args.command == 'models':
        return {'home': str(HOME), 'models': [inventory(key) for key in MODELS]}
    if args.command == 'aseprite':
        from art_aseprite import import_sprite
        return import_sprite(args.source, args.out, args.tag)
    from art_jobs import comparisons, new_run, process, read_run, preview
    if args.command == 'compare':
        directory, record = read_run(args.run)
        return {'comparisons': comparisons(directory, record)}
    if args.command == 'resume':
        directory, record = read_run(args.run)
    else:
        config = settings(args)
        options = {k: getattr(args, k) for k in ('pilot', 'rest', 'pixel_scale')} if args.command == 'batch' else {}
        directory, record = new_run(args.source, args.command == 'batch', config, args.out, **options)
        if args.dry_run:
            return preview(record)
    import aiohttp
    try:
        return asyncio.run(process(directory, record, args))
    except aiohttp.ClientError as exc:
        raise RuntimeError(f'Local ComfyUI on port {args.port}: {exc}') from exc


def main():
    args = arguments()
    if args.command == 'serve':
        return serve(args.port, motion=args.motion, low_vram=args.low_vram)
    generation = args.command in ('enhance', 'batch', 'animate', 'resume')
    if (generation or args.command == 'compare') and PYTHON.is_file() and Path(sys.prefix).resolve() != PYTHON.parent.parent:
        return subprocess.call([str(PYTHON), str(Path(__file__).resolve()), *sys.argv[1:]], env=offline_env())
    if generation and not getattr(args, 'dry_run', False) and not PYTHON.is_file():
        raise ValueError(f'Missing {PYTHON}. Check GAME_KIT_ART_HOME and run models.')
    result = run(args)
    print(json.dumps(result, indent=2, ensure_ascii=False))
    return 1 if result.get('failed') else 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(130)
    except (ValueError, OSError, RuntimeError, ImportError, KeyError) as exc:
        print(f'gk:art: {str(exc) or type(exc).__name__}', file=sys.stderr)
        sys.exit(2)
