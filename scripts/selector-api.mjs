import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { prepareGameKitBundle } from './gameKitBuild.mjs';

const bundle = await prepareGameKitBundle(resolve(import.meta.dirname, '..'), 'selector');
export const { createSelectorLanguage, SelectorDiagnostic, SELECTOR_LIMITS, consume, contentJsonSchema, generateSelector, generateWithModel } =
  await import(pathToFileURL(bundle).href);
