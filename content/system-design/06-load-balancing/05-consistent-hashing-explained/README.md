# Lesson 05: Consistent Hashing Explained — Hash Ring, Virtual Nodes, Rendezvous

<!-- hero: hld -->
**Track 06: Load Balancing · Lesson 5 of 14** · Prerequisites: [Lesson 04: Least Connections, EWMA & P2C](../04-least-connections-ewma-power-of-two-choices-explained/README.md)

> [!sixty]
> 1. **Modulo hashing (`hash(key) % N`) breaks on resize.** Scaling from 8 to 9 cache nodes remaps ~89% of keys at once, turning a scale-out into a database stampede.
> 2. **Consistent hashing limits movement to $\sim 1/N$.** Placing servers and keys on a circular ring means adding or removing one node only remaps keys in its immediate clockwise arc.
> 3. **Virtual nodes (100–200 per server) are mandatory.** Without vnodes, physical nodes get uneven ring arcs, and one node dying dumps its entire load onto a single neighbor.
> 4. **Consistent membership matters.** All clients or LBs must agree on the same node list and hash function, or they will route the same key to different owners.
> 5. **Hashing does not cure hot keys.** A viral celebrity key still hits one owner node—handle hot keys with replication, local L1 caching, or key splitting.

> [!TIP]
> **Free PDF Notes:** [Download SD-G-005.pdf](/notes/system-design/SD-G-005.pdf)

## Roadmap

Consistent hashing is the backbone of distributed caches, sharded databases, and stateful L7 load balancers that must survive node additions and failures without mass key movement.

After this lecture you will be able to:
- Quantify why `hash(key) % N` triggers a cache-miss stampede on resize while consistent hashing moves only $\sim 1/N$ of keys.
- Design a hash ring with virtual nodes (100–200 per physical server) to balance ownership, support heterogeneous weights, and spread failure recovery.
- Compare ring hashing (Ketama), Rendezvous / HRW hashing ($O(N)$), Jump hash (append-only buckets), and Maglev preference tables.
- Protect origin databases during membership changes with off-peak gradual resizes and request coalescing (singleflight).
- Mitigate hot-key saturation that consistent hashing alone cannot fix.

> [!key]
> Consistent hashing maps servers and keys onto a ring so each key belongs to the next server clockwise—moving only $\sim 1/N$ of keys when nodes join or leave, with virtual nodes smoothing arc sizes and spreading failure recovery.

<!-- play: sd-consistent-hashing -->

> [!model]
> **Mental Model — Clock Face Ownership:** Imagine a 360-degree clock face where every key and every server has an angle. To find a key's owner, start at the key's angle and walk clockwise until you bump into a server. Adding a new server at 3 o'clock only steals keys between 2 o'clock and 3 o'clock; every other key around the clock stays untouched.

---

## 1. Core Definition & Taxonomic Comparison

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **Modulo hashing** | `hash(key) % N` | Breaks on every resize |
| **Consistent hashing** | Ring; next clockwise owns key | Memcached ketama, Cassandra |
| **Virtual node** | Many ring positions per server | 100–200 vnodes typical |
| **Rendezvous (HRW)** | Highest score(server,key) wins | No ring; $O(N)$ lookup |
| **Jump / Maglev** | Bucket/table consistent hashes | Jump append-only; Maglev LBs |

---

## 2. Component Breakdown, Anatomy & Observability Gap

1. Hash the space onto a circle.
2. Place each server (many times via vnodes) on the ring.
3. Hash the key; walk clockwise to the first server point.

```mermaid
flowchart TD
    Key[hash key] --> Pos[position on ring]
    Pos --> Walk[walk clockwise]
    Walk --> Owner[owning server]
```

Going $4 \to 5$ servers: modulo remaps ~**80%**; consistent hashing ~**20%** ($1/N$).

> [!WARNING]
> **The Observability Gap:** Overall hit ratio can look “OK” while a resize causes a **miss stampede** for remapped keys. Track **miss rate and origin QPS during membership changes**, not only steady-state hit %.

---

## 3. Mathematical Model & Saturation

Expected fraction of keys that move when adding one node to $N$ nodes:

$$
\mathbb{E}[\text{moved}] \approx \frac{1}{N+1}
$$

(For remove: about $1/N$.) Modulo when going $N \to N+1$ leaves roughly $1/(N+1)$ unmoved — so ~$N/(N+1)$ move.

| $N \to N+1$ | Modulo moved | Consistent moved |
| :--- | :--- | :--- |
| 4 → 5 | ~80% | ~20% |
| 8 → 9 | ~89% | ~11% |
| 100 → 101 | ~99% | ~1% |

Replication: next $R$ distinct physical nodes clockwise (Dynamo/Cassandra).

---

## 4. Metrics, Percentiles & Distributions

| Metric | Use |
| :--- | :--- |
| Keys / vnode arc size | Detect lopsided ring |
| Miss rate during resize | Stampede detector |
| Per-node key ownership share | Weight/vnode health |
| Hot-key QPS | Hashing does not fix popularity |

---

## 5. Compounding Effects at Scale

Cache miss → DB. If fraction $f$ remaps at once:

$$
\lambda_{\text{DB}} \approx \lambda_{\text{cache}} \cdot f \quad\text{(plus normal misses)}
$$

At peak $\lambda$, $f=0.9$ can mean ~**9×** origin load → outage.

| Keys | Remap $f$ | Origin multiplier (approx) |
| :--- | :--- | :--- |
| Steady | 0.05 miss | 1× baseline misses |
| Modulo 8→9 | ~0.89 | Near full traffic to DB |
| Ring add 5th | ~0.20 | Modest bump |

---

## 6. Numbers Every Backend Engineer Must Know

| Fact | Value |
| :--- | :--- |
| Virtual nodes / server | Often 100–200 |
| Ketama | Popular Memcached ring client |
| Maglev | Google LB preference tables |
| Hot key | Still one node — replicate/split |

---

## 7. Protocol & Network Deep Dive

Clients must agree on **membership + hash function**. Divergent node lists ⇒ different owners ⇒ phantom misses and duplicates.

```mermaid
sequenceDiagram
    participant Client
    participant Ring as Ring (+5th node)
    participant DB
    Note over Ring: add 5th cache node
    Client->>Ring: get(key)
    Ring-->>Client: ~20% keys miss on new node
    Client->>DB: fetch + fill
    Note over DB: small bump, not stampede
```

---

## 8. Hierarchical Budgets & Capacity Sizing

| Knob | Budget |
| :--- | :--- |
| Vnodes | Enough for even arcs; more for weight |
| Resize window | Off-peak; gradual add |
| Origin protection | Request coalescing / singleflight |
| Replication $R$ | Distinct racks/AZs for copies |

---

## 9. Top Engineering Mitigation Techniques

1. Consistent hashing (not modulo) for scalable caches.
2. Virtual nodes for balance + failure spread + weights.
3. Gradual membership changes off-peak.
4. Coalesce thundering herds on miss.
5. Separate strategy for hot keys (replicate, local cache, shard key).

---

## 10. Production War Story (SEV-1 Post-Mortem)

**Impact:** Cache scaled **8 → 9** with modulo at peak. ~90% keys remapped → DB QPS **9×** → site down **20 minutes**.

```mermaid
sequenceDiagram
    participant Traffic
    participant Cache as 9-node modulo cache
    participant DB
    Traffic->>Cache: lookups after resize
    Cache-->>Traffic: ~90% miss
    Traffic->>DB: 9x queries
    DB-->>Traffic: collapse
```

**Fix:** Ketama-style consistent hashing + vnodes; add nodes gradually off-peak; request coalescing.  
**Lesson:** Schemes that move most keys on resize turn scaling into an outage.

---

## 11. Multi-Language Production Code

````carousel
```go
package chash

import (
	"crypto/md5"
	"encoding/binary"
	"fmt"
	"sort"
)

type Ring struct {
	points []uint32
	nodes  []string
}

func hash(s string) uint32 {
	sum := md5.Sum([]byte(s))
	return binary.BigEndian.Uint32(sum[:4])
}

func NewRing(nodes []string, vnodes int) *Ring {
	r := &Ring{}
	for _, n := range nodes {
		for i := 0; i < vnodes; i++ {
			r.points = append(r.points, hash(fmt.Sprintf("%s#%d", n, i)))
			r.nodes = append(r.nodes, n)
		}
	}
	sort.Slice(r.points, func(i, j int) bool {
		if r.points[i] == r.points[j] {
			return r.nodes[i] < r.nodes[j]
		}
		return r.points[i] < r.points[j]
	})
	// keep nodes aligned: rebuild via pairs for clarity in production
	type pair struct {
		p uint32
		n string
	}
	ps := make([]pair, 0, len(nodes)*vnodes)
	for _, n := range nodes {
		for i := 0; i < vnodes; i++ {
			ps = append(ps, pair{hash(fmt.Sprintf("%s#%d", n, i)), n})
		}
	}
	sort.Slice(ps, func(i, j int) bool { return ps[i].p < ps[j].p })
	r.points = r.points[:0]
	r.nodes = r.nodes[:0]
	for _, p := range ps {
		r.points = append(r.points, p.p)
		r.nodes = append(r.nodes, p.n)
	}
	return r
}

func (r *Ring) Get(key string) string {
	h := hash(key)
	i := sort.Search(len(r.points), func(i int) bool { return r.points[i] >= h })
	if i == len(r.points) {
		i = 0
	}
	return r.nodes[i]
}
```
<!-- slide -->
```typescript
import { createHash } from "crypto";

function h(s: string): number {
  return parseInt(createHash("md5").update(s).digest("hex").slice(0, 8), 16);
}

export class Ring {
  private points: { p: number; n: string }[];
  constructor(nodes: string[], vnodes = 100) {
    this.points = [];
    for (const n of nodes)
      for (let i = 0; i < vnodes; i++) this.points.push({ p: h(`${n}#${i}`), n });
    this.points.sort((a, b) => a.p - b.p);
  }
  get(key: string): string {
    const x = h(key);
    let lo = 0, hi = this.points.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.points[mid].p < x) lo = mid + 1;
      else hi = mid;
    }
    return this.points[lo % this.points.length].n;
  }
}
```
<!-- slide -->
```python
import bisect, hashlib

def h(s: str) -> int:
    return int(hashlib.md5(s.encode()).hexdigest()[:8], 16)

class Ring:
    def __init__(self, nodes: list[str], vnodes: int = 100):
        self.ring = sorted((h(f"{n}#{i}"), n) for n in nodes for i in range(vnodes))
        self.points = [p for p, _ in self.ring]

    def get(self, key: str) -> str:
        i = bisect.bisect(self.points, h(key)) % len(self.ring)
        return self.ring[i][1]
```
<!-- slide -->
```csharp
using System.Buffers.Binary;
using System.Security.Cryptography;
using System.Text;

public sealed class Ring
{
    private readonly List<(uint Point, string Node)> _ring = new();

    public Ring(IEnumerable<string> nodes, int vnodes = 100)
    {
        foreach (var n in nodes)
            for (var i = 0; i < vnodes; i++)
                _ring.Add((Hash($"{n}#{i}"), n));
        _ring.Sort((a, b) => a.Point.CompareTo(b.Point));
    }

    static uint Hash(string s)
    {
        var bytes = MD5.HashData(Encoding.UTF8.GetBytes(s));
        return BinaryPrimitives.ReadUInt32BigEndian(bytes.AsSpan(0, 4));
    }

    public string Get(string key)
    {
        var x = Hash(key);
        var lo = 0;
        var hi = _ring.Count;
        while (lo < hi)
        {
            var mid = (lo + hi) / 2;
            if (_ring[mid].Point < x) lo = mid + 1;
            else hi = mid;
        }
        if (lo == _ring.Count) lo = 0;
        return _ring[lo].Node;
    }
}
```
````

---

## 12. Hands-On CLI Verification Workflows

```bash
python -c "
import hashlib, bisect
from collections import Counter
def h(s): return int(hashlib.md5(s.encode()).hexdigest()[:8],16)
def ring(nodes,v=50):
  r=sorted((h(f'{n}#{i}'),n) for n in nodes for i in range(v))
  pts=[p for p,_ in r]
  def get(k):
    i=bisect.bisect(pts,h(k))%len(r); return r[i][1]
  return get
keys=[f'user:{i}' for i in range(10000)]
g4=ring(['a','b','c','d'])
g5=ring(['a','b','c','d','e'])
moved=sum(g4(k)!=g5(k) for k in keys)/len(keys)
print('fraction moved 4->5', round(moved,3))
print('ownership', Counter(g5(k) for k in keys))
"
```

---

> [!pitfall]
> **Common Pitfall — Few Virtual Nodes & Hot Keys:** Running a ring with only 1–5 vnodes per physical server creates wildly skewed arcs (some nodes get 3× traffic) and dumps a failed node's entire load onto one neighbor. Use 100–200 vnodes per server—and remember that consistent hashing still sends a single viral key to one node unless you replicate or split it.

## 13. Common Mistakes to Avoid

- Modulo hashing for a cache that must scale.
- Too few virtual nodes → lopsided arcs.
- Weak/unstable hashes or different client libraries.
- Clients with divergent node lists.
- Assuming hashing fixes hot keys.
- No plan to move stored (not just cached) data on ownership change.

---

## 14. Key Terms Glossary

| Term | Definition |
| :--- | :--- |
| **Consistent hashing** | Ring-based key placement with minimal remaps |
| **Ring** | Circular hash space |
| **Virtual node** | One of many ring positions per server |
| **Rendezvous hashing** | Highest random weight |
| **Jump hash** | Bucket function; append-only $N$ |
| **Maglev** | Table-based consistent hashing |
| **Key movement** | Keys that change owner on resize |
| **Ketama** | Popular Memcached ring client |
| **Arc** | Ring segment owned by a node |

---

## 15. Complete 12 System Design Interview Q&As

<details>
<summary><strong>Q1. Explain consistent hashing. [BASIC]</strong></summary>

Servers and keys are hashed onto a ring; each key belongs to the next server clockwise, so adding/removing a server only moves about $1/N$ of the keys.

</details>

<details>
<summary><strong>Q2. Why not hash(key) % N? [BASIC]</strong></summary>

Changing $N$ remaps almost all keys, wiping the cache and flooding the database.

</details>

<details>
<summary><strong>Q3. Why virtual nodes? [BASIC]</strong></summary>

Many positions even out load, spread a failed node’s keys across many servers, and allow weights.

</details>

<details>
<summary><strong>Q4. Where is consistent hashing used? [BASIC]</strong></summary>

Distributed caches, DynamoDB, Cassandra, CDNs, sharded databases, and load balancers.

</details>

<details>
<summary><strong>Q5. Add a fifth cache node safely. [SCENARIO]</strong></summary>

Use consistent hashing (~20% keys move); add off-peak; protect the DB with request coalescing.

</details>

<details>
<summary><strong>Q6. A cache node dies. What happens to its keys? [SCENARIO]</strong></summary>

They move to next clockwise nodes (spread across many with vnodes); those keys miss once and refill.

</details>

<details>
<summary><strong>Q7. Make bigger servers take more load. [SCENARIO]</strong></summary>

Give them more virtual nodes in proportion to weight.

</details>

<details>
<summary><strong>Q8. One key is extremely hot. Does hashing help? [SCENARIO]</strong></summary>

No — it lands on one node. Replicate it, use local caches, or split the key.

</details>

<details>
<summary><strong>Q9. How much data moves when adding a node? [TRICKY]</strong></summary>

About $1/N$ of keys on average — the theoretical minimum.

</details>

<details>
<summary><strong>Q10. Rendezvous versus ring? [TRICKY]</strong></summary>

Rendezvous needs no ring and is very even but costs $O(N)$ per lookup; a ring is $O(\log N)$.

</details>

<details>
<summary><strong>Q11. Why can jump hash not remove an arbitrary node? [TRICKY]</strong></summary>

Buckets are numbered $0..N-1$, so you can only grow or shrink at the end.

</details>

<details>
<summary><strong>Q12. What if clients disagree on the node list? [TRICKY]</strong></summary>

They compute different owners → misses and duplicates; distribute membership consistently.

</details>

---

## 16. One-Page Master Cheat Sheet

> [!cheatsheet] Consistent Hashing Explained — Master Cheat Sheet
> ### 1. Modulo vs. Consistent Ring
> - **Modulo (`hash(k) % N`):** Going $N \to N+1$ remaps $\sim N/(N+1)$ keys (8→9 moves ~89%) $\rightarrow$ DB stampede.
> - **Consistent Ring:** Keys and servers hash onto $[0, 2^{32}-1]$; walk clockwise to owner. Adding/removing moves only $\sim 1/N$ of keys.
>
> ### 2. Virtual Nodes (Vnodes)
> - **Count:** 100–200 vnodes per physical server.
> - **Benefits:** Evens out ring arc sizes, spreads a dead node's keys across all survivors, and supports heterogeneous weights via vnode count.
>
> ### 3. Variants
> - **Ketama Ring:** $O(\log(N \cdot V))$ binary search; standard for Memcached/caches.
> - **Rendezvous (HRW):** Highest `score(server, key)` wins; no ring state, $O(N)$ per lookup.
> - **Jump Hash:** $O(\ln N)$ bucket hash; zero memory, append-only $N$ (cannot remove arbitrary middle node).
> - **Maglev:** Google LB fixed-size preference lookup table for $O(1)$ packet forwarding.
>
> ### 4. Production Checklist
> - [ ] Use 100–200 virtual nodes per server (scale vnode count for mixed server weights)
> - [ ] Keep node membership lists consistent across all clients/LBs
> - [ ] Pair resizes with request coalescing (`singleflight`) to prevent miss storms
> - [ ] Handle hot keys separately (local L1 cache, key salting, or read replicas)

---

## Interview questions

> [!interview]
> **Why does `hash(key) % N` cause a database outage when you scale a cache cluster from 8 to 9 nodes?**  
> Changing the modulus from 8 to 9 remaps roughly $8/9 \approx 89\%$ of all keys to different servers. Nearly every cache lookup misses simultaneously and falls through to the origin database, multiplying DB QPS by up to ~9×. Consistent hashing moves only $\sim 1/9 \approx 11\%$ of keys.

> [!interview]
> **Why are virtual nodes (vnodes) essential on a consistent hash ring?**  
> With only 1 point per server, random hashing produces lopsided arcs, and if one server crashes, 100% of its keys shift onto a single clockwise neighbor (cascading overload). Assigning 100–200 vnodes per server smooths the distribution, spreads failure load across all survivors, and lets you weight bigger servers with more vnodes.

> [!interview]
> **Does consistent hashing solve a celebrity hot-key problem?**  
> No. Consistent hashing maps a given key deterministically to one owner node (and its replicas), so 100% of reads for `celebrity:123` still hit that single node. Mitigate hot keys with local in-process L1 caches, read replicas, or key splitting (`celebrity:123#0..k`).

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Consistent Hashing Quiz](/practice/quizzes/lb-consistent-hashing/).

<details>
<summary><strong>1. Roughly what fraction of keys move when you add a 5th node to a 4-node consistent hash ring?</strong></summary>

About $1/5 = 20\%$ (compared to ~80% with `hash(key) % N`).
</details>

<details>
<summary><strong>2. What is the lookup time complexity of a binary-searched hash ring vs Rendezvous (HRW) hashing?</strong></summary>

A sorted ring with $N$ nodes and $V$ vnodes is $O(\log(NV))$, whereas Rendezvous hashing evaluates every server and is $O(N)$.
</details>

<details>
<summary><strong>3. Why can't Jump Consistent Hash remove an arbitrary node in the middle of a cluster?</strong></summary>

Jump hash outputs a bucket index in `0..N-1`; you can only grow or shrink `N` at the end, not remove an arbitrary middle server without renumbering.
</details>

<details>
<summary><strong>4. How do you give an 8-core server twice as many keys as a 4-core server on a consistent hash ring?</strong></summary>

Assign it twice as many virtual nodes (e.g., 200 vnodes vs 100 vnodes).
</details>

<details>
<summary><strong>5. What happens if two load balancer or cache-client replicas disagree on the list of active nodes in the ring?</strong></summary>

They compute different owners for the same keys, causing cache misses, duplicate fills, or split routing for stateful keys.
</details>

<details>
<summary><strong>6. In Dynamo/Cassandra-style replication, how are $R$ replicas chosen on a consistent hash ring?</strong></summary>

By walking clockwise from the key's position and selecting the next $R$ **distinct physical nodes** (skipping duplicate vnodes belonging to the same server or rack).
</details>

---

## Free PDF notes

[SD-G-005.pdf](/notes/system-design/SD-G-005.pdf)

---

## Sources

- [Karger et al.: Consistent Hashing and Random Trees](https://www.cs.princeton.edu/courses/archive/fall09/cos518/papers/chash.pdf)
- [DeCandia et al.: Dynamo](https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf)
- [Eisenbud et al.: Maglev](https://research.google/pubs/pub44824/)

---

## Next

Next: [Lesson 06: Sticky Sessions & IP Hash](../06-sticky-sessions-ip-hash/README.md). Track: [Load Balancing overview](../README.md).
