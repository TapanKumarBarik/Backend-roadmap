import { h } from '../dom.js';

/** Interactive CAP Theorem partition simulator (CP vs AP under network split). */
export function mount(body) {
  let partitioned = false;
  let mode = 'CP';
  let nodeA = 100;
  let nodeB = 100;
  let log = 'System healthy. Both Node A and Node B hold balance = 100.';

  const netBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => {
    partitioned = !partitioned;
    if (!partitioned) {
      nodeB = nodeA;
      log = `Partition healed! Nodes synchronized to balance = ${nodeA}.`;
    } else {
      log = 'Network partition active! Node A and Node B cannot reach each other.';
    }
    refresh();
  } });

  const cpBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { mode = 'CP'; refresh(); } }, 'CP (Consistency)');
  const apBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { mode = 'AP'; refresh(); } }, 'AP (Availability)');

  const writeABtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => {
    if (!partitioned) {
      nodeA += 50;
      nodeB = nodeA;
      log = `Write +50 to Node A replicated to Node B. Both = ${nodeA}.`;
    } else if (mode === 'CP') {
      log = 'CP rejected write +50 on Node A (503 Quorum Unavailable) to prevent split-brain.';
    } else {
      nodeA += 50;
      log = `AP accepted write +50 on Node A (Node A = ${nodeA}), while Node B stays stale at ${nodeB}!`;
    }
    refresh();
  } }, 'Write +50 -> Node A');

  const readBBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => {
    if (!partitioned) {
      log = `Read from Node B -> ${nodeB} (consistent).`;
    } else if (mode === 'CP') {
      log = 'CP rejected read on partitioned Node B (cannot guarantee linearizability).';
    } else {
      log = `AP served read from Node B -> ${nodeB} (available, may be stale vs Node A = ${nodeA}).`;
    }
    refresh();
  } }, 'Read <- Node B');

  const stateEl = h('p', { style: 'font-weight:700;margin:0 0 6px;font-family:var(--font-mono,monospace)' });
  const logEl = h('p', { style: 'margin:0', 'aria-live': 'polite' });

  function refresh() {
    netBtn.textContent = partitioned ? 'Heal Partition' : 'Cut Network (Partition)';
    netBtn.setAttribute('aria-pressed', String(partitioned));
    cpBtn.setAttribute('aria-pressed', String(mode === 'CP'));
    apBtn.setAttribute('aria-pressed', String(mode === 'AP'));
    stateEl.textContent = `Network: ${partitioned ? 'PARTITIONED' : 'HEALTHY'} | Mode: ${mode} | Node A: ${nodeA} | Node B: ${nodeB}`;
    logEl.textContent = log;
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'CAP mode' }, cpBtn, apBtn),
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Actions' }, netBtn, writeABtn, readBBtn)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      stateEl, logEl
    )
  );
  refresh();
  return null;
}
