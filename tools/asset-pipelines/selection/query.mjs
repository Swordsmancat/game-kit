import contract from './contract.json' with { type: 'json' };
import { createSelectorLanguage, SelectorDiagnostic, consume } from '../../../scripts/selector-api.mjs';

// Only the record-backed domains have a JS view. Pixel masks stay with the NumPy adapter.
const language = createSelectorLanguage({ types: contract.types });
for (const id of ['probe/v1', 'pxl-scene/v1']) language.register(id, contract.domains[id]);
export const { describe, compile } = language;
export { SelectorDiagnostic as Diagnostic, consume };

export function bind(rule, maxNodes = contract.limits.nodes) {
  return compile(rule?.domain, rule, maxNodes).select;
}
