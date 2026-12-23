# SDE Program, track 06, lecture 68 (Heaps 1). The problem map sets eight coding problems for this lecture's day (Day 71); the lecture teaches three of them in full: Magician and Chocolates (the largest bag, again
# and again, with a max-heap), Connect ropes (the two shortest ropes, again and again, with a min-heap) and B Closest Points to Origin (the best B of many, with a heap of size B). The last was written for
# lecture 43 (sort-and-cut), so only the first two are new here, and the lecture solves the third with a heap. The map gives a one-line description and not a statement, so ours are our own. Every answer is checked against a slow version on small inputs, and the big tests (100,000 values) are checked against a different method:
# the constants of Magician and Chocolates were computed by sorting every value that a bag can ever give (c, c // 2, c // 4, ...) and adding the largest `minutes` of them.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-06-09-heaps-1.py
LECTURE = 'sde-program/06-advanced-dsa-3/09-heaps-1/README.md'

PROBLEMS = [
P(
    slug='magician-and-chocolates', title='Magician and Chocolates', topic='stacks-heaps-and-intervals', difficulty='intermediate', module=LECTURE,
    description='Eat the largest bag of chocolates in every minute, after which it refills to half, and report the most that can be eaten, by keeping the bags in a max-heap and replacing the top.',
    related=[
        {'slug': 'connect-ropes', 'why': 'The smallest two, again and again, with a min-heap: the same loop with the other end of the order.'},
        {'slug': 'b-closest-points-to-origin', 'why': 'A heap that holds only the best few of many, with the worst of them on top.'},
        {'slug': 'merge-k-sorted-lists', 'why': 'Another problem that takes the smallest front value again and again from a heap.'},
    ],
    statement=r'''A magician has `len(bags)` bags of chocolates, and `bags[i]` is the number of chocolates in bag `i`. In every minute the magician picks one bag, eats **all** of its chocolates, and the bag is then refilled with **half** of what it had (rounded down).

Write `eaten(minutes, bags)`, which returns the **most** chocolates the magician can eat in `minutes` minutes, **modulo 1,000,000,007**.

- `1 <= minutes <= 100,000`, `1 <= len(bags) <= 100,000`, and `0 <= bags[i] <= 1,000,000,000`.
- A bag with no chocolates stays empty, and the magician may still pick it.
- Looking at every bag in every minute takes `minutes * len(bags)` steps, which is far too slow.

**Examples**

```python
eaten(3, [6, 5])               # 14
eaten(5, [2, 4, 6, 8, 10])     # 33
eaten(4, [10, 7, 4])           # 26
```

For the first: eat 6 (the bag refills with 3), eat 5 (refills with 2), eat 3: `6 + 5 + 3 = 14`.''',
    starter=r'''def eaten(minutes, bags):
    """Return the most chocolates that can be eaten in `minutes` minutes, modulo 1000000007."""
    ...''',
    tests=r'''assert eaten(3, [6, 5]) == 14
assert eaten(5, [2, 4, 6, 8, 10]) == 33
assert eaten(4, [10, 7, 4]) == 26
assert eaten(1, [0]) == 0
assert eaten(1, [9]) == 9
assert eaten(5, [1]) == 1
assert eaten(3, [0, 0, 0]) == 0
assert eaten(2, [8, 8]) == 16
assert eaten(3, [8, 8]) == 20
assert eaten(10, [3, 3, 3]) == 12
assert eaten(4, [1000000000]) == 1875000000 % 1000000007
assert eaten(2, [1000000000, 1000000000]) == 2000000000 % 1000000007

state = [4242]


def rnd(m):
    state[0] = (state[0] * 7919 + 13) % 1000003
    return state[0] % m


def slow(minutes, bags):
    bags = list(bags)
    total = 0
    for _ in range(minutes):
        best = bags.index(max(bags))
        total += bags[best]
        bags[best] //= 2
    return total % 1000000007


for _ in range(400):
    n = 1 + rnd(8)
    bags = [rnd(40) for _ in range(n)]
    minutes = 1 + rnd(20)
    assert eaten(minutes, list(bags)) == slow(minutes, bags), (minutes, bags)

state = [777]
big = [rnd(1000000) * 1000 + rnd(1000) for _ in range(100000)]
assert eaten(100000, list(big)) == 849205680
assert eaten(12345, list(big)) == 427873292
assert eaten(1, list(big)) == 999992907
once = list(big)
assert eaten(5, once) == slow(5, once)
assert once == big, 'the list of bags must not be changed'
''',
    solution=r'''import heapq
def eaten(minutes, bags):
    mod = 1000000007
    heap = [-b for b in bags]
    heapq.heapify(heap)
    total = 0
    for _ in range(minutes):
        best = -heap[0]
        total += best
        heapq.heapreplace(heap, -(best // 2))
    return total % mod''',
    explanation=r'''**The slow way.** In every minute look at every bag to find the largest, eat it and halve it: `minutes * len(bags)` looks. For 50,000 bags and 50,000 minutes that is 2,500,000,000 looks.

**The observation.** Each minute asks "which bag is the largest *now*?", and then exactly **one** bag changes. That is a **max-heap**. Python's `heapq` is a min-heap, so store the **negatives**: the front, `heap[0]`, is then the negative of the largest. Each minute eat `-heap[0]`, and replace the top with its refilled value (`best // 2`, negated) with `heapq.heapreplace`, which is a pop and a push in one sift. Eating the largest bag every time is best: every bag gives its chocolates in the order `c, c // 2, c // 4, ...`, which only goes down, so the `minutes` largest of all those values are exactly the ones that the greedy takes.

**Checking it.** The tests compare with the slow way (400 random small cases) and, for 100,000 bags of up to 10^9, with the sum of the `minutes` largest values of the lists `c, c // 2, c // 4, ...`, computed by sorting all of them: a different method.

**Complexity.** O(n + minutes * log n) time and O(n) memory. A mistake to avoid: taking the total modulo 1,000,000,007 inside the loop on the values you refill, which would change the halving: take it **only on the total**.''',
    hints=[
        r'''Each minute you need the largest bag, and then only that one bag changes. Which structure gives the largest again and again?''',
        r'''Python's `heapq` is a min-heap. Store the negatives of the bag sizes so that the smallest stored value is the largest bag.''',
        r'''The refilled bag goes back where the eaten one was: `heapq.heapreplace(heap, new_value)` pops the top and pushes the new value with one sift. Take the modulo only on the total.''',
    ],
),
P(
    slug='connect-ropes', title='Connect ropes', topic='stacks-heaps-and-intervals', difficulty='intermediate', module=LECTURE,
    description='Join ropes of different lengths into one rope at the smallest total cost, where a join costs the sum of the two lengths, by taking the two shortest ropes from a min-heap again and again.',
    related=[
        {'slug': 'magician-and-chocolates', 'why': 'The largest again and again with a max-heap: the same loop, from the other end of the order.'},
        {'slug': 'b-closest-points-to-origin', 'why': 'A heap used to keep only the best few of many values.'},
        {'slug': 'merge-k-sorted-lists', 'why': 'A min-heap of fronts, from which the smallest is taken again and again.'},
    ],
    statement=r'''You have ropes of different lengths, and `ropes[i]` is the length of rope `i`. Joining two ropes gives one rope whose length is the **sum** of the two, and the join costs **that same sum**. Join all the ropes into **one** rope.

Write `min_cost(ropes)`, which returns the **smallest total cost** of doing it. A single rope costs 0.

- `1 <= len(ropes) <= 100,000`, and `1 <= ropes[i] <= 1,000,000`.
- Trying every order of joins is far too slow, and so is looking at every rope to find the two shortest each time.

**Examples**

```python
min_cost([4, 3, 2, 6])    # 29
min_cost([5, 2, 4, 1])    # 22
min_cost([7])             # 0
```

For the first: join 2 and 3 for 5, then 4 and 5 for 9, then 6 and 9 for 15: `5 + 9 + 15 = 29`. Joining in the order given costs 31.''',
    starter=r'''def min_cost(ropes):
    """Return the smallest total cost of joining all the ropes into one."""
    ...''',
    tests=r'''assert min_cost([4, 3, 2, 6]) == 29
assert min_cost([5, 2, 4, 1]) == 22
assert min_cost([7]) == 0
assert min_cost([1, 1]) == 2
assert min_cost([1, 2, 3]) == 9
assert min_cost([3, 3, 3, 3]) == 24
assert min_cost([1, 1, 1, 1, 1, 1, 1, 1]) == 24
assert min_cost([10, 1, 1]) == 14
assert min_cost([1000000, 1000000]) == 2000000

state = [31337]


def rnd(m):
    state[0] = (state[0] * 7919 + 13) % 1000003
    return state[0] % m


def slow(ropes):
    ropes = sorted(ropes)
    total = 0
    while len(ropes) > 1:
        joined = ropes[0] + ropes[1]
        total += joined
        ropes = sorted(ropes[2:] + [joined])
    return total


for _ in range(400):
    ropes = [1 + rnd(30) for _ in range(1 + rnd(12))]
    given = list(ropes)
    assert min_cost(ropes) == slow(given), given


def two_queues(ropes):
    """A different method: sort once, then keep the joined ropes in a second queue, which is already in order."""
    from collections import deque
    first, second, total = deque(sorted(ropes)), deque(), 0

    def take():
        if not second or (first and first[0] <= second[0]):
            return first.popleft()
        return second.popleft()

    while len(first) + len(second) > 1:
        joined = take() + take()
        total += joined
        second.append(joined)
    return total


assert two_queues([4, 3, 2, 6]) == 29
big = [1 + rnd(1000000) for _ in range(100000)]
assert min_cost(list(big)) == two_queues(big)
same = [7] * 100000
assert min_cost(list(same)) == two_queues(same)
rising = list(range(1, 100001))
assert min_cost(list(rising)) == two_queues(rising)
powers = [2 ** (i % 20) for i in range(100000)]
assert min_cost(list(powers)) == two_queues(powers)
once = list(big)
min_cost(once)
assert once == big, 'the list of ropes must not be changed'
''',
    solution=r'''import heapq
def min_cost(ropes):
    heap = list(ropes)
    heapq.heapify(heap)
    total = 0
    while len(heap) > 1:
        joined = heapq.heappop(heap) + heapq.heappop(heap)
        total += joined
        heapq.heappush(heap, joined)
    return total''',
    explanation=r'''**The slow way.** Find the two shortest ropes by looking at every rope, join them, put the new rope back, and repeat: about `2 * n` looks for each of the `n - 1` joins, which is `n * n` looks in all. For 100,000 ropes that is about ten billion.

**The observation.** A rope's length is paid again for **every join it takes part in**, so the longest ropes should be in the **fewest** joins: join the **two shortest** first, and the longest last. After a join the new rope goes back among the others, so the question "which are the two shortest *now*" comes up `n - 1` times with a change in between: that is a **min-heap**. Pop the two shortest, add their sum to the total, push the joined rope. This is the loop at the heart of Huffman coding.

**Checking it.** The tests compare with sorting the ropes after every join (400 random small cases), and, for 100,000 ropes, with a different method: sort once, and keep the joined ropes in a **second queue**, which is already in order because every joined rope is at least as long as the one before. Four big shapes are used: random, all equal, rising, and powers of two.

**Complexity.** O(n log n) time (`n - 1` joins, each with two pops and a push of `log n` swaps) and O(n) memory. A mistake to avoid: adding to the total the length of the **final** rope only, and not every join.''',
    hints=[
        r'''Which ropes should be joined last, and which first? A rope's length is paid for every join it takes part in.''',
        r'''After each join the new rope goes back among the others, and you again need the two shortest. Which structure gives the smallest again and again while values are added?''',
        r'''Pop two, add their sum to the total, push the sum, until one rope is left. `heapq.heapify` builds the heap in one pass.''',
    ],
),
]
