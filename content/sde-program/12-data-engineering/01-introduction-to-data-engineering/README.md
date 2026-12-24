# Introduction to Data Engineering

<!-- hero: databases -->
**Track 12: Data Engineering · Lecture 147 of 182 · Day 167** · Prerequisites: [DBMS 4: SQL Queries](../../08-cs-fundamentals/04-dbms-4-sql-queries/README.md).

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/12-data-engineering/01-introduction-to-data-engineering.pdf) (10 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Batch.** Process a bounded set together, such as yesterday’s receipts.
> 2. **Stream.** Update results as events arrive.
> 3. **Idempotence.** Repeating a successful write leaves the same result.
> 4. **Watch for this.** An ID reused for a different amount needs investigation. A convenient MAX can hide a correction.
> 5. **Try it.** Check that two deliveries of payment A produce one contribution.

## Roadmap

A food delivery app shows 80 in sales. Finance sees 130. A driver lost signal after submitting payment A for 50 and the app sent A again. Payment B for 30 arrived once. Can both dashboards agree by breakfast?

After this lecture you will be able to do four things.

- Choose a processing cadence.
- Trace a duplicate payment.
- Separate event and receipt time.
- Reconcile accepted and rejected records.

> [!key] Build a payment pipeline that can handle retries and late arrivals without overstating sales.

## Full lessons and diagrams

- [Batch Processing: MapReduce, Spark, Airflow & Safe Reruns](../../../system-design/17-realtime-and-data/06-batch-processing/README.md)
- [Data Pipelines: ETL vs ELT, Lakehouse & Medallion Layers](../../../system-design/17-realtime-and-data/09-data-pipelines/README.md)
- [Stream Processing: Event Time, Windows & Watermarks](../../../system-design/17-realtime-and-data/07-stream-processing/README.md)

## A payment arrives twice

A data engineer defines how events travel from an application to an answer someone can trust. Keep the source payload, the event time and a receipt time. Validate the currency and payment ID, transform amounts to one unit and load a table with a unique payment key. This is extract, transform, load (ETL). With ELT you land the extracted records first and transform them in the destination.

![Only one copy of A reaches the daily total.](images/case.svg)

*Only one copy of A reaches the daily total.*

### By hand

| Arrival | Payment | Raw sum | Unique sum |
| --- | --- | --- | --- |
| 09:01 | A · 50 | 50 | 50 |
| 09:02 | B · 30 | 80 | 80 |
| 09:03 | A · 50 | 130 | 80 |

What if a new payment C is also for 50?

<details><summary>Check your reasoning</summary>

The correct total becomes 130. Removing duplicates by amount would silently delete a real sale. Use the payment ID and verify that retries agree on their payload.

</details>

### How it works

Dispatch wants a stream within seconds. Finance wants a closed daily batch it can rerun. Both should use the same identity rule. Define the reporting zone and an allowed delay, mark provisional totals and repair an affected day when late data arrives. One six-V checklist asks about volume (bytes), velocity (arrival rate), variety (formats), veracity (trust), variability (bursts) and value (the decision the data supports).

### Work through the SQL

Open `01.sql` in the [SQLite lab · ZIP](/downloads/data-engineering/sql-lab.zip). The example uses an inline set of identical retries. It assumes each ID has a single amount. Validate that assumption before counting.

```sql
WITH receipts(payment, amount) AS (
  VALUES ('A', 50), ('B', 30), ('A', 50)
), accepted AS (
  SELECT DISTINCT payment, amount FROM receipts
)
SELECT COUNT(*) AS payments, SUM(amount) AS total
FROM accepted;
```

<details><summary>Compare with the SQLite result</summary>

| payments | total |
| --- | --- |
| 2 | 80 |

</details>

### Check the logic in Python or JavaScript

Check that two deliveries of payment A produce one contribution.

````carousel

```python
payments = [("A", 50), ("B", 30), ("A", 50)]
seen = {}
for key, amount in payments:
    if key in seen and seen[key] != amount:
        raise ValueError("conflicting payment")
    seen[key] = amount
print(sum(seen.values()))
```

```text
80
```

<!-- slide -->

```javascript
const seen = new Map();
for (const [key, amount] of [["A", 50], ["B", 30], ["A", 50]]) {
  if (seen.has(key) && seen.get(key) !== amount) {
    throw Error("conflicting payment");
  }
  seen.set(key, amount);
}
console.log([...seen.values()].reduce((a, b) => a + b, 0));
```

```text
80
```

````

> [!pitfall] An ID reused for a different amount needs investigation. A convenient MAX can hide a correction.

## Practice

A 23:59 payment reaches the warehouse at 00:04. Which day changes?

<details><summary>Reveal the answer</summary>

For an event-time report, reopen the earlier day. Keep the later ingestion time to measure lateness and replace the earlier aggregate in one transaction.

</details>

## Project

Build a daily reconciliation report. Replay one batch twice, inject one malformed row and one late arrival. Demonstrate that a rerun leaves totals unchanged and that the rejected ID is recoverable.

## Interview questions

> [!interview] How do you detect a successful pipeline that lost rows?
> Compare distinct source IDs, accepted IDs and quarantined IDs at the same cutoff. Reconcile amounts per currency and alert on missing keys even when sums happen to match.

## Quiz

<details><summary>1. A daily invoice includes all events received by midnight. Which approach gives a reproducible total after a retry?</summary>

**Batch the closed interval and replace its result**

The cutoff fixes the input. Replacing the result avoids counting a second run twice.

</details>

<details><summary>2. A shop must combine JSON clicks, photos and a customer table. Which property causes the integration work?</summary>

**Variety**

Each representation needs its own parsing and validation rules, even at low traffic.

</details>

<details><summary>3. Which pipeline performs ETL in that order?</summary>

**Read orders, normalise currency, write clean rows**

In ETL the transformation happens before the load into the target. Transforming inside the target is ELT.

</details>

<details><summary>4. Events keep the same shape and daily rate. What changes when retention increases from one month to twelve?</summary>

**Stored volume**

More retained history raises the storage requirement even with steady throughput.

</details>

<details><summary>5. Which time determines the business day of a sale?</summary>

Use event time in the agreed reporting zone. Receipt time measures delivery delay.

</details>

<details><summary>6. What should happen to a payment ID with conflicting amounts?</summary>

Isolate the conflicting records and reconcile with the source before reporting either amount.

</details>

- [Data pipelines and reliable delivery](/practice/quiz/de-pipelines/)

## Glossary and cheat sheet

- **Batch** — Process a bounded set together, such as yesterday’s receipts.
- **Stream** — Update results as events arrive.
- **Idempotence** — Repeating a successful write leaves the same result.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Daily Active Users | Intermediate | [Solve it now](/practice/code/daily-active-users/) |
| Signup Funnel | Intermediate | [Solve it now](/practice/code/signup-funnel/) |
| Data pipelines and reliable delivery · 4 questions | Intermediate | [Take the quiz](/practice/quiz/de-pipelines/) |

## Go deeper on the site

- [Track 12 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Batch Processing: MapReduce, Spark, Airflow & Safe Reruns](../../../system-design/17-realtime-and-data/06-batch-processing/README.md).

## Next

Next: [SQL 1](../02-sql-1/README.md) · Track overview: [Track: Data Engineering](../README.md)
