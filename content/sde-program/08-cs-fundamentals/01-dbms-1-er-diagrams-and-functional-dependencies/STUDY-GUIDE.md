# Database design and SQL workbook
*CS Fundamentals · From an enrollment to a ticket sale*

> [!oneline] A schema is a set of promises. Test its keys with counterexamples, follow one row through a query and check that a concurrent write preserves the same rules.

## How to use the cases

Each case starts with a decision. Predict the result before reading the table. After the worked answer, change one assumption and check the result again. The final design lab combines the decisions in a single system.

## Case 01 · Enrollment has a key of its own

A training site needs to record a grade every time a learner takes a course. Mina took Databases in March and again in June. Should the second grade replace the first?

An entity has an identity that persists when its attributes change. Student S7 can change her name. Course C2 can change its title. Enrollment is the relationship that records a particular attempt. A student can have many enrollments and a course can have many enrollments. Each enrollment here belongs to exactly one of each.

```mermaid
flowchart LR
  A["Student"]:::blue --> B["Enrollment"]:::green
  B --> C["Course"]:::blue
```
Figure: List the unique constraints before adding a surrogate ID.

| Student | Course | Term | Grade |
| --- | --- | --- | --- |
| S7 | C2 | March | B |
| S7 | C2 | June | A |
| S8 | C2 | June | C |

Assume at most one attempt per student, course and term. Then (student, course, term) determines grade. Student determines name and course determines title. A functional dependency X → Y means that any two legal rows agreeing on X must agree on Y. A counterexample refutes it immediately.

> [!worked] Which two columns look like a key until the second row arrives?
> Student and course repeat across terms. Adding the term distinguishes both attempts. The rule about allowed repeats, together with the examples, justifies the key.

### Change one detail

What is the closure of student, course and term under the registration rules?

It includes all three starting attributes, student name, course title and grade. That covers the entire example relation.

> [!mistakes] Check the assumption
> A generated enrollment ID makes each row addressable. It still permits duplicate business attempts unless the natural combination is constrained.

### On paper

Draw a second relationship for instructors teaching courses. Allow a course to have two instructors in a term. Give the teaching assignment its own key and show why putting one instructor on Course loses a fact.

## Case 02 · Repair an update anomaly

A store repeats product names and supplier phone numbers on every order line. One supplier changes its number. How many rows must be edited to keep one fact consistent?

Start with atomic fields and one row per order and product, the intended 1NF representation. Quantity depends on both keys. Product name depends on product alone. That partial dependency of a non-prime attribute violates 2NF. Move product details into Product. Supplier phone still depends on supplier ID through Product, so move it into Supplier for 3NF.

```mermaid
flowchart LR
  A["Order line"]:::blue --> B["Product"]:::green
  B --> C["Supplier"]:::blue
```
Figure: Verify both a lossless join and dependency preservation.

| Relation | Key | Dependent facts |
| --- | --- | --- |
| OrderLine | Order and product | Quantity, price paid |
| Product | Product ID | Current name and supplier ID |
| Supplier | Supplier ID | Current phone |

For each nontrivial dependency X → A, 3NF requires X to be a superkey or A to belong to some candidate key. BCNF always requires X to be a superkey. With R(student, subject, tutor), assume student plus subject determines tutor and tutor determines subject. Student plus tutor is another key. The second dependency passes 3NF because subject is prime, but fails BCNF because tutor cannot identify a student.

> [!worked] Why keep the sale price on the order line when Product stores a price?
> The price paid records a historical transaction. The current catalog price has a different meaning. Editing the catalog must leave prior invoices intact.

### Change one detail

Why can the supplier phone change in one row after decomposition?

The supplier ID identifies one supplier row. Product and order lines refer to that row indirectly.

> [!mistakes] Check the assumption
> Splitting on tutor → subject preserves the original rows on a join but can make one-tutor-per-student-and-subject harder to enforce. Check dependency preservation separately.

### On paper

Take an order with three products from one supplier. Draw the rows before and after normalization. Demonstrate an insertion, deletion and phone-number update in both designs.

## Case 03 · Can a join invent a booking?

A hotel records guest, room and night. An engineer proposes keeping just guest–room and room–night pairs. Would a join recover the original bookings?

Write the rule first. A room has at most one guest per night. Thus room plus night identifies the guest. Room alone does not. The two facts in a booking must stay associated through a key. A foreign key to Room checks membership but says nothing about which guest stayed on which night.

| Guest | Room | Night | Verdict |
| --- | --- | --- | --- |
| Ana | 7 | Mon | Original |
| Ana | 7 | Tue | Invented |
| Bo | 7 | Mon | Invented |
| Bo | 7 | Tue | Original |

Try the two-row test. Ana stays in 7 on Monday and Bo stays in 7 on Tuesday. Both projected tables contain two rows for room 7. Joining on room combines every guest with every night. The two extra bookings expose a lossy decomposition even though no original row disappeared.

> [!worked] Which table should hold the nightly rate actually paid?
> Keep it in Booking(room, night, guest, ratePaid) under this rule. Put a room’s current class in Room(room, class). Joining those tables on room is lossless because room determines its class.

### Change one detail

How would you test the decomposition if two guests both stayed on different nights in room 8 too?

Each room creates four candidate combinations from two stays. Across two rooms eight combinations appear for four true stays.

> [!mistakes] Check the assumption
> Row counts can match by accident. Test the set of tuples in both directions and argue from the constraints.

### On paper

Build a three-row counterexample with one repeat guest. Compare projected pairs with the original triples. Add a room-class change and specify whether a snapshot is needed.

## Case 04 · Filter rows before groups

A shop wants customers with at least two paid orders, sorted by paid total. A cancelled order for 500 must have no effect. Which filter belongs before aggregation?

SELECT describes result columns. FROM supplies rows. WHERE keeps individual rows. GROUP BY establishes one result per customer. HAVING checks a group after aggregation. ORDER BY orders the surviving rows. This is a logical explanation of a query, while the engine can choose a different physical plan.

| Customer | Status | Amount |
| --- | --- | --- |
| A | paid | 30 |
| A | paid | 20 |
| B | paid | 90 |
| B | cancelled | 500 |

Use SELECT customer, SUM(amount) AS total FROM orders WHERE status = 'paid' GROUP BY customer HAVING COUNT(*) >= 2 ORDER BY total DESC, customer. To keep only orders above the overall paid average, compare amount with the scalar subquery (SELECT AVG(amount) FROM orders WHERE status = 'paid') inside the paid-row filter.

> [!worked] Who passes the group filter, and which single order beats the average paid order?
> A qualifies with 50. The paid average is 140 divided by 3. Only B’s 90 beats it. These are different reports.

### Change one detail

Add a second paid order of 10 for B. What changes?

B now qualifies with 100 and ranks ahead of A with 50. The new average is 37.5.

> [!mistakes] Check the assumption
> A missing ORDER BY gives no reliable row order. A tied total needs a second sort key when the judge requires deterministic output.

### On paper

Use the SQL workbench to solve a filter, a grouped report and a subquery. Add one exact-boundary row to a paper test for each query. Predict which results change.

## Case 05 · Keep customers with no orders

A customer dashboard drops accounts that have never placed a paid order. One customer has two paid orders, one has a cancelled order and one has none. How do we show 2, 0 and 0?

An inner join keeps matching pairs. A left join also emits a null-extended row for an unmatched left record. A right join preserves the other side and can be written by swapping the inputs of a left join. A full outer join preserves unmatched records on both sides. A self join gives one table two roles, such as employee and manager.

| Customer | Paid matches | COUNT(*) | COUNT(o.id) |
| --- | --- | --- | --- |
| A | 2 | 2 | 2 |
| B | 0 | 1 | 0 |
| C | 0 | 1 | 0 |

Use SELECT c.id, COUNT(o.id) FROM customers c LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'paid' GROUP BY c.id ORDER BY c.id. The match condition restricts orders before unmatched customers are preserved. COUNT(o.id) sees only real non-null order IDs.

> [!worked] Why does moving the status test into WHERE break the dashboard?
> WHERE evaluates the joined result. The missing status on a null-extended row cannot satisfy equality to paid. That removes B and C.

### Change one detail

A has two orders and three addresses. How many rows after joining both child lists independently?

Six. Each order appears with each address. Aggregate orders or select the intended address before joining.

> [!mistakes] Check the assumption
> Joining another one-to-many table can multiply order rows. Aggregate each child table to the target grain before joining totals.

### On paper

Join employees to managers using aliases e and m, with e.manager_id = m.id. Keep the person with no manager. Then write a second report listing only managers who have at least one report.

## Case 06 · Reserve the last seat

Two checkouts read one seat left. Each writes the value zero and issues a ticket. The inventory counter looks right. Why are there two tickets?

Atomicity groups the claim and ticket insert. Consistency concerns the constraints the transaction preserves. Isolation governs which concurrent effects can be observed. Durability concerns committed results after failure. A transaction around a stale read and an unconditional update can still lose a business decision.

```mermaid
flowchart LR
  A["Read stock"]:::blue --> B["Claim seat"]:::green
  B --> C["Commit"]:::blue
```
Figure: Retry an aborted transaction from a fresh read.

| Step | Buyer A | Buyer B |
| --- | --- | --- |
| 1 | Claim one row | Try same row |
| 2 | Insert and commit | Wait or conflict |
| 3 | Ticket confirmed | Recheck or retry |
| 4 | No further write | Zero seats remain |

Try UPDATE seats SET left_count = left_count - 1 WHERE event_id = 7 AND left_count > 0. Insert a ticket only after one affected row, in the same transaction. An index on event_id locates the row. At stronger isolation a conflict may instead require retrying the entire transaction. Read committed can see changes between statements. Repeatable read and snapshot behavior vary by engine. Serializable requires an outcome equivalent to some serial order.

> [!worked] Why can an index alone fail to protect inventory?
> It improves lookup cost. The conditional write and transaction enforce the decision. A constraint on a request ID can separately prevent replaying the same purchase.

### Change one detail

If a claim updates zero rows, should the service insert a ticket?

No. The condition failed or no row exists. A separate uniquely identified earlier request may already have its own ticket.

> [!mistakes] Check the assumption
> A successful update followed by a failed ticket insert must roll back. Include both writes in one transaction.

### On paper

Write a two-session schedule for the last seat. Add a forced failure after claiming stock and a repeated request after a lost response. Specify the ticket count in both cases.

## Case 07 · Read an index in key order

A customer timeline fetches one person’s orders after a date. An existing date-only index also scans other customers. What changes with an index on (customer, date)?

A balanced B-tree keeps search paths to leaves at the same depth. A B+ tree keeps record references in leaves and uses internal separators to choose a child. Linked leaves make range scans efficient. A clustered organization stores table data in the clustering order or in its leaf level, depending on the engine. A secondary index typically carries a row locator or primary key.

```mermaid
flowchart LR
  A["Customer"]:::blue --> B["Date range"]:::green
  B --> C["Rows"]:::blue
```
Figure: Measure reads and write overhead together.

| Key | Order | Decision |
| --- | --- | --- |
| A 01 | 11 | Before lower bound |
| A 03 | 12 | Keep |
| A 07 | 13 | Keep |
| B 03 | 14 | End of A range |

A composite index sorts by the first key, then breaks ties with the next. Seek to the first entry at or after (A, 03) and scan while the customer remains A. A date-only report can span many separated ranges here. Indexes add storage and maintenance on writes.

> [!worked] For an internal page with four separator keys, how many child intervals are there?
> Five. Values before the first separator, three between adjacent separators and one after the last. The precise equal-key routing convention must match the implementation.

### Change one detail

With five children per internal node and three full branching levels, how many leaves can be reached?

At most 5 × 5 × 5 = 125 leaves. Levels here count edges from root to leaf.

> [!mistakes] Check the assumption
> A small table or a very broad result can make a sequential scan cheaper. Verify the chosen plan with representative data.

### On paper

Sort six pairs by (customer, date), then by (date, customer). Mark the entries read by one timeline and by a report for all customers on one date. Choose the index for the busier workload.

## Design lab · A ticket that can survive a retry

A theatre sells reserved seats. Two shows can use the same auditorium. A payment provider may deliver the same success message more than once. The box office wants a list of every show, including those with zero sales, and the total value of paid tickets per show. Design the schema before you write a query.

### Start with facts that can change independently

A seat belongs to an auditorium. A performance takes place in one auditorium at one time. A sale concerns a seat at a particular performance. If the key is only seat number, selling seat 12 tonight prevents selling it tomorrow. If it is only performance ID, the second customer at the same performance cannot buy any seat at all.

| Relation | Identifier | Facts |
|---|---|---|
| Performance | Show ID | Auditorium, start time |
| Seat | Auditorium and seat number | Section |
| Inventory | Show ID and seat number | Availability and current hold |
| Payment event | Provider and event ID | Outcome, order reference |
| Ticket | Ticket ID | Show, seat, amount paid |

Inventory is created from the seats of the show's auditorium. Enforce the correspondence in the data model or the creation transaction. If earlier cancelled tickets are retained, a uniqueness rule on every historical ticket for the seat would also prohibit resale. One inventory row can instead hold the one current claim.

### Trace a lost reply

```mermaid
flowchart TD
  A["Payment success"]:::blue --> B["Claim event ID"]:::blue
  B --> C["New event"]:::green
  B --> D["Already processed"]:::grey
  C --> E["Confirm seat and ticket"]:::green
  D --> F["Return stored result"]:::grey
```
Figure: A repeated delivery can find a stored result. The event claim and the ticket update must agree at commit.

```pseudo
begin transaction
claim the provider event ID under a unique constraint
if already committed, read that outcome and return it after ending the transaction
confirm that this order owns the active seat hold
if it does, exchange the hold for a paid ticket
otherwise record a reconciliation task for the captured payment
record the outcome for this event
commit before acknowledging the delivery
```

If the process dies before commit, the database changes roll back and another delivery can try again. If it dies after commit but before replying, the next attempt finds the stored outcome. Two different event IDs can still concern the same order. The order transition itself therefore also needs an idempotent check. An external payment cannot be undone by rolling back a local transaction.

### Audit the sales report

Show A sold tickets for 30 and 45. Show B sold none. The first ticket has two payment-event rows because of a retry in a historical export. Joining that event table directly produces 30 + 30 + 45 = 105 for A. Start from paid tickets at one row per sale, total them by show, then left join those totals to performances. A reports 75 and B reports zero after replacing the missing aggregate.

> [!mistakes] A seductive but incorrect repair
> Adding distinct amounts happens to fix that example. Sell two legitimate tickets at 30 each. Summing distinct amounts now gives 30 instead of 60. Deduplicate by the identity of the business fact.

### Index choice and the second query

A unique inventory key beginning with show ID can serve a seat claim and a lookup of all seats for one show. It will do little for a report on all performances in an auditorium next week. For that query try auditorium followed by start time. Compare the number of rows inspected with the result size and account for the cost of maintaining another index.

### Acceptance tests

| Change | Required result |
|---|---|
| Same seat, different show | Both bookings allowed |
| Two users, same seat and show | At most one current claim |
| Same external event twice | Same outcome, one ticket |
| Same price on two tickets | Both sales contribute |
| Show with no paid tickets | Row retained, total zero |

## Key terms

- **Enrollment** — Record one attempt at a time.
- **Dependency** — Equal determinants must imply equal values.
- **Normalization** — Store each independent fact with its determinant.
- **Anomaly** — An unrelated fact can change or disappear during an edit.
- **Lossless join** — Restore every original tuple without adding any.
- **Grain** — State what one row represents before joining.
- **WHERE** — Filter individual rows before grouping.
- **HAVING** — Filter groups by aggregate results.
- **Match** — ON decides which rows pair.
- **Preserve** — A left join keeps unmatched left rows.
- **Atomicity** — A claim and its ticket belong in one unit.
- **Isolation** — Concurrent operations can observe different states.
- **B+ tree** — Internal separators route lookups to leaves.
- **Composite key** — Keys compare from left to right.

## Interview questions

### What changes if a student can retake an exam twice in June? {scenario}

Add an attempt number or identify a particular sitting. Grade then depends on the sitting as well. Keep an explicit unique constraint for the new rule.

### When would you cache a total on Order? {tricky}

Measure repeated aggregation cost first. Define which writer updates it, what happens on a retry, and how a reconciliation query compares it with the authoritative lines.

### What if a guest can reserve two rooms on the same night? {basic}

Guest plus night is no longer unique. The room plus night key still works if a room has a single booking that night.

### Does COUNT(amount) always equal COUNT(*)? {scenario}

No. COUNT(amount) skips missing amounts. COUNT(*) counts the rows, including those where amount is NULL.

### When is EXISTS clearer than a join? {tricky}

When the question is whether at least one matching order exists. A correlated EXISTS preserves the outer row once regardless of how many matches it finds.

### What is write skew? {basic}

Two transactions read the same invariant and change different rows, so their combined changes violate it. For example each of two on-call engineers sees the other present and signs off.

### Why can a covering index save work? {scenario}

If all required columns are available from the index, some engines can avoid table lookups when visibility rules permit. Wider index entries reduce fanout.

> [!cheat]
> - List the unique constraints before adding a surrogate ID.
> - Verify both a lossless join and dependency preservation.
> - Join the projections and check the new combinations.
> - Break ordering ties with a stable identifier.
> - Test with zero, one and multiple child rows.
> - Retry an aborted transaction from a fresh read.
> - Measure reads and write overhead together.
