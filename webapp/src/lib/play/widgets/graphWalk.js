import { mountGraph } from '../graphBasics.js';
export { SHEET } from '../graphBasics.js';

export function mount(body) {
  return mountGraph(body, false);
}
