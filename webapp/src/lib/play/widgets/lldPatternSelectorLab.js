import { h } from '../dom.js';

export const SHEET = 'ml';

const CASES = {
  strategy: { label: 'Swap Algorithm', category: 'Behavioral', pattern: 'Strategy', why: 'Inject interchangeable pricing/sorting policies via a shared interface.', trap: 'Overkill when only 2 static branches exist and never grow.' },
  builder: { label: 'Telescoping Args', category: 'Creational', pattern: 'Builder', why: 'Construct immutable objects with many optional/validated fields step by step.', trap: 'Using Builder on a 2-field DTO where a plain constructor is clearer.' },
  observer: { label: 'Fan-Out Events', category: 'Behavioral', pattern: 'Observer / Pub-Sub', why: 'Decouple state producer from N independent downstream listeners.', trap: 'Synchronous callbacks blocking the producer or leaking unsubscribed refs.' },
  decorator: { label: 'Layer Behaviors', category: 'Structural', pattern: 'Decorator', why: 'Stack retry, logging, and caching dynamically without subclass explosion.', trap: 'Deep wrapper stacks that obscure stack traces and break identity checks.' },
  adapter: { label: 'Legacy SDK Shape', category: 'Structural', pattern: 'Adapter', why: 'Translate an incompatible third-party interface into your domain contract.', trap: 'Leaking vendor exceptions or types past the adapter boundary.' }
};

/** Interactive GoF design pattern selector: match problem symptom to pattern and pitfalls. */
export function mount(body) {
  const state = { key: 'strategy' };

  const btns = Object.keys(CASES).map((k) => ({
    k,
    el: h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.key = k; render(); } }, CASES[k].label)
  }));

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, 'Design Problem'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Design problem symptom' }, ...btns.map((b) => b.el)))
  );

  const cells = ['Category', 'Recommended Pattern', 'Core Mechanism', 'When NOT to Use'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, grid, status);

  function render() {
    for (const b of btns) b.el.setAttribute('aria-pressed', String(b.k === state.key));
    const c = CASES[state.key];
    cells[0].value.textContent = c.category;
    cells[1].value.textContent = c.pattern;
    cells[2].value.textContent = c.why;
    cells[3].value.textContent = c.trap;
    status.textContent = `${c.pattern} (${c.category}): ${c.why}`;
  }

  render();
}
