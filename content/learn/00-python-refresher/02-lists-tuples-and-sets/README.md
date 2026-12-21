# Module 02: Lists, Tuples and Sets

<!-- hero: arrays -->
**Python Refresher · Lecture 3 of 9 · 30 minutes** · Prerequisites: [Module 01](../01-strings-and-text/README.md), because indexing and slicing work the same way here.

> [!sixty]
> 1. **A list is an ordered row you can change; a tuple is an ordered row you cannot; a set is an unordered bag with no repeats.** `[1, 2]`, `(1, 2)` and `{1, 2}`. Choose by two questions: does the order matter, and will it change?
> 2. **Indexing and slicing work exactly as for strings** (`items[0]`, `items[-1]`, `items[1:3]`, `items[::-1]`). The big difference: a list **can be changed in place**, `items[0] = 75`.
> 3. **Methods that change a list return `None`.** `append`, `extend`, `insert`, `remove`, `sort` and `reverse` change the list and give nothing back, so `x = x.sort()` throws your list away. `pop` is the exception: it returns what it removed.
> 4. **`sorted(items)` returns a new list; `items.sort()` changes the old one.** Both accept `key=` (what to compare) and `reverse=True`.
> 5. **A set answers "is it in here?" in one step, and drops repeats.** `x in some_set` is fast for a million items; `x in some_list` looks at them one by one. `a & b`, `a | b` and `a - b` are the shared, the combined and the left-over.

## Roadmap

Lists, tuples and sets are the three collections you reach for every day, and "which one, and what does it cost?" is one of the most common questions in a phone screen. Every topic here goes **by hand** first, then the slow or wrong way (with what it costs), then **one change at a time**. Every example runs on the page.

After this lesson you will be able to:

- add, remove and change items in a list, and say which methods return a value
- sort without damaging the original, and sort by a rule with `key=`
- write a short list comprehension and unpack a tuple
- use a set to remove duplicates and to compare two groups
- say why `[[0] * 3] * 3` is a bug, and why a one-item tuple needs a comma

> [!key] A **list** is an ordered collection you can change. A **tuple** is an ordered collection you cannot change. A **set** is an unordered collection with no duplicates. Pick a list for a row that grows or reorders, a tuple for a small fixed record, and a set when the question is "is this one of them?" or "remove the repeats".

## A puzzle: the grid where one cell changes a column

You need a 3 by 3 grid of zeros for a game board. A colleague writes it in one line, and then puts a 1 in the top-left corner:

```python
grid = [[0] * 3] * 3
grid[0][0] = 1
print(grid)
```

What does it print? Make your guess before you open the answer.

<details>
<summary>Answer</summary>

```text
[[1, 0, 0], [1, 0, 0], [1, 0, 0]]
```

**All three rows changed.** `[0] * 3` builds **one** row. The outer `* 3` does not build two more rows; it puts three **references to that same row** into the grid. Changing a cell in "the first row" changes the one row all three names share. By the end of this lesson you will know how to build three separate rows, and why a list holds references and not copies.

</details>

## Lists

A list holds any number of values in order, written in square brackets.

### By hand

`scores = [72, 85, 90, 66]`. What are `scores[0]`, `scores[-1]`, `scores[1:3]` and `len(scores)`?

<details>
<summary>Answer</summary>

```python
scores = [72, 85, 90, 66]
print(scores[0], scores[-1], scores[1:3], len(scores))
```

```text
72 66 [85, 90] 4
```

Exactly as with strings: the first, the last, the positions 1 and 2, and the count.

</details>

### Step 1: make a list and look at it

```python
scores = [72, 85, 90, 66]
names = ["Asha", "Ravi", "Meena"]
mixed = [1, "two", 3.0, True]
empty = []
print(scores)
print(len(names))
print(mixed)
print(empty)
```

```text
[72, 85, 90, 66]
3
[1, 'two', 3.0, True]
[]
```

The values can be of different types, though in practice a list usually holds one kind of thing.

### Step 2: the same tools as a string

Indexing and slicing work exactly as they do for strings, because both are **sequences**:

```python
scores = [72, 85, 90, 66]
print(scores[0])
print(scores[-1])
print(scores[1:3])
print(scores[::-1])
print(90 in scores)
print(scores + [100])
print([0] * 4)
```

```text
72
66
[85, 90]
[66, 90, 85, 72]
True
[72, 85, 90, 66, 100]
[0, 0, 0, 0]
```

### Step 3: change it in place

The big difference from a string: **a list can be changed where it stands**.

```python
scores = [72, 85, 90, 66]
scores[0] = 75
print(scores)
```

```text
[75, 85, 90, 66]
```

```mermaid
flowchart TD
    Var["scores"] --> Obj["one list in memory"]
    Obj --> Before["before: [72, 85, 90, 66]"]
    Before -- "scores[0] = 75" --> After["after: [75, 85, 90, 66]"]
```

The name `scores` still points at the **same** list. Only the first slot inside it was pointed at a new value.

## Changing a list

These are the methods you will use all the time:

| Method | What it does |
|--------|--------------|
| `append(x)` | Add one item at the end |
| `insert(i, x)` | Add an item at position `i` |
| `extend(items)` | Add every item of another collection at the end |
| `remove(x)` | Remove the first item equal to `x` |
| `pop()` / `pop(i)` | Remove and **return** the last item, or the item at `i` |
| `del items[i]` | Remove the item at `i` |
| `clear()` | Remove everything |

```python
tasks = ["write", "test"]
tasks.append("deploy")
print(tasks)
tasks.insert(0, "plan")
print(tasks)
tasks.extend(["review", "release"])
print(tasks)
tasks.remove("test")
print(tasks)
last = tasks.pop()
print(last, tasks)
del tasks[0]
print(tasks)
```

```text
['write', 'test', 'deploy']
['plan', 'write', 'test', 'deploy']
['plan', 'write', 'test', 'deploy', 'review', 'release']
['plan', 'write', 'deploy', 'review', 'release']
release ['plan', 'write', 'deploy', 'review']
['write', 'deploy', 'review']
```

Notice that none of the lines that change the list print a result of their own. They change the list and return nothing (`pop` is the exception: it hands back the item it removed).

### append adds one, extend adds many

```python
a = [1, 2, 3]
a.append([4, 5])
print(a)

b = [1, 2, 3]
b.extend([4, 5])
print(b)
```

```text
[1, 2, 3, [4, 5]]
[1, 2, 3, 4, 5]
```

> [!pitfall]
> **`append` adds one item. `extend` adds many.** Appending a list puts the whole list in as a single item.

### Asking for what is not there

```python
# raises
numbers = [10, 20, 30]
numbers.remove(99)
```

```text
ValueError: list.remove(x): x not in list
```

`numbers.index(99)` fails the same way when the item is missing. Check with `in` first when that can happen: `if 99 in numbers:`.

## Sorting

There are two ways, and the difference matters.

- `items.sort()` sorts the list **in place** and returns `None`.
- `sorted(items)` returns a **new** sorted list and leaves the original alone.

### By hand

`nums = [3, 1, 2]`. After `new = sorted(nums)`, what are `new` and `nums`? After `nums.sort()`, what is `nums`?

<details>
<summary>Answer</summary>

```python
nums = [3, 1, 2]
new = sorted(nums)
print(new, nums)
nums.sort()
print(nums)
```

```text
[1, 2, 3] [3, 1, 2]
[1, 2, 3]
```

`sorted` made a new list and left `nums` alone. `sort()` rearranged `nums` itself.

</details>

### Step 1: both ways

```python
nums = [3, 1, 2]
new_list = sorted(nums)
print(new_list, nums)

nums.sort()
print(nums)

print(sorted(nums, reverse=True))
print(max(nums), min(nums), sum(nums))
```

```text
[1, 2, 3] [3, 1, 2]
[1, 2, 3]
[3, 2, 1]
3 1 6
```

### Step 2: the trap

> [!pitfall]
> **`x = x.sort()` throws your list away.** `sort()` returns `None`, so the name is pointed at `None`.

```python
nums = [3, 1, 2]
nums = nums.sort()
print(nums)
```

```text
None
```

### Step 3: sort by a rule

To sort by something other than the items themselves, pass a `key`: a function that turns each item into the thing to compare. `len` sorts by length, `str.lower` ignores case:

```python
words = ["banana", "apple", "Cherry", "date"]
print(sorted(words))
print(sorted(words, key=str.lower))
print(sorted(words, key=len))
```

```text
['Cherry', 'apple', 'banana', 'date']
['apple', 'banana', 'Cherry', 'date']
['date', 'apple', 'banana', 'Cherry']
```

The first line puts `Cherry` before `apple` because capitals sort before lower-case letters (Module 01). `key=str.lower` compares the lower-cased words instead. `key=len` sorts by length, and for words of the same length (`banana` and `Cherry`) it keeps their original order, because the sort is **stable**.

## A first look at comprehensions

A **list comprehension** builds a new list from an old one in a single line. Read `[x * x for x in numbers]` as "`x * x` for each `x` in `numbers`":

```python
numbers = [1, 2, 3, 4, 5, 6]
print([n * n for n in numbers])
print([n for n in numbers if n % 2 == 0])
print([w.upper() for w in ["a", "b", "c"]])
print([len(w) for w in ["alpha", "be", "gamma"]])
```

```text
[1, 4, 9, 16, 25, 36]
[2, 4, 6]
['A', 'B', 'C']
[5, 2, 5]
```

Add `if` at the end to keep only some items. Module 04 returns to this; for now it is enough to recognise the shape.

## Unpacking

You can spread a collection across several names in one line, as long as the counts match:

```python
point = [3, 4]
x, y = point
print(x, y)

a, b = 1, 2
a, b = b, a
print(a, b)

first, *rest = [10, 20, 30, 40]
print(first, rest)

*start, last = [10, 20, 30, 40]
print(start, last)
```

```text
3 4
2 1
10 [20, 30, 40]
[10, 20, 30] 40
```

`a, b = b, a` swaps two values with no helper variable. A name with a `*` in front soaks up "everything else" as a list.

## Tuples

A tuple is written with parentheses and behaves like a list that cannot be changed:

```python
point = (3, 4)
print(point[0], point[1])
print(len(point))
print(point + (5,))
```

```text
3 4
2
(3, 4, 5)
```

```python
# raises
point = (3, 4)
point[0] = 10
```

```text
TypeError: 'tuple' object does not support item assignment
```

Two small details trip people up. A tuple of one item needs a trailing comma, because `(5)` is just the number 5 in brackets. And the parentheses are optional: the comma is what makes a tuple.

```python
print(type((5)))
print(type((5,)))
day = "Mon", 9, True
print(day)
print(type(day))
```

```text
<class 'int'>
<class 'tuple'>
('Mon', 9, True)
<class 'tuple'>
```

Why use something you cannot change? Because it states your intent: *this group of values belongs together and will not be edited*. A point `(x, y)`, a date `(year, month, day)` or a row from a database are tuples in spirit. A function that wants to return several values returns a tuple, and the caller unpacks it:

```python
def min_and_max(values):
    return min(values), max(values)

low, high = min_and_max([4, 9, 2, 7])
print(low, high)
print(min_and_max([4, 9, 2, 7]))
```

```text
2 9
(2, 9)
```

(Functions are Module 05; the point here is that `return a, b` gives back one tuple.)

## Sets

A set holds values with **no duplicates** and **no order**. It is written with curly braces.

### By hand

How many items does `{"python", "web", "python", "api", "web"}` have?

<details>
<summary>Answer</summary>

```python
tags = {"python", "web", "python", "api", "web"}
print(len(tags))
```

```text
3
```

Five written, three kept: `python` and `web` each appeared twice.

</details>

### Step 1: no repeats, no order

```python
tags = {"python", "web", "python", "api", "web"}
print(len(tags))
print(sorted(tags))
print("api" in tags)
```

```text
3
['api', 'python', 'web']
True
```

We printed `sorted(tags)` because a set has no order, so there is no promise about the order it would print in.

### Step 2: remove duplicates from a list

Because a set cannot repeat anything, the quickest way to remove duplicates from a list is to pass it through one:

```python
numbers = [3, 1, 3, 2, 1, 3]
print(sorted(set(numbers)))
print(len(numbers), len(set(numbers)))
```

```text
[1, 2, 3]
6 3
```

The order is lost, though. If order matters, keep the first appearance of each item (practice 2 below, and the problem *Keep the First Appearance*).

### Step 3: compare two groups

```python
python_people = {"Asha", "Ravi", "Meena"}
sql_people = {"Ravi", "Meena", "Dev"}

print(sorted(python_people & sql_people))
print(sorted(python_people | sql_people))
print(sorted(python_people - sql_people))
print(sorted(python_people ^ sql_people))
```

```text
['Meena', 'Ravi']
['Asha', 'Dev', 'Meena', 'Ravi']
['Asha']
['Asha', 'Dev']
```

| Operator | Meaning |
|----------|---------|
| `a & b` | In both (intersection) |
| `a \| b` | In either (union) |
| `a - b` | In `a` but not in `b` (difference) |
| `a ^ b` | In exactly one of them |

### What a set cannot do

You cannot index a set, because there is no position to ask for. And an empty set is written `set()`, not `{}`, because `{}` is already an empty dictionary (next lesson):

```python
# raises
tags = {"a", "b"}
print(tags[0])
```

```text
TypeError: 'set' object is not subscriptable
```

```python
print(type({}))
print(type(set()))
```

```text
<class 'dict'>
<class 'set'>
```

### Why a set is fast

Checking `x in some_set` is very fast even for a million items, because a set finds the place to look from the value itself (a **hash**). `x in some_list` has to look at the items one by one. Count it:

```python
numbers = list(range(1000))
looks = 0
for n in numbers:
    looks += 1
    if n == 999:
        break
print(looks)
print(999 in set(numbers))
```

```text
1000
True
```

Finding the last of 1,000 numbers in a list takes 1,000 looks, and a list of a million takes a million. The set does not look at the others: it works out where `999` would be kept and checks that one place. When you only need to ask "is this one of them?", a set is the right tool.

## Which tool?

| You need | Use |
|----------|-----|
| A sequence you will add to, remove from or reorder | **list** |
| A small fixed group of values that belong together | **tuple** |
| "Is this in the group?" or "remove duplicates" | **set** |
| Items that must be unique *and* in order | a list for the order, plus a set for "seen" |
| Sorted order, kept as a new list | `sorted(items, key=...)` |
| Sorted order, in place | `items.sort()` (and never `x = x.sort()`) |

```mermaid
flowchart TD
    Start["Need a collection?"] --> Dup{"Do repeats matter?"}
    Dup -- "No, drop them" --> Set["set: unordered, fast lookup"]
    Dup -- "Yes, keep them" --> Mut{"Will it change?"}
    Mut -- "Yes" --> List["list: ordered, changeable"]
    Mut -- "No" --> Tuple["tuple: ordered, fixed"]
```

## A recipe

For "remove repeats but keep the order" (the most asked list question):

```mermaid
flowchart TD
    A["items"] --> B["seen = empty set<br/>result = empty list"]
    B --> C{"next item"}
    C -- "not in seen" --> D["add to seen<br/>append to result"]
    C -- "in seen" --> E["skip it"]
    D --> C
    E --> C
    C -- "no more" --> F["return result"]
```

```python
items = ["b", "a", "b", "c", "a"]
seen = set()
result = []
for item in items:
    if item not in seen:
        seen.add(item)
        result.append(item)
print(result)
```

```text
['b', 'a', 'c']
```

The set answers "have I met this?" in one step, and the list keeps the order. (The `for` loop is Module 04: read it as "for each item".)

## Tricks and traps

### The grid, answered

The puzzle at the top, with the fix:

```python
bad = [[0] * 2] * 2
bad[0][0] = 9
print(bad)
good = [[0] * 2 for _ in range(2)]
good[0][0] = 9
print(good)
print(bad[0] is bad[1], good[0] is good[1])
```

```text
[[9, 0], [9, 0]]
[[9, 0], [0, 0]]
True False
```

`[[0] * 2] * 2` makes **two references to one inner list**. The comprehension runs `[0] * 2` again for every row, so each row is a separate list. The last line asks "are these two names the same object?" and shows the difference.

### Methods that return None

```python
nums = [3, 1, 2]
print(nums.sort(), nums)
print(sorted([3, 1, 2]), type((1)), type((1,)))
```

```text
None [1, 2, 3]
[1, 2, 3] <class 'int'> <class 'tuple'>
```

`sort`, `append`, `extend`, `remove` and `reverse` change the list and return `None`. And `(1)` is just `1` in brackets; the comma makes the tuple.

### Removing while looping

Removing items while looping over the same list skips elements, because the positions shift under the loop (below, the second `2` is never looked at):

```python
nums = [1, 2, 2, 3, 4]
for n in nums:
    if n % 2 == 0:
        nums.remove(n)
print(nums)

nums = [1, 2, 2, 3, 4]
print([n for n in nums if n % 2 != 0])
```

```text
[1, 2, 3]
[1, 3]
```

The second way builds a new list with a comprehension and an `if`, and it is the one to use.

### append, extend and +=

`+=` on a list extends it **in place**, so every name for that list sees it. `z = z + [3]` makes a new list instead:

```python
x = [1]
y = x
y += [2]
print(x)
z = x
z = z + [3]
print(x, z)
```

```text
[1, 2]
[1, 2] [1, 2, 3]
```

### A tuple that holds a list

A tuple is immutable, but if it *contains* a mutable object, that object can still change. And only hashable things can go in a set:

```python
t = ([1], 2)
t[0].append(99)
print(t)

print({1, 2, 2, 3}, {1, 2} | {2, 3}, {1, 2} & {2, 3}, {1, 2} - {2, 3})
```

```text
([1, 99], 2)
{1, 2, 3} {1, 2, 3} {2} {1}
```

```python
# raises
{[1, 2], 3}
```

```text
TypeError: unhashable type: 'list'
```

> [!pitfall]
> **Sorting mixed types.** `sorted([3, "a", 1])` is a `TypeError`, since Python will not guess whether `"a"` comes before or after `3`.

## Real-world examples

- **A shopping cart or a to-do list** is a list: items are added, removed and reordered.
- **A coordinate, a colour `(r, g, b)` or a database row** is a tuple: a small fixed record, and it can be a dictionary key.
- **Permissions and tags** are sets: "does this user have `admin`?" is `"admin" in roles`, and "what can both teams do?" is `a & b`.
- **De-duplicating an import.** Customers loaded from three files are put through a set (or `dict.fromkeys`) so no one is billed twice.

## Practice

Try each one before you open the answer.

### 1. By hand

What does each line print? `[1, 2] + [3]`, `[0] * 3`, `(1, 2) + (3,)`, `{1, 2} | {2, 3}`, `list("abc")`.

<details>
<summary>Answer</summary>

```python
print([1, 2] + [3])
print([0] * 3)
print((1, 2) + (3,))
print(sorted({1, 2} | {2, 3}))
print(list("abc"))
```

```text
[1, 2, 3]
[0, 0, 0]
(1, 2, 3)
[1, 2, 3]
['a', 'b', 'c']
```

`+` joins two lists (or two tuples), `*` repeats, `|` is the union, and `list("abc")` turns a string into a list of its characters.

</details>

### 2. Second largest

Find the second-largest value in `[7, 3, 9, 1, 9, 5]`, where a repeated largest value counts once.

<details>
<summary>Answer</summary>

```python
values = [7, 3, 9, 1, 9, 5]
ordered = sorted(set(values), reverse=True)
print(ordered[1])
```

```text
7
```

`set` removes the repeated 9, `sorted(..., reverse=True)` puts the biggest first, and index 1 is the second.

</details>

### 3. Common and unique

Two students list their favourite subjects. Print the subjects they share and the ones only the first has.

<details>
<summary>Answer</summary>

```python
first = {"maths", "physics", "art", "music"}
second = {"music", "history", "maths"}
print(sorted(first & second))
print(sorted(first - second))
```

```text
['maths', 'music']
['art', 'physics']
```

</details>

### 4. Rotate a list

Move the first item of `[1, 2, 3, 4, 5]` to the end, giving `[2, 3, 4, 5, 1]`.

<details>
<summary>Answer</summary>

```python
items = [1, 2, 3, 4, 5]
print(items[1:] + items[:1])
```

```text
[2, 3, 4, 5, 1]
```

Slice from 1 to the end, then add the slice before position 1.

</details>

### 5. Sort by a rule

Sort the words `["pear", "fig", "banana", "kiwi"]` by length, and for the same length alphabetically.

<details>
<summary>Answer</summary>

```python
words = ["pear", "fig", "banana", "kiwi"]
print(sorted(words, key=lambda w: (len(w), w)))
```

```text
['fig', 'kiwi', 'pear', 'banana']
```

The `key` returns a **tuple** `(length, word)`. Tuples compare item by item, so length decides first and the word only breaks ties. (`lambda w: ...` is a one-line function; Module 05 explains it.)

</details>

### 6. Find the bug

This should print the sorted list `[1, 2, 3]` but prints `None`. What is wrong?

```python
nums = [3, 1, 2]
nums = nums.sort()
print(nums)
```

<details>
<summary>Answer</summary>

`sort()` changes the list and returns `None`, and the line `nums = ...` then points the name at `None`. Either sort in place and keep the name, or use `sorted`:

```python
nums = [3, 1, 2]
nums.sort()
print(nums)
nums = sorted([3, 1, 2])
print(nums)
```

```text
[1, 2, 3]
[1, 2, 3]
```

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Second Largest Value](/practice/code/second-largest-distinct/):** the second-largest different value, with a set and `sorted`.
- **[Keep the First Appearance](/practice/code/keep-first-appearance/):** remove repeats and keep the order, with a set for "seen".
- **[Rotate a List](/practice/code/rotate-a-list/):** move items round the end with two slices, for any `k`.

## Project: a class roll

Write a program that keeps a class roll:

1. a list of student names, with functions (or plain lines) to add a student, remove one and print the roll sorted without case,
2. two sets, the students who passed maths and the students who passed physics, and prints who passed both, who passed only one and who passed neither,
3. a list of `(name, score)` tuples, sorted by score from highest to lowest, printed as a table with the name left-aligned and the score right-aligned,
4. the name of the top scorer, and the second-highest score (equal scores count once).

A challenge: make the roll reject a name that is already on it, ignoring case.

## Mini interview Q&A

> [!interview] "List vs tuple: when do you use which?"
> A list is a growable, changeable sequence of similar items. A tuple is a fixed-shape record, such as `(lat, lon)` or a function returning several values. Tuples are immutable, so they can be dictionary keys and set members (if their items are hashable), and signal "this does not change".

> [!interview] "What is the cost of common list operations?"
> Index and `append` are O(1) (append amortised); `insert(0, x)`, `pop(0)`, `remove`, `x in lst` and slicing are O(n); `sort` is O(n log n). If you need a fast front-pop use `collections.deque`; for fast membership use a `set`.

> [!interview] "How do you remove duplicates and keep the order?"
> `list(dict.fromkeys(items))`. Dictionaries remember insertion order, and keys are unique. `list(set(items))` also removes duplicates but loses the order.

> [!interview] "`sort()` vs `sorted()`?"
> `sort()` changes the list in place and returns `None`; `sorted()` accepts any iterable and returns a new list. Both are stable (equal items keep their original order) and accept `key=` and `reverse=`.

> [!interview] "Why is `x in a_set` faster than `x in a_list`?"
> A set uses a hash table, so membership is O(1) on average, while a list scans every element, O(n). The price: set items must be hashable and have no order.

## Quiz

1. What does `[1, 2, 3].append([4, 5])` leave in the list?
   - A) `[1, 2, 3, 4, 5]`
   - B) `[1, 2, 3, [4, 5]]`
   - C) `[[1, 2, 3], [4, 5]]`
   - D) `None`
2. What is `nums` after `nums = [3, 1, 2]` then `nums = nums.sort()`?
   - A) `[1, 2, 3]`
   - B) `[3, 2, 1]`
   - C) `None`
   - D) `[3, 1, 2]`
3. What does `type((5))` give?
   - A) `tuple`
   - B) `int`
   - C) `list`
   - D) `set`
4. What does `{}` make?
   - A) An empty set
   - B) An empty dictionary
   - C) An empty list
   - D) An empty tuple
5. What is `sorted({3, 1, 2} & {2, 3, 4})`?
   - A) `[1, 2, 3, 4]`
   - B) `[2, 3]`
   - C) `[1, 4]`
   - D) `[2]`
6. After `grid = [[0] * 2] * 2` and `grid[0][0] = 9`, what is `grid`?
   - A) `[[9, 0], [0, 0]]`
   - B) `[[9, 0], [9, 0]]`
   - C) `[[0, 0], [9, 0]]`
   - D) An error
7. Which is fastest for asking "is `x` one of a million values?"
   - A) A list
   - B) A tuple
   - C) A set
   - D) A string
8. How do you sort words by length without changing the original list?
   - A) `words.sort(key=len)`
   - B) `sorted(words, key=len)`
   - C) `sorted(words).len()`
   - D) `words = words.sort(len)`

<details>
<summary>Show Answer Key</summary>

1. **B**: `append` adds one item, and the item is a whole list.
2. **C**: `sort()` returns `None`, and the name is pointed at it.
3. **B**: the brackets do nothing; the comma makes a tuple.
4. **B**: `{}` is a dictionary; an empty set is `set()`.
5. **B**: the numbers in both sets.
6. **B**: both rows are one list, so both changed.
7. **C**: a set finds the place from the value, in one step.
8. **B**: `sorted` returns a new list and accepts `key`.

</details>

For more practice, take the full quiz set [Lists, tuples and sets](/practice/quiz/python-lists-tuples-and-sets/) (16 questions).

## Glossary

- **List:** an ordered collection you can change, `[1, 2, 3]`.
- **Tuple:** an ordered collection you cannot change, `(1, 2)`.
- **Set:** an unordered collection with no repeats, `{1, 2}`.
- **Sequence:** anything with an order and positions: a string, a list, a tuple.
- **In place:** changing the object itself instead of making a new one.
- **Comprehension:** a one-line way to build a list from another, `[x * 2 for x in items]`.
- **Unpacking:** spreading a collection across several names, `a, b = pair`.
- **Hashable:** can be used in a set or as a dictionary key; a list is not, a tuple of numbers is.
- **Stable sort:** items that compare equal keep their original order.

## Cheat sheet

```text
list    [1, 2, 3]   ordered, mutable      append extend insert pop remove sort reverse
tuple   (1, 2) / (1,)  ordered, immutable   records, dict keys, multiple returns
set     {1, 2}   unordered, unique         | union  & intersection  - difference  ^ symmetric
None    sort() append() extend() remove() reverse() all return None
Copy    [x] * n repeats REFERENCES          [[0]*c for _ in range(r)] for grids
Loops   never remove from the list you are iterating -> build a new list
Costs   index/append O(1) | insert(0) pop(0) in O(n) | sort O(n log n) | set in O(1)
Unpack  a, b = b, a     first, *rest = items     for i, x in enumerate(items, 1)
```

## Check yourself

> [!check]
> - I can say which list methods change the list and which return something
> - I know the difference between `sort()` and `sorted()`, and why `x = x.sort()` is a bug
> - I can turn `["a", "b"]` into `["A", "B"]` with a comprehension
> - I can unpack `(3, 4)` into `x` and `y`, and explain why `(5)` is not a tuple
> - I can remove duplicates, and compare two groups with `&`, `|` and `-`
> - I can say when I would pick a tuple or a set instead of a list

## Go deeper on the site

- [Dictionaries](../03-dictionaries/README.md): the next lesson, a collection that looks things up by key
- [Names, references and mutability](../06-names-references-and-mutability/README.md): the full story behind the grid puzzle
- [Python refresher: topic guide](../README.md): the nine lessons together

## Further reading and sources

- [The Python Tutorial: More on Lists](https://docs.python.org/3/tutorial/datastructures.html#more-on-lists) - every list method, with the language's own examples.
- [The Python Tutorial: Tuples and Sequences, Sets](https://docs.python.org/3/tutorial/datastructures.html#tuples-and-sequences) - tuples, packing and unpacking, and sets.
- [Built-in Types: sequence and set types](https://docs.python.org/3/library/stdtypes.html#sequence-types-list-tuple-range) - the complete reference for lists, tuples and sets.
- [Sorting HOW TO](https://docs.python.org/3/howto/sorting.html) - `sort`, `sorted` and `key` functions in depth.
- [TimeComplexity on the Python wiki](https://wiki.python.org/moin/TimeComplexity) - the cost of each operation on lists, sets and dicts.

## Next

Next: [Dictionaries](../03-dictionaries/README.md).
