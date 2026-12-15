import { DEFAULT_HD_PIXEL_VIEWPORT, type Point2D } from '../viewport';

export interface FloatingTextLayoutOptions {
  readonly width?: number;
  readonly height?: number;
  readonly cellSize?: number;
  readonly rowOffsets?: readonly number[];
  readonly edgeMargin?: number;
  readonly stepStart?: number;
  readonly stepStride?: number;
  readonly maxSteps?: number;
}

/**
 * Grid-reservation layout solver for floating combat text / popups.
 * Reserves the full vertical rise of each label at birth so later hits never jitter existing labels.
 * Coordinates `(x, y)` represent the bottom-centre of each box in art pixels.
 */
export class FloatingTextLayout {
  private readonly width: number;
  private readonly height: number;
  private readonly cell: number;
  private readonly cols: number;
  private readonly rows: number;
  private readonly rowOffsets: readonly number[];
  private readonly edgeMargin: number;
  private readonly stepStart: number;
  private readonly stepStride: number;
  private readonly maxSteps: number;
  private readonly occupied: Uint8Array;
  private top = 0;

  constructor(options: FloatingTextLayoutOptions = {}) {
    this.width = options.width ?? DEFAULT_HD_PIXEL_VIEWPORT.artWidth;
    this.height = options.height ?? DEFAULT_HD_PIXEL_VIEWPORT.artHeight;
    this.cell = options.cellSize ?? 8;
    this.cols = Math.ceil(this.width / this.cell);
    this.rows = Math.ceil(this.height / this.cell);
    this.rowOffsets = options.rowOffsets ?? [0, -1, 1, -2, 2];
    this.edgeMargin = options.edgeMargin ?? 14;
    this.stepStart = options.stepStart ?? 14;
    this.stepStride = options.stepStride ?? 20;
    this.maxSteps = options.maxSteps ?? 5;
    this.occupied = new Uint8Array(this.cols * this.rows);
  }

  reset(top = 0): void {
    this.top = top;
    this.occupied.fill(0);
  }

  reserve(x: number, y: number, width: number, height: number): void {
    const left = Math.max(0, Math.floor((x - width / 2) / this.cell));
    const right = Math.min(this.cols, Math.ceil((x + width / 2) / this.cell));
    const bottom = Math.min(this.rows, Math.ceil(y / this.cell));
    for (let row = Math.max(0, Math.floor((y - height) / this.cell)); row < bottom; row++) {
      this.occupied.fill(1, row * this.cols + left, row * this.cols + right);
    }
  }

  private fits(x: number, y: number, width: number, height: number): boolean {
    if (x < width / 2 || x + width / 2 > this.width || y - height < this.top || y > this.height) return false;
    const left = Math.floor((x - width / 2) / this.cell);
    const right = Math.ceil((x + width / 2) / this.cell);
    const bottom = Math.ceil(y / this.cell);
    for (let row = Math.floor((y - height) / this.cell); row < bottom; row++) {
      for (let col = left; col < right; col++) {
        if (this.occupied[row * this.cols + col]) return false;
      }
    }
    return true;
  }

  /**
   * Finds and reserves a non-overlapping anchor.
   * `preferDir`: `-1` fans left, `+1` fans right, `0` (default) prefers directly above then fans both ways.
   */
  place(x: number, y: number, width: number, height: number, preferDir: -1 | 0 | 1 = 0): Point2D | null {
    const originY = Math.max(this.top + height, y);
    const direction = preferDir === 0 ? 1 : preferDir;
    const atEdge =
      preferDir === -1
        ? x < width + this.edgeMargin
        : preferDir === 1
          ? x > this.width - width - this.edgeMargin
          : true;

    for (let step = preferDir === 0 ? -1 : 0; step < this.maxSteps; step++) {
      const distance = step < 0 ? 0 : this.stepStart + width / 2 + step * this.stepStride;
      const lanes = step >= 0 && (preferDir === 0 || atEdge) ? 2 : 1;
      for (let lane = 0; lane < lanes; lane++) {
        const cx = x + (lane ? -direction : direction) * distance;
        for (const row of this.rowOffsets) {
          const cy = originY + row * (height + this.cell);
          if (this.fits(cx, cy, width, height)) {
            this.reserve(cx, cy, width, height);
            return { x: cx, y: cy };
          }
        }
      }
    }
    return null;
  }
}
