# Recursion 1

<!-- hero: recursion -->
**Track 03: Problem Solving Foundations 2 · Lecture 22 of 182 · Day 23** · Prerequisites: [Time Complexity 2](../../02-problem-solving-foundations-1/05-time-complexity-2/README.md) (lecture 8): the call stack is memory; [Strings](../05-strings/README.md) (lecture 21): indexes, slices and palindromes; [Introduction to Hashing](../03-introduction-to-hashing/README.md) (lecture 19): a map that remembers answers

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/03-problem-solving-foundations-2/06-recursion-1.pdf) (9 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Every recursion has two parts.** A base case that answers directly (0! is 1) and a recursive case that calls the same function on something smaller (n! is n times (n − 1)!). Without the first it never stops; without the second it is not recursion.
> 2. **Every call waits on the call stack.** `factorial(4)` puts 5 frames on the stack, for n = 4, 3, 2, 1 and 0, and they return in the opposite order: 1, 1, 2, 6, 24. A runaway recursion ends with an error, not with an answer.
> 3. **Check three things.** A base case exists, each call gets closer to it (`n - 1`, not `n + 1`), and the answer of the recursive call is used (`return`). Counting down from 3 without a base case goes 3, 2, 1, 0, −1, −2, −3 and never stops.
> 4. **Where the line sits matters.** Work before the recursive call happens on the way down, work after it on the way back up: the same chain of calls gives `abc` forward and `cba` backward.
> 5. **Two recursive calls can ask the same question again and again.** `fib(25)` makes 242,785 calls, and writing each answer down the first time makes it 49.

## Roadmap

Everything so far has used loops: do this step, move on, repeat. This lecture adds a second way to repeat, and it looks odd the first time: a function that **calls itself**. The idea is old and simple. To solve a problem, solve a smaller problem of the same kind, and use its answer. To count the people in a queue, ask the person in front of you how many people are in front of *them*, and add one. The smallest queue, one with nobody in it, you can answer at once.

Written as code, every recursive function has the same two parts: a **base case** that answers directly, and a **recursive case** that calls the function again on a smaller input and builds its answer from the result. Between them they decide whether the function ever stops, and how much memory it uses while it runs, because every call that is waiting for another keeps a **frame** on the call stack (lecture 8). The lecture builds the idea on the smallest examples (factorial, the sum of the digits, Fibonacci), watches the stack as the calls go down and the answers come back up, collects the three mistakes that account for almost every broken recursion, and ends with recursion on text and on nested data, where it is the natural tool.

After this lecture you will be able to:

- name the base case and the recursive case of a function, and say what makes a recursion stop
- trace a recursive call by hand and draw the call stack as it grows and shrinks
- find the three usual bugs: a missing base case, a step that moves away from the base case, and a recursive call whose answer is not returned
- write recursive factorial, digit sum, Fibonacci, palindrome check and reversed printing, and say where the work sits before or after the call
- explain why plain recursive Fibonacci makes hundreds of thousands of calls for a small n, and what writing the answers down changes
- choose between a loop and a recursion, and say what the recursion costs in memory

> [!key] A recursive function has a base case that answers directly and a recursive case that calls itself on a smaller input, and each call waits on the call stack until the calls it made return. It stops only if every call moves toward the base case; it gives the wrong answer if the result of the recursive call is not used; the line placed before the call runs on the way down and the line after it on the way back up; and two recursive calls can repeat the same work, which a written-down answer removes.

## A story: the queue

Imagine a long queue at a ticket window. (This scene is made up to show an idea; it is not a record of a real queue.) You are somewhere in the middle, and you want to know how many people are in front of you. You cannot see the front. So you tap the person ahead and ask, "How many people are in front of you?" They cannot see the front either, so they tap the person ahead of *them* and ask the same question.

The question travels forward, person to person, each one waiting with it unanswered, until it reaches the person at the very front. That person knows the answer without asking anyone: nobody. They say "zero". The second person adds one and says "one". The third says "two". The answers travel back down the queue, each person adding one to what they were told, until the answer arrives at you.

That is the whole of recursion. Every person runs the same procedure ("ask the person ahead, add one"), except the person at the front, whose answer needs no question. While the question is travelling forward, every person in the queue is waiting with a half-finished job, and that crowd of waiting people is the **call stack**.

## What recursion is

A recursive function has two parts:

- A **base case**: an input small enough to answer directly, without another call. In the story, the person at the front.
- A **recursive case**: for any other input, the function calls itself on a **smaller** input and uses the answer to build its own. In the story, "ask the person ahead, add one".

Wikipedia puts it this way: the base case "specifies input values for which the function can provide a result directly, without any further recursion", and the recursive case "describes how to break down a problem into smaller sub-problems of the same form". It adds the two warnings the rest of this lecture is about: "Base cases are essential because they prevent infinite regress", and "If the reduction step fails to progress toward a base case, the algorithm can get trapped in an infinite loop."

To write one, ask three questions in this order:

1. **What is the smallest input, and what is its answer?** That is the base case.
2. **How do I make the input smaller?** `n - 1`, `n // 10`, a shorter text, one folder down.
3. **If I had the right answer for the smaller input, how would I get the answer for this one?** That is the recursive case. Do not worry how the smaller call works: it is the same function, and it will work as long as the first two answers are right. This trust, sometimes called the leap of faith, is the mental move that makes recursion easy.

Here is how five problems answer them:

| Problem | Base case | Smaller input | Combine |
|---|---|---|---|
| Factorial of n | n is 0: the answer is 1 | n − 1 | n times the answer |
| Sum of the digits of n | n has one digit: the answer is n | n without its last digit (`n // 10`) | the last digit plus the answer |
| Fibonacci number n | n is 0 or 1: the answer is n | n − 1 and n − 2 | the two answers added |
| Is a text a palindrome? | fewer than two characters: yes | the text without its two ends | the ends are equal, and the answer |
| Size of a folder | a file: its size | each folder inside it | the sizes added |

## Factorial

The factorial of n, written n!, is the product 1 × 2 × … × n. It has a recursive definition. Wikipedia says that "the factorial of n also equals the product of n with the next smaller factorial", so n! is n × (n − 1)!, and that "the value of 0! is 1, according to the convention for an empty product". That convention is the base case: 0! is 1 and needs no call. Without it, Wikipedia warns, "the recursion may continue indefinitely, leading to non-termination or even stack overflow errors". The program writes it both ways and checks that they agree:

````carousel

```python
# A recursive function answers a small case directly (the base case) and
# otherwise hands a smaller problem to itself (the recursive case).
def factorial(n):
    if n == 0:                      # base case: 0! is 1, no further call
        return 1
    return n * factorial(n - 1)     # recursive case: a smaller n

# The same answer with a loop.
def factorial_loop(n):
    result = 1
    for k in range(2, n + 1):
        result *= k
    return result

for n in range(0, 11):
    answer = factorial(n)
    assert answer == factorial_loop(n)
    print(str(n) + "! =", answer)
```

```text
0! = 1
1! = 1
2! = 2
3! = 6
4! = 24
5! = 120
6! = 720
7! = 5040
8! = 40320
9! = 362880
10! = 3628800
```

<!-- slide -->

```javascript
// A recursive function answers a small case directly (the base case) and
// otherwise hands a smaller problem to itself (the recursive case).
function factorial(n) {
  if (n === 0) return 1; // base case: 0! is 1, no further call
  return n * factorial(n - 1); // recursive case: a smaller n
}

// The same answer with a loop.
function factorialLoop(n) {
  let result = 1;
  for (let k = 2; k <= n; k++) result *= k;
  return result;
}

for (let n = 0; n <= 10; n++) {
  const answer = factorial(n);
  if (answer !== factorialLoop(n)) throw new Error("the two ways disagree");
  console.log(n + "! =", answer);
}
```

```text
0! = 1
1! = 1
2! = 2
3! = 6
4! = 24
5! = 120
6! = 720
7! = 5040
8! = 40320
9! = 362880
10! = 3628800
```

````

The table is the factorials 1, 1, 2, 6, 24, 120 and so on. Each answer is the previous one times n, which is exactly what `n * factorial(n - 1)` says. The loop version computes the same numbers and uses no call stack, a difference that matters later in this lecture.

## The call stack

When a function calls another, the first one **waits**. It is not finished: it has to take the answer and do something with it. The language keeps what a waiting call needs on the **call stack**. Wikipedia describes the stack as made of **stack frames**, each of which "corresponds to an invocation of a subroutine that has not yet completed with a return", holding the arguments, the return address back to the caller, and the space for the local variables. A call **pushes** a frame, and a return **pops** it, so the newest call is always on top, and the calls that are waiting are underneath it.

For a recursive function this means one frame for every call that has not yet returned. The program prints a line when each call of `factorial(4)` starts and when it returns, indented by the number of calls that are waiting:

<!-- play: call-trace -->
````carousel

```python
# Watch the calls. Every line is indented by how many calls are waiting,
# so the "called" lines walk down the stack and the "returns" lines walk
# back up it.
def factorial(n, depth=0):
    pad = "  " * depth
    print(pad + "factorial(" + str(n) + ") called")
    if n == 0:
        result = 1
    else:
        result = n * factorial(n - 1, depth + 1)
    print(pad + "factorial(" + str(n) + ") returns " + str(result))
    return result

factorial(4)
```

```text
factorial(4) called
  factorial(3) called
    factorial(2) called
      factorial(1) called
        factorial(0) called
        factorial(0) returns 1
      factorial(1) returns 1
    factorial(2) returns 2
  factorial(3) returns 6
factorial(4) returns 24
```

<!-- slide -->

```javascript
// Watch the calls. Every line is indented by how many calls are waiting,
// so the "called" lines walk down the stack and the "returns" lines walk
// back up it.
function factorial(n, depth = 0) {
  const pad = "  ".repeat(depth);
  console.log(pad + "factorial(" + n + ") called");
  let result;
  if (n === 0) {
    result = 1;
  } else {
    result = n * factorial(n - 1, depth + 1);
  }
  console.log(pad + "factorial(" + n + ") returns " + result);
  return result;
}

factorial(4);
```

```text
factorial(4) called
  factorial(3) called
    factorial(2) called
      factorial(1) called
        factorial(0) called
        factorial(0) returns 1
      factorial(1) returns 1
    factorial(2) returns 2
  factorial(3) returns 6
factorial(4) returns 24
```

````

Read it from the top. `factorial(4)` is called and, before it can answer, calls `factorial(3)`, which calls `factorial(2)`, then `factorial(1)`, then `factorial(0)`. That is five calls, all waiting at once at the deepest point: five frames on the stack. `factorial(0)` is the base case, so it returns 1 without calling anything. From then on the lines go back up: `factorial(1)` can finish, returning 1 × 1, then `factorial(2)` returns 2, `factorial(3)` returns 6 and `factorial(4)` returns 24. Calls return in the **opposite order** to the order they were made, as a stack always does.

```mermaid
flowchart TD
  A["factorial(3)<br>waits"] -->|"calls"| B["factorial(2)<br>waits"]
  B -->|"calls"| C["factorial(1)<br>waits"]
  C -->|"calls"| D["factorial(0)<br>base case: 1"]
  D -.->|"returns 1"| C
  C -.->|"returns 1"| B
  B -.->|"returns 2"| A
  A -.->|"returns 6"| E["answer: 6"]
```

### The stack is memory, and it is limited

A recursion n calls deep keeps n frames at once, so it uses O(n) memory even if it never makes a list (lecture 8). The stack is also small, and it has a limit. In Python the limit is a number you can read with `sys.getrecursionlimit()`, 1,000 on a standard installation, and the documentation says why it exists: "This limit prevents infinite recursion from causing an overflow of the C stack and crashing Python." A call that would go past it raises a `RecursionError`. It can be raised with `sys.setrecursionlimit`, but the documentation warns that this "should be done with care, because a too-high limit can lead to a crash".

JavaScript has no setting but has the same limit, and its error depends on the engine. MDN lists `RangeError: Maximum call stack size exceeded` in Chrome and Safari and `InternalError: too much recursion` in Firefox, and says the error "occurs when there are too many function calls, or a function is missing a base case".

There is a trick some languages use to avoid the stack. A **tail call** is a call that is the very last thing a function does, with nothing left to do afterwards, so the waiting frame is no longer needed and could be reused. Python does not do this, on purpose: its designer wrote that tail recursion elimination "is incompatible with nice stack traces" and makes debugging hard, so in Python a recursion of depth n uses n frames however it is written. A loop does not have this limit, which is one reason a loop is often the better choice for a simple count (see the end of the lecture).

## When recursion goes wrong

Almost every broken recursion is one of three mistakes. The program shows each of them by listing the value of `n` that successive calls would see. The first two mistakes never stop on their own, so the demo has a guard that stops it after 7 calls; the guard exists to show the values and is not part of the fix.

````carousel

```python
# Three ways to get a recursion wrong. A real mistake runs until the
# language gives up, so the first two demos carry a guard that stops them
# after 7 calls; the guard is there to show the values, it is not the fix.
def values_seen(n, has_base_case, step, guard=7):
    """The values of n that successive calls would see."""
    if guard == 0:
        return []
    if has_base_case and n == 0:
        return [n]
    return [n] + values_seen(n + step, has_base_case, step, guard - 1)

def show(label, values):
    print(label.ljust(17), " ".join(str(v) for v in values))

show("correct:", values_seen(3, True, -1))
show("no base case:", values_seen(3, False, -1))
show("wrong direction:", values_seen(3, True, +1))

# The third mistake: the recursive call is made, and finds the answer, but
# the answer is thrown away, because there is no return in front of it.
def find(items, target, i=0):
    if i == len(items):
        return -1
    if items[i] == target:
        return i
    find(items, target, i + 1)          # the answer is lost here

items = [5, 7, 9]
for target in [5, 9, 4]:
    result = find(items, target)
    print("find(" + str(target) + "):",
          "nothing came back" if result is None else result)
```

```text
correct:          3 2 1 0
no base case:     3 2 1 0 -1 -2 -3
wrong direction:  3 4 5 6 7 8 9
find(5): 0
find(9): nothing came back
find(4): nothing came back
```

<!-- slide -->

```javascript
// Three ways to get a recursion wrong. A real mistake runs until the
// language gives up, so the first two demos carry a guard that stops them
// after 7 calls; the guard is there to show the values, it is not the fix.
function valuesSeen(n, hasBaseCase, step, guard = 7) {
  // The values of n that successive calls would see.
  if (guard === 0) return [];
  if (hasBaseCase && n === 0) return [n];
  return [n, ...valuesSeen(n + step, hasBaseCase, step, guard - 1)];
}

function show(label, values) {
  console.log(label.padEnd(17), values.join(" "));
}

show("correct:", valuesSeen(3, true, -1));
show("no base case:", valuesSeen(3, false, -1));
show("wrong direction:", valuesSeen(3, true, +1));

// The third mistake: the recursive call is made, and finds the answer, but
// the answer is thrown away, because there is no return in front of it.
function find(items, target, i = 0) {
  if (i === items.length) return -1;
  if (items[i] === target) return i;
  find(items, target, i + 1); // the answer is lost here
}

const items = [5, 7, 9];
for (const target of [5, 9, 4]) {
  const result = find(items, target);
  console.log("find(" + target + "):",
    result === undefined ? "nothing came back" : result);
}
```

```text
correct:          3 2 1 0
no base case:     3 2 1 0 -1 -2 -3
wrong direction:  3 4 5 6 7 8 9
find(5): 0
find(9): nothing came back
find(4): nothing came back
```

````

The correct countdown from 3 stops at the base case: 3, 2, 1, 0. With **no base case** the calls go on past 0 to −1, −2, −3 and would never reach anything that stops them, until the stack is full. With the base case but the **wrong direction**, the step is `n + 1` and the input moves away from the base case: 3, 4, 5, 6 and on forever, which is Wikipedia's "if the reduction step fails to progress toward a base case". The third mistake is quieter. In `find`, the recursive call looks in the rest of the list and does find the answer, but without a `return` in front of it the answer is thrown away, and the function falls off its end and returns nothing: `None` in Python, `undefined` in JavaScript. Only a hit at the very first place, where no recursive call is needed, comes back correctly. In a function that multiplies the result, such as a factorial without the `return`, Python would stop with a `TypeError` instead, and JavaScript would carry on with `NaN`.

> [!pitfall] Before you run a recursive function, check three things on paper: **(1)** there is a base case and it is reached for the smallest allowed input; **(2)** every recursive call has an input strictly closer to the base case than the one it was given; **(3)** every recursive call's result is used, usually as `return ...` or inside the expression that is returned.

## Recursion on numbers: the sum of the digits

The sum of the digits of 1729 is 1 + 7 + 2 + 9 = 19. A number gets smaller when you cut off its last digit: `n // 10` removes it (integer division), and `n % 10` is the digit that was removed. So the sum of the digits is the last digit plus the sum of the digits of the rest, and the base case is a number with one digit, which is its own sum. The program prints the chain of calls for 1729 and then compares the function with another method, adding up the characters of the number written as text:

````carousel

```python
# The sum of the digits of a number: the last digit, plus the sum of the
# digits of what is left when the last digit is cut off.
def digit_sum(n):
    if n < 10:                            # base case: one digit
        return n
    return n % 10 + digit_sum(n // 10)    # last digit + the rest

# The same chain written out, one line for each call.
def chain(n):
    if n < 10:
        print("digit_sum(" + str(n) + ") =", n)
        return n
    print("digit_sum(" + str(n) + ") =", n % 10,
          "+ digit_sum(" + str(n // 10) + ")")
    return n % 10 + chain(n // 10)

chain(1729)

# Check against another way: add up the characters of the text.
for n in [0, 9, 10, 1729, 99999, 1000000007]:
    by_text = sum(int(c) for c in str(n))
    print(str(n).rjust(10), digit_sum(n), by_text)
```

```text
digit_sum(1729) = 9 + digit_sum(172)
digit_sum(172) = 2 + digit_sum(17)
digit_sum(17) = 7 + digit_sum(1)
digit_sum(1) = 1
         0 0 0
         9 9 9
        10 1 1
      1729 19 19
     99999 45 45
1000000007 8 8
```

<!-- slide -->

```javascript
// The sum of the digits of a number: the last digit, plus the sum of the
// digits of what is left when the last digit is cut off.
function digitSum(n) {
  if (n < 10) return n; // base case: one digit
  return (n % 10) + digitSum(Math.floor(n / 10)); // last digit + the rest
}

// The same chain written out, one line for each call.
function chain(n) {
  if (n < 10) {
    console.log("digit_sum(" + n + ") =", n);
    return n;
  }
  const rest = Math.floor(n / 10);
  console.log("digit_sum(" + n + ") =", n % 10,
    "+ digit_sum(" + rest + ")");
  return (n % 10) + chain(rest);
}

chain(1729);

// Check against another way: add up the characters of the text.
for (const n of [0, 9, 10, 1729, 99999, 1000000007]) {
  const byText = [...String(n)].reduce((sum, c) => sum + Number(c), 0);
  console.log(String(n).padStart(10), digitSum(n), byText);
}
```

```text
digit_sum(1729) = 9 + digit_sum(172)
digit_sum(172) = 2 + digit_sum(17)
digit_sum(17) = 7 + digit_sum(1)
digit_sum(1) = 1
         0 0 0
         9 9 9
        10 1 1
      1729 19 19
     99999 45 45
1000000007 8 8
```

````

The chain reads like the definition: `digit_sum(1729)` is 9 plus `digit_sum(172)`, which is 2 plus `digit_sum(17)`, which is 7 plus `digit_sum(1)`, and 1 is a base case. Four calls, one for each digit, so the depth of the recursion is the number of digits, and for a number of 10 digits that is only 10 frames. This is the case where recursion is cheap: the input shrinks by a factor of 10 at every call, so even a huge number needs few calls. The last column agrees with the text method for every row, including `0` (one digit, so the base case) and `10` (one call, then the base case).

## Two calls at once: Fibonacci

The Fibonacci numbers are 0, 1, 1, 2, 3, 5, 8, 13, … : each is the sum of the two before it, starting from 0 and 1. The definition is recursive already, and it needs **two base cases** (n is 0 or 1) and **two recursive calls** (n − 1 and n − 2). Writing it takes a few lines:

```mermaid
flowchart TD
  A["fib(4)"] --> B["fib(3)"]
  A --> C["fib(2)"]
  B --> D["fib(2)"]
  B --> E["fib(1)"]
  D --> F["fib(1)"]
  D --> G["fib(0)"]
  C --> H["fib(1)"]
  C --> I["fib(0)"]
```

That is the tree of calls for `fib(4)`: nine calls to find a number that the loop finds in four additions. Look at what repeats. `fib(2)` is computed **twice**, once under `fib(3)` and once directly under `fib(4)`, `fib(1)` three times and `fib(0)` twice. Each repeat asks a question that has already been answered once and throws the answer away. The tree grows quickly as n grows. The program counts the calls of the plain function, of the same function that writes each answer down the first time it finds it (it is asked first, and does the work only if the answer is not there yet), and checks both against a loop:

<!-- play: fib-repeats -->
````carousel

```python
# Fibonacci: each number is the sum of the two before it, so there are two
# base cases and two recursive calls. `calls` counts how often a function
# runs.
calls = 0

def fib(n):
    global calls
    calls += 1
    if n < 2:                       # base cases: fib(0) = 0, fib(1) = 1
        return n
    return fib(n - 1) + fib(n - 2)

# The same function, but it writes each answer down the first time.
def fib_memo(n, known):
    global calls
    calls += 1
    if n < 2:
        return n
    if n not in known:
        known[n] = fib_memo(n - 1, known) + fib_memo(n - 2, known)
    return known[n]

def fib_loop(n):
    a, b = 0, 1
    for _ in range(n):
        a, b = b, a + b
    return a

print("  n   fib(n)  plain calls  memo calls")
for n in [5, 10, 15, 20, 25]:
    calls = 0
    plain = fib(n)
    plain_calls = calls
    calls = 0
    memo = fib_memo(n, {})
    assert plain == memo == fib_loop(n)
    print(str(n).rjust(3), str(plain).rjust(8),
          str(plain_calls).rjust(12), str(calls).rjust(11))
```

```text
  n   fib(n)  plain calls  memo calls
  5        5           15           9
 10       55          177          19
 15      610         1973          29
 20     6765        21891          39
 25    75025       242785          49
```

<!-- slide -->

```javascript
// Fibonacci: each number is the sum of the two before it, so there are two
// base cases and two recursive calls. `calls` counts how often a function
// runs.
let calls = 0;

function fib(n) {
  calls += 1;
  if (n < 2) return n; // base cases: fib(0) = 0, fib(1) = 1
  return fib(n - 1) + fib(n - 2);
}

// The same function, but it writes each answer down the first time.
function fibMemo(n, known) {
  calls += 1;
  if (n < 2) return n;
  if (!known.has(n)) {
    known.set(n, fibMemo(n - 1, known) + fibMemo(n - 2, known));
  }
  return known.get(n);
}

function fibLoop(n) {
  let a = 0;
  let b = 1;
  for (let i = 0; i < n; i++) [a, b] = [b, a + b];
  return a;
}

console.log("  n   fib(n)  plain calls  memo calls");
for (const n of [5, 10, 15, 20, 25]) {
  calls = 0;
  const plain = fib(n);
  const plainCalls = calls;
  calls = 0;
  const memo = fibMemo(n, new Map());
  if (plain !== memo || plain !== fibLoop(n)) throw new Error("disagree");
  console.log(String(n).padStart(3), String(plain).padStart(8),
    String(plainCalls).padStart(12), String(calls).padStart(11));
}
```

```text
  n   fib(n)  plain calls  memo calls
  5        5           15           9
 10       55          177          19
 15      610         1973          29
 20     6765        21891          39
 25    75025       242785          49
```

````

For `fib(5)` the plain version makes 15 calls and the written-down one 9. By `fib(25)` the plain version makes 242,785 calls and the other only 49: each answer is found once, and the calls that come back for it are answered at once. The calls of the plain version are `2 × fib(n + 1) − 1`, so they grow by roughly a factor of 1.6 each time n goes up by one: 177, 1,973, 21,891 and 242,785 for n = 10, 15, 20 and 25, and for `fib(30)` it would be 2,692,537. This is the first example in this course of a program whose speed collapses because **the same subproblem is solved many times**. The cure, writing each answer down the first time (called **memoisation**), brings the calls to a number that grows by two for each n, and a loop that keeps the last two values does the same with no recursion at all. How to count the calls of a recursion exactly, with a recurrence, is the subject of lecture 24 (Recursion 3).

> [!model] A recursion that calls itself once, like factorial, is a **line** of calls: n frames and no repeats. A recursion that calls itself twice, like Fibonacci, is a **tree** of calls, and a tree can have a lot of leaves. Whenever you write a second recursive call, ask whether the two calls can end up asking the same question.

## Before and after the call

The line of code that does the work can sit before the recursive call or after it, and the order changes the result. Work **before** the call happens on the way down, as the calls are made. Work **after** the call happens on the way back up, as they return, in the opposite order. The program below uses the same chain of calls to collect a text forward and backward. The only difference between the two functions is on which side of the recursive call the `append` sits:

````carousel

```python
# Work done before the recursive call happens on the way down the stack;
# work done after it happens on the way back up. The same chain of calls
# gives a text forward or backward, depending on where one line sits.
def forward(text, i, out):
    if i == len(text):
        return
    out.append(text[i])             # before the call
    forward(text, i + 1, out)

def backward(text, i, out):
    if i == len(text):
        return
    backward(text, i + 1, out)
    out.append(text[i])             # after the call

for word in ["abc", "recursion", "a", ""]:
    f, b = [], []
    forward(word, 0, f)
    backward(word, 0, b)
    print("[" + word + "]", "forward:", "".join(f), "backward:", "".join(b))

# A palindrome: compare the two ends, then ask the same question about
# what is between them. `calls` counts how many calls it took.
def is_palindrome(text, lo, hi, calls):
    calls[0] += 1
    if lo >= hi:                    # nothing or one character left
        return True
    if text[lo] != text[hi]:
        return False
    return is_palindrome(text, lo + 1, hi - 1, calls)

for text in ["racecar", "abba", "abca", "x", "", "level up"]:
    calls = [0]
    answer = is_palindrome(text, 0, len(text) - 1, calls)
    print("[" + text + "]", "yes" if answer else "no", calls[0], "calls")
```

```text
[abc] forward: abc backward: cba
[recursion] forward: recursion backward: noisrucer
[a] forward: a backward: a
[] forward:  backward: 
[racecar] yes 4 calls
[abba] yes 3 calls
[abca] no 2 calls
[x] yes 1 calls
[] yes 1 calls
[level up] no 1 calls
```

<!-- slide -->

```javascript
// Work done before the recursive call happens on the way down the stack;
// work done after it happens on the way back up. The same chain of calls
// gives a text forward or backward, depending on where one line sits.
function forward(text, i, out) {
  if (i === text.length) return;
  out.push(text[i]); // before the call
  forward(text, i + 1, out);
}

function backward(text, i, out) {
  if (i === text.length) return;
  backward(text, i + 1, out);
  out.push(text[i]); // after the call
}

for (const word of ["abc", "recursion", "a", ""]) {
  const f = [];
  const b = [];
  forward(word, 0, f);
  backward(word, 0, b);
  console.log("[" + word + "]", "forward:", f.join(""), "backward:",
    b.join(""));
}

// A palindrome: compare the two ends, then ask the same question about
// what is between them. `calls` counts how many calls it took.
function isPalindrome(text, lo, hi, calls) {
  calls[0] += 1;
  if (lo >= hi) return true; // nothing or one character left
  if (text[lo] !== text[hi]) return false;
  return isPalindrome(text, lo + 1, hi - 1, calls);
}

for (const text of ["racecar", "abba", "abca", "x", "", "level up"]) {
  const calls = [0];
  const answer = isPalindrome(text, 0, text.length - 1, calls);
  console.log("[" + text + "]", answer ? "yes" : "no", calls[0], "calls");
}
```

```text
[abc] forward: abc backward: cba
[recursion] forward: recursion backward: noisrucer
[a] forward: a backward: a
[] forward:  backward: 
[racecar] yes 4 calls
[abba] yes 3 calls
[abca] no 2 calls
[x] yes 1 calls
[] yes 1 calls
[level up] no 1 calls
```

````

`forward` appends a character and then calls itself on the rest, so the characters come out in the order of the calls: `abc`. `backward` calls itself first and appends **after** the call returns: the deepest call, the one for the last character, returns first, so it appends first, and the characters come out in reverse: `cba`. That is the standard way to print a text in reverse with recursion, with no list reversed and no slicing, and it is the "Print reverse string" problem of this lecture. The empty text is the base case, and gives the empty answer both ways.

The second half of the program checks whether a text is a palindrome (lecture 21) with recursion. The question for a text is "are the two ends equal, and is what is between them a palindrome?", and the answer to the second part is the same question about a shorter text. Two places, `lo` and `hi`, mark the ends and move inward, so no new text is made: `racecar` takes 4 calls (the pairs of places 0 and 6, 1 and 5, 2 and 4, and then the single `e`), `abba` takes 3, `abca` stops at the second pair after 2 calls because `b` and `c` differ, and `level up` stops at the first pair. The empty text and a single character are the base case: nothing is left to compare.

> [!pitfall] Slicing makes the recursion simpler to write and slower: `is_pal(text[1:-1])` copies the middle of the text at every call, which makes n / 2 copies of about n characters. Passing the two places down, as above, copies nothing. For recursion on strings and lists, pass indexes.

## Recursion on nested data

Some data is shaped like a recursion already. A folder contains files and other folders, which contain files and other folders. A loop has no obvious way to handle "folders inside folders inside folders" to any depth, but a recursive function follows the shape of the data: to find the size of a folder, add the sizes of its files and the sizes of the folders inside it, and each of those is the same question. The base case is the file, whose size is its own. The program finds the size of a small tree stored as nested dictionaries (objects in JavaScript) and the number of levels of folders in it:

````carousel

```python
# A folder holds files (a number: the file's size) and other folders (a
# dict). The size of a folder is the sizes of its files plus the sizes of
# the folders inside it, and each of those is the same kind of thing.
tree = {
    "readme.txt": 10,
    "docs": {
        "guide.pdf": 30,
        "notes.txt": 5,
        "old": {"draft.txt": 7},
    },
    "src": {"main.py": 20},
}

def total_size(folder):
    total = 0
    for item in folder.values():
        if isinstance(item, dict):
            total += total_size(item)       # a folder: the same job
        else:
            total += item                   # a file: its size
    return total

def levels(folder):
    deepest = 0
    for item in folder.values():
        if isinstance(item, dict):
            deepest = max(deepest, levels(item))
    return 1 + deepest

print("whole tree:", total_size(tree))
print("docs:", total_size(tree["docs"]))
print("docs/old:", total_size(tree["docs"]["old"]))
print("levels of folders:", levels(tree))
```

```text
whole tree: 72
docs: 42
docs/old: 7
levels of folders: 3
```

<!-- slide -->

```javascript
// A folder holds files (a number: the file's size) and other folders (an
// object). The size of a folder is the sizes of its files plus the sizes
// of the folders inside it, and each of those is the same kind of thing.
const tree = {
  "readme.txt": 10,
  docs: {
    "guide.pdf": 30,
    "notes.txt": 5,
    old: { "draft.txt": 7 },
  },
  src: { "main.py": 20 },
};

function totalSize(folder) {
  let total = 0;
  for (const item of Object.values(folder)) {
    if (typeof item === "object") {
      total += totalSize(item); // a folder: the same job
    } else {
      total += item; // a file: its size
    }
  }
  return total;
}

function levels(folder) {
  let deepest = 0;
  for (const item of Object.values(folder)) {
    if (typeof item === "object") deepest = Math.max(deepest, levels(item));
  }
  return 1 + deepest;
}

console.log("whole tree:", totalSize(tree));
console.log("docs:", totalSize(tree.docs));
console.log("docs/old:", totalSize(tree.docs.old));
console.log("levels of folders:", levels(tree));
```

```text
whole tree: 72
docs: 42
docs/old: 7
levels of folders: 3
```

````

The whole tree is 10 + 30 + 5 + 7 + 20 = 72. The folder `docs` is 30 + 5 + 7 = 42, which includes `docs/old`, which is 7. The function never needs to know how deep the tree goes, because every call handles one level and hands the next level to itself. The tree here has 3 levels (the top, `docs`, and `docs/old`). This is how real programs walk a directory: Python's `os.walk` is described in its documentation as a function that will "generate the file names in a directory tree by walking the tree either top-down or bottom-up", and the same shape appears in a web page's tree of elements, in a menu with sub-menus, and in a JSON document with objects inside objects.

## Recursion or a loop?

Anything a loop can do, recursion can do, and the other way round. The choice is about fit and cost:

| | Recursion | Loop |
|---|---|---|
| Memory for n steps | O(n): one frame for each waiting call | O(1) for a simple count |
| Limit on n | the stack: about 1,000 calls in Python by default | none beyond time |
| A function that follows the shape of the data (folders, trees, nested lists) | the natural fit | needs a stack of your own |
| A plain count or sum | works, but costs a frame for each step | the better choice |
| Two or more recursive calls | the tree can repeat work, so check for it | usually needs a different idea |
| Readability | short when the problem is defined recursively | short when the problem is a repeated step |

For factorial or a digit sum, the loop is the better program: less memory and no limit. They are taught as recursion because they are the smallest examples in which you can see the base case, the recursive case and the stack. For a tree, a nested list, or a problem you can state as "the answer for this input is built from the answers for smaller inputs", recursion is the natural way to write it, and the lectures that follow rely on it: recursion on strings and arrays, counting calls and the Tower of Hanoi, subsets and subsequences.

## A recipe for writing a recursive function

1. **Write down what the function takes and returns**, in one sentence: "`digit_sum(n)` returns the sum of the digits of the whole number n".
2. **Write the base case first**, for the smallest input, and check it by hand.
3. **Write the recursive case on the assumption that the call works.** Say it in words: "the sum of the digits of n is the last digit of n plus the sum of the digits of n without its last digit".
4. **Check that every call moves toward the base case**, and that every possible input ends in one.
5. **Trace a small input by hand**, or print the trace of the program with an indent for each level, as `factorial(4)` did above.
6. **Count the calls and the depth** for a large input, to see whether the stack and the time are acceptable.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| Writing the function | The base case first | The recursive case first, and "I'll add a stop later" |
| The recursive step | A smaller input: `n - 1`, `n // 10`, `lo + 1` | `n + 1` when the base case is 0 |
| The base case | Cover every smallest input: n is 0 *and* n is 1 for Fibonacci | One base case where the step can skip over it |
| The result of the call | `return n * factorial(n - 1)` | `n * factorial(n - 1)` with no `return` |
| Work before or after the call | Decide: before is the way down, after is the way back | Putting the line where it looks tidy |
| Two recursive calls | Look for repeats in the tree of calls | Assuming it costs about the same as one call |
| A deep recursion in Python | A loop, or the numbers kept small | `sys.setrecursionlimit(10**6)` and hoping |
| Recursion on text or a list | Pass indexes down | Slice at every call: a copy each time |
| Counting calls | Count them with a counter | Guessing from the code |
| Debugging | Print the call with an indent for its depth | Printing without the depth |
| Negative or odd inputs | State the allowed range and handle it in the base case | Assuming n is never negative |

## Cheat sheet

| When you see | Think |
|---|---|
| "Solve it for n using the answer for n − 1" | One recursive call, base case at the smallest n |
| "Sum or count something by cutting a number or text down" | `n // 10`, a shorter text, a later start place |
| A tree, folders, nested lists | Recursion that follows the shape: one call for each child |
| Each answer is built from two earlier answers | Two calls: check for repeated work |
| "Print in reverse" | The print goes after the recursive call |
| "Print in order" | The print goes before the recursive call |
| Recursion error or "maximum call stack" | A missing base case, a wrong step, or a legitimate recursion that is too deep |
| Memory of a recursion | One frame for each call that is waiting: the deepest chain |
| The same subproblem again and again | Write the answers down, or use a loop |

```mermaid
flowchart TD
  Q["Write a recursive function"] --> B["1. Base case<br>the smallest input,<br>answered directly"]
  B --> S["2. Smaller input<br>n - 1, n // 10,<br>a shorter text"]
  S --> R["3. Recursive case<br>trust the call,<br>use its answer"]
  R --> C{"4. Does every call<br>get closer to the<br>base case?"}
  C -->|"yes"| T["5. Trace a small input<br>and count the calls"]
  C -->|"no"| S
```

## Real-world examples

- **Walking a directory tree.** Listing every file under a folder is a recursion: for each entry, a file is a base case and a folder is a call on the folder inside. Python's `os.walk` does it, "walking the tree either top-down or bottom-up".
- **The call stack of any program.** Every function call, recursive or not, pushes a frame, and Wikipedia describes the stack frame as holding the arguments, the return address and the local variables. A debugger's "stack trace" is the list of frames that were waiting when something went wrong, which is why recursion that is too deep ends with an error and not with a wrong answer.
- **Stack overflow.** When a recursion has no base case, or a bad step, the frames pile up until the language stops it: `RecursionError` in Python, `RangeError: Maximum call stack size exceeded` in Chrome, `InternalError: too much recursion` in Firefox.
- **Repeated work in a naive program.** Plain recursive Fibonacci is the textbook example of a program that is correct and slow because it asks the same question again and again. The same trap appears in any recursive search over a graph or a game, and the cure is the same: write each answer down.
- **Documents inside documents.** A page of HTML has elements inside elements, a JSON document has objects inside objects, and a spreadsheet formula can use other formulas. Programs that read them are naturally recursive: one call for each level.

## Practice

### 1. Trace it

What does `f(5)` return, how many calls are made, and how many are waiting at the deepest point?

```text
def f(n):
    if n <= 0:
        return 0
    return n + f(n - 2)
```

<details>
<summary>Answer</summary>

`f(5)` calls `f(3)`, which calls `f(1)`, which calls `f(-1)`. The call `f(-1)` meets `n <= 0` and returns 0. Then `f(1)` returns 1 + 0 = 1, `f(3)` returns 3 + 1 = 4 and `f(5)` returns 5 + 4 = **9**. There are **4** calls (n = 5, 3, 1 and -1), and all four are waiting at once at the deepest point: the stack is 4 deep. The base case is `n <= 0` and not `n == 0`: with `n == 0` the odd inputs would step from 1 to -1 and past it, and never stop.

</details>

### 2. Find the base case

`def total(n): return n + total(n - 1)` is meant to add 1 + 2 + … + n. What goes wrong, and what is the fix?

<details>
<summary>Answer</summary>

There is no base case, so the calls go `total(3)`, `total(2)`, `total(1)`, `total(0)`, `total(-1)` and on: the function never answers and ends with a `RecursionError`. The fix is a base case for the smallest input: `if n == 0: return 0` (the sum of no numbers is 0). Then `total(3)` is 3 + 2 + 1 + 0 = 6. A loop would do this with no stack at all, and so would the formula n(n + 1) / 2.

</details>

### 3. Before or after

What do these two print for `g(3)`?

```text
def g(n):                 def h(n):
    if n == 0:                if n == 0:
        return                    return
    print(n)                  h(n - 1)
    g(n - 1)                  print(n)
```

<details>
<summary>Answer</summary>

`g(3)` prints the number **before** the recursive call, on the way down: **3, 2, 1**. `h(3)` prints it **after** the call, on the way back up. `h(1)` is the first to reach its print, then `h(2)`, then `h(3)`: **1, 2, 3**.

</details>

### 4. Count the calls

How many calls does the plain recursive `fib(6)` make, and how many of them ask for `fib(1)`?

<details>
<summary>Answer</summary>

The number of calls for n = 0, 1, 2, 3, 4, 5 and 6 is 1, 1, 3, 5, 9, 15 and 25, because each count is 1 plus the two before it. So `fib(6)` makes **25** calls. Of those, **8** ask for `fib(1)`; the others ask for `fib(0)` 5 times, `fib(2)` 5 times, `fib(3)` 3 times, `fib(4)` twice, and `fib(5)` and `fib(6)` once each: 5 + 8 + 5 + 3 + 2 + 1 + 1 = 25. The answer of `fib(6)` is only 8, and the function asks for the value 1 eight times to find it.

</details>

### 5. Digits

How many calls does `digit_sum(4096)` make, and what does it return?

<details>
<summary>Answer</summary>

Each call cuts off one digit: `digit_sum(4096)`, `digit_sum(409)`, `digit_sum(40)`, `digit_sum(4)`. That is **4** calls, one for each digit, and the last is the base case. The answer is 6 + 9 + 0 + 4 = **19**.

</details>

### 6. Palindromes

With the two-place version of the palindrome check, how many calls does it take for `level`, for `abcba` and for `ab`?

<details>
<summary>Answer</summary>

`level` compares the places (0, 4), then (1, 3), then reaches (2, 2) and answers yes: **3** calls. `abcba` takes **3** as well. `ab` compares the places (0, 1), finds `a` and `b` different and answers no at once: **1** call.

</details>

### 7. Power

Write `power(x, n)` for a whole n of 0 or more, with recursion. How many calls does `power(2, 10)` take? Can you make it fewer?

<details>
<summary>Answer</summary>

The base case is `n == 0`, which gives 1. The recursive case is `x * power(x, n - 1)`. For `power(2, 10)` the chain goes n = 10, 9, …, 0: **11** calls, and the answer is 1024. To make it fewer, halve the exponent: for an even n, `power(x, n // 2)` squared; for an odd n, `x * power(x, n - 1)`. Then `power(2, 10)` goes n = 10, 5, 4, 2, 1, 0: **6** calls, and the number of calls grows with the number of halvings of n, not with n itself. Fast power is also a problem on the site (linked below).

</details>

## Project: a recursion lab

1. Write `factorial`, `digit_sum`, `fib`, `is_palindrome` and `total_size` yourself, each with a base case and a recursive case, and test each against a loop or a built-in on at least 200 random inputs.
2. Add a `depth` argument to each, and make each print its calls and returns with an indent, as `factorial(4)` did in the lecture. Run them on small inputs and read the output.
3. Make each function return, besides its answer, the number of calls it made and the deepest the stack got. Print a table for n = 1, 2, 5, 10, 20 and 25 for `fib`. Where does the count of calls stop being small?
4. Write `fib` with a dictionary of answers and compare its calls with the plain version. Then write it with a loop that keeps two values, and compare the memory.
5. Find the biggest n for which your recursive `factorial` works in Python before it raises `RecursionError`, and compare it with the answer of `sys.getrecursionlimit()`. Why is the first number a little smaller than the second?
6. Write the "before" and "after" printing of a text, and `reverse_words` by recursion: take the text up to the first space, recurse on the rest, and put the first word last.

## Interview questions

> [!interview] "What is recursion, and what must every recursive function have?"
> A function that solves a problem by calling itself on a smaller input. It needs a base case, an input it can answer directly, and a recursive case that makes the input smaller and uses the result of the call. If there is no base case, or the step does not get closer to it, the calls never stop and the stack overflows. In Python that is a `RecursionError`.

> [!interview] "What does a recursion cost in time and memory?"
> Each call that is waiting keeps a frame on the call stack, so the memory is the deepest chain of calls: O(n) for a recursion n deep, even if it creates no list. The time depends on how many calls are made, which for a function that calls itself once is about n, and for two calls can be a lot more. The stack also has a limit, about 1,000 frames by default in Python, so a deep recursion that a loop handles easily may fail.

> [!interview] "Why is the plain recursive Fibonacci slow, and how do you fix it?"
> Each call makes two more, and the calls ask for the same values again and again: `fib(30)` makes 2,692,537 calls, and `fib(1)` alone is asked for 832,040 times. The fix is to write each answer down the first time (memoisation), which makes 59 calls for n = 30, or to use a loop that keeps the last two numbers, which uses no recursion and O(1) memory.

> [!interview] "Print a string in reverse using recursion."
> Make the call on the rest of the string first, and print the current character after it returns. The deepest call, for the last character, returns first and prints first, so the characters come out in reverse. The base case is the empty string, and the depth is the length of the string.

> [!interview] "When would you use a loop and not recursion?"
> For a plain count, a sum or a walk down a list, where a loop uses O(1) memory and has no depth limit. I would choose recursion when the data is a tree or is nested, or when the problem is naturally stated as "the answer for n is built from the answer for something smaller", and I would check the depth against the stack limit first.

## Quiz

1. `factorial(n)` returns 1 for n = 0 and `n * factorial(n - 1)` otherwise. For `factorial(4)`, how many calls are made, and how many are waiting on the stack at the deepest point?
   - A) 4 calls, and 4 waiting
   - B) 5 calls, and only 1 waiting at a time
   - C) 10 calls, and 5 waiting
   - D) 5 calls, and all 5 waiting at the deepest point
2. What does `f(7)` return, when `def f(n): if n <= 0: return 0` and otherwise `return n + f(n - 2)`?
   - A) 16
   - B) 28
   - C) 7
   - D) It never returns
3. `g(n)` prints `n` and then calls `g(n - 1)`; `h(n)` calls `h(n - 1)` first and then prints `n`; both stop at 0. What does `h(3)` print?
   - A) 3, 2, 1
   - B) 3, 1
   - C) 1, 2, 3
   - D) Nothing
4. In `def find(items, target, i=0)` the recursive call `find(items, target, i + 1)` has no `return` in front of it. What does `find([5, 7, 9], 9)` give, although 9 is in the list?
   - A) 2
   - B) `None`: the answer found deeper in is thrown away
   - C) -1
   - D) An error because the list is too short
5. How many calls does the plain recursive `fib(4)` make, with `fib(0)` and `fib(1)` as base cases?
   - A) 9
   - B) 4
   - C) 5
   - D) 16
6. For n = 25, plain recursive Fibonacci makes 242,785 calls. About how many calls does the version that writes each answer down the first time make?
   - A) 25
   - B) 242,784
   - C) 625
   - D) 49

<details>
<summary>Show Answer Key</summary>

1. **D**: The calls are for n = 4, 3, 2, 1 and 0. Each one waits for the next, so at the deepest point all five are on the stack, and then they return one by one in the opposite order.
2. **A**: f(7) = 7 + f(5) = 7 + 5 + f(3) = 7 + 5 + 3 + f(1) = 7 + 5 + 3 + 1 + f(-1), and f(-1) is 0: the total is 16, after 5 calls.
3. **C**: The print in h sits after the recursive call, so it runs on the way back up: h(1) prints first, then h(2), then h(3). g(3) would print 3, 2, 1.
4. **B**: The deeper call finds index 2 and returns it, but the call above it does not return that value, so the outermost call falls off the end of the function and returns None.
5. **A**: fib(4) calls fib(3) and fib(2); fib(3) calls fib(2) and fib(1); and so on: 9 calls, with fib(2) twice and fib(1) three times.
6. **D**: Each value is worked out once, and every repeated call finds its answer at once: 2n - 1 = 49 calls for n = 25.

</details>

For more practice, take the full quiz set [Recursion: base cases, the call stack and tracing](/practice/quiz/recursion-base-cases-the-call-stack-and-tracing/) (16 questions).

## Glossary

- **Recursion:** solving a problem by calling the same function on a smaller input and using its answer.
- **Base case:** an input small enough to be answered directly, without another recursive call. It is what makes the recursion stop.
- **Recursive case:** how the function handles any other input: it calls itself on a smaller one and builds its answer from the result.
- **Call stack:** the memory where each call that has not returned keeps its arguments, local variables and the place to return to.
- **Stack frame:** one call's entry on the call stack. A call pushes a frame; a return pops it.
- **Stack overflow:** running out of room on the call stack, usually from a recursion with no base case or a recursion too deep. In Python, a `RecursionError`.
- **Recursion depth:** how many calls are waiting at the same time at the deepest point.
- **Tail call:** a call that is the last thing a function does. Some languages reuse the frame for it; Python does not.
- **Memoisation:** keeping each answer the first time it is found, so that a repeated call looks it up instead of working it out again.
- **Tree of calls:** the calls of a recursion drawn with each call joined to the calls it made. A function that calls itself twice makes a tree, and a tree can repeat the same call.
- **Nested data:** data that contains data of the same kind: folders in folders, lists in lists, objects in objects.

## Practice problems for this lecture

The problem map sets 7 items for this lecture's day: five coding problems, and two quiz items (Simple Recursion and Output -7) of which it gives only the titles, so their questions are not on this site. The five coding problems are here, easiest first:

| Problem | Level | |
|---|---|---|
| Find Factorial!: the factorial of n | Beginner | [Solve it now](/practice/code/find-factorial/) |
| Sum of Digits!: the sum of the digits of a number | Beginner | [Solve it now](/practice/code/sum-of-digits/) |
| Find Fibonacci - I: the n-th Fibonacci number | Beginner | [Solve it now](/practice/code/find-fibonacci-i/) |
| Print reverse string: print a text backwards | Beginner | [Solve it now](/practice/code/print-reverse-string/) |
| Check Palindrome using Recursion: does a text read the same backwards? | Beginner | [Solve it now](/practice/code/check-palindrome-using-recursion/) |

The quiz set covers the same ground as the two quiz items (tracing what a recursive function prints and returns, and counting its calls and frames), with an explanation for every answer:

| Quiz | Questions | |
|---|---|---|
| Recursion: base cases, the call stack and tracing | 16 | [Take the quiz](/practice/quiz/recursion-base-cases-the-call-stack-and-tracing/) |

Each coding problem says "using recursion", but a judge cannot tell a recursion from a loop, so the tests check the answers only. The best use of each is to write the recursion first, and then the loop, and compare. Related problems already on the site use the same moves: [Fast Power](/practice/code/fast-power/), [Check Palindrome - II](/practice/code/check-palindrome-ii/), [Valid Palindrome](/practice/code/valid-palindrome/) and [Reverse the String](/practice/code/reverse-the-string/).

## Go deeper on the site

- [Time Complexity 2](../../02-problem-solving-foundations-1/05-time-complexity-2/README.md): the call stack as memory, and why a recursion n deep uses O(n)
- [Strings](../05-strings/README.md): palindromes with two pointers, and what a slice costs
- [Introduction to Hashing](../03-introduction-to-hashing/README.md): the map that remembers answers
- [Recursion 2](../07-recursion-2/README.md) and [Recursion 3](../08-recursion-3/README.md): the next lectures, on text and arrays, and on counting the calls of a recursion
- [Functions](../../../learn/00-python-refresher/05-functions/README.md) in the Python refresher: the syntax of defining and calling a function
- The [problem map](/practice/problem-map/#lecture-22): this lecture's place in the program

## Further reading & sources

- [Recursion (computer science)](https://en.wikipedia.org/wiki/Recursion_(computer_science)) (Wikipedia) - the base case and the recursive case, the warning that a step that fails to progress toward a base case never ends, and the factorial and Fibonacci examples.
- [Call stack](https://en.wikipedia.org/wiki/Call_stack) (Wikipedia) - stack frames as the calls that have not yet returned, what a frame holds, and stack overflow.
- [Factorial](https://en.wikipedia.org/wiki/Factorial) (Wikipedia) - n! as n times the next smaller factorial, and 0! equal to 1 as the empty product.
- [sys.getrecursionlimit and sys.setrecursionlimit](https://docs.python.org/3/library/sys.html#sys.setrecursionlimit) (Python documentation) - the recursion limit as the maximum depth of the interpreter stack, why it exists, and the warning about raising it.
- [InternalError: too much recursion](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Errors/Too_much_recursion) (MDN) - the messages of Chrome, Safari and Firefox, and a missing base case as the cause.
- [Tail Recursion Elimination](https://neopythonic.blogspot.com/2009/04/tail-recursion-elimination.html) (Guido van Rossum) - why Python does not remove tail calls: it is incompatible with nice stack traces.
- [os.walk](https://docs.python.org/3/library/os.html#os.walk) (Python documentation) - walking a directory tree top-down or bottom-up, the recursion over folders that the program of this lecture imitates.

## Next

Previous: [Strings](../05-strings/README.md) · Next: [Recursion 2](../07-recursion-2/README.md) · Track overview: [Track: Problem Solving Foundations 2](../README.md)
