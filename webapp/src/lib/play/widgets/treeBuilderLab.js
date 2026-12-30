import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { CUSTOMERS, bestCut, candidateCuts, classCounts, cut, evaluateCut, gini, irisDataset, leaves, majority, newTree, treeScore, undo } from '../ml/treeBuilder.js';

export const SHEET = 'ml';
const T = PLAY_ML.tree;

const W = 520;
const H = 300;
const PAD = { l: 44, r: 14, t: 14, b: 36 };
const DATA = {
  customers: { data: CUSTOMERS, xr: [0, 27], yr: [0, 1], ticks: [0, 5, 10, 15, 20, 25] },
  iris: { data: irisDataset(), xr: [0.8, 7.2], yr: [-0.05, 2.7], ticks: [1, 2, 3, 4, 5, 6, 7], yticks: [0, 1, 2] }
};
const f2 = (n) => String(Math.round(n * 100) / 100).replace('-', '−');
const f4 = (n) => n.toFixed(4);

/** Grow a decision tree one cut at a time: pick a node, slide the cut, read the two groups, their Gini and the drop, then commit it. */
export function mount(body) {
  let key = 'customers';
  let tree;
  let active = 0;
  let feature = 0;
  let index = 0;

  const ds = () => DATA[key];
  const info = () => ds().data;
  const sx = (v) => PAD.l + ((v - ds().xr[0]) / (ds().xr[1] - ds().xr[0])) * (W - PAD.l - PAD.r);
  const sy = (v) => H - PAD.b - ((v - ds().yr[0]) / (ds().yr[1] - ds().yr[0])) * (H - PAD.t - PAD.b);

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg', role: 'group', 'aria-label': T.label });
  const grid = s('g', { class: 'mlfit__grid', 'aria-hidden': 'true' });
  const boxG = s('g', { class: 'mltb__boxes', 'aria-hidden': 'true' });
  const cutsG = s('g', { class: 'mltb__cuts', 'aria-hidden': 'true' });
  const trialG = s('g', { class: 'mltb__trial', 'aria-hidden': 'true' });
  const dotsG = s('g', { class: 'mltb__dots', 'aria-hidden': 'true' });
  svg.append(grid, boxG, cutsG, trialG, dotsG);

  const cell = (name) => { const value = h('b'); return { value, node: h('div', { class: 'mlfit__cell' }, h('span', {}, name), value) }; };
  const cells = T.cells.map(cell);
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const leafBar = h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.node });
  const featureBar = h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.feature });
  const featureField = h('div', { class: 'lec-field' }, h('span', {}, T.feature), featureBar);
  const sliderValue = h('b');
  const slider = h('input', { type: 'range', min: 0, max: 0, step: 1, value: 0, 'aria-label': T.cut, onInput: () => { index = +slider.value; render(); } });
  const treeList = h('ul', { class: 'mltb__tree' });

  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const dataButtons = Object.keys(DATA).map((k) => button(T.datasets[k], () => { key = k; reset(); }));
  const cutButton = button(T.cutHere, () => {
    const cuts = candidateCuts(tree.nodes[active].rows, feature);
    if (!cuts.length) return;
    cut(tree, active, feature, cuts[index]);
    // go on with the first group that is still mixed, so the reader keeps cutting where it matters
    active = leaves(tree).find((id) => gini(classCounts(tree.nodes[id].rows, info().classes.length)) > 0) ?? leaves(tree)[0];
    feature = 0;
    pickDefault();
    render();
  });
  const bestButton = button(T.best, () => {
    const b = bestCut(tree.nodes[active].rows, info().features.length, info().classes.length);
    if (!b) return;
    feature = b.feature;
    index = Math.max(0, candidateCuts(tree.nodes[active].rows, feature).indexOf(b.threshold));
    render();
  });
  const undoButton = button(T.undo, () => { undo(tree); active = leaves(tree)[0]; pickDefault(); render(); });
  const resetButton = button(T.reset, () => reset());

  body.replaceChildren(
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.data), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.data }, ...dataButtons)), undoButton, resetButton),
    h('div', { class: 'mlfit__stage' }, svg),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.node), leafBar), featureField),
    h('div', { class: 'hs-fields' }, h('label', {}, h('span', {}, T.cut, ' ', sliderValue), slider)),
    h('div', { class: 'lec-controls' }, cutButton, bestButton),
    h('div', { class: 'mlfit__grid4 mltb__grid' }, ...cells.map((c) => c.node)),
    status,
    h('p', { class: 'mlfit__heading' }, T.treeHeading),
    treeList);

  function reset() {
    tree = newTree(info().rows, info().classes.length);
    active = 0;
    feature = 0;
    pickDefault();
    render();
  }

  /** After the active node or feature changes, put the cut in the middle of the candidates, so the reader has to choose. */
  function pickDefault() {
    const cuts = candidateCuts(tree.nodes[active].rows, feature);
    index = cuts.length ? Math.floor(cuts.length / 2) : 0;
  }

  /** The rectangle of every node: the whole picture, narrowed by the cuts above it. */
  function boxes() {
    const out = [{ x: [...ds().xr], y: [...ds().yr] }];
    for (const node of tree.nodes) {
      if (!node.kids) continue;
      const b = out[node.id];
      const axis = node.cut.feature === 0 ? 'x' : 'y';
      const left = { x: [...b.x], y: [...b.y] };
      const right = { x: [...b.x], y: [...b.y] };
      left[axis][1] = node.cut.threshold;
      right[axis][0] = node.cut.threshold;
      out[node.kids[0]] = left;
      out[node.kids[1]] = right;
    }
    return out;
  }

  const coord = (row) => ({ x: row.x[0], y: info().features.length > 1 ? row.x[1] : 0.5 });
  const marker = (k, cx, cy, cls) => {
    if (k === 1) return s('rect', { class: cls, x: cx - 5.5, y: cy - 5.5, width: 11, height: 11 });
    if (k === 2) return s('path', { class: cls, d: `M${cx} ${cy - 7} L${cx + 6.5} ${cy + 5} L${cx - 6.5} ${cy + 5} Z` });
    return s('circle', { class: cls, cx, cy, r: 5.5 });
  };

  function drawFrame() {
    grid.replaceChildren();
    for (const x of ds().ticks) grid.append(s('line', { x1: sx(x), x2: sx(x), y1: sy(ds().yr[0]), y2: sy(ds().yr[1]) }), s('text', { x: sx(x), y: H - 14, 'text-anchor': 'middle' }, x));
    for (const y of ds().yticks || []) grid.append(s('line', { x1: sx(ds().xr[0]), x2: sx(ds().xr[1]), y1: sy(y), y2: sy(y) }), s('text', { x: PAD.l - 8, y: sy(y) + 4, 'text-anchor': 'end' }, y));
    grid.append(s('text', { class: 'mltb__axis', x: (PAD.l + W - PAD.r) / 2, y: H - 1, 'text-anchor': 'middle' }, info().features[0]));
    if (info().features.length > 1) grid.append(s('text', { class: 'mltb__axis', transform: `translate(12 ${(PAD.t + H - PAD.b) / 2}) rotate(-90)`, 'text-anchor': 'middle' }, info().features[1]));
  }

  function render() {
    const node = tree.nodes[active];
    const nF = info().features.length;
    const classes = info().classes;
    const cuts = candidateCuts(node.rows, feature);
    index = Math.min(index, Math.max(0, cuts.length - 1));
    const box = boxes();

    dataButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(Object.keys(DATA)[i] === key)));
    drawFrame();
    leafBar.replaceChildren(...leaves(tree).map((id) => {
      const counts = classCounts(tree.nodes[id].rows, classes.length);
      const b = button(T.leafLabel(tree.nodes[id].rows.length, counts.map((c, i) => `${c} ${classes[i]}`).join(', ')), () => { active = id; feature = 0; pickDefault(); render(); });
      b.setAttribute('aria-pressed', String(id === active));
      return b;
    }));
    featureBar.replaceChildren(...info().features.map((name, i) => {
      const b = button(name, () => { feature = i; pickDefault(); render(); });
      b.setAttribute('aria-pressed', String(i === feature));
      return b;
    }));
    featureField.hidden = nF < 2;

    // the picture: the active node's rectangle, the committed cuts, the cut being tried, and every row
    const ab = box[active];
    boxG.replaceChildren(s('rect', { class: 'mltb__active', x: sx(ab.x[0]), y: sy(ab.y[1]), width: sx(ab.x[1]) - sx(ab.x[0]), height: sy(ab.y[0]) - sy(ab.y[1]) }));
    cutsG.replaceChildren(...tree.nodes.filter((n) => n.kids).map((n) => {
      const b = box[n.id];
      return n.cut.feature === 0
        ? s('line', { x1: sx(n.cut.threshold), x2: sx(n.cut.threshold), y1: sy(b.y[0]), y2: sy(b.y[1]) })
        : s('line', { x1: sx(b.x[0]), x2: sx(b.x[1]), y1: sy(n.cut.threshold), y2: sy(n.cut.threshold) });
    }));
    const inActive = new Set(node.rows);
    dotsG.replaceChildren(...info().rows.map((r) => {
      const { x, y } = coord(r);
      return marker(r.y, sx(x), sy(y), `mltb__pt mltb__pt--${r.y}${inActive.has(r) ? '' : ' mltb__pt--dim'}`);
    }));

    slider.max = String(Math.max(0, cuts.length - 1));
    slider.value = String(index);
    slider.disabled = cuts.length === 0;
    cutButton.disabled = cuts.length === 0;
    bestButton.disabled = !bestCut(node.rows, nF, classes.length);
    undoButton.disabled = tree.nodes.length === 1;

    if (cuts.length === 0) {
      trialG.replaceChildren();
      sliderValue.textContent = '';
      cells.forEach((c) => { c.value.textContent = '–'; });
      status.textContent = T.noCut(info().features[feature]);
    } else {
      const t = cuts[index];
      const e = evaluateCut(node.rows, feature, t, classes.length);
      sliderValue.textContent = `${info().features[feature]} ≤ ${f2(t)}`;
      trialG.replaceChildren(feature === 0
        ? s('line', { x1: sx(t), x2: sx(t), y1: sy(ab.y[0]), y2: sy(ab.y[1]) })
        : s('line', { x1: sx(ab.x[0]), x2: sx(ab.x[1]), y1: sy(t), y2: sy(t) }));
      const describe = (counts) => counts.map((c, i) => `${c} ${classes[i]}`).join(', ');
      cells[0].value.textContent = f4(e.giniParent);
      cells[1].value.textContent = `${e.left.length} ${e.left.length === 1 ? 'row' : 'rows'}, ${f4(e.giniLeft)}`;
      cells[2].value.textContent = `${e.right.length} ${e.right.length === 1 ? 'row' : 'rows'}, ${f4(e.giniRight)}`;
      cells[3].value.textContent = f4(e.weighted);
      cells[4].value.textContent = f4(e.drop);
      status.textContent = T.trial(f2(t), describe(e.leftCounts), describe(e.rightCounts), f4(e.weighted), f4(e.drop));
    }

    const score = treeScore(tree);
    treeList.replaceChildren(...describeTree(score));
  }

  /** The tree as a nested list: each cut, and for each leaf its rows, its Gini and the answer it gives. */
  function describeTree(score) {
    const classes = info().classes;
    const line = (id) => {
      const node = tree.nodes[id];
      const counts = classCounts(node.rows, classes.length);
      const stats = `${node.rows.length} ${node.rows.length === 1 ? 'row' : 'rows'} (${counts.map((c, i) => `${c} ${classes[i]}`).join(', ')}), Gini ${f4(gini(counts))}`;
      if (!node.kids) return h('li', { class: id === active ? 'mltb__here' : '' }, T.leaf(stats, classes[majority(counts)]));
      const t = f2(node.cut.threshold);
      const name = info().features[node.cut.feature];
      return h('li', {}, T.split(stats), h('ul', {}, h('li', {}, `${name} ≤ ${t}`, h('ul', {}, line(node.kids[0]))), h('li', {}, `${name} > ${t}`, h('ul', {}, line(node.kids[1])))));
    };
    return [line(0), h('li', { class: 'mltb__score' }, T.score(score.leaves, score.wrong, score.total, f4(score.weighted)))];
  }

  reset();
}
