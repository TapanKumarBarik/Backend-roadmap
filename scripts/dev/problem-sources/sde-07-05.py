# Day 80. Build with scripts/dev/code-problem-builder.py.
PROBLEMS = [
    P(
        slug='cutting-a-rod',
        title='Cutting a Rod',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/05-dynamic-programming-5/README.md',
        difficulty='intermediate',
        description='Cut a rod into pieces to maximise total price given the price of each length.',
        statement=r'''Write `rod_revenue(prices)`. A rod has length len(prices). A piece of length i earns prices[i−1]. Cut into positive integer lengths totaling the full rod, or leave it whole. Return maximum revenue. Up to 1000 nonnegative integer prices of at most 1000000.

**Examples**

```python
rod_revenue([1,5,8,9])  # 10
rod_revenue([2,3,7])  # 7
```''',
        starter=r'''def rod_revenue(prices):
    ...''',
        tests=r'''assert rod_revenue([1,5,8,9]) == 10
assert rod_revenue([2,3,7]) == 7
assert rod_revenue([]) == 0
assert rod_revenue([4]) == 4
assert rod_revenue([3,1,1,1]) == 12
assert rod_revenue([0,0]) == 0
assert rod_revenue([1,5,8,9,10,17,17,20]) == 22''',
        solution=r'''def rod_revenue(prices):
    best = [0]
    for length in range(1,len(prices)+1):
        best.append(max(prices[k-1]+best[length-k] for k in range(1,length+1)))
    return best[-1]''',
        hints=['Fix the first piece length.', 'The remaining rod is a smaller copy.', 'Include the option to take the whole length.'],
        explanation='Every cutting starts with some length k. Pair its revenue with the optimal remainder. Trying all k for all lengths costs O(n²) time and O(n) space.',
    ),
    P(
        slug='coin-sum-infinite',
        title='Coin Sum Infinite',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/05-dynamic-programming-5/README.md',
        difficulty='intermediate',
        description='Count the ways to make a sum using unlimited coins of given denominations.',
        statement=r'''Write `coin_ways(coins, amount)`. Return the number of unordered combinations of unlimited coins totaling amount, modulo 1,000,007. Coin values are distinct positive integers. Up to 100 denominations at most 10000. Integer amount from 0 to 10000. Count the empty combination once for zero.

**Examples**

```python
coin_ways([1,2,5],5)  # 4
coin_ways([2],3)  # 0
```''',
        starter=r'''def coin_ways(coins, amount):
    ...''',
        tests=r'''assert coin_ways([1,2,5],5) == 4
assert coin_ways([2],3) == 0
assert coin_ways([],0) == 1
assert coin_ways([],3) == 0
assert coin_ways([1,2],4) == 3
assert coin_ways([3,2,5],9) == 3
assert coin_ways([2,3],0) == 1
assert coin_ways([1,2,3,4,5,6,7,8,9],200) == 45001''',
        solution=r'''def coin_ways(coins, amount):
    ways = [1] + [0]*amount
    for c in coins:
        for s in range(c, amount+1):
            ways[s] = (ways[s]+ways[s-c]) % 1_000_007
    return ways[amount]''',
        hints=['Decide whether order matters.', 'Process one denomination at a time.', 'Sweep upward to allow multiple copies.'],
        explanation='After processing a type, ways[s] counts multisets using only types seen so far. Taking a coin extends the same row at s−coin. The type order gives each multiset one representation. O(nA) time and O(A) space.',
    ),
    P(
        slug='0-1-knapsack-ii',
        title='0-1 Knapsack II',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/05-dynamic-programming-5/README.md',
        difficulty='intermediate',
        description='0/1 knapsack where values are small and weights large; DP over value instead of weight.',
        statement=r'''Write `value_pack(weights, values, capacity)`. Each item may be taken once. Return the maximum total value within capacity. Up to 100 items with integer weights in [1,10^9] and values in [1,100]. The two arrays have equal length. Integer capacity from 0 to 10^12. Avoid a table indexed by capacity.

**Examples**

```python
value_pack([6,4,3],[4,3,2],7)  # 5
value_pack([8],[3],7)  # 0
```''',
        starter=r'''def value_pack(weights, values, capacity):
    ...''',
        tests=r'''assert value_pack([6,4,3],[4,3,2],7) == 5
assert value_pack([8],[3],7) == 0
assert value_pack([],[],0) == 0
assert value_pack([2,2],[1,1],4) == 2
assert value_pack([2,8],[3,3],4) == 3
assert value_pack([10**9,10**9],[3,5],10**12) == 8
assert value_pack([4,5],[2,4],0) == 0''',
        solution=r'''def value_pack(weights, values, capacity):
    from math import inf
    total = sum(values)
    weight = [0] + [inf]*total
    for w,v in zip(weights, values):
        for s in range(total, v-1, -1):
            weight[s] = min(weight[s], weight[s-v]+w)
    return max(s for s in range(total+1) if weight[s] <= capacity)''',
        hints=['Which numerical dimension is actually small?', 'Minimize weight for each exact value.', 'Walk value totals downwards.'],
        explanation='Saving the least weight at a value dominates every heavier way of attaining that value. Descending updates enforce one use. Scan for the largest affordable value. O(nV) time and O(V) space for total value V.',
    ),
    P(
        slug='flip-array',
        title='Flip Array',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/05-dynamic-programming-5/README.md',
        difficulty='intermediate',
        description='Flip the signs of some elements so the total sum is the smallest non-negative value, using the minimum number of flips.',
        statement=r'''Write `fewest_flips(nums)`. Negate a subset of positions. Minimize the resulting sum subject to it remaining nonnegative. Among subsets attaining that sum return the smallest number of flipped positions. Up to 100 positive integers with total at most 20000.

**Examples**

```python
fewest_flips([1,2,3])  # 1
fewest_flips([8,4,5,7])  # 2
```''',
        starter=r'''def fewest_flips(nums):
    ...''',
        tests=r'''assert fewest_flips([1,2,3]) == 1
assert fewest_flips([8,4,5,7]) == 2
assert fewest_flips([]) == 0
assert fewest_flips([9]) == 0
assert fewest_flips([2,2,2]) == 1
assert fewest_flips([3,3,6]) == 1
assert fewest_flips([1,1,1,1,1]) == 2
assert fewest_flips([15,10,6]) == 1
assert fewest_flips([2,7]) == 1''',
        solution=r'''def fewest_flips(nums):
    from math import inf
    limit = sum(nums)//2
    count = [0] + [inf]*limit
    for x in nums:
        for s in range(limit, x-1, -1):
            count[s] = min(count[s], count[s-x]+1)
    return next(k for k in reversed(count) if k != inf)''',
        hints=['Flipping a value removes twice its magnitude.', 'Aim for the largest attainable sum up to half the total.', 'For that sum keep the fewest picks.'],
        explanation='A subset of sum s leaves total−2s. Restrict to s at most half the total and minimize item count for each exact s. Scan down to the first reachable sum. O(nS) time and O(S) space for total S.',
    ),
    P(
        slug='intersecting-chords-in-a-circle',
        title='Intersecting Chords in a Circle',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/05-dynamic-programming-5/README.md',
        difficulty='intermediate',
        description='Count the ways to draw A non-intersecting chords between 2A points on a circle (Catalan number).',
        statement=r'''Write `chord_ways(n)`. Arrange 2n labeled points on a circle. Pair every point with exactly one other point using straight chords. Count pairings with no interior crossings modulo 1,000,000,007. Rotations that change the pairs count separately. Integer n from 0 to 500.

**Examples**

```python
chord_ways(3)  # 5
chord_ways(0)  # 1
```''',
        starter=r'''def chord_ways(n):
    ...''',
        tests=r'''assert chord_ways(3) == 5
assert chord_ways(0) == 1
assert chord_ways(1) == 1
assert chord_ways(2) == 2
assert chord_ways(4) == 14
assert chord_ways(5) == 42
assert chord_ways(10) == 16796
assert chord_ways(20) == 564120378''',
        solution=r'''def chord_ways(n):
    ways = [1]
    for p in range(1, n+1):
        total = sum(ways[k]*ways[p-1-k] for k in range(p))
        ways.append(total % 1_000_000_007)
    return ways[n]''',
        hints=['Fix the partner of point one.', 'Each side must have an even number of remaining points.', 'Multiply counts for the two sides, then add over partners.'],
        explanation='If the first chord leaves k pairs on one side, there are n−1−k on the other. No valid chord can cross between them. Independent choices multiply and alternative first partners add. O(n²) time, O(n) space.',
    ),
]
