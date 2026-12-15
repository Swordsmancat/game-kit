import {
  closedPopoverState,
  computePopoverPosition,
  popoverAfterBlur,
  popoverAfterFocus,
  popoverAfterHover,
  popoverAfterLeave,
  popoverAfterTogglePin,
  type PopoverContentBase,
  type PopoverPlacement,
  type PopoverPositionOptions,
  type PopoverState,
} from './popoverModel';

export interface PopoverRenderContext<TContent extends PopoverContentBase> {
  readonly content: TContent;
  readonly pinned: boolean;
  readonly sheetId: string;
  readonly dismiss: (event?: MouseEvent) => void;
}

export interface PopoverManagerOptions<TContent extends PopoverContentBase> {
  /** Renders the popover root element for a given content payload. */
  readonly renderContent: (ctx: PopoverRenderContext<TContent>) => HTMLElement;
  readonly sheetId?: string;
  /** CSS variable written with the calculated arrow/nib offset (default: `'--popover-nib'`). */
  readonly nibCssVar?: string;
  /** Selector ignored by outside-click dismissal (e.g. `'.detail-trigger-btn'`). */
  readonly triggerSelector?: string;
  /** Selector for draggable cards that dismiss transient hover popovers on pointerdown. */
  readonly dragSelector?: string;
  /** Hover crossing grace window in ms (default: `140`). */
  readonly hoverGraceMs?: number;
  readonly positionOptions?: PopoverPositionOptions;
}

export interface AttachPopoverOptions<TContent extends PopoverContentBase> {
  readonly anchor: HTMLElement;
  readonly content: TContent | (() => TContent | null);
  readonly placement?: PopoverPlacement;
  readonly focusTarget?: HTMLElement;
  readonly triggerBtn?: HTMLButtonElement;
  readonly hoverOnTriggerOnly?: boolean;
}

export interface PopoverManager<TContent extends PopoverContentBase> {
  attach(options: AttachPopoverOptions<TContent>): void;
  getState(): PopoverState<TContent>;
  close(): void;
  pruneDisconnected(): void;
  destroy(): void;
}

/**
 * Production-hardened DOM popover controller supporting hover, keyboard focus, and click-to-pin dialogs:
 * - 1px post-dismiss jitter guard (prevents immediate re-open on a card beneath the close button)
 * - 140ms hover gap crossing grace timer so users can move into the popover
 * - 120ms pointerdown-vs-focusin guard so mouse clicks don't flash focus tooltips
 * - Escape key dismissal with safe focus restoration
 * - Automatic resize/scroll repositioning and disconnected-anchor cleanup
 */
export function createPopoverManager<TContent extends PopoverContentBase>(
  options: PopoverManagerOptions<TContent>,
): PopoverManager<TContent> {
  const sheetId = options.sheetId ?? 'gk-popover-sheet';
  const nibCssVar = options.nibCssVar ?? '--popover-nib';
  const hoverGraceMs = options.hoverGraceMs ?? 140;

  let state: PopoverState<TContent> = closedPopoverState();
  let currentAnchor: HTMLElement | null = null;
  let currentTriggerBtn: HTMLButtonElement | null = null;
  let currentOwner: HTMLElement | null = null;
  let preferredPlacement: PopoverPlacement = 'top';
  let popoverEl: HTMLElement | null = null;
  let lastPointerDownAt = 0;
  let dismissedAt: { x: number; y: number } | null = null;
  let returningFocus = false;
  let leaveTimer = 0;
  let listenersInstalled = false;

  const close = (): void => {
    window.clearTimeout(leaveTimer);
    currentOwner?.removeAttribute('aria-describedby');
    currentOwner = null;
    currentTriggerBtn?.removeAttribute('aria-controls');
    currentTriggerBtn?.setAttribute('aria-expanded', 'false');
    state = closedPopoverState();
    currentAnchor = null;
    currentTriggerBtn = null;
    popoverEl?.remove();
    popoverEl = null;
  };

  const dismiss = (event?: MouseEvent): void => {
    const trigger = state.trigger === 'pinned' ? currentTriggerBtn : null;
    dismissedAt = event?.detail ? { x: event.clientX, y: event.clientY } : null;
    close();
    returningFocus = true;
    trigger?.focus({ preventScroll: true });
    returningFocus = false;
  };

  const positionPopover = (): void => {
    if (!popoverEl || !currentAnchor || !currentAnchor.isConnected) return;
    const anchorRect = currentAnchor.getBoundingClientRect();
    if (anchorRect.width === 0 && anchorRect.height === 0) {
      close();
      return;
    }
    const popRect = popoverEl.getBoundingClientRect();
    const pos = computePopoverPosition(
      anchorRect,
      { width: popRect.width || 280, height: popRect.height || 140 },
      { width: window.innerWidth, height: window.innerHeight },
      preferredPlacement,
      options.positionOptions,
    );
    popoverEl.style.left = `${pos.left}px`;
    popoverEl.style.top = `${pos.top}px`;
    popoverEl.dataset.placement = pos.placement;
    popoverEl.style.setProperty(nibCssVar, `${pos.nibOffset}px`);
  };

  const leaveAfterCrossingGap = (): void => {
    if (state.trigger !== 'hover' || !state.content) return;
    const id = state.content.id;
    window.clearTimeout(leaveTimer);
    leaveTimer = window.setTimeout(() => {
      if (popoverAfterLeave(state, id) !== state) close();
    }, hoverGraceMs);
  };

  const onPointerDown = (e: PointerEvent): void => {
    lastPointerDownAt = Date.now();
    const target = e.target;
    if (!(target instanceof Node)) return;
    if (options.triggerSelector && target instanceof HTMLElement && target.closest(options.triggerSelector)) return;
    if (options.dragSelector && target instanceof HTMLElement && target.closest(options.dragSelector)) {
      if (state.open && state.trigger !== 'pinned') close();
      return;
    }
    if (!state.open) return;
    if (popoverEl?.contains(target)) return;
    if (currentTriggerBtn?.contains(target)) return;
    close();
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    lastPointerDownAt = 0;
    if (e.key === 'Escape' && state.open) {
      e.preventDefault();
      e.stopPropagation();
      dismiss();
    }
  };

  const onViewportChange = (): void => {
    if (state.open) positionPopover();
  };

  const ensureListeners = (): void => {
    if (listenersInstalled || typeof document === 'undefined') return;
    listenersInstalled = true;
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
  };

  const renderDom = (): void => {
    if (typeof document === 'undefined') return;
    if (!state.open || !state.content || !currentAnchor || !currentAnchor.isConnected) {
      popoverEl?.remove();
      popoverEl = null;
      if (!state.open) {
        currentAnchor = null;
        currentTriggerBtn = null;
      }
      return;
    }

    const pinned = state.trigger === 'pinned';
    const node = options.renderContent({
      content: state.content,
      pinned,
      sheetId,
      dismiss,
    });
    node.id = sheetId;
    node.setAttribute('role', pinned ? 'dialog' : 'tooltip');
    node.dataset.detailId = state.content.id;
    node.dataset.trigger = state.trigger ?? 'hover';

    if (state.trigger === 'hover') {
      node.addEventListener('pointerenter', () => window.clearTimeout(leaveTimer));
      node.addEventListener('pointerleave', leaveAfterCrossingGap);
    }

    if (popoverEl) popoverEl.replaceWith(node);
    else document.body.appendChild(node);
    popoverEl = node;

    currentOwner?.setAttribute('aria-describedby', sheetId);
    currentTriggerBtn?.setAttribute('aria-expanded', String(pinned));
    currentTriggerBtn?.setAttribute('aria-controls', sheetId);
    positionPopover();
  };

  return {
    attach(attachOpts) {
      ensureListeners();
      const {
        anchor,
        content,
        focusTarget = anchor,
        triggerBtn,
        hoverOnTriggerOnly = false,
        placement = 'top',
      } = attachOpts;
      const hoverTarget = hoverOnTriggerOnly && triggerBtn ? triggerBtn : anchor;
      const resolve = (): TContent | null => (typeof content === 'function' ? content() : content);

      const bind = (owner: HTMLElement): void => {
        window.clearTimeout(leaveTimer);
        if (currentOwner !== owner) currentOwner?.removeAttribute('aria-describedby');
        if (currentTriggerBtn !== triggerBtn) {
          currentTriggerBtn?.removeAttribute('aria-controls');
          currentTriggerBtn?.setAttribute('aria-expanded', 'false');
        }
        currentOwner = owner;
        currentAnchor = anchor;
        currentTriggerBtn = triggerBtn ?? null;
        preferredPlacement = placement;
      };

      hoverTarget.addEventListener('pointerenter', (e: PointerEvent) => {
        if (e.pointerType !== 'mouse' || e.buttons || state.trigger === 'pinned') return;
        const point = dismissedAt;
        dismissedAt = null;
        if (point && Math.abs(e.clientX - point.x) < 1 && Math.abs(e.clientY - point.y) < 1) return;
        window.clearTimeout(leaveTimer);
        const detail = resolve();
        if (!detail) return;
        state = popoverAfterHover(state, detail);
        bind(triggerBtn ?? focusTarget);
        renderDom();
      });

      hoverTarget.addEventListener('pointerleave', (e: PointerEvent) => {
        if (e.pointerType === 'mouse' && currentAnchor === anchor && state.trigger === 'hover') {
          leaveAfterCrossingGap();
        }
      });

      focusTarget.addEventListener('focusin', (e: FocusEvent) => {
        if (returningFocus || state.trigger === 'pinned' || Date.now() - lastPointerDownAt < 120) return;
        const detail = resolve();
        if (!detail) return;
        state = popoverAfterFocus(state, detail);
        bind(e.target instanceof HTMLElement ? e.target : focusTarget);
        renderDom();
      });

      focusTarget.addEventListener('focusout', (e: FocusEvent) => {
        const rel = e.relatedTarget;
        if (rel instanceof Node && (anchor.contains(rel) || popoverEl?.contains(rel))) return;
        if (currentAnchor === anchor && state.content && popoverAfterBlur(state, state.content.id) !== state) {
          close();
        }
      });

      if (triggerBtn) {
        triggerBtn.setAttribute('aria-haspopup', 'dialog');
        triggerBtn.setAttribute('aria-expanded', 'false');
        if (state.trigger === 'pinned') {
          const detail = resolve();
          if (detail && state.content?.id === detail.id) {
            bind(triggerBtn);
            state = { open: true, trigger: 'pinned', content: detail };
            queueMicrotask(() => {
              if (currentAnchor === anchor && anchor.isConnected) renderDom();
            });
          }
        }
        triggerBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const detail = resolve();
          if (!detail) return;
          const next = popoverAfterTogglePin(state, detail);
          if (!next.open) {
            close();
            return;
          }
          state = next;
          bind(triggerBtn);
          renderDom();
        });
      }
    },

    getState() {
      return state;
    },

    close,

    pruneDisconnected() {
      if (!state.open) return;
      if (!currentAnchor || !currentAnchor.isConnected || currentAnchor.getClientRects().length === 0) {
        close();
      } else {
        positionPopover();
      }
    },

    destroy() {
      close();
      if (listenersInstalled && typeof document !== 'undefined') {
        listenersInstalled = false;
        document.removeEventListener('pointerdown', onPointerDown, true);
        document.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('resize', onViewportChange);
        window.removeEventListener('scroll', onViewportChange, true);
      }
    },
  };
}
