import './shell.js';
import { ISOLATION_LEVELS, ANOMALY_SCENARIOS, simulateMvcc } from '../lib/db/mvccEngine.js';

const scenariosEl = document.getElementById('dbi-scenarios');
const levelsEl = document.getElementById('dbi-levels');
const descEl = document.getElementById('dbi-desc');
const verdictEl = document.getElementById('dbi-verdict');
const tbodyEl = document.getElementById('dbi-tbody');

let activeScenario = 'non-repeatable';
let activeLevel = ISOLATION_LEVELS.READ_COMMITTED;

function render() {
  for (const b of scenariosEl.querySelectorAll('button')) {
    b.classList.toggle('is-active', b.dataset.id === activeScenario);
  }
  for (const b of levelsEl.querySelectorAll('button')) {
    b.classList.toggle('is-active', b.dataset.level === activeLevel);
  }

  const sc = ANOMALY_SCENARIOS[activeScenario];
  descEl.textContent = sc.description;
  const res = simulateMvcc(activeScenario, activeLevel);

  if (res.prevented) {
    verdictEl.textContent = `SAFE — ${activeLevel} prevented the anomaly.`;
    verdictEl.className = 'auth-verdict is-ok';
  } else {
    verdictEl.textContent = res.anomalyObserved;
    verdictEl.className = 'auth-verdict is-bad';
  }

  tbodyEl.innerHTML = '';
  for (const row of res.timeline) {
    const tr = document.createElement('tr');
    if (row.status === 'warn' || row.status === 'bad') tr.className = `is-${row.status}`;

    const tdStep = document.createElement('td');
    tdStep.textContent = String(row.step);

    const tdA = document.createElement('td');
    tdA.textContent = row.tx === 'A' ? row.detail : '—';
    if (row.tx === 'A') tdA.className = 'dbi-op';

    const tdB = document.createElement('td');
    tdB.textContent = row.tx === 'B' ? row.detail : '—';
    if (row.tx === 'B') tdB.className = 'dbi-op';

    const tdOut = document.createElement('td');
    tdOut.textContent = row.outcome;

    tr.append(tdStep, tdA, tdB, tdOut);
    tbodyEl.appendChild(tr);
  }
}

for (const sc of Object.values(ANOMALY_SCENARIOS)) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'lx-seg-btn';
  btn.dataset.id = sc.id;
  btn.textContent = sc.title.split(' (')[0];
  btn.addEventListener('click', () => {
    activeScenario = sc.id;
    render();
  });
  scenariosEl.appendChild(btn);
}

for (const lvl of Object.values(ISOLATION_LEVELS)) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'lx-seg-btn';
  btn.dataset.level = lvl;
  btn.textContent = lvl;
  btn.addEventListener('click', () => {
    activeLevel = lvl;
    render();
  });
  levelsEl.appendChild(btn);
}

document.getElementById('dbi-reset').addEventListener('click', () => {
  activeScenario = 'non-repeatable';
  activeLevel = ISOLATION_LEVELS.READ_COMMITTED;
  render();
});

render();
