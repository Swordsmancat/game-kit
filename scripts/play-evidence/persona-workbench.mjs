// Only an explicit workbench URL opts in. Ordinary game URLs never receive a
// command. No game state, seed, action or restored snapshot is injected.
export async function resumeWorkbench(page, url) {
  if (url.searchParams.get('gameKitDev') !== '1') return;
  await page.waitForFunction(() => Boolean(window.__GAME_KIT_DEV__?.dispatch), null, { timeout: 5000 });
  await page.evaluate(async () => {
    const bridge = window.__GAME_KIT_DEV__;
    const info = await bridge.dispatch({ command: 'inspect' });
    if (!info.ok || typeof info.data.paused !== 'boolean') throw new Error('开发实机启动状态未知');
    if (info.data.paused && !(await bridge.dispatch({ command: 'resume' })).ok) throw new Error('开发实机无法恢复运行');
  });
}
