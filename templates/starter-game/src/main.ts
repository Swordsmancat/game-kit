import {
  DEFAULT_RESOLUTION,
  DEFAULT_WINDOW_MODE,
  clampInt,
  createGameHost,
  createSettingsStore,
  normalizeResolution,
  normalizeWindowMode,
  readBoolean,
  type DisplayPrefs,
} from '@game-kit/core';
import { createI18nPlugin, I18N_SERVICE } from '@game-kit/plugin-i18n';
import { createSteamRendererPlugin, STEAM_SERVICE } from '@game-kit/plugin-steam/renderer';
import { createUiCorePlugin, UI_CORE_SERVICE } from '@game-kit/plugin-ui-core';
import { applyAction, type GameAction } from './core/actions';
import { createInitialState, parseStarterGameState, type StarterGameState } from './core/state';
import { GAME_APP_ID, SAVE_STORAGE_KEY, SETTINGS_STORAGE_KEY } from './gameConfig';

interface StarterSettings extends DisplayPrefs {
  readonly language: 'zh-CN' | 'en-US';
  readonly masterVolume: number;
  readonly muted: boolean;
}

const EN_MESSAGES: Readonly<Record<string, string>> = {
  'app.title': 'Game Kit Starter',
  'app.subtitle': 'Pure core state + opt-in plugin host',
  'hud.turn': 'Turn {n}',
  'hud.score': 'Score {n}',
  'hud.gold': 'Gold {n}',
  'btn.roll': 'Roll Turn',
  'btn.reset': 'Reset',
  'btn.mute': 'Mute',
  'btn.unmute': 'Unmute',
  'btn.lang': '中文',
  'btn.fullscreen': 'Fullscreen',
  'btn.windowed': 'Windowed',
  'btn.reconnect': 'Reconnect Steam',
};

const settingsStore = createSettingsStore<StarterSettings>({
  key: SETTINGS_STORAGE_KEY,
  defaults: () => ({
    language: 'zh-CN',
    masterVolume: 80,
    muted: false,
    windowMode: DEFAULT_WINDOW_MODE,
    resolution: { ...DEFAULT_RESOLUTION },
  }),
  sanitize: (raw, base) => ({
    language: raw.language === 'en-US' || raw.language === 'zh-CN' ? raw.language : base.language,
    masterVolume: clampInt(raw.masterVolume, 0, 100, base.masterVolume),
    muted: readBoolean(raw.muted, base.muted),
    windowMode: normalizeWindowMode(raw.windowMode) ?? base.windowMode,
    resolution: normalizeResolution(raw.resolution) ?? { ...base.resolution },
  }),
});

async function boot(): Promise<void> {
  const root = document.querySelector<HTMLElement>('#app');
  if (!root) throw new Error('Missing #app mount point');

  let settings = settingsStore.load();

  // Compose only the plugins this game needs:
  const host = createGameHost({ appId: GAME_APP_ID })
    .use(
      createI18nPlugin({
        sourceLocale: 'zh-CN',
        defaultLocale: settings.language,
        supportedLocales: ['zh-CN', 'en-US'] as const,
        aliases: { zh: 'zh-CN', cn: 'zh-CN', en: 'en-US' },
        messages: { 'en-US': EN_MESSAGES },
      }),
    )
    .use(createUiCorePlugin())
    .use(createSteamRendererPlugin());

  await host.start();

  const i18n = host.require(I18N_SERVICE);
  const ui = host.require(UI_CORE_SERVICE);
  const steam = host.require(STEAM_SERVICE);

  const loadSavedState = (): StarterGameState => {
    const raw = host.storage?.getItem(SAVE_STORAGE_KEY);
    if (!raw) return createInitialState(42);
    return parseStarterGameState(raw) ?? createInitialState(42);
  };

  const persistGameState = (state: StarterGameState): void => {
    try {
      host.storage?.setItem(SAVE_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Keep playing in memory if storage is unavailable.
    }
  };

  let gameState: StarterGameState = loadSavedState();
  let actionEventCount = 0;
  let displayChangeCount = 0;
  const bootNonce = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const dispatch = (action: GameAction): void => {
    const outcome = applyAction(gameState, action);
    gameState = outcome.state;
    actionEventCount += outcome.events.length;
    persistGameState(gameState);
    render();
  };

  const unsubDisplay = host.hostBridge?.display?.onChanged((nextDisplay) => {
    displayChangeCount += 1;
    settings = { ...settings, ...nextDisplay };
    render();
  });
  window.addEventListener('beforeunload', () => {
    unsubDisplay?.();
  });

  const render = (): void => {
    const steamStatus = steam.getStatus();
    const stateJson = JSON.stringify(
      {
        channel: host.hostBridge?.channel ?? 'web',
        locale: i18n.getLocale(),
        plugins: host.listPlugins(),
        bootNonce,
        actionEventCount,
        displayChangeCount,
        gameState,
        settings,
        steam: steamStatus,
      },
      null,
      2,
    );

    const view = ui.el(
      'main',
      { testId: 'starter-main' },
      ui.el('h1', { testId: 'starter-title' }, i18n.t('app.title', 'Game Kit 启动模板')),
      ui.el('p', null, i18n.t('app.subtitle', '纯核心状态机 + 按需插件宿主示范')),
      ui.el(
        'div',
        { class: 'stats-row', testId: 'starter-stats' },
        ui.el('span', { testId: 'stat-turn' }, i18n.t('hud.turn', '第 {n} 回合', { n: gameState.turn })),
        ' · ',
        ui.el('span', { testId: 'stat-score' }, i18n.t('hud.score', '积分 {n}', { n: gameState.score })),
        ' · ',
        ui.el('span', { testId: 'stat-gold' }, i18n.t('hud.gold', '金币 {n}', { n: gameState.gold })),
      ),
      ui.el(
        'div',
        { class: 'actions-row' },
        ui.button({ testId: 'btn-roll', onClick: () => dispatch({ kind: 'roll' }) }, i18n.t('btn.roll', '执行回合')),
        ui.button(
          { testId: 'btn-reset', onClick: () => dispatch({ kind: 'reset', seed: 42 }) },
          i18n.t('btn.reset', '重置'),
        ),
        ui.button(
          {
            testId: 'btn-mute',
            pressed: settings.muted,
            onClick: () => {
              settings = settingsStore.update({ muted: !settings.muted });
              render();
            },
          },
          settings.muted ? i18n.t('btn.unmute', '取消静音') : i18n.t('btn.mute', '静音'),
        ),
        ui.button(
          {
            testId: 'btn-lang',
            onClick: () => {
              const nextLang = settings.language === 'zh-CN' ? 'en-US' : 'zh-CN';
              settings = settingsStore.update({ language: nextLang });
              i18n.setLocale(nextLang);
              render();
            },
          },
          i18n.t('btn.lang', 'English'),
        ),
        ui.button(
          {
            testId: 'btn-fullscreen',
            disabled: !host.hostBridge?.display,
            onClick: () => {
              const nextMode = settings.windowMode === 'fullscreen' ? 'windowed' : 'fullscreen';
              void host.hostBridge?.display?.apply({ windowMode: nextMode });
            },
          },
          settings.windowMode === 'fullscreen'
            ? i18n.t('btn.windowed', '窗口化')
            : i18n.t('btn.fullscreen', '全屏'),
        ),
        ui.button(
          {
            testId: 'btn-steam-reconnect',
            disabled: !steamStatus || steamStatus.available,
            onClick: () => {
              void steam.reconnect().then(() => render());
            },
          },
          i18n.t('btn.reconnect', '重连 Steam'),
        ),
      ),
      ui.el('pre', { testId: 'starter-debug' }, stateJson),
    );

    root.replaceChildren(view);
  };

  render();
}

void boot();
