/**
 * Persistent NDJSON / local-IPC session daemon for warm sub-50ms multi-turn CLI invocations.
 * Uses a local loopback TCP socket bound strictly to 127.0.0.1 (cross-platform Windows/macOS/Linux).
 */
import { createServer, connect, type Server } from 'node:net';
import type { ConsoleResponse } from '@game-kit/plugin-dev-console/pure';
import type { DispatchRequest, GameCliDispatcher } from './dispatcher';

export interface LocalDaemonHandle {
  readonly host: string;
  readonly port: number;
  close(): Promise<void>;
}

export async function startLocalDaemon(
  dispatcher: GameCliDispatcher,
  port = 0,
): Promise<LocalDaemonHandle> {
  const server: Server = createServer((socket) => {
    socket.setEncoding('utf8');
    let buf = '';
    socket.on('data', (chunk: string) => {
      buf += chunk;
      let nl = buf.indexOf('\n');
      while (nl !== -1) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (line.length > 0) {
          try {
            const req = JSON.parse(line) as DispatchRequest;
            const res = dispatcher.dispatch(req);
            socket.write(`${JSON.stringify(res)}\n`);
          } catch (err) {
            const errRes: ConsoleResponse = {
              protocolVersion: 1,
              requestId: 'daemon-parse-error',
              ok: false,
              error: {
                code: 'INVALID_PLAN',
                message: err instanceof Error ? err.message : String(err),
              },
            };
            socket.write(`${JSON.stringify(errRes)}\n`);
          }
        }
        nl = buf.indexOf('\n');
      }
    });
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  const boundPort = typeof addr === 'object' && addr ? addr.port : port;

  return {
    host: '127.0.0.1',
    port: boundPort,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  };
}

export async function sendDaemonRequest(
  port: number,
  req: DispatchRequest,
  host = '127.0.0.1',
): Promise<ConsoleResponse> {
  return new Promise<ConsoleResponse>((resolve, reject) => {
    const socket = connect({ host, port }, () => {
      socket.write(`${JSON.stringify(req)}\n`);
    });
    socket.setEncoding('utf8');
    let buf = '';
    socket.on('data', (chunk: string) => {
      buf += chunk;
      const nl = buf.indexOf('\n');
      if (nl !== -1) {
        const line = buf.slice(0, nl).trim();
        socket.end();
        try {
          resolve(JSON.parse(line) as ConsoleResponse);
        } catch (err) {
          reject(err);
        }
      }
    });
    socket.once('error', reject);
  });
}
