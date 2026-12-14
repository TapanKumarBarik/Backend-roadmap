import { h } from '../dom.js';

const STEPS = [
  {
    label: 'T = 0s (Cold Fetch)',
    wire: 'GET /products/42 -> Origin returns 200 OK | Cache-Control: public, max-age=60 | ETag: "v1"',
    note: 'Browser stores the 48 KB JSON response in local cache with a 60-second freshness lifetime.'
  },
  {
    label: 'T = 30s (Fresh Hit)',
    wire: 'GET /products/42 -> 200 OK (from disk/memory cache, 0 network bytes, 0 ms)',
    note: 'Age (30s) < max-age (60s): browser serves locally without contacting the server at all.'
  },
  {
    label: 'T = 75s (Unchanged -> 304)',
    wire: 'GET /products/42 + If-None-Match: "v1" -> Origin returns 304 Not Modified (0-byte body)',
    note: 'Cache expired, so browser revalidates with ETag. Origin skips sending 48 KB and resets max-age=60!'
  },
  {
    label: 'T = 75s (Updated -> 200)',
    wire: 'GET /products/42 + If-None-Match: "v1" -> Origin returns 200 OK | ETag: "v2" (new 48 KB body)',
    note: 'Resource changed on origin ("v1" != "v2"), so origin sends the full updated payload.'
  }
];

/** Interactive HTTP Cache-Control + ETag / 304 revalidation stepper. */
export function mount(body) {
  let idx = 0;

  const btns = STEPS.map((s, i) =>
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { idx = i; refresh(); } }, s.label)
  );

  const wireEl = h('p', { style: 'margin:0 0 6px;font-family:var(--font-mono,monospace);font-size:0.88em' });
  const noteEl = h('p', { style: 'margin:0;font-weight:600', 'aria-live': 'polite' });

  function refresh() {
    const s = STEPS[idx];
    btns.forEach((b, i) => b.setAttribute('aria-pressed', String(i === idx)));
    wireEl.textContent = s.wire;
    noteEl.textContent = s.note;
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Cache timeline' }, ...btns)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      wireEl, noteEl
    )
  );
  refresh();
  return null;
}
