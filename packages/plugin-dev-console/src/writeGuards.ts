/**
 * Idempotency and optimistic concurrency guards for ManagedSession writes.
 * Enforces a bounded FIFO cache so long-running sessions never grow memory unboundedly.
 */
import { CONSOLE_PROTOCOL_VERSION, type ConsoleError, type ConsoleResponse } from './protocol';
import type { ManagedSession } from './sessionTypes';

const MAX_REQUEST_CACHE_ENTRIES = 128;

export function makeResponse<TData>(partial: Omit<ConsoleResponse<TData>, 'protocolVersion'>): ConsoleResponse<TData> {
  return {
    protocolVersion: CONSOLE_PROTOCOL_VERSION,
    ...partial,
  };
}

export function errorResponse(
  requestId: string,
  error: ConsoleError,
  session?: string,
  revision?: number,
): ConsoleResponse<never> {
  return makeResponse({
    requestId,
    ok: false,
    session,
    revision,
    error,
  });
}

export function checkWriteGuards(
  s: ManagedSession,
  requestId: string,
  fingerprint: string,
  expectedRevision?: number,
): ConsoleResponse | null {
  const cached = s.requestCache.get(requestId);
  if (cached) {
    if (cached.fingerprint === fingerprint) return cached.response;
    return errorResponse(
      requestId,
      {
        code: 'REQUEST_CONFLICT',
        message: `requestId "${requestId}" already used on session "${s.id}" with different payload`,
      },
      s.id,
      s.revision,
    );
  }
  if (expectedRevision !== undefined && expectedRevision !== s.revision) {
    return errorResponse(
      requestId,
      {
        code: 'STALE_REVISION',
        message: `Expected revision ${expectedRevision}, but session "${s.id}" is at revision ${s.revision}`,
        expected: expectedRevision,
        actual: s.revision,
      },
      s.id,
      s.revision,
    );
  }
  return null;
}

export function cacheWrite(
  s: ManagedSession,
  requestId: string,
  fingerprint: string,
  response: ConsoleResponse,
): void {
  if (s.requestCache.size >= MAX_REQUEST_CACHE_ENTRIES && !s.requestCache.has(requestId)) {
    const oldestKey = s.requestCache.keys().next().value;
    if (oldestKey !== undefined) s.requestCache.delete(oldestKey);
  }
  s.requestCache.set(requestId, { fingerprint, response });
}
