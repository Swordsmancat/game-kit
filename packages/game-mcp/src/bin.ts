import { createInterface } from 'node:readline';
import { createGameCliDispatcher, loadBuiltinGameAdapters } from '@game-kit/game-cli';
import { createGameMcpServer, type JsonRpcRequest } from './server';

const dispatcher = createGameCliDispatcher({
  adapters: loadBuiltinGameAdapters(),
  defaultArtifactDir: 'test-results/game-kit',
});
const server = createGameMcpServer(dispatcher);

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const req = JSON.parse(trimmed) as JsonRpcRequest;
    const res = server.handleRequest(req);
    process.stdout.write(`${JSON.stringify(res)}\n`);
  } catch (err) {
    process.stdout.write(
      `${JSON.stringify({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: err instanceof Error ? err.message : 'Parse error' },
      })}\n`,
    );
  }
});
