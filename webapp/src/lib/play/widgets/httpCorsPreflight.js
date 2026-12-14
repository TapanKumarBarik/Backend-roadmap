import { h } from '../dom.js';

/** Interactive CORS Simple Request vs Preflight (OPTIONS) simulator. */
export function mount(body) {
  let reqType = 'simple';
  let allowOrigin = true;
  let allowAuth = true;

  const simpleBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { reqType = 'simple'; refresh(); } }, 'Simple GET');
  const postBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { reqType = 'preflight'; refresh(); } }, 'POST + JSON + Authorization');
  const origBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { allowOrigin = !allowOrigin; refresh(); } });
  const hdrBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { allowAuth = !allowAuth; refresh(); } });

  const wireEl = h('p', { style: 'margin:0 0 6px;font-family:var(--font-mono,monospace);font-size:0.88em' });
  const resEl = h('p', { style: 'margin:0;font-weight:700', 'aria-live': 'polite' });

  function refresh() {
    simpleBtn.setAttribute('aria-pressed', String(reqType === 'simple'));
    postBtn.setAttribute('aria-pressed', String(reqType === 'preflight'));
    origBtn.textContent = `ACAO Header: ${allowOrigin ? 'ON' : 'MISSING'}`;
    origBtn.setAttribute('aria-pressed', String(allowOrigin));
    hdrBtn.textContent = `Allow Authorization: ${allowAuth ? 'YES' : 'NO'}`;
    hdrBtn.setAttribute('aria-pressed', String(allowAuth));

    if (reqType === 'simple') {
      wireEl.textContent = 'Browser skips OPTIONS -> sends GET /api/catalog directly.';
      resEl.textContent = allowOrigin
        ? 'ALLOWED: Server returns 200 OK + Access-Control-Allow-Origin; JS reads response.'
        : 'BLOCKED BY BROWSER: Server ran GET and returned 200, but JS is blocked from reading body (missing ACAO)!';
    } else {
      wireEl.textContent = 'Browser sends preflight: OPTIONS /api/orders (Access-Control-Request-Headers: authorization, content-type)';
      if (!allowOrigin || !allowAuth) {
        resEl.textContent = `PREFLIGHT FAILED: Missing ${!allowOrigin ? 'Access-Control-Allow-Origin' : 'Authorization in Allow-Headers'} — browser NEVER sends the POST!`;
      } else {
        resEl.textContent = 'PREFLIGHT 204 OK -> Browser sends POST /api/orders -> 201 Created!';
      }
    }
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Request type' }, simpleBtn, postBtn),
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Server CORS headers' }, origBtn, hdrBtn)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      wireEl, resEl
    )
  );
  refresh();
  return null;
}
