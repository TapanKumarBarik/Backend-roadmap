# Lesson 08: API Filtering, Sorting & Field Selection Without Table Scans

<!-- hero: hld -->
**Track 03: API Design · Lesson 8 of 23** · Prerequisites: [Lesson 07: API Pagination](../07-api-pagination/README.md) (cursors + composite indexes).

> [!sixty]
> 1. **Allow-list every filterable and sortable field.** Reject unknown or unindexed parameters with `400 Bad Request` (listing allowed options) instead of silently ignoring typos or letting clients trigger a 50M-row table scan.
> 2. **Map public parameter names to columns in code—never interpolate SQL.** Placeholders (`$1`, `$2`) bind values, not column identifiers; map `"price"` to `"price_cents"` via a server-side dictionary to block SQL injection.
> 3. **Order composite indexes equality-first, sort-second, `id`-third.** An index on `(category, price, id)` lets `category=shoes&sort=-price` seek straight to the top 20 rows in ~1 ms instead of sorting 2M matching rows.
> 4. **Use sparse fieldsets (`fields=id,name`) to shrink mobile payloads.** Returning 2 fields instead of 42 cuts per-page JSON from ~168 KB to ~1.6 KB and can skip unnecessary joins.
> 5. **Send fuzzy text and 30-attribute facets to a search engine.** Relational B-trees fail on `LIKE '%term%'` and arbitrary attribute combinations; route `/search?q=...` to Elasticsearch or OpenSearch.

> [!TIP]
> **Free PDF Notes:** [Download SD-C-008.pdf](/notes/system-design/SD-C-008.pdf) · [Phase 2, API Design (PDF)](/notes/system-design/Phase2_APIs_Notes.pdf)

> [!NOTE]
> **The Golden Rule of List Query Design:** Allow-list → map to columns → bind values as parameters → composite index matching equality-then-sort → cursor pagination. Never concatenate column names from the query string into `ORDER BY`.

## Roadmap

Exposing flexible `filter`, `sort`, and `fields` parameters without a strict query-shape contract is one of the fastest ways to saturate a primary database.

After this lecture you will be able to:
- Enforce server-side allow lists that reject unknown filters and sorts with actionable `400` responses.
- Design composite B-tree indexes (`(equality, sort, id)`) that eliminate in-memory sorts on 50M-row tables.
- Map public query parameter names to SQL identifiers safely without SQL injection risk.
- Use sparse fieldsets (`fields=id,name`) to reduce network bandwidth and avoid needless joins.
- Separate structured database filtering from fuzzy, multi-facet full-text search (`/search`).

> [!key]
> Fast, safe list APIs combine a strict field allow list, server-side identifier mapping, parameterized values, `(equality, sort, id)` composite indexes, sparse fieldsets, and a dedicated search engine for fuzzy text.

---

## Words You'll Meet Today

| Word | Meaning | Role |
| :--- | :--- | :--- |
| **Filter** | Exact structured condition | `category=shoes` |
| **Range operator** | `gte/gt/lte/lt` | `price[gte]=50` |
| **Sparse fieldset** | Client picks fields | `fields=id,name` |
| **Allow list** | Only permitted filter/sort fields | Blocks table scans |
| **Composite index** | Multi-column index order matters | `(category, price, id)` |
| **Full table scan** | Read every row | Melts CPU/IO |
| **Parameterized query** | Values bound separately | Stops SQL injection |
| **Search engine** | Inverted index, fuzzy, ranked | Not `LIKE '%x%'` |

---

## Core Definition & Taxonomic Comparison

Example request:

`GET /products?category=shoes&price[gte]=50&sort=-price&fields=id,name`

| Term | Precise Meaning | Example |
| :--- | :--- | :--- |
| **Filtering** vs **search** | Exact yes/no vs fuzzy relevance | `category=shoes` vs `q=red runing shoes` |
| **Allow list** vs **any column** | Controlled surface vs scan risk | `sort=price` OK; `sort=description` → 400 |
| **Composite** vs **single-column indexes** | Serves filter+sort together | `(category,price)` vs `price` alone |
| **Sparse fieldsets** vs **GraphQL** | Fixed REST param vs arbitrary graph | Mobile list of 2 fields without GraphQL |

---

## Component Anatomy & The Observability Gap

> [!model]
> Think of your **allow list** as a restaurant menu: customers can order any dish you have prepped an index for, while asking for an off-menu `sort=description` gets a polite `400` instead of sending the chef to forage through 50 million rows.

> [!pitfall]
> **Silently ignoring unknown query parameters.** If a client sends `?categroy=shoes` (typo) and your API ignores it, the client receives unfiltered results and assumes the filter is broken. Failing fast with `400` and listing valid fields catches bugs immediately.

```mermaid
flowchart TD
    QP["Query params"] --> AL{"Allow list"}
    AL -->|"valid"| MAP["Map public name -> column"]
    MAP --> BIND["Bind $1, $2 -> Index scan"]
    AL -->|"unknown sort/filter"| ERR["400 with allowed list"]
```

| Vantage | Captures | Hides |
| :--- | :--- | :--- |
| Gateway 400 rate | Bad clients / typos | Silent ignore bugs (if you ignore unknowns) |
| DB `EXPLAIN` | Index vs seq scan | Which API field mapped wrong |
| `pg_stat_statements` | Slow `ORDER BY` | Whether allow list was bypassed |

---

## Mathematical Model: Scan vs Index Seek

### 1. Worked example (PDF) — 50M products, 2M shoes

`category=shoes&sort=-price&limit=20`

| Indexing | Work | Ballpark |
| :--- | :--- | :--- |
| No index | Scan 50M, keep 2M, sort 2M, take 20 | Seconds |
| `(category)` only | Find 2M fast, still sort 2M | Still heavy |
| `(category, price[, id])` | Seek + read ~20 entries | ~1 ms |

### 2. Selectivity

$$\text{rows matched} \approx N \cdot s$$

If $s$ (selectivity) is high (e.g. $0.5$), even an indexed equality may need a large sort unless the sort column is in the same composite index.

### 3. Field selection bandwidth

42 fields × $200\,\text{B}$ ≈ $8.4\,\text{KB}$/row vs 2 fields × $40\,\text{B}$ ≈ $80\,\text{B}$:

$$\text{bytes} \approx L \cdot \sum_{f \in fields} |f|$$

At $L=20$: ~$168\,\text{KB}$ vs ~$1.6\,\text{KB}$ per page on cellular.

### 4. Saturation

One unindexed sort at $ρ → 0.95$ on the primary makes everyone else’s $p_{99}$ cliff—same $M/M/1$ intuition as earlier lessons.

| Utilization | Latency multiplier |
| :--- | :--- |
| 50% | 2× |
| 90% | 10× |
| 95% | 20× |

---

## Metrics, Percentiles & Distributions

| Metric | Action |
| :--- | :--- |
| 400s for unknown sort/filter | Docs + SDK fix |
| Query p99 by filter shape | Missing composite index |
| Seq-scan count | Alert on list endpoints |

---

## Compounding Effects

Allowing 30 free-form attributes with independent B-trees still fails for arbitrary combinations—query planner can’t magically AND everything selectively. Faceted search belongs in Elasticsearch/OpenSearch.

---

## Numbers Every Backend Engineer Must Know

| Rule | Value |
| :--- | :--- |
| Page default/max | 20 / 100 |
| Equality column in composite | First |
| Sort column | Second (+ `id` tie-break) |
| Reject unknown params | 400, not silent |

---

## Protocol Deep Dive

```mermaid
flowchart TD
    A["?category=shoes&sort=-price"] --> B[Allow list check]
    B -->|yes| C[Map to columns + bind]
    C --> D["Index (category, price, id)"]
    D --> E[Return page + cursor]
    B -->|no| F["400: sort not supported"]
```

```text
SORTABLE = {price: price_cents, created_at: created_at}
FILTERABLE = {category, status, brand}
# values always bound: WHERE category = $1 AND price_cents >= $2
```

Filtering vs search:

```text
GET /products?category=shoes&price[lt]=100   → database B-tree
GET /search?q=red runing shoes               → search engine (typo-tolerant)
```

---

## Hierarchical Budgets

| Endpoint | Requirement |
| :--- | :--- |
| `/products` list | Must include selective filter or capped unfiltered browse |
| Sort/filter combo | Composite index exists before shipping |
| `/search` | Separate service + sync pipeline |

---

## Top Engineering Mitigation Techniques

1. Allow-list filterable and sortable fields.
2. Reject unknowns with helpful 400s.
3. Map public names → columns in code.
4. Parameterize values; never string-build SQL.
5. Composite indexes: equality, then sort, then id.
6. Sparse `fields=`; cursor pagination; search engine for fuzzy text.

---

## Production War Story: `sort=description` Table Scan

- **Severity:** SEV-1
- **Impact:** 11 minutes primary IO saturation; checkout timeouts 7%

```mermaid
sequenceDiagram
    participant Bot as Scraper
    participant API as Products API
    participant DB as Primary

    Bot->>API: GET /products?sort=description&limit=100
    Note over API: no allow list — interpolates ORDER BY description
    API->>DB: seq scan + sort 50M rows
    Note over DB: shared_buffers / IO thrash
    Note over API: legitimate category queries queue
```

### Fix

Allow list + 400; composite indexes for real traffic; WAF rate limits; moved text “sort by relevance” to `/search`.

---

## Multi-Language Production Implementation

````carousel
```go
package listq

import (
	"fmt"
	"strings"
)

var sortable = map[string]string{"price": "price_cents", "created_at": "created_at"}
var filterable = map[string]string{"category": "category", "status": "status", "brand": "brand"}

func BuildOrderBy(sortParams []string) (string, error) {
	if len(sortParams) == 0 {
		return "created_at DESC, id DESC", nil
	}
	parts := make([]string, 0, len(sortParams))
	for _, raw := range sortParams {
		desc := strings.HasPrefix(raw, "-")
		name := strings.TrimPrefix(raw, "-")
		col, ok := sortable[name]
		if !ok {
			return "", fmt.Errorf("400: cannot sort by %q; allowed: price, created_at", name)
		}
		if desc {
			parts = append(parts, col+" DESC")
		} else {
			parts = append(parts, col+" ASC")
		}
	}
	parts = append(parts, "id DESC")
	return strings.Join(parts, ", "), nil
}
```

<!-- slide -->

```typescript
const SORTABLE: Record<string, string> = {
  price: "price_cents",
  created_at: "created_at",
};
const FILTERABLE: Record<string, string> = {
  category: "category",
  status: "status",
  brand: "brand",
};

export function buildOrderBy(sortParams: string[]): string {
  if (!sortParams.length) return "created_at DESC, id DESC";
  const parts: string[] = [];
  for (const raw of sortParams) {
    const desc = raw.startsWith("-");
    const name = desc ? raw.slice(1) : raw;
    const col = SORTABLE[name];
    if (!col) {
      throw Object.assign(
        new Error(`cannot sort by ${name}; allowed: ${Object.keys(SORTABLE).join(", ")}`),
        { status: 400 }
      );
    }
    parts.push(`${col} ${desc ? "DESC" : "ASC"}`);
  }
  parts.push("id DESC");
  return parts.join(", ");
}

export function mapFilter(field: string): string {
  const col = FILTERABLE[field];
  if (!col) throw Object.assign(new Error(`cannot filter by ${field}`), { status: 400 });
  return col;
}
```

<!-- slide -->

```python
SORTABLE = {"price": "price_cents", "created_at": "created_at"}
FILTERABLE = {"category": "category", "status": "status", "brand": "brand"}


def build_order_by(sort_params: list[str]) -> str:
    if not sort_params:
        return "created_at DESC, id DESC"
    parts: list[str] = []
    for raw in sort_params:
        desc = raw.startswith("-")
        name = raw[1:] if desc else raw
        col = SORTABLE.get(name)
        if col is None:
            allowed = ", ".join(SORTABLE)
            raise ValueError(f"400: cannot sort by {name}; allowed: {allowed}")
        parts.append(f"{col} {'DESC' if desc else 'ASC'}")
    parts.append("id DESC")
    return ", ".join(parts)


def bind_filters(query: dict) -> tuple[str, list]:
    clauses, args = [], []
    for key, val in query.items():
        if key in ("sort", "fields", "limit", "cursor"):
            continue
        # price[gte] style left as exercise — core idea: allow-list + bind
        col = FILTERABLE.get(key)
        if col is None:
            raise ValueError(f"400: cannot filter by {key}")
        args.append(val)
        clauses.append(f"{col} = ${len(args)}")
    return (" AND ".join(clauses) if clauses else "TRUE"), args
```

<!-- slide -->

```csharp
public static class ListQuery
{
    static readonly Dictionary<string, string> Sortable = new()
    {
        ["price"] = "price_cents",
        ["created_at"] = "created_at",
    };

    public static string BuildOrderBy(IEnumerable<string> sortParams)
    {
        var list = sortParams.ToList();
        if (list.Count == 0) return "created_at DESC, id DESC";
        var parts = new List<string>();
        foreach (var raw in list)
        {
            var desc = raw.StartsWith('-');
            var name = desc ? raw[1..] : raw;
            if (!Sortable.TryGetValue(name, out var col))
                throw new ArgumentException($"400: cannot sort by {name}; allowed: price, created_at");
            parts.Add($"{col} {(desc ? "DESC" : "ASC")}");
        }
        parts.Add("id DESC");
        return string.Join(", ", parts);
    }
}
```
````

---

## Hands-On CLI Verification

```bash
# Should 400
curl -i "https://api.example.com/v1/products?sort=description"

# Index-friendly shape
curl -s "https://api.example.com/v1/products?category=shoes&sort=-price&fields=id,name&limit=20"
```

Local cost intuition:

```bash
python -c "print('scan+sort 2e6 rows vs read 20 index entries')"
```

---

## Common Mistakes to Avoid

- Accepting any column for filter/sort.
- Silently ignoring typos (`categroy=shoes` returns everything).
- String-concatenating SQL from params (injection).
- Separate single-column indexes when you need a composite.
- `LIKE '%term%'` as “search” on big tables.
- Unbounded page size.

---

## Key Terms Glossary

| Term | Definition |
| :--- | :--- |
| **Sparse fieldset** | `fields=` projection |
| **Allow list** | Server-side permitted names |
| **Selective filter** | Condition matching few rows |

---

## Interview questions

> [!interview]
> **Why can't you use SQL query placeholders (`$1`) for the `ORDER BY` column name, and how do you prevent SQL injection when sorting?**  
> Parameter placeholders only bind literal values, not SQL identifiers (table or column names). To prevent SQL injection and unindexed scans, check the client's `sort` string against an explicit server-side allow-list map (`{"price": "price_cents"}`) and interpolate only the mapped constant string.

> [!interview]
> **Why does an index on `(price, category)` perform poorly for `WHERE category = 'shoes' ORDER BY price DESC LIMIT 20`?**  
> Because `category` is the equality predicate and `price` is the sort column. A B-tree sorted by `price` first scatters `'shoes'` across the entire index. Placing the equality column first—`(category, price, id)`—groups all `'shoes'` contiguously in price order so the DB seeks directly to the top 20 entries.

> [!interview]
> **When should you route a query to Elasticsearch/OpenSearch instead of PostgreSQL?**  
> Whenever clients need typo-tolerant full-text search, relevance ranking, or arbitrary combinations of 20–30 faceted attributes where maintaining composite B-tree indexes for every combination is impossible.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question API Filtering, Sorting & Field Selection Quiz](/practice/quizzes/api-design-filtering-sorting-field-selection/).

<details>
<summary><strong>1. Why should an API return `400 Bad Request` on an unknown filter or sort parameter instead of ignoring it?</strong></summary>

Silently ignoring a typo like `?categroy=shoes` returns unfiltered data and hides client bugs; a `400` listing allowed fields fails fast and guides the caller.
</details>

<details>
<summary><strong>2. On 50M products with 2M shoes, what happens if you only index `(category)` for `category=shoes&sort=-price&limit=20`?</strong></summary>

The database finds the 2M shoes quickly via the index, but still has to load and sort all 2M rows in memory or disk before returning 20.
</details>

<details>
<summary><strong>3. What composite index order serves `WHERE category = $1 ORDER BY price DESC, id DESC LIMIT 20` in ~1 ms?</strong></summary>

`(category, price DESC, id DESC)` — equality column first, sort column second, unique tie-breaker third.
</details>

<details>
<summary><strong>4. How much bandwidth does `fields=id,name` save per 20-item page compared to returning 42 fields (~8.4 KB/row vs ~80 B/row)?</strong></summary>

It drops payload size from roughly `168 KB` per page to `1.6 KB` per page—about a 100× reduction on mobile networks.
</details>

<details>
<summary><strong>5. Why is `WHERE description LIKE '%running%'` an anti-pattern on a 50M-row table?</strong></summary>

A leading wildcard `%` cannot use a standard B-tree prefix seek, forcing a full sequential scan across all 50M rows.
</details>

<details>
<summary><strong>6. Do sparse fieldsets (`fields=id,name`) replace GraphQL?</strong></summary>

They cover flat/known field projections cheaply in REST, but they do not support arbitrary nested object graphs or client-defined multi-resource shapes where GraphQL or a BFF excels.
</details>

---

## Interview Practice Questions

<details>
<summary><strong>Q1. How do you prevent filters from causing table scans? [BASIC]</strong></summary>

Allow-list fields, index for real patterns (e.g. `(category, price)`), 400 unknowns, parameterized SQL, cap page size, cursor pagination.

</details>

<details>
<summary><strong>Q2. Filtering vs search? [BASIC]</strong></summary>

Filtering: exact structured DB predicates with B-trees. Search: fuzzy full-text relevance via a search engine.

</details>

<details>
<summary><strong>Q3. What are sparse fieldsets and why? [BASIC]</strong></summary>

`fields=id,name` returns only needed fields—smaller payloads, faster parse, sometimes skipped joins.

</details>

<details>
<summary><strong>Q4. Why reject unknown params instead of ignoring? [BASIC]</strong></summary>

Silent ignore makes typos look like API bugs (returns unfiltered data). A 400 teaches the client immediately.

</details>

<details>
<summary><strong>Q5. `category=shoes&sort=-price` slow on 50M rows — which index? [SCENARIO]</strong></summary>

Composite `(category, price)` with equality first, sort second, plus `id` for cursors. Seek and read 20 entries.

</details>

<details>
<summary><strong>Q6. Client sends `sort=description`. What should happen? [SCENARIO]</strong></summary>

`400` listing allowed sorts. Never pass through to `ORDER BY`.

</details>

<details>
<summary><strong>Q7. Design `/products` for mobile list + web facets. [SCENARIO]</strong></summary>

DB allow-listed filters/sorts + fieldsets for lists; `/search` or search-backed facet API for free-form text/facets.

</details>

<details>
<summary><strong>Q8. Orders endpoint without customer/date filter gets slow. [SCENARIO]</strong></summary>

Require a selective filter (customer id or date range); reject unbounded scans with 400; index `(customer_id, created_at, id)`.

</details>

<details>
<summary><strong>Q9. Why can’t you parameterize the sort column? [TRICKY]</strong></summary>

Placeholders bind values, not identifiers. Map allow-listed names to known columns in code.

</details>

<details>
<summary><strong>Q10. Product wants filter on any of 30 attributes. How? [TRICKY]</strong></summary>

Index/allow-list the few hot ones. For arbitrary combos, index the catalog in a search engine; keep the DB API narrow.

</details>

<details>
<summary><strong>Q11. Index on `(price, category)` for `category=&sort=price`? [TRICKY]</strong></summary>

Wrong order—equality on `category` won’t use a leading `price` efficiently for this pattern. Need `(category, price)`.

</details>

<details>
<summary><strong>Q12. Can sparse fieldsets replace GraphQL? [TRICKY]</strong></summary>

For known projections, yes they’re a cheap win. They don’t give arbitrary nested graphs or client-defined deep shapes—GraphQL/BFF still wins there.

</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] API Filtering, Sorting & Field Selection — Master Cheat Sheet
> ### 1. Safe List Query Pipeline
> `Query Params` → `Allow-List Check (400 if unknown)` → `Map Public Name to Column` → `Bind Values ($1, $2)` → `Composite Index Seek` → `Cursor Page`
>
> ### 2. Composite Index & Bandwidth Rules
> - **Index Order:** `(equality, sort, id)` — e.g., `(category, price, id)` turns a 2M-row sort into a ~1 ms seek.
> - **Sparse Fieldsets:** `fields=id,name` shrinks cellular payloads (~168 KB → ~1.6 KB per page) and avoids unneeded joins.
> - **Page Caps:** Default `limit=20`, hard cap `100`.
>
> ### 3. Database vs. Search Engine
> - **Relational B-tree:** Exact predicates, bounded ranges, known composite sort shapes.
> - **Search Engine (`/search`):** Fuzzy text, typo tolerance, relevance ranking, 30+ arbitrary facets (never `LIKE '%term%'`).
>
> ### 4. List API Checklist
> - [ ] Allow-list all filterable, sortable, and selectable fields (reject unknowns with `400`)
> - [ ] Never interpolate query parameter names into `ORDER BY` or `WHERE`
> - [ ] Verify `EXPLAIN` shows Index Scan (no Seq Scan / external sort) before shipping
> - [ ] Require a selective filter or cap unfiltered scans on huge tables

---

## Free PDF notes

[SD-C-008.pdf](/notes/system-design/SD-C-008.pdf) · [Phase 2, API Design (PDF)](/notes/system-design/Phase2_APIs_Notes.pdf)

---

## Sources

- [Use the Index, Luke — composite indexes](https://use-the-index-luke.com/sql/where-clause/the-equals-operator/searching-for-ranges)
- JSON:API sparse fieldsets / common REST conventions

---

## Next

Next: [Lesson 09: Idempotency Keys](../09-idempotency-keys/README.md). Track overview: [API Design](../README.md).
