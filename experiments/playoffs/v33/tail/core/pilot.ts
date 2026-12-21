import type { Input } from '../../core/types';
import { follow } from '../../snow/turn';
import type { State } from './game';

export function pilot(s: State): Input {
  return follow(s, '右上左下下上上上下右右右右右下下左左左左左', '右上右右右右下下左左左左左上上上下下下');
}
