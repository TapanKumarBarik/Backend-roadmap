import { h } from '../dom.js';

const WORKLOADS = [
  { id: 'write-heavy', label: 'Write-heavy (90% W / 10% R)' },
  { id: 'balanced', label: 'Balanced (50% W / 50% R)' },
  { id: 'read-heavy', label: 'Read-heavy (10% W / 90% R)' }
];

const COMPACTIONS = [
  { id: 'leveled', label: 'LSM: Leveled (RocksDB)' },
  { id: 'tiered', label: 'LSM: Size-Tiered (Cassandra)' }
];

/** Interactive B-Tree vs. LSM-Tree write/read/space amplification trade-off playground. */
export function mount(body) {
  let workload = 'write-heavy';
  let compaction = 'leveled';

  const wBtns = WORKLOADS.map((w) =>
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { workload = w.id; refresh(); } }, w.label)
  );
  const cBtns = COMPACTIONS.map((c) =>
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { compaction = c.id; refresh(); } }, c.label)
  );

  const btreeEl = h('p', { style: 'margin:0 0 6px;font-family:var(--font-mono,monospace);font-size:0.92em' });
  const lsmEl = h('p', { style: 'margin:0 0 6px;font-family:var(--font-mono,monospace);font-size:0.92em' });
  const verdictEl = h('p', { style: 'margin:0;opacity:0.9;font-size:0.92em', 'aria-live': 'polite' });

  function refresh() {
    wBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(WORKLOADS[i].id === workload)));
    cBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(COMPACTIONS[i].id === compaction)));

    const lsmWriteAmp = compaction === 'leveled' ? '10x–30x (background)' : '4x–10x (background)';
    const lsmSpaceAmp = compaction === 'leveled' ? '~1.1x (tight)' : '~2.0x (needs 50% headroom)';
    const lsmReadCost = compaction === 'leveled' ? '1 Bloom + <=1 SSTable/level' : 'Checks multiple runs per tier';

    btreeEl.textContent = `B-Tree (PostgreSQL): WAL + random 8 KB page-in-place | Write amp ~10x random IOPS | Read: 3-4 hops (~0.2-1 ms) | Space amp ~1.3x`;
    lsmEl.textContent = `LSM-Tree (${compaction}): MemTable + sequential SSTables | Write amp ${lsmWriteAmp} | Read: ${lsmReadCost} | Space amp ${lsmSpaceAmp}`;

    if (workload === 'write-heavy') {
      verdictEl.textContent = compaction === 'tiered'
        ? 'Winner: Size-Tiered LSM — lowest write amplification and sequential disk appends handle massive ingest spikes.'
        : 'Winner: Leveled LSM — sequential WAL + MemTable absorbs writes cleanly while keeping read tail latency bounded.';
    } else if (workload === 'read-heavy') {
      verdictEl.textContent = 'Winner: B-Tree — predictable single-index lookup without checking multiple SSTable levels or Bloom filter false positives.';
    } else {
      verdictEl.textContent = 'Trade-off: B-Tree wins on predictable point-read p99 and transactions; Leveled LSM wins when write throughput or SSD longevity dominates.';
    }
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Workload profile' }, ...wBtns),
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'LSM compaction strategy' }, ...cBtns)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      btreeEl, lsmEl, verdictEl
    )
  );
  refresh();
  return null;
}
