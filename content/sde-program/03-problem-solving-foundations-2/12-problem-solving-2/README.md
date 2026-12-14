# Problem Solving 2

<!-- hero: recursion -->
**Track 03: Problem Solving Foundations 2 · Lecture 28 of 182 · Day 29** · Prerequisites: [Recursion 2](../07-recursion-2/README.md) (lecture 23): counting the calls of a recursion; [Subsets](../09-subsets/README.md) (lecture 25): take or leave, with an undo and a copy; [Subsequences](../10-subsequences/README.md) (lecture 26): cutting a branch that cannot succeed

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/03-problem-solving-foundations-2/12-problem-solving-2.pdf) (11 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Backtracking is take-or-leave with a check.** Choose, explore, undo, and record a **copy** when the answer is complete; cut a branch the moment it cannot be completed.
> 2. **A rule that always lets a string be finished wastes nothing.** The well-formed strings of 8 pairs of parentheses are 1,430, and the recursion makes 6,917 calls to find them, where the 65,536 strings of the right length are never built.
> 3. **Even with nothing to cut, it is still backtracking.** The keypad digits 79797979 spell 65,536 strings and every choice is allowed: the cost is the size of the answer.
> 4. **With repeated items, fix the order of equal copies.** `[1, 1, 2, 2, 3, 3]` has 90 different orderings, not 720, when an equal number whose earlier copy is still unused is skipped.
> 5. **Cut on the first sign that a branch is dead.** The palindrome cuts of `abcdefghijkl` take 13 calls where 2,048 sets of cuts exist, and 8 queens take 2,057 calls where 16,777,216 boards exist.

## Roadmap

Recursion taught the calls, and Subsets and Subsequences taught take-or-leave with an undo and a cut. This session is about the kind of problem they were for: **build every answer one choice at a time**, which is called **backtracking**. Wikipedia describes it as a class of algorithms that incrementally builds candidates to the solutions and abandons a candidate as soon as it determines that it cannot possibly be completed to a valid solution. That sentence is the whole lecture: a partial answer, a rule that says when it is hopeless, and the habit of going back.

There are five problems, each with its own choices. Generate the well-formed strings of n pairs of parentheses. List the strings that a phone keypad's digits can spell. List the different orderings of a list that has repeats. Cut a string into palindromes in every way. Count the ways to put n queens on a board so that none attacks another. The problem map sets no coding problem for this day, so all five are our own, as with the Problem Solving Session of Track 03. Each is checked, as in the last lecture, against the slow way of trying everything and filtering.

After this lecture you will be able to:

- name, for any backtracking problem, the choices, the complete answer, the rule that cuts, and what has to be undone
- write the choose, explore, undo recursion and record a copy of the answer when it is complete
- generate well-formed parentheses, keypad combinations, distinct orderings of a list with repeats and palindrome partitions
- count the placements of n queens that attack no one, and say why the search finishes
- compare the calls of a search with the candidates of try-everything-and-filter
- say when the size of the answer decides the cost, and when a formula makes listing unnecessary

> [!key] Backtracking builds each answer one choice at a time: choose, explore, undo, record a copy when the answer is complete, and stop a branch as soon as it cannot be completed. The cut is what separates it from trying everything: 8 pairs of parentheses take 6,917 calls instead of 65,536 strings, 8 queens take 2,057 calls instead of 16,777,216 boards, and when nothing can be cut, as for keypad letters, the cost is the size of the answer.

## A story: the seating plan

A host seats 8 guests in a row. (The host is made up, to show an idea.) Some pairs of guests must not sit next to each other. There are 8! = 40,320 orderings, and the first idea is to write them all out and cross out the bad ones. The second idea is to seat the guests **one at a time**, left to right, and to stop as soon as two guests who must not sit together are next to each other. A plan that starts with two rivals side by side is dropped on the spot, together with every one of the thousands of seatings that would have started the same way.

The second idea is backtracking. It builds the answer a choice at a time, it checks the rule at every step, and the check is what saves the work: one failed test removes a whole branch. It still finds exactly the seatings the first idea would have kept.

## The template: choose, explore, undo

Every problem of this lecture has the same four questions, and the answers are the whole design:

| Question | Parentheses | Keypad | Repeats | Palindromes | Queens |
|---|---|---|---|---|---|
| What is one choice? | `(` or `)` | a letter for the next digit | a number not yet used | where the next piece ends | a column in the next row |
| When is the answer complete? | 2n characters | every digit has a letter | every place is filled | the string is used up | every row has a queen |
| What makes a partial answer hopeless? | a `)` with nothing open | nothing | an equal copy out of order | a piece that is not a palindrome | a queen that is attacked |
| What must be undone? | nothing (a new string each time) | nothing | the number and its `used` mark | the piece | the queen |

Then the template is the same each time:

1. If the answer is complete, **record a copy** of it and return.
2. For each choice that is allowed: make it, **explore** (recurse), and **undo** it.

The check, "is this choice allowed", is where the cut is. The undo puts the shared list back as the caller had it, so that the next choice starts clean. And the copy is not optional: the list being built is the same list at every moment, so recording it itself stores one list again and again.

````carousel

```python
# The trap in every one of these: the list being built is changed and
# changed back, so what is recorded must be a COPY. Recording the list
# itself stores the same list again and again, and by the end it is empty.
def orderings(items, copy):
    found = []
    taken = []
    left = list(items)

    def build():
        if not left:
            found.append(list(taken) if copy else taken)
            return
        for i in range(len(left)):
            item = left.pop(i)
            taken.append(item)
            build()
            taken.pop()
            left.insert(i, item)

    build()
    return found


def show(lists):
    return " ".join("[" + ", ".join(map(str, l)) + "]" for l in lists)


print("with a copy:   ", show(orderings([1, 2, 3], True)))
print("without a copy:", show(orderings([1, 2, 3], False)))
```

```text
with a copy:    [1, 2, 3] [1, 3, 2] [2, 1, 3] [2, 3, 1] [3, 1, 2] [3, 2, 1]
without a copy: [] [] [] [] [] []
```

<!-- slide -->

```javascript
// The trap in every one of these: the list being built is changed and
// changed back, so what is recorded must be a COPY. Recording the list
// itself stores the same list again and again, and by the end it is empty.
function orderings(items, copy) {
  const found = [];
  const taken = [];
  const left = [...items];
  function build() {
    if (left.length === 0) {
      found.push(copy ? [...taken] : taken);
      return;
    }
    for (let i = 0; i < left.length; i++) {
      const [item] = left.splice(i, 1);
      taken.push(item);
      build();
      taken.pop();
      left.splice(i, 0, item);
    }
  }
  build();
  return found;
}

const one = (l) => "[" + l.join(", ") + "]";
const show = (lists) => lists.map(one).join(" ");
console.log("with a copy:   ", show(orderings([1, 2, 3], true)));
console.log("without a copy:", show(orderings([1, 2, 3], false)));
```

```text
with a copy:    [1, 2, 3] [1, 3, 2] [2, 1, 3] [2, 3, 1] [3, 1, 2] [3, 2, 1]
without a copy: [] [] [] [] [] []
```

````

The first line is the six orderings of 1, 2, 3 recorded with a copy. The second is the same search with no copy, and it records six empty lists: all six entries are the one list `taken`, which the undo has emptied by the time the search ends. This is the single most common bug in this kind of code, and you saw it in the lecture on subsets.

## Problem 1: Generate Parentheses

**The problem.** List every well-formed string made of n pairs of parentheses, in dictionary order with `(` before `)`. A string is well-formed when every `)` closes an earlier `(` and every `(` gets closed. Wikipedia's article on Catalan numbers says that they count exactly these: the expressions that contain n pairs of parentheses which are correctly matched, with the values 1, 1, 2, 5, 14, 42, 132, 429, 1,430 for n from 0 to 8.

**By hand.** For n = 3 there are 5: `((()))`, `(()())`, `(())()`, `()(())`, `()()()`. `())(()` has the right number of each, but its third character closes a parenthesis that was never opened.

**Slow.** Write all 2²ⁿ = 4ⁿ strings of `(` and `)` and keep the well-formed ones: 65,536 strings for n = 8, of which 1,430 are kept.

**What the choices are.** Build the string from the left, one character at a time. Two rules say what may be added. A `(` may be added while fewer than n have been used. A `)` may be added only while it closes an open one, that is, while the closes used are fewer than the opens used. A string built by these two rules can **always be finished**, so no branch is ever started and then found to be hopeless later: every call that is made leads to at least one answer.

````carousel

```python
from itertools import product


# All well-formed strings of n pairs of parentheses, built one character at
# a time. An opening parenthesis may be added while fewer than n have been
# used. A closing one may be added only while it closes an open one: while
# the closes used are fewer than the opens used. A string built by those
# two rules can always be finished, so no branch is wasted.
def parentheses(n):
    found = []
    calls = 0

    def build(text, opens, closes):
        nonlocal calls
        calls += 1
        if len(text) == 2 * n:
            found.append(text)
            return
        if opens < n:
            build(text + "(", opens + 1, closes)
        if closes < opens:
            build(text + ")", opens, closes + 1)

    build("", 0, 0)
    return found, calls


# The slow way: try every string of 2n characters and keep the well-formed.
def is_well_formed(text):
    depth = 0
    for ch in text:
        depth += 1 if ch == "(" else -1
        if depth < 0:
            return False
    return depth == 0


def slow(n):
    return [s for s in map("".join, product("()", repeat=2 * n))
            if is_well_formed(s)]


print(*parentheses(3)[0])
print("n  well-formed   calls  all strings")
for n in range(1, 9):
    found, calls = parentheses(n)
    print(f"{n}  {len(found):11,d}  {calls:6,d}  {4 ** n:10,d}")

wrong = sum(parentheses(n)[0] != slow(n) for n in range(1, 7))
print("n = 1 to 6 against trying every string:", wrong, "different")
```

```text
((())) (()()) (())() ()(()) ()()()
n  well-formed   calls  all strings
1            1       3           4
2            2       8          16
3            5      22          64
4           14      64         256
5           42     196       1,024
6          132     625       4,096
7          429   2,055      16,384
8        1,430   6,917      65,536
n = 1 to 6 against trying every string: 0 different
```

<!-- slide -->

```javascript
// All well-formed strings of n pairs of parentheses, built one character at
// a time. An opening parenthesis may be added while fewer than n have been
// used. A closing one may be added only while it closes an open one: while
// the closes used are fewer than the opens used. A string built by those
// two rules can always be finished, so no branch is wasted.
function parentheses(n) {
  const found = [];
  let calls = 0;
  function build(text, opens, closes) {
    calls++;
    if (text.length === 2 * n) {
      found.push(text);
      return;
    }
    if (opens < n) build(text + "(", opens + 1, closes);
    if (closes < opens) build(text + ")", opens, closes + 1);
  }
  build("", 0, 0);
  return [found, calls];
}

// The slow way: try every string of 2n characters and keep the well-formed.
function isWellFormed(text) {
  let depth = 0;
  for (const ch of text) {
    depth += ch === "(" ? 1 : -1;
    if (depth < 0) return false;
  }
  return depth === 0;
}

function slow(n) {
  let level = [""];
  for (let k = 0; k < 2 * n; k++) {
    level = level.flatMap((s) => [s + "(", s + ")"]);
  }
  return level.filter(isWellFormed);
}

console.log(...parentheses(3)[0]);
console.log("n  well-formed   calls  all strings");
const pad = (x, width) => x.toLocaleString("en-US").padStart(width);
for (let n = 1; n <= 8; n++) {
  const [found, calls] = parentheses(n);
  const wide = [11, 6, 10];
  const row = [found.length, calls, 4 ** n].map((x, i) => pad(x, wide[i]));
  console.log(`${n}  ${row.join("  ")}`);
}

let wrong = 0;
for (let n = 1; n <= 6; n++) {
  if (parentheses(n)[0].join() !== slow(n).join()) wrong++;
}
console.log("n = 1 to 6 against trying every string:", wrong, "different");
```

```text
((())) (()()) (())() ()(()) ()()()
n  well-formed   calls  all strings
1            1       3           4
2            2       8          16
3            5      22          64
4           14      64         256
5           42     196       1,024
6          132     625       4,096
7          429   2,055      16,384
8        1,430   6,917      65,536
n = 1 to 6 against trying every string: 0 different
```

````

The first line is the five strings for n = 3, in order: the recursion adds `(` before `)`, and `(` comes first in dictionary order, so no sorting is needed. The table shows how little work is done. For n = 8 there are 1,430 well-formed strings, the recursion makes 6,917 calls, and the 65,536 strings of the right length are never built. The counts are the Catalan numbers, and a closed form is C(2n, n) / (n + 1): C(16, 8) / 9 = 12,870 / 9 = 1,430. The check is the last line: for n from 1 to 6 the recursion and the filter over all strings give the same list.

**The traps.** Allowing `)` whenever the closes are fewer than n builds `())(`. Writing the `)` branch before the `(` branch lists the right strings in the wrong order. And note that the work is at least the size of the answer: 1,430 strings of 16 characters are 22,880 characters to write.

## Problem 2: Letter Combinations of a Phone Number

**The problem.** On a phone keypad `2` is `abc`, `3` is `def`, `4` is `ghi`, `5` is `jkl`, `6` is `mno`, `7` is `pqrs`, `8` is `tuv` and `9` is `wxyz`. List every string that a string of digits could spell, one letter for each digit, in order.

**By hand.** `23` gives 3 × 3 = 9 strings: `ad ae af bd be bf cd ce cf`.

**The choices.** Decide the letter for digit 0, then for digit 1, and so on. Every letter of the key is allowed at every step, so **nothing is cut**. This is the simplest backtracking problem, and a good one for getting the recursion right before the rules arrive: with no cut, the number of strings is the product of the numbers of letters, and the number of calls is the sum of the sizes of the levels.

````carousel

```python
# Letter combinations of a phone keypad: each digit stands for some
# letters, and a combination takes one letter for each digit, in order.
# Decide the letter for digit 0, then for digit 1, and so on: a choice for
# each digit, with every choice allowed, so nothing needs cutting.
KEYS = {"2": "abc", "3": "def", "4": "ghi", "5": "jkl", "6": "mno",
        "7": "pqrs", "8": "tuv", "9": "wxyz"}


def combinations_of(digits):
    if not digits:
        return []
    found = []

    def build(i, text):
        if i == len(digits):
            found.append(text)
            return
        for letter in KEYS[digits[i]]:
            build(i + 1, text + letter)

    build(0, "")
    return found


# The same list another way: grow the whole list one digit at a time.
def by_levels(digits):
    if not digits:
        return []
    words = [""]
    for digit in digits:
        words = [w + letter for w in words for letter in KEYS[digit]]
    return words


print(*combinations_of("23"))
seven_nine = combinations_of("79")
print(len(seven_nine), "for 79, in order:", *seven_nine)

wrong = 0
total = 0
level = [""]
for size in range(5):
    for digits in level:
        total += 1
        wrong += combinations_of(digits) != by_levels(digits)
    level = [d + c for d in level for c in "2379"]
print(f"{total} digit strings over 2379,", wrong, "differ from the levels")

for digits in ["2", "22", "2222", "7777", "79797979"]:
    print(f"{digits}: {len(combinations_of(digits)):,} combinations")
```

```text
ad ae af bd be bf cd ce cf
16 for 79, in order: pw px py pz qw qx qy qz rw rx ry rz sw sx sy sz
341 digit strings over 2379, 0 differ from the levels
2: 3 combinations
22: 9 combinations
2222: 81 combinations
7777: 256 combinations
79797979: 65,536 combinations
```

<!-- slide -->

```javascript
// Letter combinations of a phone keypad: each digit stands for some
// letters, and a combination takes one letter for each digit, in order.
// Decide the letter for digit 0, then for digit 1, and so on: a choice for
// each digit, with every choice allowed, so nothing needs cutting.
const KEYS = { 2: "abc", 3: "def", 4: "ghi", 5: "jkl", 6: "mno", 7: "pqrs",
  8: "tuv", 9: "wxyz" };

function combinationsOf(digits) {
  if (!digits) return [];
  const found = [];
  function build(i, text) {
    if (i === digits.length) {
      found.push(text);
      return;
    }
    for (const letter of KEYS[digits[i]]) build(i + 1, text + letter);
  }
  build(0, "");
  return found;
}

// The same list another way: grow the whole list one digit at a time.
function byLevels(digits) {
  if (!digits) return [];
  let words = [""];
  for (const digit of digits) {
    const letters = [...KEYS[digit]];
    words = words.flatMap((w) => letters.map((letter) => w + letter));
  }
  return words;
}

console.log(...combinationsOf("23"));
const sevenNine = combinationsOf("79");
console.log(sevenNine.length, "for 79, in order:", ...sevenNine);

let wrong = 0;
let total = 0;
let level = [""];
for (let size = 0; size < 5; size++) {
  for (const digits of level) {
    total++;
    if (combinationsOf(digits).join() !== byLevels(digits).join()) wrong++;
  }
  level = level.flatMap((d) => [..."2379"].map((c) => d + c));
}
console.log(`${total} digit strings over 2379,`, wrong,
  "differ from the levels");

for (const digits of ["2", "22", "2222", "7777", "79797979"]) {
  const count = combinationsOf(digits).length.toLocaleString("en-US");
  console.log(`${digits}: ${count} combinations`);
}
```

```text
ad ae af bd be bf cd ce cf
16 for 79, in order: pw px py pz qw qx qy qz rw rx ry rz sw sx sy sz
341 digit strings over 2379, 0 differ from the levels
2: 3 combinations
22: 9 combinations
2222: 81 combinations
7777: 256 combinations
79797979: 65,536 combinations
```

````

The first line is `23`, in order. For `79` there are 4 × 4 = 16 strings, `pw` first and `sz` last. The check is the third line: for all 341 digit strings of up to four digits over `2`, `3`, `7` and `9`, the recursion gives the same list as another way to the same answer: growing the whole list one digit at a time, with no recursion. The last lines show how the answer grows: 3, 9, 81 for one, two and four digits of `2`, 256 for four sevens, and 65,536 for eight digits from `7` and `9`. For those eight digits the recursion makes (4⁹ − 1) / 3 = 87,381 calls, one for each node of a tree with 4 branches and 8 levels. With nothing to cut, **the cost is the size of the answer**, and no cleverness removes it.

**The empty input.** With no digits there is nothing to spell, and the answer is `[]`, not a list with one empty string. The recursion would return the empty string if it were started with nothing to decide, so the case is handled first.

## Problem 3: Unique Permutations

**The problem.** List every different ordering of a list that may have repeated numbers, in dictionary order. `[1, 1, 2]` has 3! = 6 orderings of its three places but only 3 different lists, because the two ones can swap and nobody can tell.

**The choices.** Fill the places one at a time with a number that has not been used yet, using a list `used`. With repeats this lists the same ordering more than once: the first 1 in place 0 and the second 1 in place 0 give the same lists afterwards. **Fix the order of the equal copies.** Sort the numbers so that equal ones are side by side, and let a number go into a place only if its equal neighbour just before it in the sorted list has been used already. The earlier copy always goes first, and every ordering is listed once.

````carousel

```python
from itertools import permutations


# Every different ordering of a list that has repeated items, in order.
# Sort the items, and fill the places one at a time with an item not used
# yet. To avoid the same ordering twice, an item may not go in a place if an
# equal item just before it in the sorted list is unused: the earlier copy
# goes first, always.
def unique_permutations(items):
    items = sorted(items)
    n = len(items)
    used = [False] * n
    taken = []
    found = []

    def build():
        if len(taken) == n:
            found.append(list(taken))
            return
        for i in range(n):
            if used[i]:
                continue
            if i > 0 and items[i] == items[i - 1] and not used[i - 1]:
                continue
            used[i] = True
            taken.append(items[i])
            build()
            taken.pop()
            used[i] = False

    build()
    return found


def show(lists):
    return " | ".join(" ".join(map(str, p)) for p in lists)


print(show(unique_permutations([1, 1, 2])))
print(show(unique_permutations([2, 1, 2, 1])))
for items in [[1, 1, 1, 1, 1], [1, 2, 3, 4, 5], [1, 1, 2, 2, 3]]:
    print(items, len(unique_permutations(items)))

# The slow way: all n! orderings, with the repeats taken out.
wrong = 0
total = 0
level = [[]]
for size in range(6):
    for items in level:
        total += 1
        slow = sorted(set(permutations(items)))
        wrong += [tuple(p) for p in unique_permutations(items)] != slow
    level = [items + [x] for items in level for x in (1, 2, 3)]
print(f"{total} lists of 1, 2, 3 against all orderings,", wrong, "wrong")
```

```text
1 1 2 | 1 2 1 | 2 1 1
1 1 2 2 | 1 2 1 2 | 1 2 2 1 | 2 1 1 2 | 2 1 2 1 | 2 2 1 1
[1, 1, 1, 1, 1] 1
[1, 2, 3, 4, 5] 120
[1, 1, 2, 2, 3] 30
364 lists of 1, 2, 3 against all orderings, 0 wrong
```

<!-- slide -->

```javascript
// Every different ordering of a list that has repeated items, in order.
// Sort the items, and fill the places one at a time with an item not used
// yet. To avoid the same ordering twice, an item may not go in a place if
// an equal item just before it in the sorted list is unused: the earlier
// copy goes first, always.
function uniquePermutations(list) {
  const items = [...list].sort((a, b) => a - b);
  const n = items.length;
  const used = new Array(n).fill(false);
  const taken = [];
  const found = [];
  function build() {
    if (taken.length === n) {
      found.push([...taken]);
      return;
    }
    for (let i = 0; i < n; i++) {
      if (used[i]) continue;
      if (i > 0 && items[i] === items[i - 1] && !used[i - 1]) continue;
      used[i] = true;
      taken.push(items[i]);
      build();
      taken.pop();
      used[i] = false;
    }
  }
  build();
  return found;
}

const show = (lists) => lists.map((p) => p.join(" ")).join(" | ");

console.log(show(uniquePermutations([1, 1, 2])));
console.log(show(uniquePermutations([2, 1, 2, 1])));
for (const items of [[1, 1, 1, 1, 1], [1, 2, 3, 4, 5], [1, 1, 2, 2, 3]]) {
  const count = uniquePermutations(items).length;
  console.log("[" + items.join(", ") + "]", count);
}

// The slow way: all n! orderings, with the repeats taken out.
function allOrderings(items) {
  if (items.length === 0) return [[]];
  return items.flatMap((x, i) => {
    const others = [...items.slice(0, i), ...items.slice(i + 1)];
    return allOrderings(others).map((rest) => [x, ...rest]);
  });
}

let wrong = 0;
let total = 0;
let level = [[]];
for (let size = 0; size < 6; size++) {
  for (const items of level) {
    total++;
    const words = (lists) => lists.map((p) => p.join(" "));
    const slow = [...new Set(words(allOrderings(items)))].sort();
    const fast = words(uniquePermutations(items)).sort();
    if (slow.join("|") !== fast.join("|")) wrong++;
  }
  level = level.flatMap((items) => [1, 2, 3].map((x) => [...items, x]));
}
console.log(`${total} lists of 1, 2, 3 against all orderings,`, wrong,
  "wrong");
```

```text
1 1 2 | 1 2 1 | 2 1 1
1 1 2 2 | 1 2 1 2 | 1 2 2 1 | 2 1 1 2 | 2 1 2 1 | 2 2 1 1
[1, 1, 1, 1, 1] 1
[1, 2, 3, 4, 5] 120
[1, 1, 2, 2, 3] 30
364 lists of 1, 2, 3 against all orderings, 0 wrong
```

````

The first two lines are the lists for `[1, 1, 2]` and `[2, 1, 2, 1]`, in dictionary order: 3 and 6 of them. The counts that follow come from a formula: the number of different orderings is n! divided by the product of c! for each number that appears c times. All five ones give 5! / 5! = 1, five different numbers give 120, and `[1, 1, 2, 2, 3]` gives 5! / (2! × 2!) = 30. The check is the last line: for the 364 lists of up to five numbers over 1, 2 and 3, the search gives the same list as taking all n! orderings and removing the repeats.

**One more way to see the rule.** The skip is a cut: it removes a branch that is a repeat of one already explored. The list `[1, 1, 2, 2, 3, 3]` has 90 different orderings, where 6! = 720 orderings of the places would be written without the rule, and the search makes 271 calls to find them.

**The trap.** The skip must look at `used[i - 1]`, not just at the equal neighbour. A version that skips every number equal to its neighbour loses orderings, because the second copy must still be usable once the first is in place. (The opposite test, skip when the neighbour **is** used, gives the right lists too, by using equal numbers in reverse order, but it makes 550 calls for the same list instead of 271: the extra ones are dead ends.)

## Problem 4: Palindrome Partitioning

**The problem.** List every way to cut a string into pieces that are all palindromes (they read the same backwards). The pieces, joined, give the string again.

**By hand.** `aab` can be cut as `a|a|b` and as `aa|b`; `a|ab` and `aab` are not allowed, because `ab` and `aab` are not palindromes. `aba` gives `a|b|a` and `aba`.

**Slow.** A string of n letters has n − 1 places where a cut may be made or not: 2ⁿ⁻¹ sets of cuts. Try each, and keep the ones whose pieces are all palindromes. 2,048 for 12 letters.

**The choices.** Choose where the next piece ends. From the position `start`, try each end from `start + 1` to the end of the string, look at the piece, and **go on only if it is a palindrome**. A piece that is not a palindrome can never be part of an answer, so no branch is started from it.

````carousel

```python
# Every way to cut a string into pieces that are all palindromes. Choose
# where the next piece ends: from `start`, try each end, and go on only if
# the piece is a palindrome. A branch that cuts a piece that is not a
# palindrome is never started.
def palindrome_partitions(s):
    found = []
    calls = 0

    def build(start, pieces):
        nonlocal calls
        calls += 1
        if start == len(s):
            found.append(list(pieces))
            return
        for end in range(start + 1, len(s) + 1):
            piece = s[start:end]
            if piece == piece[::-1]:
                pieces.append(piece)
                build(end, pieces)
                pieces.pop()

    build(0, [])
    return found, calls


# The slow way: every set of cuts (2**(n - 1) of them), keeping the ones
# whose pieces are all palindromes.
def slow(s):
    n = len(s)
    found = []
    for mask in range(1 << (n - 1)):
        pieces = []
        start = 0
        for i in range(1, n + 1):
            if i == n or mask >> (i - 1) & 1:
                pieces.append(s[start:i])
                start = i
        if all(p == p[::-1] for p in pieces):
            found.append(pieces)
    return found


def show(parts):
    return " ".join("|".join(p) for p in parts)


for s in ["aab", "aba", "aaaa", "abcd"]:
    found, calls = palindrome_partitions(s)
    print(f"{s}: partitions {len(found)}, calls {calls}:", show(found))
print("a string of 12 letters has", 2 ** 11, "sets of cuts")
for s in ["aaaaaaaaaaaa", "abcdefghijkl", "abacabacabac"]:
    found, calls = palindrome_partitions(s)
    print(f"{s}: partitions {len(found):,}, calls {calls:,}")

wrong = 0
total = 0
level = [""]
for size in range(1, 8):
    level = [w + c for w in level for c in "ab"] if size > 1 else ["a", "b"]
    for s in level:
        total += 1
        wrong += sorted(palindrome_partitions(s)[0]) != sorted(slow(s))
print(f"{total} strings over a, b, every set of cuts:", wrong, "different")
```

```text
aab: partitions 2, calls 6: a|a|b aa|b
aba: partitions 2, calls 5: a|b|a aba
aaaa: partitions 8, calls 16: a|a|a|a a|a|aa a|aa|a a|aaa aa|a|a aa|aa aaa|a aaaa
abcd: partitions 1, calls 5: a|b|c|d
a string of 12 letters has 2048 sets of cuts
aaaaaaaaaaaa: partitions 2,048, calls 4,096
abcdefghijkl: partitions 1, calls 13
abacabacabac: partitions 39, calls 131
254 strings over a, b, every set of cuts: 0 different
```

<!-- slide -->

```javascript
// Every way to cut a string into pieces that are all palindromes. Choose
// where the next piece ends: from `start`, try each end, and go on only if
// the piece is a palindrome. A branch that cuts a piece that is not a
// palindrome is never started.
const isPalindrome = (p) => p === [...p].reverse().join("");

function palindromePartitions(s) {
  const found = [];
  let calls = 0;
  function build(start, pieces) {
    calls++;
    if (start === s.length) {
      found.push([...pieces]);
      return;
    }
    for (let end = start + 1; end <= s.length; end++) {
      const piece = s.slice(start, end);
      if (isPalindrome(piece)) {
        pieces.push(piece);
        build(end, pieces);
        pieces.pop();
      }
    }
  }
  build(0, []);
  return [found, calls];
}

// The slow way: every set of cuts (2**(n - 1) of them), keeping the ones
// whose pieces are all palindromes.
function slow(s) {
  const n = s.length;
  const found = [];
  for (let mask = 0; mask < 2 ** (n - 1); mask++) {
    const pieces = [];
    let start = 0;
    for (let i = 1; i <= n; i++) {
      if (i === n || (mask >> (i - 1)) & 1) {
        pieces.push(s.slice(start, i));
        start = i;
      }
    }
    if (pieces.every(isPalindrome)) found.push(pieces);
  }
  return found;
}

const show = (parts) => parts.map((p) => p.join("|")).join(" ");

for (const s of ["aab", "aba", "aaaa", "abcd"]) {
  const [found, calls] = palindromePartitions(s);
  const head = `${s}: partitions ${found.length}, calls ${calls}:`;
  console.log(head, show(found));
}
console.log("a string of 12 letters has", 2 ** 11, "sets of cuts");
for (const s of ["aaaaaaaaaaaa", "abcdefghijkl", "abacabacabac"]) {
  const [found, calls] = palindromePartitions(s);
  const fmt = (v) => v.toLocaleString("en-US");
  console.log(`${s}: partitions ${fmt(found.length)}, calls ${fmt(calls)}`);
}

let wrong = 0;
let total = 0;
let level = [""];
for (let size = 1; size < 8; size++) {
  level = size > 1 ? level.flatMap((w) => [w + "a", w + "b"]) : ["a", "b"];
  for (const s of level) {
    total++;
    const fast = palindromePartitions(s)[0].map((p) => p.join("|")).sort();
    const other = slow(s).map((p) => p.join("|")).sort();
    if (fast.join(" ") !== other.join(" ")) wrong++;
  }
}
console.log(`${total} strings over a, b, every set of cuts:`, wrong,
  "different");
```

```text
aab: partitions 2, calls 6: a|a|b aa|b
aba: partitions 2, calls 5: a|b|a aba
aaaa: partitions 8, calls 16: a|a|a|a a|a|aa a|aa|a a|aaa aa|a|a aa|aa aaa|a aaaa
abcd: partitions 1, calls 5: a|b|c|d
a string of 12 letters has 2048 sets of cuts
aaaaaaaaaaaa: partitions 2,048, calls 4,096
abcdefghijkl: partitions 1, calls 13
abacabacabac: partitions 39, calls 131
254 strings over a, b, every set of cuts: 0 different
```

````

For `aab` there are two ways, found in 6 calls, and for `aba` two ways in 5. The shorter first piece always comes first, because the ends are tried in increasing order. The string `aaaa` has all 8 possible ways, 2³, since every piece of `a` letters is a palindrome. A string with no palindrome longer than one letter, such as `abcd`, has exactly one way and the search makes 5 calls. For 12 letters the table is more striking: `aaaaaaaaaaaa` has all 2,048 ways and the search makes 4,096 calls, `abcdefghijkl` has 1 way and costs **13** calls where there are 2,048 sets of cuts to try, and `abacabacabac` has 39 ways in 131 calls. The check is the last line: all 254 strings over `a` and `b` of up to 7 letters, against trying every set of cuts, with no difference.

**The cost of the test.** Checking whether a piece is a palindrome costs its length, so the total is a little more than the number of calls; for longer strings you would precompute which pieces are palindromes, which is the next step in the lectures on dynamic programming.

## Problem 5: Count the Queens

**The problem.** A queen attacks every square in her row, in her column and on both her diagonals. In how many ways can n queens be put on an n by n board so that no two attack each other? Wikipedia's article on the eight queens puzzle says there are 92 solutions on the 8 by 8 board, or 12 if rotations and reflections are counted as one, and calls it a classic example for a recursive algorithm.

**The choices.** Two queens in a row attack each other, so every row has exactly one queen, and the only choice is **which column**. Put the queens one row at a time, from the top, and for each row try the columns from the left. A square is **safe** if no queen already placed is in its column, or on a diagonal: a queen at row r2 and column c2 and a square at row r and column c are on a diagonal when |c − c2| = r − r2. Do not start a branch from a square that is not safe.

<!-- play: queens-search -->
````carousel

```python
from itertools import permutations


# Put n queens on an n by n board so that no two attack each other: no two
# in a row, in a column or on a diagonal. Place one queen in each row, from
# the top. For the queen of row r try every column c, and go on only if no
# queen already placed is in column c or on a diagonal of (r, c). cols[r] is
# the column of the queen of row r.
def queens(n):
    solutions = []
    nodes = 0
    cols = []

    def safe(r, c):
        return all(c != c2 and abs(c - c2) != r - r2
                   for r2, c2 in enumerate(cols))

    def place(r):
        nonlocal nodes
        nodes += 1
        if r == n:
            solutions.append(list(cols))
            return
        for c in range(n):
            if safe(r, c):
                cols.append(c)
                place(r + 1)
                cols.pop()

    place(0)
    return solutions, nodes


# The slow way: every ordering of the columns puts one queen in each row
# and each column, so only the diagonals are left to check.
def slow(n):
    return [list(p) for p in permutations(range(n))
            if all(abs(p[i] - p[j]) != j - i
                   for i in range(n) for j in range(i + 1, n))]


print("n  solutions   nodes  n**n boards  n! orderings")
for n in range(1, 9):
    found, nodes = queens(n)
    factorial = 1
    for k in range(2, n + 1):
        factorial *= k
    print(f"{n}  {len(found):9d}  {nodes:6,d}  {n ** n:11,d}", end="")
    print(f"  {factorial:12,d}")

for board in queens(4)[0]:
    for col in board:
        print("".join("Q" if c == col else "." for c in range(4)))
    print()

wrong = sum(queens(n)[0] != slow(n) for n in range(1, 8))
print("n = 1 to 7 against all orderings:", wrong, "different")
```

```text
n  solutions   nodes  n**n boards  n! orderings
1          1       2            1             1
2          0       3            4             2
3          0       6           27             6
4          2      17          256            24
5         10      54        3,125           120
6          4     153       46,656           720
7         40     552      823,543         5,040
8         92   2,057   16,777,216        40,320
.Q..
...Q
Q...
..Q.

..Q.
Q...
...Q
.Q..

n = 1 to 7 against all orderings: 0 different
```

<!-- slide -->

```javascript
// Put n queens on an n by n board so that no two attack each other: no two
// in a row, in a column or on a diagonal. Place one queen in each row, from
// the top. For the queen of row r try every column c, and go on only if no
// queen already placed is in column c or on a diagonal of (r, c). cols[r]
// is the column of the queen of row r.
function queens(n) {
  const solutions = [];
  let nodes = 0;
  const cols = [];
  const safe = (r, c) =>
    cols.every((c2, r2) => c !== c2 && Math.abs(c - c2) !== r - r2);
  function place(r) {
    nodes++;
    if (r === n) {
      solutions.push([...cols]);
      return;
    }
    for (let c = 0; c < n; c++) {
      if (safe(r, c)) {
        cols.push(c);
        place(r + 1);
        cols.pop();
      }
    }
  }
  place(0);
  return [solutions, nodes];
}

// The slow way: every ordering of the columns puts one queen in each row
// and each column, so only the diagonals are left to check.
function orderings(items) {
  if (items.length === 0) return [[]];
  return items.flatMap((x, i) => {
    const others = [...items.slice(0, i), ...items.slice(i + 1)];
    return orderings(others).map((rest) => [x, ...rest]);
  });
}

function slow(n) {
  const columns = Array.from({ length: n }, (_, i) => i);
  return orderings(columns).filter((p) => p.every((pi, i) =>
    p.slice(i + 1).every((pj, k) => Math.abs(pi - pj) !== k + 1)));
}

const fmt = (v, width) => v.toLocaleString("en-US").padStart(width);
console.log("n  solutions   nodes  n**n boards  n! orderings");
for (let n = 1; n <= 8; n++) {
  const [found, nodes] = queens(n);
  let factorial = 1;
  for (let k = 2; k <= n; k++) factorial *= k;
  const cells = [fmt(found.length, 9), fmt(nodes, 6), fmt(n ** n, 11),
    fmt(factorial, 12)];
  console.log(`${n}  ${cells.join("  ")}`);
}

for (const board of queens(4)[0]) {
  for (const col of board) {
    console.log([0, 1, 2, 3].map((c) => (c === col ? "Q" : ".")).join(""));
  }
  console.log();
}

let wrong = 0;
for (let n = 1; n <= 7; n++) {
  if (queens(n)[0].join("|") !== slow(n).join("|")) wrong++;
}
console.log("n = 1 to 7 against all orderings:", wrong, "different");
```

```text
n  solutions   nodes  n**n boards  n! orderings
1          1       2            1             1
2          0       3            4             2
3          0       6           27             6
4          2      17          256            24
5         10      54        3,125           120
6          4     153       46,656           720
7         40     552      823,543         5,040
8         92   2,057   16,777,216        40,320
.Q..
...Q
Q...
..Q.

..Q.
Q...
...Q
.Q..

n = 1 to 7 against all orderings: 0 different
```

````

The table has one row for each size of board. The solutions are 1, 0, 0, 2, 10, 4, 40 and 92. The **nodes** column counts the calls of the search: 17 for a board of 4, 153 for 6 and 2,057 for 8. Next to it, the number of ways to choose a column for each row is n to the power n, 16,777,216 for n = 8, and the number of ways to choose a different column for each row (the orderings of the columns) is n! = 40,320. The search with its cut looks at 2,057 nodes. The two boards for n = 4 are drawn: queens in the columns 2, 4, 1, 3 and in 3, 1, 4, 2, counting from the left, mirror images of each other. The check is the last line: for n from 1 to 7 the search finds the same solutions as taking every ordering of the columns and checking the diagonals.

**Dead ends.** On a board of 4, a queen in the top left corner leads nowhere: the second row can take column 3 or 4, and each of those leaves a row with no safe square a step or two later (the exercises work it out). A row with no safe square at all is a dead end, and the search goes back to move the queen of the row before it.

## When the size of the answer is the cost

The calls of these searches are not all of the story. Writing out the answer costs its size, and for some problems that is what dominates.

| Problem | Answers | Calls | Slow way's candidates |
|---|---|---|---|
| Parentheses, n = 8 | 1,430 | 6,917 | 65,536 strings |
| Keypad, eight digits from 7 and 9 | 65,536 | 87,381 | 65,536 (nothing to cut) |
| Orderings of `[1, 1, 2, 2, 3, 3]` | 90 | 271 | 720 orderings of the places |
| Palindromes, `abcdefghijkl` | 1 | 13 | 2,048 sets of cuts |
| Queens, n = 8 | 92 | 2,057 | 16,777,216 boards, or 40,320 orderings |

Where the cut can happen early, the calls are far fewer than the candidates. Where it cannot (the keypad), the work is the size of the answer. Wikipedia's article on backtracking says as much: pruning works best when the rejection test fires close to the root, and if it never fires the search is equivalent to brute force.

**Counting is cheaper than listing.** If the question is only **how many**, a formula may exist and no search is needed: Catalan numbers for parentheses, n! divided by the product of the repeats' factorials for orderings, 2ⁿ⁻¹ for the cuts of a string of one letter, a product of the key sizes for the keypad. Queens has no simple formula, so the search counts them. Ask whether the problem wants the list or the count before you write the recursion.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| Recording a complete answer | Record a **copy** of the list being built | Record the list itself: it is empty at the end |
| Changing a shared list | Undo it after the recursive call | Forget the undo: items from other branches pile up |
| The rule that cuts | Check it **before** the recursive call | Build the whole answer and filter at the end |
| A rule that always lets the answer be finished | Use it (parentheses): no call is wasted | A looser rule that builds `())(` |
| Repeated numbers | Sort, and skip an equal number whose earlier copy is unused | Skipping every number equal to its neighbour |
| Order of the output | The order the choices are tried in | Sorting afterwards when the loop already gives it |
| No input | Return `[]` where the problem says so, before the recursion | The recursion's own result for an empty input (`[""]`) |
| A count asked, not a list | A formula, or count in the leaf without storing | Building and storing every answer to take its length |
| A deep recursion | Depth is the length of the answer: small here | Worrying about depth when it is 16 |
| Trusting the cut | Check against try-everything on small inputs | One hand example |

## Cheat sheet

| When you see | Think |
|---|---|
| "All well-formed ..." | build left to right; add a close only while one is open |
| "All strings from choices at each position" | a recursion on the position; a loop over the choices |
| "Distinct permutations", "no duplicates" | sort; skip an equal number whose earlier copy is unused |
| "All ways to cut" | choose where the next piece ends; go on only if the piece is valid |
| "Place n things so that none conflicts" | one in each row; try the columns; check conflicts before the call |
| "Count the ways" | a formula if there is one, else the same search with a counter |
| "Generate every ..." | the output size is a lower bound on the work |

```mermaid
flowchart TD
  P["Build every answer|one choice at a time"] --> C{"Is the answer|complete?"}
  C -->|"yes"| R["Record a COPY,|return"]
  C -->|"no"| L["For each|allowed choice"]
  L --> M["Make the choice"]
  M --> X["Explore:|recurse"]
  X --> U["Undo the choice"]
  U --> L
  L -->|"a choice that can never|lead to an answer"| K["Cut: do not|make it at all"]
```

## Real-world examples

- **Puzzle solvers.** Wikipedia's article on backtracking lists crosswords, verbal arithmetic and Sudoku among the puzzles it solves, and calls it an important tool for constraint satisfaction problems. A solver tries a value for one cell, checks the rules, and goes back when a cell has no value left.
- **Configuration checkers.** Choosing one option for each setting of a product so that no two chosen options conflict (a made-up example: no two add-ons that need the same slot) is the queens problem in other clothes: a choice for each position, a rule between the choices, and a cut when a rule is broken.
- **Test case generators.** Listing every combination of a few parameters (an operating system, a browser, a screen size) is the keypad problem: a choice for each position, nothing to cut, and a cost equal to the size of the list.
- **Parsing.** A parser that tries one reading of the text, and goes back to try another when it gets stuck, is backtracking, and some regular expression engines work this way too.

## Practice

### 1. Count them

How many well-formed strings are there for 4 pairs of parentheses? Write the ones for 2 pairs.

<details>
<summary>Answer</summary>

The Catalan number **14**: C(8, 4) / 5 = 70 / 5. For 2 pairs the two strings are **(())** and **()()**.

</details>

### 2. Well-formed or not

Which of `(()())`, `())(()`, `()()()`, `((()))` and `))((` are well-formed?

<details>
<summary>Answer</summary>

`(()())`, `()()()` and `((()))` are. `())(()` is not: after `()` the third character closes with nothing open. `))((` is not: it starts with a close.

</details>

### 3. The keypad

How many strings does `27` spell, and which are the first and the last?

<details>
<summary>Answer</summary>

`2` is `abc` and `7` is `pqrs`: 3 × 4 = **12** strings, from **`ap`** to **`cs`**.

</details>

### 4. Different orderings

List the different orderings of `[1, 2, 2]`. How many would the plain search write, and how many are different?

<details>
<summary>Answer</summary>

**[1, 2, 2], [2, 1, 2], [2, 2, 1]**: 3 different, which is 3! / 2! = 3. The plain search over the three places writes 3! = 6 orderings, each of the last three twice.

</details>

### 5. Palindrome cuts

In how many ways can `aba` be cut into palindromes? And `abc`?

<details>
<summary>Answer</summary>

`aba`: **2**, `a|b|a` and `aba`. `abc`: **1**, `a|b|c`, because `ab`, `bc` and `abc` are not palindromes.

</details>

### 6. A queen in the corner

On a board of 4 by 4, can there be a solution with a queen in the top left corner? What does the search do with that branch?

<details>
<summary>Answer</summary>

**No.** The only two solutions have their first queen in the second and third columns of the top row. With a queen at row 1, column 1, row 2 can take column 3 or column 4. With column 3, every square of row 3 is attacked (columns 1 and 3 are in line with queens, and columns 2 and 4 are on diagonals of the queen in row 2): a dead end at once. With column 4, row 3 can use column 2 only, and then every square of row 4 is attacked: a dead end one row later. The search abandons both and tries the second column of the first row.

</details>

### 7. Count the calls

How many calls does the parentheses recursion make for n = 3?

<details>
<summary>Answer</summary>

**22**, as in the table of the example: 1, 2, 5, 14, 42, 132, 429 and 1,430 strings in 3, 8, 22, 64, 196, 625, 2,055 and 6,917 calls for n from 1 to 8.

</details>

### 8. How big is the answer

How many strings do the digits `7777` spell, and how many calls does the recursion make?

<details>
<summary>Answer</summary>

4⁴ = **256** strings. The calls form a tree with 4 branches and 4 levels below the root: 1 + 4 + 16 + 64 + 256 = **341** = (4⁵ − 1) / 3.

</details>

## Project: a backtracking lab

1. Write a generic function `search(choices, allowed, complete)` and use it for the keypad and the parentheses. What does the cut look like when it is a parameter?
2. Count the queens up to n = 10 and print the nodes for each n. Compare the growth of the nodes with n! and with n to the power n.
3. Generate the subsets of a list that add up to a target, with the cut "over the target" for positive numbers (the search of the last lecture, written with the template).
4. Write the unique permutations with the opposite skip (`used[i - 1]`), count the dead branches, and compare the calls with the first version.
5. A challenge: make the queens search faster with bit sets for the columns and the two kinds of diagonal, so that the safe test is a bit operation. Check against the version above.
6. A challenge: generate all the valid IP addresses (four numbers from 0 to 255, no leading zeros) that can be made from a string of digits by putting three dots in it.

## Interview questions

> [!interview] "Generate all combinations of n pairs of well-formed parentheses."
> Build the string left to right. Add `(` while fewer than n have been used, and `)` while the closes are fewer than the opens. Record the string at length 2n. There are Catalan(n) = C(2n, n) / (n + 1) strings, every call leads to at least one of them, and the work is proportional to the output.

> [!interview] "Return all the letter combinations of a phone number."
> One recursion level for each digit, a loop over the letters of its key, record when every digit has a letter. Return an empty list for an empty input. The count is the product of the key sizes (3 or 4 each), and there is nothing to cut.

> [!interview] "Return all the different permutations of a list with duplicates."
> Sort, keep a `used` array, and skip an item that equals the one before it when that one is unused: the equal copies are then used in order, and no ordering is listed twice. The number of orderings is n! over the product of the factorials of the counts.

> [!interview] "Partition a string into palindromes in all possible ways."
> Choose where the next piece ends, and recurse only if the piece is a palindrome. Record a copy of the pieces when the string is used up. At most 2ⁿ⁻¹ ways. To speed up the palindrome test, precompute for every pair of positions whether the piece between them is a palindrome.

> [!interview] "Count the ways to place n queens so that none attack."
> One queen in each row, a column tried at a time, and a square is used only if no placed queen is in its column or on a diagonal (|c − c2| = r − r2). Undo after each call. 92 for n = 8. Say how the cut makes the 8 × 8 case 2,057 calls instead of 16,777,216 boards.

> [!interview] "What is backtracking, and how is it different from brute force?"
> Backtracking builds a solution one choice at a time and abandons a partial solution as soon as it can tell that it cannot be completed. Brute force generates every complete candidate and tests it. Backtracking can be much faster because one failed test removes a whole subtree, but if the test never fails early it is no better than brute force.

## Quiz

1. For 5 pairs of parentheses, how many well-formed strings are there?
   - A) 14
   - B) 42
   - C) 132
   - D) 1,024
2. In the parentheses recursion, when may a `)` be added?
   - A) while fewer than n have been used
   - B) while the closes used are fewer than the opens used
   - C) always
   - D) only at the end
3. How many strings do the digits `23` spell on a phone keypad?
   - A) 6
   - B) 7
   - C) 9
   - D) 12
4. How many different orderings does `[1, 1, 2, 2]` have?
   - A) 24
   - B) 12
   - C) 6
   - D) 4
5. A search records its answer by `found.append(taken)` where `taken` is a list that is changed and changed back. What does `found` hold at the end?
   - A) all the answers
   - B) the same list again and again, empty
   - C) only the first answer
   - D) nothing: an error is raised
6. On a board of 4 by 4, how many ways can 4 queens be placed so that none attacks another?
   - A) 0
   - B) 1
   - C) 2
   - D) 4

<details>
<summary>Show Answer Key</summary>

1. **B**: the Catalan number C(10, 5) / 6 = 252 / 6 = 42.
2. **B**: a `)` needs an open parenthesis to close. Fewer than n is the rule for `(`.
3. **C**: 3 letters for the 2 and 3 for the 3: 3 × 3 = 9.
4. **C**: 4! / (2! × 2!) = 6.
5. **B**: `taken` is one list; every entry of `found` is that list, and the undo has emptied it.
6. **C**: there are 2, mirror images of each other.

</details>

For more practice, take the full quiz set [Backtracking: choose, explore, undo](/practice/quiz/backtracking-choose-explore-undo/) (16 questions).

## Glossary

- **Backtracking:** building an answer one choice at a time, and going back (undoing the choice) when a partial answer cannot be completed.
- **Choose, explore, undo:** make a choice, recurse, then take the choice back so the next one starts clean.
- **Cut (pruning):** not making a choice, or stopping a branch, because no answer can come of it.
- **Partial answer:** the choices made so far.
- **Complete answer:** a partial answer with every choice made; this is what is recorded.
- **Dead end:** a partial answer that cannot be completed.
- **Well-formed (balanced) parentheses:** every `)` closes an earlier `(`, and every `(` is closed.
- **Catalan number:** the number of well-formed strings of n pairs of parentheses, C(2n, n) / (n + 1).
- **Different (distinct) orderings:** the orderings counted once for each list they spell: n! divided by the product of the factorials of the repeats.
- **Palindrome:** a string that reads the same forwards and backwards.
- **Safe square:** a square no placed queen attacks.

## Practice problems for this lecture

The problem map sets no coding problem for this lecture's day, so the five are our own:

| Problem | Level | |
|---|---|---|
| Generate Parentheses: every well-formed string of n pairs, in order | Intermediate | [Solve it now](/practice/code/generate-parentheses/) |
| Letter Combinations of a Phone Number: every string the digits could spell | Beginner | [Solve it now](/practice/code/letter-combinations/) |
| Unique Permutations: every different ordering of a list with repeats | Intermediate | [Solve it now](/practice/code/unique-permutations/) |
| Palindrome Partitioning: every way to cut a string into palindromes | Intermediate | [Solve it now](/practice/code/palindrome-partitioning/) |
| Count the Queens: the placements of n queens that attack no one | Intermediate | [Solve it now](/practice/code/count-queens/) |

The tests check the answers, not the method, so write the try-everything-and-filter version on the side and compare on small inputs. The earlier problems [Subsets](/practice/code/subsets/), [Permutations](/practice/code/permutations/) and [Combination Sum](/practice/code/combination-sum/) use the same template. For a practice quiz, take [Backtracking: choose, explore, undo](/practice/quiz/backtracking-choose-explore-undo/) (16 questions).

## Go deeper on the site

- [Subsets](../09-subsets/README.md): take or leave, the undo, and the copy
- [Subsequences](../10-subsequences/README.md): cutting a branch that cannot succeed
- [Recursion 3](../08-recursion-3/README.md): recurrences and the size of a recursion tree
- [Problem Solving 1](../11-problem-solving-1/README.md): the six steps and the check against a slow version
- [Problem Solving Session](../02-problem-solving-session/README.md): choosing an approach from the limits
- [Problem Solving 3](../13-problem-solving-3/README.md): the next lecture
- The [problem map](/practice/problem-map/#lecture-28): this lecture's place in the program

## Further reading & sources

- [Backtracking](https://en.wikipedia.org/wiki/Backtracking) (Wikipedia) - a class of algorithms that incrementally builds candidates and abandons one as soon as it cannot be completed, the eight queens puzzle as the classic example, Sudoku and other puzzles, constraint satisfaction, and pruning versus brute force.
- [Eight queens puzzle](https://en.wikipedia.org/wiki/Eight_queens_puzzle) (Wikipedia) - 92 solutions on the 8 by 8 board (12 if rotations and reflections are the same), the solution counts for the smaller boards, and the recursive algorithm that puts the i-th queen in the i-th row and returns to the last good state when no column is found.
- [Catalan number](https://en.wikipedia.org/wiki/Catalan_number) (Wikipedia) - the Catalan numbers count the expressions of n pairs of correctly matched parentheses: 1, 1, 2, 5, 14, 42, 132, 429, 1430, and C(n) = C(2n, n) / (n + 1).

## Next
