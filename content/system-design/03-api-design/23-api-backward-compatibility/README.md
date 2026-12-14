# Lesson 23: API Backward Compatibility — Breaking Changes & Expand-Contract

<!-- hero: hld -->
**Track 03: API Design · Lesson 23 of 23** · Prerequisites: [Lesson 06: API Versioning Without Breaking Clients](../06-api-versioning-without-breaking-clients/README.md), [Lesson 22: API Contracts & OpenAPI](../22-api-contracts-openapi/README.md), and [API Design Overview](../README.md)

> [!sixty]
> 1. **The oldest supported client decides what you may change.** Mobile apps and partner integrations stay on old versions for months or years—never assume clients update when you deploy.
> 2. **Make additive changes by default.** Adding optional response fields, new endpoints, or optional parameters with defaults is safe; renaming, changing types, or tightening validation breaks existing callers.
> 3. **Never repurpose an existing field, enum, or unit.** Removing a field breaks loudly with a crash, but reusing `status` or changing seconds to milliseconds breaks silently and corrupts business logic.
> 4. **Build tolerant readers on every client.** Following Postel's law, clients must ignore unknown JSON keys, avoid field-order assumptions, and map unknown enum values to a safe fallback (`"other"`).
> 5. **Remove old fields only via expand → migrate → measure → contract.** Dual-write both fields, deprecate the old one in OpenAPI, measure reads by `X-App-Version`, and contract only when usage approaches zero.

> [!TIP]
> **Free PDF Notes:** [Download SD-C-023.pdf](/notes/system-design/SD-C-023.pdf) · [Phase 2, API Design (PDF)](/notes/system-design/Phase2_APIs_Notes.pdf)

> [!NOTE]
> **The Golden Rule of Backward Compatibility:** The **oldest supported client** decides what you may still change. Prefer additive evolution; teach clients to be **tolerant readers** (Postel's law); never silently reuse a field's meaning; remove only via **expand → migrate → measure → contract**.

## Roadmap

In production, one backend release simultaneously serves five or more client versions in the wild—and some users never update.

After this lecture you will be able to:
- Classify API changes into breaking vs. safe additive evolutions across requests, responses, types, and enums.
- Apply Postel's law by building tolerant readers that ignore unknown keys and handle unknown enum values gracefully.
- Execute a zero-downtime expand-contract migration (dual-write, deprecate, measure by `X-App-Version`, contract).
- Avoid silent data corruption by never repurposing fields or changing units in place.
- Manage mobile fleet rollouts using minimum supported versions, force-update gates, and per-version feature flags.

> [!key]
> Keep every live response working for your oldest supported client: evolve additively, enforce tolerant readers, never repurpose fields, and retire old shapes only through measured expand-contract.

---

## Words You'll Meet Today

| Word | In Plain Words | Role in a Live Backend System |
| :--- | :--- | :--- |
| **Backward compatible** | New server still works for old clients. | Non-negotiable for mobile fleets. |
| **Breaking change** | Change that can break an existing client. | Rename, type change, new required input, … |
| **Additive change** | Adds without removing or altering meaning. | Optional response fields, new endpoints. |
| **Tolerant reader** | Ignores unknown fields; soft-handles enums. | Makes additive server changes safe. |
| **Expand-contract** | Add new, migrate, measure, then remove old. | Safe field replacement pattern. |
| **Deprecation** | Marking a field as going away. | `deprecated: true` in OpenAPI. |
| **Minimum supported version** | Oldest app version still served. | Below it → force-update screen. |
| **Postel's law** | Conservative in what you send; liberal in what you accept. | Server + client discipline. |

---

## Visual Mental Models & Architecture

### Why It Matters

Your mobile app has five versions in the wild; some users never update. The server ships whenever it likes—the **oldest client** decides what may still change.

```text
v5.2 46% · this week
v5.0 24%
v4.7 14%
v4.1 10%
v3.0  6% · 2 years old
        ↓
   Orders API — one response, five readers
```

### Everyday Picture: Road Signs for Old Drivers

You can add a new sign (optional field). You must not remove “STOP” or redefine it to mean “speed up” (repurpose). When replacing a sign, put up the new one beside the old (expand), wait until nobody navigates by the old one (measure), then take the old one down (contract).

> [!model]
> Think of **expand-contract** like building a new bridge beside an old one: keep both open while traffic migrates, count cars still crossing the old bridge by `X-App-Version`, and demolish the old bridge only after traffic hits zero.

> [!pitfall]
> **Repurposing an existing field or changing its units in place.** Removing `total` fails loudly in crash logs, whereas redefining `status` from payment to shipping or changing `duration` from seconds to milliseconds passes every schema check and silently corrupts business decisions.

### Breaking vs Safe

| Breaking | Example |
| :--- | :--- |
| Remove/rename field | `total` → `total_amount` |
| Change type | `"id": 17` → `"id": "17"` |
| Change meaning/units | duration seconds → milliseconds |
| Make optional input required | old clients omit → `400` |
| Tighten validation | name max 100 → 50 |
| Add enum value (strict clients) | `status: "on_hold"` crashes switch |

**Safe:** optional response fields, new endpoints, new optional parameters (with defaults), loosening validation (with downstream capacity checks).

**Observability gap:** Error rates may stay low when you **repurpose** a field—clients don’t crash; they make wrong decisions. Log field usage by `X-App-Version`, track deprecated-field read/write rates, and contract-test every supported version.

---

## Systematic Reference & Comparison Grid

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **Additive evolution** | Only add; never remove/repurpose. | Add `delivery_eta` optional |
| **Versioned break** | Intentional incompatible cut. | `/v2` or major app release |
| **Expand-contract** | Parallel run old+new fields. | Send `total` and `total_amount` |
| **Force update** | Block below min version. | Gate screen for &lt; v4.0 |

| Client behavior | On unknown field | On unknown enum |
| :--- | :--- | :--- |
| Tolerant reader | Ignore | Map to “other” |
| Strict parser | Crash / fail decode | Crash on exhaustive switch |

---

## Mathematical Model: Fleet Exposure

If fraction $f_v$ of traffic still reads a deprecated field, removing it breaks approximately that fraction:

$$\text{Break impact} \approx f_v \times \text{sessions}$$

| App version | Share | Still reads `total`? |
| :--- | :--- | :--- |
| v5.2 | 46% | no |
| v5.0 | 24% | no |
| v4.7 | 14% | yes |
| v4.1 | 10% | yes |
| v3.0 | 6% | yes |

Here $f_v = 0.14+0.10+0.06 = 30\%$—**do not contract yet**. After force-update moves min to v5.0, $f_v \to 0$.

### Expand-Contract Timeline

```text
1 Expand: add total_amount, send both
2 Migrate: clients switch; deprecate total
3 Measure: log reads by app version
4 Contract: remove total when usage ≈ 0
```

---

## Metrics, Percentiles & Distributions

| Metric | Use |
| :--- | :--- |
| Requests by `X-App-Version` | Know the fleet |
| Deprecated field presence in requests | Who still sends old shape |
| Client crash rate by version after deploy | Detect strict parsers |
| Wrong-business-metric spikes | Silent repurpose damage |

Averages across versions hide a 6% cohort on v3.0—always slice by version.

---

## Compounding Effects

Shipping $K$ independent breaking changes without expand-contract compounds survivor probability for an old client:

$$P(\text{old client still works}) = \prod_i (1 - b_i)$$

One rename ($b=1$ for that client) → works with probability 0. Prefer $b_i=0$ via additive changes.

---

## Numbers Every Backend Engineer Must Know

| Item | Practice |
| :--- | :--- |
| Header | `X-App-Version: 4.1.0` on every request |
| Deprecation window | Weeks–months (data-driven, not a guessed date) |
| Enum default branch | Mandatory in clients |
| JSON unknown keys | `ignoreUnknownKeys = true` (or equivalent) |
| Units in names | `duration_ms` vs ambiguous `duration` |

---

## Protocol & Network Deep Dive

```mermaid
flowchart TD
    E1["Expand<br/>send total + total_amount"] --> E2["Migrate<br/>clients + deprecate"]
    E2 --> E3["Measure<br/>usage by version"]
    E3 --> E4["Contract<br/>remove total"]
```

Tolerant reader sketch:

```kotlin
val json = Json { ignoreUnknownKeys = true }
when (order.status) {
  "paid" -> showPaid()
  "shipped" -> showShipped()
  else -> showGeneric() // on_hold and anything added later
}
```

Never repurpose: if `status` meant payment status, don’t reuse it for shipping—add `shipping_status`. For units, add `duration_ms` and keep `duration` in seconds until contract.

---

## Hierarchical Budgets & Compatibility Windows

| Layer | Compatibility duty |
| :--- | :--- |
| Wire JSON | Additive fields; dual-write during expand |
| OpenAPI | Mark `deprecated: true`; oasdiff gates |
| Mobile | Min supported version + force update |
| Flags | New behavior only for versions ≥ threshold |
| Tests | Contract tests per supported version |

---

## Top Engineering Mitigation Techniques

1. Only additive changes by default.  
2. Tolerant readers on all clients.  
3. Never repurpose fields/enums/units.  
4. Expand-contract with measurement.  
5. Version headers + min supported version + flags.  
6. Contract tests for every supported client generation.

---

## Production War Story (SEV-1 Post-Mortem)

**Severity & Impact:** Not a crash SEV—worse. Support tickets: “order says paid but warehouse didn’t ship.” 3 days silent corruption on v4.x after `status` was reused for shipping states.

```mermaid
sequenceDiagram
    participant App as Old app v4.1
    participant API as Orders API
    API-->>App: {"status":"paid"} 
    Note over API: now means shipping=ready_to_ship mislabeled
    App->>App: show Paid badge (wrong)
```

**RCA:** Repurposing breaks **silently**; removal would have broken loudly.

**Fix:** Introduced `shipping_status`; restored payment `status`; feature-flagged new enum `on_hold` by `X-App-Version`; expand-contract plan with usage dashboards; mandatory `else` branches in client lint rules.

---

## Multi-Language Production Patterns

````carousel
```go
package compat

type OrderV1 struct {
	ID           string  `json:"id"`
	Total        float64 `json:"total"`                  // deprecated
	TotalAmount  float64 `json:"total_amount"`           // new
	Status       string  `json:"status"`
	ShippingStatus string `json:"shipping_status,omitempty"`
}

func DualWriteTotals(amount float64) OrderV1 {
	return OrderV1{Total: amount, TotalAmount: amount}
}
```
<!-- slide -->
```typescript
export type Order = {
  id: string;
  /** @deprecated use total_amount */
  total: number;
  total_amount: number;
  status: string;
  shipping_status?: string;
};

export function displayTotal(o: Order): number {
  return o.total_amount ?? o.total;
}

export function mapStatus(status: string): "paid" | "shipped" | "other" {
  if (status === "paid" || status === "shipped") return status;
  return "other"; // tolerant enum
}
```
<!-- slide -->
```python
from pydantic import BaseModel, Field


class OrderResponse(BaseModel):
    id: str
    total: float = Field(..., description="Deprecated: use total_amount")
    total_amount: float
    status: str
    shipping_status: str | None = None

    @classmethod
    def from_amount(cls, id: str, amount: float, status: str, shipping: str | None = None):
        return cls(id=id, total=amount, total_amount=amount, status=status, shipping_status=shipping)
```
<!-- slide -->
```csharp
public sealed record OrderResponse(
    string Id,
    [property: Obsolete("Use TotalAmount")] decimal Total,
    decimal TotalAmount,
    string Status,
    string? ShippingStatus = null)
{
    public static OrderResponse FromAmount(string id, decimal amount, string status, string? shipping = null)
        => new(id, amount, amount, status, shipping);
}

public static string MapStatus(string status) => status switch
{
    "paid" or "shipped" => status,
    _ => "other"
};
```
````

---

## Practical Hands-On Verification CLI Workflows

### 1. Fleet break impact

```bash
python -c "shares={'5.2':0.46,'5.0':0.24,'4.7':0.14,'4.1':0.10,'3.0':0.06}; still={'4.7','4.1','3.0'}; print(sum(shares[v] for v in still))"
```

### 2. Dual-write equality check

```bash
python -c "total=49.9; total_amount=49.9; assert total==total_amount; print('expand ok')"
```

### 3. Unknown enum fallback

```bash
python -c "s='on_hold'; print(s if s in {'paid','shipped'} else 'other')"
```

---

## Common Mistakes & Troubleshooting

- Renaming a field because the old name was “ugly.”  
- Reusing a field or enum for a new meaning.  
- Strict JSON parsing in clients.  
- Removing a deprecated field on a calendar date without usage≈0.  
- Changing units silently without a new field name.  
- Loosening validation without checking DB/column/downstream limits.

---

## Key Terms Glossary

| Term | Interview-ready definition |
| :--- | :--- |
| **Backward compatible** | New server still works for old clients. |
| **Tolerant reader** | Ignores unknown fields; soft-handles unknown enums. |
| **Expand-contract** | Add new, migrate, measure, remove old. |
| **Minimum supported version** | Oldest app version still served. |

---

## Interview questions

> [!interview]
> **Why is repurposing an existing field or enum worse than removing it?**  
> Removing a field breaks loudly—deserialization errors or missing-field alerts spike immediately. Repurposing a field (e.g., reusing `status: "paid"` for shipping state, or changing `duration` from seconds to milliseconds) breaks silently: old clients keep returning `200` and make wrong business or UI decisions for days.

> [!interview]
> **Walk through how you safely rename `total` to `total_amount` or change `duration` from seconds to milliseconds.**  
> Use **expand → migrate → measure → contract**: (1) add the new field (`total_amount` or `duration_ms`) and dual-write both, (2) mark the old field `deprecated: true` and migrate clients, (3) measure remaining old-field usage by `X-App-Version`, and (4) remove the old field only when usage drops near zero (or via a force-update/major version).

> [!interview]
> **What makes a client a "tolerant reader," and why does backend safety depend on it?**  
> A tolerant reader ignores unknown JSON keys (`ignoreUnknownKeys = true`), never relies on key order, and maps unknown enum values to a safe fallback like `"other"`. Without tolerant readers, even strictly additive server changes—like adding a new optional field or enum state—can crash old mobile apps.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question API Backward Compatibility Quiz](/practice/quizzes/api-design-backward-compatibility/).

<details>
<summary><strong>1. Which client determines what breaking changes an API can safely make?</strong></summary>

The **oldest supported client** still active in production—not the newest release or what is on `main`.
</details>

<details>
<summary><strong>2. Name four API changes that break existing clients.</strong></summary>

Removing/renaming a field, changing a field's type (e.g., `17` → `"17"`), changing its meaning or units, making an optional input required, tightening validation, or adding an enum value to strict clients.
</details>

<details>
<summary><strong>3. Logs show 30% of traffic (v4.7, v4.1, v3.0) still reads `total`. Can you remove `total` on your scheduled deprecation date?</strong></summary>

No. Contracting on a calendar date while $f_v = 30\%$ breaks 30% of sessions. Wait until telemetry shows usage near zero (or raise the minimum supported version with a force-update gate first).
</details>

<details>
<summary><strong>4. You add `status = "on_hold"` and old Android apps crash. What went wrong and how do you mitigate it?</strong></summary>

Old clients had an exhaustive enum switch with no `else` fallback. Immediately suppress or map `"on_hold"` for older `X-App-Version` headers via a feature flag; long-term, enforce tolerant enum handling and contract tests per supported version.
</details>

<details>
<summary><strong>5. Is loosening input validation (e.g., increasing a name max length from 50 to 200) always safe?</strong></summary>

It is safe for existing clients' inputs, but you must verify downstream database columns, internal services, and older clients that display the field can handle 200 characters without truncating or overflowing.
</details>

<details>
<summary><strong>6. How do OpenAPI `deprecated: true` and `oasdiff` work together during expand-contract?</strong></summary>

During **expand**, both fields are present, which is additive and passes `oasdiff`, while `deprecated: true` warns consumers. **Contract** (removing the old field) is breaking and is only merged once telemetry and Pact confirm no supported consumer remains.
</details>

---

## Interview Practice Questions

<details>
<summary><strong>1. Which API changes are breaking? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Removing or renaming fields; changing types, meanings, or units; making inputs required; tightening validation; and adding enum values old clients can't handle. Adding optional fields and endpoints is safe if clients are tolerant readers.

</details>

<details>
<summary><strong>2. How do you remove a field safely? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Expand and contract: add the replacement and send both, deprecate the old field in the spec, measure who still uses it by app version, and remove it only when usage is near zero or in a new major version.

</details>

<details>
<summary><strong>3. What is a tolerant reader? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
A client that ignores unknown fields, doesn't depend on field order, and maps unknown enum values to a fallback like “other.” That is what makes additive server changes safe.

</details>

<details>
<summary><strong>4. What is Postel's law in API design? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Be conservative in what you send and liberal in what you accept—servers evolve additively; clients tolerate extras.

</details>

<details>
<summary><strong>5. You must change duration from seconds to milliseconds. How? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Don't change it in place. Add `duration_ms`, keep `duration` in seconds, send both, migrate clients, measure, and remove `duration` only when no client reads it. Same value, two names: `90` and `90000`.

</details>

<details>
<summary><strong>6. Logs show 3% of requests still come from app v3.0, which reads the old field. What do you do? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Keep sending the field. Decide whether v3.0 is below your minimum supported version; if so, show a force-update screen, wait until usage falls near 0%, then remove the field.

</details>

<details>
<summary><strong>7. You add status = "on_hold" and old Android apps crash. What went wrong and what is the fix now? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Old parser had no default branch for unknown enums. Short term: stop sending `on_hold` to old app versions (map by `X-App-Version` or flag). Long term: ship tolerant enum handling and contract-test old versions.

</details>

<details>
<summary><strong>8. How do feature flags help compatibility? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Server-side flags make new behavior opt-in per app version (e.g. only 5.2+ gets new checkout), reducing blast radius while old clients keep the old path.

</details>

<details>
<summary><strong>9. Why is repurposing a field worse than removing it? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Removing breaks loudly (crash/missing value in logs). Repurposing breaks silently: old clients read `status: paid` as payment status when it now means shipping and make wrong decisions nobody notices.

</details>

<details>
<summary><strong>10. Is loosening validation always safe? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
For old clients, yes—everything they sent before is still accepted. But check downstream: if you raise a name limit from 50 to 200, the DB column, other services, and old clients that display the value must handle 200 too.

</details>

<details>
<summary><strong>11. Can you rely on “clients should update” instead of expand-contract? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Not for mobile/partner fleets. You can raise minimum supported version deliberately, but until usage is gone you must keep compatibility. Hope is not a migration strategy.

</details>

<details>
<summary><strong>12. How do OpenAPI deprecation and oasdiff interact with expand-contract? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
During expand, both fields appear (additive—passes oasdiff). Mark old field `deprecated: true`. Contract (removal) is breaking—only merge when metrics/Pact say no consumer remains, or ship behind a major version cut.

</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] API Backward Compatibility — Master Cheat Sheet
> ### 1. Core Principle
> The **oldest supported client** decides what you may change: evolve additively by default, build tolerant readers (Postel's law), never repurpose fields or units, and remove old shapes only via **expand → migrate → measure → contract**.
>
> ### 2. Breaking vs. Safe Changes
> - **Breaking:** Remove/rename field, change type (`17` → `"17"`), change meaning or units, make optional input required, tighten validation, add enum value to strict parsers.
> - **Safe:** Add optional response fields, add new endpoints, add optional request params with defaults, loosen validation (after checking downstream DB/UI limits).
> - **Worst (silent break):** Repurposing fields/enums/units corrupts business logic without raising errors.
>
> ### 3. Expand-Contract & Fleet Governance
> - **4 steps:** `1. Expand` (dual-write old + new) → `2. Migrate` (`deprecated: true`, update clients) → `3. Measure` (track reads by `X-App-Version`) → `4. Contract` (remove only when $f_v \approx 0$).
> - **Tolerant reader:** Ignore unknown JSON keys, no field-order dependency, `else -> "other"` on enums.
> - **Mobile fleet:** Send `X-App-Version`, enforce minimum supported version + force-update screen, gate new behavior with feature flags, contract-test every supported generation.
>
> ### 4. Production Checklist
> - [ ] All new features shipped as additive optional fields or new endpoints
> - [ ] Clients configured with unknown-key tolerance and default enum fallbacks
> - [ ] `X-App-Version` logged on every request and sliced in deprecation dashboards
> - [ ] Expand-contract removals gated on telemetry ($f_v \approx 0$), never arbitrary dates
> - [ ] Contract tests run against every supported client generation

---

## Free PDF notes

[SD-C-023.pdf](/notes/system-design/SD-C-023.pdf) · [Phase 2, API Design (PDF)](/notes/system-design/Phase2_APIs_Notes.pdf)

---

## Sources

- [Postel's Law / Robustness Principle](https://en.wikipedia.org/wiki/Robustness_principle)
- [Microsoft REST API Guidelines — versioning & compatibility](https://github.com/microsoft/api-guidelines)
- [OpenAPI `deprecated` field](https://spec.openapis.org/oas/latest.html)

---

## Next

This completes the API Design track short-lecture set for lessons 17–23. Return to [the track overview](../README.md), or continue into databases with the next phase when published (SD-E series). For versioning tactics that pair with expand-contract, revisit [Lesson 06: API Versioning](../06-api-versioning-without-breaking-clients/README.md).
