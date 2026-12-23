# Module 00: The OWASP Top 10 as a Way of Thinking

<!-- hero: hld -->
**Track 09: Security Deep Dive · Lesson 1 of 8** · Prerequisites: [Track 03: Authentication & Authorization](../../03-authentication-and-authorization/README.md) (AuthN/AuthZ, JWTs, sessions, RBAC/ABAC)

> [!sixty]
> 1. **Every OWASP flaw is a trust boundary violation.** Vulnerabilities happen when untrusted input crosses into a privileged interpreter (SQL, OS shell, DOM, deserializer, or outbound HTTP) and is executed as instructions rather than passive data.
> 2. **Authentication is not authorization.** A valid JWT only proves *who* the caller is (`401` if invalid); preventing IDOR (A01) requires scoping every database query and mutation to the authenticated principal (`WHERE id = $1 AND owner_id = $2`).
> 3. **Frontend controls are UX, never security.** Disabled buttons, hidden fields, and client-side validators are trivially bypassed with `curl`; all authorization, rate limits, and input validation must be enforced on the server.
> 4. **Security misconfigurations and integrity gaps compound code flaws.** Verbose stack traces, default credentials, unpinned dependencies, and unsafe deserialization (`pickle`, `yaml.load`) turn minor bugs into full RCE or credential leaks.
> 5. **Defense-in-depth assumes any single layer can fail.** Pair parameterized queries, strict schema validation, least-privilege IAM/DB roles, and immutable audit logging so one bypassed check does not yield total compromise.

---

> [!TIP]
> **The Golden Rule of Application Security Architecture**  
> Every security vulnerability in the OWASP Top 10 fundamentally reduces to a single violation: **untrusted input crossing a trust boundary and being interpreted as executable instructions rather than passive data**. Never rely on frontend constraints as security controls—the browser is a client-side convenience, not an execution boundary. Secure your systems by design through defense-in-depth: validate and type-cast at the edge, strictly decouple code from data using parameterized parsers, enforce authorization checks scoped to the authenticated principal at the resource layer, and apply the principle of least privilege everywhere.

## Roadmap

Every security incident—from multi-tenant IDOR leaks to cloud metadata breaches—traces back to a missing or misconfigured trust boundary. Instead of memorizing ten isolated bug classes, this lesson gives you a unified architectural lens for reasoning about where untrusted input meets privileged execution.

After this lecture you will be able to:
- Map the OWASP Top 10 (2021) categories onto concrete backend trust boundaries and interpreters.
- Distinguish authentication (`AuthN`) from resource-scoped authorization (`AuthZ`) to eliminate IDOR (`A01`) vulnerabilities.
- Design defense-in-depth request pipelines combining schema validation, parameterized queries, and least-privilege execution.
- Audit endpoints for architectural `A04: Insecure Design` flaws versus implementation-level bugs.

> [!key]
> Treat every external input—HTTP parameters, headers, webhooks, and deserialized payloads—as hostile data until it is strictly typed, authorized against the caller's principal, and bound through a safe, non-executable interface.

---

## 1. Architectural Blueprint & Trust Boundary Models

Application security begins by establishing precise architectural boundaries between the untrusted outside world (browsers, mobile clients, third-party webhooks, network proxies) and your internal execution environment.

```mermaid
flowchart TD
    Ext["Untrusted Clients (Browser, Attacker, Webhook)"] --> Edge["Edge WAF & TLS Termination"]
    Edge --> GW["API Gateway & AuthZ Guard (Verify JWT & Scope)"]
    GW -->|"Scoped / Parameterized"| SQL["SQL & Tenant Store (A01 IDOR, A03 SQLi)"]
    GW -->|"No Shell / Safe JSON / Encoded"| Exec["OS Shell, Deserializer, DOM & HTTP (A03, A08, A10)"]
```

### The Anatomy of an Insecure Trust Boundary Crossing

When an endpoint relies solely on client-side constraints or implicit trust, an attacker circumvents the UI entirely:

```mermaid
sequenceDiagram
    actor Attacker as Hostile Actor
    participant App as API & AuthZ Guard
    participant DB as Postgres DB

    Attacker->>App: GET /invoices/9924 (JWT sub=104)
    alt Insecure (A01 IDOR: trusts raw ID)
        App->>DB: SELECT * FROM invoices WHERE id = 9924
        DB-->>Attacker: 200 OK (Leaked User 550 PII)
    else Hardened (Scoped AuthZ)
        App->>DB: SELECT * ... WHERE id = 9924 AND owner_id = 104
        DB-->>Attacker: 404 Not Found (0 rows)
    end
```

> [!model]
> Think of an application's trust boundaries like **airport security checkpoints**: passing the front-door ID check (authentication) lets you into the terminal, but it does not let you walk onto any plane or open the cockpit door—every gate and restricted room enforces its own scoped boarding pass check (authorization) and scans baggage as passive cargo rather than active tools.

> [!pitfall]
> **Relying on JWT verification alone to prevent IDOR.** Middleware that validates a JWT signature only proves *who* the caller is; if your handler runs `SELECT * FROM invoices WHERE id = $1` without scoping by `owner_id = claims.sub` (or checking role permissions), any authenticated user can enumerate and read every tenant's data.

---

## 2. Systematic Taxonomic Reference Grids

### OWASP Top 10 (2021) Threat Taxonomy for Backend Engineers

| OWASP Category | Vulnerability Type | Interpreter / Boundary at Risk | Primary Defensive Reflex | Failure Impact |
| :--- | :--- | :--- | :--- | :--- |
| **A01: Broken Access Control** | IDOR, missing function-level authorization, path traversal. | Application data access layer & business logic. | Enforce authorization scoped to the authenticated caller on every access; deny by default. | Complete tenant data isolation breach, unauthorized horizontal/vertical privilege escalation. |
| **A02: Cryptographic Failures** | Cleartext storage, weak hashing algorithms, insufficient entropy. | Data storage at rest and network in transit. | Use industry-standard algorithms (Argon2id for passwords, AES-256-GCM / ChaCha20 for data, TLS 1.3). | Mass credential harvesting, session hijacking, regulatory compliance failure (GDPR, PCI-DSS). |
| **A03: Injection** | SQLi, Command Injection, NoSQL injection, XSS. | SQL parser, OS shell, NoSQL interpreter, Browser DOM. | Strict separation of code from data via parameterized statements and contextual output encoding. | Remote Code Execution (RCE), full database dump, browser session token theft. |
| **A04: Insecure Design** | Missing rate limits, flawed recovery flows, absence of threat modeling. | System business logic and architecture. | Threat modeling early in lifecycle (STRIDE), secure-by-design patterns, defensive architectural guardrails. | Flaws that cannot be patched via simple bugfixes and require fundamental architectural redesign. |
| **A05: Security Misconfiguration** | Default passwords, verbose debug stack traces, missing headers. | Web server, reverse proxy, OS container environment. | Automated hardening scripts, environment parity, strict security headers (CSP, HSTS). | Information disclosure, unauthenticated administrative access, credential leakage. |
| **A06: Vulnerable & Outdated Components** | Unpatched third-party dependencies, malicious supply-chain packages. | Third-party software packages and package managers. | Software Bill of Materials (SBOM), continuous dependency scanning (Dependabot, Snyk, Grype). | Known CVE exploitation, remote compromise via transitive libraries. |
| **A07: Identification & Auth Failures** | Credential stuffing, weak passwords, session fixation. | Authentication endpoints, session token handlers. | Multi-Factor Authentication (MFA), strict rate limiting, cryptographically random session IDs. | Account takeover, credential brute-forcing, identity impersonation. |
| **A08: Software & Data Integrity Failures** | Insecure deserialization, untrusted CI/CD pipelines, unsigned code. | Object deserializers (Python `pickle`, Java serialized objects). | Avoid polymorphic deserialization; use safe formats (JSON, Protobuf); cryptographically sign artifacts. | Arbitrary object instantiation leading to immediate Remote Code Execution (RCE). |
| **A09: Security Logging & Monitoring Failures** | Unaudited actions, missing alerting, logs lacking context. | Observability pipeline, SIEM, audit log collectors. | Centralized immutable audit trails, real-time alert thresholds on repeated auth failures. | Delayed breach detection (industry average 200+ days), impossible post-incident forensics. |
| **A10: Server-Side Request Forgery (SSRF)** | Arbitrary outbound HTTP fetches directed at internal resources. | Outbound HTTP client libraries, image/webhook processors. | Strict URL allowlists, DNS resolution validation (prevent DNS rebinding), network firewalling (block 169.254.169.254). | Internal microservice exposure, cloud provider IAM credential theft via instance metadata. |

---

## 3. Production War Story: The Multi-Tenant IDOR Breach

### Incident Post-Mortem

- **Severity**: SEV-1 (High-Profile Security Incident & Data Breach)
- **Time to Detect (TTD)**: 14 days (Discovered via external security researcher report)
- **Time to Mitigate (TTM)**: 35 minutes
- **Scope**: 4.2 Million customer invoices containing PII, corporate tax identification numbers, and banking details exposed.

```mermaid
sequenceDiagram
    actor Bot as Scraping Bot
    participant API as Gateway & API
    participant DB as Postgres DB

    Bot->>API: Login as User 104 -> Valid JWT (sub=104)
    loop Sequential Scrape (1..4,200,000)
        Bot->>API: GET /api/v1/invoices/{id}
        API->>DB: SELECT * FROM invoices WHERE id = $id (no tenant check)
        DB-->>Bot: 200 OK (Exfiltrated PII & Tax Data)
    end
```

#### What Happened & Root Cause
A commercial SaaS invoicing platform deployed a new REST endpoint: `GET /api/v1/invoices/{id}`. The development team implemented authentication middleware that verified user JWT signatures. However, the database query inside the handler was written as:
```sql
-- VULNERABLE: Direct Object Lookup without Ownership Clause
SELECT id, amount, customer_name, ssn, iban 
FROM invoices 
WHERE id = $1;
```
Because the team assumed that passing an authentication check meant the user was trusted, they neglected to scope the SQL lookup to the caller's organization. An external automated script iterated through consecutive integer IDs, exfiltrating 4.2 million confidential customer records.

#### The Fix & Architectural Hardening
1. **Enforce Tenant-Scoped Data Access**: Re-engineered all database queries to enforce compound keys including the authenticated tenant/user ID:
   ```sql
   -- HARDENED: Scoped query prevents horizontal access bypass
   SELECT id, amount, customer_name, ssn, iban 
   FROM invoices 
   WHERE id = $1 AND organization_id = $2;
   ```
2. **Obfuscate Public Identifiers**: Replaced sequential integer IDs with cryptographically secure, non-sequential UUIDv4 / ULID identifiers to eliminate enumeration attacks.
3. **Defense-in-Depth Authorization Middleware**: Introduced centralized resource-level authorization interceptors that enforce access control policies prior to reaching handler logic.
4. **Rate Limiting & Anomaly Detection**: Configured IP and user-based token bucket rate limiters to flag and throttle callers requesting more than 60 object retrievals per minute.

---

## 4. Multi-Language Production Implementations: Defense-in-Depth Trust Boundary Guard

The following production-ready examples demonstrate how to construct an airtight trust boundary layer across **Go**, **Node.js/TypeScript**, **Python**, and **C#**. Each implementation validates authentication tokens, checks resource-level tenant authorization, sanitizes untrusted input, and issues structured security audit events.

### Go Implementation

```go
package security

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
)

var (
	ErrUnauthorized = errors.New("unauthorized")
	ErrForbidden    = errors.New("forbidden: cross-tenant access denied")
	ErrNotFound     = errors.New("resource not found")
)

type UserClaims struct {
	UserID         string
	OrganizationID string
	Role           string
}

type InvoiceRecord struct {
	ID             string    `json:"id"`
	OrganizationID string    `json:"organization_id"`
	AmountCents    int64     `json:"amount_cents"`
	Currency       string    `json:"currency"`
	CreatedAt      time.Time `json:"created_at"`
}

type SecureInvoiceRepository struct {
	db     *sql.DB
	logger *slog.Logger
}

func NewSecureInvoiceRepository(db *sql.DB, logger *slog.Logger) *SecureInvoiceRepository {
	return &SecureInvoiceRepository{db: db, logger: logger}
}

// GetInvoiceScoped enforces strict tenant boundary and SQL parameterization
func (r *SecureInvoiceRepository) GetInvoiceScoped(
	ctx context.Context, 
	claims UserClaims, 
	rawInvoiceID string,
) (*InvoiceRecord, error) {
	// 1. Boundary Defense: Validate & sanitize input syntax
	cleanedID := strings.TrimSpace(rawInvoiceID)
	if _, err := uuid.Parse(cleanedID); err != nil {
		r.logger.WarnContext(ctx, "security.input_validation_failed",
			slog.String("raw_id", rawInvoiceID),
			slog.String("user_id", claims.UserID),
		)
		return nil, ErrNotFound // Avoid leaking format validation details
	}

	// 2. Boundary Defense: Parameterized Query strictly scoped to tenant OrganizationID
	const query = `
		SELECT id, organization_id, amount_cents, currency, created_at
		FROM invoices
		WHERE id = $1 AND organization_id = $2
		LIMIT 1;
	`

	var record InvoiceRecord
	err := r.db.QueryRowContext(ctx, query, cleanedID, claims.OrganizationID).Scan(
		&record.ID,
		&record.OrganizationID,
		&record.AmountCents,
		&record.Currency,
		&record.CreatedAt,
	)

	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			// Structured Audit Log: Trace potential IDOR enumeration probe
			r.logger.InfoContext(ctx, "security.access_denied_or_missing",
				slog.String("invoice_id", cleanedID),
				slog.String("caller_org", claims.OrganizationID),
				slog.String("caller_user", claims.UserID),
			)
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("database query failure: %w", err)
	}

	return &record, nil
}
```

---

### Node.js / TypeScript Implementation

```typescript
import { Request, Response, NextFunction } from 'express';
import { Pool } from 'pg';
import { validate as isValidUUID } from 'uuid';

export interface AuthenticatedUser {
  userId: string;
  organizationId: string;
  role: 'admin' | 'user';
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

export class InvoiceSecurityController {
  private pool: Pool;

  constructor(pool: Pool) {
    this.pool = pool;
  }

  public getInvoiceById = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const user = req.user;
      if (!user || !user.organizationId) {
        res.status(401).json({ error: 'Unauthorized: Missing or invalid authentication token' });
        return;
      }

      const { invoiceId } = req.params;

      // 1. Input Validation Barrier: UUID compliance
      if (!invoiceId || !isValidUUID(invoiceId)) {
        res.status(404).json({ error: 'Resource not found' });
        return;
      }

      // 2. Tenant Scoping Barrier: Parameterized query isolating by organizationId
      const sqlQuery = `
        SELECT id, organization_id, amount_cents, currency, status, created_at
        FROM invoices
        WHERE id = $1 AND organization_id = $2
        LIMIT 1;
      `;

      const result = await this.pool.query(sqlQuery, [invoiceId, user.organizationId]);

      if (result.rows.length === 0) {
        // Log telemetry for anomaly / IDOR detection
        console.warn(JSON.stringify({
          event: 'SECURITY_AUDIT_RESOURCE_NOT_FOUND',
          timestamp: new Date().toISOString(),
          requestedId: invoiceId,
          callerOrg: user.organizationId,
          callerUser: user.userId,
          ip: req.ip,
        }));

        // Return generic 404 to prevent resource existence enumeration
        res.status(404).json({ error: 'Resource not found' });
        return;
      }

      res.status(200).json({ data: result.rows[0] });
    } catch (err) {
      next(err);
    }
  };
}
```

---

### Python Implementation

```python
import uuid
import logging
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy import text

logger = logging.getLogger("security.audit")

class UserTokenContext(BaseModel):
    user_id: str
    organization_id: str
    role: str

class InvoiceSchema(BaseModel):
    id: str
    organization_id: str
    amount_cents: int
    currency: str

def get_current_user_context() -> UserTokenContext:
    # Simulated extraction from validated JWT / Session
    return UserTokenContext(
        user_id="usr_88192a",
        organization_id="org_7721bc",
        role="standard_user"
    )

router = APIRouter(prefix="/api/v1/invoices", tags=["Invoices"])

@router.get("/{invoice_id}", response_model=InvoiceSchema)
def get_invoice(
    invoice_id: str,
    db: Session,
    user: UserTokenContext = Depends(get_current_user_context)
):
    # 1. Input Boundary Validation: Syntax and UUID conformance
    try:
        parsed_uuid = str(uuid.UUID(invoice_id))
    except (ValueError, AttributeError):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invoice not found"
        )

    # 2. Scoped Database Query: Parameterized SQL bound to organization_id
    query = text("""
        SELECT id, organization_id, amount_cents, currency
        FROM invoices
        WHERE id = :inv_id AND organization_id = :org_id
        LIMIT 1;
    """)

    result = db.execute(query, {"inv_id": parsed_uuid, "org_id": user.organization_id}).mappings().first()

    if not result:
        logger.warning(
            "Access violation or missing document",
            extra={
                "event": "IDOR_PROBE_OR_404",
                "invoice_id": parsed_uuid,
                "caller_org": user.organization_id,
                "caller_user": user.user_id,
            }
        )
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invoice not found"
        )

    return InvoiceSchema(**result)
```

---

### C# / .NET Implementation

```csharp
using System;
using System.Security.Claims;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;
using Npgsql;

namespace SecurityTrack.Controllers
{
    public record InvoiceResponse(
        Guid Id, 
        Guid OrganizationId, 
        long AmountCents, 
        string Currency
    );

    [Authorize]
    [ApiController]
    [Route("api/v1/invoices")]
    public class InvoicesController : ControllerBase
    {
        private readonly NpgsqlDataSource _dataSource;
        private readonly ILogger<InvoicesController> _logger;

        public InvoicesController(NpgsqlDataSource dataSource, ILogger<InvoicesController> logger)
        {
            _dataSource = dataSource;
            _logger = logger;
        }

        [HttpGet("{invoiceId:guid}")]
        public async Task<IActionResult> GetInvoiceById(Guid invoiceId, CancellationToken ct)
        {
            // 1. Extract and verify authenticated claims
            var orgIdClaim = User.FindFirstValue("organization_id");
            var userIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);

            if (!Guid.TryParse(orgIdClaim, out var organizationId))
            {
                return Unauthorized(new { error = "Missing valid organization tenant context" });
            }

            // 2. Parameterized Query strictly scoped to OrganizationId
            const string sql = @"
                SELECT id, organization_id, amount_cents, currency
                FROM invoices
                WHERE id = @invoiceId AND organization_id = @orgId
                LIMIT 1;";

            await using var cmd = _dataSource.CreateCommand(sql);
            cmd.Parameters.AddWithValue("invoiceId", invoiceId);
            cmd.Parameters.AddWithValue("orgId", organizationId);

            await using var reader = await cmd.ExecuteReaderAsync(ct);
            if (!await reader.ReadAsync(ct))
            {
                _logger.LogWarning(
                    "Security audit: Object lookup failed or cross-tenant access attempted. Resource: {InvoiceId}, Org: {OrgId}, User: {UserId}",
                    invoiceId, organizationId, userIdClaim);

                // Return 404 to avoid confirming existence to unauthorized callers
                return NotFound(new { error = "Invoice not found" });
            }

            var record = new InvoiceResponse(
                reader.GetGuid(0),
                reader.GetGuid(1),
                reader.GetInt64(2),
                reader.GetString(3)
            );

            return Ok(record);
        }
    }
}
```

---

## 5. Practical Hands-On Verification CLI Workflows

To prove the core premise—that frontend validation is not a security control—execute these direct command workflows against an API target.

### Step 1: Simulate Frontend vs. Direct CLI Boundary Probe

When a frontend form has a client-side limit (`max="100"`), test if the backend blindly trusts the input:

```bash
# Direct HTTP bypass attempt using curl: Send malicious/out-of-bounds quantity
curl -s -X POST "http://localhost:8080/api/v1/orders" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..." \
  -H "Content-Type: application/json" \
  -d '{
    "item_sku": "SKU-9901",
    "quantity": -50,
    "discount_code": "ADMIN_OVERRIDE"
  }' | jq .
```

**Expected Wire Output (Vulnerable App):**
```json
{
  "order_id": "ord_882910",
  "total_price": -499.50,
  "status": "confirmed"
}
```

**Expected Wire Output (Hardened Server-Side Validation):**
```json
{
  "error": "ValidationFailed",
  "detail": [
    {
      "field": "quantity",
      "message": "Quantity must be a positive integer between 1 and 100"
    }
  ]
}
```

---

### Step 2: Test for Insecure Direct Object References (IDOR)

Attempt horizontal privilege escalation by requesting consecutive resource identifiers:

```bash
# Caller authenticates as User A (Tenant 100) and attempts to fetch Tenant 200's record
curl -s -w "\nHTTP Status: %{http_code}\n" -X GET "http://localhost:8080/api/v1/invoices/00000000-0000-0000-0000-000000000200" \
  -H "Authorization: Bearer <TOKEN_USER_A>" | jq .
```

**Expected Output (Hardened):**
```json
{
  "error": "Invoice not found"
}
HTTP Status: 404
```
*(Notice: The server returns 404 instead of 403 Forbidden, revealing nothing about whether the ID belongs to another tenant).*

---

## 6. Operational Validation Checkpoints (Scenario Quizzes)

### Checkpoint 1: Authentication vs. Authorization Failure
<details>
<summary><strong>Scenario Assessment:</strong> A penetration test reveals that any logged-in user can submit <code>PATCH /api/users/{id}</code> with another user's ID and change their email address. The backend developer defends the code: "Our JWT middleware runs on every route and returns 401 if the signature is invalid." Which OWASP category applies, and why is the developer's argument invalid?</summary>

```
Options:
A) A02 Cryptographic Failure; the JWT secret key is compromised.
B) A07 Identification and Authentication Failure; the JWT token should expire after 60 seconds.
C) A01 Broken Access Control; authentication verifies identity, but authorization verifies permissions over the requested resource.
D) A05 Security Misconfiguration; the CORS header allowed PATCH methods.
```

**Answer:**
**C is correct.** Authentication (Track 03) answers *who the user is* (identity verification). Authorization answers *what that identified user is permitted to do*. A valid JWT confirms identity, but fails to prevent an authorized User A from updating User B's record unless the handler explicitly validates that the resource ID matches the caller's verified subject ID (`claims.user_id == target_id` or role is `admin`). This is a classic Broken Access Control (A01) vulnerability.

</details>

---

### Checkpoint 2: The Fallacy of Client-Side Security Controls
<details>
<summary><strong>Scenario Assessment:</strong> A frontend team disables the "Delete Project" button in the React UI for users who lack the "Project Owner" role. In the backend, the endpoint <code>DELETE /api/projects/:id</code> deletes the row if the user is authenticated. How easily can an attacker bypass this?</summary>

```
Options:
A) An attacker cannot bypass this because modern browsers sanitize the DOM tree.
B) An attacker can bypass this instantly by firing a direct HTTP DELETE request using cURL or Postman with their valid session cookie/token.
C) The attack only works if Cross-Origin Resource Sharing (CORS) is set to `*`.
D) An attacker must perform a Man-in-the-Middle (MITM) attack to alter the JavaScript bundle in transit.
```

**Answer:**
**B is correct.** The browser DOM and client-side JavaScript are untrusted execution environments controlled entirely by the end user. Any restriction enforced only in the UI (disabled buttons, hidden form fields, client-side input length limits) is trivially bypassed by issuing the HTTP request directly to the server. All security controls and authorization checks must be enforced authoritatively on the backend.

</details>

---

### Checkpoint 3: Insecure Design vs. Implementation Bugs
<details>
<summary><strong>Scenario Assessment:</strong> A fintech application allows users to reset their forgotten password by entering their email address. The backend immediately generates a new temporary password and sends it to the user's phone via SMS. There is no rate limiter, no CAPTCHA, and no secondary confirmation required. An automated bot abuses this to flood thousands of users with SMS messages, generating an &#36;85,000 carrier bill. Which category does this represent?</summary>

```
Options:
A) A03 Injection; the phone number was not parameterized.
B) A04 Insecure Design; the application lacks defensive controls by design rather than due to a syntax or logical coding bug.
C) A08 Software and Data Integrity Failures; the SMS gateway serialized payload unsafely.
D) A06 Vulnerable Components; the SMS SDK has an unpatched CVE.
```

**Answer:**
**B is correct.** This is an **A04: Insecure Design** flaw. The code operates exactly as programmed without memory leaks or syntax bugs; however, the business architecture failed to include abuse deterrence, rate limiting, and cost controls during the initial design and threat modeling phases. Such flaws cannot be resolved with a simple bugfix—they require architectural redesign of the password recovery workflow.

</details>

---

> [!cheatsheet] OWASP Top 10 & Trust Boundaries — Master Cheat Sheet
> ### 1. Core Security Reflexes
> - **A01 Broken Access Control:** Scope every query/mutation to `owner_id` / `tenant_id` from the verified token, never from request body/params.
> - **A02 Cryptographic Failures:** Use Argon2id for passwords, AES-256-GCM / ChaCha20 for data at rest, and TLS 1.3 in transit.
> - **A03 Injection & A08 Integrity:** Separate code from data (prepared statements, `shell=False`, JSON/Protobuf instead of `pickle`).
> - **A10 SSRF:** Validate schemes (`https` only), resolve DNS once, block RFC 1918 / link-local (`169.254.169.254`), and disable redirects.
>
> ### 2. Production Hardening Checklist
> - [ ] Enforce resource-level authorization on every endpoint (deny by default)
> - [ ] Validate and type-cast all incoming payloads at the API boundary (Pydantic / Zod)
> - [ ] Strip stack traces, debug endpoints, and default credentials in production
> - [ ] Emit structured, immutable audit logs for auth failures and privileged mutations
> - [ ] Run automated SBOM and dependency CVE scans in CI/CD

---

## Interview questions

> [!interview]
> **How do you explain the difference between Broken Access Control (A01) and Identification & Authentication Failures (A07) using a real endpoint example?**  
> Authentication (A07) verifies identity—for example, checking a session cookie or JWT signature and returning `401 Unauthorized` if missing or invalid. Broken Access Control (A01) happens *after* authentication succeeds: User A presents a valid JWT, requests `GET /api/invoices/9924` owned by User B, and the server returns `200 OK` because it never checked `invoice.owner_id == claims.sub`.

> [!interview]
> **What distinguishes an `A04: Insecure Design` vulnerability from an `A03: Injection` bug?**  
> Injection (A03) is an implementation-level flaw where untrusted input is concatenated into a parser (like SQL or OS shell) and can be fixed with parameterized queries. Insecure Design (A04) is a missing architectural control—such as a password-reset SMS endpoint with no rate limit, CAPTCHA, or cost cap—where the code runs as written but the workflow itself enables abuse.

> [!interview]
> **Why is client-side validation or disabling UI buttons insufficient for backend security?**  
> The browser is an untrusted environment controlled by the user. Anyone can inspect network calls, replay modified payloads with `curl`, or bypass the UI entirely. Client-side checks improve UX, but all authentication, authorization, schema validation, and business invariants must be enforced authoritatively on the server.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question OWASP Top 10 Overview Quiz](/practice/quiz/backend-sec-owasp-top-10-overview/).

<details>
<summary><strong>1. What single root cause underlies almost every vulnerability in the OWASP Top 10?</strong></summary>

Untrusted input crossing a trust boundary and being interpreted as executable instructions (or privileged authority) rather than passive data.
</details>

<details>
<summary><strong>2. An endpoint checks a valid JWT on every request, yet User A can delete User B's project via <code>DELETE /api/projects/42</code>. Which OWASP category is this?</strong></summary>

**A01: Broken Access Control** (specifically Insecure Direct Object Reference / IDOR). Authentication succeeded, but resource-level authorization was missing.
</details>

<details>
<summary><strong>3. Why should a hardened backend return <code>404 Not Found</code> (or uniform <code>403</code>) when scoping a query like <code>WHERE id = $1 AND owner_id = $2</code>?</strong></summary>

Scoping the query prevents unauthorized access and avoids leaking whether a specific resource ID exists for another tenant (preventing resource enumeration).
</details>

<details>
<summary><strong>4. Which OWASP category covers Python <code>pickle</code> deserialization of untrusted payloads or unsigned CI/CD artifacts?</strong></summary>

**A08: Software and Data Integrity Failures**—deserializing untrusted binary objects allows arbitrary type instantiation and Remote Code Execution.
</details>

<details>
<summary><strong>5. Why does OWASP A09 (Security Logging & Monitoring Failures) matter if your WAF already blocks some attacks?</strong></summary>

Without centralized, immutable audit logs and alerting on repeated auth/AuthZ failures, breaches go undetected for months and post-incident forensics become impossible.
</details>

<details>
<summary><strong>6. Name two controls required to prevent A10 (Server-Side Request Forgery) when a backend fetches user-supplied webhook URLs.</strong></summary>

Enforcing a strict URL/host allowlist (or pre-dial DNS resolution that blocks private/loopback/link-local CIDRs like `169.254.169.254`), pinning the resolved IP socket, and disabling HTTP redirects.
</details>

---

## 7. Further Reading & Sources

- [OWASP Top 10 (2021 Official Specification)](https://owasp.org/www-project-top-ten/)
- [OWASP Application Security Verification Standard (ASVS 4.0)](https://owasp.org/www-project-application-security-verification-standard/)
- [OWASP Cheat Sheet Series: Authorization & Input Validation](https://cheatsheetseries.owasp.org/)
- [Microsoft Threat Modeling: The STRIDE Methodology](https://learn.microsoft.com/en-us/azure/security/develop/threat-modeling-tool-threats)
- [CWE-284: Improper Access Control (MITRE Common Weakness Enumeration)](https://cwe.mitre.org/data/definitions/284.html)

---

## Next Steps

Now that you have installed the trust boundary mental model, proceed to deep dive into the primary interpreter attack vector:

- Next Module: **[01-injection-attacks](../01-injection-attacks/README.md)** (SQL, Command, and NoSQL injection, and how parameterization creates absolute mathematical separation between code and data).
- Track Index: [README.md](../README.md)
