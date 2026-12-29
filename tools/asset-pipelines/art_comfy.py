"""Local ComfyUI lifecycle and API used by both art entry points."""
from contextlib import asynccontextmanager, suppress
from pathlib import Path
import asyncio
import json
import os
import subprocess
import tempfile
import uuid

ROOT = Path(__file__).resolve().parents[2]
HOME = Path(os.environ.get('GAME_KIT_ART_HOME', ROOT / '.local/hd-pixel')).resolve()
PYTHON = HOME / ('env/Scripts/python.exe' if os.name == 'nt' else 'env/bin/python')
SERVER = HOME / 'ComfyUI-0.50.0'
MOTION_PLUGIN = 'Comfyui-H3Anim'
PORT = 8195


def offline_env():
    return dict(os.environ, HF_HOME=str(HOME / 'cache/hf'), HF_HUB_OFFLINE='1',
                PYTHONUTF8='1', PYTHONNOUSERSITE='1')


def server_command(port, *, motion=False, low_vram=False, workspace=None):
    for file in (PYTHON, SERVER / 'main.py'):
        if not file.is_file():
            raise FileNotFoundError(f'Missing {file}. Set GAME_KIT_ART_HOME to your local installation.')
    config = HOME / 'game-kit-models.yaml'
    if not config.exists():
        config.write_text('game_kit:\n  base_path: ./weights/split_files\n  diffusion_models: diffusion_models\n'
                          '  text_encoders: text_encoders\n  vae: vae\n', encoding='utf8')
    cmd = [str(PYTHON), 'main.py', '--listen', '127.0.0.1', '--port', str(port),
           '--extra-model-paths-config', str(config), '--disable-auto-launch',
           '--disable-all-custom-nodes', '--offline', '--disable-smart-memory']
    if motion:
        cmd.extend(['--whitelist-custom-nodes', MOTION_PLUGIN])
    if low_vram:
        cmd.extend(['--disable-dynamic-vram', '--lowvram', '--cache-none'])
    if workspace:
        for name in ('user', 'temp', 'input', 'output'):
            path = workspace / name
            path.mkdir()
            cmd.extend([f'--{name}-directory', str(path)])
    return cmd


def serve(port, **options):
    return subprocess.call(server_command(port, **options), cwd=SERVER, env=offline_env())


async def _stats(session):
    import aiohttp
    try:
        async with session.get('/api/system_stats', allow_redirects=False, timeout=8) as response:
            response.raise_for_status()
            stats = await response.json()
    except aiohttp.ClientConnectorError as exc:
        if isinstance(exc.os_error, ConnectionRefusedError):
            return None
        raise
    if '--offline' not in stats.get('system', {}).get('argv', []):
        raise RuntimeError('Expected an offline ComfyUI on this port. Choose another --port.')
    return stats['system']


@asynccontextmanager
async def local_server(port, log, *, motion=False, low_vram=False):
    """Reuse a foreground server. Clean up only a process started by this invocation."""
    import aiohttp
    async with aiohttp.ClientSession(f'http://127.0.0.1:{port}') as session:
        stats = await _stats(session)
        if stats:
            if low_vram and '--lowvram' not in stats['argv']:
                raise RuntimeError('Server already running without --low-vram. Use another --port.')
            yield session
            return
        with tempfile.TemporaryDirectory(prefix='gk-art-') as folder, log.open('ab') as stream:
            workspace = Path(folder)
            cmd = server_command(port, motion=motion, low_vram=low_vram, workspace=workspace)
            child = subprocess.Popen(cmd, cwd=SERVER, env=offline_env(), stdout=stream,
                                     stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL)
            try:
                async with asyncio.timeout(120):
                    while child.poll() is None:
                        if stats := await _stats(session):
                            if str(workspace / 'user') not in stats['argv']:
                                raise RuntimeError('Port claimed by another server. Choose another --port.')
                            break
                        await asyncio.sleep(0.5)
                    else:
                        raise RuntimeError(f'ComfyUI exited with {child.returncode}. See {log}')
                yield session
            finally:
                if child.poll() is None:
                    child.terminate()
                child.wait()


async def upload(session, source):
    import aiohttp
    with source.open('rb') as file:
        data = aiohttp.FormData()
        data.add_field('image', file, filename=f'{uuid.uuid4().hex}{source.suffix}')
        async with session.post('/api/upload/image', data=data, allow_redirects=False) as response:
            response.raise_for_status()
            return (await response.json())['name']


async def execute(session, graph, timeout=600, *, checkpoint=None):
    """Wait for this prompt only. History also covers cached nodes and multi-frame outputs."""
    import aiohttp
    client = uuid.uuid4().hex
    async with session.ws_connect('/ws', params={'clientId': client}, heartbeat=30) as ws:
        job = str(uuid.uuid4())
        if checkpoint:
            checkpoint(job, 'unknown')  # The connection can drop before the response arrives.
        payload = {'client_id': client, 'prompt_id': job, 'prompt': graph}
        async with session.post('/api/prompt', json=payload, allow_redirects=False) as response:
            if response.status != 200:
                if checkpoint and response.status == 400:
                    checkpoint(job, 'rejected')
                raise RuntimeError(f'ComfyUI rejected prompt: {(await response.text())[:1500]}')
            job = (await response.json())['prompt_id']
            if checkpoint:
                checkpoint(job, 'submitted')
        try:
            async with asyncio.timeout(timeout):
                async for message in ws:
                    if message.type != aiohttp.WSMsgType.TEXT:
                        continue
                    event = json.loads(message.data)
                    data = event.get('data', {})
                    if data.get('prompt_id') != job:
                        continue
                    if event['type'] in ('execution_interrupted', 'execution_error'):
                        if checkpoint:
                            checkpoint(job, 'failed')
                        raise RuntimeError(data.get('exception_message', event['type']))
                    if event['type'] == 'executing' and data['node'] is None:
                        break
                else:
                    raise ConnectionError(f'ComfyUI disconnected during {job}')
        except (TimeoutError, asyncio.CancelledError):
            # Target only this job on a shared foreground server.
            with suppress(aiohttp.ClientError, TimeoutError):
                await session.post('/api/queue', json={'delete': [job]}, timeout=3, allow_redirects=False)
                await session.post('/api/interrupt', json={'prompt_id': job}, timeout=3, allow_redirects=False)
            raise
    return job, await collect(session, graph, job, checkpoint)


async def collect(session, graph, job, checkpoint):
    """Reconcile a receipt without submitting anything, including on resume."""
    if str(uuid.UUID(job)) != job:
        raise ValueError('Invalid local prompt id')
    async with session.get(f'/api/history/{job}', allow_redirects=False) as response:
        response.raise_for_status()
        record = (await response.json()).get(job)
    if not record:
        async with session.get('/api/queue', allow_redirects=False) as response:
            response.raise_for_status()
            queue = await response.json()
        queued = any(row[1] == job for key in ('queue_pending', 'queue_running') for row in queue[key])
        if checkpoint:
            checkpoint(job, 'submitted' if queued else 'unknown')
        detail = 'still queued or running' if queued else 'outcome unknown on this server'
        raise RuntimeError(f'ComfyUI job {job}: {detail}. Check the original server and resume. No resubmission.')
    if not record['status']['completed']:
        if checkpoint:
            checkpoint(job, 'failed')
        raise RuntimeError(f'ComfyUI did not complete job {job}')
    if checkpoint:
        checkpoint(job, 'downloading')
    outputs = {}
    for key, node in graph.items():
        if node['class_type'] == 'SaveImage':
            images = record['outputs'].get(key, {}).get('images')
            if not images:
                raise RuntimeError(f'No frames returned for SaveImage {key} in {job}')
            outputs[key] = images
    return outputs


async def download(session, image):
    params = {key: image[key] for key in ('filename', 'subfolder', 'type')}
    async with session.get('/api/view', params=params, allow_redirects=False) as response:
        response.raise_for_status()
        data = await response.read()
    if not data.startswith(b'\x89PNG\r\n\x1a\n'):
        raise ValueError('ComfyUI did not return a PNG')
    return data
