# MFA and Password Security: Memory-Hard Hashing & TOTP

<!-- hero: hld -->
**Track 03: Authentication & Authorization · Lesson 6 of 9** · Prerequisites: Auth fundamentals (`00-auth-fundamentals-stateful-vs-stateless`), Sessions & cookies (`01-sessions-and-cookies`)

> [!sixty]
> 1. **Never use fast hashes (MD5, SHA-1, SHA-256) for passwords.** GPUs compute billions of SHA-256 hashes per second; always use memory-hard **Argon2id** (or `bcrypt` as legacy fallback) with a unique 128-bit CSPRNG salt per user.
> 2. **Memory-hardness defeats GPU and ASIC cracking.** Argon2id forces 64 MB of RAM per verification (`m=65536, t=3, p=4`), making parallel GPU cracking economically prohibitive.
> 3. **Tune Argon2id costs to avoid self-inflicted DoS.** Setting 1 GB RAM per hash will OOM-crash your auth servers under 50 req/s; benchmark to ~200–500 ms within available worker memory.
> 4. **True MFA requires two distinct factor categories.** Combine something you know (password) with something you have (TOTP / WebAuthn FIDO2 passkey), avoiding SMS due to SIM-swapping and SS7 interception.
> 5. **TOTP codes must be single-use.** A 6-digit RFC 6238 code is valid across its 30-second window (plus clock skew); burn used codes in Redis (`SETNX` / 60s TTL) to block replay attacks.

> [!TIP]
> **The Golden Rule:** Never use fast general-purpose hash functions (MD5, SHA-1, SHA-256, SHA-512) for passwords. Always use **memory-hard, adaptive cryptographic functions**—**Argon2id** is the OWASP standard, with **bcrypt** as the legacy battle-tested alternative. True Multi-Factor Authentication requires two *distinct* factor categories ("something you know" + "something you have"), and TOTP shared secrets must be encrypted at rest.

## Roadmap

Database dumps happen—and when they do, the difference between a minor incident and a company-wide credential catastrophe is whether passwords were stored with unsalted fast hashes or salted, memory-hard Argon2id, backed by replay-proof MFA.

After this lecture you will be able to:
- Explain why unsalted and fast hashes (MD5, SHA-1, SHA-256) fall to Rainbow Tables and GPU clusters.
- Configure Argon2id (`m`, `t`, `p`) and unique CSPRNG salts safely without triggering memory-exhaustion DoS.
- Implement RFC 6238 TOTP verification with clock-skew tolerance (`-1, 0, +1`) and Redis single-use replay prevention.
- Compare TOTP and WebAuthn/FIDO2 against deprecated SMS 2FA (SIM swapping and SS7 risks).

> [!key]
> Password storage requires unique CSPRNG salts plus memory-hard Argon2id tuned to ~200–500 ms, paired with non-SMS MFA (TOTP or WebAuthn) that enforces single-use code consumption.

---

## 1. Visual Mental Model: Memory-Hard Password Hashing & TOTP Verification

### The Memory-Hard Password Hashing Defense

General-purpose hash functions like SHA-256 are engineered to run in microseconds on CPUs and ASICs. Memory-hard algorithms (Argon2id) force the hardware to allocate megabytes of high-speed RAM per attempt, neutralizing GPU cracking clusters.

#### 1a. User Registration / Password Storage

```mermaid
flowchart TD
    Raw["Plaintext Password"] --> Argon["Argon2id (64MB, t=3, p=4)"]
    Salt["128-bit CSPRNG Salt"] --> Argon
    Argon --> Fmt["$argon2id$...$salt$hash"]
    Fmt --> DB[("PostgreSQL users.password_hash")]

    classDef proc fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    class Raw,Salt,Argon,Fmt proc;
```

#### 1b. Login Password Verification

```mermaid
flowchart TD
    Login["Submitted Password"] --> Verify{"Argon2id Verify"}
    Fetch[("Stored Encoded Hash")] --> Verify
    Verify -- Mismatch --> Err["401 Invalid Creds"]
    Verify -- Match --> Ok["Proceed to TOTP"]

    classDef proc fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    classDef check fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;
    classDef reject fill:#ef4444,stroke:#991b1b,stroke-width:2px,color:#fff;
    classDef success fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;

    class Login,Fetch proc;
    class Verify check;
    class Err reject;
    class Ok success;
```

---

### The TOTP Time-Window Verification Protocol (RFC 6238)

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant API as Backend API
    participant Cache as Redis (Replay)

    User->>User: TOTP(Seed, T) -> 482910
    User->>API: POST /mfa/verify (482910)
    API->>API: Check T-1, T, T+1
    API->>Cache: SETNX used_totp:42:482910 (60s)
    Cache-->>API: OK (401 if already used)
    API-->>User: 200 OK (Authenticated)
```

---

## 2. Password Hashing Algorithm Benchmark Comparison

| Algorithm | Cryptographic Type | GPU / ASIC Resistance | Memory Hardness | OWASP / NIST Recommendation | Recommended Parameters |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Argon2id** | Memory-hard hybrid | **Highest** (Resists side-channel & GPU attacks) | **High** (Configurable, e.g. 64 MB RAM) | **Primary Recommendation** | $m=65536$ (64 MB), $t=3$, $p=4$ |
| **bcrypt** | CPU-hard cipher | High (Compute-bound, but zero memory hardness) | None (Fits in 4 KB cache) | Battle-tested legacy fallback | Work factor $\ge 12$ (~250ms per hash) |
| **PBKDF2** | Iterative HMAC | **Low** (GPU clusters compute billions/sec) | None | FIPS-compliant legacy only | $\ge 600,000$ iterations (HMAC-SHA256) |
| **SHA-256 / MD5** | General-purpose hash | **Zero Resistance** (Cracked instantly) | None | **PROHIBITED FOR PASSWORDS** | Never use for passwords |

> [!model]
> Think of **Argon2id** like a **heavy vault door with a unique combination lock per user**: the unique 128-bit salt ensures no two vaults share a pre-computed rainbow table, while the 64 MB RAM requirement forces every attacker guess to rent expensive memory bandwidth instead of cheap GPU ALU cycles.

> [!pitfall]
> **Over-tuning Argon2id memory or skipping TOTP replay caches.** Setting `memory_cost=1GB` lets 50 concurrent login requests OOM-kill your API server, while verifying TOTP codes without burning them in Redis lets an attacker replay an intercepted 6-digit code within the 30-second window.

---

## 3. Production War Story: The LinkedIn Unsalted SHA-1 Catastrophe

### The Incident
In 2012, an attacker breached LinkedIn's user database and leaked a file containing 6.5 million password hashes onto an online hacking forum. 

LinkedIn had stored passwords as raw, unsalted **SHA-1** hashes (`sha1(password)`):
1. Because no salt was used, every user with the password `password123` had the exact same hash: `cb484842ff619e3e0884832abb00f80000000000`.
2. Attackers downloaded pre-computed **Rainbow Tables** (lookup tables linking hashes to common passwords) and cracked over 90% of the 6.5 million passwords within hours.
3. The cracked credentials were systematically reused across other major tech services, causing account compromises across the web for years.

```mermaid
sequenceDiagram
    autonumber
    actor Hacker as Attacker with GPU Rig
    participant DB as Breached Database Dump
    participant Rainbow as Pre-computed Rainbow Table

    Note over DB: Table contains unsalted SHA-1 hashes:<br/>usr_1: cb4848... (password123)<br/>usr_2: cb4848... (password123)
    Hacker->>DB: Exfiltrates 6,500,000 unsalted SHA-1 hashes
    Hacker->>Rainbow: Look up hash cb4848... in Rainbow Table ($O(1)$)
    Rainbow-->>Hacker: Match found in 0.001ms: 'password123'!
    Note over Hacker: 90%+ of all user passwords cracked within 24 hours!
```

### The Root Cause
1. **Unsalted Hashes:** Without a unique salt per password, pre-computed rainbow tables allowed instant bulk cracking.
2. **Fast Hash Function:** SHA-1 is designed for high-throughput stream processing, enabling GPUs to compute over 5 billion hashes per second per card.

### The Verified Fix
- **Argon2id / bcrypt:** Migrate all password verification to an algorithm that enforces memory hardness and CPU cost factors.
- **Unique Per-User Salt:** Generate a 128-bit CSPRNG salt for every user record.
- **Progressive Rehash on Login:** When a user logs in, verify their old hash; if it uses the outdated algorithm, transparently rehash with Argon2id and update the database row.

---

## 4. Multi-Language Production Implementation

### Go: Argon2id Hashing & Constant-Time Verification

```go
package main

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"fmt"
	"strings"

	"golang.org/x/crypto/argon2"
)

type Argon2Params struct {
	Memory      uint32
	Iterations  uint32
	Parallelism uint8
	SaltLength  uint32
	KeyLength   uint32
}

var DefaultParams = Argon2Params{
	Memory:      64 * 1024, // 64 MB
	Iterations:  3,
	Parallelism: 4,
	SaltLength:  16,
	KeyLength:   32,
}

// HashPassword hashes a password using Argon2id with recommended parameters
func HashPassword(password string, p Argon2Params) (string, error) {
	salt := make([]byte, p.SaltLength)
	if _, err := rand.Read(salt); err != nil {
		return "", err
	}

	hash := argon2.IDKey([]byte(password), salt, p.Iterations, p.Memory, p.Parallelism, p.KeyLength)

	// Format: $argon2id$v=19$m=65536,t=3,p=4$<salt>$<hash>
	b64Salt := base64.RawStdEncoding.EncodeToString(salt)
	b64Hash := base64.RawStdEncoding.EncodeToString(hash)

	return fmt.Sprintf("$argon2id$v=%d$m=%d,t=%d,p=%d$%s$%s",
		argon2.Version, p.Memory, p.Iterations, p.Parallelism, b64Salt, b64Hash), nil
}

// VerifyPassword compares a plaintext password with a formatted Argon2id hash in constant time
func VerifyPassword(password, encodedHash string) (bool, error) {
	parts := strings.Split(encodedHash, "$")
	if len(parts) != 6 {
		return false, errors.New("invalid hash format")
	}

	var version int
	var memory, iterations uint32
	var parallelism uint8

	_, err := fmt.Sscanf(parts[3], "m=%d,t=%d,p=%d", &memory, &iterations, &parallelism)
	if err != nil {
		return false, err
	}

	salt, err := base64.RawStdEncoding.DecodeString(parts[4])
	if err != nil {
		return false, err
	}

	expectedHash, err := base64.RawStdEncoding.DecodeString(parts[5])
	if err != nil {
		return false, err
	}

	comparisonHash := argon2.IDKey([]byte(password), salt, iterations, memory, parallelism, uint32(len(expectedHash)))

	// Constant-time comparison
	if subtle.ConstantTimeCompare(expectedHash, comparisonHash) == 1 {
		return true, nil
	}

	return false, nil
}
```

---

### Node.js (TypeScript): Password Hashing with Argon2 & TOTP Verification

```typescript
import argon2 from 'argon2';
import crypto from 'crypto';

// 1. Password Hashing with Argon2id
export async function hashPassword(plaintext: string): Promise<string> {
  return await argon2.hash(plaintext, {
    type: argon2.argon2id,
    memoryCost: 2 ** 16, // 64 MB
    timeCost: 3,         // 3 iterations
    parallelism: 4,      // 4 threads
  });
}

export async function verifyPassword(hash: string, plaintext: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plaintext);
  } catch (err) {
    return false;
  }
}

// 2. TOTP Generation & Anti-Replay Check (RFC 6238)
const consumedTotpCodes = new Set<string>(); // Mock Redis SETNX

export function verifyTOTP(secretBase32: string, token: string, windowSeconds: number = 30): boolean {
  const now = Math.floor(Date.now() / 1000);
  const currentStep = Math.floor(now / windowSeconds);

  // Check current window and adjacent windows for clock skew (-1, 0, +1)
  for (let offset = -1; offset <= 1; offset++) {
    const step = currentStep + offset;
    const expectedCode = generateTOTPForStep(secretBase32, step);

    if (crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expectedCode))) {
      const replayKey = `totp:${secretBase32}:${step}`;
      if (consumedTotpCodes.has(replayKey)) {
        throw new Error('REPLAY_DETECTED: Code has already been consumed');
      }
      consumedTotpCodes.add(replayKey);
      return true;
    }
  }

  return false;
}

function generateTOTPForStep(secretBase32: string, step: number): string {
  // Simplified demonstration of RFC 6238 HMAC-SHA1 step calculation
  const buffer = Buffer.alloc(8);
  buffer.writeBigInt64BE(BigInt(step));
  const hmac = crypto.createHmac('sha1', Buffer.from(secretBase32, 'utf-8')).update(buffer).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const binary = ((hmac[offset] & 0x7f) << 24) |
                 ((hmac[offset + 1] & 0xff) << 16) |
                 ((hmac[offset + 2] & 0xff) << 8) |
                 (hmac[offset + 3] & 0xff);
  const otp = binary % 1000000;
  return otp.toString().padStart(6, '0');
}
```

---

### Python: FastAPI Password & TOTP Verification Service

```python
import base64
import pyotp
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import FastAPI, HTTPException, status
from pydantic import BaseModel

app = FastAPI(title="MFA & Password Security API")
ph = PasswordHasher(time_cost=3, memory_cost=65536, parallelism=4)

# In-memory mock databases
user_db: dict[str, dict] = {}
used_totp_tokens: set[str] = set()

class RegisterRequest(BaseModel):
    username: str
    password: str

class LoginMfaRequest(BaseModel):
    username: str
    password: str
    totp_code: str

@app.post("/v1/auth/register")
async def register(req: RegisterRequest):
    # Hash password with Argon2id
    hashed = ph.hash(req.password)
    # Generate TOTP Secret (Base32)
    totp_secret = pyotp.random_base32()

    user_db[req.username] = {
        "password_hash": hashed,
        "totp_secret": totp_secret,
    }

    # Generate provisioning URI for authenticator QR code
    totp_uri = pyotp.totp.TOTP(totp_secret).provisioning_uri(
        name=req.username,
        issuer_name="SecureApp"
    )

    return {
        "status": "registered",
        "totp_secret": totp_secret,
        "otpauth_uri": totp_uri,
    }

@app.post("/v1/auth/login")
async def login(req: LoginMfaRequest):
    user = user_db.get(req.username)
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")

    # 1. Verify Password (Factor 1: Something you know)
    try:
        ph.verify(user["password_hash"], req.password)
    except VerifyMismatchError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")

    # 2. Verify TOTP (Factor 2: Something you have)
    totp = pyotp.TOTP(user["totp_secret"])
    if not totp.verify(req.totp_code, valid_window=1):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired TOTP code")

    # 3. Anti-Replay Defense
    replay_key = f"{req.username}:{req.totp_code}"
    if replay_key in used_totp_tokens:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="TOTP code already used")
    used_totp_tokens.add(replay_key)

    return {"status": "authenticated", "session_granted": True}
```

---

## 5. Practical Hands-On Verification Matrix

### Step 1: Register Account and Retrieve TOTP Secret
```bash
curl.exe -i -X POST http://localhost:8000/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"username": "carol", "password": "SuperSecretPassword#2026"}'
```
**Expected Response:**
```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "status": "registered",
  "totp_secret": "JBSWY3DPEHPK3PXP",
  "otpauth_uri": "otpauth://totp/SecureApp:carol?secret=JBSWY3DPEHPK3PXP&issuer=SecureApp"
}
```

### Step 2: Login with Correct Password and Valid TOTP
```bash
# Using python one-liner to generate current code: python -c "import pyotp; print(pyotp.TOTP('JBSWY3DPEHPK3PXP').now())"
curl.exe -i -X POST http://localhost:8000/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username": "carol", "password": "SuperSecretPassword#2026", "totp_code": "123456"}'
```

### Step 3: Replay Same Code (Anti-Replay Attack)
```bash
# Immediately submitting the same code again within the 30-second window
curl.exe -i -X POST http://localhost:8000/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username": "carol", "password": "SuperSecretPassword#2026", "totp_code": "123456"}'
```
**Expected Response:**
```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json

{"detail":"TOTP code already used"}
```

---

## 6. Operational Verification Quizzes

<details>
<summary><b>Checkpoint 1: The DoS Threat of High Argon2 Cost Parameters</b></summary>

**Scenario:** An enthusiastic security engineer configures Argon2id parameters to `memory_cost=1048576` (1 GB) and `time_cost=20` to guarantee maximum defense against cracking. What catastrophic operational issue occurs when traffic reaches 50 requests per second?

**Correct Analysis:** CPU and Memory Denial of Service (DoS). Hashing a password with 1 GB RAM and 20 iterations takes 3–5 seconds of 100% CPU time per calculation. Under concurrent load of 50 requests/sec, the server runs out of RAM within seconds, triggering the OS OOM killer and freezing all server threads. Work factors must be benchmarked to execute within 200–500ms on production server hardware while matching available worker memory capacity.
</details>

<details>
<summary><b>Checkpoint 2: The TOTP Replay Window Vulnerability</b></summary>

**Scenario:** A backend verifies TOTP codes using `totp.verify(code)`. An attacker sniffing unencrypted local traffic intercepts a valid 6-digit code submitted by a user. The attacker replays that code 10 seconds later and successfully authenticates. How is this prevented?

**Correct Analysis:** By default, TOTP codes remain mathematically valid for the entire 30-second window (plus clock skew tolerance). To prevent replay attacks, the server must implement a **One-Time Code Consumption Cache** (typically in Redis via `SET key value EX 60 NX`). Once a valid code is verified for a user, its timestamp/code pair is recorded. Any subsequent attempt to present the same code within that window is rejected.
</details>

<details>
<summary><b>Checkpoint 3: SMS 2FA vs TOTP Security Tradeoffs</b></summary>

**Scenario:** A product manager wants to replace TOTP authenticator app verification with SMS verification codes sent via text message to improve conversion. What major security vulnerability does this introduce?

**Correct Analysis:** SIM Swapping and SS7 Interception. SMS is not an encrypted channel; mobile network signaling protocols (SS7) can be intercepted by state actors or illicit broker networks. Furthermore, attackers routinely execute social engineering attacks on telecommunications customer service reps ("SIM swap") to transfer the victim's phone number to an attacker-controlled SIM card, receiving the 2FA SMS codes directly. NIST Special Publication 800-63B explicitly deprecates SMS-based authentication for high-assurance systems in favor of TOTP and WebAuthn (FIDO2).
</details>

---

> [!cheatsheet] MFA & Password Security — Master Cheat Sheet
> ### 1. Password Hashing Standards
> - **Primary:** `Argon2id` ($m=65536$ / 64 MB, $t=3$, $p=4$) + unique 128-bit CSPRNG salt.
> - **Legacy Fallback:** `bcrypt` (work factor $\ge 12$, ~250 ms/hash; note 72-byte password truncation limit).
> - **Prohibited:** MD5, SHA-1, SHA-256, SHA-512 (even with salts—GPUs crack them at billions/sec).
>
> ### 2. MFA & TOTP Rules (RFC 6238)
> - **Factor Independence:** "Something you know" (password) + "Something you have" (TOTP / FIDO2 key).
> - **Anti-Replay:** Burn verified 6-digit TOTP codes in Redis (`SET key 1 EX 60 NX`) for the window.
> - **Avoid SMS 2FA:** Vulnerable to SIM swapping and SS7 interception (deprecated by NIST 800-63B).
>
> ### 3. Production Checklist
> - [ ] Hash all passwords with Argon2id and benchmark to 200–500 ms within server RAM limits
> - [ ] Progressively rehash legacy bcrypt/SHA hashes to Argon2id on successful login
> - [ ] Encrypt TOTP shared secrets at rest (KMS / envelope encryption)
> - [ ] Enforce single-use TOTP code consumption in Redis to block 30s-window replays

---

## Interview questions

> [!interview]
> **Why is `Argon2id` preferred over `SHA-256` and even `bcrypt` for password hashing?**  
> `SHA-256` is designed for speed and has zero memory hardness, allowing GPUs and ASICs to compute billions of guesses per second. `bcrypt` is CPU-hard, but fits in ~4 KB of cache, making it vulnerable to FPGA/ASIC parallelization. `Argon2id` is memory-hard—requiring megabytes of RAM (e.g., 64 MB) per hash—which bottlenecks GPU and ASIC cracking clusters while resisting side-channel timing attacks.

> [!interview]
> **What happens if you crank Argon2id `memory_cost` to 1 GB per hash in production?**  
> You create a self-inflicted Memory/CPU Denial of Service (DoS). Just 50 concurrent login requests would allocate 50 GB of RAM and saturate CPU for seconds per request, triggering the Linux OOM killer and taking down authentication for all users. Parameters must be benchmarked to ~200–500 ms within your container RAM budget.

> [!interview]
> **How do you prevent TOTP replay attacks within the 30-second validity window?**  
> Because RFC 6238 TOTP codes remain mathematically valid for their 30-second step (and `-1`/`+1` clock-skew steps), store each successfully verified `(user_id, step)` or `(user_id, code)` in Redis using `SET ... EX 60 NX`. If the same code is submitted a second time within that window, reject it immediately.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question MFA & Password Security Quiz](/practice/quiz/backend-auth-mfa-and-password-security/).

<details>
<summary><strong>1. Why did LinkedIn's 2012 unsalted SHA-1 breach result in over 90% of passwords being cracked within hours?</strong></summary>

Without per-user salts, identical passwords produced identical SHA-1 hashes, allowing attackers to crack them in $O(1)$ time using pre-computed Rainbow Tables, and SHA-1's speed enabled billions of GPU guesses per second.
</details>

<details>
<summary><strong>2. What makes Argon2id memory-hard, and what are the OWASP-recommended baseline parameters?</strong></summary>

Argon2id requires allocating a large configurable RAM buffer per hash, neutralizing GPU parallelism. Baseline parameters are `m=65536` (64 MB), `t=3` iterations, and `p=4` parallelism.
</details>

<details>
<summary><strong>3. How can a legacy system using old SHA-1 or weak bcrypt hashes migrate to Argon2id without forcing every user to reset their password?</strong></summary>

Progressive rehashing on login: verify the user's submitted plaintext password against the legacy hash, and if it succeeds, immediately rehash the plaintext password with Argon2id and update the database row.
</details>

<details>
<summary><strong>4. Why does NIST SP 800-63B deprecate SMS 2FA for high-assurance systems?</strong></summary>

Because SMS is unencrypted over SS7 telecom networks and vulnerable to social-engineered SIM swapping, letting attackers hijack the victim's phone number.
</details>

<details>
<summary><strong>5. Why do TOTP verifiers check steps `T-1`, `T`, and `T+1`?</strong></summary>

To tolerate minor clock skew (up to ±30 seconds) between the user's authenticator app and the backend server.
</details>

<details>
<summary><strong>6. What is the security risk of checking `totp.verify(code)` without a Redis consumed-code cache?</strong></summary>

An attacker who intercepts a valid 6-digit code can replay it within the remaining 30-second window to authenticate as the victim.
</details>

---

## Further Reading & Sources

- [RFC 6238: TOTP — Time-Based One-Time Password Algorithm](https://datatracker.ietf.org/doc/html/rfc6238)
- [RFC 9106: Argon2 Memory-Hard Function for Password Hashing](https://datatracker.ietf.org/doc/html/rfc9106)
- [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

---

## Next Steps

Advance to the next module:
[../06-authorization-models/README.md](../06-authorization-models/README.md)
Explore authorization models: Role-Based Access Control (RBAC), Attribute-Based Access Control (ABAC), Broken Object-Level Authorization (BOLA / IDOR), and policy engines (OPA).
