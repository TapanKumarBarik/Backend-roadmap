# Subsequences
*what is left when you cross out letters: finding one, counting them, and answering questions about all of them without listing any*

> [!oneline] A subsequence keeps the order of the items but may skip any of them, so a string of n letters has 2ⁿ subsequences by positions and only n(n + 1) / 2 substrings. A pattern is found with one walk along the text, its occurrences are counted with one count for each prefix of the pattern, the different subsequences with a doubling that takes off the repeats, a target sum is searched by take-or-leave with cuts or read from the bits of a reachable-sums number, and sums, parities and ORs over all subsequences are counted instead of listed.

## How many subsequences

A **subsequence** of a string, or of a list, is what is left after deleting none, some or all of the items, **without changing the order of the rest**. Take the word PLANET and cross out letters. PLAN, PLANE, LANE, LET, NET, ANT and PET are what remains of different choices. PEN is not on the list, and cannot be: after the E only the T is left, so there is no N to follow it. You may delete, but you may not move.

Three words are easy to mix up.

| For "abc" | Rule | How many | They are |
|---|---|---|---|
| substring (subarray) | a run of neighbours | 6, which is n(n + 1) / 2 | a, ab, abc, b, bc, c |
| subsequence | order kept, gaps allowed | 8, which is 2ⁿ | none, a, b, c, ab, ac, bc, abc |
| subset | any order, no repeats of an item | 8, which is 2ⁿ | the same eight, as sets |

Every substring is a subsequence, but not the other way round: `ac` is a subsequence of `abc` and is not a substring. The empty sequence counts as a subsequence of everything. For a list of **different** items, a subsequence is a subset written in the order of the list, so the two counts are the same, 2ⁿ, and the take-or-leave recursion that lists the subsets lists the subsequences unchanged.

> [!worked] Cross out letters of PLANET
> There are 6 letters and each one stays or goes, so 2 × 2 × 2 × 2 × 2 × 2 = **64** ways, the empty leftover included. Because all six letters are different, they give 64 different words. Keep P, E and T (positions 0, 4 and 5) and you have PET. Keep N, E and T (positions 3, 4 and 5) and you have NET, which is a substring as well, because the three positions are neighbours. PET is the better example of the difference: P, E and T are not neighbours in PLANET.

The count changes when letters repeat. Two different choices of positions can spell the same word, so there are two counts to keep apart:

- **By positions:** each choice of which positions stay is one subsequence. The count is always 2ⁿ.
- **Different:** each word counts once. The count is 2ⁿ or smaller.

> [!worked] "aab"
> The choices of positions give 8 subsequences: none, the first a, the second a, b, aa, ab (first a with b), ab (second a with b), and aab. Written as words they are none, a, a, b, aa, ab, ab, aab, and only **6** are different: none, a, aa, aab, ab, b. A question that says "how many subsequences" is ambiguous when the letters can repeat. Ask which one, and say which one you answer.

How fast does each grow?

| Letters | Substrings | Subsequences by positions |
|---|---|---|
| 5 | 15 | 32 |
| 10 | 55 | 1,024 |
| 20 | 210 | 1,048,576 |
| 30 | 465 | 1,073,741,824 |
| 40 | 820 | 1,099,511,627,776 |

Substrings grow with n squared, subsequences double with each letter. Counting them costs nothing at any n, and **listing** them is for n of about 20. The rest of this guide is about the questions that can be answered without listing.

```pseudo
function subsequences(text)                // by positions, as in the last lecture
    function decide(i, kept)
        if i equals the length of text then record kept and return
        decide(i + 1, kept)                // leave letter i out
        decide(i + 1, kept plus text[i])   // take letter i
    decide(0, empty string)
```

> [!mistakes]
> - Treating a subsequence as a substring, and asking for neighbours.
> - Answering 2ⁿ for the number of different subsequences of a string with repeated letters.
> - Forgetting that the empty subsequence is one of the 2ⁿ, and that a problem may or may not count it.

## Is it hidden? One walk

The first question about two strings is whether the shorter one, the **pattern**, is a subsequence of the longer one, the **text**. The pattern ace is hidden in abcde: a at position 0, c at position 2, e at position 4. The pattern aec is not: after a at 0 and e at 4 there is nothing left of the text, and no c.

The walk is one pass along the text with a pointer into the pattern. Each time the letter under the walk is the pattern's next letter, take it and move the pointer on.

```pseudo
function is_subsequence(pattern, text)
    next = 0                                   // the next letter of the pattern to find
    for each position j of text
        if next is less than the length of pattern and text[j] equals pattern[next]
            next = next + 1
    return next equals the length of pattern
```

> [!worked] Three patterns in "abcab"
> **acb:** a at 0, c at 2, b at 4: all found, so yes. **bca:** b at 1, c at 2, a at 3: found, yes. **cc:** c at 2, and there is no other c after it, so after one letter the text ends and the answer is no. **aab:** a at 0, then the next a at 3, then b at 4: yes, taken from three different places.

The walk never goes back, and that is correct because **the first match is the best match**. Suppose some way of finding the pattern uses, for one of its letters, a position that is later than the first one available. Move that letter to the first available position. The letters before it are not affected, and the letters after it are still after it, since the new position is earlier than the old one. So if there is any way to find the pattern, the way that takes each letter at its first chance is also one. This is the idea of an **exchange argument**: change an arbitrary solution a little, to look like the greedy one, without spoiling it.

The cost is one step for each letter of the text, O(n), where checking against the full list of 2ⁿ subsequences would be absurd. A check against that list on small cases is still the best test of the walk. In the lecture, all 15,841 pairs of a text of up to 8 letters and a pattern of up to 4, over the two letters a and b, were compared and there was no difference.

**When there are many patterns for one text.** Prepare the text once: for each position i and each letter c, `next[i][c]` is the first position at or after i where c occurs, or none. Then a pattern is found by hopping: start after the position of the last match, look up the next letter in the table, and stop at none. For the text abcab the table, for the positions 0 to 5, is:

| From position | a | b | c |
|---|---|---|---|
| 0 | 0 | 1 | 2 |
| 1 | 3 | 1 | 2 |
| 2 | 3 | 4 | 2 |
| 3 | 3 | 4 | none |
| 4 | none | 4 | none |
| 5 | none | none | none |

The pattern acb: a from position 0 gives 0, c from 1 gives 2, b from 3 gives 4: found at 0, 2, 4. The pattern cc: c from 0 gives 2, c from 3 gives none: not found. Each pattern costs its own length, however long the text is. For a long text a table with one row for every position is large, and the usual alternative is a sorted list of positions for each letter with a binary search for the first position after the one you are at.

> [!mistakes]
> - Searching for a later match "to be safe". The first match is always as good as any, and the extra search costs time.
> - Moving the pointer when the letters differ. Only a match moves the pointer; the walk along the text always moves.
> - Forgetting the empty pattern, which is a subsequence of every string, the empty one included.

## Counting how many times a pattern occurs

The pattern can be hidden in more than one way: how many ways are there? A way is a choice of positions p₀ < p₁ < … with `text[p₀]` the first letter of the pattern, `text[p₁]` the second, and so on.

Start with two letters. In **AGXGA**, count the pairs of an A and a later G. Walk along the text keeping the number of A's so far, and at each G add that number to the answer. The first G has one A before it: 1. The second G has the same: 1 more. Total 2. This is the trick of carrying a count forward, from the lecture on prefix sums.

For a pattern of m letters, keep **m + 1 counts**. `ways[j]` is the number of ways to find the first j letters of the pattern in the text read so far, and `ways[0]` is 1 for ever (the empty pattern is found in one way, by taking nothing). When a letter of the text equals `pattern[j − 1]`, every way to find the first j − 1 letters can be completed by this letter, so `ways[j]` goes up by `ways[j − 1]`.

```pseudo
function count_pattern(pattern, text)
    m = the length of pattern
    ways = a list of m + 1 zeros, with ways[0] = 1
    for each letter ch of text
        for j from m down to 1                  // the long end first
            if pattern[j minus 1] equals ch then
                ways[j] = ways[j] + ways[j minus 1]
    return ways[m]
```

```mermaid
flowchart LR
  W0["ways 0|always 1"]:::grey -->|"a letter A"| W1["ways 1|A's so far"]:::blue
  W1 -->|"a letter G"| W2["ways 2|AG pairs so far"]:::orange
  W2 -->|"a letter E"| W3["ways 3|AGE triples so far"]:::green
```
Figure: Each count is fed by the one before it, when the letter of the text is the pattern's next letter. The answer is the last count.

> [!worked] "aba" in "ababab"
> The counts `ways[0..3]` after each letter, starting from 1, 0, 0, 0. After **a**: 1, 1, 0, 0. After **b**: 1, 1, 1, 0 (the b finds "ab" once). After **a**: 1, 2, 1, 1 (a second "a", and the third letter finds "aba" once). After **b**: 1, 2, 3, 1. After **a**: 1, 3, 3, 4. After **b**: 1, 3, 6, 4. The answer is the last number of the last row: **4**. They are the four triples (a, b, a) at the positions 0 1 2, 0 1 4, 0 3 4 and 2 3 4.

**Why the long end first.** The letter of the text may be equal to more than one letter of the pattern, and one letter of the text must be used for one letter of the pattern. If the loop went up from 1, an update of `ways[j]` would use a `ways[j − 1]` that this very letter had already raised.

> [!worked] The upward loop, caught
> The pattern is "aa" and the text is "a". There is one letter, so there is no way to find two a's: the answer is 0. Going **up**, the single a first raises `ways[1]` from 0 to 1, and then `ways[2]` takes that new 1: the answer 1, which is wrong. Going **down**, `ways[2]` takes the old `ways[1]`, which is 0, and then `ways[1]` rises: the answer 0, which is right. In the same way, for the pattern "aa" and the text "aaa", the correct answer is 3 (the pairs of positions), and the upward loop gives 6.

A closed form is possible for a repeated text. If AGE is written k times, a way is a block for the A, a block for the G that is the same or later, and a block for the E that is the same or later (inside one block, the three letters are already in the order A, G, E). So the answer is the number of ways to choose 3 blocks out of k with repeats allowed, **C(k + 2, 3)**. For k = 10,000 that is 10,002 × 10,001 × 10,000 / 6 = 166,716,670,000, the number the pass finds.

The cost is O(n · m) for a text of n letters and a pattern of m, and O(m) space. The counts grow fast, so a problem asks for them modulo a big prime, and the addition takes the remainder each time.

> [!mistakes]
> - Updating `ways` from the short end: one letter is used twice, and the answer is too big.
> - Counting from `ways[0] = 0`. The empty pattern is found in one way, and every other count builds on that.
> - Forgetting that equal letters are different positions: "aa" in "aaa" is 3, not 1.

## Counting the different subsequences

How many **different** subsequences does a string have? Listing them and taking out the repeats is 2ⁿ work. There is a way to count them with one number kept for each letter.

Let N be the number of different subsequences, the empty one included, of the part of the string read so far. When a new letter c arrives, the different subsequences of the new, longer string are

- all the old ones (without c at the end), and
- all the old ones with c added at the end,

except that **some of the second kind are already in the first**. Which ones? A string `t` + c is already among the old ones exactly when it was made the last time c was read. That happened at some earlier position p, and then `t` was a subsequence of what was read before p. So the strings that are made a second time are as many as the number of different subsequences just before that last c was read. Call that number `before[c]`:

> new N = N + (N − before[c]) = **2N − before[c]**, and then `before[c]` becomes the old N.

For a letter that has not appeared before, there is nothing made twice, `before[c]` is 0, and N just doubles.

```pseudo
function count_different(text)
    total = 1                                  // the empty subsequence
    before = an empty map from a letter to a count
    for each letter c of text
        old = total
        total = 2 times total minus before[c]  // before[c] is 0 for a new letter
        before[c] = old
    return total
```

> [!worked] "aba", every string listed
> Start: none (N = 1). The letter **a** is new: N = 2, the strings are none and a. The letter **b** is new: N = 4: none, a, b, ab. The letter **a** again: `before[a]` is 1, the count before the first a. The four old strings with an a added are a, aa, ba, aba, and `a` is already there (it was made by the first a). So only 3 are new, and N = 2 × 4 − 1 = **7**. The seven are none, a, b, ab, aa, ba and aba.

> [!worked] "abab", whose answer is 12
> The counts are 1, 2 (a), 4 (b), then 2 × 4 − 1 = 7 (the second a), then 2 × 7 − 2 = **12** (the second b, whose `before` is 2, the count just before the first b). The twelve are none, a, b, aa, ab, ba, bb, aab, aba, abb, bab and abab.

| Text | The counts after each letter | Different, empty one included |
|---|---|---|
| aaaa | 1, 2, 3, 4, 5 | 5 |
| aabb | 1, 2, 3, 6, 9 | 9 |
| abab | 1, 2, 4, 7, 12 | 12 |
| abcabc | 1, 2, 4, 8, 15, 28, 52 | 52 |

For a string of n different letters N doubles every time and reaches 2ⁿ. For a string of one letter repeated n times it grows by one each time: the subsequences are the n + 1 lengths, 0 to n. Everything else is between. The method needs O(n) time and one number for each different letter. In a problem the counts are taken modulo a prime; subtracting then needs care in languages whose remainder can be negative: add the modulus before taking the remainder.

> [!mistakes]
> - Subtracting the **current** total instead of the count before the **last visit** of the letter.
> - Updating `before[c]` before computing the new total, which loses the old value.
> - Forgetting that the count includes the empty subsequence, and that a problem may want the non-empty ones: subtract 1.

## A target sum: take or leave, with cuts

Does some subsequence of a list of **positive** numbers add up to a target? Decide about the numbers one at a time, as in the recursion of the last lecture: take the number, then leave it, and carry the sum so far. Stop at the first call whose sum is the target.

Two cuts stop a branch that cannot succeed.

- **Cut when over.** If the sum so far is more than the target, no number taken afterwards can bring it back down, because they are all positive.
- **Cut when short.** If the sum so far plus **all** the numbers still to come is less than the target, no way of choosing among them can reach it. The sums of the tails are worked out once: `tail[i]` is the sum of the numbers from position i to the end.

```pseudo
function search(i, total)                       // numbers, target and tail are known
    calls = calls + 1
    if total equals target then return yes
    if i equals the number of numbers then return no
    if total is more than target then return no           // cut when over
    if total plus tail[i] is less than target then return no   // cut when short
    if search(i + 1, total plus numbers[i]) then return yes   // take it first
    return search(i + 1, total)                                // then leave it
```

> [!worked] The numbers 3, 34, 4, 12, 5, 2 and the target 9
> The tails are 60, 57, 23, 19, 7, 2, 0. The calls, in order, with the sum so far: (1) position 0, sum 0, go on. (2) take 3: sum 3, go on. (3) take 34: sum 37, over 9: **cut**. (4) leave 34: sum 3, go on. (5) take 4: sum 7, go on. (6) take 12: sum 19, over: **cut**. (7) leave 12: sum 7, go on. (8) take 5: sum 12, over: **cut**. (9) leave 5: sum 7, go on. (10) take 2: sum 9, the target: **found**. The numbers taken are 3, 4 and 2, and the search needed **10 calls**. With no cuts, the same search needs 48. The whole tree of 6 numbers has 2⁷ − 1 = 127.

```mermaid
flowchart TD
  R["start|sum 0"]:::blue --> T3["take 3|sum 3"]:::blue
  T3 --> T34["take 34|sum 37"]:::pink
  T3 --> L34["leave 34|sum 3"]:::blue
  L34 --> T4["take 4|sum 7"]:::blue
  T4 --> T12["take 12|sum 19"]:::pink
  T4 --> L12["leave 12|sum 7"]:::blue
  L12 --> T5["take 5|sum 12"]:::pink
  L12 --> L5["leave 5|sum 7"]:::blue
  L5 --> T2["take 2|sum 9"]:::green
```
Figure: The ten calls. Pink calls are cut because the sum is over the target, and the green call is the answer. Under a cut call nothing is tried, and the branches that are never made are the saving.

Each cut helps with a different kind of target. Two more lists show it.

> [!worked] Which cut does the work
> **4, 18, 6, 20, 8, 22 and the target 31.** All the numbers are even, so the odd target cannot be made, and the search must rule out every branch. No cut: all 127 calls. Cut when over: 93. Both cuts: 83. **7, 5, 11, 3, 9, 6 and the target 40.** The numbers add up to 41, one more than the target. No sum on the way ever exceeds 40, so cut-when-over saves nothing: 127. But leaving out any number at all drops the best possible sum under 40 (the smallest is 3, and 41 − 3 = 38), so cut-when-short ends every "leave" branch at once, with the tails 41, 34, 29, 18, 15, 6, 0: **13 calls**.

**The numbers must be positive.** Both cuts assume it. With the numbers 8 and −3 and the target 5, taking both gives 5, and a search with no cut finds it. With the first cut, the search takes 8, sees 8 is over 5 and cuts, answering no: it never sees the −3 that brings the sum back. The second cut is wrong in the same way: with negative numbers still to come, the sum of the tail is not the best that can be added.

The cuts are a saving and not a change of class. Finding a subset (or a subsequence) with a given sum is NP-complete, and brute force over all the subsets takes about 2ⁿ · n steps. For few numbers with big values, a search with cuts, or the **meet in the middle** (split the numbers into two halves of n / 2, list the sums of each half, and look for a pair that makes the target: about 2ⁿ/² work and more memory), is the way. For many numbers with small values there is a better idea in the next section.

> [!mistakes]
> - Using the cuts with negative numbers.
> - Cutting on "over" when the target is checked only at the end of the list: stop at the first call whose sum equals the target.
> - Forgetting the tails, and so missing the cut that saves the most when the target is near the total.

## The sums as the bits of a number

The search asks about one target. Often it is better to find **every sum that can be made** at once. Keep the set of sums as the bits of one big number: bit s is 1 when the sum s can be made. At the start only 0 can be made (the empty subsequence), so the number is 1.

When a new number x arrives, each old sum s has a partner s + x (take x), and the old sums remain (leave x). Moving every sum up by x is **shifting the number left by x**, and keeping the old ones as well is an **OR**:

```pseudo
function reachable_sums(numbers, limit)
    bits = 1                                         // only the sum 0
    for each x in numbers
        bits = bits or (bits shifted left by x)
        bits = bits and (the number with the bits 0 to limit set)   // drop big sums
    return bits                                      // bit s is 1 if s can be made
```

> [!worked] The numbers 2, 5 and 9
> Start: 1 (the sum 0). After the 2: 101 (the sums 0 and 2). After the 5: 10100101, the sums 0, 2, 5 and 7 (the old 0 and 2, and their partners 5 and 7). After the 9: 10100101010100101, the sums 0, 2, 5, 7, 9, 11, 14 and 16. Reading the 1s from the right, from place 0: places 0, 2, 5, 7, 9, 11, 14 and 16. So eight sums, one for each of the eight subsequences, because no two of them have the same sum.

Python's integers have no size limit, and neither does JavaScript's BigInt, so a number of a few thousand bits is a single value in both and the loop is as short as above. In other languages the same job is done with an array of 64-bit words, or a built-in bit set.

**Counting the ways.** To know **how many** subsequences make each sum, replace the bits by counts: `ways[s]` is the number of subsequences with the sum s. A new number x adds `ways[s − x]` to `ways[s]`, and the loop goes from the high sum down to x, so that one number is not used twice.

```pseudo
function ways_to_make(numbers, limit)
    ways = a list of limit + 1 zeros, with ways[0] = 1
    for each x in numbers
        for s from limit down to x
            ways[s] = ways[s] + ways[s minus x]
    return ways
```

> [!worked] The numbers 1 to 5, the sums 0 to 7
> The lists `ways[0..7]` after each number: start 1, 0, 0, 0, 0, 0, 0, 0. After 1: 1, 1, 0, 0, 0, 0, 0, 0. After 2: 1, 1, 1, 1, 0, 0, 0, 0. After 3: 1, 1, 1, 2, 1, 1, 1, 0. After 4: 1, 1, 1, 2, 2, 2, 2, 2. After 5: 1, 1, 1, 2, 2, 3, 3, 3. So the sum 7 can be made in **3** ways: 2 + 5, 3 + 4 and 1 + 2 + 4. The same trap as before: going upward with the single number 2 gives 1, 0, 1, 0, 1, 0, 1, 0, which says that 4 and 6 can be made from one 2.

What it costs. The bits do one shift and one OR of a number with about B bits for each of the n numbers, B being the biggest sum that matters, about n × B / 64 word operations on a machine with 64-bit words; the array does n × B steps. This is a **pseudo-polynomial** time: it grows with n and with the size of the sums, not with 2ⁿ. It is fast when the sums are small, and it is no help when the numbers have 12 digits, because B is then enormous. That is the dividing line between this section and the last.

> [!worked] When there is no search to do
> 100 numbers, every one a multiple of 6, with a total of 7,092. There are 2¹⁰⁰ choices, which no recursion can make. The bits answer at once: every multiple of 6 from 0 to 7,092 can be made, 1,183 sums, and 3,000 is one of them while 3,001, which is not a multiple of 6, is not.

> [!mistakes]
> - Looping upward in the counting version: a number is used more than once.
> - Choosing a limit that is too small, and so losing the sums above it. Take the limit as the target, or the total of the numbers.
> - Using the bits when the sums are huge, or the recursion when there are many numbers.

## Counting by pairing

Some questions about all the subsequences have an answer that needs no search and no table. **How many subsequences of a list have an even sum?** Counting by positions, with the empty one included.

If every number is even, every sum is even, and all 2ⁿ do. Otherwise some number is odd: take the **first** odd one, and **pair** each subsequence with the one that differs from it only by that number. Adding an odd number changes a sum's parity, so in every pair exactly one of the two sums is even. The 2ⁿ subsequences make 2ⁿ⁻¹ pairs, and there are **2ⁿ⁻¹ even sums**, and the same number of odd ones.

```pseudo
function count_even_sums(numbers)
    n = the number of numbers
    if some number is odd then return 2 to the power n minus 1
    return 2 to the power n
```

> [!worked] The numbers 1, 2, 4, with every subsequence listed
> The first odd number is the 1. The eight subsequences with their sums: none (0, even), 1 (1, odd), 2 (2, even), 1 and 2 (3, odd), 4 (4, even), 1 and 4 (5, odd), 2 and 4 (6, even), 1, 2 and 4 (7, odd). The pairs differ by the 1: none with 1, 2 with 1 and 2, 4 with 1 and 4, 2 and 4 with all three. Each pair has an even sum and an odd sum, so **4** are even and 4 are odd. For the numbers 3, 5, 7, 8 there are 16 subsequences and 8 even sums.

Counting by pairing needs only to know that **there is an odd number**. The problem that asks for the **non-empty** subsequences takes 1 off the even count (the empty one has sum 0, which is even), and leaves the odd count as it is: for 1, 2, 4 that is 3 even and 4 odd. For a long list the power 2ⁿ⁻¹ is taken modulo a prime, with a fast power or with n doublings.

> [!mistakes]
> - Counting the empty subsequence when the problem says non-empty. It is even, so it is in the even count.
> - Listing 2ⁿ sums to count them. The sizes of the lists do not matter, only whether an odd number exists.
> - Taking half of 2ⁿ when there is no odd number: all of them are even.

## One bit at a time

The OR of a group of numbers has a bit set when **at least one** number of the group has it. So the question "what is the sum of the ORs of all the groups?" splits into one question for each bit: **how many groups have at least one number with this bit?** That is easier turned round: the number of groups, minus the number of groups in which **no** number has the bit. Each bit that counts adds its place value, 2 to the power of the bit, for every group that has it.

**Subarrays.** A group of neighbours with no number having the bit lies inside a run of numbers that lack the bit. Walk along the numbers, and keep `run`, the number of consecutive numbers ending here that lack the bit (it goes back to 0 at a number that has it). That is also the number of subarrays that end at this position and lack the bit, so adding `run` at every position counts all the subarrays without the bit.

```pseudo
function sum_of_subarray_ors(numbers)
    total = n times (n plus 1) divided by 2           // the number of subarrays
    answer = 0
    for each bit from 0 to 29
        without = 0
        run = 0
        for each x in numbers
            if x has the bit then run = 0 otherwise run = run + 1
            without = without + run
        answer = answer + (total minus without) times 2 to the power bit
    return answer                                    // take the remainder where needed
```

**Subsequences.** Any choice of items is allowed, so the subsequences with no number having the bit are exactly the subsequences of the z numbers that lack it: 2ᶻ of them, the empty one included. The empty one is also among the 2ⁿ, so the difference 2ⁿ − 2ᶻ counts the non-empty subsequences that have the bit.

```pseudo
function sum_of_subsequence_ors(numbers)
    answer = 0
    for each bit from 0 to 29
        z = the number of x in numbers that lack the bit
        with_bit = 2 to the power n minus 2 to the power z
        answer = answer + with_bit times 2 to the power bit
    return answer
```

> [!worked] The numbers 1, 2, 3
> The binary forms are 01, 10, 11. **Subarrays** (6 of them): bit 0 is lacked only by [2], which is 1 subarray, so 5 subarrays have it; bit 1 is lacked only by [1], so 5 have it too. The sum is 5 × 1 + 5 × 2 = **15** (the ORs are 1, 3, 3, 2, 3, 3). **Subsequences:** bit 0 is lacked by one number (the 2), so z = 1 and 2³ − 2¹ = 6 subsequences have it; bit 1 is lacked by one number too, so 6. The sum is 6 × 1 + 6 × 2 = **18** (the seven non-empty ORs are 1, 2, 3, 3, 3, 3, 3).

> [!worked] The numbers 1, 1, 2
> Subarrays: the ORs are 1, 1, 2, 1, 3, 3 and add up to **11**. Subsequences: 1, 1, 2, 1, 3, 3, 3, which add up to **14**. A subsequence can join numbers that are far apart, such as the first 1 and the 2, which a subarray cannot do without the middle number.

The cost is 30 passes over the numbers, a few million steps for 100,000 numbers, where the number of subarrays is already five billion and the number of subsequences is 2ⁿ. The same recipe, one bit at a time, solves questions about AND and about XOR: a bit is a separate yes-or-no question, and the answers are added together at the end. For AND the question is how many groups have the bit in **every** number.

> [!mistakes]
> - Looking at whole numbers instead of bits. The groups' ORs are not easy to count, but each bit alone is a yes-or-no.
> - Counting subsequences by 2ᶻ without noticing that the empty one is included in both counts.
> - Starting a new `run` at every position and losing the runs: `run` grows by 1 while the bit is missing and goes to 0 only at a number that has it.

## Sharing out a total

The last idea is from the lecture on subsets: when a question asks for a **total over all the subsequences**, count how many times each number is used, and do not list. If the total is of the sums of the subsequences, every number is in 2ⁿ⁻¹ of the 2ⁿ, so the answer is the sum of the numbers times 2ⁿ⁻¹.

A harder total: **the sum, over all the non-empty subsequences, of (largest − smallest)**. Sort the numbers: b₀ ≤ b₁ ≤ … ≤ bₙ₋₁. The number at sorted position i is the largest of a subsequence when the subsequence takes it and only numbers before it in the sorted order, 2ⁱ choices, and it is the smallest when it takes numbers only after it, 2ⁿ⁻¹⁻ⁱ choices. (Equal numbers are ordered by position, which makes the counts exact and the answer the same.) So the number's share is its value times (2ⁱ − 2ⁿ⁻¹⁻ⁱ).

```pseudo
function sum_of_differences(numbers)
    b = numbers sorted from smallest to largest
    n = the length of b
    total = 0
    for i from 0 to n minus 1
        share = 2 to the power i minus 2 to the power (n minus 1 minus i)
        total = total + b[i] times share
    return total
```

> [!worked] The numbers 1, 2, 3 and the numbers 5, 1, 9, 2, 2, 7
> For 1, 2, 3 the shares are 1 × (2⁰ − 2²) = −3, 2 × (2¹ − 2¹) = 0 and 3 × (2² − 2⁰) = 9, which add up to **6**; listing the subsequences gives {1, 2} → 1, {1, 3} → 2, {2, 3} → 1, {1, 2, 3} → 2, and the single numbers 0: also 6. For 5, 1, 9, 2, 2, 7 the sorted list is 1, 2, 2, 5, 7, 9 and the weights 2ⁱ − 2⁵⁻ⁱ are −31, −14, −4, 4, 14, 31, so the total is −31 − 28 − 8 + 20 + 98 + 279 = **330**.

## Choosing

```mermaid
flowchart TD
  Q["A question about|subsequences"]:::blue --> T{"What is asked?"}
  T -->|"is it hidden in"| W["One walk,|first match each time"]:::green
  T -->|"how many times,|or how many different"| C["Carry counts: ways per prefix,|or 2N minus before"]:::orange
  T -->|"a sum or a count|over all of them"| P{"Do you need|the list?"}
  P -->|"no"| F["Per item or per bit:|pairs, shares, OR by bit"]:::green
  P -->|"a target sum"| S{"Few numbers|or small sums?"}
  S -->|"few numbers"| R["Take or leave,|with cuts"]:::orange
  S -->|"small sums"| B["Bits of one number,|or a ways array"]:::purple
```
Figure: First ask whether the list is needed at all. A walk, a count carried along, or a share for each item or bit usually replaces it.

| The question | The method | The cost |
|---|---|---|
| is a pattern hidden in a text | one walk, first match each time | O(n) |
| how many times does a pattern occur | `ways[j]` for each prefix, long end first | O(n · m) |
| how many different subsequences | 2N − before[c] | O(n) |
| a target sum, few numbers | take or leave with cuts, positive numbers | up to 2ⁿ, often much less |
| which sums can be made, small sums | the bits of a number | about n · B / 64 |
| how many subsequences make each sum | `ways[s]` from high to low | n · B |
| how many have an even sum | pairing | O(n) |
| the sum of ORs | one bit at a time | 30 · n |
| the sum of (largest − smallest) | sorted shares | O(n log n) |

## A recipe

1. **Name the thing counted.** By positions or different? Subarrays or subsequences? Empty one included or not?
2. **Ask whether the list is needed.** A yes-or-no, a count, a sum, a parity or an OR rarely needs it.
3. **Pick the tool by the data.** Positive numbers allow cuts. Small sums allow bits. Few numbers allow a search.
4. **Check against the slow version.** Write the version that lists everything for small inputs, and compare on every small input you can generate. The lecture did so for every method above.
5. **Mind the size of the answer.** Counts grow fast; take the remainder at each step when the problem says so.

> [!model] Crossing out letters on a printed word. Whatever letters you leave, they stay in their places, and you cannot rearrange them. Counting all the ways is easy (each letter stays or goes), and asking whether one particular word can be left is one walk along the printed word. Writing out all the leftovers is the part that grows without end.

> [!say] "A subsequence keeps the order and may skip. To check one I walk the text once and take each letter at its first match. To count occurrences I keep a count for each prefix of the pattern and update from the long end; to count the different ones I double the count and subtract the count before the letter's last visit. For a target sum I search with cuts if the numbers are positive and few, and I keep the reachable sums as bits if the sums are small. For sums, parities and ORs I count each item or each bit, and I never list."

## Key terms

- **Subsequence:** what is left after deleting none, some or all of the items, with the order of the rest unchanged.
- **Substring (subarray):** a subsequence whose items were neighbours.
- **By positions:** counting each choice of kept positions, so equal words count more than once.
- **Different (distinct):** counting each word once.
- **Pattern and text:** the shorter and the longer string, when asking whether one is hidden in the other.
- **First match:** the first position at which the next letter of the pattern turns up; taking it is never worse.
- **Exchange argument:** changing any solution a little, to look like the greedy one, without spoiling it.
- **Carry forward:** keeping a count while walking along the text, and using it at later positions.
- **Cut (pruning):** stopping a branch of a search because nothing below it can succeed.
- **Meet in the middle:** listing the sums of each half of the numbers and combining them, about 2ⁿ/² instead of 2ⁿ.
- **Reachable sums:** the sums that some subsequence can make, kept here as the 1 bits of a number.
- **Pseudo-polynomial:** a running time that grows with the size of the numbers, such as the biggest sum, and not with the number of their digits.
- **Pairing:** matching each subsequence with the one that differs in one chosen item, to show that exactly half have a property.

## Interview questions

### Is one string a subsequence of another? {basic}

Walk along the second string with a pointer into the first, and move the pointer on each time the letters are equal. The first match of each letter is always as good as any later one, so the walk never goes back: O(n) for a text of n letters. If one text will be asked about many patterns, prepare for each letter the sorted list of its positions and binary search for the first position after the one you are at.

### How many subsequences does a string of n letters have? {basic}

By positions, 2ⁿ, because each letter stays or goes, and the empty subsequence is one of them. If the question is about **different** strings, the answer is smaller when letters repeat ("aab" has 8 by positions and 6 different), and there is an O(n) way to count them. I would ask which one is meant, and whether the empty one counts.

### Count how many times one string occurs as a subsequence of another. {tricky}

Keep `ways[j]`, the number of ways to find the first j letters of the pattern in the text read so far, with `ways[0] = 1`. For each letter of the text, from the long end of the pattern to the short end, add `ways[j − 1]` to `ways[j]` when the letter equals `pattern[j − 1]`. The long end first is not a detail: from the short end one letter would be used twice for patterns with repeated letters. O(n · m) time and O(m) space, with the remainder taken at every addition when the answer is big.

### Count the different subsequences of a string. {tricky}

Keep the count N, starting at 1 for the empty one. For each letter set N to 2N minus the count that N had just before that letter was last read (0 if it is new), and remember N for the letter. The subtraction removes the strings that were made by the last visit of the same letter. O(n) with one number per letter of the alphabet. Do the subtraction before updating the remembered number.

### Is there a subsequence of these numbers with a given sum? {scenario}

Say what is large. With positive numbers and a small count, a take-or-leave search that cuts a branch when the sum is over the target, or when the sum plus everything still to come cannot reach it. With many numbers and small sums, dynamic programming over the reachable sums, which is one big integer used as a set of bits, shifted and OR-ed for each number, about n times B / 64 steps. With few numbers and huge sums, meet in the middle at about 2ⁿ/². In general the problem is NP-complete, so none of these is fast for every input.

### How many subsequences of an array have an even sum? {tricky}

If there is no odd number, all 2ⁿ. If there is one, pair each subsequence with the one that differs in that number: exactly one of each pair has an even sum, so 2ⁿ⁻¹. Subtract 1 when the empty subsequence must not be counted, since its sum, 0, is even.

### Find the sum of the ORs of all the subarrays. {scenario}

Do it one bit at a time. For each of the 30 bits, count the subarrays that have the bit in their OR: all n(n + 1) / 2, minus the subarrays made only of numbers without the bit, which are counted by keeping the length of the current run of numbers without it and adding that at every position. Each bit adds its place value times its count. O(30 n). For subsequences the same recipe gives 2ⁿ − 2ᶻ for each bit, z being the number of numbers that lack it.

### What is the sum, over all subsequences, of the largest minus the smallest? {scenario}

Sort. The number at sorted position i is the largest in 2ⁱ subsequences and the smallest in 2ⁿ⁻¹⁻ⁱ of them, so it adds its value times (2ⁱ − 2ⁿ⁻¹⁻ⁱ). Add the shares, taking the remainder when asked. O(n log n) for the sort, and no subsequence is ever listed.

> [!cheat]
> - n letters: 2ⁿ subsequences by positions (the empty one included), n(n + 1) / 2 substrings; different ones are fewer when letters repeat.
> - Hidden in a text: one walk, take each pattern letter at its first match, O(n); never go back.
> - Occurrences of a pattern: `ways[0] = 1`, and for each text letter, j from m down to 1, `ways[j] += ways[j − 1]` when `pattern[j − 1]` equals the letter. AGE written k times: C(k + 2, 3).
> - Different subsequences: new N = 2N − before[c]; before[c] = old N; start at 1 (the empty one). abcab: 1, 2, 4, 8, 15, 28.
> - Target sum, positive numbers: take or leave; cut when over; cut when sum plus tail is under the target; worst case still 2ⁿ; negative numbers break both cuts.
> - Reachable sums: bits = bits OR (bits shifted left by x), start at 1. Ways: `ways[s] += ways[s − x]`, s from high to low. Cost about n · B.
> - Even sums: 2ⁿ⁻¹ if any number is odd, else 2ⁿ (empty one included).
> - OR over groups: each bit alone; all groups minus the groups without the bit; subarrays by runs, subsequences by 2ⁿ − 2ᶻ.
> - Sum of (largest − smallest) over subsequences: sort; item i has the weight 2ⁱ − 2ⁿ⁻¹⁻ⁱ.

**Further reading:** Wikipedia, "Subsequence" and "Subset sum problem" · Python documentation, "Bitwise operations on integer types" · MDN, "BigInt"
