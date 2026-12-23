# Dynamic Programming 4

<!-- hero: strings -->
**Track 07: Advanced DSA 4 · Lecture 76 of 182 · Day 79** · Prerequisites: [Dynamic Programming 2](../02-dynamic-programming-2/README.md) (lecture 74): a table filled from the cells above and to the left; [Dynamic Programming 3](../03-dynamic-programming-3/README.md) (lecture 75): the loop direction decides whether an item is used once; [Strings](../../03-problem-solving-foundations-2/05-strings/README.md) (lecture 21): characters and substrings

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/07-advanced-dsa-4/04-dynamic-programming-4.pdf) (8 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **A prefix length of zero describes an empty string:** cell (i, j) is about the first i and j characters. Scanning every subsequence of a 30-character string means **1,073,741,824** subsequences, and the table for two 2,000-character strings has **4,004,001** cells.
> 2. **An LCS match extends the diagonal:** ABCDE and ACE share **3** letters in order. Otherwise drop one ending and take the larger of above and left.
> 3. **An edit table prices three last actions:** cat to cut is **1** edit, found in 94 calls by the slow way and **398,593** calls for 8 letters on each side. With only inserts and deletes, a to b costs **2**, not 1.
> 4. **Counting target embeddings keeps skip and take branches:** aaa spells aa in **3** ways. The same loop run left to right is wrong on **89 of 300** random pairs.
> 5. **A wildcard star can consume nothing:** a*b matches ab. Six stars take **27,132** calls on twelve letters; the table needs one row. Every table here was checked against the slow way: **0 wrong**.

## Roadmap

A release tool compares two versions of a configuration key. It can highlight what survived, estimate the number of edits, count where a short tag appears or check a wildcard rule. The same pair of cursor positions serves all four jobs. The values stored at those positions mean different things.

After this lecture you will be able to:

- say what cell (i, j) means for two strings, and what the empty borders mean
- fill an LCS table, and say why a mismatch drops one ending
- price the three last actions of an edit distance, and say how it differs from "inserts and deletes only"
- count the ways to spell a target with a descending loop
- match a wildcard pattern with a one-row table

> [!key] For strings a and b, cell (i,j) describes their first i and j characters. Decide what an empty prefix means, then ask which final action could have produced the cell.

## Keep the longest shared order

### By hand

Can ACE be preserved in ABCDE and ACE? Is it a common substring too?

<details><summary>Reveal the reasoning</summary>

It is a common subsequence of length three. In ABCDE the letters are separated so ACE is not a contiguous substring there.

</details>

### Step 1: the slow way

Generate all subsequences of the shorter string and scan the other for each one. Even a twenty-character source can create over a million index sets.

````carousel

```python
def is_subsequence(small, big):
    it = iter(big)
    return all(ch in it for ch in small)


def lcs_slow(a, b):
    # every subsequence of the shorter string, scanned in the other
    short, long_ = (a, b) if len(a) <= len(b) else (b, a)
    best = tried = 0
    for mask in range(1 << len(short)):
        tried += 1
        chars = [short[i] for i in range(len(short)) if mask >> i & 1]
        picked = "".join(chars)
        if is_subsequence(picked, long_):
            best = max(best, len(picked))
    return best, tried


print(lcs_slow("ABCDE", "ACE"))
for n in (10, 20, 30):
    print(n, "characters:", 2 ** n, "subsequences to scan")
```

```text
(3, 8)
10 characters: 1024 subsequences to scan
20 characters: 1048576 subsequences to scan
30 characters: 1073741824 subsequences to scan
```

<!-- slide -->

```javascript
function isSubsequence(small, big) {
  let k = 0;
  for (const ch of big) if (k < small.length && ch === small[k]) k++;
  return k === small.length;
}

function lcsSlow(a, b) {
  // every subsequence of the shorter string, scanned in the other
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  let best = 0, tried = 0;
  for (let mask = 0; mask < 2 ** short.length; mask++) {
    tried++;
    let picked = "";
    for (let i = 0; i < short.length; i++)
      if ((mask >> i) & 1) picked += short[i];
    if (isSubsequence(picked, long)) best = Math.max(best, picked.length);
  }
  return [best, tried];
}

console.log("(" + lcsSlow("ABCDE", "ACE").join(", ") + ")");
for (const n of [10, 20, 30])
  console.log(n, "characters:", 2 ** n, "subsequences to scan");
```

```text
(3, 8)
10 characters: 1024 subsequences to scan
20 characters: 1048576 subsequences to scan
30 characters: 1073741824 subsequences to scan
```

````

For 30 characters that is 1,073,741,824 subsequences to scan.

### Step 2: match or drop

L(i,j) is the longest common subsequence length for two prefixes. Empty prefixes give zero. Equal last characters extend the diagonal. Otherwise drop one ending and take the larger of above and left. A mismatch cannot use both endings as its final match.

![LCS · cat / cut 0,0,0,0 0,1,1,1 0,1,1,1 0,1,1,2. Edits · cat / cut 0,1,2,3 1,0,1,2 2,1,1,2 3,2,2,1.](images/longest-common-subsequence.svg)

*Read cat down and cut across after the empty borders. Two shared letters, one edit.*

| A prefix vs ACE | empty | A | C | E |
| --- | --- | --- | --- | --- |
| empty | 0 | 0 | 0 | 0 |
| A | 0 | 1 | 1 | 1 |
| AB | 0 | 1 | 1 | 1 |
| ABC | 0 | 1 | 2 | 2 |
| ABCD | 0 | 1 | 2 | 2 |
| ABCDE | 0 | 1 | 2 | 3 |

For lengths m and n the table has (m+1)(n+1) entries. It takes O(mn) time for nonempty strings. Keeping only the active row and its predecessor reduces storage to O(n).

Switch from LCS to edit distance. Check the empty borders first, then follow the mismatch in the center.

<!-- play: dp-words -->

### Run the example

````carousel

```python
def lcs_slow(a, b):
    # the reference: every subsequence of the shorter string
    short, long_ = (a, b) if len(a) <= len(b) else (b, a)
    best = 0
    for mask in range(1 << len(short)):
        picked = [short[i] for i in range(len(short)) if mask >> i & 1]
        it = iter(long_)
        if all(ch in it for ch in picked):
            best = max(best, len(picked))
    return best


def lcs_length(a, b):
    table = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            if a[i - 1] == b[j - 1]:
                # a match extends the diagonal
                table[i][j] = table[i - 1][j - 1] + 1
            else:
                # otherwise drop one ending
                table[i][j] = max(table[i - 1][j], table[i][j - 1])
    return table[len(a)][len(b)]


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(lcs_length("ABCDE", "ACE"))
wrong = 0
for _ in range(300):
    a = "".join("abc"[rnd(3)] for _ in range(rnd(9)))
    b = "".join("abc"[rnd(3)] for _ in range(rnd(9)))
    wrong += lcs_length(a, b) != lcs_slow(a, b)
print("300 random pairs: wrong on", wrong)
m = n = 2000
print(m, "by", n, ":", (m + 1) * (n + 1), "table cells")
```

```text
3
300 random pairs: wrong on 0
2000 by 2000 : 4004001 table cells
```

<!-- slide -->

```javascript
function lcsSlow(a, b) {
  // the reference: every subsequence of the shorter string
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  let best = 0;
  for (let mask = 0; mask < 2 ** short.length; mask++) {
    let picked = "";
    for (let i = 0; i < short.length; i++)
      if ((mask >> i) & 1) picked += short[i];
    let k = 0;
    for (const ch of long) if (k < picked.length && ch === picked[k]) k++;
    if (k === picked.length) best = Math.max(best, picked.length);
  }
  return best;
}

function lcsLength(a, b) {
  const table = Array.from({ length: a.length + 1 },
    () => Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      // a match extends the diagonal, otherwise drop one ending
      table[i][j] = a[i - 1] === b[j - 1]
        ? table[i - 1][j - 1] + 1
        : Math.max(table[i - 1][j], table[i][j - 1]);
  return table[a.length][b.length];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

const word = (len) => {
  let s = "";
  for (let k = 0; k < len; k++) s += "abc"[rnd(3)];
  return s;
};
console.log(lcsLength("ABCDE", "ACE"));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const a = word(rnd(9)), b = word(rnd(9));
  if (lcsLength(a, b) !== lcsSlow(a, b)) wrong++;
}
console.log("300 random pairs: wrong on", wrong);
const m = 2000, n = 2000;
console.log(m, "by", n, ":", (m + 1) * (n + 1), "table cells");
```

```text
3
300 random pairs: wrong on 0
2000 by 2000 : 4004001 table cells
```

````

[Solve Longest Common Subsequence in the Practice Center](/practice/code/longest-common-subsequence/)

## Charge for the last edit

### By hand

What does it cost to change cat to cut? Would deleting and inserting be necessary?

<details><summary>Reveal the reasoning</summary>

A single replacement changes a into u. Forcing a deletion and insertion would charge two operations.

</details>

### Step 1: the slow way

Trying all edit scripts repeats the same remaining prefix pairs. Allowing arbitrary edits anywhere also creates cycles such as inserting and then deleting a character.

````carousel

```python
calls = 0


def edits_slow(a, b):
    # try every last action: delete, insert, or copy / replace
    global calls
    calls += 1
    if not a:
        return len(b)
    if not b:
        return len(a)
    cost = 0 if a[-1] == b[-1] else 1
    return min(edits_slow(a[:-1], b) + 1,
               edits_slow(a, b[:-1]) + 1,
               edits_slow(a[:-1], b[:-1]) + cost)


print(edits_slow("cat", "cut"), "edit after", calls, "calls")
for n in (4, 6, 8):
    calls = 0
    edits_slow("a" * n, "b" * n)
    print(n, "letters each:", calls, "calls")
```

```text
1 edit after 94 calls
4 letters each: 481 calls
6 letters each: 13483 calls
8 letters each: 398593 calls
```

<!-- slide -->

```javascript
let calls = 0;

function editsSlow(a, b) {
  // try every last action: delete, insert, or copy / replace
  calls++;
  if (!a) return b.length;
  if (!b) return a.length;
  const cost = a[a.length - 1] === b[b.length - 1] ? 0 : 1;
  return Math.min(editsSlow(a.slice(0, -1), b) + 1,
    editsSlow(a, b.slice(0, -1)) + 1,
    editsSlow(a.slice(0, -1), b.slice(0, -1)) + cost);
}

console.log(editsSlow("cat", "cut"), "edit after", calls, "calls");
for (const n of [4, 6, 8]) {
  calls = 0;
  editsSlow("a".repeat(n), "b".repeat(n));
  console.log(n, "letters each:", calls, "calls");
}
```

```text
1 edit after 94 calls
4 letters each: 481 calls
6 letters each: 13483 calls
8 letters each: 398593 calls
```

````

Eight letters on each side already take 398,593 calls.

### Step 2: price the last action

Convert prefixes. Above removes the final source character. Left inserts the target ending. The diagonal copies a match for free or pays one for a replacement. Initialize the first row and column with their lengths.

| cat vs cut | empty | c | u | t |
| --- | --- | --- | --- | --- |
| empty | 0 | 1 | 2 | 3 |
| c | 1 | 0 | 1 | 2 |
| ca | 2 | 1 | 1 | 2 |
| cat | 3 | 2 | 2 | 1 |

For positive string lengths m and n, filling every pair of prefixes takes O(mn) time. O(n) working memory suffices for the cost. Retain the full table for simple traceback.

### Run the example

````carousel

```python
def edits_slow(a, b):
    # the reference: every last action
    if not a:
        return len(b)
    if not b:
        return len(a)
    cost = 0 if a[-1] == b[-1] else 1
    return min(edits_slow(a[:-1], b) + 1, edits_slow(a, b[:-1]) + 1,
               edits_slow(a[:-1], b[:-1]) + cost)


def lcs_length(a, b):
    t = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            if a[i - 1] == b[j - 1]:
                t[i][j] = t[i - 1][j - 1] + 1
            else:
                t[i][j] = max(t[i - 1][j], t[i][j - 1])
    return t[-1][-1]


def edit_distance(a, b):
    table = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i in range(len(a) + 1):
        table[i][0] = i             # delete i characters
    for j in range(len(b) + 1):
        table[0][j] = j             # insert j characters
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            if a[i - 1] == b[j - 1]:
                table[i][j] = table[i - 1][j - 1]
            else:
                table[i][j] = 1 + min(table[i - 1][j],
                                      table[i][j - 1],
                                      table[i - 1][j - 1])
    return table[len(a)][len(b)]


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(edit_distance("cat", "cut"))
wrong = 0
for _ in range(300):
    a = "".join("abc"[rnd(3)] for _ in range(rnd(7)))
    b = "".join("abc"[rnd(3)] for _ in range(rnd(7)))
    wrong += edit_distance(a, b) != edits_slow(a, b)
print("300 random pairs: wrong on", wrong)
only_ins_del = len("a") + len("b") - 2 * lcs_length("a", "b")
print("a to b: edit", edit_distance("a", "b"),
      "; only inserts and deletes:", only_ins_del)
```

```text
1
300 random pairs: wrong on 0
a to b: edit 1 ; only inserts and deletes: 2
```

<!-- slide -->

```javascript
function editsSlow(a, b) {
  // the reference: every last action
  if (!a) return b.length;
  if (!b) return a.length;
  const cost = a[a.length - 1] === b[b.length - 1] ? 0 : 1;
  return Math.min(editsSlow(a.slice(0, -1), b) + 1,
    editsSlow(a, b.slice(0, -1)) + 1,
    editsSlow(a.slice(0, -1), b.slice(0, -1)) + cost);
}

function lcsLength(a, b) {
  const t = Array.from({ length: a.length + 1 },
    () => Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      t[i][j] = a[i - 1] === b[j - 1] ? t[i - 1][j - 1] + 1
        : Math.max(t[i - 1][j], t[i][j - 1]);
  return t[a.length][b.length];
}

function editDistance(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  dp[0] = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

const word = (len) => {
  let s = "";
  for (let k = 0; k < len; k++) s += "abc"[rnd(3)];
  return s;
};
console.log(editDistance("cat", "cut"));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const a = word(rnd(7)), b = word(rnd(7));
  if (editDistance(a, b) !== editsSlow(a, b)) wrong++;
}
console.log("300 random pairs: wrong on", wrong);
console.log("a to b: edit", editDistance("a", "b"),
  "; only inserts and deletes:", 1 + 1 - 2 * lcsLength("a", "b"));
```

```text
1
300 random pairs: wrong on 0
a to b: edit 1 ; only inserts and deletes: 2
```

````

[Solve Edit Distance in the Practice Center](/practice/code/edit-distance/)

## Count embeddings of a tag

### By hand

How many pairs of positions in aaa spell aa?

<details><summary>Reveal the reasoning</summary>

Three. Choose positions (0,1), (0,2) or (1,2). Every result prints the same word but the index selections differ.

</details>

### Step 1: the slow way

Generating all source subsets repeats prefix work. Converting the selected words to a set would also erase exactly the multiplicity we need.

````carousel

```python
def embeddings_slow(source, target):
    # every set of source positions, kept when it spells the target
    count = tried = 0
    for mask in range(1 << len(source)):
        tried += 1
        spelled = "".join(source[i] for i in range(len(source))
                          if mask >> i & 1)
        count += spelled == target
    return count, tried


print(embeddings_slow("aaa", "aa"))
for n in (10, 20, 30):
    print(n, "source letters:", 2 ** n, "position sets")
```

```text
(3, 8)
10 source letters: 1024 position sets
20 source letters: 1048576 position sets
30 source letters: 1073741824 position sets
```

<!-- slide -->

```javascript
function embeddingsSlow(source, target) {
  // every set of source positions, kept when it spells the target
  let count = 0, tried = 0;
  for (let mask = 0; mask < 2 ** source.length; mask++) {
    tried++;
    let spelled = "";
    for (let i = 0; i < source.length; i++)
      if ((mask >> i) & 1) spelled += source[i];
    if (spelled === target) count++;
  }
  return [count, tried];
}

console.log("(" + embeddingsSlow("aaa", "aa").join(", ") + ")");
for (const n of [10, 20, 30])
  console.log(n, "source letters:", 2 ** n, "position sets");
```

```text
(3, 8)
10 source letters: 1024 position sets
20 source letters: 1048576 position sets
30 source letters: 1073741824 position sets
```

````

Thirty source letters mean 1,073,741,824 position sets.

### Step 2: count index selections

For each source letter keep every old count for skipping it. If it matches target position j−1, also add ways[j−1]. Move right to left across the target so a new source position cannot be consumed twice.

![Source ∅ a aa aaa. Ways to aa 0 0 1 3.](images/count-target-subsequences.svg)

*Three pairs of positions spell the same two-letter target.*

| Source prefix | empty | a | aa |
| --- | --- | --- | --- |
| empty | 1 | 0 | 0 |
| a | 1 | 1 | 0 |
| aa | 1 | 2 | 1 |
| aaa | 1 | 3 | 3 |

Skipping keeps the old count. On equality using the new source position adds the previous count for a target one shorter. Descending order prevents reusing one source letter twice. O(mn) additions and O(n) counts for target length n.

### Run the example

````carousel

```python
def embeddings_slow(source, target):
    # the reference: every set of source positions
    count = 0
    for mask in range(1 << len(source)):
        spelled = "".join(source[i] for i in range(len(source))
                          if mask >> i & 1)
        count += spelled == target
    return count


def embedding_count(source, target, down=True):
    ways = [1] + [0] * len(target)
    for ch in source:
        # right to left: a new source letter is used at most once
        cells = range(len(target), 0, -1) if down else \
            range(1, len(target) + 1)
        for j in cells:
            if ch == target[j - 1]:
                ways[j] += ways[j - 1]
    return ways[-1]


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(embedding_count("aaa", "aa"))
wrong = upward = 0
for _ in range(300):
    source = "".join("ab"[rnd(2)] for _ in range(rnd(11)))
    target = "".join("ab"[rnd(2)] for _ in range(rnd(5)))
    answer = embeddings_slow(source, target)
    wrong += embedding_count(source, target) != answer
    upward += embedding_count(source, target, down=False) != answer
print("300 random pairs: wrong on", wrong)
print("the same loop left to right is wrong on", upward, "of them")
n = 1000
print(n, "source letters, target of 100:", n * 100, "additions at most")
```

```text
3
300 random pairs: wrong on 0
the same loop left to right is wrong on 89 of them
1000 source letters, target of 100: 100000 additions at most
```

<!-- slide -->

```javascript
function embeddingsSlow(source, target) {
  // the reference: every set of source positions
  let count = 0;
  for (let mask = 0; mask < 2 ** source.length; mask++) {
    let spelled = "";
    for (let i = 0; i < source.length; i++)
      if ((mask >> i) & 1) spelled += source[i];
    if (spelled === target) count++;
  }
  return count;
}

function embeddingCount(source, target, down = true) {
  const ways = Array(target.length + 1).fill(0n);
  ways[0] = 1n;
  for (const ch of source) {
    if (down) {
      // right to left: a new source letter is used at most once
      for (let j = target.length; j > 0; j--)
        if (ch === target[j - 1]) ways[j] += ways[j - 1];
    } else {
      for (let j = 1; j <= target.length; j++)
        if (ch === target[j - 1]) ways[j] += ways[j - 1];
    }
  }
  return ways[target.length];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

const word = (len) => {
  let s = "";
  for (let k = 0; k < len; k++) s += "ab"[rnd(2)];
  return s;
};
console.log(String(embeddingCount("aaa", "aa")));
let wrong = 0, upward = 0;
for (let t = 0; t < 300; t++) {
  const source = word(rnd(11)), target = word(rnd(5));
  const answer = BigInt(embeddingsSlow(source, target));
  if (embeddingCount(source, target) !== answer) wrong++;
  if (embeddingCount(source, target, false) !== answer) upward++;
}
console.log("300 random pairs: wrong on", wrong);
console.log("the same loop left to right is wrong on", upward, "of them");
const n = 1000;
console.log(n, "source letters, target of 100:", n * 100,
  "additions at most");
```

```text
3
300 random pairs: wrong on 0
the same loop left to right is wrong on 89 of them
1000 source letters, target of 100: 100000 additions at most
```

````

[Solve Distinct Subsequences in the Practice Center](/practice/code/count-target-subsequences/)

## Match a whole wildcard pattern

### By hand

Does `a*b` match ab and axxb? Does it match axxbc?

<details><summary>Reveal the reasoning</summary>

It matches the first two. The star can consume zero or two letters. The final c in the third string remains unmatched.

</details>

### Step 1: the slow way

Trying every possible length for each star branches heavily. Adjacent stars explore many identical suffixes.

````carousel

```python
calls = 0


def wildcard_slow(text, pattern):
    # try every length a star could consume
    global calls
    calls += 1
    if not pattern:
        return not text
    if pattern[0] == "*":
        return any(wildcard_slow(text[k:], pattern[1:])
                   for k in range(len(text) + 1))
    if text and pattern[0] in ("?", text[0]):
        return wildcard_slow(text[1:], pattern[1:])
    return False


print(wildcard_slow("axb", "a*b"), "after", calls, "calls")
for stars in (2, 4, 6):
    calls = 0
    wildcard_slow("a" * 12, "*" * stars + "b")
    print(stars, "stars, no match:", calls, "calls")
```

```text
True after 5 calls
2 stars, no match: 105 calls
4 stars, no match: 2380 calls
6 stars, no match: 27132 calls
```

<!-- slide -->

```javascript
let calls = 0;

function wildcardSlow(text, pattern) {
  // try every length a star could consume
  calls++;
  if (!pattern) return !text;
  if (pattern[0] === "*") {
    for (let k = 0; k <= text.length; k++)
      if (wildcardSlow(text.slice(k), pattern.slice(1))) return true;
    return false;
  }
  if (text && (pattern[0] === "?" || pattern[0] === text[0]))
    return wildcardSlow(text.slice(1), pattern.slice(1));
  return false;
}

const found = wildcardSlow("axb", "a*b");
console.log(found ? "True" : "False", "after", calls, "calls");
for (const stars of [2, 4, 6]) {
  calls = 0;
  wildcardSlow("a".repeat(12), "*".repeat(stars) + "b");
  console.log(stars, "stars, no match:", calls, "calls");
}
```

```text
True after 5 calls
2 stars, no match: 105 calls
4 stars, no match: 2380 calls
6 stars, no match: 27132 calls
```

````

Adjacent stars repeat the same suffixes: six stars take 27,132 calls on a text of twelve letters.

### Step 2: consume or skip a star

Here ? consumes exactly one letter. The wildcard * either disappears, reading the current row to the left, or consumes one more text letter, reading above. Only a leading run of stars can match empty text. Accept only the bottom-right cell.

![Token a * b. Consumes a xx b.](images/regular-expression-match.svg)

*The wildcard absorbs both middle letters in axxb.*

| Text vs `a*b` | empty | a | `a*` | `a*b` |
| --- | --- | --- | --- | --- |
| empty | yes | no | no | no |
| a | no | yes | yes | no |
| ax | no | no | yes | no |
| axb | no | no | yes | yes |

The table matches prefixes. A star uses either the current row to its left or the previous row above. A literal or question mark consumes one character and moves diagonally. O(mn) time and O(pattern length) space.

### Run the example

````carousel

```python
def wildcard_slow(text, pattern):
    # the reference: every length a star could consume
    if not pattern:
        return not text
    if pattern[0] == "*":
        return any(wildcard_slow(text[k:], pattern[1:])
                   for k in range(len(text) + 1))
    if text and pattern[0] in ("?", text[0]):
        return wildcard_slow(text[1:], pattern[1:])
    return False


def wildcard(text, pattern):
    dp = [True] + [False] * len(pattern)
    for j, p in enumerate(pattern, 1):
        # only a leading run of stars matches the empty text
        dp[j] = dp[j - 1] and p == "*"
    for ch in text:
        diagonal, dp[0] = dp[0], False
        for j, p in enumerate(pattern, 1):
            above = dp[j]
            if p == "*":
                # the star ends (left) or eats one more letter (above)
                dp[j] = dp[j - 1] or above
            else:
                dp[j] = diagonal and p in ("?", ch)
            diagonal = above
    return dp[-1]


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(wildcard("axb", "a*b"))
wrong = 0
for _ in range(300):
    text = "".join("ab"[rnd(2)] for _ in range(rnd(7)))
    pattern = "".join("ab?*"[rnd(4)] for _ in range(rnd(7)))
    wrong += wildcard(text, pattern) != wildcard_slow(text, pattern)
print("300 random pairs: wrong on", wrong)
print("12 letters against 6 stars and a b:", wildcard("a" * 12,
                                                      "*" * 6 + "b"))
m = n = 2000
print(m, "by", n, ":", m * n, "cell updates, one row saved")
```

```text
True
300 random pairs: wrong on 0
12 letters against 6 stars and a b: False
2000 by 2000 : 4000000 cell updates, one row saved
```

<!-- slide -->

```javascript
function wildcardSlow(text, pattern) {
  // the reference: every length a star could consume
  if (!pattern) return !text;
  if (pattern[0] === "*") {
    for (let k = 0; k <= text.length; k++)
      if (wildcardSlow(text.slice(k), pattern.slice(1))) return true;
    return false;
  }
  if (text && (pattern[0] === "?" || pattern[0] === text[0]))
    return wildcardSlow(text.slice(1), pattern.slice(1));
  return false;
}

function wildcard(text, pattern) {
  const dp = Array(pattern.length + 1).fill(false);
  dp[0] = true;
  // only a leading run of stars matches the empty text
  for (let j = 1; j <= pattern.length; j++)
    dp[j] = dp[j - 1] && pattern[j - 1] === "*";
  for (const ch of text) {
    let diagonal = dp[0];
    dp[0] = false;
    for (let j = 1; j <= pattern.length; j++) {
      const above = dp[j], p = pattern[j - 1];
      // the star ends (left) or eats one more letter (above)
      dp[j] = p === "*" ? dp[j - 1] || above
        : diagonal && (p === "?" || p === ch);
      diagonal = above;
    }
  }
  return dp[pattern.length];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

const word = (letters, len) => {
  let s = "";
  for (let k = 0; k < len; k++) s += letters[rnd(letters.length)];
  return s;
};
const show = (v) => (v ? "True" : "False");
console.log(show(wildcard("axb", "a*b")));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const text = word("ab", rnd(7)), pattern = word("ab?*", rnd(7));
  if (wildcard(text, pattern) !== wildcardSlow(text, pattern)) wrong++;
}
console.log("300 random pairs: wrong on", wrong);
console.log("12 letters against 6 stars and a b:",
  show(wildcard("a".repeat(12), "*".repeat(6) + "b")));
const m = 2000, n = 2000;
console.log(m, "by", n, ":", m * n, "cell updates, one row saved");
```

```text
True
300 random pairs: wrong on 0
12 letters against 6 stars and a b: False
2000 by 2000 : 4000000 cell updates, one row saved
```

````

[Solve Regular Expression Match in the Practice Center](/practice/code/regular-expression-match/)

## Tricks and traps

| Task | Technique | Watch for |
|---|---|---|
| Keep the longest shared order | Match or drop | Requiring contiguity |
| Charge for the last edit | Price the last action | Making empty prefixes free |
| Count embeddings of a tag | Count index selections | Reusing one source character |
| Match a whole wildcard pattern | Consume or skip a star | Mixing glob and regex syntax |

## Cheat sheet

| Task | Cell (i, j) | Move | Cost |
|---|---|---|---|
| Keep the longest shared order | longest common subsequence of two prefixes | match: diagonal plus 1; else max of above and left | O(mn) |
| Charge for the last edit | cheapest edit script for two prefixes | 1 plus the best of above, left, diagonal; free match | O(mn) |
| Count embeddings of a tag | ways to spell a target prefix | skip, or add the count one shorter; right to left | O(mn) |
| Match a whole wildcard pattern | does the pattern prefix match the text prefix | star: left or above; else diagonal | O(mn) |

## Practice

**1.** What is the LCS length of ABCDE and ACE?

<details><summary>Check your answer</summary>

3. Gaps can be skipped.

</details>

**2.** What must a common substring preserve that a subsequence may skip?

<details><summary>Check your answer</summary>

Contiguity. A substring cannot jump over an interior letter.

</details>

**3.** How many embeddings of aa occur in aaa?

<details><summary>Check your answer</summary>

3. Choose two of the three positions.

</details>

**4.** Does wildcard a*b match ab?

<details><summary>Check your answer</summary>

Yes. The star may consume zero characters.

</details>

## Project · Build a diff tool

Build a tiny diff tool. Print a longest shared subsequence and an edit script for cart and cat. Apply the script and compare with the target. Add a counter for the number of index selections spelling a repeated tag. Keep the three outputs separate.

## Interview questions

> [!interview] What changes for a common substring?
> A mismatch breaks the contiguous run. Store the length of a matching suffix ending here, reset it to zero on mismatch and track the maximum over every cell.

> [!interview] Can LCS replace edit distance?
> With insertions and deletions only, the cost is m+n−2L. For a and b that yields two, while one allowed replacement costs one. The operation set determines the recurrence.

> [!interview] Why is the empty target column always one?
> There is exactly one way to choose no positions in any source prefix. Different ways of thinking about deleted letters do not create different empty index lists.

> [!interview] Why must matching consume the entire input?
> A true cell before the last row describes a match to a prefix. Searching for any matching substring is a separate problem with different initialization and acceptance rules.

## Quiz

1. What does cell (2,3) compare in a prefix table?
2. Which transition applies at matching LCS endings?
3. What is the edit cost from empty to cat?
4. What cost relates LCS to insertion and deletion only?
5. How many index selections spell the empty target?
6. Can wildcard abc match abcd as a whole?

<details><summary>Check your answers</summary>

1. First two and first three letters. Coordinates are consumed lengths.
2. One plus diagonal. The match extends two shorter prefixes.
3. 3. Insert three characters.
4. m+n−2L. Every shared letter saves one deletion and one insertion.
5. 1. The empty index list is unique.
6. No. The last character is unconsumed.

</details>

[Take the full 16-question quiz with explanations](/practice/quiz/dynamic-programming-4/)

## Glossary

- **Prefix table** — A table whose cell (i, j) describes the first i characters of one string and the first j of the other.
- **Subsequence** — Characters kept in order with gaps allowed.
- **Edit distance** — Minimum unit-cost insertions, deletions and substitutions.
- **Embedding** — One increasing sequence of source positions that spells the target.
- **Wildcard** — A pattern token standing for a character or a run of characters.

## Practice problems for this lecture

Try the string examples above first. The assigned set revisits [packing and exact fills](../03-dynamic-programming-3/README.md) and finishes with a counting exercise.

| Problem | What to work out | Level | |
|---|---|---|---|
| Unbounded Knapsack | Reuse the current row | Medium | [Solve it now](/practice/code/unbounded-knapsack/) |
| 0-1 Knapsack | Read the previous row | Medium | [Solve it now](/practice/code/zero-one-knapsack/) |
| Buying Candies | Price a whole packet | Medium | [Solve it now](/practice/code/buying-candies/) |
| Tushar's Birthday Party | Meet an exact need | Medium | [Solve it now](/practice/code/tushar-s-birthday-party/) |
| Ways to send the signal | Remember the last bit | Easy | [Solve it now](/practice/code/ways-to-send-the-signal/) |

## Go deeper on the site

- [Lecture 76 on the problem map](/practice/problem-map/#lecture-76)
- [Advanced DSA 4](../README.md)
- [Dynamic Programming 3](../03-dynamic-programming-3/README.md)
- [Strings](../../03-problem-solving-foundations-2/05-strings/README.md)

## Further reading & sources

- [Wikipedia · Longest common subsequence](https://en.wikipedia.org/wiki/Longest_common_subsequence): the definition, the prefix recurrence and the difference from a common substring
- [Wikipedia · Edit distance](https://en.wikipedia.org/wiki/Edit_distance): the operations, the Levenshtein recurrence and the relation to the LCS

## Next

Previous: [Dynamic Programming 3](../03-dynamic-programming-3/README.md) · Next: [Dynamic Programming 5](../05-dynamic-programming-5/README.md) · Track overview: [Track: Advanced DSA 4](../README.md)
