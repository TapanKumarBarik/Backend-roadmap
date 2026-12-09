// A few helpers for building the interactive pieces with plain DOM calls: no framework, so each piece is a small file that loads when a lecture shows it.

const SVG = 'http://www.w3.org/2000/svg';

/** An element: `h('button', { class: 'x', onClick: fn, 'aria-pressed': 'true' }, 'text', child)`. null, undefined and false props and children are skipped. */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key.startsWith('on')) el.addEventListener(key.slice(2).toLowerCase(), value);
    else el.setAttribute(key, value === true ? '' : String(value));
  }
  append(el, children);
  return el;
}

/** An SVG element, built the same way. */
export function s(tag, attrs, ...children) {
  const el = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs || {})) if (value != null && value !== false) el.setAttribute(key, String(value));
  append(el, children);
  return el;
}

function append(el, children) {
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    el.append(typeof child === 'object' && 'nodeType' in child ? child : document.createTextNode(String(child)));
  }
}

/** Makes `value` a whole number between low and high (an input that is empty or not a number becomes `fallback`). */
export function whole(value, low, high, fallback) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || value === '' || value == null) return fallback;
  return Math.min(high, Math.max(low, n));
}

/** True when the reader has asked their system for less motion. */
export const prefersReducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
