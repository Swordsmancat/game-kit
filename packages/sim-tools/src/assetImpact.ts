import type { AssetProvenanceEntry } from './assetManifest';

type AssetId = AssetProvenanceEntry['id'];
type Asset = Pick<AssetProvenanceEntry, 'id' | 'rawFile' | 'outputPath' | 'selectedInBuild' | 'importParams'>;

/** An asset's own recipe uses its provenance id. Downstream steps (e.g. a CSS compiler)
 * have a step id and explicit outputs, not new provenance entries. Paths are project-relative. */
export interface AssetImpactRecipe {
  readonly id: AssetId;
  readonly processor: string;
  readonly version: string;
  readonly params?: Readonly<Record<string, unknown>>;
  /** Additional to rawFile/outputPath. Input order is significant. */
  readonly inputs?: readonly string[];
  readonly outputs?: readonly string[];
  /** Stable edges in addition to exact output-to-input path matches. */
  readonly dependsOn?: readonly AssetId[];
  /** Dynamic references that could not be resolved when collecting this snapshot. */
  readonly unresolved?: readonly string[];
}

export interface AssetImpactConsumer {
  readonly page: string;
  readonly uses: readonly AssetId[];
  readonly checkIds: readonly string[];
  readonly unresolved?: readonly string[];
}

export interface AssetImpactSnapshot {
  readonly formatVersion: 1;
  readonly project: string;
  readonly assets: readonly Asset[];
  readonly recipes: readonly AssetImpactRecipe[];
  readonly consumers: readonly AssetImpactConsumer[];
  /** Content digests, not timestamps. null means a declared file was missing. */
  readonly files: Readonly<Record<string, string | null>>;
}

export interface AssetImpactReport {
  readonly project: string;
  readonly scope: 'affected' | 'all';
  readonly changes: readonly {
    id: AssetId;
    reasons: readonly string[];
    beforeInputs: readonly string[];
    afterInputs: readonly string[];
    beforeOutputs: readonly string[];
    afterOutputs: readonly string[];
  }[];
  readonly reviews: readonly { page: string; reasons: readonly string[]; checkIds: readonly string[] }[];
  readonly pages: readonly string[];
  readonly checkIds: readonly string[];
  readonly unverified: readonly string[];
}

function index<T>(rows: readonly T[], key: (row: T) => string, label: string) {
  const result = new Map<string, T>();
  for (const row of rows) {
    const id = key(row);
    if (!id?.trim() || result.has(id)) throw new Error(`Missing or duplicate ${label}: ${id}`);
    result.set(id, row);
  }
  return result;
}

// JSON object field order does not change a recipe; array order can change an atlas.
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b, k)
    && same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

interface Step {
  asset?: Asset;
  recipe?: AssetImpactRecipe;
  inputs: string[];
  outputs: string[];
  upstream: Set<string>;
}

function graph(snapshot: AssetImpactSnapshot, side: string, gaps: Set<string>) {
  if (snapshot.formatVersion !== 1 || !snapshot.project.trim()) throw new Error('Invalid asset impact snapshot');
  const assets = index(snapshot.assets, a => a.id, 'asset id');
  const recipes = index(snapshot.recipes, r => r.id, 'recipe id');
  const consumers = index(snapshot.consumers, c => c.page, 'page');
  const steps = new Map<string, Step>();
  const producer = new Map<string, string>();
  const gap = (id: string, message: string) => gaps.add(`${side}:${id}:${message}`);
  for (const id of new Set([...assets.keys(), ...recipes.keys()])) {
    const asset = assets.get(id);
    if (asset && typeof asset.selectedInBuild !== 'boolean') throw new Error(`Invalid selection: ${id}`);
    if (asset && !asset.selectedInBuild) continue;
    const recipe = recipes.get(id);
    if (!recipe?.processor?.trim() || !recipe.version?.trim()) gap(id, 'missing-processor-or-version');
    for (const ref of recipe?.unresolved ?? []) gap(id, `unresolved:${ref}`);
    const inputs = asset ? [asset.rawFile] : [];
    const outputs = asset ? [asset.outputPath] : [];
    inputs.push(...recipe?.inputs ?? []);
    outputs.push(...recipe?.outputs ?? []);
    if (!outputs.length) gap(id, 'missing-output-declaration');
    for (const path of [...inputs, ...outputs]) {
      const digest = snapshot.files[path];
      if (!path?.trim() || !Object.hasOwn(snapshot.files, path) || typeof digest !== 'string' || !digest.trim()) {
        gap(id, `missing-file:${path}`);
      }
    }
    for (const path of outputs) {
      if (producer.has(path)) gap(id, `ambiguous-output:${path}`);
      producer.set(path, id);
    }
    steps.set(id, { asset, recipe, inputs, outputs, upstream: new Set(recipe?.dependsOn) });
  }
  for (const [id, step] of steps) {
    for (const path of step.inputs) {
      const source = producer.get(path);
      if (source && source !== id) step.upstream.add(source);
    }
    for (const source of step.upstream) if (!steps.has(source)) gap(id, `unknown-dependency:${source}`);
  }
  // Trace each side independently for coverage: a removed mapping cannot cover a new consumer.
  const covered = new Set<string>();
  for (const [page, consumer] of consumers) {
    for (const ref of consumer.unresolved ?? []) gap(page, `unresolved:${ref}`);
    if (!consumer.uses.length) gap(page, 'missing-dependencies');
    if (!consumer.checkIds.length || consumer.checkIds.some(check => !check.trim())) gap(page, 'missing-check');
    for (const id of consumer.uses) {
      if (!assets.has(id) && !steps.has(id)) gap(page, `unknown-dependency:${id}`);
      if (steps.has(id)) covered.add(id);
    }
  }
  for (const id of covered) for (const source of steps.get(id)?.upstream ?? []) covered.add(source);
  return { assets, steps, consumers, covered };
}

/** Plan review only. No recipe is run and no page, load or check is attested. */
export function analyzeAssetImpact(before: AssetImpactSnapshot, after: AssetImpactSnapshot): AssetImpactReport {
  if (before.project !== after.project) throw new Error('Cannot compare different asset projects');
  const gaps = new Set<string>();
  const old = graph(before, 'before', gaps);
  const next = graph(after, 'after', gaps);
  const changed = new Map<string, Set<string>>();
  const downstream = new Map<string, Set<string>>();
  const mark = (id: string, reason: string) => {
    if (!changed.has(id)) changed.set(id, new Set());
    changed.get(id)!.add(reason);
  };
  for (const { steps } of [old, next]) {
    for (const [id, step] of steps) {
      for (const source of step.upstream) {
        if (!downstream.has(source)) downstream.set(source, new Set());
        downstream.get(source)!.add(id);
      }
    }
  }
  for (const id of new Set([...old.steps.keys(), ...next.steps.keys()])) {
    const a = old.steps.get(id);
    const b = next.steps.get(id);
    if (!a) mark(id, old.assets.has(id) ? 'selected' : 'added');
    else if (!b) mark(id, next.assets.has(id) ? 'deselected' : 'removed');
    else {
      if (a.recipe?.processor !== b.recipe?.processor) mark(id, 'processor');
      if (a.recipe?.version !== b.recipe?.version) mark(id, 'version');
      if (!same(a.recipe?.params, b.recipe?.params) || !same(a.asset?.importParams, b.asset?.importParams)) mark(id, 'params');
      if (!same(a.recipe?.dependsOn ?? [], b.recipe?.dependsOn ?? [])) mark(id, 'dependencies');
      for (const kind of ['inputs', 'outputs'] as const) {
        const pathsMatch = same(a[kind], b[kind]);
        if (!pathsMatch) {
          const moved = a[kind].length === b[kind].length && b[kind].every((path, i) =>
            after.files[path] && after.files[path] === before.files[a[kind][i]!]);
          mark(id, `${kind}-${moved ? 'moved' : 'changed'}`);
        }
        for (const path of b[kind]) {
          if ((pathsMatch || a[kind].includes(path)) && before.files[path] !== after.files[path]) mark(id, `${kind}:${path}`);
        }
      }
    }
  }
  // Map iteration visits newly added keys once, even for cycles in the union of old and new graphs.
  for (const id of changed.keys()) {
    if (old.steps.has(id) && !old.covered.has(id)) gaps.add(`before:${id}:unmapped`);
    if (next.steps.has(id) && !next.covered.has(id)) gaps.add(`after:${id}:unmapped`);
    for (const target of downstream.get(id) ?? []) mark(target, `upstream:${id}`);
  }
  const reviews: AssetImpactReport['reviews'][number][] = [];
  const checks = new Set<string>();
  for (const page of [...new Set([...old.consumers.keys(), ...next.consumers.keys()])].sort()) {
    const a = old.consumers.get(page);
    const b = next.consumers.get(page);
    const reasons: string[] = [];
    if (!same(a, b)) reasons.push('binding');
    for (const id of new Set([...(a?.uses ?? []), ...(b?.uses ?? [])])) {
      if (changed.has(id)) reasons.push(`uses:${id}`);
    }
    if (gaps.size) reasons.push('coverage-gap');
    if (!reasons.length) continue;
    const checkIds = [...new Set([...(a?.checkIds ?? []), ...(b?.checkIds ?? [])])].filter(id => id.trim()).sort();
    for (const check of checkIds) checks.add(check);
    reviews.push({ page, reasons, checkIds });
  }
  return {
    project: after.project, scope: gaps.size ? 'all' : 'affected', unverified: [...gaps].sort(),
    changes: [...changed.keys()].sort().map(id => ({
      id, reasons: [...changed.get(id)!].sort(),
      beforeInputs: old.steps.get(id)?.inputs ?? [], afterInputs: next.steps.get(id)?.inputs ?? [],
      beforeOutputs: old.steps.get(id)?.outputs ?? [], afterOutputs: next.steps.get(id)?.outputs ?? [],
    })),
    reviews, pages: reviews.map(review => review.page), checkIds: [...checks].sort(),
  };
}
