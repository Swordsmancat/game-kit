import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

// Keep model data, file decoding, UI and camera tracks outside the lock.
// All new feature extraction, brush placement, GPU drawing, and pigment
// presets run from this single source set for every case in the gallery.
const files=['islands.ts','canopy.ts','plant.ts','../seventeenth/willow.ts','../seventeenth/coverage.ts',
  '../seventeenth/finish.ts','../seventeenth/shapes.ts','../seventeenth/study.ts'];
const hash=createHash('sha256');
for(const file of files) hash.update(file+'\n').update(readFileSync(join(import.meta.dirname,file),'utf8').replaceAll('\r\n','\n'));
export const drawingHash=hash.digest('hex');

// The first import exposed open interfaces and an unconditional woodland
// tint. Lock these adapters separately before selecting the holdout source.
const inputs=createHash('sha256').update(drawingHash);
for(const file of ['import.ts','seams.ts','lighting.ts','catalogue.ts','layout.ts']) {
  inputs.update(file+'\n').update(readFileSync(join(import.meta.dirname,file),'utf8').replaceAll('\r\n','\n'));
}
export const adapterHash=inputs.digest('hex');
