export {
  closedPopoverState,
  computePopoverPosition,
  popoverAfterBlur,
  popoverAfterFocus,
  popoverAfterHover,
  popoverAfterLeave,
  popoverAfterTogglePin,
  type PopoverContentBase,
  type PopoverLayout,
  type PopoverPlacement,
  type PopoverPositionOptions,
  type PopoverState,
  type PopoverTrigger,
  type RectLike,
  type SizeLike,
} from './popoverModel';

/** Choose the largest fitting label size, keeping the full text if it must wrap. */
export function fitLabelSize(
  basePx: number,
  minPx: number,
  availablePx: number,
  widthAt: (px: number) => number,
  gridPx = 0,
): { sizePx: number; wrap: boolean } {
  const step = gridPx > 0 ? gridPx : 1;
  const floor = gridPx > 0 ? Math.max(1, Math.ceil(minPx / step)) * step : Math.min(basePx, minPx);
  let sizePx = gridPx > 0 ? Math.max(floor, Math.floor(basePx / step) * step) : basePx;
  while (widthAt(sizePx) > availablePx) {
    if (sizePx <= floor) return { sizePx, wrap: true };
    sizePx = Math.max(floor, sizePx - step);
  }
  return { sizePx, wrap: false };
}
