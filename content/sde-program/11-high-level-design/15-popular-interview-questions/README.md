# Popular Interview Questions

<!-- hero: hld -->
**Track 11: High-Level Design · Lecture 143 of 182 · Day 163** · Prerequisites: [Case Study: Design Uber](../14-case-study-design-uber/README.md).

> **Shared workbook** [Location, delivery and reservations · PDF](/notes/sde-program/11-high-level-design/13-s3-and-quadtrees.pdf) · See case 15, “Defend a rate limit at the whiteboard”.

> [!sixty]
> 1. **Scope.** Choose the identity, operation and enforcement location.
> 2. **Window.** Specify exactly which timestamps count.
> 3. **Overload.** Decide how callers learn when to retry.
> 4. **Watch for this.** A process-local limit multiplies with the worker count if the same user can reach every worker.
> 5. **Try it.** Limit each user to two accepted requests in the last ten seconds. The left boundary is open.

## Roadmap

An interviewer asks for a rate limiter. Before picking a data structure, ask whether the limit applies per account, per API route or across the entire fleet. A requirement of two requests every ten seconds has several possible meanings.

After this lecture you will be able to do four things.

- Clarify the requested limit.
- Trace a sliding window.
- Estimate memory.
- Choose an enforcement point.

> [!key] A rate limit needs an identity, a time interval and an atomic admission decision. Test the exact boundary before choosing a distributed implementation.

## Full lessons and diagrams

- [Rate Limiter: Full System Design Mock Interview, All 9 Steps](../../../system-design/22-interview-design-problems/02-rate-limiter/README.md)
- [Lesson 12: Rate Limiting Algorithms — Token Bucket vs Sliding Window vs Fixed Window](../../../system-design/03-api-design/12-rate-limiting-algorithms/README.md)
- [Capacity Estimation in System Design Interviews: Numbers That Matter](../../../system-design/21-interview-framework/05-capacity-estimation-in-system-design-interviews/README.md)

## Defend a rate limit at the whiteboard

Use a rolling limit of two accepted requests per account in the last ten seconds. At time t keep timestamps greater than t − 10 and at most t. Ignore denied attempts. Compare a fixed window that could allow two requests just before a boundary and two just after it.

![The timestamp at zero has left the window. A new request now fits.](images/case.svg)

*The timestamp at zero has left the window. A new request now fits.*

### By hand

| Second | User | Decision |
| --- | --- | --- |
| 0 | A | Allow |
| 1 | A | Allow |
| 2 | A | Wait |
| 2 | B | Allow |
| 10 | A | Allow |

Why is A accepted at 10 and why does B get its own allowance?

<details><summary>Check your reasoning</summary>

Time 0 lies exactly on the excluded lower boundary. Time 1 is still counted. The decision for B uses a different key.

</details>

### How it works

The example filters a small list. A deque removes expired entries in amortized constant time per accepted timestamp. A token bucket instead saves unused capacity up to a ceiling and permits controlled bursts. Across servers, make expiry, counting and admission one atomic operation for each key or explicitly allow bounded overshoot.

### Run the example

Limit each user to two accepted requests in the last ten seconds. The left boundary is open.

````carousel

```python
history = {}
for t, user in [(0, "A"), (1, "A"), (2, "A"), (2, "B"), (10, "A")]:
    recent = [s for s in history.get(user, []) if s > t - 10]
    ok = len(recent) < 2
    if ok:
        recent.append(t)
    history[user] = recent
    print(t, user, "allow" if ok else "wait")
```

```text
0 A allow
1 A allow
2 A wait
2 B allow
10 A allow
```

<!-- slide -->

```javascript
const history = new Map();
for (const [t, user] of [[0, "A"], [1, "A"], [2, "A"], [2, "B"], [10, "A"]]) {
  const recent = (history.get(user) ?? []).filter(s => s > t - 10);
  const ok = recent.length < 2;
  if (ok) recent.push(t);
  history.set(user, recent);
  console.log(t, user, ok ? "allow" : "wait");
}
```

```text
0 A allow
1 A allow
2 A wait
2 B allow
10 A allow
```

````

> [!pitfall] A process-local limit multiplies with the worker count if the same user can reach every worker.

## Practice

If the first denial occurs at second 2, how long should A wait?

<details><summary>Reveal the answer</summary>

Eight seconds, until the first accepted timestamp expires at second 10, assuming no intervening accepted traffic.

</details>

## Project

Estimate raw timestamp bytes for one million active keys with at most 20 eight-byte timestamps each. Compare that estimate with a token bucket and list the overheads missing from both.

## Interview questions

> [!interview] What other questions should a candidate expect?
> Explain how many active keys fit in memory, what happens if the limiter store fails, how to handle one extremely hot tenant and which rejection metrics distinguish abuse from an accidental configuration change.

## Quiz

- [Rate Limiter: Full System Design](/practice/quiz/sdp-rate-limiter/)
- [Rate Limiting Algorithms](/practice/quiz/api-design-rate-limiting-algorithms/)

## Glossary and cheat sheet

- **Scope** — Choose the identity, operation and enforcement location.
- **Window** — Specify exactly which timestamps count.
- **Overload** — Decide how callers learn when to retry.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Sliding Window Rate Limiter | Intermediate | [Solve it now](/practice/code/sliding-window-rate-limiter/) |
| Token Bucket Rate Limiter | Intermediate | [Solve it now](/practice/code/token-bucket-rate-limiter/) |
| Per-Key Token Buckets with Retry-After and Cleanup | Advanced | [Solve it now](/practice/code/keyed-bucket-retry-after/) |

## Go deeper on the site

- [Track 11 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Rate Limiter: Full System Design Mock Interview, All 9 Steps](../../../system-design/22-interview-design-problems/02-rate-limiter/README.md).

## Next

Previous: [Case Study: Design Uber](../14-case-study-design-uber/README.md) · Next: [Case Study: Design Hotstar](../16-case-study-design-hotstar/README.md) · Track overview: [Track: High-Level Design](../README.md)
