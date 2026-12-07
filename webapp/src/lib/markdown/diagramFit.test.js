import test from 'node:test';
import assert from 'node:assert/strict';
import { DIAGRAMS } from '../../config/diagrams.js';
import {
  readableWidth, isSideways, topDown, isTopDown, leftToRight, otherDirection, placeInBox, preferOtherDirection, viewBoxSize, parseColor, hueAndSaturation, regionTint, stepZoom, fitZoom, openingZoom,
  over, luminance, contrastRatio, inkFor, boxActors
} from './diagramFit.js';

test('a diagram keeps the width at which its smallest text is the minimum size, and never more than its own width', () => {
  assert.equal(readableWidth(3608, 12, 12), 3608); // the transformer lesson's sequence diagram: its 12px text cannot shrink at all
  assert.equal(readableWidth(1435, 16, 12), 1435 * 0.75); // 16px labels may shrink to three quarters
  assert.equal(readableWidth(400, 24, 12), 200);
  assert.equal(readableWidth(500, 0, 12), 500); // no text measured: its own width
  assert.equal(readableWidth(0, 12, 12), 0);
});

test('a sideways flowchart is recognised, and turned top to bottom on its first line only', () => {
  assert.ok(isSideways('flowchart LR\n  A --> B'));
  assert.ok(isSideways('%% a comment\ngraph RL\n  A --> B'));
  assert.ok(!isSideways('flowchart TD\n  A --> B'));
  assert.ok(!isSideways('sequenceDiagram\n  A->>B: LR'));
  assert.equal(topDown('flowchart LR\n  subgraph S\n    direction LR\n    A --> B\n  end'), 'flowchart TD\n  subgraph S\n    direction LR\n    A --> B\n  end');
  assert.equal(topDown('flowchart TD\n  A --> B'), 'flowchart TD\n  A --> B');
});

test('the size is read from the viewBox mermaid writes', () => {
  assert.deepEqual(viewBoxSize('<svg id="m" width="100%" viewBox="-8 -8 3608.5 760" style="max-width: 3608.5px;">'), { width: 3608.5, height: 760 });
  assert.equal(viewBoxSize('<svg width="10">'), null);
});

test('a top-to-bottom flowchart is recognised, and turned left to right on its first line only; BT and other diagrams are left alone', () => {
  assert.ok(isTopDown('flowchart TD\n  A --> B'));
  assert.ok(isTopDown('%% a comment\ngraph TB\n  A --> B'));
  assert.ok(!isTopDown('flowchart LR\n  A --> B'));
  assert.ok(!isTopDown('flowchart BT\n  A --> B'));
  assert.ok(!isTopDown('sequenceDiagram\n  A->>B: TD'));
  assert.equal(leftToRight('flowchart TD\n  subgraph S\n    direction TB\n    A --> B\n  end'), 'flowchart LR\n  subgraph S\n    direction TB\n    A --> B\n  end');
  assert.equal(otherDirection('flowchart LR\n  A --> B'), 'flowchart TD\n  A --> B');
  assert.equal(otherDirection('flowchart TD\n  A --> B'), 'flowchart LR\n  A --> B');
  assert.equal(otherDirection('flowchart BT\n  A --> B'), null);
  assert.equal(otherDirection('sequenceDiagram\n  A->>B: hi'), null);
});

test('a drawing is placed to fit its box, no larger than grow times its own size and no smaller than its text allows', () => {
  const box = { boxWidth: 1130, boxHeight: 700, grow: 1.5 };
  assert.deepEqual(placeInBox({ width: 679, height: 940, ...box }), { scale: 700 / 940, sideways: false }); // too tall: shrunk to the box's height
  assert.deepEqual(placeInBox({ width: 400, height: 300, ...box }), { scale: 1.5, sideways: false }); // small: grown, not more
  assert.deepEqual(placeInBox({ width: 465, height: 1506, ...box, floor: 1 }), { scale: 1, sideways: false }); // text cannot shrink: its own size, and it runs down the page
  assert.equal(placeInBox({ width: 3000, height: 300, ...box, floor: 0.75 }).sideways, true); // wider than the box at readable size: it scrolls sideways
  assert.deepEqual(placeInBox({ width: 0, height: 0, ...box }), { scale: 1.5, sideways: false });
});

test('a flowchart is turned only when the other way fills its room clearly better, or stops it scrolling sideways', () => {
  const room = { boxWidth: 1130, boxHeight: 700, floor: 0.75, grow: 1.5, gain: 1.2 };
  // the Redis list: 679 x 940 down (shrunk to 0.74); 1000 x 330 across fits at 1.13
  assert.equal(preferOtherDirection({ first: { width: 679, height: 940 }, other: { width: 1000, height: 330 }, ...room }), true);
  // the author's direction fits at its own size or larger; the other is only a little larger: it stays
  assert.equal(preferOtherDirection({ first: { width: 600, height: 300 }, other: { width: 500, height: 280 }, ...room }), false);
  // a sideways drawing that scrolls (5028 wide) against one that does not: turned, even if it is not larger
  assert.equal(preferOtherDirection({ first: { width: 5028, height: 200 }, other: { width: 600, height: 4000 }, ...room }), true);
  // the other way is wider still: it stays
  assert.equal(preferOtherDirection({ first: { width: 5028, height: 200 }, other: { width: 6000, height: 300 }, ...room }), false);
  assert.equal(preferOtherDirection({ first: { width: 5028, height: 200 }, other: null, ...room }), false);
});

test('colours are read from rgb(), rgba() and hex; anything else is left alone', () => {
  assert.deepEqual(parseColor('rgb(30, 20, 20)'), { r: 30, g: 20, b: 20, a: 1 });
  assert.deepEqual(parseColor('rgba(0, 0, 255, .1)'), { r: 0, g: 0, b: 255, a: 0.1 });
  assert.deepEqual(parseColor('rgba(0, 0, 255, 50%)'), { r: 0, g: 0, b: 255, a: 0.5 });
  assert.deepEqual(parseColor('#f0f8ff'), { r: 240, g: 248, b: 255, a: 1 });
  assert.deepEqual(parseColor('#abc'), { r: 170, g: 187, b: 204, a: 1 });
  assert.equal(parseColor('aliceblue'), null);
  assert.equal(parseColor(''), null);
});

test('contrast follows WCAG: black on white is 21, a colour against itself is 1', () => {
  const white = parseColor('#ffffff');
  const black = parseColor('#000000');
  assert.equal(luminance(white), 1);
  assert.equal(luminance(black), 0);
  assert.equal(contrastRatio(black, white), 21);
  assert.equal(contrastRatio(white, black), 21);
  assert.equal(contrastRatio(white, white), 1);
  assert.deepEqual(over({ r: 0, g: 0, b: 0, a: 0.5 }, white), { r: 128, g: 128, b: 128, a: 1 });
});

test('a label keeps its ink when it reads, and otherwise takes the ink that reads better on the author\'s fill', () => {
  const lightThemeInk = parseColor('#16181c');
  const darkThemeInk = parseColor('#e7eaee');
  // The transformer lesson's dark red node (fill:#4a1515) under the light theme's dark ink: unreadable, so light ink.
  assert.equal(inkFor(parseColor('#4a1515'), lightThemeInk, DIAGRAMS), DIAGRAMS.lightInk);
  // The most common pastel (fill:#e8f5e9) under the dark theme's light ink: unreadable, so dark ink.
  assert.equal(inkFor(parseColor('#e8f5e9'), darkThemeInk, DIAGRAMS), DIAGRAMS.darkInk);
  // The same pastel under the light theme's ink reads already: no change.
  assert.equal(inkFor(parseColor('#e8f5e9'), lightThemeInk, DIAGRAMS), null);
  // A saturated blue (fill:#3b82f6): dark ink has 4.8:1 against it, white 3.7:1, so dark.
  assert.equal(inkFor(parseColor('#3b82f6'), darkThemeInk, DIAGRAMS), DIAGRAMS.darkInk);
});

test('hue and saturation follow HSL', () => {
  assert.deepEqual(hueAndSaturation({ r: 255, g: 0, b: 0 }), { hue: 0, saturation: 1 });
  assert.equal(hueAndSaturation({ r: 0, g: 255, b: 0 }).hue, 120);
  assert.equal(hueAndSaturation({ r: 0, g: 0, b: 255 }).hue, 240);
  assert.equal(hueAndSaturation({ r: 128, g: 128, b: 128 }).saturation, 0);
});

test('a region keeps its hue and takes the lightness of the theme on screen, so text over it stays readable', () => {
  // The two regions of the transformer lesson, written near-black: reddish and greenish.
  assert.equal(regionTint('rgb(30, 20, 20)', false, DIAGRAMS), 'hsl(0, 62%, 94%)');
  assert.equal(regionTint('rgb(20, 30, 20)', false, DIAGRAMS), 'hsl(120, 62%, 94%)');
  assert.equal(regionTint('rgb(20, 30, 20)', true, DIAGRAMS), 'hsl(120, 28%, 19%)');
  // The most common one, written near-white (aliceblue), in the dark theme.
  assert.equal(regionTint('rgb(240, 248, 255)', true, DIAGRAMS), 'hsl(208, 28%, 19%)');
  // A grey stays grey.
  assert.equal(regionTint('rgb(128, 128, 128)', false, DIAGRAMS), 'hsl(0, 0%, 94%)');
  assert.equal(regionTint('papayawhip', false, DIAGRAMS), null);
});

test('zoom steps multiply and stay within bounds', () => {
  const zoom = DIAGRAMS.zoom;
  assert.equal(stepZoom(1, 1, zoom), 1.25);
  assert.equal(stepZoom(1, -1, zoom), 0.8);
  assert.equal(stepZoom(zoom.max, 1, zoom), zoom.max);
  assert.equal(stepZoom(zoom.min, -1, zoom), zoom.min);
});

test('the full-screen view opens on the whole diagram when that is readable, and at a readable size when it is not', () => {
  const common = { viewWidth: 1800, viewHeight: 900, minTextPx: 12, zoom: DIAGRAMS.zoom };
  // A small diagram is not blown up past its own size.
  assert.equal(openingZoom({ ...common, naturalWidth: 600, naturalHeight: 300, smallestFontPx: 16 }), 1);
  // A wide one whose 16px labels can shrink to 0.75 and still fit: the whole of it.
  assert.equal(openingZoom({ ...common, naturalWidth: 2000, naturalHeight: 600, smallestFontPx: 16 }), 0.9);
  // The 3,608px sequence diagram with 12px text: it cannot fit readably, so it opens at its own size.
  assert.equal(openingZoom({ ...common, naturalWidth: 3608, naturalHeight: 760, smallestFontPx: 12 }), 1);
  assert.equal(fitZoom({ naturalWidth: 3608, naturalHeight: 760, viewWidth: 1800, viewHeight: 900 }), 1800 / 3608);
});

test('an actor whose name wrapped is declared as a box, and nothing else about the diagram changes', () => {
  const source = [
    'sequenceDiagram',
    '    actor Crawler as Google Web Accelerator / Browser Prefetcher',
    '    actor C as Client',
    '    participant G as Gateway',
    '    create actor D as A Person Created Half Way Down',
    '    Note over Crawler: the crawler actor prefetches',
    '    Crawler->>G: GET /actor Crawler'
  ].join('\n');
  const boxed = boxActors(source, ['Crawler', 'D']).split('\n');
  assert.equal(boxed[1], '    participant Crawler as Google Web Accelerator / Browser Prefetcher', 'the label stays as written');
  assert.equal(boxed[2], '    actor C as Client', 'an actor that was not named stays a figure');
  assert.equal(boxed[3], '    participant G as Gateway');
  assert.equal(boxed[4], '    create participant D as A Person Created Half Way Down', 'a created actor is boxed too');
  assert.equal(boxed[5], '    Note over Crawler: the crawler actor prefetches', 'words in a note or a message are not touched');
  assert.equal(boxed[6], '    Crawler->>G: GET /actor Crawler');
  assert.equal(boxActors(source, []), source, 'nothing to box returns the same text');
  assert.equal(boxActors('%% a comment\nsequenceDiagram\n  actor A as Some Long Name Here', ['A']), '%% a comment\nsequenceDiagram\n  participant A as Some Long Name Here', 'a comment before the first line is allowed');
  assert.equal(boxActors('flowchart LR\n  actor A', ['A']), 'flowchart LR\n  actor A', 'only sequence diagrams are changed');
  // 734 lines of a lesson with Windows line endings each end in \r, which a "." in the pattern would stop at.
  assert.equal(boxActors('sequenceDiagram\r\n    actor Q as Job Worker (30s Timeout)\r\n    Q->>Q: go\r\n', ['Q']), 'sequenceDiagram\r\n    participant Q as Job Worker (30s Timeout)\r\n    Q->>Q: go\r\n', 'Windows line endings are kept and do not stop the change');
});
