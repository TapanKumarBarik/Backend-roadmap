import { h, whole } from '../dom.js';
import { PLAY_GENAI_Z } from '../../../config/play-genai-z.js';
import { LIMITS, QUORUM, RECORDED, STRAGGLER, SUM, WORKERS, endedByStraggler, fanout } from '../traces/genaiMaFanout.js';

export const SHEET = 'genaiz';
const T = PLAY_GENAI_Z.fanout;
const LABEL_MIN = 0.035; // a bar narrower than this share of the chart has no number written on it (the table below has every worker)
const ms0 = (v) => String(Math.round(v));
const ms1 = (v) => (Math.round(v * 10) / 10).toFixed(1);

/** Lesson 02's Program 1: sixteen workers with one straggler, at most `limit` in flight, waiting for all or for a quorum. A timeline of slots, the numbers beside the lesson's recorded run. */
export function mount(body) {
  const state = { limit: 4, quorum: WORKERS };
  const slider = (label, key, lo, hi) => {
    const value = h('b', { class: 'gz__mono' });
    const input = h('input', { type: 'range', min: String(lo), max: String(hi), step: '1', 'aria-label': label, onInput: () => { state[key] = whole(input.value, lo, hi, state[key]); render(); } });
    return { show() { value.textContent = String(state[key]); input.value = String(state[key]); input.setAttribute('aria-valuetext', String(state[key])); }, node: h('label', { class: 'gz__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const limit = slider(T.limitLabel, 'limit', 1, WORKERS);
  const quorum = slider(T.quorumLabel, 'quorum', 1, WORKERS);
  const presets = [
    { id: 'all', apply: () => { state.quorum = WORKERS; }, on: () => state.quorum === WORKERS },
    { id: 'quorum', apply: () => { state.quorum = QUORUM; }, on: () => state.quorum === QUORUM }
  ].map(({ id, apply, on }) => ({ on, el: h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { apply(); render(); } }, T.presets[id]) }));
  const caption = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const chart = h('div', { class: 'gz__gantt', 'aria-hidden': 'true' });
  const facts = h('ul', { class: 'gz__list' });
  const listBox = h('div', { class: 'gz__tablewrap' });
  const recBox = h('div', { class: 'gz__tablewrap' });

  body.append(h('p', { class: 'gz__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'gz__sliders' }, limit.node, quorum.node),
    h('div', { class: 'gz__btnrow', role: 'group', 'aria-label': T.presetsLabel }, h('span', { class: 'gz__hint' }, T.presetsLabel), ...presets.map((x) => x.el)),
    caption, h('h4', { class: 'gz__h' }, T.chartTitle), chart, h('p', { class: 'gz__hint' }, T.chartNote),
    h('h4', { class: 'gz__h' }, T.factsTitle), facts, h('h4', { class: 'gz__h' }, T.listTitle), listBox, h('h4', { class: 'gz__h' }, T.recTitle), recBox, h('p', { class: 'gz__hint' }, T.recNote));

  const table = (head, rows, extra = '') => h('table', { class: `gz__table ${extra}` }, h('thead', {}, h('tr', {}, ...head.map((t) => h('th', { scope: 'col' }, t)))), h('tbody', {}, ...rows));

  function render() {
    limit.show(); quorum.show();
    presets.forEach((x) => x.el.setAttribute('aria-pressed', String(x.on())));
    const run = fanout(state.limit, state.quorum);
    const pctOf = (v) => `${((100 * v) / run.wall).toFixed(2)}%`; // the chart is as wide as the fan-out is long
    const straggler = run.rows[STRAGGLER];
    const lines = [caption0(run)];
    if (endedByStraggler(run)) lines.push(T.straggler(ms0(straggler.ms), ms0(straggler.start)));
    if (run.results < WORKERS) lines.push(T.missing(WORKERS - run.results));
    caption.textContent = lines.join(' ');

    chart.replaceChildren(...Array.from({ length: state.limit }, (_, s) => h('div', { class: 'gz__lane' },
      h('span', { class: 'gz__lanename' }, T.lane(s + 1)),
      h('span', { class: 'gz__track' },
        ...run.rows.filter((r) => r.slot === s && r.status !== 'never').map((r) => h('span', { class: `gz__bar gz__bar--${r.status}${r.worker === STRAGGLER ? ' gz__bar--slow' : ''}`, style: `left:${pctOf(r.start)};width:${pctOf(r.shownEnd - r.start)}` }, (r.shownEnd - r.start) / run.wall >= LABEL_MIN ? String(r.worker) : '')),
        h('span', { class: 'gz__wall', style: `left:${pctOf(run.wall)}` })))),
    h('div', { class: 'gz__lane gz__lane--axis' }, h('span', { class: 'gz__lanename' }), h('span', { class: 'gz__track' }, h('span', { class: 'gz__axis', style: `left:${pctOf(run.wall)}` }, T.wallLabel(ms0(run.wall))))));

    facts.replaceChildren(
      h('li', {}, h('b', {}, T.waves(state.limit, run.waves))),
      h('li', {}, h('b', {}, `${ms0(run.wall)} ms`), `${T.speedup((SUM / run.wall).toFixed(1))}`),
      h('li', {}, T.oneAgent(ms0(SUM))));

    listBox.replaceChildren(table(T.listHead, run.rows.map((r) => h('tr', { class: r.status === 'done' ? '' : 'is-bad-row' },
      h('th', { scope: 'row' }, String(r.worker)), h('td', {}, ms1(r.ms)), h('td', {}, String(r.slot + 1)), h('td', {}, r.status === 'never' ? '-' : ms1(r.start)),
      h('td', {}, r.shownEnd === null ? '-' : ms1(r.shownEnd)), h('td', { class: 'gz__left' }, T.status[r.status]))), 'gz__table--grid'));

    recBox.replaceChildren(table(T.recHead, LIMITS.map((l) => {
      const a = fanout(l);
      const q = fanout(l, QUORUM);
      return h('tr', { class: l === state.limit ? 'is-now' : '' }, h('th', { scope: 'row' }, String(l)), h('td', {}, String(a.waves)),
        h('td', {}, ms0(a.wall)), h('td', {}, String(RECORDED[l][0])), h('td', {}, ms0(q.wall)), h('td', {}, String(RECORDED[l][1])));
    }), 'gz__table--grid'));
  }

  function caption0(run) { return T.caption(state.limit, run.waves, state.quorum, ms0(run.wall)); }
  render();
}
