import { s } from './dom.js';

const WIDTH = 320;
const LEVEL = 44;
const TOP = 22;
const RADIUS = 15;

/** Where node i of a heap sits: level by level, each level's nodes spread evenly across the width. */
export function nodeAt(i) {
  const level = Math.floor(Math.log2(i + 1));
  const slots = 2 ** level;
  const inLevel = i - (slots - 1);
  return { x: ((inLevel + 0.5) * WIDTH) / slots, y: TOP + level * LEVEL };
}

/**
 * A heap drawn as a tree, for up to `capacity` nodes: the nodes and the lines are made once, and `set(values, stateOf)` changes the numbers, hides the nodes that are not in the
 * heap and colours each node ('now', 'range' or plain). The children of i are 2i+1 and 2i+2, the way the array holds them.
 *
 * @param {number} capacity
 */
export function heapTree(capacity) {
  const levels = Math.floor(Math.log2(capacity)) + 1;
  const svg = s('svg', { viewBox: `0 0 ${WIDTH} ${TOP + (levels - 1) * LEVEL + TOP}`, class: 'hp__tree', role: 'img', 'aria-hidden': 'true' });
  const lines = [];
  const nodes = [];
  for (let i = 1; i < capacity; i++) {
    const from = nodeAt((i - 1) >> 1);
    const to = nodeAt(i);
    const line = s('line', { x1: from.x, y1: from.y, x2: to.x, y2: to.y, class: 'hp__line' });
    lines[i] = line;
    svg.append(line);
  }
  for (let i = 0; i < capacity; i++) {
    const { x, y } = nodeAt(i);
    const circle = s('circle', { cx: x, cy: y, r: RADIUS, class: 'hp__node' });
    const text = s('text', { x, y: y + 5, 'text-anchor': 'middle', class: 'hp__num' }, '');
    nodes[i] = { circle, text };
    svg.append(circle, text);
  }
  return {
    svg,
    set(values, stateOf) {
      for (let i = 0; i < capacity; i++) {
        const there = i < values.length;
        const state = there ? stateOf(i) : '';
        nodes[i].circle.setAttribute('class', state ? `hp__node is-${state}` : 'hp__node');
        nodes[i].circle.style.display = there ? '' : 'none';
        nodes[i].text.style.display = there ? '' : 'none';
        nodes[i].text.setAttribute('class', state === 'now' ? 'hp__num is-now' : 'hp__num');
        nodes[i].text.textContent = there ? String(values[i]) : '';
        if (i > 0) lines[i].style.display = there ? '' : 'none';
      }
    }
  };
}
