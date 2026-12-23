# Storage, messaging and search workbook
*High-level design · Part 2 of 3*

> [!oneline] Trace data from a storage record through a ranking pipeline, a partitioned log and the search results a customer sees.

## How to work through the cases

Draw the objects on paper and predict the result in the table. Then use the second scenario in each case to test the design under a new constraint. The final lab combines the cases into a single interview problem. The scenarios are interview models. Their workloads and assumptions are illustrative.

## Case 07 · A deleted key returns after compaction

A catalogue removes item A. A later storage cleanup discards the deletion marker while an older file still says A costs 7. The next lookup resurrects the product. How can a cleanup job change a read?

In one common log-structured merge design, append to a recovery log and update an in-memory table. A flush writes a sorted run. A read may need several runs. For this trace every newer run contains strictly newer versions than the next one. Look up a key in recency order and stop at the first value or deletion.

```mermaid
flowchart LR
  A["Recent writes"]:::blue --> B["Sorted runs"]:::green
  B --> C["Compaction"]:::blue
```
Figure: The read path must respect the newest visible version across runs.

| Run | A | B |
| --- | --- | --- |
| Newest | Deleted | Absent |
| Middle | Absent | 4 |
| Oldest | 7 | 2 |

> [!worked] What happens when only the newest and middle runs merge?
> The merged run must keep A’s tombstone. Otherwise lookup falls through to the oldest run and returns 7. B remains 4.

### Calculate amplification from a trace

Clients insert 200 MB of data. The engine writes a 200 MB log, flushes 200 MB and rewrites 600 MB during compaction. Including the log, 1,000 MB reached storage for 200 MB of logical data, a factor of five. Excluding the log the factor is four. State the convention before comparing measurements. Space amplification is a separate ratio of retained bytes to live bytes.

```pseudo
read the newest visible candidate from each relevant source
pick the largest sequence visible to this snapshot
if that record is a deletion then return absent
otherwise return its value
```

A snapshot at sequence 8 sees a deletion at 9 and a value at 7. Which should it return?

It must ignore 9 because its read boundary is earlier. Sequence 7 remains visible. A compactor that drops 7 while the snapshot is active would break repeatable historical reads.

> [!mistakes] Check the assumption
> The first file encountered on disk need not contain the latest version. Real layouts compare sequence information across overlapping runs.

### Change the requirement

Why keep a Bloom filter for each file?

A definite negative lets the reader skip that file. A positive means the key might be present. The reader must still check the actual entry and its version.

## Case 08 · The word that overtook yesterday’s winner

Yesterday’s most popular completion for ca was car. A new event makes cat trend. A phone sends a request on every keystroke. Scanning every known phrase for every prefix would spend most of the search budget before the user presses Enter.

At hour 2 give each observation half its previous weight per elapsed hour. Eight searches for car at hour 0 count as two. Four for cab at hour 1 also count as two. Three for cat now count as three. Break ties alphabetically so replicas display the same order.

```mermaid
flowchart LR
  A["Event sample"]:::blue --> B["Rank per prefix"]:::green
  B --> C["Trie snapshot"]:::blue
```
Figure: Prepare rankings away from the interactive request path.

| Term | Observed | Score now |
| --- | --- | --- |
| car | 8 at hour 0 | 2 |
| cab | 4 at hour 1 | 2 |
| cat | 3 at hour 2 | 3 |
| tea | 7 at hour 2 | Wrong prefix |

> [!worked] Which two suggestions should ca return? What if the user has already typed car?
> For ca return cat then cab. At car only car matches. Reusing a truncated parent list for every deeper prefix loses valid results.

### Quantify how often a phrase disappears

For independent inclusion probability 0.01, the chance that a term with n events is never observed is 0.99 raised to n. For 10 searches it is about 90.4%. For 100 it is about 36.6%. A term with 1,000 searches is missed only about 0.0043% of the time. An unbiased count can still produce a poor ranking of rare terms.

```pseudo
filter events at or before the snapshot hour
add count times two raised to event hour per phrase
sort by decreasing accumulated score then by phrase
publish all prefix lists with one snapshot generation
```

Will two phrases swap positions just because another hour passes?

With the same half-life and no new events, both scores are multiplied by the same positive factor. Their relative order stays fixed. New observations, different decay rates or rounding can change it.

> [!mistakes] Check the assumption
> Sampling one fixed percent of words instead of events can permanently exclude a phrase. Scaling counts cannot recover an unobserved word.

### Change the requirement

Why does the code multiply by two raised to the event hour?

At hour 2 every decayed score has the same denominator of four. Multiplying all scores by four keeps the ranking and avoids rounding early. The displayed example divides by four again.

## Case 09 · Two regions edit the same counter

A creator receives three likes in Mumbai and four in London while the regions cannot reach each other. An overwrite loses one region’s work. Adding the same incoming total again on retry counts too much. What should each region exchange?

For a grow-only counter, give each site an independent component that only its owner increments. Exchange the whole vector and keep the maximum of each component. Starting at [3, 0], merge [0, 4]. The result [3, 4] represents seven likes. A duplicate delivery leaves the result unchanged.

```mermaid
flowchart LR
  A["Replica A"]:::blue --> B["Version merge"]:::green
  B --> C["Replica B"]:::blue
```
Figure: Component-wise maxima converge even if snapshots arrive repeatedly.

| Incoming vector | After merge | Total |
| --- | --- | --- |
| 0 and 4 | 3 and 4 | 7 |
| 0 and 4 again | 3 and 4 | 7 |
| 2 and 5 | 3 and 5 | 8 |

> [!worked] Why does the final vector keep 3 in the first position?
> The incoming observation of that component is older. Its value is 2, while the local component is already 3. Taking the larger value preserves both sites’ progress.

### Draw the sets before trusting a quorum

With five fixed replicas A through E, a write acknowledged by A, B and C can be missed by a read from D and E. Any read of three must meet that write set. The minimum intersection size is max(0, R + W − N). For R = 4 and W = 3 that minimum is two. This argument assumes the same population and no substitute nodes.

```pseudo
collect the required responses from the chosen replica set
compare versions and detect concurrent histories
use the merge rule for this data type
repair older copies only after choosing a valid result
```

What happens if two regions both increment the same counter component from 5 to 6?

A maximum merge returns 6 and loses one increment. Give each independent writer its own component or serialize local increments. A merge rule is valid only while its ownership assumptions hold.

> [!mistakes] Check the assumption
> A Bloom filter can report a false positive. Confirm a suspected duplicate against exact records before suppressing an important write.

### Change the requirement

Can this component-wise maximum represent an unlike?

No. A decrease can disappear in a later merge. Model additions and removals separately or keep per-user membership with a clear concurrent add/remove rule.

## Case 10 · A message appears twice after reconnect

Ana sends Hi. The server stores it but the acknowledgement is lost. Ana retries while Bo’s phone is offline. Bo later receives a push alert and opens the app. Which events prove that a message was saved, delivered or read?

Give the client a stable request ID for a logical send. Scope it to the sender and conversation. Save the body, assigned sequence and deduplication record atomically before acknowledging. Then notify online connections and queue offline hints. The log remains the recovery path even when a push disappears.

```mermaid
flowchart LR
  A["Client ID"]:::blue --> B["Room log"]:::green
  B --> C["Device cursor"]:::blue
```
Figure: A send acknowledgement and a device receipt describe different facts.

| ID | Text | Server reply |
| --- | --- | --- |
| a | Hi | 1 |
| a | Hi | 1 |
| b | Hi | 2 |
| a | Bye | Conflict |

> [!worked] Why should two identical messages with different IDs survive?
> The sender may intentionally repeat a word. Compare IDs for retries and verify the payload. Deduplicating by text would silently delete the second send.

### Bound the reconnect gap

A busy room records 25 messages per second. A client is away for 120 seconds, missing 3,000 messages. With 100 messages per page, catching up to a fixed high-water mark needs 30 full pages. New messages continue while the client reads. Record the initial upper bound and move to a fresh range after reaching it.

```pseudo
request records after the contiguous device cursor
buffer out-of-order arrivals by sequence
advance only while the next expected message is available
persist the new cursor after storing its messages
```

Messages 21 and 23 are present but 22 is missing. Can the cursor advance to 23?

No, assuming consecutive visible sequences. Hold at 21 and recover 22. If records may be removed, the server must communicate skipped positions or a reset boundary so the client does not wait forever.

> [!mistakes] Check the assumption
> A device that sees 12 before 11 must not advance its contiguous cursor from 10 to 12 until it fills the gap.

### Change the requirement

What if Bo uses a laptop and a phone?

Keep a delivery position for each device. A user-level read position may be the maximum explicitly acknowledged by any device if that matches the product promise.

## Case 11 · A worker finishes offset 12 first

A consumer fetches offsets 10, 11 and 12 from one partition. Work on 12 finishes immediately while 11 waits on storage. If the worker crashes now, which offset should its replacement request?

ZooKeeper can coordinate an election using ephemeral sequential nodes. Candidates order their nodes and watch the preceding contender. Session expiry can remove a candidate even while its old process is paused. A resource that checks increasing fencing tokens can reject stale writers. Kafka 4.0 removed ZooKeeper mode and uses KRaft for metadata. These are separate concepts to study.

```mermaid
flowchart LR
  A["Partition"]:::blue --> B["Worker"]:::green
  B --> C["Checkpoint"]:::blue
```
Figure: A checkpoint records the resume position for one partition.

| Completed now | Still unfinished | Resume at |
| --- | --- | --- |
| 12 | 10 and 11 | 10 |
| 10 | 11 | 11 |
| 11 | None in batch | 13 |

> [!worked] What could be lost by committing 13 immediately after 12 finishes?
> A replacement would start beyond unfinished offsets 10 and 11. Their effects could be missing permanently from this consumer’s output.

### Separate authority and progress

An old consumer pauses while holding an assignment. A replacement processes the same range and writes a new projection. When the old process resumes it can still send a stale result to an external store. A membership change alone cannot prevent that write. The destination must check authority or enforce an idempotent transition itself.

```pseudo
obtain a monotonically advancing ownership epoch
send epoch and operation ID with each update
destination rejects an obsolete epoch
advance progress only across completed work
```

Does a fencing token prevent two identical effects sent by the current owner?

No. Both carry the current epoch. A stable effect ID or a conditional state transition still needs to handle retries. Authority and duplicate suppression answer separate questions.

> [!mistakes] Check the assumption
> Saving a checkpoint after an external effect leaves a replay window. Make the effect idempotent or coordinate the two writes explicitly.

### Change the requirement

Can six workers all own a partition in a group reading a single four-partition topic?

With ordinary exclusive assignment, at most four own partitions at once. Extra workers may provide spare capacity but cannot create additional partitions.

## Case 12 · A red hat outranks the right shoes

Someone searches for red shoe. The catalogue contains a heavily promoted red hat. If the service ranks before requiring both terms, the hat can use up one of the two visible slots. How should the query travel through the index?

Analyze text consistently at indexing and query time. In the worked example the analyzer splits lowercase text on spaces. For a Boolean AND, intersect posting lists before ranking. Within a shard a document ID is local, so use the pair of shard and local ID as the tie-break here.

```mermaid
flowchart LR
  A["Query terms"]:::blue --> B["Shard hits"]:::green
  B --> C["Global merge"]:::blue
```
Figure: Search shards in parallel and merge comparable scores with one tie-break.

| Shard and ID | Title | Score |
| --- | --- | --- |
| 0 and 0 | red shoe | 6 |
| 0 and 1 | red hat | 9 |
| 0 and 2 | red shoe | 8 |
| 1 and 1 | red shoe | 8 |

> [!worked] Which hits win, and why does the score of 9 disappear?
> The hat is missing shoe. The two matching documents with score 8 win. Our tie-break puts shard 0, document 2 before shard 1, document 1.

### Find the cost of deep pagination

Twelve shards each return their top 20 hits for page one. The coordinator receives at most 240 candidates. With an offset of 10,000 and page size 20, a basic offset plan can request 10,020 hits per shard, up to 120,240 candidates. Prefer a stable sort cursor for sequential browsing and decide whether the result set needs a consistent snapshot.

```pseudo
analyze terms using the index rules
intersect posting lists starting with a selective term
collect the best local candidates using a stable total order
merge and fetch the selected records
```

What can go wrong if two documents have equal scores and no stable tie-break?

Repeated requests can change the order, creating duplicates or omissions across page boundaries. Add a unique sort field. A stable field alone cannot freeze a changing index, so use a fixed view if the session requires it.

> [!mistakes] Check the assumption
> Requiring both words does not guarantee phrase order. A phrase query needs positions or another way to verify adjacency.

### Change the requirement

How many candidates reach the coordinator for ten shards and K equal to five?

At most 50 before the final merge, assuming one response per shard and no extra pagination window. Large offsets can increase this work dramatically.

## Design lab · Rebuild a suggestion index without losing events

A search service consumes two event partitions. A worker snapshots its ranking tables and stores resume positions 120 and 80. The next batch contains partition 0 offsets 120, 121 and 122 and partition 1 offsets 80 and 81. Completion arrives out of order. Track the earliest unfinished offset independently for each partition.

| Completed record | Resume P0 | Resume P1 |
|---|---|---|
| Start | 120 | 80 |
| P0 at 122 | 120 | 80 |
| P1 at 80 | 120 | 81 |
| P0 at 120 | 121 | 81 |
| P1 at 81 | 121 | 82 |
| P0 at 121 | 123 | 82 |

> [!worked] The worker crashes just before the last row. Which records could replay?
> Resume at 121 for partition 0 and 82 for partition 1 if those positions and the corresponding work were saved together. Offset 122 may repeat because 121 was still unfinished. Deduplicate by partition and offset, or rebuild a deterministic batch from a fixed input range.

### Keep the published view coherent

Build a new prefix snapshot away from serving traffic. Store the event cutoffs, scoring rule and normalization version with it. Validate known queries and publish a pointer to the complete generation. A partial rebuild can otherwise expose new popularity totals at a parent and yesterday’s suggestions at its children.

### Diagnose a ranking change

At hour 4, cab has 16 events from hour 1 and car has three events from hour 4. Their scores are 2 and 3. A replay that duplicates cab’s old batch raises its apparent score to 4 and incorrectly reverses the ranking. A steady total event rate will not expose this bug. Compare per-partition counts and the number of duplicates rejected during recovery.

## Key terms

- **Memtable** — Keep recent writes in a searchable memory structure.
- **SSTable** — Flush sorted data into immutable files.
- **Trie** — Follow one edge per prefix character.
- **Top K** — Precompute a short ranked list at selected prefix nodes.
- **Multi-leader** — Several sites accept local updates.
- **Conflict** — Concurrent writes need a decision tied to the data type.
- **Message ID** — Identify one send attempt across retries.
- **Sequence** — Order accepted messages within a conversation.
- **Coordination** — Use a shared authority to decide who may act.
- **Partition** — Treat one ordered log as the unit of consumption.
- **Inverted index** — Map each term to the documents containing it.
- **Shard** — Search a subset of the index independently.

## Interview questions

### How could a write-heavy store develop slow reads? {scenario}

If compaction falls behind, reads probe more runs. Check files consulted per read, compaction backlog and disk bandwidth before adding application workers.

### How would you stop slow network replies from replacing newer suggestions? {tricky}

Give each request a sequence number or compare its prefix with the current input. Render only the latest matching response. Cancel prior requests where useful.

### Would you merge two seat sales with the same approach? {basic}

No. Adding the counts would reveal overselling after the fact. Use a single authority for a seat or preallocate disjoint inventory rights before accepting disconnected sales.

### Can one very large group overload a partition? {scenario}

Yes. A strict room-wide order concentrates writes. Separate durable append from fan-out, shard delivery work and consider whether ordering by thread would meet the requirement.

### What happens when a consumer loses its assignment mid-batch? {tricky}

Stop starting work for revoked partitions and checkpoint only safely completed work while still authorized. A replacement can replay unfinished records. Guard the destination against stale or duplicate effects.

### A merchant saved a product and cannot find it yet. Which clocks do you inspect? {basic}

Compare the source commit time, indexing pipeline progress and the search refresh boundary. Check query analysis and filters before blaming refresh lag.

## Self-test · Follow one search through recovery

A customer searches for a new product, sends its link to a friend and sees the search suggestion appear only later. Which part of the system can be stale at each step?

| Symptom | Candidate cause | Evidence |
|---|---|---|
| Product page works | Source committed | Current product revision |
| Search misses it | Pipeline or refresh delay | Indexed revision and refresh |
| Suggestion absent | Snapshot or sample | Prefix generation and count |
| Friend receives it twice | Repeated delivery | Send ID and device cursor |

### Answer key

One successful source read establishes very little about the other views. Attach the same product revision to the indexing record and trace it to the search layer. Check when the prefix snapshot was published. A rare phrase may still be absent from a one-percent sample. Finally compare message IDs rather than text to distinguish two sends from one repeated delivery.

## Whiteboard drill · The missing suggestion

A new phrase has 50 genuine searches. A one-percent event sampler returns zero for that phrase. A dashboard claims that the ranking service has lost data. Decide whether this observation alone supports the claim, then design a test with a known answer.

### Separate the hypotheses

| Hypothesis | Probe | Expected evidence |
|---|---|---|
| No event selected | Inspect assigned buckets | No zero bucket |
| Delay in aggregation | Compare source and consumer | Growing offset gap |
| Missing trie node | Query a known snapshot | Correct count, no prefix |
| Wrong client result | Reorder responses | Older prefix wins |

### Calculate before escalating

The chance of zero selected searches is 0.99 raised to 50, about 60.5%. A zero count is unsurprising. In a test stream assign one event to bucket zero and give the remaining events nonzero buckets. That should produce an estimate of 100. Confirm the estimate reaches the intended generation before testing ranking.

> [!worked] The estimate is 100 but the word is absent from the first five results. Is that a failure?
> Check the other scores and the prefix. Five better candidates can legitimately displace the word. Also compare the decayed score at the query hour and the snapshot generation. A correct count does not guarantee a visible result.

> [!cheat]
> - Record a deletion until older copies can no longer surface.
> - Discount older observations to let recent demand matter.
> - Count acknowledgements within a defined replica set.
> - Remember the highest contiguous position a device has received.
> - Save the next position from which processing can safely resume.
> - Combine ranked candidates under a common ordering.
