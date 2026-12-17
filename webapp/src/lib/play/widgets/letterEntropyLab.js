import { h } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { LANGUAGES, analyse, klTerms } from '../ml/letterEntropy.js';

export const SHEET = 'ml';
const T = PLAY_ML.letters;

const f3 = (x) => x.toFixed(3);

/** Type or paste text: see the entropy of its letters, its cross-entropy and KL divergence under four language models fitted on real books, and which model wins. */
export function mount(body) {
  const state = { text: T.samples.English, model: null };

  const area = h('textarea', { class: 'mllt__text', rows: 3, 'aria-label': T.textLabel, spellcheck: 'false', onInput: () => { state.text = area.value; render(); } });
  area.value = state.text;
  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const presetKeys = Object.keys(T.samples);
  const presetButtons = presetKeys.map((k) => button(k, () => { state.text = T.samples[k]; area.value = state.text; render(); }));
  const extra = [
    button(T.repeat, () => { state.text = 'zzzzzzzzzzzzzzzzzzzz'; area.value = state.text; render(); }),
    button(T.uniform, () => { state.text = 'abcdefghijklmnopqrstuvwxyz'; area.value = state.text; render(); })
  ];
  const presets = h('div', { class: 'lec-field' }, h('span', {}, T.presets), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.presets }, ...presetButtons, ...extra));

  const head = h('div', { class: 'mllt__cell' }, h('span', {}, T.entropy), h('b'));
  const tableBody = h('tbody');
  const table = h('table', { class: 'mlsum__table mllt__table' }, h('thead', {}, h('tr', {}, ...T.columns.map((c) => h('th', { scope: 'col' }, c)))), tableBody);
  const bars = h('div', { class: 'mllt__bars', role: 'list' });
  const barsTitle = h('p', { class: 'mlgd__hint' });
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  body.replaceChildren(presets, area, h('div', { class: 'mlfit__grid4 mllt__grid' }, head), h('div', { class: 'mlbc__tablewrap' }, table), barsTitle, bars, status);

  function render() {
    const a = analyse(state.text);
    head.querySelector('b').textContent = a.total ? `${f3(a.h)} ${T.unit}` : '-';
    const focus = state.model && LANGUAGES.includes(state.model) ? state.model : (a.best ? a.best.name : LANGUAGES[0]);
    tableBody.replaceChildren(...a.models.map((m) => {
      const row = h('tr', { class: m.name === (a.best && a.best.name) ? 'mllt__best' : '' },
        h('th', { scope: 'row' }, button(m.name, () => { state.model = m.name; render(); })), h('td', {}, a.total ? f3(m.ce) : '-'), h('td', {}, a.total ? f3(m.kl) : '-'));
      if (m.name === focus) row.querySelector('button').setAttribute('aria-pressed', 'true');
      return row;
    }));
    const terms = klTerms(a.p, focus).filter((t) => t.p > 0).sort((x, y) => y.term - x.term).slice(0, 6);
    const top = Math.max(0.0001, ...terms.map((t) => Math.abs(t.term)));
    barsTitle.textContent = a.total ? T.barsTitle(focus) : '';
    bars.replaceChildren(...terms.map((t) => h('div', { class: 'mllt__bar', role: 'listitem' },
      h('span', { class: 'mllt__ch' }, t.ch === ' ' ? T.space : t.ch),
      h('span', { class: 'mllt__track' }, h('span', { class: `mllt__fill${t.term < 0 ? ' mllt__fill--neg' : ''}`, style: `width:${(Math.abs(t.term) / top) * 100}%` })),
      h('span', { class: 'mllt__val' }, `${f3(t.term)} ${T.bitsShort}`, ' ', h('small', {}, T.pq(t.p, t.q))))));
    status.textContent = a.total
      ? T.status({ best: a.best.name, ce: f3(a.best.ce), kl: f3(a.best.kl), h: f3(a.h), n: a.total })
      : T.empty;
  }

  render();
}
