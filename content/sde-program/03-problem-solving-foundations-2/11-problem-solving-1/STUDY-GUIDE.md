# Problem Solving 1
*six steps for a problem you have not seen, and five tools they lead to: signatures, letter counts, windows, ranks and two positions*

> [!oneline] Solve a problem in six steps: an example by hand, the slowest obviously right version, what it repeats, a structure that removes the repetition, the fast version, and a test of the fast version against the slow one on many small inputs. For words and lists the structures are a signature that anagrams share, letter counts for rearranging into copies, a window that changes two counts per step, a rank for each letter of a made-up alphabet, and a read and a write position for changing a list in place.

## The six steps

A problem you have never seen is solved by a routine more than by a flash of insight. The routine has six steps, and the steps that are easiest to skip are the second and the sixth.

1. **Say it back with an example.** Work a small case out by hand, and then an edge case: no items, one item, all items equal, the largest allowed value. If the example is wrong, you have not understood the problem yet, and that is the cheapest moment to find out.
2. **Write the slowest version that is obviously right.** Say what it costs in the size of the input. This version is not for submitting. It is for step six.
3. **Ask what it repeats.** The same comparison for every pair, the same recount of a window, the same list rebuilt after every removal, the same sort of the same word.
4. **Choose the structure that removes the repetition.** A label shared by equivalent items, a count, a window, a rank, a second position.
5. **Write the fast version.**
6. **Test it against the slow version.** Make a generator of small inputs, run both versions on hundreds of them, and compare. When they differ, the input that makes them differ is small, so you can work it out by hand and see which one is wrong.

> [!worked] The word game
> A game has 50,000 words and wants, for each word, the others made of the same letters. The slowest version asks about every pair: 50,000 × 49,999 / 2 = **1,249,975,000** questions. What does it repeat? It looks at the same word again and again, once for every other word. The structure that removes this is a **label** that all the anagrams of a word share, so that grouping is a lookup, not a comparison. The six steps found a better question, and not a faster answer.

```mermaid
flowchart TD
  P["A problem you|have not seen"]:::blue --> E["1 Example and|an edge case"]:::green
  E --> S["2 The slowest|obviously right version"]:::orange
  S --> R{"3 What does it|repeat?"}
  R --> T["4 A structure that|removes it"]:::purple
  T --> F["5 The fast version"]:::green
  F --> K["6 Test it against|the slow one"]:::pink
  K -->|"they differ"| E
```
Figure: The routine. A difference found in step six sends you back to the example, which is small enough to work by hand.

> [!mistakes]
> - Starting to code the clever version before an example has been worked by hand.
> - Never writing the slow version, so that the fast one is trusted on the examples in the statement alone.
> - Testing only on inputs you wrote by hand, which share your blind spots. A generator does not.

## Anagrams and signatures

Two words are **anagrams** when one is formed by rearranging the letters of the other, using every letter exactly once: the same letters, the same number of times. `listen` and `silent` are, `ab` and `abb` are not (the counts differ), and two copies of one word are.

A **signature** is a value that every member of a class has and that no one outside the class has. For anagrams two signatures are common.

- **The letters in order.** `listen` and `silent` both become `eilnst`. It needs a sort, which costs k log k for a word of k letters.
- **The letter counts.** `banana` has three a, one b and two n, which can be written `a3 b1 n2`. It needs one pass over the word, which costs k.

Either way, two words are anagrams exactly when their signatures are equal, so a signature can be a **key** in a map. To group the words, keep a map from a signature to the list of positions of the words that have it.

```pseudo
function group_anagram_positions(words)
    groups = an empty map from a signature to a list, remembering the order of insertion
    for each position i of words
        signature = the letters of words[i] in sorted order
        add i to the list that the map holds for signature (make the list if it is new)
    return the lists of the map, in the order in which their signatures were first added
```

Visiting the words in order puts the positions of each group in increasing order. A map that remembers the order of insertion (Python's dict and JavaScript's Map both do) puts the groups in the order of their first position, so no sorting of the groups is needed.

> [!worked] Six words
> The words `tea`, `ate`, `eat`, `tan`, `nat`, `bat` have the signatures `aet`, `aet`, `aet`, `ant`, `ant`, `abt`. The map, in order of insertion: `aet` → positions 0, 1, 2; `ant` → 3, 4; `abt` → 5. The groups are **[0, 1, 2], [3, 4], [5]**. Nothing was compared with anything else.

For 50,000 words of 5 letters over the letters a to e, there are only C(9, 5) = **126** different signatures: that is the number of ways to choose 5 letters from 5 kinds with repeats. The groups are therefore big, and the work is one signature for each word.

**Counting the pairs.** If the question is how many pairs of words are anagrams, the groups need not be listed. A group of g words has g × (g − 1) / 2 pairs: each of the g words pairs with the other g − 1, and every pair has been counted twice. So count the words for each signature and add up the pair counts.

```pseudo
function count_anagram_pairs(words)
    size = an empty map from a signature to a count
    for each word in words
        signature = the 26 letter counts of word
        size[signature] = size[signature] plus 1       // 0 if it is new
    pairs = 0
    for each group size g in size
        pairs = pairs plus g times (g minus 1) divided by 2
    return pairs
```

> [!worked] Seven words, two groups of three
> The words `rat`, `tar`, `art`, `car`, `arc`, `rac`, `cat`. The signatures give the groups {rat, tar, art}, {car, arc, rac} and {cat}. The pairs: 3 × 2 / 2 = 3, then 3, then 0: **6** pairs. The ten words of the lecture have groups of 3, 2, 3, 1 and 1 and so 3 + 1 + 3 = 7 pairs.

> [!mistakes]
> - A signature that forgets the counts, such as the set of letters: `ab` and `abb` would meet.
> - Comparing every pair "just to be safe". That is the cost the signature exists to remove.
> - `g × (g − 1)` without the halving, or `g × g / 2`.
> - Returning the groups ordered by their letters when the problem says to order them by their first position.

## Rearranging into copies

Can the letters of a string s be rearranged into **b equal copies** of one string t? Trying every arrangement is out of the question: a string of 100,000 letters has more arrangements than any computer could ever list. Trying every candidate t is smaller, but still exponential.

The question is about arrangements, and the answer depends on something with no arrangement in it. Suppose the rearranged string is t written b times. Then each letter appears in it exactly b times as often as in t. So **every letter count of s is a multiple of b**. And in the other direction, if every count divides by b, then let t hold each letter count / b times; b copies of t use every letter of s exactly once.

```pseudo
function can_replicate(s, b)
    count = the number of times each letter appears in s
    for each letter in count
        if count[letter] is not a multiple of b then return no
    return yes
```

> [!worked] Four strings
> `aabb` with b = 2: the counts a 2, b 2 divide by 2, so yes, and t takes one a and one b: `ab` written twice is `abab`. `aabbb` with b = 2: b appears three times and 3 is not a multiple of 2, so no. `aaabbbccc` with b = 3: every count is 3, so yes, t is `abc`. `aabbcc` with b = 4: the counts are 2, which is not a multiple of 4, so no.

The **length** alone is not enough. `abcabc` has 6 letters and 6 divides by 3, but every letter appears twice and 2 is not a multiple of 3, so it cannot be split into 3 equal copies. (Each copy would need two thirds of a letter.) A bigger b than any count always fails, so b above the length is always no.

The **greatest number of copies** that is possible is the greatest common divisor of the counts. For counts 4, 6 and 2 it is 2.

**A close relative: palindromes.** The letters of a string can be rearranged into a palindrome exactly when **at most one** letter has an odd count (the middle one, if the length is odd). `aabbcc` has no odd count (`abccba`), `aabbc` has one (`abcba`), and `aabbcd` has two, so no palindrome is possible.

> [!mistakes]
> - Checking only that the length divides by b.
> - Checking only that the number of different letters divides by b.
> - Trying to build the arrangement. The question never needs one.

## Windows that keep counts

How many substrings of a text b are permutations of a string a? A **window** of the length of a slides along b, and a window counts when it holds the same letters in the same numbers as a. Sorting every window costs a sort for each of the up to n windows, and **repeats** its work: two neighbouring windows share all their letters but two. One letter comes in on the right and one goes out on the left.

So keep the counts of the window, and change two of them at each step.

```pseudo
function count_permutations(a, b)
    k = the length of a
    need = the 26 letter counts of a
    have = 26 zeros
    total = 0
    for each position i of b
        add 1 to have[b[i]]                          // the letter that comes in
        if i is at least k then subtract 1 from have[b[i minus k]]    // the one out
        if i is at least k minus 1 and have equals need then total = total plus 1
    return total
```

> [!worked] "aab" in "abaab"
> Look at the counts of a and b only (every other letter stays at 0, and need has a 2 and b 1). Position 0, letter a: the window is `a`, counts (a 1, b 0). Position 1, letter b: `ab`, (1, 1). Position 2, letter a: `aba`, (2, 1): the window is full and the counts equal need, **count 1**. Position 3: a comes in and the letter at position 0, a, leaves: (2, 1) again, window `baa`, **count 2**. Position 4: b comes in and the letter at position 1, b, leaves: (2, 1), window `aab`, **count 3**. The answer is 3.

Comparing 26 numbers at each step costs 26 n in all. To make the comparison constant, keep **matches**, the number of letters whose count in the window is right, and look only at the two letters that move.

```pseudo
function change(letter, delta)            // for the letter in, then the letter out
    if have[letter] equals need[letter] then matches = matches minus 1   // will change
    have[letter] = have[letter] plus delta
    if have[letter] equals need[letter] then matches = matches plus 1    // right again
```

A window counts when matches is 26. At the start the window is empty, so the letters with no count in a already match, and matches starts as the number of letters with need equal to 0.

> [!worked] The matches counter on the same example
> For a = `aab` the letters other than a and b number 24, and they match from the start: matches = 24. Position 0 (a in): a goes 0 to 1, it was not right and is not right now: 24. Position 1 (b in): b goes 0 to 1, which is the right count: **25**. Position 2 (a in): a goes 1 to 2, right: **26**, full window, counted. Position 3 (a in, a out): the letter in makes a 3 (it was right, so 25, and it is not right now), and the letter out makes it 2 (right again, so 26): counted. Position 4 (b in, b out): the same dance for b, ending at 26: counted.

For 100,000 letters and a pattern of 4 letters, comparing 26 counts at each of the 99,997 windows costs 2,599,922 comparisons, and the count updates cost 199,996.

> [!mistakes]
> - A window of k + 1: the letter at position i − k must leave when position i comes in.
> - Never removing the outgoing letter. The counts then only grow.
> - Comparing which letters are present without how often. `ab` is not found in `aabb`.
> - Allocating a new array for each window. The point is that nothing is rebuilt.

## A made-up alphabet

Are some words in **dictionary order** for an alphabet that is not the usual one? Two words are compared at the first place where their letters differ, and the one with the earlier letter in the alphabet comes first. A word that is the start of another comes first: `app` before `apple`.

It is enough to compare **neighbours**. Order is transitive: if each word is not after the next one, no word is after a later one. Comparing every pair would be quadratic for nothing.

Give each letter its **rank** in the alphabet, a number, so that comparing letters is comparing ranks.

```pseudo
function may_come_before(a, b, rank)
    for each position i from 0 up to the shorter length of a and b minus 1
        x = rank[a[i]]
        y = rank[b[i]]
        if x differs from y then return x is less than y
    return the length of a is at most the length of b        // a prefix comes first

function is_in_order(words, alphabet)
    rank = for each letter of alphabet, its position
    for each i from 0 to the number of words minus 2
        if not may_come_before(words[i], words[i plus 1], rank) then return no
    return yes
```

> [!worked] Keyboard order
> The alphabet is the letters as on a keyboard, `qwertyuiopasdfghjklzxcvbnm`, so e has rank 2, a has 10, s has 11, n has 24 and t has 4. The words `eat`, `ant`, `sit`: `eat` against `ant`: e (2) is before a (10), so `eat` comes first. `ant` against `sit`: a (10) is before s (11), so `ant` comes first. The words are in order. In the usual alphabet `eat` would not come before `ant`.

> [!worked] The prefix
> `apple` followed by `app`: the first three letters agree, and `app` is the start of `apple`, so `app` must come first. The list is **not** in order. `app` followed by `apple` is.

**A way to check.** Rename every letter to the letter of the usual alphabet that has the same rank, and compare the renamed words with the language's own comparison of strings. It uses no comparison of ours, so it is a fair reference.

> [!mistakes]
> - Treating a shorter prefix as coming last. It comes first.
> - Comparing every pair of words.
> - Comparing letters by their codes instead of by their ranks.

## In place with two positions

Remove the odd numbers from a list **in place**: afterwards the first k places hold the even numbers in their original order, and k is returned. What is in the places after k does not matter, and no second list may be made.

**The tempting loop, and why it fails.** Walk over the list and remove each odd number as you meet it. When an item is removed, the items after it slide one place to the left, and the loop, which is counting places, moves on to the next place and **skips** the item that slid into the one it just left. Python's tutorial warns of exactly this: code that modifies a collection while iterating over that same collection can be tricky to get right, and it is usually more straightforward to loop over a copy or to create a new collection.

> [!worked] The loop on 2, 1, 1, 3, 4
> The loop looks at place 0: 2, even, stays. Place 1: 1, odd, removed, and the list is now 2, 1, 3, 4. Place 2: 3 (the second 1 slid into place 1 and was never looked at), odd, removed: 2, 1, 4. Place 3 is past the end. The result is **2, 1, 4**, with an odd number still in it.

**Two positions.** Keep `read`, which visits every item, and `write`, the place where the next item that stays must go. An item that stays is copied to `write` and `write` moves on; an item that goes is simply not copied.

```pseudo
function remove_odds(a)
    write = 0
    for read from 0 to the length of a minus 1
        if a[read] is even then
            a[write] = a[read]
            write = write plus 1
    return write
```

`write` is never ahead of `read`, so the copy never overwrites an item that has not been looked at. At the end the first `write` places hold the answer.

> [!worked] The list 6, 1, 8, 3, 3, 4
> `read` 0: 6 is even: copied to place 0, `write` 1. `read` 1: 1, odd, skipped. `read` 2: 8 even: place 1, `write` 2. `read` 3 and 4: both 3, skipped. `read` 5: 4 even: place 2, `write` 3. It returns **3**, and the whole list is 6, 8, 4, 3, 3, 4: the first three places are the answer and the rest is what is left behind.

**Even, with negative numbers.** The test "the remainder after dividing by 2 is 0" is right in every language. The test "the remainder is 1" is wrong for negative odd numbers in languages where the remainder keeps the sign of the number (−3 has the remainder −1 in JavaScript). Zero is even.

The same two positions solve **removing a value**, **moving the zeros to the back**, **removing the duplicates of a sorted list** and **partitioning a list**: any job of the form "keep some items, in order, in the same list".

> [!mistakes]
> - Making a second list, which the problem forbids.
> - Removing inside the loop, or calling a remove for each item: each removal shifts the rest, so the work is quadratic.
> - Returning the list and not the count, or the other way round.
> - Letting `write` run ahead of `read`.

## Testing against the slow version

The sixth step is the one that finds bugs. The recipe is the same for every problem here.

```pseudo
function stress_test(slow, fast, make_input, how_many)
    seed = 1
    repeat how_many times
        input, seed = make_input(seed)         // a small input, from a fixed generator
        if slow(input) differs from fast(input) then
            report the input and both answers
            return
    report that all inputs agree
```

The generator must be **small** and **fixed**. Small, so that a failing input can be worked out by hand: strings of up to a few letters over two or three letters, lists of a handful of numbers with negative ones and repeats among them. Fixed, so that a failure can be reproduced: a tiny formula such as `seed = (75 × seed + 74) mod 65537` gives the same numbers in every language.

> [!worked] A bug, found and shrunk
> A window method forgets to remove the outgoing letter. On the examples of the statement it can still pass. The stress test finds the first difference on some random input, and removing letters from that input while the difference remains leaves the smallest one: the pattern `a` and the text `aa`. By hand: the correct answer is 2 (both windows are `a`), and the buggy method gets 1, because after the first letter the count of a is 1 and then it grows to 2 and never matches again. The failing input is two letters long, and the bug is visible in it.

A test that **cannot fail** tells you nothing. If every input you generate gives the same answer from a wrong method, the generator is too narrow: make it produce repeated letters, empty words, negative numbers, and the edge of every limit.

## Choosing

| Problem | What the slow version repeats | The structure | The cost |
|---|---|---|---|
| Group the anagrams | sorting a word for each comparison | a signature in a map | one signature per word |
| Rearrange into b copies | trying arrangements | every letter count divides by b | O(n) |
| Permutations of a in b | recounting each window | two count updates per step | O(n) or 26 n |
| Words in a made-up alphabet | comparing every pair | a rank per letter, neighbours only | O(total letters) |
| Remove in place | shifting the list at each removal | a read and a write position | O(n) time, O(1) memory |
| Count pairs of anagrams | asking about each pair | the size of each group, g (g − 1) / 2 | O(total letters) |

## A recipe

1. Say it back with an example and an edge case.
2. Write the slow version, and say its cost.
3. Find what it repeats.
4. Pick the structure from the table above, or one like it.
5. Write the fast version.
6. Run a stress test: small, fixed, narrow enough to fail.

> [!model] A librarian sorting returned books. Comparing each book with every other to find the ones from the same set would take all day; stamping each book with its set number as it comes in, and putting it on that set's shelf, takes a moment per book. The stamp is the signature, and the shelves are the map.

> [!say] "I'd work an example by hand first, then write the brute force so I have something to check against. Then I'd ask what it repeats. For anagrams that's sorting the same word for every comparison, so I'd give each word a signature, its sorted letters or its letter counts, and group by it. For windows I'd keep the counts and change two per step, and for in-place removal I'd use a read and a write position. Then I'd test the fast version against the brute force on small random inputs before I trust it."

## Key terms

- **Anagram:** a word formed by rearranging the letters of another, using all of them exactly once.
- **Signature:** a value that all the members of a class share and nothing else has, such as the sorted letters of a word, used as a map key.
- **Letter counts:** how many times each letter appears; a signature that costs one pass.
- **Brute force:** the slowest version that is obviously right, used to check a fast one.
- **Window:** a run of neighbouring items of a fixed length, moved along one item at a time.
- **Matches counter:** the number of letters whose window count is the count wanted, changed only for the two letters that move.
- **Rank:** the position of a letter in an alphabet, so that comparing letters is comparing numbers.
- **Read and write positions:** two indexes into one list, one visiting every item and one marking where the next kept item goes.
- **In place:** changing the list itself with a constant amount of extra memory.
- **Stress test:** running two versions on many small generated inputs and comparing the answers.

## Interview questions

### Group the anagrams in a list of words. {basic}

Give each word a signature that its anagrams share, its sorted letters or its letter counts, and keep a map from the signature to the list of words. One pass: O(total letters times the log of the word length) with sorting, or O(total letters) with counts. Say that comparing every pair would be quadratic, and that the order of the groups follows the order of insertion into the map.

### Find all substrings of s that are anagrams of p. {tricky}

Slide a window of the length of p. Keep the counts of the letters in the window: add the letter that comes in, remove the one that leaves, and compare with the counts of p, or keep the number of letters whose counts agree so that the comparison costs nothing. O(n) for a fixed alphabet. The edge cases are a p longer than s, and repeated letters in p.

### Can the letters of a string be rearranged into a palindrome? {basic}

Count the letters. A palindrome has at most one letter with an odd count (the middle one), so the answer is yes exactly when at most one count is odd. No arrangement is ever built.

### Can a string be rearranged into k equal copies of one string? {tricky}

Count the letters; every count must be a multiple of k. The most copies possible is the greatest common divisor of the counts. Checking only that the length divides by k is wrong: `abcabc` has length 6 and cannot be made into 3 copies.

### Remove all instances of a value from an array in place. {scenario}

Use a read and a write position: copy each element that is not the value to the write position and advance it, and return the write position. O(n) time and O(1) memory, and the order of the rest is kept. Removing inside a loop over the same array skips elements, and removing one at a time from the front of an array costs O(n) for each removal.

### Verify that words are sorted in an alien alphabet. {scenario}

Map each letter to its rank and compare each word with the next: the first different letter decides, and a prefix must come before the longer word. Neighbours are enough because order is transitive. O(total letters). The trap is the prefix: `apple` before `app` is wrong.

### Your fast solution passes the examples. How do you gain confidence in it? {scenario}

Write the brute force, which is easy to see is right, and a generator of small random inputs that covers the edge cases (empty, one item, all equal, negatives, repeats). Run both on hundreds of inputs and compare. When they differ, shrink the input until it is as small as possible and work it out by hand to see which version is wrong. Then run the fast version once on the largest input to check the time.

> [!cheat]
> - Six steps: example, brute force, what it repeats, structure, fast version, test against the brute force.
> - Anagrams: signature = sorted letters or letter counts; a map from signature to positions; pairs = sum of g (g − 1) / 2. 50,000 words, 126 signatures for 5 letters over 5 kinds.
> - Copies: every letter count divisible by b; most copies = gcd of the counts; palindrome: at most one odd count.
> - Windows: counts of the window; letter i in, letter i − k out; compare when full; the matches counter makes the compare constant (199,996 updates against 2,599,922 comparisons for 100,000 letters).
> - Made-up alphabet: rank per letter, neighbours only, a prefix comes first.
> - In place: read and write positions; never remove inside the loop; even is "remainder 0".
> - Test: small fixed generator, slow against fast, shrink a failure, make sure a wrong version could fail.

**Further reading:** Wikipedia, "Anagram" · Python documentation, "Built-in types: mapping types" and the tutorial's "for statements" · MDN, "Map"
