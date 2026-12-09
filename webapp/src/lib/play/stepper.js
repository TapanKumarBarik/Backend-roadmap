import { h } from './dom.js';
import { PLAY } from '../../config/play.js';

/**
 * The bar and the caption under a step-through, and the stage above them that the piece draws on. The piece says how to draw a step (`render(i, stage)`: change the
 * stage's own elements, never rebuild them) and what to say about it (`caption(i)`); this keeps the position and the buttons: Back, Next, Auto-play, a slider to
 * jump, and the arrow keys when the stage has focus. Appends to `host`, and shows step 0 at once (so `build` has to make the stage first).
 *
 * @param {HTMLElement} host
 * @param {{ label: string, unit: string, count: number, autoPlayMs?: number, build?: (stage: HTMLElement) => void, render: (i: number, stage: HTMLElement) => void, caption: (i: number) => string }} options
 */
export function createStepper(host, { label, unit, count, autoPlayMs = 1600, build, render, caption }) {
  const T = PLAY.step;
  let total = Math.max(1, count);
  let index = 0;
  let timer = null;

  const stage = h('div', { class: 'lec-step__stage', tabindex: '0', role: 'group', 'aria-label': `${label}. ${T.stage}` });
  const back = h('button', { type: 'button', class: 'ui-btn ui-btn--ghost lec-step__btn' }, `← ${T.back}`);
  const next = h('button', { type: 'button', class: 'ui-btn ui-btn--primary lec-step__btn' }, `${T.next} →`);
  const play = h('button', { type: 'button', class: 'ui-btn ui-btn--ghost lec-step__btn' });
  const range = h('input', { type: 'range', class: 'lec-step__range', min: '0', max: String(total - 1), value: '0', step: '1', 'aria-label': unit });
  const position = h('span', { class: 'lec-step__pos' });
  const words = h('p', { class: 'lec-step__caption', 'aria-live': 'polite' });
  const bar = h('div', { class: 'lec-step__bar' }, h('div', { class: 'lec-step__buttons' }, back, next, play), range, position);
  host.append(stage, bar, words);
  if (build) build(stage); // the piece makes what `render` will change

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
    play.textContent = index >= total - 1 && total > 1 ? `↺ ${T.again}` : `▶ ${T.play}`;
    play.setAttribute('aria-pressed', 'false');
  }

  function go(i) {
    index = Math.min(total - 1, Math.max(0, i));
    range.value = String(index);
    range.setAttribute('aria-valuetext', T.position(unit, index, total - 1)); // step 0 is the start, so "Pass 6 of 100" is the sixth pass
    position.textContent = T.position(unit, index, total - 1);
    back.disabled = index === 0;
    next.disabled = index >= total - 1;
    render(index, stage);
    words.textContent = caption(index);
    if (index >= total - 1) stop();
  }

  function start() {
    if (total < 2) return;
    if (index >= total - 1) go(0);
    play.textContent = `❚❚ ${T.pause}`;
    play.setAttribute('aria-pressed', 'true');
    timer = setInterval(() => {
      if (!host.isConnected) stop();
      else go(index + 1);
    }, autoPlayMs);
  }

  back.addEventListener('click', () => { stop(); go(index - 1); });
  next.addEventListener('click', () => { stop(); go(index + 1); });
  play.addEventListener('click', () => (timer ? stop() : start()));
  range.addEventListener('input', () => { stop(); go(Number(range.value)); });
  stage.addEventListener('keydown', (event) => {
    const keys = { ArrowRight: () => go(index + 1), ArrowDown: () => go(index + 1), ArrowLeft: () => go(index - 1), ArrowUp: () => go(index - 1), Home: () => go(0), End: () => go(total - 1) };
    if (keys[event.key]) { event.preventDefault(); stop(); keys[event.key](); }
    else if (event.key === ' ') { event.preventDefault(); if (timer) stop(); else start(); }
  });

  stop();
  go(0);

  return {
    stage,
    /** Goes to step `i`. */
    go,
    /** The number of steps changed (the reader changed an input): start again at `to`. */
    setCount(n, to = 0) {
      stop();
      total = Math.max(1, n);
      range.max = String(total - 1);
      go(to);
    },
    stop
  };
}
