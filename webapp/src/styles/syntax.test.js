import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// The colours of code (syntax.css) sit on the two surfaces code is drawn on, --bg-sunken (a block, the editor) and --bg-raised, in the light theme and in the dark one. Each must stay readable
// (4.5:1) on both, the colours must be written for light, for a dark system and for a dark choice (the two dark copies say the same), and every colour a rule uses must be one that is defined.
const dir = path.dirname(fileURLToPath(import.meta.url));
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const syntax = strip(fs.readFileSync(path.join(dir, 'syntax.css'), 'utf8'));
const tokens = strip(fs.readFileSync(path.join(dir, 'tokens.css'), 'utf8'));

/** @param {string} hex */
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
/** @param {number} c */
const linear = (c) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
/** @param {string} hex */
const luminance = (hex) => { const [r, g, b] = rgb(hex).map(linear); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** @param {string} a @param {string} b */
const contrast = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

/** The first match of a surface token is the light theme's, the last is the dark one's (tokens.test.js holds the two dark blocks identical). @param {string} name */
const surface = (name) => { const all = [...tokens.matchAll(new RegExp(`${name}:\\s*(#[0-9a-f]{6})`, 'gi'))].map((m) => m[1]); return { light: all[0], dark: all[all.length - 1] }; };
const surfaces = { 'a block and the editor': surface('--bg-sunken'), 'a raised card': surface('--bg-raised') };

/** The --syn-* colours in each of the three blocks. @returns {Record<'light' | 'auto' | 'dark', Record<string, string>>} */
function palettes() {
  /** @type {Record<'light' | 'auto' | 'dark', Record<string, string>>} */
  const out = { light: {}, auto: {}, dark: {} };
  for (const [, selector, body] of syntax.matchAll(/([^{}]+)\{([^{}]*--syn-[^{}]*)\}/g)) {
    const which = /data-theme="auto"/.test(selector) ? 'auto' : /data-theme="dark"/.test(selector) ? 'dark' : /:root/.test(selector) ? 'light' : null;
    if (!which) continue;
    for (const [, name, value] of body.matchAll(/(--syn-[a-z-]+):\s*(#[0-9a-f]{6})\s*;/gi)) out[which][name] = value.toLowerCase();
  }
  return out;
}

test('every colour of code is written for light, for a dark system and for a dark choice, and the two dark copies agree', () => {
  const p = palettes();
  const names = Object.keys(p.light).sort();
  assert.ok(names.length >= 12, 'the twelve colours of the palette');
  assert.deepEqual(Object.keys(p.auto).sort(), names, 'a dark system has every colour');
  assert.deepEqual(Object.keys(p.dark).sort(), names, 'a dark choice has every colour');
  assert.deepEqual(p.auto, p.dark, 'follow-the-system and explicit dark say the same thing');
});

test('every colour of code is readable (4.5:1) on both surfaces code is drawn on, in light and in dark', () => {
  const p = palettes();
  for (const [theme, set] of /** @type {const} */ ([['light', p.light], ['dark', p.dark]])) {
    for (const [name, colour] of Object.entries(set)) {
      for (const [where, s] of Object.entries(surfaces)) {
        const ratio = contrast(colour, s[theme]);
        assert.ok(ratio >= 4.5, `${theme} ${name} ${colour} on ${where} (${s[theme]}) is ${ratio.toFixed(2)}:1`);
      }
    }
  }
});

test('the rules use only colours that are defined, every colour is used, and the kinds of code that fill the real lessons are all coloured', () => {
  const defined = new Set(Object.keys(palettes().light));
  const used = new Set([...syntax.matchAll(/var\((--syn-[a-z-]+)\)/g)].map((m) => m[1]));
  for (const name of used) assert.ok(defined.has(name), `${name} is used but not defined`);
  for (const name of defined) assert.ok(used.has(name), `${name} is defined but no rule uses it`);
  const coloured = new Set([...syntax.matchAll(/\.hljs-([a-z_-]+)/g)].map((m) => m[1]));
  // what the 6,000 code blocks of the curriculum are made of (counted with the site's own highlighter): each kind below is at least 1,000 times in them
  for (const kind of ['keyword', 'string', 'number', 'built_in', 'comment', 'title', 'attr', 'literal', 'params', 'variable', 'subst', 'type', 'property']) {
    assert.ok(coloured.has(kind), `the kind "${kind}" has no colour`);
  }
});
