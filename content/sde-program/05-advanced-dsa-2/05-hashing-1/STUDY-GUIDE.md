# Hashing 1
*choosing the key: a table of counts to sort by an order, the key every anagram shares, and zero-sum runs from two kinds of item*

> [!oneline] A hashing problem is solved by its key: the value, a place in an order, the sorted letters or letter counts of a word, a running total. Counting every item once into a table makes the order of the input stop mattering, so a list can be sorted by another list's order in one pass over each; a key every anagram shares groups words in one look-up each; and writing 0 as -1 turns "as many 0s as 1s" into "adds up to 0", which two equal running totals find. A key built from several numbers needs a separator, or two different items can collide.

## Sort Array in given Order: a table of counts

The task: two lists, a with repeated numbers and b with different numbers. Return a with the numbers that are in b first, in the order of b (each as often as it appears in a), then the numbers that are not in b, smallest first.

The slow way picks the items of a out once for every number of b: up to 100,000 x 1,000 = 100,000,000 looks for 100,000 numbers and an order of 1,000 values.

```pseudo
function sort_in_order_slow(a, b)               // up to len(a) * len(b) looks
    left = copy of a
    result = empty list
    for each x in b
        move every item equal to x from left to result
    return result followed by sorted(left)
```

The key is the number itself: where a number goes depends only on which number it is. Count every number of a once. Walk b: if the number is in the table, write it as often as it was counted and delete it from the table. What is left in the table is exactly the numbers that are not in b: write them smallest first.

```pseudo
function sort_in_order(a, b)                    // len(a) + len(b) looks, plus a sort
    count = empty table
    for each x in a
        count[x] = count[x] + 1
    result = empty list
    for each x in b
        if x is in count
            write x count[x] times to result
            delete x from count
    for each x in the keys of count, smallest first
        write x count[x] times to result
    return result
```

The table can store a place instead: the first place of each number in b. Then one sort with the key (place, number) does it all, a number that is not in b having the place len(b). It is the table that stores a rank, used as a sort key. The version above sorts only the numbers that are not in b, so it is the one to choose when b is short and a is long.

> [!worked] a = [5, 3, 9, 3, 7, 5, 1, 9], b = [9, 3, 5]
> Counts: 5 x 2, 3 x 2, 9 x 2, 7 x 1, 1 x 1. Walk b: write 9, 9; write 3, 3; write 5, 5. The table has 7 and 1 left: write 1, 7. Result: 9 9 3 3 5 5 1 7, in 8 + 3 looks and a sort of two numbers.

> [!mistakes]
> - Writing a number of b once instead of as often as it was counted.
> - Forgetting to delete: the numbers of b are written again with the rest.
> - Sorting the rest by the order it was first seen instead of by value.

## Group Anagrams: a key every anagram shares

The task: group the words so that anagrams (the same letters rearranged) are together; a repeated word is kept as often as it appears.

The slow way keeps a list of groups and compares each word with the first word of every group by sorting the letters: up to (words x groups) comparisons; 2,000 words with 126 groups took 103,776.

```pseudo
function group_slow(words)                      // up to words * groups comparisons
    groups = empty list of lists
    for each w in words
        find a group whose first word has the same sorted letters as w
        if found: add w to it, else: start a new group with w
    return groups
```

Two words are anagrams exactly when their sorted letters are the same, so the sorted letters are the key of a table from key to list of words: one look-up per word.

```pseudo
function group_sorted(words)                    // one look-up per word
    groups = empty table
    for each w in words
        key = the letters of w, sorted and joined
        add w to the list groups[key]
    return the lists of groups
```

A word can also be described by how many of each letter it has: 26 numbers, found in one pass over the letters, joined into one string. The numbers must be joined with a separator: without one, 1 then 11 and 11 then 1 are the same characters, and two different words get one key. The count key of a word of 1,000 letters is 54 characters with commas; the sorted letters are a key of 1,000.

```pseudo
function count_key(w)                           // len(w) + 26 steps
    counts = 26 zeros
    for each letter ch of w
        counts[ch - 'a'] = counts[ch - 'a'] + 1
    return the counts joined with ","
```

> [!worked] ["eat", "tea", "tan", "ate", "nat", "bat"]
> Keys: aet, aet, ant, aet, ant, abt. Groups: [eat, tea, ate], [tan, nat], [bat]. The slow way needs 7 comparisons; the table needs 6 look-ups.

> [!mistakes]
> - A key made of numbers joined with nothing: different words collide.
> - Using a list as a key in a language where it cannot be hashed: use a tuple or a string.
> - Forgetting the empty word: it is a word like any other and has its own group.

## Longest run with equal 0s and 1s

The task: a list of 0s and 1s; return the length of the longest run of neighbours with as many 0s as 1s, or 0.

The slow way extends a run from every start, keeping two counts: n(n+1)/2 looks, 2,001,000 for 2,000 bits.

```pseudo
function longest_equal_slow(bits)               // n * (n + 1) / 2 looks
    best = 0
    for start = 0 to n - 1
        zeros = 0
        ones = 0
        for end = start to n - 1
            count bits[end] in zeros or ones
            if zeros = ones: best = max(best, end - start + 1)
    return best
```

Write every 0 as -1 and every 1 as +1: a run has as many of each exactly when its items add up to 0. That is a zero-sum run: two equal running totals as far apart as possible. Keep a table from each total to the first place it was seen, and start it with the total 0 at place -1, so that a run from the first item is found. Do not overwrite a place: the earlier the place, the longer the run.

```pseudo
function longest_equal(bits)                    // n look-ups
    first = table with first[0] = -1
    total = 0
    best = 0
    for i = 0 to n - 1
        if bits[i] = 1: total = total + 1 else: total = total - 1
        if total is in first
            best = max(best, i - first[total])
        else
            first[total] = i
    return best
```

> [!worked] [0, 0, 1, 0, 1, 1, 1]
> Totals: -1, -2, -1, -2, -1, 0, 1. The total 0 was there at place -1 and comes again at place 5: the run is the first 6 items. 100,000 bits need one pass.

> [!mistakes]
> - An empty table at the start: a run from the first item is lost.
> - Storing the last place of a total: the runs get shorter.
> - Counting a 0 as 0 and not as -1.

## The seven earlier problems

- Longest Consecutive Sequence: the key is the number; start counting only from a number whose predecessor is not in the set.
- Shortest gap between equal numbers: the key is the value, the stored item its last place.
- Sub-array with 0 sum: the key is the running total; seen twice means a zero-sum run.
- Longest zero-sum run: the same key with the first place stored.
- Distinct numbers in a window: the key is the number, the stored item its count in the window.
- Colorful number: the key is the product of a group of digits; a repeat means not colorful.
- Palindrome by rearranging: the key is the letter; at most one letter has an odd count.

## Which tool?

| The problem says | The key | The table stores |
|---|---|---|
| in the order of another list | the number | its count or its place |
| group the items that are alike | what alike items share | the list of items |
| have I seen this | the item | nothing (a set) |
| the nearest equal item | the item | its last place |
| a run that adds up to k | the running total | its first place, or its count |
| as many of one kind as of another | the running total, one kind +1, the other -1 | its first place |
| a window with some count | the item | its count in the window |

## A recipe

1. **Write the slow way and count its looks.**
2. **Say what a look-up should answer:** how many, where, which group, was it seen.
3. **Choose the key** so that the answer is one look-up away.
4. **Choose what the table stores:** a count, a first place, a last place, a list, or nothing.
5. **Check that two different items cannot get one key:** a separator, a tuple.
6. **Check the fast version against the slow one** on many small random inputs.

```mermaid
flowchart TD
  Q["A search over pairs,<br>or a comparison with everything"] --> K{"What should one<br>look-up answer?"}
  K -->|"how many"| C["Key: the item<br>Stores: a count"]
  K -->|"which group"| G["Key: what alike items share<br>Stores: a list"]
  K -->|"where was it"| P["Key: the item or a running total<br>Stores: a place"]
  K -->|"was it seen"| S["A set"]
  C --> D["Check: can two different items<br>get one key?"]
  G --> D
  P --> D
  S --> D
```
Figure: Choosing the key of a hash table.

> [!model] A teacher wants twenty children lined up in the order of the colours on a card: red, blue, green. Looking at every child once for each colour is three passes. Writing down how many wear each colour is one pass, and then calling out red, red, red, blue, blue, green, and so on as often as each colour was counted lines the children up without looking at them again: a colour that nobody wears is called zero times.

> [!say] "I start with the key. I write the slow way, say what the inner loop is looking for, and make that the key: the item for a count, what alike items share for a group, a running total for a run. I decide what the table stores, a count or a first or last place, and I check that two different items cannot get one key, for example by joining counts with a separator. For two kinds of item I write one as +1 and the other as -1, which turns equal numbers into a zero-sum run. I check against the slow version on small random inputs."

## Key terms

- **Key:** the part of an item that decides which entry of the table it uses.
- **Counting sort:** a sort that counts how many items have each key instead of comparing items.
- **Canonical form:** one standard way of writing things that are alike, used as a key.
- **Anagram:** a word made by rearranging all the letters of another word.
- **Collision (of keys):** two different items that get the same key.
- **Running total:** the sum of the items from the start up to a place.
- **Separator:** a character between the parts of a key that makes it readable in one way only.
- **Rank:** the place of a value in an order, stored in a table.

## Interview questions

### Sort an array according to the order of another array. {basic}

Count each number of the first array in a hash table. Walk the second array and write each number as often as it was counted, deleting it from the table. Write what is left smallest first. O(n + m + r log r) for r different numbers left; the alternative is one sort with the key (place in the second array, value), O(n log n).

### Group anagrams. {basic}

Give each word a key that every anagram shares and put the words in a map from the key to a list. The key can be the sorted letters (O(L log L) per word) or the counts of the 26 letters (O(L) per word) joined with a separator. O(total letters) with the count key.

### Find the longest subarray with equal numbers of 0s and 1s. {tricky}

Replace 0 by -1: it is now the longest subarray with sum 0. Keep the running total and a map from each total to its first place, starting with the total 0 at place -1. When a total repeats, the run between the two places has sum 0. O(n) time and memory.

### Why store the first place of a running total and not the last? {tricky}

The longest run is the one with the earliest start for a given end. A later place for the same total gives a shorter run, so the table must keep the first place and not overwrite it.

### How would you choose the key of a hash map problem? {scenario}

Write the slow way and ask what the inner loop is looking for. An item that completes a pair: the key is that partner. A group of alike items: the key is what they share. A run: the key is a running total. Then check that two different items cannot get the same key.

> [!cheat]
> - Sort by another list's order: count, walk the order, delete, then the rest sorted.
> - Group, anagrams: sorted letters (short words) or letter counts (long words) as the key; join counts with a separator.
> - Equal numbers of two kinds: one kind +1, the other -1, then a zero-sum run.
> - Longest zero-sum run: running total, first place, start with total 0 at place -1.
> - Nearest equal items: the item, its last place.
> - Consecutive numbers: a set; start at a number whose predecessor is missing.

**Further reading:** Wikipedia, "Counting sort" · Wikipedia, "Anagram"
