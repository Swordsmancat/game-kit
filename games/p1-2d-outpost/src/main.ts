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
  RUNTIME_SERVICE,
  type ReproRecord,
  type RuntimeService,
} from '@game-kit/plugin-runtime';
import { createUiCorePlugin, UI_CORE_SERVICE } from '@game-kit/plugin-ui-core';
import { buildOutpostLocales } from './core/contentCatalog';
import {
  applyOutpostAction,
  createInitialOutpostState,
  type OutpostAction,
  type OutpostDomainEvent,
  type OutpostState,
} from './core/outpostState';
import { createRealtimeStressState, stepRealtimeStress, type RealtimeStressState } from './core/realtimeStress';
import { createOutpostSaveStore } from './core/saveMigration';
import {
  CONTENT_VERSION,
  GAME_APP_ID,
  GAME_VERSION,
  META_PROFILE_STORAGE_KEY,
  RUN_SAVE_STORAGE_KEY,
  SAVE_FORMAT_VERSION,
  SETTINGS_STORAGE_KEY,
} from './gameConfig';
import { renderOutpostView } from './ui/outpostView';

interface OutpostSettings {
  readonly language: 'zh-CN' | 'en-US';
  readonly longTextMode: boolean;
}

interface OutpostMetaProfile extends MetaProfileState<'first_settlement', 'shop_hint'> {
  readonly completedRuns: number;
  readonly totalMetaTokens: number;
  readonly appliedSettlementIds: readonly string[];
}

const CATALOG_LOCALES = buildOutpostLocales();
const EN_MESSAGES: Readonly<Record<string, string>> = {
  ...CATALOG_LOCALES['en-US'],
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
  appliedSettlementIds: [],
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
      appliedSettlementIds: Array.isArray(p.appliedSettlementIds) ? p.appliedSettlementIds : [],
      achievements: Array.isArray(p.achievements) ? p.achievements : [],
      seenHints: Array.isArray(p.seenHints) ? p.seenHints : [],
    };
  } catch {
    return null;
  }
};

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

  const saveStore = createOutpostSaveStore({
    key: RUN_SAVE_STORAGE_KEY,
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
  const storageAvailable = Boolean(host.storage);
  let audioCtx: AudioContext | null = null;

  const unlockAudio = (): void => {
    if (audioUnlocked) return;
    try {
      const AudioCtor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) {
        audioUnlocked = true;
        return;
      }
      audioCtx ??= new AudioCtor();
      if (audioCtx.state === 'running') {
        audioUnlocked = true;
        return;
      }
      void audioCtx
        .resume()
        .then(() => {
          if (audioCtx?.state === 'running') {
            audioUnlocked = true;
            render();
          }
        })
        .catch(() => {});
    } catch {
      // Keep gameplay unblocked if AudioContext is restricted.
    }
  };
  window.addEventListener('pointerdown', unlockAudio, { passive: true });
  window.addEventListener('keydown', unlockAudio, { passive: true });

  const initialLoad = saveStore.load();
  const saveStatus = initialLoad.status;
  let state: OutpostState =
    initialLoad.state ??
    createInitialOutpostState(101, { metaCompletedRuns: meta.getProfile().completedRuns });
  if (initialLoad.status === 'migrated') {
    saveStore.save(state);
  } else if (initialLoad.status === 'corrupt' || initialLoad.status === 'incompatible_future') {
    savedBanner = `Save protected (${initialLoad.status}): existing slot will not be overwritten.`;
  }

  let stressState: RealtimeStressState = createRealtimeStressState(2026, 120);
  let stressCanvas: HTMLCanvasElement | null = null;

  /** Idempotent cross-slot settlement: commits meta reward once per settlementId, then clears pending marker. */
  const reconcilePendingSettlement = (): void => {
    const pending = state.pendingSettlement;
    if (!pending) return;
    const profile = meta.getProfile();
    const alreadyApplied = profile.appliedSettlementIds.includes(pending.settlementId);
    let committed = alreadyApplied;
    if (!alreadyApplied) {
      committed = meta.update((cur) => ({
        ...cur,
        completedRuns: cur.completedRuns + 1,
        totalMetaTokens: cur.totalMetaTokens + pending.metaTokens,
        appliedSettlementIds: [...cur.appliedSettlementIds, pending.settlementId],
      }));
    }
    if (committed) {
      void meta.settleAchievements({ completedRuns: meta.getProfile().completedRuns });
      state = applyOutpostAction(state, { kind: 'confirm_settlement', settlementId: pending.settlementId }).state;
      saveStore.save(state);
    }
  };
  reconcilePendingSettlement();

  runtime.input.pushLayer({
    id: 'gameplay',
    onIntent: (intent) => {
      if (intent === 'confirm') {
        gameIntentHits += 1;
        render();
      }
    },
  });

  window.addEventListener('keydown', (e) => runtime.input.pressDevice(e.code, e.repeat));
  window.addEventListener('keyup', (e) => runtime.input.releaseDevice(e.code));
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
    const savedOk = saveStore.save(state);
    if (!savedOk && storageAvailable) {
      savedBanner = 'Warning: failed to persist run progress.';
    }
    for (const ev of outcome.events) {
      if (ev.kind === 'item_bagged') {
        playback.enqueue(ev, 1200);
        lastToast = `Animating bag: ${ev.itemId}`;
      } else if (ev.kind === 'run_settled') {
        reconcilePendingSettlement();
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
    renderOutpostView(
      root,
      ui,
      i18n,
      {
        activeView,
        state,
        stressState,
        locale: i18n.getLocale(),
        longTextMode: settings.longTextMode,
        pendingAnimCount: playback.pendingCount,
        modalOpen,
        clockPaused: runtime.clock.paused,
        lastToast,
        savedBanner,
        saveStatus,
        metaCompletedRuns: metaProfile.completedRuns,
        metaTokens: metaProfile.totalMetaTokens,
        gameIntentHits,
        modalIntentHits,
        audioUnlocked,
        blurCount,
        focusCount,
        storageAvailable,
        gameVersion: GAME_VERSION,
        contentVersion: CONTENT_VERSION,
        saveFormatVersion: SAVE_FORMAT_VERSION,
      },
      {
        onToggleLang: () => {
          const nextLang = settings.language === 'zh-CN' ? 'en-US' : 'zh-CN';
          settings = settingsStore.update({ language: nextLang });
          i18n.setLocale(nextLang);
          render();
        },
        onToggleLongText: () => {
          settings = settingsStore.update({ longTextMode: !settings.longTextMode });
          render();
        },
        onOpenModal: openModal,
        onCloseModal: closeModal,
        onSkipAnim: () => {
          const skipped = playback.skipAll();
          if (skipped.length > 0) lastToast = `Skipped ${skipped.length} animation(s)`;
          render();
        },
        onToggleStress: () => {
          activeView = activeView === 'stress' ? 'strategy' : 'stress';
          render();
        },
        onSaveExit: () => {
          const ok = saveStore.save(state);
          if (!ok) {
            savedBanner = 'Save failed: progress kept in memory.';
            render();
            return;
          }
          playback.clear();
          savedBanner = 'Saved';
          activeView = 'exited';
          render();
        },
        onContinue: () => {
          const loaded = saveStore.load();
          if (loaded.state) state = loaded.state;
          savedBanner = '';
          activeView = 'strategy';
          render();
        },
        onTogglePause: () => {
          if (runtime.clock.paused) runtime.clock.resume();
          else runtime.clock.pause();
          render();
        },
        onDispatch: dispatch,
        onMountStressCanvas: (canvas) => {
          stressCanvas = canvas;
          if (canvas) drawStressCanvas();
        },
      },
    );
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
