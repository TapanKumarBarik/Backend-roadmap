import { h } from '../dom.js';
import { PLAY_LISTS } from '../../../config/play-lists.js';
import { createStepper } from '../stepper.js';
import { LIST_OPS, listSteps, walk } from '../traces/lists.js';

export const SHEET = 'lists';
const T = PLAY_LISTS.pointers;

/** One pointer change at a time on a small linked list: insert, insert in the wrong order, delete, reverse (lecture 30). */
export function mount(body) {
  /** @type {'insert' | 'wrong' | 'delete' | 'reverse'} */
  let op = 'insert';
  let run = listSteps(op);
  let rowEl = h('div', { class: 'lp__row' });

  const opButtons = LIST_OPS.map((name) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { op = name; change(); } }, T.ops[name]));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...opButtons))));
  const mark = () => opButtons.forEach((button, k) => button.setAttribute('aria-pressed', String(LIST_OPS[k] === op)));

  function build(stage) {
    rowEl = h('div', { class: 'lp__row', role: 'list' });
    stage.replaceChildren(h('div', { class: 'rs' }, h('p', { class: 'rs__label' }, T.rowLabel), rowEl));
  }

  /** The nodes in the order they are drawn: the list from the head, then what is not in it (a reversal draws them where they started). */
  function order(step) {
    if (op === 'reverse') return step.nodes.map((n) => n.id);
    const { ids } = walk(step.nodes, step.head);
    return [...ids, ...step.nodes.map((n) => n.id).filter((id) => !ids.includes(id))];
  }

  const stepper = createStepper(body, {
    label: T.label, unit: T.unit, count: run.steps.length, autoPlayMs: 1400, build,
    render(i) {
      const step = run.steps[i];
      const inList = new Set(walk(step.nodes, step.head).ids);
      rowEl.replaceChildren(...order(step).map((id) => {
        const node = step.nodes[id];
        const target = node.next === null ? T.none : node.next === id ? T.itself : String(step.nodes[node.next].value);
        const names = [];
        if (step.head === id) names.push(T.tags.head);
        for (const [name, at] of Object.entries(step.tags)) if (at === id) names.push(T.tags[name]);
        const loose = op !== 'reverse' && !inList.has(id);
        const state = loose ? (step.kind === 'make' || step.kind === 'copy' ? T.notLinked : T.lost) : '';
        return h('div', { class: `lp__node${loose ? ' is-lost' : ''}${step.changed === id ? ' is-changed' : ''}`, role: 'listitem' },
          h('span', { class: 'lp__tags' }, ...names.map((name) => h('i', {}, name))),
          h('b', {}, String(node.value)),
          h('small', {}, T.nextOf(target)),
          h('em', {}, state));
      }));
    },
    caption(i) {
      const step = run.steps[i];
      if (step.kind === 'start') return T.start[op](run.values);
      return T.captions[step.kind](step.info);
    }
  });

  function change() {
    run = listSteps(op);
    mark();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  mark();
  return () => stepper.stop();
}
