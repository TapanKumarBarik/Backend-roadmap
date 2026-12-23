import { mountCycle } from '../graphsTwo.js';
export { SHEET } from '../graphsTwo.js';

export function mount(body) {
  return mountCycle(body);
}
