/**
 * Pure, data-driven content & cross-reference validator (ZERO DOM, ZERO Node I/O).
 * Games define their own tables and rules; this module checks:
 * - formatVersion compatibility
 * - unique IDs per table & batch-to-batch ID stability
 * - cross-table ID references (scalar or array fields)
 * - missing localization keys across all required locales
 * - missing asset paths (pinpointing the exact table, entryId, and field)
 * - dependency graph integrity (missing dependencies & cycles)
 */

export type ContentIssueCode =
  | 'invalid_format_version'
  | 'duplicate_id'
  | 'missing_id'
  | 'broken_ref'
  | 'missing_i18n'
  | 'missing_asset'
  | 'missing_dep'
  | 'cyclic_dep'
  | 'removed_stable_id';

export interface ContentValidationIssue {
  readonly code: ContentIssueCode;
  readonly table: string;
  readonly entryId: string;
  readonly field: string;
  readonly target?: string;
  readonly message: string;
}

export interface ContentValidationReport {
  readonly ok: boolean;
  readonly formatVersion: number;
  readonly tableCounts: Readonly<Record<string, number>>;
  readonly totalEntries: number;
  readonly issueCount: number;
  readonly issues: readonly ContentValidationIssue[];
}

export interface CrossRefRule {
  readonly table: string;
  readonly field: string;
  readonly targetTable: string;
  readonly optional?: boolean;
}

export interface I18nFieldRule {
  readonly table: string;
  readonly field: string;
  readonly optional?: boolean;
}

export interface AssetFieldRule {
  readonly table: string;
  readonly field: string;
  readonly optional?: boolean;
}

export interface DependencyFieldRule {
  readonly table: string;
  readonly field: string;
}

export interface ContentPackSpec {
  readonly formatVersion: number;
  readonly expectedFormatVersion: number;
  /** Map of tableName -> array of records (each record must have string `id`). */
  readonly tables: Readonly<Record<string, readonly Readonly<Record<string, unknown>>[]>>;
  readonly crossRefs?: readonly CrossRefRule[];
  readonly i18nFields?: readonly I18nFieldRule[];
  /** Map of locale -> translation dictionary (key -> localized string). */
  readonly locales?: Readonly<Record<string, Readonly<Record<string, string>>>>;
  readonly assetFields?: readonly AssetFieldRule[];
  /** Known existing asset paths (normalized forward-slash strings). */
  readonly existingAssets?: ReadonlySet<string> | readonly string[];
  readonly dependencyFields?: readonly DependencyFieldRule[];
  /** Previous batch IDs per table that must remain stable (never removed or renamed). */
  readonly previousStableIds?: Readonly<Record<string, readonly string[]>>;
}

function extractStringValues(raw: unknown): readonly string[] {
  if (typeof raw === 'string') return raw.length > 0 ? [raw] : [];
  if (Array.isArray(raw)) {
    const out: string[] = [];
    for (const item of raw) {
      if (typeof item === 'string' && item.length > 0) out.push(item);
    }
    return out;
  }
  return [];
}

function detectCycles(table: string, field: string, adjacency: ReadonlyMap<string, readonly string[]>): ContentValidationIssue[] {
  const issues: ContentValidationIssue[] = [];
  const state = new Map<string, 0 | 1 | 2>(); // 0=unvisited, 1=visiting, 2=done
  const stack: string[] = [];
  const reportedCycles = new Set<string>();

  const dfs = (node: string): void => {
    state.set(node, 1);
    stack.push(node);
    const deps = adjacency.get(node) ?? [];
    for (const dep of deps) {
      if (!adjacency.has(dep)) continue;
      const s = state.get(dep) ?? 0;
      if (s === 1) {
        const idx = stack.indexOf(dep);
        const cycle = [...stack.slice(idx), dep].join(' -> ');
        if (!reportedCycles.has(cycle)) {
          reportedCycles.add(cycle);
          issues.push({
            code: 'cyclic_dep',
            table,
            entryId: node,
            field,
            target: dep,
            message: `Cyclic dependency in ${table}.${field}: ${cycle}`,
          });
        }
      } else if (s === 0) {
        dfs(dep);
      }
    }
    stack.pop();
    state.set(node, 2);
  };

  for (const id of adjacency.keys()) {
    if ((state.get(id) ?? 0) === 0) dfs(id);
  }
  return issues;
}

export function validateContentPack(spec: ContentPackSpec): ContentValidationReport {
  const issues: ContentValidationIssue[] = [];
  const tableCounts: Record<string, number> = {};
  const tableIdSets = new Map<string, Set<string>>();
  let totalEntries = 0;

  // 1. Format version check
  if (!Number.isInteger(spec.formatVersion) || spec.formatVersion !== spec.expectedFormatVersion) {
    issues.push({
      code: 'invalid_format_version',
      table: '__pack__',
      entryId: '__root__',
      field: 'formatVersion',
      target: String(spec.expectedFormatVersion),
      message: `Content formatVersion ${spec.formatVersion} does not match expected v${spec.expectedFormatVersion}`,
    });
  }

  // 2. Unique ID check per table
  for (const [tableName, rows] of Object.entries(spec.tables)) {
    tableCounts[tableName] = rows.length;
    totalEntries += rows.length;
    const idSet = new Set<string>();
    tableIdSets.set(tableName, idSet);

    rows.forEach((row, idx) => {
      const rawId = row.id;
      if (typeof rawId !== 'string' || rawId.trim().length === 0) {
        issues.push({
          code: 'missing_id',
          table: tableName,
          entryId: `[row:${idx}]`,
          field: 'id',
          message: `Row ${idx} in ${tableName} is missing a non-empty string id`,
        });
        return;
      }
      if (idSet.has(rawId)) {
        issues.push({
          code: 'duplicate_id',
          table: tableName,
          entryId: rawId,
          field: 'id',
          message: `Duplicate id '${rawId}' in table '${tableName}'`,
        });
        return;
      }
      idSet.add(rawId);
    });
  }

  // 3. Stable ID preservation across content batches
  if (spec.previousStableIds) {
    for (const [tableName, prevIds] of Object.entries(spec.previousStableIds)) {
      const currentIds = tableIdSets.get(tableName) ?? new Set<string>();
      for (const prevId of prevIds) {
        if (!currentIds.has(prevId)) {
          issues.push({
            code: 'removed_stable_id',
            table: tableName,
            entryId: prevId,
            field: 'id',
            message: `Previously published stable id '${prevId}' was removed or renamed in table '${tableName}'`,
          });
        }
      }
    }
  }

  // 4. Cross-table references
  for (const rule of spec.crossRefs ?? []) {
    const rows = spec.tables[rule.table] ?? [];
    const targetSet = tableIdSets.get(rule.targetTable) ?? new Set<string>();
    for (const row of rows) {
      const entryId = typeof row.id === 'string' ? row.id : '?';
      const raw = row[rule.field];
      if (raw === undefined || raw === null || raw === '') {
        if (!rule.optional) {
          issues.push({
            code: 'broken_ref',
            table: rule.table,
            entryId,
            field: rule.field,
            target: rule.targetTable,
            message: `Required reference ${rule.table}[${entryId}].${rule.field} -> ${rule.targetTable} is empty`,
          });
        }
        continue;
      }
      const vals = extractStringValues(raw);
      if (vals.length === 0 && !rule.optional) {
        issues.push({
          code: 'broken_ref',
          table: rule.table,
          entryId,
          field: rule.field,
          target: rule.targetTable,
          message: `Required reference ${rule.table}[${entryId}].${rule.field} -> ${rule.targetTable} has no IDs`,
        });
        continue;
      }
      for (const refId of vals) {
        if (!targetSet.has(refId)) {
          issues.push({
            code: 'broken_ref',
            table: rule.table,
            entryId,
            field: rule.field,
            target: refId,
            message: `Broken ref: ${rule.table}[${entryId}].${rule.field} references missing '${refId}' in '${rule.targetTable}'`,
          });
        }
      }
    }
  }

  // 5. Missing localization keys across all configured locales
  if (spec.i18nFields && spec.locales) {
    const localeEntries = Object.entries(spec.locales);
    for (const rule of spec.i18nFields) {
      const rows = spec.tables[rule.table] ?? [];
      for (const row of rows) {
        const entryId = typeof row.id === 'string' ? row.id : '?';
        const raw = row[rule.field];
        if ((raw === undefined || raw === null || raw === '') && rule.optional) continue;
        const keys = extractStringValues(raw);
        if (keys.length === 0) {
          issues.push({
            code: 'missing_i18n',
            table: rule.table,
            entryId,
            field: rule.field,
            message: `Missing i18n key value on ${rule.table}[${entryId}].${rule.field}`,
          });
          continue;
        }
        for (const key of keys) {
          for (const [locale, dict] of localeEntries) {
            const text = dict[key];
            if (typeof text !== 'string' || text.trim().length === 0) {
              issues.push({
                code: 'missing_i18n',
                table: rule.table,
                entryId,
                field: rule.field,
                target: `${locale}:${key}`,
                message: `Missing translation '${key}' in locale '${locale}' for ${rule.table}[${entryId}].${rule.field}`,
              });
            }
          }
        }
      }
    }
  }

  // 6. Asset path existence check
  if (spec.assetFields && spec.existingAssets) {
    const assetSet =
      spec.existingAssets instanceof Set ? spec.existingAssets : new Set<string>(spec.existingAssets);
    for (const rule of spec.assetFields) {
      const rows = spec.tables[rule.table] ?? [];
      for (const row of rows) {
        const entryId = typeof row.id === 'string' ? row.id : '?';
        const raw = row[rule.field];
        if ((raw === undefined || raw === null || raw === '') && rule.optional) continue;
        const paths = extractStringValues(raw);
        if (paths.length === 0) {
          issues.push({
            code: 'missing_asset',
            table: rule.table,
            entryId,
            field: rule.field,
            message: `Missing asset path on ${rule.table}[${entryId}].${rule.field}`,
          });
          continue;
        }
        for (const assetPath of paths) {
          if (!assetSet.has(assetPath)) {
            issues.push({
              code: 'missing_asset',
              table: rule.table,
              entryId,
              field: rule.field,
              target: assetPath,
              message: `Missing asset '${assetPath}' referenced by ${rule.table}[${entryId}].${rule.field}`,
            });
          }
        }
      }
    }
  }

  // 7. Dependency graph (missing self-table deps + cycles)
  for (const rule of spec.dependencyFields ?? []) {
    const rows = spec.tables[rule.table] ?? [];
    const idSet = tableIdSets.get(rule.table) ?? new Set<string>();
    const adjacency = new Map<string, readonly string[]>();
    for (const row of rows) {
      const entryId = typeof row.id === 'string' ? row.id : '?';
      const deps = extractStringValues(row[rule.field]);
      adjacency.set(entryId, deps);
      for (const dep of deps) {
        if (!idSet.has(dep)) {
          issues.push({
            code: 'missing_dep',
            table: rule.table,
            entryId,
            field: rule.field,
            target: dep,
            message: `Missing dependency '${dep}' in ${rule.table}[${entryId}].${rule.field}`,
          });
        }
      }
    }
    issues.push(...detectCycles(rule.table, rule.field, adjacency));
  }

  return {
    ok: issues.length === 0,
    formatVersion: spec.formatVersion,
    tableCounts,
    totalEntries,
    issueCount: issues.length,
    issues,
  };
}
