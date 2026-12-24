# Data pipelines and everyday SQL workbook
*Data engineering · Part 1 of 2*

> [!oneline] Follow a payment from ingestion to a verified total. Learn how to preserve missing rows, filter records and reconcile payroll.

## How to work through the cases

Write down the grain of the output and predict the result in the table. Then use the second scenario in each case to test the design under a new constraint. The final lab combines the cases into a single interview problem. All sample records are fictional. Use the SQL lab on the track page to check the base cases.

## Case 01 · A payment arrives twice

A food delivery app shows 80 in sales. Finance sees 130. A driver lost signal after submitting payment A for 50 and the app sent A again. Payment B for 30 arrived once. Can both dashboards agree by breakfast?

A data engineer defines how events travel from an application to an answer someone can trust. Keep the source payload, the event time and a receipt time. Validate the currency and payment ID, transform amounts to one unit and load a table with a unique payment key. This is extract, transform, load (ETL). With ELT you land the extracted records first and transform them in the destination.

```mermaid
flowchart LR
  A["Raw log"]:::blue --> B["Validate ID"]:::green
  B --> C["Daily ledger"]:::blue
```
Figure: Store each attempt so a rejected record can be traced back to its source.

| Arrival | Payment | Raw sum | Unique sum |
| --- | --- | --- | --- |
| 09:01 | A · 50 | 50 | 50 |
| 09:02 | B · 30 | 80 | 80 |
| 09:03 | A · 50 | 130 | 80 |

> [!worked] What if a new payment C is also for 50?
> The correct total becomes 130. Removing duplicates by amount would silently delete a real sale. Use the payment ID and verify that retries agree on their payload.

### Recovery after a partial write

Imagine an import of 1,000 receipts in chunks of 100. The worker saves its sixth chunk, then fails before recording progress. On restart it reads from record 501. Appending all remaining records would create 1,100 rows. Atomic checkpoints can prevent the gap, but a unique receipt ID with consistent conflict handling also makes a replay safe. Check totals by currency because a combined number across currencies has no useful unit.

```pseudo
begin transaction
  insert unseen IDs, flag inconsistent payloads
  save the checkpoint for the completed chunk
commit both changes
```

How many records are reread and how many should be inserted?

The worker reads 500 records, of which 100 are repeats. It should insert 400. Check that the final accepted count is 1,000 before publishing the day.

> [!mistakes] Check the assumption
> An ID reused for a different amount needs investigation. A convenient MAX can hide a correction.

### Change the requirement

A 23:59 payment reaches the warehouse at 00:04. Which day changes?

For an event-time report, reopen the earlier day. Keep the later ingestion time to measure lateness and replace the earlier aggregate in one transaction.

## Case 02 · A payroll export for Seattle

Payroll asks for active employees based in Seattle, with names in capitals and salaries grouped into two bands. An earlier export included a former employee. Start by defining exactly who belongs.

Read the query from the input outwards. Start with employees, retain rows with no end date, then ask whether the department ID is in the set returned by the Seattle query. Compute the labels only for the remaining rows. UPPER changes the display value without rewriting the stored name.

```mermaid
flowchart LR
  A["Roster"]:::blue --> B["Eligible IDs"]:::green
  B --> C["Pay band"]:::blue
```
Figure: Compute the label only after the eligibility test.

| ID | Department | Salary | Decision |
| --- | --- | --- | --- |
| 101 | 1 · Seattle | 15000 | upper |
| 102 | 1 · Seattle | 9000 | standard |
| 103 | 1 · Seattle | 10000 | upper |
| 105 | 2 · Paris | 12000 | exclude |
| 110 | missing | 7000 | exclude |

> [!worked] What happens at exactly 10000?
> The inclusive comparison puts Bo in the upper band. Using a strict greater-than sign moves that boundary employee.

### When a missing salary becomes a misleading label

A new hire has a team and no salary on file. In a two-branch expression the comparison to 10000 is unknown, so the ELSE branch would report a standard salary. Add a missing-data branch first. To monitor payroll quality, publish the number of unknown salaries alongside the average. Counting all eligible employees in the denominator would silently turn missing amounts into zeros.

```pseudo
if salary is missing   return pending
if salary >= 12000     return senior
if salary >= 9000      return middle
return entry
```

Two known amounts are 8000 and 12000. A third is missing. What do you publish?

Report mean known salary 10000, two known out of three eligible, and one pending. Dividing 20000 by three answers a different question.

> [!mistakes] Check the assumption
> A comparison with NULL evaluates to unknown. Test missing end dates with IS NULL.

### Change the requirement

Seattle now wants three bands with thresholds of 9000 and 12000. Which branch comes first?

Check salary at least 12000 first, then at least 9000, then the remaining salaries. Otherwise the first test consumes the highest salaries as well.

## Case 03 · Find the right teammates

Fay has employee ID 107. The support desk needs colleagues on her team who work in Seattle and have a role beginning with Lead. There are several teams in Seattle.

Resolve Fay’s department first. The unique employee ID makes the lookup scalar. Join each candidate to its department by ID to obtain the city, then apply all the filters with AND. Using the city alone also returns the Sales team.

```mermaid
flowchart LR
  A["Employee ID"]:::blue --> B["Team ID"]:::green
  B --> C["Role match"]:::blue
```
Figure: Use independent checks for identity and membership.

| Candidate | Same team? | Lead prefix? | Keep? |
| --- | --- | --- | --- |
| 101 · Sales Lead | No | No | No |
| 107 · Engineer | Yes | No | No |
| 108 · Lead | Yes | Yes | Yes |

> [!worked] Would the pattern %Lead% include Sales Lead?
> Yes. That pattern accepts the word anywhere. The team condition still excludes employee 101.

### A counterexample for negative membership

Departments have IDs 1, 2 and 3. Employees reference 1 and a missing value. Asking whether 2 is outside that list amounts to checking both that 2 differs from 1 and that 2 differs from the unknown value. The latter is unknown, so the row is lost. An existence test asks a simpler question for each department. Does any staff record prove a match?

```pseudo
for each department
  matching rows = staff with the same known team ID
  if matching rows is empty, emit department
```

Which departments should remain and which input needs attention?

Keep 2 and 3. Separately surface the unassigned staff record. An empty-team report and an assignment-quality report answer different questions.

> [!mistakes] Check the assumption
> A single NULL in a NOT IN list can make nonmatching comparisons unknown. Use a correlated NOT EXISTS to test absence.

### Change the requirement

Return every department with no employees, even if a staff row has a missing team.

Start with departments d. Keep a department when NOT EXISTS (SELECT 1 FROM employees e WHERE e.dept_id = d.dept_id). Research survives.

## Case 04 · Keep the employees without a bonus

Finance wants every Sales employee, their manager and any bonus below 1000. Large bonuses must be hidden and employees without a qualifying payment must stay on the roster.

Use employees twice. The employee alias supplies manager_id and the manager alias supplies the corresponding name. A left join preserves Mia, who has no manager. The bonus subquery exposes only eligible payments. A missing result means there is no eligible payment, which differs from a recorded zero.

```mermaid
flowchart LR
  A["One employee"]:::blue --> B["Two jobs"]:::green
  B --> C["Six pairs"]:::blue
```
Figure: Joining two independent histories can multiply amounts.

| Employee | Manager | Stored bonus | Displayed |
| --- | --- | --- | --- |
| Mia | none | 1000 | NULL |
| Ari | Mia | 400 | 400 |
| Bo | Mia | none | NULL |
| Cy | Mia | 2000 | NULL |

> [!worked] If the bonus limit moves to the outer WHERE clause, who survives?
> Only Ari. Bo’s missing value fails the comparison, and Mia and Cy have values outside the limit.

### Trace the fan-out before attempting a fix

Ari has two job records and three bonus payments of 200, 200 and 300. Joining each history to the employee produces six rows. The sum becomes 1400. A distinct sum returns 500 because it drops the legitimate repeated 200. Neither is the requested 700. Group payments by employee and select the single job effective on the reporting date before you combine them.

```pseudo
job now = one valid job per employee at cutoff
bonus total = sum all qualifying payments per employee
roster = staff left joined to both summaries
```

What if two current job records cover the cutoff?

Report an overlapping interval. Choosing an arbitrary record would hide invalid history. If concurrent roles are valid, revise the grain or define an allocation rule.

> [!mistakes] Check the assumption
> A left join preserves a left row at least once. Two matching payments still produce two output rows.

### Change the requirement

What if the report should exclude people who received a large bonus but retain people with no bonus?

Join all bonuses first. Then keep rows where the bonus is below 1000 or the matched bonus key is missing. That returns Ari and Bo.

## Case 05 · Count people, including empty teams

A staffing report shows one person in Research even though the department has no hires. The query counted the placeholder created by a left join.

Start from the departments list so empty teams survive. Put the active employment condition in ON. A department containing only former staff also needs a placeholder. Count a required employee key, then compute payroll and replace an empty sum with zero for this report.

```mermaid
flowchart LR
  A["Line items"]:::blue --> B["Team totals"]:::green
  B --> C["Company mean"]:::blue
```
Figure: Carry sums and counts together when rolling up a mean.

| Department | Joined rows | Active IDs | Payroll |
| --- | --- | --- | --- |
| Sales | 4 | 4 | 43000 |
| Human Resources | 1 | 1 | 8000 |
| Data | 2 | 2 | 28000 |
| Research | 1 | 0 | 0 |
| Finance | 1 | 1 | 11000 |

> [!worked] Which departments meet a minimum of two active employees?
> Sales and Data. HAVING COUNT(e.id) >= 2 selects them after grouping.

### Build totals that survive a second aggregation

A second office reports 20000 for one worker. The original payroll is 90000 for eight. Averaging the two office means returns 15625. A worker-weighted mean instead divides 110000 by nine, about 12222.22. Preserve the amount and known count as independent measures so the next report can combine them. Round when presenting the final ratio.

```pseudo
total = sum of office totals
known = sum of known salary counts
mean = total / known when known is positive
```

What if the second office has no known amounts?

Its contribution is zero to both numerator and denominator. The first office still determines the combined mean. If neither office reports amounts the mean is undefined.

> [!mistakes] Check the assumption
> COUNT(*) includes the placeholder row. COUNT(e.id) ignores its NULL key.

### Change the requirement

What is the active company mean in the table?

The total is 90000 across eight active staff, or 11250. Exclude missing salaries from both numerator and denominator when calculating a mean of known values.

## Lab · Reconcile a shop’s closing report

A shop pays one daily bonus per qualifying worker. The till emits receipt ID, worker, amount and payment state. A receipt can arrive twice after a network retry. A refund is a new negative event. Calculate settled revenue per active employee for Tuesday. Include people who made no sales. A worker qualifies when revenue reaches 100. Reject conflicting copies and report unassigned sales separately.

| ID | Worker | Amount | State |
|---|---|---|---|
| A | Jo | 80 | settled |
| A | Jo | 80 | settled |
| B | Jo | 40 | settled |
| C | Lia | 110 | settled |
| D | Lia | -20 | settled |
| E | Ken | 50 | pending |
| F | missing | 25 | settled |

### Write your intermediate tables

1. Mark every row that can enter the daily ledger. State the retry key and decide how to handle unassigned amounts.
2. Produce one row for each active worker. Jo, Lia, Ken and Asha are active. Asha has no receipts. Preserve the distinction between a pending transaction and no activity.
3. Sort by revenue, breaking ties by worker name. Report the number of qualifiers, sum of assigned revenue and total settled amount.
4. Assume two shifts are recorded for Jo. Predict the effect of joining shifts before summing receipts.

### Worked reconciliation

Seven incoming rows become six unique IDs. E is pending, leaving five settled events. F contributes to the shop ledger but awaits assignment. Workers account for four settled events.

| Worker | Settled count | Revenue | Qualifies |
|---|---|---|---|
| Jo | 2 | 120 | yes |
| Lia | 2 | 90 | no |
| Asha | 0 | 0 | no |
| Ken | 0 | 0 | no |

One person qualifies. The assigned sum is 210 and the settled ledger is 235. Show 25 awaiting assignment in the report. Carry a separate pending count if the supervisor needs to distinguish Ken from Asha. Joining both of Jo’s shifts to both settled receipts produces four matches and adds an erroneous 120. Use an existence test for shift eligibility or a single summary per worker.

### Failure drill

The next morning a second B appears for 45. Treat the changed amount as a conflict. If the source confirms 45 as a replacement, adjust Jo’s revenue to 125 and publish revision two with shop total 240. Replaying the corrected batch should produce the same revision contents. If the source instead confirms a separate sale, require a separate ID and keep both records.

## Review · Choose the smallest counterexample

| Proposed shortcut | Test input | Evidence of failure |
|---|---|---|
| Deduplicate by amount | Two receipts for 80 | One real sale vanishes |
| Filter after a left join | Only pending receipts | A worker can vanish |
| Join by display name | Two people named Jo | Receipts cross workers |
| Average team averages | Teams of one and eight | Workers get unequal weights |
| Count every joined row | Asha, no events | One fictional sale |

Write a regression test for each shortcut. Check keys as well as totals. A report can balance even when two workers have traded places.

## Practice clinic · Three ways a correct-looking report fails

### Film reviews with unequal vote counts

One row is a score and its weight. Blue Night has a score of 10 with weight 2 and a score of 5 with weight 1. Last Train has a score of 4 with weight 4 and a score of 8 with weight 1. A third film has a single score of 9 with zero weight. Rank the films by their weighted mean. Decide what should happen when the denominator is zero.

| Film | Weighted points | Total weight | Display |
|---|---|---|---|
| Blue Night | 20 + 5 | 3 | 8.33 |
| Last Train | 16 + 8 | 5 | 4.80 |
| Night Shift | 0 | 0 | unranked |

The unweighted means would be 7.5 and 6.0. Those figures treat every summary row as equally influential. Keep the numerator in decimal arithmetic so integer division cannot truncate the answer. Use unrounded values to decide ties and round once at display time. If a row has no score, either reject it or omit both its points and its weight.

```pseudo
for each film with valid votes
  points = sum of score times weight
  denominator = sum of weight
  emit points divided by denominator if positive weight
```

> [!worked] Merge two review batches
> A second batch contributes 15 weighted points and a total weight of 3 for Blue Night. The combined value is 40 divided by 6, or 6.67. Carrying rounded summary values forward can change the result.

### Two companies make the same best offer

Student 1 has offers of 50 from North and 55 from West. Student 2 has offers of 40 from West and 40 from East. Find one employer per student. Break a tie by ascending employer name. Predict what happens when you join a maximum package back to the original offers using the package alone.

| Student | Maximum | Matches on student and maximum | Winner |
|---|---|---|---|
| 1 | 55 | West | West |
| 2 | 40 | East, West | East |

Joining by the package alone can also match another student who received 40. Joining on both student and package removes that error but still returns both tied companies. Apply the final tie rule only among matching offers. Taking the first company alphabetically across all offers for student 1 would incorrectly select North.

### An advert exactly on the boundary

A viewer watches consecutive sessions from minute 10 to 20 and 20 to 25. An advert appears at minute 20. Find sessions with no adverts. Work from the session list and ask whether any advert for the same viewer falls inside the session. Keep a session exactly when no such match exists.

```mermaid
flowchart LR
  A["10 to 20"]:::blue --> B["Ad at 20"]:::green
  B --> C["20 to 25"]:::blue
```
Figure: Only the second session contains the advert.

Using inclusive ends makes both sessions appear to contain the same advert. Comparing times without the viewer key can assign another viewer’s advert. Joining all matching adverts and then counting rows can inflate the session count. Test a second advert in the same session and another viewer watching at the same time.

### Checklist for the practice editor

Before running the query, write one sentence describing a row in the result. Name the key and predict the output for one tricky case. After checking the main sample, change just one fact. Add a zero weight, give a different student the same package or move an advert to the next minute. Explain which row should change and which rows should remain exactly the same.

## Key terms

- **Batch** — Process a bounded set together, such as yesterday’s receipts.
- **Stream** — Update results as events arrive.
- **Projection** — SELECT chooses columns and expressions.
- **Predicate** — WHERE keeps only rows for which the condition is true.
- **Subquery** — An inner SELECT supplies a value or set.
- **LIKE** — A percent sign matches any sequence and an underscore matches one character.
- **Inner join** — Keep matching pairs.
- **Left join** — Keep every left row, filling missing right columns with NULL.
- **Grain** — The meaning of one output row.
- **GROUP BY** — Collect rows with equal grouping keys.

## Interview questions

### How do you detect a successful pipeline that lost rows? {scenario}

Compare distinct source IDs, accepted IDs and quarantined IDs at the same cutoff. Reconcile amounts per currency and alert on missing keys even when sums happen to match.

### When would a join be clearer than IN? {tricky}

Use a join if the export needs department names too. Verify that the lookup has one row per department so the join keeps one row per employee.

### Why look up an employee by ID instead of name? {basic}

Names can collide or change. A unique ID bounds the scalar lookup to one row and gives a clear missing-record case.

### How do you spot accidental row multiplication? {scenario}

Compare counts before and after the join, then group by the expected key and inspect groups with more than one result. Trace one key through both inputs.

### When does COUNT(DISTINCT employee_id) fail to fix the dashboard? {tricky}

It can repair headcount while duplicated bonus or job rows still inflate payroll. Aggregate each input to one row per employee before combining measures.

## SQL reference · From question to result

| If the question asks for | Start with | Check this boundary |
|---|---|---|
| A displayed label | CASE | Overlapping rules and missing input |
| Membership in a list | IN | Repeated lookup values |
| People with no record | NOT EXISTS | Missing keys inside the lookup |
| Only matched pairs | INNER JOIN | More than one match |
| Every person, even unmatched | LEFT JOIN | Filters on optional columns |
| One row per team | GROUP BY | Two teams sharing a name |
| Groups over a threshold | HAVING | Equality at the threshold |
| A stable top three | ORDER BY and LIMIT | Tied values at third place |

### Read a grouped query in logical order

```mermaid
flowchart LR
  A["Join inputs"]:::blue --> B["Filter rows"]:::green
  B --> C["Group"]:::blue
  C --> D["Filter groups"]:::green
```
Figure: A logical reading order for the report. The optimiser can choose a different physical execution order.

Then compute the output expressions, sort and apply the limit. Look for the first unexpected count. Sorting cannot repair duplicate rows from a join.

### Numbers to remember from the lab

| Checkpoint | Expected result |
|---|---|
| Distinct A and B payments | 2 payments worth 80 |
| Active Sales employees | 4 people worth 43000 |
| Sales plus Data | 6 people worth 71000 |
| Research after a left join | 1 joined row and 0 staff |
| Whole active roster | 8 people averaging 11250 |

> [!cheat]
> - Idempotence — Repeating a successful write leaves the same result.
> - CASE — Return the result of the first matching branch.
> - Join key — A shared identifier relates rows in two tables.
> - Self join — Use two aliases to describe roles in one table.
> - HAVING — Filter groups after aggregation.
