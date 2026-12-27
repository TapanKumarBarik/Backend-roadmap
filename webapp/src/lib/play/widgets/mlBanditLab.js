import { h, s } from '../dom.js';

export const SHEET = 'ml';

const TRUE_P = [0.25, 0.45, 0.70];

function seededRand(seed) {
  let x = (seed * 1664525 + 1013904223) >>> 0;
  return () => {
    x = (x * 1664525 + 1013904223) >>> 0;
    return x / 4294967296;
  };
}

/** Interactive Multi-Armed Bandit simulator comparing Epsilon-Greedy, UCB1, and Thompson Sampling. */
export function mount(body) {
  const state = { algo: 'ucb1', rounds: 80, seed: 7 };

  const btnEps = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.algo = 'eps'; render(); } }, 'ε-Greedy (0.1)');
  const btnUcb = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.algo = 'ucb1'; render(); } }, 'UCB1');
  const btnTs = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.algo = 'ts'; render(); } }, 'Thompson');

  const rVal = h('b');
  const rInput = h('input', { type: 'range', min: 10, max: 200, step: 10, value: '80', 'aria-label': 'Bandit rounds', onInput: () => { state.rounds = +rInput.value; render(); } });

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, 'Policy'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Bandit policy' }, btnEps, btnUcb, btnTs)),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Rounds ', rVal), rInput))
  );

  const svg = s('svg', { viewBox: '0 0 520 175', class: 'mlfit__svg', role: 'img' });
  const cells = ['Total Reward', 'Total Regret', 'Best Arm Share', 'Est. p (Arm 3)'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    btnEps.setAttribute('aria-pressed', String(state.algo === 'eps'));
    btnUcb.setAttribute('aria-pressed', String(state.algo === 'ucb1'));
    btnTs.setAttribute('aria-pressed', String(state.algo === 'ts'));
    rVal.textContent = `T = ${state.rounds}`;

    const rand = seededRand(state.seed);
    const pulls = [0, 0, 0];
    const wins = [0, 0, 0];
    let reward = 0;

    for (let t = 1; t <= state.rounds; t++) {
      let arm = 0;
      if (state.algo === 'eps') {
        if (rand() < 0.1) arm = Math.floor(rand() * 3);
        else {
          const est = pulls.map((n, i) => (n === 0 ? 1 : wins[i] / n));
          arm = est.indexOf(Math.max(...est));
        }
      } else if (state.algo === 'ucb1') {
        const unpulled = pulls.findIndex((n) => n === 0);
        if (unpulled !== -1) arm = unpulled;
        else {
          const scores = pulls.map((n, i) => (wins[i] / n) + Math.sqrt((2 * Math.log(t)) / n));
          arm = scores.indexOf(Math.max(...scores));
        }
      } else {
        // Approximate Beta sample via sum of uniforms + mean shift
        const samples = pulls.map((n, i) => {
          const a = wins[i] + 1;
          const b = (n - wins[i]) + 1;
          const mean = a / (a + b);
          const sd = Math.sqrt((a * b) / (((a + b) ** 2) * (a + b + 1)));
          const z = (rand() + rand() + rand() - 1.5) * 2;
          return mean + z * sd;
        });
        arm = samples.indexOf(Math.max(...samples));
      }
      const r = rand() < TRUE_P[arm] ? 1 : 0;
      pulls[arm]++;
      wins[arm] += r;
      reward += r;
    }

    const regret = state.rounds * 0.70 - reward;
    const share = (pulls[2] / state.rounds) * 100;
    const est3 = pulls[2] > 0 ? wins[2] / pulls[2] : 0;

    cells[0].value.textContent = String(reward);
    cells[1].value.textContent = regret.toFixed(1);
    cells[2].value.textContent = `${share.toFixed(0)}%`;
    cells[3].value.textContent = est3.toFixed(2);
    status.textContent = `Arm pulls: [${pulls.join(', ')}] against true win rates [0.25, 0.45, 0.70].`;

    const colors = ['#6366f1', '#f59e0b', '#10b981'];
    svg.replaceChildren(
      ...pulls.map((n, i) => {
        const w = Math.max(6, (n / state.rounds) * 320);
        return s('g', {},
          s('text', { x: 16, y: 42 + i * 44, 'font-size': '12', fill: 'currentColor' }, `Arm ${i + 1} (p=${TRUE_P[i]})`),
          s('rect', { x: 130, y: 26 + i * 44, width: w, height: 22, rx: 4, fill: colors[i] }),
          s('text', { x: 138 + w, y: 42 + i * 44, 'font-size': '12', 'font-weight': '600', fill: 'currentColor' }, `${n} pulls`)
        );
      })
    );
  }

  render();
}
