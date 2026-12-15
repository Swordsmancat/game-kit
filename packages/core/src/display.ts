/**
 * Display preferences shared by renderer UI and desktop hosts.
 * Kept free of DOM, Electron, or Node dependencies so every target imports the exact same contract.
 */
export type WindowMode = 'windowed' | 'borderless' | 'fullscreen';

export interface Resolution {
  readonly width: number;
  readonly height: number;
}

export interface DisplayPrefs {
  readonly windowMode: WindowMode;
  readonly resolution: Resolution;
}

export interface ResolutionBounds {
  readonly minWidth: number;
  readonly maxWidth: number;
  readonly minHeight: number;
  readonly maxHeight: number;
}

export const DEFAULT_WINDOW_MODE: WindowMode = 'windowed';
export const DEFAULT_RESOLUTION: Resolution = { width: 1280, height: 720 };

export const DEFAULT_RESOLUTION_BOUNDS: ResolutionBounds = {
  minWidth: 960,
  maxWidth: 7680,
  minHeight: 540,
  maxHeight: 4320,
};

export const RESOLUTION_PRESETS: readonly Resolution[] = [
  { width: 1280, height: 720 },
  { width: 1600, height: 900 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
];

export function normalizeWindowMode(value: unknown): WindowMode | null {
  return value === 'windowed' || value === 'borderless' || value === 'fullscreen' ? value : null;
}

export function normalizeResolution(
  value: unknown,
  bounds: ResolutionBounds = DEFAULT_RESOLUTION_BOUNDS,
): Resolution | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const width = Number(raw.width);
  const height = Number(raw.height);
  if (!Number.isInteger(width) || !Number.isInteger(height)) return null;
  if (width < bounds.minWidth || width > bounds.maxWidth) return null;
  if (height < bounds.minHeight || height > bounds.maxHeight) return null;
  return { width, height };
}

export function resolutionKey(resolution: Resolution): string {
  return `${resolution.width}x${resolution.height}`;
}

export function parseResolutionKey(
  key: string,
  bounds: ResolutionBounds = DEFAULT_RESOLUTION_BOUNDS,
): Resolution | null {
  const match = /^(\d+)x(\d+)$/.exec(key);
  if (!match) return null;
  return normalizeResolution({ width: Number(match[1]), height: Number(match[2]) }, bounds);
}
