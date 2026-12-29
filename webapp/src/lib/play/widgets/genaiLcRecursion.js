import { h, whole } from '../dom.js';
import { PLAY_GENAI_U } from '../../../config/play-genai-u.js';
import { DEFAULT_LIMIT, PROGRAM2_KS, agentRun, neverStops, runAt, runsNeeded, smallestLimit, split } from '../traces/genaiLcRecursion.js';

export const SHEET = 'genaiu';
const T = PLAY_GENAI_U.recursion;
const num = (x) => x.toLocaleString('en-US');
const MODES = ['finite', 'endless'];
const SHOWN_HEAD = 14;
const SHOWN_TAIL = 4;

/** What the recursion limit counts: node runs, one per super-step. A loop that makes k tool calls then answers needs 2k + 1 runs and a limit of 2k + 2; a loop that never stops makes `limit` runs and raises, unless the agent node lands softly. */
export function mount(body) {
  const s = { mode: 'finite', k: 3, limit: 8, soft: 'off' };

  const modeBtns = MODES.map((m) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { s.mode = m; render(); } }, T.modes[m]));
  const limitInput = h('input', { type: 'number', class: 'lec-input gu__num', min: '1', max: String(DEFAULT_LIMIT), step: '1', 'aria-label': T.limitLabel, onInput: () => { s.limit = whole(limitInput.value, 1, DEFAULT_LIMIT, s.limit); render(false); } });
  const limitPresets = [4, 5, 7, 8, 10, 12, 25, DEFAULT_LIMIT].map((n) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { s.limit = n; render(); } }, n === DEFAULT_LIMIT ? T.defaultName : String(n)));
  const kValue = h('b', { class: 'gu__mono' });
  const kRange = h('input', { type: 'range', min: '0', max: '12', step: '1', 'aria-label': T.kLabel, onInput: () => { s.k = whole(kRange.value, 0, 12, s.k); render(); } });
  const kField = h('label', { class: 'gu__slide' }, h('span', {}, T.kLabel, ' ', kValue), kRange);
  const softSel = h('select', { class: 'lec-input gu__select', 'aria-label': T.softLabel, onChange: () => { s.soft = softSel.value; render(); } },
    h('option', { value: 'off' }, T.soft.off), ...[0, 1, 2, 3].map((t) => h('option', { value: String(t) }, T.soft.on(t))));
  const softField = h('label', { class: 'gu__field' }, h('span', {}, T.softLabel), softSel);
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const lineLabel = h('p', { class: 'gu__metertitle' }, T.timeline);
  const line = h('ol', { class: 'gu__runs', 'aria-label': T.timeline });
  const facts = h('div', { class: 'gu__facts' });
  const tableBox = h('div', { class: 'gu__tablewrap' });
  const tableTitle = h('h4', { class: 'gu__h' }, T.tableTitle);
  const note = h('p', { class: 'gu__hint' }, T.note);

  body.append(h('p', { class: 'gu__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.modeLabel), h('div', { class: 'lec-seg gu__segwrap', role: 'group', 'aria-label': T.modeLabel }, ...modeBtns))),
    h('label', { class: 'gu__field' }, h('span', {}, T.limitLabel), limitInput),
    h('div', { class: 'gu__btnrow', role: 'group', 'aria-label': T.presetsLabel }, h('span', { class: 'gu__hint' }, T.presetsLabel), ...limitPresets),
    kField, softField, result, lineLabel, line, facts, tableTitle, tableBox, note);

  const runChip = (x, mark) => h('li', { class: `gu__run gu__run--${x.node}${mark ? ` is-${mark}` : ''}`, 'aria-label': T.runLabel(x.i + 1, x.node, x.remaining) }, h('span', {}, x.node), h('small', {}, String(x.remaining)), mark === 'answers' ? h('em', {}, T.answers) : null);
  const endChip = (ok) => h('li', { class: `gu__run gu__run--end ${ok ? 'is-ok' : 'is-bad'}` }, h('span', {}, ok ? T.endAnswer : T.endError));

  function render(syncInput = true) {
    const finite = s.mode === 'finite';
    modeBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(MODES[i] === s.mode)));
    if (syncInput) limitInput.value = String(s.limit);
    limitPresets.forEach((b, i) => b.setAttribute('aria-pressed', String([4, 5, 7, 8, 10, 12, 25, DEFAULT_LIMIT][i] === s.limit)));
    kValue.textContent = String(s.k); kRange.value = String(s.k);
    kRange.setAttribute('aria-valuetext', `${s.k} tool calls`);
    softSel.value = s.soft;
    kField.hidden = !finite; softField.hidden = finite;
    tableTitle.hidden = !finite; tableBox.hidden = !finite; note.hidden = !finite;

    let ran; let answered = null; let text; let ok;
    if (finite) {
      const r = agentRun(s.k, s.limit);
      ran = r.ran; ok = r.finished; text = T.finite(s.k, s.limit, r.needed, r.smallest, r.finished);
    } else {
      const t = s.soft === 'off' ? null : Number(s.soft);
      const r = neverStops(s.limit, t);
      ran = r.ran; ok = r.outcome === 'answer';
      const sp = split(r.ran);
      text = ok ? T.endlessOk(s.limit, r.ran, r.messages, r.lookups) : (t != null && r.answeredAt != null ? T.endlessLate(s.limit, r.ran) : T.endlessErr(s.limit, r.ran, sp.agent, sp.tools));
      if (ok) answered = r.answeredAt;
    }
    result.textContent = text;

    const idx = ran <= SHOWN_HEAD + SHOWN_TAIL + 4 ? Array.from({ length: ran }, (_, i) => i) : [...Array.from({ length: SHOWN_HEAD }, (_, i) => i), -1, ...Array.from({ length: SHOWN_TAIL }, (_, i) => ran - SHOWN_TAIL + i)];
    const lastIdx = ran - 1;
    line.replaceChildren(...idx.map((i) => (i === -1 ? h('li', { class: 'gu__run gu__run--gap' }, h('span', {}, '...'), h('small', {}, T.gap(ran - SHOWN_HEAD - SHOWN_TAIL))) : runChip(runAt(i, s.limit), answered === i && i === lastIdx ? 'answers' : ''))), endChip(ok));

    const fact = (label, value, how) => h('p', { class: 'gu__fact' }, h('span', { class: 'gu__factlabel' }, label), h('b', {}, value), h('small', {}, how));
    const list = [fact(T.factRuns, num(ran), T.factRunsHow(s.limit))];
    if (finite) list.push(fact(T.factNeeded, num(runsNeeded(s.k)), T.factNeededHow(s.k)), fact(T.factSmallest, num(smallestLimit(s.k)), T.factSmallestHow(s.k)));
    list.push(fact(T.factFirst, num(s.limit - 1), T.factFirstHow));
    facts.replaceChildren(...list);

    if (finite) {
      tableBox.replaceChildren(h('table', { class: 'gu__table gu__table--num' }, h('thead', {}, h('tr', {}, ...T.tableHead.map((x) => h('th', { scope: 'col' }, x)))),
        h('tbody', {}, ...PROGRAM2_KS.map((k) => h('tr', { class: k === s.k ? 'is-now' : '' }, h('th', { scope: 'row' }, String(k)), h('td', {}, String(runsNeeded(k))), h('td', {}, String(smallestLimit(k))))))));
    }
  }
  render();
}
