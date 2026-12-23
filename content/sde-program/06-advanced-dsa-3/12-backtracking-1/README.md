# Backtracking 1

<!-- hero: recursion -->
**Track 06: Advanced DSA 3 · Lecture 71 of 182 · Day 74** · Prerequisites: [Tree traversals](../../05-advanced-dsa-2/14-trees-1/README.md) and [Greedy Algorithms](../11-greedy-algorithms/README.md).

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/06-advanced-dsa-3/12-backtracking-1.pdf) (10 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. Write down what one call represents.
> 2. Choose increasing indices when order does not matter.
> 3. Keep the same index only when reuse is legal.
> 4. Copy completed answers before undoing a choice.
> 5. Check that a pruning rule rules out every possible continuation.

## Roadmap

A shop offers a mug, a notebook and a pen. Choosing a mug and a pen gives the same bundle whichever one goes into the basket first. Printing their names on a gift card is different. The order matters. That small change alters which choices the next recursive call may make.

> [!key] Backtracking tries one choice, explores what follows and restores the state before the next choice. Define whether order matters, whether a position can be reused and exactly when a partial answer becomes a result.

![Each branch decides whether one more item joins the basket.](images/bundles.svg)

*At each fork, skip on the left or take on the right. The mug costs 2 and the pen costs 3.*

## The backtracking template

A call owns the current path. If the path already qualifies, copy it into the result. Otherwise, or if a longer path can also qualify, examine the legal next choices. For each one, **choose, explore, undo**. The next sibling must see the path exactly as it was before that choice.

## Enumerate the baskets

### By hand

A mug costs 2 and a pen costs 3. If buying nothing is allowed, how many baskets exist?

<details><summary>Reveal the reasoning</summary>

Four. They are [], [2], [3] and [2,3]. Buying the pen before the mug does not create another basket.

</details>

### Step 1 · Generate orders then deduplicate

Generating every possible order then discarding repeated baskets creates unnecessary work. For n distinct items the full basket alone would appear n! times.

### Step 2 · Emit on entry and advance past the chosen position

At the top of each call save a copy of the current basket. Loop from the first unused index. Take one item, recurse starting just after it, then pop it. This visits the same subsets as a tree of take-or-skip decisions, with no need to remember rejected items.

| Current path | Next index | Saved copy | Return to |
| --- | --- | --- | --- |
| empty | 0 | [] | finish |
| 2 | 1 | [2] | empty |
| 2 then 3 | 2 | [2,3] | 2 |
| 3 | 2 | [3] | empty |

There are 2^n subsets. Copying them takes O(n·2^n) time, with O(n) working space beyond the answers.

Choose two items and follow the take-or-skip version. Compare the final baskets with the increasing-index version below.

<!-- play: subset-choices -->

### Run the example

````carousel

```python
def subsets(nums):
    result = []
    chosen = []

    def build(start):
        result.append(chosen[:])               # whatever is chosen so far is a subset (store a copy: chosen keeps changing)
        for i in range(start, len(nums)):
            chosen.append(nums[i])             # choose
            build(i + 1)                       # explore every subset that extends it
            chosen.pop()                       # un-choose, so the next branch starts clean

    build(0)
    return result

print(subsets([2,3]))
```

```text
[[], [2], [2, 3], [3]]
```

<!-- slide -->

```javascript
function subsets(nums) {
  const out = [], path = [];
  function visit(start) {
    out.push([...path]);
    for (let i = start; i < nums.length; i++) {
      path.push(nums[i]);
      visit(i+1);
      path.pop();
    }
  }
  visit(0);
  return out;
}
console.log(JSON.stringify(subsets([2,3])));
```

```text
[[],[2],[2,3],[3]]
```

````

[Solve Subsets in the Practice Center](/practice/code/subsets/)

## Arrange a delivery route

### By hand

Two stops A and B are mandatory. How many valid visit orders are there? What changes with C?

<details><summary>Reveal the reasoning</summary>

There are AB and BA. With three stops there are three first choices, then two choices, then one. Six orders.

</details>

### Step 1 · Generate all strings

Taking all n choices at every level creates n^n strings. Most repeat a stop and omit another.

### Step 2 · Consider every remaining position

Mark each input position while it is on the path. The next call may pick any unused position, including earlier indices. Emit only at depth n. After returning, pop the last stop and clear its mark.

![Fixing the first stop leaves two possible orders for the others.](images/routes.svg)

*Fixing the first stop leaves two possible orders for the others.*

| Depth | Path | Choices still available |
| --- | --- | --- |
| 0 | empty | A B C |
| 1 | B | A C |
| 2 | B A | C |
| 3 | B A C | none |
| 2 | B C | A |

The n! orders each need n entries. Writing them takes O(n·n!) time. The used flags and active stack need O(n) extra space.

### Run the example

````carousel

```python
def permutations(nums):
    result = []
    chosen = []
    used = [False] * len(nums)

    def build():
        if len(chosen) == len(nums):
            result.append(chosen[:])           # every position is filled: store a copy, chosen keeps changing
            return
        for i in range(len(nums)):
            if not used[i]:
                used[i] = True                 # choose nums[i] for the next position
                chosen.append(nums[i])
                build()                        # fill the remaining positions
                chosen.pop()                   # un-choose, so the next number can take this position
                used[i] = False

    build()
    return result

print(permutations(["A","B","C"]))
```

```text
[['A', 'B', 'C'], ['A', 'C', 'B'], ['B', 'A', 'C'], ['B', 'C', 'A'], ['C', 'A', 'B'], ['C', 'B', 'A']]
```

<!-- slide -->

```javascript
function permutations(nums) {
  const out = [], path = [], used = new Set();
  function visit() {
    if (path.length === nums.length) {
      out.push([...path]);
      return;
    }
    for (let i = 0; i < nums.length; i++) {
      if (used.has(i)) continue;
      used.add(i);
      path.push(nums[i]);
      visit();
      path.pop();
      used.delete(i);
    }
  }
  visit();
  return out;
}
console.log(JSON.stringify(permutations(["A","B","C"])));
```

```text
[["A","B","C"],["A","C","B"],["B","A","C"],["B","C","A"],["C","A","B"],["C","B","A"]]
```

````

[Solve Permutations in the Practice Center](/practice/code/permutations/)

## Allow a price to repeat

### By hand

With prices 2, 3 and 5 and a budget of 8, which exact bundles exist when the stock is unlimited?

<details><summary>Reveal the reasoning</summary>

[2,2,2,2], [2,3,3] and [3,5]. Reordering a receipt creates no additional bundle.

</details>

### Step 1 · Try every ordering

One branch per possible next price generates 3,5 and 5,3 separately. A set can remove duplicates only after paying for both searches.

### Step 2 · Repeat this index while the residual falls

Sort distinct positive prices. Keep the next index at i after choosing price i, allowing another copy while preventing return to a cheaper item. Subtract the price. A zero residual emits a copy. When the next price exceeds the residual every later price is also too large.

| Path | Residual | Next candidates |
| --- | --- | --- |
| empty | 8 | 2 3 5 |
| 2 | 6 | 2 3 5 |
| 2 3 | 3 | 3 |
| 2 3 3 | 0 | emit |
| 3 | 5 | 3 5 |
| 3 5 | 0 | emit |

For smallest candidate m and target T the maximum depth is floor(T/m). Search time can be exponential. Path storage grows with this depth.

### Run the example

````carousel

```python
def combination_sum(candidates, target):
    candidates = sorted(candidates)
    result = []
    chosen = []

    def build(start, remaining):
        if remaining == 0:
            result.append(chosen[:])           # the target is reached exactly: store a copy
            return
        for i in range(start, len(candidates)):
            if candidates[i] > remaining:
                break                          # sorted: every later candidate is too big as well
            chosen.append(candidates[i])
            build(i, remaining - candidates[i])    # i, not i + 1: the same number may be used again
            chosen.pop()

    build(0, target)
    return result

print(combination_sum([2,3,5],8))
```

```text
[[2, 2, 2, 2], [2, 3, 3], [3, 5]]
```

<!-- slide -->

```javascript
function combination_sum(nums, target) {
  const a = [...nums].sort((x,y) => x-y);
  const path = [], out = [];
  function visit(start, left) {
    if (left === 0) {
      out.push([...path]);
      return;
    }
    for (let i = start; i < a.length && a[i] <= left; i++) {
      path.push(a[i]);
      visit(i, left-a[i]);
      path.pop();
    }
  }
  visit(0, target);
  return out;
}
console.log(JSON.stringify(combination_sum([2,3,5],8)));
```

```text
[[2,2,2,2],[2,3,3],[3,5]]
```

````

[Solve Combination Sum in the Practice Center](/practice/code/combination-sum/)

## Respect physical stock

### By hand

Stock contains prices 1, 1, 2 and 3. Can a receipt totaling 3 use two 1s? How many distinct receipts exist?

<details><summary>Reveal the reasoning</summary>

Two 1s total only 2 and there is no third 1. The answers are [1,2] and [3]. Either physical 1 can supply the first receipt.

</details>

### Step 1 · Enumerate subsets then deduplicate

Enumerate every subset of positions and insert its sorted price list into a set. This works but even twenty equal items create over a million index subsets.

### Step 2 · Consume a position and skip equivalent siblings

After taking position i move to i+1. Skip a duplicate only when i is beyond the first index of this call and the previous value equals the current one. A child call may legally start on the second copy.

![At target 2, the second 1 is legal below the first 1. Skip its duplicate root branch.](images/copies.svg)

*At target 2, the second 1 is legal below the first 1. Skip its duplicate root branch.*

| At target 2 | Start | Candidate | Action |
| --- | --- | --- | --- |
| Root | 0 | first 1 | take |
| Child | 1 | second 1 | take and emit |
| Root | 0 | second 1 | skip sibling |
| Root | 0 | 2 | emit |

Every recursive call owns a suffix. Choosing the first available copy leaves the largest possible suffix for a given value. Later equal choices at the same depth would repeat its results. O(n·2^n) worst-case time, O(n) working space beyond results.

### Run the example

````carousel

```python
def single_use(nums, target):
    a = sorted(nums)
    path, out = [], []
    def visit(start, left):
        if left == 0:
            out.append(path[:])
            return
        for i in range(start, len(a)):
            if a[i] > left:
                break
            if i > start and a[i] == a[i-1]:
                continue
            path.append(a[i])
            visit(i+1, left-a[i])
            path.pop()
    visit(0, target)
    return out

print(single_use([1,1,2,3],3))
```

```text
[[1, 2], [3]]
```

<!-- slide -->

```javascript
function single_use(nums, target) {
  const a = [...nums].sort((x,y) => x-y);
  const out = [], path = [];
  function visit(start, left) {
    if (left === 0) {
      out.push([...path]);
      return;
    }
    for (let i = start; i < a.length && a[i] <= left; i++) {
      if (i > start && a[i] === a[i-1]) continue;
      path.push(a[i]);
      visit(i+1, left-a[i]);
      path.pop();
    }
  }
  visit(0, target);
  return out;
}
console.log(JSON.stringify(single_use([1,1,2,3],3)));
```

```text
[[1,2],[3]]
```

````

[Solve Combination Sum II in the Practice Center](/practice/code/combination-sum-ii/)

## Count selections within a budget

### By hand

Choose two positions from 500, 500, 600 with sum at most 1000. How many qualify?

<details><summary>Reveal the reasoning</summary>

Only the pair of 500s. Equality is legal. With three copies of 500 there would be three qualifying pairs of positions.

</details>

### Step 1 · Build every subset

Generate a list of every subset and then test its size and sum. Most results have the wrong length and storing them is unnecessary.

### Step 2 · Count index sets with a remaining budget

Carry an index, a number of remaining picks and a remaining budget. A negative budget or too few remaining positions yields zero. If the picks are complete return one. Add the counts from taking and skipping the current position.

| Call | Need | Budget | Outcome |
| --- | --- | --- | --- |
| Start | 2 | 1000 | split |
| First 500 chosen | 1 | 500 | split |
| Both 500s chosen | 0 | 0 | count one |
| 500 and 600 | 0 | −100 | reject |

Every index set makes one sequence of take and skip decisions. Overspending is irreversible because inputs are nonnegative. Returning one immediately when no picks remain avoids counting ignored suffixes repeatedly. O(2^n) time and O(n) stack space.

### Run the example

````carousel

```python
def sixlets(nums, b):
    def count(i, need, budget):
        if budget < 0 or len(nums)-i < need:
            return 0
        if need == 0:
            return 1
        return count(i+1, need-1, budget-nums[i]) + count(i+1, need, budget)
    return count(0, b, 1000)

print(sixlets([500,500,600],2))
```

```text
1
```

<!-- slide -->

```javascript
function sixlets(nums, b) {
  function count(i, need, budget) {
    if (budget < 0 || nums.length-i < need) return 0;
    if (need === 0) return 1;
    return count(i+1, need-1, budget-nums[i]) +
           count(i+1, need, budget);
  }
  return count(0, b, 1000);
}
console.log(JSON.stringify(sixlets([500,500,600],2)));
```

```text
1
```

````

[Solve SIXLETS in the Practice Center](/practice/code/sixlets/)

## Reject a broken adjacency

### By hand

Try arranging 1, 17 and 8 so adjacent sums are squares. Which value must be in the middle?

<details><summary>Reveal the reasoning</summary>

8. The sums 1 + 8 and 8 + 17 are 9 and 25. The sum 18 is invalid, so 1 and 17 cannot touch. Two orders survive.

</details>

### Step 1 · Validate only complete permutations

Enumerate all permutations and scan every adjacent pair. An invalid first pair then repeats for every arrangement of the suffix.

### Step 2 · Check each new adjacent sum immediately

Store remaining counts per value. At each extension test only the sum of the last value and the new one. Try each distinct value with positive count, decrement before entering and restore after returning.

| Last | Candidate | Sum | Action |
| --- | --- | --- | --- |
| 1 | 17 | 18 | reject |
| 1 | 8 | 9 | take |
| 8 | 17 | 25 | complete |
| 17 | 8 | 25 | take |
| 8 | 1 | 9 | complete |

Only the new adjacent pair changes on extension. Iterate distinct remaining values and restore each frequency on return. A full path is a unique value sequence. Worst-case O(n·n!) time with O(n) working space.

### Run the example

````carousel

```python
def squareful(nums):
    from collections import Counter
    from math import isqrt
    counts = Counter(nums)
    def visit(last, left):
        if not left:
            return 1
        ways = 0
        for x in counts:
            if not counts[x]:
                continue
            if last is not None:
                total = x + last
                if isqrt(total)**2 != total:
                    continue
            counts[x] -= 1
            ways += visit(x, left-1)
            counts[x] += 1
        return ways
    return visit(None, len(nums))

print(squareful([1,17,8]))
```

```text
2
```

<!-- slide -->

```javascript
function squareful(nums) {
  const freq = new Map();
  for (const x of nums) freq.set(x, (freq.get(x) ?? 0)+1);
  function visit(last, left) {
    if (!left) return 1;
    let ways = 0;
    for (const [x,n] of freq) {
      if (!n) continue;
      if (last !== null && !Number.isInteger(Math.sqrt(last+x))) continue;
      freq.set(x, n-1);
      ways += visit(x, left-1);
      freq.set(x, n);
    }
    return ways;
  }
  return visit(null, nums.length);
}
console.log(JSON.stringify(squareful([1,17,8])));
```

```text
2
```

````

[Solve Number of Squareful Arrays in the Practice Center](/practice/code/number-of-squareful-arrays/)

## Expand a phone keypad

### By hand

Digit 2 offers abc and 7 offers pqrs. How many strings appear? Which comes after as?

<details><summary>Reveal the reasoning</summary>

Twelve. After ap, aq, ar, as the first character changes and the next string is bp.

</details>

### Step 1 · Expand a list of prefixes

Build a new list of strings for every digit by appending each letter to every existing prefix. It works but keeps a whole intermediate layer.

### Step 2 · Use one recursion level per digit

Use depth as the digit index. Append each possible character in order, visit the next digit and remove the character. Keep 0 and 1 literal under this keypad contract. Empty input has no requested phone words.

| Digit | Group | Prefix count |
| --- | --- | --- |
| 2 | a b c | 3 |
| 7 | p q r s | 12 |
| 0 | 0 | 12 |

The choices form a Cartesian product. Increasing letter order gives lexicographic output because all strings have equal length. For P emitted strings of length n the cost is O(nP), with O(n) path storage.

### Run the example

````carousel

```python
def phone_words(digits):
    letters = ["0", "1", "abc", "def", "ghi", "jkl", "mno", "pqrs", "tuv", "wxyz"]
    if not digits:
        return []
    out, path = [], []
    def visit(i):
        if i == len(digits):
            out.append(''.join(path))
            return
        for ch in letters[int(digits[i])]:
            path.append(ch)
            visit(i+1)
            path.pop()
    visit(0)
    return out

print(phone_words("27"))
```

```text
['ap', 'aq', 'ar', 'as', 'bp', 'bq', 'br', 'bs', 'cp', 'cq', 'cr', 'cs']
```

<!-- slide -->

```javascript
function phone_words(digits) {
  const keys = ["0","1","abc","def","ghi","jkl","mno","pqrs","tuv","wxyz"];
  const path = [], out = [];
  function visit(i) {
    if (i === digits.length) {
      out.push(path.join(""));
      return;
    }
    for (const c of keys[digits[i]]) {
      path.push(c);
      visit(i+1);
      path.pop();
    }
  }
  if (digits) visit(0);
  return out;
}
console.log(JSON.stringify(phone_words("27")));
```

```text
["ap","aq","ar","as","bp","bq","br","bs","cp","cq","cr","cs"]
```

````

[Solve Letter Phone in the Practice Center](/practice/code/letter-phone/)

## Tricks and traps

| Task | Technique | Watch for |
|---|---|---|
| Enumerate the baskets | Next index | Saving a mutable path |
| Arrange a delivery route | Used flags | Forgetting to clear a mark |
| Allow a price to repeat | Reuse index | Allowing a zero price |
| Respect physical stock | Skip siblings | Discarding all copies of a price |
| Count selections within a budget | Take or skip | Accepting an overspent final pick |
| Reject a broken adjacency | Last value | Counting identical copies separately |
| Expand a phone keypad | Digit index | Dropping literal digits |

## Cheat sheet

- **Next index** — Emit on entry and advance past the chosen position.
- **Used flags** — Consider every remaining position.
- **Reuse index** — Repeat this index while the residual falls.
- **Skip siblings** — Consume a position and skip equivalent siblings.
- **Take or skip** — Count index sets with a remaining budget.
- **Last value** — Check each new adjacent sum immediately.
- **Digit index** — Use one recursion level per digit.

## Practice

**1.** What is the subset result for empty input?

<details><summary>Check your answer</summary>

One empty subset. Choosing nothing is a valid subset.

</details>

**2.** A reusable combination takes index i. Where can its next loop begin?

<details><summary>Check your answer</summary>

i. Starting at i allows reuse without moving back to smaller candidates.

</details>

**3.** Where do equal candidates cause duplicate branches?

<details><summary>Check your answer</summary>

At the same decision depth in one call. An earlier equal sibling already explored those possibilities.

</details>

**4.** How many squareful value orders does [2,2,2] have?

<details><summary>Check your answer</summary>

1. All adjacent sums are four and every labeled ordering looks identical.

</details>

## Project · Build a bundle generator

Build a bundle generator for items priced 2, 3 and 5. Ask for every bundle totaling 8 with and without restocking. Add a second item priced 3. Display unique receipts and separately count the ways to fill each receipt from physical stock. Explain why the two counts can differ.

## Interview questions

> [!interview] Why does saving the path itself break the result?
> Every saved entry would reference the same mutable list. Later pops change all earlier entries. After the search the shared path is empty. Copy the container when emitting an answer.

> [!interview] What is the result for no stops?
> There is one ordering of no stops, the empty ordering. Returning a list containing the empty path keeps the recurrence valid when the last remaining stop is removed.

> [!interview] Why can a sorted search break instead of continue?
> Once a candidate is larger than the remaining target every later candidate is at least as large. Without sorting only that single candidate can be rejected.

> [!interview] Why does skipping all adjacent equals fail?
> It rejects a second copy even in a child call where using it is legitimate. For stock [2,2] and target 4 the only valid receipt would disappear.

> [!interview] Which base case must come first?
> Reject a negative budget before accepting zero remaining picks. Otherwise the last choice can overspend and still count. With negative input prices the entire early overspend test would need revision.

> [!interview] Is the last value enough for memoization?
> No. Two paths can end at the same value and leave different choices. Include the remaining frequency tuple, in a fixed value order, together with the last value.

> [!interview] How could a dictionary cut the search short?
> Walk a trie alongside the keypad search. If the next letter has no child, that prefix cannot form a stored word. At the final digit require a terminal node.

## Quiz

1. How many subsets have five distinct items?
2. How many permutations use all four distinct items?
3. What threatens termination with unlimited reuse?
4. Where do equal candidates cause duplicate branches?
5. What is the only possible middle in a squareful ordering of 1, 8, 17?
6. What does the keypad mapping do with 10 here?

<details><summary>Check your answers</summary>

1. 32. Each item has two independent decisions.
2. 24. There are four, then three, then two, then one choices.
3. A zero candidate. Taking zero leaves both the residual and the available choices unchanged.
4. At the same decision depth in one call. An earlier equal sibling already explored those possibilities.
5. 8. The other two sum to 18, which is not square.
6. Returns the single string 10. Each digit in this pair has exactly one literal choice.

</details>

[Take the full 16-question quiz with explanations](/practice/quiz/backtracking-1/)

## Glossary

- **Search node** — One partial choice together with the options that remain.
- **Used set** — Positions already present in the current ordering.
- **Residual target** — The amount left after paying for the current choices.
- **Sibling duplicate** — An equal candidate already considered by the same call.
- **Pruning** — Stopping a branch after proving no descendant can qualify.
- **Local constraint** — A condition that can be checked as soon as a choice is made.
- **Cartesian product** — One selection from each independent group.

## Practice problems for this lecture

| Problem | What to work out | Level | |
|---|---|---|---|
| Subsets | Enumerate the baskets | Medium | [Solve it now](/practice/code/subsets/) |
| Combination Sum II | Respect physical stock | Medium | [Solve it now](/practice/code/combination-sum-ii/) |
| Combination Sum | Allow a price to repeat | Medium | [Solve it now](/practice/code/combination-sum/) |
| SIXLETS | Count selections within a budget | Easy | [Solve it now](/practice/code/sixlets/) |
| Permutations | Arrange a delivery route | Medium | [Solve it now](/practice/code/permutations/) |
| Number of Squareful Arrays | Reject a broken adjacency | Medium | [Solve it now](/practice/code/number-of-squareful-arrays/) |
| Letter Phone | Expand a phone keypad | Medium | [Solve it now](/practice/code/letter-phone/) |

## Go deeper on the site

- [Lecture 71 on the problem map](/practice/problem-map/#lecture-71)
- [Advanced DSA 3](../README.md)
- [Tree traversals](../../05-advanced-dsa-2/14-trees-1/README.md)

## Further reading & sources

- [Stanford CS106B · Recursive backtracking](https://web.stanford.edu/class/cs106b/lectures/11-backtracking1/)

## Next

Previous: [Greedy Algorithms](../11-greedy-algorithms/README.md) · Next: [Backtracking 2](../13-backtracking-2/README.md) · Track overview: [Track: Advanced DSA 3](../README.md)
