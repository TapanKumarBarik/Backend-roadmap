# Greedy Algorithms

<!-- hero: sorting -->
**Track 06: Advanced DSA 3 · Lecture 70 of 182 · Day 73** · Prerequisites: [Sorting 1](../../03-problem-solving-foundations-2/01-introduction-to-sorting/README.md) and [Queues](../01-queues/README.md).

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/06-advanced-dsa-3/11-greedy-algorithms.pdf) (12 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. Finish first to leave room for later jobs.
> 2. Separate left and right constraints before combining them.
> 3. Compare a sorted matching with a crossing one.
> 4. Look for a forced move at the first unfinished position.
> 5. When money or weights enter the objective, test the original proof again.

## Roadmap

One recording studio has four requests. A wants hours 0 to 9. B, C and D want 1 to 3, 3 to 5 and 5 to 7. Accept A because it starts first and three creators go home. Choose B instead and the studio can record three sessions. What makes that decision safe on a day with a thousand bookings?

> [!key] A greedy algorithm commits to a local choice. Before you discard the alternatives, show that some optimal solution can still start with that choice. If the objective changes, test the argument again.

![A occupies nine hours. B, C and D can share the same day.](images/studio.svg)

*A occupies nine hours. B, C and D can share the same day.*

## Schedule the most jobs

Our goal is the largest number of completed sessions. Every accepted booking counts once, regardless of length or fee. A booking from 1 to 3 uses hours 1 and 2. Another can start at 3.

### By hand

What happens if another customer E wants 2 to 4? Can E run immediately after B?

<details><summary>Reveal the reasoning</summary>

No. B occupies the room until 3. C starts at 3 so it fits exactly. B, C and D are still compatible. E overlaps both B and C.

</details>

### Step 1 · Test the earliest start

Enumerate every subset, sort its bookings and reject overlaps. Twenty requests already give 1,048,576 subsets. Sorting by start is faster but can accept an entire afternoon before seeing a short session.

### Step 2 · Exchange the first job and keep the suffix

Sort by finish. Keep a single boundary, the end of the last accepted job. If the next start is at least that boundary, accept and move the boundary. Otherwise the job conflicts with time already booked. Think of each job as [start, finish), so touching is allowed.

| Request | Window | Decision | Free from |
| --- | --- | --- | --- |
| B | 1–3 | take | 3 |
| E | 2–4 | skip | 3 |
| C | 3–5 | take | 5 |
| D | 5–7 | take | 7 |
| A | 0–9 | skip | 7 |

Replace the first job in an optimal plan by the earliest finisher. Every later job still fits. Repeat on the remaining time. Sorting costs O(n log n) time and O(n) copy space.

Try both orders on the same five bookings. Which rule records more shows? Which earns more here?

<!-- play: studio-booking -->

### Run the example

````carousel

```python
def max_jobs(jobs):
    end, count = None, 0
    for start, finish in sorted(jobs, key=lambda job: job[1]):
        if end is None or start >= end:
            end = finish
            count += 1
    return count

print(max_jobs([[0,9],[1,3],[3,5],[5,7],[2,4]]))
```

```text
3
```

<!-- slide -->

```javascript
function max_jobs(jobs) {
  let end = -Infinity, count = 0;
  for (const [s,f] of [...jobs].sort((a,b) => a[1]-b[1])) {
    if (s >= end) {
      end = f;
      count++;
    }
  }
  return count;
}
console.log(JSON.stringify(max_jobs([[0,9],[1,3],[3,5],[5,7],[2,4]])));
```

```text
3
```

````

[Solve Finish Maximum Jobs in the Practice Center](/practice/code/finish-maximum-jobs/)

## Satisfy both neighbors

### By hand

Four children have ratings 1, 3, 4, 2. Is giving the child rated 4 two candies enough?

<details><summary>Reveal the reasoning</summary>

No. The increasing run forces at least 1, 2 and 3. The last child can take one. The total is seven.

</details>

### Step 1 · Repair every inequality until stable

Start everyone at one and repeatedly scan for unhappy neighbors. On a descending row a correction at the right can force changes all the way back, requiring many passes.

### Step 2 · Use the larger directional requirement

Walk left to right to enforce rises, then right to left to enforce falls. At a peak retain the larger requirement. Equal ratings create no required gap. The rightward rule only affects a child whose right neighbor is lower.

| Rating | Left bound | Right bound | Give |
| --- | --- | --- | --- |
| 1 | 1 | 1 | 1 |
| 3 | 2 | 1 | 2 |
| 4 | 3 | 2 | 3 |
| 2 | 1 | 1 | 1 |

The left pass gives the minimum consistent with the left neighbor. The reverse pass enforces the right bound while preserving any larger left bound. These bounds are individually necessary and jointly feasible. O(n) time and space.

### Run the example

````carousel

```python
def minimum_candy(ratings):
    gifts = [1]*len(ratings)
    for i in range(1, len(ratings)):
        if ratings[i] > ratings[i-1]:
            gifts[i] = gifts[i-1]+1
    for i in range(len(ratings)-2, -1, -1):
        if ratings[i] > ratings[i+1]:
            gifts[i] = max(gifts[i], gifts[i+1]+1)
    return sum(gifts)

print(minimum_candy([1,3,4,2]))
```

```text
7
```

<!-- slide -->

```javascript
function minimum_candy(a) {
  const gifts = Array(a.length).fill(1);
  for (let i = 1; i < a.length; i++)
    if (a[i] > a[i-1]) gifts[i] = gifts[i-1]+1;
  for (let i = a.length-2; i >= 0; i--)
    if (a[i] > a[i+1])
      gifts[i] = Math.max(gifts[i], gifts[i+1]+1);
  return gifts.reduce((x,y) => x+y, 0);
}
console.log(JSON.stringify(minimum_candy([1,3,4,2])));
```

```text
7
```

````

[Solve Distribute Candy in the Practice Center](/practice/code/distribute-candy/)

## Keep the most valuable purchases

### By hand

Two items expire at time 1 with profits 5 and 8. Another expires at 2 with profit 3. What should we buy?

<details><summary>Reveal the reasoning</summary>

Buy the item worth 8 in slot zero, then the item worth 3 in slot one. Buying both early items is impossible.

</details>

### Step 1 · Try every purchase order

Trying all orders repeats many equivalent choices. Picking the largest profit for the first slot can also waste an urgent opportunity if that profitable item could wait.

### Step 2 · Keep at most d purchases by deadline d

Process deadlines in order. Push the profit into a min-heap of tentative purchases. By deadline d at most d items fit. If the size exceeds d, remove the least valuable entry. These are provisional choices. An actual schedule orders the retained items by deadline.

| Deadline | Profit | Heap values after repair | Total |
| --- | --- | --- | --- |
| 1 | 5 | 5 | 5 |
| 1 | 8 | 8 | 8 |
| 2 | 3 | 3 and 8 | 11 |

In deadline order each new task can violate only the current capacity. Removing any one accepted task restores feasibility. Dropping the minimum loses the least profit, retaining the best feasible selection at every capacity. Reduce only the final sum. O(n log n) time and O(n) space.

### Run the example

````carousel

```python
def inventory(items):
    import heapq
    kept = []
    for deadline, profit in sorted(items):
        heapq.heappush(kept, profit)
        if len(kept) > deadline:
            heapq.heappop(kept)
    return sum(kept) % 1_000_000_007

print(inventory([[1,5],[1,8],[2,3]]))
```

```text
11
```

<!-- slide -->

```javascript
function inventory(items) {
  const heap = [];
  for (const [deadline, profit] of [...items].sort((a,b) => a[0]-b[0])) {
    let i = heap.length;
    heap.push(profit);
    while (i > 0) {
      const parent = (i-1) >> 1;
      if (heap[parent] <= profit) break;
      heap[i] = heap[parent];
      i = parent;
    }
    heap[i] = profit;
    if (heap.length <= deadline) continue;
    const last = heap.pop();
    if (!heap.length) continue;
    i = 0;
    while (2*i+1 < heap.length) {
      let j = 2*i+1;
      if (j+1 < heap.length && heap[j+1] < heap[j]) j++;
      if (heap[j] >= last) break;
      heap[i] = heap[j];
      i = j;
    }
    heap[i] = last;
  }
  return heap.reduce((a,b) => a+b, 0) % 1000000007;
}
console.log(JSON.stringify(inventory([[1,5],[1,8],[2,3]])));
```

```text
11
```

````

[Solve Flipkart's Challenge in Effective Inventory Management in the Practice Center](/practice/code/flipkart-s-challenge-in-effective-inventory-management/)

## Match positions on a line

### By hand

Mice start at 1 and 3. Holes are at 2 and 9. Which mouse should travel to 9?

<details><summary>Reveal the reasoning</summary>

Send 3 to 9. It takes six seconds while the other takes one. Crossing the two routes takes eight seconds.

</details>

### Step 1 · Compare assignments

There are n! assignments. Minimizing each mouse’s own walk in input order also fails. A close hole can matter much more to another mouse.

### Step 2 · Minimize the longest walk by uncrossing routes

Sort both lists. Pair the first mouse with the first hole and continue by rank. All mice run at once, so record the maximum distance. A crossing can always be removed without increasing that maximum.

| Mouse | Assigned hole | Time |
| --- | --- | --- |
| −4 | 0 | 4 |
| 2 | 4 | 2 |
| 4 | 5 | 1 |

If x ≤ y and a ≤ b, both uncrossed distances are bounded by the larger of the two crossed distances. Repeated uncrossing yields the sorted assignment. O(n log n) time and O(n) copy space.

### Run the example

````carousel

```python
def last_mouse(mice, holes):
    times = [abs(x-y) for x,y in zip(sorted(mice), sorted(holes))]
    return max(times, default=0)

print(last_mouse([4,-4,2],[4,0,5]))
```

```text
4
```

<!-- slide -->

```javascript
function last_mouse(mice, holes) {
  const x = [...mice].sort((a,b) => a-b);
  const y = [...holes].sort((a,b) => a-b);
  let time = 0;
  for (let i = 0; i < x.length; i++)
    time = Math.max(time, Math.abs(x[i]-y[i]));
  return time;
}
console.log(JSON.stringify(last_mouse([4,-4,2],[4,0,5])));
```

```text
4
```

````

[Solve Assign Mice to Holes in the Practice Center](/practice/code/assign-mice-to-holes/)

## Gather people into a block

### By hand

For x..x.x the occupied indices are 0, 3 and 5. Where should a three-seat block begin?

<details><summary>Reveal the reasoning</summary>

At 2. Destinations 2, 3, 4 require two moves right, no move, and one move left. Total three.

</details>

### Step 1 · Try all block positions

Try each possible block start and add every walking distance. For a half-full row this repeats quadratic work.

### Step 2 · Account for the space each person occupies

Preserve the order of people. Person i must end at start + i. Subtract i from the original position so everyone is now aiming for the same block start. The median of these adjusted positions minimizes the total distance.

![The middle person stays at 3. The other two move a total of three seats.](images/block.svg)

*The middle person stays at 3. The other two move a total of three seats.*

| Person i | Position | Adjusted | Destination | Moves |
| --- | --- | --- | --- | --- |
| 0 | 0 | 0 | 2 | 2 |
| 1 | 3 | 2 | 3 | 0 |
| 2 | 5 | 3 | 4 | 1 |

If the block starts at s, person i moves from p[i] to s+i. The cost is the sum of distances from p[i]−i to s. A median minimizes it. Move inward in order from the center to avoid collisions. O(n) time and space.

### Run the example

````carousel

```python
def seat_moves(row):
    positions = [i for i,ch in enumerate(row) if ch == 'x']
    if not positions:
        return 0
    offsets = [i-j for j,i in enumerate(positions)]
    start = offsets[len(offsets)//2]
    return sum(abs(x-start) for x in offsets) % 10000003

print(seat_moves("x..x.x"))
```

```text
3
```

<!-- slide -->

```javascript
function seat_moves(row) {
  const offsets = [];
  for (let i = 0; i < row.length; i++)
    if (row[i] === "x") offsets.push(i-offsets.length);
  if (!offsets.length) return 0;
  const start = offsets[Math.floor(offsets.length/2)];
  return offsets.reduce((sum,x) => sum+Math.abs(x-start), 0) % 10000003;
}
console.log(JSON.stringify(seat_moves("x..x.x")));
```

```text
3
```

````

[Solve Seats in the Practice Center](/practice/code/seats/)

## Make change with powers of five

### By hand

Make 47 using 1, 5, 25 and higher powers of five. How many coins?

<details><summary>Reveal the reasoning</summary>

One 25, four 5s and two 1s give seven coins. Five 5s could be replaced by a single 25.

</details>

### Step 1 · Build an amount table

A table of best counts for every amount up to the target works, but cannot scale to a target of a billion billion.

### Step 2 · Carry groups of five equal coins

Divide by five repeatedly. Each remainder tells you how many coins of the current size remain after all carries. Add those digits.

| Amount | Quotient | Remainder | Coin size |
| --- | --- | --- | --- |
| 47 | 9 | 2 | 1 |
| 9 | 1 | 4 | 5 |
| 1 | 0 | 1 | 25 |

If a plan contains five equal coins a carry strictly improves it. The unique representation without such a carry is the base-five expansion. Sum the digits in O(log(amount+1)) time with constant auxiliary space.

For amounts above JavaScript’s safe integer range, pass a BigInt or a decimal string to preserve every digit.

### Run the example

````carousel

```python
def coin_count(amount):
    count = 0
    while amount:
        amount, digit = divmod(amount, 5)
        count += digit
    return count

print(coin_count(47))
```

```text
7
```

<!-- slide -->

```javascript
function coin_count(amount) {
  let n = BigInt(amount), count = 0;
  while (n > 0n) {
    count += Number(n % 5n);
    n /= 5n;
  }
  return count;
}
console.log(JSON.stringify(coin_count(47)));
```

```text
7
```

````

[Solve Another Coin Problem in the Practice Center](/practice/code/another-coin-problem/)

## Price seats as they sell

### By hand

Two ships have 2 and 3 seats. Sell three tickets. Can revenue range from five to seven?

<details><summary>Reveal the reasoning</summary>

No. For the maximum sell 3, 2, 2. For the minimum sell 2, 1, 3, which totals six. The proposed lower bound of five is unattainable.

</details>

### Step 1 · Enumerate ticket choices

Branch on every nonempty ship for every sale. Even a scan for each next price costs buyers times ships.

### Step 2 · Update the price after every sale

Each ship offers a descending sequence of prices. For the maximum, take the largest current price. For the minimum, empty the smallest positive ship before starting another. Zero seats means no ticket. Run the two simulations independently.

| Sale | Max price | Max total | Min price | Min total |
| --- | --- | --- | --- | --- |
| 1 | 3 | 3 | 2 | 2 |
| 2 | 2 | 5 | 1 | 3 |
| 3 | 2 | 7 | 3 | 6 |

Each sale lowers that ship’s next price. For maximum revenue the largest available head dominates every hidden price. For minimum revenue concentrating sales on the smallest ship unlocks still cheaper tickets. An exchange between two partly used ships favors exhausting the smaller one first. O(n + buyers log(n+1)) time and O(n) storage.

### Run the example

````carousel

```python
def ticket_range(seats, buyers):
    import heapq
    def sell(sign):
        heap = [sign*x for x in seats if x]
        heapq.heapify(heap)
        total = 0
        for _ in range(buyers):
            price = sign*heapq.heappop(heap)
            total += price
            if price > 1:
                heapq.heappush(heap, sign*(price-1))
        return total
    return [sell(-1), sell(1)]

print(ticket_range([2,3],3))
```

```text
[7, 6]
```

<!-- slide -->

```javascript
function ticket_range(seats, buyers) {
  function sell(maximize) {
    const heap = [];
    const better = (a,b) => maximize ? a > b : a < b;
    function sink(i) {
      while (2*i+1 < heap.length) {
        let j = 2*i+1;
        if (j+1 < heap.length && better(heap[j+1], heap[j])) j++;
        if (!better(heap[j], heap[i])) break;
        [heap[i],heap[j]] = [heap[j],heap[i]];
        i = j;
      }
    }
    for (const x of seats) if (x > 0) heap.push(x);
    for (let i = (heap.length >> 1)-1; i >= 0; i--) sink(i);
    let total = 0;
    for (let i = 0; i < buyers; i++) {
      total += heap[0];
      if (--heap[0] === 0) {
        const last = heap.pop();
        if (heap.length) heap[0] = last;
      }
      sink(0);
    }
    return total;
  }
  return [sell(true), sell(false)];
}
console.log(JSON.stringify(ticket_range([2,3],3)));
```

```text
[7,6]
```

````

[Solve The ship company in the Practice Center](/practice/code/the-ship-company/)

## Flip a fixed window

### By hand

Can you make 000 all ones using only windows of two?

<details><summary>Reveal the reasoning</summary>

Flip the first two to obtain 110. The final zero is stranded. Flipping the last pair would break the middle one. Return −1.

</details>

### Step 1 · Rewrite every bit in the window

Trying every subset of starts takes exponential time. Even making forced flips by rewriting each window can cost O(nb).

### Step 2 · Repair the leftmost unresolved bit

Sweep left to right. Expire earlier flips before reading the current bit. If the bit after active flips is zero, the only remaining move covering it starts here. Toggle the running parity and schedule a second toggle b positions later. Reject if the new window would extend past the end.

![The two middle bits flip twice. Each endpoint flips once.](images/windows.svg)

*The two middle bits flip twice. Each endpoint flips once.*

| Index in 0110 | Original | Active before choice | Move for width 3 |
| --- | --- | --- | --- |
| 0 | 0 | even | flip |
| 1 | 1 | odd | flip |
| 2 | 1 | even | none |
| 3 | 0 | odd | none |

No later start can repair the current bit. Flipping twice at the same start cancels, so the parity of each start is forced. Mark its expiration b places later. O(n) time and O(n) space.

### Run the example

````carousel

```python
def window_flips(bits, b):
    ends = [0]*(len(bits)+1)
    parity = moves = 0
    for i, ch in enumerate(bits):
        parity ^= ends[i]
        if int(ch) == parity:
            if i+b > len(bits):
                return -1
            moves += 1
            parity ^= 1
            ends[i+b] = 1
    return moves

print(window_flips("0110",3))
```

```text
2
```

<!-- slide -->

```javascript
function window_flips(bits, b) {
  const ends = Array(bits.length+1).fill(0);
  let parity = 0, moves = 0;
  for (let i = 0; i < bits.length; i++) {
    parity ^= ends[i];
    if (Number(bits[i]) === parity) {
      if (i+b > bits.length) return -1;
      parity ^= 1;
      ends[i+b] = 1;
      moves++;
    }
  }
  return moves;
}
console.log(JSON.stringify(window_flips("0110",3)));
```

```text
2
```

````

[Solve Binary Strings in the Practice Center](/practice/code/binary-strings/)

## Tricks and traps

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

## Cheat sheet

- **Earliest finish** — Exchange the first job and keep the suffix.
- **Two passes** — Use the larger directional requirement.
- **Min-heap** — Keep at most d purchases by deadline d.
- **Sorted pairing** — Minimize the longest walk by uncrossing routes.
- **Median of offsets** — Account for the space each person occupies.
- **Base five** — Carry groups of five equal coins.
- **Price heaps** — Update the price after every sale.
- **Forced parity** — Repair the leftmost unresolved bit.

## Practice

**1.** Which pair can share one studio?

<details><summary>Check your answer</summary>

[1,3) and [3,5). The end is exclusive so a new job can begin at the boundary.

</details>

**2.** For ratings 3, 2, 1 what is the least total candy?

<details><summary>Check your answer</summary>

6. The last child needs one, the middle two and the first three.

</details>

**3.** Mice at 1 and 6 go to holes at 3 and 9. What is the minimum time?

<details><summary>Check your answer</summary>

3. The sorted routes take two and three seconds simultaneously.

</details>

**4.** What is the maximum revenue for two sales from ships with 2 and 4 seats?

<details><summary>Check your answer</summary>

7. Sell at four then three on the larger ship.

</details>

## Project · Audit a room calendar

Build a booking checker. Generate every subset of up to ten requests and reject any schedule whose sorted intervals overlap. Compare its best count with the greedy schedule. Now add a fee to every request and find the smallest input where the best count and best revenue disagree.

## Interview questions

> [!interview] Would choosing the shortest duration first work?
> No. Requests [0,4), [3,5) and [4,8) give a counterexample. The shortest overlaps both other requests, which fit together. The quantity that matters is how early the remaining day can begin.

> [!interview] Can equally rated children receive different counts?
> Yes. In 1, 2, 2 the allocation 1, 2, 1 is valid and minimal. The first 2 must beat its left neighbor. The other has no lower neighbor.

> [!interview] Why delay the modulus?
> A profit of 1,000,000,008 would look like one after reduction. A heap comparing reduced values could discard the most valuable choice. Use the true profits to decide and reduce only the returned total.

> [!interview] Does this argument work on a street map?
> The proof uses a line order and intervals of reachable holes. A road network with barriers can break those intervals. Build a graph of feasible assignments at a proposed time and test whether a complete matching exists.

> [!interview] Why can positions be paired in their original order?
> Two people swapping order cannot improve a sum of distances on a line. Uncross their assigned destinations and the cost stays the same or decreases. Keeping order also avoids moving through another person.

> [!interview] What if each coin size is a multiple of the previous one?
> With unlimited supply and a unit coin, carry the required number of smaller coins into each larger one. The ratios can differ. At each step the remainder determines the smallest possible count at that size.

> [!interview] Why does the largest-first proof differ from the smallest-first proof?
> Every hidden future price is below an exposed price, proving the maximum directly. For the minimum, cheap future prices are hidden. You must justify why unlocking them by draining a small ship is optimal.

> [!interview] Can you reduce the expiry array?
> Only the next b expirations matter. Use a circular buffer of length b and clear the current entry before recording a new start. A queue of active start positions is another option.

## Quiz

1. Which first activity leaves the most time for later jobs?
2. What does exchanging the first request prove?
3. What do equal adjacent ratings require?
4. Mice at 1 and 6 go to holes at 3 and 9. What is the minimum time?
5. How many powers-of-five coins make 31 optimally?
6. What happens to two flips starting at the same index?

<details><summary>Check your answers</summary>

1. Earliest finish. An earlier finish cannot block a job that followed a later finish.
2. Some optimum can start with our choice. Replacing the first job preserves every later compatible booking.
3. No comparison. Only a strictly higher rating imposes a constraint.
4. 3. The sorted routes take two and three seconds simultaneously.
5. 3. One each of 25, 5 and 1 is the fully carried representation.
6. They cancel. Every covered bit is inverted twice.

</details>

[Take the full 16-question quiz with explanations](/practice/quiz/greedy-algorithms/)

## Glossary

- **Exchange argument** — Replacing a choice in an optimal plan without making the result worse.
- **Lower bound** — A quantity that every feasible allocation must reach.
- **Deadline** — The exclusive upper limit on a unit job’s slot.
- **Bottleneck cost** — The largest individual distance in a matching.
- **Offset** — An occupied position minus its rank among occupied seats.
- **Carry** — Replacing five equal coins by one of the next denomination.
- **Marginal price** — What the next sale earns given earlier sales.
- **Parity** — Whether the number of active flips is odd or even.

## Practice problems for this lecture

| Problem | What to work out | Level | |
|---|---|---|---|
| Distribute Candy | Satisfy both neighbors | Medium | [Solve it now](/practice/code/distribute-candy/) |
| Finish Maximum Jobs | Schedule the most jobs | Easy | [Solve it now](/practice/code/finish-maximum-jobs/) |
| Flipkart's Challenge in Effective Inventory Management | Keep the most valuable purchases | Easy | [Solve it now](/practice/code/flipkart-s-challenge-in-effective-inventory-management/) |
| Assign Mice to Holes | Match positions on a line | Easy | [Solve it now](/practice/code/assign-mice-to-holes/) |
| Seats | Gather people into a block | Medium | [Solve it now](/practice/code/seats/) |
| Another Coin Problem | Make change with powers of five | Easy | [Solve it now](/practice/code/another-coin-problem/) |
| The ship company | Price seats as they sell | Easy | [Solve it now](/practice/code/the-ship-company/) |
| Binary Strings | Flip a fixed window | Easy | [Solve it now](/practice/code/binary-strings/) |

## Go deeper on the site

- [Lecture 70 on the problem map](/practice/problem-map/#lecture-70)
- [Advanced DSA 3](../README.md)
- [Tree traversals](../../05-advanced-dsa-2/14-trees-1/README.md)

## Further reading & sources

- [Princeton · Interval scheduling and greedy algorithms](https://www.cs.princeton.edu/~wayne/kleinberg-tardos/pdf/04GreedyAlgorithmsI.pdf#page=14)

## Next

Previous: [Heaps 2](../10-heaps-2/README.md) · Next: [Backtracking 1](../12-backtracking-1/README.md) · Track overview: [Track: Advanced DSA 3](../README.md)
