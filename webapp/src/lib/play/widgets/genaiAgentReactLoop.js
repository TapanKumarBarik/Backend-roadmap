import { h, whole } from '../dom.js';
import { createStepper } from '../stepper.js';
import { PLAY_GENAI_P } from '../../../config/play-genai-p.js';
import { P0, RECORDED, TA, callInput, charsByKind, kindOf, observationPart, prefillTotal, projected, run } from '../traces/genaiAgentReact.js';

export const SHEET = 'genaip';
const T = PLAY_GENAI_P.react;
const KINDS = ['Question', 'Thought', 'Action', 'Observation'];
const num = (x) => x.toLocaleString('en-US');
const share = (a, b) => `${Math.round((a / b) * 100)}%`;

/** Step through the three model calls of Program 1's ReAct run and watch each call re-read everything before it; below it, Program 3's bill for a longer run with sliders for steps and observation size. */
export function mount(body) {
  const r = run();
  // Every line of the finished text, with the call that wrote it (the question belongs to call 0: it is in the first prompt already).
  const lines = r.text.trim().split('\n').map((text, i) => ({ text, kind: kindOf(text), call: i === 0 ? 0 : Math.ceil(i / 3) }));
  // Lines 1-3 are Thought, Action, Observation of call 1 (lines 4-6 of call 2, 7-8 of call 3, which has no observation): so call = ceil(i / 3) with the question at 0.
  const rows = lines.map((l) => ({ ...l, el: h('li', { class: 'gp__line' }, h('span', { class: 'gp__tag' }), h('span', { class: 'gp__text' }, l.text)) }));
  const list = h('ol', { class: 'gp__lines', 'aria-label': T.listLabel });
  list.append(...rows.map((x) => x.el));
  const meter = h('div', { class: 'gp__meter' });
  const legend = h('ul', { class: 'gp__legend' }, ...KINDS.map((k) => h('li', {}, h('i', { class: `gp__sw gp__seg--${k}` }), T.kinds[k])));
  const recorded = h('p', { class: 'gp__hint' });

  const bill = { k: 4, O: 150, cap: false };
  const billBox = h('div', { class: 'gp__billbars' });
  const billFacts = h('div', { class: 'gp__facts' });
  const slider = (label, lo, hi, step, key, unit) => {
    const value = h('b', { class: 'gp__mono' });
    const input = h('input', { type: 'range', min: String(lo), max: String(hi), step: String(step), 'aria-label': label, onInput: () => { bill[key] = whole(input.value, lo, hi, bill[key]); paintBill(); } });
    return { show() { value.textContent = num(bill[key]); input.value = String(bill[key]); input.setAttribute('aria-valuetext', `${num(bill[key])} ${unit}`); }, node: h('label', { class: 'gp__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const kSlide = slider(T.steps, 1, 12, 1, 'k', 'tool steps');
  const oSlide = slider(T.obs, 10, 1000, 10, 'O', 'tokens');
  const presets = [40, 150, 400, 1000].map((O) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { bill.O = O; paintBill(); } }, num(O)));
  const capBox = h('input', { type: 'checkbox', id: 'gp-react-cap', onChange: () => { bill.cap = capBox.checked; paintBill(); } });

  function paintBill() {
    kSlide.show(); oSlide.show();
    capBox.checked = bill.cap;
    presets.forEach((b, i) => b.setAttribute('aria-pressed', String([40, 150, 400, 1000][i] === bill.O)));
    const { k, O } = bill;
    const eff = bill.cap ? Math.min(O, 150) : O;
    const total = prefillTotal(k, eff);
    const obs = observationPart(k, eff);
    const top = callInput(k, eff);
    billBox.replaceChildren(...Array.from({ length: k + 1 }, (_, j) => {
      const fixed = P0 + j * TA;
      const seen = j * eff;
      return h('div', { class: 'gp__bill', role: 'img', 'aria-label': T.callLabel(j + 1, num(fixed + seen), num(seen)) },
        h('span', { class: 'gp__billn' }, `${j + 1}`),
        h('span', { class: 'gp__billbar' }, h('i', { class: 'gp__seg gp__seg--Thought', style: `width: ${(fixed / top) * 100}%` }), h('i', { class: 'gp__seg gp__seg--Observation', style: `width: ${(seen / top) * 100}%` })),
        h('span', { class: 'gp__billv' }, num(fixed + seen)));
    }));
    const fact = (label, value, how) => h('p', { class: 'gp__fact' }, h('span', { class: 'gp__factlabel' }, label), h('b', {}, value), h('small', {}, how));
    billFacts.replaceChildren(fact(T.total, num(total), T.totalHow(k + 1)), fact(T.obsPart, `${num(obs)} (${share(obs, total)})`, T.obsHow(num(eff), k)),
      fact(T.saves, bill.cap && O > 150 ? `${share(prefillTotal(k, O) - total, prefillTotal(k, O))}` : '-', bill.cap ? (O > 150 ? T.savesHow(num(prefillTotal(k, O)), num(projected(k, O, 150))) : T.savesNone) : T.savesOff));
  }

  createStepper(body, {
    label: T.label, unit: T.unit, count: r.calls.length + 1,
    build(stage) { stage.replaceChildren(h('p', { class: 'gp__toy' }, h('b', {}, 'Toy. '), T.toy), list, meter, legend, recorded); },
    render(i) {
      rows.forEach((x) => {
        const inPrompt = i > 0 && x.call < i; // what call i was sent: the question and every step before it
        const isNew = i > 0 && x.call === i;
        const hidden = !inPrompt && !isNew && !(i === 0 && x.call === 0);
        x.el.classList.toggle('is-sent', inPrompt || (i === 0 && x.call === 0));
        x.el.classList.toggle('is-new', isNew);
        x.el.classList.toggle('is-future', hidden);
        x.el.setAttribute('aria-hidden', String(hidden));
        x.el.querySelector('.gp__tag').textContent = isNew ? (x.kind === 'Observation' ? T.tagHost : T.tagModel) : i === 0 && x.call === 0 ? T.tagStart : inPrompt ? T.tagSent : T.tagLater;
      });
      const sent = r.calls.map((c) => c.sent.length);
      const top = sent[sent.length - 1];
      meter.replaceChildren(h('p', { class: 'gp__metertitle' }, T.meterTitle), ...r.calls.map((c, j) => {
        const on = j < i;
        const kinds = charsByKind(c.sent);
        return h('div', { class: `gp__bill${j === i - 1 ? ' is-now' : ''}${on ? '' : ' is-off'}`, role: 'img', 'aria-label': on ? T.meterLabel(j + 1, num(sent[j]), KINDS.map((k) => `${kinds[k]} ${T.kinds[k].toLowerCase()}`).join(', ')) : T.meterOff(j + 1) },
          h('span', { class: 'gp__billn' }, `${j + 1}`),
          h('span', { class: 'gp__billbar' }, ...(on ? KINDS.map((k) => h('i', { class: `gp__seg gp__seg--${k}`, style: `width: ${(kinds[k] / top) * 100}%` })) : [])),
          h('span', { class: 'gp__billv' }, on ? num(sent[j]) : '-'));
      }));
      const done = i === r.calls.length;
      recorded.textContent = done ? T.recorded(RECORDED, share) : '';
      recorded.hidden = !done;
    },
    caption(i) {
      if (i === 0) return T.start(num(r.calls[0].sent.length));
      const c = r.calls[i - 1];
      const total = r.calls.slice(0, i).reduce((a, x) => a + x.sent.length, 0);
      const kinds = charsByKind(c.sent);
      const text = c.sent.trim().length;
      return T.call(i, r.calls.length, num(c.sent.length), c.tool, c.arg, c.observation, num(total), share(kinds.Observation, text), i === 1 ? null : num(r.calls[i - 2].sent.length), r.status === 'COMPLETED' && i === r.calls.length ? r.answer : null);
    }
  });

  body.append(h('h4', { class: 'gp__h' }, T.billTitle), h('p', { class: 'gp__hint' }, T.billToy(P0, TA)),
    h('div', { class: 'gp__sliders' }, kSlide.node, oSlide.node), h('div', { class: 'gp__btnrow', role: 'group', 'aria-label': T.presets }, h('span', { class: 'gp__hint' }, T.presets), ...presets),
    h('label', { class: 'gp__check', for: 'gp-react-cap' }, capBox, ' ', T.cap), billBox, billFacts);
  paintBill();
}
