/**
 * Pure, zero-DOM gamepad normalization & persistent keyboard/gamepad rebinding store.
 * Designed for Steam / Steam Deck / desktop action games with zero browser runtime imports.
 */
import { activeStorage, type HostStorageBridge } from '@game-kit/core';

/** Standard W3C Gamepad button indices (Xbox / Steam Deck / DualSense layout). */
export const STANDARD_GAMEPAD_BUTTONS = {
  south: 0, // A / Cross
  east: 1, // B / Circle
  west: 2, // X / Square
  north: 3, // Y / Triangle
  lb: 4,
  rb: 5,
  lt: 6,
  rt: 7,
  back: 8,
  start: 9,
  ls: 10,
  rs: 11,
  dpadUp: 12,
  dpadDown: 13,
  dpadLeft: 14,
  dpadRight: 15,
} as const;

export type StandardGamepadButtonName = keyof typeof STANDARD_GAMEPAD_BUTTONS;

export interface GamepadButtonLike {
  readonly pressed: boolean;
  readonly value?: number;
}

export interface GamepadLike {
  readonly id: string;
  readonly index: number;
  readonly connected: boolean;
  readonly axes: readonly number[];
  readonly buttons: readonly (GamepadButtonLike | null | undefined)[];
}

export interface StickVector {
  readonly x: number;
  readonly y: number;
  readonly magnitude: number;
}

export interface GamepadPollSnapshot {
  readonly connected: boolean;
  readonly index: number | null;
  readonly id: string | null;
  readonly move: StickVector;
  readonly aim: StickVector;
  readonly aimActive: boolean;
  readonly pressedButtons: ReadonlySet<number>;
  readonly justPressedButtons: ReadonlySet<number>;
  readonly anyInput: boolean;
}

export interface GamepadMapperOptions {
  /** Radial deadzone for left stick movement. Default: `0.18`. */
  readonly moveDeadzone?: number;
  /** Radial deadzone for right stick aiming. Default: `0.22`. */
  readonly aimDeadzone?: number;
  /** Analog trigger press threshold for LT/RT buttons. Default: `0.35`. */
  readonly triggerThreshold?: number;
}

export interface GamepadMapper {
  poll(pads: readonly (GamepadLike | null | undefined)[]): GamepadPollSnapshot;
  reset(): void;
}

export function applyRadialDeadzone(rawX: number, rawY: number, deadzone = 0.18): StickVector {
  const x = Number.isFinite(rawX) ? rawX : 0;
  const y = Number.isFinite(rawY) ? rawY : 0;
  const dz = Math.max(0, Math.min(0.95, deadzone));
  const rawMag = Math.hypot(x, y);
  if (rawMag <= dz) {
    return { x: 0, y: 0, magnitude: 0 };
  }
  const scaled = Math.min(1, (rawMag - dz) / (1 - dz));
  const nx = x / rawMag;
  const ny = y / rawMag;
  return { x: nx * scaled, y: ny * scaled, magnitude: scaled };
}

function isButtonActive(btn: GamepadButtonLike | null | undefined, threshold: number): boolean {
  if (!btn) return false;
  if (btn.pressed) return true;
  return typeof btn.value === 'number' && Number.isFinite(btn.value) && btn.value >= threshold;
}

export function createGamepadMapper(options: GamepadMapperOptions = {}): GamepadMapper {
  const moveDeadzone = options.moveDeadzone ?? 0.18;
  const aimDeadzone = options.aimDeadzone ?? 0.22;
  const triggerThreshold = options.triggerThreshold ?? 0.35;

  let activeIndex: number | null = null;
  let prevPressed = new Set<number>();

  const emptySnapshot = (): GamepadPollSnapshot => ({
    connected: false,
    index: null,
    id: null,
    move: { x: 0, y: 0, magnitude: 0 },
    aim: { x: 0, y: 0, magnitude: 0 },
    aimActive: false,
    pressedButtons: new Set<number>(),
    justPressedButtons: new Set<number>(),
    anyInput: false,
  });

  return {
    reset() {
      activeIndex = null;
      prevPressed = new Set<number>();
    },

    poll(pads) {
      const connectedPads: GamepadLike[] = [];
      for (const pad of pads) {
        if (pad && pad.connected) connectedPads.push(pad);
      }
      if (connectedPads.length === 0) {
        activeIndex = null;
        prevPressed = new Set<number>();
        return emptySnapshot();
      }

      let pad = activeIndex !== null ? connectedPads.find((p) => p.index === activeIndex) : undefined;
      if (!pad) {
        pad = connectedPads[0]!;
        activeIndex = pad.index;
        prevPressed = new Set<number>();
      }

      const pressed = new Set<number>();
      const justPressed = new Set<number>();
      for (let i = 0; i < pad.buttons.length; i += 1) {
        if (isButtonActive(pad.buttons[i], triggerThreshold)) {
          pressed.add(i);
          if (!prevPressed.has(i)) justPressed.add(i);
        }
      }
      prevPressed = pressed;

      let move = applyRadialDeadzone(pad.axes[0] ?? 0, pad.axes[1] ?? 0, moveDeadzone);
      if (move.magnitude === 0) {
        const dx =
          (pressed.has(STANDARD_GAMEPAD_BUTTONS.dpadRight) ? 1 : 0) -
          (pressed.has(STANDARD_GAMEPAD_BUTTONS.dpadLeft) ? 1 : 0);
        const dy =
          (pressed.has(STANDARD_GAMEPAD_BUTTONS.dpadDown) ? 1 : 0) -
          (pressed.has(STANDARD_GAMEPAD_BUTTONS.dpadUp) ? 1 : 0);
        if (dx !== 0 || dy !== 0) {
          const len = Math.hypot(dx, dy);
          move = { x: dx / len, y: dy / len, magnitude: 1 };
        }
      }

      const aim = applyRadialDeadzone(pad.axes[2] ?? 0, pad.axes[3] ?? 0, aimDeadzone);
      const aimActive = aim.magnitude > 0;
      const anyInput = pressed.size > 0 || move.magnitude > 0 || aimActive;

      return {
        connected: true,
        index: pad.index,
        id: pad.id,
        move,
        aim,
        aimActive,
        pressedButtons: pressed,
        justPressedButtons: justPressed,
        anyInput,
      };
    },
  };
}

export type InputDeviceKind = 'kbm' | 'gamepad';

export interface InputBindingMap<TAction extends string> {
  readonly keyboard: Readonly<Record<TAction, readonly string[]>>;
  readonly gamepad: Readonly<Record<TAction, readonly number[]>>;
}

export interface InputBindingStoreOptions<TAction extends string> {
  readonly key: string;
  readonly defaults: () => InputBindingMap<TAction>;
  readonly getStorage?: () => HostStorageBridge | null;
}

export interface InputBindingStore<TAction extends string> {
  getBindings(): InputBindingMap<TAction>;
  rebindKeyboard(action: TAction, codes: readonly string[]): InputBindingMap<TAction>;
  rebindGamepad(action: TAction, buttons: readonly number[]): InputBindingMap<TAction>;
  reset(): InputBindingMap<TAction>;
  matchesKeyboard(action: TAction, code: string): boolean;
  matchesGamepad(action: TAction, buttonIndex: number): boolean;
  anyGamepadJustPressed(action: TAction, snapshot: GamepadPollSnapshot): boolean;
  anyGamepadPressed(action: TAction, snapshot: GamepadPollSnapshot): boolean;
  getActiveDevice(): InputDeviceKind;
  setActiveDevice(device: InputDeviceKind): void;
}

function sanitizeCodeList(candidate: unknown, fallback: readonly string[]): readonly string[] {
  if (!Array.isArray(candidate)) return [...fallback];
  const clean = Array.from(
    new Set(
      candidate
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim()),
    ),
  );
  return clean.length > 0 ? clean : [...fallback];
}

function sanitizeButtonList(candidate: unknown, fallback: readonly number[]): readonly number[] {
  if (!Array.isArray(candidate)) return [...fallback];
  const clean = Array.from(
    new Set(
      candidate.filter(
        (item): item is number => typeof item === 'number' && Number.isInteger(item) && item >= 0 && item <= 31,
      ),
    ),
  );
  return clean.length > 0 ? clean : [...fallback];
}

function cloneBindings<TAction extends string>(source: InputBindingMap<TAction>): InputBindingMap<TAction> {
  const keyboard = {} as Record<TAction, readonly string[]>;
  const gamepad = {} as Record<TAction, readonly number[]>;
  for (const action of Object.keys(source.keyboard) as TAction[]) {
    keyboard[action] = [...source.keyboard[action]];
  }
  for (const action of Object.keys(source.gamepad) as TAction[]) {
    gamepad[action] = [...source.gamepad[action]];
  }
  return { keyboard, gamepad };
}

/**
 * Persistent keyboard & gamepad binding store backed by `HostStorageBridge`.
 * Validates loaded JSON against declared default actions so corrupt or partial data never breaks controls.
 */
export function createInputBindingStore<TAction extends string>(
  options: InputBindingStoreOptions<TAction>,
): InputBindingStore<TAction> {
  const resolveStorage = options.getStorage ?? (() => activeStorage());
  const actions = Object.keys(options.defaults().keyboard) as TAction[];

  const sanitize = (raw: unknown): InputBindingMap<TAction> => {
    const base = options.defaults();
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return cloneBindings(base);
    const rec = raw as Record<string, unknown>;
    const rawKb =
      typeof rec.keyboard === 'object' && rec.keyboard !== null && !Array.isArray(rec.keyboard)
        ? (rec.keyboard as Record<string, unknown>)
        : {};
    const rawGp =
      typeof rec.gamepad === 'object' && rec.gamepad !== null && !Array.isArray(rec.gamepad)
        ? (rec.gamepad as Record<string, unknown>)
        : {};
    const keyboard = {} as Record<TAction, readonly string[]>;
    const gamepad = {} as Record<TAction, readonly number[]>;
    for (const action of actions) {
      keyboard[action] = sanitizeCodeList(rawKb[action], base.keyboard[action]);
      gamepad[action] = sanitizeButtonList(rawGp[action], base.gamepad[action]);
    }
    return { keyboard, gamepad };
  };

  const loadInitial = (): InputBindingMap<TAction> => {
    try {
      const storage = resolveStorage();
      const rawText = storage?.getItem(options.key);
      if (!rawText) return cloneBindings(options.defaults());
      return sanitize(JSON.parse(rawText));
    } catch {
      return cloneBindings(options.defaults());
    }
  };

  let current = loadInitial();
  let activeDevice: InputDeviceKind = 'kbm';

  const persist = (): void => {
    try {
      resolveStorage()?.setItem(options.key, JSON.stringify(current));
    } catch {
      // Ignore read-only / private browsing storage failures for control preferences.
    }
  };

  return {
    getBindings() {
      return cloneBindings(current);
    },

    rebindKeyboard(action, codes) {
      if (!Object.hasOwn(current.keyboard, action)) return cloneBindings(current);
      const clean = sanitizeCodeList(codes, current.keyboard[action]);
      current = {
        keyboard: { ...current.keyboard, [action]: clean },
        gamepad: current.gamepad,
      };
      persist();
      return cloneBindings(current);
    },

    rebindGamepad(action, buttons) {
      if (!Object.hasOwn(current.gamepad, action)) return cloneBindings(current);
      const clean = sanitizeButtonList(buttons, current.gamepad[action]);
      current = {
        keyboard: current.keyboard,
        gamepad: { ...current.gamepad, [action]: clean },
      };
      persist();
      return cloneBindings(current);
    },

    reset() {
      current = cloneBindings(options.defaults());
      persist();
      return cloneBindings(current);
    },

    matchesKeyboard(action, code) {
      const list = current.keyboard[action];
      return Boolean(list && list.includes(code));
    },

    matchesGamepad(action, buttonIndex) {
      const list = current.gamepad[action];
      return Boolean(list && list.includes(buttonIndex));
    },

    anyGamepadJustPressed(action, snapshot) {
      const list = current.gamepad[action];
      if (!list) return false;
      for (const btn of list) {
        if (snapshot.justPressedButtons.has(btn)) return true;
      }
      return false;
    },

    anyGamepadPressed(action, snapshot) {
      const list = current.gamepad[action];
      if (!list) return false;
      for (const btn of list) {
        if (snapshot.pressedButtons.has(btn)) return true;
      }
      return false;
    },

    getActiveDevice() {
      return activeDevice;
    },

    setActiveDevice(device) {
      activeDevice = device;
    },
  };
}
