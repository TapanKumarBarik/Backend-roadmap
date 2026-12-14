# 9.8 · Module 9 Review and the Hands-On Build: A Measured Neo4j Knowledge Graph

<!-- hero: hld -->
**Track 09: Neo4j in Depth · Lesson 8 of 8** · Prerequisites: Lessons [9.1](../01-inside-neo4j-storage-transactions-and-memory/README.md)–[9.7](../07-clustering-high-availability-and-read-scaling/README.md), [Lesson 0.6](../../00-environment-setup/06-load-guided-project-dataset/README.md) · Estimated Reading Time: 40 minutes · Level: Intermediate–Advanced

> [!sixty]
> 1. **A production graph is a 5-stage pipeline with an explicit check at every stage.** Schema → Idempotent Load → GDS Analytics → Measured Serving (`PROFILE`) → Operations (health + restore drill).
> 2. **Prove idempotency by running the load twice.** `MERGE` on a `UNIQUE`-constrained key must leave node and relationship counts unchanged on the second run.
> 3. **Assert analytics quality before serving.** Verify `communityCount >= 2`, `modularity > 0.3`, and `didConverge == True` before promoting GDS properties.
> 4. **Assert `IndexSeek` in `PROFILE` for live read paths.** Catching accidental label scans in CI or build verification prevents 500-row laptop demos from timing out at 2 million nodes.
> 5. **Operations are part of the build.** Combine `neo4j://` managed transactions, sized page cache, `m9_health_check.py`, and monthly backup restore drills.

This lesson ties the Neo4j track together. You will build, from an empty database, a small citation knowledge graph that is loaded idempotently, indexed, analysed with GDS, served through a repository layer and *measured* against explicit targets. Then a review checklist and a final quiz.

---

## Roadmap

Turning a Neo4j prototype into a production system requires a repeatable 5-stage build where every stage ends in an automated, loud-failing verification check.

After this lecture you will be able to:
- Run one end-to-end build: schema, load, analytics, serving, verification.
- Prove each stage with a check that fails loudly.
- Review the whole Neo4j skill set: model, Cypher, tuning, GDS, drivers, operations, clustering.

> [!key]
> Enforce a "definition of done" at every stage of your Neo4j pipeline—constraints in code, idempotent `MERGE` loads, converged GDS analytics, `PROFILE`-verified index seeks, and operational health/restore drills.

---

## Prerequisites

- Lessons [9.1](../01-inside-neo4j-storage-transactions-and-memory/README.md) to [9.7](../07-clustering-high-availability-and-read-scaling/README.md), and the OpenAlex slice from [Lesson 0.6](../../00-environment-setup/06-load-guided-project-dataset/README.md).

---

## Why the Old Way Failed vs. Why the New Way Wins

### Production Failure Story: "It Worked on My Laptop Dataset"
A team demoed a knowledge-graph recommender on 500 hand-picked papers. In production, with 2 million, the load script created duplicates because it used `CREATE`, the lookup used a label scan, and the PageRank job ran on the serving instance during peak traffic. Nothing was *wrong* in the code that ran on 500 rows, and no one had written down what "good" meant. The rebuilt pipeline has a **definition of done per stage**, each checked by a script, so a regression fails the build instead of a customer.

| Stage | Old Way | New Way (checked) |
| :--- | :--- | :--- |
| **Schema** | Created by hand once | Constraints in code, verified with `SHOW CONSTRAINTS` |
| **Load** | `CREATE`, rerun duplicates | `MERGE` plus a uniqueness constraint, second run changes nothing |
| **Analytics** | Run once, forgotten | Scheduled GDS job, writes new properties, asserts modularity |
| **Serving** | Ad-hoc queries | Repository layer, `PROFILE` asserts an index seek |
| **Operations** | Hope | Health check, backup, restore drill |

---

## Real-World Analogy & First-Principles Mental Model

Building a knowledge-graph service is like **opening a restaurant, not cooking one dinner**. A good dinner (a working demo) is not an operation. The operation is the repeatable kitchen: ingredients checked in (load), recipes written down (schema and queries), a health inspection (checks), a backup generator (cluster) and a way to find out when something is wrong (monitoring).

> [!model]
> Think of the 5-stage build as a **CI/CD assembly line with automated quality gates**: Stage 1 checks the blueprint (`SHOW CONSTRAINTS`), Stage 2 tests idempotency (`counts() == first`), Stage 3 checks analytics (`communityCount`, `modularity`), Stage 4 inspects query plans (`IndexSeek` in `PROFILE`), and Stage 5 verifies uptime (`m9_health_check.py` + restore drill).

> [!pitfall]
> **Using `CREATE` or merging on mutable properties (like timestamps) in Stage 2.** Re-running the loader will fail `assert counts() == first` and create duplicate nodes. Always `MERGE` on the `UNIQUE`-constrained business key and apply mutable attributes with `SET`.

---

## The Build: Five Stages, Five Checks

#### Build and Analytics (Stages 1–3)

```mermaid
flowchart TD
  S1["1. Schema:<br/>constraints & indexes"] --> S2["2. Load:<br/>MERGE, batched"]
  S2 --> S3["3. Analytics:<br/>GDS write"]
  S1 -.-> C1["check: constraints exist"]
  S2 -.-> C2["check: counts & idempotent"]
  S3 -.-> C3["check: modularity & converged"]
```

#### Serve and Operate (Stages 4–5)

```mermaid
flowchart TD
  S4["4. Serve: repo & PROFILE"] --> S5["5. Operate: health & backup"]
  S4 -.-> C4["check: index seek, low DbHits"]
  S5 -.-> C5["check: restore drill passes"]
```

*Caption: Every stage ends in a check. The build is finished only when all five pass.*

**Pinned Versions:** `Python 3.12+`, `neo4j 6.x`, `graphdatascience 1.x`, `Neo4j 5.x`

Create `src/m9_build.py`. It reuses the files from earlier lessons and runs the whole pipeline with assertions:

```python
import json
import os
from pathlib import Path

from graphdatascience import GraphDataScience
from neo4j import GraphDatabase

URI = os.environ["NEO4J_URI"]
AUTH = (os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"])
DATA = Path("data/openalex_slice.jsonl")


def stage1_schema(driver) -> None:
    driver.execute_query("CREATE CONSTRAINT work_id IF NOT EXISTS FOR (w:Work) REQUIRE w.openalex_id IS UNIQUE")
    driver.execute_query("CREATE INDEX work_year IF NOT EXISTS FOR (w:Work) ON (w.publication_year)")
    driver.execute_query("CALL db.awaitIndexes(60)")
    names = {r["name"] for r in driver.execute_query("SHOW CONSTRAINTS YIELD name RETURN name")[0]}
    assert "work_id" in names, "constraint work_id missing"


def stage2_load(driver) -> int:
    rows = [json.loads(line) for line in DATA.read_text(encoding="utf-8").splitlines() if line.strip()]
    nodes = """
    UNWIND $rows AS row
    MERGE (w:Work {openalex_id: row.id})
      SET w.title = row.title, w.publication_year = row.publication_year
    """
    # Second pass, as in Lesson 3.7: MATCH both ends so references outside the slice are ignored
    cites = """
    UNWIND $rows AS row
    MATCH (w:Work {openalex_id: row.id})
    UNWIND coalesce(row.referenced_works, []) AS ref_id
    MATCH (c:Work {openalex_id: ref_id})
    MERGE (w)-[:CITES]->(c)
    """

    def load() -> None:
        for q in (nodes, cites):
            for i in range(0, len(rows), 500):
                driver.execute_query(q, rows=rows[i:i + 500])

    load()

    def counts():
        r = driver.execute_query(
            "MATCH (w:Work) WITH count(w) AS works "
            "MATCH ()-[c:CITES]->() RETURN works, count(c) AS cites"
        )[0][0]
        return r["works"], r["cites"]

    first = counts()
    load()                                      # run it again: must change nothing
    assert counts() == first, "load is not idempotent"
    return first[0]


def stage3_analytics() -> float:
    gds = GraphDataScience(URI, auth=AUTH)
    G, _ = gds.graph.project("build-und", "Work", {"CITES": {"orientation": "UNDIRECTED"}})
    try:
        res = gds.leiden.write(G, writeProperty="communityId", randomSeed=42)
        assert res["communityCount"] >= 2, "no communities found"
        return float(res["modularity"])
    finally:
        G.drop()
        gds.close()


def stage4_serve(driver) -> None:
    _, summary, _ = driver.execute_query(
        "PROFILE MATCH (w:Work {openalex_id: $id}) RETURN w.title", id="W-NOPE"
    )
    ops = []

    def walk(p):
        ops.append(p["operatorType"])
        for c in p.get("children", []):
            walk(c)

    walk(summary.profile)
    assert any("IndexSeek" in o for o in ops), f"lookup is not using the index: {ops}"


def main() -> None:
    with GraphDatabase.driver(URI, auth=AUTH) as driver:
        stage1_schema(driver)
        works = stage2_load(driver)
        modularity = stage3_analytics()
        stage4_serve(driver)
    print(f"PASS  works={works}  modularity={modularity:.2f}")
    print("Stage 5 is operational: run src/m9_health_check.py and the restore drill from Lesson 9.6")


if __name__ == "__main__":
    main()
```

**Expected Output (shape):**
```text
PASS  works=1800  modularity=0.58
Stage 5 is operational: run src/m9_health_check.py and the restore drill from Lesson 9.6
```

> [!TIP]
> If a stage fails, the assertion message tells you which one. Fix that stage, then rerun the whole script. Because the load uses `MERGE`, rerunning is always safe.

---

## Module 9 Review Checklist

| Skill | You can... | Lesson |
| :--- | :--- | :--- |
| **Internals** | Explain index-free adjacency, the log, page cache vs heap | 9.1 |
| **Projections** | Project, estimate, choose `stream`, `stats`, `mutate`, `write`, drop | 9.2 |
| **Centrality and communities** | Pick PageRank, betweenness, WCC, Leiden and judge them | 9.3 |
| **Similarity and embeddings** | Jaccard, FastRP, KNN, avoid leakage | 9.4 |
| **Drivers** | One driver, managed transactions, parameters, bookmarks | 9.5 |
| **Operations** | Compose, RBAC, backup and restore drill, monitoring | 9.6 |
| **Clusters** | Quorum, topology, routing, what a cluster is not | 9.7 |

---

## Practice Exercises

### Easy: Which Stage Failed?
The output says `AssertionError: load is not idempotent`. Which stage, and what is the likely cause?

<details>
<summary>Show Solution</summary>

Stage 2. The load uses `CREATE` somewhere, or `MERGE` on a pattern including properties that differ between runs (for example a timestamp) instead of merging on the unique key and using `SET` for the rest.

</details>

### Medium: Add a Check
Add a stage-3 check that fails if PageRank did not converge.

<details>
<summary>Show Solution</summary>

Call `gds.pageRank.write(G, writeProperty="pagerank", maxIterations=30)` and `assert res["didConverge"], "PageRank did not converge"`.

</details>

### Hard: Make It Cluster-Ready
List the changes to the build script so it runs against a 3-primary cluster.

<details>
<summary>Show Solution</summary>

Use a `neo4j://` URI, pass `database_="openalex"`, send the GDS job to a secondary (a connection to that member or a dedicated analytics instance), rely on `execute_query`'s shared bookmarks so `counts()` sees the load, and keep every write idempotent so driver retries after failover are harmless.

</details>

### Architecture: 2-Minute Interview Answer
*Prompt:* "Walk me through taking a Neo4j prototype to production."

<details>
<summary>Show Solution</summary>

"First the model and constraints: question-driven schema, unique constraints on business keys, indexes for entry points. Then an idempotent, batched load with `MERGE` and a rerun test. I verify read paths with `PROFILE` for index seeks and low DbHits. Analytics runs in GDS on a projection, writes new properties after a `stats` sanity check, and runs on a secondary or an analytics instance. The service uses one driver, managed transactions, parameters and `neo4j://`. Operations: Compose or Kubernetes with sized heap and page cache, per-service users and roles, TLS, off-host backups with a monthly restore drill, and alerts on page-cache hit ratio, long transactions and disk. For availability, three primaries plus secondaries. Each step has a check that fails the pipeline."

</details>

---

## Practice Labs & Active Recall

### Lab 1: 5-Stage "Definition of Done" Build Gate
> [!exercise]
> **Goal:** Run the 5 automated verification assertions for the OpenAlex Neo4j build: (1) `SHOW CONSTRAINTS`, (2) idempotent double-load count check, (3) GDS `modularity > 0.3`, (4) `PROFILE` `IndexSeek`, and (5) health check.
>
> **Concrete Input:**
> - OpenAlex slice: `1,000` `:Work` nodes, `4,500` `:CITES` edges.
>
> **Expected Output:**
> - `load_count_1 == load_count_2`
> - `leiden.modularity > 0.3` and `communityCount >= 2`
> - `PROFILE MATCH (w:Work {id: $id}) RETURN w` plan contains `NodeUniqueIndexSeek` (0 `NodeByLabelScan`).
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> # Stage 2: Idempotency assertion
> c1 = count_nodes_and_rels(driver)
> load_openalex_slice(driver, rows)
> c2 = count_nodes_and_rels(driver)
> assert c1 == c2, f"Non-idempotent load: {c1} != {c2}"
>
> # Stage 4: Plan assertion
> summary = driver.execute_query("PROFILE MATCH (w:Work {id: $id}) RETURN w", id="W1001").summary
> assert "NodeUniqueIndexSeek" in str(summary.profile), "Missing index seek!"
> ```
> **Why it works:** Encoding each stage's "definition of done" as a loud-failing Python assertion catches missing constraints, `CREATE`-instead-of-`MERGE` bugs, and label scans before they reach 2M+ nodes in production.
>
> </details>

### Lab 2: Pre-Deploy Incident Simulation (Label Scan + Un-Gated GDS)
> [!exercise]
> **Goal:** Diagnose why a build that passed on 500 laptop rows timed out in staging at 2M rows, and fix both regressions.
>
> **Concrete Input:**
> - Staging log: `GET /works/W1001` took `3.8 s` (`dbHits: 2,000,000`); nightly GDS job failed with `OutOfMemoryError`.
>
> **Expected Output:**
> - `CREATE CONSTRAINT work_id` restores `dbHits` from `2,000,000` to `2` (`<2 ms`).
> - Adding `gds.graph.project.estimate` + `gds.graph.drop` in `finally` prevents GDS OOM.
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> - **Fix 1:** Missing `UNIQUE` constraint on `:Work(id)` caused a full `NodeByLabelScan` at 2M nodes (invisible on 500 rows!).
> - **Fix 2:** Estimating projection RAM and dropping projections in `finally` prevents heap exhaustion across scheduled runs.
>
> </details>

### Spot the Bug: The "Works on 500 Rows" Pipeline
> [!exercise]
> **Find the 2 bugs** in this build script:
> ```python
> def stage2_load(driver, rows):
>     driver.execute_query("UNWIND $rows AS r CREATE (w:Work {id: r.id, updated: datetime()})", rows=rows)
>
> def stage3_analytics(driver):
>     driver.execute_query("CALL gds.graph.project('g', 'Work', 'CITES')")
>     driver.execute_query("CALL gds.pageRank.write('g', {writeProperty: 'pr'})")
>     # no drop, no convergence check
> ```
>
> <details>
> <summary>Show Fix & Explanation</summary>
>
> 1. **Bug 1 (`CREATE` instead of `MERGE` + `UNIQUE` constraint):** Running `stage2_load` twice doubles every `:Work` node. **Fix:** Create `CONSTRAINT work_id FOR (w:Work) REQUIRE w.id IS UNIQUE` in Stage 1, and use `MERGE (w:Work {id: r.id}) SET w.updated = datetime()`.
> 2. **Bug 2 (No `.estimate()`, no `didConverge` check, no `gds.graph.drop`):** Leaks projection RAM on every run and could promote unconverged PageRank scores. **Fix:** Run `.estimate()`, assert `didConverge == True`, and call `gds.graph.drop('g', false)` in `finally`.
>
> </details>

### What Breaks at 10x Scale? & Trace
At 10x scale (`20M` `:Work` nodes, `250M` `:CITES` edges):
- **Unindexed `MERGE`:** `20M` label scans = ~10 hours and locked heap; **with `UNIQUE` constraint**, `20M` rows in `2,000`-row `UNWIND` batches load in ~6 minutes.
- **Unverified `PROFILE`:** A single `NodeByLabelScan` on `20M` nodes costs `~20M` dbHits (`~4–8 s` per request), collapsing API throughput at 50 req/s.
- **End-to-end 10x trace:** Stage 1 (`UNIQUE` constraints) -> Stage 2 (`UNWIND` + `MERGE`, ~6 min) -> Stage 3 (secondary GDS `.estimate()` + `PageRank`/`Leiden` + `drop()`, ~45 s) -> Stage 4 (`PROFILE` `IndexSeek` <3 ms) -> Stage 5 (`pagecache >98%` + monthly restore drill).

### When to Use vs. When NOT to Use the Full 5-Stage Build Gate
| Scenario | Use Full 5-Stage Gate? | Why / Anti-Pattern |
| :--- | :--- | :--- |
| **Production Neo4j service or shared KG** | **Yes** | Catches schema, idempotency, analytics, and query-plan regressions in CI/staging. |
| **One-off exploratory notebook on 500 static rows** | **No** | Skip cluster/restore-drill overhead while still keeping `UNIQUE` constraints + `MERGE`. |
| **Deploying without `PROFILE` or restore drills ("it worked locally")** | **No (anti-pattern)** | Label scans and unreadable backups only surface under production scale or outages. |

### Explain Out Loud in 60s (Active Recall)
1. **Why do bugs like `CREATE` instead of `MERGE` or missing indexes hide on 500-row laptop tests?**
   <details><summary>Model Answer</summary>On 500 rows, a full `NodeByLabelScan` takes <1 ms and a single run doesn't show duplicate nodes; at 2M+ nodes or on retries, label scans time out and `CREATE` doubles the graph.</details>
2. **What are the 5 stages of a production Neo4j build and one loud check for each?**
   <details><summary>Model Answer</summary>1) Schema (`SHOW CONSTRAINTS`), 2) Load (`counts(run2) == counts(run1)`), 3) Analytics (`didConverge == True`, `modularity > 0.3`), 4) Serving (`NodeUniqueIndexSeek` in `PROFILE`), and 5) Operations (`pagecache >98%` + scratch restore drill).</details>
3. **Why should GDS analytics and operational health checks be treated as part of the build rather than an afterthought?**
   <details><summary>Model Answer</summary>An unmeasured analytics job can OOM or evict the serving page cache, and an untested backup can leave you unrecoverable during an incident—verifying them in the build pipeline prevents production surprises.</details>

---

## Quiz

1. Why does the load use `MERGE` on a uniquely constrained key?
   - A) Reruns and retries create no duplicates, and the constraint backs the lookup with an index
   - B) `CREATE` is not allowed
   - C) It makes queries slower
   - D) It disables the cache
2. Which GDS mode did the build use to persist communities?
   - A) `write`
   - B) `stream`
   - C) `estimate`
   - D) `drop`
3. What does `PROFILE` check in stage 4?
   - A) That the lookup uses an index seek, not a label scan
   - B) The password
   - C) The disk size
   - D) The cluster topology
4. Which feature protects against losing a single server?
   - A) A cluster with 3 primaries
   - B) A larger page cache
   - C) More indexes
   - D) `EXPLAIN`
5. Which statement is true?
   - A) A cluster does not replace backups
   - B) A cluster is a backup
   - C) More servers means faster writes
   - D) Secondaries vote in elections

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A** · 4. **A** · 5. **A**

</details>

[Take the full 16-question quiz →](/practice/quizzes/kg-neo4j-review/)

---

## Interview questions

> [!interview]
> Walk me through taking a Neo4j knowledge-graph prototype from a 500-node laptop script to a production service.

<details><summary>What a strong answer covers</summary>

- **Schema & Load:** Define `UNIQUE` constraints and entry-point indexes in code (`SHOW CONSTRAINTS`), then load in batches with `MERGE` on constrained keys and assert idempotency across reruns.
- **Serving & Analytics:** Verify hot read queries with `PROFILE` (`IndexSeek`, low DbHits), run GDS on a secondary/analytics instance (checking `didConverge`/modularity) and write results back for plain Cypher serving.
- **Drivers & Ops:** Use one `neo4j://` driver per process with managed transactions, sized page cache (>98% hit ratio), least-privilege RBAC + TLS, off-host backups with monthly restore drills, and a 3-primary + secondary cluster for HA and read scaling.

</details>

> [!interview]
> In `m9_build.py`, Stage 2 raises `AssertionError: load is not idempotent`. What are the most common root causes?

<details><summary>What a strong answer covers</summary>

- Using `CREATE` instead of `MERGE` for nodes or relationships.
- Including mutable properties (such as `updated_at` timestamps) inside the `MERGE` pattern instead of merging solely on the `UNIQUE`-constrained key (`openalex_id`) and setting other properties with `SET`.
- Missing `UNIQUE` constraints under concurrent writes.

</details>

> [!interview]
> What changes are needed to run `m9_build.py` safely against a 3-primary, 2-secondary Neo4j cluster?

<details><summary>What a strong answer covers</summary>

- Connect with `neo4j://` (or `neo4j+s://`) and pass `database_="openalex"` explicitly.
- Route the Stage 3 GDS job to a secondary or dedicated analytics instance so it does not evict hot page-cache data on the primaries.
- Rely on `execute_query`'s shared bookmark manager so Stage 2's `counts()` verification waits for any secondary reads to catch up.

</details>

---

> [!cheatsheet] Module 9 Neo4j in Depth — Master Cheat Sheet
> ### 1. Five-Stage Production Build
> - **Stage 1 (Schema):** `CREATE CONSTRAINT ... IS UNIQUE`, `CREATE INDEX`, `CALL db.awaitIndexes(60)`, verify `SHOW CONSTRAINTS`.
> - **Stage 2 (Load):** Batched `UNWIND` + `MERGE` on constrained keys; rerun and assert `counts() == first`.
> - **Stage 3 (Analytics):** GDS projection + `stats` check + `write` (`didConverge`, `modularity`) + `G.drop()`.
> - **Stage 4 (Serve):** One `Driver` per process, parameterised managed transactions, `PROFILE` asserts `IndexSeek`.
> - **Stage 5 (Operate):** Sized page cache (>98% hit ratio), RBAC + TLS, off-host backups + restore drill, 3-primary cluster.
>
> ### 2. End-to-End Verification Checklist
> - [ ] All business keys have `UNIQUE` constraints verified by `SHOW CONSTRAINTS`
> - [ ] Loader is proven idempotent across consecutive runs (`counts() == first`)
> - [ ] GDS projections are estimated, checked (`didConverge` / `modularity`), written back, and dropped
> - [ ] `PROFILE` confirms `IndexSeek` on primary read paths, and health/restore drills pass

---

## Guided Project Update
- **Added:** `src/m9_build.py`, the five-stage pipeline with checks. The OpenAlex graph is now loaded, analysed, served and operable.

---

## Summary
1. A production graph is a pipeline with a check at every stage.
2. Idempotent loads, indexed lookups and measured analytics make reruns safe.
3. Operations (backup drills, monitoring, clusters) are part of the build, not an afterthought.
4. You now have the full Neo4j path: model, Cypher, tuning, data science, applications and operations.

---

## Glossary
- **Idempotent load:** A load that can run again and change nothing.
- **Definition of done:** The explicit, checkable condition that a stage is finished.
- **Restore drill:** A scheduled proof that a backup can be restored.

---

## Next Lesson
You have finished the Neo4j in Depth track. To combine it with the semantic-web side, revisit [Lesson 8.4: GraphRAG and LLM-KG Integration](../../08-kg-construction-and-hybrid-systems/04-graphrag-and-llm-kg-integration/README.md), or return to the [course overview](../../README.md).

---

## Further Reading
- [Neo4j Getting Started: Graph Data Modeling](https://neo4j.com/docs/getting-started/data-modeling/) — Neo4j Official Documentation
- [Neo4j Operations Manual](https://neo4j.com/docs/operations-manual/current/) — Neo4j Official Documentation
- [Neo4j GraphAcademy: free courses](https://graphacademy.neo4j.com/) — Neo4j
