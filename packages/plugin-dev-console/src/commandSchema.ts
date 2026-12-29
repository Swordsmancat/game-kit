/** The JSON Schema subset used for command arguments. Game-specific payloads are
 * validated by their owners after the transport-independent shape check. */
import type { ExperimentConstraint } from '@game-kit/sim-tools';
import type { ConsoleMode } from './protocol';

type Property =
  | { readonly type: 'string'; readonly pattern?: string; readonly enum?: readonly string[] }
  | { readonly type: 'integer'; readonly minimum?: number; readonly maximum?: number }
  | { readonly type: 'number'; readonly minimum?: number; readonly maximum?: number }
  | { readonly type: 'boolean' }
  | { readonly type: readonly ['number', 'string', 'boolean'] }
  | { readonly type: readonly ['object', 'array']; readonly minItems: number; readonly minProperties: number }
  | { readonly type: 'array'; readonly items: Property; readonly minItems?: number; readonly uniqueItems?: boolean }
  | {
      readonly type: 'object';
      readonly description?: string;
      readonly minProperties?: number;
      readonly required?: readonly string[];
      readonly properties?: Readonly<Record<string, Property>>;
      readonly additionalProperties?: Property | false;
    };

export type CommandSchema = {
  readonly type: 'object';
  readonly properties: Readonly<Record<string, Property>>;
  readonly required: readonly string[];
  readonly additionalProperties: false;
  readonly anyOf?: readonly CommandSchema[];
};

const text = { type: 'string', pattern: '\\S' } as const;
const strings = { type: 'array', items: text } as const;
const flag = { type: 'boolean' } as const;
const nonnegative = { type: 'integer', minimum: 0 } as const;
const positive = { type: 'integer', minimum: 1 } as const;
const parameter = { type: ['number', 'string', 'boolean'] } as const;
const payload = { type: 'object', minProperties: 1 } as const;
const constraint = {
  type: 'object', required: ['metric', 'op', 'value'], additionalProperties: false,
  description: 'Defaults to the pooled mean. Optionally select one experiment policy and require a minimum count or fraction of applicable runs. invalidStateCount accepts no qualifiers.',
  properties: {
    metric: text, op: { type: 'string', enum: ['equals', 'notEquals', 'gte', 'lte', 'gt', 'lt'] }, value: { type: 'number' },
    policy: text, stat: { type: 'string', enum: ['mean', 'p50', 'p95'] },
    minCoverage: { type: 'number', minimum: 0, maximum: 1 }, minSamples: { ...positive, maximum: Number.MAX_SAFE_INTEGER },
  } satisfies Record<keyof ExperimentConstraint, Property>,
} as const;
const experiment = { ...payload, properties: { constraints: { type: 'array', items: constraint } } } as const;
const profiles = ['single-button', 'action', 'physics', 'rhythm', 'management', 'puzzle', 'deckbuilding', 'auto-battler', 'narrative', 'sandbox'] as const;
export const AUDIT_GATES = ['actionEntropy', 'dominantOption', 'skillGap', 'tension', 'agency', 'challenge', 'synergy', 'expertPlay'] as const;
export const AUDIT_ADVISORIES = ['pacingCurve', 'synergyLift', 'archetypeEnvelopes', 'firstSynergyTiming', 'burstConcentration', 'droughtTail'] as const;
const goals = [
  ...AUDIT_GATES, ...AUDIT_ADVISORIES, 'inputTiming', 'collisionControl', 'beatSync', 'cashFlow', 'solvability',
  'buildImpact', 'battleReadability', 'choiceConsequences', 'expression', 'closure',
] as const;
export type AuditProfile = typeof profiles[number];
export type AuditGoal = typeof goals[number];

function selection(choices: readonly string[]) {
  return { type: 'array', minItems: 1, uniqueItems: true, items: { type: 'string', enum: choices } } as const;
}

const fields = {
  game: text, session: text, scenario: text, level: text, seed: { ...nonnegative, maximum: 0xffffffff }, expectedRevision: nonnegative,
  requestId: text, cdp: text, mode: text, plan: payload, includeRepro: flag,
  fields: strings, full: flag, fromSnapshot: text, name: text, newSession: text,
  domain: text, intent: text, candidate: text, context: payload, from: text, saveAs: text,
  choices: { type: 'object', additionalProperties: text },
  map: { ...payload, required: ['board', 'rows'], additionalProperties: false, properties: {
    board: payload, rows: { type: 'array', items: payload }, revision: nonnegative, protectedIds: strings,
  } },
  edit: { ...payload, required: ['op'], properties: { op: { type: 'string', enum: ['set', 'mark', 'create', 'delete'] } } },
  approve: payload, undo: payload, verify: flag,
  apply: { type: 'object', required: ['game', 'request', 'approval', 'changes', 'impact', 'revision', 'source', 'valid', 'issues'],
    properties: { game: text, request: payload, approval: payload, changes: { type: 'array', items: payload, minItems: 1 },
      impact: payload, revision: text, source: text, valid: flag, issues: { type: 'array', items: payload } } },
  view: { type: 'string', enum: ['summary', 'focus', 'detail', 'trace'] },
  program: { ...payload, required: ['version', 'steps'], properties: { version: { type: 'integer', minimum: 1, maximum: 1 },
    steps: { type: 'array', items: payload, minItems: 1 }, name: text, parameters: { type: 'object' } }, additionalProperties: false },
  args: { type: 'object', additionalProperties: parameter },
  cursor: nonnegative, limit: positive, op: text, id: text, group: text, tag: text, query: text,
  overrides: { type: 'object', additionalProperties: parameter }, ids: { ...strings, minItems: 1 },
  boundary: { type: 'string', enum: ['immediate', 'nextTick', 'nextAction', 'nextBattle', 'nextRun', 'reload'] },
  record: payload, allowVersionMismatch: flag, experiment, split: text, param: text,
  table: payload, previous: payload, production: payload,
  values: { type: 'array', minItems: 1, items: parameter }, budget: positive,
  analyzer: text, field: text, metric: text,
  baselinePolicy: text, targetPolicy: text, lowThreshold: { type: 'number', minimum: 0, maximum: 1 },
  strategy: { type: 'string', enum: ['grid', 'adaptive'] },
  visual: flag, frame: text, frameMeta: text, bible: text, contactFrames: { ...strings, minItems: 2 }, strict: flag,
  searchBudget: nonnegative, searchTimeoutMs: positive, profiles: selection(profiles), goals: selection(goals),
} as const satisfies Record<string, Property>;

type Field = keyof typeof fields;

export function input(
  required: readonly Field[] = [],
  optional: readonly Field[] = [],
  options: { modes?: readonly ConsoleMode[]; op?: string; analyzer?: string; contentEdit?: boolean; contentQuery?: boolean } = {},
): CommandSchema {
  const properties: Record<string, Property> = { requestId: text };
  for (const key of required) properties[key] = fields[key];
  for (const key of optional) properties[key] = fields[key];
  properties.mode = { type: 'string', enum: options.modes ?? ['headless'] };
  if (options.op) properties.op = { type: 'string', enum: [options.op] };
  if (options.op === 'set') properties.overrides = { ...fields.overrides, minProperties: 1 };
  if (options.analyzer) properties.analyzer = { type: 'string', enum: [options.analyzer] };
  if (options.contentEdit) properties.edit = { type: ['object', 'array'], minItems: 1, minProperties: 1 };
  if (options.contentQuery) properties.view = { type: 'string', enum: [...fields.view.enum, 'guide', 'snapshot'] };
  return { type: 'object', required, properties, additionalProperties: false };
}

export function visual(required: readonly Field[] = [], optional: readonly Field[] = []): CommandSchema {
  return input(['mode', 'cdp', 'game', ...required], optional, { modes: ['visual'] });
}

/** Keep top-level properties for MCP clients that render forms, and retain each
 * complete variant so a field valid for one operation cannot leak into another. */
export function combineCommandSchemas(variants: readonly CommandSchema[]): CommandSchema {
  const first = variants[0]!;
  if (variants.length === 1) return first;
  const properties: Record<string, Property> = {};
  for (const variant of variants) {
    for (const [name, field] of Object.entries(variant.properties)) {
      const previous = properties[name];
      if (previous?.type === 'string' && previous.enum && field.type === 'string' && field.enum) {
        properties[name] = { type: 'string', enum: [...new Set([...previous.enum, ...field.enum])] };
      } else {
        properties[name] = field;
      }
    }
  }
  const required = first.required.filter((key) => variants.every((v) => v.required.includes(key)));
  return { type: 'object', properties, required, additionalProperties: false, anyOf: variants };
}

export function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function accepts(field: Property, value: unknown): boolean {
  switch (field.type) {
    case 'string':
      return typeof value === 'string' && (!field.pattern || /\S/.test(value)) && (!field.enum || field.enum.includes(value));
    case 'integer':
      return typeof value === 'number' && Number.isSafeInteger(value) && (field.minimum === undefined || value >= field.minimum)
        && (field.maximum === undefined || value <= field.maximum);
    case 'number':
      return typeof value === 'number' && Number.isFinite(value) && (field.minimum === undefined || value >= field.minimum)
        && (field.maximum === undefined || value <= field.maximum);
    case 'boolean':
      return typeof value === 'boolean';
    case 'array':
      if (!Array.isArray(value) || value.length < (field.minItems ?? 0)) return false;
      for (const item of value) if (!accepts(field.items, item)) return false;
      return !field.uniqueItems || new Set(value).size === value.length;
    case 'object': {
      if (!isObject(value)) return false;
      const keys = Object.keys(value);
      if (field.minProperties && keys.length < field.minProperties) return false;
      if (field.required?.some((key) => !Object.hasOwn(value, key))) return false;
      if (field.properties || field.additionalProperties !== undefined) {
        for (const key of keys) {
          const item = field.properties && Object.hasOwn(field.properties, key) ? field.properties[key] : field.additionalProperties;
          if (item === false || (item && !accepts(item, value[key]))) return false;
        }
      }
      return true;
    }
    default:
      if (field.type[0] === 'object') return Array.isArray(value) ? value.length > 0 : isObject(value) && Object.keys(value).length > 0;
      return typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value);
  }
}

export function validateInput(schema: CommandSchema, req: Readonly<Record<string, unknown>>): string | null {
  // The local transport owns artifactDir. MCP only accepts advertised tool fields.
  if (req.artifactDir !== undefined && !accepts(text, req.artifactDir)) return 'Invalid artifactDir';
  const keys = Object.keys(req).filter((key) => key !== 'command' && key !== 'artifactDir' && req[key] !== undefined);
  for (const key of keys) {
    if (!Object.hasOwn(schema.properties, key)) return `Unexpected argument "${key}"`;
    const field = schema.properties[key]!;
    if (!accepts(field, req[key])) {
      if (field.type === 'array' && field.items.type === 'string' && field.items.enum) {
        return `Invalid ${key}, choose one or more distinct values from ${field.items.enum.join(' | ')}`;
      }
      const choices = field.type === 'string' && field.enum ? field.enum.join(' | ') : field.type;
      return `Invalid ${key}, expected ${choices}`;
    }
  }
  const required = schema.required.find((key) => req[key] === undefined);
  if (required) return `Missing required argument "${required}"`;
  if (!schema.anyOf) return null;
  let missing: Set<string> | undefined;
  for (const variant of schema.anyOf) {
    if (!keys.every((key) => {
      const field = variant.properties[key];
      return field && (field === schema.properties[key] || accepts(field, req[key]));
    })) continue;
    const key = variant.required.find((name) => req[name] === undefined);
    if (!key) return null;
    // An implicit mode selects a local operation. Prefer its missing arguments
    // over suggesting that a local caller attach to a visual client.
    if (key === 'mode') continue;
    (missing ??= new Set()).add(key);
  }
  return missing ? `Missing required argument ${[...missing].join(' or ')}` : `Incompatible arguments (${keys.join(', ')})`;
}
