# Sessions and Cookies: High-Security Stateful Authentication

<!-- hero: hld -->
**Track 03: Authentication & Authorization · Lesson 2 of 9** · Prerequisites: Auth fundamentals (`00-auth-fundamentals-stateful-vs-stateless`), HTTP headers & cookies (`01-request-response-fundamentals/01-http-protocol-basics`)

> [!sixty]
> 1. **Session cookies must be opaque CSPRNG pointers.** Generate session IDs with at least 128 bits (prefer 256 bits) of cryptographic randomness and store user state server-side in Redis, never inside the cookie itself.
> 2. **Always rotate the session ID on authentication.** Reusing a pre-login guest session ID enables **session fixation**, allowing an attacker to hijack the victim's freshly authenticated session.
> 3. **Four cookie flags are non-negotiable.** Pair `HttpOnly` (blocks JS/XSS theft), `Secure` (HTTPS-only), `SameSite=Lax` (blocks cross-site CSRF), and `Max-Age` with the `__Host-` prefix.
> 4. **Always set a deterministic Redis TTL.** Writing session keys with `SET` instead of `SETEX` leaks abandoned sessions until Redis hits OOM and crashes login for everyone.
> 5. **`SameSite=None` re-opens CSRF.** If cross-site iframes force `SameSite=None; Secure`, you must add explicit anti-CSRF tokens on all state-changing endpoints.

> [!TIP]
> **The Golden Rule:** A session cookie is an opaque pointer, never a data container. Always generate session identifiers using a cryptographically secure pseudorandom number generator (CSPRNG $\ge 128$ bits of entropy), always regenerate the session ID immediately upon authentication to eliminate **session fixation**, and always enforce `HttpOnly; Secure; SameSite=Lax`.

## Roadmap

Browser-based web applications rely on cookies for automatic credential transport, which makes misconfigured cookie flags and unrotated session IDs one of the fastest paths to account takeover.

After this lecture you will be able to:
- Design a Redis-backed stateful session lifecycle across login, authenticated requests, and logout.
- Configure `HttpOnly`, `Secure`, `SameSite`, `Path`, `Domain`, `Max-Age`, and the `__Host-` prefix to block XSS, MitM, and CSRF attacks.
- Prevent session fixation attacks by deleting pre-auth session records and rotating session IDs on privilege changes.
- Prevent Redis memory exhaustion using deterministic `SETEX` TTLs and safe eviction policies.

> [!key]
> A secure browser session is an opaque CSPRNG pointer stored in an `HttpOnly; Secure; SameSite=Lax` `__Host-` cookie, rotated on every login, and backed by a TTL-bounded server-side store.

---

## 1. Visual Mental Model: The Production Session Lifecycle

A stateful session architecture pairs an opaque identifier on the client with a structured state record maintained in a centralized cache (such as Redis).

#### 1a. Login & Session Creation

```mermaid
sequenceDiagram
    autonumber
    actor Client as Browser
    participant API as API Server
    participant Cache as Redis

    Client->>API: POST /auth/login
    API->>API: Argon2id + 128b ID
    API->>Cache: SETEX sid 86400
    API-->>Client: 200 OK + Cookie<br/>(HttpOnly, Secure)
```

#### 1b. Authenticated Request & Logout

```mermaid
sequenceDiagram
    autonumber
    actor Client as Browser
    participant API as API Server
    participant Cache as Redis Store

    Client->>API: GET /profile (Cookie: sid)
    API->>Cache: GET sid
    Cache-->>API: {uid: 42, role: admin}
    API-->>Client: 200 OK {id: 42}
    Client->>API: POST /auth/logout
    API->>Cache: DEL sid
    API-->>Client: 200 OK (Max-Age=0)
```

---

## 2. Cookie Security Attribute Taxonomy

Never emit a raw cookie without the four mandatory security directives:

| Attribute | Directive Example | Threat Mitigated | Consequence of Omission |
| :--- | :--- | :--- | :--- |
| **`HttpOnly`** | `HttpOnly` | Cross-Site Scripting (XSS) Token Theft | Malicious injected scripts (`document.cookie`) steal the session identifier |
| **`Secure`** | `Secure` | Man-In-The-Middle (MitM) Packet Sniffing | Cookie is transmitted over plaintext HTTP on untrusted public Wi-Fi networks |
| **`SameSite`** | `SameSite=Lax` / `Strict` | Cross-Site Request Forgery (CSRF) | Third-party malicious sites trick the browser into executing forged actions |
| **`Path` & `Domain`** | `Path=/; Domain=api.co.com` | Cookie Over-Scoping / Cross-Subdomain Leaks | Vulnerable staging subdomains can read or tamper with production cookies |
| **`Max-Age` / `Expires`** | `Max-Age=86400` | Stale Zombie Sessions | Session remains permanently resident on client disk without expiration |

```http
Set-Cookie: __Host-session_id=s_9f3a8b27c1d4e5f6; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=86400
```
> [!NOTE]
> The `__Host-` cookie prefix enforces that the cookie is `Secure`, sent only from HTTPS origins, and cannot be modified or overridden by subdomains.

> [!model]
> Think of a **session cookie** like a hotel keycard with only a random room token on the magnetic stripe: the front desk (Redis) knows your name, suite, and checkout time, and can deactivate the card in one click—while the card itself reveals nothing if dropped.

> [!pitfall]
> **Reusing pre-auth guest session IDs or omitting Redis TTLs.** Keeping the same `sid` across login lets an attacker who planted a guest cookie ride the victim's authenticated session (session fixation). Likewise, storing sessions with `SET` instead of `SETEX` causes unbounded Redis memory growth until OOM takes down all logins.

---

## 3. Production War Story: The Session Fixation Account Takeover

### The Incident
A European digital banking platform utilized pre-allocated guest session IDs for unauthenticated visitors browsing product interest calculators. When a visitor subsequently clicked "Log In" and entered their credentials, the application verified their password and updated the server-side database record associated with the *existing* guest session ID.

An attacker generated a guest session cookie, embedded it into a phishing link targeting high-net-worth customers, and waited. As soon as a victim clicked the link and logged in, the attacker used that same pre-set session cookie to access the victim's bank account, draining €340,000 across 14 fraudulent wire transfers.

```mermaid
sequenceDiagram
    autonumber
    actor Attacker
    actor Victim
    participant Bank as Bank API & Store

    Attacker->>Bank: GET / (gets guest sid_999)
    Attacker->>Victim: Phishing link (injects sid_999)
    Victim->>Bank: POST /login (Cookie: sid_999)
    Note over Bank: BUG: Binds uid=789 to sid_999<br/>without rotating ID!
    Bank-->>Victim: 200 OK (still sid_999)
    Attacker->>Bank: POST /transfer (Cookie: sid_999)
    Bank-->>Attacker: 200 OK (Transfer executed)
```

### The Root Cause
The backend failed to enforce **Session Regeneration**:
1. The pre-authentication session ID remained valid after authentication occurred.
2. The attacker controlled the session ID beforehand, allowing them to ride along on the victim's elevated privileges without ever learning the victim's password.

### The Verified Fix
Whenever authentication state changes (login, privilege escalation, password change):
1. Immediately delete the existing pre-auth session record.
2. Generate an entirely new CSPRNG session ID.
3. Emit a new `Set-Cookie` header to overwrite the client's cookiejar.

---

## 4. Multi-Language Production Implementation

### Go: Secure Session Management with CSPRNG & Session Rotation

```go
package main

import (
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"sync"
	"time"
)

type SessionData struct {
	UserID    string    `json:"user_id"`
	Role      string    `json:"role"`
	CreatedAt time.Time `json:"created_at"`
}

type SessionStore struct {
	mu       sync.RWMutex
	sessions map[string]SessionData
}

func NewSessionStore() *SessionStore {
	return &SessionStore{sessions: make(map[string]SessionData)}
}

func (s *SessionStore) GenerateID() (string, error) {
	b := make([]byte, 32) // 256 bits of entropy
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(b), nil
}

func (s *SessionStore) Create(id string, data SessionData) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.sessions[id] = data
}

func (s *SessionStore) Get(id string) (SessionData, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	data, ok := s.sessions[id]
	return data, ok
}

func (s *SessionStore) Delete(id string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.sessions, id)
}

// Rotate destroys old session and returns a new session ID (Fixation Defense)
func (s *SessionStore) Rotate(oldID string, data SessionData) (string, error) {
	newID, err := s.GenerateID()
	if err != nil {
		return "", err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if oldID != "" {
		delete(s.sessions, oldID)
	}
	s.sessions[newID] = data
	return newID, nil
}

type AppHandler struct {
	store *SessionStore
}

func (h *AppHandler) HandleLogin(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method Not Allowed", http.StatusMethodNotAllowed)
		return
	}

	// Verify credentials (omitted for brevity)
	authenticatedUser := "usr_9981"

	// Fetch any existing session cookie
	var existingID string
	if c, err := r.Cookie("sid"); err == nil {
		existingID = c.Value
	}

	// 1. Mandatory Session Rotation upon Login
	newID, err := h.store.Rotate(existingID, SessionData{
		UserID:    authenticatedUser,
		Role:      "customer",
		CreatedAt: time.Now().UTC(),
	})
	if err != nil {
		http.Error(w, "Internal Error", http.StatusInternalServerError)
		return
	}

	// 2. Set Secure Cookie with Hardened Flags
	http.SetCookie(w, &http.Cookie{
		Name:     "sid",
		Value:    newID,
		Path:     "/",
		HttpOnly: true,
		Secure:   true, // Enforces HTTPS
		SameSite: http.SameSiteLaxMode,
		MaxAge:   86400, // 24 hours
	})

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]string{"status": "authenticated"})
}

func (h *AppHandler) HandleLogout(w http.ResponseWriter, r *http.Request) {
	if c, err := r.Cookie("sid"); err == nil {
		h.store.Delete(c.Value)
	}

	// Erase cookie on client
	http.SetCookie(w, &http.Cookie{
		Name:     "sid",
		Value:    "",
		Path:     "/",
		HttpOnly: true,
		Secure:   true,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   -1,
	})

	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte(`{"status":"logged_out"}`))
}

func main() {
	store := NewSessionStore()
	handler := &AppHandler{store: store}

	mux := http.NewServeMux()
	mux.HandleFunc("/v1/auth/login", handler.HandleLogin)
	mux.HandleFunc("/v1/auth/logout", handler.HandleLogout)

	slog.Info("Session service running on :8080")
	_ = http.ListenAndServe(":8080", mux)
}
```

---

### Node.js (TypeScript): Hardened Session Controller & Rotation

```typescript
import express, { Request, Response } from 'express';
import crypto from 'crypto';

interface SessionRecord {
  userId: string;
  role: string;
  createdAt: number;
}

const sessions = new Map<string, SessionRecord>();

function generateSecureSessionId(): string {
  return crypto.randomBytes(32).toString('hex'); // 256 bits
}

const app = express();
app.use(express.json());

// Helper to set hardened session cookie
function setSessionCookie(res: Response, sessionId: string, maxAgeSeconds: number = 86400) {
  res.cookie('__Host-sid', sessionId, {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: maxAgeSeconds * 1000,
  });
}

// Login with Fixation Defense
app.post('/v1/auth/login', (req: Request, res: Response) => {
  const { email, password } = req.body;
  // Assume password verification succeeded for user 101

  // Invalidate any incoming unauthenticated session cookie
  const incomingCookie = req.headers.cookie?.match(/__Host-sid=([^;]+)/)?.[1];
  if (incomingCookie) {
    sessions.delete(incomingCookie);
  }

  // Generate a fresh session ID
  const newSessionId = generateSecureSessionId();
  sessions.set(newSessionId, {
    userId: 'usr_101',
    role: 'customer',
    createdAt: Date.now(),
  });

  setSessionCookie(res, newSessionId);
  return res.json({ status: 'authenticated' });
});

// Authenticated Endpoint
app.get('/v1/account/me', (req: Request, res: Response) => {
  const incomingCookie = req.headers.cookie?.match(/__Host-sid=([^;]+)/)?.[1];
  if (!incomingCookie || !sessions.has(incomingCookie)) {
    return res.status(401).json({ error: 'Unauthenticated' });
  }

  const session = sessions.get(incomingCookie)!;
  return res.json({ user_id: session.userId, role: session.role });
});

// Logout
app.post('/v1/auth/logout', (req: Request, res: Response) => {
  const incomingCookie = req.headers.cookie?.match(/__Host-sid=([^;]+)/)?.[1];
  if (incomingCookie) {
    sessions.delete(incomingCookie);
  }

  // Clear cookie
  res.clearCookie('__Host-sid', { path: '/', secure: true, httpOnly: true, sameSite: 'lax' });
  return res.json({ status: 'logged_out' });
});

app.listen(3000, () => console.log('Node.js Session Server running on port 3000'));
```

---

### Python: FastAPI Stateful Session Manager with Anti-Fixation Rotation

```python
import secrets
from typing import Optional
from fastapi import FastAPI, Request, Response, HTTPException, status
from pydantic import BaseModel

app = FastAPI(title="Hardened Stateful Session API")

# Distributed session store mock (Redis in production)
session_store: dict[str, dict] = {}

def create_secure_session_id() -> str:
    # 256 bits of CSPRNG entropy
    return secrets.token_urlsafe(32)

@app.post("/v1/auth/login")
async def login(response: Response, request: Request):
    # Retrieve and clear existing pre-auth session if present (Anti-Fixation)
    old_sid = request.cookies.get("session_id")
    if old_sid and old_sid in session_store:
        del session_store[old_sid]

    # Generate new session ID
    new_sid = create_secure_session_id()
    session_store[new_sid] = {
        "user_id": "usr_42",
        "email": "alex@example.com",
        "role": "admin",
    }

    response.set_cookie(
        key="session_id",
        value=new_sid,
        httponly=True,
        secure=True,     # Requires HTTPS
        samesite="lax",  # CSRF defense
        max_age=86400,   # 24 hours
        path="/",
    )
    return {"status": "authenticated", "user_id": "usr_42"}

@app.get("/v1/user/profile")
async def get_profile(request: Request):
    sid = request.cookies.get("session_id")
    if not sid or sid not in session_store:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Valid session required",
        )
    return session_store[sid]

@app.post("/v1/auth/logout")
async def logout(response: Response, request: Request):
    sid = request.cookies.get("session_id")
    if sid and sid in session_store:
        del session_store[sid]

    response.delete_cookie(key="session_id", path="/", httponly=True, secure=True, samesite="lax")
    return {"status": "logged_out"}
```

---

## 5. Practical Hands-On Verification Matrix

Test complete session persistence, stateful authentication, and cookie destruction using standard terminal commands.

### Step 1: Perform Login and Capture Set-Cookie Header
```bash
curl.exe -i -c cookies.txt -X POST http://localhost:8080/v1/auth/login
```
**Expected Response:**
```http
HTTP/1.1 200 OK
Set-Cookie: sid=Sg7...P9w; Path=/; Max-Age=86400; HttpOnly; Secure; SameSite=Lax
Content-Type: application/json

{"status":"authenticated"}
```

### Step 2: Access Protected Resource Using Saved Cookie
```bash
curl.exe -i -b cookies.txt http://localhost:8080/v1/user/profile
```
**Expected Response:**
```http
HTTP/1.1 200 OK
Content-Type: application/json

{"user_id":"usr_42","email":"alex@example.com","role":"admin"}
```

### Step 3: Perform Logout & Invalidate Session
```bash
curl.exe -i -b cookies.txt -c cookies.txt -X POST http://localhost:8080/v1/auth/logout
```
**Expected Response:**
```http
HTTP/1.1 200 OK
Set-Cookie: sid=; Path=/; Max-Age=-1; HttpOnly; Secure; SameSite=Lax

{"status":"logged_out"}
```

### Step 4: Verify Revocation
```bash
curl.exe -i -b cookies.txt http://localhost:8080/v1/user/profile
```
**Expected Response:**
```http
HTTP/1.1 401 Unauthorized
```

---

## 6. Operational Verification Quizzes

<details>
<summary><b>Checkpoint 1: The SameSite=None + Secure Vulnerability</b></summary>

**Scenario:** A development team sets `SameSite=None; Secure` on their session cookies to allow an iframe widget to work on a partner website. Two weeks later, users report unauthorized financial transactions executed without their consent. What vulnerability caused this?

**Correct Analysis:** Setting `SameSite=None` instructs the browser to attach the session cookie to *all* cross-site requests, including hidden forms or JavaScript `fetch()` calls executed on attacker-controlled websites. This exposes the application directly to Cross-Site Request Forgery (CSRF). If `SameSite=None` is truly required, the application must implement strict Anti-CSRF Synchronizer Tokens or cryptographic double-submit cookies on all state-mutating requests.
</details>

<details>
<summary><b>Checkpoint 2: Redis Session Expiration vs Storage Exhaustion</b></summary>

**Scenario:** An application stores sessions in Redis as `SET session:<id> <json_data>`. After 6 months of steady traffic, Redis runs out of memory (OOM crash) and refuses new writes, taking the whole login system down. Why?

**Correct Analysis:** The application used `SET` instead of `SETEX` (or failed to specify `EX seconds`). Without an explicit Time-To-Live (TTL), keys persist in Redis forever. Over time, millions of abandoned guest sessions consume the entire available memory limit. All session keys must be written with a deterministic TTL and an eviction policy (e.g. `volatile-lru`).
</details>

<details>
<summary><b>Checkpoint 3: The Danger of Storing Sensitive User State in Cookies</b></summary>

**Scenario:** A developer attempts to reduce database load by serializing the user's role and account balance directly into an encrypted cookie payload. Why is this an anti-pattern compared to server-side session references?

**Correct Analysis:** First, encrypted client cookies cannot be revoked instantly from the server side. If a user is banned, their cookie remains valid until its internal timestamp expires. Second, if the user spends money in Tab A, the cookie in Tab B retains the stale higher balance unless synchronized. Third, it increases bandwidth overhead by transmitting full user metadata on every HTTP request. Cookies should remain opaque reference pointers.
</details>

---

> [!cheatsheet] Sessions and Cookies — Master Cheat Sheet
> ### 1. Mandatory Cookie Directives
> - **`__Host-` prefix:** Requires `Secure`, `Path=/`, and omits `Domain` (blocks subdomain cookie tossing).
> - **`HttpOnly`:** Blocks `document.cookie` access (mitigates XSS token exfiltration).
> - **`Secure`:** Transmits cookie only over HTTPS (blocks plaintext Wi-Fi sniffing).
> - **`SameSite=Lax`:** Blocks cross-site `POST`/AJAX cookie attachment (mitigates CSRF while keeping top-level links working).
>
> ### 2. Lifecycle & Store Rules
> - **ID Entropy:** CSPRNG $\ge 128$ bits (e.g., 32 random bytes base64url/hex).
> - **Rotation:** Delete old `sid` + issue new `sid` on login, MFA step-up, or password reset.
> - **TTL:** Always write to Redis with `SETEX` / `EX` and configure `volatile-lru` eviction.
>
> ### 3. Production Checklist
> - [ ] Generate session IDs exclusively via CSPRNG (`crypto/rand`, `secrets.token_urlsafe`, `crypto.randomBytes`)
> - [ ] Rotate session ID immediately upon authentication to eliminate session fixation
> - [ ] Set `HttpOnly; Secure; SameSite=Lax; Path=/` (and `__Host-` prefix in production HTTPS)
> - [ ] Pair `SameSite=None` with explicit CSRF tokens if cross-site embeds are required

---

## Interview questions

> [!interview]
> **What is a Session Fixation attack, and how do you prevent it?**  
> In session fixation, an attacker obtains a valid pre-authentication session ID from the app, tricks the victim into using that ID (e.g., via a link or cookie injection), and waits for the victim to log in. If the server binds the victim's user ID to the existing session ID instead of rotating it, the attacker is now logged in as the victim. You prevent it by deleting any pre-auth session and generating a brand-new CSPRNG session ID on every login or privilege change.

> [!interview]
> **Explain what `HttpOnly`, `Secure`, `SameSite=Lax`, and the `__Host-` prefix each protect against.**  
> `HttpOnly` prevents JavaScript (`document.cookie`) from reading the cookie, mitigating XSS theft. `Secure` restricts transmission to HTTPS, preventing plaintext MitM sniffing. `SameSite=Lax` stops browsers from sending the cookie on cross-site `POST` requests and subresource loads, mitigating CSRF. The `__Host-` prefix guarantees `Secure`, `Path=/`, and no `Domain` attribute, preventing compromised subdomains from overwriting the cookie.

> [!interview]
> **Why shouldn't you serialize the user's roles or account balance into an encrypted cookie instead of keeping a Redis session?**  
> Encrypted client-side cookies cannot be revoked instantaneously if an account is banned, can hold stale state across concurrent tabs (e.g., an old balance in Tab B after a purchase in Tab A), and bloat every HTTP request with serialized payload bytes.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Sessions and Cookies Quiz](/practice/quiz/backend-auth-sessions-and-cookies/).

<details>
<summary><strong>1. Which cookie flag prevents malicious JavaScript from stealing a session ID via <code>document.cookie</code>?</strong></summary>

`HttpOnly`. It instructs the browser to attach the cookie to HTTP requests while hiding it from client-side scripts.
</details>

<details>
<summary><strong>2. What does <code>SameSite=Lax</code> allow vs. block?</strong></summary>

It allows the cookie on safe top-level navigations (like clicking a link to your site), but blocks it on cross-site `POST` forms, `fetch()`/`XHR` calls, and `<iframe>`/`<img>` subrequests—defending against CSRF.
</details>

<details>
<summary><strong>3. What two rules does the <code>__Host-</code> cookie prefix enforce?</strong></summary>

It forces `Secure` and `Path=/`, and forbids a `Domain` attribute—locking the cookie strictly to the exact HTTPS origin host.
</details>

<details>
<summary><strong>4. Why must a server delete the old session ID and issue a new one during login?</strong></summary>

To prevent **session fixation**, where an attacker pre-sets a known guest session ID in the victim's browser before the victim authenticates.
</details>

<details>
<summary><strong>5. What happens in Redis if sessions are written with <code>SET</code> instead of <code>SETEX</code>?</strong></summary>

Abandoned guest and expired user sessions never expire, consuming RAM until Redis hits OOM and rejects new logins.
</details>

<details>
<summary><strong>6. What must you add if a partner integration forces you to set <code>SameSite=None; Secure</code>?</strong></summary>

Explicit anti-CSRF defenses—such as Synchronizer Tokens or cryptographic double-submit cookies—on all state-mutating endpoints.
</details>

---

## Further Reading & Sources

- [RFC 6265bis: Cookies — HTTP State Management Mechanism](https://datatracker.ietf.org/doc/html/draft-ietf-httpbis-rfc6265bis)
- [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- [MDN Web Docs: Using HTTP Cookies Securely](https://developer.mozilla.org/en-US/docs/Web/HTTP/Cookies)

---

## Next Steps

Advance to the next module:
[../02-jwt-deep-dive/README.md](../02-jwt-deep-dive/README.md)
Deconstruct JSON Web Tokens: Jose header, claims payload, cryptographic signature verification (HMAC vs RSA/EdDSA), and token revocation strategies.
