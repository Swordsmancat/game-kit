"""Exercise real HTTP/WebSocket boundaries with a local deterministic ComfyUI protocol fixture."""
from argparse import Namespace
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import IsolatedAsyncioTestCase, main

from aiohttp import ClientSession, web
from aiohttp.test_utils import TestServer
from PIL import Image

from art_jobs import _process


class ReceiptTest(IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name).resolve()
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
        self.receipt = json.loads((self.root / 'run.json').read_text(encoding='utf8'))['items'][0]['attempts'][-1]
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
        return web.Response(body=(self.root / '0001-1/reference.png').read_bytes())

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
