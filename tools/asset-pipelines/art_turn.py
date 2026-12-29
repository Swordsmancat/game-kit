"""Orthographic sprite turns and breakable parts. No model or GPU required."""
from __future__ import annotations

import argparse
import json
from pathlib import Path


def register(commands):
    p = commands.add_parser('turn', help='render a jointed solid model to aligned sprite, normal and part atlases',
        epilog='Edit model.json to change parts, five-step colour ramps and frame points. X is the actor’s left, '
               'Y forward, Z up. Boxes, ellipsoids and cylinders use half extents. Each center and axis are local '
               'to joint, with +Z along joint→to if supplied. Cylinder hole is the inner/outer radius ratio. '
               'Use sprite.png + sprite_n.png for real-time lighting or sprite_lit.png for baked colour.')
    source = p.add_mutually_exclusive_group(required=True)
    source.add_argument('--example', choices=('guard', 'cart'), help='export a new editable model.json with the sprites')
    source.add_argument('--model', type=Path, help='editable model.json from a previous turn or your own model')
    p.add_argument('--views', type=int, choices=(4, 8, 16, 32), default=8, help='directions from S towards E')
    p.add_argument('--elevation', type=float, default=22, help='orthographic camera angle in degrees above ground, 0–90')
    p.add_argument('--fps', type=int, help='override the model playback rate, 1–60')
    p.add_argument('--detach', action='append', help='separate this named part, repeat for more. Omit for model defaults')
    p.add_argument('--out', type=Path, required=True, help='new output directory')
    p.set_defaults(art_handler=_turn)


def _turn(args: argparse.Namespace) -> dict:
    if not 0 <= args.elevation <= 90:
        raise ValueError('--elevation must be between 0 and 90')
    if args.out.exists():
        raise FileExistsError(f'Output already exists: {args.out}')
    from art_turn_export import export
    if args.model:
        model = json.loads(args.model.read_text(encoding='utf-8'))
    else:
        from art_turn_models import cart, guard
        model = guard() if args.example == 'guard' else cart()
    return export(model, args)
