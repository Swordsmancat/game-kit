import { createGameHost, createMemoryStorage, createSettingsStore } from '@game-kit/core';
import { AUDIO_SERVICE, createAudioPlugin } from '@game-kit/plugin-audio';
import type { GameAdapter } from '@game-kit/plugin-dev-console/pure';
import {
  createActionTimeline,
  createConsoleTuningSurface,
  createLiveBridge,
  type LiveBridge,
  createDevWorkbench,
  createReproInspectorSurface,
} from '@game-kit/plugin-dev-workbench';
import { createFeelPlugin, FEEL_SERVICE } from '@game-kit/plugin-feel';
import { createI18nPlugin, I18N_SERVICE } from '@game-kit/plugin-i18n';
import {
  createMetaProfilePlugin,
  META_PROFILE_SERVICE,
  type MetaProfileService,
  type MetaProfileState,
} from '@game-kit/plugin-meta-profile';
import { createAtmospherePass, createPixelStagePlugin, PIXEL_STAGE_SERVICE } from '@game-kit/plugin-pixel-stage';
import {
  createEventPlaybackQueue,
  createRuntimePlugin,
  reconcileCrossSlotSettlement,
  recordAppliedSettlementId,
  RUNTIME_SERVICE,
  type RuntimeService,
} from '@game-kit/plugin-runtime';
import { createUiCorePlugin, UI_CORE_SERVICE } from '@game-kit/plugin-ui-core';
import type { ReproRecord } from '@game-kit/sim-tools';
import { buildOutpostLocales, CORE_SHOP_ITEMS } from './core/contentCatalog';
import {
  applyOutpostAction,
  createInitialOutpostState,
  MERCHANT_OPENING_GOLD,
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
import { createOutpostDevAdapter, type OutpostCheckpoint } from './dev/adapter';
import { inspectOutpost } from './dev/valueInspection';
import { renderOutpostView } from './ui/outpostView';
import { shopMedia } from './ui/shopMedia';
import { createStressStageRenderer } from './ui/stressStage';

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
  'event.preview': '{title}: accept for +{gold} gold, hull {hull}',
  'copy.long':
    'Long-text localization resilience verification banner: Expedition logistics and arcane relic inventory must wrap cleanly without overflowing or occluding primary controls across narrow and wide viewports.',
};

const liveMode = import.meta.env.DEV && new URLSearchParams(location.search).get('gameKitDev') === '1';
const sandbox = liveMode ? createMemoryStorage() : undefined;
const settingsStore = createSettingsStore<OutpostSettings>({
  key: SETTINGS_STORAGE_KEY,
  getStorage: sandbox ? () => sandbox : undefined,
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
  OutpostCheckpoint
> = {
  gameVersion: GAME_VERSION,
  contentVersion: CONTENT_VERSION,
  sceneId: 'outpost-opening',
  seed: 101,
  initialState: createInitialOutpostState(101),
  steps: [
    { input: { kind: 'choose_opening', doctrine: 'merchant' } },
    { input: { kind: 'buy_item', itemId: 'relic-compass' } },
  ],
  checkpoints: [
    { stepIndex: 1, value: { phase: 'playing', turn: 1, gold: MERCHANT_OPENING_GOLD, hull: 10, score: 0, bag: [] } },
    { stepIndex: 2, value: { phase: 'playing', turn: 1, gold: MERCHANT_OPENING_GOLD - CORE_SHOP_ITEMS[0].cost, hull: 10,
      score: CORE_SHOP_ITEMS[0].scoreBonus, bag: ['relic-compass'] } },
  ],
};

type OutpostIntent = 'move_up' | 'move_down' | 'move_left' | 'move_right' | 'confirm' | 'cancel';

async function boot(): Promise<void> {
  const root = document.querySelector<HTMLElement>('#app');
  if (!root) throw new Error('Missing #app');

  if (import.meta.env.DEV) {
    const adapter = createOutpostDevAdapter();
    const workbench = createDevWorkbench({
      enabled: true,
      surfaces: [
        createConsoleTuningSurface({
          id: 'outpost',
          title: '2D Outpost Dev Console & Tuning',
          adapter: adapter as unknown as GameAdapter,
        }),
        createReproInspectorSurface({
          id: 'outpost-buy',
          title: '2D Outpost Bag-Item Repro',
          defaultRecord: DEFAULT_OUTPOST_REPRO,
          adapter,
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

  const stressStageHost = document.createElement('div');
  stressStageHost.style.width = '640px';
  stressStageHost.style.height = '360px';

  let settings = settingsStore.load();
  const host = createGameHost({ appId: GAME_APP_ID, storage: sandbox, hostBridge: sandbox ? null : undefined })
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
      createAudioPlugin<'buy' | 'coin' | 'decide' | 'settle' | 'modal', 'strategy' | 'stress'>({
        assets: { buy: '', coin: '', decide: '', settle: '', modal: '' },
        initialScene: 'strategy',
        scenes: {
          strategy: { bgmKey: null },
          stress: { bgmKey: null },
        },
        synthSfx: (key, synth) => {
          if (key === 'buy') synth.tone(0, 520, 780, 0.08, 'triangle', 0.14);
          else if (key === 'coin') {
            synth.tone(0, 1130, 1070, 0.045, 'sine', 0.11);
            synth.tone(0.046, 1620, 1540, 0.09, 'sine', 0.08);
          }
          else if (key === 'settle') synth.tone(0, 440, 880, 0.14, 'sine', 0.16);
          else if (key === 'modal') synth.tone(0, 320, 260, 0.06, 'sine', 0.1);
          else synth.tone(0, 380, 440, 0.05, 'triangle', 0.1);
        },
      }),
    )
    .use(
      createPixelStagePlugin({
        host: stressStageHost,
        testId: 'stress-canvas',
        viewport: { artWidth: 640, artHeight: 360 },
        backgroundColor: 0x0b1220,
        preserveDrawingBuffer: true,
      }),
    )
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
      createFeelPlugin({
        recipes: [
          {
            kind: 'item_bagged',
            cascadeStaggerMs: 80,
            cameraPulsePx: 2,
            lightPulseIntensity: 0.16,
            audio: { sfxKey: 'buy', comboScale: 'pentatonic' },
          },
          {
            kind: 'coin_purchase',
            cascadeStaggerMs: 80,
            cameraPulsePx: 2,
            lightPulseIntensity: 0.16,
            audio: { sfxKey: 'coin' },
          },
          {
            kind: 'run_settled',
            cascadeStaggerMs: 100,
            cameraPulsePx: 4,
            lightPulseIntensity: 0.24,
            audio: { sfxKey: 'settle', duckMusicScale: 0.5 },
          },
          {
            kind: 'decision',
            cascadeStaggerMs: 65,
            audio: { sfxKey: 'decide', comboScale: 'pentatonic' },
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
  const audio = host.require(AUDIO_SERVICE);
  const feel = host.require(FEEL_SERVICE);
  const pixelStage = host.require(PIXEL_STAGE_SERVICE);
  const atmosphere = createAtmospherePass(pixelStage.stage, {
    tintColor: 0x0f1a2e,
    tintAlpha: 0.08,
    vignetteAlpha: 0.24,
  });
  let cameraPulseRemainingMs = 0;
  feel.setPort({
    onAudio(cue, stepIndex) {
      audio.playSfx(cue.sfxKey as 'buy' | 'coin' | 'decide' | 'settle' | 'modal', {
        volume: cue.volume,
        pitchJitter: cue.pitchJitter,
        comboStep: cue.comboScale ? stepIndex : undefined,
        comboScale: cue.comboScale,
      });
      if (cue.duckMusicScale !== undefined) audio.duckMusic(cue.duckMusicScale);
      if (cue.lowpassCutoffHz !== undefined) audio.setLowpassDip(cue.lowpassCutoffHz, cue.lowpassDurationMs);
    },
    onCameraPulse(impulsePx, intensity) {
      if (activeView !== 'stress') return;
      cameraPulseRemainingMs = 90;
      pixelStage.stage.setCameraOffset(Math.round(impulsePx * intensity), 0);
    },
    onLightPulse(intensity) {
      if (activeView === 'stress') atmosphere.pulseTint(0xf5c869, Math.min(0.25, intensity), 140);
    },
  });
  const meta = host.require(META_PROFILE_SERVICE) as unknown as MetaProfileService<
    OutpostMetaProfile,
    { completedRuns: number },
    'first_settlement',
    'shop_hint'
  >;
  const runtime = host.require(RUNTIME_SERVICE) as unknown as RuntimeService<OutpostIntent>;
  const stressRenderer = createStressStageRenderer(pixelStage.stage);

  const saveStore = createOutpostSaveStore({
    key: RUN_SAVE_STORAGE_KEY,
    getStorage: () => host.storage,
  });

  const playback = createEventPlaybackQueue<OutpostDomainEvent>();
  let live: LiveBridge<OutpostState, OutpostAction> | undefined;
  let activeView: 'strategy' | 'stress' | 'exited' = 'strategy';
  let modalOpen = false;
  let closeModalLayer: (() => void) | null = null;
  let lastToast = '';
  let lastEvents: readonly OutpostDomainEvent[] = [];
  let gameIntentHits = 0;
  let modalIntentHits = 0;
  let savedBanner = '';
  let blurCount = 0;
  let focusCount = 0;
  const storageAvailable = Boolean(host.storage);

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

  const pseudo = import.meta.env.DEV && new URLSearchParams(location.search).get('pseudo');
  const messagePreview = pseudo === 'rtl' || pseudo === 'ltr' ? { rtl: pseudo === 'rtl', translations: EN_MESSAGES } : undefined;
  const inspector = import.meta.env.DEV && new URLSearchParams(location.search).get('inspectValues') === '1'
    ? inspectOutpost(root, () => state, Boolean(initialLoad.state))
    : undefined;

  let stressState: RealtimeStressState = createRealtimeStressState(2026, 120);
  stressRenderer.draw(stressState);

  /** Idempotent cross-slot settlement via shared `@game-kit/plugin-runtime` ledger primitive. */
  const reconcilePendingSettlement = (): void => {
    reconcileCrossSlotSettlement({
      pending: state.pendingSettlement,
      isApplied: (settlementId) => meta.getProfile().appliedSettlementIds.includes(settlementId),
      applyToMeta: (pending) =>
        meta.update((cur) => ({
          ...cur,
          completedRuns: cur.completedRuns + 1,
          totalMetaTokens: cur.totalMetaTokens + pending.metaTokens,
          appliedSettlementIds: recordAppliedSettlementId(cur.appliedSettlementIds, pending.settlementId),
        })),
      onCommitted: () => {
        void meta.settleAchievements({ completedRuns: meta.getProfile().completedRuns });
      },
      confirmInRun: (settlementId) => {
        if (live) live.dispatch({ kind: 'confirm_settlement', settlementId });
        else state = applyOutpostAction(state, { kind: 'confirm_settlement', settlementId }).state;
        return saveStore.save(state);
      },
    });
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

  const timing = import.meta.env.DEV && !liveMode && new URLSearchParams(location.search).get('traceActions') === '1'
    ? createActionTimeline() : undefined;
  if (timing) window.addEventListener('pagehide', () => timing.dispose(), { once: true });
  const present = (next: OutpostState, events: readonly OutpostDomainEvent[], restored: boolean,
    mark?: (phase: string, event?: string) => void): void => {
    if (restored) {
      playback.clear();
      feel.clear();
      activeView = 'strategy';
      closeModal();
      lastToast = savedBanner = '';
    }
    inspector?.transition(next, events, restored ? 'session' : undefined);
    state = next;
    lastEvents = events;
    const savedOk = saveStore.save(state);
    mark?.('save');
    if (!savedOk && storageAvailable) {
      savedBanner = 'Warning: failed to persist run progress.';
    }
    const feelEvents: { kind: string; sourceId?: string }[] = [];
    for (const ev of events) {
      if (ev.kind === 'item_bagged') {
        const kind = shopMedia.get(ev.itemId)?.sound === 'coin' ? 'coin_purchase' : 'item_bagged';
        feelEvents.push({ kind, sourceId: ev.itemId });
        playback.enqueue(ev, 1200);
        lastToast = `Animating bag: ${ev.itemId}`;
      } else if (ev.kind === 'run_settled') {
        feelEvents.push({ kind: 'run_settled' });
        if (!live?.paused) reconcilePendingSettlement();
        playback.enqueue(ev, 800);
      } else {
        feelEvents.push({ kind: 'decision' });
      }
    }
    if (feelEvents.length > 0) feel.emitCascade(feelEvents);
    mark?.('feedback', events[0]?.kind);
    render();
    mark?.('projection');
  };

  const dispatch = (action: OutpostAction): void => {
    if (live) return live.dispatch(action);
    const mark = timing?.begin(action.kind);
    const outcome = applyOutpostAction(state, action);
    mark?.('rules', outcome.events[0]?.kind);
    if (outcome.state !== state || outcome.events.length) present(outcome.state, outcome.events, false, mark);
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
        events: lastEvents,
        sourceNames: CATALOG_LOCALES['zh-CN'],
        messagePreview,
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
        audioUnlocked: audio.isUnlocked(),
        blurCount,
        focusCount,
        storageAvailable,
        stressStageHost,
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
        onOpenModal: () => {
          audio.playSfx('modal');
          openModal();
        },
        onCloseModal: closeModal,
        onSkipAnim: () => {
          const skipped = playback.skipAll();
          feel.skipCascade();
          if (skipped.length > 0) lastToast = `Skipped ${skipped.length} animation(s)`;
          render();
        },
        onToggleStress: () => {
          activeView = activeView === 'stress' ? 'strategy' : 'stress';
          audio.setScene(activeView === 'stress' ? 'stress' : 'strategy');
          if (activeView === 'stress') stressRenderer.draw(stressState);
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
          if (loaded.state && !live) {
            inspector?.transition(loaded.state, [], 'save');
            state = loaded.state;
          }
          savedBanner = '';
          activeView = 'strategy';
          render();
        },
        onTogglePause: () => {
          if (live?.paused) return;
          if (runtime.clock.paused) runtime.clock.resume();
          else runtime.clock.pause();
          render();
        },
        onDispatch: dispatch,
      },
    );
  };

  if (import.meta.env.DEV && liveMode) {
    live = createLiveBridge({
      adapter: createOutpostDevAdapter(), present,
      setPaused(paused) {
        runtime.input.blur();
        runtime.clock.onBlur();
        if (paused) {
          runtime.clock.pause();
          playback.pause();
        } else {
          runtime.clock.resume();
          playback.resume();
          reconcilePendingSettlement();
        }
        render();
      },
      collectFrameMeta(currentState) {
        const hud: Array<{ id: string; role: string; bbox: { x: number; y: number; width: number; height: number } }> = [];
        const entities: Array<{ id: string; role: string; bbox: { x: number; y: number; width: number; height: number } }> = [];
        document.querySelectorAll<HTMLElement>('[data-testid]').forEach((el) => {
          const rect = el.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) return;
          hud.push({
            id: el.dataset.testid ?? 'hud',
            role: 'hud',
            bbox: { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) },
          });
        });
        if (activeView === 'stress') {
          const hostRect = stressStageHost.getBoundingClientRect();
          if (hostRect.width > 0 && hostRect.height > 0) {
            const scaleX = hostRect.width / Math.max(1, stressState.width);
            const scaleY = hostRect.height / Math.max(1, stressState.height);
            const pr = stressState.playerRadius;
            entities.push({
              id: 'player',
              role: 'player',
              bbox: {
                x: Math.round(hostRect.x + (stressState.playerX - pr) * scaleX),
                y: Math.round(hostRect.y + (stressState.playerY - pr) * scaleY),
                width: Math.max(1, Math.round(pr * 2 * scaleX)),
                height: Math.max(1, Math.round(pr * 2 * scaleY)),
              },
            });
            for (const sprite of stressState.sprites.slice(0, 32)) {
              const sr = sprite.radius;
              entities.push({
                id: `sprite-${sprite.id}`,
                role: 'enemy',
                bbox: {
                  x: Math.round(hostRect.x + (sprite.x - sr) * scaleX),
                  y: Math.round(hostRect.y + (sprite.y - sr) * scaleY),
                  width: Math.max(1, Math.round(sr * 2 * scaleX)),
                  height: Math.max(1, Math.round(sr * 2 * scaleY)),
                },
              });
            }
          }
        }
        return {
          formatVersion: 1,
          game: 'p1-2d-outpost',
          viewport: { width: window.innerWidth, height: window.innerHeight },
          stepIndex: currentState.turn,
          entities,
          hud,
        };
      },
    });
  }

  let lastTs = performance.now();
  const tickLoop = (now: number): void => {
    const dtMs = now - lastTs;
    lastTs = now;
    feel.tick(dtMs);
    if (cameraPulseRemainingMs > 0) {
      cameraPulseRemainingMs = Math.max(0, cameraPulseRemainingMs - dtMs);
      if (cameraPulseRemainingMs === 0) pixelStage.stage.setCameraOffset(0, 0);
    }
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
      if (res.stepsExecuted > 0) stressRenderer.draw(stressState);
    }
    requestAnimationFrame(tickLoop);
  };

  render();
  requestAnimationFrame(tickLoop);
}

void boot();
