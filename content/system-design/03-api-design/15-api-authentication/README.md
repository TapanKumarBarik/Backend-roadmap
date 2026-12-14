# Lesson 15: API Authentication — API Keys vs JWT vs HMAC Signatures vs mTLS

<!-- hero: hld -->
**Track 03: API Design · Lesson 15 of 23** · Prerequisites: [Lesson 14: Throttling vs Rate Limiting vs Quotas](../14-throttling-vs-rate-limiting-vs-quotas/README.md), [Lesson 11: API Error Handling](../11-api-error-handling/README.md) · Estimated Reading Time: 34 minutes · Target Audience: Backend and security engineers choosing how callers prove identity for browsers, mobile apps, partners, webhooks, and service meshes.

> [!sixty]
> 1. **Match the credential to the caller.** Use `HttpOnly` session cookies (or OAuth PKCE) for browsers, OAuth PKCE for mobile, HMAC or client-credentials for server-to-server partners, and mTLS for internal meshes—never ship static API keys in mobile or JS bundles.
> 2. **JWTs trade instant revocation for local verification.** A 15-minute JWT + refresh token limits leaked-token exposure by 672× compared to a 7-day JWT; use opaque tokens when instant revocation is mandatory.
> 3. **Verify webhooks on raw bytes with constant-time comparison.** Parsing and re-serializing JSON breaks signatures; always compute HMAC over `timestamp + raw_body`, enforce a ~300 s replay window, and compare with `hmac.compare_digest` / `timingSafeEqual`.
> 4. **Hash API keys at rest and support dual-key rotation.** Never pass keys in query strings (which leak into access logs and `Referer` headers); show them once on creation and allow two active keys during rotation.
> 5. **mTLS proves service identity, not authorization.** Mutual TLS authenticates *which* service opened the connection (`spiffe://...`), but you still need policies and user context to decide *what* it may do.

> [!TIP]
> **Free PDF Notes:** [Download SD-C-015.pdf](/notes/system-design/SD-C-015.pdf)

## Roadmap

Every API boundary needs an authentication mechanism that fits its threat model, revocation requirements, and caller environment.

After this lecture you will be able to:
- Select the right authentication mechanism (API key, session cookie, JWT, opaque token, HMAC, or mTLS) for each caller type.
- Quantify stolen-token exposure windows and introspection QPS at scale.
- Implement replay-resistant webhook verification over raw request bytes using constant-time comparison.
- Design zero-downtime key rotation and internal auth failure telemetry without leaking details to attackers.

> [!key]
> Match authentication to the caller: keep API keys off mobile/JS clients, keep JWTs short-lived (5–15 min), verify HMAC webhooks on raw bytes with a timestamp window and constant-time compare, and pair mTLS with explicit authorization.

> [!NOTE]
> **The Golden Rule of API Authentication:** Match the proof to the caller—**never ship API keys in mobile/JS**, keep JWTs **short-lived**, verify webhooks on the **raw body** with **constant-time** compare and a timestamp window, and remember **mTLS ≠ authorization**.

---

## 1. Core Definition & Taxonomic Comparison

| Method | Identifies | Secret sent? | Revocation | Best for |
| :--- | :--- | :--- | :--- | :--- |
| **API key** | Calling app | Yes, every request | Delete key | Simple public APIs, usage tracking |
| **Session cookie** | Browser user | Session ID | Instant delete | Web apps |
| **JWT** | User/service + claims | Token | Hard until expiry | Many services verifying locally |
| **Opaque token** | User/service | Token | Instant | When revocation matters |
| **HMAC signing** | Key holder + body integrity | No—only signature | Rotate secret | Webhooks, partner APIs |
| **mTLS** | Calling service | No—private key local | Short-lived certs | Internal service-to-service |

---

## 2. Component Breakdown, Anatomy & Observability Gap

```mermaid
flowchart TD
    subgraph JWT
      direction TB
      A[Bearer eyJ...] --> B[Verify sig locally]
    end
    subgraph Opaque
      direction TB
      C[Bearer 8f3a...] --> D[Lookup / introspect]
      D --> E[Revoke = delete row]
    end
```

HMAC flow: sign `method + path + timestamp + SHA256(body)`; server recomputes; reject stale timestamps (replay).

> [!model]
> Think of **JWT** as a tamper-proof **passport** (any border agent with the public key can verify it locally until it expires), whereas an **opaque token** is a **coat-check ticket** (worthless without calling the central desk, which can cancel it instantly).

> [!pitfall]
> **Re-serializing JSON before verifying a webhook HMAC.** Formatting differences (key order, whitespace, Unicode escaping) alter the byte stream and cause intermittent `401`s—tempting engineers to disable verification altogether. Always hash the raw request body bytes.

> [!WARNING]
> **The Observability Gap:** Authn failures often appear as generic `401` at the edge while the real cause (bad sig, skew, wrong key id, expired JWT) lives in **auth service logs**. Emit reason codes internally (`sig_mismatch`, `ts_skew`, `unknown_kid`) without leaking them to attackers; metric `auth_fail_reason` separately from HTTP 401 rate.

---

## 3. Mathematical Model & Worked Security Windows

Replay window for webhooks: reject if

$$
|t_{\text{now}} - t_{\text{header}}| > 300\ \text{s}
$$

JWT access-token lifetime trade-off: expected stolen-token abuse window ≈ TTL. With TTL $= 15$ min vs $7$ days:

$$
\frac{7 \times 24 \times 60}{15} = 672\times\ \text{longer exposure}
$$

| Design | Exposure if leaked |
| :--- | :--- |
| JWT 15 min + refresh | Minutes |
| JWT 7 days | Days |
| Opaque + revoke | Until detection + delete |
| mTLS daily certs | ≤ cert lifetime |

**Headroom:** Prefer client-credentials short tokens over static keys for server-to-server.

---

## 4. Metrics, Percentiles & Distributions

| Metric | Signal |
| :--- | :--- |
| `401`/`403` rate | Authn vs authz mix |
| JWT verify p99 | CPU / key fetch |
| Webhook sig fail rate | Clock skew vs attacks |
| Key rotation dual-active | Zero-downtime readiness |

---

## 5. Compounding Effects at Scale

$N$ microservices each hitting introspection:

$$
\text{auth QPS} \approx \lambda \times N
$$

JWT local verify keeps auth QPS ≈ 0 beyond JWKS cache refresh; opaque needs cache or becomes a bottleneck.

| Pattern | Auth dependency per request |
| :--- | :--- |
| JWT + cached JWKS | Near zero |
| Opaque no cache | 1 lookup |
| Opaque + 30 s cache | ≪ 1 |
| mTLS | Handshake amortized |

---

## 6. Numbers Every Backend Engineer Must Know

| Item | Typical |
| :--- | :--- |
| Access JWT TTL | 5–15 min |
| Webhook skew | 5 min |
| Cookie flags | `HttpOnly`, `Secure`, `SameSite` |
| Mesh cert lifetime | ~24 h default |
| Compare | `hmac.compare_digest` / `CryptographicOperations.FixedTimeEquals` |

---

## 7. Protocol & Network Deep Dive

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server

    C->>S: POST + kid + ts + HMAC(ts + raw_body)
    S->>S: skew check + compare_digest
    alt ok
      S-->>C: 200 process idempotently
    else fail
      S-->>C: 401 Unauthorized
    end
```

mTLS: both sides present certificates during handshake—identity known **before** HTTP bytes (`spiffe://…`).

---

## 8. Hierarchical Budgets & Capacity Sizing

| Layer | Choice |
| :--- | :--- |
| Browser | Session cookie or OAuth code+PKCE |
| Mobile | OAuth PKCE user tokens—not API keys |
| Partner HTTP | HMAC or OAuth client credentials |
| Webhook ingress | HMAC + idempotent event IDs |
| Mesh east-west | mTLS (+ still authorize) |

---

## 9. Top Engineering Mitigation Techniques

1. Hash API keys at rest; show once; dual-key rotation.
2. Short JWT + refresh; opaque when revoke-critical.
3. HMAC with timestamp + raw body + constant-time compare.
4. mTLS for internal services via mesh.
5. Never put secrets in URLs or mobile binaries.

---

## 10. Production War Story (SEV-1 Post-Mortem)

**Impact:** Payment webhooks “verified” after `json.dumps(parsed)`—whitespace drift ⇒ intermittent `401`, then engineers disabled verification “temporarily.” Attackers forged `payment.succeeded`.

```mermaid
sequenceDiagram
    participant Provider
    participant API
    Provider->>API: raw body + sig
    API->>API: parse JSON then re-serialize
    API->>API: HMAC mismatch
    Note over API: verification disabled
    Provider->>API: forged event accepted
```

**Fix:** Sign raw bytes; staging canary on sig fail rate; idempotent event IDs.

---

## 11. Multi-Language Production Code

````carousel
```go
package webhook

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"math"
	"strconv"
	"time"
)

func Verify(raw []byte, ts int64, sigHex string, secret []byte, now time.Time) bool {
	if math.Abs(now.Sub(time.Unix(ts, 0)).Seconds()) > 300 {
		return false
	}
	mac := hmac.New(sha256.New, secret)
	mac.Write([]byte(strconv.FormatInt(ts, 10)))
	mac.Write([]byte("."))
	mac.Write(raw)
	expected := hex.EncodeToString(mac.Sum(nil))
	return hmac.Equal([]byte(expected), []byte(sigHex))
}
```
<!-- slide -->
```typescript
import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyWebhook(raw: Buffer, ts: string, sig: string, secret: Buffer, now = Date.now()): boolean {
  if (Math.abs(now / 1000 - Number(ts)) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${ts}.`).update(raw).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}
```
<!-- slide -->
```python
import hmac, hashlib, time

def verify_webhook(raw_body: bytes, ts: str, sig: str, secret: bytes) -> bool:
    if abs(time.time() - int(ts)) > 300:
        return False
    signed = ts.encode() + b"." + raw_body  # BEFORE JSON parsing
    expected = hmac.new(secret, signed, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, sig)
# then: if event_id already processed -> 200 skip (idempotent)
```
<!-- slide -->
```csharp
using System.Security.Cryptography;
using System.Text;

public static class WebhookVerifier
{
    public static bool Verify(ReadOnlySpan<byte> raw, long ts, string sigHex, byte[] secret, DateTimeOffset now)
    {
        if (Math.Abs((now.ToUnixTimeSeconds() - ts)) > 300) return false;
        var prefix = Encoding.UTF8.GetBytes(ts + ".");
        var data = new byte[prefix.Length + raw.Length];
        prefix.CopyTo(data, 0);
        raw.CopyTo(data.AsSpan(prefix.Length));
        var hash = HMACSHA256.HashData(secret, data);
        var expected = Convert.ToHexString(hash);
        return CryptographicOperations.FixedTimeEquals(
            Encoding.ASCII.GetBytes(expected),
            Encoding.ASCII.GetBytes(sigHex.ToUpperInvariant()));
    }
}
```
````

---

## 12. Hands-On CLI Verification Workflows

```bash
python -c "
import hmac,hashlib,time
secret=b'whsec_test'; body=b'{\"id\":\"evt_1\"}'; ts=str(int(time.time()))
sig=hmac.new(secret,(ts+'.').encode()+body,hashlib.sha256).hexdigest()
print(ts, sig)
"

# Decode JWT header/payload without verifying (debug only)
python -c "import base64,sys; p=sys.argv[1].split('.')[1]+'=='; print(base64.urlsafe_b64decode(p))" eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjMifQ.x
```

---

## 13. Common Mistakes to Avoid

- API key in mobile app or JS bundle.
- Long-lived JWTs without revocation strategy.
- Webhook HMAC over re-serialized JSON; `==` compare.
- Signing without timestamp (infinite replay).
- Treating mTLS as sufficient authorization.

---

## 14. Key Terms Glossary

| Term | Definition |
| :--- | :--- |
| **Bearer secret** | Whoever holds it can use it |
| **JWT** | Signed, self-contained token |
| **Opaque token** | Random reference, looked up |
| **Client credentials** | OAuth 2 flow for services |
| **HMAC** | Keyed hash proving sender + integrity |
| **Replay attack** | Resending a captured request |
| **Constant-time compare** | Same time on any mismatch |
| **mTLS** | Both sides present certificates |

---

## 15. Complete 12 System Design Interview Q&As

<details>
<summary><strong>Q1. Authenticate server-to-server how? [BASIC]</strong></summary>

mTLS, OAuth 2 client credentials with short-lived tokens, or HMAC—preferable to long-lived static API keys alone. Inside a mesh, mTLS is usually automatic.

</details>

<details>
<summary><strong>Q2. Why HMAC-sign requests? [BASIC]</strong></summary>

Proves sender and body integrity without sending the secret; with a timestamp window (e.g. 5 min) blocks replay.

</details>

<details>
<summary><strong>Q3. JWT vs opaque token? [BASIC]</strong></summary>

JWT: local verify, hard to revoke early. Opaque: lookup each time (or introspect), instant revoke.

</details>

<details>
<summary><strong>Q4. Cookie security flags? [BASIC]</strong></summary>

`HttpOnly` (no JS), `Secure` (HTTPS), `SameSite` (CSRF blunt). Sessions revoke by deleting the row.

</details>

<details>
<summary><strong>Q5. Mobile app—API key? [SCENARIO]</strong></summary>

No—extractable. User login via OAuth authorization code + PKCE; short-lived user access tokens. API keys only for server-side callers.

</details>

<details>
<summary><strong>Q6. Verify payment webhook? [SCENARIO]</strong></summary>

Raw body → HMAC-SHA256(ts + body) → constant-time compare → reject skew >5 min → process idempotently by event ID.

</details>

<details>
<summary><strong>Q7. API key leaked on GitHub—design already supports? [SCENARIO]</strong></summary>

Hashed storage, instant revoke, two active keys for rotation, per-key scopes, per-key usage logs.

</details>

<details>
<summary><strong>Q8. Internal services in Kubernetes—authn choice? [SCENARIO]</strong></summary>

Mesh mTLS for service identity; still pass user context (token/JWT) for user-scoped authorization on data planes.

</details>

<details>
<summary><strong>Q9. Why constant-time HMAC compare? [TRICKY]</strong></summary>

Normal `==` returns early; timing leaks matching prefix length—byte-by-byte guess. `compare_digest` / fixed-time equals closes it.

</details>

<details>
<summary><strong>Q10. mTLS everywhere—still need authorization? [TRICKY]</strong></summary>

Yes. mTLS proves which service; not what it may do or on behalf of which user. Need policies + user context.

</details>

<details>
<summary><strong>Q11. Why not put API keys in query strings? [TRICKY]</strong></summary>

URLs land in access logs, browser history, Referer headers, and crash dumps. Use `Authorization` / `X-API-Key` headers only.

</details>

<details>
<summary><strong>Q12. Can you revoke a JWT before expiry? [TRICKY]</strong></summary>

Not without extra state (denylist/version/`jti` store)—which reintroduces lookups. Prefer short TTL + refresh, or opaque tokens when instant revoke is mandatory.

</details>

---

## Interview questions

> [!interview]
> **When would you choose opaque tokens over JWTs (or vice versa)?**  
> Choose **JWTs** when many downstream microservices need to verify identity locally using cached JWKS public keys without hitting an auth database on every request. Choose **opaque tokens** when instant revocation (e.g., immediate session kill on logout or compromise) is mandatory and a fast lookup/introspection cache is acceptable.

> [!interview]
> **How do you securely verify incoming payment webhooks?**  
> Read the **raw request bytes** before any JSON parsing, check that `|now - timestamp| <= 300 s` to block replay attacks, compute `HMAC-SHA256(secret, timestamp + "." + raw_body)`, compare with a constant-time function (`hmac.compare_digest` / `timingSafeEqual`), and deduplicate by event ID for idempotency.

> [!interview]
> **Why shouldn't you embed an API key in a mobile app or browser SPA?**  
> Mobile binaries and JS bundles are public artifacts—anyone can extract the key in minutes. Use OAuth 2.0 Authorization Code flow with **PKCE** to issue short-lived user-scoped access tokens, and reserve static API keys for server-to-server callers.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question API Authentication Quiz](/practice/quizzes/api-design-authentication/).

<details>
<summary><strong>1. How much longer is a leaked 7-day JWT exposed compared to a 15-minute JWT?</strong></summary>

`672×` longer (`7 × 24 × 60 / 15 = 672`). Short-lived access tokens paired with refresh tokens sharply bound stolen-token abuse.
</details>

<details>
<summary><strong>2. Why must webhook HMAC verification use the raw request body instead of `json.dumps(parsed)`?</strong></summary>

Re-serializing parsed JSON can change whitespace, key ordering, or number formatting, causing valid signatures to fail verification.
</details>

<details>
<summary><strong>3. Why use `hmac.compare_digest` or `timingSafeEqual` instead of `==` when checking signatures?</strong></summary>

Standard `==` returns early on the first mismatched byte, leaking prefix match length via response timing and enabling byte-by-byte signature guessing.
</details>

<details>
<summary><strong>4. If N microservices each introspect an opaque token without caching at fleet RPS λ, what is the auth service QPS?</strong></summary>

Approximately `λ × N` QPS, which can turn the auth service into a bottleneck unless introspection results are cached briefly (e.g., 30 s) or JWTs with cached JWKS are used.
</details>

<details>
<summary><strong>5. Why should API keys never be sent in URL query strings?</strong></summary>

Query strings are recorded in web server access logs, browser history, `Referer` headers, and crash reports. Send keys only in `Authorization` or `X-API-Key` headers.
</details>

<details>
<summary><strong>6. Does mTLS between Kubernetes services eliminate the need for authorization?</strong></summary>

No. mTLS proves *which service* is calling (`spiffe://...`), not *what* it is allowed to do or on behalf of which user. You still need authorization policies and user context.
</details>

---

## 16. One-Page Master Cheat Sheet

> [!cheatsheet] API Authentication — Master Cheat Sheet
> ### 1. Mechanism Selection Matrix
> - **Browser:** `HttpOnly`, `Secure`, `SameSite` session cookie or OAuth + PKCE.
> - **Mobile:** OAuth + PKCE user tokens (never static API keys).
> - **Partner / Webhook:** HMAC (`ts + "." + raw_body`) or OAuth client credentials.
> - **Service Mesh:** mTLS (`spiffe://...`) + explicit authorization policies.
>
> ### 2. Security & Scale Rules
> - **JWT vs Opaque:** Short-lived JWT (~5–15 min) + cached JWKS for local verify; opaque for instant revocation.
> - **Webhook Replay Window:** Reject `|now - ts| > 300 s`; compare with constant-time equals; dedupe event IDs.
> - **API Keys:** Hash at rest, show once, support dual-key rotation, headers only (never URLs).
>
> ### 3. Security Review Checklist
> - [ ] Hash API keys at rest and never embed them in mobile/JS bundles or URLs
> - [ ] Verify webhook HMACs on raw bytes with a 300 s timestamp window and constant-time compare
> - [ ] Pair mTLS service identity with explicit authorization and user context propagation

---

## Free PDF notes

[SD-C-015.pdf](/notes/system-design/SD-C-015.pdf)

---

## Sources

- [OAuth 2.1 draft / RFC 6749](https://datatracker.ietf.org/doc/html/rfc6749)
- [RFC 7519: JWT](https://www.rfc-editor.org/rfc/rfc7519)
- [Stripe webhooks signatures](https://stripe.com/docs/webhooks/signatures)

---

## Next

Next: [Lesson 16: API Authorization & BOLA](../16-api-authorization-bola/README.md). Track: [API Design overview](../README.md).
