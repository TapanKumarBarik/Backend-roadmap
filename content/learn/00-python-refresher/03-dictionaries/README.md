# Module 03: Dictionaries

<!-- hero: hashing -->
**Python Refresher · Lecture 4 of 9 · 30 minutes** · Prerequisites: [Module 02](../02-lists-tuples-and-sets/README.md), lists and the idea of a collection.

> [!sixty]
> 1. **A dictionary stores `key: value` pairs and finds a value from its key almost instantly, however big it is.** A list answers "what is at position 3?". A dictionary answers "what is the price of tea?". `prices["tea"]` is one step, not a search.
> 2. **`d[key]` raises `KeyError` if the key is missing; `d.get(key, default)` does not.** Use brackets when a missing key is a bug, and `get` when it is normal. `key in d` asks about the **keys**, not the values.
> 3. **Counting is the classic dictionary job.** `counts[w] = counts.get(w, 0) + 1`, or `collections.Counter(words)`. Grouping is its sibling: each key holds a **list**, and `defaultdict(list)` makes the empty list for you.
> 4. **A key must be hashable: it must not be changeable.** Strings, numbers and tuples work; lists, sets and dictionaries do not. A tuple `(row, col)` makes a good key for a grid.
> 5. **Never change the size of a dictionary while looping over it.** Loop over `list(d)` or build a new dictionary. And remember `.copy()` is **shallow**: the inner lists are shared.

## Roadmap

Looking things up by name instead of by position is most of real programming: a user by id, a price by product, a count by word, a setting by name. This lesson is the dictionary from the first `{}` to the traps that interviewers like. Each topic goes **by hand**, then the slow or wrong way (with what it costs), then **one change at a time**. Every example runs on the page.

After this lesson you will be able to:

- create a dictionary, read from it safely and change it
- loop over its keys, values or both
- count things and group things, the two jobs dictionaries do most
- describe a record, and a list of records, and sort them
- say why a list cannot be a key, and why `{1: "a", 1.0: "b"}` has one entry

> [!key] A **dictionary** stores **key to value** pairs and finds a value from its key in one step, no matter how many pairs there are. It does this by working out a number from the key (a **hash**) and going straight to that place. That is why keys must never change, and why a dictionary beats a list scan for lookups.

## A puzzle: the shared basket

You are building an order system. Every customer starts with an empty basket, and a colleague writes it with `dict.fromkeys`:

```python
baskets = dict.fromkeys(["asha", "ravi"], [])
baskets["asha"].append("tea")
print(baskets)
```

What does it print? Make your guess before you open the answer.

<details>
<summary>Answer</summary>

```text
{'asha': ['tea'], 'ravi': ['tea']}
```

**Both baskets have tea.** `dict.fromkeys(keys, value)` uses the **one** value you gave for every key. The `[]` was made once, so Asha and Ravi share one basket, exactly as in the list-grid puzzle of the last lesson. The fix is a dictionary comprehension that makes a new list for each key: `{name: [] for name in names}`. You will see it below.

</details>

## Creating and reading

### By hand

For `prices = {"tea": 2.5, "coffee": 3.75, "water": 1.0}`, what are `prices["coffee"]`, `len(prices)`, `"tea" in prices` and `2.5 in prices`?

<details>
<summary>Answer</summary>

```python
prices = {"tea": 2.5, "coffee": 3.75, "water": 1.0}
print(prices["coffee"], len(prices), "tea" in prices, 2.5 in prices)
```

```text
3.75 3 True False
```

`in` checks the **keys**, so `2.5`, which is a value, is not found.

</details>

### Step 1: make one and read it

A dictionary is written in curly braces, each entry as `key: value`:

```python
prices = {"tea": 2.5, "coffee": 3.75, "water": 1.0}
print(prices)
print(prices["coffee"])
print(len(prices))
print("tea" in prices)
print("juice" in prices)
```

```text
{'tea': 2.5, 'coffee': 3.75, 'water': 1.0}
3.75
3
True
False
```

```mermaid
flowchart TD
    Key["key: 'coffee'"] --> Hash["hash('coffee')<br/>a number"]
    Hash --> Slot["the slot for that number"]
    Slot --> Val["value: 3.75"]
```

Going from the key to the slot takes about the same time for 3 entries and for 3 million.

### Step 2: a key that is not there

```python
# raises
prices = {"tea": 2.5, "coffee": 3.75}
print(prices["juice"])
```

```text
KeyError: 'juice'
```

`KeyError` is one of the errors you will meet most often.

### Step 3: read safely

The safe way to read is `get`, which returns `None` (or a default you choose) instead of failing:

```python
prices = {"tea": 2.5, "coffee": 3.75}
print(prices.get("tea"))
print(prices.get("juice"))
print(prices.get("juice", 0))
```

```text
2.5
None
0
```

Use `prices["tea"]` when a missing key would be a bug and you want to hear about it. Use `prices.get("tea")` when a missing key is normal.

```mermaid
flowchart TD
    Lookup["look up 'juice'"] --> Bracket["prices['juice']"]
    Lookup --> Get["prices.get('juice', 0)"]
    Bracket -- "missing" --> Err["raises KeyError"]
    Get -- "missing" --> Default["returns the default: 0"]
```

## Changing a dictionary

Assigning to a key either adds it or replaces it, depending on whether it exists:

```python
stock = {"apples": 5}
stock["pears"] = 3
stock["apples"] = 8
print(stock)

stock.update({"plums": 10, "pears": 4})
print(stock)

removed = stock.pop("plums")
print(removed, stock)

del stock["apples"]
print(stock)
```

```text
{'apples': 8, 'pears': 3}
{'apples': 8, 'pears': 4, 'plums': 10}
10 {'apples': 8, 'pears': 4}
{'pears': 4}
```

Dictionaries remember the order in which keys were added, and that is guaranteed. But you still look things up by key, not by position.

## Looping over a dictionary

Three views of the same data: `keys()`, `values()` and `items()`, the last giving `(key, value)` pairs that you can unpack straight away.

```python
prices = {"tea": 2.5, "coffee": 3.75, "water": 1.0}

for name in prices:
    print(name)

print(list(prices.values()))
print(sum(prices.values()))

for name, price in prices.items():
    print(f"{name:<8}{price:>6.2f}")
```

```text
tea
coffee
water
[2.5, 3.75, 1.0]
7.25
tea       2.50
coffee    3.75
water     1.00
```

Looping over a dictionary directly gives its **keys**. (The `for` loop gets its own lesson, Module 04.)

## Counting things

Counting is the classic dictionary job: the keys are the things, the values are how many.

### By hand

Count the words in `"the cat and the hat and the bat"`. How many times does each appear?

<details>
<summary>Answer</summary>

```python
text = "the cat and the hat and the bat"
print({w: text.split().count(w) for w in text.split()})
```

```text
{'the': 3, 'cat': 1, 'and': 2, 'hat': 1, 'bat': 1}
```

`the` three times, `and` twice, the rest once. (This line asks `count` once for each word, so it looks through the text again for every word. The next steps count in one pass.)

</details>

### Step 1: the long way, with get

```python
text = "the cat and the hat and the bat"
counts = {}
for word in text.split():
    counts[word] = counts.get(word, 0) + 1
print(counts)
```

```text
{'the': 3, 'cat': 1, 'and': 2, 'hat': 1, 'bat': 1}
```

The key line is `counts.get(word, 0) + 1`: take the current count (0 if we have not seen the word), add one, store it.

### Step 2: the mistake

```python
# raises
counts = {}
for word in "to be".split():
    counts[word] += 1
```

```text
KeyError: 'to'
```

`counts[word] += 1` reads `counts[word]` first, and nothing is there yet.

### Step 3: Counter

Python has a ready-made tool for exactly this in the `collections` module:

```python
from collections import Counter

text = "the cat and the hat and the bat"
counts = Counter(text.split())
print(counts["the"])
print(counts["dog"])
print(counts.most_common(2))
```

```text
3
0
[('the', 3), ('and', 2)]
```

A `Counter` is a dictionary that returns 0 for a missing key instead of failing, and `most_common(n)` gives the `n` biggest as a list of pairs.

## Grouping things

Grouping is counting's sibling: each key holds a **list** of the items that belong to it.

### By hand

Group `["apple", "avocado", "banana", "blueberry", "cherry"]` by first letter. What goes under `"b"`?

<details>
<summary>Answer</summary>

`'b': ['banana', 'blueberry']`. And `'a'` holds `['apple', 'avocado']` and `'c'` holds `['cherry']`.

</details>

### Step 1: with a check

```python
words = ["apple", "avocado", "banana", "blueberry", "cherry"]
groups = {}
for word in words:
    first = word[0]
    if first not in groups:
        groups[first] = []
    groups[first].append(word)
print(groups)
```

```text
{'a': ['apple', 'avocado'], 'b': ['banana', 'blueberry'], 'c': ['cherry']}
```

The `if first not in groups` check makes a fresh empty list the first time a letter appears.

### Step 2: let defaultdict do the check

```python
from collections import defaultdict

words = ["apple", "avocado", "banana", "blueberry", "cherry"]
groups = defaultdict(list)
for word in words:
    groups[word[0]].append(word)
print(dict(groups))
```

```text
{'a': ['apple', 'avocado'], 'b': ['banana', 'blueberry'], 'c': ['cherry']}
```

`defaultdict(list)` says "when a key is missing, start it as an empty list". There is a counting version too: `defaultdict(int)` starts missing keys at 0.

## Records and lists of records

A dictionary is a natural way to describe one thing with several named facts, and a list of dictionaries describes many of them. Data from web APIs and databases looks like this all the time.

```python
person = {"name": "Asha", "age": 30, "skills": ["python", "sql"]}
print(person["name"])
print(person["skills"][0])
person["age"] = 31
print(person)
```

```text
Asha
python
{'name': 'Asha', 'age': 31, 'skills': ['python', 'sql']}
```

Square brackets chain: `person["skills"][0]` first gets the list, then its first item.

```python
people = [
    {"name": "Asha", "age": 30},
    {"name": "Ravi", "age": 24},
    {"name": "Meena", "age": 35},
]

print([p["name"] for p in people])

youngest_first = sorted(people, key=lambda p: p["age"])
print([p["name"] for p in youngest_first])

over_25 = [p["name"] for p in people if p["age"] > 25]
print(over_25)
```

```text
['Asha', 'Ravi', 'Meena']
['Ravi', 'Asha', 'Meena']
['Asha', 'Meena']
```

`lambda p: p["age"]` is a tiny nameless function that takes a person and returns their age; `sorted` calls it on each person to decide the order. Functions are Module 05, and you can treat the `lambda` as "sort by this".

## Building one dictionary from another

A **dictionary comprehension** is the list comprehension from Module 02 with `key: value`:

```python
names = ["tea", "coffee", "water"]
print({name: len(name) for name in names})

prices = {"tea": 2.5, "coffee": 3.75}
print({name: price * 2 for name, price in prices.items()})

codes = {"IN": "India", "FR": "France"}
print({country: code for code, country in codes.items()})
```

```text
{'tea': 3, 'coffee': 6, 'water': 5}
{'tea': 5.0, 'coffee': 7.5}
{'India': 'IN', 'France': 'FR'}
```

The last line swaps keys and values. That only works when the values are unique and can be used as keys.

To combine two dictionaries, use `|` (the right side wins when both have a key):

```python
defaults = {"theme": "light", "language": "en"}
mine = {"theme": "dark"}
print(defaults | mine)
```

```text
{'theme': 'dark', 'language': 'en'}
```

### The puzzle, answered

A comprehension runs its expression again for every key, so each key gets its **own** list:

```python
shared = dict.fromkeys(["asha", "ravi"], [])
shared["asha"].append("tea")
print(shared)
separate = {name: [] for name in ["asha", "ravi"]}
separate["asha"].append("tea")
print(separate)
```

```text
{'asha': ['tea'], 'ravi': ['tea']}
{'asha': ['tea'], 'ravi': []}
```

## What can be a key

Keys must be **hashable**, which in practice means they cannot be changed after they are created: strings, numbers and tuples (of hashable things) are fine. Lists, sets and dictionaries are not.

```python
grid = {(0, 0): "start", (2, 3): "goal"}
print(grid[(2, 3)])
```

```text
goal
```

```python
# raises
print(hash([1, 2]))
```

```text
TypeError: unhashable type: 'list'
```

`hash` is the function a dictionary uses to work out where to file a key, and a list refuses to have one. A dictionary files each key by a number worked out from its contents. If a key could change, it would end up in the wrong place and could never be found again. A tuple of coordinates makes a good key for a grid, a map or a game board.

## Which tool?

| You want to... | Use | Why |
|----------------|-----|-----|
| look something up by name | a `dict` | one step, not a scan |
| read a key that may be missing | `d.get(k, default)` | no `KeyError` |
| read a key that must exist | `d[k]` | a miss is a bug, and you hear about it |
| count things | `Counter(items)` | one line, `most_common(n)` included |
| group things | `defaultdict(list)` | the empty list is made for you |
| remove while looping | loop over `list(d)`, or build a new dict | the size cannot change under a loop |
| merge two dictionaries | `a \| b` | the right side wins |
| use a coordinate as a key | a tuple `(row, col)` | hashable |

## A recipe

For "count (or group) these items":

```mermaid
flowchart TD
    A["items"] --> B["counts = empty dict"]
    B --> C{"next item"}
    C --> D["key = what to count by"]
    D --> E["counts[key] = counts.get(key, 0) + 1"]
    E --> C
    C -- "no more" --> F["counts"]
```

For grouping, replace the `get` line with `groups.setdefault(key, []).append(item)`, or use `defaultdict(list)`.

```python
words = ["to", "be", "or", "not", "to", "be"]
counts = {}
for word in words:
    counts[word] = counts.get(word, 0) + 1
print(counts)
groups = {}
for word in words:
    groups.setdefault(len(word), []).append(word)
print(groups)
```

```text
{'to': 2, 'be': 2, 'or': 1, 'not': 1}
{2: ['to', 'be', 'or', 'to', 'be'], 3: ['not']}
```

`setdefault(key, [])` returns the list for the key, making it first if it is missing.

## Tricks and traps

### Reading creates keys in a defaultdict

```python
prices = {"tea": 2.5}
print(prices.get("coffee"), prices.get("coffee", 0), "coffee" in prices)

from collections import defaultdict
seen = defaultdict(list)
seen["a"]            # just looking...
print(dict(seen))    # ...created the key
```

```text
None 0 False
{'a': []}
```

`get` never adds a key. A `defaultdict` **does** add the key when you merely look at it.

### Changing the size while looping

```python
# raises
d = {"a": 1, "b": 2}
for key in d:
    if d[key] == 1:
        del d[key]
```

```text
RuntimeError: dictionary changed size during iteration
```

Safe ways to remove while looping: loop over a **copy of the keys** or build a new dictionary.

```python
d = {"a": 1, "b": 2, "c": 1}
for key in list(d):
    if d[key] == 1:
        del d[key]
print(d)

e = {"a": 1, "b": 2, "c": 1}
print({k: v for k, v in e.items() if v != 1})
```

```text
{'b': 2}
{'b': 2}
```

### Equal keys are one key

Keys must be hashable, and equal keys collapse into one (`1`, `1.0` and `True` are all "the same" key):

```python
print({1: "int", 1.0: "float", True: "bool"})
print({(1, 2): "tuple key works"})
```

```text
{1: 'bool'}
{(1, 2): 'tuple key works'}
```

```python
# raises
{[1, 2]: "list key"}
```

```text
TypeError: unhashable type: 'list'
```

### A copy that is not a copy

```python
original = {"tags": ["a"], "n": 1}
shallow = original.copy()
shallow["tags"].append("b")
shallow["n"] = 2
print(original)
```

```text
{'tags': ['a', 'b'], 'n': 1}
```

> [!tip]
> `.copy()` is **shallow**: the new dictionary shares the inner list. Use `copy.deepcopy` when values are themselves mutable and you need independence (see Module 06).

> [!pitfall]
> **Reading a missing key with brackets.** `counts[word] += 1` fails with a `KeyError` the first time a word appears, because there is nothing to add to yet. Use `counts.get(word, 0) + 1`, a `Counter`, or a `defaultdict(int)`.

> [!pitfall]
> **Looking something up by its value.** Dictionaries are built to go from key to value. To go the other way you have to check every entry, which is slow on a big dictionary. If you need both directions, keep a second, reversed dictionary.

## Real-world examples

- **A JSON response from a web API** is a dictionary of dictionaries and lists. `response["user"]["name"]` and `data.get("next_page")` are the two moves you make all day.
- **Configuration.** Settings are a dictionary, and `defaults | overrides` is how a program lets the user's file win over the built-in values.
- **A cache.** `if key in cache: return cache[key]` is a dictionary used as a memory of answers already worked out.
- **Counting events.** Page views per URL, errors per status code, words per document: all `Counter` or `counts.get(key, 0) + 1`.

## Practice

Try each one before you open the answer.

### 1. By hand

What does each line print? `{"a": 1, "b": 2}.get("c", 9)`, `list({"x": 1, "y": 2})`, `{"a": 1} | {"a": 2}`, `len({1: "a", 1.0: "b"})`, `"a" in {"a": 0}`.

<details>
<summary>Answer</summary>

```python
print({"a": 1, "b": 2}.get("c", 9))
print(list({"x": 1, "y": 2}))
print({"a": 1} | {"a": 2})
print(len({1: "a", 1.0: "b"}))
print("a" in {"a": 0})
```

```text
9
['x', 'y']
{'a': 2}
1
True
```

`get` with a default, the keys in order, the right side wins, `1` and `1.0` are one key, and `in` tests the key.

</details>

### 2. Word frequency

Count how often each word appears in `"to be or not to be"`, and print the words with a count of more than one.

<details>
<summary>Answer</summary>

```python
text = "to be or not to be"
counts = {}
for word in text.split():
    counts[word] = counts.get(word, 0) + 1

repeated = {word: n for word, n in counts.items() if n > 1}
print(counts)
print(repeated)
```

```text
{'to': 2, 'be': 2, 'or': 1, 'not': 1}
{'to': 2, 'be': 2}
```

</details>

### 3. Group by length

Group `["a", "to", "be", "the", "cat", "is"]` by word length, giving a dictionary from length to a list of words.

<details>
<summary>Answer</summary>

```python
from collections import defaultdict

words = ["a", "to", "be", "the", "cat", "is"]
by_length = defaultdict(list)
for word in words:
    by_length[len(word)].append(word)
print(dict(by_length))
```

```text
{1: ['a'], 2: ['to', 'be', 'is'], 3: ['the', 'cat']}
```

The keys here are numbers, not strings: any hashable value works.

</details>

### 4. Merge two shopping lists

Add up the quantities from two shopping lists, where an item on both lists has its quantities added.

<details>
<summary>Answer</summary>

```python
first = {"milk": 1, "eggs": 12, "bread": 1}
second = {"eggs": 6, "tea": 1, "milk": 2}

total = dict(first)
for item, quantity in second.items():
    total[item] = total.get(item, 0) + quantity
print(total)
```

```text
{'milk': 3, 'eggs': 18, 'bread': 1, 'tea': 1}
```

`dict(first)` makes a copy, so `first` is not changed. (Copies are the subject of Module 06.)

</details>

### 5. First non-repeating character

Find the first character in `"swiss"` that appears only once.

<details>
<summary>Answer</summary>

```python
word = "swiss"
counts = {}
for letter in word:
    counts[letter] = counts.get(letter, 0) + 1

answer = None
for letter in word:
    if counts[letter] == 1:
        answer = letter
        break
print(answer)
```

```text
w
```

Count every letter first, then walk the word in order and stop at the first letter whose count is 1. (`break` ends the loop early; it is part of Module 04.)

</details>

### 6. Find the bug

This should print `{'a': 2, 'b': 1}`, but it raises an error. What is wrong, and how do you fix it?

```python
# raises
counts = {}
for letter in "aba":
    counts[letter] += 1
print(counts)
```

```text
KeyError: 'a'
```

<details>
<summary>Answer</summary>

`counts[letter] += 1` reads the count first, and a letter that has not been seen has no count: `KeyError`. Start from 0 with `get`:

```python
counts = {}
for letter in "aba":
    counts[letter] = counts.get(letter, 0) + 1
print(counts)
```

```text
{'a': 2, 'b': 1}
```

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Word Frequencies](/practice/code/word-frequencies/):** count the words of a text, ignoring case and punctuation at the ends.
- **[Group Words by Length](/practice/code/group-words-by-length/):** a dictionary from length to the list of words of that length.
- **[Merge Shopping Lists](/practice/code/merge-shopping-lists/):** add the quantities of two lists without changing either.

## Project: a phone book and a word counter

Write a small program that:

1. keeps a phone book as a dictionary from name to number, and lets you add, change, delete and look up a name without crashing when it is missing,
2. prints the phone book sorted by name, one `name .... number` line each, with the dots filling the gap to a fixed width,
3. reads a paragraph and prints its ten most common words with a `Counter`,
4. groups the words of the paragraph by their first letter, and prints each letter with how many different words start with it.

A challenge: make a second dictionary that goes from number to name, and say what happens when two people share a number.

## Mini interview Q&A

> [!interview] "How does a dictionary find a value so fast?"
> It is a **hash table**: Python computes `hash(key)`, uses it to jump to a slot, and compares keys there. Average lookup, insert and delete are O(1) regardless of size. That is why keys must be hashable and why a dictionary beats a list scan for lookups.

> [!interview] "Are dictionaries ordered?"
> Yes: since Python 3.7 they preserve **insertion order** (guaranteed by the language). Updating an existing key keeps its position; deleting and re-adding moves it to the end. Equality ignores order: `{"a": 1, "b": 2} == {"b": 2, "a": 1}`.

> [!interview] "`d[key]`, `d.get(key)` or `try/except KeyError`?"
> `d[key]` when the key must exist (a `KeyError` is a bug signal). `d.get(key, default)` when absence is normal. `try/except KeyError` when the common path has the key and you want to avoid two lookups, or need to run other code on a miss.

> [!interview] "Count the words in a text. Then find the top three."
> `from collections import Counter; counts = Counter(text.split()); counts.most_common(3)`. Without the library: `counts[w] = counts.get(w, 0) + 1` in a loop, then `sorted(counts.items(), key=lambda kv: kv[1], reverse=True)[:3]`.

> [!interview] "How do you merge two dictionaries?"
> `merged = a | b` (3.9+) or `{**a, **b}`. If a key appears in both, the **right-hand** value wins. `a.update(b)` does the same but changes `a` in place.

## Quiz

1. What does `{"a": 1}["b"]` do?
   - A) Returns `None`
   - B) Returns `0`
   - C) Raises `KeyError`
   - D) Adds the key `"b"`
2. What does `"tea" in {"tea": 2.5}` test?
   - A) The keys
   - B) The values
   - C) Both
   - D) The first item only
3. How should you add one to a count that may not exist yet?
   - A) `counts[w] += 1`
   - B) `counts[w] = counts.get(w, 0) + 1`
   - C) `counts.add(w)`
   - D) `counts[w] = 1`
4. What is `len({1: "a", 1.0: "b", True: "c"})`?
   - A) 3
   - B) 2
   - C) 1
   - D) 0
5. Which can be a dictionary key?
   - A) `[1, 2]`
   - B) `{1, 2}`
   - C) `(1, 2)`
   - D) `{1: 2}`
6. After `d = dict.fromkeys(["x", "y"], [])` and `d["x"].append(1)`, what is `d`?
   - A) `{'x': [1], 'y': []}`
   - B) `{'x': [1], 'y': [1]}`
   - C) `{'x': 1, 'y': []}`
   - D) An error
7. What happens if you delete keys while looping directly over a dictionary?
   - A) It works normally
   - B) `RuntimeError: dictionary changed size during iteration`
   - C) The loop skips nothing
   - D) The dictionary is copied
8. What is `{"a": 1} | {"a": 2}`?
   - A) `{"a": 1}`
   - B) `{"a": 3}`
   - C) `{"a": 2}`
   - D) `{"a": [1, 2]}`

<details>
<summary>Show Answer Key</summary>

1. **C**: a missing key with brackets raises `KeyError`.
2. **A**: `in` tests the keys.
3. **B**: `get` supplies 0 for a new word.
4. **C**: the three keys are equal, so they are one key.
5. **C**: a tuple of numbers is hashable.
6. **B**: the one `[]` is shared by both keys.
7. **B**: the size cannot change under a loop.
8. **C**: the right-hand side wins.

</details>

For more practice, take the full quiz set [Dictionaries](/practice/quiz/python-dictionaries/) (16 questions).

## Glossary

- **Dictionary (`dict`):** a collection of `key: value` pairs, found by key.
- **Key:** the name used to find a value; it must be hashable.
- **Value:** what is stored under a key; it can be anything.
- **Hash:** a number worked out from a key's contents, used to find its slot.
- **Hashable:** cannot change after it is made, so it can be a key.
- **`Counter`:** a dictionary that counts items and returns 0 for a missing key.
- **`defaultdict`:** a dictionary that makes a starting value for a missing key.
- **Shallow copy:** a copy whose inner objects are still shared with the original.

## Cheat sheet

```text
Create     {"a": 1}  dict(a=1)  {k: v for ...}  dict(zip(keys, values))
Read       d[k] (KeyError)   d.get(k, default)   k in d   d.items() / keys() / values()
Change     d[k] = v   d.update(other)   d.pop(k, None)   del d[k]   d.setdefault(k, [])
Merge      a | b   {**a, **b}  (right side wins)
Count      collections.Counter(items).most_common(n)       Group  defaultdict(list)
Keys       hashable only: str, int, float, bool, tuple of hashables   (1 == 1.0 == True)
Order      insertion order (3.7+), equality ignores order
Traps      change size while looping -> loop over list(d) | .copy() is shallow
           fromkeys(keys, []) shares one list | defaultdict creates on read
```

## Check yourself

> [!check]
> - I can explain the difference between `d["x"]` and `d.get("x")`
> - I can add, change and remove a key
> - I can loop over a dictionary's keys, values and items
> - I can count items with `get`, or with `Counter`
> - I can group items into lists with a dictionary
> - I can say why a list cannot be a dictionary key and a tuple can

## Go deeper on the site

- [Decisions and loops](../04-decisions-and-loops/README.md): the next lesson, which makes the `for` loops here official
- [Names, references and mutability](../06-names-references-and-mutability/README.md): why `fromkeys(keys, [])` shares one list
- [Python refresher: topic guide](../README.md): the nine lessons together

## Further reading and sources

- [The Python Tutorial: Dictionaries](https://docs.python.org/3/tutorial/datastructures.html#dictionaries) - the language's own introduction.
- [Built-in Types: Mapping Types, dict](https://docs.python.org/3/library/stdtypes.html#mapping-types-dict) - every dictionary method and operator.
- [collections: Counter and defaultdict](https://docs.python.org/3/library/collections.html) - the two helpers used in this lesson.
- [TimeComplexity on the Python wiki](https://wiki.python.org/moin/TimeComplexity) - the cost of each operation on lists, sets and dicts.

## Next

Next: [Decisions and loops](../04-decisions-and-loops/README.md).
