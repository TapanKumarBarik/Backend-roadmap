# Dynamic Programming 5

<!-- hero: subsequence -->
**Track 07: Advanced DSA 4 · Lecture 77 of 182 · Day 80** · Prerequisites: [Dynamic Programming 3](../03-dynamic-programming-3/README.md) (lecture 75): a descending loop uses an item once; [Dynamic Programming 4](../04-dynamic-programming-4/README.md) (lecture 76): a table over two prefixes; [Binary Search 1](../../05-advanced-dsa-2/01-binary-search-1/README.md): the search for the first tail at least x

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/07-advanced-dsa-4/05-dynamic-programming-5.pdf) (9 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Minimum tails preserve future extensions:** keeping the smallest final value for each length takes a binary search per number. The quadratic way takes **7,998,000** looks for 4,000 numbers and 4,999,950,000 for 100,000.
> 2. **Equal values cannot extend a strict increase:** [4, 4, 4] has strict length **1** and nondecreasing length **3**. The only change is which tail you replace.
> 3. **A palindrome can wrap a shorter interval:** bbbab has a palindromic subsequence of **4**, but only **3** as a substring. Scanning subsequences means **1,073,741,824** for 30 letters.
> 4. **A repetition star belongs to the preceding atom:** skipping the atom and its star moves two columns left. Five a* atoms on 30 letters take **701,623** calls, and the table needs one cell per pair of prefixes.
> 5. **Use total value as the axis when capacity is enormous:** capacity 10^9 with 100 items needs about **100,000,000,000** cells by capacity and **20,400** by value. Flip Array optimizes the total first, then the flip count. Every table was checked against the slow way: **0 wrong**.

## Roadmap

A monitoring dashboard receives latency samples 3, 1, 5, 2, 6. The longest strictly increasing trend has length three. Two trends of equal length can leave very different options for tomorrow. Keep the ending that makes the next step easiest.

After this lecture you will be able to:

- keep the smallest tail for each length, and say why it loses no future extension
- tell a strict increase from a nondecreasing one by the choice of search
- fill an interval table for the longest palindromic subsequence, shorter intervals first
- match a pattern whose star repeats the preceding atom, skipping two columns
- swap the roles of weight and value when capacity is huge, and rank two objectives

> [!key] Compress a state only when you can explain why every future extension remains possible. For ordered sequences smaller tails dominate. For a small value range, lighter loads dominate. Other problems need an entire interval.

## Keep the smallest useful tail

### By hand

After reading 3,1,5,2 should you keep [1,5] or [1,2] for a future extension?

<details><summary>Reveal the reasoning</summary>

Both have length two. Any future value above 5 is also above 2. A value such as 4 extends only the second. Keep the smaller tail.

</details>

### Step 1: the slow way

For each index i, compute the longest increasing subsequence ending there by checking all earlier j with a[j] below a[i]. This O(n²) baseline is useful for testing.

````carousel

```python
def lis_quadratic(nums):
    # for every index, look at every earlier index
    best = [1] * len(nums)
    looks = 0
    for i in range(len(nums)):
        for j in range(i):
            looks += 1
            if nums[j] < nums[i]:
                best[i] = max(best[i], best[j] + 1)
    return max(best, default=0), looks


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(lis_quadratic([3, 1, 5, 2, 6]))
for n in (1000, 2000, 4000):
    nums = [rnd(1000000) for _ in range(n)]
    print(n, "numbers:", lis_quadratic(nums)[1], "looks")
n = 100000
print(n, "numbers would need", n * (n - 1) // 2, "looks")
```

```text
(3, 10)
1000 numbers: 499500 looks
2000 numbers: 1999000 looks
4000 numbers: 7998000 looks
100000 numbers would need 4999950000 looks
```

<!-- slide -->

```javascript
function lisQuadratic(nums) {
  // for every index, look at every earlier index
  const best = Array(nums.length).fill(1);
  let looks = 0, top = 0;
  for (let i = 0; i < nums.length; i++) {
    for (let j = 0; j < i; j++) {
      looks++;
      if (nums[j] < nums[i]) best[i] = Math.max(best[i], best[j] + 1);
    }
    top = Math.max(top, best[i]);
  }
  return [top, looks];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log("(" + lisQuadratic([3, 1, 5, 2, 6]).join(", ") + ")");
for (const n of [1000, 2000, 4000]) {
  const nums = Array.from({ length: n }, () => rnd(1000000));
  console.log(n, "numbers:", lisQuadratic(nums)[1], "looks");
}
const n = 100000;
console.log(n, "numbers would need", (n * (n - 1)) / 2, "looks");
```

```text
(3, 10)
1000 numbers: 499500 looks
2000 numbers: 1999000 looks
4000 numbers: 7998000 looks
100000 numbers would need 4999950000 looks
```

````

For 4,000 numbers that is 7,998,000 looks, and 100,000 numbers would need 4,999,950,000.

### Step 2: search the minimum tails

Keep sorted tails by length. For each value replace the first tail greater than or equal to it. Append only if no such tail exists. Earlier smaller tails certify that the new length can be realized. Equality replaces a tail and never creates a strictly longer chain.

![Reading 3 1 5 2 6. Length 1 1 2 2 3.](images/longest-increasing-subsequence.svg)

*The readings 1, 2 and 6 form one longest increasing subsequence.*

| Read | Tails after update | Length |
| --- | --- | --- |
| 3 | 3 | 1 |
| 1 | 1 | 1 |
| 5 | 1 5 | 2 |
| 2 | 1 2 | 2 |
| 6 | 1 2 6 | 3 |

Binary search across the tails takes O(n log n) time overall and O(n) space. Replacing an equal tail keeps the sequence strictly increasing.

Try repeated values. Predict whether the second copy will extend the sequence or replace a tail.

<!-- play: dp-tails -->

### Run the example

````carousel

```python
from bisect import bisect_left, bisect_right


def lis_subsets(nums):
    # the reference: every subsequence, kept if strictly increasing
    best = 0
    for mask in range(1 << len(nums)):
        picked = [nums[i] for i in range(len(nums)) if mask >> i & 1]
        if all(a < b for a, b in zip(picked, picked[1:])):
            best = max(best, len(picked))
    return best


def length_of_lis(nums, strict=True):
    tails = []
    find = bisect_left if strict else bisect_right
    for x in nums:
        # the first tail at least x (strict), or greater than x
        i = find(tails, x)
        if i == len(tails):
            tails.append(x)
        else:
            tails[i] = x
    return len(tails)


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(length_of_lis([3, 1, 5, 2, 6]))
wrong = 0
for _ in range(300):
    nums = [rnd(8) for _ in range(rnd(11))]
    wrong += length_of_lis(nums) != lis_subsets(nums)
print("300 random lists: wrong on", wrong)
print("[4, 4, 4]: strict", length_of_lis([4, 4, 4]), ", nondecreasing",
      length_of_lis([4, 4, 4], strict=False))
n = 100000
nums = [rnd(1000000) for _ in range(n)]
print(n, "numbers: length", length_of_lis(nums),
      "with a binary search each")
```

```text
3
300 random lists: wrong on 0
[4, 4, 4]: strict 1 , nondecreasing 3
100000 numbers: length 620 with a binary search each
```

<!-- slide -->

```javascript
function lisSubsets(nums) {
  // the reference: every subsequence, kept if strictly increasing
  let best = 0;
  for (let mask = 0; mask < 2 ** nums.length; mask++) {
    const picked = nums.filter((_, i) => (mask >> i) & 1);
    let ok = true;
    for (let i = 0; i + 1 < picked.length; i++)
      if (picked[i] >= picked[i + 1]) ok = false;
    if (ok) best = Math.max(best, picked.length);
  }
  return best;
}

function lengthOfLis(nums, strict = true) {
  const tails = [];
  for (const x of nums) {
    // the first tail at least x (strict), or greater than x
    let lo = 0, hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (strict ? tails[mid] < x : tails[mid] <= x) lo = mid + 1;
      else hi = mid;
    }
    tails[lo] = x;
  }
  return tails.length;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(lengthOfLis([3, 1, 5, 2, 6]));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const nums = [];
  const size = rnd(11);
  for (let k = 0; k < size; k++) nums.push(rnd(8));
  if (lengthOfLis(nums) !== lisSubsets(nums)) wrong++;
}
console.log("300 random lists: wrong on", wrong);
console.log("[4, 4, 4]: strict", lengthOfLis([4, 4, 4]), ", nondecreasing",
  lengthOfLis([4, 4, 4], false));
const n = 100000;
const nums = Array.from({ length: n }, () => rnd(1000000));
console.log(n, "numbers: length", lengthOfLis(nums),
  "with a binary search each");
```

```text
3
300 random lists: wrong on 0
[4, 4, 4]: strict 1 , nondecreasing 3
100000 numbers: length 620 with a binary search each
```

````

[Solve Longest Increasing Subsequence in the Practice Center](/practice/code/longest-increasing-subsequence/)

## Grow a palindrome around its middle

### By hand

How can bbbab give a palindrome of length four when the longest uninterrupted run of b has length three?

<details><summary>Reveal the reasoning</summary>

Keep both ends and skip the a. The four selected b characters form a palindrome. A subsequence may skip a character inside its interval.

</details>

### Step 1: the slow way

Generate every subsequence and check whether it reads the same backwards. Several branches ask for the best palindrome inside the same boundaries.

````carousel

```python
def palindrome_slow(text):
    # every subsequence, kept if it reads the same backwards
    best = tried = 0
    for mask in range(1 << len(text)):
        tried += 1
        picked = "".join(text[i] for i in range(len(text)) if mask >> i & 1)
        if picked == picked[::-1]:
            best = max(best, len(picked))
    return best, tried


print(palindrome_slow("bbbab"))
for n in (10, 20, 30):
    print(n, "letters:", 2 ** n, "subsequences to test")
```

```text
(4, 32)
10 letters: 1024 subsequences to test
20 letters: 1048576 subsequences to test
30 letters: 1073741824 subsequences to test
```

<!-- slide -->

```javascript
function palindromeSlow(text) {
  // every subsequence, kept if it reads the same backwards
  let best = 0, tried = 0;
  for (let mask = 0; mask < 2 ** text.length; mask++) {
    tried++;
    let picked = "";
    for (let i = 0; i < text.length; i++)
      if ((mask >> i) & 1) picked += text[i];
    if (picked === [...picked].reverse().join(""))
      best = Math.max(best, picked.length);
  }
  return [best, tried];
}

console.log("(" + palindromeSlow("bbbab").join(", ") + ")");
for (const n of [10, 20, 30])
  console.log(n, "letters:", 2 ** n, "subsequences to test");
```

```text
(4, 32)
10 letters: 1024 subsequences to test
20 letters: 1048576 subsequences to test
30 letters: 1073741824 subsequences to test
```

````

For 30 letters that is 1,073,741,824 subsequences to test.

### Step 2: wrap matching ends

Let L(i,j) be the best length inside inclusive endpoints. A singleton gives one and an empty interior gives zero. Equal endpoints wrap an optimal interior. With different endpoints at least one must go. Try both and keep the longer result.

![Input b b b a b. Keep b b b – b.](images/longest-palindromic-subsequence.svg)

*Skip the fourth character to retain four matching letters.*

| Text | Decision | Length |
| --- | --- | --- |
| b | single | 1 |
| bb | wrap empty | 2 |
| ba | drop one | 1 |
| bab | wrap a | 3 |
| bbab | wrap ba | 3 |
| bbbab | wrap bba | 4 |

If endpoints differ no palindrome uses both. When equal, any solution using at most one endpoint can be matched or improved by wrapping an optimal interior with both. Fill shorter intervals first. O(n²) time and space.

### Run the example

````carousel

```python
def palindrome_slow(text):
    # the reference: every subsequence
    best = 0
    for mask in range(1 << len(text)):
        picked = "".join(text[i] for i in range(len(text)) if mask >> i & 1)
        if picked == picked[::-1]:
            best = max(best, len(picked))
    return best


def mirror_length(text):
    n = len(text)
    dp = [[0] * n for _ in range(n)]
    for i in range(n - 1, -1, -1):          # shorter intervals first
        dp[i][i] = 1
        for j in range(i + 1, n):
            if text[i] == text[j]:
                dp[i][j] = 2 + dp[i + 1][j - 1]     # wrap the interior
            else:
                dp[i][j] = max(dp[i + 1][j], dp[i][j - 1])
    return dp[0][-1] if n else 0


def longest_substring(text):
    # the mistake: a palindrome that may not skip letters
    best = 0
    for i in range(len(text)):
        for j in range(i, len(text)):
            piece = text[i:j + 1]
            if piece == piece[::-1]:
                best = max(best, len(piece))
    return best


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(mirror_length("bbbab"), "; as a substring only",
      longest_substring("bbbab"))
wrong = 0
for _ in range(300):
    text = "".join("abc"[rnd(3)] for _ in range(rnd(12)))
    wrong += mirror_length(text) != palindrome_slow(text)
print("300 random strings: wrong on", wrong)
n = 2000
print(n, "letters:", n * n // 2, "interval cells at most")
```

```text
4 ; as a substring only 3
300 random strings: wrong on 0
2000 letters: 2000000 interval cells at most
```

<!-- slide -->

```javascript
function palindromeSlow(text) {
  // the reference: every subsequence
  let best = 0;
  for (let mask = 0; mask < 2 ** text.length; mask++) {
    let picked = "";
    for (let i = 0; i < text.length; i++)
      if ((mask >> i) & 1) picked += text[i];
    if (picked === [...picked].reverse().join(""))
      best = Math.max(best, picked.length);
  }
  return best;
}

function mirrorLength(s) {
  const n = s.length;
  const dp = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = n - 1; i >= 0; i--) {        // shorter intervals first
    dp[i][i] = 1;
    for (let j = i + 1; j < n; j++)
      // equal ends wrap the interior, otherwise drop one end
      dp[i][j] = s[i] === s[j] ? 2 + dp[i + 1][j - 1]
        : Math.max(dp[i + 1][j], dp[i][j - 1]);
  }
  return n ? dp[0][n - 1] : 0;
}

function longestSubstring(text) {
  // the mistake: a palindrome that may not skip letters
  let best = 0;
  for (let i = 0; i < text.length; i++)
    for (let j = i; j < text.length; j++) {
      const piece = text.slice(i, j + 1);
      if (piece === [...piece].reverse().join(""))
        best = Math.max(best, piece.length);
    }
  return best;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(mirrorLength("bbbab"), "; as a substring only",
  longestSubstring("bbbab"));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  let text = "";
  const len = rnd(12);
  for (let k = 0; k < len; k++) text += "abc"[rnd(3)];
  if (mirrorLength(text) !== palindromeSlow(text)) wrong++;
}
console.log("300 random strings: wrong on", wrong);
const n = 2000;
console.log(n, "letters:", (n * n) / 2, "interval cells at most");
```

```text
4 ; as a substring only 3
300 random strings: wrong on 0
2000 letters: 2000000 interval cells at most
```

````

[Solve Longest Palindromic Subsequence in the Practice Center](/practice/code/longest-palindromic-subsequence/)

## Repeat one atom in a pattern

### By hand

Does the pattern `a*b` match b, aaab and axb?

<details><summary>Reveal the reasoning</summary>

It matches b using zero copies of a and aaab using three. It rejects axb. Here the star repeats the preceding atom. The dot matches any single character.

</details>

### Step 1: the slow way

Trying every possible repetition length for each star creates many copies of the same remaining match. We assume a well-formed pattern of lowercase literals, dot and star, without a leading or doubled star.

````carousel

```python
calls = 0


def regex_slow(text, pattern):
    # try every number of copies for each starred atom
    global calls
    calls += 1
    if not pattern:
        return not text
    first = bool(text) and pattern[0] in (".", text[0])
    if len(pattern) >= 2 and pattern[1] == "*":
        if regex_slow(text, pattern[2:]):
            return True
        return first and regex_slow(text[1:], pattern)
    return first and regex_slow(text[1:], pattern[1:])


print(regex_slow("aaab", "a*b"), "after", calls, "calls")
for n in (10, 20, 30):
    calls = 0
    regex_slow("a" * n, "a*" * 5 + "b")
    print(n, "letters, five a* atoms, no match:", calls, "calls")
```

```text
True after 9 calls
10 letters, five a* atoms, no match: 7370 calls
20 letters, five a* atoms, no match: 118909 calls
30 letters, five a* atoms, no match: 701623 calls
```

<!-- slide -->

```javascript
let calls = 0;

function regexSlow(text, pattern) {
  // try every number of copies for each starred atom
  calls++;
  if (!pattern) return !text;
  const first = text.length > 0 &&
    (pattern[0] === "." || pattern[0] === text[0]);
  if (pattern.length >= 2 && pattern[1] === "*") {
    if (regexSlow(text, pattern.slice(2))) return true;
    return first && regexSlow(text.slice(1), pattern);
  }
  return first && regexSlow(text.slice(1), pattern.slice(1));
}

const found = regexSlow("aaab", "a*b");
console.log(found ? "True" : "False", "after", calls, "calls");
for (const n of [10, 20, 30]) {
  calls = 0;
  regexSlow("a".repeat(n), "a*".repeat(5) + "b");
  console.log(n, "letters, five a* atoms, no match:", calls, "calls");
}
```

```text
True after 9 calls
10 letters, five a* atoms, no match: 7370 calls
20 letters, five a* atoms, no match: 118909 calls
30 letters, five a* atoms, no match: 701623 calls
```

````

Thirty letters against five starred atoms take 701,623 calls.

### Step 2: repeat a single atom

Let M(i,j) mean the first i text characters match the first j pattern characters. An ordinary atom reads the diagonal. With a star, skipping the atom and star reads two columns left. If the atom matches, consuming a character reads above in the same column so the star remains active.

| Text vs `a*b` | empty | a | `a*` | `a*b` |
| --- | --- | --- | --- | --- |
| empty | yes | no | yes | no |
| a | no | yes | yes | no |
| aa | no | no | yes | no |
| aab | no | no | no | yes |

For a well-formed pattern of length n and text of length m, the table takes O(mn) time and space for positive lengths. The empty row handles atoms used zero times. A leading star or consecutive stars are outside this grammar.

### Run the example

Assume every star follows a literal or dot. The pattern `a*b` matches `b` and `aaab`.

````carousel

```python
def regex_slow(text, pattern):
    # the reference: every number of copies for each starred atom
    if not pattern:
        return not text
    first = bool(text) and pattern[0] in (".", text[0])
    if len(pattern) >= 2 and pattern[1] == "*":
        return regex_slow(text, pattern[2:]) or (
            first and regex_slow(text[1:], pattern))
    return first and regex_slow(text[1:], pattern[1:])


def matches(text, p):
    dp = [[False] * (len(p) + 1) for _ in range(len(text) + 1)]
    dp[0][0] = True
    for j in range(2, len(p) + 1):
        if p[j - 1] == "*":
            dp[0][j] = dp[0][j - 2]
    for i, letter in enumerate(text, 1):
        for j, token in enumerate(p, 1):
            if token == "*":
                fits = p[j - 2] in (letter, ".")
                # skip the atom and its star, or eat one more letter
                dp[i][j] = dp[i][j - 2] or (fits and dp[i - 1][j])
            else:
                dp[i][j] = token in (letter, ".") and dp[i - 1][j - 1]
    return dp[-1][-1]


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(matches("aaab", "a*b"), matches("b", "a*b"), matches("axb", "a*b"))
wrong = 0
for _ in range(300):
    text = "".join("ab"[rnd(2)] for _ in range(rnd(7)))
    pattern = ""
    for _ in range(rnd(5)):
        pattern += "ab."[rnd(3)] + ("*" if rnd(2) else "")
    wrong += matches(text, pattern) != regex_slow(text, pattern)
print("300 random pairs: wrong on", wrong)
m = n = 2000
print(m, "by", n, ":", (m + 1) * (n + 1), "table cells")
```

```text
True True False
300 random pairs: wrong on 0
2000 by 2000 : 4004001 table cells
```

<!-- slide -->

```javascript
function regexSlow(text, pattern) {
  // the reference: every number of copies for each starred atom
  if (!pattern) return !text;
  const first = text.length > 0 &&
    (pattern[0] === "." || pattern[0] === text[0]);
  if (pattern.length >= 2 && pattern[1] === "*")
    return regexSlow(text, pattern.slice(2)) ||
      (first && regexSlow(text.slice(1), pattern));
  return first && regexSlow(text.slice(1), pattern.slice(1));
}

function matches(text, p) {
  const dp = Array.from({ length: text.length + 1 },
    () => Array(p.length + 1).fill(false));
  dp[0][0] = true;
  for (let j = 2; j <= p.length; j++)
    if (p[j - 1] === "*") dp[0][j] = dp[0][j - 2];
  for (let i = 1; i <= text.length; i++) {
    const fits = (ch) => ch === "." || ch === text[i - 1];
    for (let j = 1; j <= p.length; j++)
      // skip the atom and its star, or eat one more letter
      dp[i][j] = p[j - 1] === "*"
        ? dp[i][j - 2] || (fits(p[j - 2]) && dp[i - 1][j])
        : fits(p[j - 1]) && dp[i - 1][j - 1];
  }
  return dp[text.length][p.length];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

const show = (v) => (v ? "True" : "False");
console.log(show(matches("aaab", "a*b")), show(matches("b", "a*b")),
  show(matches("axb", "a*b")));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  let text = "", pattern = "";
  const len = rnd(7), atoms = rnd(5);
  for (let k = 0; k < len; k++) text += "ab"[rnd(2)];
  for (let k = 0; k < atoms; k++) {
    pattern += "ab."[rnd(3)];
    if (rnd(2)) pattern += "*";
  }
  if (matches(text, pattern) !== regexSlow(text, pattern)) wrong++;
}
console.log("300 random pairs: wrong on", wrong);
const m = 2000, n = 2000;
console.log(m, "by", n, ":", (m + 1) * (n + 1), "table cells");
```

```text
True True False
300 random pairs: wrong on 0
2000 by 2000 : 4004001 table cells
```

````

[Compare with the wildcard exercise](/practice/code/regular-expression-match/), where a star stands alone and can consume any run of characters.

## Index by value when capacity is huge

### By hand

A truck can hold a billion units, but the combined value of its cargo is only 300. How many entries do you need?

<details><summary>Reveal the reasoning</summary>

301 entries including value zero. Store minimum weight at each exact value. A capacity-indexed row would require over a billion.

</details>

### Step 1: the slow way

A normal capacity table is polynomial in the numeric capacity. Changing the unit from tonnes to grams can multiply its size without changing which loads fit.

````carousel

```python
def knapsack_by_capacity(weights, values, capacity):
    # one cell for every unit of capacity
    best = [0] * (capacity + 1)
    cells = 0
    for w, v in zip(weights, values):
        for c in range(capacity, w - 1, -1):
            cells += 1
            best[c] = max(best[c], best[c - w] + v)
    return best[capacity], cells


print(knapsack_by_capacity([6, 4, 3], [4, 3, 2], 7))
for cap in (10 ** 3, 10 ** 5):
    weights = [cap // 3, cap // 4, cap // 5]
    print("capacity", cap, ":", knapsack_by_capacity(weights, [4, 3, 2],
                                                     cap)[1], "cells")
cap = 10 ** 9
print("capacity", cap, ": 100 items need about", 100 * cap, "cells")
```

```text
(5, 11)
capacity 1000 : 2220 cells
capacity 100000 : 221670 cells
capacity 1000000000 : 100 items need about 100000000000 cells
```

<!-- slide -->

```javascript
function knapsackByCapacity(weights, values, capacity) {
  // one cell for every unit of capacity
  const best = Array(capacity + 1).fill(0);
  let cells = 0;
  weights.forEach((w, i) => {
    for (let c = capacity; c >= w; c--) {
      cells++;
      best[c] = Math.max(best[c], best[c - w] + values[i]);
    }
  });
  return [best[capacity], cells];
}

const small = knapsackByCapacity([6, 4, 3], [4, 3, 2], 7);
console.log("(" + small.join(", ") + ")");
for (const cap of [1000, 100000]) {
  const weights = [Math.floor(cap / 3), Math.floor(cap / 4),
    Math.floor(cap / 5)];
  console.log("capacity", cap, ":",
    knapsackByCapacity(weights, [4, 3, 2], cap)[1], "cells");
}
const cap = 10 ** 9;
console.log("capacity", cap, ": 100 items need about", 100 * cap, "cells");
```

```text
(5, 11)
capacity 1000 : 2220 cells
capacity 100000 : 221670 cells
capacity 1000000000 : 100 items need about 100000000000 cells
```

````

A capacity of 10^9 with 100 items needs about 100,000,000,000 cells, while the total value stays tiny.

### Step 2: index by exact value

Reverse the roles. Weight zero attains value zero. Every other value begins unreachable. For each item sweep value totals downward and minimize the weight of taking or skipping it. Return the greatest value whose minimum weight is within the capacity.

| Exact value | 0 | 1 | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- | --- |
| Empty | 0 | ∞ | ∞ | ∞ | ∞ | ∞ |
| Weight 4 value 3 | 0 | ∞ | ∞ | 4 | ∞ | ∞ |
| Weight 3 value 2 | 0 | ∞ | 3 | 4 | ∞ | 7 |

Saving the least weight at a value dominates every heavier way of attaining that value. Descending updates enforce one use. Scan for the largest affordable value. O(nV) time and O(V) space for total value V.

### Run the example

````carousel

```python
from math import inf


def knapsack_by_capacity(weights, values, capacity):
    # the reference: one cell for every unit of capacity
    best = [0] * (capacity + 1)
    for w, v in zip(weights, values):
        for c in range(capacity, w - 1, -1):
            best[c] = max(best[c], best[c - w] + v)
    return best[capacity]


def value_pack(weights, values, capacity):
    total = sum(values)
    weight = [0] + [inf] * total    # lightest load with this exact value
    for w, v in zip(weights, values):
        for s in range(total, v - 1, -1):
            weight[s] = min(weight[s], weight[s - v] + w)
    return max(s for s in range(total + 1) if weight[s] <= capacity)


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(value_pack([6, 4, 3], [4, 3, 2], 7))
wrong = 0
for _ in range(300):
    n = 1 + rnd(7)
    w = [1 + rnd(9) for _ in range(n)]
    v = [1 + rnd(6) for _ in range(n)]
    cap = rnd(30)
    wrong += value_pack(w, v, cap) != knapsack_by_capacity(w, v, cap)
print("300 random cases: wrong on", wrong)
n = 100
w = [10 ** 7 + rnd(1000) for _ in range(n)]
v = [1 + rnd(3) for _ in range(n)]
print("capacity 10**9, 100 items of weight about 10**7:",
      value_pack(w, v, 10 ** 9), "; cells", n * (sum(v) + 1))
```

```text
5
300 random cases: wrong on 0
capacity 10**9, 100 items of weight about 10**7: 202 ; cells 20400
```

<!-- slide -->

```javascript
function knapsackByCapacity(weights, values, capacity) {
  // the reference: one cell for every unit of capacity
  const best = Array(capacity + 1).fill(0);
  weights.forEach((w, i) => {
    for (let c = capacity; c >= w; c--)
      best[c] = Math.max(best[c], best[c - w] + values[i]);
  });
  return best[capacity];
}

function valuePack(weights, values, capacity) {
  const total = values.reduce((a, b) => a + b, 0);
  const dp = Array(total + 1).fill(Infinity);   // lightest load per value
  dp[0] = 0;
  values.forEach((v, i) => {
    for (let s = total; s >= v; s--)
      dp[s] = Math.min(dp[s], dp[s - v] + weights[i]);
  });
  for (let s = total; s >= 0; s--) if (dp[s] <= capacity) return s;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(valuePack([6, 4, 3], [4, 3, 2], 7));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(7);
  const w = [], v = [];
  for (let k = 0; k < n; k++) w.push(1 + rnd(9));
  for (let k = 0; k < n; k++) v.push(1 + rnd(6));
  const cap = rnd(30);
  if (valuePack(w, v, cap) !== knapsackByCapacity(w, v, cap)) wrong++;
}
console.log("300 random cases: wrong on", wrong);
const n = 100;
const w = [], v = [];
for (let k = 0; k < n; k++) w.push(10 ** 7 + rnd(1000));
for (let k = 0; k < n; k++) v.push(1 + rnd(3));
const total = v.reduce((a, b) => a + b, 0);
console.log("capacity 10**9, 100 items of weight about 10**7:",
  valuePack(w, v, 10 ** 9), "; cells", n * (total + 1));
```

```text
5
300 random cases: wrong on 0
capacity 10**9, 100 items of weight about 10**7: 202 ; cells 20400
```

````

[Solve 0-1 Knapsack II in the Practice Center](/practice/code/0-1-knapsack-ii/)

## Optimize the result before the tie-break

### By hand

For [1,2,3], flipping 1 and 2 gives zero. Is that the best answer?

<details><summary>Reveal the reasoning</summary>

The final sum is ideal but two flips are unnecessary. Flipping only 3 reaches the same sum. Return one.

</details>

### Step 1: the slow way

Try all sign assignments, reject negative totals and compare the remaining results by total first and flips second.

````carousel

```python
def flips_slow(nums):
    # every choice of signs: smallest total at least 0, then fewest flips
    best, tried = None, 0
    for mask in range(1 << len(nums)):
        tried += 1
        total = sum(-x if mask >> i & 1 else x for i, x in enumerate(nums))
        if total < 0:
            continue
        key = (total, bin(mask).count("1"))
        if best is None or key < best:
            best = key
    return best[1], tried


print(flips_slow([1, 2, 3]))
for n in (10, 20, 30):
    print(n, "numbers:", 2 ** n, "sign choices")
```

```text
(1, 8)
10 numbers: 1024 sign choices
20 numbers: 1048576 sign choices
30 numbers: 1073741824 sign choices
```

<!-- slide -->

```javascript
function flipsSlow(nums) {
  // every choice of signs: smallest total at least 0, then fewest flips
  let best = null, tried = 0;
  for (let mask = 0; mask < 2 ** nums.length; mask++) {
    tried++;
    let total = 0, flips = 0;
    nums.forEach((x, i) => {
      if ((mask >> i) & 1) {
        total -= x;
        flips++;
      } else total += x;
    });
    if (total < 0) continue;
    if (best === null || total < best[0] ||
        (total === best[0] && flips < best[1])) best = [total, flips];
  }
  return [best[1], tried];
}

console.log("(" + flipsSlow([1, 2, 3]).join(", ") + ")");
for (const n of [10, 20, 30])
  console.log(n, "numbers:", 2 ** n, "sign choices");
```

```text
(1, 8)
10 numbers: 1024 sign choices
20 numbers: 1048576 sign choices
30 numbers: 1073741824 sign choices
```

````

Thirty numbers mean 1,073,741,824 sign choices.

### Step 2: rank two objectives

Flipping a subset of sum s reduces the original total by 2s. Keep s at most half the total. For each exact s record the minimum number of positions. Scan downward from half until the first reachable s. Return its count.

![Original +1 +2 +3. Changed +1 +2 −3.](images/flip-array.svg)

*One flipped sign brings the total to zero.*

| After processing | Sum 0 | Sum 1 | Sum 2 | Sum 3 |
| --- | --- | --- | --- | --- |
| Nothing | 0 | ∞ | ∞ | ∞ |
| 1 | 0 | 1 | ∞ | ∞ |
| 1 and 2 | 0 | 1 | 1 | 2 |
| 1,2,3 | 0 | 1 | 1 | 1 |

A subset of sum s leaves total−2s. Restrict to s at most half the total and minimize item count for each exact s. Scan down to the first reachable sum. O(nS) time and O(S) space for total S.

### Run the example

````carousel

```python
from math import inf


def flips_slow(nums):
    # the reference: every choice of signs
    best = None
    for mask in range(1 << len(nums)):
        total = sum(-x if mask >> i & 1 else x for i, x in enumerate(nums))
        if total >= 0:
            key = (total, bin(mask).count("1"))
            if best is None or key < best:
                best = key
    return best[1]


def fewest_flips(nums):
    limit = sum(nums) // 2
    count = [0] + [inf] * limit     # fewest numbers with this exact sum
    for x in nums:
        for s in range(limit, x - 1, -1):
            count[s] = min(count[s], count[s - x] + 1)
    # the largest reachable flipped sum, then its fewest numbers
    return next(k for k in reversed(count) if k != inf)


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(fewest_flips([1, 2, 3]))
wrong = 0
for _ in range(300):
    nums = [1 + rnd(9) for _ in range(1 + rnd(9))]
    wrong += fewest_flips(nums) != flips_slow(nums)
print("300 random lists: wrong on", wrong)
print("[1, 2, 3] with no flips: total 6;",
      "fewest flips first would stop there")
n, total = 100, 5000
print(n, "numbers, total", total, ":", n * (total // 2), "updates at most")
```

```text
1
300 random lists: wrong on 0
[1, 2, 3] with no flips: total 6; fewest flips first would stop there
100 numbers, total 5000 : 250000 updates at most
```

<!-- slide -->

```javascript
function flipsSlow(nums) {
  // the reference: every choice of signs
  let best = null;
  for (let mask = 0; mask < 2 ** nums.length; mask++) {
    let total = 0, flips = 0;
    nums.forEach((x, i) => {
      if ((mask >> i) & 1) {
        total -= x;
        flips++;
      } else total += x;
    });
    if (total < 0) continue;
    if (best === null || total < best[0] ||
        (total === best[0] && flips < best[1])) best = [total, flips];
  }
  return best[1];
}

function fewestFlips(nums) {
  const limit = Math.floor(nums.reduce((a, b) => a + b, 0) / 2);
  const count = Array(limit + 1).fill(Infinity);   // fewest numbers per sum
  count[0] = 0;
  for (const x of nums)
    for (let s = limit; s >= x; s--)
      count[s] = Math.min(count[s], count[s - x] + 1);
  // the largest reachable flipped sum, then its fewest numbers
  for (let s = limit; s >= 0; s--) if (count[s] < Infinity) return count[s];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(fewestFlips([1, 2, 3]));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const nums = [];
  const size = 1 + rnd(9);
  for (let k = 0; k < size; k++) nums.push(1 + rnd(9));
  if (fewestFlips(nums) !== flipsSlow(nums)) wrong++;
}
console.log("300 random lists: wrong on", wrong);
console.log("[1, 2, 3] with no flips: total 6;",
  "fewest flips first would stop there");
const n = 100, total = 5000;
console.log(n, "numbers, total", total, ":", n * Math.floor(total / 2),
  "updates at most");
```

```text
1
300 random lists: wrong on 0
[1, 2, 3] with no flips: total 6; fewest flips first would stop there
100 numbers, total 5000 : 250000 updates at most
```

````

[Solve Flip Array in the Practice Center](/practice/code/flip-array/)

## Tricks and traps

| Task | Technique | Watch for |
|---|---|---|
| Keep the smallest useful tail | Search minimum tails | Extending through equality |
| Grow a palindrome around its middle | Wrap matching ends | Confusing a subsequence with a substring |
| Repeat one atom in a pattern | Repeat a single atom | Dropping just the star |
| Index by value when capacity is huge | Index by exact value | Allocating one cell per huge capacity |
| Optimize the result before the tie-break | Rank two objectives | Using the same index twice |

## Cheat sheet

| Task | Compressed state | Move | Cost |
|---|---|---|---|
| Keep the smallest useful tail | smallest tail for each length | replace the first tail at least x | O(n log n) |
| Grow a palindrome around its middle | best length in an interval | wrap equal ends, else drop one | O(n²) |
| Repeat one atom in a pattern | does the pattern prefix match the text prefix | star: skip two columns, or eat a letter | O(mn) |
| Index by value when capacity is huge | lightest load for an exact value | descending sweep over values | O(nV) |
| Optimize the result before the tie-break | fewest numbers for an exact sum | largest reachable sum up to half | O(nS) |

## Practice

**1.** Which tail gets replaced for strict LIS?

<details><summary>Check your answer</summary>

First tail at least x. Equality replaces instead of extending.

</details>

**2.** What is the palindrome subsequence length of bbbab?

<details><summary>Check your answer</summary>

4. Delete a and retain four copies of b.

</details>

**3.** How far left does skipping a regex atom and star move?

<details><summary>Check your answer</summary>

Two columns. The optional unit contains both tokens.

</details>

**4.** For [1,2,3], how many flips optimally achieve zero?

<details><summary>Check your answer</summary>

1. Flipping the three beats flipping one and two on the tie-break.

</details>

## Project · Report a trend

Build a trend analyzer that prints the length after every sample. Compare the fast method with a quadratic reference on repeated, descending and alternating inputs. Store predecessors and return a real trend, then verify its indices and values both strictly increase.

## Interview questions

> [!interview] Which comparison gives a nondecreasing subsequence?
> Replace the first tail strictly greater than the current value. Equal values can then extend the chain. For [4,4,4] the strict length is one and the nondecreasing length is three.

> [!interview] Can a rolling row recover the actual palindrome?
> A row can preserve the length if you save the old interior diagonal, but it loses earlier decisions. Keep the full table for a straightforward reconstruction or recompute the choices.

> [!interview] Why does the skip move go two columns left?
> The two characters form one optional unit. Moving one column left would leave its atom compulsory and reject b against a*b. A glob star stands alone, which is why its skip is only one column.

> [!interview] When would you go back to weight indexing?
> Compare capacity with total value and include numeric precision. Integer weights with a small capacity can be cheaper. If both dimensions are enormous, a dense array in either direction may be unsuitable.

> [!interview] Why not minimize flips before minimizing the sum?
> With positive inputs doing nothing is feasible and always uses the fewest flips. It often leaves the worst residual. The order of the objectives is part of the problem.

## Quiz

1. What is the strict LIS length of [4,4,4]?
2. Can the final tails array always be printed as a witness?
3. How long is a singleton palindrome?
4. What can regex a* match?
5. What belongs in an exact-value slot?
6. What upper bound keeps a flipped total nonnegative?

<details><summary>Check your answers</summary>

1. 1. Equal neighbors cannot extend a strict chain.
2. No. Replacements can put late indices before earlier ones.
3. 1. Its only letter mirrors itself.
4. Empty text. It repeats only the atom a, possibly zero times.
5. Minimum weight. Lighter solutions allow all extensions available to heavier ones.
6. Half the original sum rounded down. The residual must satisfy total−2s at least zero.

</details>

[Take the full 16-question quiz with explanations](/practice/quiz/dynamic-programming-5/)

## Glossary

- **Compressed state** — A smaller table that keeps only what every future step can still use.
- **Tail** — Smallest final value seen for an increasing subsequence of a fixed length.
- **Interval** — A contiguous range of input positions describing a smaller problem.
- **Atom** — A literal or dot that can be followed by a repetition star.
- **Dominance** — One state makes every future choice of another state at least as feasible.
- **Secondary objective** — A preference applied only among equally good primary answers.

## Practice problems for this lecture

Use the examples above for subsequences. In the assigned set, apply [capacity loops](../03-dynamic-programming-3/README.md) to rods and coins, then preview [interval splits](../06-dynamic-programming-6/README.md) with chords.

| Problem | What to work out | Level | |
|---|---|---|---|
| Cutting a Rod | Try every first piece | Medium | [Solve it now](/practice/code/cutting-a-rod/) |
| Coin Sum Infinite | Count multisets | Medium | [Solve it now](/practice/code/coin-sum-infinite/) |
| 0-1 Knapsack II | Index by exact value | Medium | [Solve it now](/practice/code/0-1-knapsack-ii/) |
| Flip Array | Rank two objectives | Medium | [Solve it now](/practice/code/flip-array/) |
| Intersecting Chords in a Circle | Choose the first partner | Medium | [Solve it now](/practice/code/intersecting-chords-in-a-circle/) |

## Go deeper on the site

- [Lecture 77 on the problem map](/practice/problem-map/#lecture-77)
- [Advanced DSA 4](../README.md)
- [Dynamic Programming 4](../04-dynamic-programming-4/README.md)

## Further reading & sources

- [CP-Algorithms · Longest increasing subsequence](https://cp-algorithms.com/dynamic_programming/longest_increasing_subsequence.html): the O(n²) table, and the O(n log n) version where d[l] is the smallest element at which an increasing subsequence of length l ends
- [Wikipedia · Longest increasing subsequence](https://en.wikipedia.org/wiki/Longest_increasing_subsequence): the efficient algorithm with arrays and binary searching
- [Wikipedia · Knapsack problem](https://en.wikipedia.org/wiki/Knapsack_problem): the dynamic program is pseudo-polynomial, which is why a huge numeric capacity is a problem

## Next

Previous: [Dynamic Programming 4](../04-dynamic-programming-4/README.md) · Next: [Dynamic Programming 6](../06-dynamic-programming-6/README.md) · Track overview: [Track: Advanced DSA 4](../README.md)
