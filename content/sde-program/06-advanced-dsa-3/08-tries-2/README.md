# Tries 2

<!-- hero: bits -->
**Track 06: Advanced DSA 3 · Lecture 67 of 182 · Day 70** · Prerequisites: [Tries 1](../07-tries-1/README.md) and [Tree traversals](../../05-advanced-dsa-2/14-trees-1/README.md).

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/06-advanced-dsa-3/08-tries-2.pdf) (9 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. Pad keys to align corresponding bit positions.
> 2. Choose an opposite bit from high to low.
> 3. Query earlier prefixes and keep their latest indices.
> 4. Propagate only the difference on replacement.
> 5. Check for shorter, equal and longer numbers.

## Roadmap

A dashboard stores 16 on/off settings in a number. It wants the pair with the largest numeric XOR, so a disagreement at the highest switch outweighs every lower switch combined. How can you choose a partner without comparing every pair?

> [!key] Follow a fixed-width path from the most significant bit. Prefer an opposite bit when maximizing XOR. For other applications, the same prefix tree can store a total, detect a conflict or identify the first unique path.

![A two-bit index. ∅ connects to 0. ∅ connects to 1. 0 connects to 00. 0 connects to 01. 1 connects to 10. 1 connects to 11.](images/overview.svg)

*Query 01 chooses 10. 01 XOR 10 = 11.*

## Choose a distinguishing prefix

### By hand

Which prefixes distinguish 000, 001 and 110?

<details><summary>Reveal the reasoning</summary>

000 and 001 need all three bits. The single bit 1 identifies 110. A leading zero is part of the path.

</details>

### Step 1 · Start with a direct approach

Pairwise comparison of n keys of width W can cost O(n²W).

### Step 2 · Pad keys to align corresponding bit positions

Count distinct keys below each node. Descend to the first count of one. Preserve width when converting numbers to bit strings, otherwise the same depth can describe different place values.

| Path | First count | Second | Third | Shortest |
| --- | --- | --- | --- | --- |
| 000 | 2 | 2 | 1 | 000 |
| 001 | 2 | 2 | 1 | 001 |
| 110 | 1 | 1 | 1 | 1 |

Construction and all lookups take O(nW). A variable-length word can be a prefix of another, so counts may never reach one. Numeric XOR still needs access to the full suffix after uniqueness.

### Run the example

````carousel

```python
def unique_prefixes(words):
    root = {}
    for word in words:
        p = root
        for ch in word:
            p = p.setdefault(ch, {})
            p['#'] = p.get('#', 0) + 1
    out = []
    for word in words:
        p = root
        for i, ch in enumerate(word, 1):
            p = p[ch]
            if p['#'] == 1:
                out.append(word[:i])
                break
        else:
            out.append(None)
    return out
print(unique_prefixes(["000","001","110"]))
print(unique_prefixes(["0","01"]), unique_prefixes(["1"]), unique_prefixes([]))
```

```text
['000', '001', '1']
[None, '01'] ['1'] []
```

<!-- slide -->

```javascript
function unique_prefixes(words) {
  const root = {};
  for (const word of words) {
    let p = root;
    for (const ch of word) {
      p = (p[ch] ??= {count: 0});
      p.count++;
    }
  }
  return words.map(word => {
    let p = root;
    for (let i = 0; i < word.length; i++) {
      p = p[word[i]];
      if (p.count === 1) return word.slice(0, i + 1);
    }
    return null;
  });
}
console.log(JSON.stringify(unique_prefixes(["000","001","110"])));
console.log(JSON.stringify([unique_prefixes(["0","01"]), unique_prefixes(["1"]), unique_prefixes([])]));
```

```text
["000","001","1"]
[[null,"01"],["1"],[]]
```

````

[Solve Shortest Unique Prefix in the Practice Center](/practice/code/shortest-unique-prefix/)

In the practice problem the same rule applies to lowercase words. The digit strings above demonstrate the rule on padded binary keys.

## Maximize XOR over a pair

### By hand

Choose a partner for 5 among 3, 10 and 12 using four bits. Is the largest number the best partner?

<details><summary>Reveal the reasoning</summary>

5 XOR 3 = 6, 5 XOR 10 = 15 and 5 XOR 12 = 9. Partner 10 wins.

</details>

### Step 1 · Start with a direct approach

Compare every index pair. With 20,000 entries that requires 199,990,000 pair scores.

### Step 2 · Choose an opposite bit from high to low

Insert the first number. For each later number search earlier paths from bit 15 down to 0. Follow the opposite bit if present and set that result bit, otherwise follow the matching edge. Insert the current number only after querying.

![All four positions differ. Their weights add to 8 + 4 + 2 + 1 = 15.](images/partner.svg)

*All four positions differ. Their weights add to 8 + 4 + 2 + 1 = 15.*

| Query bit | Desired | Candidates left | Score so far |
| --- | --- | --- | --- |
| 0 | 1 | 10 12 | 8 |
| 1 | 0 | 10 | 12 |
| 0 | 1 | 10 | 14 |
| 1 | 0 | 10 | 15 |

A high bit worth 2^b exceeds the sum 2^b − 1 of all lower weights. The greedy choice is therefore final. Each operation takes O(W) with at most 1 + nW nodes. Equal values at distinct indices are legal.

Compare the four-bit queries. Predict where the search will have to accept a matching bit.

<!-- play: trie-bits -->

### Run the example

````carousel

```python
def maximum_xor(nums):
    root = {}
    def put(x, idx):
        p = root
        for shift in range(15, -1, -1):
            b = (x >> shift) & 1
            p = p.setdefault(b, {})
        p['index'] = idx
    def query(x):
        p, score = root, 0
        for shift in range(15, -1, -1):
            b = (x >> shift) & 1
            if 1-b in p:
                p = p[1-b]
                score |= 1 << shift
            else:
                p = p[b]
        return score, p['index']
    put(nums[0], 0)
    best = 0
    for i in range(1, len(nums)):
        best = max(best, query(nums[i])[0])
        put(nums[i], i)
    return best
print(maximum_xor([3,10,12,5]))
print(maximum_xor([7]), maximum_xor([5,5]), maximum_xor([0,0,0]), maximum_xor([1,2]))
```

```text
15
0 0 0 3
```

<!-- slide -->

```javascript
function binaryIndex() {
  const root = {};
  function put(x, i) {
    let p = root;
    for (let b = 15; b >= 0; b--) {
      const bit = (x >> b) & 1;
      p = (p[bit] ??= {});
    }
    p.index = i;
  }
  function query(x) {
    let p = root, score = 0;
    for (let b = 15; b >= 0; b--) {
      const bit = (x >> b) & 1;
      if (p[1-bit]) {
        score |= 1 << b;
        p = p[1-bit];
      } else p = p[bit];
    }
    return [score, p.index];
  }
  return {put, query};
}

function maximum_xor(nums) {
  const index = binaryIndex();
  index.put(nums[0], 0);
  let best = 0;
  for (let i = 1; i < nums.length; i++) {
    const [score] = index.query(nums[i]);
    best = Math.max(best, score);
    index.put(nums[i], i);
  }
  return best;
}
console.log(JSON.stringify(maximum_xor([3,10,12,5])));
console.log(JSON.stringify([maximum_xor([7]), maximum_xor([5,5]), maximum_xor([0,0,0]), maximum_xor([1,2])]));
```

```text
15
[0,0,0,3]
```

````

### Check it against brute force

The greedy descent is easy to get subtly wrong, so test it. The check below builds the trie over a whole list, queries each number against all of them and compares with the O(n²) answer on 2000 random lists. The two last numbers show the width limit: with 16 bits the highest usable bit is 15, so `2 ** 15` against 0 scores 32768, and keys of 2¹⁶ or more would need a wider trie.

````carousel

```python
def trie_xor(nums):
    root = {}
    for x in nums:
        p = root
        for shift in range(15, -1, -1):
            p = p.setdefault((x >> shift) & 1, {})
    best = 0
    for x in nums:
        p, score = root, 0
        for shift in range(15, -1, -1):
            b = (x >> shift) & 1
            if 1 - b in p:
                p, score = p[1 - b], score | (1 << shift)
            else:
                p = p[b]
        best = max(best, score)
    return best

seed = 11
def rnd(n):
    global seed
    seed = seed * 48271 % 2147483647
    return seed % n

for case in range(2000):
    nums = [rnd(1 << (rnd(15) + 1)) for _ in range(rnd(6) + 1)]
    slow = max(a ^ b for a in nums for b in nums)
    assert trie_xor(nums) == slow, nums
print("2000 random lists match brute force")
print(trie_xor([2 ** 15, 0]), trie_xor([32767, 0]))
```

```text
2000 random lists match brute force
32768 32767
```

<!-- slide -->

```javascript
function trieXor(nums) {
  const root = {};
  for (const x of nums) {
    let p = root;
    for (let b = 15; b >= 0; b--) p = (p[(x >> b) & 1] ??= {});
  }
  let best = 0;
  for (const x of nums) {
    let p = root, score = 0;
    for (let b = 15; b >= 0; b--) {
      const bit = (x >> b) & 1;
      if (p[1 - bit]) { p = p[1 - bit]; score |= 1 << b; }
      else p = p[bit];
    }
    best = Math.max(best, score);
  }
  return best;
}

let seed = 11;
const rnd = n => (seed = seed * 48271 % 2147483647) % n;
for (let c = 0; c < 2000; c++) {
  const nums = [];
  for (let k = rnd(6) + 1; k > 0; k--) nums.push(rnd(1 << (rnd(15) + 1)));
  let slow = 0;
  for (const a of nums) for (const b of nums) slow = Math.max(slow, a ^ b);
  if (trieXor(nums) !== slow) throw Error("mismatch " + nums);
}
console.log("2000 random lists match brute force");
console.log(trieXor([2 ** 15, 0]), trieXor([32767, 0]));
```

```text
2000 random lists match brute force
32768 32767
```

````

[Solve Maximum XOR in the Practice Center](/practice/code/maximum-xor/)

## Turn an interval into two prefixes

### By hand

For [1,2,3], both [1,2] and [3] score 3. Which inclusive indices win?

<details><summary>Reveal the reasoning</summary>

(2,2). The one-element interval is shorter. If lengths also tie, choose the smaller start.

</details>

### Step 1 · Start with a direct approach

Fix a start, extend the end and maintain a running XOR. This takes quadratic time but only constant working space.

### Step 2 · Query earlier prefixes and keep their latest indices

Equal prefix contributions cancel. For an exclusive end j, query P[j] against earlier P[i]. The score is P[j] XOR P[i] and the inclusive answer is (i,j−1). Seed zero at index 0. Query before inserting to exclude empty intervals.

![Cancel prefix 2 from prefix 3. Only the value at index 2 remains.](images/prefixes.svg)

*Cancel prefix 2 from prefix 3. Only the value at index 2 remains.*

| j | P[j] | Partner index i | Interval | Score |
| --- | --- | --- | --- | --- |
| 1 | 1 | 0 | 0..0 | 1 |
| 2 | 3 | 0 | 0..1 | 3 |
| 3 | 0 | 2 | 2..2 | 3 |

Store the latest index at a repeated prefix leaf. For a fixed end it gives the shortest interval with that score. Compare candidates globally by score descending, length ascending, then start ascending. Time and worst-case storage are O(nW).

### Run the example

````carousel

```python
def best_segment(nums):
    root = {}
    def put(x, idx):
        p = root
        for shift in range(15, -1, -1):
            b = (x >> shift) & 1
            p = p.setdefault(b, {})
        p['index'] = idx
    def query(x):
        p, score = root, 0
        for shift in range(15, -1, -1):
            b = (x >> shift) & 1
            if 1-b in p:
                p = p[1-b]
                score |= 1 << shift
            else:
                p = p[b]
        return score, p['index']
    put(0, 0)
    prefix = 0
    best = None
    for end, value in enumerate(nums):
        prefix ^= value
        score, start = query(prefix)
        rank = (score, -(end-start+1), -start)
        if best is None or rank > best:
            best, answer = rank, (start, end)
        put(prefix, end+1)
    return answer
print(best_segment([1,2,3]))
print(best_segment([0]), best_segment([5,5,5]), best_segment([3,3]), best_segment([4,1]))
```

```text
(2, 2)
(0, 0) (0, 0) (0, 0) (0, 1)
```

<!-- slide -->

```javascript
function binaryIndex() {
  const root = {};
  function put(x, i) {
    let p = root;
    for (let b = 15; b >= 0; b--) {
      const bit = (x >> b) & 1;
      p = (p[bit] ??= {});
    }
    p.index = i;
  }
  function query(x) {
    let p = root, score = 0;
    for (let b = 15; b >= 0; b--) {
      const bit = (x >> b) & 1;
      if (p[1-bit]) {
        score |= 1 << b;
        p = p[1-bit];
      } else p = p[bit];
    }
    return [score, p.index];
  }
  return {put, query};
}

function best_segment(nums) {
  const index = binaryIndex();
  index.put(0, 0);
  let prefix = 0, best = -1, start = 0, length = 0;
  for (let j = 1; j <= nums.length; j++) {
    prefix ^= nums[j - 1];
    const [score, i] = index.query(prefix);
    const shorter = j-i < length || (j-i === length && i < start);
    if (score > best || (score === best && shorter)) {
      best = score;
      length = j-i;
      start = i;
    }
    index.put(prefix, j);
  }
  return [start, start + length - 1];
}
console.log(JSON.stringify(best_segment([1,2,3])));
console.log(JSON.stringify([best_segment([0]), best_segment([5,5,5]), best_segment([3,3]), best_segment([4,1])]));
```

```text
[2,2]
[[0,0],[0,0],[0,0],[0,1]]
```

````

[Solve Maximum XOR Subarray in the Practice Center](/practice/code/maximum-xor-subarray/)

## Replace a value in a prefix total

### By hand

Put app = 4, apple = 7, then app = −2. What is the sum for app?

<details><summary>Reveal the reasoning</summary>

5. The change for app is −6, which takes the old total of 11 down to 5.

</details>

### Step 1 · Start with a direct approach

Scan every stored key on each sum request and test whether it starts with the prefix. A hot prefix repeats the same additions.

### Step 2 · Propagate only the difference on replacement

Remember the old value by full key. Add the difference to the root and each node on the key path. A query follows its prefix and returns the stored sum, or zero if missing.

| Update | Delta | Root | app | apple |
| --- | --- | --- | --- | --- |
| app = 4 | 4 | 4 | 4 | 0 |
| apple = 7 | 7 | 11 | 11 | 7 |
| app = −2 | −6 | 5 | 5 | 7 |

Updates and reads take expected O(L + 1) time. A zero sum can hide several entries with opposite signs. Never prune by sum alone.

### Run the example

````carousel

```python
def map_sums(operations):
    root, old, result = {}, {}, []
    for op, key, *args in operations:
        p = root
        if op == 'put':
            delta = args[0] - old.get(key, 0)
            old[key] = args[0]
            for ch in '^' + key:
                p = p.setdefault(ch, {})
                p['#'] = p.get('#', 0) + delta
        else:
            for ch in '^' + key:
                p = p.get(ch, {})
            result.append(p.get('#', 0))
    return result
print(map_sums([["put","app",4],["put","apple",7],["put","app",-2],["sum","app"]]))
print(map_sums([["sum","a"],["put","a",0],["sum","a"],["put","ab",3],["put","ab",3],["sum","a"],["sum","abc"]]))
```

```text
[5]
[0, 0, 3, 0]
```

<!-- slide -->

```javascript
function map_sums(operations) {
  const root = {sum: 0}, old = new Map(), out = [];
  for (const [op, word, value] of operations) {
    let p = root;
    if (op === "put") {
      const delta = value - (old.get(word) ?? 0);
      old.set(word, value);
      p.sum += delta;
      for (const ch of word) {
        p = (p[ch] ??= {sum: 0});
        p.sum += delta;
      }
    } else {
      for (const ch of word) p = p?.[ch];
      out.push(p?.sum ?? 0);
    }
  }
  return out;
}
console.log(JSON.stringify(map_sums([["put","app",4],["put","apple",7],["put","app",-2],["sum","app"]])));
console.log(JSON.stringify(map_sums([["sum","a"],["put","a",0],["sum","a"],["put","ab",3],["put","ab",3],["sum","a"],["sum","abc"]])));
```

```text
[5]
[0,0,3,0]
```

````

[Solve Map Sum Pairs! in the Practice Center](/practice/code/map-sum-pairs/)

## Validate a phone directory

### By hand

Can 01 and 012 coexist? Does changing insertion order help?

<details><summary>Reveal the reasoning</summary>

No in either order. Dialing 01 leaves it unclear whether to connect or wait. The leading zero must be preserved.

</details>

### Step 1 · Start with a direct approach

Compare all pairs of strings in both directions. A sorted copy also works offline by checking adjacent strings.

### Step 2 · Check for shorter, equal and longer numbers

While walking a new number, reject an existing terminal before the next digit. At the endpoint reject a terminal for duplication or any children for a longer stored number. Otherwise mark it complete.

| Existing | New | Conflict |
| --- | --- | --- |
| 01 | 012 | terminal on the way |
| 012 | 01 | children at end |
| 01 | 01 | duplicate |
| 01 | 02 | none |

A complete batch takes O(S) time and space for S digits with fixed alphabet size ten. An empty directory is valid. Numbers are strings throughout.

### Run the example

````carousel

```python
def valid_directory(numbers):
    root = {}
    for number in numbers:
        p = root
        for digit in number:
            if '#' in p:
                return False
            p = p.setdefault(digit, {})
        if p:
            return False
        p['#'] = True
    return True
print(valid_directory(["012","01"]))
print(valid_directory([]), valid_directory(["01","01"]), valid_directory(["01","02"]), valid_directory(["01","012"]))
```

```text
False
True False True False
```

<!-- slide -->

```javascript
function valid_directory(numbers) {
  const root = {};
  for (const number of numbers) {
    let p = root;
    for (const digit of number) {
      if (p.end) return false;
      p = (p[digit] ??= {});
    }
    if (p.end || Object.keys(p).length) return false;
    p.end = true;
  }
  return true;
}
console.log(JSON.stringify(valid_directory(["012","01"])));
console.log(JSON.stringify([valid_directory([]), valid_directory(["01","01"]), valid_directory(["01","02"]), valid_directory(["01","012"])]));
```

```text
false
[true,false,true,false]
```

````

[Solve Valid Phone Directory! in the Practice Center](/practice/code/valid-phone-directory/)

## Tricks and traps

| Task | Watch for | Rule |
|---|---|---|
| Distinguish fixed-width keys | Dropping significant path zeros | Pad keys to align corresponding bit positions. |
| Maximize a pair score | Counting mismatches instead of weights | Choose an opposite bit from high to low. |
| Maximize interval XOR | Letting an empty interval win | Query earlier prefixes and keep their latest indices. |
| Update a prefix sum | Adding the full value twice | Propagate only the difference on replacement. |
| Reject ambiguous numbers | Checking only one insertion order | Check for shorter, equal and longer numbers. |

## Cheat sheet

- **Shared depth.** Construction and all lookups take O(nW). A variable-length word can be a prefix of another, so counts may never reach one. Numeric XOR still needs access to the full suffix after uniqueness.
- **Binary trie.** A high bit worth 2^b exceeds the sum 2^b − 1 of all lower weights. The greedy choice is therefore final. Each operation takes O(W) with at most 1 + nW nodes. Equal values at distinct indices are legal.
- **Prefix XOR.** Store the latest index at a repeated prefix leaf. For a fixed end it gives the shortest interval with that score. Compare candidates globally by score descending, length ascending, then start ascending. Time and worst-case storage are O(nW).
- **Delta.** Updates and reads take expected O(L + 1) time. A zero sum can hide several entries with opposite signs. Never prune by sum alone.
- **Prefix-free set.** A complete batch takes O(S) time and space for S digits with fixed alphabet size ten. An empty directory is valid. Numbers are strings throughout.

## Practice

**1.** Why pad short values on the left?

<details><summary>Answer</summary>

Align bit weights. The same depth must examine the same power of two.

</details>

**2.** Two distinct positions both hold 9. What is their XOR?

<details><summary>Answer</summary>

0. Equal bits cancel at every position.

</details>

**3.** Which duplicate prefix gives the shortest interval for a fixed end?

<details><summary>Answer</summary>

Latest earlier occurrence. Moving the start forward shortens the interval.

</details>

**4.** Inserting 41 after 412 fails which check?

<details><summary>Answer</summary>

Children at the endpoint. The new number would be a prefix of the old one.

</details>

## Project · Compare a stream of readings

Build a stream inspector. On each new reading update the best pair and best contiguous interval. Print the winning endpoints and score. Compare against exhaustive enumeration for every array of length one to four over 0, 1, 2 and 3, skipping pair queries on singletons.

## Interview questions

> [!interview] How do duplicates change the meaning?
> A prefix can distinguish a value from other values but cannot distinguish equal records. Decide whether counts represent unique values or positions. Store positions at leaves for pair and interval queries.

> [!interview] Why fix width at sixteen?
> The inputs are unsigned values from 0 to 65,535 inclusive. Sixteen levels include the top bit and represent zero uniformly. Larger inputs would need a wider representation and signed ordering would require a separate policy.

> [!interview] How do you constrain the interval length to at most K?
> Before querying end j, evict indices below j−K. Keep occurrence queues at leaves and counts along paths. An edge with zero live count must be ignored. The newest remaining copy still wins the length tie.

> [!interview] What if an identical update is replayed?
> The second delta is zero. Adding the entire submitted value twice would inflate the total. This is why a replacement needs the previous exact value as well as the aggregate.

> [!interview] Why is an adjacent comparison enough after sorting?
> All extensions of a prefix occur consecutively just after that prefix in lexicographic order. If a conflict exists the shorter number is followed immediately by a conflicting extension or an equal copy.

## Quiz

1. How many bits represent every unsigned value through 65,535?
2. What is the sum of weights strictly below bit 5?
3. Why query earlier entries before inserting the current one?
4. Which duplicate prefix gives the shortest interval for a fixed end?
5. A prefix total equals zero. Can it still have entries?
6. Why keep telephone numbers as strings?

<details><summary>Check your answers</summary>

1. 16. Sixteen bits give 65,536 different patterns.
2. 31. The lower five bits can contribute at most 2^5 minus one.
3. Ensure distinct indices. Every returned partner is strictly earlier.
4. Latest earlier occurrence. Moving the start forward shortens the interval.
5. Yes, signed values can cancel. Positive and negative values can coexist.
6. Preserve leading zeros. Converting 01 to 1 would merge distinct digit paths.

</details>

[Take the full 16-question quiz with explanations](/practice/quiz/tries-2/)

## Glossary

- **Shared depth** — The number of leading characters or bits two paths have in common.
- **Binary trie** — A prefix tree with one edge for each possible bit.
- **Prefix XOR** — The XOR of the first i values, with P[0] equal to zero.
- **Delta** — New value minus the previous value of the same key.
- **Prefix-free set** — A collection in which no entry starts with another entry.

## Practice problems for this lecture

| Problem | What to work out | Level | |
|---|---|---|---|
| Maximum XOR | Maximize a pair score | Medium | [Solve it now](/practice/code/maximum-xor/) |
| Maximum XOR Subarray | Maximize interval XOR | Medium | [Solve it now](/practice/code/maximum-xor-subarray/) |
| Map Sum Pairs! | Update a prefix sum | Medium | [Solve it now](/practice/code/map-sum-pairs/) |
| Valid Phone Directory! | Reject ambiguous numbers | Medium | [Solve it now](/practice/code/valid-phone-directory/) |

## Go deeper on the site

- [Lecture 67 on the problem map](/practice/problem-map/#lecture-67)
- [Queues and deques](../02-queues-and-deques/README.md)
- [Advanced DSA 3](../README.md)

## Further reading & sources

- [Princeton Algorithms · Tries](https://algs4.cs.princeton.edu/52trie/)

## Next

Previous: [Tries 1](../07-tries-1/README.md) · Next: [Heaps 1](../09-heaps-1/README.md) · Track overview: [Track: Advanced DSA 3](../README.md)
