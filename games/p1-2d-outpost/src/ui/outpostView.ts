import { inspectMessage, type I18nService } from '@game-kit/plugin-i18n';
import type { UiCoreService } from '@game-kit/plugin-ui-core';
import { acceptedEventHull, canPurchaseOffer, type OutpostAction, type OutpostDomainEvent, type OutpostState } from '../core/outpostState';
import type { RealtimeStressState } from '../core/realtimeStress';
import { shopMedia } from './shopMedia';

export interface OutpostViewModel {
  readonly activeView: 'strategy' | 'stress' | 'exited';
  readonly state: OutpostState;
  readonly events: readonly OutpostDomainEvent[];
  readonly sourceNames: Readonly<Record<string, string>>;
  readonly messagePreview?: { readonly rtl: boolean; readonly translations: Readonly<Record<string, string>> };
  readonly stressState: RealtimeStressState;
  readonly locale: string;
  readonly longTextMode: boolean;
  readonly pendingAnimCount: number;
  readonly modalOpen: boolean;
  readonly clockPaused: boolean;
  readonly lastToast: string;
  readonly savedBanner: string;
  readonly saveStatus: string;
  readonly metaCompletedRuns: number;
  readonly metaTokens: number;
  readonly gameIntentHits: number;
  readonly modalIntentHits: number;
  readonly audioUnlocked: boolean;
  readonly blurCount: number;
  readonly focusCount: number;
  readonly storageAvailable: boolean;
  readonly stressStageHost: HTMLElement;
  readonly gameVersion: string;
  readonly contentVersion: string;
  readonly saveFormatVersion: number;
}

export interface OutpostViewHandlers {
  readonly onToggleLang: () => void;
  readonly onToggleLongText: () => void;
  readonly onOpenModal: () => void;
  readonly onCloseModal: () => void;
  readonly onSkipAnim: () => void;
  readonly onToggleStress: () => void;
  readonly onSaveExit: () => void;
  readonly onContinue: () => void;
  readonly onTogglePause: () => void;
  readonly onDispatch: (action: OutpostAction) => void;
}

function eventPreview(ui: UiCoreService, i18n: I18nService, vm: OutpostViewModel) {
  const card = vm.state.activeEvent!;
  const key = 'event.preview';
  const source = '{title}：接受后 +{gold} 金币，船体 {hull}';
  const params = {
    title: i18n.t(card.titleKey, vm.sourceNames[card.titleKey] ?? card.id),
    gold: card.rewardGold,
    hull: acceptedEventHull(vm.state.hull, card) - vm.state.hull,
  };
  const options = vm.messagePreview;
  if (!options) return ui.el('span', { testId: 'event-preview' }, i18n.t(key, source, params));
  const translation = vm.locale === i18n.sourceLocale ? source : options.translations[key];
  const report = inspectMessage({ key, source, translation, params }, options);
  return ui.el('span', { testId: 'event-preview', attrs: {
    dir: report.dir, 'data-message': report.ok ? 'ok' : 'invalid', title: JSON.stringify(report),
  } }, report.preview);
}

export function renderOutpostView(
  root: HTMLElement,
  ui: UiCoreService,
  i18n: I18nService,
  vm: OutpostViewModel,
  handlers: OutpostViewHandlers,
): void {
  const { state, stressState } = vm;
  const debugPayload = JSON.stringify(
    {
      gameVersion: vm.gameVersion,
      contentVersion: vm.contentVersion,
      saveFormatVersion: vm.saveFormatVersion,
      saveStatus: vm.saveStatus,
      view: vm.activeView,
      locale: vm.locale,
      phase: state.phase,
      turn: state.turn,
      gold: state.gold,
      hull: state.hull,
      score: state.score,
      bag: state.bag,
      events: vm.events,
      pendingAnimCount: vm.pendingAnimCount,
      modalOpen: vm.modalOpen,
      gameIntentHits: vm.gameIntentHits,
      modalIntentHits: vm.modalIntentHits,
      metaCompletedRuns: vm.metaCompletedRuns,
      metaTokens: vm.metaTokens,
      stressTick: stressState.tick,
      stressCollisions: stressState.collisionCount,
      audioUnlocked: vm.audioUnlocked,
      blurCount: vm.blurCount,
      focusCount: vm.focusCount,
      storageAvailable: vm.storageAvailable,
    },
    null,
    2,
  );

  const toolbar = ui.el(
    'div',
    { class: 'toolbar' },
    ui.button({ testId: 'btn-lang', onClick: handlers.onToggleLang }, i18n.t('btn.lang', 'English')),
    ui.button({ testId: 'btn-longtext', onClick: handlers.onToggleLongText }, i18n.t('btn.longtext', '长文本测试')),
    ui.button({ testId: 'btn-open-modal', onClick: handlers.onOpenModal }, i18n.t('btn.modal', '打开弹窗')),
    ui.button({ testId: 'btn-skip-anim', onClick: handlers.onSkipAnim }, i18n.t('btn.skip_anim', '跳过动画')),
    ui.button(
      { testId: 'btn-toggle-stress', onClick: handlers.onToggleStress },
      vm.activeView === 'stress' ? i18n.t('btn.strategy', '返回策略') : i18n.t('btn.stress', '实时压力场景'),
    ),
    ui.button({ testId: 'btn-save-exit', onClick: handlers.onSaveExit }, i18n.t('btn.save_exit', '保存并退出')),
  );

  let body: HTMLElement;
  if (vm.activeView === 'exited') {
    body = ui.el(
      'div',
      { class: 'panel', testId: 'exited-panel' },
      ui.el('p', { testId: 'saved-banner' }, vm.savedBanner || 'Exited'),
      ui.button({ testId: 'btn-continue', onClick: handlers.onContinue }, i18n.t('btn.continue', '继续上次进度')),
    );
  } else if (vm.activeView === 'stress') {
    body = ui.el(
      'div',
      { class: 'panel', testId: 'stress-panel' },
      ui.el('p', null, `120 sprites · tick=${stressState.tick} · collisions=${stressState.collisionCount}`),
      ui.el(
        'div',
        { class: 'actions-row' },
        ui.button({ testId: 'btn-stress-pause', onClick: handlers.onTogglePause }, vm.clockPaused ? 'Resume' : 'Pause'),
      ),
      vm.stressStageHost,
    );
  } else {
    body = ui.el(
      'div',
      { class: 'panel', testId: 'strategy-panel' },
      ui.el(
        'div',
        { class: 'stats-row' },
        ui.el('span', { class: 'badge', testId: 'stat-phase' }, `Phase: ${state.phase}`),
        ui.el('span', { class: 'badge', testId: 'stat-turn' }, `Turn ${state.turn}/${state.maxTurns}`),
        ui.el('span', { class: 'badge', testId: 'stat-gold' }, `Gold ${state.gold}`),
        ui.el('span', { class: 'badge', testId: 'stat-hull' }, `Hull ${state.hull}`),
        ui.el('span', { class: 'badge', testId: 'stat-score' }, `Score ${state.score}`),
        ui.el('span', { class: 'badge', testId: 'stat-bag' }, `Bag (${state.bag.length}): ${state.bag.join(', ') || '-'}`),
        ui.el(
          'span',
          { class: 'badge', testId: 'stat-meta' },
          `Meta Runs ${vm.metaCompletedRuns} · Tokens ${vm.metaTokens}`,
        ),
      ),
      vm.savedBanner ? ui.el('p', { testId: 'save-warning' }, vm.savedBanner) : null,
      vm.longTextMode
        ? ui.el(
            'p',
            { class: 'long-text', testId: 'long-text-banner' },
            i18n.t(
              'copy.long',
              '超长本地化文案与边界压测横幅：远征补给线、遗物背包与多回合策略决策面板必须在任意视口下正确换行且绝不遮挡主操作按钮。',
            ),
          )
        : null,
      vm.lastToast ? ui.el('p', { testId: 'playback-toast' }, `${vm.lastToast} (pending=${vm.pendingAnimCount})`) : null,
      state.phase === 'opening'
        ? ui.el(
            'div',
            { class: 'actions-row', testId: 'opening-choices' },
            ui.button(
              { testId: 'btn-open-merchant', onClick: () => handlers.onDispatch({ kind: 'choose_opening', doctrine: 'merchant' }) },
              'Merchant (+20g)',
            ),
            ui.button(
              { testId: 'btn-open-engineer', onClick: () => handlers.onDispatch({ kind: 'choose_opening', doctrine: 'engineer' }) },
              'Engineer (+4 Hull)',
            ),
            ui.button(
              { testId: 'btn-open-alchemist', onClick: () => handlers.onDispatch({ kind: 'choose_opening', doctrine: 'alchemist' }) },
              'Alchemist (+Vial)',
            ),
          )
        : null,
      state.phase === 'playing' && !state.activeEvent
        ? ui.el(
            'div',
            { class: 'actions-row', testId: 'turn-actions' },
            ui.button({ testId: 'btn-harvest', onClick: () => handlers.onDispatch({ kind: 'decide', decision: 'harvest' }) }, 'Harvest'),
            ui.button({ testId: 'btn-scout', onClick: () => handlers.onDispatch({ kind: 'decide', decision: 'scout' }) }, 'Scout'),
            ui.button({ testId: 'btn-fortify', onClick: () => handlers.onDispatch({ kind: 'decide', decision: 'fortify' }) }, 'Fortify'),
            ui.button({ testId: 'btn-settle', onClick: () => handlers.onDispatch({ kind: 'settle' }) }, i18n.t('btn.settle', '立即结算')),
          )
        : null,
      state.phase === 'playing' && state.activeEvent
        ? ui.el(
            'div',
            { class: 'actions-row', testId: 'event-actions' },
            eventPreview(ui, i18n, vm),
            ui.button({ testId: 'btn-event-accept', onClick: () => handlers.onDispatch({ kind: 'resolve_event', accept: true }) }, 'Accept'),
            ui.button({ testId: 'btn-event-decline', onClick: () => handlers.onDispatch({ kind: 'resolve_event', accept: false }) }, 'Decline'),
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
                  disabled: !canPurchaseOffer(state, offer),
                  onClick: () => handlers.onDispatch({ kind: 'buy_item', itemId: offer.id }),
                },
                shopMedia.has(offer.id) && ui.el('img', { class: 'item-icon', attrs: {
                  alt: '', src: shopMedia.get(offer.id)!.icon, width: '18', height: '18',
                } }),
                `${i18n.t(offer.nameKey, vm.sourceNames[offer.nameKey] ?? offer.id)} (${offer.cost}g) ${offer.sold ? '[SOLD]' : ''}`,
              ),
            ),
          )
        : null,
      state.phase === 'settled'
        ? ui.el(
            'div',
            { class: 'actions-row', testId: 'settled-actions' },
            ui.button(
              {
                testId: 'btn-restart',
                onClick: () =>
                  handlers.onDispatch({
                    kind: 'restart',
                    seed: 101,
                    metaCompletedRuns: vm.metaCompletedRuns,
                  }),
              },
              i18n.t('btn.restart', '重开一局'),
            ),
          )
        : null,
    );
  }

  const modalEl = vm.modalOpen
    ? ui.el(
        'div',
        { class: 'modal-backdrop', testId: 'exclusive-modal' },
        ui.el(
          'div',
          { class: 'modal-card' },
          ui.el('h2', null, 'Exclusive Modal'),
          ui.el('p', null, 'Input is captured here until closed.'),
          ui.button({ testId: 'btn-close-modal', onClick: handlers.onCloseModal }, 'Close'),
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
}
