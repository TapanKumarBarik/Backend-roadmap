import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { FLAT, IDS, Z_RANGE, chain, curve, kind, regions, slope, value } from '../ml/nnActivations.js';

export const SHEET = 'ml';
const T = PLAY_ML.nnac;

const W = 460;
const H = 392;
const X0 = 46;
const X1 = W - 14;
const TOP = { y0: 16, y1: 170, lo: -1.5, hi: 3 }; // the function
const BOT = { y0: 222, y1: 350, lo: -0.3, hi: 1.3 }; // its slope
const LAYERS = [1, 5, 10];
let uid = 0;

const minus = (text) => text.replace('-', '−');
const fixed = (v, d = 4) => minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d));
const small = (v) => (v !== 0 && Math.abs(v) < 0.001 ? minus(v.toExponential(2)) : fixed(v));
const px = (z) => X0 + ((z - Z_RANGE[0]) / (Z_RANGE[1] - Z_RANGE[0])) * (X1 - X0);
const py = (panel, v, pin = false) => panel.y1 - (((pin ? Math.min(panel.hi, Math.max(panel.lo, v)) : v) - panel.lo) / (panel.hi - panel.lo)) * (panel.y1 - panel.y0);

/** One activation at a time: the function above, its slope below, the stretches where the slope is flat or exactly zero shaded, and what the slope becomes when it is multiplied over layers. */
export function mount(body) {
  const state = { id: 'sigmoid', z: 0, layers: 10 };
  const clip = `nnac-clip-${uid++}`;

  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const idButtons = IDS.map((id) => ({ id, node: button(T.names[id], () => { state.id = id; render(); }) }));
  const layerButtons = LAYERS.map((n) => ({ n, node: button(String(n), () => { state.layers = n; render(); }) }));
  const zValue = h('b');
  const slider = h('input', { type: 'range', min: Z_RANGE[0], max: Z_RANGE[1], step: 0.1, value: state.z, 'aria-label': T.z, onInput: () => { state.z = +slider.value; render(); } });

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg nnac__svg', role: 'img', 'aria-label': T.label });
  const cells = [0, 1, 2, 3].map(() => ({ span: h('span'), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4 nnac__grid' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(
    h('p', { class: 'mlgd__hint' }, T.hint),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.pick }, ...idButtons.map((b) => b.node))),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, T.z, ' = ', zValue), slider),
      h('div', { class: 'lec-field' }, h('span', {}, T.layersName), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.layersName }, ...layerButtons.map((b) => b.node)))),
    h('div', { class: 'mlfit__stage' }, svg),
    h('p', { class: 'mlgd__hint nnac__legend' }, h('span', { class: 'nnac__sw nnac__sw--flat' }), T.legendFlat(FLAT), ' ', h('span', { class: 'nnac__sw nnac__sw--dead' }), T.legendDead),
    grid, status);

  const place = (clientX) => {
    const box = svg.getBoundingClientRect();
    const z = Z_RANGE[0] + (((clientX - box.left) / box.width) * W - X0) / (X1 - X0) * (Z_RANGE[1] - Z_RANGE[0]);
    state.z = Math.round(Math.min(Z_RANGE[1], Math.max(Z_RANGE[0], z)) * 10) / 10;
    render();
  };
  svg.addEventListener('pointerdown', (e) => { svg.setPointerCapture?.(e.pointerId); place(e.clientX); });
  svg.addEventListener('pointermove', (e) => { if (e.buttons) place(e.clientX); });

  const path = (xs, ys, panel) => xs.map((z, i) => `${i ? 'L' : 'M'}${px(z).toFixed(1)} ${py(panel, ys[i]).toFixed(1)}`).join('');
  const text = (x, y, t, anchor = 'middle') => s('text', { class: 'nnac__label', x, y, 'text-anchor': anchor }, t);

  /** The shaded stretches as words, for the readout. */
  function describe(regs) {
    const num = (v) => minus(v.toFixed(1));
    const parts = regs.map((r) => {
      const left = r.from <= Z_RANGE[0] + 1e-9;
      const right = r.to >= Z_RANGE[1] - 1e-9;
      const where = left ? T.upTo(num(r.to)) : right ? T.from(num(r.from)) : T.between(num(r.from), num(r.to));
      return r.dead ? T.deadPart(where) : where;
    });
    return parts.length ? T.flatSome(FLAT, parts) : T.flatNone(FLAT);
  }

  function render() {
    const { id, z, layers } = state;
    for (const b of idButtons) b.node.setAttribute('aria-pressed', String(b.id === id));
    for (const b of layerButtons) b.node.setAttribute('aria-pressed', String(b.n === layers));
    zValue.textContent = fixed(z, 1);
    slider.value = String(z);
    slider.setAttribute('aria-valuetext', `z = ${fixed(z, 1)}`);

    const c = curve(id);
    const regs = regions(id);
    svg.replaceChildren(s('defs', {}, s('clipPath', { id: clip }, s('rect', { x: X0, y: TOP.y0 - 4, width: X1 - X0, height: BOT.y1 - TOP.y0 + 8 }))));
    for (const panel of [TOP, BOT]) {
      for (const r of regs) {
        svg.append(s('rect', { class: r.dead ? 'nnac__dead' : 'nnac__flat', x: px(r.from).toFixed(1), y: panel.y0, width: Math.max(1, px(r.to) - px(r.from)).toFixed(1), height: panel.y1 - panel.y0, 'aria-hidden': 'true' }));
      }
      svg.append(s('line', { class: 'nnac__axis', x1: X0, x2: X1, y1: panel.y1, y2: panel.y1 }), s('line', { class: 'nnac__axis', x1: X0, x2: X0, y1: panel.y0, y2: panel.y1 }));
    }
    for (const v of [-1, 0, 1, 2, 3]) svg.append(s('line', { class: 'nnac__grid', x1: X0, x2: X1, y1: py(TOP, v), y2: py(TOP, v) }), text(X0 - 6, py(TOP, v) + 4, minus(String(v)), 'end'));
    for (const v of [0, 0.5, 1]) svg.append(s('line', { class: 'nnac__grid', x1: X0, x2: X1, y1: py(BOT, v), y2: py(BOT, v) }), text(X0 - 6, py(BOT, v) + 4, String(v), 'end'));
    for (const v of [-8, -4, 0, 4, 8]) svg.append(text(px(v), BOT.y1 + 17, minus(String(v))));
    svg.append(text(X0, TOP.y0 - 4, T.upper, 'start'), text(X0, BOT.y0 - 8, T.lower, 'start'), text(X1, BOT.y1 + 34, 'z', 'end'));
    svg.append(
      s('path', { class: 'nnac__curve', d: path(c.z, c.f, TOP), 'clip-path': `url(#${clip})`, 'aria-hidden': 'true' }),
      s('path', { class: 'nnac__slope', d: path(c.z, c.df, BOT), 'clip-path': `url(#${clip})`, 'aria-hidden': 'true' }),
      s('line', { class: 'nnac__marker', x1: px(z), x2: px(z), y1: TOP.y0, y2: BOT.y1, 'aria-hidden': 'true' }),
      s('circle', { class: 'nnac__dot', cx: px(z), cy: py(TOP, value(id, z), true), r: 5, 'aria-hidden': 'true' }),
      s('circle', { class: 'nnac__dot nnac__dot--slope', cx: px(z), cy: py(BOT, slope(id, z), true), r: 5, 'aria-hidden': 'true' }));

    const f = value(id, z);
    const d = slope(id, z);
    const power = chain(id, z, layers);
    const names = [T.cellF, T.cellSlope, T.cellRegion, T.cellChain(layers)];
    const vals = [fixed(f), small(d), T.region[kind(id, z)], small(power)];
    cells.forEach((cell, i) => { cell.span.textContent = names[i]; cell.value.textContent = vals[i]; });
    status.textContent = T.status({ name: T.names[id], z: fixed(z, 1), f: fixed(f), d: small(d), flat: describe(regs), layers, power: small(power) });
  }

  render();
}
