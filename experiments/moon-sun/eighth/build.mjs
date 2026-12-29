import { join } from 'node:path';
import { root } from '../build.mjs';
import { emitGallery } from '../galleryBuild.mjs';

await emitGallery(import.meta.dirname,join(root,'test-results/pixel-environment/eighth'));
