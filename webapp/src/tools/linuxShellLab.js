import '../styles/tokens.css';
import '../styles/tool-page.css';
import { initToolShell } from '../lib/toolShell.js';
import { createInitialState, executeCommand, MISSIONS, GIT_MISSIONS, autocompleteInput } from '../lib/linux/shellEngine.js';

initToolShell();

let activeMode = new URLSearchParams(window.location.search).get('mode') === 'git' ? 'git' : 'linux';
let state = createInitialState(activeMode);
let cmdHistory = [];
let historyIdx = -1;

const termLog = document.getElementById('lx-term-log');
const termForm = document.getElementById('lx-term-form');
const termInput = document.getElementById('lx-term-input');
const termPrompt = document.getElementById('lx-term-prompt');
const missionsEl = document.getElementById('lx-missions');
const scoreBadge = document.getElementById('lx-score-badge');
const resetBtn = document.getElementById('lx-btn-reset');
const quickEl = document.getElementById('lx-quick-cmds');
const modeLinuxBtn = document.getElementById('lx-mode-linux');
const modeGitBtn = document.getElementById('lx-mode-git');

const QUICK_BY_MODE = {
  linux: ['ls -la', 'ss -tulpn', 'ps aux', 'df -h', 'grep -i oom /var/log/syslog', 'help'],
  git: ['git status', 'git log --oneline', 'git branch -a', 'git reflog', 'git --help']
};

function currentMissions() {
  return activeMode === 'git' ? GIT_MISSIONS : MISSIONS;
}

function promptText() {
  const shortCwd = state.cwd === '/home/sre' ? '~' : state.cwd;
  return `${state.user}@${state.host}:${shortCwd}$`;
}

function appendLine(text, cls = 'lx-line') {
  const div = document.createElement('div');
  div.className = cls;
  div.textContent = text;
  termLog.appendChild(div);
  termLog.scrollTop = termLog.scrollHeight;
}

function renderMissions() {
  const list = currentMissions();
  let done = 0;
  missionsEl.innerHTML = '';
  for (const m of list) {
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
    badge.textContent = ok ? 'Solved' : 'Pending';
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
  scoreBadge.textContent = `${done} / ${list.length} Missions Solved`;
  termPrompt.textContent = promptText();
}

function runInput(raw) {
  const cmd = raw.trim();
  appendLine(`${promptText()} ${cmd}`, 'lx-line lx-line--cmd');
  if (!cmd) return;
  cmdHistory.unshift(cmd);
  historyIdx = -1;

  const res = executeCommand(state, cmd);
  if (res.clear) {
    termLog.innerHTML = '';
  } else {
    if (res.out) appendLine(res.out, 'lx-line lx-line--out');
    if (res.err) appendLine(res.err, 'lx-line lx-line--err');
  }
  renderMissions();
}

function bootBanner() {
  termLog.innerHTML = '';
  appendLine('Ubuntu 24.04.1 LTS (GNU/Linux 6.8.0-45-generic x86_64) — Simulated Practice Shell', 'lx-line lx-line--meta');
  appendLine("Type 'help' for supported commands, use Up/Down for history, Tab for autocomplete.\n", 'lx-line lx-line--meta');
  renderMissions();
}

termForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const val = termInput.value;
  termInput.value = '';
  runInput(val);
});

termInput.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (historyIdx + 1 < cmdHistory.length) {
      historyIdx++;
      termInput.value = cmdHistory[historyIdx];
    }
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (historyIdx > 0) {
      historyIdx--;
      termInput.value = cmdHistory[historyIdx];
    } else {
      historyIdx = -1;
      termInput.value = '';
    }
  } else if (e.key === 'Tab') {
    e.preventDefault();
    const completed = autocompleteInput(state, termInput.value);
    if (completed) termInput.value = completed;
  }
});

termLog.addEventListener('click', () => termInput.focus());

function renderQuickCommands() {
  quickEl.innerHTML = '';
  for (const q of QUICK_BY_MODE[activeMode]) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tool-btn tool-btn-sm';
    btn.textContent = q;
    btn.addEventListener('click', () => {
      runInput(q);
      termInput.focus();
    });
    quickEl.appendChild(btn);
  }
}

function switchMode(mode) {
  activeMode = mode;
  state = createInitialState(mode);
  cmdHistory = [];
  historyIdx = -1;
  modeLinuxBtn?.classList.toggle('is-active', mode === 'linux');
  modeGitBtn?.classList.toggle('is-active', mode === 'git');
  renderQuickCommands();
  bootBanner();
  termInput.focus();
}

modeLinuxBtn?.addEventListener('click', () => switchMode('linux'));
modeGitBtn?.addEventListener('click', () => switchMode('git'));

resetBtn.addEventListener('click', () => switchMode(activeMode));

modeLinuxBtn?.classList.toggle('is-active', activeMode === 'linux');
modeGitBtn?.classList.toggle('is-active', activeMode === 'git');
renderQuickCommands();
bootBanner();
