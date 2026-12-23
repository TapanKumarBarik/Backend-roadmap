import { h } from '../dom.js';
import { PLAY_GENAI } from '../../../config/play-genai.js';
import { CITES, CLAIMS, LESSON_DRAFT, PRESETS, claimText, gateDraft, report } from '../traces/genaiCitationGate.js';

export const SHEET = 'genai';
const T = PLAY_GENAI.citation;
const copy = (rows) => rows.map((r) => ({ ...r }));

/** A five-claim draft with a citation each: the lesson's gate (pattern + lookup in an index) says FOUND, MISSING or "not looked at"; the reader says what each case really contains. */
export function mount(body) {
  const state = { rows: copy(PRESETS.lesson.rows), preset: 'lesson', text: LESSON_DRAFT };
  const keys = Object.keys(PRESETS);

  const presetButtons = keys.map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.rows = copy(PRESETS[k].rows); state.preset = k; render(); } }, T.presetNames[k]));
  const list = h('ol', { class: 'gn__claims', 'aria-label': T.claimsTitle });
  const summary = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const rowNodes = CLAIMS.map((_, i) => {
    const on = h('input', { type: 'checkbox', 'aria-label': T.include(i + 1), onChange: () => { state.rows[i].on = on.checked; state.preset = ''; render(); } });
    const cite = h('select', { class: 'lec-input gn__select', 'aria-label': T.citeLabel(i + 1), onChange: () => { state.rows[i].cite = cite.value; state.preset = ''; render(); } },
      ...Object.keys(CITES).map((k) => h('option', { value: k }, T.cites[k])));
    const says = h('select', { class: 'lec-input gn__select', 'aria-label': T.saysLabel(i + 1), onChange: () => { state.rows[i].says = says.value === 'yes'; state.preset = ''; render(); } },
      h('option', { value: 'yes' }, T.says.yes), h('option', { value: 'no' }, T.says.no), h('option', { value: 'nocase' }, T.says.nocase), h('option', { value: 'nocite' }, T.says.nocite));
    const sentence = h('span', { class: 'gn__sentence' });
    const chip = h('b', { class: 'gn__gate' });
    const outcome = h('span', { class: 'gn__outcome' });
    const node = h('li', { class: 'gn__claim' },
      h('label', { class: 'gn__claimhead' }, on, h('span', { class: 'gn__claimno' }, `${i + 1}`), sentence),
      h('div', { class: 'gn__claimctl' }, h('label', { class: 'lec-field' }, h('span', {}, T.citeName), cite), h('label', { class: 'lec-field' }, h('span', {}, T.saysName), says)),
      h('p', { class: 'gn__verdict' }, h('span', { class: 'gn__sees' }, T.gateName, ' '), chip), outcome);
    return { node, on, cite, says, sentence, chip, outcome };
  });
  rowNodes.forEach((r) => list.append(r.node));

  const area = h('textarea', { class: 'lec-input gn__text', rows: '5', spellcheck: 'false', 'aria-label': T.ownLabel, onInput: () => { state.text = area.value; ownRender(); } });
  area.value = state.text;
  const own = h('pre', { class: 'gn__report gn__mono', 'aria-live': 'polite' });

  body.replaceChildren(
    h('p', { class: 'gn__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.presets), h('div', { class: 'lec-seg gn__presets', role: 'group', 'aria-label': T.presets }, ...presetButtons))),
    summary, h('h4', { class: 'gn__h' }, T.claimsTitle), h('p', { class: 'gn__hint' }, T.legend), list,
    h('h4', { class: 'gn__h' }, T.ownTitle), h('p', { class: 'gn__hint' }, T.ownHint), area, own);

  function render() {
    presetButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(keys[i] === state.preset)));
    const result = gateDraft(state.rows);
    rowNodes.forEach((r, i) => {
      const row = state.rows[i];
      const res = result.claims.find((c) => c.index === i);
      const exists = CITES[row.cite].exists;
      r.on.checked = row.on;
      r.cite.value = row.cite;
      r.says.value = !exists ? (row.cite === 'none' ? 'nocite' : 'nocase') : row.says ? 'yes' : 'no';
      r.says.disabled = !row.on || !exists;
      r.cite.disabled = !row.on;
      r.node.classList.toggle('is-off', !row.on);
      r.sentence.textContent = claimText(i, row.cite);
      r.chip.className = `gn__gate gn__gate--${res ? res.gate : 'off'}`;
      r.chip.textContent = res ? T.gate[res.gate] : T.off;
      r.node.dataset.outcome = res ? res.outcome : 'off';
      r.outcome.textContent = !res ? T.outcomes.off : T.outcomes[res.outcome](row.cite, res.says);
    });
    const r = result;
    summary.textContent = r.claims.length === 0 ? T.empty
      : `${T.counts(r.found, r.missing, r.unread, r.verdict)} ${r.through ? T.through(r.through, r.slipped, r.unread) : ''}`.trim();
    ownRender();
  }
  function ownRender() { own.textContent = report(state.text); }
  render();
}
