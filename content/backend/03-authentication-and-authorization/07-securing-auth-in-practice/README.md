# Securing Auth in Practice: Timing Attacks, Enumeration & Rate Limiting

<!-- hero: hld -->
**Track 03: Authentication & Authorization · Lesson 8 of 9** · Prerequisites: Sessions & cookies (`01-sessions-and-cookies`), MFA & password security (`05-mfa-and-password-security`)

> [!sixty]
> 1. **Attackers exploit side channels, not AES math.** Returning "User not found" vs. "Wrong password"—or returning in 4 ms vs. 340 ms—lets attackers enumerate valid accounts at 99%+ accuracy.
> 2. **Always run a dummy Argon2id/bcrypt hash for missing users.** Executing the same ~300 ms password verification against a pre-computed dummy hash equalizes response latency and closes timing oracles.
> 3. **Return one uniform error envelope.** Login and password-reset endpoints must return identical status codes and messages (`401 Invalid email or password`, `200 If an account exists...`) whether the email exists or not.
> 4. **Rate-limit by both IP and target username.** Per-IP limits alone fail against residential proxy botnets spraying 50,000 IPs against one executive account; enforce dual-key sliding windows in Redis.
> 5. **Redact credentials from all log streams.** Logging raw `req.body` leaks plaintext passwords and API keys into Datadog, Splunk, and developer consoles.

> [!TIP]
> **The Golden Rule:** Attackers rarely break cryptography; they exploit side channels and authentication seams. Always return generic error messages ("Invalid email or password"), always compute a **dummy hash** when a user does not exist to equalize response latency against timing attacks, and always combine IP-level with account-level rate limiting to stop credential stuffing.

## Roadmap

Even with Argon2id and TLS 1.3 in place, authentication endpoints leak user rosters and fall to distributed credential stuffing if timing paths, error messages, rate-limit keys, or error logs are asymmetric.

After this lecture you will be able to:
- Eliminate account-enumeration timing oracles on `/login` using pre-computed dummy password hashes.
- Design uniform, non-enumerating error responses for login and password-reset flows.
- Defeat distributed credential stuffing and password spraying using dual-key (IP + account) Redis sliding-window rate limiters.
- Prevent credential leaks in centralized logs by redacting sensitive request fields before serialization.

> [!key]
> Hardened authentication endpoints equalize execution time with dummy hashes, emit uniform error envelopes, enforce dual-key (IP + username) rate limits, and scrub credentials from logs.

---

## 1. Visual Mental Model: The Timing Oracle & Constant-Time Login Defense

When a user submits credentials, verifying a password using Argon2id or bcrypt takes 200–400ms of intensive CPU execution. If an application exits early when an email is not found, response latency instantly reveals whether an account exists.

#### 1a. Rate Limiting & Constant-Time Hash

```mermaid
flowchart TD
    Rate{"POST /login: Rate OK?"} -- No --> E429["429 Retry-After"]
    Rate -- Yes --> Exists{"User in DB?"}
    Exists -- Yes --> Real["Argon2id (Real, ~300ms)"]
    Exists -- No --> Dummy["Argon2id (Dummy, ~300ms)"]

    classDef proc fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    classDef check fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;
    classDef reject fill:#ef4444,stroke:#991b1b,stroke-width:2px,color:#fff;
    class Real,Dummy proc;
    class Rate,Exists check;
    class E429 reject;
```

#### 1b. Outcome & Uniform Response

```mermaid
flowchart TD
    Real["Real Hash Result"] --> Match{"Password Valid?"}
    Match -- Yes --> Ok["200 OK + Session/JWT"]
    Match -- No --> Fail["Audit Failed Attempt"]
    Dummy["Dummy Hash Result"] --> Fail
    Fail --> E401["401 Invalid Creds (~300ms)"]

    classDef proc fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    classDef check fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;
    classDef reject fill:#ef4444,stroke:#991b1b,stroke-width:2px,color:#fff;
    classDef success fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    class Real,Dummy,Fail proc;
    class Match check;
    class E401 reject;
    class Ok success;
```

---

## 2. Authentication Vulnerability & Mitigation Taxonomy

| Attack Vector | Mechanism | Typical Flaw | Production Mitigation |
| :--- | :--- | :--- | :--- |
| **Account Enumeration** | Measuring response latency or diffing error messages | Returning "User not found" vs "Wrong password", or $3\text{ms}$ vs $350\text{ms}$ latency | Uniform error messages, dummy password hash computation on missing users |
| **Credential Stuffing** | Replaying millions of breached username/password combos | No velocity checking across distributed IP botnets | Dual-layer rate limiting (IP-based + Username-based) via Redis sliding window |
| **Cross-Site Request Forgery (CSRF)** | Forcing victim browser to send authenticated cookies | Missing `SameSite` attribute or missing CSRF tokens | `SameSite=Lax` + Cryptographic double-submit CSRF cookie |
| **Timing Side-Channels** | Measuring string equality comparison speed | Using `==` or `===` which exits early on first non-matching byte | Constant-time comparisons (`crypto.timingSafeEqual` / `subtle.ConstantTimeCompare`) |
| **Session Fixation** | Forcing pre-allocated session ID onto victim | Not regenerating session cookie upon privilege change | Immediate session ID rotation and invalidation of old ID upon login |

> [!model]
> Think of a **dummy hash** like a **soundproof waiting room**: whether the receptionist found your file or not, they wait the exact same 300 ms behind a closed door before handing back a polite, identical envelope—so an eavesdropper outside with a stopwatch learns nothing.

> [!pitfall]
> **Rate-limiting only by client IP, or skipping password verification when `user == nil`.** Residential proxy botnets rotate IPs on every attempt to bypass per-IP limits, while early-return `if !exists { return 401 }` creates a 4 ms vs. 340 ms timing oracle that exposes every valid email in your database.

---

## 3. Production War Story: The Login Latency Timing Oracle Breach

### The Incident
A Fortune 500 enterprise single-sign-on (SSO) gateway protected corporate internal apps. The login endpoint returned a generic error message: `{"error": "Authentication failed"}` for both missing accounts and incorrect passwords.

However, an external penetration tester scripted a statistical timing test:
1. When querying a non-existent email (`ghost_9918@company.com`), the API returned in **4.2 milliseconds** (immediate DB empty lookup).
2. When querying a valid executive email (`ceo@company.com`), the API computed `bcrypt.compare(password, hash)` which took **340.8 milliseconds**.
3. Over an afternoon, automated tooling tested 80,000 potential employee email addresses. By plotting response latency distributions, the attacker identified all 4,200 valid employee accounts with 99.8% statistical accuracy, creating a target list for targeted spear-phishing and credential stuffing.

```mermaid
sequenceDiagram
    autonumber
    actor Attacker
    participant API as Login API
    participant DB as Postgres DB

    Attacker->>API: POST /login (fake@co.com)
    API->>DB: SELECT user -> None
    API-->>Attacker: 401 (4ms - skips bcrypt)

    Attacker->>API: POST /login (ceo@co.com)
    API->>DB: SELECT user -> Found!
    API->>API: bcrypt.compare() (340ms)
    API-->>Attacker: 401 (345ms -> email exists!)
```

### The Root Cause
1. **Asymmetric Execution Path:** The server executed expensive password verification only when a record existed, causing a massive, measurable latency delta ($4\text{ms}$ vs $340\text{ms}$).
2. **Missing Jitter & Equalization:** The server made no attempt to equalize processing time.

### The Verified Fix
- **Dummy Hash Computation:** When a user is not found, compute the hash against a pre-initialized, static dummy password hash (`$argon2id$...`).
- **Uniform Error Status:** Return `401 Unauthorized` with the identical payload: `{"detail": "Invalid email or password"}`.

---

## 4. Multi-Language Production Implementation

### Go: Anti-Timing Oracle & Rate-Limited Login Handler

```go
package main

import (
	"crypto/subtle"
	"encoding/json"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"golang.org/x/crypto/argon2"
)

// Pre-computed dummy hash so missing user lookups burn identical CPU
const DummyArgon2Hash = "$argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHQxMjM0NTY3OA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"

type UserAccount struct {
	Email        string
	PasswordHash string
}

type AuthService struct {
	users map[string]UserAccount
}

func (s *AuthService) Authenticate(email, password string) (bool, string) {
	email = strings.TrimSpace(strings.ToLower(email))
	user, exists := s.users[email]

	var targetHash string
	if exists {
		targetHash = user.PasswordHash
	} else {
		// Crucial: Execute same cryptographic work on non-existent users
		targetHash = DummyArgon2Hash
	}

	// In production: verify using VerifyPassword() from Module 05
	valid := verifySimulatedArgon2(password, targetHash)

	if !exists || !valid {
		return false, ""
	}

	return true, user.Email
}

func verifySimulatedArgon2(password, hash string) bool {
	// Simulate memory-hard work: ~200ms CPU burn
	salt := []byte("somesalt12345678")
	_ = argon2.IDKey([]byte(password), salt, 3, 64*1024, 4, 32)
	// Compare dummy
	return subtle.ConstantTimeCompare([]byte(password), []byte("correct_password")) == 1
}

func LoginHandler(auth *AuthService) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Email    string `json:"email"`
			Password string `json:"password"`
		}

		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(w, `{"error":"invalid_json"}`, http.StatusBadRequest)
			return
		}

		authenticated, email := auth.Authenticate(req.Email, req.Password)
		if !authenticated {
			// Generic message prevents username enumeration
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusUnauthorized)
			_ = json.NewEncoder(w).Encode(map[string]string{
				"detail": "Invalid email or password",
			})
			return
		}

		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]string{
			"status": "authenticated",
			"user":   email,
		})
	}
}
```

---

### Node.js (TypeScript): Dual-Key Sliding Window Rate Limiter (Redis)

```typescript
import express, { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';

interface RateLimitTracker {
  attempts: number[];
}

const rateLimitStore = new Map<string, RateLimitTracker>();

// Sliding Window Limiter: checks both IP address and Target Username
export function loginRateLimiter(maxPerWindow: number, windowSeconds: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const email = (req.body.email || '').trim().toLowerCase();
    const now = Date.now();
    const windowMs = windowSeconds * 1000;

    // Dual keys: (1) Prevent single IP hammering, (2) Prevent distributed spray on single account
    const ipKey = `rl:ip:${ip}`;
    const userKey = `rl:user:${email}`;

    for (const key of [ipKey, userKey]) {
      let tracker = rateLimitStore.get(key);
      if (!tracker) {
        tracker = { attempts: [] };
        rateLimitStore.set(key, tracker);
      }

      // Filter out timestamps outside current sliding window
      tracker.attempts = tracker.attempts.filter((ts) => now - ts < windowMs);

      if (tracker.attempts.length >= maxPerWindow) {
        res.setHeader('Retry-After', windowSeconds.toString());
        return res.status(429).json({
          type: 'https://api.example.com/errors/rate-limit',
          title: 'Too Many Requests',
          status: 429,
          detail: 'Too many failed login attempts. Please wait before retrying.',
        });
      }

      tracker.attempts.push(now);
    }

    next();
  };
}

const app = express();
app.use(express.json());

app.post('/v1/auth/login', loginRateLimiter(5, 60), (req: Request, res: Response) => {
  // Authentication logic...
  res.json({ status: 'success' });
});
```

---

### Python: FastAPI Dummy Hash & Uniform Security Flow

```python
import time
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import FastAPI, HTTPException, status
from pydantic import BaseModel, EmailStr

app = FastAPI(title="Hardened Login Engine")
ph = PasswordHasher(time_cost=3, memory_cost=65536, parallelism=4)

# Pre-generate static dummy hash at application startup
DUMMY_PASSWORD_HASH = ph.hash("a_dummy_password_for_timing_equalization")

# Mock DB
user_db: dict[str, str] = {
    "alice@example.com": ph.hash("SuperSecretAlice#2026"),
}

class LoginDTO(BaseModel):
    email: EmailStr
    password: str

@app.post("/v1/auth/login")
async def login(dto: LoginDTO):
    user_email = dto.email.lower().strip()
    stored_hash = user_db.get(user_email)

    is_dummy = False
    if stored_hash is None:
        # User not found: use dummy hash to consume identical CPU cycles
        stored_hash = DUMMY_PASSWORD_HASH
        is_dummy = True

    try:
        ph.verify(stored_hash, dto.password)
        authenticated = not is_dummy
    except VerifyMismatchError:
        authenticated = False

    if not authenticated:
        # Uniform error message: Zero enumeration disclosure
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    return {"status": "authenticated", "subject": user_email}
```

---

## 5. Practical Hands-On Verification Matrix

### Step 1: Validate Rate Limiting (5 Attempts Exhaustion)
```bash
# Rapid-fire 6 login requests
for i in {1..6}; do
  curl.exe -s -o NUL -w "%{http_code}\n" -X POST http://localhost:8000/v1/auth/login \
    -H "Content-Type: application/json" \
    -d '{"email": "test@example.com", "password": "wrong"}'
done
```
**Expected Output:**
```text
401
401
401
401
401
429
```

### Step 2: Validate Uniform 401 on Missing Account
```bash
curl.exe -i -X POST http://localhost:8000/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "nonexistent@example.com", "password": "wrong"}'
```
**Expected Response:**
```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json

{"detail":"Invalid email or password"}
```

---

## 6. Operational Verification Quizzes

<details>
<summary><b>Checkpoint 1: The Password Reset Account Enumeration Trap</b></summary>

**Scenario:** On the "Forgot Password" page, if a user enters a valid email, the API returns: `{"status": "Password reset link sent to your email"}`. If the email doesn't exist, it returns `404: "No account found with this email"`. How do threat actors exploit this?

**Correct Analysis:** Attackers upload lists of leaked corporate emails and automatically discover which employees have registered accounts on the platform. The fix is **Blind Password Reset Flow**: Always return `200 OK: "If an account exists with this email, we have sent password reset instructions"`, regardless of whether the email was found in the database.
</details>

<details>
<summary><b>Checkpoint 2: Distributed Credential Stuffing & IP Spraying</b></summary>

**Scenario:** A platform limits failed logins to 5 per IP per minute. An attacker uses a residential proxy network with 50,000 unique IP addresses to test 100,000 stolen passwords against a single high-profile target account. Why does the IP rate limiter fail?

**Correct Analysis:** Each residential IP only submits 1 or 2 requests, easily bypassing the per-IP threshold of 5. To defend against distributed credential stuffing, rate limiters must enforce **Dual-Key Velocity Checks**: rate limiting by IP *and* rate limiting by the target username/email account. If any single account receives more than 5 failed attempts across all IPs combined, temporarily lock or challenge that specific account.
</details>

<details>
<summary><b>Checkpoint 3: The Danger of Logging Raw Authentication Payloads</b></summary>

**Scenario:** A backend developer configures an unhandled error logger that prints `logger.error("Request failed", { body: req.body })`. What security compliance catastrophe occurs?

**Correct Analysis:** Plaintext password and credential harvesting in log files. When a user mistypes their username into the password field or enters their real password, it is written in plaintext to application logs, centralized aggregators (Datadog, Splunk), and developer consoles. Logging filters must explicitly sanitize and redact sensitive fields (`password`, `token`, `secret`, `api_key`) before flushing log streams.
</details>

---

> [!cheatsheet] Securing Auth in Practice — Master Cheat Sheet
> ### 1. Anti-Enumeration & Timing Defenses
> - **Login Timing Equalization:** Run Argon2id/bcrypt against a startup `DUMMY_PASSWORD_HASH` when email is not found.
> - **Uniform Login Error:** Always return `401 Unauthorized` + `{"detail": "Invalid email or password"}`.
> - **Blind Password Reset:** Always return `200 OK` ("If an account exists, instructions were sent").
>
> ### 2. Rate Limiting & Log Hygiene
> - **Dual-Key Sliding Window:** Limit both `rl:ip:<ip>` AND `rl:user:<email>` in Redis; return `429` + `Retry-After`.
> - **Constant-Time Equality:** Use `timingSafeEqual` / `ConstantTimeCompare` / `compare_digest` for secret tokens.
> - **Log Redaction:** Strip `password`, `token`, `secret`, and `api_key` before writing structured logs.
>
> ### 3. Production Checklist
> - [ ] Execute dummy Argon2id/bcrypt verification when a login email does not exist
> - [ ] Enforce both per-IP and per-account rate limiting on `/login`, `/mfa/verify`, and `/reset-password`
> - [ ] Return identical status codes and messages for missing emails and wrong passwords
> - [ ] Configure log middleware to redact sensitive body and header fields

---

## Interview questions

> [!interview]
> **Your login endpoint already returns the generic message `"Invalid email or password"` for both unknown emails and wrong passwords. How can an attacker still enumerate valid user accounts?**  
> Through a **timing oracle**. If the handler returns in 4 ms when the email is missing from Postgres, but takes ~340 ms to run Argon2id/bcrypt when the email exists, an attacker can measure response latency across thousands of candidate emails and identify valid accounts with near-100% accuracy. The fix is computing a dummy Argon2id/bcrypt hash whenever the user record is missing.

> [!interview]
> **Why does a per-IP rate limiter (e.g., 5 failed logins per IP per minute) fail against modern credential stuffing?**  
> Attackers use residential proxy botnets with tens of thousands of unique IP addresses, sending only 1–2 login attempts per IP so no single IP ever hits the threshold. You must combine IP-based limits with **account-based** rate limiting (`rl:user:<email>`) so distributed sprays against a single target account still trigger `429 Too Many Requests` or step-up challenges.

> [!interview]
> **How should a "Forgot Password" endpoint behave when given an unregistered email address?**  
> It must return `200 OK` with the exact same generic message (e.g., `"If an account exists with this email, we have sent reset instructions"`) and comparable response timing—never `404 Not Found`—so attackers cannot harvest registered user emails.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Securing Auth in Practice Quiz](/practice/quiz/backend-auth-securing-auth-in-practice/).

<details>
<summary><strong>1. Why does a login handler compute a dummy Argon2id hash when an email is not found in the database?</strong></summary>

To equalize response latency (~300 ms) between nonexistent and existing accounts, closing the timing oracle that would otherwise reveal valid user emails.
</details>

<details>
<summary><strong>2. What HTTP status code and header should a rate-limited login endpoint return?</strong></summary>

`429 Too Many Requests` along with a `Retry-After` header indicating how many seconds to wait.
</details>

<details>
<summary><strong>3. Why is IP-only rate limiting insufficient against credential stuffing botnets?</strong></summary>

Botnets distribute attempts across thousands of residential proxy IPs (1–2 requests per IP), staying under per-IP thresholds unless you also rate-limit by target username/email.
</details>

<details>
<summary><strong>4. How do you prevent account enumeration on a "Forgot Password" endpoint?</strong></summary>

Use a blind reset flow that always returns `200 OK` with a generic message regardless of whether the email exists.
</details>

<details>
<summary><strong>5. What critical mistake occurs if an unhandled-error middleware logs <code>req.body</code> on <code>POST /login</code>?</strong></summary>

Plaintext user passwords and credentials are written into application log files and centralized log aggregators (Datadog, Splunk).
</details>

<details>
<summary><strong>6. Why should <code>email</code> be normalized with <code>trim().toLowerCase()</code> before rate-limit key construction and DB lookup?</strong></summary>

To prevent attackers from bypassing per-account rate limits with trivial casing variations like `Alice@example.com` vs `alice@example.com`.
</details>

---

## Further Reading & Sources

- [OWASP Authentication Cheat Sheet — Account Enumeration](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)
- [CWE-208: Observable Timing Discrepancy](https://cwe.mitre.org/data/definitions/208.html)
- [NIST SP 800-63B: Verifier Security Requirements](https://pages.nist.gov/800-63-3/sp800-63b.html)

---

## Next Steps

Advance to the Step 3 Capstone:
[../08-capstone-project/README.md](../08-capstone-project/README.md)
Build the complete production Authentication & Authorization Security Subsystem integrating Argon2id, session rotation, JWTs, OAuth2/OIDC, and BOLA-proof RBAC.
