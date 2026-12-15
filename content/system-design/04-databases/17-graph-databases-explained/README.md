# Lesson 17: Graph Databases Explained — Friend-of-Friend, Fraud Rings & Cypher

<!-- hero: hld -->
**Track 04: Databases · Lesson 17 of 33** · Prerequisites: [Lesson 13: NoSQL Explained](../13-nosql-explained/README.md)

> [!sixty]
> 1. **Index-free adjacency makes multi-hop traversal fast.** Each node stores direct pointers to its edges, so traversal cost scales with the **touched subgraph**, not the total size of the database.
> 2. **Use a graph DB when relationships are the query.** Friend-of-friend (FoF), fraud rings over shared devices/phones, and blast-radius dependency graphs are natural fits; keep normal CRUD in Postgres.
> 3. **Always bound variable-length paths.** In a dense graph (average degree 200), 2 hops touch ~40,000 paths and 3 hops touch ~8,000,000—always cap depth (e.g., `*1..4`).
> 4. **Plan for super-nodes and hard sharding.** High-degree celebrity nodes blow up traversals, and graph databases are hard to shard because traversals cross partition boundaries over the network.
> 5. **Don't pay graph complexity for shallow trees.** A 20,000-employee org chart is easily handled by PostgreSQL `WITH RECURSIVE` CTEs without operating a second database.

> [!TIP]
> **Free PDF Notes:** [Download SD-E-017.pdf](/notes/system-design/SD-E-017.pdf) · [Phase 2, Databases (PDF)](/notes/system-design/Phase2_Databases_Notes.pdf)

## Roadmap

Designed for backend engineers building recommendations, fraud detection, and dependency graphs who need index-free adjacency—and know when `WITH RECURSIVE` in Postgres is enough.

After this lecture you will be able to:
- Explain index-free adjacency and why multi-hop SQL self-joins degrade on dense graphs.
- Model entities and relationships using the property graph model (labels, typed directed edges, properties).
- Write bounded Cypher/GQL traversal patterns for friend-of-friend and fraud-ring detection.
- Mitigate super-node fan-out explosions and explain why graph databases are difficult to shard.
- Decide when PostgreSQL `WITH RECURSIVE` is sufficient instead of introducing Neo4j or Neptune.

> [!key]
> A graph database stores nodes and relationships and follows edges as pointer hops, so a query costs what it touches—not the size of the database; choose it when key queries traverse relationships many hops deep or to a variable depth.

> [!TIP]
> **The Golden Rule of Graphs:** Use a graph when **relationships are the product** (FoF, fraud rings, blast-radius deps). Cap variable-length paths (`*1..4`), index start nodes, and plan for **super-nodes**. For a 20k-employee org chart, Postgres `WITH RECURSIVE` is usually enough—don’t pay graph complexity for shallow trees.

---

## Words You'll Meet Today

| Word | Meaning | Role |
| :--- | :--- | :--- |
| **Node** | Entity + labels + properties. | `:Person`, `:Account`. |
| **Relationship** | Typed, directed edge + props. | `FRIENDS_WITH`, `USES_DEVICE`. |
| **Property graph** | Nodes + rels + properties. | Neo4j model. |
| **Traversal** | Walk edges hop by hop. | FoF, fraud path. |
| **Index-free adjacency** | Node points directly to edges. | Cost ∝ touched subgraph. |
| **Cypher / GQL** | Pattern query languages. | Whiteboard-shaped queries. |
| **Variable-length path** | `*1..4` hops. | Must be bounded. |
| **Super-node** | Huge degree node. | Celebrity fan-out bomb. |

---

## Visual Mental Models & Architecture

### People You May Know

SQL: self-join friendships twice (three hops = three joins); rows multiply each hop. Graph: follow pointers.

```mermaid
flowchart TD
    subgraph SQL["SQL joins"]
      direction LR
      H1["200 friends"] --> H2["40,000"] --> H3["8,000,000"]
    end
    subgraph G["Graph"]
      direction LR
      M["me"] --> E["touch only needed edges"]
    end
    SQL ~~~ G
```

*Figure 1. SQL work grows with hops × index depth on huge tables; graph work grows with edges touched.*

### Property Graph

```mermaid
flowchart LR
    A["Alice :Person"] -->|"FRIENDS_WITH {since:2019}"| B["Bob :Person"]
    A -->|"USES_DEVICE"| D["d-7f :Device"]
```

*Figure 2. Labels, typed directed relationships, properties on both.*

---

## Core Definition & Taxonomic Comparison

**What it is:** Native graph storage with index-free adjacency (Neo4j, Neptune, GQL). **What it isn't:** A general OLTP/OLAP replacement; hard to shard because traversals cross cuts.

| Approach | Best for | Weak for |
| :--- | :--- | :--- |
| Graph DB | Multi-hop / variable depth | Big aggregations, simple KV |
| SQL recursive CTE | Modest hierarchies | Dense social/fraud at scale |
| Wide-column | Time-ordered messages | Relationship explosion queries |

> [!model]
> **Pointer-Hop vs. Index-Join Mental Model:** In SQL, every hop joins the giant `edges` index again ($O(\log N)$ per edge). In a native graph with **index-free adjacency**, each node holds direct memory/disk pointers to its neighbors—so once you find the start node via an index, each hop is a constant-time pointer chase.

> [!pitfall]
> **Unbounded `*` Traversals and Super-Nodes:** Writing `MATCH (a)-[:FRIENDS_WITH*]->(b)` without a depth cap (`*1..4`) or hitting a celebrity super-node with 10M edges can exhaust heap memory and time out the database. Always cap depth, index start nodes, and precompute or skip super-nodes.

---

## Component Breakdown & Anatomy

| Piece | Role | Failure |
| :--- | :--- | :--- |
| Start-node index | Find entry | Full label scan |
| Edge pointers | Traversal | Super-node explosion |
| Path bound | Cap depth | Unbounded `*` meltdown |
| Properties | Filters | Unindexed property lookup |

### The Observability Gap

| Point | Sees | Hides |
| :--- | :--- | :--- |
| Query time | Slow FoF | Super-node on path |
| DB size | Large graph | Touched subgraph size |
| Page cache | Hits | Expansion fan-out |

---

## Mathematical Model: Hop Explosion

Degree $d = 200$:

| Hops | Paths ~ $d^{h}$ |
| ---: | ---: |
| 1 | 200 |
| 2 | 40,000 |
| 3 | 8,000,000 |

In SQL each row is an index probe into a huge `friendships` table. In a graph, a 2-hop query visits ~40k edges whether the DB has 1M or 1B users—**cost ∝ touched**, not total size (idealized index-free adjacency).

---

## Metrics, Percentiles & Distributions

| Metric | Meaning |
| :--- | :--- |
| p50 FoF | Precomputed/cached users |
| p99 FoF | Live traversal / denser ego nets |
| Max degree | Super-node risk |
| Expansion rate | Rows touched per hop |

**Average lie:** Mean FoF 30 ms while celebrity-adjacent users timeout.

---

## Compounding Effects & System Scale

Unbounded path `*`:

$$|V_{\text{reached}}| \lesssim \min\left(N, \sum_{h=1}^{D} d^{h}\right)$$

Without $D$ cap on dense graphs → query explodes.

| Depth cap | Typical fraud use |
| ---: | :--- |
| 2 | Direct shared device |
| 4 | Common bank setting |
| ∞ | Outage |

---

## Numbers Every Backend Engineer Must Know

| Fact | Number |
| :--- | :--- |
| FoF 200 friends 2 hops | ~40k paths |
| Org chart 20k rows | Postgres recursive OK |
| Path queries | Always bound depth |
| GQL | ISO standard (2024) |
| Sharding graphs | Traversals become RPCs |

---

## Protocol & Deep Dive: Cypher FoF & Fraud

```cypher
MATCH (me:Person {id: $userId})-[:FRIENDS_WITH]-(f:Person)-[:FRIENDS_WITH]-(fof:Person)
WHERE fof <> me AND NOT (me)-[:FRIENDS_WITH]-(fof)
RETURN fof.name, count(DISTINCT f) AS mutual
ORDER BY mutual DESC LIMIT 10;
```

```cypher
MATCH (bad:Account {flagged: true})-[:USES_DEVICE|HAS_PHONE|SHIPS_TO*1..4]-(a:Account)
WHERE a <> bad
RETURN DISTINCT a.id;
```

```mermaid
sequenceDiagram
    participant Signup
    participant Graph
    Signup->>Graph: "create account + device/phone/address"
    Signup->>Graph: "path *1..4 to flagged?"
    alt "match"
      Signup-->>Signup: "send to review before payment"
    end
```

*Figure 3. Fraud check at signup before money moves.*

---

## Hierarchical Budgets & Capacity Sizing

| Query | Budget | Tactic |
| :--- | :--- | :--- |
| FoF top-10 | `≤100 ms` interactive | Precompute nightly + cache; live for new users |
| Fraud *1..4 | `≤50 ms` at signup | Bound depth; skip known super-nodes |
| Org “under VP” | `≤20 ms` | Prefer SQL recursive at 20k scale |

---

## Top Engineering Mitigation Techniques

1. Cap path depth always.
2. Index start lookup properties.
3. Precompute/cache FoF for heavy users.
4. Detect/skip/sample super-nodes.
5. Keep records/aggregations in relational/warehouse.
6. Home-region / careful placement if multi-DC (sharding is hard).

---

## Production War Story (SEV-1 Post-Mortem)

**Severity & Impact:** SEV-1 · Unbounded `[*]` fraud query · graph CPU pegged; signup p99 > 30s for 25 minutes.

**What Happened:** Query used `*`(no max) from a seed account that touched a telecom super-node.

```mermaid
sequenceDiagram
    participant API
    participant Neo as "Neo4j"
    API->>Neo: "MATCH ()-[*]-()"
    Note over Neo: "expansion through super-node"
    Neo-->>API: "timeout"
```

**Fix:** Enforce `*1..4`, degree guards, query governor, and deny-list unbounded patterns in code review.

---

## Multi-Language Production Code Tabs

````carousel
```go
// Go: Neo4j FoF via neo4j-go-driver
func PeopleYouMayKnow(ctx context.Context, driver neo4j.DriverWithContext, userID string) ([]string, error) {
    sess := driver.NewSession(ctx, neo4j.SessionConfig{AccessMode: neo4j.AccessModeRead})
    defer sess.Close(ctx)
    result, err := sess.Run(ctx, `
      MATCH (me:Person {id:$id})-[:FRIENDS_WITH]-(f)-[:FRIENDS_WITH]-(fof)
      WHERE fof <> me AND NOT (me)-[:FRIENDS_WITH]-(fof)
      RETURN fof.name AS name, count(DISTINCT f) AS mutual
      ORDER BY mutual DESC LIMIT 10`, map[string]any{"id": userID})
    if err != nil { return nil, err }
    var names []string
    for result.Next(ctx) { names = append(names, result.Record().Values[0].(string)) }
    return names, result.Err()
}
```

<!-- slide -->

```ts
// TypeScript: bound fraud path depth
export const FRAUD_PATH = `
MATCH (a:Account {id: $id})-[:USES_DEVICE|HAS_PHONE|SHIPS_TO*1..4]-(b:Account {flagged: true})
RETURN count(b) AS hits`;
```

<!-- slide -->

```python
# Python: when NOT to use a graph — small org chart in Postgres
SQL = """
WITH RECURSIVE subtree AS (
  SELECT id FROM employees WHERE id = %s
  UNION ALL
  SELECT e.id FROM employees e JOIN subtree s ON e.manager_id = s.id
)
SELECT id FROM subtree;
"""
```

<!-- slide -->

```csharp
// C#: reject unbounded Cypher patterns in a safety lint
public static void AssertBounded(string cypher)
{
    if (System.Text.RegularExpressions.Regex.IsMatch(cypher, @"\[\s*\*\s*\]"))
        throw new InvalidOperationException("Unbounded variable-length path forbidden");
}
```
````

---

## Hands-On CLI Verification Workflows

```bash
python3 -c "d=200; print(d, d**2, d**3)"
```

---

## Common Mistakes to Avoid

- Graph as main store for simple CRUD/reports.
- Unbounded `*` paths on dense graphs.
- No index on start-node lookup property.
- Ignoring super-nodes.
- Choosing graph for 20k-row trees.

---

## Key Terms Glossary

| Term | Definition |
| :--- | :--- |
| Index-free adjacency | Direct edge pointers from nodes. |
| Traversal | Walking relationships. |
| Variable-length path | Bounded hop range pattern. |
| Super-node | Extremely high-degree node. |
| Cypher / GQL | Graph pattern languages. |

---

## Complete 12 System Design Interview Q&As

### Basic Conceptual Questions (Q1–Q4)

<details>
<summary><strong>Q1: When would you choose a graph database? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
When key queries traverse many hops or variable depth (FoF, fraud, deps). Keep relational for simple records/aggregations.

</details>

<details>
<summary><strong>Q2: What is index-free adjacency? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Each node stores pointers to its relationships; following an edge is a pointer hop, not an index lookup into a giant edge table. Cost tracks touched subgraph size.

</details>

<details>
<summary><strong>Q3: Parts of the property graph model? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Nodes with labels, relationships with type+direction, properties on both.

</details>

<details>
<summary><strong>Q4: Why bound variable-length paths? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Dense graphs explode combinatorially; always set max depth (e.g. `*1..4`).

</details>

### Scenario-Based Architecture Questions (Q5–Q8)

<details>
<summary><strong>Q5: FoF for 500M users ~200 friends each. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
`FRIENDS_WITH` edges; 2-hop (~40k paths); exclude self/friends; count mutual; top 10. Precompute nightly + cache; live for new users.

</details>

<details>
<summary><strong>Q6: New account shares phone with flagged fraud last month. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
On signup write account+device/phone/address; run bounded `*1..4` to flagged accounts; match → review before first payment.

</details>

<details>
<summary><strong>Q7: Org chart 20k employees—“everyone under this VP.” Graph? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Probably not—Postgres `WITH RECURSIVE` is enough. Graphs pay off on large dense variable-depth data.

</details>

<details>
<summary><strong>Q8: Recommendations + user profiles store? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Profiles/orders in Postgres; FoF/similarity edges in graph or precomputed online store; don’t force all CRUD through Neo4j.

</details>

### Advanced & Tricky Interview Questions (Q9–Q12)

<details>
<summary><strong>Q9: Why are graph DBs hard to shard? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Traversals follow edges across any cut → many hops become network calls, killing pointer-hop advantage. Social graphs lack clean partitions.

</details>

<details>
<summary><strong>Q10: FoF fast for most users, timeouts for some. Why? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Super-nodes: high-degree users fan out to huge path counts. Cap fan-out, sample, skip super-nodes, or precompute.

</details>

<details>
<summary><strong>Q11: Is Neo4j ACID? Does that replace modeling care? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Single-instance Neo4j offers strong transactional guarantees for graph updates, but query shape/super-nodes still dominate latency and you still shouldn’t store unrelated tabular workloads only there.

</details>

<details>
<summary><strong>Q12: Gremlin vs Cypher vs GQL—what matters in an interview? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Pattern thinking + bounded traversals + when to use graph vs SQL. Language choice is secondary to data model and depth control.

</details>

---

## Interview questions

> [!interview]
> **What is index-free adjacency, and why does it matter for multi-hop queries?**  
> Index-free adjacency means each node physically stores direct pointers to its connected relationships rather than looking them up in a global edge index. Following an edge is a pointer hop proportional to the node's degree, so traversal cost depends on the touched subgraph rather than total database size.

> [!interview]
> **Why are graph databases notoriously hard to shard horizontally?**  
> Unlike key-value or document records, graph traversals follow arbitrary edges across any partition cut. Once a multi-hop query crosses shard boundaries, cheap local pointer hops turn into expensive network RPCs, eroding the core latency advantage of a graph engine.

> [!interview]
> **A product has a 20,000-employee org chart and needs "everyone reporting under this VP." Should you adopt Neo4j?**  
> Usually no. A 20k-node tree is small and shallow; PostgreSQL `WITH RECURSIVE` CTEs answer it in milliseconds without adding a second database, sync pipelines, or operational overhead. Reserve graph databases for dense, multi-hop, variable-depth traversals (fraud rings, social FoF).

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Graph Databases Quiz](/practice/quizzes/db-graph-databases-explained/).

<details>
<summary><strong>1. What are the three building blocks of the property graph model?</strong></summary>

**Nodes** (with labels), **relationships** (typed and directed edges), and **properties** (key-value pairs on both nodes and relationships).
</details>

<details>
<summary><strong>2. If the average user has 200 friends, roughly how many paths exist at 2 hops and 3 hops?</strong></summary>

2 hops: $200^2 = 40,000$ paths; 3 hops: $200^3 = 8,000,000$ paths—which is why variable-length paths must be bounded.
</details>

<details>
<summary><strong>3. Why must you still create an index on start nodes in a graph database?</strong></summary>

Index-free adjacency speeds up *edge traversal* after you arrive at a node, but finding the starting node (e.g., `Person {id: 42}`) still requires a start-node index to avoid a full label scan.
</details>

<details>
<summary><strong>4. Why does a Friend-of-Friend query run fast for most users but time out for a few?</strong></summary>

**Super-nodes** (celebrities or bots with millions of edges) cause combinatorial fan-out explosions during traversal. Mitigate by capping fan-out, skipping super-nodes, or precomputing results.
</details>

<details>
<summary><strong>5. How do fraud teams use graph databases at signup?</strong></summary>

They write the new account and its `USES_DEVICE`, `HAS_PHONE`, and `HAS_ADDRESS` edges, then run a bounded traversal (`*1..4`) to check if it connects to previously flagged fraud accounts before allowing payments.
</details>

<details>
<summary><strong>6. Should you store all user profiles, orders, and billing CRUD inside Neo4j if you use it for recommendations?</strong></summary>

No—keep standard CRUD, orders, and billing in Postgres, and use the graph database (or precomputed results) specifically for relationship traversals.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Graph Databases — Master Cheat Sheet
> ### 1. When to Use a Graph DB
> - **Use when:** Relationships *are* the query (multi-hop or variable-depth: FoF, fraud rings, dependency blast radius).
> - **Skip when:** Simple CRUD/reports or shallow hierarchies like a 20k-person org chart (use Postgres `WITH RECURSIVE`).
>
> ### 2. Core Mechanics & Math
> - **Property graph:** Nodes (labels + props) + typed, directed relationships (props)
> - **Index-free adjacency:** Direct edge pointers → cost $\propto$ touched subgraph, not DB size
> - **Fan-out math:** Degree 200 → 2 hops $\approx 40\text{k}$, 3 hops $\approx 8\text{M}$ paths
>
> ### 3. Common Patterns
> - **FoF:** 2-hop traversal, exclude self and existing friends, count mutuals, `LIMIT 10` (precompute heavy users)
> - **Fraud rings:** Bounded `*1..4` over shared `USES_DEVICE` / `HAS_PHONE` / `HAS_ADDRESS` edges
>
> ### 4. Interview Checklist
> - [ ] Index start nodes so entry lookups never do a full label scan
> - [ ] Always bound variable-length paths (e.g., `*1..4`, never unbounded `*`)
> - [ ] Plan for super-nodes (cap fan-out, skip, or precompute)
> - [ ] Remember graph DBs are hard to shard because traversals cross cuts

---

## Free PDF notes

[SD-E-017.pdf](/notes/system-design/SD-E-017.pdf)

---

## Sources

- [Neo4j Cypher Manual](https://neo4j.com/docs/cypher-manual/current/)
- [ISO GQL](https://www.iso.org/standard/76120.html)

---

## Next

Next up: [Lesson 18: Time-Series Databases](../18-time-series-databases/README.md).
