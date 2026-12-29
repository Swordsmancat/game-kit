"""One local art run per directory. Only completed, independently stored pairs are compared."""
from datetime import datetime
from pathlib import Path
import asyncio
import json
import sys
import time
import uuid

from PIL import Image, ImageOps

from art_comfy import collect, local_server, upload, execute, download
from art_compare import compare
from art_grid import _sha
from art_plan import read_plan, select
from art_models import inventory, still_graph
from art_motion import build_graph, export_motion

RUNS = Path('.local/art')
EXTENSIONS = {'.png', '.webp', '.jpg', '.jpeg'}
FORMAT = 'game-kit/local-art/1'


def _save(directory, record):
    path = directory / f'.run-{uuid.uuid4().hex}.tmp'
    path.write_text(json.dumps(record, indent=2, ensure_ascii=False) + '\n', encoding='utf8')
    path.replace(directory / 'run.json')


def read_run(directory):
    if directory is None:
        directory = max((p.parent for p in RUNS.glob('*/run.json')), default=None)
        if directory is None:
            raise ValueError('No default run in .local/art. Supply the run directory if you used --out.')
    directory = directory.resolve()
    record = json.loads((directory / 'run.json').read_text(encoding='utf8'))
    if record.get('format') != FORMAT:
        raise ValueError('Not a gk:art run.json')
    return directory, record


def new_run(source, batch, config, out, *, pilot=False, rest=False, pixel_scale=None):
    root = source.resolve(strict=True)
    planned = batch and root.is_file() and root.suffix.lower() == '.json'
    if planned:
        if pixel_scale is not None and pixel_scale < 1:
            raise ValueError('--pixel-scale must be a positive integer')
        if config['type'] == 'scene':
            raise ValueError('Sprite plans are for isolated icons and characters, not scenes')
        root, plan = read_plan(root)
        config = dict(config, width=config['width'] or 512, height=config['height'] or 512, pixelScale=pixel_scale)
        items = [{k: v for k, v in item.items() if k in ('name', 'prompt', 'inputSha256')}
                 for item in select(plan, pilot, rest)]
    elif pilot or rest or pixel_scale is not None:
        raise ValueError('--pilot, --rest and --pixel-scale require a sprite plan JSON')
    elif batch:
        if not root.is_dir():
            raise ValueError('batch expects an image directory or sprite plan')
        runs = RUNS.resolve()
        files = sorted(p for p in root.rglob('*') if p.suffix.lower() in EXTENSIONS and p.is_file()
                       and not p.is_symlink() and not p.is_relative_to(runs))
        items = [dict(name=p.relative_to(root).as_posix()) for p in files]
    else:
        items = [dict(name=root.name)] if root.is_file() and root.suffix.lower() in EXTENSIONS else []
        root = root.parent
    if not items:
        raise ValueError('No PNG, JPEG or WebP images found')
    directory = (out or RUNS / (datetime.now().strftime('%Y%m%d-%H%M%S-%f') + '-' + config['model'])).resolve()
    if directory.exists():
        raise ValueError('Output already exists. Pick a new --out directory or use resume.')
    if batch and directory.is_relative_to(root) and not directory.is_relative_to(RUNS.resolve()) and not (planned and plan.get('singleFile')):
        raise ValueError('Choose --out outside the batch input directory')
    for item in items:
        item.update(status='pending', attempts=[])
    return directory, {'format': FORMAT, 'inputRoot': str(root), 'settings': config,
                       'model': inventory(config['model']), 'items': items}


def _target(size, config):
    if config['width'] is not None:
        return config['width'], config['height']
    longest = {'character': 1024, 'icon': 512, 'scene': 1280}[config['type']]
    scale = longest / max(size)
    return tuple(max(64, round(n * scale / 16) * 16) for n in size)


def _read_image(path):
    with Image.open(path) as image:
        if getattr(image, 'n_frames', 1) != 1:
            raise ValueError('Supply one reference frame, not an animation')
        image.load()
        ImageOps.exif_transpose(image, in_place=True)
        rgba = image.convert('RGBA')
        if not rgba.getbbox():
            raise ValueError('Empty transparent reference')
        return rgba


def _item_config(record, item):
    config = record['settings']
    detail = item.get('prompt', '').strip()
    return dict(config, prompt=f"{config['prompt']} {detail}") if detail else config


def _layout(size, config):
    target = _target(size, config)
    if 'pixelScale' not in config:
        return target, None
    scale = config['pixelScale'] or max(1, min(n // (m + 2) for n, m in zip(target, size)))
    if any(m * scale > n for n, m in zip(target, size)):
        raise ValueError(f'Sprite {size} at {scale}x will not fit {target}; refusing to crop')
    return target, scale


def preview(record):
    images, failed = [], []
    for item in record['items']:
        try:
            size = _read_image(_source(Path(record['inputRoot']), item)).size
            config = _item_config(record, item)
            target, scale = _layout(size, config)
            info = dict(name=item['name'], input=size, target=target)
            if scale:
                info.update(pixelScale=scale, prompt=config['prompt'])
            images.append(info)
        except (OSError, ValueError, Image.DecompressionBombError) as exc:
            failed.append({'name': item['name'], 'error': str(exc)})
    return {'model': record['model'], 'settings': record['settings'], 'images': images, 'failed': failed}


def _prepare(source, directory, config):
    rgba = _read_image(source)
    rgba.save(directory / 'source.png')
    # Remove invisible RGB. Allow room for limbs to extend when animating.
    target, pixel_scale = _layout(rgba.size, config)
    scale = pixel_scale or min(n / m for n, m in zip(target, rgba.size)) * (.82 if config.get('action') else 1)
    if scale != 1:
        method = Image.Resampling.NEAREST if pixel_scale else Image.Resampling.LANCZOS
        rgba = rgba.resize(tuple(max(1, round(n * scale)) for n in rgba.size), method)
    rgb = Image.new('RGB', target, 'white')
    rgb.paste(rgba, tuple((n - m) // 2 for n, m in zip(target, rgba.size)), rgba)
    rgb.save(directory / 'reference.png')
    return target, pixel_scale


async def _generate(session, folder, config, size, checkpoint, timeout):
    width, height = size
    inputs = {'seed': config['seed'], 'width': width, 'height': height, 'prompt': config['prompt']}
    name = await upload(session, folder / 'reference.png')
    prefix = 'game-kit/art/' + uuid.uuid4().hex
    if config.get('action'):
        graph = build_graph(name, prefix, action=config['action'], frames=config['frames'], **inputs)
    else:
        graph = still_graph(config['model'], name, prefix, strength=config['strength'], **inputs)
    (folder / 'workflow.json').write_text(json.dumps(graph, indent=2, ensure_ascii=False), encoding='utf8')
    _, outputs = await execute(session, graph, timeout, checkpoint=checkpoint)
    return outputs


async def _download(session, folder, config, attempt, outputs):
    if not config.get('action'):
        [image] = next(iter(outputs.values()))
        (folder / 'result.png').write_bytes(await download(session, image))
        return
    frames = {}
    for key, images in outputs.items():
        if not key.isdecimal():
            raise ValueError('Expected numeric motion output node id')
        if len(images) != config['frames']:
            raise ValueError(f'Expected {config["frames"]} frames at output {key}, got {len(images)}')
        paths = frames[key] = []
        for index, image in enumerate(images):
            path = folder / f'{key}-{index:04}.png'
            path.write_bytes(await download(session, image))
            paths.append(path)
    attempt['motion'] = export_motion(folder, frames, action=config['action'])


def _source(root, item):
    path = (root / item['name']).resolve(strict=True)
    if not path.is_relative_to(root) or path.suffix.lower() not in EXTENSIONS:
        raise ValueError('Invalid input path in run.json')
    if 'inputSha256' in item and _sha(path) != item['inputSha256']:
        raise ValueError('Original sprite changed; create a new plan')
    return path


async def _process(session, directory, record, index, item, args):
    import aiohttp
    for retry in range(args.retries + 1):
        start = time.monotonic()
        attempts = item['attempts']
        previous = attempts[-1] if attempts else {}
        recover = previous.get('state') in ('submitted', 'unknown', 'downloading') or (
            'state' not in previous and 'promptId' in previous)
        if recover:
            attempt = previous
            folder = directory / f'{index:04}-{len(attempts)}'
            if (attempt['folder'] != folder.name or folder.is_symlink() or folder.resolve() != folder
                    or any(p.is_symlink() or (p.is_file() and p.stat().st_nlink > 1) for p in folder.iterdir())):
                raise ValueError('Unsafe recovery directory')
        else:
            folder = directory / f'{index:04}-{len(attempts) + 1}'
            folder.mkdir()
            attempt = {'folder': folder.name, 'state': 'unsent'}
            attempts.append(attempt)
        item['status'] = 'pending'
        _save(directory, record)

        def checkpoint(job, state):
            attempt.update(promptId=job, state=state)
            _save(directory, record)

        try:
            config = _item_config(record, item)
            if recover:
                if _sha(folder / 'source.png') != attempt['sourceSha256']:
                    raise ValueError('Source snapshot changed. Cannot resume this prompt.')
                graph = json.loads((folder / 'workflow.json').read_text(encoding='utf8'))
                outputs = await collect(session, graph, attempt['promptId'], checkpoint)
            else:
                path = _source(Path(record['inputRoot']), item)
                size, scale = _prepare(path, folder, config)
                if scale:
                    attempt['pixelScale'] = scale
                attempt['size'] = size
                attempt['sourceSha256'] = _sha(folder / 'source.png')
                outputs = await _generate(session, folder, config, size, checkpoint, args.timeout)
            await _download(session, folder, config, attempt, outputs)
            if 'pixelScale' in attempt:
                attempt['resultSha256'] = _sha(folder / 'result.png')
            attempt.update(state='done')
            attempt.pop('error', None)
            item.update(status='done', source=f'{folder.name}/source.png', result=f'{folder.name}/result.png')
        except (aiohttp.ClientConnectionError, ConnectionError, TimeoutError) as exc:
            item['status'] = 'failed'
            attempt['error'] = str(exc) or type(exc).__name__
            if retry < args.retries:
                await asyncio.sleep(1 + retry)
                continue
        except (OSError, ValueError, RuntimeError, aiohttp.ClientError, Image.DecompressionBombError) as exc:
            item['status'] = 'failed'
            attempt['error'] = str(exc)
        finally:
            attempt['seconds'] = round(attempt.get('seconds', 0) + time.monotonic() - start, 3)
            _save(directory, record)
        break


def comparisons(directory, record):
    paths = compare(directory, record['items'])
    record['comparisons'] = paths
    _save(directory, record)
    return [str(directory / p) for p in paths]


async def process(directory, record, args):
    config = record['settings']
    items = record['items']
    pending = [(i, item) for i, item in enumerate(items, 1) if item['status'] != 'done']
    if pending:
        info = inventory(config['model'])
        if not info['ready']:
            raise ValueError('Missing local files: ' + ', '.join(info['missing']))
        if record['model']['files'] != info['files']:
            raise ValueError('Model files changed. Start a new run instead of mixing versions.')
        if args.command != 'resume':
            directory.mkdir(parents=True)
            _save(directory, record)
        print(f'Run: {directory}', file=sys.stderr, flush=True)
        motion = bool(config.get('action'))
        async with local_server(args.port, directory / 'comfy.log', motion=motion, low_vram=args.low_vram) as session:
            if motion:
                for cls in ('H3AnimOneNode', 'MiniMaxH3ImageToVideo'):
                    async with session.get(f'/api/object_info/{cls}', allow_redirects=False) as resp:
                        resp.raise_for_status()
                        if cls not in await resp.json():
                            raise RuntimeError(f'Missing {cls}. Run serve --motion, or use a free --port.')
            for i, item in pending:
                await _process(session, directory, record, i, item, args)
    failed = [{'name': it['name'], 'error': it['attempts'][-1]['error']} for it in items if it['status'] == 'failed']
    previews = comparisons(directory, record) if len(failed) < len(items) else []
    return {'run': str(directory), 'done': len(items) - len(failed), 'failed': failed,
            'skipped': len(items) - len(pending), 'comparisons': previews}
