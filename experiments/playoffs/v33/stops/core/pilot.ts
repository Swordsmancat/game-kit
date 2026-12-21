import type { Input } from '../../core/types';
import { follow } from '../../snow/turn';
import type { State } from './game';

export function pilot(s: State): Input {
  return follow(s, '右右下左上左右右左', '右右上下左上左右右左');
}
