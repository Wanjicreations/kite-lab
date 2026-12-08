import type { SimEventType } from './events';
import type { SimState } from './state';

export function emit(state: SimState, type: SimEventType, x: number, y: number, value = 0): void {
  state.events.push({ type, x, y, value, tick: state.tick });
}
