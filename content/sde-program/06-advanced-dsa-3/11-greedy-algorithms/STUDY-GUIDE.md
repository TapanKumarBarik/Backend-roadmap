# Greedy Algorithms
*Which booking should you accept first?*

> [!oneline] A greedy algorithm commits to a local choice. Before you discard the alternatives, show that some optimal solution can still start with that choice. If the objective changes, test the argument again.

## One room and four requests

One recording studio has four requests. A wants hours 0 to 9. B, C and D want 1 to 3, 3 to 5 and 5 to 7. Accept A because it starts first and three creators go home. Choose B instead and the studio can record three sessions. What makes that decision safe on a day with a thousand bookings?

```mermaid
flowchart TD
  A["Studio free"]:::blue --> B["Take A|1 session"]:::grey
  A --> C["Take B|free at 3"]:::green
  C --> D["Take C|free at 5"]:::green
  D --> E["Take D|3 sessions"]:::green
```
Figure: The first decision determines whether the afternoon is still available.

## 1 · Schedule the most jobs

What happens if another customer E wants 2 to 4? Can E run immediately after B?

No. B occupies the room until 3. C starts at 3 so it fits exactly. B, C and D are still compatible. E overlaps both B and C.

| Request | Window | Decision | Free from |
| --- | --- | --- | --- |
| B | 1–3 | take | 3 |
| E | 2–4 | skip | 3 |
| C | 3–5 | take | 5 |
| D | 5–7 | take | 7 |
| A | 0–9 | skip | 7 |

Enumerate every subset, sort its bookings and reject overlaps. Twenty requests already give 1,048,576 subsets. Sorting by start is faster but can accept an entire afternoon before seeing a short session.

Sort by finish. Keep a single boundary, the end of the last accepted job. If the next start is at least that boundary, accept and move the boundary. Otherwise the job conflicts with time already booked. Think of each job as [start, finish), so touching is allowed.

```pseudo
end = unset
for each job by increasing finish
    if end unset or job.start >= end
        accept job
        end = job.finish
```

Replace the first job in an optimal plan by the earliest finisher. Every later job still fits. Repeat on the remaining time. Sorting costs O(n log n) time and O(n) copy space.

> [!worked] Earliest finish in detail
> A podcast pays 200 for a single long booking from 0 to 9. Three short sessions pay 40 each. Earliest finish still records three shows but earns only 120. The exchange preserves the number of bookings, yet can replace a high fee with a low one. For weighted bookings sorted by finish, compare skipping request i with taking its fee plus the best compatible prefix. The last compatible index can be found by binary search.

## 2 · Satisfy both neighbors

Four children have ratings 1, 3, 4, 2. Is giving the child rated 4 two candies enough?

No. The increasing run forces at least 1, 2 and 3. The last child can take one. The total is seven.

| Rating | Left bound | Right bound | Give |
| --- | --- | --- | --- |
| 1 | 1 | 1 | 1 |
| 3 | 2 | 1 | 2 |
| 4 | 3 | 2 | 3 |
| 2 | 1 | 1 | 1 |

Start everyone at one and repeatedly scan for unhappy neighbors. On a descending row a correction at the right can force changes all the way back, requiring many passes.

Walk left to right to enforce rises, then right to left to enforce falls. At a peak retain the larger requirement. Equal ratings create no required gap. The rightward rule only affects a child whose right neighbor is lower.

```pseudo
give everyone 1
scan forward from index 1
    on a rise set current = previous + 1
scan backward from the penultimate index
    on a fall set current = max(current, next + 1)
return sum
```

The left pass gives the minimum consistent with the left neighbor. The reverse pass enforces the right bound while preserving any larger left bound. These bounds are individually necessary and jointly feasible. O(n) time and space.

> [!worked] Two passes in detail
> For 1, 2, 3, 2, 1 the peak receives three. Both directional bounds there equal three. Adding them would charge twice for the same obligation. The pointwise maximum is feasible because whenever the left bound must rise, the smaller neighbor cannot also need a rise from the opposite direction along that edge. Verify the allocation 1, 2, 3, 2, 1 against all four inequalities.

## 3 · Keep the most valuable purchases

Two items expire at time 1 with profits 5 and 8. Another expires at 2 with profit 3. What should we buy?

Buy the item worth 8 in slot zero, then the item worth 3 in slot one. Buying both early items is impossible.

| Deadline | Profit | Heap values after repair | Total |
| --- | --- | --- | --- |
| 1 | 5 | 5 | 5 |
| 1 | 8 | 8 | 8 |
| 2 | 3 | 3 and 8 | 11 |

Trying all orders repeats many equivalent choices. Picking the largest profit for the first slot can also waste an urgent opportunity if that profitable item could wait.

Process deadlines in order. Push the profit into a min-heap of tentative purchases. By deadline d at most d items fit. If the size exceeds d, remove the least valuable entry. These are provisional choices. An actual schedule orders the retained items by deadline.

```pseudo
sort by increasing deadline
for d, value in items
    push value into min heap
    if size > d then pop minimum
return sum of retained profits modulo the required modulus
```

In deadline order each new task can violate only the current capacity. Removing any one accepted task restores feasibility. Dropping the minimum loses the least profit, retaining the best feasible selection at every capacity. Reduce only the final sum. O(n log n) time and O(n) space.

> [!worked] Min-heap in detail
> Consider (1,8), (2,100), (2,5), (3,7). Processing in deadline order keeps 8 and 100 after time 2. The item worth 5 cannot improve either slot. The last item raises the answer to 115. For a proof, imagine the first prefix with too many purchases. Every feasible plan must discard one member there. Exchanging its discarded member for the cheapest retained member cannot hurt earlier capacities because before the new arrival every earlier deadline already fit.

## 4 · Match positions on a line

Mice start at 1 and 3. Holes are at 2 and 9. Which mouse should travel to 9?

Send 3 to 9. It takes six seconds while the other takes one. Crossing the two routes takes eight seconds.

| Mouse | Assigned hole | Time |
| --- | --- | --- |
| −4 | 0 | 4 |
| 2 | 4 | 2 |
| 4 | 5 | 1 |

There are n! assignments. Minimizing each mouse’s own walk in input order also fails. A close hole can matter much more to another mouse.

Sort both lists. Pair the first mouse with the first hole and continue by rank. All mice run at once, so record the maximum distance. A crossing can always be removed without increasing that maximum.

```pseudo
sort mice and holes separately
slowest = 0
for each corresponding pair
    slowest = max(slowest, absolute difference)
return slowest
```

If x ≤ y and a ≤ b, both uncrossed distances are bounded by the larger of the two crossed distances. Repeated uncrossing yields the sorted assignment. O(n log n) time and O(n) copy space.

> [!worked] Sorted pairing in detail
> Let x ≤ y and a ≤ b. Suppose the crossed routes x to b and y to a both take at most T. Since a ≥ y−T ≥ x−T and a ≤ b ≤ x+T, the hole a lies within T of x. Likewise b lies between y−T and y+T. Both new routes fit. Swapping adjacent inversions until none remain proves sorted matching is optimal.

## 5 · Gather people into a block

For x..x.x the occupied indices are 0, 3 and 5. Where should a three-seat block begin?

At 2. Destinations 2, 3, 4 require two moves right, no move, and one move left. Total three.

| Person i | Position | Adjusted | Destination | Moves |
| --- | --- | --- | --- | --- |
| 0 | 0 | 0 | 2 | 2 |
| 1 | 3 | 2 | 3 | 0 |
| 2 | 5 | 3 | 4 | 1 |

Try each possible block start and add every walking distance. For a half-full row this repeats quadratic work.

Preserve the order of people. Person i must end at start + i. Subtract i from the original position so everyone is now aiming for the same block start. The median of these adjusted positions minimizes the total distance.

```pseudo
offsets = empty list
for each occupied position p
    append p - current number of occupants seen
if offsets empty return 0
s = middle offset
sum distances to s
```

If the block starts at s, person i moves from p[i] to s+i. The cost is the sum of distances from p[i]−i to s. A median minimizes it. Move inward in order from the center to avoid collisions. O(n) time and space.

> [!worked] Median of offsets in detail
> For occupied seats 1, 4, 8 and 10 the offsets are 1, 3, 6, 7. Moving a proposed start right by one adds one for everyone already to its left and saves one for everyone to its right. Between 3 and 6 the counts tie. Every integer start in that interval costs nine. Pick 3 and verify destinations 3, 4, 5, 6.

## 6 · Make change with powers of five

Make 47 using 1, 5, 25 and higher powers of five. How many coins?

One 25, four 5s and two 1s give seven coins. Five 5s could be replaced by a single 25.

| Amount | Quotient | Remainder | Coin size |
| --- | --- | --- | --- |
| 47 | 9 | 2 | 1 |
| 9 | 1 | 4 | 5 |
| 1 | 0 | 1 | 25 |

A table of best counts for every amount up to the target works, but cannot scale to a target of a billion billion.

Divide by five repeatedly. Each remainder tells you how many coins of the current size remain after all carries. Add those digits.

```pseudo
count = 0
while amount positive
    count += amount modulo 5
    amount = floor(amount divided by 5)
return count
```

If a plan contains five equal coins a carry strictly improves it. The unique representation without such a carry is the base-five expansion. Sum the digits in O(log(amount+1)) time with constant auxiliary space.

> [!worked] Base five in detail
> A vending machine changes denominations to 1, 3 and 4. At amount 6, choosing the largest possible coin gives 4 + 1 + 1. Two 3s are cheaper. The carry proof depended on exact divisibility by five between successive sizes. A counterexample invalidates the strategy for arbitrary denominations.

## 7 · Price seats as they sell

Two ships have 2 and 3 seats. Sell three tickets. Can revenue range from five to seven?

No. For the maximum sell 3, 2, 2. For the minimum sell 2, 1, 3, which totals six. The proposed lower bound of five is unattainable.

| Sale | Max price | Max total | Min price | Min total |
| --- | --- | --- | --- | --- |
| 1 | 3 | 3 | 2 | 2 |
| 2 | 2 | 5 | 1 | 3 |
| 3 | 2 | 7 | 3 | 6 |

Branch on every nonempty ship for every sale. Even a scan for each next price costs buyers times ships.

Each ship offers a descending sequence of prices. For the maximum, take the largest current price. For the minimum, empty the smallest positive ship before starting another. Zero seats means no ticket. Run the two simulations independently.

```pseudo
for each of maximum and minimum
    build a fresh heap of positive capacities
    repeat buyers times
        take the requested extreme c
        earn c and reinsert c - 1 if positive
```

Each sale lowers that ship’s next price. For maximum revenue the largest available head dominates every hidden price. For minimum revenue concentrating sales on the smallest ship unlocks still cheaper tickets. An exchange between two partly used ships favors exhausting the smaller one first. O(n + buyers log(n+1)) time and O(n) storage.

> [!worked] Price heaps in detail
> For a ship of capacity c, selling k seats earns k times (2c−k+1) divided by two. The marginal prices fall. Consider two ships and fix their combined sales. The sum is concave in how sales are split, so a minimum occurs when one ship is exhausted or untouched. Selling the first k tickets on the smaller ship is cheaper when either can hold k. If k exceeds its capacity, compare the unsold seats. Concentrating all unsold seats on the larger ship leaves the greatest unsold value.

## 8 · Flip a fixed window

Can you make 000 all ones using only windows of two?

Flip the first two to obtain 110. The final zero is stranded. Flipping the last pair would break the middle one. Return −1.

| Index in 0110 | Original | Active before choice | Move for width 3 |
| --- | --- | --- | --- |
| 0 | 0 | even | flip |
| 1 | 1 | odd | flip |
| 2 | 1 | even | none |
| 3 | 0 | odd | none |

Trying every subset of starts takes exponential time. Even making forced flips by rewriting each window can cost O(nb).

Sweep left to right. Expire earlier flips before reading the current bit. If the bit after active flips is zero, the only remaining move covering it starts here. Toggle the running parity and schedule a second toggle b positions later. Reject if the new window would extend past the end.

```pseudo
parity = 0
for i from left to right
    apply flips expiring at i
    if effective bit is zero
        reject if window overruns the end
        flip parity and schedule expiry at i + b
```

No later start can repair the current bit. Flipping twice at the same start cancels, so the parity of each start is forced. Mark its expiration b places later. O(n) time and O(n) space.

> [!worked] Forced parity in detail
> For 0110 with width three, the two forced starts are 0 and 1. The intermediate string is 1000 and the final string is 1111. Each start can be used at most once in a minimum solution because two identical flips cancel. If the forced start is out of bounds, every possible plan fails at that position.

## Design lab · A planner that explains a rejection

A community hall wants a calendar that can explain why a booking was rejected. A request contains a unique reference, a start and an exclusive finish. There is one hall and all bookings have equal priority. Keep the request identifier when sorting. A count alone cannot tell the operator what to put on the calendar.

```mermaid
flowchart TD
  A["Studio free at 0"]:::blue --> B["B ends at 3|accept"]:::green
  B --> C["E starts at 2|reject"]:::grey
  C --> D["C starts at 3|accept"]:::green
  D --> E["D ends at 7|accept"]:::green
  E --> F["A starts at 0|reject"]:::grey
```
Figure: The free time changes only on acceptance. E cannot move it forward.

### Specify the tie policy

Two requests can end together. Break ties by earlier start and then reference so two runs produce the same explanation. This does not affect the maximum count. Each tied feasible choice leaves exactly the same time for the remaining work. Require positive durations or explicitly define how zero-duration bookings use the room.

| Request | Start | Finish | Keep | Reason |
|---|---|---|---|---|
| R1 | 0 | 3 | Yes | First free slot |
| R2 | 2 | 3 | No | Overlaps R1 |
| R3 | 3 | 4 | Yes | Touches R1 |
| R4 | 4 | 7 | Yes | Touches R3 |
| R5 | 1 | 8 | No | Overlaps R4 |

### Add a cleanup period

Suppose every session needs one more hour for cleaning. The effective finish becomes the advertised finish plus one. R1 now blocks R3. R4 can begin at hour 4. The plan falls from three requests to two. If cleanup differs by booking but depends only on that booking, sort on its effective finish as well.

```pseudo
sort by effective finish, start, reference
previous = missing
for booking in sorted requests
    if previous missing or booking.start >= previous.ready
        record acceptance and set previous to booking
    otherwise
        record conflict with previous.reference
```

> [!mistakes] Some setup times depend on both jobs
> Switching from music to a lecture might take an hour, while switching between two lectures takes none. The future now depends on the last session type. Replacing an earlier finish may increase the setup cost and break the exchange.

## When the payoff changes

Consider four paid sessions. P runs from 0 to 3 for 6 units, Q from 2 to 5 for 11, R from 3 to 6 for 6, and S from 5 to 7 for 8. Greedy by finish picks P and R for 12. The best revenue comes from Q and S for 19.

```mermaid
flowchart TD
  A["Decide on S"]:::blue --> B["Skip S|best through R = 12"]:::grey
  A --> C["Take S|fee 8"]:::green
  C --> D["Best through Q|11"]:::green
  D --> E["Total 19"]:::green
```
Figure: Taking S rules out R. Its compatible prefix ends at Q.

| Last job | Skip | Take | Best so far |
|---|---|---|---|
| P | 0 | 6 | 6 |
| Q | 6 | 11 | 11 |
| R | 11 | 6 + 6 | 12 |
| S | 12 | 11 + 8 | 19 |

For each index find the rightmost earlier finish no greater than its start. This is an upper-bound search over the finished prefix. A missing predecessor uses a zero baseline. Store the winning decision with each best value, then walk backward to recover the chosen IDs. Sorting and predecessor searches take O(n log n) time in total. A score table and parent links take O(n) space.

## Implementation challenge

Build a booking checker. Generate every subset of up to ten requests and reject any schedule whose sorted intervals overlap. Compare its best count with the greedy schedule. Now add a fee to every request and find the smallest input where the best count and best revenue disagree.

### Review checklist

| Task | Technique | Watch for |
|---|---|---|
| Schedule the most jobs | Earliest finish | Choosing earliest start |
| Satisfy both neighbors | Two passes | Adding both bounds |
| Keep the most valuable purchases | Min-heap | Taking profit modulo too early |
| Match positions on a line | Sorted pairing | Adding travel times |
| Gather people into a block | Median of offsets | Taking the raw median as the start |
| Make change with powers of five | Base five | Assuming every coin system is greedy |
| Price seats as they sell | Price heaps | Selling from a full ship |
| Flip a fixed window | Forced parity | Expiring a flip one index late |

## Practice with explanations

**1. Which first activity leaves the most time for later jobs?**

Earliest finish. An earlier finish cannot block a job that followed a later finish.

**2. How many jobs fit from [0,7), [1,2), [2,3), [3,6)?**

3. The three shorter requests fit consecutively.

**3. When can earliest finish fail to maximize the objective?**

Different profits per booking. One long high-fee booking can beat several short low-fee ones.

**4. What do equal adjacent ratings require?**

No comparison. Only a strictly higher rating imposes a constraint.

**5. At deadline zero how many unit purchases can fit?**

0. The allowed slots end strictly before zero and start at zero.

**6. What offsets come from occupied seats 1, 4 and 6?**

1, 3, 4. Subtract ranks zero, one and two to account for block spacing.

**7. How many powers-of-five coins make 31 optimally?**

3. One each of 25, 5 and 1 is the fully carried representation.

**8. Why is a flip forced at an effective zero?**

Later starts cannot cover it. Earlier starts are already fixed and only a start here can still change that bit.

## Key terms

- **Exchange argument** — Replacing a choice in an optimal plan without making the result worse.
- **Lower bound** — A quantity that every feasible allocation must reach.
- **Deadline** — The exclusive upper limit on a unit job’s slot.
- **Bottleneck cost** — The largest individual distance in a matching.
- **Offset** — An occupied position minus its rank among occupied seats.
- **Carry** — Replacing five equal coins by one of the next denomination.
- **Marginal price** — What the next sale earns given earlier sales.
- **Parity** — Whether the number of active flips is odd or even.

## Interview questions

### Would choosing the shortest duration first work? {basic}

No. Requests [0,4), [3,5) and [4,8) give a counterexample. The shortest overlaps both other requests, which fit together. The quantity that matters is how early the remaining day can begin.

### Can equally rated children receive different counts? {tricky}

Yes. In 1, 2, 2 the allocation 1, 2, 1 is valid and minimal. The first 2 must beat its left neighbor. The other has no lower neighbor.

### Why delay the modulus? {scenario}

A profit of 1,000,000,008 would look like one after reduction. A heap comparing reduced values could discard the most valuable choice. Use the true profits to decide and reduce only the returned total.

### Does this argument work on a street map? {scenario}

The proof uses a line order and intervals of reachable holes. A road network with barriers can break those intervals. Build a graph of feasible assignments at a proposed time and test whether a complete matching exists.

### Why can positions be paired in their original order? {scenario}

Two people swapping order cannot improve a sum of distances on a line. Uncross their assigned destinations and the cost stays the same or decreases. Keeping order also avoids moving through another person.

### What if each coin size is a multiple of the previous one? {scenario}

With unlimited supply and a unit coin, carry the required number of smaller coins into each larger one. The ratios can differ. At each step the remainder determines the smallest possible count at that size.

### Why does the largest-first proof differ from the smallest-first proof? {scenario}

Every hidden future price is below an exposed price, proving the maximum directly. For the minimum, cheap future prices are hidden. You must justify why unlocking them by draining a small ship is optimal.

### Can you reduce the expiry array? {scenario}

Only the next b expirations matter. Use a circular buffer of length b and clear the current entry before recording a new start. A queue of active start positions is another option.

## Interview exercise · Find the smallest failing input

Predict each result before reading the last two columns. Duration equals finish minus start.

| Rule under test | Requests | Chosen count | Best count |
|---|---|---|---|
| Earliest start | [0,6), [1,2), [2,3) | 1 | 2 |
| Shortest first | [0,4), [3,5), [4,8) | 1 | 2 |
| Require a gap | [0,1), [1,2) | 1 | 2 |

For two jobs, either both fit or one is optimal, provided we can accept a job on either side of our first choice. Three jobs expose the first two failures. The gap rule already fails with two.

### Turn the counterexample into a test

Compute a reference result by enumerating the subsets of a small calendar. Sort each subset by start, check every consecutive pair, then update the maximum count. Use a different ordering from the greedy solver so that an accidental change to the finish comparator cannot silently change both results.

```pseudo
best = 0
for subset in all subsets of the calendar
    order subset by start time
    valid = true
    for every adjacent pair a, b
        if a.finish > b.start then valid = false
    if valid then best = max(best, subset size)
return best
```

> [!mistakes] Check the contract when a test fails
> If cleaning requires a positive gap, the final row describes a different problem. Record the gap alongside the expected answer. For the original task a finish at hour three and a start at hour three are compatible.

> [!cheat]
> - **Earliest finish** — Exchange the first job and keep the suffix.
> - **Two passes** — Use the larger directional requirement.
> - **Min-heap** — Keep at most d purchases by deadline d.
> - **Sorted pairing** — Minimize the longest walk by uncrossing routes.
> - **Median of offsets** — Account for the space each person occupies.
> - **Base five** — Carry groups of five equal coins.
> - **Price heaps** — Update the price after every sale.
> - **Forced parity** — Repair the leftmost unresolved bit.
