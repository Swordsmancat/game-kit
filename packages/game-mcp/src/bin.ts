import { createInterface } from 'node:readline';
import { createGameCliDispatcher, dispatchVisual, loadBuiltinGameAdapters } from '@game-kit/game-cli';
import { createGameMcpServer } from './server';

const dispatcher = createGameCliDispatcher({
  adapters: loadBuiltinGameAdapters(),
  allowContentWrites: process.env.GAME_KIT_CONTENT_WRITE === '1',
  defaultArtifactDir: 'test-results/game-kit',
});
const server = createGameMcpServer(dispatcher, dispatchVisual);

const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of lines) {
  if (!line.trim()) continue;
  let request: unknown;
  try {
    request = JSON.parse(line);
  } catch {
    process.stdout.write(`${JSON.stringify({
      jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' },
    })}\n`);
    continue;
  }
  const response = await server.handleRequestAsync(request);
  if (response) process.stdout.write(`${JSON.stringify(response)}\n`);
}
