import { h } from '../dom.js';

// A single ordered log. Only successful reads advance the session watermark.
export function mount(body) {
  let replay = 415;
  let required = 420;
  const goal = h('strong');
  const feedback = h('div', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const button = (text, onClick) => h('button', { type: 'button', class: 'ui-btn', onClick }, text);
  const slow = button('', () => read('A', replay));
  const fast = button('Read B ? 424', () => read('B', 424));
  const step = button('Replay one entry on A', () => {
    replay++;
    update(replay < required ? 'A is still behind. Try reading from B or replay another entry.' : 'A has caught up to your session. Try reading it now.');
  });
  const reset = button('Reset', start);

  function update(message) {
    goal.textContent = 'Minimum safe log position: ' + required;
    slow.textContent = 'Read A ? ' + replay;
    step.disabled = replay >= 424;
    feedback.textContent = message;
  }

  function read(name, position) {
    if (position < required) {
      update('Read blocked. Replica ' + name + ' is ' + (required - position) + (required - position === 1 ? ' entry' : ' entries') + ' behind your session. ' +
        (position < 420 ? 'Your saved name could be missing.' : 'Your save is visible, but a newer change you already saw could disappear.'));
      return;
    }
    required = position;
    update('Read served by ' + name + ' at ' + position + '. ' +
      (replay < required ? 'Now try A. The next read must include everything you just saw.' : 'Both replicas can serve your next read.'));
  }

  function start() {
    replay = 415;
    required = 420;
    update('Your save committed at 420. Choose a replica, then try switching to the other one.');
  }

  body.replaceChildren(goal,
    h('p', {}, 'A and B follow the same primary. Each number is the last log entry applied.'),
    h('div', { class: 'lec-controls' }, slow, fast),
    h('div', { class: 'lec-controls' }, step, reset),
    feedback);
  start();
}
