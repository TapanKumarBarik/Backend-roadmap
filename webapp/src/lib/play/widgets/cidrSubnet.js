import { h } from '../dom.js';

const PREFIXES = [16, 20, 24, 26, 28, 30, 32];

function maskFromPrefix(p) {
  const mask = p === 0 ? 0 : (~0 << (32 - p)) >>> 0;
  return [(mask >>> 24) & 255, (mask >>> 16) & 255, (mask >>> 8) & 255, mask & 255].join('.');
}

/** Interactive CIDR subnetting playground for IPv4 blocks. */
export function mount(body) {
  let prefix = 24;

  const btns = PREFIXES.map((p) =>
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { prefix = p; refresh(); } }, `/${p}`)
  );

  const headEl = h('p', { style: 'font-weight:700;margin:0 0 6px;font-family:var(--font-mono,monospace)' });
  const hostsEl = h('p', { style: 'margin:0 0 4px', 'aria-live': 'polite' });
  const noteEl = h('p', { style: 'margin:0;opacity:0.85;font-size:0.92em' });

  function refresh() {
    btns.forEach((b, i) => b.setAttribute('aria-pressed', String(PREFIXES[i] === prefix)));
    const total = 2 ** (32 - prefix);
    const stdUsable = prefix >= 31 ? (prefix === 32 ? 1 : 2) : total - 2;
    const cloudUsable = total >= 16 ? total - 5 : 0;

    headEl.textContent = `10.0.0.0/${prefix}  |  Subnet Mask: ${maskFromPrefix(prefix)}  |  Total IPs: ${total.toLocaleString()}`;
    hostsEl.textContent = `Standard usable hosts: ${stdUsable.toLocaleString()}  |  Cloud VPC usable (reserves 5): ${cloudUsable.toLocaleString()}`;
    noteEl.textContent = prefix === 32
      ? '/32 matches a single exact host IP (used in firewall rules and /32 loopback routes).'
      : 'Every +1 bit in the prefix halves the number of addresses in the subnet.';
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'CIDR prefix' }, ...btns)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      headEl, hostsEl, noteEl
    )
  );
  refresh();
  return null;
}
