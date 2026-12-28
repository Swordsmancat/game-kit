"""Local ComfyUI Klein drafts and XPixel conversion. Never contacts a hosted inference API."""
from __future__ import annotations

import argparse
import asyncio
import json
from pathlib import Path
import subprocess
import sys

from art_comfy import HOME, PYTHON, PORT, download, execute, offline_env, serve, upload


def build_graph(text: str, width: int, height: int, seed: int, references: list[str]) -> dict:
    """Stock Flux2 distilled workflow, including optional image conditioning."""
    nodes = {}

    def add(kind, **inputs):
        key = str(len(nodes) + 1)
        nodes[key] = {'class_type': kind, 'inputs': inputs}
        return [key, 0]

    model = add('UNETLoader', unet_name='flux-2-klein-4b.safetensors', weight_dtype='default')
    clip = add('CLIPLoader', clip_name='qwen_3_4b_fp4_flux2.safetensors', type='flux2', device='default')
    vae = add('VAELoader', vae_name='flux2-vae.safetensors')
    cond = add('CLIPTextEncode', clip=clip, text=text)
    for filename in references:
        image = add('LoadImage', image=filename)
        image = add('ImageScaleToTotalPixels', image=image, upscale_method='lanczos', megapixels=0.7, resolution_steps=16)
        cond = add('ReferenceLatent', conditioning=cond, latent=add('VAEEncode', pixels=image, vae=vae))
    samples = add('SamplerCustomAdvanced', noise=add('RandomNoise', noise_seed=seed),
                  guider=add('BasicGuider', model=model, conditioning=cond),
                  sampler=add('KSamplerSelect', sampler_name='euler'),
                  sigmas=add('Flux2Scheduler', steps=4, width=width, height=height),
                  latent_image=add('EmptyFlux2LatentImage', width=width, height=height, batch_size=1))
    add('SaveImage', images=add('VAEDecode', samples=samples, vae=vae), filename_prefix='game-kit/draft')
    return nodes


async def generate(args):
    import aiohttp
    async with aiohttp.ClientSession(f'http://127.0.0.1:{args.port}') as session:
        refs = [await upload(session, source) for source in args.reference]
        graph = build_graph(args.prompt, args.width, args.height, args.seed, refs)
        _, outputs = await execute(session, graph)
        png = await download(session, outputs[str(len(graph))][0])
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_bytes(png)
        args.out.with_suffix('.workflow.json').write_text(json.dumps(graph, indent=2, ensure_ascii=False), encoding='utf8')
        print(args.out)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--port', type=int, default=PORT, help='local ComfyUI port')
    modes = ap.add_subparsers(dest='mode', required=True)
    modes.add_parser('serve', help='Start isolated ComfyUI on loopback')
    gen = modes.add_parser('generate', help='Render an original concept or edit using local references')
    gen.add_argument('prompt')
    gen.add_argument('--reference', type=Path, action='append', default=[])
    gen.add_argument('--width', type=int, default=1024)
    gen.add_argument('--height', type=int, default=1024)
    pix = modes.add_parser('pixelate', help='Apply XPixel offline to one image')
    pix.add_argument('image', type=Path)
    pix.add_argument('--size', type=int, default=96, help='target long side 12–96, adjusted by XPixel grid and area caps')
    pix.add_argument('--outline', type=int, choices=(1, 2, 3), default=2)
    for mode in (gen, pix):
        mode.add_argument('--seed', type=int, default=42)
        mode.add_argument('--out', type=Path, required=True)
    args = ap.parse_args()
    if not PYTHON.is_file():
        ap.error(f'Missing isolated Python at {PYTHON}. Set GAME_KIT_ART_HOME to the installation directory.')
    if args.mode == 'serve':
        return serve(args.port)
    args.out = args.out.resolve()
    if args.out.suffix.lower() != '.png':
        ap.error('Use a .png output')
    if args.mode == 'pixelate':
        if not 12 <= args.size <= 96 or args.out == args.image.resolve():
            ap.error('XPixel needs a size of 12–96 and a separate output file')
        weights = HOME / 'weights/xpixel'
        return subprocess.call([str(PYTHON), '-m', 'xpixel.cli', str(args.image.resolve()), '-o', str(args.out),
                                '--size', str(args.size), '--outline', str(args.outline), '--seed', str(args.seed),
                                '--lora', str(weights / 'flux2_pixel_lora_v8_5_1.safetensors'),
                                '--prompt-cache', str(weights / 'prompt_cache_128.pt'), '--local-files-only'], cwd=HOME, env=offline_env())
    if any(n < 64 or n % 16 for n in (args.width, args.height)):
        ap.error('Width and height must be multiples of 16 and at least 64')
    if any(args.out == path.resolve() for path in args.reference):
        ap.error('Keep the original reference and use a different output file')
    if Path(sys.executable).resolve() != PYTHON.resolve():
        return subprocess.call([str(PYTHON), str(Path(__file__).resolve()), *sys.argv[1:]], env=offline_env())
    asyncio.run(generate(args))
    return 0


if __name__ == '__main__':
    sys.exit(main())
