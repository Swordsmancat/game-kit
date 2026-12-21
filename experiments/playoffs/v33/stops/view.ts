import type { View } from '../view';
import { scene } from '../snow/scene';
import type { State } from './core/game';

export const view: View<State> = scene<State>('stops');
