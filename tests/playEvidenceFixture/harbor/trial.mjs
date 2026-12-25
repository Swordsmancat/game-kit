import { createSessionManager } from '@game-kit/plugin-dev-console/pure';
import { createLiveBridge } from '@game-kit/plugin-dev-workbench';
import { createGameDevAdapter } from './adapter.mjs';

const adapter = createGameDevAdapter();
const status = document.querySelector('output');
const params = new URLSearchParams(location.search);
const scene = params.get('scene');
const present = ({ stop, coins }) => { status.textContent = `${stop} ${coins}`; };
let play, restart;
if (scene === 'crossing') {
  const manager = createSessionManager();
  manager.registerAdapter(adapter);
  const session = 'trial';
  let generation = 0, steps = 0;
  play = kind => {
    const result = manager.executeInSession({ session, plan: { steps: [{ action: { kind } }] } });
    if (!result.ok) throw new Error(result.error.message);
    steps++;
    present(result.data.summary);
  };
  restart = () => {
    generation++;
    // Recreate from a real action, never from an injected winning state.
    const result = manager.executeInSession({ session, plan: { scenario: 'dock', seed: 101, steps: [{ action: { kind: 'board' } }] } });
    if (!result.ok) throw new Error(result.error.message);
    steps = 1;
    present(result.data.summary);
  };
  manager.startSession({ session, game: 'harbor' });
  restart();
  if (params.has('gameKitDev')) window.__GAME_KIT_DEV__ = {
    replayProgress: () => ({ generation, steps }),
    snapshot: () => ({ scene, camera: 'dock', speed: 1, save: 'private-test-sentinel' }),
    dispatch({ command }) {
      if (command !== 'replay.record') throw new Error('Read-only trial');
      return manager.recordRepro(session);
    },
  };
} else if (params.has('gameKitDev')) {
  const bridge = createLiveBridge({ adapter, present, setPaused(value) { document.body.dataset.paused = String(value); } });
  play = kind => bridge.dispatch({ kind });
}
document.addEventListener('click', event => {
  const kind = event.target.dataset.testid;
  if (kind === 'restart') return restart();
  if (kind === 'inspect') return;
  if (kind === 'express') {
    const img = new Image();
    img.src = './receipt.svg';
    document.body.append(img);
  }
  if (kind) play(kind);
});
