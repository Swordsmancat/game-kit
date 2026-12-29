"""Import original-order gk:art motion frames or a PNG/APNG into a new RGB sprite."""
from __future__ import annotations

import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from PIL import Image, ImageChops

from art_atlas import read_atlas, read_frame
from art_compare import _input
from art_jobs import read_run
from sync_aseprite import find_aseprite_binary


def _run_atlas(directory: Path) -> Path:
    root, record = read_run(directory)
    done = [item for item in record['items'] if item['status'] == 'done']
    if len(done) != 1 or not record['settings'].get('action'):
        raise ValueError('Expected one completed animate item. For a specific animation supply its atlas.json.')
    result = _input(root, done[0]['result'])
    return _input(result.parent, 'atlas.json')


def _atlas(path: Path, pixels) -> tuple:
    meta, frames = read_atlas(path)
    size = meta['cell_width'], meta['cell_height']
    repaired = []
    for frame in frames:
        image = read_frame(path.parent, frame['rgba'], size)
        repaired.append('baseRgba' in frame)
        if not repaired[-1]:
            pixels.write(image.tobytes())
            continue
        # Remove changed pixels from the visible underpainting. A simple overlay
        # would leave erased pixels behind and double-blend translucent edges.
        base = read_frame(path.parent, frame['baseRgba'], size)
        pixels.write(base.tobytes())
        diff = ImageChops.difference(base, image)
        r, g, b, a = diff.split()
        changed = ImageChops.lighter(ImageChops.lighter(r, g), ImageChops.lighter(b, a)).point([0] + [255] * 255)
        base.paste((0, 0, 0, 0), mask=changed)
        image.paste((0, 0, 0, 0), mask=ImageChops.invert(changed))
        pixels.write(base.tobytes())
        pixels.write(image.tobytes())
    ends = [f['startMs'] + f['durationMs'] for f in frames]
    return size, ends, meta['action'], 0 if meta['loop'] else 1, repaired if any(repaired) else []


def _png(path: Path, pixels) -> tuple:
    ends = []
    elapsed = 0
    with Image.open(path, formats=['PNG']) as image:
        # An APNG poster precedes the animation and has no playback time.
        first = int(image.info.get('default_image', False))
        for index in range(first, image.n_frames):
            image.seek(index)
            elapsed += image.info.get('duration', 100)
            ends.append(round(elapsed))
            rgba = image if image.mode == 'RGBA' else image.convert('RGBA')
            pixels.write(rgba.tobytes())
        return image.size, ends, path.stem, image.info.get('loop', 0), []


def import_sprite(source: Path, out: Path, tag: str | None) -> dict:
    if out.exists() or out.is_symlink():
        raise ValueError(f'Output already exists: {out}')
    if out.suffix.lower() != '.aseprite':
        raise ValueError('Use --out with a new .aseprite filename')
    path = source.resolve(strict=True)
    if path.is_dir():
        path = _run_atlas(path) if (path / 'run.json').is_file() else _input(path, 'atlas.json')
    if path.suffix.lower() not in ('.png', '.apng', '.json'):
        raise ValueError('Expected an animate run, atlas.json, PNG or APNG')
    out.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=out.parent) as temporary:
        stage = Path(temporary).resolve()
        # Send fully composited, straight RGBA bytes. Avoid PNG sequence detection,
        # palette remapping, and accidental merging of identical poses.
        with (stage / 'pixels.rgba').open('wb') as pixels:
            read = _atlas if path.suffix.lower() == '.json' else _png
            size, ends, default_tag, repeats, repaired = read(path, pixels)
        tag = default_tag if tag is None else tag.strip()
        if not tag:
            raise ValueError('Expected a non-empty animation tag')
        # Subtract rounded frame boundaries so 24 fps stays in sync.
        durations = [end - (ends[i - 1] if i else 0) for i, end in enumerate(ends)]
        if not 1 <= len(durations) <= 65535 or not all(1 <= ms <= 65535 for ms in durations):
            raise ValueError('Aseprite requires 1–65535 frames lasting 1–65535 ms each')
        if not 0 <= repeats <= 65535:
            raise ValueError('Aseprite tags support at most 65535 repeats')
        binary = find_aseprite_binary()
        if binary is None:
            raise ValueError('Aseprite not found. Set ASEPRITE_BIN to the local executable.')
        timeline = dict(width=size[0], height=size[1], durations=durations, tag=tag, repeats=repeats, repaired=repaired)
        (stage / 'timeline.json').write_text(json.dumps(timeline, ensure_ascii=False), encoding='utf8')
        result = subprocess.run([str(binary), '-b', '--script-param', f'root={stage}', '--script',
                                 str(Path(__file__).with_suffix('.lua'))], capture_output=True)
        sprite = stage / 'sprite.aseprite'
        if result.returncode or not sprite.is_file():
            detail = (result.stderr or result.stdout).decode('utf8', errors='replace').strip()
            raise RuntimeError(f'Aseprite import failed: {detail or result.returncode}')
        # Publish atomically without ever overwriting a concurrent creator.
        out.hardlink_to(sprite)
    return dict(out=str(out), size=size, frames=len(durations), durationMs=ends[-1], tag=tag)
