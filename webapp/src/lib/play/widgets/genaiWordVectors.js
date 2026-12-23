import { h, s } from '../dom.js';
import { PLAY_GENAI } from '../../../config/play-genai.js';
import { ANALOGIES, GROUPS, MAP_DIRECTIONS, MAP_WORDS, analogy, groupOf, mapPoint, neighbourShare, vectorOf } from '../traces/genaiWordVectors.js';

export const SHEET = 'genai';
const T = PLAY_GENAI.vectors;
const KS = [2, 3, 4, 6, 8, 12, 16];
const PAD = 34;
const f4 = (x) => x.toFixed(4);

/** Draws the 24 word vectors on two of their directions, then lets the reader run a − b + c on as many directions as they choose. Every number is computed in the page. */
export function mount(body) {
  let W = 520; // the picture is drawn at the width it is shown at, so the text is 12 px on a phone as well
  let H = 330;
  const state = { dir: 1, k: 8, a: 'king', b: 'man', c: 'woman' };

  const seg = (name, items, onPick, label) => {
    const buttons = items.map((item, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => onPick(i) }, label(item, i)));
    return { buttons, node: h('div', { class: 'lec-field' }, h('span', {}, name), h('div', { class: 'lec-seg', role: 'group', 'aria-label': name }, ...buttons)) };
  };
  const dirSeg = seg(T.directions, MAP_DIRECTIONS, (i) => { state.dir = i; render(); }, ([a, b]) => T.directionsOf(a, b));
  const kSeg = seg(T.k, KS, (i) => { state.k = KS[i]; render(); }, (k) => String(k));
  const presetSeg = seg(T.presets, ANALOGIES, (i) => { const p = ANALOGIES[i]; state.a = p.a; state.b = p.b; state.c = p.c; render(); }, (p) => `${p.a} − ${p.b} + ${p.c}`);

  const select = (name, key) => {
    const el = h('select', { class: 'lec-input gn__select', 'aria-label': name, onChange: () => { state[key] = el.value; render(); } },
      ...MAP_WORDS.map((w) => h('option', { value: w }, w)));
    return { el, node: h('label', { class: 'lec-field' }, h('span', {}, name), el) };
  };
  const selA = select(T.a, 'a');
  const selB = select(T.b, 'b');
  const selC = select(T.c, 'c');

  const svg = s('svg', { class: 'gn__svg', role: 'img' });
  const legend = h('ul', { class: 'gn__legend' }, ...GROUPS.map((g) => h('li', { class: `gn__chip gn-g-${g.id}` }, h('i'), T.groups[g.id])));
  const note = h('p', { class: 'gn__hint' }, T.directionsNote);
  const nearTxt = h('p', { class: 'gn__hint', role: 'status' });
  const results = h('div', { class: 'gn__results' });
  const verdict = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const sweep = h('div', { class: 'gn__sweep', role: 'group', 'aria-label': T.sweepTitle });
  const sweepButtons = KS.map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm gn__sweepbtn', onClick: () => { state.k = k; render(); } }));
  sweep.append(...sweepButtons);

  body.replaceChildren(
    h('p', { class: 'gn__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('p', { class: 'gn__hint' }, T.pipeline),
    h('div', { class: 'lec-controls' }, dirSeg.node),
    h('div', { class: 'gn__stage' }, svg), legend, nearTxt, note,
    h('h4', { class: 'gn__h' }, T.testTitle),
    h('div', { class: 'lec-controls' }, presetSeg.node),
    h('div', { class: 'lec-controls gn__abc' }, selA.node, selB.node, selC.node, kSeg.node),
    results, verdict,
    h('h4', { class: 'gn__h' }, T.sweepTitle), sweep, h('p', { class: 'gn__hint' }, T.sweepNote));

  // labels: of the spots around each dot, the one whose box overlaps the labels and dots already placed the least (and is nearest on a tie)
  function placeLabels(points) {
    const placed = points.map(([x, y]) => ({ left: x - 5, right: x + 5, top: y - 5, bottom: y + 5 }));
    const spots = [[8, 4, 'start'], [-8, 4, 'end'], [0, -9, 'middle'], [0, 17, 'middle'], [8, -8, 'start'], [-8, -8, 'end'], [8, 15, 'start'], [-8, 15, 'end'],
      [0, -22, 'middle'], [0, 30, 'middle'], [14, -20, 'start'], [-14, -20, 'end'], [14, 28, 'start'], [-14, 28, 'end'], [0, -35, 'middle'], [0, 43, 'middle']];
    const area = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    return points.map(([x, y], i) => {
      const w = MAP_WORDS[i].length * 6.8 + 4;
      let best = null;
      spots.forEach(([dx, dy, anchor], n) => {
        const left = anchor === 'start' ? x + dx : anchor === 'end' ? x + dx - w : x + dx - w / 2;
        const box = { left, right: left + w, top: y + dy - 11, bottom: y + dy + 3 };
        let cost = n * 0.5 + placed.reduce((sum, p, j) => sum + (j === i ? 0 : area(box, p)), 0);
        if (box.left < 2 || box.right > W - 2 || box.top < 2 || box.bottom > H - 2) cost += 1e4;
        if (!best || cost < best.cost) best = { cost, box, dx, dy, anchor };
      });
      placed.push(best.box);
      return best;
    });
  }

  function size() {
    const width = Math.max(280, Math.min(640, Math.round(svg.parentElement?.clientWidth || 520)));
    W = width;
    H = width < 480 ? Math.round(width * 1.15) : Math.round(width * 0.64);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  }

  function render() {
    size();
    const dirs = MAP_DIRECTIONS[state.dir];
    dirSeg.buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === state.dir)));
    kSeg.buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(KS[i] === state.k)));
    presetSeg.buttons.forEach((b, i) => { const p = ANALOGIES[i]; b.setAttribute('aria-pressed', String(p.a === state.a && p.b === state.b && p.c === state.c)); });
    selA.el.value = state.a; selB.el.value = state.b; selC.el.value = state.c;

    // map
    const raw = MAP_WORDS.map((w) => mapPoint(w, dirs));
    const dmax = Math.max(...dirs);
    const useTarget = state.k >= dmax;
    const target = useTarget ? [0, 1].map((n) => {
      const d = dirs[n];
      return vectorOf(state.a, d)[d - 1] - vectorOf(state.b, d)[d - 1] + vectorOf(state.c, d)[d - 1];
    }) : null;
    const xs = raw.map((p) => p[0]).concat(target ? [target[0]] : []);
    const ys = raw.map((p) => p[1]).concat(target ? [target[1]] : []);
    const lo = (a) => Math.min(...a);
    const hi = (a) => Math.max(...a);
    const sx = (W - 2 * PAD - 40) / Math.max(1e-9, hi(xs) - lo(xs));
    const sy = (H - 2 * PAD) / Math.max(1e-9, hi(ys) - lo(ys));
    const px = (v) => PAD + 20 + (v - lo(xs)) * sx;
    const py = (v) => H - PAD - (v - lo(ys)) * sy;
    const pts = raw.map(([x, y]) => [px(x), py(y)]);
    const labels = placeLabels(pts);
    svg.replaceChildren(
      s('defs', {}, s('marker', { id: 'gn-arrow', viewBox: '0 0 8 8', refX: 7, refY: 4, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, s('path', { d: 'M0 0 L8 4 L0 8 z', class: 'gn__arrowhead' }))),
      s('line', { class: 'gn__axis', x1: PAD, y1: H - PAD + 8, x2: W - PAD, y2: H - PAD + 8 }),
      s('line', { class: 'gn__axis', x1: PAD - 8, y1: PAD, x2: PAD - 8, y2: H - PAD }),
      s('text', { class: 'gn__axislabel', x: W - PAD, y: H - 8, 'text-anchor': 'end' }, `direction ${dirs[0]}`),
      s('text', { class: 'gn__axislabel', x: 4, y: PAD - 12, 'text-anchor': 'start' }, `direction ${dirs[1]}`));
    const involved = [state.a, state.b, state.c];
    if (target) {
      const at = (w) => pts[MAP_WORDS.indexOf(w)];
      const tp = [px(target[0]), py(target[1])];
      svg.append(
        s('line', { class: 'gn__step gn__step--b', x1: at(state.b)[0], y1: at(state.b)[1], x2: at(state.a)[0], y2: at(state.a)[1], 'marker-end': 'url(#gn-arrow)' }),
        s('line', { class: 'gn__step gn__step--c', x1: at(state.c)[0], y1: at(state.c)[1], x2: tp[0], y2: tp[1], 'marker-end': 'url(#gn-arrow)' }),
        s('path', { class: 'gn__target', d: `M${tp[0]} ${tp[1] - 7} L${tp[0] + 7} ${tp[1]} L${tp[0]} ${tp[1] + 7} L${tp[0] - 7} ${tp[1]} z` }));
    }
    MAP_WORDS.forEach((w, i) => {
      const [x, y] = pts[i];
      const l = labels[i];
      svg.append(
        s('circle', { class: `gn__dot gn-g-${groupOf(w)}${involved.includes(w) ? ' is-in' : ''}`, cx: x, cy: y, r: involved.includes(w) ? 6 : 4.5 }),
        s('text', { class: `gn__word${involved.includes(w) ? ' is-in' : ''}`, x: x + l.dx, y: y + l.dy, 'text-anchor': l.anchor }, w));
    });
    const share = neighbourShare(dirs);
    svg.setAttribute('aria-label', T.mapLabel(share));
    nearTxt.textContent = target ? T.neighbours(share) : `${T.neighbours(share)} ${T.hidden(state.k, dmax)}`;

    // analogy
    const result = analogy(state.a, state.b, state.c, state.k, 21);
    const top = result.ranked.slice(0, 3);
    const preset = ANALOGIES.find((p) => p.a === state.a && p.b === state.b && p.c === state.c);
    results.replaceChildren(...top.map((r, i) => h('div', { class: `gn__res${preset && r.word === preset.answer ? ' is-expected' : ''}${i === 0 ? ' is-first' : ''}` },
      h('b', { class: 'gn__resword' }, r.word),
      h('span', { class: 'gn__bar', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.max(0, r.cosine) * 100}%` })),
      h('span', { class: 'gn__resnum', 'aria-label': T.cosineOf(r.word) }, f4(r.cosine)))));
    if (preset) {
      const rank = result.ranked.findIndex((r) => r.word === preset.answer) + 1;
      verdict.textContent = top[0].word === preset.answer ? T.verdictRight(state.a, state.b, state.c, state.k, top[0].word)
        : T.verdictWrong(state.a, state.b, state.c, state.k, top[0].word, preset.answer, rank);
    } else verdict.textContent = T.free(state.a, state.b, state.c, state.k, top[0].word);

    // how many of the six presets work at each number of directions
    sweepButtons.forEach((btn, i) => {
      const k = KS[i];
      const right = ANALOGIES.filter((p) => analogy(p.a, p.b, p.c, k, 1).ranked[0].word === p.answer).length;
      btn.replaceChildren(h('b', {}, `k = ${k}`), h('span', {}, T.sweepOf(right)));
      btn.setAttribute('aria-pressed', String(k === state.k));
      btn.dataset.right = String(right);
    });
  }
  render();
  if (typeof ResizeObserver === 'function') {
    let last = svg.parentElement?.clientWidth || 0;
    const watcher = new ResizeObserver(() => { const now = svg.parentElement?.clientWidth || 0; if (Math.abs(now - last) > 8) { last = now; render(); } });
    watcher.observe(svg.parentElement);
    return () => watcher.disconnect();
  }
  return null;
}
