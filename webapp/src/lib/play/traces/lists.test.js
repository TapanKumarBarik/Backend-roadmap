import test from 'node:test';
import assert from 'node:assert/strict';
import { LIST_OPS, listSteps, walk } from './lists.js';

// The lists below are the ones lecture 30 prints, so the piece and the lecture cannot drift apart.

const show = (step) => {
  const { ids, loops } = walk(step.nodes, step.head);
  return ids.map((id) => step.nodes[id].value).join(' -> ') + (loops ? ' -> ...' : ' -> None');
};
const lost = (step) => {
  const reached = new Set(walk(step.nodes, step.head).ids);
  return step.nodes.filter((n) => !reached.has(n.id)).map((n) => n.value);
};

test('insert: 15 goes after the 10 in two pointer changes, copy first and link second, and the list is 5, 10, 15, 20, 30', () => {
  const { steps } = listSteps('insert');
  assert.deepEqual(steps.map((s) => s.kind), ['start', 'make', 'copy', 'link']);
  assert.equal(show(steps[0]), '5 -> 10 -> 20 -> 30 -> None');
  assert.deepEqual(lost(steps[1]), [15], 'the new node is not in the list yet');
  assert.equal(show(steps[2]), '5 -> 10 -> 20 -> 30 -> None', 'copying the old next into the new node changes nothing the list can see');
  assert.equal(show(steps[3]), '5 -> 10 -> 15 -> 20 -> 30 -> None');
  assert.deepEqual(lost(steps[3]), []);
});

test('the wrong order: the link first loses the 3 and the 4, and the new node then points at itself, as the lecture prints (1 -> 2 -> 99 -> 99 ...)', () => {
  const { steps } = listSteps('wrong');
  assert.deepEqual(steps.map((s) => s.kind), ['start', 'make', 'link-first', 'copy-late']);
  assert.equal(show(steps[2]), '1 -> 2 -> 99 -> None');
  assert.deepEqual(lost(steps[2]), [3, 4], 'nothing points at the rest of the list any more');
  assert.equal(show(steps[3]), '1 -> 2 -> 99 -> ...');
  assert.deepEqual(lost(steps[3]), [3, 4]);
});

test('delete: the next of the 20 skips the 30, which nothing points at any more, and the list is 10, 20, 40', () => {
  const { steps } = listSteps('delete');
  assert.deepEqual(steps.map((s) => s.kind), ['start', 'skip']);
  assert.equal(show(steps[1]), '10 -> 20 -> 40 -> None');
  assert.deepEqual(lost(steps[1]), [30]);
});

test('reverse: the reversed part and the part still to do are the four lines of the lecture, and the head ends as the old last node', () => {
  const { steps } = listSteps('reverse');
  const parts = (step) => {
    const nodes = step.nodes;
    const follow = (id) => {
      const out = [];
      for (let at = id; at !== null && out.length < 10; at = nodes[at].next) out.push(nodes[at].value);
      return out.join(' -> ') + ' -> None';
    };
    return `reversed: ${step.tags.prev === null ? 'None' : follow(step.tags.prev)}   to do: ${step.tags.cur === null ? 'None' : follow(step.tags.cur)}`;
  };
  const advanced = steps.filter((s) => s.kind === 'advance').map(parts);
  assert.deepEqual(advanced, [
    'reversed: 10 -> None   to do: 20 -> 30 -> 40 -> None',
    'reversed: 20 -> 10 -> None   to do: 30 -> 40 -> None',
    'reversed: 30 -> 20 -> 10 -> None   to do: 40 -> None',
    'reversed: 40 -> 30 -> 20 -> 10 -> None   to do: None'
  ]);
  assert.equal(steps.length, 1 + 3 * 4 + 1, 'a start, three steps for each of the four nodes, and the end');
  assert.equal(show(steps.at(-1)), '40 -> 30 -> 20 -> 10 -> None');
  assert.equal(steps[0].head, 0);
  assert.equal(steps.at(-1).head, 3);
});

test('every step changes at most one pointer, the pointer it names, and no operation loses a node except the wrong order and the delete', () => {
  for (const op of LIST_OPS) {
    const { steps } = listSteps(op);
    steps.slice(1).forEach((step, k) => {
      const before = steps[k];
      const differing = step.nodes.filter((n, i) => i < before.nodes.length && n.next !== before.nodes[i].next).map((n) => n.id);
      assert.ok(differing.length <= 1, `${op} step ${k + 1}: ${differing}`);
      if (differing.length === 1) assert.equal(differing[0], step.changed);
    });
  }
  assert.deepEqual(lost(listSteps('reverse').steps.at(-1)), []);
  assert.deepEqual(lost(listSteps('insert').steps.at(-1)), []);
});
