# Day 79. Build with scripts/dev/code-problem-builder.py.
PROBLEMS = [
    P(
        slug='unbounded-knapsack',
        title='Unbounded Knapsack',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/04-dynamic-programming-4/README.md',
        difficulty='intermediate',
        description='Maximise value within a capacity when each item can be used unlimited times.',
        statement=r'''Write `unbounded(weights, values, capacity)`. Maximize total value with total weight at most capacity. Each item type is reusable without limit. The two equal-length lists hold at most 100 types. Weights are positive integers up to 10000, values are integers in [0,100000]. Capacity is an integer from 0 to 10000.

**Examples**

```python
unbounded([2,3],[4,5],6)  # 12
unbounded([3],[7],7)  # 14
```''',
        starter=r'''def unbounded(weights, values, capacity):
    ...''',
        tests=r'''assert unbounded([2,3],[4,5],6) == 12
assert unbounded([3],[7],7) == 14
assert unbounded([],[],4) == 0
assert unbounded([4],[9],2) == 0
assert unbounded([1],[2],0) == 0
assert unbounded([2,4],[3,8],9) == 16
assert unbounded([1,3],[1,5],4) == 6''',
        solution=r'''def unbounded(weights, values, capacity):
    best = [0]*(capacity+1)
    for w,v in zip(weights, values):
        for c in range(w, capacity+1):
            best[c] = max(best[c], best[c-w]+v)
    return best[capacity]''',
        hints=['What remains after buying one copy?', 'Process capacities upwards.', 'A smaller capacity can already include this type.'],
        explanation='At capacity c, skipping keeps the old answer. Taking a copy adds its value to the best answer at c−w including this type. Ascending capacities allow repeats. O(nC) time and O(C) space.',
    ),
    P(
        slug='buying-candies',
        title='Buying Candies',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/04-dynamic-programming-4/README.md',
        difficulty='intermediate',
        description='Buy candy packets (each with a sweetness and cost) within a budget to maximise total sweetness (unbounded knapsack).',
        statement=r'''Write `sweetness(counts, scores, prices, budget)`. Type i is a packet with counts[i] candies, each worth scores[i] sweetness. Buy whole packets at prices[i], with unlimited copies and total cost at most budget. Return maximum sweetness. Equal-length lists of up to 100 positive integers each at most 1000. Budget is an integer in [0,10000].

**Examples**

```python
sweetness([2,1],[3,8],[3,4],6)  # 12
sweetness([3],[5],[2],5)  # 30
```''',
        starter=r'''def sweetness(counts, scores, prices, budget):
    ...''',
        tests=r'''assert sweetness([2,1],[3,8],[3,4],6) == 12
assert sweetness([3],[5],[2],5) == 30
assert sweetness([],[],[],3) == 0
assert sweetness([2],[1],[3],0) == 0
assert sweetness([1,4],[8,3],[3,5],8) == 20
assert sweetness([4],[3],[5],4) == 0
assert sweetness([2,3],[1,2],[1,1],2) == 12''',
        solution=r'''def sweetness(counts, scores, prices, budget):
    best = [0]*(budget+1)
    for n,s,p in zip(counts, scores, prices):
        for b in range(p, budget+1):
            best[b] = max(best[b], best[b-p] + n*s)
    return best[budget]''',
        hints=['Find the value of a full packet.', 'The weight is the packet price.', 'Use increasing budgets for repeat purchases.'],
        explanation='A packet contributes count times score while consuming its price once. After a purchase the same type is available in the smaller subproblem. O(types × budget) time and O(budget) space.',
    ),
    P(
        slug='tushar-s-birthday-party',
        title="Tushar's Birthday Party",
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/04-dynamic-programming-4/README.md',
        difficulty='intermediate',
        description='Each friend must eat exactly their capacity from unlimited dishes (with fill and cost); minimise the total cost.',
        statement=r'''Write `party_cost(needs, fills, costs)`. Each guest must receive exactly their required fill. Dishes cannot be split or shared. Dish i supplies fills[i] for costs[i] and can be ordered repeatedly. Return minimum combined cost, or -1 if impossible. Up to 1000 integer needs in [0,10000] and up to 100 dish types with positive integer fills and costs no larger than 10000.

**Examples**

```python
party_cost([2,3],[1,2],[3,4])  # 11
party_cost([3],[2],[1])  # -1
```''',
        starter=r'''def party_cost(needs, fills, costs):
    ...''',
        tests=r'''assert party_cost([2,3],[1,2],[3,4]) == 11
assert party_cost([3],[2],[1]) == -1
assert party_cost([],[],[]) == 0
assert party_cost([0],[],[]) == 0
assert party_cost([4,4],[2],[3]) == 12
assert party_cost([1,2],[3],[1]) == -1
assert party_cost([5],[2,3],[2,5]) == 7
assert party_cost([2,2],[4],[1]) == -1''',
        solution=r'''def party_cost(needs, fills, costs):
    from math import inf
    dp = [0] + [inf]*max(needs, default=0)
    for f,c in zip(fills, costs):
        for t in range(f, len(dp)):
            dp[t] = min(dp[t], dp[t-f]+c)
    answer = sum(dp[t] for t in needs)
    return -1 if answer == inf else answer''',
        hints=['Each guest has an independent exact target.', 'Start all positive fills unreachable.', 'Solve once up to the largest need and reuse the costs.'],
        explanation='A last dish of fill f extends an exact solution for t−f. Infinity protects impossible remainders. Sum separate answers because dishes cannot be shared. O(types × max need + guests) time and O(max need + 1) extra space.',
    ),
    P(
        slug='ways-to-send-the-signal',
        title='Ways to send the signal',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/04-dynamic-programming-4/README.md',
        difficulty='beginner',
        description='Count binary strings of length A with no two adjacent 1s.',
        statement=r'''Write `signals(n)`. Count binary strings of length n containing no consecutive ones. Return the result modulo 1,000,000,007. Include the empty string for n = 0. Integer n lies in [0,100000].

**Examples**

```python
signals(3)  # 5
signals(0)  # 1
```''',
        starter=r'''def signals(n):
    ...''',
        tests=r'''assert signals(3) == 5
assert signals(0) == 1
assert signals(1) == 2
assert signals(2) == 3
assert signals(5) == 13
assert signals(7) == 34
assert signals(50) == 951279875''',
        solution=r'''def signals(n):
    zero, one = 1, 0
    mod = 1_000_000_007
    for _ in range(n):
        zero, one = (zero+one) % mod, zero
    return (zero+one) % mod''',
        hints=['Separate strings ending in zero and one.', 'Appending a zero is always allowed.', 'A one requires a preceding zero or an empty prefix.'],
        explanation='A zero extends any legal string. A one extends only a zero-ending string. Treat the empty prefix as zero-ending. O(n) time and O(1) space.',
    ),
]
