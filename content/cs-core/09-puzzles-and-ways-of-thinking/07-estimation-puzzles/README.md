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

## Decompose an estimate into quantities

For a question such as “How many support requests arrive in a city each day?”, define the population and time window first. Estimate the number of residents, the fraction who use the service, and the average request rate per user, then multiply. Keep units attached: people × users/person × requests/user/day yields requests/day. Unit cancellation catches many accidental factors of a thousand.

Use ranges rather than pretending every input is known. If the city has between 1 and 2 million residents, 10–20 percent use the service, and each active user generates 0.1–0.3 requests daily, compute low and high scenarios. A midpoint can be useful, but the range shows which assumptions drive uncertainty. Round intermediate values to one significant digit unless precision is justified.

### Sanity-check with independent bounds

Check the result against a different decomposition. Estimate peak traffic from daily volume and a peak-to-average factor, or estimate requests per second from active users and average interaction interval. If the two methods differ by orders of magnitude, inspect the assumptions and units. An order-of-magnitude estimate should be plausible, not numerically precise.

For storage, multiply records per day by bytes per record and retention days, then add indexes, replication, and overhead as explicit factors. For bandwidth, multiply request rate by average payload size and account for protocol overhead. Name what the estimate excludes so the number is useful for capacity planning rather than mistaken for an exact bill.

### Communicate uncertainty and sensitivity

The largest uncertainty is often not every input equally. If request rate per user varies tenfold while population is known fairly well, spend effort refining the request-rate assumption. Sensitivity analysis changes one input at a time and shows how the output responds. This helps decide which measurement would improve the estimate most.

State a central estimate and a plausible range, then explain the dominant assumptions. If the estimate informs an operational decision, leave headroom for bursts and growth and verify it with production telemetry. Fermi reasoning is a way to structure a first approximation; measurement should replace guesses when the system exists.

### Estimate storage and bandwidth together

Suppose a service stores 2 million records, each averaging 2 KiB, and keeps 30 days. Raw storage is about `2,000,000 × 2 KiB × 30`, roughly 120 billion bytes or about 120 GB using decimal units. Add indexes, replicas, logs, and headroom explicitly; if there are three full copies and indexes add 50 percent, the rough requirement becomes about 540 GB. The arithmetic is approximate, but the assumptions are inspectable.

If the service receives 100 requests per second with 20 KiB responses, payload bandwidth is about 2 MB/s before protocol overhead. A 10× peak factor gives 20 MB/s. Compare this with network capacity and account for request traffic, retries, compression, and concurrent responses. Consistent units keep the estimate from silently mixing bits and bytes.

### Find the dominant uncertainty

If record size could range from 1 to 8 KiB, that uncertainty can change capacity by 8×. Refining whether there are 2 or 2.1 million records changes it by only 5 percent. Measure the uncertain factor with the greatest effect first. This is a practical use of sensitivity analysis: it guides which data to collect.

When estimates span a wide range, identify the decision threshold. If even the low estimate exceeds available capacity, action is clear. If the entire range is below capacity, further precision may not matter. If the range straddles the threshold, invest in measurement and plan a safety margin.

### Estimate peak from average with care

Daily average request rate is total daily requests divided by 86,400 seconds. If a service handles 8.64 million requests per day, the average is 100 requests per second. Real traffic is not uniform; a peak factor of 5 would suggest roughly 500 requests per second. Validate that factor from observed traffic by hour and event patterns rather than treating it as a universal constant.

For capacity, use Little's Law as a cross-check: concurrent requests equal arrival rate times average time in the system in a stable regime. At 500 requests per second and 200 ms average latency, about 100 requests are in flight. If a design can hold only 50, it must queue, reject, or reduce latency before it can sustain that rate.

### State what the estimate is for

An estimate for a prototype can use broad ranges. A procurement or safety decision needs measured inputs, confidence margins, and failure scenarios. Label units, time horizon, and whether the number represents average, peak, or sustained load. A numerically plausible answer is not useful if it answers a different capacity question.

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

## Next

Continue with [next track: CS Core overview](../../README/README.md).
