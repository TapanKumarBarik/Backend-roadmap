# Lesson 07: API Pagination — Offset vs Cursor & Why Deep Pages Are Slow

<!-- hero: hld -->
**Track 03: API Design · Lesson 7 of 23** · Prerequisites: [Lesson 06: API Versioning](../06-api-versioning-without-breaking-clients/README.md) and database index basics.

> [!sixty]
> 1. **Offset pagination scales linearly with depth.** `LIMIT 20 OFFSET 999980` forces the database to read and discard ~1 million index entries before returning 20 rows, turning a 0.1 ms query into a ~5 s cliff.
> 2. **Offsets shift under live writes.** When new items are inserted at the top of a feed, every older row shifts down, causing users scrolling to the next page to see duplicate posts (or skipped posts on deletes).
> 3. **Keyset (cursor) pagination seeks in $O(1)$ per page.** Filtering by `WHERE (created_at, id) < ($t, $id)` with a matching composite index jumps straight to the last seen item—page 50,000 costs the same `< 5 ms` as page 1.
> 4. **Always include a unique tie-breaker.** Timestamps collide; ordering by `(created_at DESC, id DESC)` guarantees a strict total order so rows at page boundaries are never skipped or duplicated.
> 5. **Use opaque HMAC-signed cursors and `has_more`.** Returning an opaque signed token prevents clients from coupling to internal columns or forging probes, while fetching `LIMIT M + 1` avoids expensive `COUNT(*)` scans on 50M-row tables.

> [!TIP]
> **Free PDF Notes:** [Download SD-C-007.pdf](/notes/system-design/SD-C-007.pdf) · [Phase 2, API Design (PDF)](/notes/system-design/Phase2_APIs_Notes.pdf)

> [!NOTE]
> **The Golden Rule of Pagination:** For large, changing lists use **opaque signed cursors** over a **unique sort key** `(created_at, id)` with a matching composite index. Cap `limit` (default 20, max 100). Prefer `has_more` over `COUNT(*)` on 50M rows.

## Roadmap

Every list endpoint eventually hits the page-depth cliff if it relies on `OFFSET` as tables grow into tens of millions of rows.

After this lecture you will be able to:
- Explain why `OFFSET N` degrades linearly with page depth and produces duplicate or skipped items under concurrent inserts.
- Design keyset (cursor) pagination queries with a unique tie-breaker and matching composite index.
- Encode and HMAC-sign opaque `next_cursor` tokens so clients cannot forge probes or depend on internal schema columns.
- Replace expensive `COUNT(*)` queries with the `LIMIT M + 1` (`has_more`) pattern and bounded page limits.
- Choose cleanly between offset pagination (small admin tables needing page jumps) and cursor pagination (feeds, public APIs, large exports).

> [!key]
> Offset pagination counts and discards skipped rows on every request, making deep pages slow and unstable under writes; cursor pagination seeks directly to the last `(sort_key, id)` through a composite index for flat, stable $O(1)$ page performance.

---

## Words You'll Meet Today

| Word | Meaning | Role |
| :--- | :--- | :--- |
| **Offset pagination** | `LIMIT M OFFSET N` | Simple page numbers; deep = slow |
| **Keyset / cursor** | Continue after last sort key | Stable feeds |
| **Opaque cursor** | Encoded token clients echo | Evolve internals safely |
| **Tie-breaker** | Unique column in `ORDER BY` | No skip/dup at ties |
| **Composite index** | `(created_at, id)` | Seek without sort |
| **`has_more`** | Fetch M+1, return M | Avoid full counts |

---

## Core Definition & Taxonomic Comparison

| Term | Precise Meaning | Example |
| :--- | :--- | :--- |
| **Offset** vs **cursor** | Skip N rows vs seek after key | `OFFSET 9980` vs `(t,id) < cursor` |
| **Stable** vs **unstable page** | Inserts don’t reshuffle boundary | Feed scroll vs admin page jump |
| **Opaque** vs **raw `after_id`** | Signed blob vs public columns | Clients can’t forge probes |
| **Exact total** vs **`has_more`** | `COUNT(*)` vs LIMIT+1 trick | 50M row tables |

---

## Component Anatomy & The Observability Gap

<!-- play: pagination-cursor -->

> [!model]
> Think of **offset pagination** as counting stairs from the ground floor every time you want to visit floor 500, while **cursor pagination** is taking the elevator directly to the last room number you visited.

> [!pitfall]
> **Sorting by a non-unique column like `created_at` alone.** Two posts created in the same millisecond share a timestamp; without a unique tie-breaker (`id`) in both the `ORDER BY` and the `WHERE` predicate, boundary rows are silently skipped or repeated.

```mermaid
flowchart TD
    R["GET /feed?limit=20&cursor=eyJ0Ijoi...sig"] --> Q["decode+verify -> WHERE (created_at,id)<(?,?) ORDER BY ... LIMIT 21"]
    Q --> Res["return 20 items + next_cursor (null if <21)"]
```

| Vantage | Captures | Hides |
| :--- | :--- | :--- |
| API latency by page depth | Offset cliffs | Whether index used |
| DB `EXPLAIN` | Seq scan / sort | Client duplicate reports |
| Client analytics “dup posts” | UX symptom | Inserts between offset pages |

---

## Mathematical Model: Deep Offset Cost

### 1. Rows touched

$$\text{rows examined} \approx \text{OFFSET} + \text{LIMIT}$$

Page $500$, size $20$: $\text{OFFSET}=9{,}980$. Page $50{,}000$: $\text{OFFSET}=999{,}980$.

### 2. Worked timing (PDF)

If each index entry touch $\approx 5\,\mu s$:

| Page | Offset | Touches | Time |
| :--- | :--- | :--- | :--- |
| 1 | 0 | 20 | $\sim 0.1\,\text{ms}$ |
| 500 | 9,980 | ~10,000 | $\sim 50\,\text{ms}$ |
| 50,000 | ~1e6 | ~1e6 | $\sim 5\,\text{s}$ |

Cursor: $\sim 20$ entries + B-tree descent (height 3–4) → **&lt; $5\,\text{ms}$** at any depth.

### 3. Instability probability

With insert rate $\lambda$ while user reads pages:

$$P(\text{dup or skip on next offset page}) \approx 1 - e^{-\lambda \Delta t}$$

Keyset boundaries don’t slide when new rows appear at the top.

### 4. `has_more` trick

`LIMIT 21`, return 20; `has_more = (len==21)`. Cost $+1$ row, not a full count.

---

## Metrics, Percentiles & Distributions

| Metric | Healthy |
| :--- | :--- |
| List $p_{99}$ vs cursor depth | Flat for keyset |
| Offset $p_{99}$ vs page | Linear climb = smell |
| Duplicate-item client events | Should ≈0 with cursors |

---

## Compounding Effects

Export jobs that walk offset pages on a hot table: each deeper page slower → job overrun → overlapping jobs → DB meltdown. Cursor exports stay $O(1)$ per page.

---

## Numbers Every Backend Engineer Must Know

| Item | Value |
| :--- | :--- |
| Default / max page size | 20 / 100 |
| Prefer cursor when | rows ≫ 10k or churning |
| Offset OK when | tiny admin tables + page jump |
| Tie-breaker | always include unique `id` |

---

## Protocol Deep Dive

```sql
SELECT * FROM posts
WHERE (created_at, id) < ($t, $id)
ORDER BY created_at DESC, id DESC
LIMIT 20;
-- INDEX (created_at DESC, id DESC)
-- OR: created_at < $t OR (created_at = $t AND id < $id)
```

```mermaid
sequenceDiagram
    participant App as App
    participant API as Feed API
    participant DB as Postgres

    App->>API: GET /feed?limit=20
    API->>DB: first page ORDER BY created_at DESC,id DESC LIMIT 21
    API-->>App: items + next_cursor
    App->>API: GET /feed?cursor=...
    API->>DB: keyset seek LIMIT 21
    API-->>App: items + next_cursor|null
```

---

## Hierarchical Budgets

| List type | $p_{99}$ target | Strategy |
| :--- | :--- | :--- |
| Feed / timeline | ≤ 25 ms | Cursor + index |
| Admin 2k rows | ≤ 50 ms | Offset OK |
| Full export | throughput | Cursor walk |

---

## Top Engineering Mitigation Techniques

1. Keyset + composite index matching `ORDER BY`.
2. Opaque HMAC-signed cursors.
3. Unique tie-breaker in sort.
4. Cap page size; reject huge `limit`.
5. `has_more` / approx counts, not `COUNT(*)` every page.
6. Cap max offset if you must keep offset for legacy UI.

---

## Production War Story: Offset Feed Duplicates + Slow Page 3000

- **Severity:** SEV-2 UX + SEV-1 DB during viral spike
- **Impact:** Users saw duplicate posts; page 3000 at $3\,\text{s}$; primary CPU $95\%$

```mermaid
sequenceDiagram
    participant U as User scroll
    participant API as Feed API
    participant DB as DB

    U->>API: GET ?offset=0 limit=20
    Note over DB: insert new post
    U->>API: GET ?offset=20
    API->>DB: OFFSET 20 (row 20 is old row 19)
    DB-->>U: duplicate post
    U->>API: GET ?offset=60000
    API->>DB: skip 60k index entries
    Note over DB: CPU spike
```

### Fix

Migrated to keyset cursors; capped offset at 10k with message to filter; composite index `(created_at, id)`.

---

## Multi-Language Production Implementation

````carousel
```go
package cursorpage

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"time"
)

type Cursor struct {
	T  time.Time `json:"t"`
	ID int64     `json:"id"`
}

func Encode(c Cursor, secret []byte) string {
	raw, _ := json.Marshal(c)
	mac := hmac.New(sha256.New, secret)
	mac.Write(raw)
	return base64.RawURLEncoding.EncodeToString(raw) + "." + base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}

func Decode(token string, secret []byte) (Cursor, error) {
	var zero Cursor
	parts := split2(token)
	if parts == nil {
		return zero, fmt.Errorf("bad cursor")
	}
	raw, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return zero, err
	}
	mac := hmac.New(sha256.New, secret)
	mac.Write(raw)
	sig, _ := base64.RawURLEncoding.DecodeString(parts[1])
	if !hmac.Equal(mac.Sum(nil), sig) {
		return zero, fmt.Errorf("bad signature")
	}
	var c Cursor
	return c, json.Unmarshal(raw, &c)
}

func split2(s string) []string {
	for i := 0; i < len(s); i++ {
		if s[i] == '.' {
			return []string{s[:i], s[i+1:]}
		}
	}
	return nil
}
```

<!-- slide -->

```typescript
import crypto from "crypto";

export type Cursor = { t: string; id: number };

export function encodeCursor(c: Cursor, secret: string): string {
  const raw = Buffer.from(JSON.stringify(c));
  const sig = crypto.createHmac("sha256", secret).update(raw).digest();
  return `${raw.toString("base64url")}.${sig.toString("base64url")}`;
}

export function decodeCursor(token: string, secret: string): Cursor {
  const [payload, sig] = token.split(".");
  const raw = Buffer.from(payload, "base64url");
  const expect = crypto.createHmac("sha256", secret).update(raw).digest();
  if (!crypto.timingSafeEqual(Buffer.from(sig, "base64url"), expect)) {
    throw Object.assign(new Error("bad cursor"), { status: 400 });
  }
  return JSON.parse(raw.toString()) as Cursor;
}
```

<!-- slide -->

```python
import base64
import hashlib
import hmac
import json
from dataclasses import dataclass


@dataclass(frozen=True)
class Cursor:
    t: str
    id: int


def encode_cursor(c: Cursor, secret: bytes) -> str:
    raw = json.dumps({"t": c.t, "id": c.id}, separators=(",", ":")).encode()
    sig = hmac.new(secret, raw, hashlib.sha256).digest()
    return base64.urlsafe_b64encode(raw).decode().rstrip("=") + "." + base64.urlsafe_b64encode(sig).decode().rstrip("=")


def decode_cursor(token: str, secret: bytes) -> Cursor:
    payload, sig = token.split(".", 1)
    pad = lambda s: s + "=" * (-len(s) % 4)
    raw = base64.urlsafe_b64decode(pad(payload))
    expect = hmac.new(secret, raw, hashlib.sha256).digest()
    if not hmac.compare_digest(expect, base64.urlsafe_b64decode(pad(sig))):
        raise ValueError("400: bad cursor")
    data = json.loads(raw)
    return Cursor(t=data["t"], id=int(data["id"]))
```

<!-- slide -->

```csharp
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

public sealed record Cursor(string T, long Id);

public static class CursorCodec
{
    public static string Encode(Cursor c, byte[] secret)
    {
        var raw = JsonSerializer.SerializeToUtf8Bytes(c);
        var sig = HMACSHA256.HashData(secret, raw);
        return $"{Base64Url(raw)}.{Base64Url(sig)}";
    }

    public static Cursor Decode(string token, byte[] secret)
    {
        var parts = token.Split('.', 2);
        var raw = FromBase64Url(parts[0]);
        var sig = FromBase64Url(parts[1]);
        var expect = HMACSHA256.HashData(secret, raw);
        if (!CryptographicOperations.FixedTimeEquals(expect, sig))
            throw new ArgumentException("400: bad cursor");
        return JsonSerializer.Deserialize<Cursor>(raw)!;
    }

    static string Base64Url(byte[] b) => Convert.ToBase64String(b).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    static byte[] FromBase64Url(string s)
    {
        s = s.Replace('-', '+').Replace('_', '/');
        switch (s.Length % 4) { case 2: s += "=="; break; case 3: s += "="; break; }
        return Convert.FromBase64String(s);
    }
}
```
````

---

## Hands-On CLI Verification

```bash
# Contrast plans (Postgres)
psql -c "EXPLAIN SELECT * FROM posts ORDER BY created_at DESC LIMIT 20 OFFSET 100000;"
psql -c "EXPLAIN SELECT * FROM posts WHERE (created_at, id) < (NOW(), 0) ORDER BY created_at DESC, id DESC LIMIT 20;"
```

---

## Common Mistakes to Avoid

- Sort only by non-unique `created_at`.
- No index matching the sort.
- Raw `after_id` clients depend on forever.
- Exact `COUNT(*)` on huge tables every page.
- Unbounded `limit`.
- Assuming offset pages are stable under inserts.

---

## Key Terms Glossary

| Term | Definition |
| :--- | :--- |
| **Keyset pagination** | Seek by last sort key |
| **Opaque cursor** | Client-uninterpreted token |
| **Tie-breaker** | Makes order total/unique |

---

## Interview questions

> [!interview]
> **Why does `OFFSET` pagination get slower on deep pages while cursor pagination stays flat?**  
> With `LIMIT M OFFSET N`, the database must walk and discard `N` index or table entries before collecting `M` rows, so work scales as `O(N + M)`. Cursor pagination uses a B-tree seek on `(created_at, id) < ($t, $id)` to jump straight to the boundary in `O(log total + M)` time regardless of page depth.

> [!interview]
> **Why must a cursor sort order include a unique tie-breaker like `id`?**  
> Timestamps and scores can collide. If two rows share `created_at`, `created_at < $t` drops both on the next page while `created_at <= $t` repeats the boundary row. A composite `(created_at, id)` key defines a strict total order.

> [!interview]
> **When is offset pagination still the right choice?**  
> Small, low-churn admin tables (for example, a few thousand rows) where operators need to jump directly to an arbitrary page number (`page=7`) and see an exact total page count.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question API Pagination Quiz](/practice/quizzes/api-design-pagination/).

<details>
<summary><strong>1. Roughly how many index entries must the database touch for `LIMIT 20 OFFSET 9980`?</strong></summary>

About `10,000` entries (`OFFSET + LIMIT`), because it walks past the first 9,980 entries before returning the 20 requested rows.
</details>

<details>
<summary><strong>2. What happens to a user scrolling an offset-paginated feed when 5 new posts are inserted at the top?</strong></summary>

Every existing row shifts down by 5 positions, so the next `OFFSET` request returns 5 posts the user already saw on the previous page.
</details>

<details>
<summary><strong>3. How does the `has_more` pattern avoid running `COUNT(*)` on a 50M-row table?</strong></summary>

The query requests `LIMIT M + 1` rows; if `M + 1` rows come back, `has_more` is `true` and only the first `M` rows are returned.
</details>

<details>
<summary><strong>4. Why should `next_cursor` be opaque and HMAC-signed rather than a raw `?after_id=123`?</strong></summary>

An opaque token hides internal column names so you can evolve the sort key without breaking clients, and an HMAC signature prevents clients from forging cursors to probe data or bypass filters.
</details>

<details>
<summary><strong>5. Which composite index supports `WHERE (created_at, id) < ($t, $id) ORDER BY created_at DESC, id DESC LIMIT 21`?</strong></summary>

An index on `(created_at DESC, id DESC)` matching both the equality/range prefix and the sort direction.
</details>

<details>
<summary><strong>6. What happens if a client changes the `sort` parameter while passing an existing `cursor`?</strong></summary>

The cursor is invalid for the new ordering because its encoded key belongs to the previous sort order; the client must start a new cursor chain (or the server should reject the mismatched cursor).
</details>

---

## Interview Practice Questions

<details>
<summary><strong>Q1. Why is offset slow for deep pages? [BASIC]</strong></summary>

DB reads/discards skipped rows; `OFFSET 1_000_000` touches ~1M entries to return 20. Cost grows with page number.

</details>

<details>
<summary><strong>Q2. How does cursor pagination work? [BASIC]</strong></summary>

Client sends opaque cursor of last `(created_at,id)`; server seeks with matching index `WHERE (created_at,id)<(?,?) ORDER BY ... LIMIT 20` and returns `next_cursor`.

</details>

<details>
<summary><strong>Q3. Why add `id` to ORDER BY? [BASIC]</strong></summary>

Timestamps collide. Without a unique tie-breaker, equal `created_at` at boundaries skip or repeat.

</details>

<details>
<summary><strong>Q4. What is `has_more`? [BASIC]</strong></summary>

Fetch limit+1; if extra row exists, more pages remain—avoids expensive totals.

</details>

<details>
<summary><strong>Q5. Users see the same post twice while scrolling. Cause? [SCENARIO]</strong></summary>

Offset + inserts shifting rows. Switch to keyset.

</details>

<details>
<summary><strong>Q6. Admin UI needs page numbers on 2,000 rows. [SCENARIO]</strong></summary>

Offset is fine—small table, jump to page 7, show total. Cursors shine on large churning data.

</details>

<details>
<summary><strong>Q7. Page 1 is 4 ms, page 3,000 is 3 s. Fix? [SCENARIO]</strong></summary>

Offset depth ($3{,}000\times20$). Add `(created_at,id)` index and cursors; cap max offset for legacy links.

</details>

<details>
<summary><strong>Q8. Design export of 50M rows. [SCENARIO]</strong></summary>

Cursor walk with stable order, capped page size, checkpoint cursor in job state; never deep offsets.

</details>

<details>
<summary><strong>Q9. Why opaque signed cursors vs `?after_id=`? [TRICKY]</strong></summary>

Opaque lets you change contents; signing stops forged cursors that bypass filters or probe data.

</details>

<details>
<summary><strong>Q10. How to show totals on 50M rows? [TRICKY]</strong></summary>

Often don’t—use `has_more`. Else approximate planner stats or cached counters labeled “about N”.

</details>

<details>
<summary><strong>Q11. Can cursors support “previous page”? [TRICKY]</strong></summary>

Yes with reverse keyset (`>` and flipped order) or storing a prev cursor stack—more complex than offset page numbers.

</details>

<details>
<summary><strong>Q12. Changing sort order mid-scroll? [TRICKY]</strong></summary>

Cursor is tied to one order; changing sort starts a new cursor chain. Document that clearly.

</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] API Pagination — Master Cheat Sheet
> ### 1. Offset vs. Cursor Core Trade-Off
> - **Offset (`LIMIT M OFFSET N`):** Touches `N + M` rows; slow on deep pages (~5 s at page 50k) and shifts under inserts/deletes.
> - **Cursor (`WHERE (t, id) < (?, ?)`):** B-tree seek in flat `< 5 ms`; stable under inserts; requires matching composite index `(t, id)`.
>
> ### 2. Production API Contract
> - **Token:** Opaque base64url + HMAC-signed `next_cursor` (prevents client coupling and forged probes).
> - **Limits:** Default `limit=20`, hard cap `100` (reject unbounded requests).
> - **Totals:** Use `has_more` via `LIMIT M + 1` instead of `COUNT(*)` on large tables.
>
> ### 3. When to Use Each
> - **Use Offset:** Small admin tables (`< 10k` rows) needing arbitrary page jumps (`?page=7`).
> - **Use Cursor:** Feeds, timelines, public list APIs, and 50M-row batch exports.
>
> ### 4. Pagination Design Checklist
> - [ ] Include a unique tie-breaker (`id`) in `ORDER BY` and cursor key
> - [ ] Create a composite index matching the exact `ORDER BY` columns and directions
> - [ ] Sign opaque cursors with HMAC and bind them to the active filter/sort
> - [ ] Cap `limit` and avoid `COUNT(*)` on hot, high-volume tables

---

## Free PDF notes

[SD-C-007.pdf](/notes/system-design/SD-C-007.pdf) · [Phase 2, API Design (PDF)](/notes/system-design/Phase2_APIs_Notes.pdf)

---

## Sources

- [Use the Index, Luke — “Paging Through Results”](https://use-the-index-luke.com/no-offset)
- PostgreSQL `ROW` comparison / keyset patterns

---

## Next

Next: [Lesson 08: Filtering, Sorting & Field Selection](../08-api-filtering-sorting-field-selection-without-table-scans/README.md).
