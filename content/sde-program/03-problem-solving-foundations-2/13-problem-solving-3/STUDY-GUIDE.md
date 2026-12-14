# Problem Solving 3
*reading code that fails: shrink the input, name the bug, fix one thing, and keep the case*

> [!oneline] To debug, read the failure, make the failing input as small as you can, work it out by hand, name the kind of bug, fix one thing and run all the tests, and then test the fix against a slow version and keep the small input as a new test. The bugs repeat: a list shared by two names, a count one short at an end, a case that was forgotten (the odd number, the empty list, the last group), an index that wraps, text compared as numbers, and floating point that is not exact.

## What a bug is, and the two halves of finding it

A **bug** is a difference between what the code does and what you meant. A test shows it only if the test uses an input on which the difference appears. So finding a bug has two halves, and it helps to keep them apart.

- **Find the input.** A case on which the code gives the wrong answer. Sometimes a test tells you (it failed); sometimes you have to look for it (the code passes everything you have, and a user reports a wrong answer).
- **Find the line.** The place in the code that does the wrong thing on that input.

The second half is much easier when the input from the first half is **small**. A failure on 100,000 numbers cannot be followed by a person, and the same bug on two numbers can. That is the main idea of this guide, and the seven steps below are built around it.

> [!worked] The function that worked on every test
> A function raises a number to a power by halving the exponent, and its author tests it with the exponents 2, 4 and 8. All pass. The first user who asks for the third power gets the wrong answer. The function was missing the extra factor for an odd exponent, and every exponent the author chose was a power of two, which never needs it. The tests did not fail because they could not: they were all from a family on which the bug does not show.

## Seven steps for a failing test

1. **Read the failure.** What was the input, what was expected, what was got? Say it in a sentence: "for the list 5, 3 the function returned 5 and the answer is 3".
2. **Run just that case.** One call, alone, where you can print what is inside it.
3. **Make it small.** Remove items from the input one at a time, and keep the smaller input only if it **still fails**. Stop when nothing more can be removed.
4. **Work it out by hand.** Write down the variables after every line of the code, for the small input. The line after which a number stops being what you intended is the bug, or is next to it.
5. **Name the kind of bug.** The kinds are in the next sections. The name tells you where else to look.
6. **Fix one thing, then run all the tests,** not only the one that failed.
7. **Test the fix, and keep the case.** Compare against the slow version on many small inputs, and add the small failing input to the tests, so that the bug cannot come back without being noticed.

```mermaid
flowchart TD
  F["A test fails"]:::pink --> R["1 Read it:|input, expected, got"]:::blue
  R --> S["3 Make the input|smaller while it still fails"]:::orange
  S --> H["4 Work the small case|out by hand"]:::orange
  H --> K["5 Name the|kind of bug"]:::purple
  K --> X["6 Fix one thing,|run all the tests"]:::green
  X -->|"still failing"| R
  X -->|"all pass"| G["7 Stress test,|keep the small case"]:::green
```
Figure: The loop. A fix that leaves some tests failing sends you round again, and that is normal.

> [!worked] A session: the second largest
> A function should return the second largest number of a list (two equal numbers count as two). It keeps `largest` and `second`, both starting as the first number, and for each of the **other** numbers `x` does this: if `x` is bigger than `largest`, then `second` becomes `largest` and `largest` becomes `x`; otherwise if `x` is bigger than `second`, `second` becomes `x`. **Read:** for `[5, 3, 4]` it returns 5 and the answer is 4. **Small:** try `[5, 3]`: it returns 5 and the answer is 3; one item has no second, so this is the smallest. And `[3, 5]` is right. **By hand** for `[5, 3]`: `largest = 5`, `second = 5`. The 3 is not bigger than `largest`, and not bigger than `second`, which is already 5. It returns 5. **Name it:** the code starts `second` as the first number, which is the largest when the largest comes first. **A tempting fix:** start `second` at 0, "something small". Run all the tests: `[5, 3, 4]` now gives 4 and `[5, 3]` gives 3, but `[-1, -3]` gives 0, a number that is not in the list. **Name it:** a start value that is not small enough for negative numbers. **The fix:** start with no value (nothing yet), and let the first numbers fill `largest` and `second`. Now `[5, 3, 4]` gives 4, `[-1, -3]` gives -3, `[3, 5]` gives 3 and `[7, 7, 2]` gives 7.

> [!mistakes]
> - Reading the whole code again and guessing, before the failing case has been made small.
> - Running all the tests at once, so that the output is too long to read.
> - Fixing three things in one go: when the tests change, you do not know which change did it.
> - Not keeping the small failing input as a test.

## A list that several names share

`[[0] * 3] * 3` looks like a 3 by 3 grid of zeros. It is one row of three zeros, written down three times: the three entries are **the same list**. After `grid[0][0] = 1` all three rows start with 1.

The same happens whenever two names, or two places in a list, hold one list: `new Array(3).fill([])` in JavaScript, a list used as the default value of a parameter that is shared by every call, and a list recorded in a recursion without a copy (the bug of the last lecture). The mark of the bug is **a change that appears in a place you did not touch**.

```pseudo
function make_grid_wrong(rows, cols)
    row = a list of cols zeros
    return a list of rows copies of the same reference to row   // one list, many places

function make_grid(rows, cols)
    grid = an empty list
    repeat rows times
        add a new list of cols zeros to grid                    // a list for each row
    return grid
```

> [!worked] Two grids
> The wrong grid after changing the top left cell to 1 reads 100, 100, 100 (each row printed as its digits), and the rows are one list. The right one reads 100, 000, 000. The test that tells them apart is to change one cell and look at the others.

> [!mistakes]
> - Using `*` to repeat a list that contains a list.
> - Using a list as a default argument.
> - Recording a list that is still being changed instead of a copy of it.

## A count that is one short at an end

How many windows of k letters does a text of n letters have? The first window starts at position 0 and the last at n − k, so there are **n − k + 1**. The formula people write first is n − k, which is one short. The same slip hides in:

- a binary search whose answer can be "after the last item", which is one place more than there are items;
- a loop `for i in range(n - 1)` that was meant to visit every pair of neighbours, which is n − 1 pairs and so needs `range(1, n)` over the later one;
- the length of the range from `l` to `r` inclusive, which is r − l + 1.

**The cure is the smallest case.** A text exactly as long as the window has one window, and n − k says 0. A list of one item has no neighbours, so the loop for neighbours must not run, and a list of two has one. Check those, and you will see an off-by-one at an end.

> [!worked] A loop over neighbours
> A function counts the **rises** in a list: positions where the item is bigger than the one before. It loops `i` from 0 to the length minus 1 and compares `a[i]` with `a[i - 1]`. For `[1, 5]` it says 1, which is right. For `[5, 1]` it says 1, and the answer is 0. **Small:** `[5, 1]` is two items. **By hand:** at `i = 0` it compares `a[0] = 5` with `a[-1] = 1`, the last item, because in Python a negative index counts from the end, and 5 is bigger than 1, so it counts a rise that is not there. **Name it:** an index that wraps. The loop should start at 1, where a previous item exists: after the fix `[5, 1]` gives 0, `[1, 2, 3]` gives 2, and `[4]` and the empty list give 0.

## A case that was forgotten

Code that handles the general case and misses a special one. The usual special cases:

- **The odd case**, as in the power by halving, where the exponent is odd and one more factor is needed.
- **The empty input**, where a function that reads the first item fails, or divides by the length.
- **One item**, where a loop over neighbours does not run.
- **The last group**, where a function that acts when something ends never sees the end of the last thing.
- **All items equal**, **all different**, **negative numbers**, **zero**, **a value bigger than everything**.

A good set of tests has one of each kind. A suite that tries only the cases the author thought of first is exactly the suite that cannot find the cases the author did not think of.

```pseudo
function power_wrong(x, n)
    if n is 0 then return 1
    if n is 1 then return x
    half = power_wrong(x, n divided by 2, rounded down)
    return half times half                // forgets the extra x when n is odd

function power(x, n)
    if n is 0 then return 1
    half = power(x, n divided by 2, rounded down)
    if n is odd then return half times half times x
    return half times half
```

> [!worked] Where the wrong power goes wrong
> With x = 2 the wrong version gives 1, 2, 4, 4, 16, 16, 16, 16, 256 for the exponents 0 to 8, and the right values are 1, 2, 4, 8, 16, 32, 64, 128, 256. It is right exactly when the exponent is a power of two (0, 1, 2, 4, 8, ...), because those never meet an odd exponent on the way down except 1, which has its own line. Suppose a test suite tried only 0, 1, 2, 4 and 8. It would pass. The smallest set of exponents that catches the bug is any one exponent that is not a power of two, such as 3: a single test.

## An index that wraps

In Python and some other languages a negative index counts from the end: `a[-1]` is the last item and `a[-2]` the one before it. The slice `a[-k:]` is the last k items, and a k that is too big gives the whole list. No error is raised, so a mistake that makes an index go below zero **gives a wrong answer and no warning**. The rises example above is one. Another is a sum of a range that subtracts `prefix[l - 1]` and is wrong at `l = 0`, where it reads the last total.

If a bug shows only for the **first** item, look for a `- 1` in an index. There are two good cures. One is a **sentinel**: put an extra value at the front (a 0 before a list of running totals), so that the index never goes below zero and the first item is not a special case. The other is to handle the first item explicitly, and to test it.

> [!mistakes]
> - Trusting `a[i - 1]` at `i = 0`.
> - A slice with a negative start and a k bigger than the list.
> - Testing only the ranges in the middle of the list.

## Text compared as numbers

Text is compared a character at a time, so `"10"` comes before `"9"`, because `"1"` comes before `"9"`. Input from a file, a form or a command line arrives as text, and sorting it, comparing it or adding it without converting gives answers that are right for one digit and wrong beyond.

JavaScript's default `sort` converts the items to text before comparing, whatever they are (MDN says so, and its example sorts `[1, 30, 4, 21, 100000]` into `[1, 100000, 21, 30, 4]`). To sort numbers, give `sort` a function that compares them. In Python `sorted` compares numbers as numbers and strings as strings, so the mistake there is to leave the values as strings.

Keys have the same trouble: in a dict or a map, `"10"` and `10` are different keys, so counting values that are sometimes text and sometimes numbers splits the count between two entries.

```pseudo
function sort_wrong(values)             // values are texts of whole numbers
    return values sorted by their characters

function sort(values)
    return values sorted by the number that each text stands for
```

> [!worked] Five values
> The texts 10, 9, 1, 100, 25 sorted as text come out 1, 10, 100, 25, 9. Sorted as numbers they are 1, 9, 10, 25, 100. The value of the first order is that it is stable and cheap; its fault is that it is not the order you wanted.

## Floating point

A computer stores most decimal fractions as an approximation, because it keeps them in binary and most decimal fractions have no exact binary form. Python's tutorial puts it this way: 1/10 is not exactly representable as a binary fraction, and the numbers you type are only approximated by what is stored. One consequence is that 0.1 + 0.1 + 0.1 is not equal to 0.3. Numbers print as the shortest text that reads back as the same number, so something that prints as 19.99 is a little more or a little less than 19.99.

Three rules follow.

- **Do not compare floats with `==`.** Compare the difference with a small number, or use a function made for it (`math.isclose` in Python).
- **Do not cut off a fraction that may be a hair short.** 19.99 × 100 is 1998.9999999999998, and cutting off the fraction gives 1998, a cent short. Round, then convert.
- **Keep money in whole cents,** or use a decimal type that stores decimal fractions exactly, so the sums are exact.

> [!worked] A price in cents
> The price 19.99 times 100 is 1998.9999999999998. Cut off, that is 1998; rounded, 1999. And 0.29 times 100 is 28.999999999999996, which cut off is 28, and rounded 29. The test that finds this bug is any price whose cents are not exactly representable: 19.99, 0.29, 4.35. A test that uses only 5.00 and 12.50, which are exact in binary, passes.

## Ties and order

A sort that is asked to order by one thing, and says nothing about items that are equal in it, keeps them in the order they were in. Python's sorting guide says that sorts are **stable** (items with equal keys keep their original order) and that this holds with the `reverse` option too. JavaScript's `sort` has been stable since ECMAScript 2019. So a "top k by count" that sorts by the count alone gives ties in the order the items first appeared. It passes every test in which the counts are all different, and fails as soon as two are equal.

The cure is to sort by **two** things: the main key and then the tie-break. A tuple does it: Python compares tuples one item at a time, so the key `(minus the count, the word)` means "biggest count first, and among equal counts the smallest word". The minus sign is what puts the biggest first without `reverse`, which would also reverse the second item.

> [!mistakes]
> - Sorting by the count alone when the problem says what to do with ties.
> - Using `reverse=True` with a tuple key and getting the second item in reverse.
> - Testing only inputs whose counts are all different.

## Shrinking, by hand and by program

By hand, shrinking is removing items and running again, keeping the smaller input if it still fails. With a program the same idea works in two ways.

**A stress test that puts the smallest first.** Try every small input in order of size, and stop at the first one on which the fast version and the slow version disagree.

```pseudo
function first_failure(fast, slow, inputs)           // inputs listed smallest first
    for each input in inputs
        if fast(input) differs from slow(input) then
            return the input, fast(input) and slow(input)
    return nothing
```

**A shrinker.** Given a failing input that is big, remove one item at a time, keeping the smaller input whenever it still fails, until no single removal keeps the failure.

```pseudo
function shrink(input, fails)
    changed = yes
    while changed
        changed = no
        for each position i of input
            smaller = input without the item at position i
            if fails(smaller) then
                input = smaller
                changed = yes
                stop looking at positions, and start again from the first
    return input
```

> [!worked] A rotation that wraps
> The slow rotation moves the last item to the front, k times. A fast version `a[-k:] + a[:-k]` is tried on every list of up to 3 numbers from 1 to 3 and every k from 0 to 4, smallest lists first. Of 195 inputs, 30 fail. The first, in this order, is the list 1, 2 with k = 3: the fast version returns 1, 2 and the slow one 2, 1. By hand: `a[-3:]` of a list of two is the whole list and `a[:-3]` is empty, so it returns the list unchanged whenever k is bigger than the list. The case that was forgotten is a k that wraps round. A shrinker applied to a failing list of 1,000 numbers with k = 1,001 would end with two numbers, because a single number cannot show the bug (one item rotated by any k is itself).

The generator has to be **small**, so that the first failure is something you can work through, and it has to **include the edges**: the empty list, one item, a k bigger than the list, repeats and negative numbers.

## Two bugs at once

Some bugs hide behind others, and they show up one at a time. The second-largest session above is an example: the first bug (a start value that is the first number) was fixed with a start value of 0, and that fix was **wrong for negative numbers**, which only a test with negatives could show. A fix is a change like any other, and it can bring a bug of its own. Sometimes the second bug was there all along and nothing pointed at it while the first was in the way: a function that was wrong on every list whose answer is at the end can also be wrong on the empty list, which used to give the right answer by accident and gives a wrong one as soon as the first bug is fixed.

> [!worked] An average, two bugs side by side
> A function returns `sum(a) // len(a)`. **Read:** for `[1, 2]` it returns 1 and the answer is 1.5. **Small:** two numbers already. **By hand:** the sum is 3, the length is 2, and the double slash divides and rounds down: 1. **Name it:** integer division where an ordinary division was meant. **Fix:** use `/`. Run all the tests: `[1, 2]` gives 1.5 and `[4, 5, 6]` gives 5.0, and the test for the empty list still fails, with a `ZeroDivisionError`: it was failing all along, but the wrong answer on `[1, 2]` was the one you were reading. **Name it:** a forgotten empty input. **Fix:** decide what the average of nothing is (zero, or an error the caller must handle) and say so.

The rule: **fix one thing, and run all the tests again.** If some tests that failed now pass and others still fail, you made progress and what still fails is the next bug. If a test that used to pass now fails, your fix broke something.

## Tests that cannot fail

A test that every wrong version passes tells you nothing. Three ways to write a suite that can fail:

- **Choose inputs that differ in kind:** odd and even, none, one and many, first and last, positive and negative, zero, bigger than the list, repeats and ties.
- **Compare with a slow version** on many small inputs, so that cases you did not think of are tried by the generator.
- **Break the code on purpose.** Change a `<` to `<=`, remove an undo, start a count at 0 and not 1, drop the last item of a loop, and check that **at least one test fails** each time. A change that no test notices is a rule that no test guards. This is called mutation testing; the problems on this site were checked this way before they were published, and every change that was made to their solutions has to fail a test.

> [!worked] A suite that cannot fail
> The suite for the wrong power has the tests 0, 1, 2, 4 and 8. Mutate the correct code by removing the line for the odd exponent. Every test still passes, so the suite does not guard that line. Add the test 3 and the mutant fails: the suite now has one test that can fail for that reason.

## Reading an error

When the program raises an error and not a wrong answer, the last line of the message names the kind of error, and the kind usually tells you what to look for.

| The error | It usually means | Look for |
|---|---|---|
| `IndexError` | an index past either end, or an empty list | an off-by-one; the empty input |
| `KeyError` | a key that is not in the dict | a typo; a count never started; text against a number |
| `TypeError` | the wrong kind of value | text where a number is wanted, or `None` |
| `ValueError` | the right kind of value that is not allowed | a conversion of something that is not a number |
| `RecursionError` | a recursion that does not stop | a missing or unreachable base case |
| `ZeroDivisionError` | a division by zero | an empty list or a count that is zero |

The traceback also names the line where the error was raised and the lines that called it. The line that raised it is where the program noticed; the line that caused it is often one of the callers.

## A recipe

1. Read the failure and say it in one sentence.
2. Run only that case, and make the input small.
3. Work the small case out by hand, with the variables written down.
4. Name the kind of bug, and look for its relatives.
5. Fix one thing; run all the tests.
6. Compare against the slow version on many small inputs.
7. Keep the small input as a test.

> [!model] A detective narrowing down suspects. A crime that could have been done by 100,000 people is hopeless, but a witness who says it was one of two is easy. Shrinking the input is cutting the list of suspects, and working the small case by hand is questioning the two who are left. The kind of bug is the method: knowing how these crimes are usually done tells you which door to try first.

> [!say] "I'd read the failing test first and say what was expected and what was got, and then I'd make the input as small as I can while it still fails, because a small case I can work through by hand. Then I'd name the kind of bug: an index at an edge, a forgotten case, a shared list, text against numbers, floating point. I'd change one thing and run all the tests, and when it passes I'd compare it against a slow version on small random inputs and keep the small input as a regression test."

## Key terms

- **Bug:** a difference between what the code does and what was meant.
- **Failing test:** an input for which the code gives an answer other than the expected one.
- **Shrinking:** making a failing input smaller while it still fails.
- **Alias:** two names for one list or object, so that a change through one is seen through the other.
- **Off by one:** a count, an index or a bound that is wrong by exactly one.
- **Sentinel:** an extra value put at an end of a list, such as a 0 in front of running totals, so that no case needs special treatment.
- **Edge case:** an input at the edge of what is allowed: empty, one item, first, last, bigger than everything.
- **Stable sort:** a sort that keeps items with equal keys in their original order.
- **Floating point:** the number format of most programs, in which many decimal fractions are only approximated.
- **Regression test:** a test kept so that a fixed bug does not come back unnoticed.
- **Mutation:** a small deliberate change to correct code, to check that some test notices it.

## Interview questions

### Your solution passes the examples but fails a hidden test. What do you do? {scenario}

Think about the kinds of input the examples do not cover: the empty input, one item, all items equal, the largest values, negatives, repeats, the odd case. Write a slow version that is obviously right and compare the two on many small random inputs, with a generator that includes those edges. When they differ, shrink the failing input, work it out by hand, find the line, and fix that one thing. Then run everything again.

### Find the bug in this binary search. {tricky}

Check the three places where binary searches go wrong. First, the starting bounds: can the answer be one past the end? Second, the comparison: `<` or `<=`, and which half is kept, which decides whether equal items are found at the first or the last. Third, whether the range always shrinks: `mid + 1` and not `mid`, or the loop never ends. Then try the smallest inputs: an empty list, one item, a target below everything and above everything, and repeats.

### Why does changing one row of my grid change all of them? {basic}

`[[0] * n] * n` repeats a reference to one list, so all the rows are the same list. Build each row separately, in a loop or a comprehension. The same applies to a list used as a default argument, and to a list recorded in a recursion without a copy.

### What is `0.1 + 0.2 == 0.3`, and how should floats be compared? {basic}

False: 0.1 and 0.2 cannot be stored exactly in binary and the sum is 0.30000000000000004. Compare the difference with a small tolerance, or use `math.isclose`. For money use whole cents or a decimal type, and round before converting, since cutting off 1998.9999999999998 gives 1998.

### How do you know that a fix is right and has not broken something else? {tricky}

Run all the tests, not only the one that failed. Then compare against the slow version on many small inputs, and add the failing input as a new test. A test suite is partly a record of the bugs that have been found.

### A function sorts the top words by count and gets ties in the wrong order. Why? {tricky}

A sort by the count alone says nothing about equal counts, and a stable sort keeps them in the order they came in, which is the order the words were first seen. Sort by a tuple: the count with its sign changed so that the biggest is first, then the word.

> [!cheat]
> - Seven steps: read, run the one case, make it small, work it out by hand, name the kind, fix one thing and run all, test against the slow version and keep the case.
> - Kinds: shared list; off by one at an end (n − k + 1); a forgotten case (odd, empty, one, last group); an index that wraps (`a[-1]`); text as numbers; floats (round, never `==`); ties (tuple key).
> - A bug that shows only for the first item: look for `- 1` in an index; a sentinel removes the case.
> - A bug that shows only when two things are equal: a tie-break is missing.
> - Fix one thing at a time; a second bug may appear once the first is fixed.
> - A suite must be able to fail: inputs of different kinds, a slow version, and mutations.
> - Errors: IndexError (edges), KeyError (missing key), TypeError (text or None), RecursionError (base case), ZeroDivisionError (empty).

**Further reading:** Python tutorial, "Floating-point arithmetic: issues and limitations" · MDN, "Array.prototype.sort()" · Python HOWTO, "Sorting techniques"
