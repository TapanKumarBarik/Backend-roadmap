import { h } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { BEN, MAL, RATES, TESTS, perPeople, posterior } from '../ml/bayesTests.js';

export const SHEET = 'ml';
const T = PLAY_ML.bayestests;

const pct = (x) => `${(x * 100).toFixed(x < 0.01 ? 2 : 1)}%`;
const f4 = (x) => x.toFixed(4);
const int = (x) => Math.round(x).toLocaleString('en-US');

/** Run up to three real tests on real tumours, pick the base rate, and see the posterior by counting and by multiplying likelihood ratios. */
export function mount(body) {
  const state = { results: [null, null, null], rate: 0 };

  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const choices = [null, 1, 0];
  const testRows = TESTS.map((t, i) => {
    const buttons = choices.map((c) => button(T.result[String(c)], () => { state.results[i] = c; render(); }));
    return { buttons, node: h('div', { class: 'lec-field' }, h('span', {}, `${t.key}: ${t.name}`), h('div', { class: 'lec-seg', role: 'group', 'aria-label': `${T.test} ${t.key}` }, ...buttons)) };
  });
  const rateButtons = RATES.map((r, i) => button(i === 0 ? T.dataRate : pct(r), () => { state.rate = i; render(); }));
  const rateNode = h('div', { class: 'lec-field' }, h('span', {}, T.rate), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.rate }, ...rateButtons));

  const sickBar = h('span', { class: 'mlbt__sick' });
  const healthyBar = h('span', { class: 'mlbt__healthy' });
  const bar = h('div', { class: 'mlbt__bar', role: 'img' }, sickBar, healthyBar);
  const cells = T.cells.map((name) => ({ span: h('span', {}, name), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4 mlbt__grid' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  body.replaceChildren(...testRows.map((r) => r.node), rateNode, h('p', { class: 'mlgd__hint' }, T.legend), bar, grid, status);

  function render() {
    testRows.forEach((row, i) => row.buttons.forEach((b, j) => b.setAttribute('aria-pressed', String(choices[j] === state.results[i]))));
    rateButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === state.rate)));
    const rate = RATES[state.rate];
    const p = posterior(state.results, rate);
    const people = perPeople(state.results, rate);
    const total = people.sick + people.healthy;
    const run = state.results.some((r) => r !== null);
    sickBar.style.width = `${total ? (people.sick / total) * 100 : 0}%`;
    healthyBar.style.width = `${total ? (people.healthy / total) * 100 : 0}%`;
    bar.setAttribute('aria-label', T.barLabel(int(people.sick), int(people.healthy)));
    const vals = [
      `${p.mal} / ${MAL} and ${p.ben} / ${BEN}`,
      run ? f4(p.counted) : pct(rate),
      run ? f4(p.product) : pct(rate),
      p.countedRatio === Infinity ? 'infinite' : p.countedRatio.toFixed(2),
      p.productRatio.toFixed(2),
      `${int(people.sick)} sick, ${int(people.healthy)} healthy`
    ];
    cells.forEach((c, i) => { c.value.textContent = vals[i]; });
    status.textContent = T.status({ run, rate: pct(rate), counted: f4(p.counted), product: f4(p.product), n: p.n, noBenign: p.ben === 0, many: state.results.filter((r) => r !== null).length > 1 });
  }

  render();
}
