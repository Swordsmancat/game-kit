/** Persistent, loopback-only NDJSON sessions for the local game-kit CLI. */
import { once } from 'node:events';
import { connect, createServer, type Socket } from 'node:net';
import { CONSOLE_PROTOCOL_VERSION, type ConsoleResponse } from '@game-kit/plugin-dev-console/pure';
import type { DispatchRequest, GameCliDispatcher } from './dispatcher';

const LOOPBACK = '127.0.0.1';
const REQUEST_BYTES = 1024 * 1024;
const RESPONSE_BYTES = 16 * REQUEST_BYTES;
const TIMEOUT_MS = 30_000;

export interface LocalDaemonHandle {
  readonly host: string;
  readonly port: number;
  close(): Promise<void>;
}

class FrameError extends Error {}

/** Decode split UTF-8 sequences, and bound individual lines even when no newline arrives. */
async function* frames(socket: Socket, limit: number): AsyncGenerator<string> {
  socket.setEncoding('utf8');
  let pending = '';
  let bytes = 0;
  for await (const chunk of socket.iterator({ destroyOnReturn: false })) {
    let offset = 0;
    while (offset < chunk.length) {
      const newline = chunk.indexOf('\n', offset);
      const part = chunk.slice(offset, newline === -1 ? chunk.length : newline);
      bytes += Buffer.byteLength(part);
      if (bytes > limit) throw new FrameError(`Daemon line exceeds ${limit} bytes`);
      pending += part;
      if (newline === -1) break;
      const line = pending.trim();
      pending = '';
      bytes = 0;
      if (line) yield line;
      offset = newline + 1;
    }
  }
  if (pending.trim()) throw new FrameError('Incomplete daemon line: expected newline');
}

function failure(message: string, requestId = 'daemon-parse-error', code: 'INVALID_PLAN' | 'INTERNAL_ERROR' = 'INVALID_PLAN'): string {
  const response: ConsoleResponse = {
    protocolVersion: CONSOLE_PROTOCOL_VERSION, requestId, ok: false, error: { code, message },
  };
  return JSON.stringify(response);
}

function dispatchLine(dispatcher: GameCliDispatcher, line: string): string {
  let request: Omit<DispatchRequest, 'artifactDir'> & { artifactDir?: string };
  try {
    request = JSON.parse(line);
  } catch (err) {
    return failure(err instanceof Error ? err.message : String(err));
  }
  if (typeof request?.command !== 'string' || !request.command.trim() ||
      (request.requestId !== undefined && typeof request.requestId !== 'string')) {
    return failure('Expected a command and optional string requestId');
  }
  // The server's dispatcher owns the artifact root. Clients never choose a filesystem path.
  delete request.artifactDir;
  try {
    const response = JSON.stringify(dispatcher.dispatch(request));
    if (Buffer.byteLength(response) > RESPONSE_BYTES) {
      return failure(`Daemon response exceeds ${RESPONSE_BYTES} bytes`, request.requestId, 'INTERNAL_ERROR');
    }
    return response;
  } catch (err) {
    return failure(err instanceof Error ? err.message : String(err), request.requestId, 'INTERNAL_ERROR');
  }
}

async function serve(socket: Socket, dispatcher: GameCliDispatcher): Promise<void> {
  try {
    for await (const line of frames(socket, REQUEST_BYTES)) {
      if (!socket.write(`${dispatchLine(dispatcher, line)}\n`)) await once(socket, 'drain');
    }
    socket.end();
  } catch (err) {
    if (err instanceof FrameError) socket.end(`${failure(err.message)}\n`);
    else socket.destroy(); // A failed connection must not bring down the other sessions.
  }
}

export async function startLocalDaemon(
  dispatcher: GameCliDispatcher,
  port = 0,
): Promise<LocalDaemonHandle> {
  if (!Number.isInteger(port)) throw new TypeError('Daemon port must be an integer');
  const clients = new Set<Socket>();
  const server = createServer({ allowHalfOpen: true }, (socket) => {
    clients.add(socket);
    socket.once('close', () => clients.delete(socket));
    socket.on('error', () => socket.destroy());
    socket.setTimeout(TIMEOUT_MS, () => socket.destroy());
    void serve(socket, dispatcher);
  });
  server.listen(port, LOOPBACK);
  await once(server, 'listening');
  const address = server.address();
  return {
    host: LOOPBACK,
    port: typeof address === 'object' && address ? address.port : port,
    close: async () => {
      const closed = once(server, 'close');
      server.close();
      for (const socket of clients) socket.destroy();
      await closed;
    },
  };
}

export async function sendDaemonRequest(
  port: number,
  req: DispatchRequest,
  host = LOOPBACK,
  timeoutMs = TIMEOUT_MS,
): Promise<ConsoleResponse> {
  if (host !== LOOPBACK && host !== 'localhost') throw new Error('Daemon connections must use loopback');
  const line = JSON.stringify(req);
  if (Buffer.byteLength(line) > REQUEST_BYTES) throw new FrameError(`Daemon request exceeds ${REQUEST_BYTES} bytes`);
  const socket = connect({ host: LOOPBACK, port });
  const timeout = setTimeout(() => {
    socket.destroy(Object.assign(new Error('Daemon request timed out'), { code: 'ETIMEDOUT' }));
  }, timeoutMs);
  try {
    socket.write(`${line}\n`);
    for await (const response of frames(socket, RESPONSE_BYTES)) {
      const parsed: ConsoleResponse = JSON.parse(response);
      if (parsed?.protocolVersion !== CONSOLE_PROTOCOL_VERSION || typeof parsed.ok !== 'boolean' ||
          typeof parsed.requestId !== 'string') {
        throw new FrameError('Invalid daemon response');
      }
      return parsed;
    }
    throw new FrameError('Daemon closed before sending a response');
  } finally {
    clearTimeout(timeout);
    socket.destroy();
  }
}
