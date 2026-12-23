# Module 04: Aggregations & Fuzzy Search Engine Architecture

<!-- hero: hld -->
**Track 07: Search with Elasticsearch · Lesson 5 of 8** · Prerequisites: [Module 01: Indexes and Mappings](../01-indexes-and-mappings/README.md), [Module 02: Basic and Full-Text Search](../02-basic-and-full-text-search/README.md)

> [!sixty]
> 1. **Aggregations read columnar Doc Values, not the inverted index.** Bucket (`terms`, `range`, `date_histogram`) and metric (`avg`, `stats`) aggregations scan on-disk Doc Values on `keyword`/numeric fields—never `text`.
> 2. **Use `cardinality` (HyperLogLog++), not `terms`, to count unique IDs.** Running `terms` with `size: 1000000` on 48M UUIDs instantiates millions of heap buckets and triggers Stop-the-World GC crashes; `cardinality` uses `<5 KB` per query with `<1%` error.
> 3. **Raise `shard_size` to fix distributed top-N count skew.** Each shard returns only its local top `shard_size` buckets before merging; increasing `shard_size` prevents low-rank terms on individual shards from being undercounted.
> 4. **Use `post_filter` or `global` to keep facet sidebars populated.** `post_filter` filters hits *after* aggregations run, so selecting `"Nike"` still shows counts for `"Adidas"` and `"Brooks"` in the sidebar.
> 5. **Tame fuzzy expansion with `fuzziness: "AUTO"` and `prefix_length: 2`.** Unbounded `fuzziness: 2` on 3-letter words like `"cat"` matches `"car"`, `"bat"`, and `"hat"`; `AUTO` + `prefix_length: 2` + `max_expansions: 50` keeps Levenshtein automata fast and accurate.

> [!TIP]
> **Golden Rule of Aggregations & Fuzzy Matching**: Aggregations execute on **Doc Values** (columnar on-disk storage), completely bypassing the inverted index. Never execute bucket aggregations on high-cardinality fields without setting **`shard_size`** to eliminate distributed count-merge skew. In typo-tolerant search, always use **`fuzziness: "AUTO"`** with a non-zero **`prefix_length`** (e.g., 2) to prevent combinatorial query expansion storms.

## Roadmap

Modern search UIs pair typo-tolerant queries with live faceted sidebars and real-time analytics—features that can silently exhaust JVM heap or return skewed counts if misconfigured.

After this lecture you will be able to:
- Design nested **Bucket** (`terms`, `range`, `date_histogram`) and **Metric** (`avg`, `stats`, `cardinality`, `percentiles`) aggregation trees over Doc Values.
- Prevent high-cardinality `terms` OOM crashes using `cardinality` (HyperLogLog++), circuit breakers, and `shard_size` tuning.
- Implement `post_filter` and `global` aggregations so facet sidebars stay accurate even when users apply filters or get 0 hits.
- Configure Damerau-Levenshtein fuzzy search safely with `fuzziness: "AUTO"`, `prefix_length`, and `max_expansions`.

> [!key]
> Columnar Doc Values make faceted analytics sub-second, provided you bound `terms` cardinality, tune `shard_size`, and constrain fuzzy Levenshtein expansion with `AUTO` and `prefix_length`.

---

## 1. Visual Mental Models & The Analytics Pipeline

Elasticsearch operates simultaneously as a full-text search engine and an ultra-fast distributed analytics engine. The analytics capability is powered by **Aggregations**, while typo tolerance is governed by **Levenshtein Automata**.

### 1.1 The Nested Aggregation Tree

Aggregations partition documents into **Buckets** (sets of documents) and compute **Metrics** (mathematical summaries) over each bucket. Buckets can be recursively nested to compute multi-dimensional metrics in a single pass:

> [!model]
> Think of **Aggregations** like a **SQL `GROUP BY` running on a columnar Parquet file** (Doc Values) in a single pass, and **Fuzzy Search** like a **spellchecker limited by a Levenshtein edit budget** (`AUTO`: 0 edits for $<3$ chars, 1 for $3-5$, 2 for $>5$) anchored by `prefix_length`.

> [!pitfall]
> **Running `terms` with a huge `size` on high-cardinality UUIDs or setting `fuzziness: 2` on short words.** Enumerating 1M `user_id.keyword` buckets in JVM heap triggers 45-second Stop-the-World GC pauses and cluster eviction (use `cardinality` instead), while `fuzziness: 2` on `"cat"` expands into `"car"`, `"bat"`, `"hat"`, and `"can"`.

```mermaid
flowchart TD
    Root["Matching Documents"] --> B_Brand["Bucket: terms('brand.keyword')"]
    
    B_Brand --> B1["Bucket: 'Nike'<br/>(doc_count: 140)"]
    B_Brand --> B2["Bucket: 'Adidas'<br/>(doc_count: 95)"]
    
    B1 --> M1["Metrics:<br/>avg(price) = $118.50<br/>stats(stock) = 2..80"]
    B2 --> M2["Metrics:<br/>avg(price) = $94.20<br/>stats(stock) = 0..45"]

    style Root fill:#eceff1,stroke:#607d8b,stroke-width:2px
    style B_Brand fill:#e1f5fe,stroke:#0288d1,stroke-width:2px
    style B1 fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px
    style B2 fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px
    style M1 fill:#fff3e0,stroke:#e65100,stroke-width:2px
    style M2 fill:#fff3e0,stroke:#e65100,stroke-width:2px
```

---

### 1.2 Damerau-Levenshtein Edit Distance in Fuzzy Search

Typo tolerance computes the minimum number of single-character operations required to transform string $A$ into string $B$:

```mermaid
flowchart TD
    Input["User Query: 'runing'"]
    
    subgraph Operations["Damerau-Levenshtein Ops (Distance = 1)"]
        direction LR
        Op1["Insert: +'n' -> 'running'<br/>Delete: -'u' -> 'rning'"]
        Op2["Sub: 'r'->'t' -> 'tuning'<br/>Swap: 'ru'->'ur' -> 'urning'"]
    end

    Target["Inverted Index Term: 'running'"]

    Input --> Op1 --> Target

    style Input fill:#ffebee,stroke:#c62828,stroke-width:2px
    style Operations fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px
    style Target fill:#e1f5fe,stroke:#0288d1,stroke-width:2px
```

---

### 1.3 Distributed Top-N Merge Skew & The `shard_size` Solution

When aggregating on a sharded cluster, each shard computes its local top $N$ buckets and transmits them to the coordinating node. If a low-frequency term is ranked 11th on Shard 1 and 1st on Shard 2, setting `size: 10` causes Shard 1 to drop the term, causing count errors.

```mermaid
sequenceDiagram
    autonumber
    participant Coord as Coordinating Node (size: 5)
    participant S1 as Shard 1
    participant S2 as Shard 2

    Coord->>S1: Aggregate by Brand (Top 5)
    Coord->>S2: Aggregate by Brand (Top 5)
    Note over S1: Brooks=55 ranked 6th -> dropped!
    S1-->>Coord: Top 5 (Omits Brooks)
    Note over S2: Brooks=95 ranked 1st
    S2-->>Coord: Top 5 (Brooks=95)
    Note over Coord: Sum Brooks: 0+95=95 (Actual: 150!)<br/>FIX: Set shard_size: 20
```

---

## 2. Taxonomic Reference Grids

### 2.1 Bucket vs. Metric Aggregations Matrix

| Aggregation Family | Category | Key Aggregations | Distributed Execution Profile | Ideal Use Case |
| :--- | :--- | :--- | :--- | :--- |
| **Bucket Aggregations** | Partitioning | `terms`, `range`, `date_histogram`, `filter` | Builds document sets based on field values | Faceted navigation, time-series metrics |
| **Metric Aggregations** | Numeric Reductions | `avg`, `sum`, `min`, `max`, `stats`, `extended_stats` | Single number computed per bucket | Revenue totals, average prices |
| **Approximate Metrics** | Probabilistic Data Structures | `cardinality` (HyperLogLog++), `percentiles` (T-Digest) | $\mathcal{O}(1)$ memory regardless of document count | Unique visitor counts, p99 API latency tracking |
| **Pipeline Aggregations** | Meta-Calculations | `derivative`, `moving_fn`, `cumulative_sum` | Runs on the outputs of other aggregations | Daily growth rate, 7-day moving averages |

### 2.2 Fuzzy Query Parameters Matrix

| Parameter | Default Value | Recommended Setting | Operational Mechanism | Failure Mode if Misconfigured |
| :--- | :--- | :--- | :--- | :--- |
| **`fuzziness`** | `AUTO` | `AUTO` (or `1`) | Max edit distance (0 for length $<3$, 1 for $3-5$, 2 for $>5$) | Setting `fuzziness: 2` on short words (`cat` matches `car`, `bat`, `hat`) |
| **`prefix_length`** | `0` | **`2`** | Number of initial characters that must match exactly | Setting `0` forces search across entire alphabet of term prefixes |
| **`max_expansions`** | `50` | `20–50` | Max number of candidate terms generated in Lucene automaton | High value ($>500$) triggers catastrophic query expansion latency |
| **`transpositions`** | `true` | `true` | Allows character swaps (`ab` $\rightarrow$ `ba`) as distance 1 | Setting `false` treats swap as 2 operations (delete + insert) |

---

## 3. Production War Stories: Incident Post-Mortem

### The $1.3M Facet Explosion: How a Terms Aggregation on User UUIDs Brought Down the Analytics Fleet

```
SEVERITY LEVEL: SEV-1 (Fleet-Wide Out-of-Memory Outage)
DETECTION TIME: 5 Minutes
RECOVERY TIME: 140 Minutes
FINANCIAL PENALTY: $1,300,000 in missed analytics SLAs and lost revenue
```

#### Incident Background
An enterprise B2B SaaS platform provided real-time dashboard analytics over 150 million user activity logs. The analytics backend was powered by an 8-node Elasticsearch cluster, with each node allocated 32 GB of RAM (16 GB JVM Heap).

#### What Happened
A product engineer added a "User Breakdown" widget to the admin dashboard. The widget queried:
```json
{
  "size": 0,
  "aggs": {
    "unique_users": {
      "terms": {
        "field": "user_id.keyword",
        "size": 1000000
      }
    }
  }
}
```
The `user_id.keyword` field contained **48,000,000 unique UUID values**. When the query arrived, every data node began instantiating in-memory bucket structures for hundreds of thousands of distinct string keys simultaneously. Within 12 seconds, JVM Garbage Collection paused for 45 seconds (Stop-the-World pause). Master heartbeats dropped, nodes were evicted from the cluster, and all 8 nodes entered a cyclic crash loop.

```mermaid
sequenceDiagram
    autonumber
    participant App as Dashboard / Gateway
    participant Node1 as Data Node 1 (16GB)
    participant Cluster as Master & Node 2

    App->>Node1: terms(user_id.keyword, size: 1,000,000)
    Note over Node1: 48M UUIDs -> 1M buckets -> 99.8% Heap (42s GC!)
    Cluster->>Node1: Master ping?
    Node1--xCluster: No response (GC pause) -> Evicted!
    Cluster-->>Cluster: Node 2 inherits shards -> OOM Crash!
    Node1-->>App: HTTP 504 (Total Fleet Outage)
```

#### Root Cause Analysis
1. **Unbounded High-Cardinality Terms Aggregation**: Running `terms` aggregations on unique entity identifiers (UUIDs, transaction IDs) forces Elasticsearch to instantiate millions of bucket objects in memory.
2. **Absence of Cardinality HyperLogLog++**: The engineer intended to count unique users, but used a heavy `terms` bucket enumeration instead of the lightweight `cardinality` aggregation.
3. **Missing Circuit Breaker Guard**: The cluster lacked parent circuit breaker thresholds to cancel runaway aggregation queries before JVM heap exhaustion.

#### The Architectural Hardening
1. **Replacement with `cardinality` (HyperLogLog++)**: Replaced the `terms` aggregation with `cardinality`:
   ```json
   { "aggs": { "distinct_users": { "cardinality": { "field": "user_id.keyword" } } } }
   ```
   HyperLogLog++ computes the distinct count with a configurable memory footprint of less than **5 KB** per query with an accuracy error under $1\%$.
2. **Enforced Circuit Breakers**:
   Configured strict memory breakers in `elasticsearch.yml`:
   `indices.breaker.total.use_real_memory: true`
   `indices.breaker.total.limit: 70%`
   Queries that exceed 70% heap memory are immediately aborted with a clean HTTP 429 error rather than crashing the JVM.
3. **API Query Gatekeeping**: Enforced a hard limit on the API gateway restricting `terms.size` to a maximum of 100 for all client-facing requests.

---

## 4. Multi-Language Production Implementations

Below are four enterprise implementations demonstrating multi-bucket aggregations, metric sub-aggregations, and auto-fuzzy text matching.

### 4.1 Go: Faceted Aggregations with Sub-Metrics and Auto-Fuzzy Search

```go
package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/elastic/go-elasticsearch/v8"
	"github.com/elastic/go-elasticsearch/v8/esapi"
)

type FacetResult struct {
	BrandName string  `json:"brand"`
	DocCount  int64   `json:"count"`
	AvgPrice  float64 `json:"avg_price"`
}

type AggregationService struct {
	es *elasticsearch.Client
}

func NewAggregationService(client *elasticsearch.Client) *AggregationService {
	return &AggregationService{es: client}
}

// GetCatalogFacets retrieves brand counts and average prices with typo-tolerant filtering.
func (as *AggregationService) GetCatalogFacets(ctx context.Context, indexName, queryText string) ([]FacetResult, error) {
	queryBody := map[string]any{
		// 1. Size 0: Do NOT return raw document hits, only computed aggregations!
		"size": 0,
		"query": map[string]any{
			"match": map[string]any{
				"title": map[string]any{
					"query":         queryText,
					"fuzziness":     "AUTO", // Dynamic Levenshtein distance
					"prefix_length": 2,      // First 2 chars must match exactly
				},
			},
		},
		"aggs": map[string]any{
			"brands": map[string]any{
				"terms": map[string]any{
					"field":      "brand.keyword",
					"size":       10, // Top 10 brands
					"shard_size": 25, // Prevent distributed count skew across shards!
				},
				"aggs": map[string]any{
					"average_price": map[string]any{
						"avg": map[string]any{
							"field": "price",
						},
					},
				},
			},
		},
	}

	payload, err := json.Marshal(queryBody)
	if err != nil {
		return nil, err
	}

	req := esapi.SearchRequest{
		Index: []string{indexName},
		Body:  bytes.NewReader(payload),
	}

	res, err := req.Do(ctx, as.es)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()

	if res.IsError() {
		return nil, fmt.Errorf("aggregation error status code: %d", res.StatusCode)
	}

	var esResponse struct {
		Aggregations struct {
			Brands struct {
				Buckets []struct {
					Key          string `json:"key"`
					DocCount     int64  `json:"doc_count"`
					AveragePrice struct {
						Value float64 `json:"value"`
					} `json:"average_price"`
				} `json:"buckets"`
			} `json:"brands"`
		} `json:"aggregations"`
	}

	if err := json.NewDecoder(res.Body).Decode(&esResponse); err != nil {
		return nil, err
	}

	results := make([]FacetResult, 0, len(esResponse.Aggregations.Brands.Buckets))
	for _, b := range esResponse.Aggregations.Brands.Buckets {
		results = append(results, FacetResult{
			BrandName: b.Key,
			DocCount:  b.DocCount,
			AvgPrice:  b.AveragePrice.Value,
		})
	}

	return results, nil
}

func main() {
	client, err := elasticsearch.NewDefaultClient()
	if err != nil {
		panic(err)
	}

	service := NewAggregationService(client)
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	// Query with deliberate typo "runing" -> AUTO fuzziness resolves to "running"
	facets, err := service.GetCatalogFacets(ctx, "products", "runing shoes")
	if err != nil {
		fmt.Printf("Facet query note: %v (Ensure local ES is up)\n", err)
		return
	}

	fmt.Printf("[Aggregations] Retrieved %d brand facets:\n", len(facets))
	for _, f := range facets {
		fmt.Printf(" - %s: %d items (Avg: $%.2f)\n", f.BrandName, f.DocCount, f.AvgPrice)
	}
}
```

---

### 4.2 TypeScript: E-Commerce Faceted Sidebar Generator (`size: 0`)

```typescript
import { Client } from "@elastic/elasticsearch";

export interface FacetBucket {
  category: string;
  count: number;
}

export class FacetService {
  constructor(private client: Client) {}

  public async getProductFacets(searchTerm: string): Promise<FacetBucket[]> {
    const response = await this.client.search({
      index: "ecommerce_catalog",
      body: {
        size: 0, // Zero document payload overhead
        query: {
          match: {
            name: {
              query: searchTerm,
              fuzziness: "AUTO",
              prefix_length: 2,
            },
          },
        },
        aggs: {
          categories: {
            terms: {
              field: "category.keyword",
              size: 20,
              shard_size: 50, // Eliminate shard-merge skew
            },
          },
          price_stats: {
            stats: {
              field: "price",
            },
          },
        },
      },
    });

    const buckets = (response.aggregations as any)?.categories?.buckets ?? [];
    return buckets.map((b: any) => ({
      category: b.key,
      count: b.doc_count,
    }));
  }
}
```

---

### 4.3 Python: Date Histogram Aggregation with Distinct User Cardinality

```python
from typing import Dict, List
from elasticsearch import Elasticsearch


class AnalyticsAggregator:
    def __init__(self, es: Elasticsearch):
        self.es = es

    def get_hourly_traffic_and_unique_users(self, index_name: str) -> List[Dict]:
        """
        Executes a date_histogram bucket aggregation with a nested HyperLogLog++ cardinality metric.
        """
        query_body = {
            "size": 0,
            "aggs": {
                "events_over_time": {
                    "date_histogram": {
                        "field": "timestamp",
                        "calendar_interval": "1h",
                    },
                    "aggs": {
                        # HyperLogLog++: <5KB memory, zero heap explosion!
                        "distinct_visitors": {
                            "cardinality": {
                                "field": "user_id.keyword",
                                "precision_threshold": 4000,
                            }
                        }
                    },
                }
            },
        }

        response = self.es.search(index=index_name, body=query_body)
        buckets = response["aggregations"]["events_over_time"]["buckets"]

        return [
            {
                "time": b["key_as_string"],
                "total_events": b["doc_count"],
                "unique_users": b["distinct_visitors"]["value"],
            }
            for b in buckets
        ]
```

---

### 4.4 C#: Strongly Typed Multi-Aggregation Engine via NEST

```csharp
using System.Collections.Generic;
using System.Threading.Tasks;
using Elastic.Clients.Elasticsearch;
using Elastic.Clients.Elasticsearch.Aggregations;

namespace Architecture.Search.Aggregations
{
    public record FacetItem(string Brand, long Count, double? AveragePrice);

    public class CatalogAnalyticsEngine
    {
        private readonly ElasticsearchClient _client;

        public CatalogAnalyticsEngine(ElasticsearchClient client)
        {
            _client = client;
        }

        public async Task<List<FacetItem>> ComputeBrandFacetsAsync(string queryTerm)
        {
            var searchResponse = await _client.SearchAsync<object>(s => s
                .Index("products")
                .Size(0)
                .Query(q => q
                    .Match(m => m
                        .Field("title")
                        .Query(queryTerm)
                        .Fuzziness(new Fuzziness("AUTO"))
                    )
                )
                .Aggregations(a => a
                    .Add("brands", agg => agg
                        .Terms(t => t
                            .Field("brand.keyword")
                            .Size(10)
                        )
                        .Aggregations(sub => sub
                            .Add("avg_price", sa => sa.Average(av => av.Field("price")))
                        )
                    )
                )
            );

            var items = new List<FacetItem>();
            var termsBucket = searchResponse.Aggregations.GetStringTerms("brands");

            foreach (var b in termsBucket.Buckets)
            {
                var avg = b.Aggregations.GetAverage("avg_price")?.Value;
                items.Add(new FacetItem(b.Key, b.DocCount, avg));
            }

            return items;
        }
    }
}
```

---

## 5. Practical Hands-On Verification Workflows

### 5.1 CLI Verification of Faceted Aggregation (`size: 0`)

Execute this `curl` command to compute brand aggregation summaries without returning raw hits:

```bash
# Execute aggregation query over products
curl -s -X POST "http://localhost:9200/products/_search" -H "Content-Type: application/json" -d'
{
  "size": 0,
  "aggs": {
    "by_category": {
      "terms": {
        "field": "category.keyword",
        "size": 5
      },
      "aggs": {
        "avg_price": {
          "avg": { "field": "price" }
        }
      }
    }
  }
}'

# Expected Response Structure:
# {
#   "took": 4,
#   "timed_out": false,
#   "hits": { "total": {"value": 1540}, "hits": [] },
#   "aggregations": {
#     "by_category": {
#       "buckets": [
#         { "key": "Footwear", "doc_count": 820, "avg_price": { "value": 124.50 } },
#         { "key": "Apparel", "doc_count": 720, "avg_price": { "value": 45.20 } }
#       ]
#     }
#   }
# }
```

---

## 6. Operational Validation Checkpoints (Scenario Quizzes)

<details>
<summary><strong>Checkpoint 1: The Zero-Hits Facet Trap</strong></summary>

**Scenario**: A user searches for `"waterproof red shoes"`. The search query returns 0 hits. The frontend requests facets for `"brand"` and `"category"`, but all facet counts return empty (`[]`). The product team wants the facet sidebar to continue showing all available catalog brands with `0` counts so users can uncheck filters. How do you resolve this?

<strong>Answer:</strong>
**Global and Post-Filter Aggregations**:
- By default, aggregations run **only over the documents that match the `query` clause**.
- If the query matches 0 documents, standard aggregations evaluate to 0 buckets.
- **Resolution**:
  1. Use a **`global` aggregation**: Escapes the current query context and evaluates over all documents in the entire index.
  2. Use **`post_filter`**:
     - Place text search (`"waterproof red shoes"`) in `query`.
     - Place user-selected facets (e.g., `brand: Nike`) in `post_filter`.
     - Aggregations evaluate *before* the post-filter runs, allowing the facet counts to show what would match if the user switched brands.
</details>

<details>
<summary><strong>Checkpoint 2: The Typo Storm on Short Strings</strong></summary>

**Scenario**: A search bar has fuzzy matching enabled with `fuzziness: 2`. A user types `"cat"`. Search results return documents for `"car"`, `"cab"`, `"bat"`, `"rat"`, `"hat"`, and `"can"`. Users complain that searching for felines returns automotive parts. Why did this happen, and what is the fix?

<strong>Answer:</strong>
**Excessive Edit Distance Relative to Word Length**:
- An edit distance of 2 on a 3-letter word permits changing $\frac{2}{3}$ of the entire term!
- Almost every 3-letter word in the English language is within edit distance 2 of `"cat"`.
- **Resolution**:
  - Use **`fuzziness: "AUTO"`** (which calculates Levenshtein thresholds dynamically: 0 edits for words $<3$ chars, 1 edit for $3-5$ chars, 2 edits only for words $>5$ chars).
  - Configure `"prefix_length": 1` or `2` so that the initial character(s) cannot be substituted.
</details>

<details>
<summary><strong>Checkpoint 3: Shard-Level Aggregation Inaccuracy</strong></summary>

**Scenario**: An index has 10 shards. You run a `terms` aggregation for `size: 10`. The returned count for the #10 brand is reported as `doc_count: 5,420`. However, running a direct count query (`GET /_count?q=brand:BrandX`) returns `7,890`. Why did the aggregation undercount by over 2,400 documents?

<strong>Answer:</strong>
**Distributed Top-N Truncation Skew**:
- When you request `size: 10`, each of the 10 shards evaluates its local documents and returns only its **local top 10** terms to the coordinating node.
- If BrandX was ranked #11 or #12 on 6 of those 10 shards, those 6 shards completely excluded BrandX from their response!
- The coordinating node summed only the counts from the shards where BrandX cracked the top 10.
- **Resolution**:
  - Increase **`shard_size`**: Set `shard_size: 50` or higher.
  - Each shard evaluates and sends its top 50 terms, allowing low-frequency or distributed terms to be merged accurately before final top-10 truncation.
</details>

---

> [!cheatsheet] Aggregations & Fuzzy Search — Master Cheat Sheet
> ### 1. Aggregation Families (Backed by Doc Values)
> - **Bucket:** `terms`, `range`, `date_histogram`, `filter`, `global`.
> - **Metric:** `avg`, `sum`, `min`, `max`, `stats`, `extended_stats`.
> - **Approximate ($\mathcal{O}(1)$ Memory):** `cardinality` (HyperLogLog++), `percentiles` (T-Digest).
> - **Facet UX:** Use `post_filter` so selected facets filter hits *after* sidebar counts are computed.
>
> ### 2. Safe Fuzzy Search Defaults
> - **`fuzziness: "AUTO"`** (0 edits $<3$ chars, 1 edit $3–5$ chars, 2 edits $>5$ chars).
> - **`prefix_length: 2`** (locks first 2 characters to prevent full-alphabet FST expansion).
> - **`max_expansions: 50`** and **`transpositions: true`**.
>
> ### 3. Production Analytics Checklist
> - [ ] Set `shard_size` higher than `size` on `terms` aggregations to prevent top-N merge skew
> - [ ] Use `cardinality` instead of `terms` to count distinct high-cardinality IDs
> - [ ] Enable `indices.breaker.total.use_real_memory: true` (`70%` limit) to abort runaway aggs with HTTP 429
> - [ ] Cap API-exposed `terms.size` (e.g., max `100`)

---

## Interview questions

> [!interview]
> **Why did `terms` aggregation for `size: 10` report `doc_count: 5,420` for BrandX when `GET /_count` shows `7,890` documents?**  
> Each of the index's shards computes only its local top `shard_size` buckets and sends them to the coordinating node. If BrandX ranked #11 or #12 on several shards, those shards dropped BrandX from their local top 10, causing the coordinator to sum only the shards where BrandX made the cut. Increasing `shard_size` (e.g. `50` or `100`) fixes this distributed top-N truncation skew.

> [!interview]
> **How do you count unique `user_id` values across 150 million logs without crashing the JVM heap?**  
> Never run a `terms` aggregation with a large `size` on a high-cardinality UUID field—it allocates millions of heap bucket objects and triggers Stop-the-World GC pauses. Use a **`cardinality`** aggregation, which uses HyperLogLog++ to estimate distinct counts in $\mathcal{O}(1)$ memory (<5 KB per query) with under 1% error, backed by `indices.breaker.total.limit` circuit breakers.

> [!interview]
> **How do you keep an e-commerce facet sidebar showing all brand counts after the user selects `brand: Nike`?**  
> Standard `bool.filter` clauses restrict both the hits and the aggregations. Move the user's selected facet filter into **`post_filter`**, which runs *after* the query and aggregations are evaluated—filtering the returned search hits to Nike while letting the brand aggregation still compute counts for Adidas, Brooks, and other brands.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Aggregations & Fuzzy Search Quiz](/practice/quiz/backend-es-aggregations-and-fuzzy-search/).

<details>
<summary><strong>1. Which on-disk data structure do Elasticsearch aggregations read instead of the inverted index?</strong></summary>

**Doc Values** — a column-oriented on-disk structure built at index time for `keyword`, numeric, date, and boolean fields.
</details>

<details>
<summary><strong>2. What does <code>fuzziness: "AUTO"</code> do for a 2-character, 4-character, and 7-character term?</strong></summary>

0 edits for $<3$ characters, 1 edit for $3–5$ characters, and 2 edits for $>5$ characters.
</details>

<details>
<summary><strong>3. Why should you set <code>prefix_length: 2</code> on fuzzy queries in production?</strong></summary>

It requires the first 2 characters to match exactly, preventing the Levenshtein automaton from expanding across the entire alphabet in the FST term dictionary.
</details>

<details>
<summary><strong>4. Which algorithm powers the <code>cardinality</code> aggregation for $\mathcal{O}(1)$ distinct counting?</strong></summary>

**HyperLogLog++**, which estimates unique counts using fixed, tiny memory (~5 KB) regardless of dataset cardinality.
</details>

<details>
<summary><strong>5. What is the difference between <code>query</code> + <code>post_filter</code> and putting a filter inside <code>bool.filter</code>?</strong></summary>

`bool.filter` runs *before* aggregations (shrinking facet counts), whereas `post_filter` runs *after* aggregations (filtering only the returned hits while preserving facet options).
</details>

<details>
<summary><strong>6. What happens if <code>transpositions: true</code> (default) in a fuzzy query?</strong></summary>

Swapping two adjacent characters (like `"ab"` $\rightarrow$ `"ba"`) counts as **1** Damerau-Levenshtein edit instead of 2 (delete + insert).
</details>

---

## 7. Further Reading & References

- [Elasticsearch Reference: Aggregations Guide](https://www.elastic.co/guide/en/elasticsearch/reference/current/search-aggregations.html) - Complete official reference for bucket and metric aggregations.
- [Elastic Blog: Terms Aggregation Accuracy & shard_size](https://www.elastic.co/blog/terms-aggregation-accuracy) - Understanding distributed top-$N$ count skews.
- [Damerau-Levenshtein Automaton in Apache Lucene](https://lucene.apache.org/core/) - How Lucene achieves high-speed fuzzy search using finite state automata.

---

## Next Steps

Advance to [Module 05: Pagination & Performance Optimization](../05-pagination-and-performance-optimization/README.md) to master Deep Pagination (`from`/`size` vs. `search_after` vs. Point-in-Time PIT) and memory-efficient bulk indexing.
