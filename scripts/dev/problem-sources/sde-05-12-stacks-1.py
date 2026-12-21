# SDE Program, track 05, lecture 56 (Stacks 1). The problem map sets seven coding problems for this lecture's day (Day 57): Min Stack, Maximum Frequency stack, Passing game, Sort stack using another stack,
# Balanced Paranthesis, Double Character Trouble and Simplify Directory Path. Min Stack and Balanced Paranthesis are on the site already (min-stack, and valid-parentheses, which is the same problem); the other
# five are new. The map gives a one-line description and not a statement, so ours are our own: the passing game and the sorted stack are defined in the statements, and every answer is checked against a slow
# version (or a different method) on small inputs, and the big tests are too big for the slow way.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-05-12-stacks-1.py
LECTURE = 'sde-program/05-advanced-dsa-2/12-stacks-1/README.md'

PROBLEMS = [
P(
    slug='double-character-trouble', title='Double Character Trouble', topic='stacks-heaps-and-intervals', difficulty='intermediate', module=LECTURE,
    description='Repeatedly delete two equal characters that sit next to each other until none are left, and return what remains: one pass with a stack, where a deleted pair can make two new neighbours.',
    related=[
        {'slug': 'valid-parentheses', 'why': 'The same stack: the top is the last character that has not been matched, and a new character is compared with it.'},
        {'slug': 'min-stack', 'why': 'Another use of a stack of characters or numbers where only the top matters.'},
        {'slug': 'fix-quadratic-string-building', 'why': 'Building the answer in a list and joining once, instead of changing the string again and again.'},
    ],
    statement=r'''Write `remove_pairs(s)`, which repeatedly deletes **two equal characters that are next to each other** from the string `s`, until there are none, and returns the string that is left.

- Deleting a pair can make two characters meet that were not neighbours before, so the work is not finished after one look: `"abbaca"` becomes `"aaca"` (the two `b`s are deleted), then `"ca"` (the two `a`s that met are deleted).
- Three equal characters in a row lose a pair and keep one: `"aaa"` becomes `"a"`.
- The answer is the same whichever pair you delete first. If everything is deleted, return the empty string `""`.
- The large tests have 200,000 characters. Deleting a pair and starting again from the beginning takes too long.

**Examples**

```python
remove_pairs("abbaca")    # "ca"
remove_pairs("azxxzy")    # "ay"
remove_pairs("abba")      # ""
remove_pairs("abc")       # "abc"
```''',
    starter=r'''def remove_pairs(s):
    """Return s after equal neighbouring characters are deleted, two at a time, until none are left."""
    ...''',
    tests=r'''def reference(s):
    while True:
        t = s
        for ch in "abc":
            t = t.replace(ch + ch, "")
        if t == s:
            return s
        s = t


assert remove_pairs("abbaca") == "ca"
assert remove_pairs("azxxzy") == "ay"
assert remove_pairs("abba") == ""
assert remove_pairs("abc") == "abc"
assert remove_pairs("") == ""
assert remove_pairs("aa") == ""
assert remove_pairs("aaa") == "a"
assert remove_pairs("aabbcc") == ""
assert remove_pairs("abccba") == ""
x = 5
for _ in range(300):
    s = ""
    for _ in range(x % 15):
        x = (x * 7919 + 13) % 1000003
        s += "abc"[x % 3]
    x = (x * 7919 + 13) % 1000003
    assert remove_pairs(s) == reference(s), s

half = "abcdefghij" * 10000
assert remove_pairs(half + half[::-1]) == "", "too slow or wrong on 200,000 characters that need 100,000 rounds of deleting"
assert remove_pairs("a" * 200001) == "a"
assert remove_pairs("ab" * 100000) == "ab" * 100000''',
    solution=r'''def remove_pairs(s):
    stack = []
    for ch in s:
        if stack and stack[-1] == ch:
            stack.pop()
        else:
            stack.append(ch)
    return "".join(stack)''',
    explanation=r'''**The slow way.** Delete the pairs you can see, then look again, and repeat until a look changes nothing. A deleted pair can make two new neighbours, so the number of rounds can be as large as half the length: for a string such as `abcd...dcba` every round deletes only the middle pair, and the work is O(n²). Checking it with `replace` in a loop is the reference in the tests.

**The observation.** Read the string from left to right and keep the characters that are **not deleted yet** on a stack. The top is the last one still standing. When the next character equals the top, they are two equal neighbours (everything between them is already gone), so delete them both: pop. Otherwise push it. A deleted pair makes the new top and the next character meet, which is exactly the case the next step looks at.

**Why the order does not matter.** Any pair you delete first, the same string is left, so the left-to-right order is as good as any.

**Checking it.** The tests compare with the slow way on 300 random strings of up to 14 letters, and use a string of 200,000 characters that needs 100,000 rounds of deleting the slow way.

**Complexity.** O(n) time and O(n) memory: each character is pushed once and popped at most once. Mistakes to avoid: building the answer with `+` on a string (use a list and join once), and comparing with the character before in the **original** string instead of the top of the stack.''',
    hints=[
        r'''After a pair is deleted, two characters that were far apart become neighbours. Which structure always gives you the last character that is still there?''',
        r'''Keep the characters that are not deleted on a stack. If the next character equals the top, pop; otherwise push.''',
        r'''Return the stack joined into a string, and use a list for it, not a string that grows by `+`.''',
    ],
),
P(
    slug='simplify-directory-path', title='Simplify Directory Path', topic='stacks-heaps-and-intervals', difficulty='intermediate', module=LECTURE,
    description='Simplify an absolute Unix path: a stack of directory names, where ".." pops one (and does nothing at the root), "." and empty names are skipped.',
    related=[
        {'slug': 'normalize-url-path', 'why': 'The same job on the path of a URL, with the same dots and double slashes.'},
        {'slug': 'valid-parentheses', 'why': 'The same stack: a name is opened by going into a directory and closed by "..".'},
        {'slug': 'double-character-trouble', 'why': 'Another stack where a new item can undo the one on top.'},
    ],
    statement=r'''Write `simplify_path(path)`, which turns an **absolute** Unix path into its simplest form, the **canonical path**.

- The path starts with `/`. A name is anything between slashes. `.` means the directory itself, and `..` means the parent directory.
- Several slashes in a row count as one, and a name that is empty or `.` changes nothing. A `..` at the root stays at the root (the parent of `/` is `/`).
- The canonical path starts with a single `/`, has a single `/` between names, has **no** `.` or `..`, and does **not** end with `/` (unless it is just `/`).
- A name made of three or more dots, such as `...`, is an ordinary name.
- The large tests have 100,000 names. Removing a name and each `..` one at a time from a list, starting the search again, takes too long.

**Examples**

```python
simplify_path("/home//foo/./bar/../baz/")   # "/home/foo/baz"
simplify_path("/../")                       # "/"
simplify_path("/a/./b/../../c/")            # "/c"
simplify_path("/a/.../b")                   # "/a/.../b"
```''',
    starter=r'''def simplify_path(path):
    """Return the canonical form of an absolute Unix path."""
    ...''',
    tests=r'''def reference(path):
    parts = [p for p in path.split("/") if p not in ("", ".")]
    while ".." in parts:
        i = parts.index("..")
        del parts[max(i - 1, 0):i + 1]
    return "/" + "/".join(parts)


assert simplify_path("/home//foo/./bar/../baz/") == "/home/foo/baz"
assert simplify_path("/../") == "/"
assert simplify_path("/a/./b/../../c/") == "/c"
assert simplify_path("/a//b////c/d//././/..") == "/a/b/c"
assert simplify_path("/") == "/"
assert simplify_path("//") == "/"
assert simplify_path("/a/b/c") == "/a/b/c"
assert simplify_path("/a/b/c/") == "/a/b/c"
assert simplify_path("/a/.../b") == "/a/.../b"
assert simplify_path("/a/b/../..") == "/"
assert simplify_path("/a/../../b") == "/b"
assert simplify_path("/.hidden/..config") == "/.hidden/..config"
names = ["a", "b", "c", "..", "..", ".", ""]
x = 7
for _ in range(300):
    picks = []
    for _ in range(x % 11):
        x = (x * 7919 + 13) % 1000003
        picks.append(names[x % 7])
    x = (x * 7919 + 13) % 1000003
    path = "/" + "/".join(picks)
    assert simplify_path(path) == reference(path), path

big = "/" + "a/" * 100000 + "../" * 100000
assert simplify_path(big) == "/", "too slow or wrong on 100,000 names and 100,000 .. in a row"
assert simplify_path("/" + "a/" * 100000 + "../" * 99999) == "/a"
assert simplify_path("/../" * 100000 + "z") == "/z"''',
    solution=r'''def simplify_path(path):
    stack = []
    for part in path.split("/"):
        if part == "..":
            if stack:
                stack.pop()
        elif part != "" and part != ".":
            stack.append(part)
    return "/" + "/".join(stack)''',
    explanation=r'''**The slow way.** Split on `/`, drop the empty names and the `.`, then find the first `..`, delete it together with the name before it (or just itself at the root), and search again from the start. Every `..` is found by a new search from the beginning, so a path with many names and then many `..` costs O(n²): the reference in the tests, and what the big test is too big for.

**The observation.** The names are a **path of directories you are in**, and a `..` takes back the last one you went into. That is a stack: go into a directory by pushing its name, and `..` pops the top (and does nothing when the stack is empty: the parent of the root is the root). `.` and empty names change nothing.

**The answer.** The canonical path is a `/` in front of the names joined with `/`. An empty stack gives `/`, so the root needs no special case, and there is never a slash at the end.

**Checking it.** The tests include the usual traps (`/../`, `//`, `/a/.../b`, a name that only starts with dots) and 300 random paths compared with the slow way, and two paths with 100,000 names.

**Complexity.** O(n) time and memory for a path of n characters. Mistakes to avoid: popping from an empty stack at the root, treating `...` as special, and leaving a `/` at the end.''',
    hints=[
        r'''Split the path on `/`. Which of the pieces change nothing, and which one takes you back out of a directory?''',
        r'''Keep the names of the directories you are in on a stack: push a name, and pop on `..`.''',
        r'''What does `..` do when the stack is empty (you are at the root)? What is the answer for an empty stack?''',
    ],
),
P(
    slug='maximum-frequency-stack', title='Maximum Frequency stack', topic='stacks-heaps-and-intervals', difficulty='intermediate', module=LECTURE,
    description='Design a stack whose pop removes the most frequent element, and among equals the one pushed last, with O(1) push and pop: a count per value and a stack of values for each count.',
    related=[
        {'slug': 'min-stack', 'why': 'Another stack with an extra fact kept beside it, so that one question is answered in O(1).'},
        {'slug': 'lru-cache', 'why': 'Another design problem: a dictionary and an ordered structure that keep every operation O(1).'},
        {'slug': 'queue-using-two-stacks', 'why': 'Another design built out of stacks.'},
    ],
    statement=r'''Write the class `FreqStack`, a stack whose `pop` removes **the most frequent element**.

- `push(x)` puts the integer `x` on the stack.
- `pop()` removes **and returns** the element that occurs **most often** in the stack. If several elements share the highest count, remove the one **closest to the top** (pushed most recently). `pop` is never called on an empty stack.
- Each `push` and `pop` should take O(1) on average. The large tests have 100,000 operations, and counting the whole stack on every `pop` takes too long.

**Example**

```python
s = FreqStack()
for x in [5, 7, 5, 7, 4, 5]:
    s.push(x)
s.pop()    # 5: it occurs 3 times
s.pop()    # 7: 5 and 7 both occur 2 times now, and this 7 was pushed after the 5 that is left
s.pop()    # 5
s.pop()    # 4: the stack is 5, 7, 4 and each occurs once; 4 is on top
```''',
    starter=r'''class FreqStack:
    def __init__(self):
        ...

    def push(self, x):
        ...

    def pop(self):
        ...''',
    tests=r'''import heapq


def reference(ops):
    """Pops of a sequence of pushes (x >= 0) and pops (-1), by a different method: a heap of (frequency, time)."""
    freq, heap, out = {}, [], []
    for t, op in enumerate(ops):
        if op >= 0:
            freq[op] = freq.get(op, 0) + 1
            heapq.heappush(heap, (-freq[op], -t, op))
        else:
            _, _, v = heapq.heappop(heap)
            freq[v] -= 1
            out.append(v)
    return out


def run(ops):
    s = FreqStack()
    out = []
    for op in ops:
        if op >= 0:
            s.push(op)
        else:
            out.append(s.pop())
    return out


s = FreqStack()
for v in [5, 7, 5, 7, 4, 5]:
    s.push(v)
assert [s.pop(), s.pop(), s.pop(), s.pop()] == [5, 7, 5, 4]
assert [s.pop(), s.pop()] == [7, 5]
assert run([1, 2, 3, -1, -1, -1]) == [3, 2, 1]
assert run([4, 4, 4, -1, -1, -1]) == [4, 4, 4]
assert run([1, 1, 2, 2, -1, 3, -1, -1, -1, -1]) == [2, 1, 3, 2, 1]
assert run([9, -1, 9, 9, -1, 8, -1, -1]) == [9, 9, 8, 9]
x = 3
for _ in range(300):
    ops, size = [], 0
    for _ in range(x % 30):
        x = (x * 7919 + 13) % 1000003
        if size and x % 3 == 0:
            ops.append(-1)
            size -= 1
        else:
            ops.append(x % 5)
            size += 1
    x = (x * 7919 + 13) % 1000003
    assert run(ops) == reference(ops), ops

ops = []
for _ in range(100000):
    x = (x * 7919 + 13) % 1000003
    ops.append(x % 500)
ops += [-1] * 100000
assert run(ops) == reference(ops), "too slow or wrong on 100,000 pushes and 100,000 pops"
mixed = []
size = 0
for _ in range(100000):
    x = (x * 7919 + 13) % 1000003
    if size and x % 3 == 0:
        mixed.append(-1)
        size -= 1
    else:
        mixed.append(x % 50)
        size += 1
assert run(mixed) == reference(mixed)''',
    solution=r'''class FreqStack:
    def __init__(self):
        self.freq = {}
        self.group = {}
        self.top = 0

    def push(self, x):
        f = self.freq.get(x, 0) + 1
        self.freq[x] = f
        self.group.setdefault(f, []).append(x)
        if f > self.top:
            self.top = f

    def pop(self):
        x = self.group[self.top].pop()
        self.freq[x] -= 1
        if not self.group[self.top]:
            self.top -= 1
        return x''',
    explanation=r'''**The slow way.** Keep one list. On `pop`, count every value, find the highest count, and walk down from the top for the first value with that count, then remove it from the middle of the list. That is O(n) per `pop`, and about two million looks for the 4,000 operations of the lecture's example.

**The observation.** A value pushed for the third time is "the third 5": it belongs to the group of values with **count 3**. Keep, for every count `f`, a **stack of the values that reached count f**, in the order they reached it. The most frequent values are in the group with the highest count, and the one pushed last is on top of that group, so `pop` is the top of the top group. The same value is in several groups (once for each count it has reached), which is what makes a pop of a value with a count of 3 leave it still present in the group of 2.

**The pieces.** A dictionary `freq` from a value to its count, a dictionary `group` from a count to a stack of values, and `top`, the highest count. `push(x)`: the new count of `x` is `f`; put `x` on the stack of group `f`; raise `top` if `f` is larger. `pop()`: take the top of group `top`, lower its count by one, and if the group is now empty, lower `top` by one (the next group down is not empty, because every count below a reached count was reached too).

**Checking it.** The tests compare with a heap of (count, time) on 300 random sequences and on 100,000 pushes and pops, and the example of the statement.

**Complexity.** O(1) per push and per pop, O(n) memory. Mistakes to avoid: removing the value from every group when it is popped (it stays in the lower ones), and not lowering `top` when a group empties.''',
    hints=[
        r'''What does a pop need to know? The highest count, and among the values with that count, the one pushed last.''',
        r'''Keep a stack of values for every count: when a value reaches count f, push it on the stack of f. The same value will be in the stacks of 1, 2, ..., f.''',
        r'''Remember the highest count that is in use. When the stack of that count becomes empty, the highest count goes down by one.''',
    ],
),
P(
    slug='sort-stack-using-another-stack', title='Sort stack using another stack', topic='stacks-heaps-and-intervals', difficulty='intermediate', module=LECTURE,
    description='Sort a stack with the help of one more stack and no other structure, by inserting each value into the second stack where it belongs, moving back the values that are in the way.',
    related=[
        {'slug': 'queue-using-two-stacks', 'why': 'Another job done with two stacks, moving values from one to the other.'},
        {'slug': 'min-stack', 'why': 'Another problem that uses only the top, push and pop of a stack.'},
        {'slug': 'valid-parentheses', 'why': 'A stack used the same way: only the top is ever looked at.'},
    ],
    statement=r'''`Stack` is given: `push(x)`, `pop()` (removes and returns the top), `peek()` (returns the top without removing it), `is_empty()` and `size()`. Its items are hidden: you cannot index it or iterate over it.

Write `sort_stack(stack)`, which returns a stack that holds the same values with the **smallest on top**, so that popping gives the values in ascending order. You may use **one more `Stack`** and single variables, and nothing else: no list, no `sorted`, no recursion.

- Values may repeat. The returned stack may be the one that was given or the other one.
- An empty stack is returned as it is.
- The large tests have 2,000 values, which is fine for the O(n²) method and too much for a method that takes O(n³).

**Example**

```python
s = Stack()
for x in [3, 1, 4, 1, 5]:     # 5 is on top
    s.push(x)
t = sort_stack(s)
# popping t gives 1, 1, 3, 4, 5
```''',
    starter=r'''class Stack:
    def __init__(self):
        self._items = []

    def push(self, x):
        self._items.append(x)

    def pop(self):
        return self._items.pop()

    def peek(self):
        return self._items[-1]

    def is_empty(self):
        return not self._items

    def size(self):
        return len(self._items)


def sort_stack(stack):
    """Return a Stack with the same values and the smallest on top, using one more Stack."""
    ...''',
    tests=r'''def build(values):
    s = Stack()
    for v in values:
        s.push(v)
    return s


def drain(stack):
    out = []
    while not stack.is_empty():
        out.append(stack.pop())
    return out


assert drain(sort_stack(build([3, 1, 4, 1, 5]))) == [1, 1, 3, 4, 5]
assert drain(sort_stack(build([]))) == []
assert drain(sort_stack(build([7]))) == [7]
assert drain(sort_stack(build([2, 1]))) == [1, 2]
assert drain(sort_stack(build([1, 2]))) == [1, 2]
assert drain(sort_stack(build([5, 5, 5]))) == [5, 5, 5]
assert drain(sort_stack(build([-3, 10, 0, -3, 2]))) == [-3, -3, 0, 2, 10]
assert isinstance(sort_stack(build([2, 1])), Stack)
x = 9
for _ in range(200):
    values = []
    for _ in range(x % 13):
        x = (x * 7919 + 13) % 1000003
        values.append(x % 10)
    x = (x * 7919 + 13) % 1000003
    assert drain(sort_stack(build(values))) == sorted(values), values

values = []
for _ in range(2000):
    x = (x * 7919 + 13) % 1000003
    values.append(x % 100000)
assert drain(sort_stack(build(values))) == sorted(values), "wrong on 2,000 random values"
assert drain(sort_stack(build(list(range(1000, 0, -1))))) == list(range(1, 1001))
assert drain(sort_stack(build(list(range(1000))))) == list(range(1000))''',
    solution=r'''class Stack:
    def __init__(self):
        self._items = []

    def push(self, x):
        self._items.append(x)

    def pop(self):
        return self._items.pop()

    def peek(self):
        return self._items[-1]

    def is_empty(self):
        return not self._items

    def size(self):
        return len(self._items)


def sort_stack(stack):
    other = Stack()
    while not stack.is_empty():
        v = stack.pop()
        while not other.is_empty() and other.peek() < v:
            stack.push(other.pop())
        other.push(v)
    return other''',
    explanation=r'''**The idea.** Keep the second stack **sorted at all times**, with the smallest on top. Take the top value `v` of the given stack. In the second stack, the values **smaller than `v` are on top** of where `v` belongs, so move them back to the given stack, push `v`, and carry on: the moved values will be taken again later, each to its own place.

**The invariant.** Before every new value, the second stack holds the values taken so far, in order, with the smallest on top. The loop `while other.peek() < v` stops at the first value that is not smaller than `v`, so pushing `v` keeps the order (equal values stay together). When the given stack is empty, the second one holds everything, sorted.

**Why it is O(n²).** A value can be moved back and forth for every value that is taken after it: for a stack that is already sorted the other way round the work is about n²/2 moves; for a stack that is already in order, none. The lecture's program counts 2,000 moves for a sorted stack of 1,000 values and 1,500,500 for the worst one.

**Checking it.** The tests drain the answer and compare with `sorted` on 200 small random stacks (with repeated values), on 2,000 random values, on a stack in order and on one in the wrong order.

**Complexity.** O(n²) time and O(n) memory for the second stack. Mistakes to avoid: using `<=` in the loop (still correct, but it moves equal values for nothing), and returning the given stack, which is empty.''',
    hints=[
        r'''Keep the second stack sorted all the time. What has to happen to a new value `v` before it can be pushed on it?''',
        r'''The values on the second stack that are smaller than `v` are in the way: put them back on the given stack, push `v`, and the loop will take them again.''',
        r'''Which stack is empty at the end, and which one do you return?''',
    ],
),
P(
    slug='passing-game', title='Passing game', topic='stacks-heaps-and-intervals', difficulty='beginner', module=LECTURE,
    description='Follow a ball through forward passes to a player id and back passes (0) that return it to the player who passed it, and say who holds it at the end: a stack of the players who held it.',
    related=[
        {'slug': 'min-stack', 'why': 'Another use of push, pop and top, with the top as the answer.'},
        {'slug': 'valid-parentheses', 'why': 'Another stack where the newest thing is the one that gets undone first.'},
        {'slug': 'double-character-trouble', 'why': 'Another stack of what has not been undone yet.'},
    ],
    statement=r'''A ball is passed between players, who are numbered with positive integers. Write `holder(start, passes)`, which returns the player who holds the ball after all the passes.

- The ball starts with player `start`.
- A pass `p > 0` sends the ball **forward** to player `p`.
- A pass `0` sends the ball **back** to the player who passed it to the current holder, and a second `0` goes back again, to the player before that, and so on.
- A `0` always has somewhere to go back to: the tests never take the ball back past `start`.
- The large tests have 200,000 passes, so do not search through the whole history on every pass.

**Examples**

```python
holder(23, [86, 63, 60, 0, 47, 0, 99, 9, 0, 0])    # 63
holder(5, [])                                       # 5
holder(5, [7, 0])                                   # 5
```''',
    starter=r'''def holder(start, passes):
    """Return the player who has the ball after all the passes."""
    ...''',
    tests=r'''assert holder(23, [86, 63, 60, 0, 47, 0, 99, 9, 0, 0]) == 63
assert holder(5, []) == 5
assert holder(5, [7, 0]) == 5
assert holder(5, [7, 8, 0, 0]) == 5
assert holder(1, [2, 3, 0, 4, 0, 0]) == 1
assert holder(10, [20, 0, 30, 0, 40, 0]) == 10
assert holder(1, [2, 2, 2, 0]) == 2
assert holder(1, [1, 0]) == 1
assert holder(9, [3] * 100000 + [0] * 99999) == 3, "wrong on 100,000 passes forward and 99,999 back"
assert holder(9, [3] * 100000 + [0] * 100000) == 9
x = 1
passes, depth, want = [], 0, [4]
for _ in range(200000):
    x = (x * 7919 + 13) % 1000003
    if depth and x % 2 == 0:
        passes.append(0)
        want.pop()
        depth -= 1
    else:
        passes.append(x % 1000 + 1)
        want.append(passes[-1])
        depth += 1
assert holder(4, passes) == want[-1], "wrong on 200,000 random passes"''',
    solution=r'''def holder(start, passes):
    history = [start]
    for p in passes:
        if p == 0:
            history.pop()
        else:
            history.append(p)
    return history[-1]''',
    explanation=r'''**The picture.** Each forward pass **adds** a player to the people who have held the ball, and a back pass **undoes the most recent one**. That is a stack: the top is the current holder, a forward pass pushes, a back pass pops, and the answer is the top at the end.

**Why a stack and not a "previous" variable.** One variable remembers only the last holder, but two back passes in a row need the holder before that, and three need one more. The stack keeps all of them in order, and the most recent is the first to go.

**Checking it.** The tests include no passes, a back pass right after a forward one, several in a row, passing to the same player twice (so the stack holds the same id more than once), and 200,000 random passes compared with a second list that follows the same history.

**Complexity.** O(n) time and O(n) memory, one push or pop per pass. Mistakes to avoid: keeping only the last holder, and popping on a forward pass.''',
    hints=[
        r'''A back pass undoes the most recent forward pass. Which structure undoes the most recent thing first?''',
        r'''Keep the history of holders on a stack, starting with `start`. What does a forward pass do to it, and what does a back pass do?''',
        r'''The answer is the top of the stack after the last pass.''',
    ],
),
]
