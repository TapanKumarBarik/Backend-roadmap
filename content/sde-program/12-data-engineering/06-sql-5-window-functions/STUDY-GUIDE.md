# Analytical SQL and data modelling workbook
*Data engineering · Part 2 of 2*

> [!oneline] Trace window calculations, compare access paths and design a sales model that keeps customer history intact.

## How to work through the cases

Write down the grain of the output and predict the result in the table. Then use the second scenario in each case to test the design under a new constraint. The final lab combines the cases into a single interview problem. All sample records are fictional. Use the SQL lab on the track page to check the base cases.

## Case 06 · Rank people or pay bands

A manager wants the top three salaries in Sales. Two employees earn 9000. Should you return three people or everyone in the three highest distinct pay bands?

Start with employees in descending pay order within each department. ROW_NUMBER assigns a unique position. RANK gives ties the first position of the group and leaves a gap after it. DENSE_RANK counts distinct pay values. Add a hypothetical fifth salary of 8000 to make the gap visible.

```mermaid
flowchart LR
  A["Sort pay"]:::blue --> B["Mark peers"]:::green
  B --> C["Pick bands"]:::blue
```
Figure: Separate peer equality from deterministic display order.

| Pay | Row number | Rank | Dense rank |
| --- | --- | --- | --- |
| 15000 | 1 | 1 | 1 |
| 10000 | 2 | 2 | 2 |
| 9000 | 3 | 3 | 3 |
| 9000 | 4 | 3 | 3 |
| 8000 | 5 | 5 | 4 |

> [!worked] Which filter returns exactly three people if at least three exist?
> Use ROW_NUMBER with a stable ID as a tie-breaker and filter positions up to three in an outer query. Dense rank up to three returns four people here.

### A running total with two events at one instant

Credits of 20 and 30 land at the same recorded time, followed by 10 one minute later. A peer-inclusive running total gives 50, 50 and 60. A row-by-row frame with ascending event IDs gives 20, 50 and 60 if the 20 comes first. Both finish at 60. A test that checks only the ending balance cannot tell these definitions apart.

```pseudo
order events by recorded time and stable ID
balance starts at zero
for each event add its value and emit the new balance
```

Which answer belongs on an individual transaction statement?

Show one balance after each transaction in posting order. An event ID is a valid tie-breaker only if that ordering fits the ledger contract. A minute-level dashboard may instead group both credits.

> [!mistakes] Check the assumption
> Putting the employee ID in the DENSE_RANK ordering breaks salary ties. Use it only for a separate row number or final display sort.

### Change the requirement

A department pays 12, 12 and 9. What is the second highest salary?

DENSE_RANK gives 1, 1, 2 so the answer is 9. RANK gives 1, 1, 3 so there is no row at rank two.

## Case 07 · Seven days or seven rows

A seller wants sales for the previous seven complete calendar days. The report runs on 1 January. A quiet shop has only two recorded sale dates in December, so seven sales rows could reach months into history.

First choose a reporting zone. For dates already expressed in that zone the interval is 25 December through 31 December. Subtract seven days from the report date to get the lower boundary. Use the report date itself as the exclusive upper boundary. Compare the raw date column against both bounds.

```mermaid
flowchart LR
  A["Observed days"]:::blue --> B["Fill gaps"]:::green
  B --> C["Rolling sum"]:::blue
```
Figure: Generate missing calendar days before a row-based window.

| Comment date | Offset from 1 Jan | Include? |
| --- | --- | --- |
| 24 Dec | −8 days | No |
| 25 Dec | −7 days | Yes |
| 26 Dec | −6 days | Yes |
| 31 Dec | −1 day | Yes |
| 1 Jan | 0 days | No |

> [!worked] On 31 December what date does LAG return after grouping the included comments by day?
> 26 December. A window follows the rows you give it. To compare against 30 December, generate every day, left join counts and fill confirmed gaps with zero first.

### The warm-up interval

A chart begins on 1 March 2024 and displays seven-day totals including the displayed day. Its first window covers 24 through 29 February plus 1 March. Reading only March clips the first six totals. Build the daily input from the earlier date and trim only after computing the windows. For a local business day, determine each local midnight in the reporting zone before converting it to a timestamp.

```pseudo
read from first displayed day minus six days
build one record per calendar day
compute a seven-row trailing sum
emit only the requested display dates
```

Each warm-up day has 3 events and 1 March has 7. What does the chart show?

The correct first total is 25. A query that filters to March too early shows 7. The difference of 18 exactly matches the omitted warm-up activity.

> [!mistakes] Check the assumption
> An inclusive end at midnight admits the first event of the next period. Subtracting a second can miss fractional timestamps.

### Change the requirement

How would you compare the previous six complete months on 18 August?

Set the exclusive end to 1 August first. Subtract six months from that boundary to obtain 1 February. Include February through July.

## Case 08 · Read a job history in order

Mia joined as a sales rep and became a lead. Payroll wants the starting salary beside every job, plus the end of each period. A join to every earlier job would multiply the rows.

Order each employee’s records by start date. FIRST_VALUE reads the first pay in the frame. LEAD reads the next start, which is the current period’s exclusive end. The final row has no known successor. The jobs table makes employee and start date a unique pair.

```mermaid
flowchart LR
  A["First job"]:::blue --> B["Next start"]:::green
  B --> C["Valid period"]:::blue
```
Figure: A late historical record can split an existing interval.

| Employee | Start | Pay | Next start |
| --- | --- | --- | --- |
| 101 | 2010-05-01 | 7000 | 2017-02-01 |
| 101 | 2017-02-01 | 15000 | NULL |
| 107 | 2024-11-05 | 13000 | NULL |
| 109 | 2019-02-10 | 11000 | NULL |

> [!worked] Which pay applies on 1 February 2017?
> 15000. The previous interval excludes that boundary. Use start at or before the lookup date and end strictly after it, or a missing end.

### Backfill a missing promotion

A historical import inserts a job starting in June 2015 between the two known records for employee 101. The new row inherits the former end in February 2017. The 2010 row now ends in June 2015. Rebuilding only the new row leaves an overlap. Recalculate the affected employee’s ordered history and compare the previous and next boundaries before replacing it.

```pseudo
select all starts for the affected employee
reject duplicate effective starts
set each end to the next start
check that every bounded interval has positive length
```

When would the initial salary also change?

If the late record precedes the earliest known job, every displayed starting salary changes. In that case refreshing only adjacent rows cannot repair all the derived columns.

> [!mistakes] Check the assumption
> Filtering to recent jobs before FIRST_VALUE can turn the latest raise into a fictional starting salary.

### Change the requirement

How does NTILE(4) split ten rows?

Bucket sizes are 3, 3, 2 and 2. If equal pay must stay together, clarify whether distinct pay ranks would be a better policy.

## Case 09 · Prove the database can skip work

The monthly sales export slows down as history grows. The team proposes indexing every column. First isolate one request for product 2 in December and decide which records it should read.

Use a composite index on (product_id, sold). An equality on product selects a contiguous group. Two date bounds narrow that group. In a separate design with monthly date partitions, compare each partition’s bounds to the requested range before choosing how to read inside it.

```mermaid
flowchart LR
  A["Date bounds"]:::blue --> B["One month"]:::green
  B --> C["Product seek"]:::blue
```
Figure: Skipping partitions and seeking inside one partition are separate operations.

| Partition | Overlaps December? | Product 2 rows read as matches |
| --- | --- | --- |
| October | No | 0 |
| November | No | 0 |
| December | Yes | 2 |
| January | No | 0 |

> [!worked] Which two IDs survive and what is the revenue?
> IDs 3 and 4 contribute 80 and 60. The December total is 140. Product 2 also sold in October, outside the requested interval.

### Estimate the work before measuring it

Suppose 24 monthly partitions contain one million rows each. December has 2000 matching product rows. A full scan considers 24 million records. Pruning reduces that candidate population to a million. Within the retained month a selective index can locate a range of 2000 matching entries. These counts describe logical candidates. Cache residency, row width and random reads determine actual timing.

```pseudo
keep a partition if its start is before the query end
and its end is after the query start
seek product 2 inside each surviving partition
```

How many months overlap 15 December through 15 January, excluding the latter date?

Two. December and January overlap even though neither month lies entirely inside the requested interval. Test both boundary partitions with records on their first and last days.

> [!mistakes] Check the assumption
> Applying a formatting function to sold may prevent a normal range lookup. Compare the column directly with precomputed limits.

### Change the requirement

A report includes all products for December. Is the same index still ideal?

The leading product key is unconstrained. Compare a date-first index or a scan of the retained month. Measure on representative data before adding write overhead.

## Case 10 · Turn an interview prompt into a query

An interviewer asks for each buyer’s two best products. Ask whether best means revenue or units, whether ties count and whether repeat purchases should be combined. Here we use lifetime revenue and include ties.

Buyer 11 bought a bag for 100 and two cups for 80 and 60. Ranking the individual purchases puts the bag first. Combining sales by buyer and product puts the cup first. Compute the ranking only after producing those totals.

```mermaid
flowchart LR
  A["Event times"]:::blue --> B["New sessions"]:::green
  B --> C["Session IDs"]:::blue
```
Figure: Turn a gap rule into a cumulative count of session starts.

| Stage | Bag | Cup |
| --- | --- | --- |
| Raw sales | 100 | 80 and 60 |
| Grouped revenue | 100 | 140 |
| Dense rank | 2 | 1 |
| Returned? | Yes | Yes |

> [!worked] A lamp also earns 100. How many rows should this buyer get?
> Three. Cup occupies band one. Lamp and bag share band two. For exactly two rows use ROW_NUMBER and a documented tie-breaker instead.

### A second interview problem with a different window

Events arrive at 09:00, 09:10, 09:40 and 10:11 for one user. A session starts on the first event and after at least 30 minutes of inactivity. Successive gaps are 10, 30 and 31 minutes. The flags are 1, 0, 1, 1. Their running sum gives session IDs 1, 1, 2 and 3. A late event at 09:25 would bridge the middle gap.

```pseudo
order each user by time and event ID
mark first event or gap of at least 30 minutes
sum marks from the first row through this row
```

What changes if the wording says more than 30 minutes?

The original 09:40 event remains in session one. Only 10:11 opens another session. State the equality rule before coding because both interpretations agree on most examples.

> [!mistakes] Check the assumption
> LIMIT 2 at the end restricts the entire result. It cannot enforce a separate limit for each buyer.

### Change the requirement

A refund arrives as a negative sale. When should it affect rank?

For net revenue, include it in the correct product total before ranking. If the contract excludes nonpositive totals, apply HAVING after summing.

## Case 11 · Keep history when a buyer moves

Buyer 11 moves from Pune to Delhi on 1 December. A July bag purchase must remain in Pune. A report that joins all purchases to today’s customer profile rewrites history.

Draw a star with a sale at its centre and buyer, product and calendar dimensions around it. One row represents one sale ID in this lab. Keep the source buyer ID for reconciliation and resolve the version key during loading. Track changes with start-inclusive, end-exclusive dates.

```mermaid
flowchart LR
  A["Sale date"]:::blue --> B["Version key"]:::green
  B --> C["City total"]:::blue
```
Figure: Resolve the valid historical key before grouping revenue.

| Sale ID | Sold | Buyer version | City | Amount |
| --- | --- | --- | --- | --- |
| 2 | 1 Jul | 51 | Pune | 100 |
| 3 | 5 Dec | 52 | Delhi | 80 |
| 4 | 6 Dec | 52 | Delhi | 60 |

> [!worked] How much revenue belongs to each city?
> Pune receives 100 and Delhi receives 140. A join to the current row alone would give Delhi all 240. Joining both versions by buyer ID alone doubles the total.

### Reconcile both count and amount

A load of 100 sales worth 9000 still reports 9000 after a join. One sale of 80 disappeared because its dimension version was missing. Another sale of 80 matched two overlapping versions. Even the output row count remains 100. Group by the source sale ID, count matching version keys with a left join and inspect all counts other than one. This detects both errors before publication.

```pseudo
start from all source sale IDs
left join versions using buyer and event date
flag each ID with zero or multiple matching version keys
publish only after reconciliation
```

What if the move becomes effective midway through a day?

A date-only dimension cannot represent the change. Use effective timestamps and a declared reporting zone, or document that changes take effect at the next day boundary.

> [!mistakes] Check the assumption
> A current balance is a snapshot. Summing daily closing balances repeats the same money. Sum disjoint sales flows instead.

### Change the requirement

A delivery row gains packed, shipped and delivered timestamps. Should each update create another sale?

Use an accumulating snapshot at one row per shipment for milestones. Keep the sales measure on the original fact, especially when one sale ships in two boxes.

## Lab · Explain the monthly leaderboard

A shop shows the two highest revenue bands in each city for December. All dates use the same business zone. A buyer can move. Attribute each sale to the city effective at purchase and subtract refunds in the period in which they occur. A refund row already identifies its product and buyer. For this exercise it uses the buyer’s city at refund time.

| Sale | Day | Buyer | Product | Net |
|---|---|---|---|---|
| A | 30 Nov | 7 | Pen | 200 |
| B | 1 Dec | 7 | Cup | 80 |
| C | 5 Dec | 8 | Bag | 100 |
| D | 7 Dec | 7 | Cup | 60 |
| E | 15 Dec | 8 | Lamp | 100 |
| F | 16 Dec | 7 | Pen | 70 |
| G | 23 Dec | 8 | Bag | -10 |
| H | 1 Jan | 8 | Lamp | 500 |

Buyer 7 lives in Delhi until 16 December and moves to Pune at the beginning of that day. Buyer 8 stays in Delhi. Make a list of surviving IDs at each stage before looking at the answer.

### Tasks

1. Identify the exact date interval and expected partition count in a monthly store.
2. Resolve each retained event to one buyer version. Explain what happens on 16 December.
3. Compute per-product revenue before and after the refund. Assign dense ranks separately per city. Keep the first two bands.
4. Decide whether an index on buyer and event day helps a report across all buyers. Explain what evidence you would collect.
5. The refund is posted late. Specify the smallest reporting unit that must be recomputed.

### Worked reconciliation

The retained rows are B through G in the December partition. A and H sit outside the reporting period. F belongs to Pune because the new version includes its opening date. The remaining events belong to Delhi.

| City | Product | Before G | Final | Final rank |
|---|---|---|---|---|
| Delhi | Cup | 140 | 140 | 1 |
| Delhi | Lamp | 100 | 100 | 2 |
| Delhi | Bag | 100 | 90 | 3 |
| Pune | Pen | 70 | 70 | 1 |

Before G the report includes both Delhi products tied at 100. After G the bag drops out. Net revenue over all products is 400. The filtered leaderboard sums to 310. Reconcile the 90 difference to the excluded product before treating it as a data-quality incident.

A date partition can eliminate other months. A buyer-first lookup is less selective when all buyers qualify. Inspect the retained partitions, estimated and actual rows, sorting cost and total reads. If a late refund changes a previously displayed band, update the product aggregate and rerank the affected city for the month. A correction to the buyer history can affect both cities.

### Stretch problem · A gap in history

Suppose the old buyer version closes on 15 December and the new one starts on 17 December. A left join preserves F with a missing version. An inner join would remove 70 and make Pune disappear. Quarantine F, repair the historical boundary and rerun the affected month. A dashboard should indicate that reconciliation is pending until the repair finishes.

## Review · Performance and correctness

| Test | Expected observation |
|---|---|
| Add an equal second-place product | The output can grow by one |
| Duplicate a version interval | A single sale matches twice |
| Move H to midnight on 31 December | The lamp becomes Delhi’s leader |
| Remove every event on one date | A calendar series still has that date |
| Reverse the input order | The ranking stays the same |

For a timed interview, explain one counterexample before writing code. Finish by naming a correctness check, a plan check and one assumption the interviewer could change.

## Practice clinic · Debug window functions on paper

### Consecutive wins when game IDs have gaps

Ana’s recorded results are win, win, loss and win. The game IDs are 1, 2, 3 and 5. Bo has a loss and a draw. Find the longest run of wins in each player’s recorded games. An absent game ID has no result. A draw breaks a streak. Keep players with no wins.

| Player | Game | Result | Running breaks | Wins in group so far |
|---|---|---|---|---|
| Ana | 1 | W | 0 | 1 |
| Ana | 2 | W | 0 | 2 |
| Ana | 3 | L | 1 | 0 |
| Ana | 5 | W | 1 | 1 |
| Bo | 1 | L | 1 | 0 |
| Bo | 2 | D | 2 | 0 |

Increment a counter whenever a non-win occurs. Consecutive wins share that counter within a player. Group by both player and counter and count only wins. The largest count is two for Ana and zero for Bo. Removing losses before computing the counter merges Ana’s two runs into one fictional run of three.

```pseudo
per player in game order
  increment block on each loss or draw
per player and block
  count the wins
per player
  take the maximum count
```

### When missing IDs really do break a run

A stadium requires at least three consecutive numbered days with 100 or more visitors. High-traffic IDs are 2, 3, 4, 5, 7, 9 and 10. Here the absent day 8 matters. The first four days qualify and none of the others do.

| Day | Row number after filtering | Difference |
|---|---|---|
| 2 | 1 | 1 |
| 3 | 2 | 1 |
| 4 | 3 | 1 |
| 5 | 4 | 1 |
| 7 | 5 | 2 |
| 9 | 6 | 3 |
| 10 | 7 | 3 |

Subtract the row number from the day number. Within a consecutive run both increase by one, so their difference stays constant. Group the differences, keep groups with at least three members and return the original days in those groups. If the source has multiple entries per day, aggregate to the required daily measure before assigning row numbers.

> [!mistakes] Different meanings of consecutive
> A player’s next observed match and a stadium’s next calendar day have different rules for missing rows. Ask which sequence the business considers continuous.

### A late sale changes two reports

An order for 30 recorded on 3 March arrives on 6 March. The daily revenue report is grouped by sale date. A trailing seven-day report includes its displayed day. Identify every total that needs rebuilding and decide whether a monthly report requires a new month.

The 3 March daily value increases by 30. Every seven-day total ending from 3 through 9 March contains that day. Rebuild already published windows in that range and let later runs read the corrected base data. The March total changes once. A second delivery of the same order must leave all these values alone.

### A plan comparison you can reproduce

Open the lab’s plan script on a fresh database. Find the operation that reads sales and the one that orders the result. The first run can read the whole table and build a temporary sorting structure. After indexing product and date, the database can start inside the product’s key range and emit dates in order. Compare the actual sale IDs in both cases. If a different SQLite build chooses a scan on the tiny sample, describe that decision and test again using representative data before changing an application.

## Key terms

- **Window** — Calculate across related rows while retaining each input row.
- **Partition** — Restart a window calculation for each group of keys.
- **Half-open interval** — Include the start and exclude the next boundary.
- **LAG** — Read a preceding row in the chosen order.
- **CTE** — A named query scoped to one statement.
- **View** — A named query that other statements can read.
- **Plan** — The database’s chosen access and join operations.
- **Range scan** — Read a contiguous interval of ordered index keys.
- **Contract** — Specify output grain, period and tie policy before writing SQL.
- **Preaggregation** — Combine purchases at the buyer and product grain before ranking.
- **Fact** — One measurable event at a declared grain.
- **Dimension** — Descriptive context such as buyer, product or sale date.

## Interview questions

### Why filter a rank in an outer SELECT? {basic}

The window operates on the rows that survived WHERE and grouping. A derived table or common table expression lets the next query filter the calculated column.

### How can a rolling seven-day total be wrong even with ROWS 6 PRECEDING? {scenario}

Several events may share a day, or whole days may be absent. Aggregate per day, add missing dates, include the six warm-up days and filter the displayed period last.

### Is a window partition a storage partition? {tricky}

A window partition defines which rows take part in a calculation. A table partition physically separates subsets that the database may skip when reading.

### Why might a scan win even with a usable index? {basic}

If most rows qualify, many index lookups plus table fetches can cost more than a sequential pass. Check statistics, selectivity and actual work on realistic volumes.

### How would you solve a session question instead of a ranking question? {scenario}

Order events by user, time and ID. LAG finds the previous event. Mark the first event and qualifying gaps, then cumulative SUM of the flags gives a session number. Agree what happens at exactly 30 minutes.

### What should happen when an old sale arrives after the move? {tricky}

Use the sale date to resolve the historical version. Quarantine zero or multiple matches, repair missing or overlapping intervals and replay by sale ID.

> [!cheat]
> - Peer group — Rows equal on every window ordering expression are peers.
> - Calendar spine — A list with one row per date, including days without activity.
> - Index — An ordered access structure maintained when data changes.
> - Pruning — Skip partitions whose bounds cannot match the predicate.
> - Tie policy — Decide whether the limit counts rows or distinct scores.
> - Surrogate key — An internal identifier for one dimension row or version.
