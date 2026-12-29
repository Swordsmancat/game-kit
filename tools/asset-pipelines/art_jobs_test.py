"""Exercise real HTTP/WebSocket boundaries with a local deterministic ComfyUI protocol fixture."""
from argparse import ArgumentParser, Namespace
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import IsolatedAsyncioTestCase, main

from aiohttp import ClientSession, web
from aiohttp.test_utils import TestServer
from PIL import Image

import art_finish
import art_plan
from art_jobs import _process, new_run


class ReceiptTest(IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = self.job_dir = Path(directory.name).resolve()
        Image.new('RGBA', (9, 9), 'yellow').save(self.root / 'sample.png')
        self.item = dict(name='sample.png', attempts=[])
        self.record = dict(inputRoot=str(self.root), items=[self.item], settings=dict(
            model='flux2-klein', width=64, height=64, seed=2, prompt='test', strength=None))
        self.posts, self.history, self.pending = [], {}, []
        self.case = 'ok'
        app = web.Application()
        app.router.add_get('/ws', self.socket)
        app.router.add_post('/api/upload/image', self.upload)
        app.router.add_post('/api/prompt', self.prompt)
        app.router.add_get('/api/history/{job}', self.lookup)
        app.router.add_get('/api/queue', self.queue)
        app.router.add_get('/api/view', self.download)
        server = TestServer(app)
        await server.start_server()
        self.addAsyncCleanup(server.close)
        self.session = ClientSession(str(server.make_url('/')))
        self.addAsyncCleanup(self.session.close)

    async def run_item(self):
        await _process(self.session, self.root, self.record, 1, self.item, Namespace(retries=0, timeout=3))
        return self.item['attempts'][-1]['state']

    async def socket(self, request):
        ws = self.ws = web.WebSocketResponse()
        await ws.prepare(request)
        async for _ in ws:
            pass
        return ws

    async def upload(self, request):
        await request.read()
        if self.case == 'upload':
            raise web.HTTPServiceUnavailable()
        return web.json_response({'name': 'test.png'})

    async def prompt(self, request):
        payload = await request.json()
        job = payload['prompt_id']
        self.posts.append(job)
        self.receipt = json.loads((self.job_dir / 'run.json').read_text(encoding='utf8'))['items'][0]['attempts'][-1]
        key = next(k for k, v in payload['prompt'].items() if v['class_type'] == 'SaveImage')
        image = dict(filename='output.png', subfolder='', type='output')
        self.history[job] = dict(status={'completed': True}, outputs={key: {'images': [image]}})
        if self.case == 'ack':
            request.transport.close()
        elif self.case == 'socket':
            await self.ws.close()
        else:
            await self.ws.send_json(dict(type='executing', data=dict(prompt_id=job, node=None)))
        return web.json_response(dict(prompt_id=job))

    async def lookup(self, request):
        return web.json_response(self.history)

    async def queue(self, request):
        return web.json_response(dict(queue_pending=self.pending, queue_running=[]))

    async def download(self, request):
        if self.case == 'download':
            raise web.HTTPServiceUnavailable()
        return web.Response(body=(self.job_dir / '0001-1/reference.png').read_bytes())

    async def test_two_prompt_runs_restore_exact_transparent_canvas_without_regenerating_the_pilot(self):
        parser = ArgumentParser()
        commands = parser.add_subparsers()
        art_plan.register(commands)
        art_finish.register(commands)
        src = self.root / 'source'
        src.mkdir()
        plan = self.root / 'plan.json'
        inputs = {}
        for name, x in [('pet.png', 1), ('tree.png', 4)]:
            original = Image.new('RGBA', (11, 9))
            original.paste('navy', (x, 1, x + 5, 6))
            original.putpixel((x, 1), (255, 255, 255, 255))  # white contour touching the white plate
            original.save(src / name)
            inputs[name] = (src / name).read_bytes()
        args = parser.parse_args(['plan', str(src), '--pilot', 'tree.png', '--out', str(plan)])
        args.art_handler(args)
        data = json.loads(plan.read_text(encoding='utf8'))
        for entry in data['items']:
            entry['prompt'] = entry['name'].split('.')[0]
        plan.write_text(json.dumps(data), encoding='utf8')
        runs = []
        for key, name in [('pilot', 'tree.png'), ('rest', 'pet.png')]:
            config = dict(self.record['settings'], type='character')
            directory, record = new_run(plan, True, config, self.root / key, pixel_scale=5, **{key: True})
            directory.mkdir()
            runs.extend(['--run', str(directory)])
            row, = record['items']
            self.assertEqual(row['name'], name)
            # The loopback server returns this job's own upload as its image response.
            self.job_dir = directory
            await _process(self.session, directory, record, 1, row, Namespace(retries=0, timeout=3))
            self.assertEqual(row['status'], 'done')
            graph = json.loads((directory / '0001-1/workflow.json').read_text(encoding='utf8'))
            self.assertIn('test ' + name.split('.')[0], [n['inputs'].get('text') for n in graph.values()])
        review = self.root / 'finished'
        args = parser.parse_args(['finish', str(plan), *runs, '--out', str(review)])
        result = args.art_handler(args)
        self.assertEqual(result['failed'], [])
        for name, before in inputs.items():
            self.assertEqual((src / name).read_bytes(), before)
            with Image.open(src / name) as old, Image.open(review / 'sprites' / name) as new:
                self.assertEqual(new.size, old.size)
                self.assertEqual(new.getchannel('A').tobytes(), old.getchannel('A').tobytes())
                self.assertEqual(new.crop(old.getbbox()).tobytes(), old.crop(old.getbbox()).tobytes())
        (self.root / 'rest/0001-1/result.png').write_bytes(inputs['tree.png'])
        args.out = self.root / 'stale'
        self.assertEqual([r['name'] for r in args.art_handler(args)['failed']], ['pet.png'])
        self.assertEqual(len(self.posts), 2)

    async def test_submission_not_sent(self):
        self.case = 'upload'
        self.assertEqual(await self.run_item(), 'unsent')
        self.assertEqual(self.posts, [])
        self.case = 'ok'
        self.assertEqual(await self.run_item(), 'done')
        self.assertEqual(len(self.posts), 1)

    async def test_lost_receipt_then_queued_then_unknown(self):
        self.case = 'ack'
        self.assertEqual(await self.run_item(), 'unknown')
        self.assertEqual(self.receipt['promptId'], self.posts[0])
        history, self.history = self.history, {}
        self.pending = [[0, self.posts[0]]]
        self.assertEqual(await self.run_item(), 'submitted')
        self.pending = []
        self.assertEqual(await self.run_item(), 'unknown')
        self.history = history
        self.assertEqual(await self.run_item(), 'done')
        self.assertEqual(len(self.posts), 1)

    async def test_disconnect_then_failed_download(self):
        self.case = 'socket'
        self.assertEqual(await self.run_item(), 'submitted')
        (self.root / 'sample.png').unlink()
        self.case = 'download'
        self.assertEqual(await self.run_item(), 'downloading')
        self.case = 'ok'
        self.assertEqual(await self.run_item(), 'done')
        self.assertEqual(len(self.posts), 1)
        self.assertEqual((self.root / self.item['result']).read_bytes(), (self.root / '0001-1/reference.png').read_bytes())


if __name__ == '__main__':
    main()
