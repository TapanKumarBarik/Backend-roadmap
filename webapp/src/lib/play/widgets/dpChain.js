import { mountTable } from '../dpTable.js';
export { SHEET } from '../dpTable.js';

export function mount(body) {
  return mountTable(body, 5);
}
