"""The same selected frames and clock feed Aseprite and the game-facing export."""
from __future__ import annotations

import json
import math
from pathlib import Path

from PIL import Image

from art_compare import _input


def read_atlas(path: Path) -> tuple[dict, list[dict]]:
    data = json.loads(path.read_text(encoding='utf8'))
    meta, frames = data['meta'], data['frames']
    if not isinstance(frames, list) or not frames or len(frames) != meta['frames']:
        raise ValueError('Atlas frame count does not match metadata')
    explicit = any('durationMs' in f for f in frames)
    fps = meta['fps']
    if type(fps) not in (int, float) or not math.isfinite(fps) or fps <= 0:
        raise ValueError('Expected a positive atlas fps')
    elapsed = 0
    for i, frame in enumerate(frames):
        # Only legacy, uniformly sampled sequences use cumulative fps rounding.
        ms = frame.get('durationMs') if explicit else round((i + 1) * 1000 / fps) - elapsed
        if type(ms) is not int or ms <= 0:
            raise ValueError('Provide a positive integer durationMs on every timed frame')
        if frame.get('startMs', elapsed) != elapsed or frame.get('index', i) != i:
            raise ValueError(f'Inconsistent playback time or index at frame {i}')
        frame.update(startMs=elapsed, durationMs=ms)
        elapsed += ms
    return meta, frames


def read_frame(root: Path, name: str, size: tuple[int, int]) -> Image.Image:
    source = _input(root, name)
    with Image.open(source, formats=['PNG']) as image:
        if image.size != size or image.mode != 'RGBA' or image.n_frames != 1:
            raise ValueError(f'Expected one {size[0]}x{size[1]} RGBA frame at {source}')
        image.load()
        return image
