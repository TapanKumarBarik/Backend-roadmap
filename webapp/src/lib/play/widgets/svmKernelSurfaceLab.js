import { h } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { CS, GAMMAS, POINTS, TEST_SIZE, decision, model, terms } from '../ml/m3KernelSurface.js';

export const SHEET = 'ml';
const T = PLAY_ML.m3kernel;

const W = 520;
const H = 400;
const XMIN = -2.4;
const XMAX = 5.0;
const YMIN = -1.5;
const YMAX = 5.0;
const COLS = 52; // the shaded grid is 52 by 40 cells
const ROWS = 40;
const sx = (x) => ((x - XMIN) / (XMAX - XMIN)) * W;
const sy = (y) => H - ((y - YMIN) / (YMAX - YMIN)) * H;

/** Pick a kernel, gamma and C; the shaded surface is the real decision function, a sum of kernel terms over the stored support vectors. Click or press the arrow keys to probe a point. */
export function mount(body) {
  let kind = 'rbf';
  let gi = 1;
  let ci = 1;
  let probe = [1.0, 1.5];

  const canvas = h('canvas', { class: 'm3ks__canvas', width: W, height: H, tabindex: '0', role: 'img', 'aria-label': T.label });
  const kindButtons = ['rbf', 'linear'].map((k) => ({ k, btn: h('button', { class: 'ui-btn ui-btn--sm', type: 'button', 'aria-pressed': 'false', onClick: () => { kind = k; render(); } }, T.kinds[k]) }));
  const gammaInput = h('input', { type: 'range', min: '0', max: String(GAMMAS.length - 1), step: '1', value: String(gi), 'aria-label': T.gamma, onInput: (e) => { gi = Number(e.target.value); render(); } });
  const cInput = h('input', { type: 'range', min: '0', max: String(CS.length - 1), step: '1', value: String(ci), 'aria-label': T.c, onInput: (e) => { ci = Number(e.target.value); render(); } });
  const gammaOut = h('b', { class: 'mlcl__score' });
  const cOut = h('b', { class: 'mlcl__score' });
  const trainCell = h('b', { class: 'mlcl__score' });
  const testCell = h('b', { class: 'mlcl__score' });
  const svCell = h('b', { class: 'mlcl__score' });
  const gammaRow = h('label', { class: 'm3ks__row' }, h('span', {}, T.gamma), gammaInput, gammaOut);
  const cRow = h('label', { class: 'm3ks__row' }, h('span', {}, T.c), cInput, cOut);
  const probeBox = h('div', { class: 'm3ks__probe', role: 'status', 'aria-atomic': 'true' });
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect();
    probe = [XMIN + ((e.clientX - r.left) / r.width) * (XMAX - XMIN), YMAX - ((e.clientY - r.top) / r.height) * (YMAX - YMIN)];
    render();
  });
  canvas.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, 0.15], ArrowDown: [0, -0.15] }[e.key];
    if (!step) return;
    e.preventDefault();
    probe = [Math.min(XMAX, Math.max(XMIN, probe[0] + step[0])), Math.min(YMAX, Math.max(YMIN, probe[1] + step[1]))];
    render();
  });

  body.replaceChildren(
    h('p', { class: 'mlgd__hint' }, T.intro),
    h('div', { class: 'mlcl__switches' }, ...kindButtons.map((t) => t.btn)),
    gammaRow,
    cRow,
    h('div', { class: 'mloc__cells' },
      h('div', { class: 'mlfit__cell mlcl__total' }, h('span', {}, T.train), trainCell),
      h('div', { class: 'mlfit__cell mlcl__total' }, h('span', {}, T.test), testCell),
      h('div', { class: 'mlfit__cell mlcl__total' }, h('span', {}, T.sv), svCell)),
    canvas,
    h('p', { class: 'mlgd__hint' }, T.legend),
    probeBox,
    status);

  function css(name, fallback) {
    return getComputedStyle(canvas).getPropertyValue(name).trim() || fallback;
  }

  function draw(m) {
    const ctx = canvas.getContext('2d');
    const danger = css('--danger', '#a3301c');
    const info = '#3b82c4'; // a blue that reads on the light and the dark page
    const fg = css('--fg', '#16181c');
    ctx.clearRect(0, 0, W, H);
    const cw = W / COLS;
    const ch = H / ROWS;
    for (let i = 0; i < COLS; i++) {
      for (let j = 0; j < ROWS; j++) {
        const f = decision(m, XMIN + ((i + 0.5) / COLS) * (XMAX - XMIN), YMAX - ((j + 0.5) / ROWS) * (YMAX - YMIN));
        const a = Math.min(0.55, 0.12 + Math.abs(f) * 0.22);
        ctx.fillStyle = f > 0 ? danger : info;
        ctx.globalAlpha = a;
        ctx.fillRect(i * cw, j * ch, cw, ch);
      }
    }
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1;
    ctx.strokeStyle = fg;
    if (m.kind === 'rbf') for (const [a, b] of m.sv) { ctx.beginPath(); ctx.arc(sx(a), sy(b), 7, 0, 7); ctx.stroke(); }
    for (const [a, b, y] of POINTS) {
      ctx.fillStyle = y === 1 ? danger : info;
      ctx.beginPath();
      ctx.arc(sx(a), sy(b), 3.4, 0, 7);
      ctx.fill();
    }
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = fg;
    ctx.beginPath();
    ctx.moveTo(sx(probe[0]) - 9, sy(probe[1]));
    ctx.lineTo(sx(probe[0]) + 9, sy(probe[1]));
    ctx.moveTo(sx(probe[0]), sy(probe[1]) - 9);
    ctx.lineTo(sx(probe[0]), sy(probe[1]) + 9);
    ctx.stroke();
  }

  function render() {
    const m = model(kind, gi, ci);
    for (const t of kindButtons) t.btn.setAttribute('aria-pressed', String(t.k === kind));
    gammaRow.hidden = kind === 'linear';
    gammaOut.textContent = String(GAMMAS[gi]);
    cOut.textContent = String(CS[ci]);
    trainCell.textContent = m.train.toFixed(3);
    testCell.textContent = m.test.toFixed(3);
    svCell.textContent = m.kind === 'rbf' ? `${m.sv.length} of ${POINTS.length}` : T.noSv;
    draw(m);
    const f = decision(m, probe[0], probe[1]);
    const lines = [h('b', {}, T.probe(probe[0], probe[1], f, f > 0))];
    if (m.kind === 'rbf') {
      const t = terms(m, probe[0], probe[1]);
      lines.push(h('span', {}, T.bias(m.b)));
      for (const x of t.slice(0, 3)) lines.push(h('span', {}, T.term(x.at, x.coef, x.similarity, x.value)));
      lines.push(h('span', {}, T.rest(m.sv.length, f)));
    } else {
      lines.push(h('span', {}, T.linearTerms(m.w, m.b)));
    }
    probeBox.replaceChildren(...lines);
    status.textContent = T.status(m.kind === 'rbf' ? `gamma ${GAMMAS[gi]}, C ${CS[ci]}` : `C ${CS[ci]}`, m.train, m.test, TEST_SIZE);
  }

  render();
}
