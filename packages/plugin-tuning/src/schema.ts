/**
 * Pure parameter schema, atomic validation, and deterministic config hashing.
 * ZERO DOM / ZERO Node I/O.
 */

export type ParameterValue = number | string | boolean;

export type ParameterType = 'int' | 'float' | 'percent01' | 'percent100' | 'enum' | 'bool';

export type ParameterBoundary =
  | 'immediate'
  | 'nextTick'
  | 'nextAction'
  | 'nextBattle'
  | 'nextRun'
  | 'reload';

export interface ParameterDefinition<T extends ParameterValue = ParameterValue> {
  readonly id: string;
  readonly description: string;
  readonly type: ParameterType;
  readonly unit?: string;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly enumValues?: readonly string[];
  readonly defaultValue: T;
  readonly defaultSource: string;
  readonly group: string;
  readonly tags?: readonly string[];
  readonly boundary: ParameterBoundary;
}

export interface CrossParameterConstraint {
  readonly id: string;
  readonly description: string;
  readonly validate: (values: Readonly<Record<string, ParameterValue>>) => string | null;
}

export interface ParameterSchema {
  readonly version: string;
  readonly parameters: readonly ParameterDefinition[];
  readonly constraints?: readonly CrossParameterConstraint[];
}

export interface ParameterValidationIssue {
  readonly id: string;
  readonly code:
    | 'UNKNOWN_PARAMETER'
    | 'INVALID_TYPE'
    | 'OUT_OF_RANGE'
    | 'INVALID_STEP'
    | 'INVALID_ENUM'
    | 'CONSTRAINT_VIOLATION';
  readonly message: string;
}

export interface ParameterValidationResult {
  readonly ok: boolean;
  readonly issues: readonly ParameterValidationIssue[];
}

const BOUNDARY_ORDER: Readonly<Record<ParameterBoundary, number>> = {
  immediate: 0,
  nextTick: 1,
  nextAction: 2,
  nextBattle: 3,
  nextRun: 4,
  reload: 5,
};

export function isBoundarySatisfied(
  paramBoundary: ParameterBoundary,
  reachedBoundary: ParameterBoundary,
): boolean {
  return BOUNDARY_ORDER[reachedBoundary] >= BOUNDARY_ORDER[paramBoundary];
}

export function buildDefaultValues(
  schema: ParameterSchema,
): Readonly<Record<string, ParameterValue>> {
  const out: Record<string, ParameterValue> = {};
  for (const param of schema.parameters) {
    out[param.id] = param.defaultValue;
  }
  return out;
}

export function indexParameterSchema(
  schema: ParameterSchema,
): ReadonlyMap<string, ParameterDefinition> {
  const map = new Map<string, ParameterDefinition>();
  for (const param of schema.parameters) {
    map.set(param.id, param);
  }
  return map;
}

export function validateParameterValue(
  def: ParameterDefinition,
  value: unknown,
): ParameterValidationIssue | null {
  if (def.type === 'bool') {
    if (typeof value !== 'boolean') {
      return { id: def.id, code: 'INVALID_TYPE', message: `Expected boolean for ${def.id}` };
    }
    return null;
  }
  if (def.type === 'enum') {
    if (typeof value !== 'string') {
      return { id: def.id, code: 'INVALID_TYPE', message: `Expected string enum for ${def.id}` };
    }
    if (!def.enumValues || !def.enumValues.includes(value)) {
      return {
        id: def.id,
        code: 'INVALID_ENUM',
        message: `Value "${value}" is not in allowed enum [${(def.enumValues ?? []).join(', ')}]`,
      };
    }
    return null;
  }

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return { id: def.id, code: 'INVALID_TYPE', message: `Expected finite number for ${def.id}` };
  }
  if (def.type === 'int' && !Number.isInteger(value)) {
    return { id: def.id, code: 'INVALID_TYPE', message: `Expected integer for ${def.id}, got ${value}` };
  }

  const effectiveMin = def.min ?? (def.type === 'percent01' || def.type === 'percent100' ? 0 : undefined);
  const effectiveMax = def.max ?? (def.type === 'percent01' ? 1 : def.type === 'percent100' ? 100 : undefined);
  if (effectiveMin !== undefined && value < effectiveMin) {
    return {
      id: def.id,
      code: 'OUT_OF_RANGE',
      message: `${def.id} value ${value} < min ${effectiveMin}`,
    };
  }
  if (effectiveMax !== undefined && value > effectiveMax) {
    return {
      id: def.id,
      code: 'OUT_OF_RANGE',
      message: `${def.id} value ${value} > max ${effectiveMax}`,
    };
  }
  if (def.step !== undefined && def.step > 0) {
    const base = effectiveMin ?? 0;
    const ratio = (value - base) / def.step;
    if (Math.abs(ratio - Math.round(ratio)) > 1e-6) {
      return {
        id: def.id,
        code: 'INVALID_STEP',
        message: `${def.id} value ${value} does not align with step ${def.step}`,
      };
    }
  }
  return null;
}

/**
 * Atomically validates a batch of overrides against schema definitions and cross-parameter constraints.
 * Either all overrides are valid, or the whole batch is rejected.
 */
export function validateParameterOverrides(
  schema: ParameterSchema,
  currentValues: Readonly<Record<string, ParameterValue>>,
  overrides: Readonly<Record<string, unknown>>,
  options?: { readonly skipConstraints?: boolean },
): ParameterValidationResult {
  if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) {
    return { ok: false, issues: [{ id: 'overrides', code: 'INVALID_TYPE', message: 'Expected a parameter object' }] };
  }
  const byId = indexParameterSchema(schema);
  const issues: ParameterValidationIssue[] = [];
  const candidate: Record<string, ParameterValue> = { ...currentValues };

  for (const [id, value] of Object.entries(overrides)) {
    const def = byId.get(id);
    if (!def) {
      issues.push({
        id,
        code: 'UNKNOWN_PARAMETER',
        message: `Unknown parameter "${id}"`,
      });
      continue;
    }
    const issue = validateParameterValue(def, value);
    if (issue) {
      issues.push(issue);
      continue;
    }
    candidate[id] = value as ParameterValue;
  }

  if (issues.length === 0 && !options?.skipConstraints && schema.constraints) {
    for (const constraint of schema.constraints) {
      const error = constraint.validate(candidate);
      if (error) {
        issues.push({
          id: constraint.id,
          code: 'CONSTRAINT_VIOLATION',
          message: error,
        });
      }
    }
  }

  return { ok: issues.length === 0, issues };
}

/** Stable FNV-1a 32-bit hash of sorted effective parameter values (zero Node/DOM deps). */
export function computeConfigHash(values: Readonly<Record<string, ParameterValue>>): string {
  const keys = Object.keys(values).sort((a, b) => a.localeCompare(b));
  const canonical = JSON.stringify(keys.map((k) => [k, values[k]]));
  let hash = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i += 1) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `cfg-${hash.toString(16).padStart(8, '0')}`;
}
