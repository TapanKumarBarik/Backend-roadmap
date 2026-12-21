# SDE Program, track 06, lecture 60 (Queues). The problem map sets four coding problems for this lecture's day (Day 61): Perfect Numbers, N integers containing only 1,2&3, Task Scheduling and Reversing Elements
# Of Queue. The fifth thing the lecture covers, a queue made of two stacks, is on the site already (queue-using-two-stacks). The map gives a one-line description and not a statement, so ours are our own: the
# numbers are generated in increasing order, a perfect number is a number of digits 1 and 2 that is a palindrome of even length, and a task schedule is defined step by step in its statement. Every answer is
# checked against a slow version (or a different method) on small inputs, and the big tests are too big for the slow way.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-06-01-queues.py
LECTURE = 'sde-program/06-advanced-dsa-3/01-queues/README.md'

PROBLEMS = [
P(
    slug='n-integers-containing-only-1-2-3', title='N Integers Containing Only 1, 2 and 3', topic='stacks-heaps-and-intervals', difficulty='beginner', module=LECTURE,
    description='List the first N positive integers whose digits are only 1, 2 and 3, in increasing order, by taking a number off a queue and putting its three children, with a 1, a 2 and a 3 added at the end, behind it.',
    related=[
        {'slug': 'perfect-numbers', 'why': 'The same queue, with digits 1 and 2 only, and each number mirrored into a palindrome.'},
        {'slug': 'queue-using-two-stacks', 'why': 'The queue that this problem uses, built out of two stacks.'},
        {'slug': 'binary-tree-level-order-traversal', 'why': 'The same walk: a node comes off the front and its children go in at the back, level by level.'},
    ],
    statement=r'''Write `first_numbers(a)`, which returns a list of the **first `a` positive integers whose digits are only 1, 2 and 3**, in increasing order.

- The numbers are 1, 2, 3, then 11, 12, 13, 21, 22, 23, 31, 32, 33, then 111, 112, and so on.
- `a` is at least 1 and at most 100,000. Testing every integer in turn to see whether its digits are 1, 2 and 3 takes far too long for the large tests.

**Examples**

```python
first_numbers(3)    # [1, 2, 3]
first_numbers(10)   # [1, 2, 3, 11, 12, 13, 21, 22, 23, 31]
first_numbers(13)   # [1, 2, 3, 11, 12, 13, 21, 22, 23, 31, 32, 33, 111]
```''',
    starter=r'''def first_numbers(a):
    """Return the first a positive integers whose digits are only 1, 2 and 3, in increasing order."""
    ...''',
    tests=r'''assert first_numbers(1) == [1]
assert first_numbers(3) == [1, 2, 3]
assert first_numbers(10) == [1, 2, 3, 11, 12, 13, 21, 22, 23, 31]
assert first_numbers(13) == [1, 2, 3, 11, 12, 13, 21, 22, 23, 31, 32, 33, 111]


def nth(n):
    """The n-th such number, from writing n in base 3 with the digits 1, 2 and 3."""
    digits = ""
    while n:
        n -= 1
        digits = str(n % 3 + 1) + digits
        n //= 3
    return int(digits)


slow = [x for x in range(1, 3334) if set(str(x)) <= {"1", "2", "3"}]
assert len(slow) == 39 + 81
for a in range(1, 121):
    assert first_numbers(a) == slow[:a], a
for a in range(1, 400):
    assert first_numbers(a)[-1] == nth(a), a

big = first_numbers(100000)
assert len(big) == 100000 and big[0] == 1, "100,000 numbers"
assert all(big[i] < big[i + 1] for i in range(99999)), "increasing"
assert big[-1] == nth(100000) and big[54320] == nth(54321) and big[99998] == nth(99999)
assert all(set(str(x)) <= {"1", "2", "3"} for x in big[::997])''',
    solution=r'''from collections import deque
def first_numbers(a):
    out = []
    queue = deque([1, 2, 3])
    while len(out) < a:
        x = queue.popleft()
        out.append(x)
        queue.append(x * 10 + 1)
        queue.append(x * 10 + 2)
        queue.append(x * 10 + 3)
    return out''',
    explanation=r'''**The slow way.** Count up from 1, test the digits of each integer, and stop when `a` of them have passed. It is right, but it looks at every integer on the way: for the 1,000th number, 323,231, the lecture's program tests 323,231 integers, and for the 100,000th it would test about 10^11.

**The observation.** The numbers of two digits are the numbers of one digit with a 1, a 2 or a 3 added at the end, and the same is true at every length. So keep a **queue** that starts with 1, 2, 3. Take the number at the front: it is the next in increasing order (shorter numbers come before longer ones, and numbers of the same length come in order, because they were put in in order). Then put its three children, `x*10+1`, `x*10+2` and `x*10+3`, at the back. Every number is put in once and taken out once.

**Checking it.** The tests compare with testing every integer (for small `a`), and with an independent formula (writing `n` in base 3 with the digits 1, 2 and 3) up to 400 and at the end of the 100,000.

**Complexity.** O(a) time, and the queue holds at most about `a` numbers. A mistake to avoid: putting the children in before taking the number off the front, or in the wrong order, which breaks the increasing order.''',
    hints=[
        r'''Look at the numbers as a tree: 1, 2, 3 are the roots, and each number has three children, with a 1, a 2 and a 3 added on the right. In which order does a queue visit a tree?''',
        r'''Start the queue with 1, 2, 3. Take one off the front, write it down, and put its three children at the back.''',
        r'''Stop when `a` numbers are written. You never need to test the digits of a number.''',
    ],
),
P(
    slug='perfect-numbers', title='Perfect Numbers', topic='stacks-heaps-and-intervals', difficulty='beginner', module=LECTURE,
    description='Find the A-th number made only of the digits 1 and 2 that is a palindrome of even length, by generating the first halves in order with a queue and writing each half next to its mirror image.',
    related=[
        {'slug': 'n-integers-containing-only-1-2-3', 'why': 'The same queue of numbers built digit by digit, with three digits instead of two.'},
        {'slug': 'valid-palindrome', 'why': 'A palindrome reads the same in both directions, which is what the mirror image gives.'},
        {'slug': 'queue-using-two-stacks', 'why': 'The queue that this problem uses, built out of two stacks.'},
    ],
    statement=r'''A **perfect number** here is a positive integer that has an **even number of digits**, uses **only the digits 1 and 2**, and reads the same forwards and backwards (a palindrome). The first ones are 11, 22, 1111, 1221, 2112, 2222, 111111, and so on.

Write `perfect_number(a)`, which returns the `a`-th perfect number, counting from 1, **as a string** (the numbers get long).

- `a` is at least 1 and at most 100,000.
- Testing every integer in turn is far too slow for the large tests: the 10th perfect number is already 122221.

**Examples**

```python
perfect_number(1)    # "11"
perfect_number(2)    # "22"
perfect_number(4)    # "1221"
perfect_number(10)   # "122221"
```''',
    starter=r'''def perfect_number(a):
    """Return the a-th perfect number (even length, digits 1 and 2 only, a palindrome) as a string."""
    ...''',
    tests=r'''assert [perfect_number(a) for a in range(1, 11)] == ["11", "22", "1111", "1221", "2112", "2222", "111111", "112211", "121121", "122221"]
assert perfect_number(11) == "211112" and perfect_number(14) == "222222"


def is_perfect(x):
    s = str(x)
    return len(s) % 2 == 0 and set(s) <= {"1", "2"} and s == s[::-1]


slow = [str(x) for x in range(1, 222223) if is_perfect(x)]
assert len(slow) == 14
for a in range(1, 15):
    assert perfect_number(a) == slow[a - 1], a


def ref(a):
    """The a-th number of 1s and 2s is a + 1 in binary, without its first 1, with 0 as 1 and 1 as 2."""
    half = "".join("1" if c == "0" else "2" for c in bin(a + 1)[3:])
    return half + half[::-1]


for a in range(1, 600):
    assert perfect_number(a) == ref(a), a
assert perfect_number(100000) == ref(100000) and perfect_number(65534) == ref(65534)
assert perfect_number(99999) == ref(99999) and len(perfect_number(100000)) == 32''',
    solution=r'''from collections import deque
def perfect_number(a):
    queue = deque(["1", "2"])
    for _ in range(a - 1):
        half = queue.popleft()
        queue.append(half + "1")
        queue.append(half + "2")
    half = queue[0]
    return half + half[::-1]''',
    explanation=r'''**The slow way.** Count up from 1 and test each integer: even length, only the digits 1 and 2, and a palindrome. The 10th perfect number is 122221, so the lecture's program tests 122,221 integers for it, and for the 100,000th it would never finish.

**The observation.** A perfect number is a **half** followed by the **mirror image of the half**, and the half can be any number made of the digits 1 and 2. The perfect numbers in increasing order come from the halves in increasing order: 1, 2, 11, 12, 21, 22, 111, ... (shorter halves give shorter numbers, and for the same length the order of the halves is the order of the numbers). Those halves come out of a **queue**: start with 1 and 2, take one off the front, and put it with a 1 and with a 2 added at the end behind the others. After `a - 1` takes, the front is the `a`-th half. Write it next to its reverse.

**Checking it.** The tests compare with testing every integer for the first 14, and with a different method (the binary trick: the `a`-th number of 1s and 2s is `a + 1` in binary without its first 1) for the first 599 and for the biggest cases.

**Complexity.** O(a) steps on strings of length about log a. Mistakes to avoid: building the palindrome of odd length (a middle digit), and generating the halves in the wrong order.''',
    hints=[
        r'''A perfect number is a half and its mirror image. Which numbers can the half be?''',
        r'''The halves in increasing order are 1, 2, 11, 12, 21, 22, 111, ... Take one off the front of a queue and put it with a 1 and a 2 added at the end behind the others.''',
        r'''After `a - 1` takes, the front of the queue is the half of the answer. Write it next to its reverse.''',
    ],
),
P(
    slug='task-scheduling', title='Task Scheduling', topic='stacks-heaps-and-intervals', difficulty='beginner', module=LECTURE,
    description='Count the time a queue of tasks needs to run in a required order, when the task at the front is run if it is the next one needed and otherwise moved to the back, one time unit for each.',
    related=[
        {'slug': 'reversing-elements-of-queue', 'why': 'Another problem where the front of a queue is taken off and put back at the other end.'},
        {'slug': 'queue-using-two-stacks', 'why': 'The queue that this problem uses, built out of two stacks.'},
        {'slug': 'rotate-array', 'why': 'Moving the front of a list round to the back, done in one step instead of one at a time.'},
    ],
    statement=r'''A queue holds tasks, given in `a` from the **front** to the back. All the tasks are different. The tasks must be run in the order given by `b`, which holds the same tasks in some order.

Time passes in **units**. In every unit, look at the task at the front of the queue and the next task that `b` asks for:

- if they are the **same**, the task is **run** and leaves the queue (this takes one unit);
- if they are **different**, the task at the front is **moved to the back** of the queue (this also takes one unit).

Write `task_time(a, b)`, which returns the total number of units until every task has been run.

- `a` and `b` have the same length, between 1 and 2,000, and `b` is a rearrangement of `a`.

**Examples**

```python
task_time([1, 2, 3, 4], [2, 1, 4, 3])   # 8
task_time([1, 2, 3], [1, 2, 3])          # 3 (each task is at the front when it is wanted)
task_time([3, 2, 1], [1, 2, 3])          # 6
```

For the first example: the 1 is moved back (1 unit), the 2 is run (2), the 3 and the 4 are moved back (4), the 1 is run (5), the 3 is moved back (6), the 4 is run (7) and the 3 is run (8).''',
    starter=r'''def task_time(a, b):
    """Return the number of time units needed to run the tasks of a in the order b."""
    ...''',
    tests=r'''assert task_time([1, 2, 3, 4], [2, 1, 4, 3]) == 8
assert task_time([1, 2, 3], [1, 2, 3]) == 3
assert task_time([3, 2, 1], [1, 2, 3]) == 6
assert task_time([7], [7]) == 1
assert task_time([5, 6], [6, 5]) == 3
assert task_time([5, 6], [5, 6]) == 2


def simulate(a, b):
    queue, time = list(a), 0
    for want in b:
        while queue[0] != want:
            queue.append(queue.pop(0))
            time += 1
        queue.pop(0)
        time += 1
    return time


def by_distance(a, b):
    order, time, at = list(a), 0, 0
    for want in b:
        k = order.index(want)
        time += (k - at) % len(order) + 1
        order.pop(k)
        at = k if k < len(order) else 0
    return time


x = 9
for _ in range(300):
    size = 1 + x % 9
    x = (x * 7919 + 13) % 1000003
    a = [(x // 7 + i * 37) % 100 + 100 * i for i in range(size)]
    b = a[:]
    for i in range(size - 1, 0, -1):
        x = (x * 7919 + 13) % 1000003
        j = x % (i + 1)
        b[i], b[j] = b[j], b[i]
    assert task_time(a, b) == simulate(a, b) == by_distance(a, b), (a, b)

n = 2000
a = list(range(1, n + 1))
assert task_time(a, a[::-1]) == n * (n + 1) // 2, "2,000 tasks in the opposite order"
assert task_time(a, a) == n, "2,000 tasks already in order"
b = a[:]
for i in range(n - 1, 0, -1):
    x = (x * 7919 + 13) % 1000003
    j = x % (i + 1)
    b[i], b[j] = b[j], b[i]
assert task_time(a, b) == by_distance(a, b), "2,000 tasks in a shuffled order"''',
    solution=r'''from collections import deque
def task_time(a, b):
    queue = deque(a)
    time = 0
    for want in b:
        while queue[0] != want:
            queue.append(queue.popleft())
            time += 1
        queue.popleft()
        time += 1
    return time''',
    explanation=r'''**The slow way.** Keep the queue in a list: moving the front to the back is `queue.append(queue.pop(0))`, and `pop(0)` shifts every other item one place to the left. For 1,500 tasks asked for in the opposite order the lecture's program makes 1,125,750 moves, and the shifting costs about 1.1 billion item moves in all.

**The observation.** The statement *is* the algorithm: for each task `b` asks for, move the front to the back until the wanted task is at the front, then run it. What matters is that each move costs **one step**, which a queue gives: `popleft` and `append` on a `deque` are O(1). Each unit of time is one such step.

**Checking it.** The tests compare with the same simulation on a list, and with a different method that does not move anything: the time to reach a task is the number of tasks still in the queue between the front and that task, plus one, counted round the ring.

**Complexity.** The answer itself can be as large as n(n+1)/2 units (the opposite order), so the simulation does O(n²) steps, which is fine for n up to 2,000. (A faster method counts the tasks in between with a tree of counts and takes O(n log n); the lecture's project asks for it.) Mistakes to avoid: counting a run as free, and putting a task at the back after it has been run.''',
    hints=[
        r'''Follow the statement. Which structure lets you look at the front and move it to the back in one step?''',
        r'''For each task in `b`: while the front is not that task, move the front to the back and add one unit. Then run it, which adds one more unit.''',
        r'''With a plain list, `pop(0)` is slow because it shifts everything. Use `collections.deque` and `popleft`.''',
    ],
),
P(
    slug='reversing-elements-of-queue', title='Reversing Elements of a Queue', topic='stacks-heaps-and-intervals', difficulty='beginner', module=LECTURE,
    description='Reverse the order of the first B items of a queue and leave the rest as they were, using only the operations of a queue and a stack.',
    related=[
        {'slug': 'queue-using-two-stacks', 'why': 'Another way a stack and a queue turn the order of items round.'},
        {'slug': 'task-scheduling', 'why': 'Another problem where the front of a queue goes round to the back.'},
        {'slug': 'reverse-the-array', 'why': 'The same reversal on a list, where you can index from both ends.'},
    ],
    statement=r'''A queue is given as a list `a`, with the **front first**. Write `reverse_first(a, b)`, which returns the queue as a list after the **first `b` items have been reversed** and the others have been left as they were.

- `b` is between 0 and `len(a)`.
- The idea of the problem is to do it with the operations of a queue (take off the front, put at the back) and a stack, and no indexing: use them even though a list slice would also give the answer.
- The large tests have 200,000 items.

**Examples**

```python
reverse_first([1, 2, 3, 4, 5, 6], 4)   # [4, 3, 2, 1, 5, 6]
reverse_first([1, 2, 3, 4, 5, 6], 1)   # [1, 2, 3, 4, 5, 6]
reverse_first([1, 2, 3, 4, 5, 6], 6)   # [6, 5, 4, 3, 2, 1]
```''',
    starter=r'''def reverse_first(a, b):
    """Return the queue a (front first) with its first b items in reverse order."""
    ...''',
    tests=r'''assert reverse_first([1, 2, 3, 4, 5, 6], 4) == [4, 3, 2, 1, 5, 6]
assert reverse_first([1, 2, 3, 4, 5, 6], 1) == [1, 2, 3, 4, 5, 6]
assert reverse_first([1, 2, 3, 4, 5, 6], 6) == [6, 5, 4, 3, 2, 1]
assert reverse_first([1, 2, 3, 4, 5, 6], 0) == [1, 2, 3, 4, 5, 6]
assert reverse_first([9], 1) == [9]
assert reverse_first([], 0) == []
assert reverse_first([7, 7, 8], 3) == [8, 7, 7]
assert reverse_first([1, 2, 3, 4, 5], 2) == [2, 1, 3, 4, 5]
x = 3
for _ in range(300):
    x = (x * 7919 + 13) % 1000003
    size = x % 13
    a = []
    for _ in range(size):
        x = (x * 7919 + 13) % 1000003
        a.append(x % 50)
    x = (x * 7919 + 13) % 1000003
    b = x % (size + 1)
    first = a[:b]
    first.reverse()
    assert reverse_first(a, b) == first + a[b:], (a, b)

big = list(range(200000))
out = reverse_first(big, 100000)
assert out[:3] == [99999, 99998, 99997] and out[99999] == 0 and out[100000] == 100000 and out[-1] == 199999
assert reverse_first(big, 200000) == big[::-1]
assert reverse_first(big, 1) == big''',
    solution=r'''from collections import deque
def reverse_first(a, b):
    queue = deque(a)
    stack = []
    for _ in range(b):
        stack.append(queue.popleft())
    while stack:
        queue.append(stack.pop())
    for _ in range(len(a) - b):
        queue.append(queue.popleft())
    return list(queue)''',
    explanation=r'''**The slow way.** Copy the first `b` items to a list, reverse it, and write it back with the rest. In Python a slice does it in one line, `a[:b][::-1] + a[b:]`, and that is a fine answer for a list. The problem asks how you would do it when all you may do is take an item off the **front** of a queue and put one at the **back**.

**The observation.** A **stack** turns the order round: take the first `b` items off the front and push them, and they come off the stack in the opposite order. Put them back at the **back** of the queue: they are now in front of nothing but the `n - b` items that were behind them, but at the back. So take the other `n - b` items from the front and put them at the back too: they go round behind the reversed ones, and the queue is in the right order. Each item moves a fixed number of times: `n + b` operations in all (2,700 for 2,000 items and `b = 700`).

**Checking it.** The tests compare with the slice on 300 small random queues, and use queues of 200,000 items.

**Complexity.** O(n) time and O(b) extra memory for the stack. Mistakes to avoid: forgetting to send the other `n - b` items round (the result is then the reversed part first and the rest after it, which is the right set of items in the wrong order), and sending them round when `b` is 0.''',
    hints=[
        r'''Which structure gives the items back in the opposite order to the order they went in?''',
        r'''Take the first `b` items off the front onto a stack. Pop the stack and put each item at the back of the queue.''',
        r'''Now the `n - b` items that were not reversed are at the front. Take each off the front and put it at the back, so they go round behind.''',
    ],
),
]
