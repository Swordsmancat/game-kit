import { describe, expect, it } from 'vitest';
import { createGameHost } from '@game-kit/core';
import { createUiCorePlugin, UI_CORE_SERVICE } from '@game-kit/plugin-ui-core';
import {
  closedPopoverState,
  computePopoverPosition,
  fitLabelSize,
  popoverAfterBlur,
  popoverAfterFocus,
  popoverAfterHover,
  popoverAfterLeave,
  popoverAfterTogglePin,
} from '@game-kit/plugin-ui-core/pure';

describe('@game-kit/plugin-ui-core', () => {
  it('fits whole glyph cells and wraps at the next legal minimum', () => {
    const labelWidth = (px: number) => px * 5;
    expect(fitLabelSize(36, 12, 120, labelWidth, 12)).toEqual({ sizePx: 24, wrap: false });
    expect(fitLabelSize(24, 12, 119, labelWidth, 12)).toEqual({ sizePx: 12, wrap: false });
    expect(fitLabelSize(24, 12, 59, labelWidth, 12)).toEqual({ sizePx: 12, wrap: true });
    expect(fitLabelSize(36, 13, 100, labelWidth, 12)).toEqual({ sizePx: 24, wrap: true });
    expect(fitLabelSize(20, 12, 100, labelWidth, 8)).toEqual({ sizePx: 16, wrap: false });
    expect(fitLabelSize(24, 12, 119, labelWidth)).toEqual({ sizePx: 23, wrap: false });
  });

  it('enforces hover, focus, and pinned popover state transitions accurately', () => {
    const cardA = { id: 'card-a', title: 'Card A' };
    const cardB = { id: 'card-b', title: 'Card B' };

    let state = closedPopoverState<typeof cardA>();
    state = popoverAfterHover(state, cardA);
    expect(state).toEqual({ open: true, trigger: 'hover', content: cardA });

    // Leaving a different id does not close cardA
    expect(popoverAfterLeave(state, 'card-b')).toBe(state);
    state = popoverAfterLeave(state, 'card-a');
    expect(state.open).toBe(false);

    // Focus opens, pin overrides, and hover/focus cannot hijack a pinned dialog
    state = popoverAfterFocus(state, cardA);
    expect(state.trigger).toBe('focus');
    state = popoverAfterTogglePin(state, cardA);
    expect(state.trigger).toBe('pinned');

    expect(popoverAfterHover(state, cardB)).toBe(state);
    expect(popoverAfterFocus(state, cardB)).toBe(state);
    expect(popoverAfterBlur(state, 'card-a')).toBe(state);

    // Pinning another card swaps pinned content; toggling same card closes
    state = popoverAfterTogglePin(state, cardB);
    expect(state).toEqual({ open: true, trigger: 'pinned', content: cardB });
    state = popoverAfterTogglePin(state, cardB);
    expect(state.open).toBe(false);
  });

  it('positions popovers inside viewport bounds and flips placement when space is tight', () => {
    const viewport = { width: 1280, height: 720 };
    const popover = { width: 280, height: 160 };

    // Plenty of room above -> keeps preferred 'top'
    const centered = computePopoverPosition(
      { left: 590, top: 400, right: 690, bottom: 480, width: 100, height: 80 },
      popover,
      viewport,
      'top',
    );
    expect(centered.placement).toBe('top');
    expect(centered.top).toBe(400 - 160 - 10);
    expect(centered.nibOffset).toBe(140);

    // Near top edge -> flips to right
    const nearTop = computePopoverPosition(
      { left: 500, top: 20, right: 600, bottom: 100, width: 100, height: 80 },
      popover,
      viewport,
      'top',
    );
    expect(nearTop.placement).toBe('right');
    expect(nearTop.left).toBe(610);

    // Near top-right corner -> flips to left and stays clamped inside viewport
    const nearTopRight = computePopoverPosition(
      { left: 1150, top: 15, right: 1260, bottom: 95, width: 110, height: 80 },
      popover,
      viewport,
      'top',
    );
    expect(nearTopRight.placement).toBe('left');
    expect(nearTopRight.left).toBe(1150 - 280 - 10);
    expect(nearTopRight.top).toBeGreaterThanOrEqual(10);
  });

  it('registers UI_CORE_SERVICE on GameHost and disposes cleanly', async () => {
    const host = createGameHost({ appId: 'ui-core-test', hostBridge: null, storage: null }).use(createUiCorePlugin());
    await host.start();
    const ui = host.require(UI_CORE_SERVICE);
    expect(ui.classes('btn', false, 'primary', null, 'lg')).toBe('btn primary lg');
    await host.dispose();
  });
});
