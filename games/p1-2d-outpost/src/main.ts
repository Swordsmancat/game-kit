import { createGameHost, createSettingsStore } from '@game-kit/core';
import {
  createDevWorkbench,
  createReproInspectorSurface,
} from '@game-kit/plugin-dev-workbench';
import { createI18nPlugin, I18N_SERVICE } from '@game-kit/plugin-i18n';
import {
  createMetaProfilePlugin,
  META_PROFILE_SERVICE,
  type MetaProfileService,
  type MetaProfileState,
} from '@game-kit/plugin-meta-profile';
import {
  createEventPlaybackQueue,
  createRuntimePlugin,
  createVersionedSaveStore,
  RUNTIME_SERVICE,
  type ReproRecord,
  type RuntimeService,
} from '@game-kit/plugin-runtime';
import { createUiCorePlugin, UI_CORE_SERVICE } from '@game-kit/plugin-ui-core';
import {
  applyOutpostAction,
  createInitialOutpostState,
  validateOutpostState,
  type OutpostAction,
  type OutpostDomainEvent,
  type OutpostState,
} from './core/outpostState';
import { createRealtimeStressState, stepRealtimeStress, type RealtimeStressState } from './core/realtimeStress';
import {
  CONTENT_VERSION,
  GAME_APP_ID,
  GAME_VERSION,
  META_PROFILE_STORAGE_KEY,
  RUN_SAVE_STORAGE_KEY,
  SAVE_FORMAT_VERSION,
  SETTINGS_STORAGE_KEY,
} from './gameConfig';

interface OutpostSettings {
  readonly language: 'zh-CN' | 'en-US';
  readonly longTextMode: boolean;
}

interface OutpostMetaProfile extends MetaProfileState<'first_settlement', 'shop_hint'> {
  readonly completedRuns: number;
  readonly totalMetaTokens: number;
}

const EN_MESSAGES: Readonly<Record<string, string>> = {
  'app.title': 'P1 2D Outpost Slice',
  'app.subtitle': 'Strategy loop + realtime stress scene + unified repro',
  'btn.lang': '中文',
  'btn.longtext': 'Toggle Long Text',
  'btn.modal': 'Open Modal',
  'btn.stress': 'Realtime Stress Scene',
  'btn.strategy': 'Strategy Scene',
  'btn.save_exit': 'Save & Exit',
  'btn.continue': 'Continue Saved Run',
  'btn.skip_anim': 'Skip Animation',
  'btn.settle': 'Settle Run',
  'btn.restart': 'Restart Run',
  'item.compass': 'Relic Compass (15g)',
  'item.flask': 'Ember Flask (20g)',
  'item.plate': 'Aegis Plate (25g)',
  'event.convoy': 'Supply Convoy Arrived (+18g, -1 Hull)',
  'copy.long':
    'Long-text localization resilience verification banner: Expedition logistics and arcane relic inventory must wrap cleanly without overflowing or occluding primary controls across narrow and wide viewports.',
};

const settingsStore = createSettingsStore<OutpostSettings>({
  key: SETTINGS_STORAGE_KEY,
  defaults: () => ({ language: 'zh-CN', longTextMode: false }),
  sanitize: (raw, base) => ({
    language: raw.language === 'en-US' || raw.language === 'zh-CN' ? raw.language : base.language,
    longTextMode: typeof raw.longTextMode === 'boolean' ? raw.longTextMode : base.longTextMode,
  }),
});

const defaultMetaProfile = (): OutpostMetaProfile => ({
  completedRuns: 0,
  totalMetaTokens: 0,
  achievements: [],
  seenHints: [],
});

const parseMetaProfile = (raw: string): OutpostMetaProfile | null => {
  try {
    const p = JSON.parse(raw) as Partial<OutpostMetaProfile>;
    if (!p || typeof p.completedRuns !== 'number' || typeof p.totalMetaTokens !== 'number') return null;
    return {
      completedRuns: p.completedRuns,
      totalMetaTokens: p.totalMetaTokens,
      achievements: Array.isArray(p.achievements) ? p.achievements : [],
      seenHints: Array.isArray(p.seenHints) ? p.seenHints : [],
    };
  } catch {
    return null;
  }
};

/** Unified P1 repro sample: item bagged mid-animation then exited. */
export const DEFAULT_OUTPOST_REPRO: ReproRecord<
  OutpostState,
  OutpostAction,
  { readonly phase: string; readonly bagCount: number; readonly gold: number }
> = {
  gameVersion: GAME_VERSION,
  contentVersion: CONTENT_VERSION,
  sceneId: 'outpost-strategy',
  seed: 101,
  initialState: createInitialOutpostState(101),
  steps: [
    { input: { kind: 'choose_opening', doctrine: 'merchant' } },
    { input: { kind: 'buy_item', itemId: 'relic-compass' } },
  ],
  checkpoints: [
    { stepIndex: 1, value: { phase: 'playing', bagCount: 0, gold: 40 } },
    { stepIndex: 2, value: { phase: 'playing', bagCount: 1, gold: 25 } },
  ],
};

type OutpostIntent = 'move_up' | 'move_down' | 'move_left' | 'move_right' | 'confirm' | 'cancel';

async function boot(): Promise<void> {
  const root = document.querySelector<HTMLElement>('#app');
  if (!root) throw new Error('Missing #app');

  // Dev-only workbench mount (`?repro=outpost-buy`) is compile-time stripped in production builds.
  if (import.meta.env.DEV) {
    const workbench = createDevWorkbench({
      enabled: true,
      surfaces: [
        createReproInspectorSurface({
          id: 'outpost-buy',
          title: '2D Outpost Bag-Item Repro',
          defaultRecord: DEFAULT_OUTPOST_REPRO,
          reducer: (state, action) => applyOutpostAction(state, action).state,
          extractCheckpoint: (s) => ({ phase: s.phase, bagCount: s.bag.length, gold: s.gold }),
          mountTargetScene: (container, replay) => {
            const p = document.createElement('p');
            p.dataset.testid = 'repro-scene-bag';
            p.textContent = `Restored bag: ${replay.finalState.bag.join(', ')}`;
            container.replaceChildren(p);
          },
        }),
      ],
    });
    const wbMatch = await workbench.tryMount(root);
    if (wbMatch.matched) return;
  }

  let settings = settingsStore.load();
  const host = createGameHost({ appId: GAME_APP_ID })
    .use(
      createI18nPlugin({
        sourceLocale: 'zh-CN',
        defaultLocale: settings.language,
        supportedLocales: ['zh-CN', 'en-US'] as const,
        messages: { 'en-US': EN_MESSAGES },
      }),
    )
    .use(createUiCorePlugin())
    .use(
      createMetaProfilePlugin<OutpostMetaProfile, { completedRuns: number }, 'first_settlement', 'shop_hint'>({
        key: META_PROFILE_STORAGE_KEY,
        defaults: defaultMetaProfile,
        parse: parseMetaProfile,
        serialize: (p) => JSON.stringify(p),
        achievements: [
          {
            id: 'first_settlement',
            name: 'First Outpost Settled',
            condition: 'Complete 1 run',
            test: (ctx) => ctx.completedRuns >= 1,
          },
        ],
      }),
    )
    .use(
      createRuntimePlugin<OutpostIntent>({
        bindings: {
          KeyW: 'move_up',
          ArrowUp: 'move_up',
          KeyS: 'move_down',
          ArrowDown: 'move_down',
          KeyA: 'move_left',
          ArrowLeft: 'move_left',
          KeyD: 'move_right',
          ArrowRight: 'move_right',
          Enter: 'confirm',
          Escape: 'cancel',
        },
        clock: { stepMs: 1000 / 60, maxCatchUpSteps: 5 },
      }),
    );

  await host.start();
  const i18n = host.require(I18N_SERVICE);
  const ui = host.require(UI_CORE_SERVICE);
  const meta = host.require(META_PROFILE_SERVICE) as unknown as MetaProfileService<
    OutpostMetaProfile,
    { completedRuns: number },
    'first_settlement',
    'shop_hint'
  >;
  const runtime = host.require(RUNTIME_SERVICE) as unknown as RuntimeService<OutpostIntent>;

  const saveStore = createVersionedSaveStore<OutpostState>({
    key: RUN_SAVE_STORAGE_KEY,
    formatVersion: SAVE_FORMAT_VERSION,
    gameVersion: GAME_VERSION,
    contentVersion: CONTENT_VERSION,
    validate: validateOutpostState,
    getStorage: () => host.storage,
  });

  const playback = createEventPlaybackQueue<OutpostDomainEvent>();
  let activeView: 'strategy' | 'stress' | 'exited' = 'strategy';
  let modalOpen = false;
  let closeModalLayer: (() => void) | null = null;
  let lastToast = '';
  let gameIntentHits = 0;
  let modalIntentHits = 0;
  let savedBanner = '';
  let audioUnlocked = false;
  let blurCount = 0;
  let focusCount = 0;
  let storageAvailable = Boolean(host.storage);
  let audioCtx: AudioContext | null = null;

  const unlockAudio = (): void => {
    if (audioUnlocked) return;
    try {
      const AudioCtor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) {
        audioCtx ??= new AudioCtor();
        void audioCtx.resume().catch(() => {});
      }
      audioUnlocked = true;
    } catch {
      // AudioContext unavailable in restricted environments; keep gameplay unblocked.
    }
  };
  window.addEventListener('pointerdown', unlockAudio, { passive: true });
  window.addEventListener('keydown', unlockAudio, { passive: true });

  const initialLoad = saveStore.load();
  let state: OutpostState = initialLoad.state ?? createInitialOutpostState(101);
  let stressState: RealtimeStressState = createRealtimeStressState(2026, 120);
  let stressCanvas: HTMLCanvasElement | null = null;

  runtime.input.pushLayer({
    id: 'gameplay',
    onIntent: (intent) => {
      if (intent === 'confirm') {
        gameIntentHits += 1;
        render();
      }
    },
  });

  window.addEventListener('keydown', (e) => {
    runtime.input.pressDevice(e.code, e.repeat);
  });
  window.addEventListener('keyup', (e) => {
    runtime.input.releaseDevice(e.code);
  });
  window.addEventListener('blur', () => {
    blurCount += 1;
    runtime.input.blur();
    runtime.clock.onBlur();
    render();
  });
  window.addEventListener('focus', () => {
    focusCount += 1;
    render();
  });

  const openModal = (): void => {
    if (modalOpen) return;
    modalOpen = true;
    closeModalLayer = runtime.input.pushLayer({
      id: 'confirm-modal',
      exclusive: true,
      onIntent: (intent) => {
        modalIntentHits += 1;
        if (intent === 'cancel') closeModal();
        else render();
      },
    });
    render();
  };

  const closeModal = (): void => {
    if (!modalOpen) return;
    modalOpen = false;
    closeModalLayer?.();
    closeModalLayer = null;
    render();
  };

  const dispatch = (action: OutpostAction): void => {
    const outcome = applyOutpostAction(state, action);
    if (outcome.state === state && outcome.events.length === 0) return;
    state = outcome.state;
    saveStore.save(state);

    for (const ev of outcome.events) {
      if (ev.kind === 'item_bagged') {
        // Intentionally long presentation animation (1200ms) so tests can exit mid-animation or skip.
        playback.enqueue(ev, 1200);
        lastToast = `Animating bag: ${ev.itemId}`;
      } else if (ev.kind === 'run_settled') {
        meta.update((cur) => ({
          ...cur,
          completedRuns: cur.completedRuns + 1,
          totalMetaTokens: cur.totalMetaTokens + ev.metaTokens,
        }));
        void meta.settleAchievements({ completedRuns: meta.getProfile().completedRuns });
        playback.enqueue(ev, 800);
      }
    }
    render();
  };

  const drawStressCanvas = (): void => {
    if (!stressCanvas) return;
    const ctx = stressCanvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#0b1220';
    ctx.fillRect(0, 0, stressState.width, stressState.height);
    ctx.fillStyle = '#4ea8de';
    for (const sp of stressState.sprites) {
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffd166';
    for (const p of stressState.particles) {
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    ctx.fillStyle = '#80ffdb';
    ctx.beginPath();
    ctx.arc(stressState.playerX, stressState.playerY, stressState.playerRadius, 0, Math.PI * 2);
    ctx.fill();
  };

  const render = (): void => {
    const metaProfile = meta.getProfile();
    const debugPayload = JSON.stringify(
      {
        view: activeView,
        locale: i18n.getLocale(),
        phase: state.phase,
        turn: state.turn,
        gold: state.gold,
        hull: state.hull,
        score: state.score,
        bag: state.bag,
        pendingAnimCount: playback.pendingCount,
        modalOpen,
        gameIntentHits,
        modalIntentHits,
        metaCompletedRuns: metaProfile.completedRuns,
        metaTokens: metaProfile.totalMetaTokens,
        stressTick: stressState.tick,
        stressCollisions: stressState.collisionCount,
        audioUnlocked,
        blurCount,
        focusCount,
        storageAvailable,
      },
      null,
      2,
    );

    const toolbar = ui.el(
      'div',
      { class: 'toolbar' },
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
          testId: 'btn-longtext',
          onClick: () => {
            settings = settingsStore.update({ longTextMode: !settings.longTextMode });
            render();
          },
        },
        i18n.t('btn.longtext', '长文本测试'),
      ),
      ui.button({ testId: 'btn-open-modal', onClick: openModal }, i18n.t('btn.modal', '打开弹窗')),
      ui.button(
        {
          testId: 'btn-skip-anim',
          onClick: () => {
            const skipped = playback.skipAll();
            if (skipped.length > 0) lastToast = `Skipped ${skipped.length} animation(s)`;
            render();
          },
        },
        i18n.t('btn.skip_anim', '跳过动画'),
      ),
      ui.button(
        {
          testId: 'btn-toggle-stress',
          onClick: () => {
            activeView = activeView === 'stress' ? 'strategy' : 'stress';
            render();
          },
        },
        activeView === 'stress' ? i18n.t('btn.strategy', '返回策略') : i18n.t('btn.stress', '实时压力场景'),
      ),
      ui.button(
        {
          testId: 'btn-save-exit',
          onClick: () => {
            saveStore.save(state);
            playback.clear();
            savedBanner = 'Saved';
            activeView = 'exited';
            render();
          },
        },
        i18n.t('btn.save_exit', '保存并退出'),
      ),
    );

    let body: HTMLElement;
    if (activeView === 'exited') {
      body = ui.el(
        'div',
        { class: 'panel', testId: 'exited-panel' },
        ui.el('p', null, savedBanner || 'Exited'),
        ui.button(
          {
            testId: 'btn-continue',
            onClick: () => {
              const loaded = saveStore.load();
              if (loaded.state) state = loaded.state;
              activeView = 'strategy';
              render();
            },
          },
          i18n.t('btn.continue', '继续上次进度'),
        ),
      );
    } else if (activeView === 'stress') {
      const canvas = document.createElement('canvas');
      canvas.width = stressState.width;
      canvas.height = stressState.height;
      canvas.dataset.testid = 'stress-canvas';
      stressCanvas = canvas;
      body = ui.el(
        'div',
        { class: 'panel', testId: 'stress-panel' },
        ui.el('p', null, `120 sprites · tick=${stressState.tick} · collisions=${stressState.collisionCount}`),
        ui.el(
          'div',
          { class: 'actions-row' },
          ui.button(
            {
              testId: 'btn-stress-pause',
              onClick: () => {
                if (runtime.clock.paused) runtime.clock.resume();
                else runtime.clock.pause();
                render();
              },
            },
            runtime.clock.paused ? 'Resume' : 'Pause',
          ),
        ),
        canvas,
      );
      drawStressCanvas();
    } else {
      stressCanvas = null;
      body = ui.el(
        'div',
        { class: 'panel', testId: 'strategy-panel' },
        ui.el(
          'div',
          { class: 'stats-row' },
          ui.el('span', { class: 'badge', testId: 'stat-phase' }, `Phase: ${state.phase}`),
          ui.el('span', { class: 'badge', testId: 'stat-turn' }, `Turn ${state.turn}/${state.maxTurns}`),
          ui.el('span', { class: 'badge', testId: 'stat-gold' }, `Gold ${state.gold}`),
          ui.el('span', { class: 'badge', testId: 'stat-score' }, `Score ${state.score}`),
          ui.el('span', { class: 'badge', testId: 'stat-bag' }, `Bag (${state.bag.length}): ${state.bag.join(', ') || '-'}`),
          ui.el('span', { class: 'badge', testId: 'stat-meta' }, `Meta Runs ${metaProfile.completedRuns} · Tokens ${metaProfile.totalMetaTokens}`),
        ),
        settings.longTextMode
          ? ui.el(
              'p',
              { class: 'long-text', testId: 'long-text-banner' },
              i18n.t(
                'copy.long',
                '超长本地化文案与边界压测横幅：远征补给线、遗物背包与多回合策略决策面板必须在任意视口下正确换行且绝不遮挡主操作按钮。',
              ),
            )
          : null,
        lastToast ? ui.el('p', { testId: 'playback-toast' }, `${lastToast} (pending=${playback.pendingCount})`) : null,
        state.phase === 'opening'
          ? ui.el(
              'div',
              { class: 'actions-row', testId: 'opening-choices' },
              ui.button({ testId: 'btn-open-merchant', onClick: () => dispatch({ kind: 'choose_opening', doctrine: 'merchant' }) }, 'Merchant (+20g)'),
              ui.button({ testId: 'btn-open-engineer', onClick: () => dispatch({ kind: 'choose_opening', doctrine: 'engineer' }) }, 'Engineer (+4 Hull)'),
              ui.button({ testId: 'btn-open-alchemist', onClick: () => dispatch({ kind: 'choose_opening', doctrine: 'alchemist' }) }, 'Alchemist (+Vial)'),
            )
          : null,
        state.phase === 'playing' && !state.activeEvent
          ? ui.el(
              'div',
              { class: 'actions-row', testId: 'turn-actions' },
              ui.button({ testId: 'btn-harvest', onClick: () => dispatch({ kind: 'decide', decision: 'harvest' }) }, 'Harvest'),
              ui.button({ testId: 'btn-scout', onClick: () => dispatch({ kind: 'decide', decision: 'scout' }) }, 'Scout'),
              ui.button({ testId: 'btn-fortify', onClick: () => dispatch({ kind: 'decide', decision: 'fortify' }) }, 'Fortify'),
              ui.button({ testId: 'btn-settle', onClick: () => dispatch({ kind: 'settle' }) }, i18n.t('btn.settle', '立即结算')),
            )
          : null,
        state.phase === 'playing' && state.activeEvent
          ? ui.el(
              'div',
              { class: 'actions-row', testId: 'event-actions' },
              ui.el('span', null, i18n.t(state.activeEvent.titleKey, '补给车队事件 (+18 金币, -1 船体)')),
              ui.button({ testId: 'btn-event-accept', onClick: () => dispatch({ kind: 'resolve_event', accept: true }) }, 'Accept'),
              ui.button({ testId: 'btn-event-decline', onClick: () => dispatch({ kind: 'resolve_event', accept: false }) }, 'Decline'),
            )
          : null,
        state.phase === 'playing'
          ? ui.el(
              'div',
              { class: 'actions-row', testId: 'shop-row' },
              ...state.shop.map((offer) =>
                ui.button(
                  {
                    testId: `btn-buy-${offer.id}`,
                    disabled: offer.sold || state.gold < offer.cost,
                    onClick: () => dispatch({ kind: 'buy_item', itemId: offer.id }),
                  },
                  `${i18n.t(offer.nameKey, offer.id)} ${offer.sold ? '[SOLD]' : ''}`,
                ),
              ),
            )
          : null,
        state.phase === 'settled'
          ? ui.el(
              'div',
              { class: 'actions-row', testId: 'settled-actions' },
              ui.button({ testId: 'btn-restart', onClick: () => dispatch({ kind: 'restart', seed: 101 }) }, i18n.t('btn.restart', '重开一局')),
            )
          : null,
      );
    }

    const modalEl = modalOpen
      ? ui.el(
          'div',
          { class: 'modal-backdrop', testId: 'exclusive-modal' },
          ui.el(
            'div',
            { class: 'modal-card' },
            ui.el('h2', null, 'Exclusive Modal'),
            ui.el('p', null, 'Input is captured here until closed.'),
            ui.button({ testId: 'btn-close-modal', onClick: closeModal }, 'Close'),
          ),
        )
      : null;

    const main = ui.el(
      'main',
      { testId: 'outpost-main' },
      ui.el('h1', { testId: 'outpost-title' }, i18n.t('app.title', 'P1 2D 远征切片')),
      toolbar,
      body,
      ui.el('pre', { testId: 'outpost-debug' }, debugPayload),
      modalEl,
    );
    main.dataset.sceneReady = 'true';
    root.replaceChildren(main);
  };

  let lastTs = performance.now();
  const tickLoop = (now: number): void => {
    const dtMs = now - lastTs;
    lastTs = now;
    const finished = playback.tick(dtMs);
    if (finished.length > 0) {
      lastToast = `Finished ${finished[finished.length - 1]!.kind}`;
      render();
    }
    if (activeView === 'stress') {
      const moveX =
        (runtime.input.isIntentHeld('move_right', 'gameplay') ? 1 : 0) -
        (runtime.input.isIntentHeld('move_left', 'gameplay') ? 1 : 0);
      const moveY =
        (runtime.input.isIntentHeld('move_down', 'gameplay') ? 1 : 0) -
        (runtime.input.isIntentHeld('move_up', 'gameplay') ? 1 : 0);
      const res = runtime.clock.advance(dtMs, (_step, stepSec) => {
        stressState = stepRealtimeStress(stressState, { moveX, moveY }, stepSec);
      });
      if (res.stepsExecuted > 0) drawStressCanvas();
    }
    requestAnimationFrame(tickLoop);
  };

  render();
  requestAnimationFrame(tickLoop);
}

void boot();
