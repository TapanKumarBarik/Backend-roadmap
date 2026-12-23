# Scaling, caching and data choices workbook
*High-level design · Part 1 of 3*

> [!oneline] Plan a cache migration, calculate miss traffic and defend a consistency choice for an editor and a public reader.

## How to work through the cases

Draw the objects on paper and predict the result in the table. Then use the second scenario in each case to test the design under a new constraint. The final lab combines the cases into a single interview problem. The scenarios are interview models. Their workloads and assumptions are illustrative.

## Case 01 · Add capacity without emptying the cache

An online shop can handle orders, but every product page now waits on the same overloaded database. You add a fourth cache server. Seconds later the database gets even busier. Which keys did your routing change move?

Start with one web worker and one database. Measure which resource saturates. A larger machine may buy time. Replicating a stateless worker spreads request processing. Partitioning stored data adds a different responsibility. Every worker must reach the same owner for a given key. On a ring of positions 0 through 99, place servers at 10, 30 and 80. Then add 50.

```mermaid
flowchart LR
  A["Key 31"]:::blue --> B["Token 50"]:::green
  B --> C["New owner"]:::blue
```
Figure: Only the clockwise interval ending at 50 moves to the joining server.

| Key | Before | After |
| --- | --- | --- |
| 5 | 10 | 10 |
| 31 | 80 | 50 |
| 50 | 80 | 50 |
| 60 | 80 | 80 |
| 99 | 10 | 10 |

> [!worked] Which positions moved and why does 99 still belong to 10?
> Only positions 31 through 50 change owner. Every token smaller than 99 has already been passed, so the search wraps to 10 in both layouts.

### Size the migration before changing the map

Suppose each of the 100 positions holds 12,000 records averaging 2 KB in decimal units. Moving 20 positions means copying 240,000 records or 480 MB before replication. At a dedicated 12 MB/s this requires at least 40 seconds. The estimate excludes retries and writes arriving while the copy runs. Count bytes as well as keys when values have unequal sizes.

```pseudo
record the source log position
copy keys in the moving interval from a consistent snapshot
replay changes after that position
verify range and switch authority to the new routing epoch
```

What if writes arrive at 15 MB/s during a 12 MB/s catch-up?

A replay stream growing faster than it can drain cannot reach the cutover point. Increase capacity, reduce the moving range or throttle writes temporarily. Keep the old source authoritative until you have a defined handover.

> [!mistakes] Check the assumption
> Even ownership of the keyspace cannot prevent one popular key from overwhelming its owner.

### Change the requirement

What if the server at 30 leaves the expanded ring?

Keys 11 through 30 move to 50. Keys 31 through 50 already belong there. Warm the expanded range before switching a busy client fleet.

## Case 02 · A free item keeps hitting the database

A cafe menu serves tea for 40 cents and water for zero. Customers request water repeatedly. The first lookup should populate the cache, but the database still sees every request. What did the application mistake for a miss?

Decide what can be reused. A public menu image can sit at the edge. A store-specific price needs the store, item and currency in its key. A private discount needs the appropriate customer scope. Start with one cafe and one currency. On every request, check whether the key exists independently of the stored price.

```mermaid
flowchart LR
  A["Reader"]:::blue --> B["Cache lookup"]:::green
  B --> C["Store on miss"]:::blue
```
Figure: One miss may produce a storage read. A hit returns the cached price.

| Read | Price | Result |
| --- | --- | --- |
| Tea | 40 | Miss |
| Tea | 40 | Hit |
| Water | 0 | Miss |
| Water | 0 | Hit |
| Tea | 40 | Hit |

> [!worked] What fraction of reads reach storage?
> Two of five, or 40%. Testing the price as a Boolean would send both water reads to storage and raise the fraction to 60%.

### Use a measured break-even point

A direct database lookup averages 8 ms. A remote cache check costs 1 ms on every request and a miss adds an 8 ms database read. Ignore fill time. With hit fraction h, mean latency becomes 1 + 8 × (1 − h) ms. It beats the direct read above a 12.5% hit ratio. This arithmetic says nothing about the slowest requests.

```pseudo
look up the fully scoped key
if present then return value even if zero
load the authoritative record
cache it only if suitable for reuse
```

At a 90% hit ratio can the 99th percentile still exceed 8 ms?

Yes. The miss path is already 9 ms in the simple fixed-cost model. Measure cache hits and misses separately and include the additional cost of queueing when the backing store is busy.

> [!mistakes] Check the assumption
> A short lifetime limits some stale reads. It cannot separate two customers whose personalized results share the same key.

### Change the requirement

At 2,000 requests per second and a 95% hit ratio, how many reads reach storage?

About 100 per second if each miss causes one load. A cold start could send all 2,000. Include the cold path in capacity tests.

## Case 03 · A deleted entry comes back stale

A menu update raises the price from 40 to 45. The writer removes the old cached price. A reader that started earlier finishes later and puts 40 back. Deletion worked, so where did the old value come from?

A two-slot cache receives A, A, A, B, C. With no intervening reads, least recently used discards A. Least frequently used discards B. First in, first out discards A. Those policies decide what to keep. A separate decision controls whether a cached price is still safe to serve.

```mermaid
flowchart LR
  A["Reader v7"]:::blue --> B["Version check"]:::green
  B --> C["Reject old fill"]:::blue
```
Figure: The newest known revision controls installation even when the value is absent.

| Event | Version | Visible result |
| --- | --- | --- |
| Old read starts | 7 | Pending |
| Writer invalidates | 8 | Miss |
| Old fill arrives | 7 | Miss |
| Current fill arrives | 8 | 45 |

> [!worked] What information must survive deletion to reject the delayed fill?
> Keep the minimum acceptable version, 8, separately from the cached value. Reject any older fill. A plain delete forgets which value was retired.

### Construct a stale-fill schedule

At 10 ms a request reads version 7 from a snapshot. The writer commits version 8 at 12 ms and publishes an invalidation at 15 ms. The reader finally writes at 90 ms. A fresh five-minute cache lifetime on that result would preserve an old value until 300,090 ms. The lifetime starts at insertion in this example, long after the snapshot was taken.

```pseudo
on invalidation set minimum to max(minimum, event version)
remove cached value if older than minimum
on fill atomically compare version with minimum and current entry
accept only if neither is newer
```

Can an invalidation arriving at 100 ms prevent a stale response served at 95 ms?

No. The event had not arrived. A version gate prevents known regressions. For a read requiring version 8, carry that minimum with the request and bypass any older entry.

> [!mistakes] Check the assumption
> A cache can evict its version marker too. Keep the marker long enough to outlive every delayed fill or revalidate on the authoritative store.

### Change the requirement

Can revision 8 arrive before revision 7?

Yes. Keep the maximum revision when processing both notifications and fills. Test the sequence 8, 7, 8 and ensure the price never regresses.

## Case 04 · A thousand misses for one score

A live scoreboard expires just before a goal. A thousand clients request the same score while the first refresh is running. The cache will soon be warm again. Can the database survive the first few milliseconds?

Put a small map of in-flight loads next to the cache. The first miss for a key registers a future and starts the read. The next miss joins that future. A request for a different score should proceed independently. In the trace each read lasts five milliseconds and the result is discarded immediately so we can isolate overlapping work.

```mermaid
flowchart LR
  A["First miss"]:::blue --> B["One loader"]:::green
  B --> C["Many waiters"]:::blue
```
Figure: Waiters share an outcome while the same key is being refreshed.

| Arrival | Key | Action |
| --- | --- | --- |
| 0 ms | A | Start |
| 1 ms | A | Join |
| 2 ms | B | Start |
| 3 ms | A | Join |
| 5 ms | A | Start |

> [!worked] Why does the request at 5 ms launch a new load?
> The original load occupies the half-open interval from 0 to 5 ms. At 5 it has finished. A real cache could serve a saved result then, but this experiment isolates in-flight reuse.

### Budget waiters as well as reads

At 4,000 requests per second for one hot item and 250 ms per load, about 1,000 requests arrive during a refresh. If each pending caller retains 16 KB, that is roughly 16 MB of waiting state. Reducing database concurrency can shift the bottleneck to application memory. Give each waiter a deadline and define a fallback before allowing unlimited fan-in.

```pseudo
atomically find or register a future for this key
start the load only if this caller registered it
complete the future on success or failure
remove only the matching future from the registry
```

One client times out. Should that cancel the shared read?

Usually the remaining callers still need the result. Detach this waiter and respect the shared load deadline. Only cancel the underlying work when it is safe for all remaining users of that future.

> [!mistakes] Check the assumption
> Randomizing lifetimes spreads a wave across many keys. It does little for a single celebrity key expiring once.

### Change the requirement

What happens if the loader fails and leaves its future in the map?

Every subsequent caller could receive the old failure or wait indefinitely. Complete the future, clear its entry safely and bound retries with backoff.

## Case 05 · A successful update disappears on refresh

A profile edit commits at log position 42. The next read reaches a follower at 40. The user sees the old name. Now imagine the link to the leader fails. Which guarantee can the application still keep?

The older term in the title refers to leader–follower replication. A leader accepts changes, and followers apply them, possibly later. With asynchronous replication a successful write can be visible at the leader while still missing on a follower. An acknowledged write can even be lost during an unsafe failover.

```mermaid
flowchart LR
  A["Write 42"]:::blue --> B["Session token"]:::green
  B --> C["Eligible replica"]:::blue
```
Figure: A replica must have applied the requested position in the same log history.

| Follower applied | Leader reachable | Action |
| --- | --- | --- |
| 40 | Yes | Read leader |
| 41 | No | Wait or retry |
| 42 | No | Read follower |

> [!worked] Does position 42 prove the follower has the latest value in the world?
> No. It proves this session’s update is included in the assumed log. Someone else may already have committed position 43. Read-your-writes is weaker than linearizability.

### Choose guarantees by operation

A profile service supports public bios and an editor’s preview. Public reads tolerate a small lag. The editor expects to see a successful change immediately. A single global setting forces every visitor to pay the stronger cost or gives the editor an incorrect preview. Treat the preview token as an explicit input to routing and measure extra leader traffic.

```pseudo
if replica history contains the required position then serve
otherwise wait within the remaining request budget
if a safe leader is reachable then route there
otherwise return an explicit temporary failure
```

A new leader reports position 44. Is that sufficient after a failover?

Only if the new history includes the original write at 42. Different log histories can reuse numbers. Carry a history identity or a token understood by the database and verify the committed prefix before comparing positions.

> [!mistakes] Check the assumption
> A timeout only tells the caller that a reply was late. It cannot establish whether the write committed.

### Change the requirement

Would a majority write and a read from any single replica guarantee freshness with three replicas?

No. Two replicas can acknowledge while the third lags. A read from that third replica can still return the previous value.

## Case 06 · A renamed customer and an old invoice

Ana changes her name to Anita. Her profile and the order history should display Anita, but invoices already issued must retain Ana in this example. Which copy of the name is supposed to change?

A relational model can join orders to customers by ID. A document model can keep the fields needed for one invoice together. Both approaches can store either a reference or a snapshot. Start with the meaning of the fields. A current name follows the customer. An issued name belongs to the historical document.

```mermaid
flowchart LR
  A["Order ID"]:::blue --> B["Customer ID"]:::green
  B --> C["Live profile"]:::blue
```
Figure: A historical invoice reads its own saved name instead of joining this live path.

| Read | Lookup | Expected |
| --- | --- | --- |
| Customer profile | Customer 7 | Anita |
| Order 11 display | Customer 7 | Anita |
| Invoice 11 | Issued copy | Ana |
| Invoice 12 | Issued copy | Ana |

> [!worked] How many invoice records need updating when the profile changes?
> Zero under this contract. Updating every invoice would destroy the historical value the business explicitly wants to keep.

### Plan the second access path

Support wants all unpaid orders older than a day, sorted by due time. A document per customer serves profile reads efficiently but may scatter this query. A relational index on payment state and due time or a separate overdue projection can help. The projection adds a lag interval during which an already paid order might still appear unpaid.

```pseudo
list candidate orders using the reporting view
read current state before sending any reminder
skip paid orders and recently sent reminders
store the reminder decision under a stable ID
```

What changes if a customer has a million orders?

Avoid rewriting an unbounded embedded array. Store bounded pages or separate order records keyed for the main read. Decide whether invoice data should be independently retained and which projections can be rebuilt.

> [!mistakes] Check the assumption
> The label NoSQL alone tells you little about an engine’s consistency, transactions or operational cost.

### Change the requirement

If a support agent needs every unpaid order across customers, what changes?

A customer-keyed layout alone may require a scan. Add an index or a maintained view keyed by status and time, then describe how it catches up after a missed update.

## Design lab · The sale that starts at noon

A shop serves 24,000 catalogue requests per second. At 11:55 the cache hit rate is 97.5%. Storage can sustain 1,800 reads per second before tail latency climbs. A new ring member takes 20% of evenly distributed traffic, starting empty. Assume a single backing read per miss and no coalescing.

### Calculate the danger before cutting over

| Phase | Calculation | Storage reads per second |
|---|---|---|
| Steady state | 24,000 × 0.025 | 600 |
| Unchanged ranges | 19,200 × 0.025 | 480 |
| Cold range | 4,800 × 1 | 4,800 |
| Immediate cutover | 480 + 4,800 | 5,280 |

The migration alone can drive storage to almost three times its sustainable rate. An extra cache node improves long-run capacity but creates a dangerous transition.

> [!worked] How warm must the new range be to stay at or below the limit?
> Existing ranges use 480 reads per second. The new range can spend 1,320 of its 4,800 requests on misses. That is 27.5% misses, so its hit ratio must be at least 72.5%. Aim higher to leave room for other work.

### Choose the rollout

Copy high-demand keys first and verify their revisions. Send a small traffic slice through the new map. Observe backing reads, p99 latency and the number of coalesced waiters. Advance the rollout only with headroom. Keep the old path available long enough to recover from an unexpected surge.

### Inject a correctness failure

The old owner has revision 7 while the source already holds revision 8. A prewarming task copies the older value just as an invalidation arrives. Write down the ordering that would reinstall 7. Make the receiving cache compare the copied revision with its minimum version before installation. A recovery plan should protect correctness as well as throughput.

## Key terms

- **Scale out** — Add stateless application workers behind a load balancer.
- **Shard** — Choose one owner for each key range.
- **Placement** — Put shared public content near readers and personalized data behind an appropriate key.
- **Cache-aside** — The application fetches from storage on a miss and fills the cache.
- **Eviction** — Free space under memory pressure.
- **Expiration** — Stop reusing an entry after a time limit.
- **Stampede** — Overlapping misses can duplicate the same expensive read.
- **Coalescing** — Let callers for one key share a running load.
- **Leader** — One writer orders changes for a replica group.
- **Follower** — Apply the leader’s log and expose an applied position.
- **Access path** — List the exact reads and writes before choosing storage.
- **Relationship** — Reference a customer to display the current name.

## Interview questions

### How do you migrate durable data during a ring update? {scenario}

Version the routing map, copy the moving range, catch up writes and verify the destination before switching ownership. Fence old writers and retain a recovery path until readers converge.

### Where would you cache a checkout total? {tricky}

Cache reusable product data with bounded freshness. Recalculate the payable total from authoritative prices and customer entitlements at checkout. Keep the accepted amount on the order.

### When is a simple expiry enough? {basic}

A public popularity chart may tolerate a stated delay. A revoked entitlement may require an authoritative check. Ask which consequence follows from serving one old answer.

### Would you serve stale data during refresh? {scenario}

For a score with an explicit freshness window, serve the last value with its timestamp until the bound expires. For admission inventory, recheck availability before promising a place.

### How would you keep an old leader from accepting writes after failover? {tricky}

Require an authority that advances an epoch and a write path that rejects obsolete epochs. A former leader that resumes after a pause should be unable to commit using its old authority.

### When should a team add another database? {basic}

Identify a measured workload the existing store cannot serve economically. Budget for dual writes, recovery, reconciliation and operations. Try a suitable index or query change first.

## Self-test · Diagnose the 12:01 incident

A monitoring panel reports 96% cache hits, yet the database is overloaded. Staff also report that the price editor occasionally shows yesterday’s price. Treat these as separate observations until the data connects them.

| Observation | First measurement | Discriminating test |
|---|---|---|
| Good overall hits | Per-key miss traffic | Isolate the hottest items |
| High storage load | Loads per miss episode | Coalesce one hot key |
| Price regression | Fill and invalidation versions | Delay a v7 fill until v8 |
| Slow preview | Replica applied position | Read a caught-up replica |

### Answer key

At 60,000 requests per second even a 4% miss fraction means 2,400 storage reads per second under the one-load assumption. That exceeds the earlier budget. A hit ratio needs a denominator. For editor freshness, trace the minimum revision across the cache and replica layers. A correct cache miss followed by a stale replica read can still reproduce the issue.

## Whiteboard drill · Recover from a cold region

The sale moves to a backup region with empty caches. Storage can handle 1,800 reads per second, but the catalogue receives 24,000 requests per second. The team reserves 300 storage reads per second for critical traffic. Can the public catalogue open at full traffic immediately?

### Work the budget

| Quantity | Calculation | Result |
|---|---|---|
| Available backing reads | 1,800 less 300 | 1,500 per second |
| Maximum miss fraction | 1,500 divided by 24,000 | 6.25% |
| Required hit ratio | 100% less 6.25% | 93.75% |
| Cold admission ceiling | One load per request | 1,500 per second |

### Pick a recovery sequence

Start with a bounded public request rate. Warm the highest-demand keys from a trusted source, counting that work against the same storage budget. Use coalescing on individual misses. Increase admission in steps only after measuring the backing reads and latency. Leave a separate path for editors whose read-after-write requirement is stricter.

> [!worked] The backup reaches 90% hits. How much traffic fits?
> With one load per miss, 1,500 backing reads support 15,000 catalogue requests per second at a 10% miss rate. Admitting all 24,000 would still exceed the budget. Lower the admission rate if warm-up activity is consuming part of those reads.

> [!cheat]
> - Find the first token clockwise from the key, wrapping at the end.
> - The write path updates the cache and backing store before reporting success.
> - Retire a value because the source changed.
> - Spread expiry times across different entries.
> - Carry a minimum position after a successful write.
> - Store the accepted invoice fields at issue time.
