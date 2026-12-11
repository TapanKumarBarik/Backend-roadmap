# Recursion 1
*a function that calls itself on a smaller problem: a base case to stop it, and a call stack to wait on*

> [!oneline] A recursive function solves a problem by calling itself on a smaller input and using the answer. It needs a **base case**, an input small enough to answer directly, and a **recursive case**, which makes the input smaller and builds its answer from the call's result. Each call that is waiting keeps a frame on the call stack, so the memory is the deepest chain of calls and the stack has a limit. The three usual bugs are a missing base case, a step that moves away from it, and a recursive result that is not returned. A line before the recursive call runs on the way down and a line after it on the way back up, and a function that calls itself twice can ask the same question again and again.

## The idea: a smaller problem of the same kind

To count the people in front of you in a queue, you cannot see the front, so you ask the person ahead how many are in front of *them*, and add one. They ask the person ahead of them, and so on, until the question reaches the first person, who answers "none" without asking anyone. The answers then travel back, each person adding one. Every person follows the same rule except the first, and everyone in between is waiting with an unanswered question.

```mermaid
flowchart LR
  Y["You|asks, then adds 1"]:::blue --> P["Person ahead|asks, then adds 1"]:::orange
  P --> F["First in line|answers 0, asks no one"]:::green
  F -. "0" .-> P
  P -. "1" .-> Y
  Y -. "2" .-> A["Your answer|2 people in front"]:::purple
```
Figure: The question goes forward, one person at a time, and the answers come back.

A recursive function has the same two parts:

- a **base case**: an input that can be answered directly, with no further call (the first person);
- a **recursive case**: for every other input, call the function on a **smaller** input and use its answer (ask the person ahead, add one).

```pseudo
function factorial(n)
    if n is 0 then return 1                  // base case: 0! is 1, the empty product
    return n * factorial(n - 1)              // recursive case: a smaller n
```

To write one, ask three questions in order. What is the smallest input and its answer? How do I make the input smaller? If I had the right answer for the smaller input, how would I get the answer for this one? Trust the smaller call: it is the same function, and it works if the first two answers are right.

| Problem | Base case | Smaller input | Combine |
|---|---|---|---|
| Factorial of n | n is 0: 1 | n − 1 | n times the answer |
| Sum of the digits of n | one digit: n | n without its last digit | last digit plus the answer |
| Fibonacci number n | n is 0 or 1: n | n − 1 and n − 2 | the two answers added |
| Is a text a palindrome? | fewer than two characters: yes | the text without its two ends | ends equal, and the answer |
| Size of a folder | a file: its size | each folder inside | the sizes added |

## The call stack

A function that calls another **waits**. What it needs to continue, its arguments, its local variables and the place to return to, is kept in a **frame** on the **call stack**. A call pushes a frame and a return pops it, so the newest call is on top and the calls that are waiting are underneath. A recursion has one frame for every call that has not returned, and calls return in the opposite order to the order they were made.

> [!worked] factorial(3), call by call
> `factorial(3)` is called and calls `factorial(2)`, which calls `factorial(1)`, which calls `factorial(0)`. Four frames are on the stack, the most there will be. `factorial(0)` is the base case and returns 1 at once. Then the frames come off: `factorial(1)` returns 1 × 1 = 1, `factorial(2)` returns 2 × 1 = 2, and `factorial(3)` returns 3 × 2 = 6. For `factorial(4)` the stack is five frames deep, and the answers come back 1, 1, 2, 6, 24.

```mermaid
flowchart TD
  A["factorial(3)|waits"]:::blue -->|calls| B["factorial(2)|waits"]:::blue
  B -->|calls| C["factorial(1)|waits"]:::blue
  C -->|calls| D["factorial(0)|base case: 1"]:::green
  D -. "returns 1" .-> C
  C -. "returns 1" .-> B
  B -. "returns 2" .-> A
```
Figure: The calls go down the stack and the answers come back up it.

**The stack is memory, and it is limited.** A recursion n calls deep uses O(n) memory even if it creates no list. The language limits the depth to stop a runaway recursion from overflowing the real stack: Python raises a `RecursionError` at a limit, 1,000 by default, that `sys.getrecursionlimit()` reports, and raising it with `sys.setrecursionlimit` has to be done with care. JavaScript engines fail with `RangeError: Maximum call stack size exceeded` (Chrome, Safari) or `InternalError: too much recursion` (Firefox).

**Tail calls.** A call that is the last thing a function does could reuse the waiting frame. Some languages do that. Python does not, on purpose, because eliminating the frame loses the stack trace, so in Python a recursion n deep always has n frames.

## The three usual mistakes

```pseudo
// 1. no base case: n goes 3, 2, 1, 0, -1 ... and never stops
function countdown(n)
    print n
    countdown(n - 1)

// 2. a base case, but the step moves away from it: 3, 4, 5, 6 ... never reaches 0
function countdown_up(n)
    if n is 0 then return
    countdown_up(n + 1)

// 3. the answer of the recursive call is lost: that call returns nothing
function find(items, target, i)
    if i is length of items then return -1
    if items[i] is target then return i
    find(items, target, i + 1)
```

In the first two the calls never stop until the stack is full. In the third, the deeper call finds the answer, but the call above it does not return it, so the outermost call falls off the end and returns nothing (`None` in Python, `undefined` in JavaScript). Before running a recursive function check three things: a base case exists and is reached; every call is strictly closer to it; every recursive result is used.

> [!mistakes]
> - **No base case**, or one that the step jumps over (a base case of `n == 1` with a call on `n - 2`).
> - **A step in the wrong direction**: `n + 1` when the base case is 0.
> - **No `return` in front of the recursive call**: the answer is thrown away.
> - **Only one base case where two are needed**, as in Fibonacci.
> - **Slicing a text or a list at every call**, which copies it again and again: pass places instead.
> - **Counting on a deep recursion** in Python: stop at about a thousand frames.

## Recursion on numbers: the digits

The last digit of n is `n mod 10`, and `n div 10` is n without it. So the sum of the digits is the last digit plus the sum of the digits of what is left, and a number with one digit is its own sum.

```pseudo
function digit_sum(n)
    if n < 10 then return n                  // one digit
    return (n mod 10) + digit_sum(n div 10)
```

> [!worked] 1729
> `digit_sum(1729)` is 9 + `digit_sum(172)`, which is 2 + `digit_sum(17)`, which is 7 + `digit_sum(1)`, and 1 is a base case. Four calls, four frames, and the answer is 9 + 2 + 7 + 1 = **19**. A number of 18 digits needs only 18 calls: a recursion that divides its input by 10 at each call stays shallow.

## Two calls: Fibonacci

Each Fibonacci number is the sum of the two before it, starting 0, 1. There are two base cases and two recursive calls.

```pseudo
function fib(n)
    if n < 2 then return n                   // base cases: fib(0) = 0, fib(1) = 1
    return fib(n - 1) + fib(n - 2)
```

A function that calls itself twice makes a **tree** of calls. For `fib(4)` there are 9 calls, with `fib(2)` computed twice, `fib(1)` three times and `fib(0)` twice: the same question asked again and again. The number of calls is 2 × fib(n + 1) − 1: 15 for n = 5, 177 for n = 10, 21,891 for n = 20, 242,785 for n = 25 and 2,692,537 for n = 30, growing by a factor of about 1.6 each time n goes up by one.

```mermaid
flowchart TD
  A["fib(4)"]:::blue --> B["fib(3)"]:::blue
  A --> C["fib(2)"]:::orange
  B --> D["fib(2)"]:::orange
  B --> E["fib(1)"]:::pink
  D --> F["fib(1)"]:::pink
  D --> G["fib(0)"]:::grey
  C --> H["fib(1)"]:::pink
  C --> I["fib(0)"]:::grey
```
Figure: The nine calls of `fib(4)`. The same colour is the same question asked more than once.

The cure is to write each answer down the first time it is found (**memoisation**) and look it up afterwards:

```pseudo
function fib_memo(n, known)
    if n < 2 then return n
    if n is not in known
        known[n] = fib_memo(n - 1, known) + fib_memo(n - 2, known)
    return known[n]
```

Each value is now worked out once, and the number of calls is 2n − 1: 9 for n = 5 and 49 for n = 25. A loop that keeps the last two numbers does it with no recursion and O(1) memory. Counting the calls of a recursion exactly, with a recurrence, comes in a later lecture.

> [!worked] fib(5)
> The plain version makes 15 calls. It asks for `fib(1)` five times, `fib(0)` three times, `fib(2)` three times and `fib(3)` twice. With the answers written down it makes 9 calls.

## Before and after the call

A line of work placed **before** the recursive call runs on the way down, in the order of the calls. A line **after** it runs on the way back up, in the opposite order. The same chain of calls prints a text forwards or backwards:

```pseudo
function forward(text, i)                    // abc -> a, b, c
    if i is length of text then return
    output text[i]                           // before the call: on the way down
    forward(text, i + 1)

function backward(text, i)                   // abc -> c, b, a
    if i is length of text then return
    backward(text, i + 1)
    output text[i]                           // after the call: on the way back up
```

**A palindrome.** A text is a palindrome if its two ends are equal and what is between them is a palindrome. Carry the two places as arguments, which copies nothing:

```pseudo
function is_palindrome(text, lo, hi)
    if lo >= hi then return true             // no characters, or one, left to compare
    if text[lo] is not text[hi] then return false
    return is_palindrome(text, lo + 1, hi - 1)
```

> [!worked] Palindromes by calls
> `racecar` compares the places (0, 6), (1, 5), (2, 4) and reaches (3, 3): 4 calls, and yes. `abba` takes 3 calls. `abca` compares (0, 3), equal, then (1, 2), `b` against `c`, different: 2 calls, and no. Each call moves both places inward, so the depth is about half the length.

## Nested data

Some data is shaped like a recursion: a folder holds files and folders, which hold files and folders. A function that follows the shape needs no loop of unknown depth: one call for each folder inside.

```pseudo
function total_size(folder)
    total = 0
    for each item in folder
        if item is a folder then total = total + total_size(item)
        else total = total + the size of item
    return total
```

> [!worked] A small tree
> A folder with `readme.txt` (10), `docs` (holding `guide.pdf` 30, `notes.txt` 5 and a folder `old` with `draft.txt` 7) and `src` (holding `main.py` 20) has size 10 + 42 + 20 = **72**: `docs` is 30 + 5 + 7 = 42, and `old` is 7. It has three levels of folders. Directory walkers such as Python's `os.walk`, trees of page elements and nested JSON documents are walked this way.

## Recursion or a loop?

| | Recursion | Loop |
|---|---|---|
| Memory for n steps | O(n): a frame for each waiting call | O(1) for a simple count |
| Limit on n | the stack: about 1,000 calls in Python | none beyond time |
| Nested or tree-shaped data | the natural fit | needs a stack of your own |
| A plain count or sum | works, costs a frame for each step | the better choice |
| Two or more recursive calls | the tree may repeat work | usually a different idea |

For factorial or a digit sum the loop is the better program, and they are taught as recursion because they are the smallest examples of the base case, the recursive case and the stack. For trees, nested data, and problems stated as "the answer for n is built from the answer for something smaller", recursion is the natural way to write it.

## A recipe

1. Say in one sentence what the function takes and returns.
2. Write the base case first, for the smallest input, and check it by hand.
3. Write the recursive case on the assumption that the call works, and say it in words.
4. Check that every call moves toward the base case, and that every input ends in one.
5. Trace a small input, printing each call with an indent for its depth.
6. Count the calls and the depth for a big input, and look for repeated questions.

> [!model] A queue of people passing a question forward. Each one waits with the question unanswered until the answer comes back from the one ahead, adds one, and passes it back. The crowd of people who are waiting is the call stack, the person at the front is the base case, and a queue with no front, or one where the question is passed backwards, is a recursion that never ends.

> [!say] "A recursive function needs a base case that answers directly and a recursive case that calls itself on a smaller input and uses the result. I check that the step gets closer to the base case, and that I return the recursive result. Every waiting call keeps a frame on the call stack, so the memory is the depth, O(n) for a chain of n calls, and Python stops it at about a thousand frames. A function that calls itself twice, like Fibonacci, makes a tree and can repeat work, so I write the answers down, or use a loop. Work before the recursive call runs on the way down and work after it on the way back up."

## Key terms

- **Recursion:** solving a problem by calling the same function on a smaller input and using its answer.
- **Base case:** an input answered directly, with no further call.
- **Recursive case:** the rule for any other input: call on a smaller input and build the answer from the result.
- **Call stack, stack frame:** the memory where each call that has not returned keeps its arguments, variables and return address; one frame for each call.
- **Stack overflow:** running out of room on the stack, in Python a `RecursionError`.
- **Recursion depth:** how many calls are waiting at once at the deepest point.
- **Tail call:** a call that is the last thing a function does; Python does not reuse its frame.
- **Memoisation:** keeping each answer when it is first found, so a repeated call looks it up.
- **Tree of calls:** the calls drawn with each call joined to the calls it made; two recursive calls make a tree.
- **Nested data:** data that contains data of the same kind, such as folders in folders.

## Interview questions

### What is recursion, and what must every recursive function have? {basic}

A function that solves a problem by calling itself on a smaller input. It needs a base case, an input it answers directly, and a recursive case that makes the input smaller and uses the result of the call. Without a base case, or with a step that does not move toward it, the calls never stop and the stack overflows: a `RecursionError` in Python.

### What does a recursion cost in time and memory? {basic}

Each call that is waiting keeps a frame on the call stack, so the memory is the deepest chain of calls: O(n) for a recursion n deep, even if it creates no list. The time is the number of calls, about n for a function that calls itself once, and possibly far more for two calls. The stack also has a limit, about 1,000 frames in Python by default, so a deep recursion that a loop handles easily can fail.

### Why is the plain recursive Fibonacci slow, and how do you fix it? {tricky}

Every call makes two more, and the calls ask for the same values again and again. `fib(30)` makes 2,692,537 calls, and `fib(1)` alone is asked for 832,040 times. Write each answer down the first time (memoisation), which makes 59 calls for n = 30, or use a loop that keeps the last two numbers: O(n) time and O(1) memory.

### Print a string in reverse using recursion. {tricky}

Make the call on the rest of the string first and print the current character after the call returns. The deepest call, for the last character, returns first and prints first, so the characters come out in reverse. The base case is an empty rest, and the depth is the length of the string.

### Your recursive function raises a RecursionError on a big input. What do you do? {scenario}

First check whether it is a bug: is there a base case, and does every call move toward it? If the input really is deep, I would not just raise the limit, because the real stack can overflow and crash. I would rewrite it as a loop, or with an explicit stack, or change the recursion so that it halves the input instead of reducing it by one, which makes it log n deep.

### A recursive function is correct on small inputs and takes minutes on n = 40. Why? {scenario}

It probably calls itself more than once and repeats the same subproblems, so the number of calls grows exponentially. I would draw the tree of calls for n = 5, see which calls repeat, and then store the answers in a dictionary the first time they are computed, or compute the values bottom up with a loop.

### A function finds the right answer deep in the recursion but returns None. What happened? {scenario}

The recursive call is made, but its result is not returned: `find(...)` instead of `return find(...)`. The deeper call returns the answer to its caller, which discards it and falls off the end of the function. The fix is `return` in front of the recursive call, in every branch that should pass the answer up.

> [!cheat]
> - A recursive function = a base case (answers directly) + a recursive case (a smaller input, use the answer).
> - Three questions: the smallest input and its answer; how to make the input smaller; how to build this answer from the smaller one.
> - Check: a base case exists; every call is closer to it; every recursive result is returned.
> - Calls wait on the stack; they return in the opposite order. Memory = deepest chain: O(n) for n calls. Python stops at about 1,000 frames (`RecursionError`); Chrome says `RangeError`, Firefox `too much recursion`.
> - factorial: 0! = 1, n × (n − 1)!. Digit sum: `n mod 10` + the sum for `n div 10`, base n < 10. Fibonacci: bases 0 and 1, then fib(n − 1) + fib(n − 2).
> - Calls of plain fib(n) = 2 × fib(n + 1) − 1: 15, 177, 21,891, 242,785 for n = 5, 10, 20, 25. With answers written down: 2n − 1.
> - Work before the call runs on the way down (forward); work after it on the way back up (backward).
> - Palindrome: compare lo and hi, then the places lo + 1, hi − 1; base lo >= hi. Pass places, do not slice.
> - Nested data (folders, JSON, trees): one call for each child; the base is the leaf.
> - A loop is better for a plain count; recursion is better for trees and nested data. Python does not remove tail calls.

**Further reading:** Wikipedia, "Recursion (computer science)", "Call stack" and "Factorial" · Python documentation, `sys.setrecursionlimit` and `os.walk` · MDN, "InternalError: too much recursion" · Guido van Rossum, "Tail Recursion Elimination"
