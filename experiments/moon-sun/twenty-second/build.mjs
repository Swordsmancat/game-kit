import {copyFileSync} from 'node:fs';
import {join} from 'node:path';
import {emitGallery} from '../galleryBuild.mjs';
import {plugins,out} from './hook.mjs';

const here=import.meta.dirname;
await emitGallery(join(here,'../eighth'),out,join(here,'viewer.ts'),plugins);
if(!process.argv.includes('--survey'))copyFileSync(join(here,'compare.html'),join(out,'compare.html'));
