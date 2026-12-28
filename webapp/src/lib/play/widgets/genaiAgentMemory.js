import { h, whole } from '../dom.js';
import { PLAY_GENAI_Q } from '../../../config/play-genai-q.js';
import { DEFAULTS, MEMORIES, QUESTIONS, neededRank, search } from '../traces/genaiAgentMemory.js';

export const SHEET = 'genaiq';
const T = PLAY_GENAI_Q.memory;
const PRESETS = [[1, 0, 0], [1, 1, 1], [1, 0, 1], [1, 0, 2], [1, 1, 3]];
const short = (t) => (t.length > 40 ? `${t.slice(0, 38)}...` : t);

/** The lesson's three-term retrieval score over its eleven memories: move the weights, the decay and an importance, and watch the ranking and where the needed memory lands. */
export function mount(body) {
  const state = { q: QUESTIONS[0], weights: [...DEFAULTS.weights], decay: DEFAULTS.decay, onlyUser: true, importance: {}, pick: 0 };
  const qButtons = QUESTIONS.map((q) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.q = q; render(); } }, T.questions[q.id]));
  const presetButtons = PRESETS.map((w) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.weights = [...w]; render(); } }, T.presetName(w)));
  const sliders = ['rel', 'rec', 'imp'].map((k, i) => {
    const value = h('b', { class: 'gq__mono' });
    const input = h('input', { type: 'range', min: '0', max: '4', step: '0.5', 'aria-label': T.w[k], onInput: () => { state.weights[i] = Number(input.value); render(); } });
    return { show() { value.textContent = String(state.weights[i]); input.value = String(state.weights[i]); input.setAttribute('aria-valuetext', String(state.weights[i])); }, node: h('label', { class: 'gq__slide' }, h('span', {}, T.w[k], ' ', value), input) };
  });
  const decay = h('select', { class: 'lec-input gq__select', 'aria-label': T.decayLabel, onChange: () => { state.decay = Number(decay.value); render(); } }, ...Object.entries(T.decays).map(([v, label]) => h('option', { value: v }, label)));
  const only = h('input', { type: 'checkbox', onChange: () => { state.onlyUser = only.checked; render(); } });
  const pick = h('select', { class: 'lec-input gq__select', 'aria-label': T.rerateMemory, onChange: () => { state.pick = Number(pick.value); render(); } }, ...MEMORIES.map((m, i) => h('option', { value: String(i) }, `${m.user}: ${short(m.text)}`)));
  const value = h('input', { type: 'number', class: 'lec-input gq__num', min: '1', max: '10', step: '1', inputmode: 'numeric', 'aria-label': T.rerateValue, onInput: () => { if (value.value === '') return; state.importance[state.pick] = whole(value.value, 1, 10, MEMORIES[state.pick].importance); render(false); } });
  const reset = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.importance = {}; render(); } }, T.rerateReset);
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const tbody = h('tbody');
  const table = h('div', { class: 'gq__tablewrap' }, h('table', { class: 'gq__table gq__table--rank' }, h('thead', {}, h('tr', {}, ...T.head.map((t) => h('th', { scope: 'col' }, t)))), tbody));
  const facts = h('div', { class: 'gq__facts' });

  body.append(h('p', { class: 'gq__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-field' }, h('span', {}, T.question), h('div', { class: 'lec-seg gq__segwrap', role: 'group', 'aria-label': T.question }, ...qButtons)),
    h('h4', { class: 'gq__h' }, T.weightsTitle), h('div', { class: 'gq__sliders' }, ...sliders.map((x) => x.node)),
    h('div', { class: 'lec-field' }, h('span', {}, T.presets), h('div', { class: 'lec-seg gq__segwrap', role: 'group', 'aria-label': T.presets }, ...presetButtons)),
    h('div', { class: 'gq__fields' }, h('label', { class: 'gq__field' }, h('span', {}, T.decayLabel), decay), h('label', { class: 'gq__check' }, only, h('span', {}, T.onlyUser))),
    h('h4', { class: 'gq__h' }, T.rerate), h('div', { class: 'gq__fields' }, h('label', { class: 'gq__field' }, h('span', {}, T.rerateMemory), pick), h('label', { class: 'gq__field' }, h('span', {}, T.rerateValue), value)),
    h('div', { class: 'gq__btnrow' }, reset), result, table, h('p', { class: 'gq__hint' }, T.mix), facts, h('p', { class: 'gq__hint' }, T.note), h('p', { class: 'gq__hint' }, T.ties));

  const fact = (label, v, how) => h('p', { class: 'gq__fact' }, h('span', { class: 'gq__factlabel' }, label), h('b', {}, v), h('small', {}, how));

  function render(syncValue = true) {
    qButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(QUESTIONS[i] === state.q)));
    presetButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(PRESETS[i].every((w, k) => w === state.weights[k]))));
    sliders.forEach((s) => s.show());
    decay.value = String(state.decay);
    only.checked = state.onlyUser;
    pick.value = String(state.pick);
    if (syncValue) value.value = String(state.importance[state.pick] ?? MEMORIES[state.pick].importance);
    const opts = { weights: state.weights, decay: state.decay, onlyUser: state.onlyUser, importance: state.importance };
    const ranked = search(state.q.id, opts);
    const top = Math.max(...ranked.map((r) => r.score), 1e-9);
    const rows = [];
    ranked.forEach((r, i) => {
      const parts = [{ k: 'R', v: state.weights[0] * r.rel }, { k: 'T', v: state.weights[1] * r.rec }, { k: 'I', v: state.weights[2] * r.imp }].filter((x) => x.v > 0);
      rows.push(h('tr', { class: `gq__rank${r.index === state.q.needed ? ' gq__rank--needed' : ''}${i < 3 ? ' gq__rank--top' : ''}` },
        h('th', { scope: 'row' }, String(i + 1)),
        h('td', { class: 'gq__what' }, h('div', { class: 'gq__whatbox' }, h('span', {}, r.memory.text), h('small', {}, T.owner(r.memory.user, r.memory.age)),
          h('span', { class: 'gq__mix', 'aria-hidden': 'true' }, ...parts.map((x) => h('i', { class: `gq__mixseg gq__mixseg--${x.k}`, style: `width: ${(x.v / top) * 100}%` }, x.k))))),
        h('td', {}, r.cos.toFixed(2)), h('td', {}, r.rel.toFixed(2)), h('td', {}, r.rec.toFixed(2)), h('td', {}, r.imp.toFixed(1)), h('td', { class: 'gq__score' }, r.score.toFixed(2))));
      if (i === 2 && ranked.length > 3) rows.push(h('tr', { class: 'gq__cutrow' }, h('td', { colspan: String(T.head.length) }, T.cut)));
    });
    tbody.replaceChildren(...rows);
    const n = neededRank(state.q.id, opts);
    const what = T.needed[state.q.id];
    const best = ranked[0].memory.text;
    result.textContent = T.result(T.questions[state.q.id], state.weights, what, n.rank, n.of, best);
    facts.replaceChildren(fact(T.neededLabel, `${n.rank} of ${n.of}`, T.neededHow(what, n.of)), fact(T.topLabel, ranked[0].score.toFixed(2), best));
  }
  render();
}
