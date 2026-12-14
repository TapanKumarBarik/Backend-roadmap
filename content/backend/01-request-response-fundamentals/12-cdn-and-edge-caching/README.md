# Module 12: CDN and Edge Caching

<!-- hero: hld -->
**Track 01: Request & Response Fundamentals · Lesson 13 of 14** · Prerequisites: [Module 06: HTTP Caching](../06-http-caching/README.md), [Module 08: Content Negotiation & Compression](../08-content-negotiation-and-compression/README.md), [Module 11: API Versioning and Serialization](../11-api-versioning-and-serialization/README.md)

> [!sixty]
> 1. **Physics sets a hard latency floor.** Serving a Sydney user from a Virginia origin costs ~180 ms in speed-of-light round trips; an Anycast edge PoP in Sydney serves the cached asset in ~5–10 ms.
> 2. **Decouple browser TTL from CDN edge TTL.** Set a short browser `Cache-Control: public, max-age=60` and a long `CDN-Cache-Control: max-age=86400` so edge purges take effect for users within 60 seconds.
> 3. **Origin Shielding prevents global thundering herds.** Without a central shield PoP collapsing concurrent misses (singleflight), a cache purge across 300 PoPs slams your origin DB with 300 simultaneous queries.
> 4. **Normalize query strings at the edge.** Marketing tags (`utm_source`, `fbclid`, `gclid`) fragment cache keys and drop hit ratios from 95% to 2% unless stripped before lookup.
> 5. **Purge by `Cache-Tag` / `Surrogate-Key`, not URL-by-URL.** A single tag purge invalidates 15,000+ related pages atomically in under 150 ms.

## Roadmap

A Content Delivery Network (CDN) extends the HTTP caching contract from Module 06 across hundreds of globally distributed Points of Presence (PoPs), protecting your origin and cutting user-perceived latency by an order of magnitude.

After this lecture you will be able to:
- Separate private browser cache lifetimes from shared CDN edge lifetimes using `CDN-Cache-Control` and `s-maxage`.
- Explain how Anycast BGP routing routes users to the closest PoP and absorbs volumetric DDoS traffic.
- Prevent global cache-stampede outages using Origin Shielding, `stale-while-revalidate`, and `stale-if-error`.
- Normalize marketing query parameters (`utm_*`, `fbclid`, `gclid`) to preserve high cache hit ratios.
- Implement surgical, atomic edge invalidation using `Cache-Tag` / `Surrogate-Key` headers in Go, Express, and FastAPI.

> [!key]
> High-availability edge caching pairs short browser `max-age` with long `CDN-Cache-Control`, collapses PoP misses through an Origin Shield, strips tracking query params from cache keys, and purges atomically via `Cache-Tag`.

---

## Why This Matters

Module 06 established the foundational HTTP caching contract (`Cache-Control`, `ETags`, `304 Not Modified`). A **Content Delivery Network (CDN)**—such as Cloudflare, Fastly, AWS CloudFront, or Akamai—takes that exact contract and scales it across hundreds of distributed Points of Presence (PoPs) globally:
* **The Speed of Light Limit:** Network latency has a physical minimum determined by distance. A user in Sydney requesting data from an AWS origin in Virginia suffers a minimum $\sim 180\text{ms}$ speed-of-light round-trip penalty. Serving cached assets from a Sydney edge PoP cuts response time to **sub-$8\text{ms}$**.
* **Origin Shielding:** Without an intermediate shield tier, a traffic spike across 300 global edge PoPs causes 300 simultaneous cache misses, creating a catastrophic distributed thundering herd that annihilates your database.
* **Instant Global Invalidation:** Relying on URL-by-URL cache purges during breaking changes is brittle and slow. Modern architectures use **Surrogate Keys (Cache-Tags)** to purge 50,000 related product pages across the entire planet in under $150\text{ms}$.

> [!NOTE]
> **The Golden Rule:** Use `CDN-Cache-Control` (or `s-maxage`) to configure aggressive caching at the edge (e.g. 24 hours) while keeping browser `max-age` short (e.g. 60 seconds), and always configure edge query-string normalization to strip marketing tracking parameters (`utm_*`).

---

## The Mental Model: Global Anycast & Origin Shielding Architecture

```mermaid
flowchart TD
    U1["Tokyo User"] -->|Anycast| PoP1["Tokyo PoP (MISS)"]
    U2["London User"] -->|Anycast| PoP2["London PoP (MISS)"]
    U3["Sydney User"] -->|Anycast| PoP3["Sydney PoP (MISS)"]

    PoP1 -->|Miss| ShieldPoP["Virginia Origin Shield<br/>(Singleflight Deduplication)"]
    PoP2 -->|Miss| ShieldPoP
    PoP3 -->|Miss| ShieldPoP

    ShieldPoP -->|1 Request Only| App["Origin API + Postgres"]

    classDef users fill:#6366f1,stroke:#4338ca,stroke-width:2px,color:#fff;
    classDef edge fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    classDef shield fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    classDef origin fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;

    class U1,U2,U3 users;
    class PoP1,PoP2,PoP3 edge;
    class ShieldPoP shield;
    class App origin;
```

> [!model]
> Think of **Origin Shielding** like a **regional warehouse** between local retail stores (edge PoPs) and the factory (your database): when 300 retail stores sell out at the same time, they all restock from one regional warehouse, which places **a single batch order** to the factory instead of 300 separate trucks jamming the loading dock.

> [!pitfall]
> **Setting `Cache-Control: public, max-age=86400` without separating browser and CDN TTLs.** Purging the CDN only clears edge PoPs—it cannot touch a user's local browser disk cache. Users who visited 10 minutes ago will keep seeing stale or broken content for up to 24 hours.

---

## 1. Quick Reference: CDN Cache Header Taxonomy

### Hierarchical Cache Directives

```mermaid
flowchart LR
    B["Browser Cache Lifetime<br/>Cache-Control: max-age=60"] --> E["Shared CDN Edge Lifetime<br/>CDN-Cache-Control: max-age=86400"]
    E --> T["Surgical Invalidation<br/>Cache-Tag: product-99, category-electronics"]

    style B fill:#dbeafe,stroke:#2563eb,stroke-width:2px
    style E fill:#dcfce7,stroke:#16a34a,stroke-width:2px
    style T fill:#fef3c7,stroke:#d97706,stroke-width:2px
```

| Header | Consumed By | Purpose & Behavior |
| :--- | :--- | :--- |
| **`Cache-Control: s-maxage=3600`** | Shared CDNs | Sets cache duration specifically for shared caches; browsers ignore this and follow `max-age`. |
| **`CDN-Cache-Control`** | Specific CDN | Dedicated standard (RFC 9213) directing the edge CDN without exposing directives to clients. |
| **`Surrogate-Control`** | Fastly / Akamai | Upstream reverse proxy cache instructions; stripped by the CDN before sending to browser. |
| **`Cache-Tag` / `Surrogate-Key`** | Edge CDN | Space-delimited metadata tags used to group responses for atomic multi-URL edge purges. |
| **`stale-while-revalidate=<sec>`** | Browser + CDN | Serves slightly stale response instantly while asynchronously updating cache in background. |
| **`stale-if-error=<sec>`** | Edge CDN | Serves cached copy if the backend origin returns `500/502/503/504`, preventing user-facing outages. |

### Inspecting CDN Status Headers
Every major CDN identifies its caching decision in standard response headers:
* **`CF-Cache-Status` (Cloudflare):** `HIT`, `MISS`, `DYNAMIC` (not eligible), `EXPIRED`, `REVALIDATED`.
* **`X-Cache` (CloudFront / Fastly):** `Hit from cloudfront`, `Miss from cloudfront`.
* **`Age: 342`:** Indicates the response was generated $342\text{ seconds}$ ago and served directly from edge RAM.

---

## 2. Production War Story: The 300-PoP Global Stampede

```mermaid
sequenceDiagram
    autonumber
    actor Users as 200k Readers
    participant Edge as 280 Edge PoPs (No Shield)
    participant Origin as Origin + DB

    Note over Users,Edge: Editor triggers "Purge All Cache"
    Users->>Edge: 200k global requests (all 280 PoPs MISS)
    Edge->>Origin: 280 concurrent MISS queries hit DB!
    Note over Origin: Pool maxed out · CPU 100% -> Deadlock
    Origin-->>Edge: 504 Gateway Timeout
    Edge-->>Users: Global 504 outage
```

### The Incident
A high-traffic digital news publication published a breaking global scoop. To ensure immediate visibility, an editor triggered a full CDN cache purge. Within 10 seconds, the origin database crashed, and the site returned `504 Gateway Timeout` worldwide.

### The Root Cause
The CDN was configured with direct origin routing across **280 worldwide Points of Presence without Origin Shielding**. When all 280 PoPs experienced a concurrent cache miss, each PoP independently forwarded the request to the origin at the exact same millisecond, creating an accidental distributed denial-of-service attack against their own database.

### The Verified Fix
1. **Enable Origin Shielding:** Designate a single central PoP (e.g. AWS Virginia or Frankfurt) as the Origin Shield. When edge PoPs worldwide miss cache, they route to the Shield. The Shield executes a single request to the origin and fans the response back out to all other PoPs.
2. **Enable `stale-while-revalidate` and `stale-if-error`:**
```http
Cache-Control: public, max-age=60
CDN-Cache-Control: max-age=3600, stale-while-revalidate=60, stale-if-error=86400
```

---

## 3. Production War Story: The UTM Marketing Cache Invalidation Trap

```mermaid
sequenceDiagram
    autonumber
    actor AdTraffic as Paid Ads
    participant Edge as CDN (Key: URL+Query)
    participant Origin as Origin Backend

    AdTraffic->>Edge: GET /shoes?utm_campaign=bf&gclid=tok_101
    Note over Edge: Unique gclid -> Cache MISS!
    Edge->>Origin: Forward to origin
    AdTraffic->>Edge: GET /shoes?utm_campaign=bf&gclid=tok_102
    Note over Edge: Unique gclid -> Cache MISS!
    Edge->>Origin: Forward to origin (98% traffic bypasses cache!)
```

### The Root Cause & The Verified Fix
* **The Failure:** By default, CDNs include the complete URL query string in the cache key. When marketing teams launched ad campaigns with unique tracking query parameters (`utm_source`, `utm_medium`, `fbclid`, `gclid`), every single customer received a unique URL, driving the CDN cache hit ratio from **95% down to 2%**.
* **The Verified Fix:** Configure edge **Query String Normalization** (e.g. Cloudflare Workers / Fastly VCL) to strip marketing parameters from the cache key before lookup:
```javascript
// Cloudflare Worker: Strip tracking query params from CDN Cache Key
export default {
  async fetch(request) {
    const url = new URL(request.url);
    for (const param of ['utm_source', 'utm_medium', 'utm_campaign', 'fbclid', 'gclid']) {
      url.searchParams.delete(param);
    }
    return fetch(request, { cf: { cacheKey: url.toString(), cacheEverything: true } });
  },
};
```

---

## 3.5 Edge Latency & Scale Comparison + Production Pitfalls

| Delivery Tier | Typical Latency (Sydney $\rightarrow$ US Origin) | Origin Requests (100k RPM Spike) | Cache Hit Ratio |
| :--- | :--- | :--- | :--- |
| **Direct to Origin (No CDN)** | ~180–240 ms | 100,000 RPM (Origin Overload) | 0% |
| **CDN Edge (No Origin Shield)** | ~8–15 ms (Hit) | ~280 concurrent misses per purge | ~85–92% |
| **CDN Edge + Origin Shield + SWR** | **~5–10 ms (Hit)** | **1 request per TTL** (Singleflight) | **98–99.5%** |

| Anti-Pattern / Mistake | Production Symptom | Verified Fix |
| :--- | :--- | :--- |
| **Using `max-age=86400` Without `s-maxage`** | Purging CDN leaves users seeing stale/broken pages for 24 hours | Keep browser `max-age=60` and set `CDN-Cache-Control: max-age=86400`. |
| **Triggering "Purge All" on Every Deploy** | Global stampede across 300 PoPs crashes origin DB | Use surgical `Cache-Tag` / `Surrogate-Key` purges for changed entities only. |
| **Default Query-String Cache Keys** | Paid ad traffic (`?gclid=...`) achieves <5% cache hit rate | Strip `utm_*`, `fbclid`, and `gclid` at the edge before cache key hashing. |
| **Forgetting `Vary: Accept-Encoding`** | Edge serves Gzip bytes to a client that requested uncompressed/Brotli | Always emit `Vary: Accept-Encoding` on compressed cacheable responses. |

---

## 4. Multi-Language Implementation: Edge Cache-Tagging

### Go (`net/http`)
Production handler setting Surrogate-Keys and multi-tier cache controls:

```go
package main

import (
	"encoding/json"
	"net/http"
)

type Product struct {
	ID       string  `json:"id"`
	Name     string  `json:"name"`
	Price    float64 `json:"price"`
	Category string  `json:"category"`
}

func productHandler(w http.ResponseWriter, r *http.Request) {
	// 1. Browser caches for 60s, CDN edge caches for 24 hours
	w.Header().Set("Cache-Control", "public, max-age=60")
	w.Header().Set("CDN-Cache-Control", "max-age=86400, stale-while-revalidate=300")

	// 2. Surrogate Keys for surgical, atomic cache purging via CDN API
	// Tagged by product ID, category, and global catalog tag
	w.Header().Set("Cache-Tag", "product-42 category-electronics store-us")
	w.Header().Set("Surrogate-Key", "product-42 category-electronics store-us") // Fastly convention

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(Product{
		ID:       "prod_42",
		Name:     "Wireless Noise-Canceling Headphones",
		Price:    299.99,
		Category: "electronics",
	})
}

func main() {
	http.HandleFunc("/api/products/42", productHandler)
	http.ListenAndServe(":8080", nil)
}
```

### Node.js / Express (Cache-Tag Middleware)
```typescript
import express, { Request, Response } from 'express';

const app = express();

function edgeCache(tags: string[], browserTtl = 60, cdnTtl = 86400) {
  return (req: Request, res: Response, next: () => void) => {
    res.setHeader('Cache-Control', `public, max-age=${browserTtl}`);
    res.setHeader('CDN-Cache-Control', `max-age=${cdnTtl}, stale-while-revalidate=60`);
    res.setHeader('Cache-Tag', tags.join(' '));
    res.setHeader('Surrogate-Key', tags.join(' '));
    next();
  };
}

app.get('/catalog/:category', edgeCache(['catalog', 'category-appliances']), (req, res) => {
  res.json({
    category: req.params.category,
    items: ['Blender', 'Toaster', 'Microwave']
  });
});

app.listen(3000);
```

### Python (FastAPI with Cache-Tags & Stale-If-Error)
```python
from fastapi import FastAPI, Response

app = FastAPI()

@app.get("/api/v1/articles/{article_id}")
async def get_article(article_id: str, response: Response):
    # Short browser TTL, long CDN edge TTL, protect origin with stale-if-error
    response.headers["Cache-Control"] = "public, max-age=120"
    response.headers["CDN-Cache-Control"] = "max-age=604800, stale-while-revalidate=60, stale-if-error=86400"
    
    # Associate article with its specific ID and general news tag
    response.headers["Cache-Tag"] = f"article-{article_id} global-news"
    
    return {
        "article_id": article_id,
        "title": "Edge Caching at Scale",
        "content": "Deep dive into Anycast PoPs and Surrogate Keys."
    }
```

---

## 5. Practical Hands-On Exercises

### Exercise 1: Inspect CDN Edge Status Headers Live
Query popular web endpoints and inspect whether they hit edge cache:

```bash
# 1. Inspect Cloudflare Edge response
curl -s -I https://cdnjs.cloudflare.com/ajax/libs/jquery/3.6.0/jquery.min.js | grep -iE "(cf-cache-status|age:|cache-control)"

# 2. Inspect AWS CloudFront Edge response
curl -s -I https://aws.amazon.com/ | grep -iE "(x-cache|age:|cache-control)"
```
**Look for:**
* `cf-cache-status: HIT`
* `x-cache: Hit from cloudfront`
* `age: 18420` (Served directly from memory)

### Exercise 2: Observe Anycast IP Addressing
Run DNS resolution on a CDN-managed hostname to verify that it resolves to local edge IPs:

```bash
nslookup cdnjs.cloudflare.com
```
**Notice:** The returned IP addresses belong to Cloudflare's Anycast network and terminate at the datacenter geographically closest to your physical location.

---

## Practice Labs & Active Recall

> [!exercise]
> **Guided Lab 1: Multi-Tier Cache Header & Tag Design**
>
> **Inputs:** You run a global e-commerce product page `GET /api/products/42` (category `electronics`, brand `sony`).
> Requirements:
> - Browsers must revalidate within 60 seconds so price drops appear quickly after a purge.
> - Edge PoPs should cache for 24 hours (`86400` s), serve stale for 5 minutes while revalidating in the background, and serve stale for 24 hours if the origin returns `5xx`.
> - A single API call must be able to purge all `sony` products across all PoPs.
>
> **Expected Output:** The exact HTTP response headers.
>
> <details>
> <summary><strong>Solution</strong></summary>
>
> ```http
> Cache-Control: public, max-age=60
> CDN-Cache-Control: max-age=86400, stale-while-revalidate=300, stale-if-error=86400
> Cache-Tag: product-42 category-electronics brand-sony
> Vary: Accept-Encoding
> ```
> When Sony updates pricing, a single `PURGE tag: brand-sony` invalidates every Sony product page globally in <150 ms, and browsers pick up the fresh price within 60 seconds.
> </details>

> [!exercise]
> **Guided Lab 2: Edge Cache Key Normalization**
>
> **Inputs:** Incoming requests to your CDN:
> 1. `GET /shoes/runner-pro?utm_source=ig&fbclid=xyz123&size=10`
> 2. `GET /shoes/runner-pro?utm_source=google&gclid=abc999&size=10`
> 3. `GET /shoes/runner-pro?size=11`
>
> **Expected Output:** Which requests should share the **same** normalized CDN cache key, and which query parameter **must** stay in the cache key?
>
> <details>
> <summary><strong>Solution</strong></summary>
>
> - **Strip:** `utm_source`, `fbclid`, `gclid` (marketing tracking params that do not change the page content).
> - **Keep:** `size` (application state that changes availability/variant pricing).
> - **Result:** Requests 1 and 2 normalize to `/shoes/runner-pro?size=10` (100% cache hit sharing), while Request 3 maps to `/shoes/runner-pro?size=11`.
> </details>

> [!exercise]
> **Spot the Bug: Personalized Data Cached at Public Edge + Missing Vary**
>
> Inspect this Express middleware on `/api/v1/account/dashboard`:
> ```typescript
> app.get('/api/v1/account/dashboard', (req, res) => {
>   res.setHeader('Cache-Control', 'public, max-age=3600');
>   res.setHeader('CDN-Cache-Control', 'max-age=86400');
>   res.json({
>     userId: req.user.id,
>     email: req.user.email,
>     balanceCents: req.user.balanceCents,
>   });
> });
> ```
> Identify the **catastrophic security bug** and the **correct headers** for user-private API responses.
>
> <details>
> <summary><strong>Fix</strong></summary>
>
> **Bug:** Setting `Cache-Control: public` and `CDN-Cache-Control: max-age=86400` on an authenticated, user-specific endpoint tells the CDN edge to cache User A's private dashboard (email, balance) and serve it to User B, User C, and every other visitor!
>
> **Fix:** Authenticated, user-private endpoints must **never** be cached in shared CDN PoPs:
> ```typescript
> res.setHeader('Cache-Control', 'private, no-store');
> ```
> Reserve `public` + `CDN-Cache-Control` strictly for non-personalized, public catalog/content endpoints.
> </details>

### What Breaks at 10x Scale? & Trace

* **At 1x (5,000 RPM, 5 regional PoPs, no Shield):** A cache purge triggers 5 simultaneous origin misses—your Postgres pool handles it without noticing.
* **At 10x (500,000 RPM, 280 global PoPs, no Shield):** A "Purge All" or TTL expiration causes 280 edge PoPs to miss at the exact same millisecond. All 280 PoPs open concurrent origin requests, exhausting the DB connection pool and cascading into global `504 Gateway Timeout` errors.
* **Request Trace (With Origin Shield + `stale-while-revalidate`):**
  1. Tokyo, London, and Sydney PoPs all miss `/api/products/42` simultaneously.
  2. All three forward to the **Virginia Origin Shield** instead of your origin.
  3. The Origin Shield deduplicates (singleflights) the 3 misses into **1** request to Origin + Postgres.
  4. Origin responds once; Shield caches it and fans it back to Tokyo, London, and Sydney.
  5. Subsequent TTL expirations serve the stale edge copy in ~5 ms while refreshing asynchronously in the background (`stale-while-revalidate`).

### When to Use vs. When NOT to Use

| CDN Pattern | When to Use | When NOT to Use |
| :--- | :--- | :--- |
| **`CDN-Cache-Control: max-age=86400`** | Public product catalogs, articles, static assets | Authenticated user dashboards or PII endpoints |
| **Origin Shielding** | Global traffic across dozens/hundreds of PoPs | Single-region internal APIs with no CDN |
| **`Cache-Tag` / `Surrogate-Key`** | E-commerce/CMS pages grouped by brand, category, or author | Unique 1-off URLs that never need batch invalidation |
| **`stale-if-error=86400`** | Read-heavy public pages where slightly stale data beats a `504` outage | Real-time stock quotes, bank balances, or inventory locks |
| **Query String Stripping** | Marketing/ad landing pages with `utm_*`, `fbclid`, `gclid` | Pagination (`?page=2`), search (`?q=...`), or variant filters |

### Explain Out Loud in 60s

<details>
<summary><strong>Prompt 1: Why should browser `max-age` be short (60s) when `CDN-Cache-Control` is long (24h)?</strong></summary>

When you purge a CDN, you only clear the CDN's edge PoPs—you have zero control over files already sitting on a user's local browser disk cache. If `max-age=86400`, users who loaded the page 10 minutes ago will keep seeing stale or broken content for 24 hours. By setting `Cache-Control: public, max-age=60` and `CDN-Cache-Control: max-age=86400`, the edge still shields your origin for 24 hours, but any purge propagates to end-user browsers within 60 seconds.
</details>

<details>
<summary><strong>Prompt 2: How does Origin Shielding prevent a global cache stampede?</strong></summary>

Without an Origin Shield, a cache purge or simultaneous TTL expiration across 280 global PoPs sends 280 concurrent requests straight to your origin database at the exact same millisecond. An Origin Shield designates one central PoP as an intermediate tier: all 280 edge PoPs route misses through the Shield, which collapses concurrent misses for the same key into a single origin request (singleflight) and fans the response back out.
</details>

<details>
<summary><strong>Prompt 3: Why do marketing query parameters (`utm_source`, `gclid`) destroy CDN hit rates?</strong></summary>

By default, CDNs use the full URL including the query string as the cache key. Paid ad platforms append unique per-click tracking IDs (`gclid=tok_101`, `gclid=tok_102`) to every visitor's URL, making every request look like a brand-new cache key and dropping hit rates from ~95% to ~2%. Stripping tracking parameters at the edge before cache lookup restores normal cache sharing.
</details>

---

## 6. Operational Validation Checkpoint

<details>
<summary><strong>Question 1: Browser TTL vs. CDN Edge TTL Separation</strong></summary>

**Scenario:** A company configures:
`Cache-Control: public, max-age=86400`
A typo is published on the home page. The DevOps engineer logs into Cloudflare and executes an immediate "Purge All Cache". 

However, users who visited the page 10 minutes ago continue seeing the typo for the next 24 hours. Why did purging the CDN fail to fix their browsers?

**Answer:**
**Because `max-age=86400` instructed user browsers to store the file in their local hard drive cache for 24 hours.**

When a user revisits the page, their browser reads the file directly from local disk without ever sending a network packet to Cloudflare. Purging the CDN edge only purges the CDN's servers—it has **zero control over private client browser caches**. 

**The Fix:** Use `Cache-Control: public, max-age=60` (short 1-minute browser cache) paired with `CDN-Cache-Control: max-age=86400` (long 24-hour CDN cache). When you purge the CDN, browser caches expire in under 60 seconds.
</details>

<details>
<summary><strong>Question 2: Surrogate Key (Cache-Tag) Invalidation</strong></summary>

**Scenario:** An e-commerce store has 200,000 product pages. A single brand ("Acme Corp") changes its corporate logo and pricing rules across 15,000 products. 

Why is purging by Cache-Tag (`Cache-Tag: brand-acme`) vastly superior to issuing 15,000 individual URL purge API calls?

**Answer:**
1. **Rate Limits & Latency:** CDN APIs limit URL purges to a few hundred per second; submitting 15,000 individual URLs takes minutes to execute and risks API throttling. A single tag purge (`PURGE tag: brand-acme`) is a single $O(1)$ control-plane message.
2. **Atomicity:** Purging by tag invalidates all 15,000 pages instantaneously and atomically across all 300 global PoPs within milliseconds.
3. **Completeness:** Tagging handles multiple variants (paginated lists, search results, category pages, currency views) that contain Acme products without needing to know every dynamic URL permutation.
</details>

<details>
<summary><strong>Question 3: The Role of Anycast BGP Routing</strong></summary>

**Scenario:** What is Anycast routing, and how does it prevent a DDoS attack from overwhelming a central backend origin?

**Answer:**
**Anycast assigns the exact same public IP address to hundreds of CDN data centers across the globe.**

Using BGP (Border Gateway Protocol), internet service providers route packets to the topologically closest data center announcing that IP. 

During a DDoS attack originating from 1,000,000 compromised botnet devices worldwide, the malicious traffic does not converge on a single server. Instead, it is distributed and absorbed locally across hundreds of edge PoPs (e.g. Frankfurt absorbs European bots, Tokyo absorbs Asian bots). The attack is neutralized at the edge before any packets reach the central backend origin.
</details>

---

## Interview questions

> [!interview]
> **How do you configure HTTP headers so a CDN caches a page for 24 hours, yet users see updates within 60 seconds of a purge?**  
> Separate browser and edge TTLs using `Cache-Control: public, max-age=60` and `CDN-Cache-Control: max-age=86400` (or `s-maxage=86400`). Purging the CDN clears edge PoPs immediately, and browsers only hold their local copy for 60 seconds.

> [!interview]
> **What is Origin Shielding and why does it matter during a global cache purge?**  
> Origin Shielding places a single designated PoP between all edge PoPs and your origin. When hundreds of edge PoPs miss simultaneously after a purge, they route to the Shield, which collapses concurrent misses for the same key into a single origin request instead of 300 parallel DB queries.

> [!interview]
> **Why would a CDN hit rate suddenly drop from 95% to 2% during a paid marketing campaign, and how do you fix it?**  
> Paid ad links append unique per-click query parameters (`gclid`, `fbclid`, `utm_campaign`). Because CDNs include the full query string in the cache key by default, every click misses cache. Fix it by normalizing the cache key at the edge (stripping tracking parameters while preserving functional query params like `?page=2`).

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question CDN & Edge Caching Quiz](/practice/quizzes/backend-rr-cdn-and-edge-caching/).

<details>
<summary><strong>1. Which header directs only the CDN edge without affecting browser cache lifetime?</strong></summary>

`CDN-Cache-Control` (RFC 9213) or `s-maxage` inside `Cache-Control` (browsers ignore `s-maxage` and follow `max-age`).
</details>

<details>
<summary><strong>2. What does `stale-if-error=86400` do when your origin returns `502` or `504`?</strong></summary>

It instructs the CDN edge to serve the last cached copy for up to 24 hours instead of passing the `5xx` error page to users.
</details>

<details>
<summary><strong>3. Why is `Cache-Tag: brand-acme` better than 15,000 individual URL purge calls?</strong></summary>

It executes as a single `O(1)` atomic control-plane operation across all global PoPs in <150 ms, avoiding API rate limits and covering all URL variants.
</details>

<details>
<summary><strong>4. What does `Age: 342` in a CDN response header tell you?</strong></summary>

The response was generated 342 seconds ago and is being served from the edge cache rather than freshly from the origin.
</details>

<details>
<summary><strong>5. How does Anycast BGP routing help absorb a global DDoS attack?</strong></summary>

Hundreds of edge PoPs announce the same public IP via BGP, so botnet traffic is routed to and absorbed by the nearest regional PoP instead of converging on one origin server.
</details>

<details>
<summary><strong>6. What happens if you forget `Vary: Accept-Encoding` on compressed cacheable responses?</strong></summary>

The edge may cache a Gzip-compressed body and serve raw Gzip bytes to a client that requested Brotli or uncompressed content.
</details>

---

> [!cheatsheet] CDN & Edge Caching — Master Cheat Sheet
> ### 1. Multi-Tier Cache Headers
> - **Browser TTL:** `Cache-Control: public, max-age=60`
> - **Edge TTL:** `CDN-Cache-Control: max-age=86400, stale-while-revalidate=60, stale-if-error=86400`
> - **Surgical Purge:** `Cache-Tag: product-42 brand-sony` (or `Surrogate-Key`)
> - **Private/Auth Endpoints:** Always `Cache-Control: private, no-store`
>
> ### 2. Scale & Resilience Mechanics
> - **Anycast BGP:** Same IP announced globally; routes users to nearest PoP (<10 ms) & distributes DDoS load.
> - **Origin Shield:** Singleflight deduplication tier that turns 300 concurrent PoP misses into 1 origin query.
> - **Query Normalization:** Strip `utm_*`, `fbclid`, `gclid` at the edge before cache key hashing.
>
> ### 3. Production Checklist
> - [ ] Keep browser `max-age` short when using long `CDN-Cache-Control`
> - [ ] Enable Origin Shield + `stale-while-revalidate` + `stale-if-error`
> - [ ] Strip marketing tracking params from CDN cache keys
> - [ ] Emit `Vary: Accept-Encoding` on compressed cacheable responses

---

## Free PDF Notes

Download these notes as a printable PDF, with every diagram and interview question: [SD-B-018: CDNs Explained](https://backendroadmap.com/notes/system-design/SD-B-018.pdf). Each section in one file: [Phase 2, Networking (PDF)](https://backendroadmap.com/notes/system-design/Phase2_Networking_Notes.pdf).

---

## Next Step

Now that you have mastered CDNs, Anycast routing, and edge cache management, proceed to **[13-capstone-project](../13-capstone-project/README.md)** to build and validate the production-grade HTTP Request-Response engine synthesizing all 12 modules.
