# SDE Program, track 05, lecture 57 (Stacks 2). The problem map sets eight coding problems for this lecture's day (Day 58): Evaluate Expression, Nearest Smaller Element, Largest Rectangle in Histogram, MAX and MIN,
# Double Character Trouble, Infix to Postfix, Next Greater and Maximum Rectangle. Double Character Trouble is the problem of the last lecture (double-character-trouble); the other seven are new. The map gives
# a one-line description and not a statement, so ours are our own: the expression is a list of tokens with division that truncates toward zero, the infix string has one-letter operands and the operators + - * / ^,
# the nearest smaller element is the nearest one to the LEFT, and MAX and MIN is the sum of (max - min) over all subarrays, modulo 1e9+7. Every answer is checked against a slow version on small inputs, and the
# big tests are too big for the slow way.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-05-13-stacks-2.py
LECTURE = 'sde-program/05-advanced-dsa-2/13-stacks-2/README.md'

PROBLEMS = [
P(
    slug='evaluate-expression', title='Evaluate Expression', topic='stacks-heaps-and-intervals', difficulty='beginner', module=LECTURE,
    description='Evaluate an arithmetic expression in Reverse Polish Notation with a stack of numbers: a number is pushed, and an operator pops two numbers and pushes the result; division truncates toward zero.',
    related=[
        {'slug': 'infix-to-postfix', 'why': 'The step before this one: turning an expression with brackets into the order this problem evaluates.'},
        {'slug': 'valid-parentheses', 'why': 'Another stack where the newest item is the first one used.'},
        {'slug': 'min-stack', 'why': 'Another use of push, pop and the top of a stack.'},
    ],
    statement=r'''Write `evaluate(tokens)`, which evaluates an arithmetic expression written in **Reverse Polish Notation** (postfix), where each operator comes **after** its two operands, and returns its value.

- `tokens` is a list of strings. Each token is an integer such as `"13"` or `"-11"`, or one of the operators `"+"`, `"-"`, `"*"` and `"/"`.
- An operator applies to the **two numbers before it**: `["4", "13", "5", "/", "+"]` is `4 + (13 / 5)`. The first of the two is the **left** operand: `["7", "2", "-"]` is `7 - 2`.
- **Division truncates toward zero**: `7 / 2` is `3` and `-7 / 2` is `-3` (not `-4`, which is what Python's `//` gives). The tests never divide by zero.
- The expression is always valid and has at least one token.
- The large tests have 100,000 tokens, so do not search the list for the first operator again and again.

**Examples**

```python
evaluate(["2", "1", "+", "3", "*"])        # (2 + 1) * 3 = 9
evaluate(["4", "13", "5", "/", "+"])       # 4 + (13 / 5) = 6
evaluate(["-7", "2", "/"])                 # -3
```''',
    starter=r'''def evaluate(tokens):
    """Return the value of an expression in Reverse Polish Notation."""
    ...''',
    tests=r'''def apply(op, a, b):
    if op == "+":
        return a + b
    if op == "-":
        return a - b
    if op == "*":
        return a * b
    q = abs(a) // abs(b)
    return q if (a < 0) == (b < 0) else -q


x = 4


def rnd(n):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % n


def make(depth):
    if depth == 0 or rnd(4) == 0:
        v = rnd(19) - 9
        return [str(v)], v
    left, lv = make(depth - 1)
    right, rv = make(depth - 1)
    op = "+-*/"[rnd(4)]
    if op == "/" and rv == 0:
        op = "+"
    return left + right + [op], apply(op, lv, rv)


assert evaluate(["2", "1", "+", "3", "*"]) == 9
assert evaluate(["4", "13", "5", "/", "+"]) == 6
assert evaluate("10 6 9 3 + -11 * / * 17 + 5 +".split()) == 22
assert evaluate(["42"]) == 42
assert evaluate(["-5"]) == -5
assert evaluate(["7", "2", "-"]) == 5
assert evaluate(["2", "7", "-"]) == -5
assert evaluate(["-7", "2", "/"]) == -3
assert evaluate(["7", "-2", "/"]) == -3
assert evaluate(["-7", "-2", "/"]) == 3
assert evaluate(["1", "2", "3", "4", "+", "+", "+"]) == 10
assert evaluate(["8", "3", "2", "-", "-"]) == 7
for _ in range(300):
    tokens, value = make(4)
    assert evaluate(tokens) == value, tokens

assert evaluate(["1"] * 50000 + ["+"] * 49999) == 50000, "too slow or wrong on 100,000 tokens with all the operators last"
assert evaluate(["3"] + ["1", "+"] * 50000) == 50003
assert evaluate(["2"] + ["1", "-"] * 49999) == 2 - 49999''',
    solution=r'''def evaluate(tokens):
    stack = []
    for t in tokens:
        if t in ("+", "-", "*", "/"):
            b = stack.pop()
            a = stack.pop()
            if t == "+":
                stack.append(a + b)
            elif t == "-":
                stack.append(a - b)
            elif t == "*":
                stack.append(a * b)
            else:
                q = abs(a) // abs(b)
                stack.append(q if (a < 0) == (b < 0) else -q)
        else:
            stack.append(int(t))
    return stack[0]''',
    explanation=r'''**The slow way.** Find the first operator, apply it to the two numbers before it, replace the three tokens by the result, and start again from the front. Every round searches again from the beginning: for 2,000 numbers followed by 1,999 plus signs the lecture's program looks at 2,000,999 tokens, and the work grows with the square of the length.

**The observation.** In Reverse Polish Notation the operands of an operator are **the two most recent results that have not been used yet**: a stack. A number is pushed. An operator pops two numbers and pushes the result, so a finished sub-expression is just one number on the stack, ready to be an operand of the next operator. At the end one number is left: the answer. There are no brackets and no precedence to remember: the order of the tokens already says it all.

**Two traps.** The first number popped is the **right** operand, so `a - b` needs `b = pop()` first and then `a = pop()`. And `//` in Python rounds toward minus infinity: `-7 // 2` is `-4`, but the problem asks for `-3`, so divide the absolute values and put the sign back.

**Checking it.** The tests compare with the value of 300 random expression trees (written as tokens with the value found while writing them), the traps (`-7 / 2`, `7 - 2` against `2 - 7`), and lists of 100,000 tokens.

**Complexity.** O(n) time and O(n) memory. Mistakes to avoid: swapping the operands, flooring the division, and treating `-11` as an operator.''',
    hints=[
        r'''An operator uses the two most recent numbers that are not used yet. Which structure gives you the most recent one first?''',
        r'''Push every number. For an operator, pop twice, apply it, and push the result.''',
        r'''Which popped number is the left operand? And what does `//` do to a negative quotient?''',
    ],
),
P(
    slug='infix-to-postfix', title='Infix to Postfix', topic='stacks-heaps-and-intervals', difficulty='intermediate', module=LECTURE,
    description='Convert an infix expression with brackets, precedence and right-associative ^ to postfix with a stack of operators: pop the operators that bind at least as tightly before pushing a new one.',
    related=[
        {'slug': 'evaluate-expression', 'why': 'The next step: evaluating the postfix form that this problem produces.'},
        {'slug': 'valid-parentheses', 'why': 'The same stack for the open brackets, and the same check that a closer finds its opener.'},
        {'slug': 'generate-parentheses', 'why': 'Another problem about the structure of brackets.'},
    ],
    statement=r'''Write `to_postfix(expression)`, which converts an **infix** expression to **postfix** (Reverse Polish Notation) and returns it as a string.

- Operands are single lowercase letters. The operators are `+`, `-`, `*`, `/` and `^`, and `(` and `)` group. The expression has no spaces and is always valid.
- **Precedence**, from the tightest: `^`, then `*` and `/`, then `+` and `-`.
- `+`, `-`, `*` and `/` are **left-associative** (`a-b-c` is `(a-b)-c`), and `^` is **right-associative** (`a^b^c` is `a^(b^c)`).
- Brackets do not appear in the answer.
- The large tests have 100,000 characters, so do not split the string again and again at the operator with the lowest precedence.

**Examples**

```python
to_postfix("a+b*c")                  # "abc*+"
to_postfix("(a+b)*c")                # "ab+c*"
to_postfix("a-b-c")                  # "ab-c-"
to_postfix("a^b^c")                  # "abc^^"
to_postfix("a+b*(c^d-e)^(f+g*h)-i")  # "abcd^e-fgh*+^*+i-"
```''',
    starter=r'''def to_postfix(expression):
    """Return the postfix form of an infix expression."""
    ...''',
    tests=r'''PREC = {"+": 1, "-": 1, "*": 2, "/": 2, "^": 3}


def reference(s):
    if len(s) == 1:
        return s
    depth, best = 0, -1
    for i, ch in enumerate(s):
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
        elif depth == 0 and ch in PREC:
            if best < 0 or PREC[ch] < PREC[s[best]]:
                best = i
            elif PREC[ch] == PREC[s[best]] and ch != "^":
                best = i
    if best < 0:
        return reference(s[1:-1])
    return reference(s[:best]) + reference(s[best + 1:]) + s[best]


x = 6


def rnd(n):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % n


def make(depth):
    if depth == 0 or rnd(3) == 0:
        return "abcde"[rnd(5)]
    s = make(depth - 1) + "+-*/^"[rnd(5)] + make(depth - 1)
    return "(" + s + ")" if rnd(2) else s


assert to_postfix("a+b*c") == "abc*+"
assert to_postfix("(a+b)*c") == "ab+c*"
assert to_postfix("a-b-c") == "ab-c-"
assert to_postfix("a^b^c") == "abc^^"
assert to_postfix("a+b*(c^d-e)^(f+g*h)-i") == "abcd^e-fgh*+^*+i-"
assert to_postfix("a") == "a"
assert to_postfix("(a)") == "a"
assert to_postfix("((a+b))") == "ab+"
assert to_postfix("a*b+c") == "ab*c+"
assert to_postfix("a/b/c") == "ab/c/"
assert to_postfix("a-(b-c)") == "abc--"
assert to_postfix("a^b*c") == "ab^c*"
assert to_postfix("a*b^c") == "abc^*"
assert to_postfix("(a^b)^c") == "ab^c^"
for _ in range(300):
    s = make(4)
    assert to_postfix(s) == reference(s), s

assert to_postfix("a+" * 50000 + "a") == "a" + "a+" * 50000, "too slow or wrong on 100,001 characters of a + a + a ..."
assert to_postfix("a^" * 50000 + "a") == "a" * 50001 + "^" * 50000
assert to_postfix("(" * 50000 + "a" + ")" * 50000) == "a"
assert to_postfix("a-" * 30000 + "((b))") == "a" + "a-" * 29999 + "b-"''',
    solution=r'''PREC = {"+": 1, "-": 1, "*": 2, "/": 2, "^": 3}


def to_postfix(expression):
    out = []
    ops = []
    for ch in expression:
        if ch == "(":
            ops.append(ch)
        elif ch == ")":
            while ops[-1] != "(":
                out.append(ops.pop())
            ops.pop()
        elif ch in PREC:
            while ops and ops[-1] != "(":
                top = PREC[ops[-1]]
                if top > PREC[ch] or (top == PREC[ch] and ch != "^"):
                    out.append(ops.pop())
                else:
                    break
            ops.append(ch)
        else:
            out.append(ch)
    while ops:
        out.append(ops.pop())
    return "".join(out)''',
    explanation=r'''**The slow way.** Find the operator that is applied **last**: the one with the lowest precedence outside every bracket (the last one of its kind for the left-associative operators, the first `^` for the right-associative one). It splits the expression in two; the postfix form is the postfix of the left part, then of the right part, then that operator. Each level scans its whole part again, so `a+a+a+...` takes O(n²) (159,999 looks for 799 characters in the lecture) and recurses n levels deep.

**The observation.** The operands keep their order in the postfix form, so every letter goes to the output **at once**. Only the **operators** have to wait: an operator has to come out after its right operand, so it waits on a stack until something that binds **less tightly** (or a closing bracket, or the end) shows that its right operand is finished.

**The rules.** A `(` is pushed. A `)` pops operators to the output until the `(`, and discards both brackets. For an operator `o`, pop to the output every operator on top that **binds at least as tightly**: higher precedence, or **equal precedence when `o` is left-associative** (so `a-b-c` gives `ab-c-`). For `^`, equal precedence does not pop (right-associative: `a^b^c` gives `abc^^`). Never pop a `(`. Then push `o`. At the end pop everything.

**Checking it.** The tests compare with the slow recursive split for 300 random expressions with brackets and all five operators, the examples (including `a^b*c` and `a*b^c`), and strings of 100,000 characters.

**Complexity.** O(n) time and O(n) memory. Mistakes to avoid: popping on equal precedence for `^`, popping a `(`, and forgetting the operators left at the end.''',
    hints=[
        r'''The letters keep their order in the postfix form. Which part has to wait?''',
        r'''Keep the operators that are waiting on a stack. Before pushing a new operator, pop the ones on top that should come out first.''',
        r'''When does an operator on top come out first: higher precedence, equal precedence (for which operators?), and what about `(`?''',
    ],
),
P(
    slug='next-greater', title='Next Greater', topic='stacks-heaps-and-intervals', difficulty='beginner', module=LECTURE,
    description='For each element find the first element to its right that is strictly greater, or -1: one pass with a stack of the positions that are still waiting, where each element is pushed once and popped at most once.',
    related=[
        {'slug': 'daily-temperatures', 'why': 'The same stack, asking for the distance to the next greater value instead of the value.'},
        {'slug': 'nearest-smaller-element', 'why': 'The same stack turned round: the nearest smaller value on the left.'},
        {'slug': 'largest-rectangle-in-histogram', 'why': 'Uses the same stack to find the first bar that is lower on each side.'},
    ],
    statement=r'''Write `next_greater(a)`, which returns a list with, for each element of `a`, the **first element to its right that is strictly greater** than it, or `-1` if there is none.

- `next_greater([4, 5, 2, 10])` is `[5, 10, 10, -1]`: the next greater value of 4 is 5, of 5 is 10, of 2 is 10, and 10 has nothing greater after it.
- **Strictly greater**: an equal value does not count, so `next_greater([3, 3])` is `[-1, -1]`.
- The array may be empty (return an empty list) and may hold negative numbers.
- The large tests have 200,000 elements, so looking to the right of every element until you find a greater one takes too long.

**Examples**

```python
next_greater([4, 5, 2, 10])    # [5, 10, 10, -1]
next_greater([3, 2, 1])        # [-1, -1, -1]
next_greater([1, 3, 2, 4])     # [3, 4, 4, -1]
```''',
    starter=r'''def next_greater(a):
    """Return, for each element, the first strictly greater element to its right, or -1."""
    ...''',
    tests=r'''def reference(a):
    out = []
    for i in range(len(a)):
        later = [v for v in a[i + 1:] if v > a[i]]
        out.append(later[0] if later else -1)
    return out


def from_the_right(a):
    out = [-1] * len(a)
    stack = []
    for i in range(len(a) - 1, -1, -1):
        while stack and stack[-1] <= a[i]:
            stack.pop()
        out[i] = stack[-1] if stack else -1
        stack.append(a[i])
    return out


assert next_greater([4, 5, 2, 10]) == [5, 10, 10, -1]
assert next_greater([3, 2, 1]) == [-1, -1, -1]
assert next_greater([1, 3, 2, 4]) == [3, 4, 4, -1]
assert next_greater([]) == []
assert next_greater([7]) == [-1]
assert next_greater([3, 3]) == [-1, -1]
assert next_greater([1, 1, 2]) == [2, 2, -1]
assert next_greater([-3, -5, -1]) == [-1, -1, -1]
assert next_greater([-5, -3, -4]) == [-3, -1, -1]
x = 8
for _ in range(300):
    a = []
    for _ in range(x % 15):
        x = (x * 7919 + 13) % 1000003
        a.append(x % 10 - 3)
    x = (x * 7919 + 13) % 1000003
    assert next_greater(a) == reference(a), a

n = 200000
assert next_greater(list(range(n, 0, -1))) == [-1] * n, "too slow on 200,000 elements in descending order"
assert next_greater(list(range(n))) == list(range(1, n)) + [-1]
big = []
for _ in range(n):
    x = (x * 7919 + 13) % 1000003
    big.append(x % 1000)
assert next_greater(big) == from_the_right(big)''',
    solution=r'''def next_greater(a):
    out = [-1] * len(a)
    stack = []
    for i, v in enumerate(a):
        while stack and a[stack[-1]] < v:
            out[stack.pop()] = v
        stack.append(i)
    return out''',
    explanation=r'''**The slow way.** For every element, look to the right until a greater one turns up. For a descending list every element looks at everything after it and finds nothing: the lecture's program makes 4,498,500 looks for 3,000 elements, `n² / 2`.

**The observation.** Read the elements from left to right and keep the positions that are **still waiting** for their answer on a stack. When the next value `v` arrives, it is the answer for **every waiting element that is smaller than `v`**, and those are exactly the ones on top: the waiting values never go up from the bottom to the top (if one waiting value were smaller than the one above it, the one above it would have answered it already). So pop while the top is smaller than `v` and give each of them `v`; then `v` itself starts to wait. What is left in the stack at the end has no greater value to its right: `-1`.

**Why it is O(n).** Every position is pushed once and popped at most once, however many `while` rounds there are: at most 2n steps (3,000 steps for a descending list of 3,000, about 5,994 for random values in the lecture).

**Checking it.** The tests compare with looking to the right for 300 random lists (with negative numbers and equal values), with a second method that reads from the right on 200,000 random values, and use a descending and an ascending list of 200,000.

**Complexity.** O(n) time and O(n) memory. Mistakes to avoid: `<=` instead of `<` (equal values would answer each other), pushing the value instead of the position (you cannot give the answer to a value), and forgetting `-1` for what is left.''',
    hints=[
        r'''Going left to right, which elements are still waiting for a greater one? In what order do they get their answer?''',
        r'''Keep the waiting positions on a stack. When a new value arrives, it answers every waiting element that is smaller than it, and those are on top.''',
        r'''Why is each position pushed once and popped at most once? What does `-1` mean for a position that is still on the stack at the end?''',
    ],
),
P(
    slug='nearest-smaller-element', title='Nearest Smaller Element', topic='stacks-heaps-and-intervals', difficulty='intermediate', module=LECTURE,
    description='For each element find the nearest element to its left that is strictly smaller, or -1: a stack of values that go up from the bottom to the top, popping the ones that are not smaller.',
    related=[
        {'slug': 'next-greater', 'why': 'The same stack, looking right for a greater value and answering when a value is popped.'},
        {'slug': 'largest-rectangle-in-histogram', 'why': 'Uses the nearest smaller bar on each side to find how far a bar can stretch.'},
        {'slug': 'daily-temperatures', 'why': 'Another problem answered by one pass with a stack of positions.'},
    ],
    statement=r'''Write `nearest_smaller(a)`, which returns a list with, for each element of `a`, the **nearest element to its left that is strictly smaller** than it, or `-1` if there is none.

- `nearest_smaller([4, 5, 2, 10, 8])` is `[-1, 4, -1, 2, 2]`: nothing is to the left of 4; the nearest smaller to the left of 5 is 4; 2 has nothing smaller to its left; the nearest smaller to the left of 10 is 2, and of 8 is 2 (10 is not smaller).
- **Strictly smaller**: an equal value does not count, so `nearest_smaller([2, 2])` is `[-1, -1]`.
- The array may be empty, and may hold negative numbers.
- The large tests have 200,000 elements, so looking to the left of every element until you find a smaller one takes too long.

**Examples**

```python
nearest_smaller([4, 5, 2, 10, 8])    # [-1, 4, -1, 2, 2]
nearest_smaller([3, 2, 1])           # [-1, -1, -1]
nearest_smaller([1, 3, 2, 4])        # [-1, 1, 1, 2]
```''',
    starter=r'''def nearest_smaller(a):
    """Return, for each element, the nearest strictly smaller element to its left, or -1."""
    ...''',
    tests=r'''def reference(a):
    out = []
    for i in range(len(a)):
        j = i - 1
        while j >= 0 and a[j] >= a[i]:
            j -= 1
        out.append(a[j] if j >= 0 else -1)
    return out


def from_the_right(a):
    out = [-1] * len(a)
    stack = []
    for i in range(len(a) - 1, -1, -1):
        while stack and a[stack[-1]] > a[i]:
            out[stack.pop()] = a[i]
        stack.append(i)
    return out


assert nearest_smaller([4, 5, 2, 10, 8]) == [-1, 4, -1, 2, 2]
assert nearest_smaller([3, 2, 1]) == [-1, -1, -1]
assert nearest_smaller([1, 3, 2, 4]) == [-1, 1, 1, 2]
assert nearest_smaller([]) == []
assert nearest_smaller([9]) == [-1]
assert nearest_smaller([2, 2]) == [-1, -1]
assert nearest_smaller([1, 2, 2]) == [-1, 1, 1]
assert nearest_smaller([-1, -3, -2]) == [-1, -1, -3]
x = 12
for _ in range(300):
    a = []
    for _ in range(x % 15):
        x = (x * 7919 + 13) % 1000003
        a.append(x % 10 - 3)
    x = (x * 7919 + 13) % 1000003
    assert nearest_smaller(a) == reference(a), a

n = 200000
assert nearest_smaller(list(range(n))) == [-1] + list(range(n - 1)), "too slow on 200,000 elements in ascending order"
assert nearest_smaller(list(range(n, 0, -1))) == [-1] * n
big = []
for _ in range(n):
    x = (x * 7919 + 13) % 1000003
    big.append(x % 1000)
assert nearest_smaller(big) == from_the_right(big)''',
    solution=r'''def nearest_smaller(a):
    out = []
    stack = []
    for v in a:
        while stack and stack[-1] >= v:
            stack.pop()
        out.append(stack[-1] if stack else -1)
        stack.append(v)
    return out''',
    explanation=r'''**The slow way.** For every element, walk to the left until a smaller one turns up. For an ascending list the first step already finds it, but for a descending list every element walks all the way to the start: O(n²).

**The observation.** Keep a stack of values that **could be the answer of a later element**. When `v` arrives, any value on the stack that is **greater than or equal to `v`** can never be the answer for `v` or for anything after it: `v` is nearer, and at least as small. So pop them. What is left on top is the nearest smaller value: that is the answer. Then push `v`. The stack always **goes up from the bottom to the top** (a monotonic stack), which is what makes the top the nearest.

**The same stack as Next Greater, turned round.** Next Greater answers when a value is **popped** (a later value is greater than it); here the answer is read **before pushing**. The comparison flips (`>=` instead of `<`) because the answer is the nearest smaller value, and the direction flips because it looks left.

**Checking it.** The tests compare with walking to the left for 300 random lists (negative numbers and equal values), with a second method run from the right on 200,000 random values, and use an ascending and a descending list of 200,000.

**Complexity.** O(n) time and O(n) memory: each value is pushed once and popped at most once. Mistakes to avoid: `>` instead of `>=` (equal values would be answers), and reading the answer after the push.''',
    hints=[
        r'''When a new value `v` arrives, which earlier values can never be the answer for `v` or for any later element?''',
        r'''Pop the values on the stack that are not smaller than `v`. What is on top then?''',
        r'''Compare with Next Greater: which of the two reads its answer when something is popped, and which when something arrives?''',
    ],
),
P(
    slug='largest-rectangle-in-histogram', title='Largest Rectangle in Histogram', topic='stacks-heaps-and-intervals', difficulty='advanced', module=LECTURE,
    description='Find the area of the largest rectangle in a histogram of bars of width 1 with a stack of bars whose heights go up: when a bar is popped, the bar that pops it and the bar below it are its two borders.',
    related=[
        {'slug': 'next-greater', 'why': 'The same stack of waiting positions; here a lower bar ends the wait.'},
        {'slug': 'nearest-smaller-element', 'why': 'The nearest lower bar on the left is the left border of each rectangle.'},
        {'slug': 'maximum-rectangle', 'why': 'Applies this problem to every row of a matrix of 0s and 1s.'},
    ],
    statement=r'''Write `largest_rectangle(heights)`, which returns the area of the **largest rectangle** in a histogram.

- `heights[i]` is the height of bar `i`, a non-negative integer. Every bar has width 1 and the bars touch.
- The rectangle must lie **inside the bars**: it covers some consecutive bars, and its height is the height of the **lowest** of them. Its area is that height times the number of bars.
- `heights` may be empty (the answer is 0) and may hold zeros.
- The large tests have 100,000 bars, so stretching every bar to both sides one step at a time takes too long.

**Examples**

```python
largest_rectangle([2, 1, 5, 6, 2, 3])    # 10: the bars 5 and 6, height 5, width 2
largest_rectangle([2, 4])                # 4
largest_rectangle([])                    # 0
```''',
    starter=r'''def largest_rectangle(heights):
    """Return the area of the largest rectangle that fits inside the histogram."""
    ...''',
    tests=r'''def reference(h):
    best = 0
    for i in range(len(h)):
        left = right = i
        while left > 0 and h[left - 1] >= h[i]:
            left -= 1
        while right + 1 < len(h) and h[right + 1] >= h[i]:
            right += 1
        best = max(best, h[i] * (right - left + 1))
    return best


assert largest_rectangle([2, 1, 5, 6, 2, 3]) == 10
assert largest_rectangle([2, 4]) == 4
assert largest_rectangle([]) == 0
assert largest_rectangle([0]) == 0
assert largest_rectangle([5]) == 5
assert largest_rectangle([0, 0]) == 0
assert largest_rectangle([3, 3, 3]) == 9
assert largest_rectangle([1, 2, 3, 4, 5]) == 9
assert largest_rectangle([5, 4, 3, 2, 1]) == 9
assert largest_rectangle([6, 2, 5, 4, 5, 1, 6]) == 12
assert largest_rectangle([2, 0, 2]) == 2
x = 5
for _ in range(300):
    h = []
    for _ in range(x % 13):
        x = (x * 7919 + 13) % 1000003
        h.append(x % 10)
    x = (x * 7919 + 13) % 1000003
    assert largest_rectangle(h) == reference(h), h

n = 100000
assert largest_rectangle([7] * n) == 7 * n, "too slow on 100,000 bars of the same height"
assert largest_rectangle(list(range(1, n + 1))) == max((k + 1) * (n - k) for k in range(n))
assert largest_rectangle(list(range(n, 0, -1))) == max((k + 1) * (n - k) for k in range(n))
big = []
for _ in range(2000):
    x = (x * 7919 + 13) % 1000003
    big.append(x % 1000)
assert largest_rectangle(big) == reference(big)
assert largest_rectangle([1000000007] * n) == 1000000007 * n''',
    solution=r'''def largest_rectangle(heights):
    best = 0
    stack = []
    for i in range(len(heights) + 1):
        now = heights[i] if i < len(heights) else 0
        while stack and heights[stack[-1]] >= now:
            height = heights[stack.pop()]
            left = stack[-1] if stack else -1
            best = max(best, height * (i - left - 1))
        stack.append(i)
    return best''',
    explanation=r'''**The slow way.** Take every bar as the **lowest** bar of the rectangle and stretch it to both sides while the neighbours are at least as tall. The area is its height times the width it reached. It is right, but a histogram of equal bars makes every bar walk to both ends: 3,998,000 steps for 2,000 bars in the lecture.

**The observation.** For a bar, the widest rectangle in which it is the lowest runs from **the nearest lower bar on the left** to **the nearest lower bar on the right**. Those are the nearest smaller elements of the last problem, on both sides, and a stack finds them both in one pass.

**The finished version.** Keep a stack of bars whose heights **go up** from the bottom to the top. When the next bar `i` is lower than (or as low as) the top, the top's rectangle cannot go further right: `i` is its **right border**, and the bar below it on the stack is its **left border** (the stack is increasing, so that bar is the nearest lower one on the left). So pop it and its area is `height * (i - left - 1)`, where `left` is the new top, or `-1` if the stack is empty. Do this for every bar that the new bar is not higher than, then push `i`. A final bar of height 0 at the end (the loop goes to `len(heights)`) pops everything that is left.

**Checking it.** The tests compare with stretching each bar for 300 random histograms with zeros and for 2,000 random bars, and check formulas on lists of 100,000 bars (equal, going up and going down).

**Complexity.** O(n) time and O(n) memory: each bar is pushed once and popped once. Mistakes to avoid: forgetting the last bar of height 0 (the bars still on the stack are never measured), `i - left` instead of `i - left - 1`, and using the index of the popped bar as its left border.''',
    hints=[
        r'''Take each bar as the lowest bar of its rectangle. How far can it stretch to the left and to the right?''',
        r'''Those two borders are the nearest lower bars on each side. A stack of bars whose heights go up gives you both in one pass.''',
        r'''When the stack pops a bar, what is the right border and what is the left border? What do you push at the very end to measure the bars that are left?''',
    ],
),
P(
    slug='max-and-min-of-all-subarrays', title='MAX and MIN of all subarrays', topic='stacks-heaps-and-intervals', difficulty='advanced', module=LECTURE,
    description='Return the sum of (max - min) over all subarrays modulo 1e9+7, by counting for each element the subarrays in which it is the maximum, and the minimum, with two passes of a monotonic stack.',
    related=[
        {'slug': 'sum-of-all-subarrays', 'why': 'Counting for each element how many subarrays contain it, instead of listing the subarrays.'},
        {'slug': 'next-greater', 'why': 'The same stack finds how far each element is the largest.'},
        {'slug': 'largest-rectangle-in-histogram', 'why': 'The same borders: the nearest greater (or lower) element on each side of an element.'},
    ],
    statement=r'''Write `max_and_min(a)`, which returns the sum, over **all subarrays** of `a`, of **(the largest value in the subarray minus the smallest value in it)**, modulo `1_000_000_007`.

- A subarray is a non-empty run of consecutive elements. An array of `n` elements has `n * (n + 1) / 2` of them, and subarrays at different positions count separately even if their values are the same.
- `max_and_min([1, 2, 3])` is `4`: the subarrays `[1, 2]` and `[2, 3]` give 1 each, `[1, 2, 3]` gives 2, and the three single elements give 0.
- The array has at least one element. Values are between 1 and 1,000,000,000.
- The large tests have 100,000 elements, so looking at every subarray takes too long.

**Examples**

```python
max_and_min([1, 2, 3])    # 4
max_and_min([3, 1, 2])    # 5
max_and_min([4, 4])       # 0
max_and_min([5])          # 0
```''',
    starter=r'''def max_and_min(a):
    """Return the sum of (max - min) over all subarrays of a, modulo 1_000_000_007."""
    ...''',
    tests=r'''MOD = 1_000_000_007


def reference(a):
    total = 0
    for i in range(len(a)):
        hi = lo = a[i]
        for j in range(i, len(a)):
            hi = max(hi, a[j])
            lo = min(lo, a[j])
            total += hi - lo
    return total % MOD


def by_pairs(a):
    n = len(a)
    return sum(a[k] * (2 * k - n + 1) for k in range(n)) % MOD


assert max_and_min([1, 2, 3]) == 4
assert max_and_min([3, 1, 2]) == 5
assert max_and_min([4, 4]) == 0
assert max_and_min([5]) == 0
assert max_and_min([1, 1000000000]) == 999999999
assert max_and_min([2, 1]) == 1
assert max_and_min([1, 3, 2]) == 5
assert max_and_min([5, 5, 5, 5]) == 0
x = 3
for _ in range(300):
    a = []
    for _ in range(x % 13 + 1):
        x = (x * 7919 + 13) % 1000003
        a.append(x % 10 + 1)
    x = (x * 7919 + 13) % 1000003
    assert max_and_min(a) == reference(a), a

a = []
for _ in range(1500):
    x = (x * 7919 + 13) % 1000003
    a.append(x * 997 + 1)
assert max_and_min(a) == reference(a), "wrong on 1,500 large values"
n = 100000
up = list(range(1, n + 1))
assert max_and_min(up) == by_pairs(up), "too slow or wrong on 100,000 elements in ascending order"
assert max_and_min(up[::-1]) == by_pairs(up)
assert max_and_min([7] * n) == 0
assert max_and_min([1000000000 - k for k in range(n)]) == by_pairs([1000000000 - k for k in range(n)][::-1])''',
    solution=r'''def max_and_min(a):
    def sum_of_max(values):
        n = len(values)
        left, right, stack = [-1] * n, [n] * n, []
        for i in range(n):
            while stack and values[stack[-1]] <= values[i]:
                right[stack.pop()] = i
            left[i] = stack[-1] if stack else -1
            stack.append(i)
        return sum(values[i] * (i - left[i]) * (right[i] - i) for i in range(n))

    return (sum_of_max(a) + sum_of_max([-v for v in a])) % 1_000_000_007''',
    explanation=r'''**The slow way.** Take every subarray, track its largest and smallest value while the right end moves on, and add the difference. It is right, but there are `n(n + 1) / 2` subarrays: 2,001,000 for 2,000 elements in the lecture.

**The observation.** The sum of `(max - min)` is the sum of all the **maxima** minus the sum of all the **minima**, and the sum of the maxima can be counted **element by element**: how many subarrays have `a[i]` as their maximum? They start somewhere after the nearest greater element on the left and end somewhere before the nearest greater element on the right, so there are `(i - left) * (right - i)` of them, and `a[i]` contributes `a[i]` for each.

**Ties.** With equal values a subarray has several elements that are its maximum, and it must be counted **once**. Choose a rule: an element stops at a **strictly** greater element on the left but at a **greater or equal** element on the right (the loop pops with `<=`), so a subarray is counted for its **rightmost** maximum.

**The minima for free.** The minimum of a subarray is minus the maximum of the negated values, so `sum of minima = - sum_of_max([-v for v in a])`, and `max - min` adds `sum_of_max(a)` and `sum_of_max(negated a)`. One function, called twice.

**Checking it.** The tests compare with looking at every subarray for 300 random arrays with many ties and for 1,500 large values, and use a formula (every pair of an ascending array) for 100,000 elements, an array of equal values, and a descending array.

**Complexity.** O(n) time and O(n) memory. Mistakes to avoid: counting a subarray twice for equal maxima (use `<` on one side and `<=` on the other), forgetting the modulo, and subtracting the modulo in the middle (take the remainder at the end).''',
    hints=[
        r'''Instead of looking at every subarray, ask for each element: in how many subarrays is it the largest?''',
        r'''It is the largest from the nearest greater element on its left to the nearest greater element on its right. A stack finds both. Count `(i - left) * (right - i)`.''',
        r'''Equal values must not count a subarray twice: be strict on one side and not on the other. For the minimum, use the same function on the negated values.''',
    ],
),
P(
    slug='maximum-rectangle', title='Maximum Rectangle', topic='stacks-heaps-and-intervals', difficulty='intermediate', module=LECTURE,
    description='Find the area of the largest rectangle of 1s in a matrix of 0s and 1s: build a histogram for every row (the number of 1s above and including each cell) and use the largest rectangle in a histogram on each.',
    related=[
        {'slug': 'largest-rectangle-in-histogram', 'why': 'The problem this one is built from: every row of the matrix is a histogram.'},
        {'slug': 'count-rectangles', 'why': 'Another problem about rectangles, counted from points instead.'},
        {'slug': 'min-stack', 'why': 'Another problem solved with push, pop and the top of a stack.'},
    ],
    statement=r'''Write `maximal_rectangle(matrix)`, which returns the **area of the largest rectangle that contains only 1s** in a matrix of 0s and 1s.

- `matrix` is a list of rows, each a list of the integers `0` and `1`, all rows of the same length. The matrix may be empty (return `0`).
- The rectangle covers consecutive rows and consecutive columns, and every cell in it is `1`. Its area is the number of cells.
- The large tests have up to 250,000 cells, so trying every rectangle takes too long.

**Examples**

```python
maximal_rectangle([[1, 0, 1, 0, 0],
                   [1, 0, 1, 1, 1],
                   [1, 1, 1, 1, 1],
                   [1, 0, 0, 1, 0]])     # 6: the 2 by 3 block in rows 1-2, columns 2-4
maximal_rectangle([[0]])                 # 0
maximal_rectangle([[1, 1], [1, 1]])      # 4
```''',
    starter=r'''def maximal_rectangle(matrix):
    """Return the area of the largest rectangle of 1s."""
    ...''',
    tests=r'''def brute(m):
    best = 0
    for t in range(len(m)):
        for b in range(t, len(m)):
            for l in range(len(m[0])):
                for r in range(l, len(m[0])):
                    cells = [m[i][j] for i in range(t, b + 1) for j in range(l, r + 1)]
                    if all(cells):
                        best = max(best, len(cells))
    return best


def by_columns(m):
    best = 0
    cols = len(m[0])
    heights = [0] * cols
    for row in m:
        for j in range(cols):
            heights[j] = heights[j] + 1 if row[j] else 0
        for left in range(cols):
            low = heights[left]
            for right in range(left, cols):
                low = min(low, heights[right])
                best = max(best, low * (right - left + 1))
    return best


assert maximal_rectangle([[1, 0, 1, 0, 0], [1, 0, 1, 1, 1], [1, 1, 1, 1, 1], [1, 0, 0, 1, 0]]) == 6
assert maximal_rectangle([[0]]) == 0
assert maximal_rectangle([[1]]) == 1
assert maximal_rectangle([[1, 1], [1, 1]]) == 4
assert maximal_rectangle([]) == 0
assert maximal_rectangle([[0, 0], [0, 0]]) == 0
assert maximal_rectangle([[1, 1, 1, 1]]) == 4
assert maximal_rectangle([[1], [1], [1]]) == 3
assert maximal_rectangle([[1, 0], [0, 1]]) == 1
assert maximal_rectangle([[1, 1, 0], [1, 1, 1], [0, 1, 1]]) == 4
x = 7
for _ in range(300):
    rows, cols = x % 5 + 1, (x // 5) % 6 + 1
    g = []
    for _ in range(rows):
        row = []
        for _ in range(cols):
            x = (x * 7919 + 13) % 1000003
            row.append(x % 2)
        g.append(row)
    x = (x * 7919 + 13) % 1000003
    assert maximal_rectangle(g) == brute(g), g

medium = []
for _ in range(60):
    row = []
    for _ in range(60):
        x = (x * 7919 + 13) % 1000003
        row.append(0 if x % 7 == 0 else 1)
    medium.append(row)
assert maximal_rectangle(medium) == by_columns(medium)
assert maximal_rectangle([[1] * 500 for _ in range(500)]) == 250000, "too slow on 250,000 cells"
assert maximal_rectangle([[1] * 5 for _ in range(50000)]) == 250000
assert maximal_rectangle([[1] * 50000 for _ in range(5)]) == 250000
big = []
for _ in range(100):
    row = []
    for _ in range(100):
        x = (x * 7919 + 13) % 1000003
        row.append(0 if x % 5 == 0 else 1)
    big.append(row)
assert maximal_rectangle(big) == by_columns(big)''',
    solution=r'''def maximal_rectangle(matrix):
    if not matrix:
        return 0
    heights = [0] * len(matrix[0])
    best = 0
    for row in matrix:
        for j, v in enumerate(row):
            heights[j] = heights[j] + 1 if v == 1 else 0
        stack = []
        for i in range(len(heights) + 1):
            now = heights[i] if i < len(heights) else 0
            while stack and heights[stack[-1]] >= now:
                height = heights[stack.pop()]
                left = stack[-1] if stack else -1
                best = max(best, height * (i - left - 1))
            stack.append(i)
    return best''',
    explanation=r'''**The slow way.** Try every rectangle (every top-left and bottom-right corner) and check with a table of sums that all its cells are 1. It is right, but there are `(r(r+1)/2) * (c(c+1)/2)` rectangles: 672,400 for a 40 by 40 matrix in the lecture.

**The observation.** Look at the matrix **one row at a time**. For each cell, count the 1s **straight above it, including itself** (a 0 resets the count to 0): the numbers in a row are the heights of a **histogram**, and a rectangle of 1s whose **bottom edge is on this row** is exactly a rectangle inside that histogram. So the answer is the best of the largest rectangles of the histograms of all the rows.

**The pieces.** Keep one list of heights. For each row: `heights[j] += 1` for a 1 and `heights[j] = 0` for a 0, then run the stack of the last problem on `heights`. The histogram step is O(columns), so the whole thing is O(rows * columns), one visit to every cell and two to every stack entry.

**Checking it.** The tests compare with trying every rectangle for 300 small random matrices, with a second method (every pair of columns) on a 60 by 60 matrix, and use matrices of 250,000 cells (500 by 500, 50,000 by 5 and 5 by 50,000, all ones).

**Complexity.** O(rows * columns) time and O(columns) memory. Mistakes to avoid: not resetting the height on a 0, running the histogram only on the last row, and mixing up the width and the height of the area.''',
    hints=[
        r'''A rectangle of 1s has a bottom row. If you fix that row, what does the matrix above it look like?''',
        r'''For each cell count the 1s straight above it, including itself, and reset to 0 at a 0. Each row is now a histogram.''',
        r'''You already have the largest rectangle in a histogram. Run it on every row and keep the best.''',
    ],
),
]
