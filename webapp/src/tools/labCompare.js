// Only read named, public simulator outputs. Never copy user-entered text or terminal contents.
const read = (selector) => document.querySelector(selector)?.textContent.trim() || '—';
const counted = (selector) => () => String(document.querySelectorAll(selector).length);
const metrics = {
  'page-load-latency': { 'First byte': '#ll-first', Loaded: '#ll-loaded', 'Round trips': '#ll-trips' },
  subnet: { Network: '#calc-out dl > :first-child dd', Broadcast: '#calc-out dl > :nth-child(2) dd', 'First host': '#calc-out dl > :nth-child(3) dd' },
  'tcp-congestion': { Delivered: '#tc-delivered', Dropped: '#tc-dropped', Utilisation: '#tc-util' },
  'rate-limiting': { Accepted: '#rl-accepted', Rejected: '#rl-rejected', 'Success rate': '#rl-pct' },
  'websocket-scaling': { Gateways: '#ws-stat-total-nodes', Connections: '#ws-stat-conns-node', Memory: '#ws-stat-total-ram' },
  'consistent-hashing': { Servers: '#hr-nodes-count', Tokens: '#hr-tokens-count', 'Standard deviation': '#hr-stddev' },
  'vector-clocks': Object.fromEntries(['A vs B', 'A vs C', 'B vs C'].map((pair) => [pair, () => {
    const row = [...document.querySelectorAll('#vc-matrix-tbody tr')].find((tr) => tr.cells[0]?.textContent.trim() === pair);
    return row?.cells[3]?.textContent.trim().split(' (')[0] || '—';
  }])),
  'raft-consensus': { Leader: '#raft-stat-leader', Term: '#raft-stat-term', Health: '#raft-stat-active' },
  'event-streaming': { Lag: '#stream-stat-total-lag', 'Log size': '#stream-stat-total-msgs', Consumers: '#stream-stat-consumers' },
  'distributed-transactions': { Protocol: () => read('#distxt-mode-pills .is-active').split(' (')[0], Scenario: () => read('#distxt-scen-pills .is-active').split(' (')[0], Outcome: '#distxt-status-badge' },
  'bloom-filter': { Insertions: '#bf-count', 'Bits set': '#bf-set-count', 'False positives': '#bf-fp' },
  'sql-optimizer': { Plan: '#sql-plan-badge', Cost: '#sql-stat-cost', 'Heap pages': '#sql-stat-heap-pages' },
  'db-isolation': { Scenario: '#dbi-scenarios .is-active', Level: '#dbi-levels .is-active', Result: () => document.querySelector('#dbi-verdict.is-ok') ? 'Prevented' : 'Observed' },
  'caching-strategies': { Step: '#sd-progress', 'Database reads': () => [...document.querySelectorAll('#sd-meters .sd-meter')].find(el => el.textContent.startsWith('DB queries'))?.querySelector('strong').textContent || 'Idle', 'Hit rate': () => [...document.querySelectorAll('#sd-meters .sd-meter')].find(el => /hit rate/i.test(el.textContent))?.querySelector('strong').textContent || 'Idle' },
  'system-design-estimator': { 'Peak QPS': '#est-stat-total-qps', Storage: '#est-stat-replicated-storage', 'Cache RAM': '#est-stat-cache-ram' },
  'lld-studio': { Design: '#lld-preset-pills .is-active', Language: '.lld-lang-tab.is-active', 'Code lines': () => String(read('#lld-code-output').split('\n').length) },
  'auth-playground': { 'Token check': () => read('#jwt-verdict').split(' ')[0], 'Policy decision': () => read('#rbac-verdict').split(' ')[0], 'Tenant match': () => document.getElementById('rbac-stenant').value === document.getElementById('rbac-rtenant').value ? 'Yes' : 'No' },
  'linux-shell': { Mode: '.lx-seg-btn.is-active', Missions: '#lx-score-badge', 'Terminal lines': counted('#lx-term-log > *') },
  'k8s-debugger': { Repairs: '#k8s-score-badge', Running: counted('#k8s-pod-strip .lx-status-pill.is-ok'), Unhealthy: counted('#k8s-pod-strip .lx-status-pill:not(.is-ok)') },
  'incident-debugger': { Errors: '#inc-stat-errors', 'P99 latency': '#inc-stat-p99', Connections: '#inc-stat-conns' }
};

export function mountComparison(lab, nav, panel, el) {
  const button = el('button', { type: 'button', 'aria-expanded': 'false', 'aria-controls': 'lab-comparison' }, 'Compare');
  const capture = el('button', { type: 'button', class: 'mission-capture' }, 'Set baseline');
  const grid = el('div', { id: 'lab-comparison', hidden: '', class: 'mission-compare' });
  const rows = Object.entries(metrics[lab.id]).map(([name, source]) => {
    const before = el('span');
    const now = el('strong');
    const card = el('div', {}, el('small', {}, name), before, ' → ', now);
    grid.append(card);
    return { before, now, card, sample: typeof source === 'function' ? source : () => read(source) };
  });
  function update(reset = false) {
    for (const row of rows) {
      const value = row.sample();
      if (reset) row.before.textContent = value;
      row.now.textContent = value;
      row.card.classList.toggle('changed', row.before.textContent !== value);
    }
  }
  grid.append(capture);
  panel.append(grid);
  nav.insertBefore(button, nav.lastElementChild);
  button.addEventListener('click', () => {
    grid.hidden = !grid.hidden;
    button.setAttribute('aria-expanded', String(!grid.hidden));
    if (!grid.hidden) {
      if (panel.hidden) nav.querySelector('.mission-mode').click();
      update(!rows[0].before.textContent);
    }
  });
  capture.addEventListener('click', () => update(true));
  return () => { if (!grid.hidden) update(); };
}
