import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import {
  isNoSubstitutionTemplateLiteral,
  isStringLiteral,
  isTemplateHead,
  isTemplateMiddle,
  isTemplateTail,
  type Node,
} from 'typescript/unstable/ast';
import { API } from 'typescript/unstable/sync';

export const CJK_PATTERN = /[\u3400-\u9fff\uf900-\ufaff]/;

export interface VocabularyAllowEntry {
  readonly text: string;
  readonly source: string;
}

export interface VocabularyBannedRule {
  readonly pattern: RegExp;
  /** Replacement term or explanation printed when a violation is detected. */
  readonly replacement: string;
  /** Exact strings exempt from this rule; checked for staleness so dead allowlist items get flagged. */
  readonly allow?: readonly VocabularyAllowEntry[];
}

export interface ExtractedSourceText {
  readonly file: string;
  readonly line: number;
  readonly text: string;
}

export interface VocabularyViolation {
  readonly file: string;
  readonly line: number;
  readonly text: string;
  readonly pattern: string;
  readonly replacement: string;
  readonly message: string;
}

export interface StaleAllowEntry {
  readonly text: string;
  readonly source: string;
  readonly pattern: string;
}

export interface VocabularyLintResult {
  readonly files: readonly string[];
  readonly texts: readonly ExtractedSourceText[];
  readonly violations: readonly VocabularyViolation[];
  readonly staleAllowlist: readonly StaleAllowEntry[];
}

export interface ScanSourceStringsOptions {
  /** Project root passed to the TypeScript 7 AST service (folder containing `tsconfig.json`). */
  readonly projectRoot: string;
  /** Directory scanned recursively for `.ts` / `.tsx` source files. */
  readonly srcDir: string;
  /** Optional text filter (defaults to `CJK_PATTERN`; pass `null` to inspect all string literals). */
  readonly textFilter?: RegExp | null;
  /** Optional relative-path exclusion predicate (e.g. skip dev-only sheets or test fixtures). */
  readonly ignoreFile?: (relativePath: string) => boolean;
}

function collectTsFiles(dir: string, projectRoot: string, ignoreFile?: (rel: string) => boolean): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      out.push(...collectTsFiles(full, projectRoot, ignoreFile));
    } else if (name.endsWith('.ts') || name.endsWith('.tsx')) {
      const rel = relative(projectRoot, full).replace(/\\/g, '/');
      if (ignoreFile?.(rel)) continue;
      out.push(full.replace(/\\/g, '/'));
    }
  }
  return out.sort();
}

/**
 * Extracts string literals and template literal chunks directly from TypeScript ASTs.
 * Comments are never read, eliminating false positives from code documentation.
 */
export function scanSourceStrings(options: ScanSourceStringsOptions): {
  readonly files: readonly string[];
  readonly texts: readonly ExtractedSourceText[];
} {
  const rootNorm = options.projectRoot.replace(/\\/g, '/');
  const filter = options.textFilter === undefined ? CJK_PATTERN : options.textFilter;
  const files = collectTsFiles(options.srcDir, options.projectRoot, options.ignoreFile);
  const texts: ExtractedSourceText[] = [];

  if (files.length === 0) return { files, texts };

  const api = new API({ cwd: rootNorm });
  try {
    const snapshot = api.updateSnapshot({ openFiles: files });
    for (const file of files) {
      const sourceFile = snapshot.getDefaultProjectForFile(file)?.program.getSourceFile(file);
      if (!sourceFile) throw new Error(`No TypeScript syntax tree available for ${file}`);
      const rel = relative(rootNorm, file).replace(/\\/g, '/');

      const visit = (node: Node): void => {
        if (
          isStringLiteral(node) ||
          isNoSubstitutionTemplateLiteral(node) ||
          isTemplateHead(node) ||
          isTemplateMiddle(node) ||
          isTemplateTail(node)
        ) {
          if (!filter || filter.test(node.text)) {
            const line = sourceFile.text.slice(0, node.end).split('\n').length;
            texts.push({ file: rel, line, text: node.text });
          }
        }
        node.forEachChild(visit);
      };
      visit(sourceFile);
    }
  } finally {
    api.close();
  }

  return { files, texts };
}

/** Evaluates banned-vocabulary rules against extracted strings and detects stale allowlist entries. */
export function evaluateVocabularyRules(
  texts: readonly ExtractedSourceText[],
  rules: readonly VocabularyBannedRule[],
): {
  readonly violations: readonly VocabularyViolation[];
  readonly staleAllowlist: readonly StaleAllowEntry[];
} {
  const violations: VocabularyViolation[] = [];
  const staleAllowlist: StaleAllowEntry[] = [];

  for (const item of texts) {
    for (const rule of rules) {
      if (!rule.pattern.test(item.text)) continue;
      if (rule.allow?.some((entry) => entry.text === item.text)) continue;
      violations.push({
        file: item.file,
        line: item.line,
        text: item.text,
        pattern: String(rule.pattern),
        replacement: rule.replacement,
        message: `${item.file}:${item.line} "${item.text}" matches ${String(rule.pattern)}; use: ${rule.replacement}`,
      });
    }
  }

  const uniqueTexts = new Set(texts.map((t) => t.text));
  for (const rule of rules) {
    for (const allowed of rule.allow ?? []) {
      if (!uniqueTexts.has(allowed.text)) {
        staleAllowlist.push({
          text: allowed.text,
          source: allowed.source,
          pattern: String(rule.pattern),
        });
      }
    }
  }

  return { violations, staleAllowlist };
}

/** One-shot helper combining AST extraction and vocabulary rule linting for Vitest / CI guards. */
export function lintVocabulary(
  options: ScanSourceStringsOptions & { readonly rules: readonly VocabularyBannedRule[] },
): VocabularyLintResult {
  const { files, texts } = scanSourceStrings(options);
  const { violations, staleAllowlist } = evaluateVocabularyRules(texts, options.rules);
  return { files, texts, violations, staleAllowlist };
}
