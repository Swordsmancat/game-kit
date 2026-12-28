"""Local H3Anim FL2VA graph and original-order, 24 fps sprite exports."""
from __future__ import annotations

import json
import math
import os
from pathlib import Path
from struct import pack

WEIGHTS = {
    'diffusion_models': 'minimax_h3_fl2va_pruned_fp8_scaled.safetensors',
    'text_encoders': 'qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors',
    'vae': 'minimax_h3_video_vae_int8_convrot.safetensors',
    'loras': 'minimax_h3_fl2v_turbo_8step_v1.0_comfyui_bf16.safetensors',
}
_MOTION = {
    'run': 'Run in place facing the original direction. Alternate long strides, ground contact, '
           'push-off and brief flight. Keep the hips horizontally centered throughout.',
    'idle': 'Idle in the original stance with a subtle breathing cycle and gentle weight shift. '
            'Keep the feet planted and return to the starting pose.',
    'attack': 'Perform a single attack in the facing direction. Wind up, strike decisively, '
              'follow through, then recover to the initial stance. No opponent or added effects.',
}
ACTIONS = tuple(_MOTION)
_FPS = 24
_RAW = '3'
_RGBA = '6'


def build_graph(image: str, prefix: str, *, action: str, prompt: str, seed: int,
                width: int, height: int, frames: int) -> dict:
    """SaveImage 3 returns decoded frames and 6 returns the corresponding matted frames."""
    if action not in ACTIONS:
        raise ValueError(f'Unknown H3Anim action {action!r}. Choose from {", ".join(ACTIONS)}.')
    # Reject off-grid requests before H3Anim silently rounds the canvas or duration.
    if any(not 256 <= n <= 16384 or n % 32 for n in (width, height)):
        raise ValueError('H3Anim width and height must be multiples of 32 from 256 through 16384.')
    if not 5 <= frames <= 3600 or frames % 17 != 5:
        raise ValueError('H3Anim requires 5 + 17k frames (5, 22, 39, 56, 73, ... up to 3592).')

    config = {
        'unet_name': WEIGHTS['diffusion_models'], 'clip_name': WEIGHTS['text_encoders'],
        'video_vae_name': WEIGHTS['vae'], 'lora_name': WEIGHTS['loras'], 'lora_strength': 1.0,
        'mode': 'Image to Video (FL2VA)', 'prompt_preset': 'Custom (Use Prompt Box)',
        'style_preset': 'Match Reference (Auto)', 'backdrop_preset': 'White Studio (#FFFFFF)',
        'prompt': ' '.join(filter(None, (
            _MOTION[action], prompt.strip(),
            'One continuous locked-off shot. Preserve the reference design, style, proportions '
            'and equipment. Keep the entire character and equipment visible with white margin '
            'on all sides. Constant scale and lighting. Plain white background, no shadows. Silent.',
        ))),
        'action_tag': action, 'loop_lock': True, 'hard_loop_fl2va': True,
        'width': width, 'height': height, 'duration_sec': frames / _FPS,
        'exact_frames_override': frames, 'fps': _FPS, 'seed': seed,
        'steps': 8, 'sampler_name': 'res_multistep', 'scheduler': 'simple', 'sparse_attention': 'none',
        'bg_mode': 'auto_border', 'key_tolerance': 0.15, 'edge_softness': 0.15,
        'spill_suppression': 0.8, 'protect_interior': True, 'alpha_erode_px': 0,
        # Without a Studio sequence the node keeps every decoded frame in order.
        'stabilize_mode': 'none (original framing)', 'seam_blend_frames': 0,
    }
    return {
        '1': {'class_type': 'LoadImage', 'inputs': {'image': image}},
        '2': {'class_type': 'H3AnimOneNode', 'inputs': {
            'first_frame': ['1', 0], 'config_json': json.dumps(config, ensure_ascii=False),
        }},
        _RAW: {'class_type': 'SaveImage', 'inputs': {'images': ['2', 5], 'filename_prefix': f'{prefix}/raw'}},
        # H3Anim emits opacity. ComfyUI's JoinImageWithAlpha expects transparency.
        '4': {'class_type': 'InvertMask', 'inputs': {'mask': ['2', 1]}},
        '5': {'class_type': 'JoinImageWithAlpha', 'inputs': {'image': ['2', 0], 'alpha': ['4', 0]}},
        _RGBA: {'class_type': 'SaveImage', 'inputs': {'images': ['5', 0], 'filename_prefix': f'{prefix}/rgba'}},
    }


def _save_apng(target: Path, frames: list[Path], loop: bool) -> None:
    """Reuse SaveImage's compressed PNG data, retaining even identical consecutive frames."""
    from PIL.PngImagePlugin import ChunkStream, putchunk

    # APNG uses full-canvas SOURCE frames. fcTL and fdAT share one sequence counter.
    with target.open('wb') as out:
        sequence = 0
        for index, path in enumerate(frames):
            with path.open('rb') as src, ChunkStream(src) as chunks:
                signature = src.read(8)
                while True:
                    kind, _, length = chunks.read()
                    data = src.read(length)
                    chunks.crc(kind, data)
                    if kind == b'IHDR':
                        if index == 0:
                            header = data
                            out.write(signature)
                            putchunk(out, kind, header)
                            putchunk(out, b'acTL', pack('>II', len(frames), 0 if loop else 1))
                        elif data != header:
                            raise ValueError(f'Inconsistent H3Anim PNG format in {path}')
                        putchunk(out, b'fcTL', pack('>I', sequence), data[:8],
                                 pack('>IIHHBB', 0, 0, 1, _FPS, 0, 0))
                        sequence += 1
                    elif kind == b'IDAT':
                        if index == 0:
                            putchunk(out, kind, data)
                        else:
                            putchunk(out, b'fdAT', pack('>I', sequence), data)
                            sequence += 1
                    elif kind == b'IEND':
                        break
        putchunk(out, b'IEND')


def export_motion(directory: Path, outputs: dict[str, list[Path]], *, action: str) -> dict:
    """Keep the downloaded originals and index both sequences relative to atlas.json."""
    from PIL import Image

    raw, rgba = outputs.get(_RAW, []), outputs.get(_RGBA, [])
    count = len(rgba)
    if count < 2 or len(raw) != count:
        raise ValueError(f'Expected matching H3Anim sequences, got {len(raw)} raw and {count} RGBA frames.')
    directory.mkdir(parents=True, exist_ok=True)
    with Image.open(rgba[0]) as first:
        width, height = first.size
    columns = math.ceil(math.sqrt(count))
    rows = math.ceil(count / columns)
    sheet = Image.new('RGBA', (columns * width, rows * height))
    frames = []
    for index, (original, path) in enumerate(zip(raw, rgba)):
        x, y = index % columns * width, index // columns * height
        with Image.open(path) as frame:
            if frame.mode != 'RGBA' or frame.size != (width, height):
                raise ValueError(f'Expected a {width}x{height} RGBA frame at {path}')
            sheet.paste(frame, (x, y))
        frames.append({
            'index': index, 'source_frame': index,
            'raw': Path(os.path.relpath(original, directory)).as_posix(),
            'rgba': Path(os.path.relpath(path, directory)).as_posix(),
            'rect': {'x': x, 'y': y, 'w': width, 'h': height},
        })
    meta = {
        'action': action, 'frames': count, 'fps': _FPS, 'loop': action != 'attack',
        'result': 'result.png', 'sheet': 'sheet.png', 'atlas': 'atlas.json',
        'columns': columns, 'rows': rows, 'cell_width': width, 'cell_height': height,
        'sheet_width': sheet.width, 'sheet_height': sheet.height,
        'credit': 'AI-generated · Powered by MiniMax H3',
        'license': 'https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/LICENSE',
        'plugin': 'https://github.com/Ercelcan/Comfyui-H3Anim', 'plugin_license': 'Apache-2.0',
    }
    _save_apng(directory / meta['result'], rgba, meta['loop'])
    sheet.save(directory / meta['sheet'])
    (directory / meta['atlas']).write_text(
        json.dumps({'meta': meta, 'frames': frames}, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    return meta
