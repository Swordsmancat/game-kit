// Client for a single, already assigned mailbox. No access to the rest of a panel.
import { existsSync, renameSync, watch } from 'node:fs';
import { join, resolve } from 'node:path';
import { readJson, saveJson } from './evidence.mjs';
import { receipt } from './persona-protocol.mjs';

export function mailbox(directory, actual) {
  const dir = resolve(directory);
  const input = join(dir, 'request.json');
  let current, last;
  function readRequest() {
    if (!existsSync(input)) return;
    let request;
    try { request = readJson(input); }
    catch (error) { if (error.code === 'ENOENT') return; throw error; }
    if (request.requestId === last) return;
    receipt({ runtime: actual }, request.requested);
    if (request.frame) request.frame = join(dir, 'current.png');
    return request;
  }
  async function next(timeoutMs = 30000) {
    if (current) return current;
    return new Promise((ok, fail) => {
      const events = watch(dir, check);
      const timer = setTimeout(() => finish(new Error('下一帧尚未到达，请使用 next() 继续，勿重发操作')), timeoutMs);
      function finish(error) {
        clearTimeout(timer);
        events.close();
        if (error) fail(error);
        else ok(current);
      }
      function check() {
        try { if ((current = readRequest())) finish(); }
        catch (error) { finish(error); }
      }
      events.once('error', finish);
      check();
    });
  }
  function send(body, usage) {
    if (!current) throw new Error('先读取当前请求，不重发已交操作');
    const { requestId, requested, role, remainingBudget } = current;
    const payload = role === 'play' || !role ? body : { result: body };
    if (payload.action?.kind === 'wheel' && ('x' in payload.action || 'y' in payload.action)) {
      throw new Error('滚轮只传 dx、dy；定位时先单独 move');
    }
    if (remainingBudget === 0 && (payload.action || payload.stopReason)) throw new Error('预算用尽，仅提交 previous');
    const meta = receipt({ runtime: actual, usage }, requested);
    const temp = join(dir, 'response.tmp');
    saveJson(temp, { ...payload, requestId, ...meta });
    renameSync(temp, join(dir, 'response.json'));
    last = requestId;
    current = undefined;
  }
  return { next, send, async step(body, usage) {
    if (current?.role !== 'play' || body.stopReason || !current.remainingBudget) throw new Error('step 只用于继续试玩，结束时请用 send');
    send(body, usage);
    return next();
  } };
}
