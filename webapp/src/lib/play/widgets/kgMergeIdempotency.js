import { h } from '../dom.js';

/** Interactive Cypher MERGE vs CREATE idempotency & over-specified pattern trap. */
export function mount(body) {
  let mode = 'good-merge';
  let runs = 0;
  let nodes = [];

  const createBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => reset('create') }, 'CREATE (No Guard)');
  const badMergeBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => reset('bad-merge') }, 'MERGE {id, name} (Trap)');
  const goodMergeBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => reset('good-merge') }, 'MERGE {id} + ON CREATE/MATCH');
  const runBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: execRun }, 'Run Query (x1)');

  function reset(next) {
    mode = next;
    runs = 0;
    nodes = [];
    refresh();
  }

  function execRun() {
    runs += 1;
    const incomingName = runs === 1 ? 'Ada' : 'Ada Lovelace';
    if (mode === 'create') {
      nodes.push({ id: 1, name: incomingName });
    } else if (mode === 'bad-merge') {
      const hit = nodes.find((n) => n.id === 1 && n.name === incomingName);
      if (!hit) nodes.push({ id: 1, name: incomingName });
    } else {
      const hit = nodes.find((n) => n.id === 1);
      if (!hit) nodes.push({ id: 1, name: incomingName, status: 'ON CREATE' });
      else { hit.name = incomingName; hit.status = 'ON MATCH'; }
    }
    refresh();
  }

  const queryEl = h('p', { style: 'margin:0 0 6px;font-family:var(--font-mono,monospace);font-size:0.88em' });
  const graphEl = h('p', { style: 'margin:0 0 4px;font-weight:700;font-family:var(--font-mono,monospace)' });
  const noteEl = h('p', { style: 'margin:0', 'aria-live': 'polite' });

  function refresh() {
    createBtn.setAttribute('aria-pressed', String(mode === 'create'));
    badMergeBtn.setAttribute('aria-pressed', String(mode === 'bad-merge'));
    goodMergeBtn.setAttribute('aria-pressed', String(mode === 'good-merge'));
    runBtn.textContent = runs === 0 ? 'Run #1 (name="Ada")' : `Run #${runs + 1} (name="Ada Lovelace")`;

    if (mode === 'create') {
      queryEl.textContent = 'CREATE (:Author {id: 1, name: $name})';
    } else if (mode === 'bad-merge') {
      queryEl.textContent = 'MERGE (:Author {id: 1, name: $name})';
    } else {
      queryEl.textContent = 'MERGE (a:Author {id: 1}) ON CREATE SET a.name=$name ON MATCH SET a.name=$name';
    }

    graphEl.textContent = `Nodes in DB (${nodes.length}): ` + (nodes.length ? nodes.map((n) => `{id:${n.id}, name:"${n.name}"}`).join(' , ') : '[empty]');
    if (runs >= 2 && nodes.length > 1) {
      noteEl.textContent = `DUPLICATE BUG: ${nodes.length} nodes exist for id=1! Never put mutable attributes inside MERGE's pattern.`;
    } else if (runs >= 1) {
      noteEl.textContent = 'IDEMPOTENT: Exactly 1 node for id=1; re-running updates name safely via ON MATCH SET.';
    } else {
      noteEl.textContent = 'Click Run #1, then Run #2 (with updated name) to test idempotency.';
    }
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Write pattern' }, createBtn, badMergeBtn, goodMergeBtn),
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Execute' }, runBtn)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      queryEl, graphEl, noteEl
    )
  );
  refresh();
  return null;
}
