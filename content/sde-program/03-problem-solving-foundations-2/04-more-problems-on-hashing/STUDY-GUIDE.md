# More Problems on Hashing
*the same table, a better key: work out what to look up and one pass is enough*

> [!oneline] A hash table answers "is this key here, and what goes with it?" in one look, and most problems become a single pass once the key is chosen well. The key is often not the value you were given but something worked out from it: the running total minus k, the partner that would complete a pair, the number just before this one, a letter's place in an alphabet, a digit joined to the row it sits in, how many times a number is in the window. Look the key up first, store second, and know the two traps: a window of two pointers needs positive numbers, and a remainder keeps a different sign in different languages.

## The idea: the key is worked out

In the last lecture the key was a thing you already had: a value, or the running total after some position. Each problem here has a question that sounds new, a sum, a difference, an XOR, a run of consecutive numbers, a made-up alphabet, a Sudoku board, a window, and each is the same table with a different thing looked up.

```mermaid
flowchart LR
  X["A value x|or a position"]:::blue --> W["Work out the key|total - k, x ^ b, x - 1 ..."]:::orange
  W --> L["One look|in the set or map"]:::purple
  L --> A["The answer|or the count"]:::green
  A --> S["Then store|x or the total"]:::grey
```
Figure: Every solution in this guide. The key is worked out, looked up once, and only then is the new item stored.

Two rules hold everywhere. A lookup costs one look on average, so a pass over n items costs n looks, written O(n). And **look first, store second**: if the item is stored before it is looked up, it can answer its own question, and a count that should be zero is not.

## Runs with a given sum: the map of running totals

The **running total** (prefix sum) P[k] is the sum of the first k values, with P[0] = 0. The run from place a up to, not including, place b has the sum P[b] − P[a], so it adds up to k exactly when P[a] = P[b] − k. For each place b, the runs that end there and add up to k are as many as the earlier places whose total is P[b] − k. A map from each total to **how many times** it has appeared answers that in one look.

```pseudo
function count_runs(A, k)
    seen = map with 0 -> 1             // the total before any value
    total = 0
    count = 0
    for each x in A
        total = total + x
        count = count + (seen[total - k] if total - k is in seen, otherwise 0)
        seen[total] = (seen[total] if total is in seen, otherwise 0) + 1
    return count
```

The map holds a count, not just "seen", because two earlier places with the same total are two different runs. It starts with the total 0 so that a run beginning at the first value has a start to be found. And the lookup comes before the store: for k = 0 the total to look for is the total itself, and a store first would find every place matching itself.

> [!worked] Six values and k = 3
> A = 3, 1, 2, −4, 3, 3. The totals are 3, 4, 6, 2, 5, 8, and the map starts as {0: 1}.
>
> | value | total | look for | found | runs so far |
> |---|---|---|---|---|
> | 3 | 3 | 0 | 1 | 1 |
> | 1 | 4 | 1 | 0 | 1 |
> | 2 | 6 | 3 | 1 | 2 |
> | −4 | 2 | −1 | 0 | 2 |
> | 3 | 5 | 2 | 1 | 3 |
> | 3 | 8 | 5 | 1 | 4 |
>
> The four runs are `3` (the first value), `1, 2`, `3` (the fifth value) and `3` (the sixth). There are 21 runs in a list of 6 values; the map visits each value once. For 100,000 values there are 5,000,050,000 runs and 100,000 steps.

With k = 0 this is the zero-sum question of the last lecture. A total that has appeared c times gives c(c − 1) / 2 runs that add up to 0.

## When two pointers is enough

If every value is **positive**, there is a method that needs no map. Keep a window from `left` to `right`. Add the value at `right`; while the window's sum is more than the target, drop the value at `left`; if the sum equals the target, the window is the run.

```pseudo
function find_run(A, target)           // every value positive
    left = 0
    total = 0
    for right from 0 to length of A - 1
        total = total + A[right]
        while total > target and left <= right
            total = total - A[left]
            left = left + 1
        if total is target then return A[left .. right]
    return none
```

Each value enters the window once and leaves once, so it is O(n) time and **O(1) memory**, better than the map. It is right because the sum only grows when the window is extended and only shrinks when it is cut; a sum that is too big can only be repaired by dropping from the left. With positive values two runs with the same sum cannot start at the same place, and a run that ends later also starts later, so the first run found is the one that starts earliest.

> [!worked] Where it fails
> A = 9, −3, 1 and target 7. The window adds 9, finds 9 > 7, drops it, and is empty; then −3 and 1 give totals of −3 and −2, never 7. The answer is the whole list: 9 − 3 + 1 = 7. The map finds it: the total after the third value is 7, it looks for 7 − 7 = 0, and 0 is in the map from the start. With a negative value, "too big" no longer means that the left end has to move.

> [!mistakes]
> - **Two pointers on a list that can hold negatives or zeros and negatives mixed.** If a problem does not say "positive", use the map.
> - **A map that starts empty.** Every run that begins at the first value is missed.
> - **Storing a total before looking up `total − k`.** For k = 0 each place counts itself.

## Remainders as keys

A run adds up to a multiple of k when P[b] − P[a] is a multiple of k, that is, when the two totals leave the same remainder after division by k. So the key is the remainder of the total, and the rest is the same program: a map from remainder to count, started with the remainder 0 once.

```pseudo
function count_multiple_runs(A, k)
    seen = map with 0 -> 1
    total = 0
    count = 0
    for each x in A
        total = total + x
        r = total mod k                  // must be 0 to k - 1, even when total < 0
        count = count + (seen[r] if r is in seen, otherwise 0)
        seen[r] = (seen[r] if r is in seen, otherwise 0) + 1
    return count
```

The remainder of a negative number is the trap. Python's `%` gives a result with the sign of the divisor, so `-7 % 5` is 3, as the documentation says. JavaScript's `%` gives the sign of the dividend, so `-7 % 5` is −2, and MDN gives `((n % d) + d) % d` for a true modulo. With k = 5 the totals −7 and 3 belong together, and the unfixed value gives them the keys −2 and 3, so the run between them is lost.

> [!worked] A short list, k = 3
> A = 4, −1, 2, 5. The totals are 4, 3, 5, 10 and the remainders 1, 0, 2, 1. The map starts as {0: 1}. The first remainder, 1, has not been seen. The second, 0, has: one run, `4, −1` (sum 3). The third, 2, is new. The fourth, 1, was seen once, after the first value: one run, `−1, 2, 5` (sum 6). Two runs in all, which is also what trying all ten runs gives.

A pigeonhole argument follows: among n + 1 totals there are only k remainders, so when n is at least k two totals share one, and the run between them adds up to a multiple of k. **Any k whole numbers contain a run whose sum is a multiple of k.**

## Pairs: solve for the partner

Two-sum asked, for each x, whether the partner `target − x` had been seen. Any relation between two values that can be solved for the second one works in the same way.

| The pair (x, y) must satisfy | The partner y of x |
|---|---|
| x + y = t | t − x |
| the difference is k, either order | x − k or x + k |
| x XOR y = b | x XOR b |

XOR works because it undoes itself: (x XOR b) XOR x = b, since a value XOR-ed with itself is zero and XOR with zero changes nothing. That is the cancelling that lets RAID parity recover a lost block.

```pseudo
// partners(x) lists the values that would complete a pair with x
function count_pairs(A, partners)
    seen = empty map
    pairs = 0
    for each x in A
        for each p in partners(x)
            pairs = pairs + (seen[p] if p is in seen, otherwise 0)
        seen[x] = (seen[x] if x is in seen, otherwise 0) + 1
    return pairs
```

It counts pairs of different positions, once each: when x is processed, only the earlier positions are in the map. It stores a count because every earlier copy of the partner makes its own pair. When the question is only whether a pair exists, a set is enough and the function can stop at the first hit.

> [!worked] Two relations on one list
> A = 2, 7, 4, 5, 2. **Difference 3:** the partners of x are x − 3 and x + 3. The value 2 finds nothing; 7 looks for 4 and 10, nothing yet; 4 looks for 1 and 7 and finds the 7 (positions 1 and 2); 5 looks for 2 and 8 and finds the 2 (positions 0 and 3); the last 2 looks for −1 and 5 and finds the 5 (positions 3 and 4). Three pairs. **XOR 6:** the partner of x is x XOR 6, which is 4 for 2, 1 for 7, 2 for 4, 3 for 5. The 4 at position 2 finds the first 2, and the last 2 finds the 4: two pairs, at positions (0, 2) and (2, 4).

**Difference, edge cases.** The pair (i, j) has the difference k and the pair (j, i) has −k, so a solution exists for k exactly when one exists for −k, and the program can use |k|. For k = 0 the partners x − 0 and x + 0 are x itself: one value cannot match itself, because it has not been stored when it is looked up, and two equal values at different places do match. For XOR with b = 0, the partner is x, and the program counts pairs of equal values.

> [!mistakes]
> - **A set where a count is needed:** `5, 5, 5` with target 10 has three pairs, and a set says one.
> - **Looking only one side for a difference**, or forgetting the case k = 0.
> - **A 32-bit counter:** 100,000 equal values with b = 0 make 4,999,950,000 pairs, above 2,147,483,647.
> - **JavaScript's `^` on large values:** it works on 32 bits and discards higher ones, so values of 2³¹ or more need `BigInt`.

## The longest run of consecutive numbers

Given numbers in any order, find the longest run `x, x + 1, x + 2, ...` that all occur among them. Sorting does it in O(n log n). With a set, the question "is `x + 1` there?" costs one look, and the whole answer costs O(n) if each run is walked **once**, from its first number.

A number x is the first of its run when `x − 1` is **not** in the set. So each number asks that question, and a number that is inside a run skips itself.

```pseudo
function longest_run(A)
    values = set of A                  // repeated numbers count once
    best = 0
    for each x in values
        if x - 1 is not in values
            length = 1
            while x + length is in values
                length = length + 1
            best = max(best, length)
    return best
```

```mermaid
flowchart LR
  A["39|not in the set"]:::grey -.-> B["40|a start"]:::green
  B --> C["41"]:::blue
  C --> D["42"]:::blue
  D --> E["43"]:::blue
  E -.-> F["44|not in the set"]:::grey
```
Figure: A run and the two numbers that bound it. Only 40 passes the test "is x − 1 missing?" and walks.

Runs do not overlap, so over the whole pass each number is walked over at most once, in addition to one question each: at most 2n looks. If every number counted upward on its own, a run of 1,000 would be walked from each of its members: 1,000 + 999 + … + 1 = 500,500 looks, against 2,000.

> [!worked] Two runs
> A = 20, 3, 21, 4, 19, 5, 22, 23, 2. The set is {2, 3, 4, 5, 19, 20, 21, 22, 23}. The numbers whose predecessor is missing are 2 (there is no 1) and 19 (there is no 18). From 2 the walk finds 3, 4, 5 and stops at 6: length 4. From 19 it finds 20, 21, 22, 23 and stops at 24: length 5. The other seven numbers answer "my predecessor is here" and skip. The longest run is **5**.

## A table that stores a rank: sorted in a made-up alphabet

Dictionary order compares two words at the first place where they differ, the word with the earlier letter coming first; if one word is the start of the other, the shorter comes first. Any alphabet can define "earlier". A map from each letter to its **place** turns that into two lookups.

```pseudo
function in_order(words, alphabet)
    place = map from each letter to its position in the alphabet
    for each pair of neighbours a, b in words
        if not may_come_first(a, b, place) then return false
    return true

function may_come_first(a, b, place)
    for each position i up to the shorter length
        if a[i] is not b[i]
            return place[a[i]] < place[b[i]]
    return length of a <= length of b  // no letter differs: the shorter goes first
```

Only neighbours need comparing, because dictionary order is transitive: if each word is at or before the next, every word is at or before every later one. That makes n − 1 comparisons and not n(n − 1) / 2. Equal words are allowed.

> [!worked] The reversed alphabet
> Take the alphabet z y x ... b a, where d has place 22, c has 23, b has 24 and a has 25. The words `dog, cat, bat`: `dog` and `cat` first differ at d against c, 22 < 23, so they are in order; `cat` and `bat` differ at c against b, 23 < 24, in order. The list is in order in the reversed alphabet, and not in the normal one, where `cat` must come before `dog`.

> [!mistakes]
> - **Treating "no letter differs" as "equal".** `apple` before `app` is out of order.
> - **Comparing every pair** when the neighbours are enough.
> - **Comparing the letters themselves** and not their places in the alphabet.

The rule for text in real systems is called collation, and languages disagree: German dictionaries file ö next to o, and Turkish ones treat them as different letters.

## A key made of parts: a Sudoku board

A partly filled 9 × 9 board is allowed so far when no digit appears twice in a row, a column or a 3 × 3 box; empty cells are ignored. There are 27 units (9 rows, 9 columns, 9 boxes), and a filled cell sits in three of them. One set holds a key for each (digit, kind of unit, which unit).

```pseudo
function board_is_valid(board)
    seen = empty set
    for r from 0 to 8
        for c from 0 to 8
            d = board[r][c]
            if d is empty then continue
            box = (r div 3) * 3 + (c div 3)
            for each key in (d, "row", r), (d, "column", c), (d, "box", box)
                if key is in seen then return false
                add key to seen
    return true
```

The boxes are numbered 0 to 8 from the top left, row by row: the cell in row 4 and column 7 is in box 1 × 3 + 2 = 5, and the cell in row 5 and column 2 is in box 1 × 3 + 0 = 3. The kind must be in the key, or the digit 5 in row 3 and the digit 5 in column 3 would be the same key. A board with 33 digits ends with 99 keys, three for each digit.

> [!worked] A clash that only the box sees
> A 2 stands in row 0, column 1 (box 0). Later a 2 is placed in row 2, column 2, also box 0. Its row key (2, row, 2) and its column key (2, column, 2) are new, because no other 2 is in that row or column, but its box key (2, box, 0) is already in the set. The board is invalid, and the unit that says so is the box.

## A table as the state of a window

For every window of k neighbours, how many different numbers does it hold? The windows overlap: the next window adds one number on the right and removes one on the left. Keep a map from each number to how often it is in the window, change two entries per step, and the number of keys is the answer.

```pseudo
function distinct_in_windows(A, k)
    count = empty map
    answers = empty list
    for i from 0 to length of A - 1
        count[A[i]] = (count[A[i]] if A[i] is in count, otherwise 0) + 1
        if i >= k
            old = A[i - k]
            count[old] = count[old] - 1
            if count[old] is 0 then remove old from count
        if i >= k - 1 then append the number of keys in count to answers
    return answers
```

The removal at zero is the step that is forgotten. A key whose count is 0 is not in the window but is still a key, and the number of keys would count it.

> [!worked] Windows of 3
> A = 4, 5, 4, 6, 6, 6. After three values the map is {4: 2, 5: 1}: 2 distinct. Adding 6 and removing the first 4 gives {4: 1, 5: 1, 6: 1}: 3. Adding 6 and removing the 5 makes the count of 5 zero, so it is removed: {4: 1, 6: 2}: 2. Adding 6 and removing the second 4 removes it too: {6: 3}: 1. The answers are 2, 3, 2, 1. Without the removals the map would keep `5: 0` and `4: 0`, and the last two windows would say 3 and 3.

Building a fresh set for each window takes k additions for each of n − k + 1 windows, and the sliding map takes n additions and n − k removals: for n = 1,000 and k = 100, 90,100 against 1,900.

> [!mistakes]
> - **A count of 0 left in the map.**
> - **Recounting each window from scratch.**
> - **Removing the wrong number:** the one leaving is `A[i − k]`, not the first of the new window.

## Choosing the tool

```mermaid
flowchart TD
  Q["What is asked?"]:::blue --> A{"Runs with a given sum?"}:::orange
  A -- "all positive" --> W["Two pointers|O(1) memory"]:::green
  A -- "any values" --> M["Map of running totals|start with 0"]:::green
  Q --> B{"Pairs by a relation you can solve?"}:::orange
  B -- yes --> P["Look up the partner|then store"]:::green
  Q --> C{"Consecutive numbers?"}:::orange
  C -- yes --> R["Set|count from run starts"]:::green
  Q --> D{"A window that slides?"}:::orange
  D -- yes --> N["Count map|delete at 0"]:::green
  Q --> E{"A rule about groups?"}:::orange
  E -- yes --> S["Set of keys|with the group in them"]:::green
  Q --> F{"Sorted data, or order matters?"}:::orange
  F -- yes --> T["Sort and scan|a table keeps no order"]:::pink
```
Figure: Choosing the structure from what the problem asks.

A hash table is not the answer to everything. If the data is already sorted, two pointers need no table at all. If the keys are small whole numbers, a counting array is smaller and faster. If the question is about order, such as the next larger value, sort first. And the speed of a table is an average that depends on keys that spread out.

> [!model] Think of the stall's notebook. Each evening the owner writes the total taken so far. The takings of any stretch of days are two evenings' totals subtracted, so to count the stretches that took exactly 4, she asks of each evening: "how many earlier evenings had a total 4 less than tonight's?" That is a lookup of a worked-out number in a tally, and she never adds up a stretch.

> [!say] "I choose the key so that the question becomes one lookup. For runs with a given sum I keep a map of running totals to counts, started with the total 0, and look up the total minus k before I store the total. For pairs I look up the partner, t − x, x plus or minus k, or x XOR b, and store x afterwards. For the longest run of consecutive numbers I put the numbers in a set and walk only from the numbers whose predecessor is missing. Each is O(n) on average. If the values are all positive and I only need one run, two pointers does it in O(1) memory."

## Key terms

- **Running total (prefix sum):** the sum of the first k values; the run between two places adds up to the difference of their totals.
- **Count map:** each value with how many times it occurred, or each total with how many times it appeared.
- **Partner:** the value that completes a pair with x for a given relation.
- **Two pointers (window):** a left and a right end that only move forward; right with positive numbers.
- **Remainder (modulo):** what is left after division; its sign depends on the language when the number is negative.
- **Pigeonhole principle:** more items than boxes means some box holds two.
- **Run of consecutive numbers:** x, x + 1, x + 2, ... that all occur; it starts at the x whose predecessor is missing.
- **Lexicographic (dictionary) order:** words compared at the first letter where they differ; a word that starts another comes first.
- **Collation:** the rules that put text in a standard order for a language.
- **Composite key:** a key made of several parts, such as a digit, a kind of unit and which unit.
- **Sliding window:** k neighbours, moved along by adding one value and removing one.

## Interview questions

### Count the subarrays that add up to k. {basic}

The sum of a run is the difference of two running totals, so I look for earlier totals equal to the current total minus k. I keep a map from each total to how many times it has appeared, started with the total 0, and for each value add the count of the total minus k and then store the total. It is O(n) on average and O(n) memory, it works with negative numbers, and the look-up comes before the store so that for k = 0 a place does not match itself.

### Find a subarray of positive numbers with a given sum. {basic}

Two pointers: extend the window on the right, drop from the left while the sum is too big, and stop when it equals the target. Each value enters and leaves once, so it is O(n) time and O(1) memory. It needs positive numbers; with a negative one a sum that is too big says nothing about which end to move, and I would use the map of running totals.

### Count the pairs whose XOR is b. {tricky}

XOR undoes itself, so the partner of x is x XOR b. I walk the list with a map of counts: add the count of the partner, then store x. For b = 0 the partner is x, and it counts pairs of equal values. The count can reach n(n − 1) / 2, about 5 billion for 100,000 values, so it needs a 64-bit integer in a language with fixed sizes, and in JavaScript values above 2³¹ need BigInt for the bit operators.

### Find the longest run of consecutive integers in O(n). {tricky}

I put the numbers in a set, which also drops repeats. A number starts a run when its predecessor is missing; only from those do I count upward while the next number is present. Runs do not overlap, so every number is walked over at most once and the total is O(n) on average. Counting from every number is O(n²) for one long run. Sorting is the O(n log n) alternative with no extra table.

### How do you check a Sudoku board for validity? {tricky}

One pass over 81 cells, with one set of keys. Each filled cell gives three keys: its digit with the row, its digit with the column, its digit with the box number (r div 3) × 3 + c div 3. A key already in the set means a repeat. The kind of unit must be part of the key, or row 3 and column 3 would collide. It does not check that the board can be completed.

### A list of words and a custom alphabet: are the words sorted? {tricky}

Build a map from each letter to its place, and compare each word with the next at the first letter where they differ, by place. If no letter differs the shorter word must come first, so a longer word before its own start is out of order. Neighbours are enough, since the order is transitive: n − 1 comparisons.

### The distinct count of every window of size k is wanted for a stream of events. What do you keep? {scenario}

A map from each value to how often it occurs in the current window, and the window's contents in order so I know which value leaves. Each event adds one and removes one, and the answer is the number of keys, provided a key is deleted when its count reaches 0. That is O(1) per event and memory proportional to the distinct values in the window; recounting each window would cost k per event.

### Subarray sums are wrong for lists with negative numbers, and right for lists without. What happened? {scenario}

The solution is probably two pointers, which relies on the sum growing when the window is extended and shrinking when it is cut. With a negative value the window's sum can fall when it is extended, so the rule "too big, move the left end" can drop a run that was needed. I would switch to the map of running totals, which has no such assumption, and check it against trying every run on small random lists with negative values.

> [!cheat]
> - Runs with sum k: map from running total to count, start `{0: 1}`, add `seen[total − k]`, then store. For k = 0 the order is what stops a place matching itself.
> - All values positive and one run wanted: two pointers, O(1) memory. Any negative value: the map.
> - Multiples of k: key is `total mod k`; JavaScript needs `((a % m) + m) % m`. Any k numbers have such a run.
> - Pairs: look up the partner (`t − x`, `x ± k`, `x XOR b`), then store x. A count map for counting, a set for existence. k = 0 and b = 0 are the pairs of equal values. Use 64-bit counters.
> - Longest run of consecutive numbers: a set, and walk only from x whose `x − 1` is missing: O(n), against n² from every number.
> - Custom alphabet: letter to place map; compare neighbours; a word that is the start of the next must be the shorter.
> - Sudoku: one set of (digit, kind, which); box = (r div 3) × 3 + c div 3; 27 units, 3 keys per digit.
> - Window: a count map; add the new number, subtract the leaving one, delete at 0; the size is the answer. 1,900 updates instead of 90,100 for n = 1,000, k = 100.
> - Sorted data, order questions, small keys: two pointers, sorting, or a counting array instead.

**Further reading:** Python documentation, "Binary arithmetic operations" · MDN, "Remainder (%)" and "Bitwise XOR" · Wikipedia, "Exclusive or", "Lexicographic order", "Collation" and "Sudoku" · PostgreSQL documentation, "Unique constraints" · RFC 2018, TCP selective acknowledgment options
