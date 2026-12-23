import { h, whole } from '../dom.js';
import { num } from '../format.js';
import { PLAY_GENAI } from '../../../config/play-genai.js';
import { MEMORY_GB, PER_REPEAT, WINDOWS, WRAPPER, send } from '../traces/genaiContextCut.js';

export const SHEET = 'genai';
const T = PLAY_GENAI.cut;
const PRESETS = [100, 800, 813, 814, 1000, 3000];
const MAX = 3000;
const pct = (x) => `${(x * 100).toFixed(1)}%`;

/** Move how much prompt you send against a 4,096 or 8,192 window: what the server says it received, which tokens survive, and that the request still succeeds. */
export function mount(body) {
  const state = { repeats: 1000, window: 4096 };

  const windowButtons = WINDOWS.map((w) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.window = w; render(); } }, T.windows[w]));
  const range = h('input', { type: 'range', min: '0', max: String(MAX), step: '1', value: String(state.repeats), 'aria-label': T.repeats, onInput: () => { state.repeats = Number(range.value); render(); } });
  const box = h('input', { type: 'number', class: 'lec-input gn__num', min: '0', max: String(MAX), value: String(state.repeats), inputmode: 'numeric', 'aria-label': T.repeatsBox,
    onInput: () => { const n = whole(box.value, 0, MAX, null); if (box.value !== '' && n != null) { state.repeats = n; render(); } } });
  const presetButtons = PRESETS.map((n) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.repeats = n; render(); } }, num(n)));
  const count = h('p', { class: 'gn__hint gn__mono' });
  const head = h('i', { class: 'gn__seg gn__seg--keep' });
  const dropped = h('i', { class: 'gn__seg gn__seg--drop' });
  const tail = h('i', { class: 'gn__seg gn__seg--keep' });
  const bar = h('div', { class: 'gn__tokbar', role: 'img' }, head, dropped, tail);
  const barKey = h('p', { class: 'gn__hint' });
  const response = h('pre', { class: 'gn__response gn__mono' });
  const verdict = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const log = h('p', { class: 'gn__hint gn__mono' });
  const basis = h('p', { class: 'gn__hint' });

  body.replaceChildren(
    h('p', { class: 'gn__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.window), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.window }, ...windowButtons)),
      h('label', { class: 'lec-field' }, h('span', {}, T.repeatsBox), box)),
    h('div', { class: 'gn__sliders' }, h('label', { class: 'gn__slide' }, h('span', {}, T.repeats), range)),
    h('div', { class: 'lec-field' }, h('span', {}, T.try), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.try }, ...presetButtons)),
    count, bar, barKey,
    h('h4', { class: 'gn__h' }, T.responseTitle), response, verdict, log, basis, h('p', { class: 'gn__hint' }, T.limits));

  function render() {
    const r = send(state.repeats, state.window);
    windowButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(WINDOWS[i] === state.window)));
    presetButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(PRESETS[i] === state.repeats)));
    range.value = String(state.repeats);
    range.setAttribute('aria-valuetext', T.valueText(num(state.repeats), num(r.sent)));
    if (document.activeElement !== box) box.value = String(state.repeats);
    count.textContent = T.count(num(state.repeats), PER_REPEAT, WRAPPER, num(r.sent), num(state.window));
    // the bar is the whole prompt as sent; the kept parts are drawn solid and the cut part hatched. The 4 first tokens are too thin to see, so they get a minimum width.
    const total = Math.max(r.sent, 1);
    head.style.flexBasis = r.cut ? `max(4px, ${(r.head / total) * 100}%)` : `${(r.sent / total) * 100}%`;
    dropped.style.flexBasis = r.cut ? `${(r.lost / total) * 100}%` : '0%';
    tail.style.flexBasis = r.cut ? `${(r.tail / total) * 100}%` : '0%';
    bar.setAttribute('aria-label', r.cut ? T.barCut(num(r.head), num(r.lost), num(r.tail)) : T.barWhole(num(r.sent)));
    barKey.textContent = r.cut ? T.keyCut(num(r.head), num(r.tail), num(r.lost), pct(r.lostShare)) : T.keyWhole(num(r.sent), num(state.window - r.sent));
    response.textContent = [`HTTP ${r.status} OK`, 'error: none', `usage.prompt_tokens: ${num(r.reported)}`].join('\n');
    verdict.textContent = r.cut ? T.cut(num(r.sent), num(r.reported), num(r.lost), r.over) : T.whole(num(r.sent));
    log.textContent = r.log ? `${T.logLabel} ${r.log}` : '';
    log.hidden = !r.log;
    basis.textContent = T.basis[r.basis](num(state.window)) + ` ${T.memory(MEMORY_GB[state.window], num(state.window))}`;
  }
  render();
}
