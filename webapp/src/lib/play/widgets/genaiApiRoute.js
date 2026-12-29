import { h, whole } from '../dom.js';
import { PLAY_GENAI_V } from '../../../config/play-genai-v.js';
import { CASES, CATALOG, route } from '../traces/genaiApiRoute.js';

export const SHEET = 'genaiv';
const T = PLAY_GENAI_V.route;
const num = (x) => x.toLocaleString('en-US');
const MAX_TOKENS = 1000000;
const TIERS = [1, 2, 3];
const same = (a, b) => a.tokensIn === b.tokensIn && a.tokensOut === b.tokensOut && a.needsTools === b.needsTools && a.minTier === b.minTier && a.isPrivate === b.isPrivate;

/** Section 3 of lesson 17 with the request editable: which of the four models each hard constraint removes, and which is the cheapest of the rest, or the refusal. */
export function mount(body) {
  const state = { ...CASES[2] };
  const presets = CASES.map((c) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { Object.assign(state, c); render(); } }, c.name));
  const numberField = (label, key) => {
    const input = h('input', { type: 'number', min: '0', max: String(MAX_TOKENS), step: '100', inputmode: 'numeric', class: 'gv__num', 'aria-label': label, onInput: () => { state[key] = whole(input.value, 0, MAX_TOKENS, state[key]); render(false); } });
    return { input, key, node: h('label', { class: 'gv__slide' }, h('span', {}, label), input) };
  };
  const fIn = numberField(T.inLabel, 'tokensIn');
  const fOut = numberField(T.outLabel, 'tokensOut');
  const tools = h('input', { type: 'checkbox', 'aria-label': T.toolsLabel, onChange: () => { state.needsTools = tools.checked; render(); } });
  const priv = h('input', { type: 'checkbox', 'aria-label': T.privateLabel, onChange: () => { state.isPrivate = priv.checked; render(); } });
  const tierBtns = TIERS.map((t) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.minTier = t; render(); } }, T.tiers[t]));
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const verdict = h('p', { class: 'gv__verdict' });
  const gridBox = h('div', { class: 'gv__tablewrap' });
  const why = h('ul', { class: 'gv__why', 'aria-label': T.whyTitle });

  body.append(h('p', { class: 'gv__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'gv__btnrow', role: 'group', 'aria-label': T.presetsLabel }, h('span', { class: 'gv__hint' }, T.presetsLabel), ...presets),
    h('div', { class: 'gv__sliders' }, fIn.node, fOut.node),
    h('div', { class: 'gv__btnrow' }, h('label', { class: 'gv__check' }, tools, ' ', T.toolsLabel), h('label', { class: 'gv__check' }, priv, ' ', T.privateLabel)),
    h('div', { class: 'lec-field' }, h('span', {}, T.tierLabel), h('div', { class: 'lec-seg gv__segwrap', role: 'group', 'aria-label': T.tierLabel }, ...tierBtns)),
    result, verdict, h('h4', { class: 'gv__h' }, T.gridTitle), gridBox, h('h4', { class: 'gv__h' }, T.whyTitle), why, h('p', { class: 'gv__hint' }, T.note));

  function render(fillInputs = true) {
    const known = CASES.find((c) => same(c, state));
    presets.forEach((b, i) => b.setAttribute('aria-pressed', String(CASES[i] === known)));
    tierBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(TIERS[i] === state.minTier)));
    if (fillInputs) { fIn.input.value = String(state.tokensIn); fOut.input.value = String(state.tokensOut); }
    tools.checked = state.needsTools;
    priv.checked = state.isPrivate;
    const r = route(state);
    const rule = (x, name) => (x.reasons.some((y) => y.rule === name) ? T.no : T.yes);
    gridBox.replaceChildren(h('table', { class: 'gv__table gv__grid' }, h('thead', {}, h('tr', {}, ...T.head.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...r.rows.map((x) => {
        const state2 = x.model.name === r.chosen ? 'chosen' : x.eligible ? 'eligible' : 'removed';
        return h('tr', { class: `gv__row--${state2}${state2 === 'chosen' ? ' is-now' : ''}` },
          h('th', { scope: 'row' }, h('span', { class: 'gv__model' }, x.model.name), h('small', { class: 'gv__small' }, T.modelInfo(x.model))),
          h('td', {}, rule(x, 'context')), h('td', {}, state.needsTools ? rule(x, 'tools') : T.na), h('td', {}, rule(x, 'tier')), h('td', {}, state.isPrivate ? rule(x, 'private') : T.na),
          h('td', {}, x.eligible ? T.cost(x.cost) : '-'), h('td', {}, T.results[state2]));
      }))));
    why.replaceChildren(...r.rows.map((x) => h('li', { class: 'gv__whyitem' }, h('b', {}, x.model.name), ': ', x.eligible ? T.stays(x.cost) : T.goes(x.reasons.map((y) => T.reasons[y.rule](y)).join('; ')))));
    const chosen = r.rows.find((x) => x.model.name === r.chosen);
    verdict.textContent = !chosen ? T.verdictRefuse : r.eligible === 1 ? T.verdictOnly(r.chosen, chosen.cost) : T.verdictChosen(r.chosen, r.eligible, CATALOG.length, chosen.cost);
    verdict.className = `gv__verdict ${chosen ? 'gv__verdict--ok' : 'gv__verdict--bad'}`;
    result.textContent = T.caption(known ? known.name : '', r.chosen ? `${r.chosen} (${r.why})` : `REFUSE (${r.why})`);
  }
  render();
}
