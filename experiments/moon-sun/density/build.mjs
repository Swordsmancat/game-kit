import { join } from 'node:path';
import { root } from '../build.mjs';
import { emitGallery } from '../galleryBuild.mjs';

export const out=join(root,'test-results/pixel-environment/density');
await emitGallery(join(import.meta.dirname,'../eighth'),out,join(import.meta.dirname,'viewer.ts'));
