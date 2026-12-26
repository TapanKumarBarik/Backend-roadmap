# pgvector and Postgres

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of pgvector:**
> **Ask for the nearest rows in the one form the planner recognises, and then check the plan.** The form is `ORDER BY embedding <=> query ASC LIMIT k` (or another of the four distance operators), with a bare distance operator (no arithmetic around it), the ascending direction, and an index built with the operator class that belongs to that operator. Anything else still returns correct rows, silently, by reading the whole table. Nothing in the result tells you which of the two happened. Only `EXPLAIN` does, and so does the clock.

---

After this lesson you can start a real Postgres with pgvector in a container and read its version and settings from the server instead of from memory, write the four distance operators and say which index operator class each one needs, show with `EXPLAIN (ANALYZE)` whether a query used an index or read the whole table, build an HNSW index and an IVFFlat index on 100,000 vectors and measure their size, build time, recall and latency against an exact scan, explain what the `WHERE` clause does to an index scan (and what the iterative scan setting changes), and say what updates leave behind in the table and what `VACUUM` and `REINDEX` do about it. Every number below was produced on this machine on 2026-12-26 with the versions named in Section 5, and the places where the numbers are not typical are marked.

## 1. The question this lesson answers

Lesson 09 ended with a choice: for a collection of a few hundred thousand chunks, an extension to the database you already run is often enough. Lesson 10 takes that option and tests it. If your application stores its users, documents and permissions in Postgres, can the vectors live in the same database, as one more column, and be searched with SQL? What does that give you (joins, transactions, backups, the `WHERE` clause you already know), what does it cost (memory shared with everything else, index builds that take minutes, rows that pile up after updates), and which settings decide whether a vector query is fast and complete, fast and incomplete, or complete and slow?

---

## 2. Visual Mental Models: One Planner Decision and One Filter Decision

### The decision that happens on every query

```mermaid
flowchart TD
    A["SQL: ORDER BY embedding op query LIMIT k"] --> B["Is the ORDER BY a bare distance operator, ascending?"]
    B -- yes --> C["Index scan: HNSW or IVFFlat"]
    B -- no --> D["Read every row, compute every distance, sort"]
    C --> E["Fast, approximate: recall below 1"]
    D --> F["Slow, exact: recall 1.0"]
```

Postgres does not know what a vector is. It knows that an index can return rows in the order of an operator, and the planner may use that index only when the `ORDER BY` is exactly that operator on the indexed column. If you write `1 - (embedding <=> q)` instead, the planner sees an arithmetic expression it cannot ask the index about, and it falls back to the left-hand branch without telling you. The pgvector README states the rule in one line: the `ORDER BY` must be the result of a distance operator, not an expression, in ascending order. Section 5 shows both plans for the same question on the same table.

### The decision that a filter adds

```mermaid
flowchart TD
    Q["WHERE tenant = 7 plus ORDER BY distance LIMIT 10"] --> P1["Plan A: walk the vector index and check the filter on each candidate"]
    Q --> P2["Plan B: find the tenant rows with a btree, then sort them by distance"]
    P1 --> R1["Cheap to start, may stop short of 10 rows, recall below 1"]
    P2 --> R2["Exact, and the cost grows with the size of the slice"]
```

The vector index knows nothing about tenants. Plan A asks it for candidates and throws away those that fail the filter, so a selective filter leaves few survivors, and the iterative scan setting exists to keep asking until enough survive. Plan B ignores the vector index and computes distances for the matching rows only. Which of the two the planner picks is a cost estimate, and Section 5 shows a case where it picked the slower and less complete one.

### What an update leaves behind

```mermaid
flowchart TD
    U["UPDATE items SET embedding = new vector"] -- writes --> N["A new row version in the table"]
    U -- leaves --> O["The old row version: dead, but still on disk"]
    O -- VACUUM --> F["Its space is marked reusable"]
    F -- does not --> S["Shrink the file for the operating system"]
```

Postgres does not overwrite a row in place. An update writes a new version and keeps the old one until no running query can still see it, and `VACUUM` is what finally reclaims it. A vector row is wide (384 floats of 4 bytes is 1,536 bytes of vector alone), so the dead versions of vector rows add up faster than those of narrow rows. Section 5 counts them.

### The four operators and the index classes that serve them

| Operator | What it returns | Operator class (HNSW) | Operator class (IVFFlat) |
|---|---|---|---|
| `<=>` | cosine distance, 1 minus the cosine similarity | `vector_cosine_ops` | `vector_cosine_ops` |
| `<->` | L2 (Euclidean) distance | `vector_l2_ops` | `vector_l2_ops` |
| `<#>` | the **negative** inner product | `vector_ip_ops` | `vector_ip_ops` |
| `<+>` | L1 (taxicab) distance | `vector_l1_ops` | not offered |

The two rightmost columns were read from the server's catalog (`pg_opclass`, joined with `pg_am`) on this machine, not copied from a page: the HNSW method listed four classes for the `vector` type, the IVFFlat method three, with no L1 class. The negative sign on `<#>` is there so that "ascending" means "most similar first" for all four operators, which is what an index scan can deliver. Section 4 shows that a descending sort on `<#>` returns the worst matches first.

---

## 3. Worked Example: One Question Through Four Operators

> [!NOTE]
> **Built from real data, not an incident.** The 112 chunks are the Markdown-structured chunks of lesson 07 (128-token sections with a heading path, from two documents of this repository), embedded with all-MiniLM-L6-v2. The question is the first of the 20 hand-written questions used since lesson 06. The tenant labels in this table are made up (chunks starting on a multiple of 10 characters belong to tenant A, the others to tenant B) and exist only so that a column can be filtered on.

Take the question "Which port must I use for the frontend so that Google sign-in works locally, and why?" and ask the table for its three nearest chunks under each operator. The four operators return the same three chunks in the same order, 13, 12 and 74, with distances that differ in scale: cosine distance 0.317, 0.3204 and 0.5608; L2 distance 0.7962, 0.8005 and 1.059; negative inner product -0.683, -0.6796 and -0.4392; L1 distance 12.3148, 12.4163 and 16.2529. They agree because MiniLM returns unit-length vectors, and for unit vectors the operators are rearrangements of one quantity: cosine distance equals 1 plus the negative inner product, and equals half the squared L2 distance. For the first chunk the table gave 0.685868 under all three formulas.

That agreement is a property of the data, not of the operators. A model that returns vectors of different lengths would rank the same chunks differently under `<=>`, `<->` and `<#>`, and the index you build fixes which ranking you can serve quickly. Section 4 builds the small version of this by hand, with three short vectors and no library.

**What goes wrong, and the fix.** The common mistake is to build the index with one operator class and query with another operator. A cosine query on an index built with `vector_l2_ops` is a valid query and returns correct rows, but the planner cannot use that index for it, and the query silently reads the whole table. The fix is a habit, not a setting: write down the operator you will query with, build the index with its class, and look at the plan once after the index exists (the lab does this, and the "Change one thing" exercise breaks it on purpose).

The same table also answers the question the earlier lessons asked of numpy. Taking the top 3 chunks by cosine distance in SQL, the answer lay in a retrieved chunk for 16 of the 20 questions and the whole answer in one retrieved chunk for 14 of 20, which is exactly lesson 07's result for Markdown chunks of 128 tokens with a path at k = 3. The top 5 of Postgres were identical to the top 5 of numpy for 20 of 20 questions. For 112 rows no index was created, so this is an exact scan, and it is the baseline that the approximate indexes below are measured against.

---

## 4. Runnable Python Example: The Operators and the Filter, by Hand

Both programs use only the standard library, so the Run button works. The first writes the four operators out and shows when they agree and when they do not, including the sign trap of `<#>`. The vectors are three small made-up documents and one query, **constructed** for the demonstration.

```python
"""The four pgvector distance operators, written out in plain Python on three small vectors."""
import math

def l2(a, b):        return math.sqrt(sum((x - y) ** 2 for x, y in zip(a, b)))          # <->
def neg_ip(a, b):    return -sum(x * y for x, y in zip(a, b))                           # <#>
def cosine(a, b):                                                                        # <=>
    na, nb = math.sqrt(sum(x * x for x in a)), math.sqrt(sum(y * y for y in b))
    return 1 - sum(x * y for x, y in zip(a, b)) / (na * nb)
def l1(a, b):        return sum(abs(x - y) for x, y in zip(a, b))                       # <+>

def unit(v):
    n = math.sqrt(sum(x * x for x in v)); return [x / n for x in v]

query = unit([1.0, 0.2, 0.0])
docs = {"near": unit([0.9, 0.3, 0.1]), "side": unit([0.2, 1.0, 0.1]), "far": unit([-0.5, 0.1, 1.0])}

print("unit vectors: all four operators rank the same, and cosine = 1 + negative inner product = L2^2 / 2")
print(f"{'doc':5} {'<=> cosine':>11} {'<-> L2':>9} {'<#> -ip':>9} {'<+> L1':>8} {'1+(-ip)':>9} {'L2^2/2':>8}")
for name, d in docs.items():
    print(f"{name:5} {cosine(query, d):11.4f} {l2(query, d):9.4f} {neg_ip(query, d):9.4f} {l1(query, d):8.4f} "
          f"{1 + neg_ip(query, d):9.4f} {l2(query, d) ** 2 / 2:8.4f}")

print("\nnon-unit vectors (the same documents, scaled): the operators now disagree")
scaled = {"near": [x * 0.5 for x in docs["near"]], "side": [x * 3.0 for x in docs["side"]], "far": [x * 1.0 for x in docs["far"]]}
for label, fn in (("<=> cosine", cosine), ("<-> L2", l2), ("<#> -ip", neg_ip), ("<+> L1", l1)):
    order = sorted(scaled, key=lambda n: fn(query, scaled[n]))
    print(f"  ORDER BY {label:10} ASC -> {order}")

print("\nthe sign trap: ORDER BY <#> DESC puts the WORST match first")
print("  ASC :", sorted(docs, key=lambda n: neg_ip(query, docs[n])))
print("  DESC:", sorted(docs, key=lambda n: neg_ip(query, docs[n]), reverse=True))
print("\nto show a similarity to a user, convert after the sort: similarity = -(<#>) for inner product, 1 - (<=>) for cosine")
```

**Output:**

```text
unit vectors: all four operators rank the same, and cosine = 1 + negative inner product = L2^2 / 2
doc    <=> cosine    <-> L2   <#> -ip   <+> L1   1+(-ip)   L2^2/2
near       0.0132    0.1624   -0.9868   0.2603    0.0132   0.0132
side       0.6172    1.1111   -0.3828   1.6628    0.6172   0.6172
far        1.4193    1.6848    0.4193   2.4239    1.4193   1.4193

non-unit vectors (the same documents, scaled): the operators now disagree
  ORDER BY <=> cosine ASC -> ['near', 'side', 'far']
  ORDER BY <-> L2     ASC -> ['near', 'far', 'side']
  ORDER BY <#> -ip    ASC -> ['side', 'near', 'far']
  ORDER BY <+> L1     ASC -> ['near', 'far', 'side']

the sign trap: ORDER BY <#> DESC puts the WORST match first
  ASC : ['near', 'side', 'far']
  DESC: ['far', 'side', 'near']

to show a similarity to a user, convert after the sort: similarity = -(<#>) for inner product, 1 - (<=>) for cosine
```

For unit vectors the three columns "cosine", "1 + negative inner product" and "L2 squared over 2" are identical to four decimals, which is the identity of Section 3. Once the same documents are scaled to different lengths, the four operators give four different orders: cosine still ranks near, side, far (it ignores length), L2 and L1 rank near, far, side (the long vector is far away in space), and the negative inner product ranks side first because its length multiplies the score. None of these is a bug. They answer different questions, and the index can serve only the one it was built for. The last block is the trap: `ORDER BY <#> DESC` lists far, side, near, the worst match first, because the operator already carries the minus sign. To show a similarity to a user, convert after the sort: the negative of `<#>`, or 1 minus `<=>`.

The second program models what a filter does to an index scan. It is **constructed**: each row of the ranking matches the filter with a fixed probability, independent of its distance, which is the same model lesson 09 used for post-filtering. `off` means the scan stops after `ef_search` candidates (40 here, the default read from the server in Section 5). `iterative` means it keeps going until k rows pass or `max_scan_tuples` (20,000 here, also read from the server) candidates have been seen.

```python
"""A model of a filtered index scan: how many of k results survive, with and without an iterative scan."""
import random, statistics

K, N = 10, 100_000
EF = 40            # hnsw.ef_search default read from the server
MAX_SCAN = 20_000  # hnsw.max_scan_tuples default

def results(share, iterative, rng):
    """Walk the ranking in order; every row matches the filter with probability `share` (constructed)."""
    found, seen = 0, 0
    limit = MAX_SCAN if iterative else EF
    while seen < limit and found < K:
        seen += 1
        if rng.random() < share:
            found += 1
    return found, seen

rng = random.Random(7)
print(f"k = {K}, ef_search = {EF}, max_scan_tuples = {MAX_SCAN:,}; 2,000 simulated queries per cell")
print(f"{'share matching':>14} | {'off: results':>12} | {'iterative: results':>18} {'rows visited':>13} {'queries short of k':>19}")
for share in (0.5, 0.1, 0.01, 0.001):
    off = [results(share, False, rng)[0] for _ in range(2000)]
    it = [results(share, True, rng) for _ in range(2000)]
    short = sum(1 for f, _ in it if f < K)
    print(f"{share:14.1%} | {statistics.mean(off):12.2f} | {statistics.mean(f for f, _ in it):18.2f} "
          f"{statistics.mean(s for _, s in it):13.0f} {short:19}")
print("\nrows visited is how many index candidates were looked at: the price of getting k results")
```

**Output:**

```text
k = 10, ef_search = 40, max_scan_tuples = 20,000; 2,000 simulated queries per cell
share matching | off: results | iterative: results  rows visited  queries short of k
         50.0% |        10.00 |              10.00            20                   0
         10.0% |         3.98 |              10.00           100                   0
          1.0% |         0.40 |              10.00           996                   0
          0.1% |         0.04 |               9.99          9969                  13

rows visited is how many index candidates were looked at: the price of getting k results
```

When half the rows match, 40 candidates are plenty. With 10 percent matching, the scan that stops at 40 candidates returns 3.98 rows of the 10 requested, and with 1 percent it returns 0.40 and with 0.1 percent 0.04. The iterative scan returns all 10 in every row but the last, at the price in the column "rows visited": about 100 candidates at 10 percent, 996 at 1 percent and 9,969 at 0.1 percent. At 0.1 percent it also fails: 13 of 2,000 simulated queries hit the 20,000-candidate limit before finding 10 rows and came back short, with no error. The model says nothing about the quality of the rows returned, only their number. Section 5 measures the real index on a real filter, and the recall column there is where the model and the index disagree.

---

## 5. Practical CLI Workflows: A Real Postgres, Two Indexes, One Filter

Everything in this section ran on this machine on 2026-12-26: PostgreSQL 17.12 with pgvector 1.0.0 in a Docker container from the `pgvector/pgvector:pg17` image, Python 3.13.14 with `psycopg` 3.3.11 and `numpy` 2.5.5 as the client, and `sentence-transformers` 6.3.0 for the 112-chunk table. The machine has 16 logical CPUs and was running other work, so timings vary by a factor of two between runs (the same HNSW build took 53 s in one run and 105 s and 175 s in later ones). Read the timings for their order of magnitude and the recalls and sizes for their value. These are plain blocks because they need the container and the libraries.

### Step 0: start the server and read what it says

```bash
docker run -d --name gen-pgv-W -p 127.0.0.1:55432:5432 -e POSTGRES_HOST_AUTH_METHOD=trust pgvector/pgvector:pg17
docker exec gen-pgv-W psql -U postgres -c "CREATE EXTENSION vector"
```

The password-free `trust` setting is for a throwaway container bound to `127.0.0.1` and for nothing else: a real database needs a password and a network policy. The port is published on the loopback address only. After the extension exists, `psql` reports what is installed:

```bash
docker exec gen-pgv-W psql -U postgres -c "\dx vector"
```

```text
                           List of installed extensions
  Name  | Version | Schema |                     Description                      
--------+---------+--------+------------------------------------------------------
 vector | 1.0.0   | public | vector data type and ivfflat and hnsw access methods
(1 row)
```

The next block asks the server for the facts the lesson relies on, and prints the failure that taught me a fact about the settings. Run in a brand-new session, `SHOW hnsw.ef_search` is an error until a vector query has run, because the extension's library is not loaded in the session before that. Everything after it is read from the server, not from a page:

```python
import psycopg
with psycopg.connect("host=127.0.0.1 port=55432 user=postgres dbname=postgres", autocommit=True) as db:
    print(db.execute("select extname, extversion from pg_extension where extname = 'vector'").fetchone())
    print(db.execute("select version()").fetchone()[0])
    for am in ("hnsw", "ivfflat"):
        r = db.execute("select opc.opcname from pg_opclass opc join pg_am am on am.oid = opc.opcmethod where am.amname = %s and opc.opcintype = 'vector'::regtype order by 1", (am,)).fetchall()
        print(am, [x[0] for x in r])
    try:
        db.execute("show hnsw.ef_search")
    except psycopg.Error as e:
        print("fresh session, before any vector query:", type(e).__name__, "-", str(e).splitlines()[0])
    db.execute("select '[1,2]'::vector <=> '[2,1]'::vector")
    print("after one vector query in the same session:")
    for g in ("hnsw.ef_search","hnsw.iterative_scan","hnsw.max_scan_tuples","hnsw.scan_mem_multiplier","ivfflat.probes","ivfflat.iterative_scan","ivfflat.max_probes"):
        try: print(g, "=", db.execute(f"show {g}").fetchone()[0])
        except Exception as e: print(g, "not found")
    print(db.execute("select oprname, oprcode::text from pg_operator where oprleft='vector'::regtype and oprright='vector'::regtype and oprname in ('<->','<#>','<=>','<+>') order by 1").fetchall())
    print(db.execute("show shared_buffers").fetchone()[0], db.execute("show max_parallel_workers_per_gather").fetchone()[0])
```

```text
('vector', '1.0.0')
PostgreSQL 17.12 (Debian 17.12-1.pgdg13+1) on x86_64-pc-linux-gnu, compiled by gcc (Debian 14.2.0-19) 14.2.0, 64-bit
hnsw ['vector_cosine_ops', 'vector_ip_ops', 'vector_l1_ops', 'vector_l2_ops']
ivfflat ['vector_cosine_ops', 'vector_ip_ops', 'vector_l2_ops']
fresh session, before any vector query: UndefinedObject - unrecognized configuration parameter "hnsw.ef_search"
after one vector query in the same session:
hnsw.ef_search = 40
hnsw.iterative_scan = strict_order
hnsw.max_scan_tuples = 20000
hnsw.scan_mem_multiplier = 1
ivfflat.probes = -1
ivfflat.iterative_scan = off
ivfflat.max_probes = 32768
[('<#>', 'vector_negative_inner_product'), ('<+>', 'public.l1_distance'), ('<->', 'public.l2_distance'), ('<=>', 'public.cosine_distance')]
128MB 2
```

The settings that matter are these: `hnsw.ef_search` is 40, `hnsw.iterative_scan` is `strict_order`, `hnsw.max_scan_tuples` is 20,000, `ivfflat.probes` is -1, `ivfflat.iterative_scan` is `off`. The README documents `-1` for the probes as "`sqrt(lists)`", and it says that version 1.0 enables iterative index scans for HNSW by default, which the server confirms. Anything you read about the defaults in older write-ups, or in earlier lessons of this track, may describe an older version: ask the server you run.

Two container facts come with this setup. The server memory defaults are small (`shared_buffers` 128 MB, `maintenance_work_mem` 64 MB, 2 parallel maintenance workers), and Docker gives a container 64 MB of shared memory (`HostConfig.ShmSize` read as 67,108,864 bytes). My first attempt to build an HNSW index with `maintenance_work_mem = '1GB'` and parallel workers failed with `could not resize shared memory segment ... to 1070632768 bytes: No space left on device`. Parallel builds put their working memory in shared memory, which the container did not have. The programs below set `max_parallel_maintenance_workers = 0` for the build, and `--shm-size` on `docker run` is the other way out.

### Step 1: the 112 real chunks, in SQL

This is the program behind Section 3. It uses the chunker and the embedder of lesson 07 (`markdown_chunks`, `embed` and `setup`, which load the two documents and the 20 gold questions), so it is a library-dependent block, shown for its SQL.

```python
import psycopg
from chunkers import *

docs, gold = setup()
DSN = "host=127.0.0.1 port=55432 user=postgres dbname=postgres"


def lit(v):
    return "[" + ",".join(f"{x:.8g}" for x in v) + "]"


with psycopg.connect(DSN, autocommit=True) as db:
    ver = db.execute("select extversion from pg_extension where extname = 'vector'").fetchone()[0]
    print("pgvector", ver, "|", db.execute("select version()").fetchone()[0].split(" on ")[0])
    db.execute("drop table if exists chunks")
    db.execute("""create table chunks (id serial primary key, doc text, heading text, start_char int, end_char int,
                  tenant text, content text, embedding vector(384))""")
    rows = [(d, p.strip(), s, e, docs[d][s:e], p + docs[d][s:e]) for d, t in docs.items() for s, e, p in markdown_chunks(t, 128)]
    E = embed([r[5] for r in rows])
    with db.cursor() as cur:
        for r, v in zip(rows, E):
            cur.execute("insert into chunks (doc, heading, start_char, end_char, tenant, content, embedding) values (%s,%s,%s,%s,%s,%s,%s::vector)",
                        (r[0], r[1], r[2], r[3], "A" if r[2] % 10 == 0 else "B", r[4], lit(v)))
    print(db.execute("select count(*), pg_size_pretty(pg_total_relation_size('chunks')) from chunks").fetchone(), "rows, table size")

    # 1. the four operators on one question
    Q = embed([g["q"] for g in gold])
    q = lit(Q[0])
    print("\nquestion:", gold[0]["q"])
    for op, name in [("<=>", "cosine distance"), ("<->", "L2 distance"), ("<#>", "negative inner product"), ("<+>", "L1 distance")]:
        r = db.execute(f"select id, round((embedding {op} %s::vector)::numeric, 4), left(heading, 40) from chunks order by embedding {op} %s::vector limit 3", (q, q)).fetchall()
        print(f"  {op} {name:24}", [(i, float(d)) for i, d, h in r])
    cos, l2, ip = db.execute("select embedding <=> %s::vector, embedding <-> %s::vector, embedding <#> %s::vector from chunks where id = 1", (q, q, q)).fetchone()
    print(f"  chunk 1: cosine distance {cos:.6f}, 1 + negative inner product = {1 + ip:.6f}, L2 squared / 2 = {l2 * l2 / 2:.6f}   (equal for unit vectors)")

    # 2. the SQL ranking against the numpy ranking, and the answer test of the earlier lessons
    touched = whole = agree = 0
    sims = Q @ E.T                                   # numpy cosine similarity of every question with every chunk
    for qi, g in enumerate(gold):
        top = db.execute("select id, doc, start_char, end_char from chunks order by embedding <=> %s::vector limit 5", (lit(Q[qi]),)).fetchall()
        agree += [r[0] for r in top] == [int(i) + 1 for i in np.argsort(-sims[qi])[:5]]
        touched += any(d == g["doc"] and s < g["end"] and e > g["start"] for _, d, s, e in top[:3])
        whole += any(d == g["doc"] and s <= g["start"] and e >= g["end"] for _, d, s, e in top[:3])
    print(f"\nSQL top 3 over the {len(rows)} real chunks: touched {touched} of 20, whole {whole} of 20 "
          "(lesson 07, Markdown 128 with path, k = 3: 16 and 14)")
    print(f"the top 5 of Postgres equal the top 5 of numpy for {agree} of 20 questions")
```

**Output:**

```text
pgvector 1.0.0 | PostgreSQL 17.12 (Debian 17.12-1.pgdg13+1)
(112, '312 kB') rows, table size

question: Which port must I use for the frontend so that Google sign-in works locally, and why?
  <=> cosine distance          [(13, 0.317), (12, 0.3204), (74, 0.5608)]
  <-> L2 distance              [(13, 0.7962), (12, 0.8005), (74, 1.059)]
  <#> negative inner product   [(13, -0.683), (12, -0.6796), (74, -0.4392)]
  <+> L1 distance              [(13, 12.3148), (12, 12.4163), (74, 16.2529)]
  chunk 1: cosine distance 0.685868, 1 + negative inner product = 0.685868, L2 squared / 2 = 0.685868   (equal for unit vectors)

SQL top 3 over the 112 real chunks: touched 16 of 20, whole 14 of 20 (lesson 07, Markdown 128 with path, k = 3: 16 and 14)
the top 5 of Postgres equal the top 5 of numpy for 20 of 20 questions
```

### Step 2: 100,000 vectors, an exact scan, an HNSW index and an IVFFlat index

The data are **constructed**: 1,000 random centres of 384 dimensions, each point a centre plus a little noise, normalised to unit length, 100,000 of them, with 200 queries made the same way. They behave like clusters of similar chunks, they are easier than real embeddings in some ways and harder in others, and **the recalls below are therefore statements about this data and not about your collection.** The tenant of each row is a random number from 0 to 99, so each tenant holds about 1 percent of the rows, and the tenant has nothing to do with the vector (the most favourable case for a filter, as in lesson 09). Recall is measured against the exact top 10 computed with numpy. Every query is run twice, once plainly for the recall and the client time, and once under `EXPLAIN (ANALYZE)` to read the time spent inside the server (`Execution Time`), for the first 40 queries. Server-side prepared statements are turned off, because a cached plan would otherwise survive a changed setting: in an earlier version of this script, a cached sequential-scan plan from the exact-scan measurement was reused for the "HNSW" runs and every one of them reported a recall of 1.000. That bug was found by a recall that was too good.

```python
import re, time
import numpy as np, psycopg

DSN = "host=127.0.0.1 port=55432 user=postgres dbname=postgres"
N, D, K, NQ, NS = 100_000, 384, 10, 200, 40
rng = np.random.default_rng(3)
centres = rng.standard_normal((1000, D), dtype=np.float32); centres /= np.linalg.norm(centres, axis=1, keepdims=True)
X = centres[rng.integers(0, 1000, N)] + 0.03 * rng.standard_normal((N, D), dtype=np.float32)
X /= np.linalg.norm(X, axis=1, keepdims=True)
Q = X[rng.integers(0, N, NQ)] + 0.03 * rng.standard_normal((NQ, D), dtype=np.float32)
Q /= np.linalg.norm(Q, axis=1, keepdims=True)
tenant = rng.integers(0, 100, N)                       # 100 tenants of about 1 percent each: CONSTRUCTED labels
truth = np.argsort(-(Q @ X.T), axis=1)[:, :K]          # exact top 10 by cosine: the reference for recall
rows7 = np.flatnonzero(tenant == 7)
truth7 = [rows7[np.argsort(-(X[rows7] @ q))[:K]] for q in Q]


def lit(v):
    return "[" + ",".join(f"{x:.7g}" for x in v) + "]"


def short(line):
    """The plan prints the 384-number query vector; show it as [...]."""
    return re.sub(r"'\[[^\]]*\]'", "'[...]'", line.strip())


def size(db, rel, kind="relation"):
    return db.execute(f"select pg_size_pretty(pg_{kind}_size(%s))", (rel,)).fetchone()[0]


def plan(db, sql, n=3):
    return " | ".join(short(r[0]) for r in db.execute("explain " + sql, (lit(Q[0]),)).fetchall()[:n])


def measure(db, label, sql, tr):
    """recall@10 over 200 queries, median time inside the server (EXPLAIN ANALYZE, Execution Time) and at the client,
    both over the first 40 queries."""
    rec, cms, sms = [], [], []
    for j, q in enumerate(Q):
        t = time.perf_counter(); ids = {r[0] for r in db.execute(sql, (lit(q),)).fetchall()}; c = (time.perf_counter() - t) * 1e3
        rec.append(len(ids & set(map(int, tr[j]))) / K)
        if j < NS:
            cms.append(c)
            txt = db.execute("explain (analyze) " + sql, (lit(q),)).fetchall()[-1][0]
            sms.append(float(re.search(r"Execution Time: ([\d.]+) ms", txt).group(1)))
    print(f"  {label:40} recall {np.mean(rec):.3f} | server {np.median(sms):7.2f} ms | client {np.median(cms):7.2f} ms")


with psycopg.connect(DSN, autocommit=True) as db:
    db.prepare_threshold = None                        # no server-side prepared statements: a cached plan would hide a changed setting
    t = []
    for _ in range(200):
        s = time.perf_counter(); db.execute("select 1").fetchall(); t.append((time.perf_counter() - s) * 1e3)
    print(f"round trip of 'select 1' from this client to the container: {np.median(t):.2f} ms (this is in every client time below)")
    db.execute("drop table if exists items")
    db.execute("create table items (id int primary key, tenant int, embedding vector(384))")
    t0 = time.perf_counter()
    with db.cursor().copy("copy items (id, tenant, embedding) from stdin") as cp:
        for i in range(N):
            cp.write_row((i, int(tenant[i]), lit(X[i])))
    db.execute("analyze items")
    print(f"loaded {N:,} x {D} (clustered, constructed) in {time.perf_counter() - t0:.1f} s; table {size(db, 'items', 'table')} "
          f"(raw vectors {N * D * 4 / 1e6:.0f} MB)")
    db.execute("set maintenance_work_mem = '1GB'")
    db.execute("set max_parallel_maintenance_workers = 0")
    SQL = "select id from items order by embedding <=> %s::vector limit 10"

    print("\nno index: an exact scan")
    measure(db, "exact scan", SQL, truth)
    print("  plan:", plan(db, SQL))

    t0 = time.perf_counter()
    db.execute("create index items_hnsw on items using hnsw (embedding vector_cosine_ops) with (m = 16, ef_construction = 64)")
    print(f"\nHNSW m=16 ef_construction=64: built in {time.perf_counter() - t0:.1f} s, index {size(db, 'items_hnsw')}")
    for ef in (10, 40, 100, 200):
        db.execute(f"set hnsw.ef_search = {ef}")
        measure(db, f"hnsw.ef_search = {ef}", SQL, truth)
    db.execute("set hnsw.ef_search = 40")
    print("  plan:", plan(db, SQL))

    trap = "select id from items order by 1 - (embedding <=> %s::vector) desc limit 10"
    print("\nthe same question with the distance wrapped in an expression, ORDER BY 1 - (embedding <=> q) DESC (first 40 queries):")
    full = db.execute("explain (analyze) " + trap, (lit(Q[0]),)).fetchall()
    print("  plan:", " | ".join(short(r[0]) for r in full if "Scan" in r[0] or "Execution" in r[0]))

    db.execute("drop index items_hnsw")
    t0 = time.perf_counter()
    db.execute("create index items_ivf on items using ivfflat (embedding vector_cosine_ops) with (lists = 316)")
    print(f"\nIVFFlat lists=316: built in {time.perf_counter() - t0:.1f} s, index {size(db, 'items_ivf')}")
    for pr in (1, 5, 20):
        db.execute(f"set ivfflat.probes = {pr}")
        measure(db, f"ivfflat.probes = {pr}", SQL, truth)
    db.execute("reset ivfflat.probes")
    measure(db, f"ivfflat.probes = default ({db.execute('show ivfflat.probes').fetchone()[0]})", SQL, truth)
    db.execute("drop index items_ivf")

    t0 = time.perf_counter()
    db.execute("create index items_hnsw on items using hnsw (embedding vector_cosine_ops) with (m = 16, ef_construction = 64)")
    FSQL = "select id from items where tenant = 7 order by embedding <=> %s::vector limit 10"
    print(f"\nfilter tenant = 7 matches {len(rows7)} of {N:,} rows ({len(rows7) / N:.1%}); HNSW rebuilt in {time.perf_counter() - t0:.1f} s")
    for mode in ("off", "strict_order", "relaxed_order"):
        for ef in (40, 200):
            db.execute(f"set hnsw.iterative_scan = {mode}"); db.execute(f"set hnsw.ef_search = {ef}")
            measure(db, f"iterative_scan={mode}, ef_search={ef}", FSQL, truth7)
    db.execute("reset hnsw.iterative_scan"); db.execute("reset hnsw.ef_search")
    print("  plan with only the vector index:", plan(db, FSQL, 4))
    db.execute("create index items_tenant on items (tenant)"); db.execute("analyze items")
    print("  plan after a btree index on tenant:", plan(db, FSQL, 4))
```

**Output:**

```text
round trip of 'select 1' from this client to the container: 0.72 ms (this is in every client time below)
loaded 100,000 x 384 (clustered, constructed) in 17.3 s; table 156 MB (raw vectors 154 MB)

no index: an exact scan
  exact scan                               recall 1.000 | server   26.57 ms | client   26.60 ms
  plan: Limit  (cost=22421.27..22422.43 rows=10 width=12) | ->  Gather Merge  (cost=22421.27..32144.25 rows=83334 width=12) | Workers Planned: 2

HNSW m=16 ef_construction=64: built in 104.6 s, index 195 MB
  hnsw.ef_search = 10                      recall 0.798 | server    0.51 ms | client    5.43 ms
  hnsw.ef_search = 40                      recall 0.945 | server    0.60 ms | client    2.96 ms
  hnsw.ef_search = 100                     recall 0.990 | server    0.91 ms | client    3.98 ms
  hnsw.ef_search = 200                     recall 1.000 | server    2.55 ms | client   13.30 ms
  plan: Limit  (cost=692.64..710.77 rows=10 width=12) | ->  Index Scan using items_hnsw on items  (cost=692.64..182004.00 rows=100000 width=12) | Order By: (embedding <=> '[...]'::vector)

the same question with the distance wrapped in an expression, ORDER BY 1 - (embedding <=> q) DESC (first 40 queries):
  plan: ->  Parallel Seq Scan on items  (cost=0.00..20625.00 rows=41667 width=12) (actual time=0.027..68.113 rows=33333 loops=3) | Execution Time: 80.779 ms

IVFFlat lists=316: built in 10.8 s, index 158 MB
  ivfflat.probes = 1                       recall 0.995 | server    0.38 ms | client    2.29 ms
  ivfflat.probes = 5                       recall 1.000 | server    1.02 ms | client    9.07 ms
  ivfflat.probes = 20                      recall 1.000 | server    4.28 ms | client   13.42 ms
  ivfflat.probes = default (-1)            recall 1.000 | server    3.64 ms | client   10.27 ms

filter tenant = 7 matches 1045 of 100,000 rows (1.0%); HNSW rebuilt in 175.3 s
  iterative_scan=off, ef_search=40         recall 0.045 | server    0.81 ms | client    4.37 ms
  iterative_scan=off, ef_search=200        recall 0.198 | server    3.97 ms | client   18.96 ms
  iterative_scan=strict_order, ef_search=40 recall 0.601 | server   49.30 ms | client   91.82 ms
  iterative_scan=strict_order, ef_search=200 recall 0.673 | server   65.74 ms | client  117.99 ms
  iterative_scan=relaxed_order, ef_search=40 recall 0.824 | server   44.40 ms | client  101.33 ms
  iterative_scan=relaxed_order, ef_search=200 recall 0.836 | server   40.48 ms | client   77.73 ms
  plan with only the vector index: Limit  (cost=692.64..2408.00 rows=10 width=12) | ->  Index Scan using items_hnsw on items  (cost=692.64..182006.64 rows=1057 width=12) | Order By: (embedding <=> '[...]'::vector) | Filter: (tenant = 7)
  plan after a btree index on tenant: Limit  (cost=692.64..2351.50 rows=10 width=12) | ->  Index Scan using items_hnsw on items  (cost=692.64..182006.73 rows=1093 width=12) | Order By: (embedding <=> '[...]'::vector) | Filter: (tenant = 7)
END
```

Read the output in this order.

**Sizes.** `pg_size_pretty` prints binary megabytes (1,048,576 bytes), and the raw vectors are exactly 153,600,000 bytes, which is 146.5 of those. The table is 156 for 146.5 of raw vectors, so about 6 percent of overhead on rows of 1,536 bytes of vector plus an id, a tenant and the row header. The HNSW index with `m = 16` and `ef_construction = 64` is 195, which is 1.33 times the raw vectors and more than the table it indexes, and table and index together are 351, 2.4 times the raw data. The IVFFlat index with 316 lists is 158, 1.08 times. An earlier version of this lesson claimed 1.5 to 2.5 times for HNSW and 0.1 to 0.2 times for IVFFlat; neither range matches what this server built, and both numbers depend on the vector size, `m` and the dimension, so measure yours. The index sizes were read with `pg_relation_size`.

**Build time.** HNSW took 105 s here and IVFFlat 11 s, on a machine that was also doing other work. Both builds ran with `maintenance_work_mem = '1GB'` and one worker. IVFFlat needs data in the table when it is built (it clusters a sample of it), and the README says the same: create it after the table has some data.

**Exact scan.** 26.6 ms inside the server for 100,000 vectors, with a parallel sequential scan on 2 workers and recall 1.000 by definition.

**HNSW.** The recall rises with `ef_search`: 0.798 at 10, 0.945 at 40 (the default), 0.990 at 100 and 1.000 at 200, while the time inside the server rises from 0.5 ms to 2.6 ms. The client times are larger and noisier because they include the round trip and the parsing of a 384-number literal (a plain `SELECT 1` took 0.72 ms from this client in this run, and 16 ms in an earlier run of the same setup on a busier moment, which is how noisy the client side is), so the server column is the better one for comparing settings. At the default, the index answered in about 0.6 ms against 26.6 ms for the scan, and found 94.5 percent of the true top 10.

**The expression trap.** The line after the HNSW block shows the plan for `ORDER BY 1 - (embedding <=> q) DESC`: a Parallel Seq Scan. The query is correct and gets recall 1.0, and it reads the whole table. Run under `EXPLAIN (ANALYZE, BUFFERS)` in the next program, it took 106.1 ms of server time against 3.4 ms for the bare operator (with the same index in place), and it touched 20,112 buffers against 592. That is the property that makes the trap dangerous: the wrong query is not an error, it is a correct answer, and it passes every functional test.

**IVFFlat.** On this data it did better than HNSW at every setting: 0.995 recall at `probes = 1` in 0.38 ms, and 1.000 from 5 probes on. Do not read that as a ranking of the two methods. These are 1,000 tight clusters and 316 lists, which suits k-means, and the next program shows how fast IVFFlat degrades when the data stops looking like what it was built on. The default `probes = -1` (that is, the square root of 316, about 18) gave 1.000 in 3.6 ms.

**The filter.** About 1 percent of the rows match `tenant = 7` (1,045 of 100,000). With the iterative scan off the query returned almost nothing useful: recall 0.045 at `ef_search = 40`, which is 0.45 of the 10 true neighbours per query, in line with the 0.40 of the constructed model of Section 4, and 0.198 at `ef_search = 200`. With the iterative scan on the query returned 10 rows every time, at a recall of 0.601 (`strict_order`, `ef_search = 40`) and 0.824 (`relaxed_order`), and the time inside the server rose from under 1 ms to 40 to 66 ms, which is more than the 26.6 ms of the exact scan of the whole table. Raising `ef_search` to 200 changed recall by 0.07 at most. Why `strict_order` landed lower than `relaxed_order` here I did not investigate; the README says `relaxed_order` may return results slightly out of order by distance, and the measured recall is against the exact filtered top 10, so ordering cannot explain it alone. The last two lines of the output show that a btree index on `tenant` did not change the plan: the planner still chose the vector index with a filter, at an estimated 1,093 rows.

### Step 3: the plans, the tenant slice scanned exactly, and a drifting IVFFlat index

```python
import re, time
import numpy as np, psycopg

DSN = "host=127.0.0.1 port=55432 user=postgres dbname=postgres"
N, D, K, NQ = 100_000, 384, 10, 200
rng = np.random.default_rng(3)                       # the same data as w2_scale.py, with the cluster of each row kept
centres = rng.standard_normal((1000, D), dtype=np.float32); centres /= np.linalg.norm(centres, axis=1, keepdims=True)
cl = rng.integers(0, 1000, N)
X = centres[cl] + 0.03 * rng.standard_normal((N, D), dtype=np.float32)
X /= np.linalg.norm(X, axis=1, keepdims=True)
qi = rng.integers(0, N, NQ)
Q = X[qi] + 0.03 * rng.standard_normal((NQ, D), dtype=np.float32)
Q /= np.linalg.norm(Q, axis=1, keepdims=True)
tenant = rng.integers(0, 100, N)
truth = np.argsort(-(Q @ X.T), axis=1)[:, :K]
lit = lambda v: "[" + ",".join(f"{x:.7g}" for x in v) + "]"
short = lambda s: re.sub(r"'\[[^\]]*\]'", "'[...]'", s.strip())
med = lambda xs: float(np.median(xs))


def server_ms(db, sql, qs):
    """Median of 'Execution Time' from EXPLAIN ANALYZE: the time inside the server, with no network and no parsing of the result."""
    out = []
    for q in qs:
        rows = db.execute("explain (analyze) " + sql, (lit(q),)).fetchall()
        out.append(float(re.search(r"Execution Time: ([\d.]+) ms", rows[-1][0]).group(1)))
    return med(out)


def recall(db, sql, qs, tr):
    return float(np.mean([len({r[0] for r in db.execute(sql, (lit(q),)).fetchall()} & set(map(int, t))) / K for q, t in zip(qs, tr)]))


with psycopg.connect(DSN, autocommit=True) as db:
    db.prepare_threshold = None
    print("-- the ORDER BY trap, plan and cost, full plan")
    for sql in ("select id from items order by embedding <=> %s::vector limit 10",
                "select id from items order by 1 - (embedding <=> %s::vector) desc limit 10"):
        print(sql.replace("%s", "q"))
        for r in db.execute("explain (analyze, buffers) " + sql, (lit(Q[0]),)).fetchall():
            print("   ", short(r[0]))

    print("\n-- the tenant filter, three ways (tenant = 7, about 1 percent of rows, 200 queries)")
    rows7 = np.flatnonzero(tenant == 7)
    truth7 = [rows7[np.argsort(-(X[rows7] @ q))[:K]] for q in Q]
    F = "select id from items where tenant = 7 order by embedding <=> %s::vector limit 10"
    FX = "select id from items where tenant = 7 order by (embedding <=> %s::vector) + 0 limit 10"
    db.execute("set hnsw.iterative_scan = relaxed_order")
    print(f"index scan with relaxed_order:  recall {recall(db, F, Q[:50], truth7[:50]):.3f}, inside the server {server_ms(db, F, Q[:50]):6.2f} ms")
    print(f"expression + 0 (no vector index): recall {recall(db, FX, Q[:50], truth7[:50]):.3f}, inside the server {server_ms(db, FX, Q[:50]):6.2f} ms")
    for r in db.execute("explain (analyze) " + FX, (lit(Q[0]),)).fetchall():
        print("   ", short(r[0]))
    db.execute("reset hnsw.iterative_scan")

    print("\n-- IVFFlat built on half of the data, then the other half inserted (constructed drift)")
    db.execute("drop table if exists drift")
    db.execute("create table drift (id int primary key, embedding vector(384))")
    A = [i for i in range(N) if cl[i] < 500]; B = [i for i in range(N) if cl[i] >= 500]
    def load(ids):
        with db.cursor().copy("copy drift (id, embedding) from stdin") as cp:
            for i in ids:
                cp.write_row((i, lit(X[i])))
    load(A)
    db.execute("set maintenance_work_mem = '1GB'"); db.execute("set max_parallel_maintenance_workers = 0")
    db.execute("create index drift_ivf on drift using ivfflat (embedding vector_cosine_ops) with (lists = 100)")
    load(B)
    db.execute("analyze drift")
    DS = "select id from drift order by embedding <=> %s::vector limit 10"
    inA = [j for j in range(NQ) if cl[qi[j]] < 500]; inB = [j for j in range(NQ) if cl[qi[j]] >= 500]
    def report(label):
        for pr in (1, 10):
            db.execute(f"set ivfflat.probes = {pr}")
            ra = recall(db, DS, Q[inA], truth[inA]); rb = recall(db, DS, Q[inB], truth[inB])
            print(f"  {label:28} probes={pr:2}: recall for queries about the old half {ra:.3f}, about the new half {rb:.3f}")
    print(f"index built on {len(A):,} rows, then {len(B):,} rows inserted:")
    report("before REINDEX")
    t = time.perf_counter(); db.execute("reindex index drift_ivf"); print(f"REINDEX took {time.perf_counter() - t:.1f} s")
    report("after REINDEX")
    db.execute("drop table drift")
```

**Output:**

```text
-- the ORDER BY trap, plan and cost, full plan
select id from items order by embedding <=> q::vector limit 10
    Limit  (cost=692.64..710.77 rows=10 width=12) (actual time=3.250..3.383 rows=10 loops=1)
    Buffers: shared hit=336 read=256
    ->  Index Scan using items_hnsw on items  (cost=692.64..182004.00 rows=100000 width=12) (actual time=3.247..3.377 rows=10 loops=1)
    Order By: (embedding <=> '[...]'::vector)
    Buffers: shared hit=336 read=256
    Planning:
    Buffers: shared hit=90 read=20
    Planning Time: 0.525 ms
    Execution Time: 3.433 ms
select id from items order by 1 - (embedding <=> q::vector) desc limit 10
    Limit  (cost=22525.43..22526.60 rows=10 width=12) (actual time=103.545..106.026 rows=10 loops=1)
    Buffers: shared hit=3832 read=16280
    ->  Gather Merge  (cost=22525.43..32248.41 rows=83334 width=12) (actual time=103.542..106.021 rows=10 loops=1)
    Workers Planned: 2
    Workers Launched: 2
    Buffers: shared hit=3832 read=16280
    ->  Sort  (cost=21525.41..21629.58 rows=41667 width=12) (actual time=97.767..97.770 rows=8 loops=3)
    Sort Key: (('1'::double precision - (embedding <=> '[...]'::vector))) DESC
    Sort Method: top-N heapsort  Memory: 25kB
    Buffers: shared hit=3832 read=16280
    Worker 0:  Sort Method: top-N heapsort  Memory: 25kB
    Worker 1:  Sort Method: top-N heapsort  Memory: 25kB
    ->  Parallel Seq Scan on items  (cost=0.00..20625.00 rows=41667 width=12) (actual time=0.027..91.289 rows=33333 loops=3)
    Buffers: shared hit=3721 read=16279
    Planning:
    Buffers: shared hit=4
    Planning Time: 0.135 ms
    Execution Time: 106.066 ms

-- the tenant filter, three ways (tenant = 7, about 1 percent of rows, 200 queries)
index scan with relaxed_order:  recall 0.800, inside the server 108.95 ms
expression + 0 (no vector index): recall 1.000, inside the server   2.29 ms
    Limit  (cost=3575.27..3575.30 rows=10 width=12) (actual time=1.961..1.965 rows=10 loops=1)
    ->  Sort  (cost=3575.27..3578.00 rows=1093 width=12) (actual time=1.959..1.961 rows=10 loops=1)
    Sort Key: (((embedding <=> '[...]'::vector) + '0'::double precision))
    Sort Method: top-N heapsort  Memory: 25kB
    ->  Bitmap Heap Scan on items  (cost=12.76..3551.65 rows=1093 width=12) (actual time=0.225..1.872 rows=1045 loops=1)
    Recheck Cond: (tenant = 7)
    Heap Blocks: exact=1026
    ->  Bitmap Index Scan on items_tenant  (cost=0.00..12.49 rows=1093 width=0) (actual time=0.111..0.111 rows=1045 loops=1)
    Index Cond: (tenant = 7)
    Planning Time: 0.132 ms
    Execution Time: 1.989 ms

-- IVFFlat built on half of the data, then the other half inserted (constructed drift)
index built on 50,224 rows, then 49,776 rows inserted:
  before REINDEX               probes= 1: recall for queries about the old half 1.000, about the new half 0.208
  before REINDEX               probes=10: recall for queries about the old half 1.000, about the new half 0.741
REINDEX took 5.1 s
  after REINDEX                probes= 1: recall for queries about the old half 0.938, about the new half 0.966
  after REINDEX                probes=10: recall for queries about the old half 0.987, about the new half 0.992
END
```

The first pair of plans is the bare operator against the expression, with `Buffers` shown: the index scan read 592 buffers (8 kB each) and ran in 3.4 ms, the sequential scan read 20,112 (about the size of the whole table) and ran in 106.1 ms. Note the line `Sort Key: ((1 - (embedding <=> ...)))`: the expression is computed for every row.

The second block answers the filter problem of Step 2 from the other side. Writing the sort key as `(embedding <=> q) + 0` hides the operator from the planner on purpose. The planner then does the thing the index could not do: it finds the 1,045 rows of tenant 7 with the btree index (`Bitmap Index Scan on items_tenant`), computes 1,045 distances and sorts them. The result is recall 1.000 (it is an exact search of the slice) in 2.3 ms inside the server, against 40 to 66 ms and recall 0.60 to 0.82 for the index plans of Step 2. This works because the slice is 1 percent of the table. If the slice were 50 percent, the same trick would read 50,000 rows and the vector index would be the better plan. The decision depends on the selectivity, as lesson 09 said, and now you have a measurement of both sides at 1 percent.

The third block is a **constructed** drift. IVFFlat decides its lists (the k-means centres) when you build it, from the rows that exist at that moment, and every later row is filed under the nearest existing centre. The program builds the index on the 50,224 rows that come from the first 500 centres, then inserts the 49,776 rows of the other 500 centres, which is a more extreme change than real data usually makes (a whole region of the space that did not exist at build time). Queries about the old half stayed at recall 1.000. Queries about the new half fell to 0.208 at `probes = 1` and 0.741 at `probes = 10`, with no error and no warning. `REINDEX` took 5.1 s and brought the new half to 0.966 and the old half to 0.938 at one probe, and to 0.992 and 0.987 at ten. The lesson for production is not the number but the mechanism: an IVFFlat index is a snapshot of the data's shape, and it needs a rebuild when the data's shape moves. An earlier version of this lesson quoted a recall falling from 94 to 61 percent over two months; that figure was not measured and has been removed.

### Step 4: updates, dead row versions, VACUUM and REINDEX

```python
import re, time
import numpy as np, psycopg

DSN = "host=127.0.0.1 port=55432 user=postgres dbname=postgres"
N, D, K, NQ = 100_000, 384, 10, 200
rng = np.random.default_rng(3)                       # the same data as w2_scale.py
centres = rng.standard_normal((1000, D), dtype=np.float32); centres /= np.linalg.norm(centres, axis=1, keepdims=True)
X = centres[rng.integers(0, 1000, N)] + 0.03 * rng.standard_normal((N, D), dtype=np.float32)
X /= np.linalg.norm(X, axis=1, keepdims=True)
Q = X[rng.integers(0, N, NQ)] + 0.03 * rng.standard_normal((NQ, D), dtype=np.float32)
Q /= np.linalg.norm(Q, axis=1, keepdims=True)
truth = np.argsort(-(Q @ X.T), axis=1)[:, :K]
lit = lambda v: "[" + ",".join(f"{x:.7g}" for x in v) + "]"
SQL = "select id from items order by embedding <=> %s::vector limit 10"


def recall(db):
    return np.mean([len({r[0] for r in db.execute(SQL, (lit(q),)).fetchall()} & set(map(int, t))) / K for q, t in zip(Q, truth)])


def size(db, rel, kind="relation"):
    return db.execute(f"select pg_size_pretty(pg_{kind}_size(%s))", (rel,)).fetchone()[0]


with psycopg.connect(DSN, autocommit=True) as db:
    db.prepare_threshold = None
    db.execute("set maintenance_work_mem = '1GB'"); db.execute("set max_parallel_maintenance_workers = 0")
    def show(tag):
        time.sleep(1.5)                                # statistics are flushed with a small delay
        dead = db.execute("select n_dead_tup from pg_stat_user_tables where relname = 'items'").fetchone()[0]
        rows = db.execute("select count(*) from items").fetchone()[0]
        print(f"{tag:26} table {size(db, 'items', 'table'):>7}  hnsw index {size(db, 'items_hnsw'):>7}  rows {rows:,}  dead row versions {dead:,}  recall {recall(db):.3f}")
    print("10,000 rows get a NEW vector (doubled, so cosine order is unchanged), twice")
    show("before")
    for _ in range(2):
        db.execute("update items set embedding = embedding + embedding where id < 10000")
    show("after 2 x 10,000 updates")
    t0 = time.perf_counter(); db.execute("vacuum items"); print(f"VACUUM took {time.perf_counter() - t0:.1f} s")
    show("after VACUUM")
    t0 = time.perf_counter(); db.execute("reindex index items_hnsw"); print(f"REINDEX of the HNSW index took {time.perf_counter() - t0:.1f} s")
    show("after REINDEX")
```

**Output:**

```text
10,000 rows get a NEW vector (doubled, so cosine order is unchanged), twice
before                     table  156 MB  hnsw index  195 MB  rows 100,000  dead row versions 0  recall 0.943
after 2 x 10,000 updates   table  188 MB  hnsw index  195 MB  rows 100,000  dead row versions 20,000  recall 0.943
VACUUM took 3.4 s
after VACUUM               table  188 MB  hnsw index  195 MB  rows 100,000  dead row versions 0  recall 0.938
REINDEX of the HNSW index took 209.1 s
after REINDEX              table  188 MB  hnsw index  195 MB  rows 100,000  dead row versions 0  recall 0.959
END
```

Ten thousand rows were given a new vector (each doubled, so the cosine order is unchanged and recall can be compared), twice. The table went from 156 MB to 188 MB, and the statistics counted 20,000 dead row versions. That is 32 MB for 20,000 versions, about 1.7 kB each, which is the size of one vector row. `VACUUM` took 3.4 s and brought the dead count to 0, and the table stayed at 188 MB: the space is marked reusable for new rows, and the file is not shrunk, which is what the PostgreSQL documentation says plain `VACUUM` does (it returns space to the operating system only when pages at the end of the table become entirely free, and `VACUUM FULL`, which rewrites the table, takes an exclusive lock). The HNSW index stayed at 195 MB through the 20,000 new versions; I did not investigate why, and I would not assume that an index never grows. `REINDEX` of the HNSW index took 209 s on this loaded machine, which is the real cost to put next to the word "rebuild" in a plan. The recall moved from 0.943 to 0.943, 0.938 and 0.959, which is the size of the difference between two builds of the same index on the same data, not an effect of the updates.

One more fact from the PostgreSQL documentation explains why the test doubles the vector instead of rewriting it unchanged. An update can avoid creating new index entries (a HOT update) only if it changes no indexed column, so an update that leaves the vector as it was would not exercise the vector index at all. My first version of this test did exactly that (`SET embedding = embedding`), and I replaced it before using any number from it.

### Step 5: the same checks as `psql` shows them

```bash
docker exec gen-pgv-W psql -U postgres -c "\d items"
docker exec gen-pgv-W psql -U postgres -c "\di+ items*"
```

```text
                   Table "public.items"
  Column   |    Type     | Collation | Nullable | Default 
-----------+-------------+-----------+----------+---------
 id        | integer     |           | not null | 
 tenant    | integer     |           |          | 
 embedding | vector(384) |           |          | 
Indexes:
    "items_pkey" PRIMARY KEY, btree (id)
    "items_hnsw" hnsw (embedding vector_cosine_ops) WITH (m='16', ef_construction='64')
    "items_tenant" btree (tenant)

                                           List of relations
 Schema |     Name     | Type  |  Owner   | Table | Persistence | Access method |  Size   | Description 
--------+--------------+-------+----------+-------+-------------+---------------+---------+-------------
 public | items_hnsw   | index | postgres | items | permanent   | hnsw          | 195 MB  | 
 public | items_pkey   | index | postgres | items | permanent   | btree         | 2432 kB | 
 public | items_tenant | index | postgres | items | permanent   | btree         | 1152 kB | 
(3 rows)
```

`\d` shows the definition with the operator class and the build parameters (`m` and `ef_construction`), and `\di+` shows the size of each index. The primary key's btree is 2.4 MB and the tenant btree 1.1 MB, and the HNSW index is 195 MB: when someone says "the index", ask which one.

---

## 6. Going Deeper: What the Choice Really Turns On

**The planner is the interface.** Everything in this lesson reduces to whether the planner can use an index for the question. The three ways to lose it are an expression around the operator, a descending order, and an operator class that does not match the operator, and all three give correct answers slowly. Keep one query that you know is fast in your test suite and assert on its plan (the plan's text contains `Index Scan using` and the index name), the way you would assert on a response code. A timing threshold alone is weaker, since a table of 1,000 rows reads in a millisecond whatever the plan is.

**HNSW or IVFFlat is a question about your data and your writes.** HNSW can be created on an empty table and takes inserts without a rebuild. It took 105 s here and 195 MB. IVFFlat built in 11 s and 158 MB and needs data first, and its quality is tied to the data it saw when it was built, which the drift experiment made visible. The README's starting points are `lists` of the number of rows divided by 1,000 up to a million rows, and `probes` of the square root of `lists`; both are starting points to be tuned against a recall measurement of your own, which is the table of Step 2 for your data.

**Memory is shared.** An index is useful when the pages it needs are in memory. The shared buffers of this server were 128 MB, smaller than the 195 MB index, and the plan of the bare query read 592 buffers, 256 of them from outside the cache. On a production server the vector index competes with your other tables for the same memory, which is the real cost of "one more column": it is not free because it is in the database you already run. Size it as lesson 09 taught (rows times dimension times 4 bytes, then add what the index adds), and compare with the memory you can give it.

**Filters need a plan, not a hope.** Section 5 gave four ways to answer "nearest chunks of this tenant": an index scan that returns almost nothing, an iterative scan that returns ten rows at a recall of 0.6 to 0.8 and 40 to 66 ms, an exact scan of the slice at 2.3 ms, and (not measured here) a separate table or partition per tenant. At 1 percent selectivity the exact slice won on every axis. At 50 percent it would not. Measure the selectivity of the filters your product really uses, then pick per filter, and test the smallest tenant, since that is where the result count silently shrinks.

**The settings are session settings.** `hnsw.ef_search`, `hnsw.iterative_scan` and `ivfflat.probes` are set per session or per transaction (`SET LOCAL`) or per database, and they exist only after the extension's library is loaded in the session. A connection pool that hands you a session with someone else's `ef_search` is a source of confusing recall. Set what you depend on at the start of the transaction that depends on it.

**Prepared statements and plans.** The cached-plan bug of Step 2 is a general property, not a psycopg quirk: a prepared statement can keep a plan that was chosen under other settings. If a setting seems to have no effect on a measurement, suspect the plan cache before suspecting the setting.

**Limits and versions.** The README gives the maximum dimensions an index accepts: 2,000 for `vector`, 4,000 for `halfvec`, 64,000 for `bit`, and 1,000 non-zero elements for `sparsevec`. A 3,072-dimension embedding does not fit a `vector` index and needs `halfvec` (half precision) or a model that offers a shorter output. The behaviours of this lesson (iterative scans on by default, the `-1` probes, the `VACUUM` progress messages) are those of the server I ran, 1.0.0, and the README says several of them changed at 1.0. Read your own `extversion` first.

**What this lesson did not measure.** Recall and latency under concurrent load, writes during a build, `halfvec` and quantised indexes, partitioning by tenant, `hnsw.max_scan_tuples` below its default, and any hosted Postgres offering. Each of those can change a decision, and none of them is a number you should borrow from here.

---

## 7. Hands-On Lab: Plans, Indexes and Signs on 20,000 Vectors

**Goal.** See with your own eyes the three things that decide whether a pgvector query is fast: the index exists, the planner uses it, and the query is in the recognised form. The lab uses a table of 20,000 random 32-dimensional vectors made in pure SQL (so the numbers say nothing about real embeddings; the plans are what matters). It needs the container of Step 0.

### Step 1: make the table

```sql
CREATE EXTENSION IF NOT EXISTS vector;
DROP TABLE IF EXISTS labvec;
CREATE TABLE labvec (id int PRIMARY KEY, embedding vector(32));
SELECT setseed(0.42);
INSERT INTO labvec
SELECT i, ('[' || string_agg((random() - 0.5)::text, ',') || ']')::vector
FROM generate_series(1, 20000) AS i, generate_series(1, 32) AS g
GROUP BY i;
ANALYZE labvec;
SELECT count(*) AS rows, pg_size_pretty(pg_table_size('labvec')) AS table_size FROM labvec;
\d labvec
```

```text
NOTICE:  extension "vector" already exists, skipping
 setseed 
---------
 
(1 row)

 rows  | table_size 
-------+------------
 20000 | 3440 kB
(1 row)

                  Table "public.labvec"
  Column   |    Type    | Collation | Nullable | Default 
-----------+------------+-----------+----------+---------
 id        | integer    |           | not null | 
 embedding | vector(32) |           |          | 
Indexes:
    "labvec_pkey" PRIMARY KEY, btree (id)
```

`setseed` makes the random numbers repeatable, so your distances in Step 3 should match mine. The table has a primary key and no vector index yet.

### Step 2: the plan without an index

```sql
EXPLAIN (ANALYZE, COSTS OFF)
SELECT id FROM labvec ORDER BY embedding <=> (SELECT embedding FROM labvec WHERE id = 1) LIMIT 5;
```

```text
                                            QUERY PLAN                                             
---------------------------------------------------------------------------------------------------
 Limit (actual time=5.828..5.835 rows=5 loops=1)
   InitPlan 1
     ->  Index Scan using labvec_pkey on labvec labvec_1 (actual time=0.037..0.039 rows=1 loops=1)
           Index Cond: (id = 1)
   ->  Sort (actual time=5.823..5.825 rows=5 loops=1)
         Sort Key: ((labvec.embedding <=> (InitPlan 1).col1))
         Sort Method: top-N heapsort  Memory: 25kB
         ->  Seq Scan on labvec (actual time=0.058..4.304 rows=20000 loops=1)
 Planning Time: 0.724 ms
 Execution Time: 6.574 ms
(10 rows)
```

Without a vector index the plan is `Seq Scan` on all 20,000 rows and a `Sort` that keeps the top 5 (a top-N heapsort), 6.6 ms in this run. This is the exact baseline, and for a table this size it is perfectly acceptable, as lesson 09 argued.

### Step 3: add the index and read the plan again

```sql
CREATE INDEX labvec_hnsw ON labvec USING hnsw (embedding vector_cosine_ops);
EXPLAIN (ANALYZE, COSTS OFF)
SELECT id FROM labvec ORDER BY embedding <=> (SELECT embedding FROM labvec WHERE id = 1) LIMIT 5;
SELECT id, round((embedding <=> (SELECT embedding FROM labvec WHERE id = 1))::numeric, 4) AS dist
FROM labvec ORDER BY embedding <=> (SELECT embedding FROM labvec WHERE id = 1) LIMIT 5;
```

```text
                                            QUERY PLAN                                             
---------------------------------------------------------------------------------------------------
 Limit (actual time=1.572..1.581 rows=5 loops=1)
   InitPlan 1
     ->  Index Scan using labvec_pkey on labvec labvec_1 (actual time=0.014..0.015 rows=1 loops=1)
           Index Cond: (id = 1)
   ->  Index Scan using labvec_hnsw on labvec (actual time=1.571..1.579 rows=5 loops=1)
         Order By: (embedding <=> (InitPlan 1).col1)
 Planning Time: 0.571 ms
 Execution Time: 1.679 ms
(8 rows)

  id   |  dist  
-------+--------
     1 | 0.0000
 15207 | 0.3964
 12172 | 0.4023
 14786 | 0.4095
 13022 | 0.4127
(5 rows)
```

The plan has changed to `Index Scan using labvec_hnsw` with an `Order By:` line, and the time fell to 1.7 ms. The first row of the result is row 1 itself at distance 0, as it should be, and the other four are its neighbours. The `Order By:` line is the thing to look for in your own plans: it shows that the index is producing rows in distance order.

### Step 4: break the form, and sort the wrong way

```sql
EXPLAIN (ANALYZE, COSTS OFF)
SELECT id FROM labvec ORDER BY 1 - (embedding <=> (SELECT embedding FROM labvec WHERE id = 1)) DESC LIMIT 5;
-- the sign of <#>: unit vectors made with l2_normalize
SELECT id, round((l2_normalize(embedding) <#> l2_normalize((SELECT embedding FROM labvec WHERE id = 1)))::numeric, 4) AS neg_ip
FROM labvec ORDER BY l2_normalize(embedding) <#> l2_normalize((SELECT embedding FROM labvec WHERE id = 1)) ASC LIMIT 3;
SELECT id, round((l2_normalize(embedding) <#> l2_normalize((SELECT embedding FROM labvec WHERE id = 1)))::numeric, 4) AS neg_ip
FROM labvec ORDER BY l2_normalize(embedding) <#> l2_normalize((SELECT embedding FROM labvec WHERE id = 1)) DESC LIMIT 3;
```

```text
                                            QUERY PLAN                                             
---------------------------------------------------------------------------------------------------
 Limit (actual time=10.089..10.094 rows=5 loops=1)
   InitPlan 1
     ->  Index Scan using labvec_pkey on labvec labvec_1 (actual time=0.040..0.042 rows=1 loops=1)
           Index Cond: (id = 1)
   ->  Sort (actual time=10.085..10.086 rows=5 loops=1)
         Sort Key: (('1'::double precision - (labvec.embedding <=> (InitPlan 1).col1))) DESC
         Sort Method: top-N heapsort  Memory: 25kB
         ->  Seq Scan on labvec (actual time=0.060..8.576 rows=20000 loops=1)
 Planning Time: 1.824 ms
 Execution Time: 10.166 ms
(10 rows)

  id   | neg_ip  
-------+---------
     1 | -1.0000
 15207 | -0.6036
 12172 | -0.5977
(3 rows)

  id   | neg_ip 
-------+--------
  8938 | 0.6734
 15306 | 0.6109
 18129 | 0.5906
(3 rows)
```

Writing `1 - (embedding <=> q) DESC` sends the plan back to `Seq Scan` and `Sort` (10.2 ms in this run, and 4.7 to 26 ms across repeats on a busy machine, against 1.7 ms for the index; the table is tiny, so the gap is small, and at 100,000 rows of 384 numbers it was 3.4 ms against 106 ms). The two lists at the end use unit-length versions of the vectors and `<#>`: ascending gives row 1 at -1.0000 (itself, a perfect match) and the best neighbours, and descending gives the rows with the largest positive values, the vectors most unlike row 1.

### Change one thing and predict

Drop the cosine index, build one with `vector_l2_ops` instead, and run the cosine query of Step 3 again. Before you read the answer, predict the plan, and predict whether an L2 query would use the new index.

<details>
<summary>Answer</summary>

The cosine query goes back to a sequential scan:

```text
                                            QUERY PLAN                                             
---------------------------------------------------------------------------------------------------
 Limit (actual time=3.078..3.081 rows=5 loops=1)
   InitPlan 1
     ->  Index Scan using labvec_pkey on labvec labvec_1 (actual time=0.010..0.011 rows=1 loops=1)
           Index Cond: (id = 1)
   ->  Sort (actual time=3.077..3.078 rows=5 loops=1)
         Sort Key: ((labvec.embedding <=> (InitPlan 1).col1))
         Sort Method: top-N heapsort  Memory: 25kB
         ->  Seq Scan on labvec (actual time=0.022..1.922 rows=20000 loops=1)
 Planning Time: 0.362 ms
 Execution Time: 3.139 ms
(10 rows)

                                            QUERY PLAN                                             
---------------------------------------------------------------------------------------------------
 Limit (actual time=1.313..1.321 rows=5 loops=1)
   InitPlan 1
     ->  Index Scan using labvec_pkey on labvec labvec_1 (actual time=0.010..0.010 rows=1 loops=1)
           Index Cond: (id = 1)
   ->  Index Scan using labvec_hnsw_l2 on labvec (actual time=1.312..1.319 rows=5 loops=1)
         Order By: (embedding <-> (InitPlan 1).col1)
 Planning Time: 0.068 ms
 Execution Time: 1.366 ms
(8 rows)
```

The first plan is the cosine query (`<=>`): `Seq Scan` and `Sort`, 3.1 ms. The second is the same table with the L2 operator (`<->`): `Index Scan using labvec_hnsw_l2`, 1.4 ms. The index is fine and the query is fine, and they do not match. This is the mistake of Section 3 reproduced on purpose. If you predicted that the planner would convert one metric to the other, note that for unit vectors it could in principle, and that it does not.
</details>

### Stretch

Build the table of Step 2 of Section 5 on your own container (the script is above), then time the filtered query for `tenant = 7` with `hnsw.iterative_scan` set to `off`, `strict_order` and `relaxed_order`, and with the `+ 0` form, and compute the recall of each against an exact filtered scan. Then change the tenant share from 1 percent to 20 percent (`rng.integers(0, 5, N)` for the tenant labels) and find the share at which the exact slice stops being faster than the index plan. No solution is given.

### What you should have noticed

- Without an index, 20,000 rows read in 6.6 ms; with an HNSW index the same query took 1.7 ms (timings on this machine move by a factor of two or more between runs).
- The plan, not the result, tells you whether the index was used: both versions return correct rows.
- An expression around the distance, or an operator class that does not match the operator, silently returns the plan to a sequential scan.
- `<#>` sorted descending returns the worst matches first, and unit vectors make the four operators agree.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Search got slow after a refactor, and the results are still right.</b></summary>

**Situation.** Semantic search over 300,000 chunks used to answer in a few milliseconds. After a change that returns a similarity score "between 0 and 1" to the front end, it takes a hundred milliseconds or more under load. The results look correct.

**Question.** What is the most likely cause and how do you confirm it?

**Answer.** The query was probably rewritten as `ORDER BY 1 - (embedding <=> q) DESC` so that the database sorts by similarity. Confirm with `EXPLAIN (ANALYZE, BUFFERS)`: a `Seq Scan` (or `Parallel Seq Scan`) with a `Sort`, and buffer counts near the size of the table, instead of `Index Scan using` with an `Order By:` line. In this lesson the same change took 3.4 ms to 106 ms on 100,000 rows. The repair is to sort by the bare operator ascending and compute `1 - distance` in the select list. A pass is the index name in the plan and a buffer count in the hundreds, and a test that asserts it on a table large enough that a sequential scan cannot hide.
</details>

<details>
<summary><b>Checkpoint 2: The smallest customer gets fewer results than asked.</b></summary>

**Situation.** Searches scoped to one small customer (about 1 percent of the rows) return two or three results where ten were requested, and sometimes none. Large customers are fine, and nothing is logged.

**Question.** What do you check, and what are the options?

**Answer.** The index scan stops after `ef_search` candidates and drops those that fail the filter. Check `SHOW hnsw.iterative_scan` and `SHOW hnsw.max_scan_tuples` in the session that runs the query, and count the rows the query returns for a known small tenant. In this lesson the default scan with the iterative setting off returned 0.45 of the 10 true neighbours for a 1 percent tenant. Options, each with a price: turn on the iterative scan (10 rows every time, recall 0.60 to 0.82 and 40 to 66 ms here), scan the tenant's rows exactly when the slice is small (recall 1.0 and 2.3 ms at 1,045 rows), or separate the tenants physically. A pass is ten rows for the smallest tenant in a test, with a recall you measured and accepted, and a plan you read.
</details>

<details>
<summary><b>Checkpoint 3: Recall dropped for new documents, and the table is bigger than the data.</b></summary>

**Situation.** An IVFFlat index was built at launch. A new product line has since doubled the collection, and queries about the new documents miss the right chunks while queries about the old ones are fine. The table also occupies more disk than the live rows explain, after a nightly job that re-embeds a part of the collection.

**Question.** What are the two causes, and what do you run?

**Answer.** First, the lists were computed from the data at build time and every new row was filed under the nearest old centre (the drift experiment: recall 0.21 at one probe for queries about the new half, back to 0.97 after `REINDEX`). Measure recall for old and for new documents separately against an exact scan, raise `probes` as a stopgap, and `REINDEX` when the shape of the data has moved (5 s here, longer at your size). Second, the nightly job creates new row versions and leaves dead ones (20,000 dead versions made 32 MB here). `VACUUM` marks the space reusable (it does not shrink the file), and `VACUUM FULL` rewrites the table under an exclusive lock, so plan it. Check the dead-row count in `pg_stat_user_tables` before and after. A pass is recall for new documents within a tolerance of the old ones, and a table size that stops growing between runs.
</details>

---

## Key takeaways

- **What makes Postgres use a vector index?** A bare distance operator in `ORDER BY`, ascending, with a `LIMIT`, on a column with an index built with the matching operator class; an expression like `1 - (embedding <=> q)` made the same question read 20,112 buffers in 106 ms instead of 592 in 3.4 ms.
- **How do you tell an index scan from a table scan?** Read the plan: `Index Scan using` the index name with an `Order By:` line, against `Seq Scan` and `Sort`; the results are identical, which is why only the plan or the clock can tell you.
- **Why do the four operators agree on some models?** For unit-length vectors cosine distance equals 1 plus the negative inner product and half the squared L2 distance, which is why all four returned chunks 13, 12 and 74 for the first question.
- **What does `<#>` return?** The negative inner product, so sort it ascending; sorted descending it lists the worst matches first.
- **What did the indexes cost and give on 100,000 vectors?** HNSW took 195 MB (1.33 times the raw vectors) and about 105 s to build and found 94.5 percent of the true top 10 at the default `ef_search` of 40 in about 0.6 ms of server time; IVFFlat took 158 MB (1.08 times) and 11 s, and on this easy clustered data reached 0.995 at one probe.
- **What does a filter do to an index scan?** With the iterative scan off a 1 percent tenant got 0.45 of its 10 true neighbours; with it on, 10 rows at a recall of 0.60 to 0.82 and 40 to 66 ms, slower than the 2.3 ms of an exact scan of the 1,045 rows.
- **What happens to an IVFFlat index when the data moves?** Its lists stay where the build left them: recall for queries about rows added later fell to 0.21 at one probe, and a `REINDEX` restored it.
- **What do updates leave behind?** Dead row versions: 20,000 of them were 32 MB, and `VACUUM` made the space reusable without shrinking the file.

## Glossary: terms in one line

- **pgvector**: a Postgres extension that adds the `vector` type, four distance operators and the HNSW and IVFFlat index methods.
- **operator class**: the pairing of an index method with a distance, such as `vector_cosine_ops`, that decides which operator the index can serve.
- **sequential scan**: reading every row of a table, which is what the planner falls back to when it cannot use an index for the question.
- **`EXPLAIN (ANALYZE)`**: runs the query and prints the plan with the time each step took, including the `Execution Time` spent inside the server.
- **HNSW**: a graph index; `m` sets the links per node, `ef_construction` the search width at build time and `hnsw.ef_search` the search width at query time.
- **IVFFlat**: an index that groups vectors around `lists` centres and, at query time, searches the `probes` nearest groups.
- **iterative scan**: an index scan that keeps asking for more candidates until enough rows pass the filter or a limit (`hnsw.max_scan_tuples`) is reached.
- **dead row version**: the old copy of a row that an update or delete leaves behind until `VACUUM` reclaims its space.
- **HOT update**: an update that creates no new index entries because it changes no indexed column.
- **`REINDEX`**: rebuilds an index from the table's current rows, which for IVFFlat recomputes the lists.

---

## Further Reading & Sources

All of these were opened for this lesson (2026-12-26). Where a page did not state a fact, the lesson says so.

- [pgvector README](https://github.com/pgvector/pgvector) - the four operators, HNSW and IVFFlat options and starting points, `hnsw.ef_search`, `hnsw.max_scan_tuples`, `ivfflat.probes` defaults, iterative scans, the `ORDER BY` rule, dimension limits, the 1.0 upgrade notes, `REINDEX` and `VACUUM` advice.
- [PostgreSQL 17: Routine Vacuuming](https://www.postgresql.org/docs/17/routine-vacuuming.html) - why updates leave old row versions, what plain `VACUUM` reclaims and does not return to the operating system, `VACUUM FULL`, autovacuum.
- [PostgreSQL 17: Heap-Only Tuples](https://www.postgresql.org/docs/17/storage-hot.html) - the conditions for an update that creates no new index entries.

---

## Next

Continue to **[11-chroma-and-local-development](../11-chroma-and-local-development/README.md)** to run the other kind of store, an embedded one that lives in your process and keeps its data in a folder, on the same questions and chunks, and to see what it gives up and keeps compared with Postgres.
