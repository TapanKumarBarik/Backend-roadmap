import { h } from '../dom.js';
import { PLAY_GENAI_Q } from '../../../config/play-genai-q.js';
import { LESSON_SECONDS, PLAN, schedule } from '../traces/genaiAgentPlan.js';

export const SHEET = 'genaiq';
const T = PLAY_GENAI_Q.plan;
const PRESETS = { lesson: LESSON_SECONDS, t6: { ...LESSON_SECONDS, t6: 2 }, t4: { ...LESSON_SECONDS, t4: 0.5 } };
const f = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** The lesson's six-task plan as a graph: edit the durations, see the waves, the critical path, the slack of each task and the two schedules on one time axis. */
export function mount(body) {
  const sec = { ...LESSON_SECONDS };
  const presetButtons = Object.keys(PRESETS).map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { Object.assign(sec, PRESETS[k]); render(); } }, T.presetNames[k]));
  const sliders = PLAN.map((t) => {
    const value = h('b', { class: 'gq__mono' });
    const input = h('input', { type: 'range', min: '0.5', max: '12', step: '0.5', 'aria-label': T.durationLabel(t.id, t.goal), onInput: () => { sec[t.id] = Number(input.value); render(); } });
    return { id: t.id, show() { value.textContent = `${f(sec[t.id])} s`; input.value = String(sec[t.id]); input.setAttribute('aria-valuetext', `${f(sec[t.id])} seconds`); }, node: h('label', { class: 'gq__slide' }, h('span', {}, `${t.id} ${t.tool}`, ' ', value), input) };
  });
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const waves = h('div', { class: 'gq__waves' });
  const gantts = h('div', { class: 'gq__gantts' });
  const facts = h('div', { class: 'gq__facts' });
  const tie = h('p', { class: 'gq__hint' });

  body.append(h('p', { class: 'gq__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-field' }, h('span', {}, T.presets), h('div', { class: 'lec-seg gq__segwrap', role: 'group', 'aria-label': T.presets }, ...presetButtons)),
    h('div', { class: 'gq__sliders' }, ...sliders.map((x) => x.node)),
    result, h('h4', { class: 'gq__h' }, T.waveTitle), waves, tie, gantts, facts, h('p', { class: 'gq__hint' }, T.note), h('p', { class: 'gq__hint' }, T.notEditable));

  const fact = (label, value, how) => h('p', { class: 'gq__fact' }, h('span', { class: 'gq__factlabel' }, label), h('b', {}, `${value} s`), h('small', {}, how));
  function gantt(title, rows, start, end, total, pathIds) {
    return h('figure', { class: 'gq__gantt' }, h('figcaption', {}, title),
      h('ol', { class: 'gq__bars' }, ...rows.map((r) => h('li', { class: 'gq__bar', role: 'img', 'aria-label': T.ganttRow(r, f(start(r)), f(end(r))) },
        h('span', { class: 'gq__barid', 'aria-hidden': 'true' }, r.id),
        h('span', { class: 'gq__track', 'aria-hidden': 'true' }, h('i', { class: `gq__seg${pathIds.includes(r.id) ? ' gq__seg--crit' : ''}`, style: `left: ${(start(r) / total) * 100}%; width: ${(r.seconds / total) * 100}%` }, f(r.seconds)))))));
  }

  function render() {
    sliders.forEach((x) => x.show());
    presetButtons.forEach((b, i) => { const p = Object.values(PRESETS)[i]; b.setAttribute('aria-pressed', String(PLAN.every((t) => p[t.id] === sec[t.id]))); });
    const s = schedule(sec);
    result.textContent = T.summary(s, f);
    waves.replaceChildren(...s.waves.map((w, k) => h('div', { class: 'gq__wave' }, h('p', { class: 'gq__wavehead' }, T.waveHead(k + 1, f(s.waveLen[k]))),
      h('ul', { class: 'gq__tasks' }, ...w.map((id) => { const r = s.rows.find((x) => x.id === id); return h('li', { class: `gq__task${r.onPath ? ' gq__task--crit' : ''}`, 'aria-label': T.cardLabel(r) },
        h('b', {}, `${r.id} ${f(r.seconds)} s`), h('span', { class: 'gq__tool' }, `${r.tool}: ${r.goal}`), h('small', {}, T.needs(r.depends_on)), h('small', {}, r.onPath ? T.onPath : T.slack(r.slack))); })))));
    tie.textContent = s.tied.length ? T.tie(s.tied) : '';
    const total = s.waveTotal;
    gantts.replaceChildren(
      gantt(`${T.ganttWave}: ${T.ganttEnd(f(s.waveTotal))}`, s.rows, (r) => r.waveStart, (r) => r.waveStart + r.seconds, total, []),
      gantt(`${T.ganttAsap}: ${T.ganttEnd(f(s.critical))}`, s.rows, (r) => r.asapStart, (r) => r.asapEnd, total, s.path));
    const secs = (ids) => ids.map((id) => f(sec[id]));
    facts.replaceChildren(fact(T.sequentialLabel, f(s.sequential), T.sequentialHow(secs(PLAN.map((t) => t.id)))), fact(T.waveLabel, f(s.waveTotal), T.waveHow(s.waveLen.map(f))),
      fact(T.criticalLabel, f(s.critical), T.criticalHow(s.path, secs(s.path))), fact(T.barrierLabel, f(s.barrier), T.barrierHow));
  }
  render();
}
