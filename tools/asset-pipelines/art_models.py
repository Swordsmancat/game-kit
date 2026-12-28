"""Recipe IDs map to complete local ComfyUI weight sets, not just checkpoints."""
from dataclasses import dataclass

from art_comfy import HOME, SERVER, PYTHON, MOTION_PLUGIN
from art_motion import WEIGHTS
from hd_pixel import build_graph as klein_graph


@dataclass(frozen=True)
class Recipe:
    family: str
    weights: dict[str, str]
    steps: int
    cfg: float
    license: str


def krea(variant, steps, cfg):
    return Recipe('krea2', {
        'diffusion_models': f'krea2_{variant}_int8_convrot.safetensors',
        'text_encoders': 'qwen3vl_4b_fp8_scaled.safetensors', 'vae': 'qwen_image_vae.safetensors',
    }, steps, cfg, 'https://www.krea.ai/krea-2-licensing')


def pixel(checkpoint):
    return Recipe('m-pixel', {
        'checkpoints': checkpoint, 'loras': 'pixel_f2.safetensors',
        'vae': 'vae-ft-mse-840000-ema-pruned.safetensors',
    }, 24, 6.5, 'Check checkpoint, M_Pixel v3.0 and ft-MSE VAE licenses separately')


STILLS = {
    'krea2-turbo': krea('turbo', 8, 1.0),
    'krea2-raw': krea('raw', 52, 4.5),
    'flux2-klein': Recipe('klein', {
        'diffusion_models': 'flux-2-klein-4b.safetensors', 'text_encoders': 'qwen_3_4b_fp4_flux2.safetensors',
        'vae': 'flux2-vae.safetensors',
    }, 4, 1.0, 'https://huggingface.co/black-forest-labs/FLUX.2-klein-4B'),
    'm-pixel': pixel('dreamshaper_8.safetensors'),
    'm-pixel-aom': pixel('AOM3A1B_orangemixs.safetensors'),
    'm-pixel-counterfeit': pixel('Counterfeit-V2.5_fp16.safetensors'),
    'm-pixel-meina': pixel('MeinaMix-v11.safetensors'),
}
MODELS = {**STILLS, 'minimax-h3': Recipe('h3', WEIGHTS, 8, 1.0,
                                         'https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/LICENSE')}

PROMPTS = {
    'character': 'One full body game character, same identity, pose, outfit, proportions and viewing angle. '
                 'Clean silhouette, readable expression, precise hands and props, plain white background.',
    'scene': 'Game environment, preserve the camera, perspective, layout and playable boundaries. '
             'Coherent lighting, distinct foreground and quieter distance, no text or HUD.',
    'icon': 'One isolated inventory icon, same object, orientation and silhouette. '
            'Bold material shapes, legible at small size, plain white background, no frame or lettering.',
}


def inventory(model):
    recipe = MODELS[model]
    missing = []
    files = {}
    for key, filename in recipe.weights.items():
        choices = [SERVER / 'models' / key / filename]
        if key in ('diffusion_models', 'text_encoders', 'vae'):
            choices.append(HOME / 'weights/split_files' / key / filename)
        path = next((p for p in choices if p.is_file() and p.stat().st_size), None)
        if path:
            files[key] = {'file': str(path.relative_to(HOME)), 'bytes': path.stat().st_size}
        else:
            missing.append(f'{key}/{filename}')
    components = [PYTHON, SERVER / 'main.py']
    if recipe.family == 'h3':
        components.append(SERVER / 'custom_nodes' / MOTION_PLUGIN / '__init__.py')
    missing.extend(str(file.relative_to(HOME)) for file in components if not file.is_file())
    return {'id': model, 'operation': 'animate' if recipe.family == 'h3' else 'enhance/batch',
            'ready': not missing, 'missing': missing, 'files': files, 'license': recipe.license}


def still_graph(model, image, prefix, *, prompt, seed, width, height, strength):
    recipe = STILLS[model]
    if recipe.family == 'klein':
        graph = klein_graph(prompt, width, height, seed, [image])
        graph[str(len(graph))]['inputs']['filename_prefix'] = prefix
        return graph
    weights = recipe.weights
    graph = {}

    def node(kind, **inputs):
        key = str(len(graph) + 1)
        graph[key] = {'class_type': kind, 'inputs': inputs}
        return [key, 0]

    if recipe.family == 'krea2':
        net = node('UNETLoader', unet_name=weights['diffusion_models'], weight_dtype='default')
        clip = node('CLIPLoader', clip_name=weights['text_encoders'], type='krea2', device='default')
        sampler, scheduler = 'euler', 'simple'
    else:
        base = node('CheckpointLoaderSimple', ckpt_name=weights['checkpoints'])
        net = node('LoraLoader', model=base, clip=[base[0], 1], lora_name=weights['loras'],
                   strength_model=0.58, strength_clip=0.58)
        clip = node('CLIPSetLastLayer', clip=[net[0], 1], stop_at_clip_layer=-2)
        sampler, scheduler = 'dpmpp_2m', 'karras'
        prompt = 'pixel, pixel art, ' + prompt
    vae = node('VAELoader', vae_name=weights['vae'])
    positive = node('CLIPTextEncode', clip=clip, text=prompt)
    if recipe.cfg == 1:
        negative = node('ConditioningZeroOut', conditioning=positive)
    else:
        negative = node('CLIPTextEncode', clip=clip, text='watermark, text, low quality' if recipe.family == 'm-pixel' else '')
    latent = node('VAEEncode', vae=vae, pixels=node('LoadImage', image=image))
    samples = node('KSampler', model=net, seed=seed, steps=recipe.steps, cfg=recipe.cfg,
                   sampler_name=sampler, scheduler=scheduler, denoise=strength,
                   positive=positive, negative=negative, latent_image=latent)
    node('SaveImage', images=node('VAEDecode', samples=samples, vae=vae), filename_prefix=prefix)
    return graph
