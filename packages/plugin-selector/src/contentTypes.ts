import type { DataRow } from './operations';
import type { SelectorKind } from './model';
import type { SemanticActionSpec } from './actionTypes';

/** One versioned, project-owned JSON document. Commit and undo replace this document as a unit. */
export interface ContentDocument {
  readonly version: 1;
  readonly tables: Readonly<Record<string, readonly DataRow[]>>;
}
export interface ContentField {
  readonly writable?: boolean;
  readonly min?: number;
  readonly max?: number;
  readonly integer?: boolean;
  /** A stable key in another table. An optional empty reference uses the empty string. */
  readonly references?: string;
  readonly optional?: boolean;
  readonly description?: string;
}
export interface ContentTable {
  readonly schema: SelectorKind;
  readonly fields: Readonly<Record<string, ContentField>>;
  readonly protectedIds?: readonly (string | number)[];
  /** Must remain present, but their writable fields can change. */
  readonly requiredIds?: readonly (string | number)[];
  readonly create?: boolean;
  readonly delete?: boolean;
  readonly consumers: readonly string[];
  readonly checks: readonly string[];
}
export interface ContentIssue {
  readonly code: string;
  readonly table: string;
  readonly id?: string | number;
  readonly field?: string;
  readonly expected: string;
  readonly actual?: unknown;
}
/** IDs only. Executable checks stay in the trusted project's src/dev/content-checks.mjs. */
export interface ContentVerification {
  readonly fields: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
  readonly files?: Readonly<Record<string, readonly string[]>>;
  readonly create?: Readonly<Record<string, readonly string[]>>;
  readonly remove?: Readonly<Record<string, readonly string[]>>;
  /** Checks that must precede a selected route and pass before it can run. */
  readonly requires?: Readonly<Record<string, readonly string[]>>;
  /**
   * By check ID. Omitted checks verify only the route. Representative samples and
   * aggregate checks never certify individual rows. For `target`, compare every
   * triggering {table,id} (including prerequisites) via observe(label, actual,
   * expected, {target, observed}), reading observed's key from the action/result.
   * Files alone have no row targets.
   */
  readonly scope?: Readonly<Record<string, 'target' | 'representative' | 'aggregate'>>;
}

export interface ProjectContent {
  readonly source: string;
  readonly domain: string;
  readonly tables: Readonly<Record<string, ContentTable>>;
  readonly maxChanges: number;
  readonly verification?: ContentVerification;
  /** Semantic action kind = writable field name. Targets must bind to the key in parameter id, value goes in value. */
  readonly actions?: readonly SemanticActionSpec[];
  readonly validate?: (candidate: ContentDocument) => readonly ContentIssue[];
}
