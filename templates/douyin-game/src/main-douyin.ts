import { Application, DOMAdapter } from 'pixi.js';
import {
  bindDouyinTouchEvents,
  getDouyinGameViewport,
  initDouyinAdapter,
  installDouyinErrorReporter,
  registerEarlyLifecycle,
} from '@game-kit/plugin-douyin/runtime';
import { installDouyinPixiV8Adapter } from '@game-kit/plugin-douyin/pixi';
import { DOUYIN_GAME_CONFIG } from './gameConfig';
import { DouyinTemplateGame } from './game/DouyinTemplateGame';

// 1. Synchronously register tt.onShow at top-level boot (required for Douyin sidebar return)
registerEarlyLifecycle();
installDouyinErrorReporter();

// 2. Initialize bare-device DOM shims & PixiJS v8 DOMAdapter
const screenCanvas = initDouyinAdapter();
installDouyinPixiV8Adapter(DOMAdapter);

async function bootstrapDouyin(): Promise<void> {
  const app = new Application();
  await app.init({
    canvas: screenCanvas as unknown as HTMLCanvasElement,
    width: Number(screenCanvas['width']) || DOUYIN_GAME_CONFIG.designWidth,
    height: Number(screenCanvas['height']) || DOUYIN_GAME_CONFIG.designHeight,
    backgroundColor: DOUYIN_GAME_CONFIG.backgroundColor,
    preference: 'webgl',
    antialias: true,
    resolution: 1,
    autoDensity: false,
  });

  const viewport = getDouyinGameViewport(
    DOUYIN_GAME_CONFIG.designWidth,
    DOUYIN_GAME_CONFIG.designHeight,
  );
  app.stage.position.set(viewport.x * viewport.dpr, viewport.y * viewport.dpr);
  app.stage.scale.set(
    (viewport.width * viewport.dpr) / DOUYIN_GAME_CONFIG.designWidth,
    (viewport.height * viewport.dpr) / DOUYIN_GAME_CONFIG.designHeight,
  );

  const game = new DouyinTemplateGame(app);
  await game.start();

  bindDouyinTouchEvents(DOUYIN_GAME_CONFIG.designWidth, DOUYIN_GAME_CONFIG.designHeight, viewport, {
    onDown: (x, y) => game.handlePointerDown(x, y),
    onMove: (x, y) => game.handlePointerMove(x, y),
    onUp: () => game.handlePointerUp(),
  });
}

void bootstrapDouyin();
