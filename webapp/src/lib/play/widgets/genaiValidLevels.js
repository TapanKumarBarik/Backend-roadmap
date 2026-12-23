import { h } from '../dom.js';
import { PLAY_GENAI } from '../../../config/play-genai.js';
import { BREAKS, CASES, DESIGN_B, RECORDS, allFourRight, audit, levelsOf } from '../traces/genaiValidLevels.js';

export const SHEET = 'genai';
const T = PLAY_GENAI.levels;
const BREAK_KEYS = ['chatty', 'dropKey', 'daysText', 'opened', 'price500', 'flipCondition'];

/** Pick one of the eight emails and its recorded reply (or edit the reply): which of the four levels of "valid" does it pass, and what the whole scorecard says. */
export function mount(body) {
  const state = { id: 'A-1004', replies: { ...DESIGN_B }, withRecord: false, p: 0.95 };
  const current = () => CASES.find((c) => c.id === state.id);

  const caseButtons = CASES.map((c) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.id = c.id; render(); } }, c.id));
  const email = h('p', { class: 'gn__email' });
  const area = h('textarea', { class: 'lec-input gn__text gn__mono', rows: '4', spellcheck: 'false', 'aria-label': T.replyLabel, onInput: () => { state.replies[state.id] = area.value; render(true); } });
  const breakButtons = BREAK_KEYS.map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.replies[state.id] = BREAKS[k](state.replies[state.id]); render(); } }, T.breaks[k]));
  const reset = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.replies[state.id] = DESIGN_B[state.id]; render(); } }, T.reset);
  const levelList = h('ol', { class: 'gn__levels', 'aria-label': T.levelsTitle });
  const verdict = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const recordBox = h('input', { type: 'checkbox', 'aria-label': T.recordLabel, onChange: () => { state.withRecord = recordBox.checked; render(true); } });
  const scoreTable = h('div', { class: 'gn__mwrap' });
  const scoreSummary = h('div', { class: 'gn__mwrap' });
  const auditLine = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const pValue = h('b');
  const pRange = h('input', { type: 'range', min: '0.5', max: '1', step: '0.01', value: String(state.p), 'aria-label': T.pLabel, onInput: () => { state.p = Number(pRange.value); render(true); } });
  const pLine = h('p', { class: 'gn__hint gn__mono' });

  body.replaceChildren(
    h('p', { class: 'gn__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.pick), h('div', { class: 'lec-seg gn__words', role: 'group', 'aria-label': T.pick }, ...caseButtons))),
    email,
    h('label', { class: 'lec-field' }, h('span', {}, T.reply), area),
    h('div', { class: 'lec-field gn__breaks' }, h('span', {}, T.breakTitle), h('div', { class: 'lec-seg gn__presets', role: 'group', 'aria-label': T.breakTitle }, ...breakButtons, reset)),
    h('h4', { class: 'gn__h' }, T.levelsTitle), levelList, verdict,
    h('h4', { class: 'gn__h' }, T.scoreTitle), h('p', { class: 'gn__hint' }, T.scoreHint),
    h('label', { class: 'gn__check' }, recordBox, h('span', {}, T.recordLabel)),
    scoreTable, scoreSummary, auditLine,
    h('h4', { class: 'gn__h' }, T.addTitle), h('p', { class: 'gn__hint' }, T.addHint),
    h('label', { class: 'gn__slide' }, h('span', {}, T.pLabel, ' ', pValue), pRange), pLine, h('p', { class: 'gn__hint' }, T.limits));

  function render(typing = false) {
    const c = current();
    caseButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(CASES[i].id === state.id)));
    email.replaceChildren(h('b', {}, `${c.id}: `), `“${c.email}”`, h('span', { class: 'gn__truth' }, ` ${T.truth(c.facts)}`));
    if (!typing || document.activeElement !== area) area.value = state.replies[state.id];
    recordBox.checked = state.withRecord;
    const lv = levelsOf(state.replies[state.id], state.id);
    const status = (n) => (lv.stoppedAt && n > lv.stoppedAt ? 'skip' : n === 1 ? (lv.parses ? 'ok' : 'no') : n === 2 ? (lv.schema ? 'ok' : 'no') : (lv.record && lv.record.ok ? 'ok' : 'no'));
    const detail = [
      lv.parses ? T.l1.yes : T.l1.no,
      !lv.parses ? T.skip : lv.schema ? T.l2.yes : lv.problems.join('; '),
      !lv.schema ? T.skip : lv.record.ok ? T.l3.yes(RECORDS[state.id].toFixed(2)) : T.l3.no(RECORDS[state.id].toFixed(2), JSON.parse(state.replies[state.id]).item_price)
    ];
    /** @type {{ n: number, status: string, text: string, human?: boolean }[]} */
    const rows = [1, 2, 3].map((n) => ({ n, status: status(n), text: detail[n - 1] }));
    // level 4 is not something a machine can compute: the piece shows it because it knows the facts of the email
    const truthText = !lv.truth ? T.skip : lv.truth.ok ? T.l4.yes : T.l4.no(lv.truth.wrong.map((k) => T.fields[k]).join(', '));
    rows.push({ n: 4, status: !lv.truth ? 'skip' : lv.truth.ok ? 'ok' : 'no', text: truthText, human: true });
    levelList.replaceChildren(...rows.map((r) => h('li', { class: `gn__level gn__level--${r.status}${r.human ? ' is-human' : ''}` },
      h('span', { class: 'gn__lvlno', 'aria-hidden': 'true' }, String(r.n)),
      h('span', { class: 'gn__lvlbody' }, h('b', {}, T.levelNames[r.n - 1], h('em', {}, ` (${r.status === 'ok' ? T.pass : r.status === 'no' ? T.fail : T.notReached})`)), h('small', {}, r.text),
        r.human ? h('small', { class: 'gn__lvlnote' }, T.humanNote) : null))));
    verdict.textContent = lv.verdict === 'true' ? T.verdicts.true
      : lv.verdict === 'silent' ? T.verdicts.silent(lv.truth.wrong.map((k) => T.fields[k]).join(', '))
        : T.verdicts.stopped(lv.stoppedAt, lv.truth && lv.truth.ok);

    const a = audit(state.replies, { withRecord: state.withRecord });
    const cell = (a1, a2, bad) => h('td', {}, h('span', {}, a1), ' ', h('small', { class: bad ? 'is-bad' : '' }, a2));
    scoreTable.replaceChildren(h('table', { class: 'gn__m gn__score' },
      h('thead', {}, h('tr', {}, ...T.scoreHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...a.rows.map((r) => h('tr', { class: r.id === state.id ? 'is-sel' : '' },
        h('th', { scope: 'row' }, r.id), h('td', {}, r.expectedLabel), cell(r.aPaid.toFixed(2), r.aVerdict, r.aVerdict === 'WRONG'), cell(r.bResult, r.bVerdict, r.bVerdict === 'WRONG'))))));
    scoreSummary.replaceChildren(h('table', { class: 'gn__m gn__score' },
      h('thead', {}, h('tr', {}, ...T.summaryHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...a.summary.map((s) => h('tr', {}, h('th', { scope: 'row' }, T.design(s.name)), h('td', {}, String(s.correct)), h('td', {}, String(s.human)), h('td', {}, String(s.wrong)), h('td', {}, s.overpaid.toFixed(2)))))));
    auditLine.textContent = `${T.auditResult} ${a.verdict}.`;
    pValue.textContent = state.p.toFixed(2);
    pRange.value = String(state.p);
    pLine.textContent = T.pLine(state.p.toFixed(2), allFourRight(state.p).toFixed(4), `${Math.round((1 - allFourRight(state.p)) * 100)}%`);
  }
  render();
}
