# Module 07: GraphQL Security, Caching, and Observability

<!-- hero: hld -->
**Track 11: Advanced API Paradigms · Lesson 8 of 13** · Prerequisites: [03-graphql-fundamentals](../03-graphql-fundamentals/README.md), [04-graphql-advanced-patterns](../04-graphql-advanced-patterns/README.md), [06-graphql-errors-nullability-and-partial-results](../06-graphql-errors-nullability-and-partial-results/README.md)

> [!sixty]
> 1. **Depth limits and request-count rate limits are easily bypassed.** Attackers use **alias amplification** (wide shallow queries) and **multiplicative pagination** (`first: 50` nested 3 levels = 125,000 entities) to exhaust databases in under 100 requests.
> 2. **Score complexity multiplicatively before execution.** Multiply child field costs by pagination arguments (`first`/`last`), clamp maximum page sizes, and rate-limit clients by complexity points consumed.
> 3. **APQ is bandwidth optimization, not security.** Standard Automatic Persisted Queries still accept arbitrary query text on cache misses; true allowlisting requires **Registry-Only / Safe-List Mode**.
> 4. **Unlock CDN edge caching with Persisted Queries over `GET`.** Routing registered SHA-256 query hashes via HTTP `GET` with `Cache-Control` headers restores CDN caching.
> 5. **Response caching follows "most restrictive wins."** Including one `maxAge: 10` or `scope: PRIVATE` field caps the entire response's `Cache-Control` header—split volatile fields into separate queries.

## Roadmap

A GraphQL endpoint with depth limits, static field-count limits, and 100 req/min IP rate limiting can still be brought to its knees by 94 completely valid queries.

After this lecture you will be able to:
- Defend GraphQL APIs against **alias bombs**, **multiplicative list bombs**, **batch floods**, and **introspection reconnaissance**.
- Implement **multiplicative query complexity analysis**, alias limits, and pagination clamping in Go, TypeScript, Python, and C#.
- Distinguish **Automatic Persisted Queries (APQ)** from **Registry-Only Safe-Lists** and route `GET` persisted queries through a CDN.
- Design a **three-tier GraphQL caching strategy** (CDN edge, whole-response Redis, entity DataLoader/Redis) without falling into the most-restrictive-wins trap.

> [!key]
> Never protect GraphQL with static depth or request counts alone—enforce multiplicative complexity scoring, clamp pagination arguments, and run Persisted Queries in registry-only mode for both zero-trust security and HTTP `GET` CDN caching.

---

> [!TIP]
> **The Golden Rule of GraphQL Security, Caching, and Observability**  
> Never rely on static depth limits or request-count rate limiting to protect GraphQL endpoints. Attackers bypass depth limits using **alias amplification** and bypass request counting using **multiplicative pagination** (`first: 100`). Enforce **multiplicative complexity scoring** before execution, rate-limit clients by **complexity points consumed**, and deploy **Persisted Queries in registry-only mode** to reduce your public attack surface to zero. To unlock CDN caching on GraphQL, execute persisted queries via HTTP `GET` with explicit `Cache-Control` max-age hints.

---

## Visual Mental Models & Architecture

### The CDN Caching Flow: Unlocking HTTP GET via Persisted Queries

Standard GraphQL sends HTTP `POST` requests with arbitrary query strings in the body, rendering traditional CDN edge caches (Cloudflare, Fastly, CloudFront) completely ineffective. Persisted Queries convert operations into cryptographic hashes (`sha256`) that can be safely routed over HTTP `GET`.

```mermaid
sequenceDiagram
    autonumber
    participant Client as Web / Mobile
    participant CDN as Edge CDN
    participant GW as GraphQL Gateway

    Note over Client,GW: Build: Queries hashed & stored in Registry
    Client->>CDN: GET /graphql?id=sha256:8f4c...
    Note over CDN: Cache Hit -> 200 OK (Age: 32s)
    CDN->>GW: Cache Miss -> Forward GET ?id=sha256:8f4c...
    Note over GW: Lookup AST in Registry, execute & set Min TTL
    GW-->>CDN: 200 OK + Cache-Control: max-age=120
    CDN-->>Client: 200 OK (Edge Cached)
```

---

### Multiplicative Complexity vs Naive Field Counting

A query with depth 3 can easily consume more server CPU and memory than a query with depth 20 if it exploits list pagination arguments.

```mermaid
flowchart TD
    subgraph NaiveScorer["Naive: Cost = 4 pts"]
        direction TB
        A1["Query.users (1 pt)"] --> B1["User.posts (1 pt)"]
        B1 --> C1["Post.comments (1 pt)"]
        C1 --> D1["Comment.author (1 pt)"]
    end

    subgraph MultiplicativeScorer["Multiplicative: 1,010,100 pts"]
        direction TB
        A2["users(first:100) [100]"] --> B2["posts(first:100) [10k]"]
        B2 --> C2["comments(first:100) [1M]"]
        C2 --> D2["author [1M]"]
    end

    style NaiveScorer fill:#f8d7da,stroke:#dc3545,stroke-width:2px
    style MultiplicativeScorer fill:#d4edda,stroke:#28a745,stroke-width:2px
```

> [!model]
> Think of **GraphQL security** like **airport baggage screening**: checking only how many suitcases a passenger brings (request-count rate limiting) or how many nested pouches are inside (depth limiting) misses a single suitcase packed with 125,000 items (`first: 50` nested 3x)—you must weigh the total multiplicative cost *before* letting it onto the plane.

> [!pitfall]
> **Treating Automatic Persisted Queries (APQ) as a security allowlist or mixing `PRIVATE` fields into cached queries.** Default APQ lets attackers register any malicious query hash on a miss, and a single `scope: PRIVATE` or `maxAge: 10` field in a query forces the entire HTTP response to bypass CDN caching.

---

## Systematic Reference Grids

### Attack Vectors & Defensive Countermeasures

| Attack Vector | Attacker Technique | Why Naive Defenses Fail | Production Countermeasure |
| :--- | :--- | :--- | :--- |
| **Alias Amplification** | Repeating the same field thousands of times using distinct aliases (`a1: user(id:1), a2: user(id:2)...`). | **Depth limits ignore width**: Query depth is only 2, but resolves 10,000 database queries in one HTTP call. | Enforce a strict **Max Alias Limit** (e.g., &le; 20) and **Max Total Field Node Count** (e.g., &le; 250) at the AST validation stage. |
| **Multiplicative List Bomb** | Nesting connection arguments: `users(first:100) { posts(first:100) { comments(first:100) } }`. | **Per-field complexity scorers** count 4 fields instead of the 1,000,000 entities requested. | Implement **Multiplicative Complexity Analysis** that parses AST argument values and multiplies child node costs by `first`/`last`. |
| **Batching Array Flood** | Sending an array of 5,000 JSON query operations in a single HTTP `POST` body. | **Per-operation limits** validate each single query as cheap, while request-count rate limiters count 1 HTTP request. | Cap batch array size (e.g., &le; 10 operations), sum complexity across the entire batch, or disable batching entirely. |
| **Introspection Reconnaissance** | Querying `__schema` and `__type` to map sensitive types, mutations, and deprecated endpoints. | Security by obscurity: disabling introspection doesn't stop guessing, and field suggestions leak types. | Disable introspection in public production AND disable **field suggestions** ("Did you mean..."). Use **Persisted Queries**. |
| **Denial of Service via Regex / Large Strings** | Passing 10MB GraphQL documents or deeply nested recursive fragments. | Parsing massive documents consumes CPU and memory before execution even begins. | Enforce **Max Request Body Size** (e.g., 50KB) and **Max Fragment Spread Depth** (e.g., &le; 5) at the HTTP parser layer. |

---

### The Three-Tier Caching Hierarchy

| Caching Layer | Technology | Keying Strategy | Cache Invalidation Mechanism | Primary Benefit |
| :--- | :--- | :--- | :--- | :--- |
| **Tier 1: HTTP / CDN Edge** | Cloudflare, Fastly, Varnish, Akamai | URL Path + SHA256 Hash + Stringified Variables | Time-To-Live (TTL) via `Cache-Control` header; Surrogate-Key / Cache-Tags purging. | Zero backend execution overhead; global latency under 30ms for static/unauthenticated queries. |
| **Tier 2: Whole-Response Cache** | Redis, In-Memory Memcached | Client Role + Query Hash + Variable Hashes | `@cacheControl(maxAge: 300, scope: PUBLIC)` computed across AST fields (most restrictive wins). | Offloads repeated identical queries from application server CPU. |
| **Tier 3: Object / Entity Cache** | Redis + DataLoader | Entity Typename + Primary Key (e.g., `User:usr_99`) | Event-driven invalidation (Kafka/Debezium/CDC mutation events). | Accelerates authenticated, dynamic queries by caching shared underlying domain entities across different query shapes. |

---

## Production Incident War Story: The 94-Request Collapse

### Incident Post-Mortem: SEV-1

* **Incident ID**: INC-7822
* **Severity Level**: SEV-1 (Primary Database CPU Saturation)
* **Detection Time**: 3 minutes after automated scraper started
* **Time to Recovery (TTR)**: 22 minutes
* **Impact**: Total database lockup; all checkout transactions, user logins, and order views stalled globally.

#### 1. What Happened
A publicly exposed GraphQL endpoint was protected by standard industry guardrails:
1. Depth limiting: Maximum query depth of 8.
2. Static complexity limit: Maximum 1,000 points (1 point per field).
3. Rate limiting: 100 HTTP requests per minute per IP address.
4. Introspection: Disabled in production.

A competitor script attempted to scrape inventory by executing the following query:
```graphql
query ScrapeCatalog {
  categories(first: 50) {
    products(first: 50) {
      variants(first: 50) {
        id
        sku
        price
        inventoryCount
      }
    }
  }
}
```
The scraper executed this query across 94 requests within a single minute. 

Because the query depth was only 4 (well within the limit of 8), the static field count was only 7 fields (well within the 1,000-point limit), and the total request volume was 94 requests (under the 100 req/min rate limit), **all requests were admitted unconditionally**.

However, each single query resolved:
$$\text{Entities} = 50 \times 50 \times 50 = 125,000 \text{ variants}$$
Across 94 requests, the backend attempted to hydrate and serialize **11,750,000 database entities** in 60 seconds. The PostgreSQL database hit 100% CPU utilization, connection pool workers starved, and the entire API ground to a halt.

```mermaid
sequenceDiagram
    autonumber
    actor Scraper as Malicious Scraper
    participant GW as WAF & GraphQL GW
    participant DB as Postgres Primary

    Scraper->>GW: POST /graphql (94 req/min, first: 50 nested)
    Note over GW: Rate < 100/m, Depth=4 (<8), Fields=7 (<1000) -> PASS!
    GW->>DB: Fetch 50 * 50 * 50 = 125,000 variants/req
    Note over DB: 94 reqs = 11.75M rows! CPU 100%
    DB--xGW: 💥 Connection Pool Exhausted
    GW--xScraper: 504 Gateway Timeout
```

#### 2. Root Cause Analysis
1. **Flawed Complexity Heuristic**: The complexity calculator evaluated AST nodes statically without incorporating pagination multiplier arguments (`first` and `last`).
2. **Request-Count Rate Limiting**: The rate limiter treated a single lightweight query (`{ me { id } }`) identically to a query that fetched 125,000 records.
3. **Missing Hard Bounds on Pagination**: The GraphQL schema did not enforce a maximum allowed integer on `first` arguments.

#### 3. The Architectural Hardening & Resolution
1. **Multiplicative Complexity Algorithm**: Configured query analysis to multiply child node complexity by the integer value of `first` / `last`. The scraper query scored over 150,000 points and was rejected during document validation before executing a single database call.
2. **Cost-Based Rate Limiting**: Replaced request-count rate limiting with a Redis token bucket denominated in **complexity points** (allocating 5,000 points/min per client).
3. **Strict Argument Clamping**: Hard-coded a global maximum limit on all pagination arguments: `first: Int = 20` with a server-side cap of `50`. Any query requesting `first > 50` fails validation.

---

## Multi-Language Production Code Tabs: Multiplicative Complexity & Protection

The following implementations demonstrate:
1. Multiplicative query complexity calculation accounting for list pagination (`first`/`last`).
2. Alias limits to prevent alias amplification attacks.
3. Automated persisted query verification.

```
### Language Tabs
1. Go (gqlgen with custom complexity rules)
2. Node.js / TypeScript (graphql-armor / custom validation rule)
3. Python (Strawberry SchemaExtension complexity estimator)
4. C# (Hot Chocolate MaxAllowedExecutionDepth & Cost Analysis)
```

### Go (gqlgen)
```go
package main

import (
	"context"
	"fmt"
	"net/http"

	"github.com/99designs/gqlgen/graphql"
	"github.com/99designs/gqlgen/graphql/handler"
	"github.com/99designs/gqlgen/graphql/handler/extension"
)

func main() {
	// 1. Initialize gqlgen server with schema
	srv := handler.NewDefaultServer(NewExecutableSchema(Config{Resolvers: &Resolver{}}))

	// 2. Set maximum query depth
	srv.Use(extension.FixedComplexityLimit(1000))

	// 3. Define multiplicative complexity calculation function
	complexityConfig := ComplexityRoot{
		Query: struct {
			Categories func(childComplexity int, first *int) int
		}{
			Categories: func(childComplexity int, first *int) int {
				multiplier := 10 // Default pagination limit
				if first != nil {
					multiplier = *first
					if multiplier > 50 {
						multiplier = 50 // Enforce hard cap
					}
				}
				// Multiplicative cost: child fields * number of items
				return 1 + (childComplexity * multiplier)
			},
		},
	}

	srv.Use(extension.ComplexityLimit{
		Func: func(ctx context.Context, rc *graphql.OperationContext) int {
			// Dynamic calculation based on user tier or token
			return 2500 // Max budget per query
		},
	})

	http.Handle("/graphql", srv)
	fmt.Println("GraphQL security gateway listening on :8080")
	_ = http.ListenAndServe(":8080", nil)
}
```

### Node.js / TypeScript (Apollo Server + GraphQL Armor)
```typescript
import { ApolloServer } from '@apollo/server';
import { startStandaloneServer } from '@apollo/server/standalone';
import { GraphQLError, ValidationContext, ASTVisitor, FieldNode } from 'graphql';

// Custom validation rule: Alias count limiter
export function maxAliasesRule(maxAllowed: number) {
  return (context: ValidationContext): ASTVisitor => {
    let aliasCount = 0;
    return {
      Field(node: FieldNode) {
        if (node.alias) {
          aliasCount++;
          if (aliasCount > maxAllowed) {
            context.reportError(
              new GraphQLError(
                `Too many aliases: Query defines ${aliasCount} aliases, exceeding limit of ${maxAllowed}`,
                { extensions: { code: 'BAD_USER_INPUT' } }
              )
            );
          }
        }
      },
    };
  };
}

const typeDefs = `#graphql
  type Product { id: ID! title: String! }
  type Query {
    products(first: Int = 10): [Product!]!
  }
`;

const resolvers = {
  Query: {
    products: (_: any, { first }: { first: number }) => {
      const clamped = Math.min(first, 50);
      return Array.from({ length: clamped }, (_, i) => ({ id: `${i}`, title: `Item ${i}` }));
    },
  },
};

const server = new ApolloServer({
  typeDefs,
  resolvers,
  validationRules: [
    maxAliasesRule(15), // Enforce alias protection
  ],
  introspection: process.env.NODE_ENV !== 'production', // Disable in prod
});

startStandaloneServer(server, { listen: { port: 4000 } }).then(({ url }) => {
  console.log(`Secured Apollo Server running at ${url}`);
});
```

### Python (Strawberry + Multiplicative Analysis)
````carousel
```python
from typing import List, Optional
import strawberry
from strawberry.extensions import SchemaExtension
from strawberry.types import ExecutionContext
from graphql import GraphQLError, FieldNode, OperationDefinitionNode

class ComplexityGuardExtension(SchemaExtension):
    MAX_BUDGET = 2000

    def on_operation(self):
        ctx: ExecutionContext = self.execution_context
        if ctx.graphql_document:
            total_cost = self._calculate_cost(ctx.graphql_document.definitions)
            if total_cost > self.MAX_BUDGET:
                raise GraphQLError(
                    f"Query complexity limit exceeded: cost {total_cost} exceeds limit of {self.MAX_BUDGET}",
                    extensions={"code": "COMPLEXITY_LIMIT_EXCEEDED", "cost": total_cost}
                )
        yield

    def _calculate_cost(self, definitions) -> int:
        cost = 0
        for defn in definitions:
            if isinstance(defn, OperationDefinitionNode):
                cost += self._score_selection_set(defn.selection_set, multiplier=1)
        return cost

    def _score_selection_set(self, selection_set, multiplier: int) -> int:
        if not selection_set:
            return 0
        local_cost = 0
        for selection in selection_set.selections:
            if isinstance(selection, FieldNode):
                field_cost = 1
                child_multiplier = 1
                for arg in selection.arguments:
                    if arg.name.value in ("first", "limit"):
                        try:
                            child_multiplier = min(int(arg.value.value), 50)
                        except (ValueError, AttributeError):
                            child_multiplier = 10
                
                local_cost += (field_cost * multiplier)
                if selection.selection_set:
                    local_cost += self._score_selection_set(
                        selection.selection_set, 
                        multiplier=multiplier * child_multiplier
                    )
        return local_cost

@strawberry.type
class Product:
    id: strawberry.ID
    name: str

@strawberry.type
class Query:
    @strawberry.field
    def catalog(self, first: int = 10) -> List[Product]:
        limit = min(first, 50)
        return [Product(id=strawberry.ID(str(i)), name=f"Product {i}") for i in range(limit)]

schema = strawberry.Schema(query=Query, extensions=[ComplexityGuardExtension])
```

<!-- slide -->

### C# (Hot Chocolate)
```csharp
using HotChocolate.Execution.Configuration;
using Microsoft.AspNetCore.Builder;
using Microsoft.Extensions.DependencyInjection;

var builder = WebApplication.CreateBuilder(args);

builder.Services
    .AddGraphQLServer()
    .AddQueryType<Query>()
    // 1. Enforce maximum execution depth
    .AddMaxExecutionDepthRule(7)
    // 2. Enforce total document node limit (alias protection)
    .AddMaxExecutionNodesRule(250)
    // 3. Configure cost / complexity analysis
    .AddCostAnalysis()
    .ModifyCostOptions(o =>
    {
        o.MaxAllowedCost = 2500;
        o.EnforceCostLimits = true;
    });

var app = builder.Build();
app.MapGraphQL();
app.Run();

public class Product
{
    public string Id { get; set; } = "prod_1";
    public string Name { get; set; } = "Hardened Server";
}

public class Query
{
    // Apply cost multipliers to collection arguments
    [Cost(Complexity = 5, Multipliers = new[] { "first" })]
    public IEnumerable<Product> GetProducts(int first = 10)
    {
        var limit = Math.Clamp(first, 1, 50);
        return Enumerable.Range(1, limit).Select(i => new Product { Id = $"{i}", Name = $"Item {i}" });
    }
}
```
````

---

## Practical Hands-On Verification Workflows

### 1. Execute an Alias Attack & Observe Rejection

Simulate an alias bomb designed to bypass naive depth limits and verify AST rejection:

```bash
# Send 25 aliased root queries to server with limit of 15 aliases
curl -s -X POST http://localhost:4000/graphql \
  -H "Content-Type: application/json" \
  -d '{
    "query": "{ a1: products { id } a2: products { id } a3: products { id } a4: products { id } a5: products { id } a6: products { id } a7: products { id } a8: products { id } a9: products { id } a10: products { id } a11: products { id } a12: products { id } a13: products { id } a14: products { id } a15: products { id } a16: products { id } }"
  }' | jq .
```

**Expected JSON Wire Error:**
```json
{
  "errors": [
    {
      "message": "Too many aliases: Query defines 16 aliases, exceeding limit of 15",
      "extensions": {
        "code": "BAD_USER_INPUT"
      }
    }
  ]
}
```

---

### 2. Verify CDN Cache-Control Headers on HTTP GET

Issue a persisted query via HTTP `GET` and inspect headers to confirm CDN cacheability:

```bash
curl -i "http://localhost:4000/graphql?query=%7Bproducts(first%3A5)%7Bid%20title%7D%7D"
```

**Expected Wire HTTP Headers:**
```http
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
Cache-Control: public, max-age=120, s-maxage=300
ETag: W/"3a8-bFm9a76p"
Vary: Accept-Encoding
Date: Mon, 10 Nov 2026 17:00:00 GMT
```

---

## Operational Validation Checkpoints (Scenario Quizzes)

<details>
<summary><strong>Checkpoint 1: The Multiplicative Pagination Vulnerability</strong></summary>

**Scenario:** An engineering team configures GraphQL depth limiting to 6 and static complexity calculation to 500 points (assigning 1 point per field). A client issues:
```graphql
query Exploit {
  departments(first: 20) {
    teams(first: 20) {
      engineers(first: 20) {
        id
        email
      }
    }
  }
}
```
What is the query depth, what is the static complexity score, how many engineer records will the backend attempt to materialize, and how do you fix this vulnerability?

**Answer:**
- **Query Depth**: 4 (well within the limit of 6).
- **Static Complexity Score**: 5 points (`departments`, `teams`, `engineers`, `id`, `email`), well within the 500-point limit.
- **Materialized Records**: $20 \times 20 \times 20 = 8,000$ engineer entities plus 400 team entities plus 20 department entities = 8,420 objects hydrated.
- **The Fix**: Implement **multiplicative complexity scoring** where each nested field's weight is multiplied by its parent's `first` argument ($1 + 20 \times (1 + 20 \times (1 + 20 \times 2)) = 16,821$ points), which immediately triggers the 500-point rejection gate prior to execution.
</details>

<details>
<summary><strong>Checkpoint 2: The Fallacy of APQ as a Security Boundary</strong></summary>

**Scenario:** A tech lead claims: *"We have enabled Automatic Persisted Queries (APQ) on our Apollo Gateway, so we no longer need query complexity scoring or depth limits because clients can only send pre-approved query hashes."* Is this statement accurate? Explain why or why not.

**Answer:**
The statement is **false and dangerous**.
Standard APQ is a **network bandwidth optimization protocol**, not an authorization or security boundary. Under default APQ:
1. When a client sends a hash the server has not seen (`PersistedQueryNotFound`), the client immediately retries by sending the **full GraphQL query text** along with the hash.
2. The server compiles the arbitrary query, registers the hash into its cache, and executes it.
3. Therefore, an attacker can construct malicious alias bombs or recursive queries, compute the SHA256 locally, send the pair to the server, and have the server execute and persist the attack payload.
To use persisted queries as a security boundary, you must operate in **Registry-Only / Safe-List Mode**, where unregistered query hashes are rejected immediately with HTTP 403/400 and arbitrary query strings are never executed.
</details>

<details>
<summary><strong>Checkpoint 3: The Most-Restrictive-Wins Cache Trap</strong></summary>

**Scenario:** A team adds Apollo `@cacheControl` hints to their user profile query:
```graphql
type User @cacheControl(maxAge: 3600) { # 1 hour
  id: ID!
  name: String!
  avatarUrl: String!
  lastActiveNotificationCount: Int @cacheControl(maxAge: 10) # 10 seconds
}
```
When querying `User` including `lastActiveNotificationCount`, edge CDN caches report near-zero hit ratios. Why is this occurring, and what architectural redesign should be applied?

**Answer:**
In GraphQL response caching, the cache policy calculation enforces **"most restrictive wins"**:
- If any single field in the selection set has `maxAge: 10`, the HTTP `Cache-Control` header for the entire response envelope is capped at `max-age=10`.
- Furthermore, if any field specifies `scope: PRIVATE` (e.g., user-specific unread count), the entire HTTP response becomes `Cache-Control: private`, preventing all CDN edge caching.
- **Architectural Redesign**: Separate volatile or personalized real-time attributes from static entity profiles. The client should issue two queries: a high-TTL query for static profile data (`maxAge: 3600`, cached at CDN edge), and a separate lightweight, un-cached query or WebSocket/SSE subscription for real-time notification counters.
</details>

---

> [!cheatsheet] GraphQL Security, Caching & Observability — Master Cheat Sheet
> ### 1. Defense-in-Depth Layers
> - **Parser / HTTP Layer:** Cap max body size (e.g., 50 KB), cap batch array length (or disable batching).
> - **AST Validation Layer:** Cap aliases (e.g., `<= 20`), total nodes, fragment depth, and disable introspection + field suggestions in prod.
> - **Complexity & Rate Limiting:** Multiply child costs by `first`/`last`, clamp pagination (`<= 50`), and charge complexity points against a token bucket.
> - **Caching:** Tier 1 (CDN via `GET` persisted queries), Tier 2 (Redis whole-response), Tier 3 (Redis + DataLoader entity cache).
>
> ### 2. Production Hardening Checklist
> - [ ] Enforce multiplicative complexity scoring before execution
> - [ ] Clamp all list pagination arguments (`first`/`last`) server-side
> - [ ] Disable introspection and field suggestions on public production endpoints
> - [ ] Use Registry-Only Persisted Queries (`GET` + `Cache-Control`) for public/CDN-cached reads
> - [ ] Split volatile or `PRIVATE` fields out of high-TTL `PUBLIC` queries

---

## Interview questions

> [!interview]
> **Why do depth limits and static field-count limits fail to protect a GraphQL server?**  
> Depth limits ignore query width (**alias amplification**, repeating a field 1,000 times at depth 2), and static field counts ignore **multiplicative pagination** (`users(first: 50) { posts(first: 50) { comments(first: 50) } }` has depth 3 and 4 fields but resolves 125,000+ entities).

> [!interview]
> **Why is Automatic Persisted Queries (APQ) not a security boundary by itself?**  
> APQ is a bandwidth optimization: when the server returns `PersistedQueryNotFound`, the client sends the full query string and its SHA-256 hash, and the server caches and executes it. Only **Registry-Only / Safe-List Mode** (rejecting unknown hashes) prevents arbitrary query execution.

> [!interview]
> **How do you achieve CDN edge caching for GraphQL, and what is the "most restrictive wins" rule?**  
> Register queries as SHA-256 hashes and execute them via HTTP `GET /graphql?id=...` with `Cache-Control` headers. Because GraphQL computes response cacheability across all selected fields using the **most restrictive** `@cacheControl` directive (`min(maxAge)` and `PRIVATE` overrides `PUBLIC`), volatile or user-specific fields must be fetched in a separate query.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question GraphQL Security, Caching, and Observability Quiz](/practice/quiz/backend-adv-graphql-security-caching/).

<details>
<summary><strong>1. How does an alias amplification attack bypass a GraphQL max-depth rule?</strong></summary>

It repeats an expensive field horizontally at shallow depth using unique aliases (`a1:`, `a2:`, ..., `a500:`), staying within the depth limit while triggering hundreds of resolver executions.
</details>

<details>
<summary><strong>2. In the "94-Request Collapse" war story, why did 94 requests saturate PostgreSQL?</strong></summary>

Each query nested `first: 50` across three list levels ($50 \times 50 \times 50 = 125,000$ variants), hydrating 11.75M rows in 60 seconds while passing naive depth, static field-count, and request-count limits.
</details>

<details>
<summary><strong>3. What is the difference between standard APQ and Registry-Only Persisted Queries?</strong></summary>

Standard APQ accepts and caches arbitrary query text on a hash miss; Registry-Only mode rejects any hash not pre-registered at build/deploy time.
</details>

<details>
<summary><strong>4. Why must GraphQL persisted queries be sent over HTTP `GET` to leverage a CDN?</strong></summary>

CDNs cache by URL and query string on `GET` requests, whereas standard GraphQL `POST` requests with JSON bodies bypass default CDN edge caches.
</details>

<details>
<summary><strong>5. If a query selects `User.name` (`maxAge: 3600, PUBLIC`) and `User.unreadCount` (`maxAge: 10, PRIVATE`), what is the resulting response cache policy?</strong></summary>

`Cache-Control: private, max-age=10` (or `no-store` at the CDN)—because the most restrictive field in the selection set governs the entire HTTP response.
</details>

<details>
<summary><strong>6. Why should production public GraphQL APIs disable field suggestions ("Did you mean...") alongside introspection?</strong></summary>

Even with `__schema` introspection disabled, field suggestion error messages leak valid type and field names to automated reconnaissance scanners.
</details>

---

## Further Reading & Next Steps

* [OWASP GraphQL Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/GraphQL_Cheat_Sheet.html) - Canonical security checklist for GraphQL production systems.
* [Apollo GraphQL: Performance and Caching](https://www.apollographql.com/docs/apollo-server/performance/caching/) - Guide to cache control directives and edge caching.
* [GraphQL Armor](https://escape.tech/graphql-armor/) - Enterprise security middleware for Apollo and Yoga.
* Next up: [08-webhooks-vs-polling-vs-websockets-tradeoffs](../08-webhooks-vs-polling-vs-websockets-tradeoffs/README.md) to evaluate real-time data delivery paradigms beyond synchronous query-response cycles.
