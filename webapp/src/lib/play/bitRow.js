import { h } from './dom.js';
import { PLAY } from '../../config/play.js';
import { writtenAs } from './traces.js';

const T = PLAY.bits;
const WEIGHTS = [128, 64, 32, 16, 8, 4, 2, 1];

/**
 * A row of eight cells that shows one eight-bit number: switches the reader can flip (when `onFlip` is given) or cells that only show. `update(value, differsFrom, mark)`
 * redraws it: `differsFrom` outlines the bits that are not what they were in that number, and `mark` (a bit mask) rings the bits the lecture is talking about.
 * Shared by the bit toggler and the pieces of the bit lectures, so every bit in the course looks and reads the same.
 *
 * @param {string} name the row's label ("A", "n & (n - 1)")
 * @param {((i: number) => void) | null} onFlip called with the cell's index from the left, when a switch is flipped
 */
export function bitRow(name, onFlip) {
  const cells = WEIGHTS.map((weight, i) => {
    const place = 7 - i;
    const parts = [h('span', { class: 'bt__v' }, '0'), h('span', { class: 'bt__w', 'aria-hidden': 'true' }, String(weight))];
    const cell = onFlip
      ? h('button', { type: 'button', class: 'bt__bit', 'aria-pressed': 'false', onClick: () => onFlip(i) }, ...parts)
      : h('span', { class: 'bt__bit', role: 'img' }, ...parts);
    cell.dataset.place = String(place);
    return cell;
  });
  const tag = h('span', { class: 'bt__tag' }, name);
  const number = h('span', { class: 'bt__num' });
  const el = h('div', { class: 'bt__row' }, tag, h('div', { class: 'bt__bits', role: 'group', 'aria-label': T.switches(name) }, ...cells), number);
  return {
    el,
    tag,
    update(value, differsFrom, mark = 0) {
      const written = writtenAs(value);
      cells.forEach((cell, i) => {
        const on = (value >> (7 - i)) & 1;
        cell.classList.toggle('is-on', on === 1);
        cell.classList.toggle('is-changed', differsFrom != null && ((value ^ differsFrom) >> (7 - i) & 1) === 1);
        cell.classList.toggle('is-mark', ((mark >> (7 - i)) & 1) === 1);
        cell.firstChild.textContent = String(on);
        cell.setAttribute('aria-label', T.bit(name, 7 - i, WEIGHTS[i], on === 1));
        if (onFlip) cell.setAttribute('aria-pressed', String(on === 1));
      });
      number.textContent = T.equals(written.unsigned, written.hex);
    }
  };
}
