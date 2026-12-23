import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { ACTIVATIONS, INPUTS, PRESETS, analyse, meshImage, randomWeights, sideOf } from '../ml/nnHiddenFold.js';

export const SHEET = 'ml';
const T = PLAY_ML.nnfold;

const SIZE = 300;
const PAD = 26;
const IN_BOX = [-0.35, 1.35];
const TINT_CELLS = 18;
let uid = 0;

const f = (n, d = 2) => { const t = n.toFixed(d); return (/^-0(\.0+)?$/.test(t) ? t.slice(1) : t).replace('-', '−'); };

/** Clip the line nx*x + ny*y = c to the square [x0,x1] x [y0,y1]: two end points, or null when it misses the square. */
function clipLine({ nx, ny, c }, [x0, x1, y0, y1]) {
  const ends = [];
  const add = (x, y) => { if (x >= x0 - 1e-9 && x <= x1 + 1e-9 && y >= y0 - 1e-9 && y <= y1 + 1e-9) ends.push([x, y]); };
  if (Math.abs(ny) > 1e-12) { add(x0, (c - nx * x0) / ny); add(x1, (c - nx * x1) / ny); }
  if (Math.abs(nx) > 1e-12) { add((c - ny * y0) / nx, y0); add((c - ny * y1) / nx, y1); }
  if (ends.length < 2) return null;
  let a = ends[0];
  let b = ends[1];
  let far = 0;
  for (let i = 0; i < ends.length; i += 1) for (let j = i + 1; j < ends.length; j += 1) {
    const d = Math.hypot(ends[i][0] - ends[j][0], ends[i][1] - ends[j][1]);
    if (d > far) { far = d; a = ends[i]; b = ends[j]; }
  }
  return far > 1e-9 ? [a, b] : null;
}

/** Two hidden units fold the corners of the XOR square; the lab shows whether one straight line can then finish the job. */
export function mount(body) {
  const clip = `nnfold-clip-${uid++}`;
  const state = { act: 'step', p: [...PRESETS.orNand.p], seed: 0 };

  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const presetButtons = [
    ...Object.keys(PRESETS).map((key) => button(T.presets[key], () => { state.act = PRESETS[key].act; state.p = [...PRESETS[key].p]; render(); })),
    button(T.presets.random, () => { state.seed += 1; state.p = randomWeights(state.seed); render(); })
  ];
  const actButtons = Object.keys(ACTIVATIONS).map((key) => ({ key, node: button(T.acts[key], () => { state.act = key; render(); }) }));

  const sliders = state.p.map((_, i) => {
    const unit = i < 3 ? 1 : 2;
    const k = i % 3;
    const name = k === 2 ? T.bias(unit) : T.weight(unit, k + 1);
    const value = h('b');
    const input = h('input', { type: 'range', min: -3, max: 3, step: 0.1, value: state.p[i], 'aria-label': name, onInput: () => { state.p[i] = +input.value; render(); } });
    return { value, input, name, node: h('label', {}, h('span', {}, name, ' = ', value), input) };
  });

  const inSvg = s('svg', { viewBox: `0 0 ${SIZE} ${SIZE}`, class: 'mlfit__svg nnfold__svg', role: 'img', 'aria-label': T.inputPanel });
  const hidSvg = s('svg', { viewBox: `0 0 ${SIZE} ${SIZE}`, class: 'mlfit__svg nnfold__svg', role: 'img', 'aria-label': T.hiddenPanel });
  const cells = T.cells.map((name) => ({ span: h('span', {}, name), value: h('b') }));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const coords = h('p', { class: 'nnfold__coords' });

  body.replaceChildren(
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.presetsName), h('div', { class: 'nnfold__row', role: 'group', 'aria-label': T.presetsName }, ...presetButtons))),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.actName), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.actName }, ...actButtons.map((b) => b.node)))),
    h('div', { class: 'nnfold__sliders' }, ...sliders.map((x) => x.node)),
    h('div', { class: 'nnfold__panels' },
      h('figure', { class: 'nnfold__panel' }, h('figcaption', {}, T.inputPanel), h('div', { class: 'mlfit__stage' }, inSvg)),
      h('figure', { class: 'nnfold__panel' }, h('figcaption', {}, T.hiddenPanel), h('div', { class: 'mlfit__stage' }, hidSvg))),
    h('div', { class: 'mlfit__grid4 nnfold__grid' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value))),
    status,
    coords);

  const marker = (cls, label, cx, cy) => (label ? s('circle', { class: cls, cx, cy, r: 7 }) : s('rect', { class: cls, x: cx - 6.5, y: cy - 6.5, width: 13, height: 13 }));

  function render() {
    state.p.forEach((v, i) => {
      sliders[i].value.textContent = f(v, 1);
      sliders[i].input.value = String(v);
      sliders[i].input.setAttribute('aria-valuetext', `${sliders[i].name} ${f(v, 1)}`);
    });
    actButtons.forEach((b) => b.node.setAttribute('aria-pressed', String(b.key === state.act)));
    const a = analyse(state.p, state.act);
    const { line } = a.fold;

    // Input panel: the grid, a tint where the best hidden-plane line says class 1, and the four corners.
    const ix = (v) => PAD + ((v - IN_BOX[0]) / (IN_BOX[1] - IN_BOX[0])) * (SIZE - 2 * PAD);
    const iy = (v) => SIZE - PAD - ((v - IN_BOX[0]) / (IN_BOX[1] - IN_BOX[0])) * (SIZE - 2 * PAD);
    const cellW = (SIZE - 2 * PAD) / TINT_CELLS;
    const tint = [];
    for (let r = 0; r < TINT_CELLS; r += 1) {
      for (let c = 0; c < TINT_CELLS; c += 1) {
        const x = IN_BOX[0] + ((c + 0.5) / TINT_CELLS) * (IN_BOX[1] - IN_BOX[0]);
        const y = IN_BOX[0] + ((r + 0.5) / TINT_CELLS) * (IN_BOX[1] - IN_BOX[0]);
        if (sideOf(state.p, state.act, line, x, y)) tint.push(s('rect', { class: 'nnfold__tint', x: PAD + c * cellW, y: SIZE - PAD - (r + 1) * cellW, width: cellW + 0.5, height: cellW + 0.5 }));
      }
    }
    inSvg.replaceChildren(
      s('g', { 'aria-hidden': 'true' }, ...tint),
      s('g', { class: 'mlfit__grid', 'aria-hidden': 'true' },
        ...[0, 1].flatMap((t) => [
          s('line', { x1: ix(t), x2: ix(t), y1: iy(IN_BOX[0]), y2: iy(IN_BOX[1]) }),
          s('line', { x1: ix(IN_BOX[0]), x2: ix(IN_BOX[1]), y1: iy(t), y2: iy(t) }),
          s('text', { x: ix(t), y: SIZE - 8, 'text-anchor': 'middle' }, String(t)),
          s('text', { x: PAD - 8, y: iy(t) + 4, 'text-anchor': 'end' }, String(t))
        ])),
      s('g', { 'aria-hidden': 'true' }, ...INPUTS.map((p) => marker(`nnfold__pt nnfold__pt--${p.label ? 'pos' : 'neg'}`, p.label, ix(p.x), iy(p.y)))));
    inSvg.setAttribute('aria-label', T.inputLabel(a.raw.correct));

    // Hidden panel: the image of the grid, the four points, the best line.
    const xs = a.points.map((p) => p.x);
    const ys = a.points.map((p) => p.y);
    const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 1) * 1.5;
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
    const cy = (Math.max(...ys) + Math.min(...ys)) / 2;
    /** @type {[number, number, number, number]} */
    const box = [cx - span / 2, cx + span / 2, cy - span / 2, cy + span / 2];
    const hx = (v) => PAD + ((v - box[0]) / span) * (SIZE - 2 * PAD);
    const hy = (v) => SIZE - PAD - ((v - box[2]) / span) * (SIZE - 2 * PAD);
    const mesh = meshImage(state.p, state.act);
    const poly = (pts) => pts.map((q, k) => `${k ? 'L' : 'M'}${hx(q[0]).toFixed(1)} ${hy(q[1]).toFixed(1)}`).join('');
    const ends = clipLine(line, box);
    const wrongIdx = new Set(a.points.map((p, i) => (((line.nx * p.x + line.ny * p.y > line.c) ? 1 : 0) !== p.label ? i : -1)).filter((i) => i >= 0));
    const labels = new Map();
    a.points.forEach((p) => { const key = `${p.x.toFixed(6)},${p.y.toFixed(6)}`; labels.set(key, { x: p.x, y: p.y, names: [...(labels.get(key)?.names || []), p.name] }); });
    hidSvg.replaceChildren(
      s('defs', {}, s('clipPath', { id: clip }, s('rect', { x: PAD, y: PAD, width: SIZE - 2 * PAD, height: SIZE - 2 * PAD }))),
      s('rect', { class: 'nnfold__frame', x: PAD, y: PAD, width: SIZE - 2 * PAD, height: SIZE - 2 * PAD }),
      s('g', { 'clip-path': `url(#${clip})`, 'aria-hidden': 'true' },
        ...[...mesh.vertical, ...mesh.horizontal].map((pts) => s('path', { class: 'nnfold__mesh', d: poly(pts) })),
        ...(ends ? [s('line', { class: `nnfold__line${a.fold.separable ? '' : ' nnfold__line--short'}`, x1: hx(ends[0][0]), y1: hy(ends[0][1]), x2: hx(ends[1][0]), y2: hy(ends[1][1]) })] : [])),
      s('g', { class: 'mlfit__grid', 'aria-hidden': 'true' },
        s('text', { x: PAD, y: SIZE - 8, 'text-anchor': 'start' }, f(box[0], 1)),
        s('text', { x: SIZE - PAD, y: SIZE - 8, 'text-anchor': 'end' }, f(box[1], 1)),
        s('text', { x: PAD - 4, y: SIZE - PAD, 'text-anchor': 'end' }, f(box[2], 1)),
        s('text', { x: PAD - 4, y: PAD + 10, 'text-anchor': 'end' }, f(box[3], 1))),
      s('g', { 'aria-hidden': 'true' },
        ...a.points.map((p, i) => marker(`nnfold__pt nnfold__pt--${p.label ? 'pos' : 'neg'}${wrongIdx.has(i) ? ' nnfold__pt--wrong' : ''}`, p.label, hx(p.x), hy(p.y))),
        ...[...labels.values()].map((l) => s('text', { class: 'nnfold__name', x: hx(l.x) + 11, y: hy(l.y) - 9 }, l.names.join(' ')))));
    hidSvg.setAttribute('aria-label', T.hiddenLabel(a.fold.correct, a.distinct));

    cells[0].value.textContent = T.of(a.raw.correct, 4);
    cells[1].value.textContent = T.of(a.fold.correct, 4);
    cells[2].value.textContent = T.of(a.distinct, 4);
    status.textContent = a.fold.separable ? T.separable : T.notSeparable(a.fold.correct);
    coords.textContent = T.coords(a.points.map((p) => `${p.name} → (${f(p.x)}, ${f(p.y)})`).join(', '));
  }

  render();
}
