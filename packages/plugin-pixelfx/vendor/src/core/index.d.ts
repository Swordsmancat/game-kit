import type {
  PixelfxColorRamp,
  PixelfxFrame,
  PixelfxInstance,
  PixelfxMeta,
  PixelfxModule,
  PixelfxPlayOptions,
} from '../../../src/types';

export declare const PAL: Readonly<Record<string, readonly string[]>>;
export declare const RAMP: Readonly<Record<string, readonly number[]>>;
export declare function createFrame(w: number, h: number, ox?: number, oy?: number): PixelfxFrame;
export declare function clearFrame(frame: PixelfxFrame): PixelfxFrame;
export declare function createFx(mod: PixelfxModule, options?: PixelfxPlayOptions): PixelfxInstance;
export declare function resolveOptions(
  meta: PixelfxMeta,
  options?: PixelfxPlayOptions,
): Record<string, unknown>;
export declare function composite(
  frame: PixelfxFrame,
  out: Uint8ClampedArray | Uint8Array,
  bg?: number | Uint32Array | null,
  lightK?: number,
): Uint8ClampedArray | Uint8Array;
export declare function actTiming(mod: PixelfxModule): {
  readonly windup: number;
  readonly recovery: number;
  readonly hits: readonly { readonly t: number; readonly freeze: number }[];
  readonly poses?: unknown;
} | null;
export declare function fit(ramp: PixelfxColorRamp, count: number): number[];
export declare function toHex(color: number): string;
export declare function hex(value: string | number): number;
export declare function rgb(r: number, g: number, b: number, a?: number): number;
export declare function luma(color: number): number;
