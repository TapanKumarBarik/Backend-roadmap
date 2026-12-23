# Module 06: Security Headers and Hardening

<!-- hero: hld -->
**Track 09: Security Deep Dive · Lesson 7 of 8** · Prerequisites: [Module 00: OWASP Top 10 Overview](../00-owasp-top-10-overview/README.md), [Module 02: XSS and CSRF Defense](../02-xss-and-csrf/README.md), and [Track 02: HTTP Request-Response Fundamentals](../../01-request-response-fundamentals/README.md)

> [!sixty]
> 1. **HTTP security headers recruit the browser as an active enforcer.** Headers like `Strict-Transport-Security`, `Content-Security-Policy`, `X-Content-Type-Options`, and `X-Frame-Options` instruct the browser sandbox to block downgrade attacks, MIME sniffing, and clickjacking.
> 2. **HSTS stops SSL-stripping MITM attacks.** Without `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`, an attacker on public Wi-Fi can intercept the initial plain `http://` request before any redirect to `https://` occurs.
> 3. **Clickjacking abuses invisible iframes when frame protections are missing.** Setting both `X-Frame-Options: DENY` and CSP `frame-ancestors 'none'` prevents attackers from overlaying transparent bank/admin UIs under decoy buttons.
> 4. **Always set `X-Content-Type-Options: nosniff` and strip server banners.** `nosniff` stops browsers from executing an uploaded `.png` as HTML/JS, while stripping `Server` and `X-Powered-By` reduces reconnaissance signal.
> 5. **Shift hardening left into CI/CD and error handlers.** Disable `debug=True` in production (log tracebacks to SIEM, return generic `500`), and run `pip-audit`, `npm audit`, and `trivy` on every build.

---

> [!TIP]
> **The Golden Rule of System Hardening**  
> Never rely on single-tier application security or assume client browsers will act defensively by default. **HTTP Security Headers** instruct the browser runtime to execute active defensive controls on your behalf: enforce strict HTTPS encryption (HSTS), refuse hostile iframe embedding (Clickjacking), prevent malicious MIME-type execution (`nosniff`), and restrict executable script origins (CSP). Configure headers centrally in global middleware, strip server technology fingerprinting banners (`Server`, `X-Powered-By`), and shift dependency vulnerability scanning (`pip-audit`, `trivy`) into CI/CD pipelines to eliminate known CVEs before deployment.

## Roadmap

A single missing response header or a forgotten `debug=True` flag can undermine an otherwise well-engineered backend—enabling clickjacking wire transfers, SSL-stripping on public Wi-Fi, or stack-trace credential leaks. This lesson establishes a production-grade HTTP header baseline and CI/CD hardening pipeline.

After this lecture you will be able to:
- Configure HSTS (`Strict-Transport-Security`) safely to prevent SSL-stripping MITM downgrades without locking out subdomains.
- Prevent clickjacking (`X-Frame-Options: DENY`, CSP `frame-ancestors 'none'`) and MIME-confusion XSS (`X-Content-Type-Options: nosniff`).
- Lock down `Referrer-Policy`, `Permissions-Policy`, and cookie attributes (`__Host-`, `Secure`, `HttpOnly`, `SameSite`).
- Eliminate `A05: Security Misconfiguration` and `A06: Vulnerable Components` using generic error handlers, banner stripping, and automated `pip-audit`/`trivy` CI gates.

> [!key]
> Centralize `Strict-Transport-Security`, `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `frame-ancestors 'none'`, and generic `500` error handling in edge/app middleware, and gate every release on automated dependency CVE scans.

---

## 1. Architectural Blueprint & Mental Models

Hardening is an architectural envelope that spans the edge ingress, reverse proxy, application middleware, and browser sandbox.

```mermaid
flowchart TD
    Browser["Browser Sandbox<br/>(DOM, Network Stack, HSTS Cache)"] -->|"1. Inbound HTTPS"| Edge["Edge Ingress (CDN / NGINX / Envoy)<br/>(TLS 1.3 + Strip Server Banners)"]
    Edge -->|"2. Forward Request"| App["Backend Runtime<br/>(Headers MW + CORS + Generic Error)"]
    App -->|"3. Response"| Edge
    Edge -->|"4. Inject HSTS, CSP, nosniff, frame-ancestors"| Browser
```

### The SSL-Stripping Downgrade MITM Attack vs. HSTS Preload

Without HTTP Strict Transport Security (HSTS), an active Man-in-the-Middle (MITM) on an untrusted public network (e.g., airport Wi-Fi) intercepts plain HTTP traffic before the browser redirects to HTTPS:

```mermaid
sequenceDiagram
    actor Victim as Victim Browser
    participant MITM as SSL-Strip Attacker
    participant Origin as Bank (bank.com)

    alt Vulnerable (No HSTS)
        Victim->>MITM: GET http://bank.com/
        MITM->>Origin: GET https://bank.com/
        Origin-->>MITM: 200 OK (HTML + Cookies)
        MITM-->>Victim: 200 OK (Plaintext HTTP -> steals creds!)
    else Hardened (HSTS Preload)
        Victim->>Origin: Internal http -> https upgrade (TLS 1.3)
        Note over MITM: Cannot intercept or downgrade!
    end
```

> [!model]
> Think of **HTTP security headers** as **architectural building codes enforced by the browser inspector**: your backend stamps every response with rules ("never load over plain HTTP", "never render inside someone else's iframe", "never guess a file's MIME type"), and the browser sandbox refuses to violate them.

> [!pitfall]
> **Enabling `includeSubDomains; preload` on HSTS before every internal subdomain supports HTTPS.** Once a browser caches HSTS or loads the HSTS preload list, it refuses all plain `http://` connections to every subdomain—instantly breaking legacy internal tools that lack TLS certificates.

---

## 2. Systematic Taxonomic Reference Grids

### Enterprise HTTP Security Headers Matrix

| HTTP Header Name | Recommended Production Directive | Vulnerability Neutralized | Browser Enforcement Behavior | Common Risky Anti-Pattern |
| :--- | :--- | :--- | :--- | :--- |
| **`Strict-Transport-Security`** | `max-age=63072000; includeSubDomains; preload` | SSL-Stripping, Man-in-the-Middle (MITM), Protocol Downgrades. | Re-writes all `http://` URLs to `https://` internally before sending packets over the wire. | Setting short `max-age` or deploying before all subdomains support HTTPS (locks out users). |
| **`X-Content-Type-Options`** | `nosniff` | MIME-Confusion XSS, Drive-By Malicious Script Downloads. | Forbids the browser from "sniffing" response bodies into executable types; strictly honors `Content-Type`. | Missing header, allowing an uploaded avatar `.png` containing JS to be parsed as HTML. |
| **`X-Frame-Options`** | `DENY` | Clickjacking, UI Redressing, Invisible Overlays. | Forbids rendering the document inside `<frame>`, `<iframe>`, `<embed>`, or `<object>`. | Setting `ALLOW-FROM` (deprecated in modern browsers; use CSP `frame-ancestors`). |
| **`Content-Security-Policy`** | `default-src 'self'; script-src 'self'; object-src 'none'; frame-ancestors 'none';` | Stored/Reflected XSS, Data Exfiltration, Inline Event Hijacking. | Enforces whitelist of network origins permitted to execute scripts, styles, images, and fonts. | Adding `'unsafe-inline'` or `'unsafe-eval'`, completely gutting XSS protections. |
| **`Referrer-Policy`** | `strict-origin-when-cross-origin` | Information Disclosure, Token / PII leakage via `Referer` URL headers. | Sends full URL within same origin; sends only domain name on cross-origin HTTPS requests. | `unsafe-url` (leaks sensitive URL query parameters like reset tokens to external CDNs). |
| **`Permissions-Policy`** | `camera=(), microphone=(), geolocation=(), payment=()` | Browser Hardware API Abuse, Unauthorized Device Access. | Explicitly disables sensitive Web APIs for the document and all embedded iframes. | Omission, allowing compromised third-party scripts to request microphone or camera access. |

### Cookie Security Attributes: Production Baseline

| Cookie Attribute | Directive Syntax | Security Enforcement Role |
| :--- | :--- | :--- |
| **`Secure`** | `; Secure` | Cookie is transmitted *only* over encrypted TLS/HTTPS connections. Blocked on plain HTTP. |
| **`HttpOnly`** | `; HttpOnly` | Forbids client-side JavaScript (`document.cookie`) from accessing the cookie. Shields against XSS theft. |
| **`SameSite`** | `; SameSite=Lax` or `; SameSite=Strict` | Withholds cookie on cross-origin requests. Primary browser-side barrier against CSRF. |
| **Prefix: `__Host-`** | `__Host-session=...` | Browser enforces that cookie is `Secure`, has `Path=/`, and contains no `Domain` attribute (host-bound). |

---

## 3. Production War Story: The Clickjacking Wire Transfer

### Incident Post-Mortem

- **Severity**: SEV-1 (Financial Fraud & Account Depletion)
- **Time to Detect (TTD)**: 6 days (Discovered when hundreds of chargebacks were filed)
- **Time to Mitigate (TTM)**: 15 minutes (Edge NGINX header deployment)
- **Financial Impact**: \$1.85 Million in fraudulent peer-to-peer wire transfers executed.

```mermaid
sequenceDiagram
    actor Victim as Bank Customer
    participant Evil as FreeGamePromo.com
    participant Bank as BankPortal.com

    Victim->>Bank: Logs in (Session cookie active)
    Victim->>Evil: Opens promo page
    Note over Evil: Embeds BankPortal/transfer in invisible iframe
    Victim->>Evil: Clicks "Claim Gift Card"
    Note over Victim,Bank: Click hits hidden "Confirm \$500 Wire"
    Bank-->>Victim: 200 OK (\$500 sent to Attacker)
```

#### What Happened & Root Cause
An online remittance banking platform omitted `X-Frame-Options` and CSP `frame-ancestors` from its response headers. A malicious gaming site embedded the bank's `/transfer/quick-send` page within a transparent `<iframe>` styled with CSS `opacity: 0.0001` and `z-index: 999`. 

The attacker positioned the bank's "Approve One-Click \$500 Wire" button directly beneath an attractive "Click to Play Free Game" button on the decoy site. When logged-in users clicked the game button, their clicks registered on the invisible bank frame, transferring money to attacker-controlled accounts.

#### The Fix & Architectural Hardening
1. **Global Frame Suppression**: Injected `X-Frame-Options: DENY` and `Content-Security-Policy: frame-ancestors 'none'` in the global reverse proxy layer.
2. **Re-Authentication for Sensitive Operations**: Mandated re-entering user passwords or confirming biometric MFA tokens prior to executing financial mutations.
3. **Automated Scanner in CI**: Configured continuous header verification using `Mozilla Observatory` and automated end-to-end Playwright tests to ensure no page can be framed.

---

## 4. Multi-Language Production Implementations: Global Security Headers Middleware

Below is the complete production-grade implementation of a security headers middleware across **Go**, **Node.js/TypeScript**, **Python**, and **C#**. Each client showcases:
- Complete injection of HSTS, CSP, `nosniff`, `X-Frame-Options`, `Referrer-Policy`, and `Permissions-Policy`.
- Stripping of sensitive information disclosure headers (`Server`, `X-Powered-By`).
- Enforcement of secure cookie attributes (`Secure`, `HttpOnly`, `SameSite=Lax`).
- Clean error boundaries preventing stack trace leakage.

### Go Implementation

```go
package hardening

import (
	"fmt"
	"net/http"
	"strings"
)

type SecurityConfig struct {
	IsProduction bool
	CSPPolicy    string
}

func DefaultSecurityConfig(isProduction bool) SecurityConfig {
	return SecurityConfig{
		IsProduction: isProduction,
		CSPPolicy: "default-src 'self'; " +
			"script-src 'self'; " +
			"style-src 'self' 'unsafe-inline'; " +
			"img-src 'self' data: https:; " +
			"object-src 'none'; " +
			"base-uri 'self'; " +
			"frame-ancestors 'none';",
	}
}

// SecurityHeadersMiddleware applies baseline security hardening headers to all HTTP responses
func SecurityHeadersMiddleware(cfg SecurityConfig, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()

		// 1. Enforce HTTPS via HSTS (2 years with subdomains and preload)
		if cfg.IsProduction {
			h.Set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload")
		}

		// 2. Prevent MIME-Sniffing
		h.Set("X-Content-Type-Options", "nosniff")

		// 3. Prevent Clickjacking (X-Frame-Options + CSP frame-ancestors)
		h.Set("X-Frame-Options", "DENY")

		// 4. Content Security Policy
		h.Set("Content-Security-Policy", cfg.CSPPolicy)

		// 5. Privacy & Device Permissions
		h.Set("Referrer-Policy", "strict-origin-when-cross-origin")
		h.Set("Permissions-Policy", "geolocation=(), microphone=(), camera=(), payment=()")

		// 6. Strip Fingerprinting Banners
		h.Del("Server")
		h.Del("X-Powered-By")

		next.ServeHTTP(w, r)
	})
}

// SetSecureSessionCookie sets an enterprise-hardened session cookie
func SetSecureSessionCookie(w http.ResponseWriter, name, value string, isProduction bool) {
	cookie := &http.Cookie{
		Name:     "__Host-" + name,
		Value:    value,
		Path:     "/",
		Secure:   true, // Mandatory for __Host- prefix
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   3600 * 24, // 24 hours
	}
	http.SetCookie(w, cookie)
}
```

---

### Node.js / TypeScript Implementation

```typescript
import { Request, Response, NextFunction } from 'express';

export interface HardeningOptions {
  isProduction: boolean;
  cspDirectives?: string;
}

export function securityHardeningMiddleware(options: HardeningOptions) {
  const defaultCSP = 
    "default-src 'self'; " +
    "script-src 'self'; " +
    "style-src 'self' 'unsafe-inline'; " +
    "img-src 'self' data: https:; " +
    "object-src 'none'; " +
    "base-uri 'self'; " +
    "frame-ancestors 'none';";

  const cspPolicy = options.cspDirectives || defaultCSP;

  return (req: Request, res: Response, next: NextFunction): void => {
    // 1. Strict Transport Security (HSTS)
    if (options.isProduction) {
      res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
    }

    // 2. MIME-type sniffing suppression
    res.setHeader('X-Content-Type-Options', 'nosniff');

    // 3. Clickjacking defenses
    res.setHeader('X-Frame-Options', 'DENY');

    // 4. Content Security Policy
    res.setHeader('Content-Security-Policy', cspPolicy);

    // 5. Referrer and Browser Feature Controls
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');

    // 6. Strip Information Disclosure Headers
    res.removeHeader('X-Powered-By');
    res.removeHeader('Server');

    next();
  };
}

// Hardened production error handler: Zero stack trace leakage
export function productionErrorHandler(err: Error, req: Request, res: Response, next: NextFunction): void {
  // Log detailed stack trace internally for telemetry (SIEM / Sentry)
  console.error(JSON.stringify({
    event: 'UNHANDLED_EXCEPTION',
    error: err.message,
    stack: err.stack,
    path: req.path,
    ip: req.ip,
  }));

  // Return sanitized generic payload to external clients
  res.status(500).json({
    error: 'InternalServerError',
    message: 'An unexpected error occurred. Please contact support.',
  });
}
```

---

### Python Implementation

```python
import logging
from fastapi import FastAPI, Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

logger = logging.getLogger("security.hardening")

class SecurityHardeningMiddleware(BaseHTTPMiddleware):
    def __init__(self, app: FastAPI, is_production: bool = True):
        super().__init__(app)
        self.is_production = is_production
        self.csp_policy = (
            "default-src 'self'; "
            "script-src 'self'; "
            "style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data: https:; "
            "object-src 'none'; "
            "base-uri 'self'; "
            "frame-ancestors 'none';"
        )

    async def dispatch(self, request: Request, call_next):
        response: Response = await call_next(request)

        # 1. HSTS (Enforced over HTTPS in production)
        if self.is_production:
            response.headers["Strict-Transport-Security"] = (
                "max-age=63072000; includeSubDomains; preload"
            )

        # 2. Prevent MIME Sniffing
        response.headers["X-Content-Type-Options"] = "nosniff"

        # 3. Clickjacking Mitigation
        response.headers["X-Frame-Options"] = "DENY"

        # 4. Content Security Policy
        response.headers["Content-Security-Policy"] = self.csp_policy

        # 5. Referrer Policy & Device Permissions
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = (
            "camera=(), microphone=(), geolocation=(), payment=()"
        )

        # 6. Strip Fingerprinting Headers
        response.headers.pop("Server", None)
        response.headers.pop("X-Powered-By", None)

        return response

# Production Generic Error Handler: Sanitizes internal tracebacks
async def generic_exception_handler(request: Request, exc: Exception):
    logger.error("Unhandled application exception", exc_info=exc, extra={"path": request.url.path})
    return JSONResponse(
        status_code=500,
        content={"error": "InternalServerError", "message": "An unexpected error occurred."}
    )
```

---

### C# / .NET Implementation

```csharp
using System.Threading.Tasks;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Hosting;

namespace SecurityTrack.Hardening
{
    public class SecurityHeadersMiddleware
    {
        private readonly RequestDelegate _next;
        private readonly bool _isProduction;

        private const string CspPolicy = 
            "default-src 'self'; " +
            "script-src 'self'; " +
            "style-src 'self' 'unsafe-inline'; " +
            "img-src 'self' data: https:; " +
            "object-src 'none'; " +
            "base-uri 'self'; " +
            "frame-ancestors 'none';";

        public SecurityHeadersMiddleware(RequestDelegate next, IHostEnvironment env)
        {
            _next = next;
            _isProduction = env.IsProduction();
        }

        public async Task InvokeAsync(HttpContext context)
        {
            context.Response.OnStarting(() =>
            {
                var headers = context.Response.Headers;

                // 1. HSTS
                if (_isProduction)
                {
                    headers["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains; preload";
                }

                // 2. MIME sniffing suppression
                headers["X-Content-Type-Options"] = "nosniff";

                // 3. Clickjacking prevention
                headers["X-Frame-Options"] = "DENY";

                // 4. Content Security Policy
                headers["Content-Security-Policy"] = CspPolicy;

                // 5. Referrer & Permissions Policy
                headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
                headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=(), payment=()";

                // 6. Strip Fingerprinting
                headers.Remove("Server");
                headers.Remove("X-Powered-By");

                return Task.CompletedTask;
            });

            await _next(context);
        }
    }
}
```

---

## 5. Practical Hands-On Verification CLI Workflows

### Step 1: Inspect Security Headers via cURL

```bash
curl -s -I "http://localhost:8080/health"
```

**Expected Wire Response Headers:**
```http
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Content-Security-Policy: default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none';
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()
```

---

### Step 2: Automated Dependency Vulnerability Scanning (Shift-Left)

Audit production dependencies against national CVE databases:

```bash
# Python: Check installed virtualenv or requirements.txt for unpatched CVEs
pip-audit --desc
```

**Expected Scanner Output:**
```
Found 0 known vulnerabilities in 38 packages
```

---

### Step 3: Container Image Security Scan

Scan your application's Docker image using `trivy` to detect base image operating system vulnerabilities:

```bash
trivy image --severity HIGH,CRITICAL my-company/backend-api:latest
```

**Expected Wire Output:**
```
my-company/backend-api:latest (debian 12.5)
===========================================
Total: 0 (HIGH: 0, CRITICAL: 0)
```

---

## 6. Operational Validation Checkpoints (Scenario Quizzes)

### Checkpoint 1: HSTS Preload Rollout Pitfalls
<details>
<summary><strong>Scenario Assessment:</strong> An infrastructure engineer enables <code>Strict-Transport-Security: max-age=63072000; includeSubDomains; preload</code> on a company's apex domain (<code>company.com</code>). Three hours later, an internal legacy service hosted at <code>http://billing.internal.company.com</code> that only supports plain HTTP becomes completely unreachable for all employees worldwide. Why?</summary>

```
Options:
A) The browser clears DNS caches when HSTS headers are received.
B) HSTS `includeSubDomains` instructs browsers to permanently force HTTPS on all existing and future subdomains; browsers cache this directive for 2 years (63,072,000s) and refuse to establish unencrypted HTTP connections.
C) The billing server ran out of ephemeral TCP sockets.
D) Preload requires signing every HTTP response with a hardware TPM.
```

**Answer:**
**B is correct.** The `includeSubDomains` directive applies the strict HTTPS enforcement to every subdomain under `company.com`. Because `max-age` is sticky (browsers cache it locally for the entire duration), any legacy or internal subdomain that lacks a valid TLS certificate becomes completely inaccessible. Remediate by validating TLS certificates across *all* subdomains prior to adding `includeSubDomains`, or using separate root domains for legacy non-HTTPS infrastructure.

</details>

---

### Checkpoint 2: The Dangers of MIME-Sniffing
<details>
<summary><strong>Scenario Assessment:</strong> A user uploads an avatar image file called <code>profile.jpg</code>. The file actually contains <code>&lt;script&gt;alert(document.cookie)&lt;/script&gt;</code>. The server stores the file and serves it back with <code>Content-Type: image/jpeg</code>. If <code>X-Content-Type-Options: nosniff</code> is missing, what could happen in older browsers?</summary>

```
Options:
A) The browser will reject the download with HTTP 415.
B) The browser performs MIME-sniffing: detects HTML tags in the file payload, overrides the server's `Content-Type`, parses the file as HTML, and executes the embedded script within the application origin.
C) The server's hard drive becomes corrupted due to binary mismatch.
D) The image renders as an empty grey box.
```

**Answer:**
**B is correct.** Without `nosniff`, browsers attempt to determine content types heuristically (MIME-sniffing). If an image contains HTML or JavaScript syntax, the browser may ignore `Content-Type: image/jpeg` and parse it as `text/html`, triggering Stored XSS. The `X-Content-Type-Options: nosniff` header forces the browser to strictly honor the server's declared `Content-Type` without guessing.

</details>

---

### Checkpoint 3: Production Error Boundaries & Information Disclosure
<details>
<summary><strong>Scenario Assessment:</strong> An unhandled database connection exception occurs in an API endpoint. With <code>debug=True</code> enabled, the framework renders a detailed debug screen displaying the database connection string (including username and password), local variables, and file paths. Which OWASP risk does this violate?</summary>

```
Options:
A) A01 Broken Access Control.
B) A05 Security Misconfiguration; internal implementation details and sensitive credentials leak via unhandled client tracebacks.
C) A10 Server-Side Request Forgery.
D) A04 Insecure Design.
```

**Answer:**
**B is correct.** This is an **A05: Security Misconfiguration** vulnerability. Running applications with `debug=True` in production leaks source code, directory structures, environment variables, and database credentials directly to end users and attackers. In production, applications must catch all unhandled exceptions, log the stack trace to an internal logging aggregator (SIEM), and return a sanitized, generic error response (HTTP 500) to the caller.

</details>

---

> [!cheatsheet] Security Headers & Hardening — Master Cheat Sheet
> ### 1. Production HTTP Header Baseline
> - **`Strict-Transport-Security`:** `max-age=63072000; includeSubDomains; preload` (only after all subdomains support HTTPS).
> - **`Content-Security-Policy`:** `default-src 'self'; script-src 'self'; object-src 'none'; frame-ancestors 'none';`
> - **`X-Content-Type-Options`:** `nosniff` (blocks MIME-confusion XSS).
> - **`X-Frame-Options`:** `DENY` (legacy fallback alongside `frame-ancestors 'none'`).
> - **`Referrer-Policy`:** `strict-origin-when-cross-origin` (prevents leaking query tokens).
> - **`Permissions-Policy`:** `camera=(), microphone=(), geolocation=(), payment=()`.
>
> ### 2. Production Hardening Checklist
> - [ ] Strip `Server` and `X-Powered-By` headers at the reverse proxy / middleware
> - [ ] Ensure `debug=False` in production; log stack traces internally and return generic `500`
> - [ ] Run `pip-audit`, `npm audit`, and `trivy` in CI/CD to fail builds on critical CVEs
> - [ ] Verify headers continuously with `curl -s -I` and Mozilla Observatory

---

## Interview questions

> [!interview]
> **How does an SSL-stripping MITM attack work, and how does HSTS preload stop it?**  
> When a user types `bank.com`, the browser defaults to `http://bank.com` on the first request. An active MITM on public Wi-Fi intercepts that plain HTTP request, proxies it to `https://bank.com` behind the scenes, and serves plain HTTP back to the victim—stealing credentials and cookies. HSTS preload bakes the domain into browsers so the very first request is upgraded internally to `https://` before any packet hits the wire.

> [!interview]
> **What is Clickjacking, and why should you set both `X-Frame-Options: DENY` and CSP `frame-ancestors 'none'`?**  
> Clickjacking embeds a target app (e.g., a bank's one-click transfer page) inside a transparent `<iframe>` beneath a decoy button on a malicious site. `Content-Security-Policy: frame-ancestors 'none'` is the modern standard supporting fine-grained origin lists and multi-ancestor checks, while `X-Frame-Options: DENY` covers legacy user agents.

> [!interview]
> **Why is `Referrer-Policy: unsafe-url` dangerous for SaaS applications?**  
> `unsafe-url` sends the full URL—including path and query parameters like `?reset_token=...` or `?invite=...`—in the `Referer` header to every third-party analytics script, CDN, or external link target. `strict-origin-when-cross-origin` strips paths and query strings on cross-origin requests.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Security Headers & Hardening Quiz](/practice/quiz/backend-sec-security-headers-and-hardening/).

<details>
<summary><strong>1. Which HTTP header prevents browsers from MIME-sniffing an uploaded <code>.png</code> file and executing it as HTML/JavaScript?</strong></summary>

<code>X-Content-Type-Options: nosniff</code>.
</details>

<details>
<summary><strong>2. What vulnerability does <code>X-Frame-Options: DENY</code> paired with CSP <code>frame-ancestors 'none'</code> neutralize?</strong></summary>

**Clickjacking** (UI redressing via invisible iframes).
</details>

<details>
<summary><strong>3. Why should you verify that all subdomains have valid HTTPS before deploying <code>Strict-Transport-Security: max-age=63072000; includeSubDomains; preload</code>?</strong></summary>

Because browsers will refuse plain HTTP connections to every subdomain for up to two years (or permanently if preloaded), locking out any HTTP-only subdomain.
</details>

<details>
<summary><strong>4. What is the recommended <code>Referrer-Policy</code> value to avoid leaking sensitive query parameters to third-party domains?</strong></summary>

<code>strict-origin-when-cross-origin</code>.
</details>

<details>
<summary><strong>5. Why should <code>Server: nginx/1.18.0</code> and <code>X-Powered-By: Express</code> headers be stripped in production?</strong></summary>

They expose exact runtime/proxy versions to automated scanners, making it trivial for attackers to target version-specific CVEs.
</details>

<details>
<summary><strong>6. What is the correct production behavior when an unhandled exception occurs in a backend route?</strong></summary>

Log the full stack trace and context internally to your SIEM/log aggregator, and return a sanitized generic `500 Internal Server Error` response to the client without exposing code or environment details.
</details>

---

## 7. Further Reading & Sources

- [OWASP Secure Headers Project](https://owasp.org/www-project-secure-headers/)
- [Mozilla Observatory: Security Headers Analysis](https://observatory.mozilla.org/)
- [MDN Web Docs: Strict-Transport-Security (HSTS)](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Strict-Transport-Security)
- [Pip-Audit: Known Vulnerability Scanner for Python](https://pypi.org/project/pip-audit/)
- [Trivy: Comprehensive Security Scanner for Containers & Dependencies](https://github.com/aquasecurity/trivy)

---

## Next Steps

Now that individual attack surfaces, rate limits, secrets, and baseline security headers are mastered, proceed to the final cumulative milestone:

- Next Module: **[07-capstone-project](../07-capstone-project/README.md)** (End-to-End Security Hardening Capstone: Audit and remediate a live, vulnerable enterprise banking application).
- Track Index: [README.md](../README.md)
