# Lesson 06: API Versioning Without Breaking Clients — URL vs Header vs Date

<!-- hero: hld -->
**Track 03: API Design · Lesson 6 of 23** · Prerequisites: [Lesson 05: API Resource Modeling & URI Design](../05-api-resource-modeling-uri-design/README.md)

> [!sixty]
> 1. **Evolve additively first; version only on breaking changes.** Adding optional response fields or endpoints is safe when clients follow the **Tolerant Reader** pattern; removing, renaming, retyping (`12.50` → `1250`), or making optional fields required breaks clients.
> 2. **One shared core, thin adapters—never copy-paste v1 into v2.** Maintaining two full codebases doubles every security patch and causes semantic drift; run v1 as a thin translator in front of the v2 core, and cap live majors at $\le 2$.
> 3. **Choose URL, header, or date versioning for the right surface.** URL versioning (`/v2/payments`) is explicit and CDN-safe; header versioning (`API-Version: 2`) keeps URLs clean but poisons CDNs without `Vary: API-Version`; date pinning (`Stripe-Version`) suits platforms with continuous small breaks.
> 4. **Never silently change behavior inside an existing version.** Even bug fixes that alter contract semantics inside `/v1` break callers who coded around the old behavior.
> 5. **Retire old versions with telemetry and brownouts, not a surprise kill switch.** Announce deprecation, emit `Deprecation` and `Sunset` headers, track remaining callers by API key, run scheduled brownouts ($1\,\text{h} \rightarrow 4\,\text{h} \rightarrow 24\,\text{h}$), and finally return `410 Gone`.

> [!TIP]
> **Free PDF Notes:** [Download SD-C-006.pdf](/notes/system-design/SD-C-006.pdf)

## Roadmap

Evolving a live public API without breaking paying partners is an engineering and operational discipline—interviews test how you avoid unnecessary versions and safely retire old ones.

After this lecture you will be able to:
- Distinguish safe additive changes from breaking changes (remove, rename, retype, require).
- Implement backward compatibility via one shared core and thin translation adapters (at most two live majors).
- Compare URL, header/media-type, and Stripe-style date versioning, including CDN `Vary` cache-poisoning risks.
- Execute a safe deprecation lifecycle using `Deprecation`/`Sunset` headers, API-key telemetry, and progressive brownouts.

> [!key]
> Evolve APIs additively with tolerant readers so major versions are rare; when a break is unavoidable, serve both versions from one shared core via thin adapters and retire the old version with `Sunset` headers, usage tracking, and brownouts.

> [!NOTE]
> **The Golden Rule of Versioning:** Prefer **tolerant readers** and additive fields. Never copy-paste a second codebase for v2. Never “fix” behavior inside an existing version. Never flip the kill switch without usage data and brownouts.

---

## Words You'll Meet Today

| Word | Meaning | Role |
| :--- | :--- | :--- |
| **Breaking change** | Existing clients fail without code changes | Triggers a new version |
| **Additive change** | Optional field/endpoint/param | Usually safe |
| **Tolerant reader** | Ignores unknown fields | Enables additive evolution |
| **URL versioning** | `/v2/payments` | Visible, common for public APIs |
| **Header / media-type** | `API-Version` / `Accept: vnd…` | Clean URLs; cache `Vary` risk |
| **Date versioning** | Stripe-style pin | Many small breaks |
| **Adapter** | Thin old↔new translator | One core logic |
| **Brownout** | Planned old-version errors | Find forgotten cron jobs |

---

## Core Definition & Taxonomic Comparison

Payments example: `"amount": 12.50` → `"amount_cents": 1250, "currency":"USD"`.

| Term | Precise Meaning | Example |
| :--- | :--- | :--- |
| **Safe (additive)** | Old clients keep working | Add optional `currency` beside `amount` |
| **Breaking** | Remove/rename/retype/require | `12.50` → `1250` type change |
| **URL vs header vs date** | Where the contract pin lives | `/v2`, `API-Version:2`, `Stripe-Version:2024-06-20` |
| **Dual codebase** vs **adapter** | Two logics vs one core + translate | Adapter: dollars↔cents |

> [!model]
> Think of API versioning like **power plug adapters**: the building’s electrical core upgrades once to the new standard (`v2`), while older appliances (`v1` partners) plug in through a thin, stateless adapter at the wall—and before you ever remove the old outlet, you post a retirement date (`Sunset`) and run brief scheduled power-offs (brownouts) so forgotten cron jobs surface safely.

> [!pitfall]
> **Header versioning behind a CDN without `Vary: API-Version`.** Because CDNs key caches by URL by default, a `v1` response cached at `/payments` gets served to a `v2` client expecting `amount_cents`—causing silent dollar-vs-cent billing corruption.

---

## Component Anatomy & The Observability Gap

```mermaid
flowchart LR
    OP["Old partners"] -->|"/v1"| GW["Gateway"]
    NC["New clients"] -->|"/v2"| GW
    GW --> V1["v1 adapter"]
    V1 --> C["Core (v2 model)"]
    GW --> C
```

| Vantage | Captures | Hides |
| :--- | :--- | :--- |
| Gateway path/version label | Per-version RPS by API key | Whether client can migrate (org process) |
| Adapter metrics | Translation errors, p99 map time | Semantic drift if someone “fixed” v1 |
| CDN cache | URL hits | Header-version mix-ups without `Vary` |

---

## Mathematical Model: Adapter Cost & Retirement

### 1. Adapter load

If total $\lambda=10{,}000$ RPS and $f_{v1}=0.30$:

$$\lambda_{\text{adapter}} = f_{v1}\cdot\lambda = 3{,}000\ \text{RPS}$$

Field mapping is microseconds; **two full codebases** doubles every security patch.

### 2. Deprecation window

Typical public API: **12 months**. Brownouts: $1\,\text{h}$ → $4\,\text{h}$ → $24\,\text{h}$.

### 3. Cache poison with header versioning

Without `Vary: API-Version`, probability a CDN serves wrong version rises with mixed traffic share $f$:

$$\text{risk} \propto f_{v1}\cdot f_{v2} \cdot \text{(shared URL cache key)}$$

URL versioning avoids this class of bug.

### 4. Worked adapter

`POST /v1/payments {"amount":12.50}` → parse decimal → $\times 100$ → `{amount_cents:1250,currency:USD}` → core → respond `amount:12.50`.

---

## Metrics, Percentiles & Distributions

| Metric | Use |
| :--- | :--- |
| Requests by version × API key | Who to email |
| Adapter error rate | Mapping bugs |
| Brownout-discovered unique keys | Forgotten jobs |
| Time-to-migrate p50/p90 | Partner enablement health |

---

## Compounding Effects

Supporting $K$ major versions:

$$\text{test matrix} \propto K \cdot E \cdot C$$

($E$ endpoints, $C$ client SDKs). Cap at **two** live majors.

---

## Numbers Every Backend Engineer Must Know

| Practice | Value |
| :--- | :--- |
| Max live majors | 2 |
| Deprecation notice | 6–12 months |
| Brownouts | escalating windows |
| Sunset response | `410 Gone` |

---

## Protocol Deep Dive

```mermaid
sequenceDiagram
    participant P as v1 Partner
    participant A as Gateway + v1 Adapter
    participant Core as Payments Core

    P->>A: POST /v1/payments {"amount":12.50}
    A->>Core: {amount_cents:1250, currency:USD}
    Core-->>A: charged
    A-->>P: {"amount":12.50}
```

Deprecation headers example:

```http
HTTP/1.1 200 OK
Deprecation: @1782864000
Sunset: Wed, 30 Jun 2027 23:59:59 GMT
Link: <https://docs.acme.com/migrate-v2>; rel="deprecation"
```

---

## Hierarchical Budgets

| Phase | Goal |
| :--- | :--- |
| Month 0 | Ship v2 + migration guide |
| Months 1–10 | Headers + track + email |
| Months 10–11 | Brownouts |
| Month 12 | `410 Gone` on v1 |

---

## Top Engineering Mitigation Techniques

1. Additive-first; tolerant readers.
2. Shared core + thin adapters.
3. At most two majors.
4. Never change behavior inside a version.
5. Version SDKs with the API.
6. Log version every request; brownout before kill.

---

## Production War Story: CDN Mixes Header Versions

- **Severity:** SEV-1
- **Impact:** Partners parsing cents as dollars → wrong charges displayed; 2 hours to purge

```mermaid
sequenceDiagram
    participant V2 as v2 Client
    participant CDN as CDN
    participant Origin as Origin

    Note over CDN: cache key = URL only
    Origin-->>CDN: v1 body cached for /payments
    V2->>CDN: API-Version: 2 same URL
    CDN-->>V2: stale v1 JSON (no Vary)
```

### Fix

`Vary: API-Version` or include version in cache key; prefer URL versioning for public cacheable GETs.

---

## Multi-Language Production Implementation

````carousel
```go
package payadapt

import "math"

type V2Payment struct {
	AmountCents int64
	Currency    string
}

func V1AmountToV2(dollars float64, currency string) V2Payment {
	// use decimal in prod — float shown for brevity
	cents := int64(math.Round(dollars * 100))
	return V2Payment{AmountCents: cents, Currency: currency}
}

func V2ToV1Amount(p V2Payment) float64 {
	return float64(p.AmountCents) / 100.0
}
```

<!-- slide -->

```typescript
export type V2Payment = { amountCents: number; currency: string };

export function v1AmountToV2(dollars: string, currency: string): V2Payment {
  // dollars as string to avoid binary float issues
  const [w, f = "0"] = dollars.split(".");
  const frac = (f + "00").slice(0, 2);
  const amountCents = Number(w) * 100 + Number(frac);
  return { amountCents, currency };
}

export function v2ToV1Amount(p: V2Payment): string {
  const neg = p.amountCents < 0;
  const n = Math.abs(p.amountCents);
  const s = `${Math.floor(n / 100)}.${String(n % 100).padStart(2, "0")}`;
  return neg ? `-${s}` : s;
}
```

<!-- slide -->

```python
from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP


@dataclass
class V2Payment:
    amount_cents: int
    currency: str


def v1_amount_to_v2(dollars: str, currency: str) -> V2Payment:
    cents = int((Decimal(dollars) * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    return V2Payment(cents, currency)


def v2_to_v1_amount(p: V2Payment) -> str:
    return f"{Decimal(p.amount_cents) / 100:.2f}"
```

<!-- slide -->

```csharp
public sealed record V2Payment(long AmountCents, string Currency);

public static class PaymentAdapter
{
    public static V2Payment V1AmountToV2(decimal dollars, string currency)
        => new((long)decimal.Round(dollars * 100m, 0, MidpointRounding.AwayFromZero), currency);

    public static decimal V2ToV1Amount(V2Payment p) => p.AmountCents / 100m;
}
```
````

---

## Hands-On CLI Verification

```bash
curl -i https://api.example.com/v1/payments/demo \
  -H "Authorization: Bearer $TOKEN"
# Expect Deprecation + Sunset headers during retirement
```

---

## Common Mistakes to Avoid

- Version bump for additive-only changes.
- Copy-pasted v2 codebase.
- Silent behavior fixes inside v1.
- Kill switch with no usage data / brownouts.
- Header versioning behind CDN without `Vary`.

---

## Key Terms Glossary

| Term | Definition |
| :--- | :--- |
| **Sunset header** | When the resource becomes unavailable |
| **Brownout** | Intentional short old-version outage |
| **Date versioning** | Account pinned to API-as-of date |

---

## Interview Practice Questions

<details>
<summary><strong>Q1. How do you version without breaking clients? [BASIC]</strong></summary>

Prefer additive changes. When breaking: v2 beside v1, shared core + adapter, long notice, Deprecation/Sunset, usage tracking, brownouts.

</details>

<details>
<summary><strong>Q2. Which changes are breaking? [BASIC]</strong></summary>

Remove/rename fields, change types/meanings, make params required. Additive optional fields/endpoints are usually safe if clients ignore unknowns.

</details>

<details>
<summary><strong>Q3. Pros/cons of URL versioning? [BASIC]</strong></summary>

Pros: visible, easy curl/gateway/cache. Cons: versions whole API, clients change URLs, purist URI concerns, encourages big bangs.

</details>

<details>
<summary><strong>Q4. What is a tolerant reader? [BASIC]</strong></summary>

A client that ignores unknown fields/enum values so servers can add fields safely.

</details>

<details>
<summary><strong>Q5. Need v2 of 1 endpoint out of 80. What do you do? [SCENARIO]</strong></summary>

Try additive first. Else header/date version that change; with URL versioning, `/v2` can still route 79 endpoints to the same handlers.

</details>

<details>
<summary><strong>Q6. v1 off in 2 months, 40 clients remain. Plan? [SCENARIO]</strong></summary>

Per-key usage, contact top callers, headers, brownouts 1h/4h/24h; extend only with written exceptions.

</details>

<details>
<summary><strong>Q7. Design dollars→cents migration. [SCENARIO]</strong></summary>

Core on cents+currency; v1 adapter maps both ways; dual-run 12 months; SDK bump; track v1 share to zero.

</details>

<details>
<summary><strong>Q8. How do brownouts help? [SCENARIO]</strong></summary>

They surface forgotten cron/jobs before final shutdown by returning errors in planned windows.

</details>

<details>
<summary><strong>Q9. Teammate fixes v1 rounding by 1 cent. Problem? [TRICKY]</strong></summary>

Yes—clients may reconcile against old behavior. Put fix in v2 or opt-in flag; document it.

</details>

<details>
<summary><strong>Q10. Header versioning + CDN — what goes wrong? [TRICKY]</strong></summary>

CDN keys by URL → v1 body served to v2 client. Send `Vary` or versioned cache keys; URL versioning avoids it.

</details>

<details>
<summary><strong>Q11. Why not support five majors forever? [TRICKY]</strong></summary>

Test/support matrix explodes; security fixes multiply; adapters drift. Cap at two and force migration.

</details>

<details>
<summary><strong>Q12. When is date versioning worth it? [TRICKY]</strong></summary>

Large platforms with continuous small breaks (Stripe). Accounts pin at signup and opt into newer dates—high product discipline required.

</details>

---

## Interview questions

> [!interview]
> **Which API changes are safe (additive) vs. breaking for existing clients?**  
> Safe changes are additive: adding a new optional response field (assuming tolerant readers), adding an optional query parameter with the old default, or adding a new endpoint. Breaking changes remove a field, rename it, change its type/units (`12.50` float $\rightarrow$ `1250` integer cents), or make an optional request field required.

> [!interview]
> **Why should you use thin adapters over one shared core instead of maintaining two separate v1 and v2 codebases?**  
> Two full codebases double every security patch, bug fix, and feature rollout, and inevitably drift apart in behavior. A thin `v1` adapter translating requests/responses into the `v2` core keeps business logic in one place and keeps adapter overhead to microseconds.

> [!interview]
> **How do you safely retire a deprecated `/v1` API without causing an unexpected partner outage?**  
> Never flip a hard kill switch. Announce the retirement window (typically 12 months), emit `Deprecation` and `Sunset` (RFC 8594) headers, log usage per API key to contact remaining callers, run progressive brownouts ($1\,\text{h} \rightarrow 4\,\text{h} \rightarrow 24\,\text{h}$ returning `410` or `503`) to surface forgotten cron jobs, and then permanently return `410 Gone`.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question API Versioning Quiz](/practice/quizzes/api-design-versioning-without-breaking-clients/).

<details>
<summary><strong>1. Changing `"amount": 12.50` to `"amount_cents": 1250` in `/v1` is an example of what kind of change?</strong></summary>

A **breaking change** (rename + type/unit change). It must either be introduced in `/v2` (with a `/v1` adapter translating dollars $\leftrightarrow$ cents) or rolled out additively by returning both fields during a migration window.
</details>

<details>
<summary><strong>2. What does the Tolerant Reader pattern require from API clients?</strong></summary>

Clients must ignore unknown fields in JSON responses rather than failing strict schema validation on extra keys, allowing servers to add optional fields safely without bumping the version.
</details>

<details>
<summary><strong>3. What goes wrong when you use `API-Version: 2` header versioning behind a CDN that keys only by URL?</strong></summary>

Cache poisoning: the CDN caches `/payments` from a `v1` response and serves that `v1` body to a `v2` client. Fix it with `Vary: API-Version` (or a versioned cache key), or use URL versioning (`/v2/payments`) for cacheable `GET`s.
</details>

<details>
<summary><strong>4. Why should you cap the number of live major API versions at two?</strong></summary>

Supporting 4–5 majors explodes the QA/test matrix, multiplies security patching, and increases adapter drift. Capping at $\le 2$ forces healthy migration.
</details>

<details>
<summary><strong>5. What is the purpose of scheduled brownouts ($1\,\text{h} \rightarrow 4\,\text{h} \rightarrow 24\,\text{h}$) before permanently shutting down `/v1`?</strong></summary>

Brownouts temporarily return errors on `/v1` so teams discover forgotten cron jobs, background scripts, and unmonitored integrations while rollback is still trivial—before the permanent `410 Gone` cutover.
</details>

<details>
<summary><strong>6. When is Stripe-style date versioning (`Stripe-Version: 2024-06-20`) worth the complexity?</strong></summary>

On large platforms with continuous, small breaking changes where each account pins its creation date and opts into newer dates—it requires high product and adapter discipline.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] API Versioning Without Breaking Clients — Master Cheat Sheet
> ### 1. Additive First, Version on Breaks
> - **Safe (Additive):** Optional response fields (with **tolerant readers**), optional query params with old default, new endpoints.
> - **Breaking:** Remove, rename, retype/re-unit (`12.50` $\rightarrow$ `1250`), or make optional fields required.
>
> ### 2. Architecture & Signaling
> - **Core Pattern:** One shared `v2` core + thin `v1` adapter ($\le 2$ live majors; never dual codebases).
> - **Version Signal:** **URL** (`/v2`) for explicit public/CDN APIs; **Header** (`API-Version` + `Vary: API-Version`) for clean URLs; **Date pin** (`Stripe-Version`) for continuous small breaks.
>
> ### 3. Safe Retirement Lifecycle
> - Announce (typically 12 months) $\rightarrow$ `Deprecation` + `Sunset` headers $\rightarrow$ track usage per API key $\rightarrow$ progressive **brownouts** ($1\,\text{h} \rightarrow 4\,\text{h} \rightarrow 24\,\text{h}$) $\rightarrow$ `410 Gone`.
>
> ### 4. Production Checklist
> - [ ] Clients follow Tolerant Reader (ignore unknown fields)
> - [ ] No behavior changes inside an existing live version
> - [ ] `Vary: API-Version` set if using header versioning behind a CDN
> - [ ] Per-version/per-key telemetry and brownout schedule before `410 Gone`

---

## Free PDF notes

[SD-C-006.pdf](/notes/system-design/SD-C-006.pdf)

---

## Sources

- [RFC 8594: The Sunset Header Field](https://www.rfc-editor.org/rfc/rfc8594)
- [Stripe API versioning](https://stripe.com/docs/api/versioning)

---

## Next

Next: [Lesson 07: API Pagination](../07-api-pagination/README.md).
