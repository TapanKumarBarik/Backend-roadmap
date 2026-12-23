import { mountDijkstra } from '../graphsThree.js';
export { SHEET } from '../graphsThree.js';

export function mount(body) {
  return mountDijkstra(body);
}
