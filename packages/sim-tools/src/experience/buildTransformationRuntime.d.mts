import type { BuildTransformationPair, BuildTransformationReport } from './types';

/** Compare action values relative to the same control. This does not infer preference. */
export function analyzeBuildTransformation(options: { readonly pairs: readonly BuildTransformationPair[] }): BuildTransformationReport;
