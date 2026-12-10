import { h } from '../dom.js';
import { PLAY_HASHING } from '../../../config/play-hashing.js';
import { cellRow } from '../cells.js';
import { numberControls, markPresets } from '../controls.js';
import { createStepper } from '../stepper.js';
import { hashTable } from '../traces/hashing.js';

export const SHEET = 'hashing';
const T = PLAY_HASHING.table;

/** Keys landing in the buckets of a hash table, key mod m, a collision joining the chain already there (lecture 19). */
export function mount(body) {
  let preset = T.presets[0];
  let m = preset.m;
  let run = hashTable(preset.keys, m);
  let keyRow = null;
  let rows = [];
  let loadEl = null;
  let longestEl = null;
  let collisionsEl = null;

  const listButtons = T.presets.map((p) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => pick(p) }, p.label));
  const sizeControls = numberControls(T.buckets, 12, 1, m, T.sizes, T.tryBuckets, (next) => { m = next; change(); });
  body.replaceChildren(
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...listButtons))),
    sizeControls.el);

  function build(stage) {
    keyRow = cellRow(preset.keys, { label: T.keysRow });
    rows = Array.from({ length: m }, (_, b) => {
      const chain = h('span', { class: 'ht__chain' });
      const el = h('li', { class: 'ht__row' }, h('b', { class: 'ht__no', 'aria-label': `${T.bucketNo} ${b}` }, String(b)), chain);
      return { el, chain };
    });
    loadEl = h('b', { class: 'ar__n' });
    longestEl = h('b', { class: 'ar__n' });
    collisionsEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'ht' },
      keyRow.el,
      h('ul', { class: 'ht__table', 'aria-label': `${m} ${T.bucketNo.toLowerCase()}s` }, ...rows.map((r) => r.el)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.load), loadEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.longest), longestEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.collisions), collisionsEl))));
  }

  const stepper = createStepper(body, {
    label: 'Keys landing in buckets', unit: T.unit, count: run.steps.length, autoPlayMs: 1500, build,
    render(s) {
      const step = run.steps[s];
      const inserted = step.kind === 'done' ? run.keys.length : s;
      keyRow.mark((i) => (step.kind === 'put' && i === s - 1 ? 'now' : i < inserted ? 'done' : ''));
      rows.forEach(({ el, chain }, b) => {
        const items = step.buckets[b];
        el.classList.toggle('is-now', step.kind === 'put' && b === step.bucket);
        if (!items.length) { chain.replaceChildren(h('span', { class: 'ht__empty' }, T.empty)); return; }
        chain.replaceChildren(...items.map((key, at) => {
          const fresh = step.kind === 'put' && b === step.bucket && at === items.length - 1;
          const met = step.kind === 'put' && b === step.bucket && !fresh;
          return h('span', { class: `ht__chip${fresh ? ' is-new' : ''}${met ? ' is-met' : ''}` }, String(key));
        }));
      });
      loadEl.textContent = (inserted / m).toFixed(2);
      longestEl.textContent = String(step.longest);
      collisionsEl.textContent = String(step.collisions);
    },
    caption(s) {
      const step = run.steps[s];
      if (step.kind === 'start') return T.start(run.keys.length, m);
      if (step.kind === 'done') return T.done(run.keys.length, m, run.used, run.longest, run.looks).trim();
      return step.collided ? T.collision(step.key, m, step.bucket, step.before) : T.alone(step.key, m, step.bucket);
    }
  });

  function pick(next) {
    preset = next;
    m = next.m;
    sizeControls.input.value = String(m);
    change();
  }

  function change() {
    run = hashTable(preset.keys, m);
    listButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i] === preset)));
    markPresets(sizeControls, T.sizes, m);
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  listButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i] === preset)));
  markPresets(sizeControls, T.sizes, m);
  return () => stepper.stop();
}
