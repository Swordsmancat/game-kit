/**
 * Pure, zero-DOM scene lifecycle & input focus stack.
 * - Maps device codes to semantic player intents.
 * - Enforces modal exclusive input capture and restores focus on pop.
 * - Guarantees press-once semantics (no repeat firing while held) and clears held intents on blur.
 */

export type InputIntentHandler<TIntent extends string> = (intent: TIntent) => void;

export interface InputLayerOptions<TIntent extends string> {
  readonly id: string;
  /** When true, blocks lower layers from receiving mapped intents (e.g. pause menu or dialog). */
  readonly exclusive?: boolean;
  /** Optional subset of intents captured by this layer; omitted means all intents when exclusive. */
  readonly captureIntents?: readonly TIntent[];
  readonly onIntent?: InputIntentHandler<TIntent>;
}

export interface InputFocusStack<TIntent extends string> {
  /** Maps a physical device key/button code to a semantic player intent. */
  bind(deviceCode: string, intent: TIntent): void;
  unbind(deviceCode: string): void;
  /** Pushes an input layer onto the focus stack and returns its disposer. */
  pushLayer(layer: InputLayerOptions<TIntent>): () => void;
  popLayer(id?: string): void;
  activeLayerId(): string | null;
  /** Processes a physical key/button press. Repeated keyDown while held is ignored (press-once). */
  pressDevice(deviceCode: string, repeat?: boolean): boolean;
  /** Processes a physical key/button release. */
  releaseDevice(deviceCode: string): void;
  /** Dispatches a semantic intent directly (e.g. UI click or gamepad action) to the focused layer. */
  dispatchIntent(intent: TIntent): boolean;
  /** Returns whether a semantic intent is currently held (false when blurred or blocked by exclusive modal). */
  isIntentHeld(intent: TIntent, layerId?: string): boolean;
  /** Clears all held device inputs on window blur / focus loss so movement never sticks. */
  blur(): void;
}

export function createInputFocusStack<TIntent extends string>(
  initialBindings?: Readonly<Record<string, TIntent>>,
): InputFocusStack<TIntent> {
  const bindings = new Map<string, TIntent>(initialBindings ? Object.entries(initialBindings) : []);
  const layers: InputLayerOptions<TIntent>[] = [];
  const heldDevices = new Set<string>();

  const canLayerReceive = (layerId: string, intent: TIntent): boolean => {
    for (let i = layers.length - 1; i >= 0; i -= 1) {
      const layer = layers[i]!;
      if (layer.id === layerId) return true;
      if (layer.exclusive) {
        if (!layer.captureIntents || layer.captureIntents.includes(intent)) {
          return false;
        }
      }
    }
    return false;
  };

  const routeIntent = (intent: TIntent): boolean => {
    for (let i = layers.length - 1; i >= 0; i -= 1) {
      const layer = layers[i]!;
      const captures = !layer.captureIntents || layer.captureIntents.includes(intent);
      if (captures && layer.onIntent) {
        layer.onIntent(intent);
        return true;
      }
      if (layer.exclusive && captures) {
        return false;
      }
    }
    return false;
  };

  return {
    bind(deviceCode, intent) {
      bindings.set(deviceCode, intent);
    },

    unbind(deviceCode) {
      bindings.delete(deviceCode);
      heldDevices.delete(deviceCode);
    },

    pushLayer(layer) {
      const existingIdx = layers.findIndex((l) => l.id === layer.id);
      if (existingIdx !== -1) layers.splice(existingIdx, 1);
      layers.push(layer);
      if (layer.exclusive) {
        // Prevent held movement keys from leaking across modal open.
        heldDevices.clear();
      }
      let disposed = false;
      return () => {
        if (disposed) return;
        disposed = true;
        const idx = layers.findIndex((l) => l.id === layer.id);
        if (idx !== -1) layers.splice(idx, 1);
      };
    },

    popLayer(id) {
      if (layers.length === 0) return;
      if (!id) {
        layers.pop();
        return;
      }
      const idx = layers.findIndex((l) => l.id === id);
      if (idx !== -1) layers.splice(idx, 1);
    },

    activeLayerId() {
      return layers.length > 0 ? layers[layers.length - 1]!.id : null;
    },

    pressDevice(deviceCode, repeat = false) {
      if (repeat || heldDevices.has(deviceCode)) return false;
      heldDevices.add(deviceCode);
      const intent = bindings.get(deviceCode);
      if (!intent) return false;
      return routeIntent(intent);
    },

    releaseDevice(deviceCode) {
      heldDevices.delete(deviceCode);
    },

    dispatchIntent(intent) {
      return routeIntent(intent);
    },

    isIntentHeld(intent, layerId) {
      let held = false;
      for (const code of heldDevices) {
        if (bindings.get(code) === intent) {
          held = true;
          break;
        }
      }
      if (!held) return false;
      if (layerId === undefined) return true;
      return canLayerReceive(layerId, intent);
    },

    blur() {
      heldDevices.clear();
    },
  };
}

export type SceneCleanup = () => void | Promise<void>;

export interface SceneContext {
  readonly sceneId: string;
  onExit(fn: SceneCleanup): void;
}

export interface SceneDefinition {
  readonly id: string;
  enter(ctx: SceneContext): void | Promise<void>;
}

export interface SceneManager {
  currentSceneId(): string | null;
  enter(scene: SceneDefinition): Promise<void>;
  exitCurrent(): Promise<void>;
}

/**
 * Single-active-scene manager ensuring every scene-owned subscription/resource
 * registered via `ctx.onExit` is cleaned up in reverse order before the next scene enters.
 */
export function createSceneManager(): SceneManager {
  let activeId: string | null = null;
  let cleanups: SceneCleanup[] = [];
  let transitionSeq = 0;
  let pendingCleanup: Promise<void> = Promise.resolve();

  const runCleanups = async (list: SceneCleanup[]): Promise<void> => {
    const errors: unknown[] = [];
    while (list.length > 0) {
      const fn = list.pop()!;
      try {
        await fn();
      } catch (err) {
        errors.push(err);
      }
    }
    if (errors.length === 1) throw errors[0];
    if (errors.length > 1) {
      throw new AggregateError(errors, `${errors.length} scene cleanup(s) failed`);
    }
  };

  const drainActive = (): Promise<void> => {
    const toRun = cleanups;
    cleanups = [];
    activeId = null;
    const prev = pendingCleanup;
    const next = prev.catch(() => {}).then(() => runCleanups(toRun));
    pendingCleanup = next.catch(() => {});
    return next;
  };

  return {
    currentSceneId() {
      return activeId;
    },

    async exitCurrent() {
      transitionSeq += 1;
      await drainActive();
    },

    async enter(scene) {
      const seq = ++transitionSeq;
      await drainActive();

      if (seq !== transitionSeq) return;
      const localCleanups: SceneCleanup[] = [];
      const lateCleanups: Promise<void>[] = [];
      activeId = scene.id;
      cleanups = localCleanups;

      try {
        await scene.enter({
          sceneId: scene.id,
          onExit(fn) {
            if (seq !== transitionSeq) {
              lateCleanups.push(Promise.resolve().then(() => fn()).catch(() => {}));
              return;
            }
            localCleanups.push(fn);
          },
        });
      } catch (err) {
        if (cleanups === localCleanups) {
          cleanups = [];
          activeId = null;
        }
        try {
          await runCleanups(localCleanups);
        } catch (cleanupErr) {
          throw new AggregateError([err, cleanupErr], `Scene "${scene.id}" enter and rollback both failed`);
        }
        throw err;
      }

      if (seq !== transitionSeq) {
        if (cleanups === localCleanups) {
          cleanups = [];
          activeId = null;
        }
        await runCleanups(localCleanups);
        if (lateCleanups.length > 0) await Promise.all(lateCleanups);
      }
    },
  };
}
