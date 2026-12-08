import type { SimEventType } from './events';
import type { SimState } from './state';

/** Appends an event, reusing a stored event object when one is free. */
export function emit(state: SimState, type: SimEventType, x: number, y: number, value = 0): void {
  const list = state.events;
  const ev = list[state.eventCount];
  if (ev === undefined) {
    list.push({ type, x, y, value, tick: state.tick });
  } else {
    ev.type = type;
    ev.x = x;
    ev.y = y;
    ev.value = value;
    ev.tick = state.tick;
  }
  state.eventCount++;
}

/** Marks all events as consumed. The objects stay for reuse. */
export function clearEvents(state: SimState): void {
  state.eventCount = 0;
}
