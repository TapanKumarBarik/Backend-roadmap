# Lesson 06: LSM Trees & SSTables — Memtable, Compaction, Bloom Filters vs B-Trees

<!-- hero: hld -->
**Track 04: Databases · Lesson 6 of 33** · Prerequisites: [Lesson 04: B-Tree Indexes Explained](../04-b-tree-indexes-explained/README.md)

> [!sixty]
> 1. **Never update in place: append, flush, and merge later.** An LSM tree logs writes sequentially to a commit log (WAL) and an in-memory sorted Memtable, then flushes immutable SSTables in one sequential pass.
> 2. **Deletes are writes (tombstones).** `DELETE` appends a tombstone marker; disk space is only reclaimed later when background compaction merges away older SSTables.
> 3. **Bloom filters keep point reads fast.** Each SSTable carries a compact ~10 bits/key Bloom filter (~1% false positive rate) in RAM so `GET` skips almost every non-matching file—though Bloom filters do not help range scans.
> 4. **Compaction trades write amplification against space and read amplification.** Size-tiered compaction favors write throughput (~2× temporary space); leveled compaction bounds space and reads (~10× per-level write amp); time-window (TWCS) drops expired TTL SSTables whole.
> 5. **Pick LSM for write-heavy append/time-series workloads, B-trees for read/update-heavy OLTP.** Mass deletes and compaction I/O spikes are the main operational hazards of LSM engines.

> [!TIP]
> **Free PDF Notes:** [Download SD-E-006.pdf](/notes/system-design/SD-E-006.pdf)

## Roadmap

When 100,000 IoT sensors write every second, updating random B-tree pages on disk hits an I/O wall. Storage engines like RocksDB, Cassandra, and ScyllaDB solve this by turning every mutation into sequential I/O—at the cost of background compaction and read/space trade-offs you must size for.

After this lecture you will be able to:
- Trace the LSM write path (WAL + Memtable → immutable SSTable flush) and read path (Memtable → newest-to-oldest SSTables + Bloom filters).
- Explain why deletes write tombstones and how tombstones degrade range scans until compaction.
- Size Bloom filters (~10 bits/key for ~1% false positives) and distinguish point lookups from range scans.
- Choose between Size-Tiered (STCS), Leveled (LCS), and Time-Window (TWCS) compaction strategies.
- Compare LSM trees vs. B-trees across read, write, and space amplification.

> [!key]
> An LSM tree converts random writes into sequential commit-log appends and sorted Memtable flushes into immutable SSTables, using Bloom filters to accelerate point reads and background compaction to merge runs and reclaim tombstones.

<!-- play: db-btree-vs-lsm -->

---

## Words You'll Meet Today

| Word | In Plain Words | Role in a Live Backend System |
| :--- | :--- | :--- |
| **LSM tree** | Log-structured merge tree: buffer, flush, merge | Storage engine of Cassandra, ScyllaDB, RocksDB, LevelDB |
| **Commit log / WAL** | Append-only log written first, for durability | Replayed after a crash to rebuild the memtable |
| **Memtable** | Sorted in-memory write buffer | Absorbs writes; flushed at ~64 MB |
| **SSTable** | Sorted string table: immutable sorted file + small index | The on-disk unit; never modified in place |
| **Tombstone** | Marker that records a delete | A delete is a *write*; space is freed only at compaction |
| **Bloom filter** | Bit array answering "definitely not" or "maybe" per file | Lets reads skip almost every non-matching SSTable |
| **Compaction** | Background merge of SSTables | Keeps newest value per key, drops dead data |
| **Read / write / space amplification** | Extra files read / bytes written / bytes stored | The three costs the LSM design trades against each other |

---

## Visual Mental Models & Architecture

### A Storage Engine Built for Writes

A million IoT sensors each send a reading every 10 seconds: **100,000 writes per second**, all day, every day. A B-tree database would spend its time updating random pages on disk. Cassandra, RocksDB, and ScyllaDB use a different engine built for exactly this.

```mermaid
flowchart TB
    W["Write: sensor 81, 21.4 C"] --> WAL["1. Commit log (WAL)<br/>sequential append on disk"]
    W --> MT["2. Memtable (RAM)<br/>sorted skip list (64 MB)"]
    MT -- "flush when full" --> S3["SSTable 3 (newest) -> 2 -> 1 (oldest)<br/>immutable sorted files + tombstones"]
    WAL -. "dropped after flush" .-> S3
```

*Figure 1. Writes touch only the end of the log and memory. Flushing writes a whole sorted file in one sequential pass.*

### The Read Path: Newest First, Bloom Filters Skip the Rest

```mermaid
flowchart TD
    G["GET sensor_81"] --> M["Memtable: miss"]
    M --> T3["SSTable 3 (Bloom: no, skip)"]
    T3 --> T2["SSTable 2 (Bloom: maybe)"]
    T2 --> IDX["Sparse index: 1 block read -> HIT"]
    T2 -. "never reached" .-> T1["SSTable 1 (skipped)"]
```

*Figure 2. Only one file is actually read from disk. Bloom filters and sparse indexes are small enough to stay in memory. Skipped files cost a memory check, not a disk read.*

---

## Core Definition & Taxonomic Comparison

> [!model]
> **The RUM Conjecture in Practice:** Every storage engine trades **R**ead amplification, **W**rite/update amplification, and **M**emory/space amplification. B-trees optimize predictable reads (in-place pages); LSM trees optimize sequential writes by deferring merges to background compaction.

**What it is:** A write-optimized storage structure that batches writes in memory, persists them as immutable sorted runs, and reconciles runs by background merging. **What it isn't:** A cache, a database by itself, or "B-tree but faster": it moves cost from write time to read time and to background work.

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **WAL / commit log** | Durability record of each acknowledged write | Cassandra commit log; RocksDB WAL |
| **Memtable** | Sorted in-memory table | Skip list in RocksDB; flushed at size threshold |
| **SSTable** | Immutable sorted file with block index | `*-Data.db` in Cassandra |
| **Sparse index** | One index entry per block, not per key | Seek to a block, then scan it |
| **Tombstone** | Delete marker with a timestamp | `DELETE FROM t WHERE ...` |
| **Bloom filter** | Probabilistic membership, no false negatives | ~10 bits/key ⇒ ~1% false positives |
| **Compaction** | Merge-sort of SSTables | Drops overwritten values and expired tombstones |

| Compaction strategy | How it works | Good at | Cost |
| :--- | :--- | :--- | :--- |
| **Size-tiered (STCS)** | Merge files of similar size | Cheap writes | More space (up to ~2× during merge); reads check more files |
| **Leveled (LCS)** | Within a level, key ranges never overlap | Reads and space | More write amplification (data rewritten per level) |
| **Time-window (TWCS)** | Group SSTables by time window | Time series with TTL | Bad if old data is updated or deleted out of order |

| | **B-tree** | **LSM tree** |
| :--- | :--- | :--- |
| **Writes** | Update pages in place: random I/O, page splits | Sequential appends: very high throughput |
| **Reads** | Fast and predictable: one place per key | May check several files; bloom filters help |
| **Space** | Half-empty pages after splits | Compresses well; old versions until compaction |
| **Background work** | Little | Compaction I/O can cause latency spikes |
| **Fits** | Read-heavy OLTP: Postgres, MySQL | Write-heavy: Cassandra, RocksDB, ScyllaDB |

---

## Component Breakdown & Anatomy

### The Write Path: One Append, One Memory Write

1. Every write is first **appended to the commit log** on disk, for durability. If the node crashes, the log is replayed.
2. Then it is **inserted into the memtable**, a sorted structure in memory.

That is it: one sequential append and one memory write; no random disk I/O. When the memtable fills (say 64 MB) it is **flushed** as an SSTable, and the corresponding commit-log segment can be discarded. Files are never modified in place: an update is a newer entry for the same key, a delete is a tombstone.

### Compaction: Merging the Files

Over time SSTables pile up, full of old versions and tombstones. Compaction merges them like a merge sort: keep only the newest value per key, drop deleted data.

| Newer SSTable | Older SSTable | Merged result |
| :--- | :--- | :--- |
| `a=7`, `c=TOMBSTONE`, `d=4` | `a=1`, `b=2`, `c=3` | `a=7`, `b=2`, `d=4` (old `a=1` dropped; `c` and its tombstone gone) |

```mermaid
flowchart TD
    N["Newer SSTable: a=7, c=TOMBSTONE, d=4"] --> C["Compaction (sequential merge)"]
    O["Older SSTable: a=1, b=2, c=3"] --> C
    C -- "drop tombstone if no older copy" --> R["Merged SSTable: a=7, b=2, d=4"]
```

*Figure 3. Inputs are already sorted, so merging is one sequential pass. A tombstone can only be dropped once no older copy of the key could still exist.*

### Why Bloom Filters Work (and Where They Don't)

A bloom filter is a compact bit array per SSTable. `Add(key)` sets $k$ bit positions; `MightContain(key)` checks them. If any bit is 0 the key is **definitely not** in the file (never a false "no"); if all are 1 it is **maybe** (wrong about 1% of the time at ~10 bits/key). They help **point lookups only**: a range scan must still merge every file overlapping the range.

### Mitigations by Failure Mode

| Failure | Symptom | Mitigation |
| :--- | :--- | :--- |
| Tombstone pile-up | Reads slow after bulk delete; `TombstoneOverwhelmingException` | Use TTLs, drop whole partitions/tables, avoid wide-row mass deletes |
| Compaction stall | p99 spikes every few minutes; L0 file backlog | Throttle/add I/O, tune strategy, cap write rate |
| Read amplification | Many SSTables per read | Leveled compaction, bigger bloom filters, caches |
| Space blow-up | Disk 2× during size-tiered merge | Keep ≥50% headroom or use LCS/TWCS |
| Time-window never drops | Old windows retained forever | Don't update/delete old rows; TTL on write |
| Lost delete (zombie data) | Deleted row reappears | Repair within `gc_grace_seconds` |

### The Observability Gap

| Signal | Captures | Hides |
| :--- | :--- | :--- |
| SSTables per read (`tablehistograms`) | Read amplification | Which key patterns cause it |
| Bloom filter false-positive ratio | Filter effectiveness | Whether the read is point or range |
| Pending compactions / L0 file count | Compaction backlog | The write burst that caused it |
| Tombstones per slice | Delete debt readers pay | Who issued the mass delete |
| Disk usage | Space amplification | Temporary compaction space needs |
| Write latency p99 | Healthy writes | Imminent write stalls when L0 fills |

---

## Mathematical Model & Worked Example

**Ingest rate.** $10^{6}$ sensors, one reading per 10 s:

$$\lambda = \frac{10^{6}}{10\ \text{s}} = 100{,}000 \text{ writes/s} \qquad 100{,}000 \times 86{,}400 = 8.64 \times 10^{9} \text{ rows/day}$$

**Per-node load.** 10 nodes, replication factor $RF = 3$:

$$\lambda_{\text{node}} = \frac{100{,}000 \times 3}{10} = 30{,}000 \text{ writes/s, all sequential}$$

**Partition size.** Partition key `(sensor_id, day)`, one reading per 10 s:

$$\frac{86{,}400}{10} = 8{,}640 \text{ readings per partition}$$

**Memtable flush cadence.** At ~100 B per row in memory and 64 MB memtable:

$$t_{\text{flush}} = \frac{64 \times 10^{6}\ \text{B}}{30{,}000 \times 100\ \text{B/s}} \approx 21 \text{ s per flush per node}$$

**Retention footprint** (90 days, ~50 B per row on disk, before compression):

$$8.64\times10^{9} \times 90 = 7.78\times10^{11} \text{ rows} \;\Rightarrow\; 7.78\times10^{11} \times 50\ \text{B} \approx 38.9\ \text{TB} \;\Rightarrow\; \times 3 \div 10 \approx 11.7\ \text{TB/node}$$

**Bloom filter false-positive rate.** With $m$ bits, $n$ keys, $k$ hash functions:

$$\varepsilon \approx \left(1 - e^{-kn/m}\right)^{k}, \qquad k_{\text{opt}} = \frac{m}{n}\ln 2$$

For $m/n = 10$: $k = 7$, $\varepsilon \approx (1 - e^{-0.7})^{7} \approx 0.0082 \approx 0.8\%$. To hit exactly 1%: $m/n = -\ln 0.01/(\ln 2)^2 \approx 9.6$ bits per key.

**Read cost across 10 SSTables** for a key in the oldest file:

$$E_{\text{no bloom}} = 9 \text{ wasted reads} + 1 \qquad E_{\text{bloom}} = 9 \times 0.01 + 1 \approx 1.09 \text{ disk reads}$$

**Bloom memory.** Cassandra filters on partition key: $90 \times 10^{6}$ partitions $\times 3 \div 10 = 2.7 \times 10^{7}$ per node:

$$2.7\times 10^{7} \times 10\ \text{bits} = 2.7\times10^{8}\ \text{bits} \approx 34\ \text{MB per node}$$

**B-tree page write amplification.** Updating a ~100 B row in place rewrites an 8 KB page: $8192/100 \approx 82\times$ at the page level (plus WAL). An LSM write is a ~100 B append plus its share of later compaction.

**Leveled compaction write amplification (rough):** with size ratio $T = 10$ and $L = 4$ levels, each byte may be rewritten up to ~$T$ times per level, so $WA \approx T \times (L-1) \approx 30$ in the worst case, which is why leveled trades write cost for read and space efficiency.

---

## Numbers & Budgets

| Quantity | Typical value | Implication |
| :--- | :--- | :--- |
| Memtable size | 64 MB–a few hundred MB | Flush every ~tens of seconds at 30k writes/s |
| Bloom filter | ~10 bits/key ⇒ ~1% FPR | ~1.25 MB per million keys |
| Reads per point lookup with bloom | ~1–2 disk reads | vs N files without bloom |
| Size-tiered temp space | up to ~2× data | Keep ≥50% disk free |
| Leveled space amplification | ~1.1× | Costs more write amplification |
| `gc_grace_seconds` (Cassandra) | 864,000 s = 10 days | Repair at least that often |
| Tombstone warn / fail threshold | 1,000 / 100,000 per read (defaults) | Reads abort past the failure threshold |
| TWCS TTL drop | Whole SSTable when all rows expired | No per-row delete I/O |
| Write path | 1 sequential append + 1 memory insert | No random disk I/O on the write path; throughput is bounded by sequential bandwidth and compaction |

---

## Production War Story: The Bulk Delete That Made Reads Time Out

- **Severity:** SEV-2 (read timeouts on a profile-events table for ~6 hours)
- **Impact:** A cleanup job ran `DELETE` for ~40 million expired rows in a Cassandra table. Reads over the affected partitions started failing with `TombstoneOverwhelmingException` (>100,000 tombstones per read). p99 read latency went from 8 ms to 4 s.

```mermaid
sequenceDiagram
    participant Job as Cleanup job
    participant C as Cassandra + SSTables
    participant App as API reads
    Job->>C: DELETE 40M rows (writes tombstones)
    App->>C: SELECT events WHERE partition = p
    C-->>App: Scans 100k+ tombstones -> 4s / exception
    Note over Job,C: Fix: Write-time TTL + TWCS (drop whole windows)
    Job->>C: INSERT ... USING TTL 7776000
    C-->>App: Expired SSTables dropped whole, 8 ms reads
```

**Root cause:** Deletes in an LSM are writes; the "deleted" data and tombstones remain until compaction *and* `gc_grace_seconds` allow purging.

**Fix:** Switch to write-time TTLs with time-window compaction, remove expired data by dropping whole partitions or tables, schedule repairs inside `gc_grace_seconds`, alert on tombstones-per-slice.

---

## Multi-Language Production Implementation

A compact **bloom filter** and the **newest-first read path** that consults it: check the memtable, then each SSTable newest to oldest; skip files the bloom filter rules out; a tombstone ends the search with "deleted"—Go, TypeScript, Python, C#:

````carousel
```go
package lsm

import (
	"crypto/sha256"
	"encoding/binary"
	"math"
)

type Bloom struct {
	bits []uint64
	m    uint64
	k    int
}

// NewBloom sizes the filter for n keys at target false-positive rate fpr.
func NewBloom(n int, fpr float64) *Bloom {
	m := uint64(math.Ceil(-float64(n) * math.Log(fpr) / (math.Ln2 * math.Ln2)))
	k := int(math.Round(float64(m) / float64(n) * math.Ln2))
	if k < 1 {
		k = 1
	}
	return &Bloom{bits: make([]uint64, (m+63)/64), m: m, k: k}
}

func hashes(key []byte) (uint64, uint64) {
	s := sha256.Sum256(key)
	return binary.BigEndian.Uint64(s[0:8]), binary.BigEndian.Uint64(s[8:16]) | 1
}

func (b *Bloom) Add(key []byte) {
	h1, h2 := hashes(key)
	for i := 0; i < b.k; i++ {
		pos := (h1 + uint64(i)*h2) % b.m
		b.bits[pos/64] |= 1 << (pos % 64)
	}
}

// MightContain: false = definitely absent, true = maybe present.
func (b *Bloom) MightContain(key []byte) bool {
	h1, h2 := hashes(key)
	for i := 0; i < b.k; i++ {
		pos := (h1 + uint64(i)*h2) % b.m
		if b.bits[pos/64]&(1<<(pos%64)) == 0 {
			return false
		}
	}
	return true
}

type Entry struct {
	Value     []byte
	Tombstone bool
}

type SSTable struct {
	Bloom  *Bloom
	Lookup func(key []byte) (Entry, bool) // sparse index + one block read
}

// Get checks memtable first, then SSTables newest-first. Returns value, found, diskReads.
func Get(mem func([]byte) (Entry, bool), tables []*SSTable, key []byte) ([]byte, bool, int) {
	if e, ok := mem(key); ok {
		return e.Value, !e.Tombstone, 0
	}
	reads := 0
	for _, t := range tables { // newest first
		if !t.Bloom.MightContain(key) {
			continue // memory check only
		}
		reads++
		if e, ok := t.Lookup(key); ok {
			return e.Value, !e.Tombstone, reads // newest value (or tombstone) wins
		}
	}
	return nil, false, reads
}
```
<!-- slide -->
```typescript
import { createHash } from "node:crypto";

export class Bloom {
  private bits: Uint8Array;
  private m: number;
  private k: number;

  constructor(n: number, fpr: number) {
    this.m = Math.ceil((-n * Math.log(fpr)) / Math.LN2 ** 2);
    this.k = Math.max(1, Math.round((this.m / n) * Math.LN2));
    this.bits = new Uint8Array(Math.ceil(this.m / 8));
  }

  private hashes(key: string): [number, number] {
    const d = createHash("sha256").update(key).digest();
    return [d.readUInt32BE(0), (d.readUInt32BE(4) | 1) >>> 0];
  }

  add(key: string): void {
    const [h1, h2] = this.hashes(key);
    for (let i = 0; i < this.k; i++) {
      const pos = (h1 + i * h2) % this.m;
      this.bits[pos >> 3] |= 1 << (pos & 7);
    }
  }

  /** false = definitely absent, true = maybe present. */
  mightContain(key: string): boolean {
    const [h1, h2] = this.hashes(key);
    for (let i = 0; i < this.k; i++) {
      const pos = (h1 + i * h2) % this.m;
      if ((this.bits[pos >> 3] & (1 << (pos & 7))) === 0) return false;
    }
    return true;
  }
}

export interface Entry {
  value: Buffer | null;
  tombstone: boolean;
}

export interface SSTable {
  bloom: Bloom;
  lookup(key: string): Entry | undefined; // sparse index + one block read
}

/** Memtable first, then SSTables newest-first. Returns [value, diskReads]. */
export function get(
  mem: (key: string) => Entry | undefined,
  tables: SSTable[], // newest first
  key: string,
): { value: Buffer | null; diskReads: number } {
  const m = mem(key);
  if (m) return { value: m.tombstone ? null : m.value, diskReads: 0 };
  let diskReads = 0;
  for (const t of tables) {
    if (!t.bloom.mightContain(key)) continue; // memory check only
    diskReads++;
    const e = t.lookup(key);
    if (e) return { value: e.tombstone ? null : e.value, diskReads }; // newest wins
  }
  return { value: null, diskReads };
}
```
<!-- slide -->
```python
import hashlib
import math
from dataclasses import dataclass
from typing import Callable, Optional


class Bloom:
    def __init__(self, n: int, fpr: float) -> None:
        self.m = math.ceil(-n * math.log(fpr) / (math.log(2) ** 2))
        self.k = max(1, round(self.m / n * math.log(2)))
        self.bits = bytearray((self.m + 7) // 8)

    def _hashes(self, key: bytes) -> tuple[int, int]:
        d = hashlib.sha256(key).digest()
        return int.from_bytes(d[:8], "big"), int.from_bytes(d[8:16], "big") | 1

    def add(self, key: bytes) -> None:
        h1, h2 = self._hashes(key)
        for i in range(self.k):
            pos = (h1 + i * h2) % self.m
            self.bits[pos >> 3] |= 1 << (pos & 7)

    def might_contain(self, key: bytes) -> bool:
        """False = definitely absent, True = maybe present."""
        h1, h2 = self._hashes(key)
        for i in range(self.k):
            pos = (h1 + i * h2) % self.m
            if not self.bits[pos >> 3] & (1 << (pos & 7)):
                return False
        return True


@dataclass
class Entry:
    value: Optional[bytes]
    tombstone: bool = False


@dataclass
class SSTable:
    bloom: Bloom
    lookup: Callable[[bytes], Optional[Entry]]  # sparse index + one block read


def get(mem: Callable[[bytes], Optional[Entry]], tables: list[SSTable], key: bytes):
    """Memtable first, then SSTables newest-first. Returns (value, disk_reads)."""
    e = mem(key)
    if e is not None:
        return (None if e.tombstone else e.value), 0
    disk_reads = 0
    for t in tables:  # newest first
        if not t.bloom.might_contain(key):
            continue  # memory check only
        disk_reads += 1
        e = t.lookup(key)
        if e is not None:
            return (None if e.tombstone else e.value), disk_reads  # newest wins
    return None, disk_reads
```
<!-- slide -->
```csharp
using System.Buffers.Binary;
using System.Security.Cryptography;

public sealed class Bloom
{
    private readonly ulong[] _bits;
    private readonly ulong _m;
    private readonly int _k;

    public Bloom(int n, double fpr)
    {
        _m = (ulong)Math.Ceiling(-n * Math.Log(fpr) / (Math.Log(2) * Math.Log(2)));
        _k = Math.Max(1, (int)Math.Round((double)_m / n * Math.Log(2)));
        _bits = new ulong[(_m + 63) / 64];
    }

    private static (ulong, ulong) Hashes(byte[] key)
    {
        var d = SHA256.HashData(key);
        return (BinaryPrimitives.ReadUInt64BigEndian(d.AsSpan(0, 8)),
                BinaryPrimitives.ReadUInt64BigEndian(d.AsSpan(8, 8)) | 1UL);
    }

    public void Add(byte[] key)
    {
        var (h1, h2) = Hashes(key);
        for (int i = 0; i < _k; i++)
        {
            ulong pos = unchecked(h1 + (ulong)i * h2) % _m;
            _bits[pos / 64] |= 1UL << (int)(pos % 64);
        }
    }

    /// <summary>False = definitely absent, true = maybe present.</summary>
    public bool MightContain(byte[] key)
    {
        var (h1, h2) = Hashes(key);
        for (int i = 0; i < _k; i++)
        {
            ulong pos = unchecked(h1 + (ulong)i * h2) % _m;
            if ((_bits[pos / 64] & (1UL << (int)(pos % 64))) == 0) return false;
        }
        return true;
    }
}

public record Entry(byte[]? Value, bool Tombstone);

public sealed class SSTable
{
    public required Bloom Bloom { get; init; }
    public required Func<byte[], Entry?> Lookup { get; init; } // sparse index + one block read
}

public static class LsmReader
{
    /// <summary>Memtable first, then SSTables newest-first.</summary>
    public static (byte[]? Value, int DiskReads) Get(
        Func<byte[], Entry?> mem, IReadOnlyList<SSTable> tablesNewestFirst, byte[] key)
    {
        var m = mem(key);
        if (m is not null) return (m.Tombstone ? null : m.Value, 0);
        int reads = 0;
        foreach (var t in tablesNewestFirst)
        {
            if (!t.Bloom.MightContain(key)) continue; // memory check only
            reads++;
            var e = t.Lookup(key);
            if (e is not null) return (e.Tombstone ? null : e.Value, reads); // newest wins
        }
        return (null, reads);
    }
}
```
````

---

## Hands-On CLI

```bash
# 1. Cassandra table for IoT telemetry: partition (sensor_id, day), time-window compaction, 90-day TTL
cqlsh -e "
CREATE TABLE IF NOT EXISTS telemetry.readings (
  sensor_id uuid, day date, ts timestamp, value double,
  PRIMARY KEY ((sensor_id, day), ts)
) WITH CLUSTERING ORDER BY (ts DESC)
  AND compaction = {'class':'TimeWindowCompactionStrategy',
                    'compaction_window_unit':'DAYS','compaction_window_size':1}
  AND default_time_to_live = 7776000;"   # 90 days in seconds

# 2. Watch the write path: memtable -> SSTables
nodetool flush telemetry readings                 # force memtable flush to a new SSTable
nodetool tablestats telemetry.readings            # SSTable count, bloom filter false ratio/space, tombstones/slice

# 3. Read amplification: SSTables touched per read, latency percentiles
nodetool tablehistograms telemetry readings

# 4. Compaction backlog and manual run (rarely needed; avoid during peak)
nodetool compactionstats
nodetool compact telemetry readings

# 5. RocksDB: inspect SSTables and LSM levels
sst_dump --file=/data/000123.sst --command=scan --read_num=5
ldb --db=/data/rocks stats                         # level sizes, write stalls, compaction stats

# 6. Trace one read to see how many SSTables were consulted
cqlsh -e "TRACING ON; SELECT * FROM telemetry.readings WHERE sensor_id=... AND day='2026-11-04' LIMIT 10;"
```

---

## Common Mistakes

> [!pitfall]
> **The Tombstone & Disk-Headroom Trap:** Mass `DELETE`s in an LSM store write millions of tombstones that range scans must still read and skip until compaction purges them—causing read timeouts. Worse, Size-Tiered compaction can temporarily need up to 50% free disk space to merge the largest SSTables; running near 80%+ disk full stalls compaction and crashes writes.

1. **Picking an LSM store for a read-heavy, update-heavy workload** and fighting read amplification.
2. **Heavy deletes without thinking about tombstones:** reads scan thousands of them until compaction runs.
3. **Time-window compaction on data later updated or deleted out of order:** old windows can never be dropped.
4. **Ignoring compaction when sizing disks:** size-tiered compaction can temporarily need about twice the data size.
5. **Expecting bloom filters to speed up range scans** (they answer exact-key membership only).
6. **Skipping repair within `gc_grace_seconds`,** letting deleted data resurrect.
7. **Not alerting on pending compactions or L0 file counts,** so write stalls arrive as a surprise.

---

## Key Terms Glossary

| Term | Definition |
| :--- | :--- |
| LSM tree | Log-structured merge tree: buffer, flush, merge |
| Commit log / WAL | Append-only log for durability |
| Memtable | Sorted in-memory write buffer |
| SSTable | Immutable sorted file on disk |
| Tombstone | Marker that records a delete |
| Bloom filter | "Definitely not" or "maybe" per file |
| Compaction | Background merge of SSTables |
| Write / read / space amplification | Extra bytes written, files read, space used |
| `gc_grace_seconds` | Minimum time a tombstone is kept so replicas can learn of the delete |
| TWCS | Time-window compaction strategy for TTL'd time series |

---

## Interview Practice Questions

### Basic (Q1–Q4)

<details>
<summary><strong>Q1: Compare B-tree and LSM tree storage engines. [BASIC]</strong></summary>

A B-tree keeps one sorted structure on disk and updates pages in place: fast, predictable reads, costlier random writes. An LSM tree buffers writes in a memtable backed by a WAL, flushes immutable SSTables and merges them by compaction, with bloom filters for reads. Very high write throughput, at the cost of read and space amplification and background compaction.

</details>

<details>
<summary><strong>Q2: Why are LSM writes so fast? [BASIC]</strong></summary>

Each write is one sequential append to the commit log plus an insert into the in-memory memtable. There is no random disk I/O on the write path; flushes and compaction write large sorted files sequentially.

</details>

<details>
<summary><strong>Q3: What does a bloom filter answer, and why does it help? [BASIC]</strong></summary>

Whether a key is "definitely not" in an SSTable or "maybe" in it. It never gives a false no. At a 1% false-positive rate (about 10 bits per key), a lookup across 10 files usually reads just one from disk.

</details>

<details>
<summary><strong>Q4: What are an SSTable and a tombstone? [BASIC]</strong></summary>

An SSTable is an immutable, sorted file of key/value entries with a small index. A tombstone is a delete marker written as a normal entry (with a timestamp) that shadows older values until compaction can safely discard both.

</details>

### Scenario (Q5–Q8)

<details>
<summary><strong>Q5: Design storage for 100,000 sensor writes per second with 90-day retention. [SCENARIO]</strong></summary>

Cassandra or ScyllaDB, partition by `(sensor_id, day)`, cluster by timestamp, time-window compaction with a 90-day TTL so expired SSTables are dropped whole. That is about 8.6 billion rows a day; spread over 10 nodes with RF 3, each node takes about 30,000 sequential writes/s.

</details>

<details>
<summary><strong>Q6: Reads got slow on a Cassandra table after a large bulk delete. Why? [SCENARIO]</strong></summary>

Deletes are tombstones, not removals. Reads must skip every tombstone in the range until compaction purges them, which only happens after `gc_grace_seconds` (10 days by default). Avoid mass deletes; use TTLs or drop whole partitions or tables.

</details>

<details>
<summary><strong>Q7: p99 read latency on RocksDB spikes every few minutes. What is a likely cause? [SCENARIO]</strong></summary>

Compaction competing for disk I/O and CPU, or a write stall when L0 has too many files. Throttle compaction, add I/O capacity, or tune the strategy (leveled for read-heavy workloads).

</details>

<details>
<summary><strong>Q8: You run size-tiered compaction at 70% disk usage and a big compaction fails. What happened and what do you do? [SCENARIO]</strong></summary>

Size-tiered merges can need up to ~2× the input size as temporary space, so the node ran out of room. Free space (add disks or nodes, drop expired data), cap compaction concurrency, and keep ≥50% headroom, or move to leveled/time-window compaction where the workload allows.

</details>

### Tricky (Q9–Q12)

<details>
<summary><strong>Q9: Why can't a tombstone be dropped the moment it is compacted? [TRICKY]</strong></summary>

An older SSTable, or a replica that missed the delete, may still hold the old value. If the tombstone vanished first, that old value would reappear. It must outlive every older copy of the key.

</details>

<details>
<summary><strong>Q10: Do bloom filters help range scans? [TRICKY]</strong></summary>

No. They answer membership of one exact key. A range scan must merge every SSTable whose key range overlaps; leveled compaction limits that to about one file per level.

</details>

<details>
<summary><strong>Q11: If writes are append-only, how does an update "win" at read time? [TRICKY]</strong></summary>

Every entry carries a sequence number or timestamp. Reads check the memtable and SSTables newest first (or merge them) and the highest-versioned entry wins; older versions are discarded during compaction.

</details>

<details>
<summary><strong>Q12: When is a B-tree still the better choice than an LSM tree? [TRICKY]</strong></summary>

Read-heavy, update-in-place OLTP with range scans and strong transactional needs, where predictable read latency matters more than ingest rate, and where you don't want compaction-driven latency spikes or tombstone semantics. Postgres and MySQL B-trees fit these workloads.

</details>

---

## Interview questions

> [!interview]
> **Why are writes faster in an LSM tree than in a B-tree under heavy random-key insert load?**  
> A B-tree must locate and modify random 8 KB/16 KB leaf pages in place, causing random disk reads/writes and page splits once the index exceeds RAM. An LSM tree appends sequentially to the WAL/commit log and inserts into an in-memory sorted Memtable, flushing whole ~64 MB SSTables sequentially when full.

> [!interview]
> **How do Bloom filters help LSM reads, and what is their limitation?**  
> Each SSTable has a compact in-memory Bloom filter (~10 bits/key for ~1% false positives) that answers "definitely not in this SSTable" or "maybe here" with zero false negatives. This lets point `GET` lookups skip almost all non-matching files. However, Bloom filters only check exact keys—they cannot skip SSTables for range scans (`WHERE ts >= ...`).

> [!interview]
> **Why can a bulk `DELETE` in Cassandra or RocksDB make subsequent reads time out?**  
> Because SSTables are immutable, a `DELETE` writes a **tombstone** marker rather than erasing data on disk. Range scans and queries must read and filter out potentially millions of tombstones across SSTables until compaction merges the files and drops the tombstones (after `gc_grace_seconds` in Cassandra).

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question LSM Trees & SSTables Quiz](/practice/quizzes/db-lsm-trees-sstables/).

<details>
<summary><strong>1. What two structures receive every write immediately in an LSM-tree engine?</strong></summary>

1. The on-disk append-only **commit log / WAL** (for crash durability).
2. The in-memory sorted **Memtable** (for fast recent reads and batched flushing).
</details>

<details>
<summary><strong>2. Why does a Bloom filter never cause missed data on a point lookup?</strong></summary>

Bloom filters have **zero false negatives**: if the filter says "definitely not," the key is guaranteed absent from that SSTable. A ~1% false positive rate only causes an occasional unnecessary SSTable check.
</details>

<details>
<summary><strong>3. Can a Bloom filter tell you whether an SSTable contains keys in a range like <code>sensor_81</code> from <code>10:00</code> to <code>11:00</code>?</strong></summary>

No. Bloom filters test membership of exact hashed keys, not key ranges (for ranges, engines use min/max key metadata and sparse block indexes).
</details>

<details>
<summary><strong>4. When can compaction safely discard a tombstone marker?</strong></summary>

Only when the compaction includes the **oldest** level/files that could possibly hold an older value for that key (and in Cassandra, after `gc_grace_seconds` has elapsed).
</details>

<details>
<summary><strong>5. Which compaction strategy is best for time-series data with a fixed 90-day TTL?</strong></summary>

**Time-Window Compaction Strategy (TWCS)**, which groups SSTables by time window so expired 90-day files can be dropped whole without rewriting newer data.
</details>

<details>
<summary><strong>6. Why should you leave ~30–50% free disk headroom on an LSM cluster using Size-Tiered Compaction?</strong></summary>

Size-Tiered Compaction must hold both the old SSTables and the newly merged SSTable on disk simultaneously before deleting the old ones, requiring up to ~2× space during a major merge.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] LSM Trees & SSTables — Master Cheat Sheet
> ### 1. Write & Read Paths
> - **Write:** Sequential **WAL / commit log** (durable) + sorted **Memtable** (RAM) → flush at ~64 MB into immutable **SSTable**.
> - **Update / Delete:** Append newer entry or **tombstone**; space is freed only during **compaction**.
> - **Read:** Memtable → SSTables newest-first; **Bloom filter** (~10 bits/key ≈ 1% FP) skips non-matching files on point lookups (not range scans).
>
> ### 2. Compaction Strategies
> - **Size-Tiered (STCS):** Cheap writes, ~2× temporary space headroom needed.
> - **Leveled (LCS):** Tight space & predictable reads, higher write amplification (`~T × levels`).
> - **Time-Window (TWCS):** Ideal for append-only TTL data (drops expired SSTables whole).
>
> ### 3. LSM vs. B-Tree
> - **LSM:** Fast sequential writes; pays with read/space amplification and compaction I/O spikes.
> - **B-Tree:** In-place pages; predictable reads; pays with random write I/O and page splits.
>
> ### 4. Operations Checklist
> - [ ] Keep 30–50% disk headroom for compaction merges (especially STCS)
> - [ ] Avoid mass `DELETE`s on LSM stores; use TTL + TWCS for expiring time-series data
> - [ ] Never use TWCS on workloads that overwrite or delete old partitions
> - [ ] Monitor pending compactions, tombstone-scanned-per-read, and p99 read latency

---

## Free PDF notes

[SD-E-006.pdf](/notes/system-design/SD-E-006.pdf)

---

## Sources

- O'Neil, P. et al. — *The Log-Structured Merge-Tree (LSM-Tree)* (Acta Informatica, 1996).  
- Chang, F. et al. — *Bigtable: A Distributed Storage System for Structured Data* (OSDI 2006).  
- Kleppmann, M. — *Designing Data-Intensive Applications*, Ch. 3 (SSTables and LSM-trees).  
- Bloom, B. H. — *Space/Time Trade-offs in Hash Coding with Allowable Errors* (CACM, 1970).  
- Apache Cassandra docs — Storage engine, compaction strategies, tombstones and `gc_grace_seconds`.  
- RocksDB wiki — [Compaction](https://github.com/facebook/rocksdb/wiki/Compaction) and [Bloom Filter](https://github.com/facebook/rocksdb/wiki/RocksDB-Bloom-Filter).

---

## Next

Next: [Lesson 07: SQL Query Optimization](../07-sql-query-optimization/README.md).
