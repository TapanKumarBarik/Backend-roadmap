# Location, delivery and reservations workbook
*High-level design · Part 3 of 3*

> [!oneline] Estimate traffic, reserve scarce resources and test the failure paths of ride matching, streaming and rail bookings.

## How to work through the cases

Draw the objects on paper and predict the result in the table. Then use the second scenario in each case to test the design under a new constraint. The final lab combines the cases into a single interview problem. The scenarios are interview models. Their workloads and assumptions are illustrative.

## Case 13 · The nearest photo sits across a tile boundary

A map app stores photos in an S3 bucket. A user at coordinate (49, 20) wants the closest photo. The current tile has one at (32, 20). The next tile starts at x = 50. Is the local photo necessarily nearest?

Keep image bytes in object storage. Maintain a spatial index containing coordinates and object keys. Search the index first and fetch only the chosen object. In this flat map the horizontal split is at y = 50 and the vertical split at x = 50. Both candidate photos are in the lower half.

```mermaid
flowchart LR
  A["Map position"]:::blue --> B["Spatial index"]:::green
  B --> C["Object key"]:::blue
```
Figure: Let the spatial index select candidates before loading large objects.

| Point or box | Horizontal gap | Squared distance |
| --- | --- | --- |
| West photo at 32 | 17 | 289 |
| East box boundary | 1 | 1 |
| East photo at 51 | 2 | 4 |

> [!worked] May the search prune the east box after visiting the western photo?
> No. The minimum possible squared distance to that box is 1, below 289. Visiting it discovers a photo only two units away.

### Prove a branch is safe to skip

Take a query at (49, 20). The nearest point found so far is two units away. The north-east cell starts at (50, 50). Its smallest horizontal gap is 1 and its vertical gap is 30. The lower bound on squared distance is 901. Since 901 exceeds 4, no descendant in that cell can beat the best candidate. A distance to the cell center would give no such proof.

```pseudo
push root with its minimum possible distance
pop the closest remaining box
stop if its lower bound exceeds the best point distance
inspect leaf points or enqueue qualifying children
```

Why leave boxes at exactly the best distance in the queue?

A point in such a box might tie the distance and win a secondary rule, such as a smaller photo ID. If any tied point is acceptable, the stopping rule can be less conservative.

> [!mistakes] Check the assumption
> An object key prefix organizes names. It cannot answer a nearest-neighbour query without a spatial search strategy.

### Change the requirement

What if a photo upload succeeds but its index update fails?

Keep a pending metadata record or an event that can be retried. Reconcile missing index entries and abandoned objects. Avoid publishing pointers to incomplete uploads.

## Case 14 · Two riders see the same driver

In this ride-hailing interview design, R1 and R2 see driver D on the map. Both receive the same pickup estimate. A location search was correct for both riders, yet only one can receive the car.

The driver app sends a position, sequence and observation time. Keep recent positions in a spatial index. Query nearby cells, remove stale drivers and rank candidates by travel time. A bridge can make a driver farther away in a straight line the quicker pickup. Treat every candidate as a suggestion until the assignment service commits.

```mermaid
flowchart LR
  A["Driver ping"]:::blue --> B["Candidate list"]:::green
  B --> C["Trip claim"]:::blue
```
Figure: The map is an estimate. The assignment record owns the reservation.

| Action | Driver state | Version |
| --- | --- | --- |
| R1 reads | Available | 7 |
| R2 reads | Available | 7 |
| R1 claims | Reserved for R1 | 8 |
| R2 tries version 7 | Rejected | 8 |

> [!worked] What should R2 do after losing the race?
> Remove D from that attempt, refresh candidates and try the next eligible driver until the request deadline. The first rider retains the reservation.

### Estimate update pressure independently of trip demand

With 120,000 online drivers sending one ping every four seconds, the average is 30,000 updates per second. At 160 bytes each that is 4.8 MB/s before protocol overhead and replication. Keeping one latest point is cheap compared with recording every sample forever. Separate the latest-position index from any retained history and define a retention period.

```pseudo
ignore an older sequence within the same driver session
replace the most recent point and observation time
exclude stale points before ranking
reserve only if driver and request are both unassigned
```

A phone reconnects and starts its sequence at one. What changes?

Include a server-issued session generation in the comparison. A late packet from the previous session must not outrank the new stream merely because its local counter was larger.

> [!mistakes] Check the assumption
> A stale GPS packet must never undo a reservation. Location freshness and trip ownership have different update rules.

### Change the requirement

Why keep a version if the update already checks availability?

A driver can become reserved and then available again. A delayed request based on the earlier state should not win merely because the same label has returned.

## Case 15 · Defend a rate limit at the whiteboard

An interviewer asks for a rate limiter. Before picking a data structure, ask whether the limit applies per account, per API route or across the entire fleet. A requirement of two requests every ten seconds has several possible meanings.

Use a rolling limit of two accepted requests per account in the last ten seconds. At time t keep timestamps greater than t − 10 and at most t. Ignore denied attempts. Compare a fixed window that could allow two requests just before a boundary and two just after it.

```mermaid
flowchart LR
  A["API key"]:::blue --> B["Window check"]:::green
  B --> C["Allow or wait"]:::blue
```
Figure: A single decision must cover expiry, counting and insertion.

| Second | User | Decision |
| --- | --- | --- |
| 0 | A | Allow |
| 1 | A | Allow |
| 2 | A | Wait |
| 2 | B | Allow |
| 10 | A | Allow |

> [!worked] Why is A accepted at 10 and why does B get its own allowance?
> Time 0 lies exactly on the excluded lower boundary. Time 1 is still counted. The decision for B uses a different key.

### Estimate a practical limiter

A million active accounts with 20 eight-byte timestamps need 160 MB for timestamps alone. Add keys, expiry metadata, collection overhead, allocator slack and replicas. A bucket with an eight-byte balance and an eight-byte last-refill time needs 16 MB for those fields, but its burst semantics differ. Memory savings alone cannot choose the policy.

```pseudo
discard timestamps at or before the window boundary
if the remaining count equals the limit
  return the oldest timestamp plus window minus now
otherwise record this acceptance and return success
```

What if five edge workers each enforce the full budget independently?

One customer reaching every worker may obtain five times the intended allowance. Partition by key, allocate sub-budgets or explicitly accept that bound. Sub-budgets can waste spare capacity when traffic is uneven.

> [!mistakes] Check the assumption
> A process-local limit multiplies with the worker count if the same user can reach every worker.

### Change the requirement

If the first denial occurs at second 2, how long should A wait?

Eight seconds, until the first accepted timestamp expires at second 10, assuming no intervening accepted traffic.

## Case 16 · A million viewers join at kickoff

In a live sports interview scenario, a million viewers watch the same match. Clients request one segment every two seconds. The edge hit ratio drops by one percentage point. How much extra work reaches the origin?

Sketch capture, redundant ingest, transcoding, packaging, origin storage and CDN edges. A player follows a manifest and picks a rendition using its bandwidth and buffer. Assume a steady audience, one media request per viewer per segment and no extra origin shield. These are design assumptions for a Hotstar-style interview.

```mermaid
flowchart LR
  A["Live ingest"]:::blue --> B["Renditions"]:::green
  B --> C["CDN edges"]:::blue
```
Figure: Publish each segment before adding its address to the live manifest.

| Edge hit ratio | Edge requests per second | Origin requests per second |
| --- | --- | --- |
| 99% | 500000 | 5000 |
| 98% | 500000 | 10000 |
| 90% | 500000 | 50000 |

> [!worked] Why does the first percentage point double the origin rate?
> The miss fraction grows from one percent to two percent. The viewer population did not change. Multiplying 500,000 by 0.02 gives 10,000.

### Budget the burst hidden by the average

One million players request a new segment every two seconds. The average is 500,000 requests per second. If 60% of requests arrive within the first 200 ms after publication, that interval sees 600,000 requests in one fifth of a second, equivalent to three million per second. A synchronized cache miss can be more damaging than a low daily hit ratio.

```pseudo
encode and verify each rendition
publish immutable chunks at the origin
update the live manifest only after publication
monitor missing chunks, startup time and buffer stalls
```

Would doubling segment length halve the video bandwidth?

At constant encoded bitrate the bytes per segment roughly double while request frequency halves. The average media bitrate stays similar. Request overhead falls, but the player may have to wait longer for new media.

> [!mistakes] Check the assumption
> A request hit ratio cannot tell you the byte hit ratio when segment sizes vary across renditions.

### Change the requirement

At an average 3 megabits per second per viewer, what aggregate delivery rate is required?

Three trillion bits per second, or 3 Tb/s in decimal units, excluding overhead. Most of those bytes should travel from distributed edges.

## Case 17 · An order commits and its notification disappears

Checkout writes an order and then calls a notification service. The process stops between those steps. A customer can see the order but receives no confirmation. Moving the call earlier creates the opposite failure.

Begin with a modular monolith when one deployment and database transaction meet the requirements. Extract a component when independent scaling, ownership or release cadence justify the network and recovery cost. For a notification workflow, let checkout confirm the order without waiting for email. The customer needs a durable order ID immediately.

```mermaid
flowchart LR
  A["Order commit"]:::blue --> B["Outbox relay"]:::green
  B --> C["Projection"]:::blue
```
Figure: The relay may publish twice. The destination must recognize the event.

| Step | Durable state | Recovery |
| --- | --- | --- |
| Commit | Order and outbox row | Relay can resume |
| Publish | Message may be delivered | Retry on uncertainty |
| Consume | Event ID and effect | Skip duplicates |

> [!worked] What happens if the relay publishes successfully and crashes before marking the row sent?
> It can publish the same event again. Keep the event ID stable. A consumer can apply a local update and save that ID together, then ignore a repeated delivery.

### Map the failure windows

A relay reads an unsent row and publishes it. The broker stores the event. The relay fails before updating the row. On restart a second delivery is expected. A projection that records the event ID before updating its total can lose the effect if it crashes between the two writes. Reversing their order can duplicate the effect.

```pseudo
begin one local transaction at the projection
insert the event ID under a uniqueness constraint
apply the amount only when the ID was newly inserted
commit before acknowledging the delivery
```

Can we delete every processed event ID after one day?

Only if no valid delivery or replay can arrive after that horizon, or another invariant prevents duplicates. Compare retention with broker replay, recovery from backup and manual reprocessing procedures.

> [!mistakes] Check the assumption
> A new service that must join another service’s private tables on every request still shares its schema and failure modes.

### Change the requirement

What if the same event ID arrives with a different amount?

Treat it as a producer conflict. Compare the immutable payload with the saved version and raise an alert instead of silently applying or discarding the change.

## Case 18 · One train berth, three journey legs

A train stops at A, B, C and D. One passenger books A to C. Another asks for B to D. A third asks for C to D. In this IRCTC-style design exercise, decide who can share the berth before considering a traffic surge.

Index the stops from 0 through 3. Represent a journey as a half-open interval. A to C uses legs 0 and 1, while C to D uses only 2. A berth can serve both because the first passenger leaves at C. Assume independent requests and a policy that allows a shorter free segment to be sold while a longer request waits.

```mermaid
flowchart LR
  A["Journey request"]:::blue --> B["Leg hold"]:::green
  B --> C["Confirmation"]:::blue
```
Figure: One reservation must cover all legs on the same berth.

| Request | Legs needed | Result |
| --- | --- | --- |
| A to C | 0 and 1 | Book |
| B to D | 1 and 2 | Wait |
| C to D | 2 | Book |

> [!worked] If A to C is canceled after C to D is sold, can the waiting B to D passenger move immediately?
> No. Leg 1 becomes free but leg 2 is still occupied. A count of canceled tickets cannot represent contiguous availability.

### Use bit masks to check route continuity

Represent A–B, B–C and C–D by the low three bits, in that order. A to C requests 011 and B to D requests 110. Their bitwise intersection is 010, proving the overlap. C to D requests 100 and has zero intersection with 011. The mask is a compact availability view. Keep ownership records as well so an old cancellation cannot release somebody else’s journey.

```pseudo
build the requested mask from consecutive route legs
check that no requested bit is already occupied
update mask and ownership together if version still matches
on cancellation release only the matching reservation
```

Two berths each have one free leg. Can the service promise a two-leg trip?

Only if a single berth has both legs free under this exercise’s rule. If passengers can change berths, state that requirement explicitly and find a valid assignment for each leg.

> [!mistakes] Check the assumption
> A waiting-room token controls access to the booking service. It gives no guarantee of a particular seat.

### Change the requirement

What changes if strict first-in-first-out applies to the waitlist?

A blocked long journey can delay a shorter one that fits. State whether the business values strict order or utilization and record why any waiting request was bypassed.

## Design lab · A final match and a train sale

A travel app launches match-day train sales while broadcasting a preview to one million viewers. Video requests, search and seat holds use very different resources. A common queue lets an inexpensive media burst delay the time-sensitive booking path. Sketch separate admission paths and explain which data each may reuse.

| Operation | Reusable result | Required check |
|---|---|---|
| Video segment | Immutable edge object | Entitlement at delivery |
| Train search | Timetable and recent estimate | Display freshness |
| Seat hold | No shared success response | Current ownership of all legs |
| Payment retry | Saved result for the same request | Reference and payload |

### Quantify the queue

During the first minute the booking gate receives 15,000 attempts per second. The inventory service safely handles 3,000 per second. Ignoring abandonment and retries, accepting every attempt into an unbounded queue would add 720,000 waiting requests in a minute.

> [!worked] If arrivals then fall to 1,000 requests per second, how long does the backlog take to drain?
> Net capacity is 2,000 per second. The backlog takes 360 seconds, or six minutes. Expired requests may make the work useless. Bound admission before allocating scarce inventory.

### Design a responsible retry

A waiting customer has an admission reference, a temporary hold ID and a payment reference. Keep the three distinct. Polling queue position must never extend a seat hold. A payment timeout must never create a new hold implicitly. A late successful charge for an expired hold requires an explicit reconciliation outcome.

### Define success

Monitor video startup time, admission delay, hold expiry, duplicate confirmations and payments awaiting reconciliation separately. A healthy average across all HTTP routes can hide a failed checkout path when edge requests dominate the total.

## Key terms

- **Object key** — Use a bucket and key to address the photo bytes.
- **Quadtree** — Subdivide a busy rectangle into four smaller regions.
- **Location stream** — Accept newer driver positions and expire old ones.
- **Candidate search** — Find nearby available drivers before calculating arrival times.
- **Scope** — Choose the identity, operation and enforcement location.
- **Window** — Specify exactly which timestamps count.
- **Ingest** — Accept the live feed and encode several bitrates.
- **Segment** — Publish short playable chunks and a changing manifest.
- **Boundary** — Give one service ownership of an order and its state changes.
- **Outbox** — Commit an event record alongside the order.
- **Inventory** — Identify the train run, date, class, berth and occupied legs.
- **Hold** — Claim every requested leg together for a bounded interval.

## Interview questions

### How do you stop a quadtree splitting forever at identical coordinates? {scenario}

Set a maximum depth or minimum cell width, then allow a leaf to hold several entries. Use a stable ID to decide equal-distance results.

### What if the driver accepts after the reservation expires? {tricky}

Check reservation identity and the authoritative deadline. Return the existing trip if this is a retry of a committed acceptance. Otherwise reject the stale response and notify the driver.

### What other questions should a candidate expect? {basic}

Explain how many active keys fit in memory, what happens if the limiter store fails, how to handle one extremely hot tenant and which rejection metrics distinguish abuse from an accidental configuration change.

### What fails if the latest manifest references a missing segment? {scenario}

Players can stall even with healthy network throughput. Publish media before advertising it, track manifest age and segment errors, and test switching to a healthy feed.

### How do you decide whether extraction helped? {tricky}

Compare release independence, incident impact and tail latency against the cost of deployments, retries and tracing. A simpler boundary within one process can be the better outcome.

### How do you handle two retries after a payment timeout? {basic}

Look up the stable booking and payment references. Return the recorded outcome or a pending state while resolving the original payment. Never sell the same legs again on the strength of a timeout alone.

## Self-test · Three independent races

A ride offer times out, an order event is delivered twice and a rail passenger retries after a lost confirmation. Choose the evidence each service should keep.

| Race | Required evidence | Incorrect shortcut |
|---|---|---|
| Ride acceptance | Offer ID and driver version | Last GPS point |
| Order replay | Event ID and recorded effect | Equal amount |
| Rail retry | Booking reference and leg owners | Total free seats |

### Answer key

Reproduce a late driver response after a new offer is accepted. The stale response must leave the new trip intact. Replay one order event under its original ID and verify an unchanged projection. Repeat a confirmed booking and return the same assignment. Each test needs a second, distinct request as a control so a system that rejects everything cannot pass.

## Whiteboard drill · The last two berths

One run has berths S1 and S2. S1 is occupied from A to B. S2 is occupied from C to D. Three passengers request B to C, A to C and B to D in that order. The first request can take either berth. Does the choice matter?

| First assignment | A to C | B to D |
|---|---|---|
| B to C on S1 | Fits on S2 | Neither berth fits |
| B to C on S2 | Neither berth fits | Fits on S1 |

Both plans sell two new journeys. The successful passengers differ. The shared B to C leg has capacity for two more travellers, so three simultaneous requests using it cannot all succeed. State a priority rule before choosing a plan.

### Add a cancellation

Choose the first plan and cancel the B to C booking on S1. Recheck the waitlisted B to D request. Its two required legs are now both available on S1. Claim them together and record the promotion before sending a notification.

> [!worked] A late retry of that cancellation arrives after promotion. What must the system verify?
> Compare the reservation ID against the current owners of the legs. The former reservation has already ended. Replaying its successful outcome must leave the new B to D allocation intact.

> [!cheat]
> - Skip a region only when its best possible distance cannot improve the result.
> - Change assignment state only if the driver is still available.
> - Decide how callers learn when to retry.
> - Reuse shared segments near viewers.
> - Apply each event once to the local effect it controls.
> - Recheck the whole requested journey when capacity changes.
