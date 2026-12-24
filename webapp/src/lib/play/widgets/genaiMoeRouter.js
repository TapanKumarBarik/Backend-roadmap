import { h } from '../dom.js';
import { PLAY_GENAI_G } from '../../../config/play-genai-g.js';
import { num } from '../format.js';
import { EXPERT_CHOICES, TALLY_SEEDS, TALLY_SIZES, gate, lessonLayer, mixtralCounts, tallyTable, tinyCounts, tinyTable } from '../traces/genaiMoeRouter.js';
import { pyRandom } from '../traces/genaiPyRandom.js';

export const SHEET = 'genaig';
const T = PLAY_GENAI_G.moe;
const MAX_E = 8;
const PAD = [0.5, -1, 1, -0.5]; // scores 4 to 7 when a lesson token (4 scores) is shown with 8 experts: mine, said so on the page
const f3 = (x) => x.toFixed(3);
const f2 = (x) => x.toFixed(2).replace('-', '−');
const pct = (x) => `${(x * 100).toFixed(1)}%`;

/** Pick E, k and a token's router scores; see which experts run with which weights, and what the layer stores against what the token uses. */
export function mount(body) {
  const lesson = lessonLayer();
  const state = { mode: 'tiny', experts: 4, topK: 2, scores: lesson.scores[0].concat(PAD), source: 'lesson', token: 0, draws: 0, tally: 6 };

  const modeButtons = Object.keys(T.modes).map((m) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.mode = m; if (m === 'mixtral') state.experts = 8; clampK(); render(); } }, T.modes[m]));
  const expertButtons = EXPERT_CHOICES.map((e) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.experts = e; clampK(); render(); } }, String(e)));
  const kButtons = [1, 2, 3, 4].map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.topK = k; render(); } }, String(k)));
  const tokenButtons = lesson.scores.map((row, t) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.scores = row.concat(PAD); state.source = 'lesson'; state.token = t; render(); } }, T.lessonToken(t)));
  const otherButton = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.draws += 1; const rng = pyRandom(1000 + state.draws); state.scores = Array.from({ length: MAX_E }, () => rng.gauss(0, 2)); state.source = 'random'; render(); } }, T.random);
  const modeNote = h('p', { class: 'gg__hint' });
  const sliders = Array.from({ length: MAX_E }, (_, e) => {
    const value = h('b', { class: 'gg__mono' });
    const input = h('input', { type: 'range', min: '-7', max: '7', step: '0.1', value: '0', 'aria-label': T.scoreLabel(e), onInput: () => { state.scores[e] = Number(input.value); state.source = 'mine'; render(); } });
    return { value, input, node: h('label', { class: 'gg__slide' }, h('span', {}, `E${e} `, value), input) };
  });
  const sliderBox = h('div', { class: 'gg__sliders' }, ...sliders.map((s) => s.node));
  const sourceNote = h('p', { class: 'gg__hint' });
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const rows = h('ul', { class: 'gg__experts', 'aria-label': T.routedTitle });
  const facts = h('div', { class: 'gg__facts' });
  const tableBox = h('div', { class: 'gg__tablewrap' });
  const tableTitle = h('h4', { class: 'gg__h' }, T.tableTitle);
  const tableNote = h('p', { class: 'gg__hint' }, T.tableNote);
  const tallyButtons = TALLY_SIZES.map((n) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.tally = n; render(); } }, T.unevenSizes[n]));
  const tallyBox = h('div', { class: 'gg__tablewrap' });
  const tallySummary = h('p', { class: 'gg__hint' });
  const fieldE = h('div', { class: 'lec-field' }, h('span', {}, T.experts), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.experts }, ...expertButtons));

  body.replaceChildren(
    h('p', { class: 'gg__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.modeLabel), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.modeLabel }, ...modeButtons)),
      fieldE,
      h('div', { class: 'lec-field' }, h('span', {}, T.topK), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.topK }, ...kButtons))),
    modeNote,
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.lessonTokens), h('div', { class: 'lec-seg gg__segwrap', role: 'group', 'aria-label': T.lessonTokens }, ...tokenButtons, otherButton))),
    sliderBox, sourceNote, result,
    h('h4', { class: 'gg__h' }, T.routedTitle), rows, h('p', { class: 'gg__hint' }, T.gateNote),
    h('h4', { class: 'gg__h' }, T.countsTitle), facts, tableTitle, tableBox, tableNote,
    h('h4', { class: 'gg__h' }, T.unevenTitle), h('p', { class: 'gg__hint' }, T.unevenNote),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.unevenTitle }, ...tallyButtons))), tallyBox, tallySummary);

  function clampK() { state.topK = Math.min(state.topK, state.experts, 4); }

  const fact = (label, value, how) => h('p', { class: 'gg__fact' }, h('span', { class: 'gg__factlabel' }, label), h('b', {}, value), how ? h('small', {}, how) : null);

  function render() {
    const { mode, experts, topK } = state;
    modeButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(Object.keys(T.modes)[i] === mode)));
    expertButtons.forEach((b, i) => { b.setAttribute('aria-pressed', String(EXPERT_CHOICES[i] === experts)); b.disabled = mode === 'mixtral' && EXPERT_CHOICES[i] !== 8; });
    kButtons.forEach((b, i) => { b.setAttribute('aria-pressed', String(i + 1 === topK)); b.disabled = i + 1 > experts; });
    tokenButtons.forEach((b, t) => b.setAttribute('aria-pressed', String(state.source === 'lesson' && state.token === t)));
    modeNote.textContent = T.modeNotes[mode];
    sliders.forEach((s, e) => {
      s.node.hidden = e >= experts;
      s.value.textContent = f2(state.scores[e]);
      s.input.value = String(state.scores[e]);
      s.input.setAttribute('aria-valuetext', `${T.scoreLabel(e)}: ${f2(state.scores[e])}`);
    });
    sourceNote.textContent = state.source === 'lesson' ? T.scoreSource.lesson(state.token, experts) : state.source === 'random' ? T.scoreSource.random(state.draws) : T.scoreSource.mine;

    const scores = state.scores.slice(0, experts);
    const g = gate(scores, topK);
    rows.replaceChildren(...scores.map((s, e) => h('li', { class: `gg__expert${g.picked[e] ? ' is-run' : ''}` },
      h('span', { class: 'gg__ename' }, T.expertName(e)),
      h('span', { class: 'gg__escore' }, T.scoreOf(f2(s))),
      h('span', { class: 'gg__track', role: 'img', 'aria-label': g.picked[e] ? T.runs(f3(g.weights[e])) : T.skipped }, h('i', { style: `width:${(g.weights[e] * 100).toFixed(1)}%` })),
      h('span', { class: 'gg__estate' }, g.picked[e] ? T.runs(f3(g.weights[e])) : T.skipped))));

    const weights = g.chosen.map((e) => f3(g.weights[e]));
    const picks = topK > 2 ? T.pickListMany(g.chosen, weights) : T.pickList(g.chosen, weights);
    let tableRows;
    if (mode === 'tiny') {
      const c = tinyCounts(experts, topK);
      result.textContent = T.result.tiny(experts, topK, picks, num(c.total), num(c.active), pct(c.share));
      facts.replaceChildren(
        fact(T.tinyFacts.dense, num(c.dense), T.tinyFacts.denseHow(c.dense)),
        fact(T.tinyFacts.router, num(c.router), T.tinyFacts.routerHow(8, experts)),
        fact(T.tinyFacts.total, num(c.total), T.tinyFacts.totalHow(experts, f2(c.totalX))),
        fact(T.tinyFacts.active, num(c.active), T.tinyFacts.activeHow(topK, f2(c.activeX))),
        fact(T.activeShare, pct(c.share), ''),
        fact(T.tinyFacts.runs, `${c.runs}`, T.tinyFacts.runsHow(c.ensembleRuns)));
      tableTitle.hidden = false; tableBox.hidden = false; tableNote.hidden = false;
      tableRows = tinyTable();
      tableBox.replaceChildren(h('table', { class: 'gg__table' },
        h('thead', {}, h('tr', {}, ...T.tableHead.map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, ...tableRows.map((r) => h('tr', { class: r.experts === experts && r.topK === topK ? 'is-now' : null },
          h('th', { scope: 'row' }, String(r.experts)), h('td', {}, String(r.topK)), h('td', {}, num(r.total)), h('td', {}, num(r.active)), h('td', {}, `${f2(r.activeX)}×`))))));
    } else {
      const m = mixtralCounts(8, topK);
      result.textContent = T.result.mixtral(topK, picks, num(m.total), num(m.active), pct(m.share));
      facts.replaceChildren(
        fact(T.mixFacts.expert, num(m.expert)),
        fact(T.mixFacts.oneLayer, num(m.allExperts)),
        fact(T.mixFacts.total, num(m.total), T.mixFacts.totalHow(m.matchesFiles)),
        fact(T.mixFacts.active, num(m.active), T.mixFacts.activeHow(topK)),
        fact(T.mixFacts.weights, `${m.gb.toFixed(1)} GB`, T.mixFacts.weightsHow(m.gib.toFixed(1), m.activeGb.toFixed(1), m.activeGib.toFixed(1))),
        fact(T.activeShare, pct(m.share), ''),
        fact(T.mixFacts.share, pct(m.expertShare), T.mixFacts.shareHow));
      tableTitle.hidden = true; tableBox.hidden = true; tableNote.hidden = true;
      tableBox.replaceChildren();
    }

    tallyButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(TALLY_SIZES[i] === state.tally)));
    const t = tallyTable(state.tally);
    tallyBox.replaceChildren(h('table', { class: 'gg__table' },
      h('thead', {}, h('tr', {}, ...T.unevenHead.map((x) => h('th', { scope: 'col' }, x)))),
      h('tbody', {}, ...t.map((r) => h('tr', {},
        h('th', { scope: 'row' }, String(r.seed), h('small', {}, ` ${state.tally === 6 || r.seed < 3 ? T.unevenLesson : T.unevenOther}`)),
        h('td', {}, r.counts.join(', ')), h('td', {}, String(r.idle)), h('td', {}, `${r.busiest} of ${r.tokens}`))))));
    const lessonCounts = t.slice(0, 3).flatMap((r) => r.counts); // seeds 0 to 2, the three the lesson prints for 600 tokens
    tallySummary.textContent = state.tally === 6
      ? T.unevenSummary[6](t.filter((r) => r.idle > 0).length, TALLY_SEEDS.length)
      : T.unevenSummary[600](Math.min(...lessonCounts), Math.max(...lessonCounts));
  }
  render();
}
