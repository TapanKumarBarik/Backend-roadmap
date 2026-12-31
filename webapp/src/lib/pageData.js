// Only the initial document can supply data. SPA navigation falls back to the normal API.
export function pageData(id) {
  if (typeof document === 'undefined') return null;
  const node = document.getElementById(id);
  if (node?.getAttribute('type') !== 'application/json') return null;
  try { return JSON.parse(node.textContent); } catch { return null; }
}
