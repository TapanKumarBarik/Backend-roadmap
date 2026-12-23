# Day 73. Build with scripts/dev/code-problem-builder.py.
PROBLEMS = [
    P(
        slug='distribute-candy',
        title='Distribute Candy',
        topic='stacks-heaps-and-intervals',
        module='sde-program/06-advanced-dsa-3/11-greedy-algorithms/README.md',
        difficulty='intermediate',
        description='Give candies to children in a line, at least one each, with higher-rated children getting more than neighbours; minimise total candies.',
        statement=r'''Write `minimum_candy(ratings)`. Give each child at least one candy. Each child with a strictly higher rating than an immediate neighbor must get more than that neighbor. Return the minimum total. Up to 100,000 integer ratings. Equal ratings impose no constraint.

**Examples**

```python
minimum_candy([1,0,2])  # 5
minimum_candy([1,2,2])  # 4
```''',
        starter=r'''def minimum_candy(ratings):
    ...''',
        tests=r'''assert minimum_candy([1,0,2]) == 5
assert minimum_candy([1,2,2]) == 4
assert minimum_candy([]) == 0
assert minimum_candy([5]) == 1
assert minimum_candy([4,3,2,1]) == 10
assert minimum_candy([1,3,4,5,2]) == 11
assert minimum_candy([1,2,3,2,1]) == 9
assert minimum_candy([2,2,2,2]) == 4''',
        solution=r'''def minimum_candy(ratings):
    gifts = [1]*len(ratings)
    for i in range(1, len(ratings)):
        if ratings[i] > ratings[i-1]:
            gifts[i] = gifts[i-1]+1
    for i in range(len(ratings)-2, -1, -1):
        if ratings[i] > ratings[i+1]:
            gifts[i] = max(gifts[i], gifts[i+1]+1)
    return sum(gifts)''',
        hints=['Separate left and right requirements.', 'Count rising runs from each direction.', 'Take the larger lower bound at each child.'],
        explanation='The left pass gives the minimum consistent with the left neighbor. The reverse pass enforces the right bound while preserving any larger left bound. These bounds are individually necessary and jointly feasible. O(n) time and space.',
    ),
    P(
        slug='finish-maximum-jobs',
        title='Finish Maximum Jobs',
        topic='stacks-heaps-and-intervals',
        module='sde-program/06-advanced-dsa-3/11-greedy-algorithms/README.md',
        difficulty='beginner',
        description='Select the maximum number of non-overlapping jobs given start and finish times.',
        statement=r'''Write `max_jobs(jobs)`. Each job is [start, finish] with integer start < finish. A job may start exactly when another finishes. Return the largest number one worker can finish without overlaps. Up to 100,000 jobs, times can be negative.

**Examples**

```python
max_jobs([[1,3],[2,5],[3,4]])  # 2
max_jobs([[0,9],[1,2],[2,3],[3,4]])  # 3
```''',
        starter=r'''def max_jobs(jobs):
    ...''',
        tests=r'''assert max_jobs([[1,3],[2,5],[3,4]]) == 2
assert max_jobs([[0,9],[1,2],[2,3],[3,4]]) == 3
assert max_jobs([]) == 0
assert max_jobs([[-5,-3],[-3,-1]]) == 2
assert max_jobs([[2,4],[2,4]]) == 1
assert max_jobs([[1,2]]) == 1
assert max_jobs([[4,5],[1,4],[2,3],[3,6]]) == 2''',
        solution=r'''def max_jobs(jobs):
    end, count = None, 0
    for start, finish in sorted(jobs, key=lambda job: job[1]):
        if end is None or start >= end:
            end = finish
            count += 1
    return count''',
        hints=['Which first job leaves most of the timeline free?', 'Sort by finish time.', 'A start equal to the last finish is legal.'],
        explanation='Replace the first job in an optimal plan by the earliest finisher. Every later job still fits. Repeat on the remaining time. Sorting costs O(n log n) time and O(n) copy space.',
    ),
    P(
        slug='flipkart-s-challenge-in-effective-inventory-management',
        title="Flipkart's Challenge in Effective Inventory Management",
        topic='stacks-heaps-and-intervals',
        module='sde-program/06-advanced-dsa-3/11-greedy-algorithms/README.md',
        difficulty='beginner',
        description='Each item has an expiry time and profit; choose items to buy, one per time unit, to maximise profit (greedy with a heap).',
        statement=r'''Write `inventory(items)`. Each [deadline, profit] allows one purchase in an integer slot from 0 up to deadline−1. At most one purchase per slot. Return the maximum total profit modulo 1,000,000,007. Up to 100,000 items with both integers from 0 to 10^9.

**Examples**

```python
inventory([[1,5],[1,8],[2,3]])  # 11
inventory([[0,100],[1,4]])  # 4
```''',
        starter=r'''def inventory(items):
    ...''',
        tests=r'''assert inventory([[1,5],[1,8],[2,3]]) == 11
assert inventory([[0,100],[1,4]]) == 4
assert inventory([]) == 0
assert inventory([[1,1],[1,2],[1,3]]) == 3
assert inventory([[2,100],[2,30],[1,70]]) == 170
assert inventory([[2,1000000000],[2,1000000000]]) == 999999993
assert inventory([[3,2],[3,3],[1,10],[2,5]]) == 18''',
        solution=r'''def inventory(items):
    import heapq
    kept = []
    for deadline, profit in sorted(items):
        heapq.heappush(kept, profit)
        if len(kept) > deadline:
            heapq.heappop(kept)
    return sum(kept) % 1_000_000_007''',
        hints=['Sort by increasing deadline.', 'At deadline d only d purchases can have fit so far.', 'On overflow evict the least profitable accepted item.'],
        explanation='In deadline order each new task can violate only the current capacity. Removing any one accepted task restores feasibility. Dropping the minimum loses the least profit, retaining the best feasible selection at every capacity. Reduce only the final sum. O(n log n) time and O(n) space.',
    ),
    P(
        slug='assign-mice-to-holes',
        title='Assign Mice to Holes',
        topic='stacks-heaps-and-intervals',
        module='sde-program/06-advanced-dsa-3/11-greedy-algorithms/README.md',
        difficulty='beginner',
        description='Assign mice to holes to minimise the time at which the last mouse enters a hole (sort both arrays).',
        statement=r'''Write `last_mouse(mice, holes)`. Assign each mouse to a different hole on a line. A unit of distance takes one second. All mice move simultaneously and may pass one another. Return the minimum time until all arrive. Equal lengths up to 100,000, signed integer positions. Empty input takes zero seconds.

**Examples**

```python
last_mouse([4,-4,2],[4,0,5])  # 4
last_mouse([1,3],[3,1])  # 0
```''',
        starter=r'''def last_mouse(mice, holes):
    ...''',
        tests=r'''assert last_mouse([4,-4,2],[4,0,5]) == 4
assert last_mouse([1,3],[3,1]) == 0
assert last_mouse([],[]) == 0
assert last_mouse([-8],[2]) == 10
assert last_mouse([1,1,1],[2,3,4]) == 3
assert last_mouse([0,10],[4,5]) == 5
assert last_mouse([-3,9,0],[2,4,-1]) == 5''',
        solution=r'''def last_mouse(mice, holes):
    times = [abs(x-y) for x,y in zip(sorted(mice), sorted(holes))]
    return max(times, default=0)''',
        hints=['Consider a pair of crossed routes.', 'Swap the two destinations.', 'Match sorted ranks and take the slowest time.'],
        explanation='If x ≤ y and a ≤ b, both uncrossed distances are bounded by the larger of the two crossed distances. Repeated uncrossing yields the sorted assignment. O(n log n) time and O(n) copy space.',
    ),
    P(
        slug='seats',
        title='Seats',
        topic='stacks-heaps-and-intervals',
        module='sde-program/06-advanced-dsa-3/11-greedy-algorithms/README.md',
        difficulty='intermediate',
        description='Move people in a row of seats so they sit together with minimum total jumps.',
        statement=r'''Write `seat_moves(row)`. A row contains x for occupied and . for empty. Move one person to an adjacent empty seat per step. Return the minimum steps to form a consecutive block, modulo 10000003. Length at most 100,000.

**Examples**

```python
seat_moves('x..x.x')  # 3
seat_moves('....')  # 0
```''',
        starter=r'''def seat_moves(row):
    ...''',
        tests=r'''assert seat_moves('x..x.x') == 3
assert seat_moves('....') == 0
assert seat_moves('xxx') == 0
assert seat_moves('x...x') == 3
assert seat_moves('.x.x.x.x.') == 4
assert seat_moves('') == 0
assert seat_moves('.x.') == 0
assert seat_moves('x'*4000+'.'*5000+'x'*4000) == 9999997''',
        solution=r'''def seat_moves(row):
    positions = [i for i,ch in enumerate(row) if ch == 'x']
    if not positions:
        return 0
    offsets = [i-j for j,i in enumerate(positions)]
    start = offsets[len(offsets)//2]
    return sum(abs(x-start) for x in offsets) % 10000003''',
        hints=['Keep the left-to-right order.', 'Subtract the person index from each original position.', 'Minimize absolute distances to one common block start.'],
        explanation='If the block starts at s, person i moves from p[i] to s+i. The cost is the sum of distances from p[i]−i to s. A median minimizes it. Move inward in order from the center to avoid collisions. O(n) time and space.',
    ),
    P(
        slug='another-coin-problem',
        title='Another Coin Problem',
        topic='stacks-heaps-and-intervals',
        module='sde-program/06-advanced-dsa-3/11-greedy-algorithms/README.md',
        difficulty='beginner',
        description='Coins have values that are powers of 5; find the minimum number of coins summing to A.',
        statement=r'''Write `coin_count(amount)`. Use unlimited coins worth 1, 5, 25, 125 and every higher power of five. Return the minimum number for an integer amount from 0 through 10^18.

**Examples**

```python
coin_count(47)  # 7
coin_count(25)  # 1
```''',
        starter=r'''def coin_count(amount):
    ...''',
        tests=r'''assert coin_count(47) == 7
assert coin_count(25) == 1
assert coin_count(0) == 0
assert coin_count(1) == 1
assert coin_count(4) == 4
assert coin_count(5) == 1
assert coin_count(124) == 12
assert coin_count(125) == 1
assert coin_count(10**18) == 20''',
        solution=r'''def coin_count(amount):
    count = 0
    while amount:
        amount, digit = divmod(amount, 5)
        count += digit
    return count''',
        hints=['Five equal coins can always be exchanged.', 'A minimum representation uses at most four of each denomination.', 'Read the digits in base five.'],
        explanation='If a plan contains five equal coins a carry strictly improves it. The unique representation without such a carry is the base-five expansion. Sum the digits in O(log(amount+1)) time with constant auxiliary space.',
    ),
    P(
        slug='the-ship-company',
        title='The ship company',
        topic='stacks-heaps-and-intervals',
        module='sde-program/06-advanced-dsa-3/11-greedy-algorithms/README.md',
        difficulty='beginner',
        description="Sell tickets on ships where a ticket's price equals the empty seats left; find the maximum and minimum possible earnings.",
        statement=r'''Write `ticket_range(seats, buyers)`. A ticket costs the current number of free seats on its ship. Each sale consumes one seat. Return [maximum revenue, minimum revenue] for exactly buyers sales. Up to 100,000 ships with 0 to 10^9 seats each. The buyer count is between zero and the smaller of total seats and 100,000.

**Examples**

```python
ticket_range([2,3],3)  # [7, 6]
ticket_range([1,4,5],4)  # [16, 10]
```''',
        starter=r'''def ticket_range(seats, buyers):
    ...''',
        tests=r'''assert ticket_range([2,3],3) == [7, 6]
assert ticket_range([1,4,5],4) == [16, 10]
assert ticket_range([0,3],2) == [5, 5]
assert ticket_range([],0) == [0, 0]
assert ticket_range([2,2],2) == [4, 3]
assert ticket_range([5],5) == [15, 15]
assert ticket_range([5,1,1],1) == [5, 1]''',
        solution=r'''def ticket_range(seats, buyers):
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
    return [sell(-1), sell(1)]''',
        hints=['For maximum revenue take the largest live price.', 'For minimum revenue drain the smallest positive ship.', 'Use independent heaps for the two schedules.'],
        explanation='Each sale lowers that ship’s next price. For maximum revenue the largest available head dominates every hidden price. For minimum revenue concentrating sales on the smallest ship unlocks still cheaper tickets. An exchange between two partly used ships favors exhausting the smaller one first. O(n + buyers log(n+1)) time and O(n) storage.',
    ),
    P(
        slug='binary-strings',
        title='Binary Strings',
        topic='stacks-heaps-and-intervals',
        module='sde-program/06-advanced-dsa-3/11-greedy-algorithms/README.md',
        difficulty='beginner',
        description='Flip windows of B consecutive bits to turn the binary string into all 1s with the minimum number of operations.',
        statement=r'''Write `window_flips(bits, b)`. Flip every bit in any contiguous window of length b per move. Return the fewest moves to reach all ones, or -1 if impossible. The binary string has length 1 to 100,000 and 1 ≤ b ≤ length.

**Examples**

```python
window_flips('000',2)  # -1
window_flips('0011',2)  # 1
```''',
        starter=r'''def window_flips(bits, b):
    ...''',
        tests=r'''assert window_flips('000',2) == -1
assert window_flips('0011',2) == 1
assert window_flips('111',3) == 0
assert window_flips('010',1) == 2
assert window_flips('0000',2) == 2
assert window_flips('0010110',3) == -1
assert window_flips('0',1) == 1
assert window_flips('0110',3) == 2''',
        solution=r'''def window_flips(bits, b):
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
    return moves''',
        hints=['Process the first unfinished position.', 'Track whether an odd number of earlier windows cover it.', 'A remaining zero forces a flip starting here.'],
        explanation='No later start can repair the current bit. Flipping twice at the same start cancels, so the parity of each start is forced. Mark its expiration b places later. O(n) time and O(n) space.',
    ),
]
