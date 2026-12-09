import { h } from '../dom.js';
import { PLAY_ARRAYS } from '../../../config/play-arrays.js';
import { createStepper } from '../stepper.js';
import { referenceRun, REFERENCE_SCENARIOS } from '../traces/arrays.js';

export const SHEET = 'arrays';
const T = PLAY_ARRAYS.refs;

/** Names and boxes (lecture 9): `=` makes a second name for the same list, a slice makes a new list, and a copy of a list of lists still shares the inner lists. */
export function mount(body) {
  let choice = 0;
  let key = T.presets[choice].key;
  let run = referenceRun(REFERENCE_SCENARIOS[key]);
  let lines = [];
  let nameEls = new Map();
  let boxEls = new Map();

  const buttons = T.presets.map((preset, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(i === choice), onClick: () => change(i) }, preset.label));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  function build(stage) {
    lines = run.slice(1).map((step) => h('div', { class: 'rf__line' }, step.code));
    const names = [...new Set(run.flatMap((step) => step.names.map((n) => n.name)))];
    const boxes = [...new Set(run.flatMap((step) => step.boxes.map((b) => b.id)))].sort();
    nameEls = new Map(names.map((name) => [name, h('div', { class: 'rf__name', hidden: true })]));
    boxEls = new Map(boxes.map((id) => [id, { items: h('span', { class: 'rf__items' }), el: null }]));
    boxEls.forEach((box, id) => { box.el = h('div', { class: 'rf__box', hidden: true }, h('b', { class: 'rf__id' }, id), box.items); });
    stage.replaceChildren(h('div', { class: 'rf' },
      h('p', { class: 'ds__label' }, T.code), h('div', { class: 'rf__code' }, ...lines),
      h('div', { class: 'rf__cols' },
        h('div', {}, h('p', { class: 'ds__label' }, T.names), h('div', { class: 'rf__list' }, ...nameEls.values())),
        h('div', {}, h('p', { class: 'ds__label' }, T.boxes), h('div', { class: 'rf__list' }, ...[...boxEls.values()].map((b) => b.el))))));
  }

  const stepper = createStepper(body, {
    label: 'Names and boxes', unit: T.unit, count: run.length, autoPlayMs: 2200, build,
    render(i) {
      const step = run[i];
      const before = i > 0 ? run[i - 1] : null;
      lines.forEach((line, k) => { line.classList.toggle('is-now', k === i - 1); line.classList.toggle('is-done', k < i - 1); });
      nameEls.forEach((el, name) => {
        const found = step.names.find((n) => n.name === name);
        el.hidden = !found;
        if (found) el.textContent = T.points(name, found.box);
      });
      boxEls.forEach((box, id) => {
        const found = step.boxes.find((b) => b.id === id);
        box.el.hidden = !found;
        if (!found) return;
        const was = before?.boxes.find((b) => b.id === id);
        box.el.classList.toggle('is-changed', !was || JSON.stringify(was.items) !== JSON.stringify(found.items));
        box.items.replaceChildren(...found.items.map((item) => h('span', { class: item && typeof item === 'object' ? 'rf__item rf__ref' : 'rf__item' }, item && typeof item === 'object' ? T.ref(item.ref) : String(item))));
      });
    },
    caption(i) {
      if (i === 0) return T.start;
      return T.notes[key][i - 1] + (i === run.length - 1 ? T.done[key] : '');
    }
  });

  function change(next) {
    choice = next;
    key = T.presets[choice].key;
    run = referenceRun(REFERENCE_SCENARIOS[key]);
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === choice)));
    build(stepper.stage);
    stepper.setCount(run.length, 0);
  }
  return () => stepper.stop();
}
