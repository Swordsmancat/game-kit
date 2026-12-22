/**
 * Pure, zero-DOM, zero-effect-runtime catalog index for `@game-kit/plugin-pixelfx`.
 * Safe to import anywhere (including `src/core/`, CLI tools, and UI pickers) without
 * bundling any of the 244 effect implementations.
 */
import {
  PIXELFX_CATALOG,
  PIXELFX_CATEGORIES,
  PIXELFX_UPSTREAM_PIN,
  type PixelfxCategory,
  type PixelfxId,
} from './generated/catalog';
import type { PixelfxCatalogEntry } from './types';

export {
  PIXELFX_CATALOG,
  PIXELFX_CATEGORIES,
  PIXELFX_UPSTREAM_PIN,
  type PixelfxCategory,
  type PixelfxId,
};

const BY_ID = new Map<string, PixelfxCatalogEntry<PixelfxId, PixelfxCategory>>(
  PIXELFX_CATALOG.map((entry) => [entry.id, entry]),
);

export function getPixelfxCatalogEntry(
  id: string,
): PixelfxCatalogEntry<PixelfxId, PixelfxCategory> | undefined {
  return BY_ID.get(id);
}

export interface SearchPixelfxOptions {
  readonly category?: PixelfxCategory;
  readonly loop?: boolean;
  readonly hasAct?: boolean;
  readonly simulated?: boolean;
}

/**
 * Searches the 244-effect catalog by free-text terms (matched across id, name, tags, desc)
 * plus optional structural filters (`category`, `loop`, `hasAct`, `simulated`).
 */
export function searchPixelfxCatalog(
  query = '',
  filters: SearchPixelfxOptions = {},
): readonly PixelfxCatalogEntry<PixelfxId, PixelfxCategory>[] {
  const terms = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  return PIXELFX_CATALOG.filter((entry) => {
    if (filters.category && entry.category !== filters.category) return false;
    if (typeof filters.loop === 'boolean' && entry.loop !== filters.loop) return false;
    if (typeof filters.hasAct === 'boolean' && entry.hasAct !== filters.hasAct) return false;
    if (typeof filters.simulated === 'boolean' && entry.simulated !== filters.simulated) return false;
    if (terms.length === 0) return true;
    const haystack = `${entry.id} ${entry.name} ${entry.tags.join(' ')} ${entry.desc}`.toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}
