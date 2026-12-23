# Module 12: Designing a Geospatial Ride-Matching Service (Uber/Lyft)

<!-- hero: hld -->
**Track 14: System Design Interview Practice · Lesson 13 of 13** · Prerequisites: Module 00 (Capacity Estimation), Module 01 (System Design Interview Framework), Module 04 (Distributed Cache and Key-Value Store), Module 06 (Chat and Notification System, for real-time WebSocket connection handling)

> [!sixty]
> 1. **Never query live driver GPS pings with SQL `ST_DWithin`.** At $1.25\text{M}$ location writes/sec, B-tree/disk databases collapse; keep live driver state in an in-memory spatial index.
> 2. **Index locations with hexagonal H3 cells instead of square Geohashes.** H3's 6 neighbors are equidistant from the center cell, making concentric $k$-ring radius expansion uniform.
> 3. **Prevent double-booking with atomic Redis driver leases (`SET ... NX EX 15`).** Only one dispatch worker can hold a driver's 15-second offer lock at a time, and release must use Lua `GET == rider_id` check-and-delete.
> 4. **Shard by coarse metro/H3 Res-5 parent cells, not fine Res-8 cells.** Fine-grained sharding turns stadium concert exits into single-shard CPU meltdowns; coarse sharding + read replicas + 500 ms micro-batching absorbs spikes.
> 5. **Apply hysteresis filtering on cell boundaries and Gaussian smoothing on surge.** Require 3 consecutive pings before moving a driver across cell borders, and smooth surge multipliers across adjacent hexagons.

> [!TIP]
> **The Golden Rule of Real-Time Geospatial Systems**  
> Never run SQL bounding-box distance queries (`ST_DWithin` or Pythagorean math) against raw latitude/longitude columns in your primary transactional database during high-frequency real-time matching. Instead, map continuous spherical coordinates into **discrete spatial indexing tokens** (such as Uber's hexagonal **H3** or Google's **S2**) and maintain driver locations in **in-memory spatial indexes** partitioned by geographic cell. When searching for drivers, expand concentric $k$-rings in $O(1)$ constant time.

## Roadmap

Global ride-matching combines $1.25\text{M}$ ephemeral GPS writes per second with sub-second spatial radius lookups and strict atomic exclusivity so two riders never get offered the same driver.

After this lecture you will be able to:
- Size global driver-ping ingestion QPS, ingress bandwidth, and in-memory spatial index footprint ($640\text{ MB}$ for $5\text{M}$ drivers).
- Compare hexagonal H3 vs. square Geohash/S2 grids and explain why $k$-ring neighbor expansion avoids boundary distortion.
- Implement atomic 15-second driver dispatch leases in Redis with Lua check-and-delete (`GET == rider_id`) to prevent stale-worker lock theft.
- Mitigate stadium-exit hot-cell spikes, GPS boundary jitter, and abrupt block-to-block surge pricing cliffs.

> [!key]
> Real-time ride-matching separates **high-velocity in-memory H3 location ingestion** from **atomic Redis driver-lease dispatch**, sharded by coarse metro cells with micro-batched surge matching.

---

## 1. Requirements and Scope

| Question to ask | A reasonable answer for this module | What it changes in the design |
| :--- | :--- | :--- |
| What is the core workflow? | Drivers broadcast live GPS pings; riders request pickups; system finds and dispatches the closest available driver. | Separates high-throughput location ingestion from lower-frequency match transactions. |
| How frequently do drivers update their location? | Every 4 seconds while active or on-trip. | High write volume requiring lightweight UDP or WebSocket streaming into an ephemeral memory store. |
| How quickly must ride matching complete? | Match candidates within 1 second of rider request; driver has 15 seconds to accept. | In-memory spatial index required; disk I/O cannot be on the critical dispatch path. |
| What is the search radius? | Typically 3 km to 5 km around the rider. | Determines the $k$-ring neighbor radius in the discrete spatial hierarchy. |
| How are concurrent match conflicts resolved? | If multiple riders request at the same spot, a driver can only be offered to one rider at a time. | Distributed lock or atomic state transition with leasing tokens to prevent double-booking. |
| Does the system compute dynamic pricing (surge)? | Yes: when demand in an area exceeds supply, a surge multiplier is applied. | Aggregates active riders vs. available drivers per spatial cell over rolling 5-minute windows. |

**Out of scope, said out loud:** Turn-by-turn navigation mapping (handled by specialized routing engines like OSRM), payment card processing pipelines, and driver onboarding background checks.

---

## 2. Capacity Estimation and Back-of-Envelope Math

Let us anchor our estimates to global ride-sharing scale (similar to Uber / Lyft):

### Scale Assumptions
* **Active Drivers (peak):** 5 million globally.
* **Active Riders (peak):** 25 million globally.
* **Driver Location Ping Interval:** 1 ping every 4 seconds.

### Ingestion QPS (Writes)
$$\text{Driver Ping QPS} = \frac{5{,}000{,}000 \text{ drivers}}{4 \text{ seconds}} = 1{,}250{,}000 \text{ writes/sec}$$

A write rate of 1.25M QPS cannot hit a relational disk database directly. It must be ingested into an in-memory spatial ring buffer (e.g. Redis Cluster or custom Go daemon using H3).

### Network Bandwidth
Each location ping payload is approximately 64 bytes:
```json
{"driver_id": "drv_8921", "lat": 37.7749, "lon": -122.4194, "bearing": 184, "status": "AVAILABLE"}
```
$$\text{Ingress Bandwidth} = 1{,}250{,}000 \times 64 \text{ bytes} = 80 \text{ MB/sec} \approx 640 \text{ Mbps}$$

### Memory Footprint for Live Driver Index
For 5 million drivers, storing each driver's current coordinates, cell ID, status, and timestamp:
$$\text{Memory} = 5{,}000{,}000 \times 128 \text{ bytes} \approx 640 \text{ MB}$$
The entire live driver state comfortably fits in RAM on a single modest server, but must be partitioned across nodes for high availability, fault tolerance, and localized dispatch compute.

---

## 3. High-Level Architecture

#### Driver Location Ingestion

```mermaid
flowchart TD
    DRV["Active Drivers (5M, /4s)"] -->|"WSS / gRPC"| GW["Edge Gateways"]
    GW --> ING["Location Ingestion"]
    ING -->|"H3 Update"| IDX["H3 Spatial Index (RAM)"]
    ING -->|"Async"| KFK["Kafka: driver-locations"]
    KFK --> ARCH["Location Archive (S3/Cassandra)"]

    classDef fast fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    classDef dist fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    classDef warn fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;
    class IDX fast;
    class ING,GW dist;
    class KFK,ARCH warn;
```

#### Rider Dispatch & Matching

```mermaid
flowchart TD
    RDR["Rider App"] -->|"POST /v1/rides"| DISP["Dispatch Engine"]
    DISP -->|"1. k-ring lookup"| IDX["H3 Spatial Index"]
    DISP -->|"2. SET NX EX 15"| REDIS["Redis Lease Coordinator"]
    DISP -->|"3. Push Offer (15s)"| DRV["Target Driver"]

    classDef fast fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    classDef dist fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    class IDX,REDIS fast;
    class DISP dist;
```

> [!model]
> Think of H3 Spatial Ride-Matching like **a honeycomb dispatch board on a city wall**: every driver drops their magnetic pin into one hexagon every 4 seconds (RAM), and when a rider calls, the dispatcher checks the rider's hexagon and its 6 equidistant neighbors ($k$-ring), slaps a 15-second "Reserved" sticker (`NX EX 15`) on the closest driver, and only writes to the permanent ledger once the ride is accepted.

> [!pitfall]
> **Using bare `DEL` to release a Redis driver lock or sharding by fine H3 Resolution-8 cells.** A stalled worker waking up after the 15s TTL expires will `DEL` another rider's active lock with bare `DEL`, while fine-grained Res-8 sharding routes all 14,000 stadium concert requests to a single RAM shard.

### Components

1. **Edge Connection Gateway:** Maintains long-lived bi-directional WebSocket or gRPC streams with millions of mobile driver apps. Terminates TLS and demultiplexes pings.
2. **Location Ingestion Service:** Extracts coordinates, calculates the H3 index, and updates the in-memory spatial index. Forwards raw events to Kafka for analytics and fraud detection.
3. **Live Spatial Index:** An in-memory grid partitioned by geographic region using consistent hashing. Maps spatial cell IDs to lists of available driver IDs.
4. **Dispatch & Matching Engine:** When a rider requests a pickup, queries the spatial index for nearby available drivers, ranks candidates using ETAs, and issues an atomic 15-second reservation offer.
5. **Trip State Machine:** Durable relational store (PostgreSQL) tracking trip lifecycles (`REQUESTED`, `OFFERED`, `ACCEPTED`, `ARRIVED`, `IN_TRANSIT`, `COMPLETED`, `CANCELLED`).

---

## 4. Deep-Dive: Geospatial Indexing Comparison

Why does modern dispatch infrastructure prefer hexagonal hierarchies over traditional approaches?

| Indexing Scheme | Representation | Neighbor Distance Equidistance | Cell Overlap & Boundaries |
| :--- | :--- | :--- | :--- |
| **B-Tree on (lat, lon)** | Range scan on two axes | Poor (requires expensive bounding box intersection) | High database CPU scan costs |
| **Geohash** | Base32 string (Z-order space filling curve) | Non-uniform: diagonal neighbors are $1.414\times$ farther than orthogonal neighbors | Suffers from edge-case discontinuities at meridian boundaries |
| **Google S2** | Quadtree projected onto cube faces | Non-uniform: square cells have varying center-to-corner distances | Very fast, hierarchical, good for spherical projections |
| **Uber H3** | Hexagonal grid with 16 hierarchical resolutions | **Uniform: all 6 neighbors have identical centroid distances** | Minimal distortion, optimal for radius expansions ($k$-ring) |

### The Power of Hexagonal $k$-Rings in H3

In a square grid (Geohash / S2), moving diagonally covers $\sqrt{2} \approx 1.414$ times the distance of an orthogonal step. In a hexagonal grid (H3), every adjacent neighbor has the **exact same distance**:

```
        / \     / \
      /  1  \ /  2  \
     |       |       |
    / \     / \     / \
  /  6  \ /   0 \ /  3  \      Center: Cell 0
 |       | Rider |       |     k=1 ring: Cells 1, 2, 3, 4, 5, 6
  \     / \     / \     /      All neighbors have identical centroid distance!
   \   /   \   /   \   /
     |       |       |
      \  5  / \  4  /
        \ /     \ /
```

To search for drivers within 3 km:
1. Map rider's coordinates $(\text{lat}, \text{lon})$ to H3 cell $C$ at Resolution 8 (average edge length ~461 meters).
2. Generate $k$-ring neighbors for $k = 1, 2, 3$:
   $$\text{Cells count} = 1 + 3k(k + 1)$$
   For $k=3$, this touches exactly 37 hexagons.
3. Lookup available drivers registered in those 37 cells in RAM ($O(1)$ hash map lookup per cell).

---

## 5. Match Conflict Resolution and Dispatch State Machine

When a rider requests a car, the system must not assign the same driver to two riders simultaneously.

```
                  ┌──────────────┐
                  │  REQUESTED   │
                  └──────┬───────┘
                         │ Candidate found
                         ▼
                  ┌──────────────┐
       ┌──────────┤   OFFERED    ├──────────┐
       │ Timeout  └──────┬───────┘  Reject  │
       │ (15s)           │ Accept           │
       ▼                 ▼                  ▼
┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│  RE-DISPATCH │  │   ACCEPTED   │  │  NEXT DRIVER │
└──────────────┘  └──────┬───────┘  └──────────────┘
                         │ Driver arrived
                         ▼
                  ┌──────────────┐
                  │  IN_TRANSIT  │
                  └──────┬───────┘
                         │ Drop-off
                         ▼
                  ┌──────────────┐
                  │  COMPLETED   │
                  └──────────────┘
```

### Preventing Race Conditions with Distributed Leases

```mermaid
sequenceDiagram
    autonumber
    participant Riders as Rider A & Rider B
    participant Disp as Dispatch Engine
    participant Redis as Redis Lease / Driver D1

    Riders->>Disp: Rider A requests pickup (H3 cell)
    Riders->>Disp: Rider B requests same cell (+2ms)
    Disp->>Redis: SET lock:driver:D1 rider_A NX EX 15
    Redis-->>Disp: OK (Lease granted to Rider A)
    Disp->>Redis: SET lock:driver:D1 rider_B NX EX 15
    Redis-->>Disp: nil (Locked -> fallback to D2)
    Disp->>Redis: Push 15s offer to Driver D1
```

When candidate driver `D1` is selected:
1. Dispatch issues an atomic `SET lock:driver:D1 rider_123 NX EX 15` in Redis.
2. If acquired, driver `D1` receives the match push notification with a 15-second countdown timer.
3. If driver accepts, the status transitions to `ACCEPTED` in PostgreSQL and the lease is converted to an active trip.
4. If driver rejects or timer expires, the lock is released (via Lua check-and-delete verifying `rider_123` owns the lock) and the dispatch engine immediately falls back to candidate `D2`.

### Production Implementation (Python: Atomic Driver Lease & Safe Release)

```python
import redis

UNLOCK_LUA = """
if redis.call("GET", KEYS[1]) == ARGV[1] then
    return redis.call("DEL", KEYS[1])
end
return 0
"""

def try_lease_driver(r: redis.Redis, driver_id: str, rider_id: str, ttl_sec: int = 15) -> bool:
    return bool(r.set(f"lock:driver:{driver_id}", rider_id, nx=True, ex=ttl_sec))

def release_driver_lease(r: redis.Redis, driver_id: str, rider_id: str) -> None:
    r.eval(UNLOCK_LUA, 1, f"lock:driver:{driver_id}", rider_id)
```

---

## 6. Dynamic Surge Pricing

Surge pricing balances real-time local supply and demand:

$$\text{Surge Multiplier} = f\left(\frac{\text{Demand (ride requests in cell over 5 min)}}{\text{Supply (available drivers in cell)}}\right)$$

* **Spatial Smoothing:** Surge cannot jump abruptly between neighboring blocks (e.g. \$15 on one corner and \$45 across the street). The system applies a Gaussian spatial blur over adjacent H3 hexagon neighbors to smooth surge gradients across city zones.

---

## 7. Production War Story: The Stadium Concert Spatial-Shard Collapse

### The Incident
When an 80,000-person stadium concert ended at 11:15 PM, 14,000 riders opened the app simultaneously inside **3 adjacent H3 cells**.
1. The dispatch engine ran unthrottled $k$-ring broadcasts to every nearby driver for all 14,000 riders at once.
2. Because the spatial index was sharded by **H3 Resolution-8 cell** instead of a broader metro/Resolution-5 parent cell, **100% of those 14,000 queries hit a single RAM shard**, spiking its CPU to 100% and triggering cascading `504` timeouts across the entire city!

### The Verified Fix
1. **Shard by Coarse Parent Cell (H3 Res-5) + Read Replicas:** Spread hot-spot read traffic across read replicas within the metro shard.
2. **Batch & Queue Match Offers:** Buffer surge-zone requests in 500ms micro-batches and solve bipartite Rider–Driver matching globally rather than firing 14,000 greedy broadcasts.

---

## 8. Bottlenecks and Tradeoffs

1. **Cell Boundary Jitter:** A driver parked right on the border between two H3 cells might alternate between them due to GPS noise. Solution: apply hysteresis filtering (require 3 consecutive pings in the new cell before migrating spatial buckets).
2. **Thundering Herd on Hot Events:** When a concert or sports game ends, 10,000 riders request pickups in the same H3 cell within 60 seconds. Solution: rate limit dispatch broadcasts, queue requests in an order buffer, and expand search radius outward in batches.
3. **Partitioning with Consistent Hashing:** Shard the in-memory spatial index by City ID or H3 Level-4 parent cell using consistent hashing (e.g. Ringpop). If a shard fails, adjacent replicas reconstitute the active driver list from the Kafka heartbeat topic in seconds.

---

## 9. Interview Practice Exercises

1. **Why does H3 beat Geohash for $k$-ring radius searches?**
   <details><summary>Show Answer</summary>In square Geohash/S2 grids, diagonal neighbors are $\sqrt{2} \approx 1.414\times$ farther than orthogonal neighbors. In H3 hexagons, all 6 neighbors have identical centroid distances, making concentric radius expansion uniform.</details>
2. **Why must `release_driver_lease()` use a Lua `GET == rider_id` check instead of bare `DEL`?**
   <details><summary>Show Answer</summary>If Dispatch Worker A stalls for 16 seconds, Driver D1's 15-second lease expires and Rider B acquires it. A bare `DEL` from Worker A would accidentally delete Rider B's active lease!</details>
3. **Why shouldn't 1.25M driver pings/sec hit PostgreSQL directly?**
   <details><summary>Show Answer</summary>1.25M writes/sec would saturate B-Tree index locks, WAL disk IOPS, and MVCC vacuuming immediately. Keep live ephemeral coordinates in RAM/Redis/H3 and stream asynchronously to Kafka for cold trip archives.</details>

---

> [!cheatsheet] Geospatial & Ride-Matching — Master Cheat Sheet
> ### 1. Spatial Indexing & Ingestion
> - **Scale:** $5\text{M}$ drivers $\div 4\text{ s} = 1.25\text{M pings/sec}$ ($640\text{ Mbps}$ ingress; $\sim 640\text{ MB}$ live RAM)
> - **Grid Choice:** **H3 Hexagons** (6 equidistant neighbors, clean $k$-ring expansion) over square Geohashes ($\sqrt{2}$ diagonal skew)
> - **Storage Split:** Ephemeral RAM/Redis spatial index for live matching + async Kafka $\to$ S3/Cassandra for trip history
>
> ### 2. Atomic Dispatch & Surge
> - **Driver Lease:** `SET lock:driver:{id} {rider_id} NX EX 15` (15s offer window)
> - **Safe Release:** Lua script checking `GET == rider_id` before `DEL` (prevents stale worker lock theft)
> - **Surge Pricing:** Demand/Supply ratio over 5-min window + Gaussian spatial smoothing across neighbors
>
> ### 3. Production Readiness Checklist
> - [ ] Shard spatial index by coarse metro / H3 Res-5 parent cell (not fine Res-8)
> - [ ] Apply 3-ping hysteresis before migrating a driver across cell boundaries
> - [ ] Micro-batch surge-zone dispatch (e.g., 500 ms) during stadium/concert spikes
> - [ ] Reconstitute failed spatial shards from the Kafka driver-location heartbeat stream

---

## Interview questions

> [!interview]
> **Why does Uber's hexagonal H3 grid outperform square Geohashes for concentric radius searches?**  
> In square grids (Geohash/S2), diagonal neighbors are $\sqrt{2} \approx 1.414\times$ farther from the center than orthogonal neighbors, creating uneven search circles and edge distortions. In a hexagonal H3 grid, all 6 adjacent cells share identical centroid-to-centroid distances, making $k$-ring expansion radially uniform.

> [!interview]
> **How do you guarantee two nearby riders never get offered the exact same driver concurrently, and why is bare Redis `DEL` dangerous on release?**  
> Acquire an atomic lease with `SET lock:driver:{id} {rider_id} NX EX 15` before pushing the 15-second offer to the driver. On rejection or timeout, release the lock with a Lua script that checks `GET == rider_id` before `DEL`—if Worker A stalled past 15s and Worker B already acquired the lock for a new rider, a bare `DEL` from Worker A would delete Worker B's active lease.

> [!interview]
> **What caused the Stadium Concert Spatial-Shard Collapse, and how do you architect against hot-cell spikes?**  
> Sharding the spatial index by fine-grained H3 Res-8 cells routed all 14,000 post-concert requests into a single RAM shard, pegging its CPU at $100\%$. Fix it by sharding at a coarser metro/Res-5 parent level with read replicas, and micro-batching surge-zone match requests (e.g., every 500 ms) to solve bipartite matching instead of firing 14,000 greedy broadcasts.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Geospatial & Ride-Matching Quiz](/practice/quiz/backend-sdi-geospatial-ride-matching/).

<details>
<summary><strong>1. At 5 million active drivers pinging every 4 seconds, what is the write QPS and live RAM footprint (at 128 B/driver)?</strong></summary>

$5\text{M} / 4 = 1.25\text{M writes/sec}$, and $5\text{M} \times 128\text{ B} \approx 640\text{ MB}$ of live RAM.
</details>

<details>
<summary><strong>2. Why is H3 preferred over Geohash for nearest-driver $k$-ring queries?</strong></summary>

Every H3 hexagon has 6 equidistant neighbors, avoiding the $\sqrt{2}$ diagonal distance skew of square grids.
</details>

<details>
<summary><strong>3. What Redis command atomically reserves a driver for 15 seconds during dispatch?</strong></summary>

`SET lock:driver:{driver_id} {rider_id} NX EX 15`.
</details>

<details>
<summary><strong>4. Why must releasing a driver lease check <code>GET == rider_id</code> inside a Lua script?</strong></summary>

So a stalled dispatch worker waking up after the 15s TTL cannot accidentally delete a newer rider's active lease.
</details>

<details>
<summary><strong>5. How do you prevent a parked driver on a cell border from bouncing between two H3 buckets on GPS noise?</strong></summary>

Apply **hysteresis filtering**: require 3 consecutive pings in the new cell before migrating the driver's spatial bucket.
</details>

<details>
<summary><strong>6. Why is Gaussian spatial smoothing applied to dynamic surge multipliers?</strong></summary>

To prevent abrupt price cliffs (e.g., $1.2\times$ on one street corner and $3.5\times$ across the street) by blending surge across adjacent H3 neighbors.
</details>

---

## Curriculum Navigation

- [← Back to Module 11: Designing a Leaderboard](../11-designing-a-leaderboard/README.md)
- [Back to System Design Track Overview](../README.md)
