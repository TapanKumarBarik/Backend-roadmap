import { h, whole } from '../dom.js';
import { createStepper } from '../stepper.js';
import { PLAY_GENAI_R } from '../../../config/play-genai-r.js';
import { POLICIES, REFUND_LIMIT, SECONDS_PER_REVIEW, constructedDay, cost, exposure, pyDumps, risk, runAgent } from '../traces/genaiAgentGate.js';

export const SHEET = 'genair';
const T = PLAY_GENAI_R.gate;
const ledgerText = (ledger) => `[${ledger.map(([o, a]) => `('${o}', ${a.toFixed(1)})`).join(', ')}]`;

/** Step through the lesson's loop (a scripted model proposes, the code tiers each call, a scripted reviewer answers), try the gate on one call, and price four approval policies in reviewer time. */
export function mount(body) {
  const run = runAgent();
  const total = run.steps.length;
  const calls = constructedDay();
  const day = { seconds: SECONDS_PER_REVIEW, limit: REFUND_LIMIT };
  const tryState = { tool: 'refund', amount: 80, limit: REFUND_LIMIT };
  let turns = [];

  body.append(h('p', { class: 'gr__toy' }, h('b', {}, 'Toy. '), T.toy));

  const line = (label, ...rest) => h('p', { class: 'gr__line' }, h('span', {}, label), ...rest);
  const stateBox = h('p', { class: 'gr__state', 'aria-hidden': 'true' });

  const stepper = createStepper(body, {
    label: T.label, unit: T.unit, count: total + 1,
    build(stage) {
      turns = run.steps.map((s, i) => {
        const finish = s.action === 'finish';
        const name = h('span', {}, T.turnHead(i + 1, s.action));
        const chip = finish ? null : h('i', { class: `gr__tier gr__tier--${s.tier}` }, s.tier);
        const detail = h('div', { class: 'gr__detail' },
          finish ? line(T.observation, s.observation) : line(T.proposed, h('code', {}, pyDumps(s.args))),
          finish ? null : line(T.tier, `${T.tierWords[s.tier]} (${s.action === 'refund' ? T.tierWhy.refund(s.args.amount, REFUND_LIMIT) : T.tierWhy[s.action]})`),
          finish ? null : line(T.reviewer, s.asked ? (s.verdict.decision === 'approve' ? T.approved : T.denied(s.verdict.reason)) : T.notAsked),
          finish ? null : line(T.ran, s.ran ? T.yes : T.no),
          finish ? null : line(T.observation, h('code', {}, s.observation)));
        if (s.verdict && s.verdict.decision === 'deny') detail.querySelectorAll('.gr__line')[2].classList.add('gr__line--deny');
        const node = h('li', { class: `gr__turn${s.tier === 'high' ? ' gr__turn--high' : ''}` }, h('div', { class: 'gr__turnhead' }, name, chip), detail);
        return { node, name, chip, detail, label: T.turnHead(i + 1, s.action), hidden: T.turnHidden(i + 1) };
      });
      stage.append(h('ol', { class: 'gr__turns', 'aria-label': T.stageLabel }, ...turns.map((t) => t.node)), stateBox);
    },
    render(i) {
      turns.forEach((t, k) => {
        t.node.classList.toggle('is-future', k >= i);
        t.node.classList.toggle('is-now', k === i - 1);
        if (k === i - 1) t.node.setAttribute('aria-current', 'step'); else t.node.removeAttribute('aria-current');
        t.detail.hidden = k >= i;
        if (t.chip) t.chip.hidden = k >= i;
        t.name.textContent = k >= i ? t.hidden : t.label;
      });
      const upto = run.steps.slice(0, i);
      const last = upto[upto.length - 1];
      stateBox.textContent = `${T.stateAsked(upto.filter((s) => s.asked).length)}; ${T.stateLedger}=${ledgerText(last ? last.ledger : [])}; ${T.stateOutbox(last ? last.outbox : 0)}`;
    },
    caption(i) {
      if (i === 0) return T.start;
      const s = run.steps[i - 1];
      return `${T.caption(i, total, s)}${i === total ? ` ${T.allDone(run.asked, run.steps.filter((x) => x.action !== 'finish').length)}` : ''}`;
    }
  });
  void stepper;

  // one call through the gate
  const select = h('select', { class: 'lec-input gr__select', 'aria-label': T.tryTool, onChange: () => { tryState.tool = select.value; showTry(); } },
    ...Object.entries(T.tools).map(([k, label]) => h('option', { value: k }, label)));
  select.value = tryState.tool;
  const amount = h('input', { type: 'number', class: 'lec-input gr__num', min: '0', max: '1000', step: '1', value: String(tryState.amount), inputmode: 'numeric', 'aria-label': T.tryAmount, onInput: () => { tryState.amount = whole(amount.value, 0, 1000, tryState.amount); showTry(); } });
  const limit = h('input', { type: 'number', class: 'lec-input gr__num', min: '0', max: '1000', step: '1', value: String(tryState.limit), inputmode: 'numeric', 'aria-label': T.tryLimit, onInput: () => { tryState.limit = whole(limit.value, 0, 1000, tryState.limit); showTry(); } });
  const tryResult = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  function showTry() {
    const refund = tryState.tool === 'refund';
    amount.disabled = !refund; limit.disabled = !refund;
    const tier = risk(tryState.tool, { amount: tryState.amount }, tryState.limit);
    tryResult.textContent = `${T.tryResult(tryState.tool, tryState.amount, tier)}${tryState.tool === 'delete_account' ? T.tryUnknown : ''}`;
  }

  // the day
  const slider = (label, lo, hi, step, get, set, show) => {
    const value = h('b', { class: 'gr__mono' });
    const input = h('input', { type: 'range', min: String(lo), max: String(hi), step: String(step), 'aria-label': label, onInput: () => { set(whole(input.value, lo, hi, get())); showDay(); } });
    return { sync() { value.textContent = show(get()); input.value = String(get()); input.setAttribute('aria-valuetext', show(get())); }, node: h('label', { class: 'gr__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const secSlide = slider(T.secondsLabel, 5, 60, 5, () => day.seconds, (v) => { day.seconds = v; }, (v) => `${v} s`);
  const limSlide = slider(T.limitLabel, 0, 250, 5, () => day.limit, (v) => { day.limit = v; }, (v) => String(v));
  const dayBox = h('div', { class: 'gr__tablewrap' });
  const dayResult = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const exposureLine = h('p', { class: 'gr__hint' });
  function showDay() {
    secSlide.sync(); limSlide.sync();
    const rows = POLICIES.map((p) => cost(calls, p, day.seconds, day.limit));
    dayBox.replaceChildren(h('table', { class: 'gr__table gr__table--num' },
      h('thead', {}, h('tr', {}, ...T.dayHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...POLICIES.map((p, i) => { const name = typeof T.policies[p.id] === 'function' ? T.policies[p.id](day.limit) : T.policies[p.id]; return h('tr', {}, h('th', { scope: 'row' }, name), h('td', {}, rows[i].asked.toLocaleString('en-US')), h('td', {}, `${(rows[i].share * 100).toFixed(1)}%`), h('td', {}, rows[i].hours.toFixed(2))); }))));
    dayResult.textContent = T.dayResult(rows, day.seconds);
    exposureLine.textContent = `${T.exposure(exposure(calls, day.limit), day.limit)} ${T.exposureNote}`;
  }

  body.append(
    h('h4', { class: 'gr__h' }, T.tryTitle), h('p', { class: 'gr__hint' }, T.tryNote),
    h('div', { class: 'lec-controls' }, h('label', { class: 'lec-field' }, h('span', {}, T.tryTool), select), h('label', { class: 'lec-field' }, h('span', {}, T.tryAmount), amount), h('label', { class: 'lec-field' }, h('span', {}, T.tryLimit), limit)),
    tryResult,
    h('h4', { class: 'gr__h' }, T.dayTitle), h('p', { class: 'gr__hint' }, T.dayNote),
    h('div', { class: 'gr__sliders' }, secSlide.node, limSlide.node), dayBox, dayResult, exposureLine);
  showTry();
  showDay();
}
