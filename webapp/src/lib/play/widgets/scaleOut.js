import { h } from '../dom.js';

// Ideal balanced traffic, no waiting room, one database query per request.
export function capacity(load, pods, database, failed) {
  const active = pods - Number(failed);
  const app = active * 250;
  const served = Math.min(load, app, database);
  return { active, app, served, rejected: load - served };
}

export function mount(body) {
  const field = (label, min, max, step, value) => {
    const input = h('input', { type: 'range', min, max, step, value, 'aria-label': label, onInput: render });
    const count = h('b');
    return { input, count, value, el: h('label', {}, h('span', {}, label, count), input) };
  };
  const load = field('Requests/s', 100, 3000, 50, 1000);
  const pods = field('App servers', 1, 8, 1, 4);
  const db = field('DB queries/s', 100, 3000, 50, 1250);
  const fields = [load, pods, db];
  let failed = false;
  const toggle = h('button', { type: 'button', class: 'ui-btn', onClick: () => { failed = !failed; render(); } });
  const reset = h('button', { type: 'button', class: 'ui-btn', onClick: () => {
    for (const f of fields) f.input.value = String(f.value);
    failed = false;
    render();
  } }, 'Reset');
  const traffic = h('strong');
  const servers = h('div', { class: 'hs-nodes' });
  const database = h('strong');
  const status = h('div', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  body.replaceChildren(h('div', { class: 'hs' },
    h('div', { class: 'hs-fields' }, ...fields.map(f => f.el)),
    h('div', { class: 'hs-flow' }, traffic, h('span', {}, '↓ Load balancer ↓'), servers, h('span', {}, '↓ Shared database ↓'), database),
    h('div', { class: 'lec-controls' }, toggle, reset), status));

  function render() {
    for (const f of fields) f.count.textContent = f.input.value;
    const [requests, n, limit] = fields.map(f => Number(f.input.value));
    const { active, app, served, rejected } = capacity(requests, n, limit, failed);
    toggle.textContent = failed ? 'Restore server' : 'Take one server offline';
    traffic.textContent = requests + ' requests/s';
    servers.replaceChildren(...Array.from({ length: n }, (_, i) =>
      h('span', { class: i >= active ? 'hs-down' : '' }, 'App ' + (i + 1),
        h('b', {}, i >= active ? 'Offline' : '250/s'))));
    database.textContent = served + ' of ' + limit + ' queries/s';
    const reason = app === limit ? 'Both tiers are at capacity.' : app < limit ?
      (active ? 'The app tier is full. Add a server.' : 'No app servers are online.') :
      'The database is full. More app servers alone cannot help.';
    status.textContent = served + ' served/s · ' + rejected + ' rejected/s. ' +
      (rejected ? reason : 'All requests fit. Spare capacity: ' + (Math.min(app, limit) - served) + '/s.');
  }
  render();
}
