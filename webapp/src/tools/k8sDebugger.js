import './shell.js';
import { createK8sState, runKubectl, K8S_MISSIONS } from '../lib/k8s/k8sEngine.js';

let state = createK8sState();
let cmdHistory = [];
let historyIdx = -1;

const termLog = document.getElementById('k8s-term-log');
const termForm = document.getElementById('k8s-term-form');
const termInput = document.getElementById('k8s-term-input');
const missionsEl = document.getElementById('k8s-missions');
const scoreBadge = document.getElementById('k8s-score-badge');
const progressFill = document.getElementById('k8s-progress-fill');
const resetBtn = document.getElementById('k8s-btn-reset');
const clearBtn = document.getElementById('k8s-btn-clear');
const quickEl = document.getElementById('k8s-quick-cmds');

const QUICK_CMDS = [
  'kubectl get pods',
  'kubectl logs api-v4-7b9d',
  'kubectl describe pod worker-6c8f',
  'kubectl describe pod search-9a1e',
  'kubectl describe pod analytics-3d2a',
  'help'
];

function appendLine(text, cls = 'lx-line') {
  const div = document.createElement('div');
  div.className = cls;
  div.textContent = text;
  termLog.appendChild(div);
  termLog.scrollTop = termLog.scrollHeight;
}

function renderMissions() {
  let done = 0;
  missionsEl.innerHTML = '';
  for (const m of K8S_MISSIONS) {
    const ok = m.check(state);
    if (ok) done++;
    const card = document.createElement('div');
    card.className = `lx-mission${ok ? ' is-done' : ''}`;

    const head = document.createElement('div');
    head.className = 'lx-mission__head';
    const title = document.createElement('strong');
    title.textContent = m.title;
    const badge = document.createElement('span');
    badge.className = `lx-mission__badge${ok ? ' is-done' : ''}`;
    badge.textContent = ok ? 'Fixed' : 'Failing';
    head.append(title, badge);

    const p = document.createElement('p');
    p.className = 'lx-mission__prompt';
    p.textContent = m.prompt;

    const hintBtn = document.createElement('button');
    hintBtn.type = 'button';
    hintBtn.className = 'tool-btn tool-btn-sm';
    hintBtn.textContent = 'Show Hint';
    const hintText = document.createElement('code');
    hintText.className = 'lx-mission__hint';
    hintText.hidden = true;
    hintText.textContent = m.hint;
    hintBtn.addEventListener('click', () => {
      hintText.hidden = !hintText.hidden;
      hintBtn.textContent = hintText.hidden ? 'Show Hint' : 'Hide Hint';
    });

    card.append(head, p, hintBtn, hintText);
    missionsEl.appendChild(card);
  }
  scoreBadge.textContent = `${done} / ${K8S_MISSIONS.length} Fixed`;
  if (progressFill) progressFill.style.width = `${Math.round((done / K8S_MISSIONS.length) * 100)}%`;
}

function runInput(raw) {
  const cmd = raw.trim();
  appendLine(`sre@prod-cluster:~$ ${cmd}`, 'lx-line lx-line--cmd');
  if (!cmd) return;
  cmdHistory.unshift(cmd);
  historyIdx = -1;

  const res = runKubectl(state, cmd);
  if (res.clear) {
    termLog.innerHTML = '';
  } else {
    if (res.out) appendLine(res.out, 'lx-line lx-line--out');
    if (res.err) appendLine(res.err, 'lx-line lx-line--err');
  }
  renderMissions();
}

function boot() {
  termLog.innerHTML = '';
  appendLine('Connected to Kubernetes context: prod-cluster (namespace: prod)', 'lx-line lx-line--meta');
  appendLine("Run 'kubectl get pods' or 'help' to inspect failing workloads.\n", 'lx-line lx-line--meta');
  runInput('kubectl get pods');
}

termForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const val = termInput.value;
  termInput.value = '';
  runInput(val);
});

termInput.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowUp' && historyIdx + 1 < cmdHistory.length) {
    e.preventDefault();
    historyIdx++;
    termInput.value = cmdHistory[historyIdx];
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (historyIdx > 0) {
      historyIdx--;
      termInput.value = cmdHistory[historyIdx];
    } else {
      historyIdx = -1;
      termInput.value = '';
    }
  }
});

clearBtn?.addEventListener('click', () => {
  termLog.innerHTML = '';
  termInput.focus();
});

resetBtn?.addEventListener('click', () => {
  state = createK8sState();
  cmdHistory = [];
  historyIdx = -1;
  boot();
  termInput.focus();
});

for (const q of QUICK_CMDS) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'lx-quick-chip';
  btn.textContent = q;
  btn.addEventListener('click', () => {
    runInput(q);
    termInput.focus();
  });
  quickEl.appendChild(btn);
}

boot();
