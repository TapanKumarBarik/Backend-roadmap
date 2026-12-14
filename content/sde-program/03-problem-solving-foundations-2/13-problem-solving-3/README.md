# Problem Solving 3

<!-- hero: method -->
**Track 03: Problem Solving Foundations 2 · Lecture 29 of 182 · Day 30** · Prerequisites: [Problem Solving 1](../11-problem-solving-1/README.md) (lecture 27): the slow version and the test against it; [Problem Solving 2](../12-problem-solving-2/README.md) (lecture 28): choose, explore, undo, and the copy of a shared list; [Introduction to Sorting](../01-introduction-to-sorting/README.md) (lecture 17): sorting and its order

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/03-problem-solving-foundations-2/13-problem-solving-3.pdf) (10 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Debug by shrinking, not by staring.** A buggy `rotate` fails 30 of 195 small inputs, and the smallest is two items long: `[1, 2]` rotated by 3. Make the failing input small enough to work out by hand.
> 2. **Name the kind of bug.** A handful of kinds repeat: a list shared by several names, a count that is one short at an end, a case that was forgotten, an index that wraps, text compared as numbers, and floating point.
> 3. **A bug can hide in the tests you chose.** Power by halving with a missing factor is right for n = 0, 1, 2, 4 and 8, the powers of two, and wrong at 3: a test that only tries the powers of two never sees it.
> 4. **Fix one thing, then run everything again.** A fix can bring a bug of its own: starting a "second largest" at 0 fixes `[5, 3]` and breaks `[-1, -3]`, which then answers 0.
> 5. **Floats are not exact.** 19.99 × 100 is 1998.9999999999998, which cut off becomes 1998 and rounded becomes 1999; 0.1 + 0.2 is not 0.3.

## Roadmap

The last two lectures were about writing a solution: the six steps, and the template for a search. This one is about **reading** one that does not work. You are given code that passes some of its tests and fails others, and the job is to find out why with as little work as possible. That is a skill of its own, and most of the programmer's day is spent on it.

There is no new algorithm here. The bugs are the ones that the Track 03 lectures have met again and again, and the lecture gives them names, so that the next time one shows up you know what it looks like. There are seven steps for any failing test, six examples in Python and JavaScript with real outputs, and five "fix the bug" problems to practise on. The problem map sets no coding problem for this day, so the five are our own, and each of them is a real bug, in code that looks right, that you have to find.

After this lecture you will be able to:

- read a failing test and say what was expected and what was got
- shrink a failing input to the smallest one that still fails, by hand and with a stress test
- name the kind of bug you are looking at, from a short list
- fix one thing and run all the tests again, and expect a second bug where there may be one
- say why a test suite that passes can still hide a bug, and add the test that was missing
- avoid the common traps: aliasing, off by one at an end, a forgotten case, a negative index, text compared as numbers, and floating point

> [!key] To debug, read the failure, make the failing input as small as you can, work it out by hand, name the kind of bug, fix one thing, run all the tests, and then test the fix against a slow version and keep the small input as a new test. The bugs repeat: a shared list, a count one short at an end, a forgotten case (the odd number, the empty list, the last group), an index that wraps, text compared as numbers, and floating point that is not exact.

## A story: the function that worked on every test

A programmer writes a function that raises a number to a power by halving, and tests it with 2, 4 and 8 as the exponents. (The programmer is made up, to show an idea.) All three pass, and the function goes out. The first user who asks for the third power gets the wrong number. Nothing was wrong with the tests that were written: they were all passing. What was wrong was **which** tests were written, all of them from a family of inputs on which the bug cannot show.

A bug is a difference between what the code does and what you meant, and tests can only show it on the inputs they try. So debugging has two halves that are easy to confuse: finding the input that shows the bug, and then finding the line that causes it. This lecture is about doing both quickly.

## Seven steps for a failing test

1. **Read the failure.** What was the input, what was expected, what was got? Say it in one sentence: "for `[1, 2]` rotated by 3, I got `[1, 2]` and the answer is `[2, 1]`".
2. **Run just that case.** Not the whole suite: the one call, alone, where you can print what is inside.
3. **Make it small.** Remove items from the input one at a time, and keep a smaller input only if it **still fails**. Stop when nothing more can be removed. The smallest failing input is nearly always one a person can follow by hand.
4. **Work it out by hand.** Write down the variables after each line of the code, for that small input. The line where the numbers stop meaning what you intended is the bug, or next to it.
5. **Name the kind of bug.** The next section lists the usual ones. Naming the kind tells you where to look for the others.
6. **Fix one thing, then run all the tests.** Not just the one that failed: the fix may have broken something else, or revealed a second bug.
7. **Test the fix, and keep the case.** Compare against the slow version of the last lectures on many small inputs, and add the small failing input to the tests so that the bug cannot come back unnoticed.

The order matters. Reading the code first and guessing is the slowest way. Step 3 is the one that saves the most time: a failure on 100,000 numbers is almost impossible to follow, and the same bug on two numbers is easy.

## The kinds of bug

### A list that several names share

`[[0] * 3] * 3` looks like a 3 by 3 grid of zeros, and it is one row three times. The three rows are **one list**, so a change made through one of them shows in all. The same happens with `new Array(3).fill([])` in JavaScript, and with a default argument that is a list.

````carousel

```python
# A 3 by 3 grid of zeros, made two ways. [[0] * 3] * 3 repeats the SAME row
# three times, so a change made through one row shows in all of them.
def show(grid):
    return " ".join("".join(map(str, row)) for row in grid)


def yes(flag):
    return "yes" if flag else "no"


bad = [[0] * 3] * 3
bad[0][0] = 1
print("one row three times:", show(bad))
print("are the rows one list?", yes(bad[0] is bad[1]))

good = [[0] * 3 for _ in range(3)]
good[0][0] = 1
print("three rows:         ", show(good))
print("are the rows one list?", yes(good[0] is good[1]))
```

```text
one row three times: 100 100 100
are the rows one list? yes
three rows:          100 000 000
are the rows one list? no
```

<!-- slide -->

```javascript
// A 3 by 3 grid of zeros, made two ways. new Array(3).fill(row) puts the
// SAME row in all three places, so a change made through one row shows in
// all of them.
const show = (grid) => grid.map((row) => row.join("")).join(" ");
const yes = (flag) => (flag ? "yes" : "no");

const bad = new Array(3).fill(new Array(3).fill(0));
bad[0][0] = 1;
console.log("one row three times:", show(bad));
console.log("are the rows one list?", yes(bad[0] === bad[1]));

const good = Array.from({ length: 3 }, () => new Array(3).fill(0));
good[0][0] = 1;
console.log("three rows:         ", show(good));
console.log("are the rows one list?", yes(good[0] === good[1]));
```

```text
one row three times: 100 100 100
are the rows one list? yes
three rows:          100 000 000
are the rows one list? no
```

````

The first two lines are the wrong grid: one change at the top left shows in every row, and the rows are the same list. The last two lines are right: three rows made one at a time. Last lecture's recursion had the same bug in another form: recording the list that is still being built, and not a copy of it.

### A count that is one short at an end

How many windows of k letters does a text of n letters have? The formula everyone writes first is n − k, and it is one short: the first window starts at 0 and the last at n − k, so there are n − k + 1 starts. Binary searches have the same trouble with their upper end: the answer can be "after the last item", which is one more place than there are items.

````carousel

```python
# How many windows of k letters does a text of n letters have? Listing them
# is the slow way that is obviously right. The formula n - k is the usual
# slip, one short: the first window starts at 0 and the last at n - k, so
# there are n - k + 1 starts.
def listed(text, k):
    return [text[i:i + k] for i in range(len(text) - k + 1)]


text = "abcde"
print("k  listed  n - k  n - k + 1  the windows")
for k in range(1, 6):
    windows = listed(text, k)
    cells = [k, len(windows), len(text) - k, len(text) - k + 1]
    row = "  ".join(f"{c:{w}d}" for c, w in zip(cells, [1, 6, 5, 9]))
    print(row + " ", *windows)
```

```text
k  listed  n - k  n - k + 1  the windows
1       5      4          5  a b c d e
2       4      3          4  ab bc cd de
3       3      2          3  abc bcd cde
4       2      1          2  abcd bcde
5       1      0          1  abcde
```

<!-- slide -->

```javascript
// How many windows of k letters does a text of n letters have? Listing them
// is the slow way that is obviously right. The formula n - k is the usual
// slip, one short: the first window starts at 0 and the last at n - k, so
// there are n - k + 1 starts.
function listed(text, k) {
  const windows = [];
  for (let i = 0; i + k <= text.length; i++) {
    windows.push(text.slice(i, i + k));
  }
  return windows;
}

const text = "abcde";
console.log("k  listed  n - k  n - k + 1  the windows");
for (let k = 1; k <= 5; k++) {
  const windows = listed(text, k);
  const cells = [k, windows.length, text.length - k, text.length - k + 1];
  const widths = [1, 6, 5, 9];
  const row = cells.map((c, i) => String(c).padStart(widths[i])).join("  ");
  console.log(row + " ", ...windows);
}
```

```text
k  listed  n - k  n - k + 1  the windows
1       5      4          5  a b c d e
2       4      3          4  ab bc cd de
3       3      2          3  abc bcd cde
4       2      1          2  abcd bcde
5       1      0          1  abcde
```

````

The table is the slow, obviously right way, listing the windows, next to the formula n − k and the right one. For k = 5, the whole text, there is one window and n − k says 0; for k = 1 it says 4 for a text of 5 letters. A count that is wrong by one is the commonest bug there is, and the cure is always to check the smallest cases: a text as long as the window, and a list with one item.

### A case that was forgotten

Code that handles the general case and misses a special one: the odd exponent, the empty list, the last group. The power by halving is a good example, because the missing case hides from a natural choice of tests.

````carousel

```python
# x to the power n by halving: x**n is (x**(n // 2)) squared, times one more
# x when n is odd. The first version forgets the extra x: it is right for
# n = 0, 1, 2, 4, 8, the powers of two, which is where tests like to look.
def power_buggy(x, n):
    if n == 0:
        return 1
    if n == 1:
        return x
    half = power_buggy(x, n // 2)
    return half * half


def power(x, n):
    if n == 0:
        return 1
    half = power(x, n // 2)
    return half * half * x if n % 2 else half * half


print("n  buggy  fixed  expected")
first = None
for n in range(9):
    buggy, fixed, expected = power_buggy(2, n), power(2, n), 2 ** n
    if first is None and buggy != expected:
        first = n
    print(f"{n}  {buggy:5d}  {fixed:5d}  {expected:8d}")
print("the first n where the buggy one is wrong:", first)
```

```text
n  buggy  fixed  expected
0      1      1         1
1      2      2         2
2      4      4         4
3      4      8         8
4     16     16        16
5     16     32        32
6     16     64        64
7     16    128       128
8    256    256       256
the first n where the buggy one is wrong: 3
```

<!-- slide -->

```javascript
// x to the power n by halving: x**n is (x**(n // 2)) squared, times one
// more x when n is odd. The first version forgets the extra x: it is right
// for n = 0, 1, 2, 4, 8, the powers of two, where tests like to look.
function powerBuggy(x, n) {
  if (n === 0) return 1;
  if (n === 1) return x;
  const half = powerBuggy(x, Math.floor(n / 2));
  return half * half;
}

function power(x, n) {
  if (n === 0) return 1;
  const half = power(x, Math.floor(n / 2));
  return n % 2 ? half * half * x : half * half;
}

console.log("n  buggy  fixed  expected");
let first = null;
for (let n = 0; n < 9; n++) {
  const [buggy, fixed, expected] = [powerBuggy(2, n), power(2, n), 2 ** n];
  if (first === null && buggy !== expected) first = n;
  const cells = [n, buggy, fixed, expected];
  const wide = [1, 5, 5, 8];
  console.log(cells.map((c, i) => String(c).padStart(wide[i])).join("  "));
}
console.log("the first n where the buggy one is wrong:", first);
```

```text
n  buggy  fixed  expected
0      1      1         1
1      2      2         2
2      4      4         4
3      4      8         8
4     16     16        16
5     16     32        32
6     16     64        64
7     16    128       128
8    256    256       256
the first n where the buggy one is wrong: 3
```

````

The buggy version is right for n = 0, 1, 2, 4 and 8, and wrong at 3, 5, 6 and 7, and for every n that is not a power of two. It halves the exponent and squares the result, and it forgets that an odd exponent needs one more factor. A test that tries only 2, 4 and 8, or only the exponents a person thinks of first, passes. The first n where the buggy one is wrong is 3. When you choose tests, try the cases that are **different in kind**: odd and even, empty and one item, first and last, zero, negative.

### An index that wraps

In Python an index of −1 is the last item, −2 the one before, and so on, and no error is raised. That is useful and it hides bugs: `prefix[l - 1]` for `l = 0` quietly reads `prefix[-1]`, the last item, and gives a wrong number and no warning. The same applies to a slice such as `a[-k:]` with a k that is too big. In a language without negative indexes the same code would fail loudly, which is easier to find. If a bug appears only for the first item, look for a `- 1` in an index.

### Text compared as numbers

`"10"` comes before `"9"` when text is compared a letter at a time, because `"1"` comes before `"9"`. Input from a file, a form or a command line arrives as text, and sorting it, comparing it or adding it without converting gives answers that are right for single digits and wrong beyond. JavaScript makes the slip easy for real numbers too: its default `sort` converts the items to text first, as MDN's page on `sort` says, so `[1, 30, 4, 21, 100000]` becomes `[1, 100000, 21, 30, 4]` unless you give it a compare function.

````carousel

```python
# Sorting numbers that are really text. The text "10" comes before "9"
# because "1" comes before "9": text is compared a letter at a time. The
# fix is to compare what the values MEAN: numbers, not what they look like.
values = ["10", "9", "1", "100", "25"]
print("as text:   ", *sorted(values))
print("as numbers:", *sorted(values, key=int))

# The same slip with real numbers, in a language whose default sort turns
# them into text first. Python does not, so the slip is made by hand.
numbers = [10, 9, 1, 100, 25]
print("numbers as text:", *sorted(numbers, key=str))
print("numbers as numbers:", *sorted(numbers))

# And the other one: "10" and 10 are not equal, and a dict keeps them apart.
counts = {}
for key in ["10", 10, "10"]:
    counts[key] = counts.get(key, 0) + 1
print("counts of '10', 10, '10':", counts["10"], counts[10])
```

```text
as text:    1 10 100 25 9
as numbers: 1 9 10 25 100
numbers as text: 1 10 100 25 9
numbers as numbers: 1 9 10 25 100
counts of '10', 10, '10': 2 1
```

<!-- slide -->

```javascript
// Sorting numbers that are really text. The text "10" comes before "9"
// because "1" comes before "9": text is compared a letter at a time. The
// fix is to compare what the values MEAN: numbers, not what they look like.
const values = ["10", "9", "1", "100", "25"];
console.log("as text:   ", ...[...values].sort());
console.log("as numbers:", ...[...values].sort((a, b) => a - b));

// The same slip with real numbers, in a language whose default sort turns
// them into text first. JavaScript does: leave out the function.
const numbers = [10, 9, 1, 100, 25];
console.log("numbers as text:", ...[...numbers].sort());
const byValue = [...numbers].sort((a, b) => a - b);
console.log("numbers as numbers:", ...byValue);

// And the other one: "10" and 10 are not equal, and a Map keeps them apart.
const counts = new Map();
for (const key of ["10", 10, "10"]) {
  counts.set(key, (counts.get(key) ?? 0) + 1);
}
console.log("counts of '10', 10, '10':", counts.get("10"), counts.get(10));
```

```text
as text:    1 10 100 25 9
as numbers: 1 9 10 25 100
numbers as text: 1 10 100 25 9
numbers as numbers: 1 9 10 25 100
counts of '10', 10, '10': 2 1
```

````

The first two lines sort the same five values as text and as numbers: `1 10 100 25 9` against `1 9 10 25 100`. The next two do the same with real numbers, and in JavaScript the line without a compare function is the slip itself. The last line shows the other face of it: `"10"` and `10` are different keys of a map, so counting a value that is sometimes text and sometimes a number splits the count.

### Floating point

Most decimal fractions cannot be stored exactly as binary fractions: Python's tutorial on floating-point arithmetic says so, and shows that 0.1 + 0.1 + 0.1 is not 0.3. The numbers print as the shortest text that reads back as the same number, so what looks like 19.99 is a little more or a little less.

````carousel

```python
# Money in a float. 19.99 cannot be stored exactly in binary, so 19.99 *
# 100 lands a hair below 1999, and turning it into a whole number by
# cutting off the fraction gives 1998. Rounding gives 1999.
def yes(flag):
    return "yes" if flag else "no"


price = 19.99
print("19.99 * 100 =", price * 100)
print("cut off the fraction:", int(price * 100))
print("rounded:", round(price * 100))

print("0.1 + 0.2 =", 0.1 + 0.2)
print("equal to 0.3?", yes(0.1 + 0.2 == 0.3))
print("within 1e-9 of 0.3?", yes(abs(0.1 + 0.2 - 0.3) < 1e-9))

total = 0.0
for _ in range(10):
    total += 0.1
print("ten times 0.1 =", total, "equal to 1?", yes(total == 1))
```

```text
19.99 * 100 = 1998.9999999999998
cut off the fraction: 1998
rounded: 1999
0.1 + 0.2 = 0.30000000000000004
equal to 0.3? no
within 1e-9 of 0.3? yes
ten times 0.1 = 0.9999999999999999 equal to 1? no
```

<!-- slide -->

```javascript
// Money in a float. 19.99 cannot be stored exactly in binary, so 19.99 *
// 100 lands a hair below 1999, and turning it into a whole number by
// cutting off the fraction gives 1998. Rounding gives 1999.
const yes = (flag) => (flag ? "yes" : "no");

const price = 19.99;
console.log("19.99 * 100 =", price * 100);
console.log("cut off the fraction:", Math.trunc(price * 100));
console.log("rounded:", Math.round(price * 100));

console.log("0.1 + 0.2 =", 0.1 + 0.2);
console.log("equal to 0.3?", yes(0.1 + 0.2 === 0.3));
console.log("within 1e-9 of 0.3?", yes(Math.abs(0.1 + 0.2 - 0.3) < 1e-9));

let total = 0;
for (let i = 0; i < 10; i++) total += 0.1;
console.log("ten times 0.1 =", total, "equal to 1?", yes(total === 1));
```

```text
19.99 * 100 = 1998.9999999999998
cut off the fraction: 1998
rounded: 1999
0.1 + 0.2 = 0.30000000000000004
equal to 0.3? no
within 1e-9 of 0.3? yes
ten times 0.1 = 0.9999999999999999 equal to 1? no
```

````

19.99 × 100 is 1998.9999999999998, a hair below 1999. Cutting off the fraction gives 1998, a cent short, and rounding gives 1999. The next lines show that 0.1 + 0.2 is not equal to 0.3 but is within 1e-9 of it, and that adding 0.1 ten times in a loop does not give exactly 1. The rules: do not compare floats with `==`, compare their difference with a small number; do not cut off a fraction that may be a hair short; and keep money in whole cents (or use a decimal type), where the sums are exact.

### Ties and order

A sort that is asked to order by one thing, and has nothing to say about items that are equal in it, keeps them in the order they came. Python's sorting guide says that sorts are stable (items with equal keys keep their original order), and that this holds with `reverse=True` too. So a "top k by count" that sorts by the count alone gives ties in the order the items were first seen, which is not alphabetical, and passes every test whose counts are all different. The fix is to sort by a tuple: the count first and the tie-break second.

## Shrinking with a stress test

By hand, shrinking is removing items and running again. With a program it is a loop over small inputs, in an order that puts the smallest first. The slow version of the last lectures is the referee.

````carousel

```python
from itertools import product


# Rotate a list to the right by k places. The first version uses slices
# and looks right for small k. The second does one step at a time, which is
# slow for a big k and obviously right: the reference for a stress test.
def rotate_buggy(a, k):
    return a[-k:] + a[:-k]


def rotate_slow(a, k):
    for _ in range(k):
        a = [a[-1]] + a[:-1]
    return a


# Try every list of up to 3 numbers from 1 to 3 and every k from 0 to 4, in
# this order, and report the first input on which the two disagree.
failures = 0
tried = 0
first = None
for size in range(1, 4):
    for a in map(list, product([1, 2, 3], repeat=size)):
        for k in range(5):
            tried += 1
            if rotate_buggy(a, k) != rotate_slow(a, k):
                failures += 1
                if first is None:
                    first = (a, k)
print(f"{failures} of {tried} inputs fail")
a, k = first
print("the first one:", *a, "with k =", k)
wrong, right = rotate_buggy(a, k), rotate_slow(a, k)
print("buggy:", *wrong, "  expected:", *right)
```

```text
30 of 195 inputs fail
the first one: 1 2 with k = 3
buggy: 1 2   expected: 2 1
```

<!-- slide -->

```javascript
// Rotate a list to the right by k places. The first version uses slices
// and looks right for small k. The second does one step at a time, which is
// slow for a big k and obviously right: the reference for a stress test.
function rotateBuggy(a, k) {
  return [...a.slice(-k), ...a.slice(0, -k)];
}

function rotateSlow(a, k) {
  for (let i = 0; i < k; i++) a = [a.at(-1), ...a.slice(0, -1)];
  return a;
}

// Try every list of up to 3 numbers from 1 to 3 and every k from 0 to 4, in
// this order, and report the first input on which the two disagree.
function lists(size) {
  let level = [[]];
  for (let i = 0; i < size; i++) {
    level = level.flatMap((a) => [1, 2, 3].map((x) => [...a, x]));
  }
  return level;
}

let failures = 0;
let tried = 0;
let first = null;
for (let size = 1; size < 4; size++) {
  for (const a of lists(size)) {
    for (let k = 0; k < 5; k++) {
      tried++;
      if (rotateBuggy(a, k).join() !== rotateSlow(a, k).join()) {
        failures++;
        if (first === null) first = [a, k];
      }
    }
  }
}
console.log(`${failures} of ${tried} inputs fail`);
const [a, k] = first;
console.log("the first one:", ...a, "with k =", k);
const [wrong, right] = [rotateBuggy(a, k), rotateSlow(a, k)];
console.log("buggy:", ...wrong, "  expected:", ...right);
```

```text
30 of 195 inputs fail
the first one: 1 2 with k = 3
buggy: 1 2   expected: 2 1
```

````

The rotation is "move the last item to the front, k times". The buggy version uses slices and looks right for small k. The loop tries every list of up to 3 numbers from 1 to 3 and every k from 0 to 4, in order of size, and reports **30 of 195 inputs** that fail. The first is `[1, 2]` with k = 3: the buggy one returns `[1, 2]` and the right answer is `[2, 1]`. Work it by hand: `a[-3:]` of a list of two is the whole list, and `a[:-3]` is empty, so the code returns the list unchanged for any k that is bigger than the list. Rotating by a multiple of the length gives the same list, so the code is right for k = 2 and wrong for k = 3: a k that wraps round is the case that was forgotten.

The method works for any function you can write a slow version of. The generator has to be **small** (so a failure is small) and **ordered** (so the first failure is the smallest), and it has to include the edge cases, which here are the lists of one item and the values of k that are bigger than the list.

## Reading an error

When a program raises an error and not a wrong answer, the last line of the message names the kind, and the kind usually tells you what to look for.

| The error | It usually means |
|---|---|
| `IndexError` | an index past either end, or an empty list: look for an off-by-one and for the empty input |
| `KeyError` | a key that is not in the dict: a typo, a missing count, or text against a number |
| `TypeError` | the wrong kind of value, often text where a number is wanted |
| `ValueError` | the right kind of value that is not allowed, such as `int("abc")` |
| `RecursionError` | a recursion that does not stop: the base case is missing or never reached |
| `ZeroDivisionError` | a division by an empty count: the empty input again |

A wrong answer with no error is harder: nothing tells you where to look, and that is what steps 1 to 4 are for.

## The five problems

Each of the five has an editor with code that **looks right**, tests that some pass and some fail, and a line in the statement called "Observed" that says what goes wrong, not why. They are bugs of the kinds above, and the way to solve them is the seven steps.

- **Fix the Top Words** returns the most frequent words, and the tests pass until two words have the same count. Look at what the sort does with ties. [Solve it](/practice/code/fix-top-words/).
- **Fix the Insert Position** is a binary search for the place where a number goes in a sorted list. It has **two** slips of the off-by-one kind, one at each end of what it can say, and fixing one shows the other. [Solve it](/practice/code/fix-insert-position/).
- **Fix the Range Sum** answers sums of ranges with running totals and is right for every range except the ones that start at the first number. Look for an index that wraps. [Solve it](/practice/code/fix-range-sum/).
- **Fix the Combinations** lists all the ways to choose k numbers from 1 to n with a recursion. It breaks the two rules of the template of the last lecture, and the first failure you see hides the second. [Solve it](/practice/code/fix-combinations/).
- **Fix the Longest Run** finds the longest run of equal neighbours and is right unless the longest run is the last one. When you fix that, run the tests again. [Solve it](/practice/code/fix-longest-run/).

The hints on each problem page come in three steps, from "which input fails" to the line to change, so use only as many as you need. After the tests pass, the explanation names the kind of bug and says how it was found.

## When there are two bugs

Some bugs are hidden behind others, and a fix is a change like any other: it can bring a bug of its own. Take a function that returns the second largest number of a list. It keeps `largest` and `second`, both starting as the first number, and looks at the other numbers. For `[5, 3]` it returns 5 and the answer is 3, because `second` started as 5. The tempting fix is to start `second` at 0, "something small". It works: `[5, 3, 4]` now gives 4 and `[5, 3]` gives 3. But `[-1, -3]` gives 0, a number that is not in the list, because 0 is not small enough for negative numbers. The right start is no value at all, filled by the first numbers. Each of the three versions passes some tests that the one before it failed, and it takes a test with a negative number to tell the second from the third.

Sometimes the second bug was there all along: a function that is wrong whenever the answer is at the end of the list can also be wrong on the empty list, which gave the right answer by accident until the first bug was fixed. The problems below have both kinds.

The rule is: **fix one thing, and run all the tests again**. If some tests that failed now pass and others still fail, you made progress, and what still fails is the next bug. If a test that used to pass now fails, your fix broke something. Do not change two things at once: when the tests change you will not know which change did it.

## Tests that cannot fail

A test that every wrong version passes is worth nothing. The power by halving passed the tests 2, 4 and 8, which are all powers of two. Three ways to make a suite that can fail:

- **Choose cases that differ in kind**: odd and even, none and one and many, first and last, positive and negative, bigger than the list.
- **Compare with a slow version** on many small inputs, as in the last two lectures, so that cases you did not think of are tried by the generator.
- **Break the code on purpose** (a mutation): change a `<` to `<=`, remove an undo, start a count at 0 and not 1, and check that **some** test fails. The problems of this track are checked this way before they are published: every such change must fail a test.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| A grid of lists | `[[0] * 3 for _ in range(3)]`, one row at a time | `[[0] * 3] * 3`: one row three times |
| A count of windows or a range of answers | n − k + 1, and check the smallest case | n − k |
| An answer that can be "after the last" | a range that includes it | stopping at `len - 1` |
| An index that is `i - 1` | handle the first item, or put a 0 at the front | trusting `a[-1]` to be harmless |
| Input that arrives as text | convert it before comparing or adding | sorting `"10"` and `"9"` |
| JavaScript `sort` on numbers | `(a, b) => a - b` | the default, which compares text |
| Money | whole cents, or a decimal type, and round | `int(price * 100)` |
| Comparing floats | the difference against a small number | `==` |
| A sort with ties | a tuple key: the main key, then the tie-break | the main key alone |
| A fix | change one thing and run all the tests | two changes at once |
| A bug found | add the smallest failing input as a test | fixing it and moving on |

## Cheat sheet

| When you see | Think |
|---|---|
| passes the easy tests, fails the others | which kind of input is missing from the passing ones? |
| fails only the first or only the last item | an index that wraps, or a group that is not compared |
| all rows of a grid change together | one list shared by several names |
| wrong by exactly one | a count or a bound at an end |
| works for 2, 4, 8, fails for 3 | an odd case that was forgotten |
| results that are all the same list | a shared list recorded without a copy |
| "10" sorts before "9" | text compared as text |
| 1998 and not 1999 | a float cut off and not rounded |
| a long failing input | make it small first |

```mermaid
flowchart TD
  F["A test fails"] --> R["Read it: input,<br>expected, got"]
  R --> S["Make the input<br>smaller while it still fails"]
  S --> H["Work the small<br>case out by hand"]
  H --> K["Name the<br>kind of bug"]
  K --> X["Fix one thing"]
  X --> T["Run all the tests"]
  T -->|"still failing"| R
  T -->|"all pass"| G["Stress test against<br>the slow version,<br>keep the small case"]
```

## Real-world examples

- **Minimal examples.** When a programmer reports a bug to a library or asks for help, the usual request is for the smallest input that shows it. That is step 3 of this lecture, and it is also what makes the report easy to answer.
- **Regression tests.** Once a bug is fixed, the input that showed it is kept as a test, so that a later change that brings the bug back is noticed at once. A test suite is partly a record of the bugs that have been found.
- **Finding the change that broke something.** Version control tools can find which change introduced a bug by trying the versions in between, halving the range each time, which is the binary search of this track applied to history. (Git calls it `bisect`.)
- **Money.** Programs that handle money keep whole cents or use decimal types, because of exactly the float problem shown above.
- **Defensive checks.** Production code often checks what it assumes (an index in range, a list not empty) and fails loudly with a message, because a loud failure is found in minutes and a quiet wrong answer in months.

## Practice

### 1. A grid

What is `rows` after `rows = [[0] * 2] * 2` and `rows[1][1] = 5`?

<details>
<summary>Answer</summary>

**[[0, 5], [0, 5]]**: the two rows are one list, so the change shows in both.

</details>

### 2. Windows

How many windows of 4 letters does a text of 10 letters have? What does the formula n − k say?

<details>
<summary>Answer</summary>

**7**: the windows start at 0, 1, 2, 3, 4, 5 and 6. The formula n − k gives 6, which is one short.

</details>

### 3. The missing factor

The buggy power by halving of the lecture computes `power(3, 5)`. What does it return, and what is the right answer?

<details>
<summary>Answer</summary>

`power(3, 5)` halves to `power(3, 2)`, which is `power(3, 1)` squared: 3 × 3 = 9, and then it squares again: 9 × 9 = **81**. The right answer is 3⁵ = **243**: the extra factor of 3 for the odd exponent was never multiplied in. (For 3⁴ the buggy one is right, 81, because 4 is a power of two.)

</details>

### 4. Text

What is `sorted(["12", "7", "100"])` in Python?

<details>
<summary>Answer</summary>

**['100', '12', '7']**: the strings are compared a character at a time, and `"1"` comes before `"7"`. As numbers the order would be 7, 12, 100.

</details>

### 5. A float cut off

What is `int(0.29 * 100)` in Python, and what should it be?

<details>
<summary>Answer</summary>

**28**. `0.29 * 100` is 28.999999999999996, and `int` cuts off the fraction. It should be 29: use `round(0.29 * 100)`, or keep money in whole cents.

</details>

### 6. A rotation

The buggy rotation `a[-k:] + a[:-k]` is called on `[1, 2, 3]` with `k = 4`. What does it return, and what is right?

<details>
<summary>Answer</summary>

`a[-4:]` of a list of three is the whole list, and `a[:-4]` is empty, so it returns **[1, 2, 3]**. Rotating by 4 is rotating by 4 mod 3 = 1, which gives **[3, 1, 2]**.

</details>

### 7. The last run

A longest-run function compares `run` with `best` only when a run ends. What does it return for `[3, 3, 1, 1, 1]`, and what is the right answer?

<details>
<summary>Answer</summary>

It sees the run of two 3s end when the 1 arrives and sets `best` to 2; the run of three 1s is last and is never compared. It returns **2**. The right answer is **3**.

</details>

### 8. An error

What error does `[][-1]` raise in Python, and what does it say about the code that caused it?

<details>
<summary>Answer</summary>

An **IndexError**: there is no last item of an empty list. The code assumed the list was not empty, so the case that was forgotten is the empty input.

</details>

## Project: a bug museum

1. For each kind of bug above, write a **pair** of functions, a buggy one and a fixed one, and a test that passes for the fixed one and fails for the buggy one. Check that no test passes for both.
2. Write a shrinker: given a failing input (a list) and a function that says whether an input fails, remove one item at a time and keep the smaller input if it still fails, until nothing more can be removed. Use it on a failing 1,000-item input of the rotation bug.
3. Copy the buggy starting code of each of the five problems to a file, write a slow version for each, and use the stress test of the lecture to find the smallest failing input.
4. For the power by halving, what is the **smallest** set of exponents a test needs to catch the bug? Is there a single exponent that does it?
5. A challenge: add a second bug to the buggy rotation that only shows once the first is fixed, and check that a person using the seven steps finds both.
6. A challenge: write a test that would have caught the float bug of the lecture in a function `to_cents(price)` that returns whole cents, without using the number 19.99.

## Interview questions

> [!interview] "Your solution passes the examples but fails a hidden test. What do you do?"
> Think about what kinds of input the examples do not cover: the empty input, one item, all items equal, the largest values, negatives, repeats, the odd case. Write a slow version that is obviously right and compare the two on many small random inputs, with the generator including those edge cases. When they differ, shrink the failing input until it is as small as possible, work it out by hand, find the line, and fix that one thing.

> [!interview] "Find the bug in this binary search."
> Check the three places where binary searches go wrong: the starting bounds (can the answer be one past the end?), the comparison (`<` or `<=`, and which half is kept), and whether the range always shrinks (`mid + 1` and not `mid`, or the search never ends). Then try the smallest inputs: an empty list, one item, a target smaller than everything and bigger than everything, and repeats.

> [!interview] "Why does changing one row of my grid change them all?"
> `[[0] * n] * n` repeats a reference to one list, so all the rows are the same list. Build each row separately, in a loop or a comprehension. The same applies to a list as a default argument and to a list recorded in a recursion without a copy.

> [!interview] "What is `0.1 + 0.2 == 0.3`, and how should floats be compared?"
> False: 0.1 and 0.2 cannot be stored exactly in binary, and their sum is 0.30000000000000004. Compare the difference with a small tolerance (`abs(a - b) < 1e-9`, or `math.isclose`), and for money use whole cents or a decimal type.

> [!interview] "How do you know a fix is right and has not broken something else?"
> Run all the tests, not just the one that failed, and then compare against the slow version on many small inputs. Add the failing input as a new test so that the bug cannot return unnoticed.

## Quiz

1. `rows = [[0] * 3] * 3` and then `rows[0][0] = 1`. How many rows now start with a 1?
   - A) 1
   - B) 2
   - C) 3
   - D) none
2. A text has 8 letters. How many windows of 3 letters does it have?
   - A) 5
   - B) 6
   - C) 7
   - D) 8
3. A function is right for the inputs 1, 2, 4 and 8 and wrong for 3, 5, 6 and 7. Which kind of bug is most likely?
   - A) text compared as numbers
   - B) a case that was forgotten, such as the odd one
   - C) floating point
   - D) a shared list
4. In Python, what does `a[-1]` do when `a` is the list `[4, 5, 6]`?
   - A) raises an error
   - B) returns 4
   - C) returns 6
   - D) returns 5
5. What does `sorted(["9", "10", "8"])` return in Python?
   - A) ['8', '9', '10']
   - B) ['10', '8', '9']
   - C) ['10', '9', '8']
   - D) ['9', '10', '8']
6. A failing input has 5,000 numbers. What should you do first?
   - A) read the whole code again
   - B) make the input smaller while it still fails
   - C) add print statements everywhere
   - D) rewrite the function

<details>
<summary>Show Answer Key</summary>

1. **C**: the three rows are one list, so a change through one shows in all three.
2. **B**: 8 − 3 + 1 = 6. The windows start at 0 to 5.
3. **B**: it works for the powers of two and fails for the others, which points at a case, here the odd exponent, that is not handled.
4. **C**: a negative index counts from the end, so `a[-1]` is the last item, 6.
5. **B**: the strings are compared as text: `"10"` before `"8"` before `"9"`.
6. **B**: a small failing input can be worked out by hand and a big one cannot.

</details>

For more practice, take the full quiz set [Finding and fixing bugs](/practice/quiz/finding-and-fixing-bugs/) (16 questions).

## Glossary

- **Bug:** a difference between what the code does and what was meant.
- **Failing test:** an input for which the code gives an answer other than the expected one; it has an input, an expected value and a got value.
- **Shrinking:** making a failing input smaller while it still fails, to find the smallest case that shows the bug.
- **Alias:** two names for one list or object, so that a change through one is seen through the other.
- **Off by one:** a count, an index or a bound that is wrong by exactly one.
- **Edge case:** an input at the edge of what is allowed: empty, one item, first, last, bigger than everything.
- **Stable sort:** a sort that keeps items with equal keys in their original order.
- **Floating point:** the number format of most programs; many decimal fractions are only approximated in it.
- **Regression test:** a test kept to make sure that a fixed bug does not come back.
- **Mutation:** a small deliberate change to correct code, used to check that the tests notice it.

## Practice problems for this lecture

The problem map sets no coding problem for this lecture's day, so the five are our own, and each is a **fix the bug** problem: the editor holds code that looks right and fails some of its tests.

| Problem | Level | |
|---|---|---|
| Fix the Top Words: the most frequent words, wrong when two counts are equal | Beginner | [Solve it now](/practice/code/fix-top-words/) |
| Fix the Insert Position: a binary search with two off-by-one slips | Intermediate | [Solve it now](/practice/code/fix-insert-position/) |
| Fix the Range Sum: running totals that fail for ranges starting at the first number | Beginner | [Solve it now](/practice/code/fix-range-sum/) |
| Fix the Combinations: a recursion that does not undo and does not copy | Intermediate | [Solve it now](/practice/code/fix-combinations/) |
| Fix the Longest Run: the longest run of equal neighbours, wrong when it is the last | Beginner | [Solve it now](/practice/code/fix-longest-run/) |

Use the seven steps: read the failing test, make the input small, work it out by hand, name the kind of bug, fix one thing, run all the tests. For a practice quiz, take [Finding and fixing bugs](/practice/quiz/finding-and-fixing-bugs/) (16 questions). The earlier problems with the topic "debugging" in the Practice Center are bigger bugs of the same families.

## Go deeper on the site

- [Problem Solving 1](../11-problem-solving-1/README.md): the slow version and the test against it
- [Problem Solving 2](../12-problem-solving-2/README.md): choose, explore, undo, and recording a copy
- [Subsets](../09-subsets/README.md): the copy trap, first met
- [Introduction to Sorting](../01-introduction-to-sorting/README.md): sorting, stability and order
- [Linked List Basics](../14-linked-list-basics/README.md): the next lecture
- The [problem map](/practice/problem-map/#lecture-29): this lecture's place in the program

## Further reading & sources

- [Floating-point arithmetic: issues and limitations](https://docs.python.org/3/tutorial/floatingpoint.html) (Python tutorial) - why most decimal fractions are only approximated by binary floating-point numbers, why 0.1 + 0.1 + 0.1 is not equal to 0.3, comparing with `math.isclose`, and the `decimal` module for exact decimal arithmetic.
- [Array.prototype.sort()](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/sort) (MDN) - the default sort converts the items to strings and compares them in UTF-16 order, so numbers sort wrongly without a compare function, and sorting has been stable since ECMAScript 2019.
- [Sorting techniques](https://docs.python.org/3/howto/sorting.html) (Python HOWTO) - sorts are stable, the `reverse` parameter keeps equal keys in their original order, and a tuple as a key sorts by several things in turn.

## Next
