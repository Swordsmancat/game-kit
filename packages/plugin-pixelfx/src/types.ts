/**
 * Shared TypeScript contracts for `@game-kit/plugin-pixelfx`.
 * Pure type definitions only — zero runtime code.
 */

export type PixelfxColorRamp = readonly (string | number)[];

export interface PixelfxMeta {
  readonly name: string;
  readonly desc: string;
  readonly tags: readonly string[];
  readonly size: readonly [number, number];
  readonly origin: readonly [number, number];
  readonly duration: number;
  readonly loop: boolean;
  readonly fps?: number;
  readonly actor?: boolean | 1 | 2;
  readonly options?: Readonly<Record<string, unknown>>;
}

export interface PixelfxActHitSpec {
  readonly t: number;
  readonly stop?: number;
  readonly freeze?: number;
  readonly shake?: number;
  readonly knock?: number;
  readonly dmg?: number;
}

export interface PixelfxActSpec {
  readonly poses: readonly (readonly [number, Readonly<Record<string, unknown>>, string?])[];
  readonly hits?: readonly PixelfxActHitSpec[];
  readonly target?: Readonly<Record<string, unknown>>;
}

export interface PixelfxActHit {
  readonly t: number;
  readonly freeze: number;
  readonly index: number;
}

export interface PixelfxActTiming {
  readonly windup: number;
  readonly recovery: number;
  readonly hits: readonly PixelfxActHit[];
  readonly duration: number;
}

export interface PixelfxFrame {
  readonly w: number;
  readonly h: number;
  ox: number;
  oy: number;
  readonly color: Uint32Array;
  readonly light: Uint32Array;
}

export interface PixelfxPlayOptions {
  readonly x?: number;
  readonly y?: number;
  readonly flip?: boolean;
  readonly angle?: number;
  readonly seed?: number;
  readonly palette?: PixelfxColorRamp;
  readonly light?: number;
  readonly actor?: unknown;
  readonly [key: string]: unknown;
}

export interface PixelfxInstance {
  readonly meta: PixelfxMeta;
  readonly options: Readonly<Record<string, unknown>>;
  readonly t: number;
  update(dtSec: number): void;
  draw(frame: PixelfxFrame, layer?: 'back' | 'front'): void;
  stop(): void;
  done(): boolean;
}

export interface PixelfxModule {
  readonly meta: PixelfxMeta;
  readonly act?: PixelfxActSpec;
  readonly draw?: (painter: unknown, t: number, options: Readonly<Record<string, unknown>>) => void;
  readonly drawBack?: (painter: unknown, t: number, options: Readonly<Record<string, unknown>>) => void;
  readonly create?: (options: Readonly<Record<string, unknown>>) => {
    update?: (dtSec: number, options: Readonly<Record<string, unknown>>) => void;
    draw: (painter: unknown, t: number, options: Readonly<Record<string, unknown>>) => void;
    drawBack?: (painter: unknown, t: number, options: Readonly<Record<string, unknown>>) => void;
  };
}

export interface PixelfxCatalogEntry<
  TId extends string = string,
  TCategory extends string = string,
> {
  readonly id: TId;
  readonly category: TCategory;
  readonly slug: string;
  readonly exportName: string;
  readonly name: string;
  readonly desc: string;
  readonly tags: readonly string[];
  readonly size: readonly [number, number];
  readonly origin: readonly [number, number];
  readonly duration: number;
  readonly loop: boolean;
  readonly fps: number;
  readonly simulated: boolean;
  readonly hasBackLayer: boolean;
  readonly hasAct: boolean;
  readonly hasActor: boolean;
}

export interface PixelfxUpstreamPin {
  readonly repo: string;
  readonly url: string;
  readonly version: string;
  readonly commitSha: string;
  readonly syncedAt: string;
  readonly license: string;
  readonly excluded: readonly string[];
  readonly fileCount: number;
  readonly effectCount: number;
}

export interface VisualBiblePaletteToken {
  readonly hex: readonly string[];
  readonly role?: string;
}

export interface VisualBibleLike {
  readonly preset?: string;
  readonly palette_tokens?: Readonly<Record<string, VisualBiblePaletteToken>>;
  readonly layers_60_30_10?: Readonly<{
    readonly accent_alert_10?: readonly string[];
    readonly foreground_30?: readonly string[];
    readonly background_60?: readonly string[];
  }>;
}

export interface DualPlaneSheetManifest {
  readonly formatVersion: 1;
  readonly id: string;
  readonly name: string;
  readonly source: string;
  readonly license: string;
  readonly frameSize: readonly [number, number];
  readonly pivot: readonly [number, number];
  readonly fps: number;
  readonly loop: boolean;
  readonly frameCount: number;
  readonly columns: number;
  readonly rows: number;
  readonly colorImage: string;
  readonly lightImage: string | null;
  readonly hasLight: boolean;
  readonly act: PixelfxActTiming | null;
}

/** Structural subset of `@game-kit/plugin-feel`'s FeelBus/FeedbackPort for optional decoupling. */
export interface PixelfxFeelBridge {
  onHitstop?(durationMs: number): void;
  onCameraPulse?(impulsePx: number, intensity: number): void;
  onLightPulse?(intensity: number, paletteToken?: string): void;
}
