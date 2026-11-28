import test from 'node:test';
import assert from 'node:assert/strict';
import {
  signJwt,
  verifyJwt,
  generateCodeVerifier,
  computeCodeChallenge,
  verifyPkceExchange,
  evaluateAccessPolicy,
  encodeJsonB64
} from './authEngine.js';

test('JWT signing, verification, tamper detection, and expiration', async () => {
  const secret = 'super-secret-signing-key';
  const now = 1_700_000_000;
  const token = await signJwt(
    { alg: 'HS256', typ: 'JWT' },
    { sub: 'usr_101', role: 'viewer', iat: now, exp: now + 3600 },
    secret
  );

  const ok = await verifyJwt(token, secret, now + 10);
  assert.equal(ok.valid, true);

  // Tamper payload to escalate role without re-signing
  const [h, , s] = token.split('.');
  const tampered = `${h}.${encodeJsonB64({ sub: 'usr_101', role: 'admin', exp: now + 3600 })}.${s}`;
  const badSig = await verifyJwt(tampered, secret, now + 10);
  assert.equal(badSig.valid, false);
  assert.match(badSig.reason, /Invalid signature/);

  // Expired token
  const expired = await verifyJwt(token, secret, now + 4000);
  assert.equal(expired.valid, false);
  assert.match(expired.reason, /expired/i);

  // Reject alg=none
  const noneTok = `${encodeJsonB64({ alg: 'none', typ: 'JWT' })}.${encodeJsonB64({ role: 'admin' })}.sig`;
  const noneRes = await verifyJwt(noneTok, secret, now);
  assert.equal(noneRes.valid, false);
  assert.match(noneRes.reason, /alg=none/);
});

test('PKCE code_verifier and S256 code_challenge verification', async () => {
  const verifier = generateCodeVerifier();
  const challenge = await computeCodeChallenge(verifier);

  const legit = await verifyPkceExchange(challenge, verifier);
  assert.equal(legit.ok, true);

  const attacker = await verifyPkceExchange(challenge, 'wrong-stolen-verifier-guess');
  assert.equal(attacker.ok, false);
});

test('RBAC + ABAC policy evaluator enforces tenant, MFA, dept, and role rules', () => {
  // Cross-tenant always denied
  const crossTenant = evaluateAccessPolicy(
    { role: 'admin', dept: 'eng', tenantId: 'acme', mfa: true },
    'read',
    { ownerDept: 'eng', tenantId: 'globex', classification: 'internal' }
  );
  assert.equal(crossTenant.allow, false);
  assert.equal(crossTenant.matchedRule, 'abac-tenant-isolation');

  // Admin delete requires MFA
  const noMfa = evaluateAccessPolicy(
    { role: 'admin', dept: 'eng', tenantId: 'acme', mfa: false },
    'delete',
    { ownerDept: 'eng', tenantId: 'acme', classification: 'internal' }
  );
  assert.equal(noMfa.allow, false);
  assert.equal(noMfa.matchedRule, 'abac-mfa-required');

  // Editor can write in own dept, denied in other dept
  const ownDept = evaluateAccessPolicy(
    { role: 'editor', dept: 'billing', tenantId: 'acme', mfa: false },
    'write',
    { ownerDept: 'billing', tenantId: 'acme', classification: 'internal' }
  );
  assert.equal(ownDept.allow, true);

  const otherDept = evaluateAccessPolicy(
    { role: 'editor', dept: 'billing', tenantId: 'acme', mfa: false },
    'write',
    { ownerDept: 'eng', tenantId: 'acme', classification: 'internal' }
  );
  assert.equal(otherDept.allow, false);
});
