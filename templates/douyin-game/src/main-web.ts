import { Application } from 'pixi.js';
import { DOUYIN_GAME_CONFIG } from './gameConfig';
import { DouyinTemplateGame } from './game/DouyinTemplateGame';

async function bootstrapWeb(): Promise<void> {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  if (!canvas) {
    throw new Error('Missing #game-canvas element');
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const app = new Application();
  await app.init({
    canvas,
    width: DOUYIN_GAME_CONFIG.designWidth,
    height: DOUYIN_GAME_CONFIG.designHeight,
    backgroundColor: DOUYIN_GAME_CONFIG.backgroundColor,
    antialias: true,
    resolution: dpr,
    autoDensity: true,
  });

  const game = new DouyinTemplateGame(app);
  await game.start();

  const resize = (): void => {
    const scale = Math.min(
      window.innerWidth / DOUYIN_GAME_CONFIG.designWidth,
      window.innerHeight / DOUYIN_GAME_CONFIG.designHeight,
    );
    canvas.style.width = `${Math.floor(DOUYIN_GAME_CONFIG.designWidth * scale)}px`;
    canvas.style.height = `${Math.floor(DOUYIN_GAME_CONFIG.designHeight * scale)}px`;
  };
  window.addEventListener('resize', resize);
  resize();

  const mapCoords = (clientX: number, clientY: number): { x: number; y: number } => {
    const rect = canvas.getBoundingClientRect();
    const w = rect.width > 0 ? rect.width : 1;
    const h = rect.height > 0 ? rect.height : 1;
    return {
      x: ((clientX - rect.left) / w) * DOUYIN_GAME_CONFIG.designWidth,
      y: ((clientY - rect.top) / h) * DOUYIN_GAME_CONFIG.designHeight,
    };
  };

  let activePointerId: number | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    activePointerId = e.pointerId;
    const p = mapCoords(e.clientX, e.clientY);
    game.handlePointerDown(p.x, p.y);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (activePointerId !== e.pointerId) return;
    const p = mapCoords(e.clientX, e.clientY);
    game.handlePointerMove(p.x, p.y);
  });
  const endPointer = (): void => {
    if (activePointerId === null) return;
    activePointerId = null;
    game.handlePointerUp();
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  window.addEventListener('blur', endPointer);
}

void bootstrapWeb();
