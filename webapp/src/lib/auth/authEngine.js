// Pure Web-Crypto JWT (HS256), OAuth 2.0 PKCE (S256), and RBAC/ABAC policy engine.
// Works in both browsers and Node 22+ with zero external dependencies.

const enc = new TextEncoder();
const dec = new TextDecoder();

export function toBase64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function encodeJsonB64(obj) {
  return toBase64Url(enc.encode(JSON.stringify(obj)));
}

export function decodeJsonB64(b64) {
  return JSON.parse(dec.decode(fromBase64Url(b64)));
}

async function hmacSha256(secret, data) {
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await globalThis.crypto.subtle.sign('HMAC', key, enc.encode(data));
  return toBase64Url(new Uint8Array(sig));
}

export async function signJwt(header, payload, secret) {
  const h = encodeJsonB64(header);
  const p = encodeJsonB64(payload);
  const signingInput = `${h}.${p}`;
  const sig = await hmacSha256(secret, signingInput);
  return `${signingInput}.${sig}`;
}

export function decodeJwt(token) {
  const parts = String(token || '').trim().split('.');
  if (parts.length !== 3) return { validFormat: false, error: 'JWT must have 3 dot-separated parts' };
  try {
    const header = decodeJsonB64(parts[0]);
    const payload = decodeJsonB64(parts[1]);
    return { validFormat: true, header, payload, signature: parts[2], signingInput: `${parts[0]}.${parts[1]}` };
  } catch (e) {
    return { validFormat: false, error: `Invalid Base64URL/JSON: ${e.message}` };
  }
}

export async function verifyJwt(token, secret, nowSec = Math.floor(Date.now() / 1000)) {
  const decoded = decodeJwt(token);
  if (!decoded.validFormat) return { valid: false, reason: decoded.error, decoded };
  if (!decoded.header.alg || decoded.header.alg.toLowerCase() === 'none') {
    return { valid: false, reason: 'Rejected insecure alg=none header', decoded };
  }
  if (decoded.header.alg !== 'HS256') {
    return { valid: false, reason: `Unsupported algorithm: ${decoded.header.alg}`, decoded };
  }
  const expectedSig = await hmacSha256(secret, decoded.signingInput);
  if (expectedSig !== decoded.signature) {
    return { valid: false, reason: 'Invalid signature (payload tampered or wrong secret)', decoded };
  }
  if (typeof decoded.payload.exp === 'number' && decoded.payload.exp <= nowSec) {
    return { valid: false, reason: `Token expired at exp=${decoded.payload.exp} (now=${nowSec})`, decoded };
  }
  return { valid: true, reason: 'Signature verified (HS256) and token is active', decoded };
}

export function generateCodeVerifier() {
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

export async function computeCodeChallenge(verifier) {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', enc.encode(verifier));
  return toBase64Url(new Uint8Array(digest));
}

export async function verifyPkceExchange(expectedChallenge, presentedVerifier) {
  const computed = await computeCodeChallenge(presentedVerifier);
  return {
    ok: computed === expectedChallenge,
    expectedChallenge,
    computedChallenge: computed
  };
}

export function evaluateAccessPolicy(subject, action, resource) {
  const trace = [];

  // 1. Hard multi-tenant boundary (ABAC deny-first)
  if (subject.tenantId !== resource.tenantId) {
    trace.push(`DENY: Tenant isolation mismatch (subject=${subject.tenantId} != resource=${resource.tenantId})`);
    return { allow: false, matchedRule: 'abac-tenant-isolation', trace };
  }
  trace.push(`PASS: Same tenant (${subject.tenantId})`);

  // 2. Confidentiality / MFA guard for destructive or sensitive operations
  if (action === 'delete' && !subject.mfa) {
    trace.push('DENY: Destructive action (delete) requires MFA=true');
    return { allow: false, matchedRule: 'abac-mfa-required', trace };
  }

  if (resource.classification === 'confidential' && subject.role === 'viewer') {
    trace.push('DENY: Viewers cannot access confidential resources');
    return { allow: false, matchedRule: 'abac-classification-deny', trace };
  }

  // 3. Role-based permissions (RBAC) + department attribute check (ABAC)
  if (subject.role === 'admin') {
    trace.push('ALLOW: Role admin within same tenant (MFA satisfied if delete)');
    return { allow: true, matchedRule: 'rbac-admin-allow', trace };
  }

  if (subject.role === 'editor') {
    if (action === 'delete') {
      trace.push('DENY: Role editor cannot delete resources');
      return { allow: false, matchedRule: 'rbac-editor-no-delete', trace };
    }
    if (action === 'write' && subject.dept !== resource.ownerDept) {
      trace.push(`DENY: Editor dept (${subject.dept}) != resource ownerDept (${resource.ownerDept})`);
      return { allow: false, matchedRule: 'abac-dept-mismatch', trace };
    }
    trace.push(`ALLOW: Editor permitted for ${action} in dept ${resource.ownerDept}`);
    return { allow: true, matchedRule: 'rbac-abac-editor-allow', trace };
  }

  if (subject.role === 'viewer' && action === 'read') {
    trace.push('ALLOW: Viewer permitted for non-confidential read');
    return { allow: true, matchedRule: 'rbac-viewer-read', trace };
  }

  trace.push(`DENY: Role ${subject.role} lacks permission for ${action}`);
  return { allow: false, matchedRule: 'default-deny', trace };
}
