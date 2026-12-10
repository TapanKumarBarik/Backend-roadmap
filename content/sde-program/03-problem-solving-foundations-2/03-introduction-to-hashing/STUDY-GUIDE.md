# Introduction to Hashing
*turn a key into a bucket number, and a lookup becomes one look instead of a search*

> [!oneline] A hash table sends every key through a function that gives a small number, and keeps the key in the bucket with that number, so finding it again is one calculation and a look at a short list, however many keys there are. With a set that remembers what has been seen and a map that remembers a value per key, counting, repeats, two-sum and zero-sum runs each take one pass. The speed is an average: it needs a table that is not crowded and keys that spread out.

## The idea: a small table for a huge range

A counting array has a slot for every value that could occur. That is the fastest way to count, and it fails when the values run up to 10⁹: a billion slots, of which only a few thousand would ever be used. Hashing keeps the idea and shrinks the array. Keep a table of `m` slots, called **buckets**, and send each key to the bucket numbered `key mod m`, the remainder when the key is divided by `m`.

Two different keys can leave the same remainder. That is a **collision**, and it cannot be avoided when there are more possible keys than buckets. The usual answer, **chaining**, is to let each bucket hold a short list of the keys that landed in it.

```mermaid
flowchart LR
  K["Key|73"]:::blue --> H["Hash function|73 mod 7 = 3"]:::orange
  H --> B["Bucket 3"]:::purple
  B --> C["Chain|59, 31, 73"]:::grey
  C --> R["Found|after 3 looks"]:::green
```
Figure: A lookup. The key is turned into a bucket number, and only the keys in that bucket are compared with it.

```pseudo
function put(table, key)
    b = hash(key) mod length of table
    if key is not in table[b]
        append key to table[b]

function get(table, key)                             // also counts the keys compared
    b = hash(key) mod length of table
    looks = 0
    for each k in table[b]
        looks = looks + 1
        if k is key then return found, looks
    return not found, looks
```

The cost of a lookup is the position of the key in its chain, or the length of the chain when it is not there. An empty bucket answers at once.

> [!worked] Eight keys in seven buckets
> Put 18, 41, 22, 44, 59, 32, 31 and 73, in that order, into 7 buckets with `key mod 7`. The remainders are 4, 6, 1, 2, 3, 4, 3 and 3. The table ends as: bucket 0 empty; bucket 1 holds 22; bucket 2 holds 44; bucket 3 holds 59, 31, 73; bucket 4 holds 18, 32; bucket 5 empty; bucket 6 holds 41. Three keys, 31, 73 and 32, landed in a bucket that was already in use. Finding 73 takes 3 looks, finding 18 takes 1, and looking for 100 (100 mod 7 = 2) takes 1 look, at the 44, to learn that it is not there. Finding every stored key once costs 1 + 1 + (1 + 2 + 3) + (1 + 2) + 1 = **12 looks**, 1.5 per key. A plain list of 8 would need 1 + 2 + … + 8 = 36.

| Structure | Is the key in? | Add a key |
|---|---|---|
| Unsorted list | up to n looks | 1 step |
| Sorted list | about log₂ n looks | up to n steps, to shift the rest |
| Hash table | about 1 look on average | about 1 step on average |

The table pays with memory (empty buckets), with order (it keeps none that a question can use) and with a promise that holds on average, not always.

## Hash functions

A hash function must give the same number for the same key every time, and it should spread the keys over the buckets evenly: a non-uniform spread increases the collisions and the cost of settling them. For whole numbers, `key mod m` is the usual start. For text the function has to turn the characters into a number.

The first idea is to add up the character codes. It has a flaw you can see at once: addition ignores order, so every rearrangement of the same letters gives the same number, and anagrams collide whatever the table size. A **polynomial hash** multiplies the number so far by a base before adding the next character, so a character's position matters.

```pseudo
function hash_sum(word, m)
    total = 0
    for each c in word: total = total + code of c
    return total mod m

function hash_poly(word, m)                          // base 31
    h = 0
    for each c in word: h = (h * 31 + code of c) mod m
    return h
```

> [!worked] Two letters
> With `m` = 1,009: the codes of `a` and `b` are 97 and 98. The sum hash gives 97 + 98 = 195 for both `ab` and `ba`. The polynomial hash gives (97 × 31 + 98) mod 1,009 = 3,105 mod 1,009 = **78** for `ab` and (98 × 31 + 97) mod 1,009 = 3,135 mod 1,009 = **108** for `ba`. On the six words `listen`, `silent`, `enlist`, `stone`, `notes` and `tones` the sum hash gives only two numbers, 655 and 553, and the polynomial hash gives six.

Two facts about real tables. A table's hash is not a cryptographic hash such as SHA-256, which is built so that nobody can find two inputs with the same output and is heavier than a table needs: a table only needs a function that is fast and spreads typical keys out. And Python adds a random per-process seed to the hash of a string, so the same word can hash to a different number in two runs of a program. A hash is therefore never something to save and read back later.

## Load, resizing and the worst case

With `n` keys in `m` buckets and a good spread, a chain holds `n / m` keys on average. That ratio is the **load factor**. Finding a stored key costs about 1 plus a fraction of the load, so the table is fast as long as the load stays small.

> [!worked] The same 1,000 keys in four table sizes
> The lecture puts 1,000 pseudo-random keys into tables of 10, 100, 1,000 and 10,000 buckets, and counts the looks to find every key once. At 10 buckets (load 100) the longest chain is 114 and the total is 50,814 looks, about 51 each. At 100 buckets (load 10): longest chain 17, total 5,898, about 6 each. At 1,000 buckets (load 1): longest chain 5, total 1,460, about 1.5 each. At 10,000 buckets (load 0.1): longest chain 3, total 1,044. Now take 1,000 keys that are all multiples of 1,000 in a table of 1,000 buckets: every key has remainder 0, one chain holds all of them, and finding every key costs 1 + 2 + … + 1,000 = **500,500** looks, the cost of a plain list.

A table keeps the load low by **resizing**. When the load passes a limit it builds a table with about twice the buckets and inserts every key again, because a key's bucket depends on the number of buckets. Wikipedia gives a maximum load of typically 1 to 3 for chaining, and about 0.6 to 0.75 for open addressing, the other common design, in which every key is stored in the bucket array itself and a collision is settled by probing for the next free place.

```pseudo
function put_with_resize(table, key)
    put(table, key)
    if keys stored / length of table > limit
        bigger = new table with 2 * length of table empty buckets
        for each chain in table
            for each k in chain
                put(bigger, k)                       // its bucket changes with the size
        table = bigger
```

> [!worked] A resize
> A table of 4 buckets holds 8, 5, 14 and 11, in buckets 0, 1, 2 and 3: a load of 1. With a limit of 1, inserting 9 makes the load 1.25, so the table doubles to 8 buckets and inserts all five keys again: 8 mod 8 = 0, 5 mod 8 = 5, 14 mod 8 = 6, 11 mod 8 = 3 and 9 mod 8 = 1. The five keys now have buckets of their own. The resize cost five insertions in one step, and it will not happen again until the table has about doubled.

The resize is O(n) once, but it happens after about n more inserts, so the cost of an insert stays O(1) on average. The Python documentation calls this **amortized**: a single operation may occasionally be O(n) when the storage is resized, but the cost is spread over many operations.

**The worst case.** The O(1) of the Python documentation is an average-case time. It assumes the hash function makes collisions uncommon and the keys are well distributed; when every key hashes to the same value, each operation takes O(n). Python randomises its string hashes for this reason: the documentation says the randomisation protects against a denial of service caused by carefully chosen inputs that exploit the worst case of building a dictionary, which is O(n²).

> [!mistakes]
> - **Saying "O(1)" with no qualifier.** Say "O(1) on average" or "amortized", and know that the worst case is O(n).
> - **Keys that share a pattern with the table size.** Multiples of `m` all land in bucket 0.
> - **Adding up character codes** as a text hash: every anagram collides.
> - **Saving a Python hash** and expecting the same number in the next run.

## Sets and maps

A **set** answers "is this key in here?" and a **map** (a dictionary) stores a value for each key. Both are hash tables underneath, in Python (`set`, `dict`) and in JavaScript (`Set`, `Map`). A list answers the same membership question by scanning it, in O(n); a set answers it in O(1) on average.

```pseudo
function count_frequencies(A)
    count = empty map
    for each x in A
        count[x] = (count[x] if x is in count, otherwise 0) + 1
    return count
```

**What can be a key.** A key's hash must not change while it is in the table, so a value that can change is a poor key. The Python FAQ gives the reason: if a mutable key changed, its hash would too, and since whoever changed it could not tell it was a key, it could not be moved to its new bucket, and the key could not be found again. Python refuses to hash a list, a dictionary or a set, and accepts a tuple of hashable values. Values that compare equal, such as 1, 1.0 and True, are one key.

JavaScript differs. A `Map` accepts any value as a key but compares objects by identity, so an equal copy of an array is another key. A plain object, which many programs use as a map, turns every key into a string, so the number 1 and the string "1" are one key. To key on a pair of numbers, use a tuple in Python and a string built from the parts, such as "r,c", in JavaScript.

## Counting: frequencies, repeats and overlaps

Count once, then ask questions of the counts.

```pseudo
function first_repeating(A)                          // repeated value seen FIRST
    count = count_frequencies(A)
    for each x in A, left to right
        if count[x] > 1 then return x
    return -1

function first_to_repeat(A)                          // earliest SECOND appearance
    seen = empty set
    for each x in A, left to right
        if x is in seen then return x
        add x to seen
    return -1

function sum_exactly_k(A, k)
    count = count_frequencies(A)
    total = 0
    found = false
    for each value v in count
        if count[v] is k then total = total + v and found = true
    return total if found, otherwise -1

function common_elements(A, B)                       // each value as often as in both
    left = count_frequencies(A)
    result = empty list
    for each x in B
        if x is in left and left[x] > 0
            left[x] = left[x] - 1
            append x to result
    return sorted result
```

> [!worked] Two questions that sound alike
> Take A = [10, 5, 3, 4, 3, 5, 6]. The second 3 is at index 4 and the second 5 at index 5, so the first value to repeat is **3**. The first 5 is at index 1 and the first 3 at index 2, so the repeated value that appeared first is **5**. The counts are 10 → 1, 5 → 2, 3 → 2, 4 → 1, 6 → 1: the values that occur exactly twice are 5 and 3, with a sum of 8, and no value occurs three times, so for k = 3 the answer is −1. Check which of the two questions you were asked, because they give different answers.

> [!worked] Common elements
> A = [1, 2, 2, 3, 4, 2] has counts 1 → 1, 2 → 3, 3 → 1, 4 → 1. Walk B = [2, 2, 5, 3, 2, 2, 1]: the first 2 spends a count (2 → 2), the second 2 spends one (2 → 1), 5 is not in A, 3 spends its count, the third 2 spends the last count (2 → 0), the fourth 2 finds none left, and 1 spends its count. The result, sorted, is **[1, 2, 2, 2, 3]**. Counting does it in one pass over each list; sorting both and walking them together costs O(n log n).

## Two-sum: one lookup per value

*Find positions i < j with A[i] + A[j] = target.*

The brute force tries every pair: n(n − 1)/2 sums, which is 4,999,950,000 for 100,000 values. Sorting and moving two pointers in from the ends costs O(n log n) but loses the positions unless they are carried along. The repeated work in the brute force is the search for `target − A[j]` in the rest of the list. That is a membership question, so a table answers it in one look.

```pseudo
function two_sum(A, target)
    seen = empty map                                 // value -> position
    for j from 0 to length of A - 1
        need = target - A[j]
        if need is in seen then return seen[need], j
        seen[A[j]] = j                               // only AFTER the look
    return none
```

> [!worked] Why the value is stored after the look
> Take A = [3, 2, 4] and target 6. At j = 0 the value is 3, the table is empty, and 6 − 3 = 3 is not in it; store 3 → 0. At j = 1 the value is 2, 6 − 2 = 4 is not in the table; store 2 → 1. At j = 2 the value is 4, 6 − 4 = 2 **is** in the table, at position 1: the answer is positions **1 and 2**. If the program stored each value first, at j = 0 it would store 3 → 0 and then find 6 − 3 = 3 in the table, and report positions 0 and 0: a value paired with itself. For A = [3, 3] the second 3 finds the first, and positions 0 and 1 are right. A target can have more than one pair; this method returns the pair that is completed first.

For 1,000 even numbers and a target no pair can make, trying every pair is 499,500 sums and the table is 1,000 lookups. The table costs O(n) memory, while the sorted version needs almost none, so which is better depends on what is scarce.

## A running total seen twice

With running totals `P[0] = 0` and `P[k + 1] = P[k] + A[k]`, the sum of the values from position l to position r is `P[r + 1] − P[l]`. That difference is zero exactly when the two totals are **equal**. So "does a run of the list add up to zero?" becomes "does a running total appear twice?", and a set answers it. For the **longest** run, a map from each total to the first place it appeared is enough.

```pseudo
function longest_zero_run(A)
    first = map with 0 -> 0                          // the total 0 before any value
    total = 0
    best = 0
    for k from 1 to length of A
        total = total + A[k - 1]
        if total is in first
            best = the larger of best and (k - first[total])
        else
            first[total] = k                         // keep the FIRST place
    return best
```

> [!worked] The longest zero-sum run
> Take A = [3, 4, −7, 1, 3, 3, 1, −4, 5]. The totals P[0] to P[9] are 0, 3, 7, 0, 1, 4, 7, 8, 4, 9. The total 0 comes back at k = 3 (first at 0): the first three values add up to 0, length 3. The total 7 comes back at k = 6, first seen at k = 2: the values at positions 2 to 5, −7, 1, 3, 3, add up to 0, length **4**. The total 4 comes back at k = 8, first seen at k = 5: length 3. The longest is 4. The starting entry 0 → 0 is what lets a run that begins at the first value count.

Keeping the first place gives the longest run: with totals 0, 1, 0, 1, 0 the total 0 is at places 0, 2 and 4, and the longest run goes from place 0 to place 4, the whole list. Overwriting the first place with a later one would shorten it. The next lecture goes one step further: to count the runs with a given sum, the map stores how many times each total has appeared.

## Two more patterns

```pseudo
function min_gap(A)                                  // nearest equal pair, or -1
    last = empty map                                 // value -> latest position
    best = -1
    for i from 0 to length of A - 1
        if A[i] is in last and (best is -1 or i - last[A[i]] < best)
            best = i - last[A[i]]
        last[A[i]] = i
    return best

function can_be_palindrome(word)
    odd = empty set
    for each c in word
        if c is in odd then remove c from odd else add c to odd
    return size of odd <= 1
```

Last seen keeps only the latest position, which is right because the nearest earlier copy is always the latest one. The toggle adds a letter on its first appearance and removes it on its second, so what is left is the letters that appeared an odd number of times; a palindrome has at most one, in the middle. In `1, 2, 1, 4, 5, 4, 4` the nearest equal pair is the two 4s at positions 5 and 6, a gap of 1. `carrace` can be rearranged to `racecar` and `aabb` to `abba`; `hello` has three letters left over (h, e, o) and cannot.

## When hashing is the wrong tool

A hash table keeps no useful order, so "the smallest key at least 50" or "everything between 20 and 30" needs a sorted list or a tree. If the keys are small whole numbers, a counting array is smaller and faster. A table keeps empty buckets and stores bookkeeping with each key, so it uses several times the memory of an array. The O(1) is an average: where a hard guarantee is needed, sorting gives O(n log n) every time. And decimals make poor keys, since numbers that look equal need not be equal: 0.1 + 0.2 is not 0.3.

```mermaid
flowchart TD
  Q["What does the problem ask?"]:::blue --> A{"Seen before? In both lists?"}:::orange
  A -- yes --> S["Set"]:::green
  Q --> B{"How many? Where? What goes with it?"}:::orange
  B -- yes --> M["Map|key to count, index or value"]:::green
  Q --> C{"Smallest, next larger, or in order?"}:::orange
  C -- yes --> T["Sort first|a hash table keeps no order"]:::pink
  Q --> D{"Keys are 0 to a few thousand?"}:::orange
  D -- yes --> N["Counting array|lecture 18"]:::purple
```
Figure: Choosing a structure from what the problem asks.

> [!mistakes]
> - **`x in list` inside a loop**, when a set would answer in one look.
> - **Counting with `list.count`** in a loop: n times n.
> - **Returning the first value found twice** when the question was the repeated value that appeared first.
> - **Storing the value before looking up its partner** in two-sum: a value pairs with itself.
> - **Overwriting the first place of a total** in the zero-sum run: the run gets shorter.
> - **Forgetting the total 0 at the start**, and missing every run that begins at the first value.
> - **A list or an array as a key**: `TypeError` in Python, found only by identity in JavaScript.
> - **A plain JavaScript object as a map**: the number 1 and the string "1" are one key.
> - **Printing a Python set** and expecting an order.

> [!model] Think of the wall of boxes behind a clerk. The rule that turns a name into a box number is the hash function, and the box is the bucket. With a hundred thousand boxes and a hundred thousand names, a box holds one or two cards and the clerk never reads the whole list. If the rule sent everybody to box 0, she would be reading the whole list again.

> [!say] "A hash table sends each key through a hash function to a bucket number and keeps the key in that bucket, so a lookup computes the bucket and compares the few keys in it: O(1) on average, with a load that stays low because the table resizes. For two-sum I keep a map from value to position and look up the other half before storing the value. For a zero-sum run I keep the first place each running total appeared, and a total that comes round again closes a run."

## Key terms

- **Hash function:** turns a key into a whole number, the same number every time for the same key.
- **Hash table:** an array of buckets and a hash function that says which bucket a key belongs in.
- **Bucket:** one slot of the table, holding the keys sent to it.
- **Collision:** two different keys in the same bucket.
- **Chaining:** a list in each bucket for the keys that collide.
- **Open addressing:** every key stored in the array itself, a collision settled by probing for the next free place.
- **Load factor:** keys divided by buckets, the average chain length.
- **Resizing:** building a bigger table and inserting every key again when the load is too high.
- **Amortized:** averaged over a long run: one resize is O(n), but spread over the inserts before it, each costs O(1).
- **Set:** distinct keys that answer "is it in here?".
- **Map (dictionary):** a value stored for each key.
- **Hashable:** can be a key because its hash does not change while it is one.
- **Frequency map:** each value with the number of times it occurred.
- **Running total (prefix sum):** the sum of the first k values; two equal totals bracket a run that adds up to zero.
- **Hash flooding:** keys chosen to collide, so that every operation takes O(n).

## Interview questions

### How does a hash table work, and what does a lookup cost? {basic}

A hash function turns the key into a number, and the key lives in the bucket with that number, usually the number mod the table size. A lookup computes the bucket and compares the few keys in it, so its cost is about one plus the load factor: O(1) on average when the table is not crowded and the keys spread out. A collision puts two keys in one bucket, which holds a chain, or the table probes for the next free place. When the load gets high, the table doubles and inserts every key again, which is O(n) once and amortized O(1) per insert. The worst case, with every key in one bucket, is O(n).

### Why is `x in list` slow and `x in set` fast? {basic}

A list has no structure to search by, so it compares `x` with items one by one until it finds it or reaches the end: O(n). A set computes the bucket of `x` and looks only at the keys in that bucket: O(1) on average. Building the set costs O(n) once, so it pays off as soon as the question is asked more than a few times.

### Given an array and a target, return two positions whose values add up to it. {tricky}

I would start with the double loop, O(n²), and then keep a map from value to position. For each value I look up `target − value` first and store the value second, so a value never pairs with itself: for `[3, 2, 4]` and 6, storing first would report positions 0 and 0. It is one pass, O(n) on average, with O(n) memory. If memory mattered more, I would sort and move two pointers in from the ends: O(n log n) and almost no extra space, but the positions need carrying along.

### Find the longest subarray with a sum of zero. {tricky}

The sum of A[l..r] is P[r + 1] − P[l], so a run adds up to zero exactly when two prefix sums are equal. I keep a map from each prefix sum to the first place it appeared, starting with 0 at place 0, and when a total comes round again the run between the places has length k − first. I never overwrite the first place, because the earliest gives the longest run, and the starting entry for 0 makes runs that begin at the first value count. O(n) on average.

### Why can a tuple be a dictionary key in Python and a list cannot? {tricky}

A key's hash must stay the same while it is in the table. A list can change, and if it did, its hash would change, and the table, which would not know, would look in the wrong bucket and could not find it. Python therefore refuses to hash a list. A tuple of hashable values cannot change, so it can be a key. In JavaScript the problem is different: a `Map` compares objects by identity, so an equal copy of an array is another key, and the usual answer is to build a string from the parts.

### You are asked for "the first repeating element". What do you ask before you write code? {scenario}

Which repeat: the value whose second copy appears first, or the repeated value whose first copy appears first. They differ: in `[10, 5, 3, 4, 3, 5, 6]` the first answer is 3 and the second is 5. The first is one pass with a set. The second needs the counts first, and then a scan from the left for the first value whose count is above 1. I would also ask what to return when nothing repeats.

### A service retries messages, so the same event can arrive twice. How do you make sure each is handled once? {scenario}

Keep the ids of the events already handled in a set, and check the set before handling an event: one look. The set grows with the number of events, so I would decide how long ids must be remembered and expire them after that, or keep them in a shared store when there is more than one worker. The check and the insert must happen together, or two workers could both see the id as new.

### A lookup in a hash map that used to be fast has become slow after a change to the key type. What do you suspect? {scenario}

The new keys collide: either the hash function ignores part of the key, so many keys hash to the same number, or the keys have a pattern that lines up with the table size, so they land in a few buckets. I would measure the longest chain or the number of distinct hashes among a sample of the keys. The fix is a hash that uses the whole key, or a different key.

> [!cheat]
> - Table: bucket = hash(key) mod m, a chain in each bucket; a lookup costs the key's place in its chain. Load = keys / buckets.
> - Resize at a high load: twice the buckets, every key inserted again. O(n) once, amortized O(1) per insert.
> - O(1) on average, O(n) in the worst case (every key in one bucket). Python salts its string hashes.
> - Set: "seen it?". Map: count, index or value per key. `x in list` is O(n).
> - Keys: tuple in Python, a string `r,c` in JavaScript; never a list. A plain JavaScript object turns keys into strings.
> - Frequencies: `d[k] = d.get(k, 0) + 1`. First repeating: count, then scan left to right. First to repeat: a set while scanning.
> - Common elements: count one list, spend the counts with the other.
> - Two-sum: look up `target − value`, then store the value. One pass.
> - Zero-sum run: map from running total to its first place, starting with 0 at place 0; a repeat gives a run of length k − first.
> - Nearest equal pair: map from value to latest position. Palindrome check: toggle each letter in a set.
> - No order, small keys, tight memory or a hard guarantee: use sorting or a counting array instead.

**Further reading:** Python FAQ, "How are dictionaries implemented in CPython?" · Python documentation, "Time complexity of built-in types" and the `-R` command-line option · MDN, "Map" · Wikipedia, "Hash table"
