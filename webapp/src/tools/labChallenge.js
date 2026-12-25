import { CHALLENGES, SOLVED } from '../config/labChallenges.js';
import { readList, saveList } from '../lib/netlab/library.js';
import { mountComparison } from './labCompare.js';
import { preview } from './labPreviews.js';
import '../styles/lab-challenge.css';

export function mountChallenge(main, lab, guide, next, el) {
  const challenge = CHALLENGES[lab.id];
  const heading = main.querySelector('h1');
  const lead = main.querySelector('.tool-lead');
  const nav = main.querySelector('.lab-crumbs');
  const params = new URLSearchParams(location.search);
  const solved = () => readList(SOLVED);
  let index = solved().includes(lab.id) ? challenge.steps.length : 0;
  let guideMode = params.has('experiment');
  const hero = el('div', { class: 'mission-intro' });
  heading.before(hero);
  const art = el('div', { class: 'mission-art', 'aria-hidden': 'true' });
  art.innerHTML = preview(lab.id);
  hero.append(el('div', {}, heading, ...(lead ? [lead] : [])), art);

  const mode = el('button', { type: 'button', class: 'mission-mode' });
  const expand = el('button', { type: 'button', class: 'mission-expand', 'aria-pressed': 'false' }, 'Focus mode');
  nav.append(mode, expand);
  const steps = el('div', { class: 'mission-progress', 'aria-hidden': 'true' },
    ...challenge.steps.map((_, i) => el('span', {}, String(i + 1))));
  const label = el('span', { class: 'mission-step' });
  const headingText = el('div', { class: 'mission-title' }, label, el('strong', {}, challenge.title));
  const goal = el('div', { class: 'mission-goal' });
  const help = el('p', { class: 'mission-help', id: 'mission-help', hidden: '' });
  const hint = el('button', { type: 'button', 'aria-controls': help.id, 'aria-expanded': 'false' }, 'Hint');
  const jump = el('button', { type: 'button', class: 'mission-jump' });
  const again = el('button', { type: 'button' }, 'Retry');
  const alert = el('span', { class: 'mission-warning', role: 'status' });
  const actions = el('div', { class: 'mission-actions' }, hint, again, jump);
  const panel = el('section', { class: 'mission', 'aria-label': 'Lab challenge' },
    steps, el('div', { class: 'mission-body', 'aria-live': 'polite' }, headingText, goal, help, alert), actions);
  guide.before(panel);
  const compare = mountComparison(lab, nav, panel, el);
  let highlighted;
  let timer;
  function clearHighlight() {
    clearTimeout(timer);
    highlighted?.classList.remove('mission-target');
  }
  function draw() {
    clearHighlight();
    const step = challenge.steps[index];
    const done = !step;
    panel.classList.toggle('mission-win', done);
    panel.dataset.step = done ? 'complete' : String(index + 1);
    label.textContent = done ? 'Solved' : 'Challenge ' + (index + 1) + ' / ' + challenge.steps.length;
    goal.textContent = done ? challenge.why : step.goal;
    help.hidden = true;
    help.textContent = done ? '' : step.hint;
    hint.hidden = done;
    hint.setAttribute('aria-expanded', 'false');
    hint.textContent = 'Hint';
    again.hidden = !done;
    jump.textContent = done ? 'Next lab →' : 'Find controls ↓';
    for (const [i, dot] of Array.from(steps.children).entries()) {
      dot.classList.toggle('past', i < index);
      dot.classList.toggle('current', i === index);
      dot.textContent = i < index ? '✓' : String(i + 1);
    }
  }
  function showMode() {
    if (guideMode) nav.querySelector('[aria-controls="lab-comparison"][aria-expanded="true"]')?.click();
    panel.hidden = guideMode;
    guide.hidden = !guideMode;
    mode.textContent = guideMode ? 'Try challenge' : 'Guided experiments';
    clearHighlight();
  }
  mode.addEventListener('click', () => {
    guideMode = !guideMode;
    showMode();
    if (guideMode && guide.querySelector('.lab-guide__body').hidden) guide.querySelector('.lab-guide__toggle').click();
  });
  function focusMode(enabled) {
    main.classList.toggle('lab-focus', enabled);
    expand.setAttribute('aria-pressed', String(enabled));
    expand.textContent = enabled ? 'Exit focus' : 'Focus mode';
    nav.scrollIntoView({ block: 'start' });
  }
  expand.addEventListener('click', () => focusMode(!main.classList.contains('lab-focus')));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && main.classList.contains('lab-focus')) focusMode(false);
  });
  hint.addEventListener('click', () => {
    help.hidden = !help.hidden;
    hint.setAttribute('aria-expanded', String(!help.hidden));
    hint.textContent = help.hidden ? 'Hint' : 'Hide hint';
  });
  jump.addEventListener('click', () => {
    const step = challenge.steps[index];
    if (!step) {
      location.assign('/tools/' + next.id + '/?challenge=1');
      return;
    }
    clearHighlight();
    highlighted = main.querySelector(step.target);
    if (!highlighted) return;
    highlighted.scrollIntoView({ block: 'center', inline: 'nearest' });
    highlighted.classList.add('mission-target');
    const control = highlighted.matches('input, select, button') ? highlighted : highlighted.querySelector('button, input, select');
    control?.focus({ preventScroll: true });
    timer = setTimeout(clearHighlight, 3500);
  });
  again.addEventListener('click', () => {
    index = 0;
    draw();
  });
  function evaluate() {
    compare();
    if (guideMode || !challenge.steps[index]?.met()) return;
    index++;
    if (index === challenge.steps.length && !saveList(SOLVED, new Set([...solved(), lab.id]))) {
      alert.textContent = 'Storage unavailable. This result lasts until you leave.';
    }
    draw();
  }
  // Inspect rendered results after the simulator updates. Ignore navigation, hints
  // and quiz clicks so they can never award a milestone.
  let frame;
  const check = (event) => {
    if (guideMode || !event.target.closest('button, input, select, form, textarea, [role=button], [role=tab], svg') || event.target.closest('.mission, .lab-crumbs, .lab-guide, .lab-check, .lab-next')) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(evaluate);
  };
  for (const name of ['input', 'change', 'click', 'submit', 'keydown']) main.addEventListener(name, check, true);
  main.querySelector('.lab-check a').addEventListener('click', () => {
    guideMode = true;
    showMode();
  });
  draw();
  showMode();
}
