import { h } from '../dom.js';
import { PLAY_GENAI } from '../../../config/play-genai.js';
import { K, Q, TOKENS, V, attentionRow } from '../traces/genaiAttention.js';

export const SHEET = 'genai';
const T = PLAY_GENAI.attention;
const VIEWS = ['scores', 'softmax', 'sum'];
const n2 = (x) => (Math.abs(x) < 0.00005 ? '0' : x.toFixed(2).replace(/\.?0+$/, ''));
const n4 = (x) => x.toFixed(4);
const n3 = (x) => x.toFixed(3);
const signedTerm = (x) => (x < 0 ? `(${x})` : String(x));

/** Click a word; see its scores, softmax weights and weighted sum over the seven words, with the arithmetic written out. */
export function mount(body) {
  const state = { word: 5, view: 'scores', tables: false };

  const wordButtons = TOKENS.map((word, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm gn__tok', onClick: () => { state.word = i; render(); } }, word));
  const viewButtons = VIEWS.map((v) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.view = v; render(); } }, T.viewNames[v]));
  const head = h('div', { class: 'gn__thead' });
  const rows = h('div', { class: 'gn__rows', role: 'table' });
  const note = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const query = h('p', { class: 'gn__hint gn__mono' });
  const tablesBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-expanded': 'false', onClick: () => { state.tables = !state.tables; render(); } });
  const tables = h('div', { class: 'gn__tables', hidden: true });
  const matrix = (title, m, cols) => h('div', { class: 'gn__matrix' }, h('b', {}, title),
    h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, ''), ...cols.map((c) => h('th', {}, c)))),
      h('tbody', {}, ...m.map((r, i) => h('tr', {}, h('th', {}, TOKENS[i]), ...r.map((x) => h('td', {}, String(x))))))));
  tables.append(matrix(T.tables.q, Q, T.cols.qk), matrix(T.tables.k, K, T.cols.qk), matrix(T.tables.v, V, T.cols.v));

  body.replaceChildren(
    h('p', { class: 'gn__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.pick), h('div', { class: 'lec-seg gn__words', role: 'group', 'aria-label': T.pick }, ...wordButtons)),
      h('div', { class: 'lec-field' }, h('span', {}, T.views), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.views }, ...viewButtons))),
    h('p', { class: 'gn__formula gn__mono' }, T.formula), query,
    h('div', { class: 'gn__table' }, head, rows), note,
    h('p', {}, tablesBtn), tables);

  function render() {
    wordButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === state.word)));
    viewButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(VIEWS[i] === state.view)));
    const r = attentionRow(state.word);
    query.textContent = T.qLine(r.token, Q[state.word]);
    const heads = { scores: T.scoresHead, softmax: T.softmaxHead, sum: T.sumHead }[state.view];
    head.className = `gn__thead gn__cols-${state.view}`;
    head.replaceChildren(...heads.map((t) => h('span', {}, t)));
    rows.replaceChildren(...r.rows.map((row) => {
      const isBest = row.j === r.best.j;
      const cls = `gn__row gn__cols-${state.view}${isBest ? ' is-best' : ''}`;
      const label = h('b', { class: 'gn__w' }, row.token);
      if (state.view === 'scores') {
        const terms = Q[state.word].map((q, c) => `${signedTerm(q)}×${signedTerm(K[row.j][c])}`).join(' + ');
        return h('div', { class: cls, role: 'row' }, label, h('span', { class: 'gn__mono gn__expr' }, terms), h('span', { class: 'gn__mono' }, String(row.dot)), h('span', { class: 'gn__mono gn__strong' }, n2(row.score)));
      }
      if (state.view === 'softmax') {
        return h('div', { class: cls, role: 'row' }, label, h('span', { class: 'gn__mono' }, n2(row.score)), h('span', { class: 'gn__mono' }, `e^${n2(row.score)} = ${n2(row.exp)}`),
          h('span', { class: 'gn__weight' }, h('span', { class: 'gn__bar', 'aria-hidden': 'true' }, h('i', { style: `width:${row.weight * 100}%` })), h('b', { class: 'gn__mono' }, n4(row.weight))));
      }
      return h('div', { class: cls, role: 'row' }, label,
        h('span', { class: 'gn__weight' }, h('span', { class: 'gn__bar', 'aria-hidden': 'true' }, h('i', { style: `width:${row.weight * 100}%` })), h('b', { class: 'gn__mono' }, n4(row.weight))),
        h('span', { class: 'gn__mono', 'data-label': 'value' }, `[${V[row.j].join(', ')}]`),
        h('span', { class: 'gn__mono gn__strong', 'data-label': '×' }, `[${row.contribution.map(n3).join(', ')}]`));
    }));
    if (state.view === 'softmax') rows.append(h('p', { class: 'gn__hint gn__mono' }, T.total(n4(r.total))));
    if (state.view === 'sum') rows.append(h('div', { class: 'gn__row gn__cols-sum gn__total' }, h('b', { class: 'gn__w' }, T.sumTotal), h('span', { class: 'gn__mono' }, '1'), h('span', { class: 'gn__mono gn__names' }, T.valueNames),
      h('span', { class: 'gn__mono gn__strong', 'data-label': '=' }, `[${r.output.map(n3).join(', ')}]`)));
    note.textContent = state.view === 'scores' ? T.scoresNote(r.token, r.best.token)
      : state.view === 'softmax' ? T.softmaxNote(r.token, r.best.token, n4(r.best.weight)) : T.sumNote(r.token, r.best.token);
    tablesBtn.textContent = state.tables ? T.hide : T.show;
    tablesBtn.setAttribute('aria-expanded', String(state.tables));
    tables.hidden = !state.tables;
  }
  render();
}
