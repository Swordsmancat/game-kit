import type { SemanticParameter } from './actionTypes';
import { record } from './analyze';
import { SELECTOR_LIMITS, SelectorDiagnostic } from './diagnostic';

type Numeric = Extract<SemanticParameter, { type: 'number' }>;

export function invalid(path: string, expected: string): never {
  throw new SelectorDiagnostic('INVALID', path, expected);
}

export function identifier(value: unknown): value is string {
  return typeof value === 'string' && value.length <= SELECTOR_LIMITS.nodes &&
    /^[\p{ID_Start}_][\p{ID_Continue}_]*$/u.test(value) && value !== 'prototype' && !Object.hasOwn(Object.prototype, value);
}

// Read data properties only. In particular, inspecting an action must not invoke getters or toJSON.
export function fields(value: unknown, path: string, allowed?: readonly string[]): asserts value is Record<string, unknown> {
  if (!record(value)) invalid(path, 'plain data record');
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key)!;
    if (typeof key !== 'string' || !descriptor.enumerable || !Object.hasOwn(descriptor, 'value') ||
        (allowed && !allowed.includes(key))) invalid(path, allowed?.join(' | ') ?? 'plain data properties');
  }
}

export function words(value: unknown, path: string, templates = false): string[] {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype || value.length > SELECTOR_LIMITS.nodes ||
      Reflect.ownKeys(value).length !== value.length + 1) invalid(path, `list of at most ${SELECTOR_LIMITS.nodes} phrases`);
  const result: string[] = [];
  for (let i = 0; i < value.length; i++) {
    const item = Object.getOwnPropertyDescriptor(value, i)?.value;
    if (typeof item !== 'string' || !item.trim() || item !== item.trim() || item.length > SELECTOR_LIMITS.characters ||
        /[\p{Cc}$;；`]/u.test(item) || (!templates && /[{}]/u.test(item))) invalid(`${path}[${i}]`, 'literal phrase');
    result.push(item);
  }
  return result;
}

function readParameter(input: unknown, path: string, allowRelative: boolean): SemanticParameter {
  fields(input, path);
  const { type } = input;
  if (type === 'boolean') {
    fields(input, path, ['type']);
    return { type };
  }
  if (type === 'enum') {
    fields(input, path, ['type', 'values']);
    const { values } = input;
    fields(values, `${path}.values`);
    const keys = Object.keys(values);
    if (!keys.length || keys.length > SELECTOR_LIMITS.nodes) invalid(`${path}.values`, `1..${SELECTOR_LIMITS.nodes} enum values`);
    return { type, values: Object.fromEntries(keys.map(key => {
      if (key.length > SELECTOR_LIMITS.nodes || !/^[\p{L}\p{M}\p{N}_-]+$/u.test(key) ||
          key === 'prototype' || Object.hasOwn(Object.prototype, key)) invalid(`${path}.values`, 'literal enum identifiers');
      return [key, words(values[key], `${path}.values.${key}`)];
    })) };
  }
  if (type !== 'number') invalid(`${path}.type`, 'number | enum | boolean');
  fields(input, path, ['type', 'min', 'max', 'integer', 'relativeTo']);
  const { min, max, integer, relativeTo } = input;
  if (min !== undefined && (typeof min !== 'number' || !Number.isFinite(min))) invalid(`${path}.min`, 'finite number');
  if (max !== undefined && (typeof max !== 'number' || !Number.isFinite(max))) invalid(`${path}.max`, 'finite number');
  if (min !== undefined && max !== undefined && min > max) invalid(path, 'min <= max');
  if (integer !== undefined && typeof integer !== 'boolean') invalid(`${path}.integer`, 'boolean');
  if (relativeTo !== undefined && (!allowRelative || !identifier(relativeTo))) invalid(`${path}.relativeTo`, 'number fact of a declared target');
  return { type, ...(min !== undefined && { min }), ...(max !== undefined && { max }),
    ...(integer !== undefined && { integer }), ...(relativeTo !== undefined && { relativeTo }) };
}

export function readParameters(value: unknown, path: string, allowRelative = false): Readonly<Record<string, SemanticParameter>> {
  fields(value, path);
  const keys = Object.keys(value);
  if (keys.length > SELECTOR_LIMITS.nodes) invalid(path, `at most ${SELECTOR_LIMITS.nodes} parameters`);
  return Object.fromEntries(keys.map(key => {
    if (!identifier(key)) invalid(path, 'safe parameter identifiers');
    return [key, readParameter(value[key], `${path}.${key}`, allowRelative)];
  }));
}

export function checkNumber(value: number, param: Numeric, path: string): number {
  const { min, max, integer } = param;
  if (!Number.isFinite(value) || (integer && !Number.isSafeInteger(value)) ||
      (min !== undefined && value < min) || (max !== undefined && value > max)) {
    invalid(path, `${integer ? 'safe integer' : 'finite number'}${min === undefined ? '' : ` >= ${min}`}${max === undefined ? '' : ` <= ${max}`}`);
  }
  return value;
}

// A single operation on one fact. A signed amount is relative only on a relative slot;
// 设为-10 remains an absolute assignment even there. Never interpret an expression tree.
export function numericArgument(text: string, param: Numeric, path: string): number | ((current: number) => number) {
  if (param.relativeTo && (text === '减半' || text === '减少一半')) return current => checkNumber(current / 2, param, path);
  const match = /^(设置为|设为|改为|设置上限为?|设上限为?|上限为?|不超过|提高|增加|加上?|降低|减少|减去?|乘以?|除以?|[+*/×÷-])?\s*(-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[Ee][+-]?\d+)?)\s*([%％])?$/u.exec(text);
  if (!match) invalid(path, 'a number or a single supported adjustment');
  const [, op, raw, percent] = match;
  const amount = Number(raw);
  if (!Number.isFinite(amount) || (op && /^[+-]$/u.test(op) && raw!.startsWith('-'))) invalid(path, 'finite amount');
  if (!percent) {
    if (!op || ['设为', '设置为', '改为'].includes(op)) return checkNumber(amount, param, path);
    if (!param.relativeTo && (op === '+' || op === '-')) return checkNumber(op === '+' ? amount : -amount, param, path);
  }
  if (!param.relativeTo || !op) invalid(path, 'relativeTo and an explicit operator for adjustments');
  const add = ['提高', '增加', '加', '加上', '+'].includes(op);
  const subtract = ['降低', '减少', '减', '减去', '-'].includes(op);
  if (add || subtract) {
    if (amount < 0) invalid(path, 'nonnegative adjustment');
    const delta = subtract ? -amount : amount;
    return current => checkNumber(current + (percent ? current * delta / 100 : delta), param, path);
  }
  if (percent) invalid(path, 'increase or decrease for percentages');
  if (op.includes('上限') || op === '不超过') return current => checkNumber(Math.min(current, amount), param, path);
  if (['乘', '乘以', '×', '*'].includes(op)) return current => checkNumber(current * amount, param, path);
  if (!amount) invalid(path, 'nonzero divisor');
  return current => checkNumber(current / amount, param, path);
}
