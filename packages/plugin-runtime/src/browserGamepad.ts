/**
 * Thin, safe browser adapter for the Web Gamepad API & dual-rumble haptics.
 * Uses structural global access so `@game-kit/plugin-runtime` compiles cleanly without DOM lib.
 */
import type { GamepadLike } from './gamepadInput';

interface BrowserGamepadWithHaptics extends GamepadLike {
  readonly vibrationActuator?: {
    playEffect?(
      type: string,
      params: {
        startDelay?: number;
        duration: number;
        weakMagnitude: number;
        strongMagnitude: number;
      },
    ): Promise<unknown> | unknown;
  };
}

interface NavigatorLike {
  getGamepads?(): readonly (BrowserGamepadWithHaptics | null)[] | ArrayLike<BrowserGamepadWithHaptics | null>;
}

function getRawBrowserGamepads(): readonly (BrowserGamepadWithHaptics | null)[] {
  try {
    const nav = (globalThis as { readonly navigator?: NavigatorLike }).navigator;
    if (!nav || typeof nav.getGamepads !== 'function') return [];
    const list = nav.getGamepads();
    if (!list) return [];
    return Array.from(list);
  } catch {
    return [];
  }
}

/** Reads connected browser gamepads safely (returns `[]` when unsupported or restricted). */
export function readBrowserGamepads(): readonly (GamepadLike | null)[] {
  return getRawBrowserGamepads();
}

export interface GamepadRumbleOptions {
  readonly strong?: number;
  readonly weak?: number;
  readonly durationMs?: number;
}

/** Best-effort dual-rumble haptic pulse on the active gamepad index; silent no-op if unsupported. */
export function rumbleBrowserGamepad(index: number | null, options: GamepadRumbleOptions): void {
  if (index === null || index < 0) return;
  try {
    const pads = getRawBrowserGamepads();
    const pad = pads.find((p) => p && p.connected && p.index === index);
    const actuator = pad?.vibrationActuator;
    if (!actuator || typeof actuator.playEffect !== 'function') return;
    const duration = Math.max(10, Math.min(1000, Math.round(options.durationMs ?? 50)));
    const strongMagnitude = Math.max(0, Math.min(1, options.strong ?? 0.5));
    const weakMagnitude = Math.max(0, Math.min(1, options.weak ?? 0.3));
    const res = actuator.playEffect('dual-rumble', {
      startDelay: 0,
      duration,
      strongMagnitude,
      weakMagnitude,
    });
    if (res && typeof (res as Promise<unknown>).catch === 'function') {
      void (res as Promise<unknown>).catch(() => {});
    }
  } catch {
    // Ignore unsupported haptic implementations.
  }
}
