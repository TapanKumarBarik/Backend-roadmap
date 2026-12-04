import { extractDiagramSteps } from './diagramStep.js';

function tagSequenceSteps(svg, count) {
  const texts = [...svg.querySelectorAll('.messageText')];
  const lines = [...svg.querySelectorAll('.messageLine0, .messageLine1')];
  const nums = [...svg.querySelectorAll('.sequenceNumber')];
  const n = Math.min(count, Math.max(texts.length, lines.length));
  for (let i = 0; i < n; i += 1) {
    if (texts[i]) texts[i].setAttribute('data-step-idx', String(i));
    if (lines[i]) lines[i].setAttribute('data-step-idx', String(i));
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

function applyStep(wrap, svg, step, active) {
  wrap.classList.toggle('is-stepping', active);
  for (const el of svg.querySelectorAll('[data-step-idx]')) {
    const idx = Number(el.getAttribute('data-step-idx'));
    el.classList.toggle('is-step-hidden', active && idx > step);
    el.classList.toggle('is-step-active', active && idx === step);
  }
}

function makeButton(label, ariaLabel, className) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `ui-btn ui-btn--ghost ui-btn--sm ${className || ''}`.trim();
  btn.textContent = label;
  if (ariaLabel) btn.setAttribute('aria-label', ariaLabel);
  return btn;
}

/**
 * Attach an interactive step-through player to a rendered Mermaid sequence diagram
 * or flowchart frame, using CSS classes on the existing SVG (no re-render).
 */
export function attachDiagramStepper(wrap, source) {
  const existingBar = wrap.querySelector('.diagram-stepper');
  if (existingBar) existingBar.remove();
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
  const tools = wrap.querySelector('.diagram-tools');
  const openBtn = tools && tools.querySelector('.diagram-tools__open');
  if (!tools) return;

  const trigger = makeButton('▶ Step through', 'Step through diagram', 'diagram-tools__play');
  tools.insertBefore(trigger, openBtn || null);

  const bar = document.createElement('div');
  bar.className = 'diagram-stepper';
  bar.hidden = true;
  bar.tabIndex = -1;

  const caption = document.createElement('p');
  caption.className = 'diagram-stepper__caption';
  caption.setAttribute('role', 'status');
  caption.setAttribute('aria-live', 'polite');

  const controls = document.createElement('div');
  controls.className = 'diagram-stepper__controls';

  const backBtn = makeButton('← Back', 'Previous step', 'diagram-stepper__btn');
  const playBtn = makeButton('Pause', 'Play or pause auto-advance', 'diagram-stepper__btn');
  const nextBtn = makeButton('Next →', 'Next step', 'diagram-stepper__btn');
  const resetBtn = makeButton('Show all', 'Exit step-through and show full diagram', 'diagram-stepper__btn');

  const dots = document.createElement('div');
  dots.className = 'diagram-stepper__dots';
  dots.setAttribute('role', 'tablist');
  dots.setAttribute('aria-label', 'Diagram steps');

  const dotButtons = steps.map((s, i) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'diagram-stepper__dot';
    dot.setAttribute('aria-label', `Step ${i + 1}: ${s.caption}`);
    dot.title = `Step ${i + 1}: ${s.caption}`;
    dot.addEventListener('click', () => {
      stopAuto();
      goTo(i);
    });
    dots.append(dot);
    return dot;
  });

  controls.append(backBtn, playBtn, nextBtn, dots, resetBtn);
  bar.append(caption, controls);
  wrap.insertBefore(bar, tools);

  let active = false;
  let current = 0;
  let timer = null;
  const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function stopAuto() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    playBtn.textContent = 'Auto-play';
  }

  function startAuto() {
    if (reducedMotion()) return;
    stopAuto();
    playBtn.textContent = 'Pause';
    timer = setInterval(() => {
      if (!wrap.isConnected) { stopAuto(); return; }
      if (current < steps.length - 1) goTo(current + 1);
      else stopAuto();
    }, 2200);
  }

  function goTo(idx) {
    current = Math.max(0, Math.min(steps.length - 1, idx));
    active = true;
    bar.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    caption.textContent = `Step ${current + 1} of ${steps.length}: ${steps[current].caption}`;
    backBtn.disabled = current === 0;
    nextBtn.disabled = current === steps.length - 1;
    dotButtons.forEach((dot, i) => {
      dot.classList.toggle('is-active', i === current);
      dot.classList.toggle('is-done', i < current);
    });
    applyStep(wrap, svg, current, true);
  }

  function exitStepper() {
    stopAuto();
    active = false;
    bar.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    applyStep(wrap, svg, steps.length - 1, false);
  }

  trigger.setAttribute('aria-expanded', 'false');
  trigger.addEventListener('click', () => {
    if (active) { exitStepper(); return; }
    goTo(0);
    if (!reducedMotion()) startAuto();
    else playBtn.hidden = true;
  });

  backBtn.addEventListener('click', () => { stopAuto(); goTo(current - 1); });
  nextBtn.addEventListener('click', () => { stopAuto(); goTo(current + 1); });
  playBtn.addEventListener('click', () => { if (timer) stopAuto(); else startAuto(); });
  resetBtn.addEventListener('click', exitStepper);

  bar.addEventListener('keydown', (e) => {
    if (!active) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); stopAuto(); goTo(current - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); stopAuto(); goTo(current + 1); }
    else if (e.key === ' ') { e.preventDefault(); if (timer) stopAuto(); else startAuto(); }
    else if (e.key === 'Escape') { e.preventDefault(); exitStepper(); trigger.focus(); }
  });
}
