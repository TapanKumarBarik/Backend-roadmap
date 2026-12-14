import { h } from '../dom.js';

// Traffic is a multiple of 100. The controls use whole percentages.
export function cacheBudget(reads, rate, budget) {
  const hits = reads * rate / 100;
  const misses = reads - hits;
  return { hits, misses, spare: budget - misses, target: Math.max(0, Math.ceil((reads - budget) * 100 / reads)) };
}

export function mount(body) {
  const field = (name, min, max, step, initial, unit = '') => {
    const value = h('b');
    const input = h('input', { type: 'range', min, max, step, value: initial, 'aria-label': name, onInput: render });
    return { input, value, initial, unit, label: h('label', {}, h('span', {}, name, value), input) };
  };
  const traffic = field('Reads/s', 100, 5000, 100, 1000);
  const rate = field('Hit rate', 0, 100, 1, 80, '%');
  const db = field('DB budget/s', 0, 1000, 25, 150);
  const fields = [traffic, rate, db];
  const hits = h('strong');
  const misses = h('strong');
  const fill = h('div');
  const status = h('div', { role: 'status', 'aria-atomic': 'true', class: 'lec-step__caption' });
  const button = (label, onClick) => h('button', { class: 'ui-btn', type: 'button', onClick }, label);
  const outage = button('Bypass cache', () => {
    rate.input.disabled = !rate.input.disabled;
    render();
  });
  const solve = button('Set minimum hit rate', () => {
    rate.input.value = String(cacheBudget(+traffic.input.value, 0, +db.input.value).target);
    render();
  });
  const reset = button('Reset', () => {
    for (const f of fields) f.input.value = String(f.initial);
    rate.input.disabled = false;
    render();
  });
  body.replaceChildren(
    h('div', { class: 'hs-fields' }, ...fields.map(f => f.label)),
    h('div', { class: 'cache-split' }, h('div', { 'aria-hidden': 'true' }, fill),
      h('span', {}, 'Cache hits/s ', hits), h('span', {}, 'DB queries/s ', misses)),
    h('div', { class: 'lec-controls' }, outage, solve, reset), status);

  function render() {
    const bypass = rate.input.disabled;
    for (const f of fields) {
      f.value.textContent = f.input.value + f.unit;
      f.input.setAttribute('aria-valuetext', f.value.textContent);
    }
    const pct = bypass ? 0 : +rate.input.value;
    const result = cacheBudget(+traffic.input.value, pct, +db.input.value);
    outage.textContent = bypass ? 'Restore cache' : 'Bypass cache';
    solve.disabled = bypass;
    fill.style.width = pct + '%';
    hits.textContent = String(result.hits);
    misses.textContent = String(result.misses);
    const balance = result.spare < 0 ? -result.spare + ' queries/s over budget.' :
      result.spare === 0 ? 'Exactly at budget. No spare capacity.' : result.spare + ' queries/s to spare.';
    status.textContent = (bypass ? 'Cache bypassed. Every read goes to the database. ' : '') + balance +
      ' Minimum whole-percent hit rate: ' + result.target + '%.';
  }
  render();
}
