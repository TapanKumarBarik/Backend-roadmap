# Estimation Puzzles

A system design interview asks for rough daily request volume and storage growth before exact data is available.

<!-- hero: method -->

**Track 09: Puzzles and Ways of Thinking · Lecture 65 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Estimate transparently, keep units consistent, and expose uncertainty..
> - **Useful model:** This estimate assumes a steady request rate and decimal GB; it excludes replication, metadata, compression, and growth.
> - **Main risk:** Write the units beside each factor so incompatible quantities are visible.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** Estimate transparently, keep units consistent, and expose uncertainty.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/09-puzzles-and-ways-of-thinking/07-estimation-puzzles.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Estimate transparently, keep units consistent, and expose uncertainty..** Break a quantity into understandable factors, keep units attached, and estimate with round numbers.

## A concrete situation

A system design interview asks for rough daily request volume and storage growth before exact data is available. Break a quantity into understandable factors, keep units attached, and estimate with round numbers. For example, daily bytes ≈ requests/day × bytes/request. Check upper and lower bounds and identify the dominant uncertainty. A useful estimate is transparent and revisable, not a fake precise measurement.

```mermaid
flowchart TD
  A[Write quantity and units] --> B[Factor into estimates] --> C[Check bounds and sensitivity] --> D[Report rounded result]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const requestsPerSecond = 2000;
const secondsPerDay = 86400;
const bytesPerRequest = 1500;
const gbPerDay = requestsPerSecond * secondsPerDay * bytesPerRequest / 1e9;
console.log("decimal GB/day:", gbPerDay.toFixed(1));
```

Verified output:

```text
decimal GB/day: 259.2
```

For example, daily bytes ≈ requests/day × bytes/request. Check upper and lower bounds and identify the dominant uncertainty. A useful estimate is transparent and revisable, not a fake precise measurement.

> [!model]
> This estimate assumes a steady request rate and decimal GB; it excludes replication, metadata, compression, and growth.

> [!pitfall]
> **Common mistake:** Mixing seconds, minutes, and days can introduce large errors that plausible-looking arithmetic hides. Write the units beside each factor so incompatible quantities are visible.

## Applied design notes

### Keep units and uncertainty visible

At 2,000 requests per second, one day contains 2,000 * 86,400 = 172.8 million requests. At 1,500 bytes per request, payload volume is about 259.2 billion bytes, or 259 decimal GB per day. This excludes replication, metadata, indexes, compression, and retries. A three-copy policy would roughly triple raw replicated bytes before overhead.

The dominant uncertainty may be the request rate, average payload size, or retention period. Use low/base/high scenarios rather than presenting a single result as exact. If payload size doubles, storage doubles; if retention grows from 7 to 30 days, retained data grows by about 30/7. Round intermediate values only when the final precision does not matter. State whether GB is decimal or GiB is binary, and whether the figure represents ingest, compressed storage, or replicated capacity. Dimensional analysis catches mistakes before arithmetic does.

## Practice

**Scenario:** A system design interview asks for rough daily request volume and storage growth before exact data is available.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

This estimate assumes a steady request rate and decimal GB; it excludes replication, metadata, compression, and growth. State assumptions, write the units, show factorization, and identify the largest uncertainty.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **How do you make a back-of-the-envelope estimate easier to review?**
>
> State assumptions, write the units, show factorization, and identify the largest uncertainty.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. What should you do when the exact input is unknown?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. Use a reasonable range or scenario and show how the answer changes with the assumption.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Order of magnitude:** the central state or rule being studied here.
- **Invariant:** a condition that must remain true across every valid transition.
- **Interleaving:** the order in which concurrent actions take effect.

## Practice problems

1. Construct a minimal trace that demonstrates the failure described above.
2. Change one assumption and explain whether the rule still guarantees correctness.
3. Explain the tradeoff to a teammate in three sentences.

## Further reading & sources

- [OSTEP: Operating Systems—Three Easy Pieces](https://ocw.mit.edu/courses/6-042j-mathematics-for-computer-science-spring-2015/)
- [Track overview](../README.md)

## Next

Continue with [next track: CS Core overview](../../README/README.md).

# Supplementary Study Notes

## Make a capacity estimate easy to revise

Suppose a service receives 2,000 requests per second, stores 1,500 bytes per request, and retains seven days. Raw storage is `2,000 * 1,500 * 86,400 * 7`, about 1.81 TB in decimal units. If the average payload is 2,400 bytes instead, storage scales by 1.6 to about 2.90 TB. Three replicas multiply the stored bytes by three; a 60% compression ratio multiplies by 0.6. Keep these factors separate so a changed assumption is easy to update.

Distinguish decimal TB from binary TiB, and decide whether the estimate includes indexes, metadata, logs, replicas, and temporary rebuild space. Report a range when average payload or retention is uncertain. A useful estimate has a formula, units, assumptions, and one sensitivity check. Validate the result against an independent anchor, such as daily ingest volume or a known disk count, then measure the production distribution before treating the estimate as a capacity guarantee.

## Supplementary sensitivity exercise

Let R be requests per second, S bytes per request, and D retention days. Raw decimal storage is approximately R * 86,400 * S * D bytes. With 2,000 requests/s, 1,500 bytes, and 7 days, this is about 1.814 TB before overhead. If actual payloads average 2,400 bytes, storage rises by a factor of 1.6 to about 2.90 TB. If compression reduces stored payload to 60%, multiply by 0.6; if three replicas are required, multiply by three. Track each factor separately so an assumption can be changed without redoing the whole estimate.

For capacity planning, add indexes, metadata, replication, backups, and growth. For throughput, estimate peak rather than daily average rate. For memory, convert bytes per request multiplied by concurrent requests. Use decimal GB or binary GiB consistently, and show a range if the input is uncertain.

The purpose of a back-of-the-envelope estimate is to guide a design decision and reveal the dominant variable, not to predict an exact bill.

## Cheat Sheet

> [!cheatsheet]
> Estimation Puzzles — Master Cheat Sheet
>
> ### Core terms
> - Estimate transparently, keep units consistent, and expose uncertainty
>
> ### Rule to remember
> Estimate transparently, keep units consistent, and expose uncertainty.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
