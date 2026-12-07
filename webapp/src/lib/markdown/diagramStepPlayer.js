import { extractDiagramSteps } from './diagramStep.js';
import { messageGroups } from './diagramColor.js';
import { DIAGRAMS } from '../../config/diagrams.js';
import '../../styles/diagram-stepper.css';

// The step-through player of a drawn sequence diagram or flowchart. It works on the drawing that is already there: each message (or edge) is tagged with its
// step, and the player hides the later ones, lights the current one in that step's colour, and dims the earlier ones. The bar under the drawing has
// the numbered steps, the caption, Back / Next / Auto-play, and "Present", which opens the drawing full screen with the same bar
// (lib/markdown/diagramViewer.js moves the bar into its dialog and back).

const S = DIAGRAMS.stepper;
const L = S.labels;

function tagSequenceSteps(svg, count) {
  // A message is its text, then its line (one text element for each wrapped line of the label): lib/markdown/diagramColor.js groups them in the order written.
  const groups = messageGroups(svg);
  const nums = [...svg.querySelectorAll('.sequenceNumber')];
  const n = Math.min(count, groups.length);
  for (let i = 0; i < n; i += 1) {
    for (const t of groups[i].texts) t.setAttribute('data-step-idx', String(i));
    groups[i].line.setAttribute('data-step-idx', String(i));
    if (nums[i]) nums[i].setAttribute('data-step-idx', String(i));
  }
  return n;
}

function tagFlowchartSteps(svg, count) {
  const paths = [...svg.querySelectorAll('.edgePaths > path, .edgePath')];
  const labels = [...svg.querySelectorAll('.edgeLabels > g.edgeLabel')];
  const n = Math.min(count, paths.length);
  for (let i = 0; i < n; i += 1) {
    paths[i].setAttribute('data-step-idx', String(i));
    if (labels[i]) labels[i].setAttribute('data-step-idx', String(i));
  }
  return n;
}

const colorOf = (i) => S.colors[i % S.colors.length];

/** The participants (boxes and figures, top and bottom copies) of a sequence diagram, by the name the source gave them. */
function actorsOf(svg) {
  const byName = new Map();
  for (const el of svg.querySelectorAll('rect.actor[name], g.actor-man[name]')) {
    const name = el.getAttribute('name');
    if (!byName.has(name)) byName.set(name, []);
    byName.get(name).push(el);
  }
  return byName;
}

function applyStep(wrap, svg, actors, steps, step, active) {
  // The state goes on the drawing itself as well as its frame: the full-screen view moves the drawing out of the frame, and its colours must go with it.
  wrap.classList.toggle('is-stepping', active);
  svg.classList.toggle('is-stepping', active);
  if (active) svg.style.setProperty('--sc', colorOf(step)); else svg.style.removeProperty('--sc');
  for (const el of svg.querySelectorAll('[data-step-idx]')) {
    const idx = Number(el.getAttribute('data-step-idx'));
    el.classList.toggle('is-step-hidden', active && idx > step);
    el.classList.toggle('is-step-active', active && idx === step);
    el.classList.toggle('is-step-done', active && idx < step);
  }
  const on = new Set(active && steps[step] ? [steps[step].from, steps[step].to] : []);
  for (const [name, els] of actors) for (const el of els) el.classList.toggle('is-actor-on', on.has(name));
}

function makeButton(label, ariaLabel, className) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `ui-btn ui-btn--sm ${className || ''}`.trim();
  btn.textContent = label;
  if (ariaLabel) btn.setAttribute('aria-label', ariaLabel);
  return btn;
}

/**
 * Attach the step-through player to a rendered Mermaid sequence diagram or flowchart frame. `options.onPresent()` opens the frame full screen in
 * step-through mode. The player is also reachable as `wrap.__diagramStepper` ({ start, exit, isActive, mount, unmount, bar, onChange }), which is how the
 * full-screen view carries the bar into its dialog.
 */
export function attachDiagramStepper(wrap, source, options = {}) {
  const old = wrap.__diagramStepper;
  if (old) { old.exit(); old.bar.remove(); }
  delete wrap.__diagramStepper;
  const existingPlay = wrap.querySelector('.diagram-tools__play');
  if (existingPlay) existingPlay.remove();
  wrap.classList.remove('is-stepping');

  const parsed = extractDiagramSteps(source);
  const svg = wrap.querySelector('.diagram-scroll svg');
  if (!parsed || !svg) return;

  const tagged = parsed.kind === 'sequence'
    ? tagSequenceSteps(svg, parsed.steps.length)
    : tagFlowchartSteps(svg, parsed.steps.length);
  if (tagged < 2) return;

  const steps = parsed.steps.slice(0, tagged);
  const actors = parsed.kind === 'sequence' ? actorsOf(svg) : new Map();
  const tools = wrap.querySelector('.diagram-tools');
  const openBtn = tools && tools.querySelector('.diagram-tools__open');
  if (!tools) return;

  const trigger = makeButton(`▶ ${L.start}`, L.startHint, 'ui-btn--primary diagram-tools__play');
  tools.insertBefore(trigger, openBtn || null);

  const bar = document.createElement('div');
  bar.className = 'diagram-stepper';
  bar.hidden = true;
  bar.tabIndex = -1;

  // The numbered steps: a chip for each, in its colour, joined by a line that fills as the steps are done.
  const rail = document.createElement('div');
  rail.className = 'diagram-stepper__rail';
  rail.setAttribute('role', 'group');
  rail.setAttribute('aria-label', L.steps);
  const chips = steps.map((s, i) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'diagram-stepper__chip';
    chip.style.setProperty('--c', colorOf(i));
    chip.textContent = String(i + 1);
    chip.setAttribute('aria-label', `${L.step(i + 1, steps.length)}: ${s.caption}`);
    chip.title = `${L.step(i + 1, steps.length)}: ${s.caption}`;
    chip.addEventListener('click', () => { stopAuto(); goTo(i); });
    rail.append(chip);
    return chip;
  });

  const now = document.createElement('div');
  now.className = 'diagram-stepper__now';
  const badge = document.createElement('span');
  badge.className = 'diagram-stepper__badge';
  badge.setAttribute('aria-hidden', 'true');
  const caption = document.createElement('p');
  caption.className = 'diagram-stepper__caption';
  caption.setAttribute('role', 'status');
  caption.setAttribute('aria-live', 'polite');
  now.append(badge, caption);

  const controls = document.createElement('div');
  controls.className = 'diagram-stepper__controls';
  const backBtn = makeButton(`← ${L.back}`, 'Previous step', 'ui-btn--ghost diagram-stepper__btn');
  const nextBtn = makeButton(`${L.next} →`, 'Next step', 'ui-btn--primary diagram-stepper__btn diagram-stepper__next');
  const playBtn = makeButton(`▶ ${L.play}`, 'Play or pause auto-advance', 'ui-btn--ghost diagram-stepper__btn');
  const spacer = document.createElement('span');
  spacer.className = 'diagram-stepper__spacer';
  const presentBtn = makeButton(`⛶ ${L.present}`, L.presentHint, 'ui-btn--ghost diagram-stepper__btn diagram-stepper__present');
  const resetBtn = makeButton(L.showAll, 'Exit step-through and show full diagram', 'ui-btn--ghost diagram-stepper__btn');
  controls.append(backBtn, nextBtn, playBtn, spacer, presentBtn, resetBtn);
  if (!options.onPresent) presentBtn.hidden = true;

  bar.append(rail, now, controls);
  wrap.insertBefore(bar, tools);

  let active = false;
  let current = 0;
  let timer = null;
  const listeners = new Set();
  const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function stopAuto() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    playBtn.textContent = `▶ ${L.play}`;
  }

  function startAuto() {
    if (reducedMotion()) return;
    stopAuto();
    playBtn.textContent = `⏸ ${L.pause}`;
    timer = setInterval(() => {
      if (!wrap.isConnected) { stopAuto(); return; }
      if (current < steps.length - 1) goTo(current + 1);
      else stopAuto();
    }, S.autoPlayMs);
  }

  function goTo(idx) {
    current = Math.max(0, Math.min(steps.length - 1, idx));
    active = true;
    bar.hidden = false;
    bar.style.setProperty('--sc', colorOf(current));
    trigger.setAttribute('aria-expanded', 'true');
    badge.textContent = String(current + 1);
    caption.textContent = `${L.step(current + 1, steps.length)}: ${steps[current].caption}`;
    backBtn.disabled = current === 0;
    nextBtn.disabled = current === steps.length - 1;
    chips.forEach((chip, i) => {
      chip.classList.toggle('is-active', i === current);
      chip.classList.toggle('is-done', i < current);
      if (i === current) chip.setAttribute('aria-current', 'step'); else chip.removeAttribute('aria-current');
    });
    rail.style.setProperty('--done', String(steps.length > 1 ? current / (steps.length - 1) : 0));
    applyStep(wrap, svg, actors, steps, current, true);
    followOnPage();
    for (const cb of listeners) cb();
  }

  // A drawing taller than the window: scroll the page so the message being shown is between the top of the page and the bar (which stays on the screen), and do
  // nothing when it already is. The full-screen view has its own (diagramViewer.js followStep).
  function followOnPage() {
    if (bar.closest('dialog') || bar.hidden) return;
    const el = svg.querySelector('.is-step-active');
    const main = document.getElementById('main');
    if (!el || !main) return;
    const top = main.getBoundingClientRect().top + 8;
    const bottom = bar.getBoundingClientRect().top - 8;
    const r = el.getBoundingClientRect();
    if (bottom - top < 80 || (r.top >= top && r.bottom <= bottom)) return;
    main.scrollBy({ top: r.top + r.height / 2 - (top + bottom) / 2, behavior: reducedMotion() ? 'auto' : 'smooth' });
  }

  function exitStepper() {
    stopAuto();
    active = false;
    bar.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    applyStep(wrap, svg, actors, steps, steps.length - 1, false);
    for (const cb of listeners) cb();
  }

  function start(index = 0, { autoplay = false } = {}) {
    goTo(index);
    if (autoplay && !reducedMotion()) startAuto();
    if (reducedMotion()) playBtn.hidden = true;
  }

  trigger.setAttribute('aria-expanded', 'false');
  trigger.addEventListener('click', () => {
    if (active) { exitStepper(); return; }
    start(0, { autoplay: true });
  });
  backBtn.addEventListener('click', () => { stopAuto(); goTo(current - 1); });
  nextBtn.addEventListener('click', () => { stopAuto(); goTo(current + 1); });
  playBtn.addEventListener('click', () => { if (timer) stopAuto(); else startAuto(); });
  resetBtn.addEventListener('click', exitStepper);
  presentBtn.addEventListener('click', () => { if (options.onPresent) options.onPresent(presentBtn); });

  // Keys: the arrows step, space plays or pauses, Escape leaves. The full-screen view forwards the same keys (diagramViewer.js).
  const onKey = (e) => {
    if (!active) return false;
    if (e.key === 'ArrowLeft') { stopAuto(); goTo(current - 1); }
    else if (e.key === 'ArrowRight') { stopAuto(); goTo(current + 1); }
    else if (e.key === ' ' && e.target.tagName !== 'BUTTON') { if (timer) stopAuto(); else startAuto(); }
    else return false;
    e.preventDefault();
    return true;
  };
  bar.addEventListener('keydown', (e) => {
    if (onKey(e)) return;
    if (e.key === 'Escape' && !bar.closest('dialog')) { e.preventDefault(); exitStepper(); trigger.focus(); }
  });

  wrap.__diagramStepper = {
    bar,
    start,
    exit: exitStepper,
    isActive: () => active,
    refresh: () => { if (active) applyStep(wrap, svg, actors, steps, current, true); },
    onKey,
    onChange: (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    /** Put the bar somewhere else (the full-screen view's dialog), or back under the drawing. */
    mount: (slot) => { slot.append(bar); bar.classList.add('diagram-stepper--present'); },
    unmount: () => { bar.classList.remove('diagram-stepper--present'); wrap.insertBefore(bar, wrap.querySelector('.diagram-tools')); }
  };
}
