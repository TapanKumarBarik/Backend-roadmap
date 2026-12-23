import { h } from '../dom.js';
import { PLAY_GENAI } from '../../../config/play-genai.js';
import { FAMILIES, FORGED, controlCounts, count, defend, forge, growth, splitControl } from '../traces/genaiChat.js';

export const SHEET = 'genaic';
const T = PLAY_GENAI.chat;
const ROLES = ['system', 'user', 'assistant'];
const copy = (messages) => messages.map((m) => ({ ...m }));

/** A message list editor and a switch of template families: the exact prompt text each template writes, the tokens it adds around each message, a forged control string, and the growth over a conversation. */
export function mount(body) {
  const state = { family: 'chatml', messages: copy(T.presets[0].messages), generationPrompt: true, forged: false, defence: 'none', turns: 20 };

  const familyButtons = Object.entries(FAMILIES).map(([k, f]) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.family = k; renderAll(); } }, f.label));
  const presetButtons = T.presets.map((p) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.messages = copy(p.messages); renderEditor(); renderAll(); } }, p.label));
  const editor = h('div', { class: 'gc__msgs' });
  const addButtons = ROLES.map((role) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.messages.push({ role, content: '' }); renderEditor(); renderAll(); editor.querySelector('.gc__msg:last-child textarea')?.focus(); } }, T.add(role)));
  const genButton = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.generationPrompt = !state.generationPrompt; renderAll(); } }, T.generation);
  const forgeButton = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.forged = !state.forged; renderAll(); } }, T.forge);
  const defenceButtons = ['none', 'wrap', 'reject'].map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.defence = k; renderAll(); } }, T.defences[k]));
  const turns = h('input', { type: 'range', min: '1', max: '30', step: '1', value: String(state.turns), 'aria-label': T.turns, onInput: () => { state.turns = Number(turns.value); renderGrowth(); } });
  const turnsValue = h('b');

  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const prompt = h('pre', { class: 'gc__prompt', tabindex: '0', 'aria-label': T.promptLabel });
  const forgedLine = h('p', { class: 'gc__hint gc__mono' });
  const tableWrap = h('div', { class: 'gc__tablewrap' });
  const controlLine = h('p', { class: 'gc__hint', role: 'status' });
  const notes = h('ul', { class: 'gc__notes' });
  const growthFacts = h('div', { class: 'gc__facts' });
  const growthBars = h('div', { class: 'gc__growth', role: 'img' });
  const growthAxis = h('p', { class: 'gc__axis gc__mono' }, h('span'), h('span'));
  const growthNote = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(
    h('p', { class: 'gc__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.family), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.family }, ...familyButtons)),
      h('div', { class: 'lec-field' }, h('span', {}, T.start), h('div', { class: 'gc__row' }, ...presetButtons))),
    editor,
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.addLabel), h('div', { class: 'gc__row' }, ...addButtons)),
      h('div', { class: 'lec-field' }, h('span', {}, T.options), h('div', { class: 'gc__row' }, genButton, forgeButton))),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.defence), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.defence }, ...defenceButtons))),
    forgedLine, status, h('h4', { class: 'gc__h' }, T.h.prompt), prompt, h('p', { class: 'gc__hint' }, T.promptLegend), notes,
    h('h4', { class: 'gc__h' }, T.h.tokens), tableWrap, controlLine,
    h('h4', { class: 'gc__h' }, T.h.growth),
    h('div', { class: 'gc__sliders' }, h('label', { class: 'gc__slide' }, h('span', {}, T.turns, ' ', turnsValue), turns)),
    growthFacts, growthBars, growthAxis, growthNote);

  function renderEditor() {
    editor.replaceChildren(...state.messages.map((m, i) => {
      const select = h('select', { class: 'lec-input gc__role', 'aria-label': T.roleOf(i + 1), onChange: () => { m.role = select.value; renderAll(); } }, ...ROLES.map((r) => h('option', { value: r, selected: r === m.role }, r)));
      const area = h('textarea', { class: 'lec-input gc__text', rows: '2', spellcheck: 'false', 'aria-label': T.textOf(i + 1), onInput: () => { m.content = area.value; renderAll(); } });
      area.value = m.content;
      const remove = h('button', { type: 'button', class: 'ui-btn ui-btn--sm ui-btn--ghost', 'aria-label': T.removeOf(i + 1), onClick: () => { state.messages.splice(i, 1); renderEditor(); renderAll(); } }, '×');
      return h('div', { class: 'gc__msg' }, h('span', { class: 'gc__no gc__mono' }, String(i + 1)), select, area, remove);
    }));
  }

  /** The messages the template really gets: the forged text added to the last user message, then the defence. */
  function effective() {
    const forged = state.forged ? forge(state.family, state.messages) : state.messages;
    return defend(state.family, forged, state.defence);
  }

  function showText(part) {
    const nodes = [];
    for (const piece of splitControl(part.text, state.family)) {
      const fromTemplate = part.kind !== 'content';
      const bits = piece.text.split(/(\n)/);
      const inner = bits.map((b) => (b === '\n' ? '↵\n' : b)).join('');
      nodes.push(piece.control ? h('b', { class: `gc__ctl${fromTemplate ? '' : ' is-forged'}` }, inner) : inner);
    }
    return h('span', { class: `gc__part gc__part--${part.kind}` }, ...nodes);
  }

  function renderAll() {
    familyButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(Object.keys(FAMILIES)[i] === state.family)));
    genButton.setAttribute('aria-pressed', String(state.generationPrompt));
    forgeButton.setAttribute('aria-pressed', String(state.forged));
    defenceButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(['none', 'wrap', 'reject'][i] === state.defence)));
    forgedLine.textContent = state.forged ? T.forgedLine(JSON.stringify(FORGED[state.family])) : '';
    forgedLine.hidden = !state.forged;
    notes.replaceChildren();
    tableWrap.replaceChildren();
    controlLine.textContent = '';

    const eff = effective();
    if (eff.error) {
      status.textContent = T.refused(eff.error);
      prompt.replaceChildren();
      renderGrowth();
      return;
    }
    const r = count(state.family, eff.messages, { generationPrompt: state.generationPrompt });
    if (r.error) {
      status.textContent = T.error(r.error);
      prompt.replaceChildren();
      renderGrowth();
      return;
    }
    status.textContent = T.ok(FAMILIES[state.family].label, r.tokens, r.framing, r.content);
    prompt.replaceChildren(...r.parts.map(showText));

    for (const n of r.notes) notes.append(h('li', {}, T.notes[n](r)));
    if (state.messages.some((m) => m.content !== m.content.trim())) notes.append(h('li', {}, T.notes.whitespace(state.family === 'llama3' || state.family === 'gemma2')));

    // the table of tokens
    const rows = [];
    const line = (label, framing, content, cls = '') => rows.push(h('tr', { class: cls }, h('th', { scope: 'row' }, label), h('td', {}, String(framing)), h('td', {}, content === null ? '-' : String(content)), h('td', {}, String(framing + (content ?? 0)))));
    if (r.start) line(T.start1, r.start, null);
    if (r.inserted) line(T.inserted, r.inserted, null, 'is-inserted');
    r.perMessage.forEach((m, i) => line(`${i + 1}. ${m.role}`, m.framing, m.content));
    if (r.generation) line(T.generationRow, r.generation, null);
    rows.push(h('tr', { class: 'is-total' }, h('th', { scope: 'row' }, T.total), h('td', {}, String(r.framing)), h('td', {}, String(r.content)), h('td', {}, String(r.tokens))));
    tableWrap.replaceChildren(h('table', { class: 'gc__table' }, h('thead', {}, h('tr', {}, ...T.cols.map((c) => h('th', { scope: 'col' }, c)))), h('tbody', {}, ...rows)));

    // control strings: what the template writes, and what is in the text
    const blank = eff.messages.map((m) => ({ role: m.role, content: '' }));
    const base = controlCounts(count(state.family, blank, { generationPrompt: state.generationPrompt }).text ?? '', state.family);
    const found = r.control;
    /** @type {[string, number][]} */
    const extra = Object.keys(found).map((k) => [k, found[k] - base[k]]);
    const injected = extra.reduce((a, [, n]) => a + n, 0);
    controlLine.textContent = `${T.controlLine(Object.keys(found).map((k) => `${found[k]} × ${k}`).join(', '), Object.keys(base).map((k) => `${base[k]} × ${k}`).join(', '))} ${injected > 0 ? T.injected(extra.filter(([, n]) => n > 0).map(([k, n]) => `${n} × ${k}`).join(', ')) : T.notInjected}`;
    controlLine.classList.toggle('is-alert', injected > 0);
    renderGrowth();
  }

  function renderGrowth() {
    const g = growth(state.family, state.turns);
    turnsValue.textContent = String(state.turns);
    turns.setAttribute('aria-valuetext', String(state.turns));
    const max = Math.max(...g.sizes);
    growthBars.setAttribute('aria-label', T.growthLabel(g.sizes[0], g.sizes[g.sizes.length - 1], state.turns));
    growthBars.replaceChildren(...g.sizes.map((s, i) => h('span', { class: 'gc__gbar', style: `height:${(s / max) * 100}%`, title: T.turnTitle(i + 1, s) })));
    growthAxis.children[0].textContent = T.turnTitle(1, g.sizes[0]);
    growthAxis.children[1].textContent = T.turnTitle(state.turns, g.sizes[g.sizes.length - 1]);
    const per = g.perExchange;
    growthFacts.replaceChildren(
      fact(T.first, String(g.sizes[0]), T.firstHow(state.family === 'gemma2')),
      fact(T.perExchange, per === null ? '-' : String(per), T.perExchangeHow),
      fact(T.sent(state.turns), g.total.toLocaleString('en-US'), per === null ? '' : T.sentHow(state.turns, g.sizes[0], per, g.total.toLocaleString('en-US'))),
      fact(T.flat(), g.flat.toLocaleString('en-US'), T.ratio(g.ratio.toFixed(1))));
    growthNote.textContent = T.growthNote(FAMILIES[state.family].label, state.turns, per);
  }

  renderEditor();
  renderAll();
}

function fact(label, value, how) {
  return h('div', { class: 'gc__fact' }, h('span', { class: 'gc__factlabel' }, label), h('b', { class: 'gc__mono' }, value), h('small', {}, how));
}
