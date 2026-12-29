import { h, whole } from '../dom.js';
import { createStepper } from '../stepper.js';
import { PLAY_GENAI_T } from '../../../config/play-genai-t.js';
import { DEFAULT_LIMIT, ENDINGS, SCENARIOS, doubling, runaway, steps } from '../traces/genaiLcRunaway.js';

export const SHEET = 'genait';
const T = PLAY_GENAI_T.runaway;
const num = (x) => x.toLocaleString('en-US');
const SHOWN = 40; // steps drawn one by one; a longer limit is summarised from the formula
const PRESETS = [8, 9, 20, 40, 80, DEFAULT_LIMIT];

/** A model that never stops: step the agent's graph steps (model call, tool run, ...) up to a recursion limit and watch the tokens sent grow; the facts for any limit, and Program 2's seven endings, below. */
export function mount(body) {
  const state = { limit: 8, scenario: SCENARIOS[0] };
  let list = steps(state.limit, state.scenario, SHOWN);

  const scenarioSelect = h('select', { class: 'lec-input gt__select', 'aria-label': T.scenarioLabel, onChange: () => { state.scenario = SCENARIOS.find((x) => x.id === scenarioSelect.value); paint(); } },
    ...SCENARIOS.map((x) => h('option', { value: x.id }, T.scenarios[x.id])));
  const value = h('b', { class: 'gt__mono' });
  const range = h('input', { type: 'range', min: '1', max: '80', step: '1', 'aria-label': T.limitLabel, onInput: () => setLimit(whole(range.value, 1, 80, state.limit)) });
  const presets = h('div', { class: 'gt__btnrow', role: 'group', 'aria-label': T.presets }, h('span', { class: 'gt__hint' }, T.presets),
    ...PRESETS.map((n) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => setLimit(n) }, num(n))));
  const facts = h('div', { class: 'gt__facts' });
  const doubleLine = h('p', { class: 'gt__hint' });
  const rows = h('ol', { class: 'gt__steps', 'aria-label': T.stageTitle });

  function setLimit(n) {
    state.limit = n;
    paint();
  }

  const endings = h('div', { class: 'gt__tablewrap' }, h('table', { class: 'gt__table gt__table--num' }, h('thead', {}, h('tr', {}, ...T.endingsHead.map((t) => h('th', { scope: 'col' }, t)))),
    h('tbody', {}, ...ENDINGS.map((e) => h('tr', {}, h('th', { scope: 'row' }, `${e.id}. ${T.endings[e.key]}`, e.last ? h('small', {}, e.last) : null), h('td', { class: 'gt__left' }, e.result), h('td', {}, num(e.calls)), h('td', {}, num(e.tokens)))))));

  body.append(h('p', { class: 'gt__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('label', { class: 'gt__field' }, h('span', {}, T.scenarioLabel), scenarioSelect),
    h('label', { class: 'gt__slide' }, h('span', {}, T.limitLabel, ' ', value), range), presets);

  const stepper = createStepper(body, {
    label: T.label, unit: T.unit, count: list.length + 1,
    build(stage) { stage.replaceChildren(h('h4', { class: 'gt__h' }, T.stageTitle), rows); },
    render(i) {
      const shown = list.slice(0, i);
      const hidden = Math.max(0, shown.length - 10);
      rows.replaceChildren(...(hidden ? [h('li', { class: 'gt__step gt__step--more' }, T.earlier(hidden))] : []),
        ...shown.slice(hidden).map((x) => h('li', { class: `gt__step gt__step--${x.kind}${x === shown[shown.length - 1] ? ' is-new' : ''}`, value: x.step },
          h('b', {}, T.kinds[x.kind]), ' ', x.kind === 'model' ? T.rowModel(x.lap, num(x.tokens), num(x.sent)) : T.rowTools(x.lap))));
    },
    caption(i) {
      const r = runaway(state.limit, state.scenario);
      if (i === 0) return T.start(num(state.limit), num(r.calls));
      const x = list[i - 1];
      if (i === state.limit) return `${T.caption(x.step, x.kind, x.lap, num(x.tokens), num(x.sent))} ${T.capLast(num(state.limit), num(r.calls), num(r.tools), r.lastToolRan)}`;
      if (i === list.length && state.limit > SHOWN) return `${T.caption(x.step, x.kind, x.lap, num(x.tokens), num(x.sent))} ${T.capCut(SHOWN, num(state.limit))}`;
      return T.caption(x.step, x.kind, x.lap, num(x.tokens), num(x.sent));
    }
  });

  body.append(facts, doubleLine, h('h4', { class: 'gt__h' }, T.endingsTitle), endings, h('p', { class: 'gt__hint' }, T.endingsNote));

  function paint() {
    const n = state.limit;
    value.textContent = T.limitValue(n);
    range.value = String(Math.min(80, n));
    range.setAttribute('aria-valuetext', T.limitValue(n));
    list = steps(n, state.scenario, SHOWN);
    const r = runaway(n, state.scenario);
    const fact = (key, big) => h('p', { class: 'gt__fact' }, h('span', { class: 'gt__factlabel' }, T.facts[key]), h('b', {}, big), h('small', {}, T.factHow[key]));
    facts.replaceChildren(fact('calls', num(r.calls)), fact('tools', num(r.tools)), fact('last', num(r.last)), fact('total', num(r.total)));
    doubleLine.textContent = r.calls >= 2 ? T.double(num(r.calls), doubling(r.calls, state.scenario).toFixed(1)) : '';
    if (n === DEFAULT_LIMIT && state.scenario.id === 'typo') doubleLine.textContent += ` ${T.time(ENDINGS[0].seconds)}`;
    stepper.setCount(list.length + 1, 0);
  }
  paint();
}
