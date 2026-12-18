/**
 * Pure tuning session store: separates official defaults from session overrides,
 * enforces effective boundaries, and produces immutable snapshots, diffs, and patches.
 * ZERO DOM / ZERO Node I/O.
 */
import {
  buildDefaultValues,
  computeConfigHash,
  indexParameterSchema,
  isBoundarySatisfied,
  validateParameterOverrides,
  type ParameterBoundary,
  type ParameterDefinition,
  type ParameterSchema,
  type ParameterValidationIssue,
  type ParameterValue,
} from './schema';

export interface TuningDiffEntry {
  readonly id: string;
  readonly defaultValue: ParameterValue;
  readonly value: ParameterValue;
  readonly boundary: ParameterBoundary;
  readonly defaultSource: string;
  readonly status: 'active' | 'pending';
}

export interface TuningDiff {
  readonly schemaVersion: string;
  readonly hash: string;
  readonly active: readonly TuningDiffEntry[];
  readonly pending: readonly TuningDiffEntry[];
}

export interface TuningSnapshot {
  readonly schemaVersion: string;
  readonly values: Readonly<Record<string, ParameterValue>>;
  readonly activeOverrides: Readonly<Record<string, ParameterValue>>;
  readonly pendingOverrides: Readonly<Record<string, ParameterValue>>;
  readonly hash: string;
}

export interface TuningSetResult {
  readonly ok: boolean;
  readonly issues: readonly ParameterValidationIssue[];
  readonly applied: readonly string[];
  readonly pending: readonly string[];
  readonly requiresReload: boolean;
  readonly snapshot: TuningSnapshot;
}

export interface TuningExportPatch {
  readonly schemaVersion: string;
  readonly hash: string;
  readonly changes: readonly {
    readonly id: string;
    readonly from: ParameterValue;
    readonly to: ParameterValue;
    readonly boundary: ParameterBoundary;
    readonly defaultSource: string;
    readonly pending: boolean;
  }[];
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface TuningSession {
  readonly schema: ParameterSchema;
  list(filter?: { readonly group?: string; readonly tag?: string }): readonly ParameterDefinition[];
  describe(id: string): ParameterDefinition | null;
  getValue<T extends ParameterValue = ParameterValue>(id: string): T | undefined;
  getValues(): Readonly<Record<string, ParameterValue>>;
  snapshot(): TuningSnapshot;
  set(
    overrides: Readonly<Record<string, unknown>>,
    options?: { readonly boundary?: ParameterBoundary },
  ): TuningSetResult;
  advanceBoundary(boundary: ParameterBoundary): readonly string[];
  reset(ids?: readonly string[], options?: { readonly boundary?: ParameterBoundary }): TuningSetResult;
  diff(): TuningDiff;
  exportPatch(metadata?: Readonly<Record<string, unknown>>): TuningExportPatch;
  fork(): TuningSession;
}

export function createTuningSession(
  schema: ParameterSchema,
  initialOverrides?: Readonly<Record<string, ParameterValue>>,
  initialPendingOverrides?: Readonly<Record<string, ParameterValue>>,
): TuningSession {
  const defaults = buildDefaultValues(schema);
  const byId = indexParameterSchema(schema);
  const activeOverrides = new Map<string, ParameterValue>();
  const pendingOverrides = new Map<string, ParameterValue>();

  let cachedValues: Readonly<Record<string, ParameterValue>> | null = null;
  let cachedSnapshot: TuningSnapshot | null = null;

  const invalidateCache = (): void => {
    cachedValues = null;
    cachedSnapshot = null;
  };

  const getEffectiveValues = (): Readonly<Record<string, ParameterValue>> => {
    if (cachedValues) return cachedValues;
    const merged: Record<string, ParameterValue> = { ...defaults };
    for (const [k, v] of activeOverrides) merged[k] = v;
    cachedValues = Object.freeze(merged);
    return cachedValues;
  };

  const computeTargetValues = (): Record<string, ParameterValue> => {
    const merged: Record<string, ParameterValue> = { ...getEffectiveValues() };
    for (const [k, v] of pendingOverrides) merged[k] = v;
    return merged;
  };

  const makeSnapshot = (): TuningSnapshot => {
    if (cachedSnapshot) return cachedSnapshot;
    const values = getEffectiveValues();
    cachedSnapshot = Object.freeze({
      schemaVersion: schema.version,
      values,
      activeOverrides: Object.freeze(Object.fromEntries(activeOverrides)),
      pendingOverrides: Object.freeze(Object.fromEntries(pendingOverrides)),
      hash: computeConfigHash(values),
    });
    return cachedSnapshot;
  };

  if (initialOverrides && Object.keys(initialOverrides).length > 0) {
    const check = validateParameterOverrides(schema, defaults, initialOverrides);
    if (!check.ok) {
      throw new Error(`Invalid initial tuning overrides: ${check.issues.map((i) => i.message).join('; ')}`);
    }
    for (const [id, val] of Object.entries(initialOverrides)) {
      if (!Object.is(val, defaults[id])) {
        activeOverrides.set(id, val);
      }
    }
  }
  if (initialPendingOverrides && Object.keys(initialPendingOverrides).length > 0) {
    const check = validateParameterOverrides(schema, getEffectiveValues(), initialPendingOverrides);
    if (!check.ok) {
      throw new Error(`Invalid initial pending overrides: ${check.issues.map((i) => i.message).join('; ')}`);
    }
    for (const [id, val] of Object.entries(initialPendingOverrides)) {
      pendingOverrides.set(id, val);
    }
  }
  invalidateCache();

  const session: TuningSession = {
    schema,
    list(filter) {
      return schema.parameters.filter((p) => {
        if (filter?.group && p.group !== filter.group) return false;
        if (filter?.tag && !(p.tags ?? []).includes(filter.tag)) return false;
        return true;
      });
    },
    describe(id) {
      return byId.get(id) ?? null;
    },
    getValue<T extends ParameterValue = ParameterValue>(id: string) {
      if (activeOverrides.has(id)) return activeOverrides.get(id) as T;
      return defaults[id] as T | undefined;
    },
    getValues() {
      return getEffectiveValues();
    },
    snapshot: makeSnapshot,
    set(overrides, options) {
      const targetBase = computeTargetValues();
      const validation = validateParameterOverrides(schema, targetBase, overrides);
      if (!validation.ok) {
        return {
          ok: false,
          issues: validation.issues,
          applied: [],
          pending: [],
          requiresReload: false,
          snapshot: makeSnapshot(),
        };
      }

      const reached: ParameterBoundary = options?.boundary ?? 'immediate';
      const applied: string[] = [];
      const pending: string[] = [];
      let requiresReload = false;

      for (const [id, rawVal] of Object.entries(overrides)) {
        const def = byId.get(id)!;
        const val = rawVal as ParameterValue;
        if (def.boundary === 'reload' && !isBoundarySatisfied('reload', reached)) {
          requiresReload = true;
        }
        if (isBoundarySatisfied(def.boundary, reached)) {
          pendingOverrides.delete(id);
          if (Object.is(val, def.defaultValue)) activeOverrides.delete(id);
          else activeOverrides.set(id, val);
          applied.push(id);
        } else {
          pendingOverrides.set(id, val);
          pending.push(id);
        }
      }

      invalidateCache();
      return {
        ok: true,
        issues: [],
        applied,
        pending,
        requiresReload,
        snapshot: makeSnapshot(),
      };
    },
    advanceBoundary(boundary) {
      const committed: string[] = [];
      for (const [id, val] of Array.from(pendingOverrides.entries())) {
        const def = byId.get(id);
        if (!def) continue;
        if (isBoundarySatisfied(def.boundary, boundary)) {
          pendingOverrides.delete(id);
          if (Object.is(val, def.defaultValue)) activeOverrides.delete(id);
          else activeOverrides.set(id, val);
          committed.push(id);
        }
      }
      if (committed.length > 0) invalidateCache();
      return committed;
    },
    reset(ids, options) {
      const targetIds =
        ids && ids.length > 0
          ? ids
          : Array.from(new Set([...activeOverrides.keys(), ...pendingOverrides.keys()]));
      const resetPayload: Record<string, ParameterValue> = {};
      for (const id of targetIds) {
        const def = byId.get(id);
        if (!def) {
          return {
            ok: false,
            issues: [{ id, code: 'UNKNOWN_PARAMETER', message: `Unknown parameter "${id}"` }],
            applied: [],
            pending: [],
            requiresReload: false,
            snapshot: makeSnapshot(),
          };
        }
        resetPayload[id] = def.defaultValue;
      }
      return session.set(resetPayload, { boundary: options?.boundary ?? 'reload' });
    },
    diff() {
      const active: TuningDiffEntry[] = [];
      const pending: TuningDiffEntry[] = [];
      for (const def of schema.parameters) {
        if (activeOverrides.has(def.id)) {
          active.push({
            id: def.id,
            defaultValue: def.defaultValue,
            value: activeOverrides.get(def.id)!,
            boundary: def.boundary,
            defaultSource: def.defaultSource,
            status: 'active',
          });
        }
        if (pendingOverrides.has(def.id)) {
          pending.push({
            id: def.id,
            defaultValue: def.defaultValue,
            value: pendingOverrides.get(def.id)!,
            boundary: def.boundary,
            defaultSource: def.defaultSource,
            status: 'pending',
          });
        }
      }
      return {
        schemaVersion: schema.version,
        hash: makeSnapshot().hash,
        active,
        pending,
      };
    },
    exportPatch(metadata) {
      const d = session.diff();
      const changes = [
        ...d.active.map((e) => ({
          id: e.id,
          from: e.defaultValue,
          to: e.value,
          boundary: e.boundary,
          defaultSource: e.defaultSource,
          pending: false,
        })),
        ...d.pending.map((e) => ({
          id: e.id,
          from: e.defaultValue,
          to: e.value,
          boundary: e.boundary,
          defaultSource: e.defaultSource,
          pending: true,
        })),
      ];
      return {
        schemaVersion: schema.version,
        hash: d.hash,
        changes,
        metadata,
      };
    },
    fork() {
      return createTuningSession(
        schema,
        Object.fromEntries(activeOverrides),
        Object.fromEntries(pendingOverrides),
      );
    },
  };

  return session;
}
