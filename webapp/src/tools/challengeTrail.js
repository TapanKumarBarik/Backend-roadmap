import { CHALLENGES, SOLVED } from '../config/labChallenges.js';
import { readList } from '../lib/netlab/library.js';

export function challengeTrail(library) {
  const root = document.getElementById('lab-trail');
  const choice = root.querySelector('a');
  const track = root.querySelector('.trail-track');
  const title = root.querySelector('strong');
  const count = root.querySelector('small');
  const today = new Date();
  const start = Math.floor(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / 86400000) % library.length;
  let index = start;
  const dots = library.map((item, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.cat = item.category;
    button.addEventListener('click', () => choose(i));
    track.append(button);
    return button;
  });
  function choose(i) {
    index = (i + library.length) % library.length;
    const item = library[index];
    title.textContent = CHALLENGES[item.id].title;
    choice.href = item.link.href.split('?')[0] + '?challenge=1';
    choice.textContent = item.solved ? 'Review lab →' : 'Try challenge →';
    root.querySelector('.trail-name').textContent = item.name;
    dots.forEach((button, pos) => button.setAttribute('aria-pressed', String(pos === index)));
  }
  root.querySelector('.trail-prev').addEventListener('click', () => choose(index - 1));
  root.querySelector('.trail-next').addEventListener('click', () => choose(index + 1));
  return () => {
    const completed = readList(SOLVED);
    let total = 0;
    library.forEach((item, i) => {
      item.solved = completed.includes(item.id);
      item.card.classList.toggle('challenge-solved', item.solved);
      const label = CHALLENGES[item.id].title;
      const badge = item.card.querySelector('.trail-badge');
      badge.textContent = item.solved ? '✓ Solved' : 'Challenge';
      badge.title = label;
      dots[i].title = item.name + ' · ' + label + (item.solved ? ' · Solved' : '');
      dots[i].setAttribute('aria-label', dots[i].title);
      dots[i].classList.toggle('solved', item.solved);
      if (item.solved) total++;
    });
    count.textContent = total + ' / ' + library.length + ' solved';
    if (library[index].solved && total < library.length) {
      while (library[index].solved) index = (index + 1) % library.length;
    }
    choose(index);
    root.hidden = false;
  };
}
