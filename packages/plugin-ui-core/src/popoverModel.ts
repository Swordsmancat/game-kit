/**
 * Pure hover / focus / pinned popover state machine and 4-way viewport-clamped positioning solver.
 * Zero DOM imports so unit tests can exercise every transition and layout edge case directly.
 */

export interface PopoverContentBase {
  readonly id: string;
}

export type PopoverTrigger = 'hover' | 'focus' | 'pinned';

export interface PopoverState<TContent extends PopoverContentBase> {
  readonly open: boolean;
  readonly trigger: PopoverTrigger | null;
  readonly content: TContent | null;
}

export function closedPopoverState<TContent extends PopoverContentBase>(): PopoverState<TContent> {
  return { open: false, trigger: null, content: null };
}

export function popoverAfterHover<TContent extends PopoverContentBase>(
  state: PopoverState<TContent>,
  content: TContent,
): PopoverState<TContent> {
  if (state.trigger === 'pinned') return state;
  return { open: true, trigger: 'hover', content };
}

export function popoverAfterLeave<TContent extends PopoverContentBase>(
  state: PopoverState<TContent>,
  id: string,
): PopoverState<TContent> {
  if (!state.open || state.trigger !== 'hover' || state.content?.id !== id) return state;
  return closedPopoverState();
}

export function popoverAfterFocus<TContent extends PopoverContentBase>(
  state: PopoverState<TContent>,
  content: TContent,
): PopoverState<TContent> {
  if (state.trigger === 'pinned') return state;
  return { open: true, trigger: 'focus', content };
}

export function popoverAfterBlur<TContent extends PopoverContentBase>(
  state: PopoverState<TContent>,
  id: string,
): PopoverState<TContent> {
  if (!state.open || state.trigger !== 'focus' || state.content?.id !== id) return state;
  return closedPopoverState();
}

export function popoverAfterTogglePin<TContent extends PopoverContentBase>(
  state: PopoverState<TContent>,
  content: TContent,
): PopoverState<TContent> {
  if (state.open && state.trigger === 'pinned' && state.content?.id === content.id) {
    return closedPopoverState();
  }
  return { open: true, trigger: 'pinned', content };
}

export interface RectLike {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
}

export interface SizeLike {
  readonly width: number;
  readonly height: number;
}

export type PopoverPlacement = 'top' | 'bottom' | 'right' | 'left';

export interface PopoverLayout {
  readonly left: number;
  readonly top: number;
  readonly placement: PopoverPlacement;
  /** Offset along the popover edge pointing back at the anchor centre (for CSS arrow/nib styling). */
  readonly nibOffset: number;
}

export interface PopoverPositionOptions {
  readonly viewportMargin?: number;
  readonly anchorGap?: number;
  readonly nibInset?: number;
}

const PLACEMENT_ORDER: Readonly<Record<PopoverPlacement, readonly PopoverPlacement[]>> = {
  top: ['top', 'right', 'left', 'bottom'],
  bottom: ['bottom', 'right', 'left', 'top'],
  right: ['right', 'left', 'top', 'bottom'],
  left: ['left', 'right', 'top', 'bottom'],
};

export function computePopoverPosition(
  anchor: RectLike,
  popover: SizeLike,
  viewport: SizeLike,
  preferred: PopoverPlacement = 'top',
  options: PopoverPositionOptions = {},
): PopoverLayout {
  const margin = options.viewportMargin ?? 10;
  const gap = options.anchorGap ?? 10;
  const nibInset = options.nibInset ?? 14;

  const maxLeft = Math.max(margin, viewport.width - popover.width - margin);
  const maxTop = Math.max(margin, viewport.height - popover.height - margin);
  const clampX = (x: number): number => Math.max(margin, Math.min(maxLeft, Math.round(x)));
  const clampY = (y: number): number => Math.max(margin, Math.min(maxTop, Math.round(y)));

  const finalize = (placement: PopoverPlacement, left: number, top: number): PopoverLayout => {
    const lateral = placement === 'left' || placement === 'right';
    const rawOffset = lateral
      ? anchor.top + anchor.height / 2 - top
      : anchor.left + anchor.width / 2 - left;
    const span = lateral ? popover.height : popover.width;
    const nibOffset = Math.max(nibInset, Math.min(Math.max(nibInset, span - nibInset), Math.round(rawOffset)));
    return { placement, left, top, nibOffset };
  };

  const spaceAbove = anchor.top - margin;
  const spaceBelow = viewport.height - anchor.bottom - margin;
  const spaceRight = viewport.width - anchor.right - margin;
  const spaceLeft = anchor.left - margin;

  for (const placement of PLACEMENT_ORDER[preferred]) {
    if (placement === 'top' || placement === 'bottom') {
      if ((placement === 'top' ? spaceAbove : spaceBelow) < popover.height + gap) continue;
      const left = clampX(anchor.left + (anchor.width - popover.width) / 2);
      const top = clampY(placement === 'top' ? anchor.top - popover.height - gap : anchor.bottom + gap);
      return finalize(placement, left, top);
    }
    if ((placement === 'right' ? spaceRight : spaceLeft) < popover.width + gap) continue;
    const left = clampX(placement === 'right' ? anchor.right + gap : anchor.left - popover.width - gap);
    const top = clampY(anchor.top + (anchor.height - popover.height) / 2);
    return finalize(placement, left, top);
  }

  const pickTop = spaceAbove >= spaceBelow;
  return finalize(
    pickTop ? 'top' : 'bottom',
    clampX(anchor.left + (anchor.width - popover.width) / 2),
    clampY(pickTop ? anchor.top - popover.height - gap : anchor.bottom + gap),
  );
}
