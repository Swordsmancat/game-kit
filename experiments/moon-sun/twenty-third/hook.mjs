import {join} from 'node:path';
import {root} from '../build.mjs';
import {plugins as previous} from '../twenty-second/hook.mjs';

const here=import.meta.dirname;
export const out=join(root,'test-results/pixel-environment/twenty-third');
// Decorate the existing projection and shade passes at their public handoffs.
export const plugins=[{name:'contour-history',setup(build){
  const entries={'surface-colour':'tracking.ts','light-zones':'pipeline.ts','zone-settings':'settings.ts'};
  build.onResolve({filter:/^(surface-colour|light-zones|zone-settings)$/},args=>({path:join(here,entries[args.path])}));
}},...previous];
