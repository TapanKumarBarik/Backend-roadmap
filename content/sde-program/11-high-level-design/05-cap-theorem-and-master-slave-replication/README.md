# CAP Theorem and Master-Slave Replication

<!-- hero: hld -->
**Track 11: High-Level Design · Lecture 133 of 182 · Day 150** · Prerequisites: [Caching 3](../04-caching-3/README.md).

> **Shared workbook** [Scaling, caching and data choices · PDF](/notes/sde-program/11-high-level-design/01-hld-basics-and-consistent-hashing.pdf) · See case 05, “A successful update disappears on refresh”.

> [!sixty]
> 1. **Leader.** One writer orders changes for a replica group.
> 2. **Follower.** Apply the leader’s log and expose an applied position.
> 3. **Session guarantee.** Carry a minimum position after a successful write.
> 4. **Watch for this.** A timeout only tells the caller that a reply was late. It cannot establish whether the write committed.
> 5. **Try it.** Route an account read after write 42. Assume all positions belong to the same ordered log.

## Roadmap

A profile edit commits at log position 42. The next read reaches a follower at 40. The user sees the old name. Now imagine the link to the leader fails. Which guarantee can the application still keep?

After this lecture you will be able to do four things.

- Explain CAP and PACELC.
- Read a replication position.
- Route session reads.
- Handle a partition.

> [!key] A session can carry a minimum log position to avoid reading its own old data. A partition may force the service to wait, reroute or refuse the read.

## Full lessons and diagrams

- [Lesson 13: CAP Theorem](../../../system-design/01-core-fundamentals/13-cap-theorem/README.md)
- [Lesson 14: PACELC Theorem](../../../system-design/01-core-fundamentals/14-pacelc-theorem/README.md)
- [Lesson 19: Leader-Follower Replication — Sync vs Async, Lag & Failover](../../../system-design/04-databases/19-leader-follower-replication/README.md)

## A successful update disappears on refresh

The older term in the title refers to leader–follower replication. A leader accepts changes, and followers apply them, possibly later. With asynchronous replication a successful write can be visible at the leader while still missing on a follower. An acknowledged write can even be lost during an unsafe failover.

![Position 42 satisfies the session fence in this log.](images/case.svg)

*Position 42 satisfies the session fence in this log.*

### By hand

| Applied | Leader up | Action |
| --- | --- | --- |
| 40 | Yes | Read leader |
| 41 | No | Wait or retry |
| 42 | No | Read follower |

Does position 42 prove the follower has the latest value in the world?

<details><summary>Check your reasoning</summary>

No. It proves this session’s update is included in the assumed log. Someone else may already have committed position 43. Read-your-writes is weaker than linearizability.

</details>

### How it works

CAP concerns a network partition. Requiring every read to reflect all completed writes can force an isolated replica to wait or refuse a request. Serving every request locally may return incompatible histories. PACELC adds the everyday decision about latency versus consistency when the network is healthy. Waiting for remote confirmation costs time even without a partition.

### Run the example

Route an account read after write 42. Assume all positions belong to the same ordered log.

````carousel

```python
required = 42
for applied, leader_up in [(40, True), (41, False), (42, False)]:
    route = "follower" if applied >= required else "leader" if leader_up else "retry"
    print(applied, route)
```

```text
40 leader
41 retry
42 follower
```

<!-- slide -->

```javascript
const required = 42;
for (const [applied, leaderUp] of [[40, true], [41, false], [42, false]]) {
  const route = applied >= required ? "follower" : leaderUp ? "leader" : "retry";
  console.log(applied, route);
}
```

```text
40 leader
41 retry
42 follower
```

````

> [!pitfall] A timeout only tells the caller that a reply was late. It cannot establish whether the write committed.

## Practice

Would a majority write and a read from any single replica guarantee freshness with three replicas?

<details><summary>Reveal the answer</summary>

No. Two replicas can acknowledge while the third lags. A read from that third replica can still return the previous value.

</details>

## Project

Add a session token to a profile update response. Trace a lagging read, a successful catch-up and a leader outage. Define the user-visible response when the deadline expires.

## Interview questions

> [!interview] How would you keep an old leader from accepting writes after failover?
> Require an authority that advances an epoch and a write path that rejects obsolete epochs. A former leader that resumes after a pause should be unable to commit using its old authority.

## Quiz

- [CAP theorem and consistency models](/practice/quiz/cap-and-consistency-models/)
- [PACELC Theorem: Latency vs. Consistency](/practice/quiz/pacelc-theorem-latency-vs-consistency/)

## Glossary and cheat sheet

- **Leader** — One writer orders changes for a replica group.
- **Follower** — Apply the leader’s log and expose an applied position.
- **Session guarantee** — Carry a minimum position after a successful write.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| A Store With Snapshots That Never Change | Intermediate | [Solve it now](/practice/code/py-versioned-store/) |
| MVCC Snapshot Isolation Tuple Visibility | Advanced | [Solve it now](/practice/code/mvcc-tuple-visibility/) |

## Go deeper on the site

- [Track 11 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Lesson 13: CAP Theorem](../../../system-design/01-core-fundamentals/13-cap-theorem/README.md).

## Next

Previous: [Caching 3](../04-caching-3/README.md) · Next: [SQL vs NoSQL](../06-sql-vs-nosql/README.md) · Track overview: [Track: High-Level Design](../README.md)
