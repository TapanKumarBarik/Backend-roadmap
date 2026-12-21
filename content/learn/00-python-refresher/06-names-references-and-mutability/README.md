# Module 06: Names, References and Mutability

<!-- hero: python -->
**Python Refresher · Lecture 7 of 9 · 30 minutes** · Prerequisites: [Module 05](../05-functions/README.md), because passing a list into a function is the most common way this lesson bites.

> [!sixty]
> 1. **A variable is a name stuck on an object; it is not a box that holds a value.** `b = a` does not copy anything: it sticks a second name on the **same** object. A change made through either name is seen through both, *if the object can change*.
> 2. **Mutable objects change in place (`list`, `dict`, `set`, most classes); immutable ones never do (`int`, `float`, `str`, `tuple`, `None`).** Aliasing only surprises you with mutable objects, because "changing" an immutable one just points the name at a new object.
> 3. **`==` asks "equal value?"; `is` asks "the very same object?".** `[1, 2] == [1, 2]` is `True` and `[1, 2] is [1, 2]` is `False`. Use `==` for values and `is` only for `None`.
> 4. **`a += [3]` changes the list in place; `a = a + [3]` builds a new list.** On a list that has two names, those two lines give different results. For an `int` or a `str` both just point the name at a new object.
> 5. **`.copy()`, `list(x)` and `x[:]` are shallow: the outer list is new, the inner objects are shared.** For nested data use `copy.deepcopy`. A function gets a new name for the **same** object, so it can change your list, but re-pointing its own parameter never moves your name.

## Roadmap

This is the lesson that makes the earlier "why did it change?" surprises obvious: the grid of shared rows, the dictionary that shared a list, the default argument that remembered. It is also the most-asked Python fundamentals topic in interviews. We go **by hand** with boxes and arrows first, then the surprise, then **one change at a time** until you can predict any case. Every example runs on the page.

After this lesson you will be able to:

- draw what `b = a` does, and predict when a change through `b` shows up in `a`
- tell mutable types from immutable ones
- explain `is` versus `==`, and when `is` is right
- make a real copy, shallow or deep, and know which one you need
- explain what happens to a list you pass into a function, and answer "pass by value or reference?"

> [!key] A variable is **not a box that holds a value**. It is a **name stuck onto an object**. `b = a` does not copy the object; it sticks a second name on the *same* object. Whether that matters depends on one thing: can the object be changed in place?

## A puzzle: two names, one list

You make a backup of a list of scores before you add a bonus, so you can compare later:

```python
scores = [70, 80]
backup = scores
scores.append(100)
print(backup)
```

What does it print? Make your guess before you open the answer.

<details>
<summary>Answer</summary>

```text
[70, 80, 100]
```

**`[70, 80, 100]`: the backup changed too.** `backup = scores` did not make a backup. It stuck a second name on the same list. When the list changed, both names saw it. By the end of this lesson you will be able to draw why, and you will know three ways to make a real copy.

</details>

## Names and objects

Every value in Python is an **object** that lives somewhere in memory. A variable is a name that **points at** one object.

### By hand

Draw `a = [1, 2, 3]` and then `b = a`. How many lists exist, and how many names point at them?

<details>
<summary>Answer</summary>

One list and two names. Your drawing should have two arrows ending at the same box:

```text
     a ───┐
          ├──▶  [1, 2, 3]
     b ───┘
```

</details>

### Step 1: one list, two names

```python
a = [1, 2, 3]
b = a
print(a, b)
print(a is b)
```

```text
[1, 2, 3] [1, 2, 3]
True
```

`a is b` asks "the very same object?", and the answer is `True`: there is only one list.

### Step 2: change it through one name

```python
a = [1, 2, 3]
b = a
b.append(4)
print(a)
print(b)
```

```text
[1, 2, 3, 4]
[1, 2, 3, 4]
```

You appended to `b`, and `a` changed too, because `a` and `b` are the same list. This is called **aliasing**, and it is the source of a huge share of beginner bugs.

```mermaid
flowchart LR
    a["name: a"] --> List["one list [1, 2, 3, 4]"]
    b["name: b"] --> List
    Mutate["b.append(4) changes it in place"] -.-> List
```

## Same object, or just equal?

Two operators ask two different questions:

- `==` asks: *do these have the same value?*
- `is` asks: *are these the very same object?*

```python
a = [1, 2, 3]
b = a
c = [1, 2, 3]

print(a == b, a is b)
print(a == c, a is c)
```

```text
True True
True False
```

`c` is a **separate** list that happens to hold the same items, so it is equal to `a` but is not `a`. Use `==` to compare values. Use `is` almost only for `None`, as in `if x is None:`.

```mermaid
flowchart LR
    AB["a, b"] --> Obj1["object 1: [1, 2, 3]"]
    C["c"] --> Obj2["object 2: [1, 2, 3]"]
```

> [!pitfall]
> **Do not use `is` to compare numbers or text.** It sometimes appears to work, because Python reuses some small objects behind the scenes, and then fails on other values or other machines. `==` always means what you want.

## Mutable and immutable

An object is **mutable** if it can be changed after it is created, and **immutable** if it cannot.

| Immutable (cannot change) | Mutable (can change in place) |
|---------------------------|-------------------------------|
| `int`, `float`, `bool` | `list` |
| `str` | `dict` |
| `tuple` | `set` |
| `None`, `frozenset` | most objects you define yourself |

Aliasing only causes surprises with **mutable** objects. You cannot change an immutable object, so sharing it is harmless.

### By hand

After `x = 5`, `y = x`, `y = y + 1`, what are `x` and `y`?

<details>
<summary>Answer</summary>

`x` is 5 and `y` is 6. `y + 1` does not change the number 5: it makes a **new** number, 6, and points `y` at it.

```text
 before:   x ──▶ 5          after y = y + 1:   x ──▶ 5
           y ──┘                               y ──▶ 6
```

</details>

### Step 1: numbers

```python
x = 5
y = x
y = y + 1
print(x, y)
```

```text
5 6
```

### Step 2: strings

Strings behave the same way. Every "change" makes a new string and moves the name:

```python
s = "abc"
t = s
s = s + "d"
print(s, t)
```

```text
abcd abc
```

### Step 3: lists, where it depends

The same operation on a **list** can go either way, and that is worth seeing, because `+=` is not always the same as `= ... +`:

```python
a = [1, 2]
b = a
a = a + [3]
print(a, b)

c = [1, 2]
d = c
c += [3]
print(c, d)
```

```text
[1, 2, 3] [1, 2]
[1, 2, 3] [1, 2, 3]
```

`a = a + [3]` builds a **new** list and points `a` at it, so `b` keeps the old one. `c += [3]` changes the existing list in place, so `d` sees it. Same-looking line, different result.

### A tuple that holds a list

A tuple cannot change, but it can **contain** a mutable object, and that object can:

```python
t = ([1, 2], "fixed")
t[0].append(3)
print(t)
```

```text
([1, 2, 3], 'fixed')
```

The tuple still points at the same list, which is what immutable means for a tuple. The list changed inside it.

## Making a real copy

When you want a separate list to change freely, copy it. There are several ways, all giving the same result for a simple list:

```python
a = [1, 2, 3]
b = a.copy()
c = list(a)
d = a[:]

b.append(99)
print(a)
print(b, a is b, a == [1, 2, 3])
```

```text
[1, 2, 3]
[1, 2, 3, 99] False True
```

`a` is untouched. For dictionaries and sets, `.copy()` and `dict(d)` do the same job. The puzzle at the top, fixed: `backup = scores.copy()`.

### Shallow versus deep

Those copies are **shallow**: they make a new outer list, but the items inside are the **same objects**. When the items are numbers or text that is fine. When they are lists or dictionaries, the copy and the original share them:

```python
original = [[1, 2], [3, 4]]
shallow = original.copy()
shallow[0].append(99)
print(original)
```

```text
[[1, 2, 99], [3, 4]]
```

You copied the list, and the inner list still changed in the original. The picture shows why:

```text
 original ──▶ [  ●  ,  ●  ]
                 │     │
                 ▼     ▼
              [1, 2] [3, 4]        two inner lists, shared
                 ▲     ▲
                 │     │
 shallow  ──▶ [  ●  ,  ●  ]
```

The copy is a new outer list, but both outer lists point at the same two inner lists.

A **deep copy** copies everything all the way down. It lives in the `copy` module:

```python
import copy

original = [[1, 2], [3, 4]]
deep = copy.deepcopy(original)
deep[0].append(99)
print(original)
print(deep)
```

```text
[[1, 2], [3, 4]]
[[1, 2, 99], [3, 4]]
```

Rule of thumb: for a flat list of numbers or text, a shallow copy is enough. For nested data, such as a dictionary of lists or a list of records, use `copy.deepcopy`.

## What happens when you pass something to a function

Calling a function does exactly what `b = a` does: it sticks a **new name** (the parameter) onto the **same object** you passed in.

### By hand

`def add_bonus(scores): scores.append(100)`, and `marks = [70, 80]`. After `add_bonus(marks)`, what is `marks`?

<details>
<summary>Answer</summary>

`[70, 80, 100]`. The parameter `scores` is a second name for the list `marks` names, and `append` changes that one list.

</details>

### Step 1: changing the object

A function that changes a mutable argument changes the caller's object:

```python
def add_bonus(scores):
    scores.append(100)

marks = [70, 80]
add_bonus(marks)
print(marks)
```

```text
[70, 80, 100]
```

### Step 2: pointing the name somewhere else

But a function that **re-points** its parameter at something new does not reach back and move the caller's name:

```python
def reset(scores):
    scores = [0]
    return scores

marks = [70, 80]
reset(marks)
print(marks)
```

```text
[70, 80]
```

Inside `reset`, `scores = [0]` points the local name at a new list. The caller's `marks` still points at the old one.

### Step 3: an immutable argument

With an immutable argument there is nothing to change in place at all:

```python
def add_one(n):
    n = n + 1
    return n

number = 5
add_one(number)
print(number)
```

```text
5
```

> [!interview] "Is Python pass by value or pass by reference?"
> Neither exactly. Python passes **object references by assignment**: the parameter becomes a new name for the very same object. If the object is mutable and the function changes it in place, the caller sees the change. If the function assigns the parameter to something new, only the local name moves. A good answer gives the list example above and says why an `int` argument can never be changed from inside.

This is also why you should be careful with functions that change their input. A function that returns a new value (like `sorted`) is easier to reason about than one that quietly rewrites its argument (like `list.sort`). When you must not change the input, copy first, or build a new list:

```python
def top_three(scores):
    return sorted(scores, reverse=True)[:3]

marks = [70, 95, 60, 88, 91]
print(top_three(marks))
print(marks)
```

```text
[95, 91, 88]
[70, 95, 60, 88, 91]
```

## Why the earlier traps happen

With this in mind, three bugs from earlier lessons become obvious.

**`[[0] * 3] * 3` (Module 02).** `[0] * 3` makes one row. Multiplying by 3 puts **three names for that one row** in the grid:

```python
grid = [[0] * 3] * 3
print(grid[0] is grid[1])

fixed = [[0] * 3 for _ in range(3)]
print(fixed[0] is fixed[1])
```

```text
True
False
```

**`dict.fromkeys(keys, [])` (Module 03).** The `[]` is built once and every key gets that one list.

**The mutable default argument (Module 05).** The default `[]` is **one list**, created when the function is defined. Every call that uses the default is handed that same list, so each `append` changes it for everyone.

**Two names from one assignment.** `a = b = []` makes one list with two names, not two lists:

```python
a = b = []
a.append(1)
print(b)

c = []
d = []
c.append(1)
print(d)
```

```text
[1]
[]
```

## Which tool?

| You want to... | Use | Why |
|----------------|-----|-----|
| a second name for the same object | `b = a` | nothing is copied |
| a separate flat list | `a.copy()`, `list(a)`, `a[:]` | a shallow copy is enough for numbers and text |
| a separate nested structure | `copy.deepcopy(a)` | copies everything down |
| compare values | `a == b` | the question you almost always mean |
| ask "the same object?" | `a is b` | for `None`, and for debugging aliasing |
| see which object a name has | `id(a)` | the same number means the same object |
| avoid changing a caller's list | build a new one (`sorted`, a slice, a comprehension) | no surprise for the caller |
| a value that can never change | a tuple, a string, a `frozenset` | immutable |

## A recipe

For "will this change be visible somewhere else?", draw it:

```mermaid
flowchart TD
    A["draw names on the left, objects on the right"] --> B["is the line an assignment, name = ...?"]
    B -- "yes" --> C["the name moves to a new or other object;<br/>nothing else changes"]
    B -- "no: a method or += on a mutable object" --> D["the object changes in place;<br/>every name on it sees it"]
```

```python
a = [1]
b = a
c = a.copy()
a.append(2)
print(a, b, c)
print(a is b, a is c)
```

```text
[1, 2] [1, 2] [1]
True False
```

## Tricks and traps

### The puzzle, answered

```python
scores = [70, 80]
backup = scores.copy()
scores.append(100)
print(scores)
print(backup)
```

```text
[70, 80, 100]
[70, 80]
```

### + and += on a shared list

```python
a = [1, 2]
b = a
a += [3]            # changes the object in place
print(b)

a = [1, 2]
b = a
a = a + [3]         # builds a NEW list and rebinds a
print(b)

n = 10
m = n
n += 1              # ints are immutable: n is rebound to a new int
print(m, n)
```

```text
[1, 2, 3]
[1, 2]
10 11
```

### is, ==, and id

```python
x = [1, 2]
y = [1, 2]
print(x == y, x is y, id(x) == id(y))
z = x
print(x is z)
print(None is None, [] is [])
```

```text
True False False
True
True False
```

> [!tip]
> Use `is` only to compare with `None` (and other singletons). For small integers and short strings Python may reuse objects, so `is` can seem to work for them. That is an implementation detail, never something to rely on.

### Three kinds of "copy"

```python
import copy

original = [[1, 2], [3]]
alias = original
shallow = original.copy()
deep = copy.deepcopy(original)

original[0].append(99)
print("alias  ", alias)
print("shallow", shallow)
print("deep   ", deep)
```

```text
alias   [[1, 2, 99], [3]]
shallow [[1, 2, 99], [3]]
deep    [[1, 2], [3]]
```

`[:]`, `list(x)`, `x.copy()` and `copy.copy(x)` are all **shallow**: the outer container is new, the inner objects are shared. Only `deepcopy` copies them too (at a cost, and it copes with cycles).

### Mutating or rebinding inside a function

```python
def mutate(items):
    items.append("added")      # visible to the caller

def rebind(items):
    items = ["new list"]       # only the local name moves

data = ["x"]
mutate(data)
rebind(data)
print(data)
```

```text
['x', 'added']
```

> [!pitfall]
> **Assuming `b = a` copies.** It never does. If you want a separate copy, ask for one with `.copy()`, `list(...)`, a slice or `copy.deepcopy`.

> [!pitfall]
> **Using a shallow copy on nested data.** The outer list is new but the inner lists are shared. If your data contains lists inside lists, or dictionaries holding lists, use `copy.deepcopy`.

> [!pitfall]
> **Treating `is` as a stronger `==`.** They ask different questions. Use `==` for values and `is None` for the absence of a value.

## Real-world examples

- **Default configuration.** A framework gives every request a copy of the default settings. If the copy were shallow, one request adding a header would add it for every later request.
- **A cache or a class attribute.** A list defined once in a class body is shared by every instance, exactly like the default argument.
- **Undo and snapshots.** "Save the old state" must be a copy. `old = state` saves nothing, and `old = state.copy()` saves only the top level.
- **Code review.** "Does this function modify its argument?" is the most common review comment on Python code, and the answer is always found by asking which name points at which object.

## Practice

Try each one before you open the answer.

### 1. Predict

Without running it, what does each pair of lines print? Then run it.

```python
a = [1, 2]
b = a
a = a + [3]
print(b)

x = [1, 2]
y = x
x.append(3)
print(y)

p = "hi"
q = p
p += "!"
print(q)
```

<details>
<summary>Answer</summary>

```text
[1, 2]
[1, 2, 3]
hi
```

`a = a + [3]` makes a new list, so `b` keeps `[1, 2]`. `x.append(3)` changes the shared list, so `y` sees `[1, 2, 3]`. Strings cannot change, so `p += "!"` makes a new string and `q` stays `"hi"`.

</details>

### 2. Fix the shared settings

Every user is meant to start with their own copy of the default settings. This code has a bug. Fix it so changing one user's settings does not change the other's.

```python
defaults = {"theme": "light", "tags": ["new"]}

asha = defaults.copy()
ravi = defaults.copy()
asha["tags"].append("admin")
print(ravi["tags"])
```

<details>
<summary>Answer</summary>

```python
import copy

defaults = {"theme": "light", "tags": ["new"]}

asha = copy.deepcopy(defaults)
ravi = copy.deepcopy(defaults)
asha["tags"].append("admin")
print(ravi["tags"])
print(asha["tags"])
```

```text
['new']
['new', 'admin']
```

`.copy()` is shallow, so both users shared one `tags` list. `deepcopy` gives each user their own.

</details>

### 3. A function that must not change its input

Write `without_first(items)` that returns the list without its first item, and leaves the original list alone.

<details>
<summary>Answer</summary>

```python
def without_first(items):
    return items[1:]

data = [10, 20, 30]
print(without_first(data))
print(data)
```

```text
[20, 30]
[10, 20, 30]
```

A slice always makes a new list, so the original is untouched. A version that called `items.pop(0)` would have removed the item from the caller's list as well.

</details>

### 4. Spot the alias

How many different lists does this code create? How many names point at them?

```python
a = [1]
b = a
c = [1]
d = [a, b, c]
d[0].append(2)
print(a, b, c)
```

<details>
<summary>Answer</summary>

```python
a = [1]
b = a
c = [1]
d = [a, b, c]
d[0].append(2)
print(a, b, c)
print(d)
```

```text
[1, 2] [1, 2] [1]
[[1, 2], [1, 2], [1]]
```

Three lists: the one `a` and `b` share, the separate list `c`, and the outer list `d`. Appending through `d[0]` changes the list that `a` and `b` name, but not `c`.

</details>

### 5. Is it the same list?

After `x = [1, 2]`, `y = x[:]` and `z = x`, what are `x is y`, `x is z`, `x == y`?

<details>
<summary>Answer</summary>

```python
x = [1, 2]
y = x[:]
z = x
print(x is y, x is z, x == y)
```

```text
False True True
```

`y` is a separate copy (equal, not the same). `z` is a second name for `x`.

</details>

### 6. Find the bug

This should leave `original` alone and print `[1, 2, 3]` for it, but `original` changes. What is wrong?

```python
original = [1, 2, 3]
doubled = original
for i in range(len(doubled)):
    doubled[i] = doubled[i] * 2
print(original)
```

<details>
<summary>Answer</summary>

`doubled = original` is a second name for the same list, so changing `doubled[i]` changes `original`. Make a new list:

```python
original = [1, 2, 3]
doubled = [n * 2 for n in original]
print(original, doubled)
```

```text
[1, 2, 3] [2, 4, 6]
```

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Independent Settings](/practice/code/independent-settings/):** one copy of nested defaults per user, so no inner list is shared.
- **[Top Scores](/practice/code/top-scores/):** the best scores of a list, without changing the list you were given.
- **[Count Distinct Objects](/practice/code/count-distinct-objects/):** count objects by identity, not by equality.

## Project: an undo history

Write a small `Editor` made of plain functions and a dictionary (no classes yet):

1. `state` holds a title (text) and a list of tags,
2. `save(history, state)` stores a **snapshot** of the state on the history list,
3. `undo(history)` returns the last snapshot and removes it,
4. show that a snapshot taken with `state.copy()` is damaged when you add a tag afterwards, and fix it with `copy.deepcopy`.

A challenge: print `id(...)` of the tags list for the state and for each snapshot, and use `is` to show which ones are the same object.

## Mini interview Q&A

> [!interview] "What does `b = a` do?"
> It sticks a second **name** on the same object; nothing is copied. If the object is mutable and you change it through either name, both names see the change. If it is immutable (`int`, `str`, `tuple`), "changing" it rebinds one name to a new object, so the other is unaffected.

> [!interview] "`is` vs `==`?"
> `==` asks "do these have equal value?" (calls `__eq__`); `is` asks "is it literally the same object?" (compares identity, like `id(a) == id(b)`). Use `is None`, `is not None`, and `==` for everything else.

> [!interview] "Shallow copy vs deep copy?"
> A shallow copy makes a new container holding **the same inner objects**; a deep copy recursively copies the inner objects too. With a list of numbers they behave the same; with a list of lists, a shallow copy still shares the inner lists, so changing one is visible in both.

> [!interview] "Why can a tuple 'change'?"
> A tuple's **references** cannot change, but if one of them points to a mutable object (like a list), that object can. `t = ([1], 2); t[0].append(3)` works. The tuple is immutable; the list inside it is not.

> [!interview] "How would you avoid shared-state bugs in function arguments?"
> Do not mutate arguments unless that is the documented purpose; return a new value instead (`return [*items, new]`). Copy defensively at boundaries when you store an argument (`self.items = list(items)`). Never use a mutable default value.

## Quiz

1. After `a = [1, 2]`, `b = a`, `b.append(3)`, what is `a`?
   - A) `[1, 2]`
   - B) `[1, 2, 3]`
   - C) `[3]`
   - D) An error
2. What does `[1, 2] is [1, 2]` give?
   - A) `True`
   - B) `False`
   - C) `None`
   - D) An error
3. Which of these is immutable?
   - A) `list`
   - B) `dict`
   - C) `set`
   - D) `tuple`
4. After `a = [1, 2]`, `b = a`, `a = a + [3]`, what is `b`?
   - A) `[1, 2, 3]`
   - B) `[3]`
   - C) `[1, 2]`
   - D) `[]`
5. After `a = [1, 2]`, `b = a`, `a += [3]`, what is `b`?
   - A) `[1, 2]`
   - B) `[1, 2, 3]`
   - C) `[3]`
   - D) `[]`
6. A function does `items = ["new"]` on its parameter. What happens to the caller's list?
   - A) It becomes `["new"]`
   - B) It is emptied
   - C) Nothing: only the local name moved
   - D) An error is raised
7. What does `original.copy()` do to the lists inside `[[1, 2], [3]]`?
   - A) Copies them too
   - B) Shares them with the original
   - C) Empties them
   - D) Raises an error
8. Which copies nested lists all the way down?
   - A) `list(x)`
   - B) `x[:]`
   - C) `x.copy()`
   - D) `copy.deepcopy(x)`

<details>
<summary>Show Answer Key</summary>

1. **B**: `a` and `b` are the same list.
2. **B**: two separate lists, equal but not the same.
3. **D**: `tuple`.
4. **C**: `a + [3]` builds a new list, and `b` keeps the old one.
5. **B**: `+=` changes the list in place.
6. **C**: rebinding a parameter does not move the caller's name.
7. **B**: a shallow copy shares the inner lists.
8. **D**: `copy.deepcopy`.

</details>

For more practice, take the full quiz set [Names, references and mutability](/practice/quiz/python-names-references-and-mutability/) (16 questions).

## Glossary

- **Name (variable):** a label stuck on an object.
- **Object:** a value that lives in memory, with a type and an identity.
- **Reference:** the link from a name (or a list slot) to an object.
- **Alias:** a second name for the same object.
- **Mutable / immutable:** can / cannot be changed in place.
- **Identity:** which object it is; `is` and `id()` ask about it.
- **Shallow copy:** a new outer container sharing the inner objects.
- **Deep copy:** a copy of the container and everything inside it.
- **Rebinding:** pointing a name at a different object.

## Cheat sheet

```text
Variable       a NAME stuck on an object (not a box holding a value)
b = a          second name, SAME object, no copy
==  vs  is     equal value    vs    same object (use `is` for None only)
Mutable        list dict set (most classes)   -> change in place, visible via every name
Immutable      int float str tuple frozenset bytes -> "changes" rebind the name
+=             list: in place (extends)   int/str/tuple: rebinds to a new object
Copy           x[:]  list(x)  x.copy()  copy.copy(x)  -> shallow
               copy.deepcopy(x) -> everything (costly)
Functions      get the reference: mutation visible, rebinding not
Debug          id(x)   x is y   print both names after a change
```

## Check yourself

> [!check]
> - I can draw names and objects for `b = a`
> - I can say what `is` asks and what `==` asks
> - I can list three mutable and three immutable types
> - I can explain why `c += [3]` and `c = c + [3]` can behave differently on a shared list
> - I know when a shallow copy is enough and when I need `deepcopy`
> - I can answer "pass by value or reference?" with an example

## Go deeper on the site

- [Errors, files and modules](../07-errors-files-and-modules/README.md): the next lesson
- [Functions](../05-functions/README.md): the mutable default argument, which this lesson explains
- [Python refresher: topic guide](../README.md): the nine lessons together

## Further reading and sources

- [Python Data Model: Objects, values and types](https://docs.python.org/3/reference/datamodel.html#objects-values-and-types) - the language reference on identity, mutability and what `is` means.
- [copy: shallow and deep copy operations](https://docs.python.org/3/library/copy.html) - the official explanation of the two kinds of copy.
- [Programming FAQ: how do I write a function with output parameters?](https://docs.python.org/3/faq/programming.html#how-do-i-write-a-function-with-output-parameters-call-by-reference) - why Python is neither pass-by-value nor pass-by-reference.
- [The Python Tutorial: Python scopes and namespaces](https://docs.python.org/3/tutorial/classes.html#python-scopes-and-namespaces) - how names are bound to objects.

## Next

Next: [Errors, files and modules](../07-errors-files-and-modules/README.md).
