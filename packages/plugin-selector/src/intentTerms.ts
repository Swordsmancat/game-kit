import type { SelectorDomain, SelectorKind } from './model';

const comparisons: Readonly<Record<string, string>> = {
  '不超过': '<=', '不高于': '<=', '至多': '<=', '小于等于': '<=', '至少': '>=', '不少于': '>=', '不低于': '>=', '大于等于': '>=',
  '小于': '<', '低于': '<', '不到': '<', '大于': '>', '高于': '>', '超过': '>', '不等于': '!=', '等于': '==', '为': '==',
  '<=': '<=', '>=': '>=', '!=': '!=', '==': '==', '<': '<', '>': '>',
};
const operatorWords = Object.keys(comparisons).sort((a, b) => b.length - a.length);
const digits: Readonly<Record<string, number>> = { 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };

export interface Meaning {
  readonly word: string;
  readonly value: string;
  readonly label: string;
}
export interface Noun extends Meaning {
  readonly kind: string;
  readonly condition?: string;
  readonly enumValue?: boolean;
}
export type Term = Meaning & (
  | { readonly predicate: string; readonly length: number }
  | { readonly order: string; readonly length: number }
  | { readonly link: string; readonly target: string; readonly length: number }
);

/** The last noun fixes the result scope even when a relation targets the same kind. */
export function nouns(schema: SelectorDomain, text: string): Noun[] {
  const matches: Noun[] = [];
  for (const [name, kind] of Object.entries(schema)) {
    for (const word of [name, ...kind.terms?.names ?? []]) {
      if (text.endsWith(word)) matches.push({ kind: name, word, value: name, label: name });
    }
    for (const [word, condition] of Object.entries(kind.terms?.subjects ?? {})) {
      if (text.endsWith(word)) matches.push({ kind: name, word, condition, value: `${name}.${condition}`, label: `${name} (${condition})` });
    }
    for (const [field, terms] of Object.entries(kind.terms?.facts ?? {})) {
      for (const [value, aliases] of Object.entries(terms.values ?? {})) {
        for (const word of [value, ...aliases]) {
          if (text.endsWith(word)) matches.push({ kind: name, word, enumValue: true,
            value: `${name}.${field}=${value}`, label: `${name} (${field} = ${value})`, condition: `${field} == ${JSON.stringify(value)}` });
        }
      }
    }
  }
  return matches;
}

function numeric(text: string, prefix: string, field: string, unit?: string) {
  const op = operatorWords.find(word => text.startsWith(word, prefix.length));
  const start = prefix.length + (op?.length ?? 0);
  const number = /^-?(?:0|[1-9]\d*)(?:\.\d+)?/u.exec(text.slice(start))?.[0];
  if (!number) return;
  let length = start + number.length;
  if (unit && text.startsWith(unit, length)) length += unit.length;
  else if (!prefix) return;
  const suffix = /^(以内|内|以下|以上)/u.exec(text.slice(length))?.[0];
  if (!!op === !!suffix) return;
  const symbol = op ? comparisons[op] : suffix === '以上' ? '>=' : '<=';
  return { predicate: `${field} ${symbol} ${number}`, length: length + (suffix?.length ?? 0) };
}

export function terms(kind: SelectorKind, text: string, allowOrder: boolean): Term[] {
  const matches: Term[] = [];
  for (const [field, type] of Object.entries(kind.facts)) {
    const meta = kind.terms?.facts?.[field];
    const label = meta?.names?.[0] ?? meta?.derived ?? field;
    const names = [field, ...meta?.names ?? []];
    for (const word of names) {
      if (!text.startsWith(word)) continue;
      if (type === 'boolean') matches.push({ word, value: field, label, length: word.length, predicate: field });
      if (type === 'number') {
        const match = numeric(text, word, field, meta?.unit);
        if (match) matches.push({ word, value: field, label, ...match });
      }
    }
    if (meta?.unit) {
      const match = numeric(text, '', field, meta.unit);
      if (match) matches.push({ word: meta.unit, value: field, label, ...match });
    }
    for (const [value, aliases] of Object.entries(meta?.values ?? {})) {
      for (const alias of [value, ...aliases]) {
        const add = (word: string) => matches.push({ word, value: `${field}=${value}`, label: `${label} = ${value}`,
          predicate: `${field} == ${JSON.stringify(value)}`, length: word.length });
        if (text.startsWith(alias)) add(alias);
        for (const name of names) {
          if (!text.startsWith(name)) continue;
          const prefix = /^(?:为|是|等于|==)/u.exec(text.slice(name.length))?.[0] ?? '';
          if (text.startsWith(alias, name.length + prefix.length)) add(name + prefix + alias);
        }
      }
    }
    if (allowOrder) for (const direction of ['asc', 'desc'] as const) {
      for (const word of meta?.[direction] ?? []) {
        if (text.startsWith(word)) matches.push({ word, value: field, label: `${label}（${direction === 'asc' ? '升' : '降'}序）`,
          length: word.length, order: `${field} ${direction}` });
      }
    }
  }
  for (const [field, target] of Object.entries(kind.relations ?? {})) {
    for (const word of [field, ...kind.terms?.relations?.[field] ?? []]) {
      if (text.startsWith(word)) matches.push({ word, value: field, label: `${field} → ${target}`, length: word.length, link: field, target });
    }
  }
  return matches;
}

export function count(text: string) {
  const match = /^(的)?([1-9]\d*|[一二两三四五六七八九]?十[一二三四五六七八九]?|[一二两三四五六七八九])(?:个|名|只|件|位|座|栋)?/u.exec(text);
  if (!match) return;
  const raw = match[2]!;
  const [tens, ones] = raw.split('十');
  const value = ones === undefined ? digits[raw] ?? Number(raw) : (digits[tens!] ?? 1) * 10 + (digits[ones] ?? 0);
  return { value, length: match[0].length, offset: match[1]?.length ?? 0 };
}
