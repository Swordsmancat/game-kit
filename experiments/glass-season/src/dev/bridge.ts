import { createLiveBridge } from '@game-kit/plugin-dev-workbench';
import { createDevAdapter } from './adapter';
import type { Garden, Action } from '../core/garden';

export function connect(present:(s:Garden,events:readonly Action[],restored:boolean)=>void, setPaused:(paused:boolean)=>void) {
  return createLiveBridge({adapter:createDevAdapter(), present, setPaused});
}
