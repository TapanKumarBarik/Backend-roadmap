# Module 04: Decisions and Loops

<!-- hero: program -->
**Python Refresher · Lecture 5 of 9 · 30 minutes** · Prerequisites: [Module 03](../03-dictionaries/README.md), because most loops walk through a list or a dictionary.

> [!sixty]
> 1. **`if` chooses, `for` repeats once per item, `while` repeats until a condition fails.** The **indentation is the structure**: the lines pushed in under a colon belong to it.
> 2. **`if`/`elif`/`else` runs the first branch whose condition is true and skips the rest.** So the order of the tests matters: FizzBuzz must test "multiple of 15" before "multiple of 3".
> 3. **False values are `0`, `0.0`, `""`, `[]`, `()`, `{}`, `set()` and `None`; everything else is true.** Write `if items:` for "not empty", and `is None` when `None` must be told apart from `0` or `[]`.
> 4. **`range(n)` is `0 .. n-1`: the stop is not included.** Prefer `for x in items` and `enumerate(items, start=1)` and `zip(a, b)` to `range(len(items))`.
> 5. **Most loops are one of three shapes:** accumulate (total, biggest, a list of matches), search with `break` (and a `for ... else` for "not found"), or `while` with something inside that moves the condition towards false. Never add to or remove from a list you are looping over.

## Roadmap

Control flow is where a program stops being a list of lines and starts to *decide* and *repeat*. This lesson is the part of Python that interviewers test with small "what does this print?" snippets and short algorithms. As before, each topic goes **by hand** first, then the slow or wrong way (with what it costs), then **one change at a time**. Every example runs on the page.

After this lesson you will be able to:

- write `if`, `elif` and `else` and predict which branch runs
- say which values Python treats as false, and use them in a condition
- loop over lists, strings, dictionaries and ranges, with positions when you need them
- use `break`, `continue` and `while`, and say when `while` is the right loop
- spot the two classic loop bugs: off by one, and changing a list while looping over it

> [!key] `if` chooses whether to run some code. `for` runs it once for each item in a collection. `while` runs it again and again until a condition stops being true. In Python the **indentation** is the structure: the lines pushed in under a colon are the lines that belong to it.

## A puzzle: the loop that skips

A colleague wants to remove the even numbers from a list, and writes this:

```python
numbers = [2, 4, 6, 1]
for n in numbers:
    if n % 2 == 0:
        numbers.remove(n)
print(numbers)
```

What does it print? Make your guess before you open the answer.

<details>
<summary>Answer</summary>

```text
[4, 1]
```

**`[4, 1]`, not `[1]`.** The loop walks the list by **position**. When the 2 at position 0 is removed, the 4 slides into position 0, and the loop moves on to position 1, which now holds the 6. The 4 was never looked at. Every removal makes the next item slide into the gap and get skipped. By the end of this lesson you will see the safe way, and the other loop traps.

</details>

## Making decisions

### By hand

With `temperature = 31`, which word is printed by an `if` that tests `> 35`, then `> 25`, then `> 15`, with an `else`?

<details>
<summary>Answer</summary>

`Warm`. The first test (`31 > 35`) is false. The second (`31 > 25`) is true, so that branch runs and the rest are **skipped**, even though `31 > 15` is also true.

</details>

### Step 1: one test

```python
temperature = 31

if temperature > 25:
    print("Warm")
print("done")
```

```text
Warm
done
```

The line under the colon is indented four spaces, so it belongs to the `if`. `print("done")` is not indented, so it always runs.

### Step 2: two ways with else

```python
temperature = 20

if temperature > 25:
    print("Warm")
else:
    print("Not warm")
```

```text
Not warm
```

### Step 3: many branches with elif

```python
temperature = 31

if temperature > 35:
    print("Too hot")
elif temperature > 25:
    print("Warm")
elif temperature > 15:
    print("Pleasant")
else:
    print("Cold")
```

```text
Warm
```

Python checks the conditions from the top and runs the **first** branch whose condition is true, then skips the rest. `else` is the "nothing above matched" branch. Notice the colons at the end of each condition and the four spaces of indentation under each one: both are required.

```mermaid
flowchart TD
    Start["temperature = 31"] --> C1{"temp > 35?"}
    C1 -- "yes" --> B1["Too hot"]
    C1 -- "no" --> C2{"temp > 25?"}
    C2 -- "yes" --> B2["Warm, then skip the rest"]
    C2 -- "no" --> C3{"temp > 15?"}
    C3 -- "yes" --> B3["Pleasant"]
    C3 -- "no" --> B4["Cold"]
```

### Conditions you can write

Conditions come from the comparison and logic operators of Module 00, plus `in` from Modules 01 to 03:

```python
age = 30
country = "IN"

print(18 <= age < 65)
print(age > 40 or country == "IN")
print(country in ["IN", "US", "UK"])
print(not (age < 18))
```

```text
True
True
True
True
```

`18 <= age < 65` is Python's way of writing "between", and it reads just as you would say it.

### What counts as true

An `if` does not need a `True` or `False`. Any value can be tested, and these are all treated as **false**: `0`, `0.0`, `""` (empty text), `[]`, `()`, `{}`, `set()` and `None`. Everything else is true.

```python
for value in [0, 1, "", "hi", [], [0], None]:
    print(repr(value), "->", bool(value))
```

```text
0 -> False
1 -> True
'' -> False
'hi' -> True
[] -> False
[0] -> True
None -> False
```

That is why this is the normal way to test for emptiness:

```python
items = []

if items:
    print("there is something to do")
else:
    print("nothing to do")
```

```text
nothing to do
```

Write `if items:` rather than `if len(items) > 0:` and `if not items:` rather than `if items == []:`. (And never `if flag == True:`; just write `if flag:`.)

### A one-line choice

When you only need to choose between two **values**, a conditional expression is shorter than a full `if`:

```python
age = 17
label = "adult" if age >= 18 else "minor"
print(label)
```

```text
minor
```

## Repeating with for

A `for` loop takes each item of a collection in turn and runs its block once per item.

### By hand

How many lines does `for fruit in ["apple", "banana", "cherry"]: print("I like", fruit)` print, and what is `fruit` on the last one?

<details>
<summary>Answer</summary>

Three lines, one per item. On the last one `fruit` is `"cherry"`. The name `fruit` is just "the current item"; you choose it.

</details>

### Step 1: one item at a time

```python
for fruit in ["apple", "banana", "cherry"]:
    print("I like", fruit)
```

```text
I like apple
I like banana
I like cherry
```

Anything you can index in a sequence you can also loop over: lists, strings, tuples, the keys of a dictionary, and the lines of a file.

```python
for letter in "cab":
    print(letter)

prices = {"tea": 2.5, "coffee": 3.75}
for name, price in prices.items():
    print(name, price)
```

```text
c
a
b
tea 2.5
coffee 3.75
```

### Step 2: counting with range

`range(n)` produces the numbers 0 up to, but **not including**, `n`. With two numbers it is `range(start, stop)`, and a third is the step:

```python
print(list(range(5)))
print(list(range(2, 6)))
print(list(range(0, 10, 3)))
print(list(range(5, 0, -1)))
```

```text
[0, 1, 2, 3, 4]
[2, 3, 4, 5]
[0, 3, 6, 9]
[5, 4, 3, 2, 1]
```

Use it when you need to do something a certain number of times:

```python
for i in range(3):
    print("Attempt", i + 1)
```

```text
Attempt 1
Attempt 2
Attempt 3
```

### Step 3: positions with enumerate

Sometimes you want each item *and* its position. Do not count by hand; use `enumerate`:

```python
tasks = ["write", "test", "deploy"]
for position, task in enumerate(tasks, start=1):
    print(f"{position}. {task}")
```

```text
1. write
2. test
3. deploy
```

### Step 4: two lists together with zip

```python
names = ["Asha", "Ravi", "Meena"]
scores = [72, 85, 90]
for name, score in zip(names, scores):
    print(name, score)
```

```text
Asha 72
Ravi 85
Meena 90
```

`zip` pairs the first with the first, the second with the second, and stops at the shorter list.

### The accumulator pattern

Most loops build up an answer: start with a value before the loop, update it inside, use it after.

```python
numbers = [4, 9, 2, 7]

total = 0
for n in numbers:
    total = total + n
print(total)

biggest = numbers[0]
for n in numbers:
    if n > biggest:
        biggest = n
print(biggest)

evens = []
for n in numbers:
    if n % 2 == 0:
        evens.append(n)
print(evens)
```

```text
22
9
[4, 2]
```

You will write this shape hundreds of times: set up, loop, update, use. The built-ins `sum(numbers)` and `max(numbers)` do the first two for you, and a comprehension does the third in one line: `[n for n in numbers if n % 2 == 0]`.

## Repeating with while

A `while` loop keeps going as long as its condition is true. Use it when you do **not** know in advance how many times, only when to stop.

### By hand

A balance of 100 grows by 7% a year. Without running it: will it have doubled after 5 years? After 10? After 11?

<details>
<summary>Answer</summary>

```python
balance = 100
for year in range(1, 12):
    balance = balance * 1.07
    if year in (5, 10, 11):
        print(year, round(balance, 2))
```

```text
5 140.26
10 196.72
11 210.49
```

After 5 years it is 140.26 and after 10 years 196.72, which is still short of 200. After 11 years it is 210.49. You cannot know the answer in advance, which is exactly when to use `while`.

</details>

### Step 1: the while loop

```python
balance = 100
years = 0
while balance < 200:
    balance = balance * 1.07
    years = years + 1
print(years, round(balance, 2))
```

```text
11 210.49
```

Whatever the condition tests **must change inside the loop**, or the loop never ends.

### Step 2: break and continue

`break` leaves the loop at once. `continue` skips the rest of this round and moves to the next item.

```python
for n in [3, 8, 5, 12, 7]:
    if n % 2 == 1:
        continue
    print("first even number:", n)
    break
```

```text
first even number: 8
```

Odd numbers are skipped with `continue`, and the first even one is printed and ends the loop with `break`.

### Step 3: a loop that stops from inside

A common shape is a loop that is allowed to run forever and stops from inside:

```python
attempts = 0
while True:
    attempts = attempts + 1
    if attempts * attempts > 50:
        break
print(attempts)
```

```text
8
```

## Loops inside loops

A loop body can hold another loop. The inner one runs completely for every step of the outer one:

```python
for row in range(1, 4):
    line = ""
    for col in range(1, 4):
        line = line + f"{row * col:>3}"
    print(line)
```

```text
  1  2  3
  2  4  6
  3  6  9
```

## Comprehensions, any and all

You met the list comprehension in Module 02. Its general shape is `[what for item in collection if condition]`, and it is the same loop written as one expression:

```python
numbers = [4, 9, 2, 7]
print([n * 2 for n in numbers])
print([n for n in numbers if n > 3])
print(sum(n for n in numbers if n % 2 == 0))
print(len([w for w in "banana split".split() if "a" in w]))
```

```text
[8, 18, 4, 14]
[4, 9, 7]
6
1
```

Two built-ins answer "is any of them?" and "are all of them?" without a hand-written loop:

```python
scores = [72, 85, 90, 66]
print(any(s >= 90 for s in scores))
print(all(s >= 50 for s in scores))
print(all(s >= 70 for s in scores))
```

```text
True
True
False
```

Reach for a comprehension when you are building a list from a list. Use a plain loop when the body does several things, because three lines of loop are easier to read than one overstuffed expression.

## Which tool?

| You want to... | Use | Why |
|----------------|-----|-----|
| run code only sometimes | `if` / `elif` / `else` | the first true branch wins |
| choose between two values | `a if cond else b` | one line, no statement |
| do something for every item | `for item in items` | no counting by hand |
| do it n times | `for _ in range(n)` | `_` says the value is not used |
| have the position too | `for i, x in enumerate(xs, start=1)` | clearer than `range(len(xs))` |
| walk two lists together | `for a, b in zip(xs, ys)` | stops at the shorter |
| repeat until something happens | `while cond:` | when you cannot count the rounds |
| stop early | `break` (and `for ... else` for "not found") | leaves the loop |
| build a list from a list | `[f(x) for x in xs if cond]` | the same loop, one expression |
| ask "any" or "all" | `any(...)` / `all(...)` | no flag variable |

## A recipe

For "do something for each item, and keep an answer":

```mermaid
flowchart TD
    A["set up the answer<br/>total = 0 / found = [] / best = first"] --> B{"next item"}
    B --> C{"does it matter?"}
    C -- "yes" --> D["update the answer"]
    C -- "no" --> B
    D --> B
    B -- "no more" --> E["use the answer"]
```

```python
words = ["apple", "fig", "banana", "kiwi"]
longest = ""
for word in words:
    if len(word) > len(longest):
        longest = word
print(longest)
```

```text
banana
```

## Tricks and traps

### The puzzle, answered

```python
numbers = [2, 4, 6, 1]
for n in list(numbers):
    if n % 2 == 0:
        numbers.remove(n)
print(numbers)

numbers = [2, 4, 6, 1]
numbers = [n for n in numbers if n % 2 != 0]
print(numbers)
```

```text
[1]
[1]
```

Looping over a **copy** (`list(numbers)`) is safe, and so is building a new list with a comprehension. The second is the one to use.

### Off by one with range

```python
print(list(range(1, 5)))
print(list(range(1, 6)))
```

```text
[1, 2, 3, 4]
[1, 2, 3, 4, 5]
```

> [!pitfall]
> **Off by one with `range`.** `range(5)` is 0, 1, 2, 3, 4: five numbers, and **not** 5. If you want 1 to 5, write `range(1, 6)`.

### and and or return operands

```python
print("" or "default", 0 or None, "a" and "b", [] and "never")
x = 7
print(1 < x < 10, 1 < x < 5)
```

```text
default None b []
True False
```

`a or b` gives `a` if it is truthy, otherwise `b`. This is the idiom behind `name = given or "anonymous"`, but it also replaces a legitimate `0` or `""`. Chained comparisons (`1 < x < 10`) are a single check, not two joined by hand.

### for ... else

The `else` of a loop is a "not found" branch: it runs if the loop was **not** ended by `break`.

```python
for n in [1, 3, 5]:
    if n % 2 == 0:
        print("found even")
        break
else:
    print("no even number")

print(list(range(1, 4)), list(range(5, 0, -2)), list(range(0)))
```

```text
no even number
[1, 2, 3] [5, 3, 1] []
```

### zip stops at the shortest

```python
names = ["a", "b", "c"]
scores = [90, 80]
print(list(zip(names, scores)))
print(list(enumerate(names, start=1)))

try:
    list(zip(names, scores, strict=True))
except ValueError as e:
    print("ValueError:", e)
```

```text
[('a', 90), ('b', 80)]
[(1, 'a'), (2, 'b'), (3, 'c')]
ValueError: zip() argument 2 is shorter than argument 1
```

### A while loop needs something that ends it

```python
count = 3
while count > 0:
    print("tick", count)
    count -= 1          # forget this line and the loop never ends
print("liftoff")
```

```text
tick 3
tick 2
tick 1
liftoff
```

### Loop over items, not positions

```python
colours = ["red", "green"]
for i in range(len(colours)):          # works, but clumsy
    print(i, colours[i])
for i, colour in enumerate(colours):   # clearer
    print(i, colour)
```

```text
0 red
1 green
0 red
1 green
```

> [!pitfall]
> **A `while` loop that never changes its condition.** `while balance < 200:` with nothing inside that changes `balance` runs until you stop the program. Before running a new `while` loop, ask: *what inside it moves the condition towards false?*

> [!pitfall]
> **Using `=` in a condition.** `if age = 30:` is a syntax error. You want `==`. (Module 00 has the difference.)

## Real-world examples

- **Validating input.** A form handler loops over the fields, collects an error for each empty or invalid one, and `if errors:` decides between "saved" and "try again".
- **Retry loops.** `for attempt in range(3):` try the call, `break` on success, and `else:` give up. Every HTTP client and database driver has this loop somewhere.
- **Reading a file.** `for line in file:` handles a ten-line file and a ten-gigabyte file with the same code, one line at a time.
- **Pagination.** `while next_page:` fetch a page, handle it, and ask for the next, because nobody knows in advance how many pages there are.

## Practice

Try each one before you open the answer.

### 1. By hand

What does each print? `list(range(3, 0, -1))`, `[c for c in "hello" if c in "aeiou"]`, `any([])`, `all([])`, `"x" if 0 else "y"`.

<details>
<summary>Answer</summary>

```python
print(list(range(3, 0, -1)))
print([c for c in "hello" if c in "aeiou"])
print(any([]), all([]))
print("x" if 0 else "y")
```

```text
[3, 2, 1]
['e', 'o']
False True
y
```

`any` of nothing is `False` (nothing is true) and `all` of nothing is `True` (nothing is false), which surprises people.

</details>

### 2. FizzBuzz

For the numbers 1 to 15: print `Fizz` for multiples of 3, `Buzz` for multiples of 5, `FizzBuzz` for both, otherwise the number. Show the result on one line.

<details>
<summary>Answer</summary>

```python
results = []
for n in range(1, 16):
    if n % 15 == 0:
        results.append("FizzBuzz")
    elif n % 3 == 0:
        results.append("Fizz")
    elif n % 5 == 0:
        results.append("Buzz")
    else:
        results.append(str(n))
print(" ".join(results))
```

```text
1 2 Fizz 4 Buzz Fizz 7 8 Fizz Buzz 11 Fizz 13 14 FizzBuzz
```

The multiple-of-both test has to come **first**. If `n % 3 == 0` came first, 15 would print `Fizz` and never reach the `FizzBuzz` branch.

</details>

### 3. Sum of the even numbers

Add up the even numbers from 1 to 100.

<details>
<summary>Answer</summary>

```python
total = 0
for n in range(1, 101):
    if n % 2 == 0:
        total += n
print(total)
print(sum(range(2, 101, 2)))
```

```text
2550
2550
```

`total += n` is shorthand for `total = total + n`. The second line gets there directly by stepping `range` by 2.

</details>

### 4. The first ten Fibonacci numbers

Each number is the sum of the two before it, starting 1, 1.

<details>
<summary>Answer</summary>

```python
a, b = 1, 1
sequence = []
for _ in range(10):
    sequence.append(a)
    a, b = b, a + b
print(sequence)
```

```text
[1, 1, 2, 3, 5, 8, 13, 21, 34, 55]
```

`_` is the usual name for a loop variable you do not use. `a, b = b, a + b` moves both numbers along at once (the swap from Module 02).

</details>

### 5. Primes below 30

A prime is greater than 1 and divisible only by 1 and itself.

<details>
<summary>Answer</summary>

```python
primes = []
for n in range(2, 30):
    is_prime = True
    for d in range(2, n):
        if n % d == 0:
            is_prime = False
            break
    if is_prime:
        primes.append(n)
print(primes)
```

```text
[2, 3, 5, 7, 11, 13, 17, 19, 23, 29]
```

For each `n`, try every divisor `d` from 2 up to `n - 1`. One exact division is enough to rule `n` out, so `break` stops looking. It is not the fastest method, but it is the clearest one.

</details>

### 6. Find the bug

This should print the numbers 1 to 5, but it prints only 1 to 4. What is wrong?

```python
for n in range(1, 5):
    print(n)
```

<details>
<summary>Answer</summary>

`range(1, 5)` stops **before** 5. Use `range(1, 6)`:

```python
for n in range(1, 6):
    print(n)
```

```text
1
2
3
4
5
```

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Collatz Steps](/practice/code/collatz-steps/):** a `while` loop for a count nobody can work out in advance.
- **[Years to Double](/practice/code/years-to-double/):** how many years until a balance reaches a target.
- **[Find All Positions](/practice/code/find-all-positions/):** every place a value appears, with `enumerate`.

## Project: a number game

Write a program that:

1. picks a secret number between 1 and 100 (use `secret = 37` for now so the output is the same every time),
2. goes through a list of guesses such as `[50, 25, 37]` with a `for` loop, printing `too high`, `too low` or `correct` for each, and stopping with `break` at the right one,
3. uses `for ... else` to print `out of guesses` if none of the guesses was right,
4. prints the guesses it used, numbered from 1 with `enumerate`.

A challenge: rewrite it as a `while` loop that keeps asking the person (`input()`) and counts the guesses, and print the best possible number of guesses for a range of 1 to 100 (hint: halve the range each time).

## Mini interview Q&A

> [!interview] "What does `for ... else` do?"
> The `else` block runs when the loop finishes **without hitting `break`**. It is Python's neat way to express "search; if nothing was found, do this" without a flag variable. It also runs if the loop has zero iterations.

> [!interview] "`break`, `continue` and `pass`?"
> `break` leaves the loop; `continue` jumps to the next iteration; `pass` does nothing (a placeholder where a statement is required). Only `break` affects the loop's `else`.

> [!interview] "How do you loop over two lists together, or with an index?"
> `for a, b in zip(xs, ys)` (use `strict=True` to catch length mismatches) and `for i, x in enumerate(xs, start=1)`. Avoid `range(len(xs))` unless you really need to assign by index.

> [!interview] "List comprehension or loop?"
> A comprehension for a simple "transform/filter into a new list" (`[x * 2 for x in xs if x > 0]`); a plain loop when there are side effects or several steps. If it needs more than one `if`/nested `for` to read, use a loop. A *generator expression* `(...)` avoids building the list when you only need to iterate once, as in `sum(x * x for x in xs)`.

> [!interview] "Which values count as true in an `if`?"
> Anything except `None`, `False`, zero and empty containers or strings. So `if items:` means "not empty". Use `is None` when `None` must be told apart from `0` or `[]`.

## Quiz

1. How many numbers does `range(5)` produce, and what is the last?
   - A) 5 numbers, the last is 5
   - B) 5 numbers, the last is 4
   - C) 4 numbers, the last is 4
   - D) 6 numbers, the last is 5
2. With `x = 7`, which branch runs: `if x > 5:` ... `elif x > 3:` ... `else:`?
   - A) Only the first
   - B) Only the second
   - C) The first and the second
   - D) The `else`
3. Which of these is false?
   - A) `"0"`
   - B) `[0]`
   - C) `0.0`
   - D) `" "`
4. What does `for n in [2, 4, 6, 1]: if n % 2 == 0: numbers.remove(n)` leave in `[2, 4, 6, 1]`?
   - A) `[1]`
   - B) `[4, 1]`
   - C) `[2, 4, 6, 1]`
   - D) `[]`
5. When does the `else` of a `for` loop run?
   - A) Always
   - B) When the loop ends without `break`
   - C) When the loop has an error
   - D) Only when the list is empty
6. What does `list(zip([1, 2, 3], ["a", "b"]))` give?
   - A) `[(1, 'a'), (2, 'b'), (3, None)]`
   - B) `[(1, 'a'), (2, 'b')]`
   - C) A `ValueError`
   - D) `[(1, 2, 3), ('a', 'b')]`
7. What is `"" or "default"`?
   - A) `True`
   - B) `""`
   - C) `False`
   - D) `"default"`
8. Which loop fits "keep doubling until the total passes 1000"?
   - A) `for` over a list
   - B) `for i in range(10)`
   - C) `while total <= 1000`
   - D) `enumerate`

<details>
<summary>Show Answer Key</summary>

1. **B**: 0, 1, 2, 3, 4.
2. **A**: only the first true branch runs.
3. **C**: `0.0` is a false value; the others are text or a list with something in it.
4. **B**: the 4 slides into the gap and is skipped.
5. **B**: the `else` is "not found".
6. **B**: `zip` stops at the shorter list.
7. **D**: `or` returns the second operand when the first is false.
8. **C**: you cannot count the rounds in advance.

</details>

For more practice, take the full quiz set [Decisions and loops](/practice/quiz/python-decisions-and-loops/) (16 questions).

## Glossary

- **Condition:** an expression that is true or false, such as `age >= 18`.
- **Branch:** one of the blocks an `if`/`elif`/`else` chooses between.
- **Iteration:** one round of a loop.
- **Iterable:** anything you can loop over: a list, a string, a dictionary, a `range`.
- **Accumulator:** a variable that a loop builds an answer in (`total`, `found`).
- **Off by one:** a loop that runs one time too many or too few.
- **Truthy / falsy:** treated as true / false in a condition.
- **Short-circuit:** `and` and `or` stop as soon as the answer is known.

## Cheat sheet

```text
if / elif / else      indentation is the structure     a if cond else b
Truthy                everything except None False 0 0.0 "" [] () {} set()
and / or              return an OPERAND:   name = given or "anon"    short-circuit
Chained               1 < x < 10                       in / not in / is / is not
for x in items        for i, x in enumerate(items, 1)  for a, b in zip(xs, ys, strict=True)
range                 range(stop) range(start, stop, step)     stop is EXCLUDED
loop controls         break  continue  pass    for ... else = ran without break
while cond            update something inside, or loop forever
Never                 add/remove items of the list you are looping over -> build a new list
Comprehension         [expr for x in xs if cond]    {k: v for ...}    (genexp) lazy
any(...) / all(...)   any([]) is False, all([]) is True
```

## Check yourself

> [!check]
> - I can predict which branch of an `if`/`elif`/`else` runs
> - I can list the values Python treats as false
> - I can choose between `for` and `while`, and say why
> - I can use `enumerate` and `zip` instead of counting by hand
> - I know what `range(1, 6)` produces, and why it is not `range(1, 5)`
> - I can explain why removing from a list inside a loop over it goes wrong

## Go deeper on the site

- [Functions](../05-functions/README.md): the next lesson, which wraps loops like these in a name
- [Lists, tuples and sets](../02-lists-tuples-and-sets/README.md): the comprehension first met there
- [Python refresher: topic guide](../README.md): the nine lessons together

## Further reading and sources

- [The Python Tutorial: More Control Flow Tools](https://docs.python.org/3/tutorial/controlflow.html) - `if`, `for`, `range`, `break` and `continue` from the language's own tutorial.
- [Built-in Functions](https://docs.python.org/3/library/functions.html) - `enumerate`, `zip`, `range`, `any`, `all`, `sum`, `min` and `max`.
- [Truth Value Testing](https://docs.python.org/3/library/stdtypes.html#truth-value-testing) - the exact list of what counts as false.

## Next

Next: [Functions](../05-functions/README.md).
