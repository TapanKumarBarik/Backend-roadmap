// The individual simulators keep their own controls and calculations.
import '../styles/lab-modern.css';
import { mountChallenge } from './labChallenge.js';
import { LABS, CATS, CHECKS } from '../config/labCatalog.js';
import { labProgress, saveList, RECENT } from '../lib/netlab/library.js';

const here = location.pathname.replace(/\/+$/, '').split('/').pop();
const index = LABS.findIndex((l) => l.id === here);
const lab = LABS[index];
const main = document.querySelector('main.tool-main--lab');

function el(tag, attrs, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') node.className = v;
    else node.setAttribute(k, v);
  }
  for (const kid of kids) node.append(kid);
  return node;
}

if (lab && main) {
  main.dataset.cat = lab.cat;
  const h1 = main.querySelector('h1');
  const lead = main.querySelector('.tool-lead');
  const hub = el('a', { href: '/tools/' }, 'Labs');
  const group = el('a', { href: '/tools/?topic=' + lab.cat, class: 'lab-chip lab-chip--cat' }, CATS[lab.cat]);
  h1?.before(el('nav', { class: 'lab-crumbs', 'aria-label': 'You are here' },
    hub, el('span', { class: 'lab-crumbs__sep', 'aria-hidden': 'true' }, '/'), group));

  const key = 'lab-tries:' + lab.id;
  const done = labProgress(lab.id, lab.try.length);
  const unfinished = () => lab.try.findIndex((_, i) => !done.has(i));
  const requested = new URLSearchParams(location.search).get('experiment');
  let current = requested && /^[1-3]$/.test(requested) ? Number(requested) - 1 : Math.max(0, unfinished());
  const tabs = el('div', { class: 'lab-guide__steps', role: 'group', 'aria-label': 'Choose an experiment' });
  const count = el('span', { class: 'lab-guide__count', 'aria-live': 'polite' });
  const heading = el('strong', {}, 'Guided experiments');
  const goal = el('p', { class: 'lab-guide__goal', 'aria-live': 'polite' });
  const insight = el('p', {});
  const reveal = el('details', { class: 'lab-guide__answer' }, el('summary', {}, 'What to look for'), insight);
  const tick = el('input', { type: 'checkbox' });
  const label = el('label', {}, tick, 'Done');
  const nextStep = el('button', { type: 'button', class: 'lab-guide__next' });
  const warning = el('small', { hidden: '', role: 'status' }, 'Storage is unavailable. This progress lasts until you leave the page.');
  const actions = el('div', { class: 'lab-guide__actions' }, reveal, el('div', {}, label, nextStep));
  const body = el('div', { class: 'lab-guide__body', id: 'guide-body' }, goal, actions, warning);
  const toggle = el('button', { type: 'button', class: 'lab-guide__toggle', 'aria-controls': 'guide-body' }, heading, count);
  const guide = el('section', { class: 'lab-guide', 'aria-label': 'Guided experiments' },
    el('div', { class: 'lab-guide__head' }, toggle, tabs), body);
  const setOpen = (open) => {
    toggle.setAttribute('aria-expanded', String(open));
    body.hidden = !open;
  };
  const atCheck = () => current === lab.try.length - 1 || done.size === lab.try.length;
  function paint() {
    const [prompt, observation] = lab.try[current];
    goal.textContent = prompt;
    if (lab.id === 'caching-strategies' && current === 2) {
      goal.append(' ', el('a', { href: '#cache-scenarios' }, 'Compare runs ↓'));
    }
    insight.textContent = observation;
    tick.checked = done.has(current);
    count.textContent = `${done.size}/${lab.try.length} done`;
    for (const [i, btn] of Array.from(tabs.children).entries()) {
      btn.setAttribute('aria-pressed', String(i === current));
      btn.setAttribute('aria-label', `Experiment ${i + 1}${done.has(i) ? ', completed' : ''}`);
      btn.textContent = done.has(i) ? '✓' : String(i + 1);
      btn.classList.toggle('is-done', done.has(i));
    }
    nextStep.textContent = atCheck()
      ? 'Quick check ↓' : 'Next experiment →';
  }
  function select(i) {
    current = i;
    reveal.open = false;
    setOpen(true);
    paint();
  }
  toggle.addEventListener('click', () => setOpen(body.hidden));
  lab.try.forEach((_, i) => {
    const btn = el('button', { type: 'button' });
    btn.addEventListener('click', () => select(i));
    tabs.append(btn);
  });
  tick.addEventListener('change', () => {
    if (tick.checked) done.add(current);
    else done.delete(current);
    warning.hidden = saveList(key, done);
    saveList(RECENT, [lab.id]);
    paint();
  });
  const [question, choices, answer, why] = CHECKS[lab.id];
  const feedback = el('p', { role: 'status', class: 'lab-check__feedback' });
  const title = el('h2', { id: 'lab-check-title', tabindex: '-1' }, 'Quick check');
  const answers = el('div', { class: 'lab-check__options' });
  const back = el('a', { href: '#lab-guide' }, 'Back to experiments ↑');
  const check = el('section', { class: 'lab-check', 'aria-labelledby': 'lab-check-title' },
    title, el('p', {}, question), answers, feedback, back);
  guide.id = 'lab-guide';
  choices.forEach((option, i) => {
    const btn = el('button', { type: 'button', 'aria-pressed': 'false' }, option);
    btn.addEventListener('click', () => {
      for (const child of answers.children) child.setAttribute('aria-pressed', String(btn === child));
      const correct = i === answer;
      check.dataset.result = correct ? 'right' : 'retry';
      feedback.textContent = (correct ? 'Correct. ' : 'Try again. ') + why;
    });
    answers.append(btn);
  });
  nextStep.addEventListener('click', () => {
    if (atCheck()) {
      title.focus({ preventScroll: true });
      check.scrollIntoView({ block: 'center' });
    } else {
      select(current + 1);
    }
  });
  back.addEventListener('click', () => {
    guide.hidden = false;
    setOpen(true);
    toggle.focus({ preventScroll: true });
  });
  setOpen(Boolean(requested) || unfinished() >= 0);
  paint();
  (lead || h1)?.after(guide);
  main.append(check);

  // The next labs: the two after this one in its group, then one from another group.
  const sameGroup = LABS.filter((l) => l.cat === lab.cat && l.id !== lab.id);
  const after = sameGroup.filter((l) => LABS.indexOf(l) > index).concat(sameGroup.filter((l) => LABS.indexOf(l) < index)).slice(0, 2);
  const other = LABS[(index + 5) % LABS.length];
  const picks = [...after, ...(other.cat !== lab.cat && !after.includes(other) ? [other] : [])];
  const next = el('section', { class: 'lab-next', 'aria-labelledby': 'lab-next-h' }, el('h2', { id: 'lab-next-h' }, 'Keep going'));
  const grid = el('div', { class: 'lab-next__grid' });
  for (const l of picks) {
    const card = el('a', { class: 'lab-next__card', href: `/tools/${l.id}/`, 'data-cat': l.cat });
    card.append(el('small', null, CATS[l.cat]), el('strong', null, l.name), el('span', null, l.blurb));
    grid.append(card);
  }
  next.append(grid);
  main.append(next);
  mountChallenge(main, lab, guide, picks[0], el);
}
