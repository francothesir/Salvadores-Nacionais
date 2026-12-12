import { EMPTY_INPUT, BUTTONS } from '../core/input.js';
const keys = ['x', 'y', ...BUTTONS];
export function logicalInput(has) {
  return { ...EMPTY_INPUT, x: +has('right') - +has('left'), y: +has('up') - +has('down'),
    ...Object.fromEntries(BUTTONS.map(k => [k, +has(k)])) };
}
export function createInputQueue() { return { last: { ...EMPTY_INPUT }, pending: [] }; }
export function captureInput(q, input) {
  if (keys.every(k => q.last[k] === input[k])) return;
  const previous = q.last; q.last = { ...input };
  const tail = q.pending.at(-1);
  // Coalesce overlapping downs into a chord, preserving release and direction edges.
  const addedOnly = tail && q.adding && input.x === previous.x && input.y === previous.y && BUTTONS.every(k => !previous[k] || input[k]);
  if (addedOnly) q.pending[q.pending.length - 1] = { ...input };
  else q.pending.push({ ...input });
  q.adding = BUTTONS.every(k => !previous[k] || input[k])
    && (input.x === previous.x && input.y === previous.y || BUTTONS.every(k => !input[k]));
}
export function sampleInput(q, current) {
  captureInput(q, current);
  return { ...(q.pending.shift() || current) };
}
export function resetInputQueue(q, current = EMPTY_INPUT) { q.pending.length = 0; q.last = { ...current }; }
