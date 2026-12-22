import { mountTrie } from './trieWords.js';
export { SHEET } from './trieWords.js';

export function mount(body) {
  return mountTrie(body, true);
}
