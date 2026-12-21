import { element } from '../v33/lobby';
import type { Page } from './lobby';

export async function connect(onFailure: () => void) {
  const status = element('status');
  let page: Page, failed = false;
  let pending = Promise.resolve();
  function fail() {
    failed = true;
    onFailure();
    const error = element('error');
    error.hidden = false;
    error.textContent = '未能保存。请确认本机服务正在运行，关闭其他试玩页后刷新读取上次存档。';
    status.textContent = '未同步';
  }
  async function load(init?: RequestInit) {
    const response = await fetch('/api', init);
    if (!response.ok) throw Error(`Arcade HTTP ${response.status}`);
    page = await response.json();
  }
  await load().catch(fail);
  if (failed) return;
  status.textContent = '本机自动保存';
  function send(command: object) {
    status.textContent = '保存中';
    pending = pending.then(async () => {
      if (failed) return;
      const body = JSON.stringify({ ...command, build: page.build, revision: page.revision });
      await load({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: body.length < 60000 });
      status.textContent = '已保存';
    }).catch(fail);
    return pending;
  }
  return { send, get page() { return page; }, get failed() { return failed; }, flush: () => pending,
    game: (id: string) => page.groups.flatMap(g => g.games).find(g => g.id === id)! };
}
