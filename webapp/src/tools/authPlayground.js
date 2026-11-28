import './shell.js';
import {
  signJwt,
  decodeJwt,
  verifyJwt,
  encodeJsonB64,
  generateCodeVerifier,
  computeCodeChallenge,
  verifyPkceExchange,
  evaluateAccessPolicy
} from '../lib/auth/authEngine.js';

// --- Tab switching ---
const tabBtns = Array.from(document.querySelectorAll('.auth-tabs .lx-seg-btn'));
const panes = {
  jwt: document.getElementById('auth-pane-jwt'),
  pkce: document.getElementById('auth-pane-pkce'),
  rbac: document.getElementById('auth-pane-rbac')
};

for (const btn of tabBtns) {
  btn.addEventListener('click', () => {
    const id = btn.dataset.tab;
    for (const b of tabBtns) {
      const on = b === btn;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    }
    for (const [k, el] of Object.entries(panes)) {
      if (el) el.hidden = k !== id;
    }
  });
}

// --- TAB 1: JWT Inspector & Tamper Lab ---
const jwtInput = document.getElementById('jwt-token');
const secretInput = document.getElementById('jwt-secret');
const verdictEl = document.getElementById('jwt-verdict');
const headerOut = document.getElementById('jwt-header-out');
const payloadOut = document.getElementById('jwt-payload-out');

async function refreshJwt() {
  const res = await verifyJwt(jwtInput.value, secretInput.value);
  if (res.decoded?.validFormat) {
    headerOut.textContent = JSON.stringify(res.decoded.header, null, 2);
    payloadOut.textContent = JSON.stringify(res.decoded.payload, null, 2);
  } else {
    headerOut.textContent = '(invalid header)';
    payloadOut.textContent = '(invalid payload)';
  }
  verdictEl.textContent = res.valid ? `VALID — ${res.reason}` : `REJECTED — ${res.reason}`;
  verdictEl.className = `auth-verdict ${res.valid ? 'is-ok' : 'is-bad'}`;
}

async function initJwt() {
  const now = Math.floor(Date.now() / 1000);
  jwtInput.value = await signJwt(
    { alg: 'HS256', typ: 'JWT' },
    { sub: 'usr_4821', tenant: 'acme', role: 'viewer', iat: now, exp: now + 3600 },
    secretInput.value
  );
  await refreshJwt();
}

jwtInput.addEventListener('input', refreshJwt);
secretInput.addEventListener('input', refreshJwt);

document.getElementById('jwt-btn-resign').addEventListener('click', async () => {
  const d = decodeJwt(jwtInput.value);
  if (!d.validFormat) return;
  const now = Math.floor(Date.now() / 1000);
  const payload = { ...d.payload, iat: now, exp: now + 3600 };
  jwtInput.value = await signJwt({ alg: 'HS256', typ: 'JWT' }, payload, secretInput.value);
  await refreshJwt();
});

document.getElementById('jwt-btn-tamper').addEventListener('click', async () => {
  const d = decodeJwt(jwtInput.value);
  if (!d.validFormat) return;
  const tamperedPayload = { ...d.payload, role: 'admin' };
  const parts = jwtInput.value.trim().split('.');
  jwtInput.value = `${parts[0]}.${encodeJsonB64(tamperedPayload)}.${parts[2]}`;
  await refreshJwt();
});

document.getElementById('jwt-btn-expire').addEventListener('click', async () => {
  const d = decodeJwt(jwtInput.value);
  if (!d.validFormat) return;
  const past = Math.floor(Date.now() / 1000) - 600;
  jwtInput.value = await signJwt(d.header, { ...d.payload, exp: past }, secretInput.value);
  await refreshJwt();
});

document.getElementById('jwt-btn-algnone').addEventListener('click', async () => {
  const d = decodeJwt(jwtInput.value);
  const payload = d.validFormat ? { ...d.payload, role: 'admin' } : { sub: 'attacker', role: 'admin' };
  jwtInput.value = `${encodeJsonB64({ alg: 'none', typ: 'JWT' })}.${encodeJsonB64(payload)}.`;
  await refreshJwt();
});

initJwt();

// --- TAB 2: OAuth 2.0 + PKCE ---
const pkceStartBtn = document.getElementById('pkce-btn-start');
const pkceAuthBtn = document.getElementById('pkce-btn-auth');
const pkceExBtn = document.getElementById('pkce-btn-exchange');
const pkceAtkBtn = document.getElementById('pkce-btn-attack');
const pkceStatus = document.getElementById('pkce-status');
const pkceStateOut = document.getElementById('pkce-state-out');
const pkceLogOut = document.getElementById('pkce-log-out');

let pkceState = { verifier: '', challenge: '', code: '' };

function setPkceStatus(msg, ok = null) {
  pkceStatus.textContent = msg;
  pkceStatus.className = ok === null ? 'auth-verdict' : `auth-verdict ${ok ? 'is-ok' : 'is-bad'}`;
}

pkceStartBtn.addEventListener('click', async () => {
  const verifier = generateCodeVerifier();
  const challenge = await computeCodeChallenge(verifier);
  pkceState = { verifier, challenge, code: '' };
  pkceStateOut.textContent = JSON.stringify({ code_verifier: verifier, code_challenge_method: 'S256', code_challenge: challenge }, null, 2);
  pkceLogOut.textContent = '1) Client generated high-entropy code_verifier and SHA-256 code_challenge.';
  pkceAuthBtn.disabled = false;
  pkceExBtn.disabled = true;
  pkceAtkBtn.disabled = true;
  setPkceStatus('Step 1 complete: ready to redirect user to /authorize');
});

pkceAuthBtn.addEventListener('click', () => {
  pkceState.code = 'ac_' + Math.random().toString(36).slice(2, 10);
  pkceStateOut.textContent = JSON.stringify({ ...pkceState, auth_code: pkceState.code }, null, 2);
  pkceLogOut.textContent += `\n2) GET /authorize?response_type=code&code_challenge=${pkceState.challenge.slice(0, 16)}...\n   <- Redirected back with code=${pkceState.code}`;
  pkceExBtn.disabled = false;
  pkceAtkBtn.disabled = false;
  setPkceStatus('Step 2 complete: Authorization Code issued (bound to code_challenge)');
});

pkceExBtn.addEventListener('click', async () => {
  const res = await verifyPkceExchange(pkceState.challenge, pkceState.verifier);
  pkceLogOut.textContent += `\n3) POST /oauth/token { code: "${pkceState.code}", code_verifier: "${pkceState.verifier.slice(0, 12)}..." }\n   -> Server SHA256(verifier) == stored challenge -> 200 OK (access_token + id_token issued)`;
  setPkceStatus(res.ok ? 'SUCCESS — PKCE verified! Access & ID tokens issued.' : 'FAILED', res.ok);
});

pkceAtkBtn.addEventListener('click', async () => {
  const fakeVerifier = 'attacker-guessed-verifier-12345';
  const res = await verifyPkceExchange(pkceState.challenge, fakeVerifier);
  pkceLogOut.textContent += `\nATTACK) Attacker stole code=${pkceState.code} and sent fake code_verifier.\n   -> Server SHA256(fake) != stored challenge -> 400 invalid_grant!`;
  setPkceStatus('BLOCKED — Attacker rejected (400 invalid_grant) without original code_verifier!', !res.ok);
});

// --- TAB 3: RBAC + ABAC ---
const rbacIds = ['rbac-role', 'rbac-sdept', 'rbac-stenant', 'rbac-action', 'rbac-rdept', 'rbac-rtenant', 'rbac-class', 'rbac-mfa'];
function refreshRbac() {
  const subject = {
    role: document.getElementById('rbac-role').value,
    dept: document.getElementById('rbac-sdept').value,
    tenantId: document.getElementById('rbac-stenant').value,
    mfa: document.getElementById('rbac-mfa').checked
  };
  const action = document.getElementById('rbac-action').value;
  const resource = {
    ownerDept: document.getElementById('rbac-rdept').value,
    tenantId: document.getElementById('rbac-rtenant').value,
    classification: document.getElementById('rbac-class').value
  };
  const res = evaluateAccessPolicy(subject, action, resource);
  const v = document.getElementById('rbac-verdict');
  v.textContent = `${res.allow ? 'ALLOW' : 'DENY'} (${res.matchedRule})`;
  v.className = `auth-verdict ${res.allow ? 'is-ok' : 'is-bad'}`;
  document.getElementById('rbac-trace-out').textContent = res.trace.join('\n');
}

for (const id of rbacIds) {
  document.getElementById(id)?.addEventListener('change', refreshRbac);
}
refreshRbac();
