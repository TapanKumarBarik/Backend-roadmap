# Problems on Strings with Hash Maps
*a window over a string kept with a table of counts, and a question about rearranging that depends only on which letters there are*

> [!oneline] A window over a string is kept with a table of counts, and the question about the window is kept as a number that changes by one when a letter comes in or goes out: a repeat, the letters still missing, or the number of different letters. The right end takes a letter in, the left end lets letters go, and both only move forward, so the pass is O(n). A question about rearranging letters often depends only on which letters there are, not on how many, and then a set of at most 26 letters is enough.

## Longest Substring Without Repeat: a table of counts for the window

The task: the length of the longest substring (neighbouring letters) of a string in which every letter is different.

The slow way builds every run and tests it: 120 letters read for abcabcbb, 1,353,400 for a text of 200, and about 166,671,666,700,000 for 100,000 letters.

Keep a window [left, right] and a table of how many of each letter it holds. Take in the letter at right; while its count is 2, let letters go on the left. The window is then the longest that ends at right. Every letter comes in once and goes out at most once: at most 2n moves.

```pseudo
function longest_no_repeat(s)                   // at most 2 * n moves
    count = empty table
    left = 0
    best = 0
    for right = 0 to n - 1
        count[s[right]] = count[s[right]] + 1
        while count[s[right]] > 1
            count[s[left]] = count[s[left]] - 1
            left = left + 1
        best = max(best, right - left + 1)
    return best
```

The window does not have to shrink one letter at a time. Remember where each letter was last seen: if the new letter was last seen inside the window, the window starts right after that place. The test last >= left is the point: a letter seen before the window began must not move left back.

```pseudo
function longest_no_repeat_jump(s)              // one pass, no inner loop
    last = empty table
    left = 0
    best = 0
    for right = 0 to n - 1
        c = s[right]
        if c is in last and last[c] >= left
            left = last[c] + 1
        last[c] = right
        best = max(best, right - left + 1)
    return best
```

> [!worked] pwwkew, and abba
> pwwkew: the longest run is wke, 3. abba: at the last a the table says place 0, which is before the window (left is 2), so left stays 2 and the window is ba, 2. Without the test the window would start at 1 and the answer would be 3, which is wrong.

> [!mistakes]
> - Moving left back to last + 1 without testing last >= left.
> - Counting a window that still has a letter twice.
> - Resetting the whole table when a repeat is found.

## Window String: the shortest window with every needed letter

The task: the shortest substring of a text that holds every letter of a string needed, repeats included (two a in needed mean two a in the window); the leftmost if several are as short.

The slow way builds every run and counts each needed letter in it: 5,000,050,000 runs for a text of 100,000 letters.

Make a table of what is still needed (the count of each needed letter) and a number missing: how many needed letters, repeats counted, the window has not got. Take in the letter at right: if it is still needed (its count is above 0) missing goes down by one, and its count goes down either way, so it can go below 0, which means the window has extra of that letter. While missing is 0 the window holds everything: note it if it is strictly shorter than the best so far, then let the letter at left go: its count goes up, and if it is above 0 again, missing goes up.

```pseudo
function min_window(text, needed)               // at most 2 * n moves
    if needed is empty return ""
    need = count of each letter of needed
    missing = length of needed
    left = 0
    start = 0; size = n + 1
    for right = 0 to n - 1
        c = text[right]
        if need[c] > 0: missing = missing - 1
        need[c] = need[c] - 1
        while missing = 0
            if right - left + 1 < size
                start = left; size = right - left + 1
            d = text[left]
            need[d] = need[d] + 1
            if need[d] > 0: missing = missing + 1
            left = left + 1
    if size > n return ""
    return text[start .. start + size]
```

> [!worked] aabdec with abc, and xabyba with ab
> aabdec: the window abdec (places 1 to 5) is the shortest that has a, b and c. xabyba: ab and ba are both 2 long, and ab is kept because it is found first and a window replaces the best only when it is strictly shorter. ab with aa gives nothing: the text has one a.

> [!mistakes]
> - Using a set of the needed letters, so that two a count as one.
> - Adding 1 to missing for every letter let go, and not only when its count goes above 0.
> - Replacing the best window with an equally short one: the rightmost of the ties.
> - Returning the whole text when there is no window.

## Longest Substring With At Most K Different Letters: a counter of kinds

The task: the length of the longest substring that has at most k different letters.

The slow way builds every run and counts its different letters; the cost does not depend on k.

Keep the table of counts of the window and the number different of letters whose count is above 0. It goes up when a count becomes 1 and down when a count becomes 0. While different > k, let letters go on the left.

```pseudo
function longest_k_different(s, k)              // at most 2 * n moves
    count = empty table
    different = 0
    left = 0
    best = 0
    for right = 0 to n - 1
        c = s[right]
        count[c] = count[c] + 1
        if count[c] = 1: different = different + 1
        while different > k
            d = s[left]
            count[d] = count[d] - 1
            if count[d] = 0: different = different - 1
            left = left + 1
        best = max(best, right - left + 1)
    return best
```

> [!worked] eceba with k = 2
> The window ece has two different letters. At b the window eceb has three, so letters go on the left until c has gone: the window is eb. The longest window seen is ece, 3.

> [!mistakes]
> - Counting the different letters again at every step.
> - Leaving the window as it is when different goes above k.
> - Forgetting that k = 0 gives an empty window and the answer 0.

## Boring substring: when only the kinds of letters matter

The task: can the letters of a string be rearranged so that no two neighbouring letters are next to each other in the alphabet (a and b, b and c, ...)? The same letter twice is not a clash.

The slow way writes every different arrangement and tests each: 40,320 for 8 different letters, 3,628,800 for 10.

Number the letters a = 0, b = 1, ... Two letters whose numbers are both even, or both odd, differ by an even number, so they are the same letter or at least two apart. Write the even letters as one block and the odd letters as another, each in any order: only the join can clash. The even block can end with any of its letters x and the odd block begin with any of its letters y, so the join can be made safe exactly when some even letter and some odd letter are not next to each other in the alphabet. If one block is empty there is no join. If every even letter is next to every odd letter, nothing works: in any arrangement with both kinds, somewhere an even letter is next to an odd one, and that pair clashes.

```pseudo
function can_rearrange(s)                       // O(n), then at most 13 * 13 pairs
    even = set of letters of s with an even place
    odd = set of letters of s with an odd place
    if even is empty or odd is empty return true
    for each x in even, each y in odd
        if |place(x) - place(y)| != 1 return true
    return false
```

> [!worked] abd, abc
> abd: a is even, b and d are odd, and a and d are three apart, so yes (adb). abc: a and c are even and b is odd, and b is next to both, so no.

> [!mistakes]
> - Counting aa as a clash.
> - Forgetting that one block can be empty.
> - Using two different rules to split the letters, so that one lands in both blocks or in none.

## Which tool?

| The problem says | The window and the table | The number kept |
|---|---|---|
| the longest run with no repeat | counts of the letters in the window | the new letter's count is 2 |
| the longest run with no repeat, one pass | the last place of each letter | left jumps to last + 1 |
| the shortest run that holds all of these | what is still needed per letter | missing |
| the longest run with at most k kinds | counts of the letters in the window | different |
| a run of a fixed length, the same letters as a string | counts of the window and of the string | the two tables equal |
| rearrange so that neighbours differ in some way | which letters there are, split by a property | whether a join can be made safe |

## A recipe

1. **Say what the window must satisfy,** and whether you want the longest or the shortest.
2. **Write the slow way** and count what it reads.
3. **Keep a table of counts** updated when a letter comes in and goes out.
4. **Keep the question as a number** that changes by one with those updates.
5. **Move left only forward,** and say why the pass is O(n).
6. **Check against the slow way** on many small random strings.

```mermaid
flowchart TD
  Q["A string and a rule<br>for a run of it"] --> W{"Longest, shortest<br>or a fixed size?"}
  W -->|"longest, a rule"| L["Table of counts<br>shrink while it is broken"]
  W -->|"shortest, holds all"| S["Table of what is needed<br>missing: grow, then shrink"]
  W -->|"fixed size"| F["Two tables, one<br>in and one out"]
  L --> N["The question is a number<br>updated by one"]
  S --> N
  F --> N
  N --> O["Both ends only move forward:<br>about 2n moves"]
```
Figure: Choosing the window for a string problem.

> [!model] You stand in front of a shelf of 40 books and want the shortest stretch that has one novel, one atlas and one dictionary. Put your left hand at the first book and slide your right hand along until the three kinds are between your hands. Note the width, then move the left hand one book to the right: if the stretch still has all three kinds it is a shorter answer; if not, move the right hand again. You never move a hand back and never look at a stretch again, so you pass along the shelf once.

> [!say] "I say what the window must satisfy and whether I want the longest or the shortest, then I write the slow version and count what it reads. The fast version keeps the window and a table of counts, and keeps the question as a number that changes by one when a letter comes in or goes out: a repeat, how many needed letters are missing, or how many different letters there are. The left end only moves forward, so over the whole pass both ends move at most n places and it is O(n). For a rearranging question I ask whether only the kinds of letters matter: here the parity of the place in the alphabet splits the letters into two blocks, and only the join can clash. I check against the slow version on small random strings."

## Key terms

- **Window:** a run of neighbouring letters [left, right] of a string, kept while its ends move.
- **Table of counts:** a map from a letter to how many times it is in the window.
- **Missing:** how many needed letters, repeats counted, the window has not got yet.
- **Different:** the number of letters whose count in the window is above 0.
- **Multiset:** a set in which an item can occur more than once; a string's letters with their counts are one.
- **Parity:** whether a whole number is even or odd; here, the number of a letter in the alphabet.
- **Block:** the letters of one parity written together; inside a block no two neighbours clash.
- **Join:** the place where one block ends and the next begins; the only place a clash can be.

## Interview questions

### Find the length of the longest substring without repeating characters. {basic}

Keep a window and a table of counts (or the last place of each letter). Take the next letter in on the right; while it is there twice, let letters go on the left. With last places: if the letter was last seen at or after left, set left to that place plus one. Each letter comes in once and goes out at most once, so O(n) time, and O(min(n, alphabet)) memory.

### Find the minimum window in S that contains all the characters of T, repeats included. {tricky}

Make a table of the counts needed from T and missing = the length of T. Take letters of S in on the right, lowering missing when a needed letter comes in. While missing is 0, note the window if it is shorter, and let the left letter go, raising missing when its count goes above 0. O(n + m) time, O(alphabet) memory.

### Why is a sliding window O(n) when it has a loop inside a loop? {tricky}

Because the left end only moves forward. Over the whole pass the right end moves n places and the left end at most n, so the inner loop does at most n steps in all (amortized), not n per right end.

### Longest substring with at most k distinct characters. {scenario}

The same window with a table of counts and a counter of different letters, raised when a count goes from 0 to 1 and lowered when it goes from 1 to 0. While the counter is above k, let letters go on the left. O(n).

### Can a string be rearranged so that no two adjacent characters are consecutive letters of the alphabet? {scenario}

Letters whose positions in the alphabet have the same parity are never consecutive. Put each parity in one block; only the join can clash, and it can be made safe exactly when some letter of one parity and some letter of the other are not consecutive (or one parity is missing). O(n) to find the different letters, then at most 13 x 13 pairs.

> [!cheat]
> - A window needs a table of counts and one number that changes by one: a repeat, missing or different.
> - Both ends only move forward: about 2n moves, O(n).
> - Last seen: left = last[c] + 1 only if last[c] >= left. abba gives 2.
> - Window String: missing = length of needed; need[c] > 0 on the way in lowers it; need[d] > 0 after the way out raises it. A strictly shorter window replaces the best.
> - At most k kinds: different goes up at 0 to 1 and down at 1 to 0.
> - Boring substring: split by the parity of the place; only the join can clash; some even and some odd letter not neighbours, or one block empty.

**Further reading:** Wikipedia, "Substring" · Wikipedia, "Multiset" · Wikipedia, "Parity (mathematics)"
