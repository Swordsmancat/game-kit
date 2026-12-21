import type { Input } from '../../core/types';
import { follow } from '../../snow/turn';
import type { State } from './game';

export function pilot(s: State): Input {
  return follow(s, '上下上右下右左右左上', '上下右上下右左右左上');
}
