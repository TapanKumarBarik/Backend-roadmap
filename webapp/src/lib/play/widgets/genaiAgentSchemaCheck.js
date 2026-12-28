import { h } from '../dom.js';
import { PLAY_GENAI_P } from '../../../config/play-genai-p.js';
import { BOOK, CASES, check } from '../traces/genaiAgentSchema.js';

export const SHEET = 'genaip';
const T = PLAY_GENAI_P.schema;
const START = 10; // 'several at once', the case with three problems

/** Edit the arguments of a tool call as JSON text and see the messages the lesson's validator would hand back to the model. */
export function mount(body) {
  const area = h('textarea', { class: 'gp__area', rows: '5', spellcheck: 'false', autocomplete: 'off', 'aria-label': T.areaLabel, 'aria-describedby': 'gp-schema-result', onInput: () => render() });
  const select = h('select', { class: 'lec-input gp__select', 'aria-label': T.casesLabel, onChange: () => { if (select.value !== '') { area.value = CASES[Number(select.value)][1]; render(); } } },
    h('option', { value: '' }, T.mine), ...CASES.map(([name], i) => h('option', { value: String(i) }, name)));
  const verdict = h('p', { class: 'gp__verdict', id: 'gp-schema-result', role: 'status', 'aria-atomic': 'true' });
  const list = h('ul', { class: 'gp__msgs' });
  const hint = h('p', { class: 'gp__hint' });

  body.append(h('p', { class: 'gp__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('details', { class: 'gp__details' }, h('summary', {}, T.schemaShow), h('pre', { class: 'gp__code' }, JSON.stringify(BOOK, null, 2))),
    h('label', { class: 'gp__field' }, h('span', {}, T.casesLabel), select),
    h('label', { class: 'gp__field' }, h('span', {}, T.areaLabel), area),
    verdict, list, hint);

  function render() {
    const r = check(area.value);
    const known = CASES.findIndex(([, text]) => text === area.value);
    select.value = known >= 0 ? String(known) : '';
    if (r.parseError) {
      verdict.textContent = T.notJson(r.parseError);
      verdict.className = 'gp__verdict gp__verdict--bad';
      list.replaceChildren();
      hint.textContent = T.notJsonHint;
      return;
    }
    verdict.textContent = r.ok ? T.ok : T.rejected(r.errors.length);
    verdict.className = `gp__verdict gp__verdict--${r.ok ? 'ok' : 'bad'}`;
    list.replaceChildren(...r.errors.map((e) => {
      const at = e.indexOf(': ');
      return h('li', {}, h('b', { class: 'gp__path' }, e.slice(0, at)), `: ${e.slice(at + 2)}`);
    }));
    hint.textContent = r.ok ? T.okHint : T.rejectedHint;
  }

  area.value = CASES[START][1];
  render();
}
