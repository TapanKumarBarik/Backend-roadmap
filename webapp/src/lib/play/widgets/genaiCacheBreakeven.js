import { h } from '../dom.js';
import { PLAY_GENAI } from '../../../config/play-genai.js';
import { num } from '../format.js';
import { DEFAULTS, LIFETIMES, breakEven, burst, cachedTotal, oneRequest, requestUnits, stream } from '../traces/genaiCache.js';

export const SHEET = 'genaic';
const T = PLAY_GENAI.cache;
const GAPS = [0.5, 1, 2, 4, 5, 6, 10, 30, 59, 60, 90, 120];
const x2 = (r) => `${r.toFixed(2)}x`;
const pct = (r) => `${Math.round(r * 100)}%`;
const minutes = (m) => (m >= 60 && m % 60 === 0 ? `${m / 60} h` : `${m} min`);

/** The price structure, the traffic and the cache lifetime of lesson 12: what a request costs, when a cache write pays back, what a slow stream and a burst cost. Units only, no prices. */
export function mount(body) {
  const state = { ...DEFAULTS, outX: 5, read: 0.1, write: 1.25, lifetime: '5-minute', batch: false, gapIndex: 3, requests: 20, busted: false, burst: 10 };
  const params = () => ({ fixed: state.fixed, variable: state.variable, out: state.out, outX: state.outX, read: state.read, batch: state.batch ? 0.5 : 1 });
  const ttl = () => LIFETIMES[state.lifetime].minutes;

  const sliders = [];
  const slider = (key, label, min, max, step, show) => {
    const value = h('b');
    const input = h('input', { type: 'range', min, max, step, value: String(state[key]), 'aria-label': label, onInput: () => { state[key] = Number(input.value); render(); } });
    const entry = { key, show, value, input, node: h('label', { class: 'gc__slide' }, h('span', {}, label, ' ', value), input) };
    sliders.push(entry);
    return entry.node;
  };
  const toggle = (label, key) => {
    const btn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': 'false', onClick: () => { state[key] = !state[key]; render(); } }, label);
    return { btn, key };
  };

  const gapInput = h('input', { type: 'range', min: '0', max: String(GAPS.length - 1), step: '1', value: String(state.gapIndex), 'aria-label': T.gap, onInput: () => { state.gapIndex = Number(gapInput.value); render(); } });
  const gapValue = h('b');
  const lifetimeButtons = Object.keys(LIFETIMES).map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.lifetime = k; state.write = LIFETIMES[k].write; render(); } }, `${T.lifetimes[k]} (${LIFETIMES[k].write}x)`));
  const batchToggle = toggle(T.batch, 'batch');
  const bustToggle = toggle(T.busted, 'busted');
  const presetButtons = T.presets.map((p, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { apply(i); } }, p.label));

  function apply(i) {
    const p = T.presets[i];
    Object.assign(state, { ...DEFAULTS, outX: 5, read: 0.1, write: 1.25, lifetime: '5-minute', batch: false, gapIndex: 3, requests: 20, busted: false, burst: 10 }, p.set);
    if (p.set.lifetime) state.write = p.set.write ?? LIFETIMES[p.set.lifetime].write;
    state.gapIndex = Math.max(0, GAPS.indexOf(p.set.gap ?? 4));
    render();
  }

  const oneNode = h('div', { class: 'gc__bars' });
  const oneNote = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const beTable = h('div', { class: 'gc__tablewrap' });
  const beNote = h('p', { class: 'gc__hint', role: 'status' });
  const strip = h('div', { class: 'gc__strip', role: 'img' });
  const streamNote = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const sweep = h('div', { class: 'gc__tablewrap' });
  const burstNode = h('div', { class: 'gc__bars' });
  const burstNote = h('p', { class: 'gc__hint', role: 'status' });

  body.replaceChildren(
    h('p', { class: 'gc__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.tryThese), h('div', { class: 'gc__row' }, ...presetButtons))),
    h('h4', { class: 'gc__h' }, T.h.prices),
    h('div', { class: 'gc__sliders' },
      slider('outX', T.outX, 1, 10, 0.5, (v) => `${v}x`),
      slider('read', T.read, 0.025, 1, 0.025, (v) => `${v}x`),
      slider('write', T.write, 1, 3, 0.05, (v) => `${v.toFixed(2)}x`)),
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.lifetime), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.lifetime }, ...lifetimeButtons)),
      h('div', { class: 'lec-field' }, h('span', {}, T.batchLabel), h('div', { class: 'lec-seg' }, batchToggle.btn))),
    h('h4', { class: 'gc__h' }, T.h.request),
    h('div', { class: 'gc__sliders' },
      slider('fixed', T.fixed, 1000, 50000, 500, (v) => num(v)),
      slider('variable', T.variable, 0, 2000, 50, (v) => num(v)),
      slider('out', T.out, 0, 2000, 50, (v) => num(v))),
    h('h4', { class: 'gc__h' }, T.h.one), oneNode, oneNote,
    h('h4', { class: 'gc__h' }, T.h.breakEven), beTable, beNote,
    h('h4', { class: 'gc__h' }, T.h.traffic),
    h('div', { class: 'gc__sliders' }, h('label', { class: 'gc__slide' }, h('span', {}, T.gap, ' ', gapValue), gapInput), slider('requests', T.requests, 2, 40, 1, (v) => String(v))),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.bustedLabel), h('div', { class: 'lec-seg' }, bustToggle.btn))),
    strip, streamNote,
    h('p', { class: 'gc__hint' }, T.sweepTitle), sweep,
    h('h4', { class: 'gc__h' }, T.h.burst),
    h('div', { class: 'gc__sliders' }, slider('burst', T.burstCount, 2, 20, 1, (v) => String(v))),
    burstNode, burstNote);

  const bar = (label, value, max, cls, detail) => h('div', { class: `gc__bar ${cls}` },
    h('span', { class: 'gc__barlabel' }, label),
    h('span', { class: 'gc__track', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.max(1, (value / max) * 100)}%` })),
    h('span', { class: 'gc__barvalue gc__mono' }, num(Math.round(value * 100) / 100), detail ? h('small', {}, ` ${detail}`) : null));

  function render() {
    const p = params();
    const w = state.write;
    for (const s of sliders) { s.value.textContent = s.show(state[s.key]); s.input.value = String(state[s.key]); s.input.setAttribute('aria-valuetext', s.show(state[s.key])); }
    const gap = GAPS[state.gapIndex];
    gapValue.textContent = `${minutes(gap)}  (${T.perHour(Math.round((60 / gap) * 10) / 10)})`;
    gapInput.setAttribute('aria-valuetext', gapValue.textContent);
    Object.keys(LIFETIMES).forEach((k, i) => lifetimeButtons[i].setAttribute('aria-pressed', String(state.lifetime === k)));
    batchToggle.btn.setAttribute('aria-pressed', String(state.batch));
    bustToggle.btn.setAttribute('aria-pressed', String(state.busted));

    // one request
    const one = oneRequest(p, w);
    const max = Math.max(one.none, one.warm, one.busted);
    oneNode.replaceChildren(
      bar(T.none, one.none, max, 'is-none', x2(one.noneVsWarm) + T.vsWarm),
      bar(T.warm, one.warm, max, 'is-warm', '1.00x'),
      bar(T.write1, one.busted, max, 'is-write', x2(one.bustedVsWarm) + T.vsWarm));
    oneNote.textContent = T.oneNote(num(one.none), num(one.warm), num(one.busted), x2(one.bustedVsWarm), one.busted > one.none ? T.dearer(pct(one.busted / one.none - 1)) : T.notDearer, state.batch);

    // break-even
    const rows = [1, 2, 3, 4, 5, 6, 7, 8];
    /** @type {[string, number][]} */
    const writes = [['5-minute', LIFETIMES['5-minute'].write], ['1-hour', LIFETIMES['1-hour'].write], ['yours', w]];
    const head = h('tr', {}, h('th', { scope: 'col' }, T.requestsCol), h('th', { scope: 'col' }, T.noCache), ...writes.map(([k, v]) => h('th', { scope: 'col' }, k === 'yours' ? T.yourWrite(v.toFixed(2)) : `${T.lifetimes[k]} (${v}x)`)));
    const beRows = rows.map((n) => {
      const none = Math.round(n * requestUnits(p, 'none', w) * 100) / 100;
      return h('tr', { class: n === 1 ? 'is-first' : '' }, h('th', { scope: 'row' }, String(n)), h('td', {}, num(none)),
        ...writes.map(([, v]) => { const t = cachedTotal(p, n, v); return h('td', { class: t < none ? 'is-win' : t === none ? 'is-tie' : 'is-lose' }, num(Math.round(t * 100) / 100)); }));
    });
    beTable.replaceChildren(h('table', { class: 'gc__table' }, h('thead', {}, head), h('tbody', {}, ...beRows)));
    const be = (v) => breakEven(p, v);
    beNote.textContent = `${T.beLine('5-minute', LIFETIMES['5-minute'].write, be(LIFETIMES['5-minute'].write))} ${T.beLine('1-hour', LIFETIMES['1-hour'].write, be(LIFETIMES['1-hour'].write))} ${T.beYours(w.toFixed(2), be(w))} ${T.beLegend}`;

    // a stream of requests
    const s = stream(p, { gap, requests: state.requests, ttl: ttl(), write: w, busted: state.busted });
    strip.setAttribute('aria-label', T.stripLabel(s.hitCount, state.requests));
    strip.replaceChildren(...s.hits.map((hit, i) => h('span', { class: `gc__cell ${hit ? 'is-hit' : 'is-miss'}`, title: `${i + 1}: ${hit ? T.hit : T.written}` }, hit ? 'R' : 'W')));
    streamNote.textContent = T.streamNote({
      requests: state.requests, gap: minutes(gap), life: `${T.lifetimes[state.lifetime]} (${minutes(ttl())})`, hits: s.hitCount, total: num(s.total), none: num(s.none), ratio: x2(s.vsNone),
      verdict: state.busted ? T.verdictBusted : gap >= ttl() ? T.verdictExpired(minutes(gap), minutes(ttl())) : T.verdictAlive, cheaper: s.total < s.none
    });
    const gaps = [1, 4, 6, 30, 90];
    const cells = (g, life) => { const r = stream(p, { gap: g, requests: state.requests, ttl: LIFETIMES[life].minutes, write: LIFETIMES[life].write, busted: state.busted }); return [num(r.total), String(r.hitCount), x2(r.vsNone), r.total < r.none]; };
    sweep.replaceChildren(h('table', { class: 'gc__table' },
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, T.gapCol), ...['5-minute', '1-hour'].flatMap((k) => [h('th', { scope: 'col' }, T.lifetimes[k]), h('th', { scope: 'col' }, T.hitsCol), h('th', { scope: 'col' }, T.vsNoneCol)]))),
      h('tbody', {}, ...gaps.map((g) => { const a = cells(g, '5-minute'); const b = cells(g, '1-hour'); return h('tr', { class: g === gap ? 'is-now' : '' }, h('th', { scope: 'row' }, minutes(g)), h('td', {}, a[0]), h('td', {}, a[1]), h('td', { class: a[3] ? 'is-win' : 'is-lose' }, a[2]), h('td', {}, b[0]), h('td', {}, b[1]), h('td', { class: b[3] ? 'is-win' : 'is-lose' }, b[2])); }))));

    // a burst
    const b = burst(p, state.burst, w);
    const bmax = Math.max(b.parallel, b.staggered);
    burstNode.replaceChildren(bar(T.together(state.burst), b.parallel, bmax, 'is-write'), bar(T.staggered(state.burst - 1), b.staggered, bmax, 'is-warm', pct(b.ratio)));
    burstNote.textContent = T.burstNote(num(b.parallel), num(b.staggered));
  }
  render();
}
