import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HERO_TOPICS } from '../lib/markdown/lectureMotifs.js';

// A lecture's colour (lecture-hue.css) is text on its own tint and the fill behind white or ink text, so each must stay readable (4.5:1) in every theme, and
// every colour a topic names must be written out three times (light, dark by the system, dark by choice) the way areas.css writes its own.
const dir = path.dirname(fileURLToPath(import.meta.url));
const hueCss = fs.readFileSync(path.join(dir, 'lecture-hue.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(path.join(dir, 'tokens.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const channel = (c) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * channel(n >> 16) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}
const contrast = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
const mix = (a, b, share) => {
  const [x, y] = [parseInt(a.slice(1), 16), parseInt(b.slice(1), 16)];
  const channel = (shift) => Math.round(((x >> shift) & 255) * share + ((y >> shift) & 255) * (1 - share));
  return '#' + [16, 8, 0].map((shift) => channel(shift).toString(16).padStart(2, '0')).join('');
};
const full = (hex) => (hex.length === 4 ? '#' + [...hex.slice(1)].map((c) => c + c).join('') : hex);

// --bg-raised in the light theme (the first one written) and in the dark one (the last).
const raised = [...tokens.matchAll(/--bg-raised:\s*(#[0-9a-f]{6})/gi)].map((m) => m[1]);
const surfaces = { light: raised[0], dark: raised[raised.length - 1] };

/** The colours of each topic's rule, by theme: { light: {bits: [area, areaFg]}, auto: ..., dark: ... }. */
function huesBy() {
  const out = { light: {}, auto: {}, dark: {} };
  for (const [, prefix, topic, area, fg] of hueCss.matchAll(/(html\[data-theme="(?:auto|dark)"\]\s+)?body\[data-area\]:has\(\.lec-hero\[data-hue="([a-z]+)"\]\)\s*\{\s*--area:\s*(#[0-9a-f]{3,6});\s*--area-fg:\s*(#[0-9a-f]{3,6});\s*\}/gi)) {
    const theme = !prefix ? 'light' : prefix.includes('"auto"') ? 'auto' : 'dark';
    out[theme][topic] = [full(area), full(fg)];
  }
  return out;
}

const topics = [...new Set(Object.values(HERO_TOPICS).map((t) => t.hue))];

test('every colour a topic names is written for light, for a dark system and for a dark choice, and the two dark copies agree', () => {
  const by = huesBy();
  for (const theme of ['light', 'auto', 'dark']) assert.deepEqual(Object.keys(by[theme]).sort(), [...topics].sort(), `${theme} has every colour`);
  assert.deepEqual(by.auto, by.dark, 'follow-the-system and explicit dark say the same thing');
});

test('a lecture colour is readable as text on its own 12% tint, and the text on a fill of it, in light and in dark', () => {
  const by = huesBy();
  for (const theme of ['light', 'dark']) {
    for (const topic of topics) {
      const [area, fg] = by[theme][topic];
      const surface = surfaces[theme];
      const tint = mix(area, surface, 0.12);
      assert.ok(contrast(area, surface) >= 4.5, `${theme} ${topic}: ${area} on the card is ${contrast(area, surface).toFixed(2)}:1`);
      assert.ok(contrast(area, tint) >= 4.5, `${theme} ${topic}: ${area} on its tint is ${contrast(area, tint).toFixed(2)}:1`);
      assert.ok(contrast(fg, area) >= 4.5, `${theme} ${topic}: ${fg} on ${area} is ${contrast(fg, area).toFixed(2)}:1`);
    }
  }
});
