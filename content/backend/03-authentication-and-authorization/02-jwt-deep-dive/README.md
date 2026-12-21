# JWT Deep Dive: Cryptographic Signatures, Vulnerabilities & Token Rotation

<!-- hero: hld -->
**Track 03: Authentication & Authorization · Lesson 3 of 9** · Prerequisites: Auth fundamentals (`00-auth-fundamentals-stateful-vs-stateless`), Sessions & cookies (`01-sessions-and-cookies`)

> [!sixty]
> 1. **A JWT is signed, not encrypted.** Header and Payload are Base64URL-encoded JSON—anyone can decode and read them, so never put secrets or PII inside standard JWS tokens.
> 2. **Never trust the `alg` header.** Always hardcode an explicit algorithm whitelist (e.g., `["RS256"]`) in your verifier to block `alg: none` bypasses and RSA-to-HMAC key confusion attacks.
> 3. **Prefer asymmetric signing (`RS256`/`ES256`) across services.** With `HS256`, every verifying microservice holds the minting secret; with `RS256`, only the auth server holds the private key while services verify via public JWKS.
> 4. **Validate `iss`, `aud`, `exp`, and `nbf` on every request.** Skipping `aud` allows a token minted for Service A to be replayed against Service B.
> 5. **Pair short-lived access tokens with rotating refresh tokens.** Keep access tokens to 5–15 minutes and use single-use refresh token families so replay immediately revokes the entire session family.

> [!TIP]
> **The Golden Rule:** A JWT is signed, **not encrypted**. Anyone can read the payload; the signature only guarantees integrity. Never trust the `alg` header supplied by an untrusted client, never use symmetric secrets across untrusted microservices (prefer asymmetric RS256/ES256), and always pair short-lived access tokens (5–15 mins) with rotating refresh tokens backed by replay detection.

## Roadmap

Stateless JSON Web Tokens power modern APIs and microservices, but subtle implementation mistakes—like trusting the token's `alg` header or skipping `aud` validation—turn cryptographic verification into a complete authentication bypass.

After this lecture you will be able to:
- Deconstruct a JWT (`Header.Payload.Signature`) and explain why Base64URL encoding provides zero confidentiality.
- Choose between symmetric (`HS256`) and asymmetric (`RS256`/`ES256`) signing based on blast radius and service topology.
- Prevent `alg: none` and RSA-to-HMAC key confusion attacks using strict algorithm allowlists and key-type assertions.
- Implement short-lived access tokens with single-use Refresh Token Rotation and family-wide replay revocation.

> [!key]
> Cryptographic JWT security depends on pinning the expected algorithm on the server, validating `iss`/`aud`/`exp`, and keeping access tokens short-lived with single-use refresh rotation.

---

## 1. Visual Mental Model: The JWT Anatomy & Verification Pipeline

A JSON Web Token (RFC 7519) consists of three Base64URL-encoded strings separated by periods (`.`):

```
┌─────────────────────────┐ . ┌─────────────────────────┐ . ┌─────────────────────────┐
│         HEADER          │   │         PAYLOAD         │   │        SIGNATURE        │
│ {"alg":"RS256",...}     │   │ {"sub":"usr_42",...}    │   │ Cryptographic Signature │
└─────────────────────────┘   └─────────────────────────┘   └─────────────────────────┘
```

#### 1a. Header & Signature Verification

```mermaid
flowchart TD
    Alg{"JWT alg == RS256?"} -- No --> R1["401 Bad Alg"]
    Alg -- Yes --> Sig{"Valid RS256 Sig?"}
    Sig -- No --> R2["401 Bad Sig"]
    Sig -- Yes --> Next["To Claims Check"]

    classDef reject fill:#ef4444,stroke:#991b1b,stroke-width:2px,color:#fff;
    classDef success fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    classDef check fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;
    class R1,R2 reject;
    class Next success;
    class Alg,Sig check;
```

#### 1b. Claims & Revocation Checks

```mermaid
flowchart TD
    Time{"nbf < now < exp?"} -- No --> R3["401 Expired"]
    Time -- Yes --> Rev{"jti Revoked?"}
    Rev -- Yes --> R4["401 Revoked"]
    Rev -- No --> Ok["Inject Claims"]

    classDef reject fill:#ef4444,stroke:#991b1b,stroke-width:2px,color:#fff;
    classDef success fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    classDef check fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;
    class R3,R4 reject;
    class Ok success;
    class Time,Rev check;
```

---

## 2. Cryptographic Signing: Symmetric vs Asymmetric

| Dimension | Symmetric Signing (`HS256`) | Asymmetric Signing (`RS256` / `ES256`) |
| :--- | :--- | :--- |
| **Key Type** | Single shared secret string | Public Key / Private Key pair |
| **Minting Key** | Shared Secret | Private Key (Held exclusively by Auth Server) |
| **Verification Key** | Shared Secret (Every verifying service must know it) | Public Key (Published via JWKS endpoint, safe to share) |
| **Blast Radius** | **Critical:** If one backend service leaks the secret, attackers can mint valid tokens for the entire system | **Isolated:** Verifying services only hold the public key; private key remains secured in KMS |
| **Computational Cost** | Extremely low CPU overhead (~microseconds) | Higher CPU cost for RSA/ECDSA verification |
| **Recommended Usage** | Monoliths where one service both creates and verifies | Distributed microservices, mobile apps, third-party consumers |

> [!model]
> Think of an **asymmetric JWT** like a wax-sealed letter from a central bank: anyone can read the letter and verify the bank's public seal (`JWKS`), but only the bank's vault holds the private signet ring that can stamp a new one.

> [!pitfall]
> **Passing a public key to a generic `jwt.verify(token, key)` call without pinning `algorithms: ['RS256']`.** An attacker can set `"alg": "HS256"` in the header and sign the forged payload using your publicly available RSA public key as the HMAC secret—turning your own public key into a master forging key.

---

## 3. Production War Story: The Public Key HMAC Confusion Breach

### The Incident
A distributed financial platform converted their monolithic authentication system to microservices. The central identity provider signed tokens using **RS256** (RSA signature with SHA-256). Resource services retrieved the identity provider's public key from `https://auth.company.internal/.well-known/jwks.json` to verify incoming tokens.

An external security researcher inspected an open-source client library and crafted an authentication bypass:
1. They forged a JWT payload claiming `"sub": "admin_root"`, `"role": "superadmin"`.
2. They modified the header to: `{"alg": "HS256", "typ": "JWT"}`.
3. They signed this token using the **public RSA key** (formatted as a PEM string) as the HMAC shared secret.
4. When the resource server called `jwt.verify(token, rsaPublicKey)`, the naive library read `alg: "HS256"` from the token header, treated the provided `rsaPublicKey` as a symmetric byte string, verified the HMAC-SHA256 signature, and granted full root access to the researcher.

```mermaid
sequenceDiagram
    autonumber
    actor Attacker
    participant IdP as Auth IdP
    participant Svc as Microservice

    Attacker->>IdP: Fetch Public RSA Key (JWKS)
    Attacker->>Attacker: Forge Header {"alg":"HS256"}<br/>Sign with HMAC(rsa_pub.pem)
    Attacker->>Svc: GET /admin/vault<br/>Bearer <forged_token>
    Note over Svc: Honors token alg="HS256"<br/>Uses pubKey as HMAC secret!
    Svc-->>Attacker: 200 OK (Admin Granted)
```

### The Root Cause
1. **Header Algorithm Trust:** The server allowed the untrusted client token to dictate which cryptographic algorithm to execute.
2. **Key Type Mismatch:** The validation library permitted an asymmetric RSA public key to be interpreted as a symmetric HMAC shared secret.

### The Verified Fix
- **Hardcode Expected Algorithms:** Never let the token header select the algorithm. Explicitly pass `algorithms=["RS256"]` to the verification function.
- **Enforce Key Type Assertions:** Ensure the verification function strictly verifies that an RSA public key can only be used with `RS256`/`RS512` algorithms.

---

## 4. Multi-Language Production Implementation

### Go: Secure Asymmetric JWT Verification & Strict Algorithm Enforcement

```go
package main

import (
	"crypto/rsa"
	"crypto/x509"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

type CustomClaims struct {
	UserID string   `json:"user_id"`
	Roles  []string `json:"roles"`
	jwt.RegisteredClaims
}

type JWTVerifier struct {
	publicKey *rsa.PublicKey
}

func NewJWTVerifier(pubKeyPEM string) (*JWTVerifier, error) {
	block, _ := pem.Decode([]byte(pubKeyPEM))
	if block == nil {
		return nil, errors.New("failed to parse PEM block containing the public key")
	}

	pub, err := x509.ParsePKIXPublicKey(block.Bytes)
	if err != nil {
		return nil, err
	}

	rsaPub, ok := pub.(*rsa.PublicKey)
	if !ok {
		return nil, errors.New("key is not of type *rsa.PublicKey")
	}

	return &JWTVerifier{publicKey: rsaPub}, nil
}

func (v *JWTVerifier) VerifyToken(tokenString string) (*CustomClaims, error) {
	// Parse with strict algorithm enforcement (Eliminates Key Confusion and alg:none)
	token, err := jwt.ParseWithClaims(tokenString, &CustomClaims{}, func(t *jwt.Token) (any, error) {
		// Non-negotiable: Enforce expected signing method
		if _, ok := t.Method.(*jwt.SigningMethodRSA); !ok {
			return nil, fmt.Errorf("unexpected signing algorithm: %v", t.Header["alg"])
		}
		return v.publicKey, nil
	}, jwt.WithValidMethods([]string{"RS256"})) // Hard whitelist

	if err != nil {
		return nil, err
	}

	claims, ok := token.Claims.(*CustomClaims)
	if !ok || !token.Valid {
		return nil, errors.New("invalid token claims")
	}

	return claims, nil
}

func AuthMiddleware(verifier *JWTVerifier, next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		authHeader := r.Header.Get("Authorization")
		if authHeader == "" || !strings.HasPrefix(authHeader, "Bearer ") {
			w.Header().Set("WWW-Authenticate", `Bearer error="invalid_token"`)
			http.Error(w, `{"error":"missing_bearer_token"}`, http.StatusUnauthorized)
			return
		}

		rawToken := strings.TrimPrefix(authHeader, "Bearer ")
		claims, err := verifier.VerifyToken(rawToken)
		if err != nil {
			slog.Warn("JWT verification rejected", "error", err)
			w.Header().Set("WWW-Authenticate", `Bearer error="invalid_token"`)
			http.Error(w, `{"error":"unauthorized"}`, http.StatusUnauthorized)
			return
		}

		slog.Info("Request authorized", "user_id", claims.UserID)
		next(w, r)
	}
}
```

---

### Node.js (TypeScript): Secure Verification & Refresh Token Rotation

```typescript
import jwt, { JwtPayload } from 'jsonwebtoken';
import crypto from 'crypto';

interface UserPayload extends JwtPayload {
  userId: string;
  role: string;
}

const ACCESS_TOKEN_SECRET = process.env.ACCESS_TOKEN_SECRET || 'strong-secret-key-min-32-chars';

// Refresh Token Storage with Replay / Theft Detection
interface RefreshTokenFamily {
  userId: string;
  familyId: string;
  currentJti: string;
}

const activeRefreshTokens = new Map<string, RefreshTokenFamily>(); // jti -> Family

export function mintTokenPair(userId: string, role: string) {
  // 1. Short-lived Access Token (15 minutes)
  const accessToken = jwt.sign({ userId, role }, ACCESS_TOKEN_SECRET, {
    algorithm: 'HS256',
    expiresIn: '15m',
    issuer: 'https://auth.example.com',
    audience: 'https://api.example.com',
  });

  // 2. High-Entropy Refresh Token with JTI
  const jti = crypto.randomBytes(16).toString('hex');
  const familyId = crypto.randomUUID();

  activeRefreshTokens.set(jti, { userId, familyId, currentJti: jti });

  return { accessToken, refreshToken: jti };
}

// Rotate Refresh Token & Detect Token Theft Replays
export function rotateRefreshToken(incomingJti: string, role: string) {
  const family = activeRefreshTokens.get(incomingJti);

  if (!family) {
    // CRITICAL: Token reuse detected! Someone presented an already-invalidated JTI!
    // In production: Revoke ALL active sessions for this compromised account immediately
    throw new Error('TOKEN_THEFT_DETECTED: Session invalidated');
  }

  // Delete consumed JTI immediately (Single-use token)
  activeRefreshTokens.delete(incomingJti);

  // Mint replacement JTI in same family
  const nextJti = crypto.randomBytes(16).toString('hex');
  activeRefreshTokens.set(nextJti, {
    userId: family.userId,
    familyId: family.familyId,
    currentJti: nextJti,
  });

  const nextAccessToken = jwt.sign(
    { userId: family.userId, role },
    ACCESS_TOKEN_SECRET,
    { algorithm: 'HS256', expiresIn: '15m' }
  );

  return { accessToken: nextAccessToken, refreshToken: nextJti };
}

// Strict JWT Verification (Algorithms Explicitly Fixed)
export function verifyAccessToken(token: string): UserPayload {
  return jwt.verify(token, ACCESS_TOKEN_SECRET, {
    algorithms: ['HS256'], // Explicit whitelist: Rejects alg:none and key confusion
    issuer: 'https://auth.example.com',
    audience: 'https://api.example.com',
  }) as UserPayload;
}
```

---

### Python: FastAPI Verification with PyJWT & Audience Enforcing

```python
import jwt
from datetime import datetime, timezone, timedelta
from typing import Annotated
from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel

app = FastAPI(title="Secure JWT Gateway")
security = HTTPBearer()

JWT_SECRET = "super-secret-secure-signing-key-for-fastapi-app-32"
EXPECTED_ISSUER = "https://auth.example.com"
EXPECTED_AUDIENCE = "https://api.example.com"

class TokenClaims(BaseModel):
    sub: str
    roles: list[str]
    exp: int

def verify_token_claims(
    creds: Annotated[HTTPAuthorizationCredentials, Depends(security)]
) -> TokenClaims:
    token = creds.credentials
    try:
        # Mandatory algorithm whitelisting and claims validation
        payload = jwt.decode(
            token,
            JWT_SECRET,
            algorithms=["HS256"],  # Hardened whitelist: Never trust token header!
            issuer=EXPECTED_ISSUER,
            audience=EXPECTED_AUDIENCE,
            options={
                "require": ["exp", "iss", "aud", "sub"],
                "verify_exp": True,
            },
        )
        return TokenClaims(
            sub=payload["sub"],
            roles=payload.get("roles", []),
            exp=payload["exp"],
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has expired",
            headers={"WWW-Authenticate": "Bearer error=\"invalid_token\""},
        )
    except jwt.InvalidTokenError as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid token: {str(e)}",
            headers={"WWW-Authenticate": "Bearer error=\"invalid_token\""},
        )

@app.get("/v1/secure/data")
async def get_secure_data(claims: Annotated[TokenClaims, Depends(verify_token_claims)]):
    return {
        "status": "authenticated",
        "user_id": claims.sub,
        "roles": claims.roles,
    }
```

---

## 5. Practical Hands-On Verification Matrix

Test token expiration, claim validation, and signature verification via terminal commands.

### Step 1: Query with Valid Bearer Token
```bash
curl.exe -i http://localhost:8080/v1/secure/data \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c3JfNDIiLCJyb2xlcyI6WyJhZG1pbiJdLCJpc3MiOiJodHRwczovL2F1dGguZXhhbXBsZS5jb20iLCJhdWQiOiJodHRwczovL2FwaS5leGFtcGxlLmNvbSIsImV4cCI6MTk5OTk5OTk5OX0.e4...sig"
```
**Expected Response:**
```http
HTTP/1.1 200 OK
Content-Type: application/json

{"status":"authenticated","user_id":"usr_42","roles":["admin"]}
```

### Step 2: Query with Manipulated Payload (Signature Tampering)
```bash
# Changing "usr_42" to "usr_01" without re-signing
curl.exe -i http://localhost:8080/v1/secure/data \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c3JfMDEifQ.tampered_signature"
```
**Expected Response:**
```http
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer error="invalid_token"
Content-Type: application/json

{"detail":"Invalid token: Signature verification failed"}
```

### Step 3: Query with Expired Token
```bash
curl.exe -i http://localhost:8080/v1/secure/data \
  -H "Authorization: Bearer <expired_token>"
```
**Expected Response:**
```http
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer error="invalid_token"

{"detail":"Token has expired"}
```

---

## 6. Operational Verification Quizzes

<details>
<summary><b>Checkpoint 1: The alg: none Vulnerability</b></summary>

**Scenario:** An old JWT parser allows tokens with header `{"alg": "none", "typ": "JWT"}` and an empty signature string (`Header.Payload.`). An attacker submits an unauthenticated request with `{"sub": "admin"}`. Why does this result in immediate privilege escalation?

**Correct Analysis:** The RFC 7519 specification originally included the `"none"` algorithm for unsigned debugging tokens. If an implementation parses the header and encounters `"none"`, it skips signature verification entirely and returns the payload as valid. Attackers can trivially forge arbitrary claims without possessing any signing keys. Modern systems prevent this by enforcing a hard whitelist of approved cryptographic algorithms (e.g. only `["RS256"]`).
</details>

<details>
<summary><b>Checkpoint 2: Immediate Logout in Stateless Architectures</b></summary>

**Scenario:** A user clicks "Log Out Everywhere" on a banking portal. The portal uses 1-hour stateless JWTs. A thief who previously intercepted the token continues querying the account API. How can a stateless backend instantly revoke that token before the 1-hour expiration?

**Correct Analysis:** A purely stateless token cannot be revoked without state. Production architectures implement a **Distributed Denylist / Revocation Cache** (in Redis). When the user logs out, the token's unique ID (`jti`) or a revocation timestamp (`revoked_before = now()`) is stored in Redis with a TTL equal to the token's remaining lifetime. Downstream gateways perform an $O(1)$ memory lookup against this denylist during authorization.
</details>

<details>
<summary><b>Checkpoint 3: Refresh Token Replay Detection</b></summary>

**Scenario:** An attacker steals a refresh token from a user's mobile device. The genuine user uses their refresh token to obtain a new access token. Five minutes later, the attacker attempts to use the same refresh token. What should the authorization server do?

**Correct Analysis:** The authorization server must immediately flag a **Token Family Replay Attack**. Under Refresh Token Rotation, each refresh token is strictly single-use. If an already-consumed token is presented a second time, it indicates that a token was stolen or intercepted. The server must immediately revoke the *entire* token family and all active sessions for that user, forcing a full credential re-authentication.
</details>

---

> [!cheatsheet] JWT Deep Dive — Master Cheat Sheet
> ### 1. JWT Structure & Claims
> - **Format:** `Base64URL(Header).Base64URL(Payload).Signature` (signed, NOT encrypted).
> - **Mandatory Claims:** `iss` (issuer), `aud` (audience), `sub` (subject), `exp` (expiration), `nbf` (not before), `jti` (unique ID for revocation).
>
> ### 2. Signing & Verification Rules
> - **Pin Algorithms:** Always pass explicit allowlists (`algorithms=["RS256"]`); reject `alg: none` and `HS256` when expecting RSA.
> - **Asymmetric (`RS256`/`ES256`):** Auth server signs with private key; microservices verify with public JWKS.
> - **Rotation:** Access tokens = 5–15 min; Refresh tokens = single-use with family replay detection.
>
> ### 3. Production Checklist
> - [ ] Hardcode `algorithms` allowlist in every JWT verification call
> - [ ] Enforce `iss`, `aud`, `exp`, and `sub` in `require` options
> - [ ] Never store passwords, secrets, or sensitive PII in JWT payloads
> - [ ] Revoke the entire token family if a previously consumed refresh token `jti` is replayed

---

## Interview questions

> [!interview]
> **How does the JWT `HS256` / `RS256` Key Confusion attack work, and how do you prevent it?**  
> An attacker fetches the server's public RSA key (e.g., from `/.well-known/jwks.json`), crafts a forged payload with `"alg": "HS256"` in the header, and computes an HMAC-SHA256 signature using the RSA public key bytes as the symmetric secret. Vulnerable libraries read `alg` from the untrusted header and verify the HMAC against the public key. Prevent it by explicitly pinning `algorithms: ['RS256']` and enforcing key-type checks in the verifier.

> [!interview]
> **Why should microservices prefer `RS256` or `ES256` over `HS256`?**  
> With `HS256`, every service that verifies tokens must possess the shared symmetric secret—meaning a single compromised service can mint valid tokens for any user across the entire platform. With `RS256`/`ES256`, only the identity provider holds the private signing key, while resource services only need the public key from JWKS.

> [!interview]
> **How does Refresh Token Rotation detect token theft?**  
> Each refresh token has a unique `jti` tied to a token family and is strictly single-use. When exchanged, the old `jti` is invalidated and a new one is issued. If an already-consumed `jti` is presented again—by either the thief or the legitimate user after the thief rotated it—the server detects a replay attack and revokes the entire token family.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question JWT Deep Dive Quiz](/practice/quiz/backend-auth-jwt-deep-dive/).

<details>
<summary><strong>1. Can a client or attacker read the claims inside a standard signed JWT (JWS)?</strong></summary>

Yes. The header and payload are only Base64URL-encoded, not encrypted. Anyone who possesses the token can decode and read all claims.
</details>

<details>
<summary><strong>2. What is the <code>alg: none</code> vulnerability?</strong></summary>

Older JWT libraries that honor `"alg": "none"` in the token header skip signature verification completely, allowing anyone to forge arbitrary payloads with an empty signature.
</details>

<details>
<summary><strong>3. Why must every resource server validate the <code>aud</code> (audience) claim?</strong></summary>

To prevent cross-service token replay: without `aud` validation, a valid JWT minted for Service A could be accepted by Service B.
</details>

<details>
<summary><strong>4. What is the blast radius if an <code>HS256</code> secret leaks from one microservice?</strong></summary>

Total system compromise: because the same symmetric key verifies and signs tokens, any attacker with the secret can mint arbitrary tokens for any user or role.
</details>

<details>
<summary><strong>5. How can a JWT-based system support immediate "Log Out Everywhere" before <code>exp</code>?</strong></summary>

By pairing short-lived access tokens (5–15 min) with a Redis `jti` denylist or `revoked_before:<user_id>` timestamp checked at the gateway/auth server.
</details>

<details>
<summary><strong>6. What should the authorization server do if a previously used refresh token is submitted a second time?</strong></summary>

Immediately treat it as token theft/replay, revoke the entire refresh token family, and force the user to re-authenticate.
</details>

---

## Further Reading & Sources

- [RFC 7519: JSON Web Token (JWT)](https://datatracker.ietf.org/doc/html/rfc7519)
- [RFC 8725: JSON Web Token Best Current Practices](https://datatracker.ietf.org/doc/html/rfc8725)
- [Auth0: Critical Vulnerabilities in JSON Web Token Libraries](https://auth0.com/blog/critical-vulnerabilities-in-json-web-token-libraries/)

---

## Next Steps

Advance to the next module:
[../03-oauth2-and-oidc/README.md](../03-oauth2-and-oidc/README.md)
Master OAuth 2.0 and OpenID Connect (OIDC): Authorization Code Flow with PKCE, Client Credentials, ID tokens vs Access tokens, and Consent management.
