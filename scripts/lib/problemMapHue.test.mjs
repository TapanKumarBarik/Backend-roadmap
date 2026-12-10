import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './config.mjs';
import { GROUP_HUES, BLUEPRINT_FILE } from './problemMap.mjs';

// The problem map wears one colour for each part of the program (webapp/src/styles/problem-map.css writes them three times: light, dark by the system, dark by choice; GROUP_HUES says
// which part wears which). Text sits on those colours and on tints of them, so each must stay readable (4.5:1) in both themes; the parts the reader meets side by side must stay apart
// for a reader who sees colour differently; and every group the blueprint names must have a colour, so a new group is not quietly drawn in ink.
const css = fs.readFileSync(path.join(ROOT, 'webapp', 'src', 'styles', 'problem-map.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(path.join(ROOT, 'webapp', 'src', 'styles', 'tokens.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** @param {string} hex */
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
/** @param {number} c */
const linear = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
/** @param {string} hex */
const luminance = (hex) => { const [r, g, b] = rgb(hex).map(linear); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** @param {string} a @param {string} b */
const contrast = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
/** `share` of a over the rest b, as color-mix(in srgb, a share%, b) paints it. @param {string} a @param {string} b @param {number} share */
const mix = (a, b, share) => '#' + rgb(a).map((c, i) => Math.round(c * share + rgb(b)[i] * (1 - share)).toString(16).padStart(2, '0')).join('');

/** The first match of a token is the light theme's, the last is the dark one's (the two dark blocks are held identical by tokens.test.js). @param {string} name */
const token = (name) => { const all = [...tokens.matchAll(new RegExp(`${name}:\\s*(#[0-9a-f]{6})`, 'gi'))].map((m) => m[1]); return { light: all[0], dark: all[all.length - 1] }; };
const surfaces = {
  light: { bg: token('--bg').light, raised: token('--bg-raised').light, fg: token('--fg').light, muted: token('--fg-muted').light, subtle: token('--fg-subtle').light },
  dark: { bg: token('--bg').dark, raised: token('--bg-raised').dark, fg: token('--fg').dark, muted: token('--fg-muted').dark, subtle: token('--fg-subtle').dark }
};

/** #fff as #ffffff. @param {string} hex */
const full = (hex) => (hex.length === 4 ? '#' + [...hex.slice(1)].map((c) => c + c).join('') : hex);

/** The colours of each part, by theme: { light: { dsa: [pm, pmFg] }, auto: ..., dark: ... }. @returns {Record<string, Record<string, string[]>>} */
function huesBy() {
  /** @type {Record<string, Record<string, string[]>>} */
  const out = { light: {}, auto: {}, dark: {} };
  for (const [, prefix, name, pm, fg] of css.matchAll(/(html\[data-theme="(?:auto|dark)"\]\s+)?\.problem-map-page\s+\[data-hue="([a-z]+)"\]\s*\{\s*--pm:\s*(#[0-9a-f]{3,6});\s*--pm-fg:\s*(#[0-9a-f]{3,6});/gi)) {
    out[!prefix ? 'light' : prefix.includes('"auto"') ? 'auto' : 'dark'][name] = [full(pm), full(fg)];
  }
  return out;
}
/** The three difficulty colours (easy, medium, hard), by theme. @returns {Record<string, string[]>} */
function levelsBy() {
  /** @type {Record<string, string[]>} */
  const out = {};
  for (const [, prefix, easy, mid, hard] of css.matchAll(/(html\[data-theme="(?:auto|dark)"\]\s+)?\.problem-map-page\s*\{[^}]*?--lv-easy:\s*(#[0-9a-f]{6});\s*--lv-mid:\s*(#[0-9a-f]{6});\s*--lv-hard:\s*(#[0-9a-f]{6});/gi)) {
    out[!prefix ? 'light' : prefix.includes('"auto"') ? 'auto' : 'dark'] = [easy, mid, hard];
  }
  return out;
}

const names = Object.values(GROUP_HUES);

test('every part of the program that has a colour is written for light, for a dark system and for a dark choice, and the two dark copies agree', () => {
  const by = huesBy();
  for (const theme of ['light', 'auto', 'dark']) assert.deepEqual(Object.keys(by[theme]).sort(), [...names].sort(), `${theme} has every colour, and no other`);
  assert.deepEqual(by.auto, by.dark, 'follow-the-system and explicit dark say the same thing');
  const levels = levelsBy();
  assert.deepEqual(Object.keys(levels).sort(), ['auto', 'dark', 'light'], 'the difficulty colours are written three times too');
  assert.deepEqual(levels.auto, levels.dark);
});

test('every group the blueprint names has a colour, and no two groups share one', () => {
  const blueprint = JSON.parse(fs.readFileSync(BLUEPRINT_FILE, 'utf8'));
  const groups = [...new Set(blueprint.tracks.map((/** @type {{ group: string }} */ t) => t.group))];
  assert.ok(groups.length >= 2);
  for (const group of groups) assert.ok(GROUP_HUES[group], `the group "${group}" needs a colour in GROUP_HUES and in problem-map.css`);
  assert.equal(new Set(names).size, names.length, 'a colour for each group of its own');
});

test('a colour is readable as text on every surface it sits on, and the text on a fill of it, in light and in dark', () => {
  const by = huesBy();
  for (const theme of /** @type {const} */ (['light', 'dark'])) {
    const s = surfaces[theme];
    for (const name of names) {
      const [pm, fg] = by[theme][name];
      // the page, a card, a card under the pointer (12%), the notes panel (6%), an on-the-site row (13% at its strongest), a chip (12%)
      for (const [where, ground] of /** @type {[string, string][]} */ ([['the page', s.bg], ['a card', s.raised], ['a hovered card', mix(pm, s.raised, 0.12)], ['a row on the site', mix(pm, s.bg, 0.13)], ['a chip', mix(pm, s.raised, 0.12)]])) {
        assert.ok(contrast(pm, ground) >= 4.5, `${theme} ${name}: ${pm} on ${where} is ${contrast(pm, ground).toFixed(2)}:1`);
      }
      assert.ok(contrast(fg, pm) >= 4.5, `${theme} ${name}: ${fg} on a fill of ${pm} is ${contrast(fg, pm).toFixed(2)}:1`);
      // the small grey text sits on tints too: a block's own line is the darker grey (--fg-muted) on the 12% of a hovered block, the rest is --fg-subtle on the 6% of a block or notes panel, or --fg-muted on the 10% of a note and a hovered link and the 13% of a row on the site
      const greys = /** @type {[string, string, string][]} */ ([
        ['the line of a hovered block', s.muted, mix(pm, s.raised, 0.12)],
        ['a block and the notes panel', s.subtle, mix(pm, s.raised, 0.06)],
        ['a filter note and a hovered pager link', s.muted, mix(pm, s.bg, 0.1)],
        ['the meta line of a row on the site', s.muted, mix(pm, s.bg, 0.13)]
      ]);
      for (const [where, grey, ground] of greys) assert.ok(contrast(grey, ground) >= 4.5, `${theme} ${name}: grey text on ${where} is ${contrast(grey, ground).toFixed(2)}:1`);
      assert.ok(contrast(s.fg, mix(pm, s.raised, 0.12)) >= 4.5, `${theme} ${name}: ink on the tint`);
    }
    for (const [i, level] of levelsBy()[theme].entries()) {
      assert.ok(contrast(level, mix(level, s.raised, 0.1)) >= 4.5, `${theme} difficulty colour ${i} (${level}) on its own 10% chip tint is ${contrast(level, mix(level, s.raised, 0.1)).toFixed(2)}:1`);
    }
  }
});

// Parts that follow each other down the page and sit side by side in the row of links must not look alike to a reader with colour blindness: OKLab distance x 100 under Machado's
// (2009) simulations, at least 8 (the floor below which a pair is only safe with a second cue, and each part always carries its name).
const MACHADO = {
  normal: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]]
};
/** @param {number[][]} m @param {string} hex */
function seen(m, hex) {
  const v = rgb(hex).map(linear);
  const [r, g, b] = m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const mm = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * mm - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * mm + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * mm - 0.808675766 * s];
}
test('parts of the program next to each other stay apart for every kind of colour vision, in light and in dark', () => {
  const by = huesBy();
  const order = Object.values(GROUP_HUES); // the program's order
  for (const theme of /** @type {const} */ (['light', 'dark'])) {
    for (let i = 1; i < order.length; i += 1) {
      for (const [kind, m] of Object.entries(MACHADO)) {
        const [a, b] = [seen(m, by[theme][order[i - 1]][0]), seen(m, by[theme][order[i]][0])];
        const distance = 100 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        assert.ok(distance >= 8, `${theme} ${order[i - 1]} next to ${order[i]} is ${distance.toFixed(1)} apart for ${kind} vision`);
      }
    }
  }
});
