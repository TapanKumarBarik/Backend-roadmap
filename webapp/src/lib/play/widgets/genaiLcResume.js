import { h } from '../dom.js';
import { createStepper } from '../stepper.js';
import { PLAY_GENAI_U } from '../../../config/play-genai-u.js';
import { LAYOUTS, STEP_COUNT, callsBy, replay, startsOf, visible } from '../traces/genaiLcResume.js';

export const SHEET = 'genaiu';
const T = PLAY_GENAI_U.resume;

/** Step through the lesson's Lab step 1: a model call above interrupt() runs again on resume, in one node, and runs once when it is a node of its own. */
export function mount(body) {
  let layout = 'one';
  let r = replay(layout);
  let current = 0;
  let ctl = null;

  const buttons = LAYOUTS.map((l) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { layout = l; r = replay(l); paintButtons(); ctl.go(current); } }, T.layouts[l]));
  const paintButtons = () => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(LAYOUTS[i] === layout)));
  const list = h('ol', { class: 'gu__events', 'aria-label': T.listLabel });
  const facts = h('div', { class: 'gu__facts' });
  const verdict = h('p', { class: 'gu__verdict', role: 'status', 'aria-atomic': 'true' });
  const rule = h('p', { class: 'gu__hint' }, T.rule);

  body.append(h('p', { class: 'gu__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.layoutLabel), h('div', { class: 'lec-seg gu__segwrap', role: 'group', 'aria-label': T.layoutLabel }, ...buttons))));
  paintButtons();

  const describe = (e) => (e.kind === 'start' ? T.kinds.start(T.nodes[e.node]) : e.text);
  const fact = (label, value) => h('p', { class: 'gu__fact' }, h('span', { class: 'gu__factlabel' }, label), h('b', {}, value));

  ctl = createStepper(body, {
    label: T.label, unit: T.unit, count: STEP_COUNT, autoPlayMs: 2200,
    build(stage) { stage.replaceChildren(h('p', { class: 'gu__metertitle' }, T.listLabel), list, facts, verdict, rule); },
    render(i) {
      current = i;
      const ev = visible(r, i);
      list.replaceChildren(...ev.map((e, j) => h('li', { class: `gu__event gu__event--${e.kind}${e.call === 2 ? ' is-second' : ''}${j === ev.length - 1 && i !== 2 ? ' is-new' : ''}` },
        h('span', { class: 'gu__tag' }, T.callTag(e.call)), h('span', { class: 'gu__etext' }, describe(e)))));
      if (!ev.length) list.replaceChildren(h('li', { class: 'gu__event gu__event--none' }, h('span', { class: 'gu__etext' }, T.none)));
      const last = i === STEP_COUNT - 1;
      facts.replaceChildren(fact(T.factCalls, String(callsBy(r, i))), fact(T.factStarts, String(startsOf(r, i))),
        fact(T.factSaw, i >= 1 ? `'${r.seen}'` : T.none), fact(T.factEnd, last ? `'${r.finalDraft}'` : T.none));
      verdict.hidden = !last;
      verdict.textContent = last ? T.verdict[layout] : '';
      verdict.className = `gu__verdict ${layout === 'one' ? 'gu__verdict--bad' : 'gu__verdict--ok'}`;
    },
    caption(i) { return [T.start, T.call1, T.paused, T.call2][i][layout]; }
  });
}
