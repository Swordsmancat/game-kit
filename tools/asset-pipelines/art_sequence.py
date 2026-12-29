"""Publish non-destructive, pixel-only edits on the existing cut clock."""
from __future__ import annotations

from pathlib import Path

from art_cut_io import _pixels, new_target, publish


def export(out: Path, images: list, source: dict, bases: dict, *, operation: str) -> dict:
    new_target(out)
    # Every path in the new atlas is local. Only source.json describes the original files.
    derived = {'file', 'imageIndex', 'raw', 'rgba', 'baseRgba', 'baseSha256', 'rect'}
    frames = []
    elapsed = 0
    for i, (image, row) in enumerate(zip(images, source['frames'], strict=True)):
        if image.size != (source['width'], source['height']) or image.mode != 'RGBA':
            raise ValueError(f'Changed canvas or mode at frame {i}')
        if row.get('startMs', elapsed) != elapsed:
            raise ValueError(f'Inconsistent frame clock at {i}')
        frame = {k: v for k, v in row.items() if k not in derived}
        frame.update(index=i, inputIndex=i, startMs=elapsed, sha256=_pixels(image))
        frames.append(frame)
        elapsed += row['durationMs']
    events = []
    for event in source.get('events', []):
        row = frames[event['index']]
        if event.get('timeMs', row['startMs']) != row['startMs']:
            raise ValueError(f'Inconsistent time for {event["name"]}')
        events.append(dict(event, timeMs=row['startMs'], source_frame=row['source_frame']))
    meta = {k: v for k, v in source.items() if k not in ('frames', 'width', 'height', 'timing', 'name', 'atlasSha256')}
    meta.update(events=events, gait=source.get('gait'), operations=[*source.get('operations', []), operation])
    return publish(out, source, meta, frames, images, bases)
