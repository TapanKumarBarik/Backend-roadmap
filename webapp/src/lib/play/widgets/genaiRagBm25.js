import { h, whole } from '../dom.js';
import { PLAY_GENAI_Y } from '../../../config/play-genai-y.js';
import { pyFixed } from '../traces/genaiPromptFormat.js';
import { DEFAULT_QUERY, DOCS, byLength, idfRange, lengthK, saturation, score } from '../traces/genaiRagBm25.js';

export const SHEET = 'genaiy';
const T = PLAY_GENAI_Y.bm25;
const four = (x) => pyFixed(x, 4);
const three = (x) => pyFixed(x, 3);

/** Lesson 06's worked example with sliders for k1 and b and a query to type: the per-term contributions to each document, the ranking, and Program 2's saturation and length tables. */
export function mount(body) {
  const state = { query: DEFAULT_QUERY, k10: 12, b100: 75 };
  const slider = (key, label, hi, show) => {
    const value = h('b', { class: 'gy__mono' });
    const input = h('input', { type: 'range', min: '0', max: String(hi), step: key === 'b100' ? '5' : '1', 'aria-label': label, onInput: () => { state[key] = whole(input.value, 0, hi, state[key]); render(); } });
    return { show() { value.textContent = show(state[key]); input.value = String(state[key]); input.setAttribute('aria-valuetext', show(state[key])); }, node: h('label', { class: 'gy__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const k1Slider = slider('k10', T.k1Label, 50, (v) => (v / 10).toFixed(1));
  const bSlider = slider('b100', T.bLabel, 100, (v) => (v / 100).toFixed(2));
  const query = h('input', { type: 'text', class: 'lec-input gy__text', value: state.query, spellcheck: 'false', autocomplete: 'off', 'aria-label': T.queryLabel, onInput: () => { state.query = query.value; render(); } });
  const presets = [{ id: 'lucene', k: 12, b: 75 }, { id: 'k1zero', k: 0, b: 75 }, { id: 'bzero', k: 12, b: 0 }, { id: 'bone', k: 12, b: 100 }].map(({ id, k, b }) => ({ id, k, b,
    el: h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.k10 = k; state.b100 = b; render(); } }, T.presets[id]) }));
  const caption = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const rankBox = h('div', { class: 'gy__tablewrap' });
  const termBox = h('div', { class: 'gy__tablewrap' });
  const satBox = h('div', { class: 'gy__tablewrap' });
  const lenBox = h('div', { class: 'gy__tablewrap' });
  const satNote = h('p', { class: 'gy__hint' });
  const lenNote = h('p', { class: 'gy__hint' });
  const range = idfRange();

  body.append(h('p', { class: 'gy__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('label', { class: 'gy__field' }, h('span', {}, T.queryLabel), query),
    h('div', { class: 'gy__sliders' }, k1Slider.node, bSlider.node),
    h('div', { class: 'gy__btnrow', role: 'group', 'aria-label': T.presetsLabel }, ...presets.map((p) => p.el)),
    caption, h('h4', { class: 'gy__h' }, T.rankTitle), rankBox, h('h4', { class: 'gy__h' }, T.termTitle), termBox, h('p', { class: 'gy__hint' }, T.note),
    h('h4', { class: 'gy__h' }, T.satTitle), satBox, satNote,
    h('h4', { class: 'gy__h' }, T.lenTitle), lenBox, lenNote, h('p', { class: 'gy__hint' }, T.idfLine(three(range.largest), pyFixed(range.smallest, 5))));

  const table = (head, rows, extra = '') => h('table', { class: `gy__table ${extra}` }, h('thead', {}, h('tr', {}, ...head)), h('tbody', {}, ...rows));

  function render() {
    k1Slider.show(); bSlider.show();
    const k1 = state.k10 / 10;
    const b = state.b100 / 100;
    presets.forEach((p) => p.el.setAttribute('aria-pressed', String(p.k === state.k10 && p.b === state.b100)));
    const r = score(state.query, k1, b);
    caption.textContent = T.caption(state.query, k1.toFixed(1), b.toFixed(2), r.ranking.map((x) => ({ id: x.id, score: four(x.score) })), r.unscored);

    const top = r.ranking.length ? r.ranking[0].score : 1;
    rankBox.replaceChildren(r.ranking.length
      ? table(T.rankHead.map((t) => h('th', { scope: 'col' }, t)), r.ranking.map((x) => h('tr', {},
        h('th', { scope: 'row' }, x.id, h('small', {}, x.text)), h('td', {}, String(x.dl)),
        h('td', {}, four(x.score), h('span', { class: 'gy__meter', 'aria-hidden': 'true' }, h('span', { style: `width:${Math.max(0, Math.min(100, (100 * x.score) / top)).toFixed(1)}%` }))))))
      : h('p', { class: 'gy__hint' }, T.rankNone));

    const docs = DOCS.map((d, i) => ({ id: d.id, dl: r.lengths[i] }));
    termBox.replaceChildren(r.terms.length
      ? table([h('th', { scope: 'col' }, T.termHead), ...docs.map((d) => { const K = lengthK(d.dl, r.avgdl, k1, b); const [a, c, e] = T.docHead(d.id, d.dl, three(K)); return h('th', { scope: 'col' }, a, h('small', {}, c), h('small', {}, e)); })],
        r.terms.map((t) => h('tr', {}, h('th', { scope: 'row' }, t.term, h('small', {}, t.df === 0 ? T.absent : T.dfLine(t.df, r.n, four(t.idf)))),
          ...docs.map((d) => { const row = t.rows.find((x) => x.id === d.id); const [part, tf] = row ? T.cell(row.tf, four(row.part)) : ['-', '']; return h('td', {}, part, tf ? h('small', {}, tf) : null); }))), 'gy__table--grid')
      : h('p', { class: 'gy__hint' }, T.noTerms));

    const sat = saturation(k1, b);
    satBox.replaceChildren(table(T.satHead.map((t) => h('th', { scope: 'col' }, t)), sat.map((x) => h('tr', {}, h('th', { scope: 'row' }, String(x.tf)), h('td', {}, three(x.factor)), h('td', {}, `${(100 * x.share).toFixed(1)}%`)))));
    satNote.textContent = T.satLimit(k1.toFixed(1), (k1 + 1).toFixed(1));
    lenBox.replaceChildren(table(T.lenHead.map((t) => h('th', { scope: 'col' }, t)), byLength(k1, b).map((x) => h('tr', {}, h('th', { scope: 'row' }, String(x.dl)), h('td', {}, three(x.factor))))));
    lenNote.textContent = T.lenNote(b);
  }
  render();
}
