# Design a Leaderboard: Redis Sorted Sets, Real-Time Ranks, 50M Players

<!-- hero: hld -->
**Track 22: Interview Design Problems · Lesson 33 of 37** · Prerequisites: [Location Tracking System Design](../32-location-tracking-system-design/README.md), [Interview Framework](../../21-interview-framework/README.md) · Difficulty: Medium-Hard (L4–L6) · ~24 min

> [!sixty]
> 1. **Use Redis Sorted Sets (`ZSET`) for `O(log N)` updates and ranks.** A `ZSET` pairs a Skip List with a Hash Table, giving `ZADD`, `ZREVRANK`, and `ZREVRANGE` in microseconds—unlike SQL `ORDER BY` + `COUNT(*)` which scans `O(N)` rows.
> 2. **Pack tie-breakers into the 53-bit IEEE 754 `float64` significand.** Encode `(score << 23) + (EPOCH_END - ts)` so earlier achievers rank higher with zero floating-point precision loss.
> 3. **Treat Redis as a fast index and SQL/NoSQL as the durable source of truth.** Route HMAC-signed match results through Kafka (partitioned by `match_id`) for idempotent DB writes, and rebuild a lost 50M-player shard in ~20 s using pipelined `ZADD` streams.
> 4. **Shard mega-boards by score range, not by `hash(player_id)`.** Hash sharding forces scatter-gather across all shards for Top-100; score-range sharding keeps Top-N on one shard and computes global rank via higher-bucket `ZCARD` counts.
> 5. **Serve friends leaderboards in <1 ms with `ZMSCORE` + in-app sort.** Fetch scores for $\le 500$ friend IDs in one batch call and sort in application memory instead of maintaining per-user `ZSET`s.

> [!TIP]
> **The Golden Rule:** Keep live rankings in an in-memory Sorted Set for `O(log N)` updates and rank queries, encode tie-breakers into the score, treat the SQL/NoSQL database as the durable source of truth, and shard by score range when a single board exceeds one node's memory or CPU.

## Roadmap

Almost every candidate says "Redis ZSET" in the first 30 seconds of a leaderboard interview; what separates a Senior/Staff answer is tie-breaking precision, idempotent ingestion, fast disaster rebuilds, and score-range sharding for 500M-player boards.

After this lecture you will be able to:
- Size a 50M-player Redis `ZSET` (~4 GB per board at ~80 B/entry) and justify Skip List + Hash Table `O(log N)` mechanics over SQL `ORDER BY`.
- Encode deterministic earlier-timestamp tie-breakers inside the 53-bit `float64` significand without precision loss.
- Design an idempotent write pipeline (HMAC-signed game server $\rightarrow$ Kafka $\rightarrow$ Scores DB + Redis) with ~20 s pipelined shard recovery.
- Scale beyond single-node Redis using score-range sharding, 1-second Top-100 caching, and `ZMSCORE` friend leaderboards.

> [!key]
> A real-time leaderboard is **a dynamic sorted index**: you need `O(log N)` score updates, rank lookups, Top-N queries, and "players near me" slices simultaneously, which is why Redis Sorted Sets (Skip Lists + Hash Tables) are the canonical building block—until one shard gets too big and you must shard by score range.

---

## 1. Clarifying Questions, Functional & Non-Functional Requirements

Open with scoping questions. Almost everyone says "Redis ZSET" in the first 30 seconds; what separates a Senior/Staff candidate is knowing **tie-breaking encoding**, **idempotency**, **recovery from Redis loss**, and **how to shard a single 500M-player global board**.

> Say it aloud: *"Before I draw anything, let me confirm the board types, query patterns, tie-breaking rules, and peak update rate."*

### Clarifying Questions & Assumed Answers

| Question | Assumed Answer | Architectural Impact |
| :--- | :--- | :--- |
| What leaderboards are needed? | Global, regional, and rolling weekly/seasonal boards | Natural sharding by `board_id` + TTL/rollover jobs |
| What queries must be fast? | Top 100, player's exact rank, and $\pm 5$ neighbors around me | Requires `ZREVRANGE`, `ZREVRANK`, and rank-range slicing |
| When do scores update? | At match end (20K score updates/s at peak, 50M players) | Write-heavy bursts at match/tournament end |
| How are ties broken? | Earlier achiever ranks higher | Secondary timestamp encoded into the 64-bit float score |
| What is out of scope? | Anti-cheat ML, matchmaking, reward payout transactions | Keeps focus on ranking engine, durability, and sharding |

### Functional Requirements

1. **Submit / Increment Score:** Update a player's score idempotently when a match finishes.
2. **Top-N Query:** Fetch the top 100 players with hydrated usernames, avatars, and scores.
3. **Player Rank Lookup:** Return a specific player's 1-based global/regional rank and score.
4. **Relative Neighbors ("Around Me"):** Return the $k$ players ranked immediately above and below a given player.
5. **Seasonal Rollover:** Archive final standings at the end of a week/season and reset active boards cleanly.

### Non-Functional Requirements

| Quality | Target | Why It Drives the Design |
| :--- | :--- | :--- |
| **Read Latency** | p99 < 20 ms | Rendered on every post-match screen and lobby |
| **Write Freshness** | Rank visible within < 1 second | Immediate gratification after a match |
| **Accuracy** | Exact for Top 10K and neighbors; approximate acceptable in tail | Users care deeply about Top 100 and local rank |
| **Durability** | Zero lost match scores (`RPO = 0`) | Redis alone is volatile; requires durable DB + rebuild path |
| **Availability** | 99.95% | Core engagement loop for the game |

---

## 2. Back-of-the-Envelope Capacity Estimation

Assume **50M active players**, **3 active boards** per player (Global, Regional, Weekly), **20K score updates/sec** at peak, and **100K read QPS** (post-match rank checks + lobby Top-100 views).

### Worked Capacity Equations

1. **Memory per Sorted Set Entry:** In Redis, a `ZSET` stores a Skip List node (~32 B pointers/score) + a Dict hash entry (~32 B) + `player_id` string (~16 B) $\approx$ **80 bytes/entry** (with allocator overhead).

2. **Memory per 50M-Player Board ($M_{\text{board}}$):**

$$M_{\text{board}} = 5 \times 10^7\text{ players} \times 80\text{ B} = 4.0\text{ GB}$$

3. **Total Live Ranking Memory Across 3 Boards ($M_{\text{total}}$):**

$$M_{\text{total}} = 4.0\text{ GB} \times 3 = 12.0\text{ GB (plus } \approx 25\% \text{ headroom} = 15\text{ GB)}$$

4. **Update Rate per Board ($Q_{\text{write}}$):**

$$Q_{\text{write/board}} = \frac{20{,}000\text{ updates/s}}{3\text{ boards}} \approx 6{,}667\text{ updates/s}$$

5. **Daily Durable Score Log Storage ($S_{\text{day}}$):** Assuming 20K avg/peak blended to 10K avg writes/s at 100 B/event:

$$S_{\text{day}} = 10{,}000 \times 100\text{ B} \times 86{,}400\text{ s/day} \approx 86.4\text{ GB/day}$$

### Capacity Summary Table

| Metric | Formula / Assumption | Estimate |
| :--- | :--- | :--- |
| **Players per Global Board** | Given | **50M players** |
| **Memory per Board** | $50\text{M} \times 80\text{ B}$ | **4.0 GB** |
| **Total Memory (3 Boards)** | $3 \times 4.0\text{ GB}$ | **12.0 GB** (fits on 1–3 Redis nodes) |
| **Peak Write QPS** | Given | **20K updates/s** (~6.7K/board) |
| **Peak Read QPS** | 5:1 read-to-write ratio | **100K reads/s** |

> **What the numbers tell you:** A single modern Redis node handles ~100K simple `ZADD`/`ZREVRANK` ops/sec and easily holds 12 GB in RAM. So **one Redis Sorted Set per board** works up to tens of millions of players! You only need score-range sharding when a single board hits **100M+ players** or **>80K ops/sec**.

---

## 3. Core API Contracts & Data Model

### API Contracts

| Endpoint | Purpose | Request / Response Notes |
| :--- | :--- | :--- |
| `POST /v1/boards/{board_id}/scores` | Submit match score | `{ "player_id": "p_91", "delta": 25, "match_id": "m_8821", "sig": "..." }` (idempotent on `match_id`) |
| `GET /v1/boards/{board_id}/top?limit=100` | Top-N leaderboard | Returns ranked list hydrated with `display_name`, `avatar_url`, `score`, `rank` |
| `GET /v1/boards/{board_id}/players/{player_id}` | Player rank & score | Uses `ZREVRANK` + `ZSCORE` |
| `GET /v1/boards/{board_id}/players/{player_id}/around?k=5` | Neighbors slice | Fetches `[rank - k, rank + k]` via `ZREVRANGE` |

### Data Model & Storage Engines

| Store | Key / Schema | Engine Choice | Why This Store |
| :--- | :--- | :--- | :--- |
| **Live Ranking Index** | `ZSET key = board:{id}`, `member = player_id`, `score = encoded_float64` | Redis Sorted Set | $O(\log N)$ `ZADD`, `ZREVRANK`, and $O(\log N + K)$ `ZREVRANGE` |
| **Durable Score Ledger** | `PK: (board_id, player_id)`, `score`, `updated_at`, `match_id` (unique index) | PostgreSQL / Cassandra | Durable source of truth; idempotency; rebuilds Redis on failure |
| **Player Profile Cache** | `player:{id} -> {name, avatar, country}` | Redis Hash / Memcached | Hydrates Top-100 and neighbor IDs without hitting SQL |
| **Season Archive** | `PK: (board_id, season_id, rank)` | S3 Parquet / Postgres | Immutable historical standings after weekly rollover |

---

## 4. Stage 1 (100 - 1K Users): Baseline Monolith & Single Database

At 100–1,000 players (~10 updates/s), we don't even need Redis. A single PostgreSQL table with an index on `(board_id, score DESC)` handles everything.

### Component-by-Component Build
1. **Leaderboard API Monolith:** Validates game-server signature, inserts into `match_dedup`, updates `player_scores`, and serves read queries.
2. **Single PostgreSQL Database:** Uses `RANK() OVER (ORDER BY score DESC)` or `COUNT(*) WHERE score > my_score` to compute ranks.

```mermaid
flowchart TD
  G["Game Servers"] -- "POST /scores" --> API["Monolith Leaderboard API"]
  P["Players"] -- "GET /top, /rank" --> API
  API -- "UPSERT + ORDER BY" --> PG[("Single PostgreSQL DB")]
```

### What Breaks at 10K Users?
- **`COUNT(*)` / `OFFSET` Full Index Scans:** Computing a player's rank at position #45,000 via `COUNT(*) WHERE score > X` scans 45,000 index entries on every single read, spiking DB CPU to 100%.
- **Row-Lock Contention:** Concurrent match-end updates on `player_scores` + index maintenance slow down reads.

---

## 5. Stage 2 (10K - 100K Users): Caching, Read Replicas & Async Offload

At 100K–1M players (~2K updates/s), we move live ranking to **Redis Sorted Sets**, add **Kafka** for durable async writes, and cache Top-100 + player profiles.

### Component-by-Component Additions
1. **Redis Sorted Set (`ZSET`):** Replaces SQL `ORDER BY` for all rank, Top-N, and neighbor queries in $O(\log N)$.
2. **Idempotent Score Queue (Kafka):** Game servers push score events to Kafka; workers deduplicate by `match_id`, update Redis (`ZADD`), and batch-upsert PostgreSQL.
3. **Top-100 Micro-Cache (1s TTL):** Since 80% of reads request `GET /top?limit=100`, caching the hydrated Top-100 JSON in local API memory/Redis for 1 second absorbs massive read spikes.
4. **Profile Cache (`MGET`):** Hydrates `player_id`s returned by `ZREVRANGE` in a single batch call.

**Write & Async Persistence Path**

```mermaid
flowchart TD
  G["Game Servers"] --> API["Leaderboard API"]
  API -- "Publish (match_id)" --> K["Kafka Score Stream"]
  K --> W["Score Workers"]
  W -- "ZADD" --> RD[("Redis Primary + Replicas")]
  W -- "Batch UPSERT" --> PG[("PostgreSQL (Durable Truth)")]
```

**Read & Hydration Path**

```mermaid
flowchart TD
  P["Players"] --> API["Leaderboard API"]
  API -- "Top-100 (1s Cache)<br/>+ ZREVRANK" --> RD[("Redis Read Replicas")]
  API -- "MGET Names/Avatars" --> PC[("Profile Cache")]
```

### What Breaks at 1M - 50M+ Users?
- **Single-Threaded Redis CPU Saturation:** One Redis primary executing 20K `ZADD` + 80K `ZREVRANK` ops/sec on a single thread hits 100% CPU (even with read replicas, writes all hit the primary).
- **Memory Limit on One Node:** If a game grows to 500M players ($\approx 40\text{ GB}$ per board) across 10 boards ($\approx 400\text{ GB}$), it no longer fits on a single Redis instance.
- **Hot-Key Hydration:** Hydrating 100 profiles per request for 100K reads/s creates 10M profile lookups/sec if not cached together with the Top-100 response.

---

## 6. Stage 3 (1M - 10M+ Users): Sharding, Partitioning & Multi-Region Scale

At 50M–500M players, we shard across two dimensions: **by `board_id`** first, and **by score range** when a single global board is still too large for one Redis node.

### Component-by-Component Additions
1. **Board-Level Sharding (Consistent Hash):** Regional, friend, and event boards are distributed across a Redis Cluster by `board_id`.
2. **Score-Range Sharding for Mega-Boards:** Split a single 100M-player global board into $K$ score buckets (e.g., `[0..1000)`, `[1000..5000)`, `[5000..∞)`), each on its own Redis shard.
   - Maintain a small **Bucket Count Table** (`shard_0: 42M`, `shard_1: 7.9M`, `shard_2: 100K`).
   - A player's global rank = `(sum of counts in all higher buckets) + ZREVRANK(player in own bucket)`.
3. **Approximate Tail (Histogram / Count-Min):** Players outside the Top 100K only need percentile or approximate rank (e.g., "Top 12%"), updated asynchronously every 30 seconds via a score histogram.
4. **Multi-Region Read Replicas + Local Edge Hydration:** Global players read Top-100 and ranks from local regional Redis replicas; score writes route to the board's home region.

**Write Path (Home Region)**

```mermaid
flowchart TD
  G["Game Servers"] --> API["Write API"]
  API --> K["Kafka (by board_id)"]
  K --> W["Sharded Workers"]
  W --> S1[("Redis: Top<br/>5000+")]
  W --> S2[("Redis: Mid<br/>1000-4999")]
  W --> S3[("Redis: Base<br/>0-999")]
  W --> CAS[("Cassandra /<br/>Postgres")]
```

**Read Path (Global Edge)**

```mermaid
flowchart TD
  P["Players"] --> RAPI["Read API + 1s Top-100 Cache"]
  RAPI -- "Bucket Counts + ZREVRANK" --> S1[("Top<br/>5000+")]
  RAPI --> S2[("Mid<br/>1000-4999")]
  RAPI --> S3[("Base<br/>0-999")]
  RAPI -- "MGET" --> PC[("Profile<br/>Cache")]
```

---

## 7. Final Full Production Architecture & End-to-End Flows

**1. Score Ingestion & Durable Storage**

```mermaid
flowchart TD
  G["Game Servers (Signed)"] --> API["Leaderboard API"]
  API -- "1. Produce Score Event" --> K["Kafka (Idempotent match_id)"]
  K --> W["Score Workers"]
  W -- "2a. Durable Write" --> DB[("Scores DB")]
  W -- "2b. ZADD (Tie-Break)" --> R[("Redis Sharded ZSETs")]
```

**2. Rank Queries, Hydration & Archival**

```mermaid
flowchart TD
  P["Players"] -- "3. GET /top or /around" --> API["Leaderboard API"]
  API -- "4. ZREVRANK / ZREVRANGE" --> R[("Redis Sharded ZSETs")]
  API -- "5. MGET Profiles" --> PC[("Profile Cache")]
  R -. "Weekly Rollover Snapshot" .-> AR[("S3 Season Archive")]
```

### End-to-End Score Submission & Neighbor Query Sequence

**Step 1: Signed Score Ingestion**

```mermaid
sequenceDiagram
  participant G as Game Server
  participant API as Leaderboard API
  participant K as Kafka

  G->>API: POST /scores (player=p_91, delta=50, match=m_77, sig)
  API->>API: Verify HMAC signature
  API->>K: Produce(key=p_91, m_77)
  API-->>G: 202 Accepted
```

**Step 2: Idempotent Deduplication & Ranking Update**

```mermaid
sequenceDiagram
  participant W as Score Worker
  participant DB as Scores DB
  participant R as Redis ZSET

  Note over W: Consumes batch from Kafka
  W->>DB: INSERT match_dedup(m_77) ON CONFLICT DO NOTHING
  alt New match_id
    W->>DB: UPDATE player_scores SET score = score + 50
    W->>R: ZADD board:global encoded(new_score, ts) p_91
  end
```

**Step 3: Neighbor Rank Query & Hydration**

```mermaid
sequenceDiagram
  participant P as Player Client
  participant API as Leaderboard API
  participant R as Redis ZSET

  P->>API: GET /boards/global/players/p_91/around?k=2
  API->>R: ZREVRANK board:global p_91 -> rank 1420
  API->>R: ZREVRANGE board:global 1418 1422 WITHSCORES
  API-->>P: Ranked list [1419..1423] hydrated with profiles
```

---

## 8. Deep-Dive Bottlenecks & Algorithmic Trade-Offs

### 1. Tie-Breaking Without Breaking `float64` Precision
Redis Sorted Sets store scores as **IEEE 754 64-bit floating-point numbers**, which have **53 bits of exact integer significand** ($2^{53} \approx 9 \times 10^{15}$).
- If we want **higher score first**, and **earlier timestamp first** on ties:
  - Allocate 30 bits for `score` (supports scores up to $10^9$) and 23 bits for `(MAX_TS - relative_ts)` (supports ~97 days in 1-second resolution, or a weekly season in millisecond resolution).
  - Formula:
    $$\text{encoded} = (\text{score} \ll 23) + (\text{EPOCH\_END} - \text{ts})$$
  - Because `encoded` fits strictly within 53 bits, IEEE 754 `double` represents it with **zero precision loss**.
- **Alternative (Redis 5+):** If scores exceed $10^9$ or you need microsecond tie-breaking, store scores in `ZSET` with equal float values and use lexicographical ordering (`ZRANGEBYLEX`)—though this only works when all members have score `0` and you encode `score:ts:player_id` in the member string.

### 2. Score-Range Sharding Math & Cross-Shard Boundary Moves
When a player's score crosses from `Shard 2 [1000..4999]` into `Shard 1 [5000..∞)`:
1. The worker executes a two-step move: `ZREM shard_2 p_91` and `ZADD shard_1 new_score p_91`, plus `DECR count:shard_2` and `INCR count:shard_1`.
2. **Dynamic Rebalancing:** If `shard_1` grows too large (>10M players), a background splitter picks the median score of `shard_1` using `ZRANGE shard_1 5000000 5000000 WITHSCORES` and splits it into two ranges.

> [!model]
> **Mental Model: Score-Range Buckets as Leaderboard Leagues.** Think of score-range shards like Bronze, Silver, Gold, and Grandmaster leagues: Top-100 queries only inspect the Grandmaster shard, and a player's global rank is simply `sum(players in higher leagues) + local rank in my league`.

> [!pitfall]
> **Common Pitfall: Hash-Sharding a Mega-Board & Unbounded Float Precision.** Sharding a 500M-player board by `hash(player_id)` forces every Top-100 and "around me" query to scatter-gather across all shards, while packing more than 53 bits into a Redis `float64` score silently rounds away tie-breaker timestamps. Always shard mega-boards by score range and keep encoded scores within 53 bits.

### 3. Rebuild Speed After Total Redis Loss
Suppose an entire Redis shard dies and its replica is also corrupted. How fast can we rebuild 50M rows from PostgreSQL/Cassandra?
- Running 50M individual `ZADD` commands sequentially takes ~500 seconds.
- **Optimization:** Stream rows from DB in batches of 10,000 and use **Redis Pipelining** (`ZADD board score1 p1 score2 p2 ...` with 1,000 members per command). At 500K entries/sec per pipeline connection, 50M players rebuild in **~100 seconds** (or **~20 seconds** across 5 parallel streams).

---

## 9. Failure Modes, Reliability & Backpressure Mitigations

| Failure Mode | User Impact | Mitigation Strategy |
| :--- | :--- | :--- |
| **Redis Primary Crash** | Write stall for 5–15s | Redis Sentinel / Cluster promotes replica automatically; Kafka buffers incoming score events during failover without dropping any match |
| **Duplicate Match Submission** | Player's score doubles on retry | Require `match_id` idempotency key; deduplicate in Scores DB (`UNIQUE(match_id)`) before applying `ZADD` |
| **Tournament End Write Spike** | 10x normal QPS (200K/s) | Kafka absorbs burst; Score Workers coalesce multiple updates for the same player in a batch and pipeline `ZADD` to Redis |
| **Top-100 Read Storm (Thundering Herd)** | 100K/s identical `ZREVRANGE 0 99` | Single-flight / 1-second local in-memory cache in API servers; only 1 request/sec per API pod hits Redis |
| **Cheating / Client Score Tampering** | Fake 999,999,999 scores on Top 10 | Never accept scores directly from mobile/browser clients; only authoritative **Game Servers** submit HMAC-signed score deltas |

---

## 10. Production War Story & Real-World Reference

### The "53-Bit Float Truncation" Tie-Breaker Bug
A gaming studio launched a global seasonal tournament with 20M players. To break ties, they encoded `score * 10_000_000_000 + (MAX_TS - ts_ms)` into a Redis `ZSET` score.
- The combined number exceeded $2^{53}$ ($9.007 \times 10^{15}$).
- Redis silently rounded the least significant bits when converting to `float64`.
- Result: Players who achieved the same score hours apart had identical rounded `float64` scores, causing Redis to fall back to **alphabetical `player_id` tie-breaking**—and players whose names started with `a` unfairly beat everyone else.

**The Fix:** Enforce a strict bit-budget check (`bits(score) + bits(inverted_ts) <= 53`) at compile time using `uint64` shifted into the 53-bit mantissa, and store season-relative seconds (22 bits = 48 days) instead of Unix epoch milliseconds (41 bits).

---

## 11. Core Component Implementation (4 Languages)

Below is the **Tie-Break Score Encoder & Leaderboard Service** implementing 53-bit safe score encoding, `SubmitScore`, `TopN`, and `AroundPlayer`.

````carousel
```go
package leaderboard

import (
	"errors"
	"sort"
	"sync"
)

const (
	tsBits    = 22               // ~48 days in seconds
	maxRelTs  = (1 << tsBits) - 1
	maxScore  = (1 << (53 - tsBits)) - 1 // 2^31 - 1 (~2.14B)
)

// EncodeScore packs (score, inverted relative timestamp) into <=53 bits for exact float64.
func EncodeScore(score int64, relTsSeconds int64) (float64, error) {
	if score < 0 || score > maxScore || relTsSeconds < 0 || relTsSeconds > maxRelTs {
		return 0, errors.New("score or timestamp exceeds 53-bit precision budget")
	}
	packed := (uint64(score) << tsBits) | uint64(maxRelTs-relTsSeconds)
	return float64(packed), nil
}

type Entry struct {
	PlayerID string
	Score    int64
	Encoded  float64
}

type Board struct {
	mu      sync.RWMutex
	players map[string]Entry
	dedup   map[string]struct{}
}

func NewBoard() *Board {
	return &Board{players: make(map[string]Entry), dedup: make(map[string]struct{})}
}

func (b *Board) Submit(matchID, playerID string, delta, relTs int64) error {
	b.mu.Lock()
	defer b.mu.Unlock()
	if _, seen := b.dedup[matchID]; seen {
		return nil // idempotent
	}
	cur := b.players[playerID].Score + delta
	enc, err := EncodeScore(cur, relTs)
	if err != nil {
		return err
	}
	b.players[playerID] = Entry{PlayerID: playerID, Score: cur, Encoded: enc}
	b.dedup[matchID] = struct{}{}
	return nil
}

func (b *Board) sorted() []Entry {
	list := make([]Entry, 0, len(b.players))
	for _, e := range b.players {
		list = append(list, e)
	}
	sort.Slice(list, func(i, j int) bool {
		if list[i].Encoded != list[j].Encoded {
			return list[i].Encoded > list[j].Encoded
		}
		return list[i].PlayerID < list[j].PlayerID
	})
	return list
}

func (b *Board) Around(playerID string, k int) (int, []Entry) {
	b.mu.RLock()
	defer b.mu.RUnlock()
	list := b.sorted()
	for idx, e := range list {
		if e.PlayerID == playerID {
			lo := max(0, idx-k)
			hi := min(len(list), idx+k+1)
			return idx + 1, list[lo:hi]
		}
	}
	return -1, nil
}
```
<!-- slide -->
```typescript
const TS_BITS = 22;
const MAX_REL_TS = (1 << TS_BITS) - 1;
const MAX_SCORE = 2 ** (53 - TS_BITS) - 1;

export function encodeScore(score: number, relTsSeconds: number): number {
  if (score < 0 || score > MAX_SCORE || relTsSeconds < 0 || relTsSeconds > MAX_REL_TS) {
    throw new RangeError("Score or timestamp exceeds 53-bit IEEE-754 integer budget");
  }
  // Use multiplication instead of 32-bit bitwise shift in JS
  return score * (1 << TS_BITS) + (MAX_REL_TS - relTsSeconds);
}

export interface BoardEntry {
  playerId: string;
  score: number;
  encoded: number;
}

export class Leaderboard {
  private players = new Map<string, BoardEntry>();
  private processedMatches = new Set<string>();

  submit(matchId: string, playerId: string, delta: number, relTsSeconds: number): void {
    if (this.processedMatches.has(matchId)) return;
    const prev = this.players.get(playerId)?.score ?? 0;
    const nextScore = prev + delta;
    const encoded = encodeScore(nextScore, relTsSeconds);
    this.players.set(playerId, { playerId, score: nextScore, encoded });
    this.processedMatches.add(matchId);
  }

  private sorted(): BoardEntry[] {
    return [...this.players.values()].sort((a, b) =>
      b.encoded !== a.encoded ? b.encoded - a.encoded : a.playerId.localeCompare(b.playerId)
    );
  }

  around(playerId: string, k: number): { rank: number; neighbors: BoardEntry[] } {
    const list = this.sorted();
    const idx = list.findIndex((e) => e.playerId === playerId);
    if (idx === -1) return { rank: -1, neighbors: [] };
    return {
      rank: idx + 1,
      neighbors: list.slice(Math.max(0, idx - k), Math.min(list.length, idx + k + 1)),
    };
  }
}
```
<!-- slide -->
```python
from dataclasses import dataclass

TS_BITS = 22
MAX_REL_TS = (1 << TS_BITS) - 1
MAX_SCORE = (1 << (53 - TS_BITS)) - 1


def encode_score(score: int, rel_ts_seconds: int) -> float:
    if not (0 <= score <= MAX_SCORE) or not (0 <= rel_ts_seconds <= MAX_REL_TS):
        raise ValueError("Score or timestamp exceeds 53-bit float64 precision budget")
    packed = (score << TS_BITS) | (MAX_REL_TS - rel_ts_seconds)
    return float(packed)


@dataclass(frozen=True)
class Entry:
    player_id: str
    score: int
    encoded: float


class Leaderboard:
    def __init__(self) -> None:
        self._players: dict[str, Entry] = {}
        self._seen_matches: set[str] = set()

    def submit(self, match_id: str, player_id: str, delta: int, rel_ts_seconds: int) -> None:
        if match_id in self._seen_matches:
            return
        new_score = (self._players[player_id].score if player_id in self._players else 0) + delta
        enc = encode_score(new_score, rel_ts_seconds)
        self._players[player_id] = Entry(player_id, new_score, enc)
        self._seen_matches.add(match_id)

    def _sorted(self) -> list[Entry]:
        return sorted(self._players.values(), key=lambda e: (-e.encoded, e.player_id))

    def around(self, player_id: str, k: int = 2) -> tuple[int, list[Entry]]:
        board = self._sorted()
        for idx, entry in enumerate(board):
            if entry.player_id == player_id:
                return idx + 1, board[max(0, idx - k) : idx + k + 1]
        return -1, []
```
<!-- slide -->
```csharp
using System;
using System.Collections.Generic;
using System.Linq;

public record BoardEntry(string PlayerId, long Score, double Encoded);

public sealed class Leaderboard
{
    private const int TsBits = 22;
    private const long MaxRelTs = (1L << TsBits) - 1;
    private const long MaxScore = (1L << (53 - TsBits)) - 1;

    private readonly Dictionary<string, BoardEntry> _players = new();
    private readonly HashSet<string> _seenMatches = new();
    private readonly object _lock = new();

    public static double EncodeScore(long score, long relTsSeconds)
    {
        if (score < 0 || score > MaxScore || relTsSeconds < 0 || relTsSeconds > MaxRelTs)
            throw new ArgumentOutOfRangeException("Score or timestamp exceeds 53-bit float64 budget.");
        long packed = (score << TsBits) | (MaxRelTs - relTsSeconds);
        return (double)packed;
    }

    public void Submit(string matchId, string playerId, long delta, long relTsSeconds)
    {
        lock (_lock)
        {
            if (!_seenMatches.Add(matchId)) return;
            long prev = _players.TryGetValue(playerId, out var existing) ? existing.Score : 0;
            long nextScore = prev + delta;
            _players[playerId] = new BoardEntry(playerId, nextScore, EncodeScore(nextScore, relTsSeconds));
        }
    }

    public (int Rank, List<BoardEntry> Neighbors) Around(string playerId, int k)
    {
        lock (_lock)
        {
            var sorted = _players.Values
                .OrderByDescending(e => e.Encoded)
                .ThenBy(e => e.PlayerId, StringComparer.Ordinal)
                .ToList();

            int idx = sorted.FindIndex(e => e.PlayerId == playerId);
            if (idx < 0) return (-1, new List<BoardEntry>());
            int start = Math.Max(0, idx - k);
            int count = Math.Min(sorted.Count - start, idx - start + k + 1);
            return (idx + 1, sorted.GetRange(start, count));
        }
    }
}
```
````

---

## 12. Verification, Load Testing & CLI Diagnostics

```bash
# 1. Benchmark Redis ZADD and ZREVRANK on a 1M-member sorted set
redis-benchmark -t zadd -n 100000 -r 1000000 -c 50 -q

# 2. Inspect Top-10 and player rank directly via redis-cli
redis-cli ZREVRANGE board:global 0 9 WITHSCORES
redis-cli ZREVRANK board:global "player_42"

# 3. Check memory footprint of a live sorted set
redis-cli MEMORY USAGE board:global SAMPLES 5

# 4. Verify 53-bit tie-breaker encoding in Python
python3 -c '
TS_BITS = 22
MAX_TS = (1 << TS_BITS) - 1
enc = lambda s, t: float((s << TS_BITS) | (MAX_TS - t))
assert enc(900, 10) > enc(900, 11), "Earlier achiever must rank higher"
assert enc(901, 999) > enc(900, 1), "Higher score must always win"
print("Tie-breaker invariant passed!")
'
```

---

## 13. Common Interview Mistakes & Red Flags

1. **Running `SELECT ... ORDER BY score DESC` on PostgreSQL for every request:** Fails catastrophically under concurrent reads and writes.
2. **Ignoring tie-breaking:** Two players with 900 points get sorted arbitrarily by `player_id` string order.
3. **Exceeding 53 bits in Redis `float64` scores:** Packing `score * 1e13 + timestamp_ms` silently corrupts tie-breaking due to IEEE 754 rounding.
4. **Trusting client-submitted scores:** Allowing a mobile client to `POST /scores {"score": 999999}` guarantees immediate leaderboard hacking.
5. **No idempotency key on score submission:** Network retries after a match double-award points.
6. **Treating Redis as the only store:** If Redis restarts without AOF or crashes, all player scores are permanently lost unless backed by a durable Scores DB.
7. **Forgetting to hydrate profiles separately:** Storing JSON blobs (`{"name":"Alice","avatar":"..."}`) as the `ZSET` member breaks `ZADD` updates when Alice changes her username (creating duplicate entries).

---

## 14. Key Terminology & Glossary

| Key Term | Definition |
| :--- | :--- |
| **Redis Sorted Set (`ZSET`)** | A dual data structure (Skip List + Hash Table) mapping unique members to `float64` scores in $O(\log N)$ time. |
| **Skip List** | A probabilistic multi-level linked list enabling $O(\log N)$ search, insertion, and rank counting. |
| **`ZREVRANK`** | Redis command returning the 0-based descending rank of a member in $O(\log N)$ time. |
| **`ZREVRANGE`** | Redis command returning a slice of members by rank range in $O(\log N + K)$ time. |
| **IEEE 754 `float64` Mantissa** | The 53-bit significand in a double-precision float that guarantees exact integer representation up to $9 \times 10^{15}$. |
| **Score-Range Sharding** | Partitioning a single massive leaderboard into contiguous score buckets across multiple Redis nodes. |
| **Idempotency Key (`match_id`)** | A unique identifier ensuring retried score submissions are applied at most once. |
| **Profile Hydration** | Enriching ranked `player_id`s with display names and avatars via a batch `MGET` cache lookup. |
| **Season Rollover** | Scheduled archival of a periodic board's final standings to cold storage before resetting for the next season. |
| **Redis Pipelining** | Batching multiple commands into a single TCP round-trip to accelerate bulk rebuilds and writes. |

---

## 15. Interview Follow-Up Questions (12 Q&As)

### Basic Conceptual Questions

<details>
<summary><strong>Q1: Why is a Redis Sorted Set faster than SQL `ORDER BY` for leaderboards? [BASIC]</strong></summary>

SQL `OFFSET` / `COUNT(*)` scans $O(N)$ index rows to compute a rank, whereas Redis `ZSET` maintains span counts on its Skip List levels, returning `ZREVRANK` and `ZREVRANGE` in $O(\log N)$ time in RAM.

</details>

<details>
<summary><strong>Q2: Why should the `ZSET` member be `player_id` rather than a JSON string with the player's name? [BASIC]</strong></summary>

`ZSET` uniqueness is keyed on the member string. If you embed mutable fields like `display_name` or `avatar` in the member, changing a username creates a duplicate player entry on the board. Always store immutable `player_id` in the `ZSET` and hydrate profiles via `MGET`.

</details>

<details>
<summary><strong>Q3: How do you handle ties so the earlier achiever ranks higher? [BASIC]</strong></summary>

Encode `(score << K) | (MAX_TS - relative_ts)` into the `ZSET` score, keeping the total bit width $\le 53$ bits so `float64` represents it exactly.

</details>

<details>
<summary><strong>Q4: What happens if Redis crashes and loses all in-memory data? [BASIC]</strong></summary>

In normal operation, a Redis replica promotes via Sentinel/Cluster. In a total cluster loss, workers stream all `(player_id, score)` rows from the durable Scores DB using pipelined `ZADD` batches (1,000 per command), rebuilding 50M rows in ~1–2 minutes.

</details>

### Scenario-Based Architecture Questions

<details>
<summary><strong>Q5: How do you design a "Friends-Only" leaderboard for 50M players? [SCENARIO]</strong></summary>

Do **not** maintain 50M separate Redis `ZSET`s (huge memory waste). Instead, fetch the user's friend IDs (typically $\le 500$) from the Social Graph service, run a pipelined `ZMSCORE board:global friend_1 friend_2 ...` (or query the Scores DB), and sort those $\le 500$ scores in memory in < 1 ms.

</details>

<details>
<summary><strong>Q6: A weekly tournament ends at 00:00 UTC Sunday. How do you roll over cleanly? [SCENARIO]</strong></summary>

Use time-bucketed keys like `board:weekly:2026-W12`. At 00:00 UTC, clients automatically switch to `board:weekly:2026-W13` (zero downtime, no `DEL` lock). An async job dumps `2026-W12` to S3 Parquet for rewards/history and sets a 7-day TTL on the old Redis key.

</details>

<details>
<summary><strong>Q7: How do you prevent a Top-100 read storm when 1M players open the app simultaneously? [SCENARIO]</strong></summary>

Cache the already-hydrated Top-100 JSON payload in the API tier (local RAM or edge CDN) with a **1-second TTL** and single-flight coalescing. Even at 500K QPS, Redis only serves 1 `ZREVRANGE 0 99` per second per API instance.

</details>

<details>
<summary><strong>Q8: A player complains their score jumped twice after a flaky mobile network retry. How do you fix it? [SCENARIO]</strong></summary>

Attach a unique `match_id` to every score submission. The Score Worker inserts `match_id` into a deduplication table (`UNIQUE(match_id)`) inside the same DB transaction that increments the player's score; duplicate retries are silently ignored.

</details>

### Advanced & Tricky Interview Questions

<details>
<summary><strong>Q9: How do you shard a single global leaderboard of 500M players across 20 Redis nodes? [TRICKY]</strong></summary>

Shard by **score range** (not `hash(player_id)`, which would require scatter-gather for `Top-100`). Each shard owns a contiguous score range and tracks its total member count. Global rank = `sum(counts of higher shards) + ZREVRANK(in player's shard)`. Top-100 only queries the highest shard.

</details>

<details>
<summary><strong>Q10: In score-range sharding, what happens if 90% of players have score `0` or `100`? [TRICKY]</strong></summary>

The lowest bucket becomes a hotspot. Mitigate by (1) excluding `score == 0` players from Redis until they earn their first point (lazy insertion), and (2) using **approximate percentile histograms** for the bottom 99% tail rather than exact `ZREVRANK` across 400M casual players.

</details>

<details>
<summary><strong>Q11: What if we need to support `ZINCRBY` AND tie-breaking at the same time? [TRICKY]</strong></summary>

You cannot use raw `ZINCRBY` with bit-packed scores because incrementing the score wouldn't update the inverted timestamp bits! Instead, compute the new score in the Scores DB (or a Redis Lua script that unpacks `score`, adds `delta`, re-packs with the new `rel_ts`, and calls `ZADD`).

</details>

<details>
<summary><strong>Q12: How do you detect and quarantine a cheater who submits an impossible score? [TRICKY]</strong></summary>

(1) Only accept HMAC-signed payloads from authoritative game servers, never clients. (2) Enforce sanity bounds in the worker (max points per minute). (3) Flag anomalies asynchronously; if banned, `ZREM` the player from Redis and mark `is_banned = true` in the Scores DB so future rebuilds exclude them.

</details>

---

## 16. One-Page Master Cheat Sheet

> [!cheatsheet] Design a Leaderboard — Master Cheat Sheet
> ### 1. Scale & SLAs
> 50M players $\cdot$ ~4 GB per board (~80 B/`ZSET` entry) $\cdot$ 20K writes/s $\cdot$ 100K reads/s $\cdot$ Read p99 <20 ms $\cdot$ Freshness <1 s $\cdot$ `RPO = 0`.
>
> ### 2. Core Architecture
> - **Write Path:** HMAC-signed Game Server $\rightarrow$ API $\rightarrow$ Kafka (`match_id`) $\rightarrow$ Worker $\rightarrow$ Idempotent Scores DB + Redis `ZSET` (`ZADD`).
> - **Tie-Breaker:** Pack `(score << 23) + (EPOCH_END - ts)` strictly within the 53-bit `float64` significand (earlier achiever wins ties).
> - **Read Path:** Top-100 (1 s cache) + `ZREVRANK` + `ZREVRANGE` ("around me") + batched `MGET` profile hydration.
> - **Sharding:** Shard by `board_id` first; shard 500M-player mega-boards by **score range** (not `hash(player_id)`).
> - **Friends Board:** `ZMSCORE` for $\le 500$ friend IDs + sort in app memory (<1 ms).
>
> ### 3. Interview Checklist
> - [ ] Explain Redis `ZSET` internals (Skip List + Hash Table) for `O(log N)` updates and ranks
> - [ ] Pack tie-breakers within 53 bits of IEEE 754 `float64` precision
> - [ ] Justify Score-Range Sharding vs Hash Sharding for Top-N and global rank calculation
> - [ ] Cover durable DB source of truth, HMAC anti-cheat, and ~20 s parallel pipelined Redis rebuilds

| Stage | Players / Rate | Architecture Highlight | Primary Bottleneck Solved |
| :--- | :--- | :--- | :--- |
| **Stage 1** | 1K / 10 writes/s | Monolith + PostgreSQL `ORDER BY` | Simple MVP |
| **Stage 2** | 100K / 2K writes/s | Redis `ZSET` + Kafka + Profile Cache | SQL `COUNT(*)` rank scan & write locks |
| **Stage 3** | 50M–500M / 20K+ w/s | Score-Range Sharding + 1s Top-100 Cache | Single-node Redis CPU/RAM limit |

---

## Interview questions

> [!interview]
> **How do you break score ties so the player who reached a score first ranks higher, without losing precision in Redis `ZSET`s?**  
> Redis `ZSET` scores are IEEE 754 64-bit floats with 53 exact integer significand bits. Allocate 30 bits to `score` (up to $10^9$) and 23 bits to `(EPOCH_END - ts)` so `encoded = (score << 23) + (EPOCH_END - ts)` fits within 53 bits—guaranteeing exact integer ordering with earlier timestamps winning ties.

> [!interview]
> **Why must a 500M-player global leaderboard be sharded by score range rather than `hash(player_id)`?**  
> Under `hash(player_id)`, Top-100 requires querying every shard and merging results, and `ZREVRANK` requires counting higher-scoring players on all shards. Under **score-range sharding**, Top-100 lives on the single highest shard, and global rank equals `sum(ZCARD of higher shards) + local ZREVRANK`.

> [!interview]
> **If a Redis shard and its replica are both lost, how fast can you rebuild 50M player rankings from the durable Scores DB?**  
> Sequential single-key `ZADD`s take ~500 seconds. Instead, stream rows from the Scores DB in 10K batches and use **Redis Pipelining** (`ZADD` with 1,000 members per command) across 5 parallel streams—rebuilding all 50M entries in ~20 seconds.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Leaderboard Quiz](/practice/quizzes/sdp-leaderboard/).

<details>
<summary><strong>1. What two data structures power a Redis Sorted Set (`ZSET`) under the hood?</strong></summary>

A **Skip List** (providing `O(log N)` ordered range queries and rank lookups) paired with a **Hash Table** (providing `O(1)` member-to-score lookups).
</details>

<details>
<summary><strong>2. Roughly how much RAM does a 50M-player Redis `ZSET` consume?</strong></summary>

At ~80 bytes per entry (Skip List node + Dict entry + `player_id` + allocator overhead), 50M players consume `50M * 80 B = 4 GB` per board.
</details>

<details>
<summary><strong>3. How do you compute a player's "Friends Leaderboard" without maintaining a separate `ZSET` per user?</strong></summary>

Fetch the player's friend list ($\le 500$ IDs), run a single batched `ZMSCORE` against the global `ZSET`, and sort the returned scores in application memory in <1 ms.
</details>

<details>
<summary><strong>4. How do you prevent a client from spoofing impossible match scores?</strong></summary>

Only accept **HMAC-signed** score payloads from authoritative game servers (never mobile/browser clients), enforce sanity bounds in the ingestion worker, and `ZREM` + mark `is_banned = true` in the Scores DB if a cheater is flagged.
</details>

<details>
<summary><strong>5. What happens when a player's score crosses a score-range shard boundary (e.g., from `[1000..4999]` to `[5000..∞)`)?</strong></summary>

The worker removes the player from the lower shard (`ZREM`), adds them to the upper shard (`ZADD`), and updates the cached per-shard player counts (`DECR` / `INCR`).
</details>

<details>
<summary><strong>6. Why should Top-100 lobby queries be cached for 1 second in front of Redis?</strong></summary>

During tournament peaks, 100K read QPS hit the exact same Top-100 slice and user profile hydration; a 1-second edge/app cache absorbs hot-key read pressure while keeping freshness <1 second.
</details>

---

## Further Reading

- Redis documentation: sorted sets (`ZADD`, `ZREVRANK`, `ZREVRANGE`).
- Redis blog, *Building leaderboards with sorted sets*.

---

## Next

Continue with [Design a Recommendation System: Candidate Funnel, Feature Store, Ranking](../34-design-a-recommendation-system/README.md).
