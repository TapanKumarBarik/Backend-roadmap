import { h } from '../dom.js';
import { PLAY_GENAI_I } from '../../../config/play-genai-i.js';
import { COSTS, LADDER, MODELS, QUERIES, costOf, pipeline } from '../traces/genaiBiCross.js';

export const SHEET = 'genaii';
const T = PLAY_GENAI_I.bi;

/** A small search over ten stored candidates per query: rank by cosine, drop what falls under a threshold, let a cross-encoder re-rank the shortlist. The numbers are stored from the lesson's models. */
export function mount(body) {
  const state = { query: 0, threshold: 0.4, k: 10 };

  const queryButtons = QUERIES.map((q, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm gi__wrap', onClick: () => { state.query = i; render(); } }, q.query));
  const slider = (label, key, min, max, step, show) => {
    const value = h('b', { class: 'gi__mono' });
    const range = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(state[key]), 'aria-label': label,
      onInput: () => { state[key] = Number(range.value); render(); } });
    return { value, range, key, show, node: h('label', { class: 'gi__slide' }, h('span', {}, label, ' ', value), range) };
  };
  const sThreshold = slider(T.threshold, 'threshold', 0, 1, 0.01, T.thresholdText);
  const sK = slider(T.shortlist, 'k', 1, 10, 1, T.shortlistText);
  const summary = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const table = h('table', { class: 'gi__tbl gi__search' });
  const crossNote = h('p', { class: 'gi__hint' });
  const costBox = h('div', { class: 'gi__costs' });
  const costAll = h('p', { class: 'gi__hint' });
  const ladder = h('ul', { class: 'gi__ladder' }, ...LADDER.map((l) => h('li', { class: `gi__lrow${l.key === 'bi' || l.key === 'cross' ? ' is-trained' : ''}` },
    h('span', { class: 'gi__lname' }, l.label, h('small', { class: 'gi__mono' }, ` ${T.ladderModel(l.model)}`)),
    h('span', { class: 'gi__ltrack', 'aria-hidden': 'true' }, h('i', { style: `width:${l.score}%` })),
    h('b', { class: 'gi__mono' }, l.score.toFixed(2)))));

  const sec = (title, ...nodes) => h('section', { class: 'gi__sec' }, h('h4', { class: 'gi__h' }, title), ...nodes);
  body.append(h('p', { class: 'gi__toy' }, h('b', {}, 'Stored numbers. '), T.stored(MODELS)),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.query), h('div', { class: 'lec-seg gi__segwrap', role: 'group', 'aria-label': T.query }, ...queryButtons))),
    h('div', { class: 'gi__sliders' }, sThreshold.node, sK.node),
    summary,
    sec(T.tableTitle, h('div', { class: 'gi__scroll' }, table), crossNote),
    sec(T.costTitle, costBox, costAll),
    sec(T.ladderTitle, h('p', { class: 'gi__hint' }, T.ladderNote), ladder));

  function render() {
    queryButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === state.query)));
    for (const s of [sThreshold, sK]) { s.value.textContent = s.show(state[s.key]); s.range.value = String(state[s.key]); s.range.setAttribute('aria-valuetext', s.show(state[s.key])); }
    const p = pipeline(state.query, state.threshold, state.k);
    summary.textContent = T.summary(p);
    table.replaceChildren(
      h('thead', {}, h('tr', {}, ...T.head.map((t, i) => h('th', { scope: 'col', title: T.headTitles[i] }, t)))),
      h('tbody', {}, ...p.rows.map((r) => {
        const scored = r.crossRank !== undefined;
        const move = r.finalRank === undefined ? '' : T.moved(r.biRank, r.finalRank);
        return h('tr', { class: `${r.passes ? '' : 'is-below'}${r.finalRank === 1 ? ' is-first' : ''}` },
          h('td', { class: 'gi__mono' }, String(r.biRank)),
          h('td', {}, r.text),
          h('td', { class: 'gi__mono' }, r.cosine.toFixed(3), r.passes ? null : ' ', r.passes ? null : h('small', { class: 'gi__tag', title: T.belowTitle }, T.below),
            h('i', { class: 'gi__bar', 'aria-hidden': 'true', style: `width:${(r.cosine * 100).toFixed(1)}%` })),
          h('td', { class: 'gi__mono', title: scored ? '' : T.notScoredTitle }, scored ? r.cross.toFixed(2) : '–'),
          h('td', { class: 'gi__mono' }, r.finalRank === undefined ? T.dropped : String(r.finalRank), move ? ' ' : null, move ? h('small', { class: 'gi__tag', title: T.movedTitle }, move) : null));
      })));
    crossNote.textContent = T.crossNote;
    const c = costOf(p.shortlist);
    costBox.replaceChildren(...T.costLines(c, p.shortlist).map((t) => h('p', { class: 'gi__line' }, t)));
    costAll.textContent = T.costAll(c.allPairsS[0], c.allPairsS[1], COSTS.encodeQueryMs);
  }
  render();
}
