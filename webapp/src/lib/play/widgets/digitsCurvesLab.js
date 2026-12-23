import { h, s, prefersReducedMotion } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { DIGITS_CURVES as D } from '../ml/digitsCurvesData.js';
import { atEpoch, diagnose, finalAccuracyGrid, getRun, linePath, parameterCount, summarize } from '../ml/digitsCurves.js';

export const SHEET = 'ml';
const T = PLAY_ML.digitsCurves;

// the chart box: a 520 x 204 picture with room on the left for the tick labels and below for the epochs
const W = 520;
const H = 204;
const LEFT = 42;
const RIGHT = 10;
const TOP = 10;
const BOTTOM = 40;
const PLOT_W = W - LEFT - RIGHT;
const PLOT_H = H - TOP - BOTTOM;
const LOSS_TOP = 3; // a loss above this is drawn on the top edge: the scale is the same for every run so that runs can be compared by eye
const STEP_MS = 110;

const pct = (x) => `${(x * 100).toFixed(1)}%`;
const fixed = (x) => (Math.abs(x) >= 100 ? x.toExponential(1) : x.toFixed(3));
let counter = 0;

/** Replays 20 trainings of a 64-H-10 network on the scikit-learn digits: pick a learning rate and a hidden size, then watch the loss and the accuracy epoch by epoch. */
export function mount(body) {
  const id = `nncd-${++counter}`;
  let lr = 0.1;
  let hidden = 32;
  let epoch = D.epochs;
  /** @type {any} */
  let timer = 0;

  const lrButtons = D.learningRates.map((value) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => choose(value, hidden) }, String(value)));
  const hiddenButtons = D.hiddenSizes.map((value) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => choose(lr, value) }, String(value)));
  const playButton = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => toggle() }, T.play);
  const slider = h('input', { type: 'range', min: 0, max: D.epochs, step: 1, value: D.epochs, id: `${id}-epoch`, onInput: () => { stop(); go(Number(slider.value)); } });
  const status = h('p', { class: 'lec-step__caption nncd__status', role: 'status', 'aria-atomic': 'true' });
  const lossSvg = s('svg', { class: 'mlfit__svg nncd__svg', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': T.lossChart });
  const accSvg = s('svg', { class: 'mlfit__svg nncd__svg', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': T.accChart });
  const gridBox = h('div', { class: 'nncd__overview', role: 'group', 'aria-label': T.overviewLabel });

  const cell = (name) => { const value = h('b'); return { value, node: h('div', { class: 'mlfit__cell' }, h('span', {}, name), value) }; };
  const cells = { epoch: cell(T.epoch), trainLoss: cell(T.trainLoss), testLoss: cell(T.testLoss), trainAcc: cell(T.trainAcc), testAcc: cell(T.testAcc), params: cell(T.params) };
  const readout = h('div', { class: 'mlfit__grid4 nncd__grid' }, ...Object.values(cells).map((c) => c.node));

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.lrLabel), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.lrLabel }, ...lrButtons)),
      h('div', { class: 'lec-field' }, h('span', {}, T.hiddenLabel), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.hiddenLabel }, ...hiddenButtons))),
    h('div', { class: 'lec-controls nncd__nav' }, playButton, h('label', { class: 'nncd__slider', for: `${id}-epoch` }, h('span', {}, T.slider), slider)),
    status,
    h('p', { class: 'nncd__legend' },
      h('span', { class: 'nncd__key nncd__key--train' }, T.legendTrain),
      h('span', { class: 'nncd__key nncd__key--test' }, T.legendTest)),
    h('div', { class: 'nncd__stage' }, lossSvg, accSvg),
    readout,
    h('p', { class: 'nncd__overview-title' }, T.overviewTitle),
    gridBox,
    h('p', { class: 'nncd__note' }, T.note(D)));

  function drawChart(svg, series, upTo, top, ticks, format, label) {
    const grid = ticks.map((tick) => {
      const y = TOP + PLOT_H - (tick / top) * PLOT_H;
      return s('g', {}, s('line', { class: 'nncd__tick', x1: LEFT, x2: W - RIGHT, y1: y, y2: y }), s('text', { class: 'nncd__label', x: LEFT - 6, y: y + 4, 'text-anchor': 'end' }, format(tick)));
    });
    const xs = [0, 10, 20, 30, 40].filter((e) => e <= D.epochs).map((e) => s('text', { class: 'nncd__label', x: LEFT + (e / D.epochs) * PLOT_W, y: H - 22, 'text-anchor': 'middle' }, String(e)));
    const at = (values, to) => linePath(values, to, PLOT_W, PLOT_H, top);
    const cursorX = LEFT + (upTo / D.epochs) * PLOT_W;
    svg.replaceChildren(
      s('title', {}, label),
      ...grid,
      ...xs,
      s('text', { class: 'nncd__label nncd__axis', x: LEFT + PLOT_W / 2, y: H - 4, 'text-anchor': 'middle' }, T.epochsAxis),
      s('g', { transform: `translate(${LEFT} ${TOP})` },
        s('path', { class: 'nncd__line nncd__line--train nncd__line--ghost', d: at(series.train, D.epochs) }),
        s('path', { class: 'nncd__line nncd__line--test nncd__line--ghost', d: at(series.test, D.epochs) }),
        s('path', { class: 'nncd__line nncd__line--train', d: at(series.train, upTo) }),
        s('path', { class: 'nncd__line nncd__line--test', d: at(series.test, upTo) })),
      s('line', { class: 'nncd__cursor', x1: cursorX, x2: cursorX, y1: TOP, y2: TOP + PLOT_H }));
  }

  function render() {
    const run = getRun(D, lr, hidden);
    const now = atEpoch(run, epoch);
    const sum = summarize(run);
    lrButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(D.learningRates[i] === lr)));
    hiddenButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(D.hiddenSizes[i] === hidden)));
    slider.value = String(now.epoch);
    slider.setAttribute('aria-valuetext', T.epochOf(now.epoch, D.epochs));
    drawChart(lossSvg, { train: run.trainLoss, test: run.testLoss }, now.epoch, LOSS_TOP, [0, 1, 2, 3], (v) => String(v), T.lossChart);
    drawChart(accSvg, { train: run.trainAcc, test: run.testAcc }, now.epoch, 1, [0, 0.25, 0.5, 0.75, 1], (v) => `${v * 100}%`, T.accChart);
    cells.epoch.value.textContent = T.epochOf(now.epoch, D.epochs);
    cells.trainLoss.value.textContent = fixed(now.trainLoss);
    cells.testLoss.value.textContent = fixed(now.testLoss);
    cells.trainAcc.value.textContent = pct(now.trainAcc);
    cells.testAcc.value.textContent = pct(now.testAcc);
    cells.params.value.textContent = String(parameterCount(hidden));
    // the verdict describes the whole run, so it appears once the replay has reached the end
    status.textContent = now.epoch === D.epochs ? /** @type {any} */ (T.verdict[diagnose(run)])(sum, hidden, lr) : T.running(now.epoch);
    for (const b of gridBox.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.lr === String(lr) && b.dataset.hidden === String(hidden)));
    playButton.textContent = timer ? T.pause : (now.epoch === D.epochs ? T.replay : T.play);
  }

  function buildOverview() {
    const grid = finalAccuracyGrid(D);
    const head = h('div', { class: 'nncd__orow nncd__orow--head' }, h('span', {}, T.overviewCorner), ...D.learningRates.map((v) => h('span', {}, String(v))));
    const rows = grid.map((row) => h('div', { class: 'nncd__orow' },
      h('span', { class: 'nncd__orow-name' }, `${row[0].hidden}`),
      ...row.map((c) => h('button', {
        type: 'button',
        class: 'nncd__ocell',
        'data-lr': String(c.lr),
        'data-hidden': String(c.hidden),
        style: `--level: ${Math.round(c.acc * 100)}%`,
        'aria-label': T.overviewCell(c.lr, c.hidden, pct(c.acc)),
        onClick: () => choose(c.lr, c.hidden)
      }, pct(c.acc)))));
    gridBox.replaceChildren(head, ...rows);
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = 0;
  }

  function go(to) {
    epoch = Math.max(0, Math.min(D.epochs, to));
    render();
  }

  function choose(newLr, newHidden) {
    stop();
    lr = newLr;
    hidden = newHidden;
    epoch = D.epochs;
    render();
  }

  function toggle() {
    if (timer) { stop(); render(); return; }
    if (prefersReducedMotion()) { go(D.epochs); return; } // no animation for a reader who asked for less motion: jump to the end
    if (epoch >= D.epochs) epoch = 0;
    timer = setInterval(() => {
      if (!body.isConnected || epoch >= D.epochs) { stop(); render(); return; }
      go(epoch + 1);
      if (epoch >= D.epochs) stop();
      render();
    }, STEP_MS);
    render();
  }

  buildOverview();
  render();
}
