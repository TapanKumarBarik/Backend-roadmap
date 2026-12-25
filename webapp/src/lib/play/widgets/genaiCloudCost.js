import { h, whole } from '../dom.js';
import { PLAY_GENAI_O } from '../../../config/play-genai-o.js';
import { API, CARDS, DEFAULT_CARD, againstApi, chain, day, maxBatch } from '../traces/genaiCloudCost.js';

export const SHEET = 'genaio';
const T = PLAY_GENAI_O.cost;
const usd = (x) => x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (x, d = 1) => `${(x * 100).toFixed(d).replace(/\.0$/, '')}%`;
const num = (x) => Math.round(x).toLocaleString('en-US');

/** Turn a price per hour into dollars per million useful tokens: card, batch size, efficiency and utilisation, then the lesson's day of traffic and the break-even against a per-token API. */
export function mount(body) {
  const state = { card: DEFAULT_CARD, n: 32, e: 0.5, util: 1 };
  const select = h('select', { class: 'lec-input go__select', 'aria-label': T.card, onChange: () => { state.card = select.value; render(); } },
    ...Object.entries(CARDS).map(([name, [price]]) => h('option', { value: name }, T.cardOption(name, price))));
  const slider = (label, lo, hi, step, read, onInput) => {
    const value = h('b', { class: 'go__mono' });
    const input = h('input', { type: 'range', min: String(lo), max: String(hi), step: String(step), 'aria-label': label, onInput: () => { onInput(Number(input.value)); render(); } });
    return { value, input, node: h('label', { class: 'go__slide' }, h('span', {}, label, ' ', value), input), read };
  };
  const nSlide = slider(T.batch, 1, 64, 1, () => [String(state.n), state.n, `${state.n} sequences`], (v) => { state.n = whole(v, 1, 64, state.n); });
  const eSlide = slider(T.efficiency, 10, 100, 5, () => [(state.e).toFixed(2), Math.round(state.e * 100), `e = ${state.e.toFixed(2)}`], (v) => { state.e = whole(v, 10, 100, 50) / 100; });
  const uSlide = slider(T.utilisation, 10, 1000, 1, () => [pct(state.util), Math.round(state.util * 1000), pct(state.util)], (v) => { state.util = whole(v, 10, 1000, 1000) / 1000; });
  const useDay = h('button', { type: 'button', class: 'ui-btn ui-btn--sm' }, T.useDay);
  const useFull = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.util = 1; render(); } }, T.useFull);
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const links = h('ol', { class: 'go__chain', 'aria-label': T.chainTitle });
  const dayBox = h('div', { class: 'go__tablewrap' });
  const dayNote = h('p', { class: 'go__hint' });
  const api = h('ul', { class: 'go__list' });
  let dayUtil = null;

  body.append(h('p', { class: 'go__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' }, h('label', { class: 'lec-field' }, h('span', {}, T.card), select)),
    h('div', { class: 'go__sliders' }, nSlide.node, eSlide.node, uSlide.node), h('p', { class: 'go__hint' }, T.efficiencyHint),
    h('div', { class: 'go__btnrow' }, useFull, useDay),
    result, h('h4', { class: 'go__h' }, T.chainTitle), links,
    h('h4', { class: 'go__h' }, T.dayTitle), dayBox, dayNote,
    h('h4', { class: 'go__h' }, T.apiTitle), api, h('p', { class: 'go__hint' }, T.apiNote));

  function render() {
    select.value = state.card;
    for (const s of [nSlide, eSlide, uSlide]) { const [shown, raw, valuetext] = s.read(); s.value.textContent = shown; s.input.value = String(raw); s.input.setAttribute('aria-valuetext', valuetext); }
    const c = chain(state.card, state.n, state.e, state.util);
    const d = day(state.card, state.n, state.e);
    dayUtil = d && d.enough ? d.utilisation : null;
    useDay.disabled = !dayUtil;
    useDay.onclick = () => { if (dayUtil) { state.util = dayUtil; render(); } };
    const link = (label, value, how, kind) => h('li', { class: `go__link${kind ? ` go__link--${kind}` : ''}` }, h('span', { class: 'go__factlabel' }, label), h('b', {}, value), h('small', {}, how));

    if (!c.fit) {
      result.textContent = T.nofit(state.card, state.n, c.mem, maxBatch(c.mem));
      links.replaceChildren(link(T.price, `$${usd(c.price)}`, T.priceHow(c.mem, c.bw)));
    } else {
      const per = c.perMillion;
      result.textContent = per === null ? T.zero : T.result(state.card, state.n, state.e.toFixed(2), pct(state.util), usd(per));
      links.replaceChildren(
        link(T.price, `$${usd(c.price)}`, T.priceHow(c.mem, c.bw)),
        link(T.tps, num(c.tps), T.tpsHow(state.n)),
        link(T.util, pct(state.util), T.utilHow(c.millionPerHour.toFixed(2))),
        link(T.perMillion, per === null ? '-' : `$${usd(per)}`, per === null ? T.zero : T.perMillionHow(usd(c.atFull), pct(state.util)), 'result'));
    }

    if (!d) {
      dayBox.replaceChildren(); dayNote.textContent = '';
    } else if (!d.enough) {
      dayBox.replaceChildren(); dayNote.textContent = T.dayShort(num(d.capK), num(d.peak));
    } else {
      const row = (name, usdDay, util, per) => h('tr', {}, h('th', { scope: 'row' }, name), ...T.dayRow(usd(usdDay), util, usd(per)).map((t) => h('td', {}, t)));
      dayBox.replaceChildren(h('table', { class: 'go__table go__table--num' }, h('thead', {}, h('tr', {}, ...T.dayHead.map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, row(T.dayAlways, d.alwaysOn, pct(d.utilisation), d.alwaysOnPerMillion), row(T.dayOnDemand(d.wakes, d.coldSeconds.toFixed(0)), d.onDemand, T.dayOnDemandBusy, d.onDemandPerMillion))));
      dayNote.textContent = T.dayNote;
    }

    api.replaceChildren(...Object.entries(API).map(([k, price]) => {
      const a = againstApi(state.card, state.n, state.e, price);
      if (!a) return null;
      return h('li', {}, T.apiRow(T.apiNames[k], price, pct(a.share, 0), num(a.breakEvenMtok), num(a.averageTps)), a.share > 1 ? ` ${T.apiOver}` : '');
    }));
  }
  render();
}
