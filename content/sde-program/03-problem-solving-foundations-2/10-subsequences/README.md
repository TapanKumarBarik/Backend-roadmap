# Subsequences

<!-- hero: subsequence -->
**Track 03: Problem Solving Foundations 2 · Lecture 26 of 182 · Day 27** · Prerequisites: [Subsets](../09-subsets/README.md) (lecture 25): the take-or-leave recursion, masks, and counting each item's share; [Strings](../05-strings/README.md) (lecture 21): letters, substrings and counting with a map; [Prefix Sums and Carry Forward 1](../../02-problem-solving-foundations-1/08-prefix-sums-and-carry-forward-1/README.md) (lecture 11): carrying a count forward to count pairs

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/03-problem-solving-foundations-2/10-subsequences.pdf) (16 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **A subsequence keeps the order and may skip letters; a substring may not.** "abc" has 6 substrings but 8 subsequences, `ac` among them. For n letters it is n(n + 1) / 2 against 2ⁿ: 55 against 1,024 at n = 10.
> 2. **To test one, walk the text once.** Take each letter of the pattern at its first match and never go back: one pass over the text, where the list of subsequences has 2ⁿ entries.
> 3. **Count a pattern by carrying counts forward.** Keep one count for each prefix of the pattern: AGE occurs 166,716,670,000 times as a subsequence of AGE written 10,000 times, found in one pass.
> 4. **For a target sum, take or leave, and cut.** 16 positive numbers make a tree of 131,071 calls; cutting a branch that is over the target, or that cannot reach it, leaves 1,257 calls for the target 31 and 1 for 301. The first cut is wrong when a number can be negative.
> 5. **Do not list: count.** "abcab" has 28 different subsequences (each letter doubles the count, minus the repeats), half of all subsequences have an even sum, an OR is found one bit at a time, and the sums a list can make are the 1 bits of one number.

## Roadmap

The last lecture listed the subsets of a list in any order. A **subsequence** is a subset that keeps the order of the list, which makes it the natural idea for strings, and the questions change with it: is one word hidden in another, how many times does a pattern hide in a text, how many different words can you make by crossing out letters? This lecture answers those, and then returns to numbers with the question that Subsets left open: is there a subsequence that adds up to a target? Three answers follow: a take-or-leave search that cuts branches, a number whose bits are the sums that can be made, and, for some questions, no search at all, because counting is enough.

Seven problems are set for this day. Two are on the site from earlier lectures and come back here: counting the pairs "AG", and the sum of the differences between the largest and smallest of every subsequence. This lecture adds four: a target sum, the longest subsequence that alternates between odd and even, the OR of every subarray, and the smallest subsequence of two letters. The seventh, Find subsequence, is an objective question and not a coding problem, and the lecture's quiz set takes its place. Two more problems are our own additions: counting even sums, and counting different subsequences. The problem map gives a one-line description of each problem and not its statement, so the statements on the site are our own.

After this lecture you will be able to:

- tell a subsequence from a substring and from a subset, and count each
- test whether a pattern is a subsequence of a text in one pass, and say why the first match is always the right one
- count how many times a pattern occurs as a subsequence, with one count for each prefix of the pattern
- count the different subsequences of a string without listing them
- search for a subsequence with a given sum by take-or-leave with cuts, and say when each cut is wrong
- find which sums a list can make with the bits of one number, and count even sums and ORs without a search

> [!key] A subsequence keeps the order of the items but may skip any of them: a string of n letters has n(n + 1) / 2 substrings but 2ⁿ subsequences. A pattern is found with one walk along the text, its occurrences are counted with a count for each prefix, a target sum is searched by take-or-leave with cuts or read from the bits of a reachable-sums number, and sums, parities and ORs over all subsequences are counted instead of listed.

## A story: crossing out letters

Take the word PLANET and cross out any letters you like, keeping the rest in order. Crossing out P, L, A and N leaves ET. Crossing out L, A and N leaves PET. Some of the leftovers are words: PLAN, PLANE, PLANT, LANE, LET, NET, ANT, PET. Some words are impossible: PEN is not there, because after the E only the T is left, so there is no N to follow it, and TEN is not there either. The rule is the whole idea of this lecture: **you may delete letters, but you may not move the ones that remain.**

Every way of crossing out is a choice, for each of the 6 letters, of whether it stays: 2⁶ = 64 ways, and because the letters of PLANET are all different, 64 different leftovers, the empty one among them. That count is the same as in the last lecture, and the first example below shows why. What is new is that the letters are in an order, and that strings repeat letters.

## What a subsequence is

A **subsequence** of a string (or a list) is what is left after deleting none, some or all of its items, without changing the order of the rest. That is the definition in Wikipedia's article on subsequences, which also says what separates it from a substring: substrings are consecutive parts of a string, subsequences need not be, so every substring is a subsequence but not the other way round. The empty sequence counts as a subsequence.

| For "abc" | How many | They are |
|---|---|---|
| substrings (a run of neighbours) | 6, which is n(n + 1) / 2 | a, ab, abc, b, bc, c |
| subsequences (order kept, gaps allowed) | 8, which is 2ⁿ | none, a, b, c, ab, ac, bc, abc |

Each subset of a list of different items gives exactly one subsequence, by writing its items in the order of the list, so for different items the number of subsequences is the number of subsets: 2ⁿ. The take-or-leave recursion of the last lecture lists them unchanged. The program runs it on letters and then on "aab", where two letters are equal, and prints how the two counts grow.

````carousel

```python
# A substring is a run of neighbours. A subsequence keeps the order of the
# letters but may skip any of them, so "ac" is a subsequence of "abc".
def substrings(s):
    return [s[i:j] for i in range(len(s)) for j in range(i + 1, len(s) + 1)]


# Take or leave each letter, as with subsets. "-" stands for the empty one.
def subsequences(s):
    found = []

    def decide(i, kept):
        if i == len(s):
            found.append(kept)
            return
        decide(i + 1, kept)
        decide(i + 1, kept + s[i])

    decide(0, "")
    return found


def show(parts):
    return " ".join(p or "-" for p in parts)


print("abc substrings:  ", show(substrings("abc")))
print("abc subsequences:", show(subsequences("abc")))

# One subsequence for each choice of positions, so equal letters repeat.
found = subsequences("aab")
print("aab, by positions:", len(found), show(found))
print("aab, all different:", len(set(found)), show(sorted(set(found))))

print("letters  substrings  subsequences")
for n in range(1, 11):
    print(f"{n:7d}  {n * (n + 1) // 2:10d}  {2 ** n:12d}")
```

```text
abc substrings:   a ab abc b bc c
abc subsequences: - c b bc a ac ab abc
aab, by positions: 8 - b a ab a ab aa aab
aab, all different: 6 - a aa aab ab b
letters  substrings  subsequences
      1           1             2
      2           3             4
      3           6             8
      4          10            16
      5          15            32
      6          21            64
      7          28           128
      8          36           256
      9          45           512
     10          55          1024
```

<!-- slide -->

```javascript
// A substring is a run of neighbours. A subsequence keeps the order of the
// letters but may skip any of them, so "ac" is a subsequence of "abc".
function substrings(s) {
  const found = [];
  for (let i = 0; i < s.length; i++) {
    for (let j = i + 1; j <= s.length; j++) found.push(s.slice(i, j));
  }
  return found;
}

// Take or leave each letter, as with subsets. "-" stands for the empty one.
function subsequences(s) {
  const found = [];
  function decide(i, kept) {
    if (i === s.length) {
      found.push(kept);
      return;
    }
    decide(i + 1, kept);
    decide(i + 1, kept + s[i]);
  }
  decide(0, "");
  return found;
}

const show = (parts) => parts.map((p) => p || "-").join(" ");

console.log("abc substrings:  ", show(substrings("abc")));
console.log("abc subsequences:", show(subsequences("abc")));

// One subsequence for each choice of positions, so equal letters repeat.
const found = subsequences("aab");
const different = [...new Set(found)].sort();
console.log("aab, by positions:", found.length, show(found));
console.log("aab, all different:", different.length, show(different));

console.log("letters  substrings  subsequences");
for (let n = 1; n <= 10; n++) {
  const cells = [n, (n * (n + 1)) / 2, 2 ** n];
  const wide = [7, 10, 12];
  console.log(cells.map((x, i) => String(x).padStart(wide[i])).join("  "));
}
```

```text
abc substrings:   a ab abc b bc c
abc subsequences: - c b bc a ac ab abc
aab, by positions: 8 - b a ab a ab aa aab
aab, all different: 6 - a aa aab ab b
letters  substrings  subsequences
      1           1             2
      2           3             4
      3           6             8
      4          10            16
      5          15            32
      6          21            64
      7          28           128
      8          36           256
      9          45           512
     10          55          1024
```

````

The recursion lists the same eight subsequences as the last lecture's subsets, in the same order: `- c b bc a ac ab abc`, with `ac`, the one that is not a substring, among them. Two numbers are worth separating:

- **By positions.** Each choice of which positions stay is one subsequence: 2ⁿ of them, 8 for "aab".
- **Different.** Different choices can spell the same word: taking the first `a` or the second gives `a` twice, and `ab` twice. "aab" has 8 by positions and only 6 different.

The last table is the reason to be careful about which one a question asks. Substrings grow like n²/2 (55 for 10 letters), subsequences by positions like 2ⁿ (1,024), and the counts part company almost at once.

## Is it a subsequence? One walk

Is `ace` hidden in `abcde`? Walk along the text, and each time the next letter of the pattern turns up, take it. Here: `a` at position 0, `c` at 2, `e` at 4, all three found, so yes. For `aec` the walk takes `a` at 0 and `e` at 4 and then runs out of text before it finds a `c`: no.

The walk never goes back, and that is correct because the **first match is always the best one**. Suppose some way of finding the pattern uses a later position than the first one available for a letter. Move that letter to the first available position: the letters before it are untouched, and the letters after it still come later. So whenever the pattern can be found at all, taking each letter at its first chance finds it.

````carousel

```python
from itertools import product


# Is `pattern` a subsequence of `text`? Walk along the text once, and each
# time the next letter of the pattern turns up, take it. The first match
# of each letter is always the best one, so the walk never goes back.
def match_positions(pattern, text):
    found = []
    for j, ch in enumerate(text):
        if len(found) < len(pattern) and ch == pattern[len(found)]:
            found.append(j)
    return found


def is_subsequence(pattern, text):
    return len(match_positions(pattern, text)) == len(pattern)


def yes(flag):
    return "yes" if flag else "no"


for pattern, text in [("ace", "abcde"), ("aec", "abcde"), ("", "xyz")]:
    where = match_positions(pattern, text)
    answer = yes(is_subsequence(pattern, text))
    print(pattern or "-", "in", text, "->", answer, "at", *where)


# The slow check: list every subsequence of the text with a mask.
def all_subsequences(text):
    n = len(text)
    return {"".join(text[i] for i in range(n) if mask >> i & 1)
            for mask in range(1 << n)}


# Every word over "a" and "b" with at most `longest` letters.
def words(longest):
    return ["".join(w) for k in range(longest + 1)
            for w in product("ab", repeat=k)]


pairs = 0
wrong = 0
for text in words(8):
    every = all_subsequences(text)
    for pattern in words(4):
        pairs += 1
        wrong += is_subsequence(pattern, text) != (pattern in every)
print(f"{pairs:,} pairs against the full list, {wrong} different")

# 200,000 letters: one pass, where listing the subsequences is impossible.
text = "ab" * 100000
print(yes(is_subsequence("a" * 100000, text)),
      yes(is_subsequence("a" * 100001, text)))
```

```text
ace in abcde -> yes at 0 2 4
aec in abcde -> no at 0 4
- in xyz -> yes at
15,841 pairs against the full list, 0 different
yes no
```

<!-- slide -->

```javascript
// Is `pattern` a subsequence of `text`? Walk along the text once, and each
// time the next letter of the pattern turns up, take it. The first match
// of each letter is always the best one, so the walk never goes back.
function matchPositions(pattern, text) {
  const found = [];
  for (let j = 0; j < text.length; j++) {
    const next = pattern[found.length];
    if (found.length < pattern.length && text[j] === next) found.push(j);
  }
  return found;
}

const isSubsequence = (pattern, text) =>
  matchPositions(pattern, text).length === pattern.length;
const yes = (flag) => (flag ? "yes" : "no");

const cases = [["ace", "abcde"], ["aec", "abcde"], ["", "xyz"]];
for (const [pattern, text] of cases) {
  const where = matchPositions(pattern, text);
  const answer = yes(isSubsequence(pattern, text));
  console.log(pattern || "-", "in", text, "->", answer, "at", ...where);
}

// The slow check: list every subsequence of the text with a mask.
function allSubsequences(text) {
  const found = new Set();
  for (let mask = 0; mask < 1 << text.length; mask++) {
    const kept = [...text].filter((_, i) => (mask >> i) & 1);
    found.add(kept.join(""));
  }
  return found;
}

// Every word over "a" and "b" with at most `longest` letters.
function words(longest) {
  let level = [""];
  const all = [""];
  for (let k = 1; k <= longest; k++) {
    level = level.flatMap((w) => [w + "a", w + "b"]);
    all.push(...level);
  }
  return all;
}

let pairs = 0;
let wrong = 0;
for (const text of words(8)) {
  const every = allSubsequences(text);
  for (const pattern of words(4)) {
    pairs++;
    if (isSubsequence(pattern, text) !== every.has(pattern)) wrong++;
  }
}
const shown = pairs.toLocaleString("en-US");
console.log(`${shown} pairs against the full list, ${wrong} different`);

// 200,000 letters: one pass, where listing the subsequences is impossible.
const text = "ab".repeat(100000);
console.log(yes(isSubsequence("a".repeat(100000), text)),
  yes(isSubsequence("a".repeat(100001), text)));
```

```text
ace in abcde -> yes at 0 2 4
aec in abcde -> no at 0 4
- in xyz -> yes at
15,841 pairs against the full list, 0 different
yes no
```

````

The first three lines are the walk, with the positions it took. The fourth is the check: every text of up to 8 letters over `a` and `b` (511 of them) against every pattern of up to 4 letters (31), 15,841 pairs, compared with asking whether the pattern is among the full list of subsequences listed by masks. They agree on every pair. The last line is where listing is impossible: a text of 200,000 letters holds 100,000 letters `a`, so a pattern of 100,000 of them is there and 100,001 is not, found in one pass of 200,000 steps.

The walk costs one step for each letter of the text, plus the work to compare, against the 2ⁿ list. When one text is asked about many patterns, the usual next step is to prepare the text once (for each letter, the list of its positions, and a binary search for the first one after the position you are at), but one pass is the idea. The site's problem [Is Subsequence](/practice/code/is-subsequence/) is exactly this walk, told as a command palette that accepts the letters you type if they appear in a command's name in order.

## Counting a pattern: carry the counts forward

How many times does `AG` occur in `AGXGA` as a subsequence? Count the pairs of positions i < j with `A` at i and `G` at j. The last lectures' trick for this (Prefix Sums and Carry Forward 1) is to walk along the text keeping the number of `A`s so far, and to add it to the answer at each `G`. The answer for `AGXGA` is 2 and for `AAGG` it is 4: two `A`s, and each of the two `G`s pairs with both.

For three letters, `AGE`, keep three counts: the `A`s so far, the `AG` pairs so far, and the `AGE` triples so far. An `A` adds one to the first, a `G` adds the number of `A`s to the pairs, and an `E` adds the number of pairs to the triples. In general, `ways[j]` is the number of ways to find the first j letters of the pattern in the text read so far, with `ways[0] = 1` (the empty pattern is found in one way, by taking nothing). A letter that equals `pattern[j - 1]` adds `ways[j - 1]` to `ways[j]`.

````carousel

```python
from itertools import product


# How many times does `pattern` occur as a subsequence of `text`? Keep
# ways[j] = the ways to find the first j letters of the pattern in the
# part of the text seen so far. A letter equal to pattern[j - 1] adds
# ways[j - 1] to ways[j]. Go from the long end, so a letter is used once.
def pattern_ways(pattern, text):
    ways = [1] + [0] * len(pattern)
    for ch in text:
        for j in range(len(pattern), 0, -1):
            if pattern[j - 1] == ch:
                ways[j] += ways[j - 1]
    return ways


def count(pattern, text):
    return pattern_ways(pattern, text)[-1]


print("AG in AGXGA:", count("AG", "AGXGA"))
print("AG in AAGG:", count("AG", "AAGG"))
print("letter, then the ways to find '', A, AG, AGE")
for k, ch in enumerate("AGEAGE", 1):
    print(ch, *pattern_ways("AGE", "AGEAGE"[:k]))


# The slow check: choose a position for each letter of the pattern.
def by_positions(pattern, text):
    total = 0

    def choose(start, k):
        nonlocal total
        if k == len(pattern):
            total += 1
            return
        for i in range(start, len(text)):
            if text[i] == pattern[k]:
                choose(i + 1, k + 1)

    choose(0, 0)
    return total


cases = 0
wrong = 0
for size in range(7):
    for letters in product("AGE", repeat=size):
        text = "".join(letters)
        for pattern in ["AG", "AGE", "AAG", "GAE"]:
            cases += 1
            wrong += count(pattern, text) != by_positions(pattern, text)
print(f"{cases:,} cases against choosing positions, {wrong} wrong")

# AGE repeated 10,000 times: pick a block for each letter, never back.
text = "AGE" * 10000
print(f"{count('AGE', text):,}", f"{10002 * 10001 * 10000 // 6:,}")
```

```text
AG in AGXGA: 2
AG in AAGG: 4
letter, then the ways to find '', A, AG, AGE
A 1 1 0 0
G 1 1 1 0
E 1 1 1 1
A 1 2 1 1
G 1 2 3 1
E 1 2 3 4
4,372 cases against choosing positions, 0 wrong
166,716,670,000 166,716,670,000
```

<!-- slide -->

```javascript
// How many times does `pattern` occur as a subsequence of `text`? Keep
// ways[j] = the ways to find the first j letters of the pattern in the
// part of the text seen so far. A letter equal to pattern[j - 1] adds
// ways[j - 1] to ways[j]. Go from the long end, so a letter is used once.
function patternWays(pattern, text) {
  const ways = [1, ...new Array(pattern.length).fill(0)];
  for (const ch of text) {
    for (let j = pattern.length; j >= 1; j--) {
      if (pattern[j - 1] === ch) ways[j] += ways[j - 1];
    }
  }
  return ways;
}

const count = (pattern, text) => patternWays(pattern, text).at(-1);

console.log("AG in AGXGA:", count("AG", "AGXGA"));
console.log("AG in AAGG:", count("AG", "AAGG"));
console.log("letter, then the ways to find '', A, AG, AGE");
[...("AGEAGE")].forEach((ch, k) => {
  console.log(ch, ...patternWays("AGE", "AGEAGE".slice(0, k + 1)));
});

// The slow check: choose a position for each letter of the pattern.
function byPositions(pattern, text) {
  let total = 0;
  function choose(start, k) {
    if (k === pattern.length) {
      total++;
      return;
    }
    for (let i = start; i < text.length; i++) {
      if (text[i] === pattern[k]) choose(i + 1, k + 1);
    }
  }
  choose(0, 0);
  return total;
}

// Every word over "AGE" with exactly `size` letters.
function wordsOf(size) {
  let level = [""];
  for (let k = 0; k < size; k++) {
    level = level.flatMap((w) => [w + "A", w + "G", w + "E"]);
  }
  return level;
}

let cases = 0;
let wrong = 0;
for (let size = 0; size <= 6; size++) {
  for (const text of wordsOf(size)) {
    for (const pattern of ["AG", "AGE", "AAG", "GAE"]) {
      cases++;
      if (count(pattern, text) !== byPositions(pattern, text)) wrong++;
    }
  }
}
const shown = cases.toLocaleString("en-US");
console.log(`${shown} cases against choosing positions, ${wrong} wrong`);

// AGE repeated 10,000 times: pick a block for each letter, never back.
const text = "AGE".repeat(10000);
const formula = (10002 * 10001 * 10000) / 6;
const show = (x) => x.toLocaleString("en-US");
console.log(show(count("AGE", text)), show(formula));
```

```text
AG in AGXGA: 2
AG in AAGG: 4
letter, then the ways to find '', A, AG, AGE
A 1 1 0 0
G 1 1 1 0
E 1 1 1 1
A 1 2 1 1
G 1 2 3 1
E 1 2 3 4
4,372 cases against choosing positions, 0 wrong
166,716,670,000 166,716,670,000
```

````

The table reads like this. The first column is the letter just read, and the numbers are the ways to have found `""`, `A`, `AG` and `AGE`. After `AGE` there is 1 triple. After the second `A` there are 2 ways to have `A`, and 1 `AG` so far; the second `G` finds `AG` twice more (it can go after either `A`), so 1 + 2 = 3; and the second `E` finds `AGE` after each of the 3 pairs, so 1 + 3 = 4. Those four are: A0 G1 E2, A0 G1 E5, A0 G4 E5, A3 G4 E5, numbering the positions from 0.

**The inner loop goes from the long end.** If the pattern has a repeated letter, going the other way lets one letter of the text be used twice: for the pattern `AA` and the text `A`, a loop that goes up counts 1, because the letter first becomes the first `A` and then, in the same pass, the second. The correct answer is 0. Going down means `ways[j - 1]` has not been changed yet by this letter when `ways[j]` uses it.

The check is the second to last line: 4,372 cases (every text of up to 6 letters over `A`, `G` and `E`, against four patterns, one of which has a repeated letter), compared with choosing positions one by one, and no difference. The last line is a text where listing is hopeless: `AGE` written 10,000 times has 30,000 letters and 166,716,670,000 occurrences of `AGE`, found in one pass with three counts. It equals C(10,002, 3), which is the count of ways to choose blocks: pick a block for the `A`, a block for the `G` (the same one or a later one) and a block for the `E` (again the same or later), and inside one block the letters are already in order. Choosing 3 blocks out of 10,000 with repeats allowed is C(10,000 + 2, 3).

## Different subsequences: do not list, count

How many different subsequences does a string have? Listing them and removing the repeats takes 2ⁿ work, and the counts of the first example showed that the answer for "aab" is 6, not 8. There is a way to count them with one number kept for each letter that has been seen.

Let N be the number of different subsequences (the empty one included) of the letters read so far. A new letter `c` can be put after each of them, which gives N new strings, and the new strings and the old ones together are the answer, except that some of the new strings were already there. Which ones? A string `t + c` was already there exactly when `t + c` was made the last time `c` was read, that is, when `t` is a subsequence of what had been read **before** that last `c`. So the number made again is the count just before the last visit of `c`, and:

> new count = 2 × N − (the count just before the last time `c` was read)

For a letter not seen before, nothing is made again and the count just doubles. The program keeps that "count before the last visit" for each letter.

<!-- play: distinct-subsequences -->
````carousel

```python
from itertools import product


# How many different subsequences does a string have, the empty one
# included? A new letter c can be put after every subsequence so far, which
# doubles the count. But the subsequences that ended in c's last visit
# were extended by c then, so they would be made twice: take them off.
# `before[c]` is the count just before that last visit.
def totals_for(s):
    totals = [1]
    before = {}
    for ch in s:
        total = totals[-1]
        totals.append(2 * total - before.get(ch, 0))
        before[ch] = total
    return totals


def count_different(s):
    return totals_for(s)[-1]


for s in ["abc", "aab", "aaa", "abcab"]:
    print(s, "->", count_different(s))
print("totals for abcab:", *totals_for("abcab"))


# The slow check: list every subsequence with a mask and count the set.
def by_masks(s):
    n = len(s)
    return len({"".join(s[i] for i in range(n) if mask >> i & 1)
                for mask in range(1 << n)})


strings = 0
wrong = 0
for size in range(7):
    for letters in product("abc", repeat=size):
        s = "".join(letters)
        strings += 1
        wrong += count_different(s) != by_masks(s)
print(f"{strings:,} strings against the full list, {wrong} wrong")

# 40 letters, where listing 2**40 subsequences is out of the question.
alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
for name, s in [("40 different letters", alphabet[:40]),
                ("abab... of 40", "ab" * 20), ("40 times a", "a" * 40)]:
    print(f"{name}: {count_different(s):,}")
```

```text
abc -> 8
aab -> 6
aaa -> 4
abcab -> 28
totals for abcab: 1 2 4 8 15 28
1,093 strings against the full list, 0 wrong
40 different letters: 1,099,511,627,776
abab... of 40: 433,494,436
40 times a: 41
```

<!-- slide -->

```javascript
// How many different subsequences does a string have, the empty one
// included? A new letter c can be put after every subsequence so far,
// which doubles the count. But the subsequences that ended in c's last
// visit were extended by c then, so they would be made twice: take them
// off. `before[c]` is the count just before that last visit.
function totalsFor(s) {
  const totals = [1];
  const before = new Map();
  for (const ch of s) {
    const total = totals.at(-1);
    totals.push(2 * total - (before.get(ch) ?? 0));
    before.set(ch, total);
  }
  return totals;
}

const countDifferent = (s) => totalsFor(s).at(-1);

for (const s of ["abc", "aab", "aaa", "abcab"]) {
  console.log(s, "->", countDifferent(s));
}
console.log("totals for abcab:", ...totalsFor("abcab"));

// The slow check: list every subsequence with a mask and count the set.
function byMasks(s) {
  const found = new Set();
  for (let mask = 0; mask < 1 << s.length; mask++) {
    found.add([...s].filter((_, i) => (mask >> i) & 1).join(""));
  }
  return found.size;
}

let strings = 0;
let wrong = 0;
let level = [""];
for (let size = 0; size <= 6; size++) {
  for (const s of level) {
    strings++;
    if (countDifferent(s) !== byMasks(s)) wrong++;
  }
  level = level.flatMap((w) => [w + "a", w + "b", w + "c"]);
}
const shown = strings.toLocaleString("en-US");
console.log(`${shown} strings against the full list, ${wrong} wrong`);

// 40 letters, where listing 2**40 subsequences is out of the question.
const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
const long = [["40 different letters", alphabet.slice(0, 40)],
  ["abab... of 40", "ab".repeat(20)], ["40 times a", "a".repeat(40)]];
for (const [name, s] of long) {
  console.log(`${name}: ${countDifferent(s).toLocaleString("en-US")}`);
}
```

```text
abc -> 8
aab -> 6
aaa -> 4
abcab -> 28
totals for abcab: 1 2 4 8 15 28
1,093 strings against the full list, 0 wrong
40 different letters: 1,099,511,627,776
abab... of 40: 433,494,436
40 times a: 41
```

````

For `abcab` the counts are 1, 2, 4, 8, 15, 28. The first three letters are new, so each doubles the count. The fourth, `a`, is a second visit: the count before the first `a` was 1, so 2 × 8 − 1 = 15 (doubling would make 16, but the one string `a` is made again). The fifth, `b`, comes with the count before the first `b`, which was 2, so 2 × 15 − 2 = 28. The program checks the method against the list: 1,093 strings (every one of up to 6 letters over `a`, `b` and `c`) against the number of different strings among all their masks, and no difference. It also shows the two ends of the scale for 40 letters: 40 different letters give 2⁴⁰ = 1,099,511,627,776, and 40 times `a` gives only 41, one for each length.

For a long string the count is far too big to keep, and problems ask for it modulo 10⁹ + 7. The method needs only the running count and one number per letter, so one pass is enough, and the day's problem for it is at the end.

## A target sum: take or leave, with cuts

Does some subsequence of a list of positive numbers add up to a target? The last lecture ended with this question: the take-or-leave recursion can stop a branch that already adds up to too much. This is the search. At position i with a sum so far, **take** the number (and ask the same of the numbers after it) and then **leave** it. It stops at the first call whose sum is the target. The program counts the calls, and tries two cuts, chosen by `mode`:

- **Cut when over.** If the sum is already past the target, no number taken afterwards can bring it back, because every number is positive.
- **Cut when short.** If the sum plus all the numbers still to come cannot reach the target even by taking all of them, no branch under this call can succeed. The sums of the tails are worked out once.

The first table runs three small lists with no cut, with the first cut and with both.

<!-- play: subsequence-search -->
````carousel

```python
# Is there a subsequence of the numbers `a` that adds up to `target`? At
# each position take the number or leave it. Two cuts, chosen by `mode`:
#   mode 1: stop when the sum is already over the target. This is right
#           only when every number is positive.
#   mode 2: also stop when the sum plus all the numbers still to come
#           cannot reach the target.
# It returns the numbers taken (or None) and the number of calls made.
def search(a, target, mode):
    n = len(a)
    rest = [0] * (n + 1)
    for i in range(n - 1, -1, -1):
        rest[i] = rest[i + 1] + a[i]
    calls = 0
    taken = []

    def decide(i, total):
        nonlocal calls
        calls += 1
        if total == target:
            return True
        if i == n:
            return False
        if mode >= 1 and total > target:
            return False
        if mode >= 2 and total + rest[i] < target:
            return False
        taken.append(a[i])
        if decide(i + 1, total + a[i]):
            return True
        taken.pop()
        return decide(i + 1, total)

    found = decide(0, 0)
    return (taken if found else None), calls


def show(numbers):
    if numbers is None:
        return "no"
    return "[" + ", ".join(map(str, numbers)) + "]"


# Three small lists, searched with no cut, with the first cut, with both.
cases = [([3, 34, 4, 12, 5, 2], 9), ([4, 18, 6, 20, 8, 22], 31),
         ([7, 5, 11, 3, 9, 6], 40)]
print("numbers                  target  no cut  cut over  both cuts")
for numbers, target in cases:
    row = [search(numbers, target, mode)[1] for mode in (0, 1, 2)]
    start = f"{show(numbers):24s} {target:6d}"
    print(start, f"{row[0]:7d} {row[1]:9d} {row[2]:10d}")
print("numbers taken in the first:", show(search(*cases[0], 2)[0]))

# 16 even numbers, so an odd target can never be made: every branch that
# is not cut has to be tried, and the answer is always no.
a = [2 * ((i * 7) % 13 + 2) for i in range(16)]
print(show(a), "adds up to", sum(a))
full = search(a, 31, 0)[1]
print("without a cut:", f"{full:,}", "calls for any target")
print("target  cut when over  also cut when short")
for target in [31, 91, 151, 201, 301]:
    over = search(a, target, 1)[1]
    both = search(a, target, 2)[1]
    print(f"{target:6d}  {over:13,d}  {both:19,d}")

# The first cut is wrong when a number can be negative.
tricky = [8, -3]
print(show(tricky), "target 5")
for mode, name in [(0, "no cut"), (1, "cut when over")]:
    print(f"  {name}:", show(search(tricky, 5, mode)[0]))
```

```text
numbers                  target  no cut  cut over  both cuts
[3, 34, 4, 12, 5, 2]          9      48        10         10
[4, 18, 6, 20, 8, 22]        31     127        93         83
[7, 5, 11, 3, 9, 6]          40     127       127         13
numbers taken in the first: [3, 4, 2]
[4, 18, 6, 20, 8, 22, 10, 24, 12, 26, 14, 28, 16, 4, 18, 6] adds up to 236
without a cut: 131,071 calls for any target
target  cut when over  also cut when short
    31          1,401                1,257
    91         41,525               23,277
   151        117,521               20,257
   201        130,829                1,731
   301        131,071                    1
[8, -3] target 5
  no cut: [8, -3]
  cut when over: no
```

<!-- slide -->

```javascript
// Is there a subsequence of the numbers `a` that adds up to `target`? At
// each position take the number or leave it. Two cuts, chosen by `mode`:
//   mode 1: stop when the sum is already over the target. This is right
//           only when every number is positive.
//   mode 2: also stop when the sum plus all the numbers still to come
//           cannot reach the target.
// It returns the numbers taken (or null) and the number of calls made.
function search(a, target, mode) {
  const n = a.length;
  const rest = new Array(n + 1).fill(0);
  for (let i = n - 1; i >= 0; i--) rest[i] = rest[i + 1] + a[i];
  let calls = 0;
  const taken = [];

  function decide(i, total) {
    calls++;
    if (total === target) return true;
    if (i === n) return false;
    if (mode >= 1 && total > target) return false;
    if (mode >= 2 && total + rest[i] < target) return false;
    taken.push(a[i]);
    if (decide(i + 1, total + a[i])) return true;
    taken.pop();
    return decide(i + 1, total);
  }

  const found = decide(0, 0);
  return [found ? taken : null, calls];
}

const show = (numbers) =>
  numbers === null ? "no" : "[" + numbers.join(", ") + "]";
const fmt = (x, width) => x.toLocaleString("en-US").padStart(width);

// Three small lists, searched with no cut, with the first cut, with both.
const cases = [[[3, 34, 4, 12, 5, 2], 9], [[4, 18, 6, 20, 8, 22], 31],
  [[7, 5, 11, 3, 9, 6], 40]];
console.log("numbers                  target  no cut  cut over  both cuts");
for (const [numbers, target] of cases) {
  const row = [0, 1, 2].map((mode) => search(numbers, target, mode)[1]);
  const start = `${show(numbers).padEnd(24)} ${fmt(target, 6)}`;
  console.log(start, fmt(row[0], 7), fmt(row[1], 9), fmt(row[2], 10));
}
console.log("numbers taken in the first:", show(search(...cases[0], 2)[0]));

// 16 even numbers, so an odd target can never be made: every branch that
// is not cut has to be tried, and the answer is always no.
const a = Array.from({ length: 16 }, (_, i) => 2 * (((i * 7) % 13) + 2));
console.log(show(a), "adds up to", a.reduce((x, y) => x + y, 0));
const full = search(a, 31, 0)[1];
console.log("without a cut:", fmt(full, 0), "calls for any target");
console.log("target  cut when over  also cut when short");
for (const target of [31, 91, 151, 201, 301]) {
  const over = search(a, target, 1)[1];
  const both = search(a, target, 2)[1];
  console.log(`${fmt(target, 6)}  ${fmt(over, 13)}  ${fmt(both, 19)}`);
}

// The first cut is wrong when a number can be negative.
const tricky = [8, -3];
console.log(show(tricky), "target 5");
for (const [mode, name] of [[0, "no cut"], [1, "cut when over"]]) {
  console.log(`  ${name}:`, show(search(tricky, 5, mode)[0]));
}
```

```text
numbers                  target  no cut  cut over  both cuts
[3, 34, 4, 12, 5, 2]          9      48        10         10
[4, 18, 6, 20, 8, 22]        31     127        93         83
[7, 5, 11, 3, 9, 6]          40     127       127         13
numbers taken in the first: [3, 4, 2]
[4, 18, 6, 20, 8, 22, 10, 24, 12, 26, 14, 28, 16, 4, 18, 6] adds up to 236
without a cut: 131,071 calls for any target
target  cut when over  also cut when short
    31          1,401                1,257
    91         41,525               23,277
   151        117,521               20,257
   201        130,829                1,731
   301        131,071                    1
[8, -3] target 5
  no cut: [8, -3]
  cut when over: no
```

````

Read the first table.

- **[3, 34, 4, 12, 5, 2] for 9.** There is a way (3 + 4 + 2) and the search finds it. With no cut it makes 48 calls out of the 127 of the whole tree (2⁷ − 1, the count of the last lecture). With the first cut, 10: after taking 34, 12 or 5 the sum is over 9, and nothing below is tried. The second cut changes nothing here.
- **[4, 18, 6, 20, 8, 22] for 31.** All the numbers are even and 31 is odd, so there is no answer, and the search has to rule out every branch. No cut: all 127 calls. The first cut: 93. Both: 83.
- **[7, 5, 11, 3, 9, 6] for 40.** The numbers add up to 41, so the target is one short of the total, and no sum on the way is ever over 40: the first cut saves nothing (127 calls). Leaving out any number at all drops the best possible sum below 40, so the second cut ends every "leave" branch at once and the search takes 13 calls. Each cut helps on a different kind of target.

The second table is a bigger list: 16 even numbers adding up to 236, with odd targets that can never be made. Without a cut the tree has 2¹⁷ − 1 = 131,071 calls for any target that cannot be made. For the small target 31 the first cut does most of the work (1,401 calls) and the second a little more (1,257). For 151 and 201 the first cut leaves 117,521 and 130,829 calls, while both cuts leave 20,257 and 1,731: a target near the total is the case for the second cut. For 301, more than the total of 236, the second cut answers at the first call: 1 call, where the first cut still makes all 131,071.

**Both cuts need positive numbers.** The last lines are the trap. With the numbers 8 and −3 and the target 5, taking both makes 8 + (−3) = 5, and with no cut the search finds it. With the first cut it stops at 8, which is already past 5, and answers "no", because it assumed that later numbers can only add. The second cut makes the same assumption about the numbers still to come. A cut that is right for positive numbers is not a rule for all numbers.

The cuts are a saving, not a change of class. Finding a subset with a given sum is NP-complete in general, and Wikipedia's article on the subset sum problem gives the brute force over all subsets as O(2ⁿ · n). The cuts avoid most of that on inputs that allow it, as the second table shows, and on the second list they avoid only a third of it.

## Without a search: the sums as the bits of a number

The search asks about one target. Often it is better to find every sum at once, and a small trick does it. Keep the set of sums that can be made so far as the bits of one number: bit `s` is 1 when `s` can be made. At the start, only 0 can be made (the empty subsequence), so the number is 1. When a new number `x` arrives, every old sum `s` has a partner `s + x` (take `x`), and the old sums remain (leave `x`). In bits, moving every `s` to `s + x` is a **shift left by x**, and keeping the old ones as well is an OR: `bits |= bits << x`. Python's integers have no size limit (the documentation says so, and that a left shift by n bits is multiplication by 2ⁿ), and JavaScript's `BigInt` has the same shifts and OR for numbers beyond the 2⁵³ of an ordinary number, so a few thousand bits are one value in both.

````carousel

```python
# Which sums can a subsequence make? Instead of searching, keep the set
# of sums made so far as the bits of one number: bit s is 1 when the sum
# s can be made. A new number x gives every old sum a partner x higher,
# which is the whole number shifted left by x. The empty one makes 0.
def reachable(a, limit):
    bits = 1
    for x in a:
        bits |= bits << x
        bits &= (1 << (limit + 1)) - 1        # forget the sums above limit
    return bits


def sums_of(bits):
    return [s for s in range(bits.bit_length()) if bits >> s & 1]


# In how many ways? ways[s] counts the subsequences with sum s. Going
# down, so that each number is used at most once.
def ways_for(a, limit):
    ways = [1] + [0] * limit
    for x in a:
        for s in range(limit, x - 1, -1):
            ways[s] += ways[s - x]
    return ways


small = [3, 34, 4, 12, 5, 2]
print("sums up to 20 from", small)
print(*sums_of(reachable(small, 20)))


# The slow check: try every take-or-leave choice and count the leaves.
def count_by_recursion(a, target):
    def go(i, total):
        if i == len(a):
            return 1 if total == target else 0
        return go(i + 1, total) + go(i + 1, total + a[i])

    return go(0, 0)


sixteen = list(range(1, 17))
ways = ways_for(sixteen, 60)
for target in [10, 40, 60]:
    print(f"1..16 make {target} in", ways[target], "ways, by recursion:",
          count_by_recursion(sixteen, target))

# 100 multiples of 6: no recursion could try 2**100 choices, and a target
# that is not a multiple of 6 can never be made.
big = [6 * ((i * 37) % 23 + 1) for i in range(100)]
limit = 20000
bits = reachable(big, limit)
for target in [3000, 3001]:
    print(target, "yes" if bits >> target & 1 else "no")
table = ways_for(big, limit)
agree = all((table[s] > 0) == bool(bits >> s & 1) for s in range(limit + 1))
print("sums up to 20,000 that can be made:", bin(bits).count("1"))
print("the same sums by counting the ways:", "yes" if agree else "no")
```

```text
sums up to 20 from [3, 34, 4, 12, 5, 2]
0 2 3 4 5 6 7 8 9 10 11 12 14 15 16 17 18 19 20
1..16 make 10 in 10 ways, by recursion: 10
1..16 make 40 in 498 ways, by recursion: 498
1..16 make 60 in 1218 ways, by recursion: 1218
3000 yes
3001 no
sums up to 20,000 that can be made: 1183
the same sums by counting the ways: yes
```

<!-- slide -->

```javascript
// Which sums can a subsequence make? Instead of searching, keep the set
// of sums made so far as the bits of one number: bit s is 1 when the sum
// s can be made. A new number x gives every old sum a partner x higher,
// which is the whole number shifted left by x. The empty one makes 0.
function reachable(a, limit) {
  let bits = 1n;
  const keep = (1n << BigInt(limit + 1)) - 1n;
  for (const x of a) {
    bits |= bits << BigInt(x);
    bits &= keep; // forget the sums above limit
  }
  return bits;
}

// The sums as a list of 0 and 1, the sum s at index s.
const flags = (bits) => bits.toString(2).split("").reverse().map(Number);
const sumsOf = (bits) =>
  flags(bits).flatMap((bit, s) => (bit ? [s] : []));

// In how many ways? ways[s] counts the subsequences with sum s. Going
// down, so that each number is used at most once.
function waysFor(a, limit) {
  const ways = [1, ...new Array(limit).fill(0)];
  for (const x of a) {
    for (let s = limit; s >= x; s--) ways[s] += ways[s - x];
  }
  return ways;
}

const small = [3, 34, 4, 12, 5, 2];
console.log("sums up to 20 from [" + small.join(", ") + "]");
console.log(...sumsOf(reachable(small, 20)));

// The slow check: try every take-or-leave choice and count the leaves.
function countByRecursion(a, target) {
  function go(i, total) {
    if (i === a.length) return total === target ? 1 : 0;
    return go(i + 1, total) + go(i + 1, total + a[i]);
  }
  return go(0, 0);
}

const sixteen = Array.from({ length: 16 }, (_, i) => i + 1);
const ways = waysFor(sixteen, 60);
for (const target of [10, 40, 60]) {
  const slow = countByRecursion(sixteen, target);
  const text = `1..16 make ${target} in ${ways[target]} ways`;
  console.log(text + ", by recursion:", slow);
}

// 100 multiples of 6: no recursion could try 2**100 choices, and a target
// that is not a multiple of 6 can never be made.
const sixes = Array.from({ length: 100 }, (_, i) => ((i * 37) % 23) + 1);
const big = sixes.map((x) => 6 * x);
const limit = 20000;
const bits = reachable(big, limit);
const made = flags(bits);
for (const target of [3000, 3001]) {
  console.log(target, made[target] ? "yes" : "no");
}
const table = waysFor(big, limit);
const agree = table.every((w, s) => w > 0 === Boolean(made[s]));
const count = made.filter(Boolean).length;
console.log("sums up to 20,000 that can be made:", count);
console.log("the same sums by counting the ways:", agree ? "yes" : "no");
```

```text
sums up to 20 from [3, 34, 4, 12, 5, 2]
0 2 3 4 5 6 7 8 9 10 11 12 14 15 16 17 18 19 20
1..16 make 10 in 10 ways, by recursion: 10
1..16 make 40 in 498 ways, by recursion: 498
1..16 make 60 in 1218 ways, by recursion: 1218
3000 yes
3001 no
sums up to 20,000 that can be made: 1183
the same sums by counting the ways: yes
```

````

For [3, 34, 4, 12, 5, 2] the sums up to 20 are the ones printed, and the two gaps, 1 and 13, are sums that cannot be made (1 is smaller than every number, and 13 would need a 1: with the 12 it is 12 + 1, and without it the other small numbers 3, 4, 5 and 2 add up to 14, one too many). Counting works the same way with an array in place of the bits: `ways[s]` is the number of subsequences with sum `s`, and a new number `x` adds `ways[s - x]` to `ways[s]`. As with the pattern counts, **the loop goes from high `s` to low**, so that one number is used at most once. The program counts the subsequences of 1 to 16 that make 10, 40 and 60: 10, 498 and 1,218, and the take-or-leave recursion, which tries all 2¹⁶ choices, gets the same numbers.

The last part is the point. A hundred numbers, all multiples of 6, make 2¹⁰⁰ choices, which no recursion can try, and the bit trick answers at once. The target 3,000 can be made and 3,001 cannot (it is not a multiple of 6). The count of sums up to 20,000 that can be made is 1,183, which is every multiple of 6 from 0 up to the total of the numbers, 7,092 (7,092 / 6 + 1 = 1,183). The final line is a check against the array of ways, which agrees on every sum.

What this costs: one shift of a number with about B bits (B is the biggest sum we care about) for each of the n items, which is about n × B / 64 word operations on a machine with 64-bit words, and the array version is n × B. That is the **pseudo-polynomial** time of Wikipedia's article on the subset sum problem: it grows with n and with the size of the sums, not with 2ⁿ. It is fast when the sums are small (here B = 20,000) and no help when they are enormous (numbers with 12 digits). The cuts of the last section are the tool for few numbers and big sums, and the bits are the tool for many numbers and small sums.

## Counting by pairing: how many sums are even?

Some questions about all the subsequences have an answer that needs no search at all. How many subsequences of a list, counted by positions, have an **even sum**? If every number is even, all 2ⁿ do. If some number is odd, take the first odd number and **pair** each subsequence with the one that differs only by that number: one has it, the other does not. Adding an odd number flips the parity of a sum, so in each pair exactly one of the two sums is even. The 2ⁿ subsequences make 2ⁿ⁻¹ pairs, and there are **2ⁿ⁻¹ even sums**, and as many odd ones.

````carousel

```python
from itertools import product

MOD = 10**9 + 7


# How many subsequences (the empty one included, one for each choice of
# positions) have an even sum? If some number is odd, take the first odd
# one and pair each subsequence with the one that differs only in that
# number: the pair has one even sum and one odd. So exactly half are even.
# If no number is odd, every sum is even.
def even_count(a):
    if any(x % 2 for x in a):
        return 2 ** (len(a) - 1)
    return 2 ** len(a)


# The slow check: add up every subsequence with a mask.
def even_by_masks(a):
    n = len(a)
    return sum(sum(a[i] for i in range(n) if mask >> i & 1) % 2 == 0
               for mask in range(1 << n))


for a in [[2, 4, 6], [1, 2, 4], [7], [3, 3, 3, 3]]:
    print(a, even_count(a), "of", 2 ** len(a), "have an even sum")

lists = 0
wrong = 0
for size in range(7):
    for a in product([1, 2, 3, 4], repeat=size):
        lists += 1
        wrong += even_count(a) != even_by_masks(a)
print(f"{lists:,} lists of 1, 2, 3, 4 against the masks, {wrong} wrong")

# 100,000 numbers, one of them odd: the count is 2**99999, modulo 10**9+7.
print(pow(2, 99999, MOD))
```

```text
[2, 4, 6] 8 of 8 have an even sum
[1, 2, 4] 4 of 8 have an even sum
[7] 1 of 2 have an even sum
[3, 3, 3, 3] 8 of 16 have an even sum
5,461 lists of 1, 2, 3, 4 against the masks, 0 wrong
303861760
```

<!-- slide -->

```javascript
const MOD = 1000000007;

// How many subsequences (the empty one included, one for each choice of
// positions) have an even sum? If some number is odd, take the first odd
// one and pair each subsequence with the one that differs only in that
// number: the pair has one even sum and one odd. So exactly half are even.
// If no number is odd, every sum is even.
function evenCount(a) {
  return a.some((x) => x % 2) ? 2 ** (a.length - 1) : 2 ** a.length;
}

// The slow check: add up every subsequence with a mask.
function evenByMasks(a) {
  let even = 0;
  for (let mask = 0; mask < 1 << a.length; mask++) {
    let sum = 0;
    for (let i = 0; i < a.length; i++) if ((mask >> i) & 1) sum += a[i];
    if (sum % 2 === 0) even++;
  }
  return even;
}

for (const a of [[2, 4, 6], [1, 2, 4], [7], [3, 3, 3, 3]]) {
  console.log("[" + a.join(", ") + "]", evenCount(a), "of", 2 ** a.length,
    "have an even sum");
}

let lists = 0;
let wrong = 0;
let level = [[]];
for (let size = 0; size <= 6; size++) {
  for (const a of level) {
    lists++;
    if (evenCount(a) !== evenByMasks(a)) wrong++;
  }
  level = level.flatMap((a) => [1, 2, 3, 4].map((x) => [...a, x]));
}
console.log(`${lists.toLocaleString("en-US")} lists of 1, 2, 3, 4`
  + ` against the masks, ${wrong} wrong`);

// 100,000 numbers, one of them odd: the count is 2**99999, modulo 10**9+7.
let power = 1;
for (let i = 0; i < 99999; i++) power = (power * 2) % MOD;
console.log(power);
```

```text
[2, 4, 6] 8 of 8 have an even sum
[1, 2, 4] 4 of 8 have an even sum
[7] 1 of 2 have an even sum
[3, 3, 3, 3] 8 of 16 have an even sum
5,461 lists of 1, 2, 3, 4 against the masks, 0 wrong
303861760
```

````

The first four lines: [2, 4, 6] has no odd number, so all 8; [1, 2, 4] has one, so 4 of 8; the single number 7 has 1 of 2 (the empty subsequence), and four 3s have 8 of 16. The check is the fifth line: all 5,461 lists of up to 6 numbers from 1, 2, 3, 4, compared with adding up every subsequence with a mask, no difference. The last line is 2⁹⁹⁹⁹⁹ modulo 10⁹ + 7, the answer for 100,000 numbers with an odd one among them: 303,861,760. In the last lecture's project, the question about the subsets of 1 to n with an even sum for n = 1 to 12 had the answer 2ⁿ⁻¹ for the same reason.

The empty subsequence has sum 0, which is even, so it is counted above. A problem that asks for **non-empty** subsequences takes 1 off the even count and leaves the odd count as it is.

## One bit at a time: the OR of subarrays and of subsequences

The OR of a group of numbers has a bit set when **at least one** of them has it. So the questions "what is the sum of the ORs of all the subarrays" and "...of all the subsequences" split into 30 independent questions, one for each bit: how many of the groups have at least one number with this bit? And each is easier turned round: all the groups, minus the groups in which **no** number has the bit.

A subarray is a run of neighbours, and the ones with no number having the bit lie inside runs of numbers that lack it. The program keeps `run`, the number of such numbers ending at the current position, and that number is also the number of subarrays that end here and lack the bit, so adding `run` at each position counts them. The number of subarrays with the bit is n(n + 1) / 2 minus those, and each adds 2^bit to the sum. A subsequence is different: any choice of items is allowed, so those with no number having the bit are the subsequences of the `z` numbers that lack it, 2ᶻ of them, the empty one included, and the empty one is also in the 2ⁿ total, so it cancels.

````carousel

```python
MOD = 10**9 + 7


# The sum of the OR of every subarray, one bit at a time. A subarray has
# the bit in its OR unless every number in it lacks the bit. So count all
# the subarrays, and take away those made only of numbers without the bit.
# `run` is how many such numbers end at this position, and that is also
# how many subarrays end here without the bit.
def subarray_or_sum(a):
    total = len(a) * (len(a) + 1) // 2
    answer = 0
    for bit in range(30):
        without = 0
        run = 0
        for x in a:
            run = 0 if x >> bit & 1 else run + 1
            without += run
        answer += (total - without) << bit
    return answer % MOD


# The same for subsequences: one has the bit unless it is made only of the
# numbers that lack it, and z such numbers make 2**z subsequences, the
# empty one included. The empty one is in both counts, so it cancels.
def subsequence_or_sum(a):
    n = len(a)
    answer = 0
    for bit in range(30):
        z = sum(1 for x in a if not x >> bit & 1)
        answer += (pow(2, n, MOD) - pow(2, z, MOD)) << bit
    return answer % MOD


# The slow versions: the OR of every subarray, of every non-empty mask.
def subarray_ors(a):
    found = []
    for i in range(len(a)):
        current = 0
        for j in range(i, len(a)):
            current |= a[j]
            found.append(current)
    return found


def subsequence_ors(a):
    found = []
    for mask in range(1, 1 << len(a)):
        current = 0
        for i in range(len(a)):
            if mask >> i & 1:
                current |= a[i]
        found.append(current)
    return found


a = [1, 2, 3]
print(a, "subarrays:", *subarray_ors(a), "sum", subarray_or_sum(a))
print(a, "subsequences:", *subsequence_ors(a), "sum", subsequence_or_sum(a))

# 300 small lists from a fixed little generator.
x = 1
wrong = 0
for case in range(300):
    small = []
    for _ in range(1 + case % 10):
        x = (75 * x + 74) % 65537
        small.append(x % 64)
    wrong += subarray_or_sum(small) != sum(subarray_ors(small)) % MOD
    wrong += subsequence_or_sum(small) != sum(subsequence_ors(small)) % MOD
print(f"300 lists against the slow versions, {wrong} wrong")

# 20,000 numbers: 200 million subarrays, and 2**20000 subsequences.
big = [i * 2654435761 % 2**30 for i in range(20000)]
print("subarrays:", subarray_or_sum(big))
print("subsequences:", subsequence_or_sum(big))
```

```text
[1, 2, 3] subarrays: 1 3 3 2 3 3 sum 15
[1, 2, 3] subsequences: 1 2 3 3 3 3 3 sum 18
300 lists against the slow versions, 0 wrong
subarrays: 292889771
subsequences: 545182685
```

<!-- slide -->

```javascript
const MOD = 1000000007n;

// The sum of the OR of every subarray, one bit at a time. A subarray has
// the bit in its OR unless every number in it lacks the bit. So count all
// the subarrays, and take away those made only of numbers without the bit.
// `run` is how many such numbers end at this position, and that is also
// how many subarrays end here without the bit.
function subarrayOrSum(a) {
  const total = (a.length * (a.length + 1)) / 2;
  let answer = 0n;
  for (let bit = 0; bit < 30; bit++) {
    let without = 0;
    let run = 0;
    for (const x of a) {
      run = (x >> bit) & 1 ? 0 : run + 1;
      without += run;
    }
    answer += BigInt(total - without) << BigInt(bit);
  }
  return answer % MOD;
}

// 2**k modulo 10**9+7, by doubling.
function pow2(k) {
  let power = 1n;
  for (let i = 0; i < k; i++) power = (power * 2n) % MOD;
  return power;
}

// The same for subsequences: one has the bit unless it is made only of
// the numbers that lack it, and z such numbers make 2**z subsequences,
// the empty one included. The empty one is in both counts, so it cancels.
function subsequenceOrSum(a) {
  let answer = 0n;
  for (let bit = 0; bit < 30; bit++) {
    const z = a.filter((x) => !((x >> bit) & 1)).length;
    answer += (pow2(a.length) - pow2(z)) << BigInt(bit);
  }
  return ((answer % MOD) + MOD) % MOD;
}

// The slow versions: the OR of every subarray, of every non-empty mask.
function subarrayOrs(a) {
  const found = [];
  for (let i = 0; i < a.length; i++) {
    let current = 0;
    for (let j = i; j < a.length; j++) {
      current |= a[j];
      found.push(current);
    }
  }
  return found;
}

function subsequenceOrs(a) {
  const found = [];
  for (let mask = 1; mask < 1 << a.length; mask++) {
    let current = 0;
    for (let i = 0; i < a.length; i++) if ((mask >> i) & 1) current |= a[i];
    found.push(current);
  }
  return found;
}

const sum = (list) => list.reduce((x, y) => x + y, 0);
const slow = (list) => BigInt(sum(list)) % MOD;
const a = [1, 2, 3];
const label = "[" + a.join(", ") + "]";
const rows = [["subarrays", subarrayOrs(a), subarrayOrSum(a)],
  ["subsequences", subsequenceOrs(a), subsequenceOrSum(a)]];
for (const [name, ors, total] of rows) {
  console.log(label, name + ":", ...ors, "sum", String(total));
}

// 300 small lists from a fixed little generator.
let x = 1;
let wrong = 0;
for (let k = 0; k < 300; k++) {
  const small = [];
  for (let i = 0; i < 1 + (k % 10); i++) {
    x = (75 * x + 74) % 65537;
    small.push(x % 64);
  }
  if (subarrayOrSum(small) !== slow(subarrayOrs(small))) wrong++;
  if (subsequenceOrSum(small) !== slow(subsequenceOrs(small))) wrong++;
}
console.log(`300 lists against the slow versions, ${wrong} wrong`);

// 20,000 numbers: 200 million subarrays, and 2**20000 subsequences.
const big = Array.from({ length: 20000 },
  (_, i) => (i * 2654435761) % 2 ** 30);
console.log("subarrays:", String(subarrayOrSum(big)));
console.log("subsequences:", String(subsequenceOrSum(big)));
```

```text
[1, 2, 3] subarrays: 1 3 3 2 3 3 sum 15
[1, 2, 3] subsequences: 1 2 3 3 3 3 3 sum 18
300 lists against the slow versions, 0 wrong
subarrays: 292889771
subsequences: 545182685
```

````

For [1, 2, 3] the six subarrays have the ORs 1, 3, 3, 2, 3, 3, which add up to 15, and the seven non-empty subsequences have the ORs 1, 2, 3, 3, 3, 3, 3, which add up to 18: subsequences are more of them, and they can combine numbers that are far apart. The third line is the check against listing every subarray and every non-empty mask on 300 small lists, with no difference. The last two lines have 20,000 numbers, where there are 200,010,000 subarrays and 2²⁰⁰⁰⁰ subsequences, and the work is 30 bits times 20,000 numbers; the sums are printed modulo 10⁹ + 7. The same recipe, one bit at a time, solves questions about AND and XOR too: each bit is a separate yes-or-no.

## The day's problems

The problem map sets seven problems for this day, each with a one-line description. What each one needs:

- **Special Subsequences "AG"** (already on the site, from Lecture 11): count the pairs, an A and then a G, by carrying the A count: the pattern section with two letters. [Solve it](/practice/code/special-subsequences-ag/).
- **Sum the Difference** (already on the site, from Lecture 18): over all non-empty subsequences, the sum of (largest − smallest). Do not list: sort the numbers, and the number at sorted position i is the largest in 2ⁱ subsequences and the smallest in 2ⁿ⁻¹⁻ⁱ, so its share is its value times (2ⁱ − 2ⁿ⁻¹⁻ⁱ). For [1, 2, 3] this is 1 × (1 − 4) + 2 × (2 − 2) + 3 × (4 − 1) = 6. [Solve it](/practice/code/sum-the-difference/).
- **Subsequence-Sum Problem** (new): does a subsequence of positive numbers add up to a target? The lecture's search for few numbers, and for the large tests, which have 100 numbers, the sums as bits. [Solve it](/practice/code/subsequence-sum-problem/).
- **Odd Even Subsequences** (new): the longest subsequence whose numbers alternate between odd and even. No search is needed. In an alternating subsequence two numbers side by side cannot have the same parity, so from each **run** of numbers of the same parity at most one can be kept, and one from each run can: the answer is the number of runs. For 3, 5, 8, 6, 7, 2, 1 the parities are odd odd even even odd even odd, which make 5 runs, and 3, 8, 7, 2, 1 alternates. [Solve it](/practice/code/odd-even-subsequences/).
- **SUBARRAY OR** (new): the sum of the OR of every subarray, modulo 10⁹ + 7. One bit at a time. [Solve it](/practice/code/subarray-or/).
- **Little Ponny and 2-Subsequence** (new): the lexicographically smallest subsequence of two letters. Dictionary order looks at the first letter first, so it must be the smallest letter that has some letter after it, the earliest one if it repeats; then the second letter is the smallest of what comes after. For `bca` the smallest letter, `a`, is last and cannot start a pair, so the answer is `ba`; for `cab` it is `ab`. [Solve it](/practice/code/little-ponny-and-2-subsequence/).
- **Find subsequence**: the map describes an objective question on finding or counting subsequences and the cost of doing so. It has no code to write, and the quiz set of this lecture covers the same ground.
- Two problems of our own: **Even Sum Subsequences**, the non-empty subsequences with an even sum and with an odd sum (the pairing section), and **Distinct Subsequences**, the different non-empty subsequences of a string (the counting section).

## Which method?

| The question | Use |
|---|---|
| is one string a subsequence of another | one walk, taking each letter at its first chance |
| how many times does a pattern occur as a subsequence | `ways[j]`, a count for each prefix, going from the long end |
| how many different subsequences | double the count and take off the count before the letter's last visit |
| is there a subsequence with this sum, few numbers, big sums | take-or-leave with cuts (positive numbers only) |
| which sums can be made, many numbers, small sums | the bits of one number, OR-ed with themselves shifted left by x |
| how many subsequences make each sum | `ways[s] += ways[s - x]`, going from high `s` to low |
| how many have an even sum | 2ⁿ⁻¹ if some number is odd, else 2ⁿ |
| a sum of ORs, ANDs or XORs over all groups | one bit at a time: all groups minus the groups without the bit |
| a total over all subsequences by each item's share | the share: 2ⁿ⁻¹ each, or by sorted position when largest or smallest matters |

## A recipe, extended

The recipe of the last lectures: say what the function takes and returns, find the base case, choose how the input shrinks, write the recurrence, solve it. Three questions to add for subsequences:

- **Count by positions, or different strings?** The answer changes with repeated letters (8 or 6 for "aab"), so ask, and say which you give.
- **Does the question need the list?** A yes-or-no, a count, a sum, a parity or an OR rarely does. Ask what a pair, a pass or a bit can tell you before you write the recursion.
- **What are the numbers like?** Positive numbers allow cuts; small sums allow bits; few numbers allow search. Negative numbers take the cuts away.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| A subsequence of a string | Delete letters, keep the order | Reorder, or require neighbours (that is a substring) |
| Finding a pattern in a text | Take each pattern letter at its first match | Backtrack to try a later match |
| Counting a pattern with `ways[j]` | Loop `j` from the long end down | Loop upward: one letter is used twice for a pattern like `AA` |
| "How many subsequences" | Ask: by positions (2ⁿ) or different strings | Giving 2ⁿ for a string with repeated letters |
| Counting different subsequences | 2 × count − count before the letter's last visit | Subtracting the whole count, or only doubling |
| A cut "over the target" | Use it only when every number is positive | Using it with negative numbers (8, −3 for 5 answers no) |
| Counting subsequences with a given sum | Go from high `s` to low | Going up: a number is used more than once |
| Even sums | Pair on the first odd number: 2ⁿ⁻¹ | Listing 2ⁿ sums |
| "Non-empty" in a problem | Take off the empty subsequence from a count that includes it | Forgetting that the empty one has sum 0 and OR 0 |
| Big counts | Take the remainder at every step | Keeping a number of 100,000 digits |

## Cheat sheet

| When you see | Think |
|---|---|
| "Is B a subsequence of A" | one pass, a pointer into B |
| "Number of times B occurs as a subsequence of A" | `ways` array of length len(B) + 1, long end first |
| "Number of different subsequences" | `new = 2 × total − before[c]`, `before[c] = total` |
| "Subsequence with sum S", positive numbers, few of them | take-or-leave, cut when over, cut when short |
| "Subsequence with sum S", small sums | the reachable-sums bits, or `ways[s] += ways[s - x]` |
| "Even (or odd) sum subsequences" | 2ⁿ⁻¹ each if some number is odd |
| "OR (AND, XOR) of all subarrays or subsequences" | each bit alone: all groups minus groups without it |
| "Sum of (max − min) over subsequences" | sort; item i is max in 2ⁱ and min in 2ⁿ⁻¹⁻ⁱ |

```mermaid
flowchart TD
  Q["A question about<br>subsequences"] --> T{"What is asked?"}
  T -->|"is it hidden in"| W["One walk,<br>first match each time"]
  T -->|"how many times,<br>or how many different"| C["Carry counts:<br>ways per prefix, or<br>2 x total - before"]
  T -->|"a sum or a count<br>over all of them"| P{"Do you need<br>the list?"}
  P -->|"no"| F["Per item or per bit:<br>pairs, shares, OR by bit"]
  P -->|"a target sum"| S{"Few numbers<br>or small sums?"}
  S -->|"few numbers"| R["Take or leave,<br>with cuts"]
  S -->|"small sums"| B["Bits of one number<br>or a ways array"]
```

## Real-world examples

- **Fuzzy matching.** The "type a few letters" box of an editor's command palette or file finder accepts what you type when its letters appear in a name in the same order, with other letters between: your input is a subsequence of the name. The site's problem Is Subsequence is written as exactly this.
- **Comparing two versions of a text.** The part two versions share is a common subsequence (Wikipedia's article on subsequences defines it, and names the longest one as the longest common subsequence problem), which is the idea behind showing which lines of two files are the same and which were added or removed.
- **Subset sum.** Deciding whether some of a list of amounts add up to a target is the subset sum problem: brute force, meet in the middle, pseudo-polynomial dynamic programming (the bits above), and NP-completeness, as in Wikipedia's article. A made-up case to see it: paying an exact amount with some of the coins in a jar.
- **Counting configurations.** A program with n yes-or-no settings has 2ⁿ configurations, and asking how many have an even number of settings on is the pairing of the even-sum section.

## Practice

### 1. Count them

How many subsequences, by positions, and how many substrings does a word of 12 letters have?

<details>
<summary>Answer</summary>

2¹² = **4,096** subsequences by positions (the empty one included), and 12 × 13 / 2 = **78** substrings. The two grow differently: at 10 letters the table showed 1,024 against 55.

</details>

### 2. In one walk

Is `hello` a subsequence of `hxexlxlxox`? Is `world` a subsequence of `wordl`?

<details>
<summary>Answer</summary>

`hello` in `hxexlxlxox`: yes: h at 0, e at 2, l at 4, l at 6, o at 8. `world` in `wordl`: **no**: w, o and r are found at 0, 1 and 2, then `l` is found at 4, and no `d` comes after it. The letters are all there, in the wrong order.

</details>

### 3. Count a pattern

How many times does `AB` occur as a subsequence of `ABAB`? How many times does `ABA` occur in `ABABA`?

<details>
<summary>Answer</summary>

`AB` in `ABAB`: the pairs A0 B1, A0 B3 and A2 B3: **3**. With the counts: after A, B, A, B the pair count goes 0, 1, 1, 3. `ABA` in `ABABA`: **4** (the positions 0 1 2, 0 1 4, 0 3 4 and 2 3 4).

</details>

### 4. Different subsequences

How many different subsequences does `abab` have, the empty one included?

<details>
<summary>Answer</summary>

The counts after each letter: 1, then `a` is new: 2; `b` is new: 4; `a` again, and the count before the first `a` was 1: 2 × 4 − 1 = 7; `b` again, and the count before the first `b` was 2: 2 × 7 − 2 = **12**. They are the empty one, a, b, aa, ab, ba, bb, aab, aba, abb, bab and abab.

</details>

### 5. The sums as bits

Which sums can be made by a subsequence of [2, 5, 9]?

<details>
<summary>Answer</summary>

Start with the sums {0}. After 2: {0, 2}. After 5: {0, 2, 5, 7}. After 9: {0, 2, 5, 7, 9, 11, 14, 16}. So the sums are **0, 2, 5, 7, 9, 11, 14 and 16**: eight of them, one for each subsequence, because no two subsequences have the same sum here. In bits, each step is `bits OR (bits shifted left by x)`: the number starts as 1, becomes 101 after the 2, 10100101 after the 5 and 10100101010100101 after the 9, and a 1 at place s (counting from the right, from 0) is the sum s.

</details>

### 6. How many ways

In how many ways can a subsequence of [1, 2, 3, 4, 5] add up to 7?

<details>
<summary>Answer</summary>

**3**: 2 + 5, 3 + 4 and 1 + 2 + 4.

</details>

### 7. Even sums

How many subsequences of [3, 5, 7, 8], counted by positions, have an even sum?

<details>
<summary>Answer</summary>

There is an odd number, so exactly half of the 2⁴ = 16: **8** (the empty one included).

</details>

### 8. ORs

For [1, 1, 2], what is the sum of the ORs of all the subarrays, and of all the non-empty subsequences?

<details>
<summary>Answer</summary>

Subarrays: [1] = 1, [1] = 1, [2] = 2, [1, 1] = 1, [1, 2] = 3, [1, 1, 2] = 3: the sum is **11**. Non-empty subsequences (7): 1, 1, 2, 1 (both 1s), 3 (first 1 and 2), 3 (second 1 and 2), 3 (all three): the sum is **14**.

</details>

## Project: a subsequence lab

1. Write the take-or-leave search with the two cuts, and print the calls for 20 numbers (the same 16 even numbers plus four more) at targets 31 to 301. Compare with the 2²¹ − 1 of the whole tree.
2. Write a function that lists the different subsequences of a string (a set of strings) and check, for every string over `a`, `b` and `c` of up to 7 letters, that its size equals the counting method.
3. Count the subsequences with a given sum with `ways`, and check them against the recursion for lists of up to 14 numbers. Then count the subsequences of 1 to 40 that add up to 400, and look at the size of the answer.
4. Take the `AGE` count and make it work for any pattern: write `count(pattern, text)` that returns the answer modulo 10⁹ + 7, and test it on a text of 100,000 letters.
5. Make the OR sum for subarrays work for AND as well: the AND of a group has a bit when **every** number has it. Check on small lists against listing.
6. A challenge: for 36 numbers, the recursion is too slow and the bits are too big if the numbers are large. Split into two halves of 18, list the subsequence sums of each, and look for a pair that adds to the target with a sorted list or a set (the meet in the middle of Wikipedia's article on the subset sum problem).

## Interview questions

> [!interview] "Is one string a subsequence of another?"
> Walk along the second string with a pointer into the first, and move the pointer each time the letters are equal. The first match of each letter is always the best one, so the walk never goes back: O(n) for a text of n letters. If you will be asked about many patterns of one text, prepare the positions of each letter and binary search for the first position after the one you are at.

> [!interview] "Count how many times one string occurs as a subsequence of another."
> Keep `ways[j]`, the number of ways to find the first j letters of the pattern in the text read so far, with `ways[0] = 1`. For each letter of the text, from the long end of the pattern to the short end, add `ways[j - 1]` to `ways[j]` when the letter equals `pattern[j - 1]`. O(n · m) time, O(m) space; take the remainder at each addition when the answer is big.

> [!interview] "Count the different subsequences of a string."
> Keep the count N, starting at 1 for the empty one, and for each letter set N to 2N minus the count that N had just before that letter was last read (0 if it is new), and remember N for the letter. That is O(n) with one number per letter of the alphabet. The subtraction removes the strings that were made by the last visit of the same letter.

> [!interview] "Is there a subset of these numbers with a given sum?"
> Say what is large. With few numbers, a take-or-leave search with cuts (for positive numbers) or a meet in the middle at O(2ⁿ/²). With small sums, dynamic programming over the sums that can be made, which can be one big integer used as a set of bits, shifted and OR-ed for each number. Say that the problem is NP-complete in general, and that the fast methods are fast only because of the size of the numbers.

> [!interview] "How many subsequences of an array have an even sum?"
> If there is no odd number, all 2ⁿ. If there is one, pair each subsequence with the one that differs in that number: exactly one of each pair is even, so 2ⁿ⁻¹. Subtract 1 if the empty subsequence must not be counted.

## Quiz

1. How many subsequences, counted by positions and the empty one included, does a string of 7 letters have?
   - A) 28
   - B) 49
   - C) 128
   - D) 127
2. Which of these is a subsequence of `planet` but not a substring of it?
   - A) plan
   - B) net
   - C) pet
   - D) pen
3. How many times does `AB` occur as a subsequence of `AABB`?
   - A) 2
   - B) 3
   - C) 4
   - D) 6
4. How many different subsequences, the empty one included, does `aba` have?
   - A) 5
   - B) 6
   - C) 7
   - D) 8
5. The search for a subsequence with a given sum stops a branch as soon as its sum is over the target. For which numbers is that wrong?
   - A) zeros
   - B) negative numbers
   - C) equal numbers
   - D) numbers over 100
6. A list of 20 numbers has at least one odd number. How many of its subsequences, counted by positions and the empty one included, have an even sum?
   - A) 2²⁰
   - B) 2¹⁹
   - C) 2²⁰ − 1
   - D) 20 × 2¹⁹

<details>
<summary>Show Answer Key</summary>

1. **C**: 2⁷ = 128, each of the 7 letters staying or not. (28 is the number of substrings, 7 × 8 / 2.)
2. **C**: `pet` uses positions 0, 4 and 5, which are not neighbours. `plan` and `net` are substrings, and `pen` is not a subsequence (no `n` comes after the `e`).
3. **C**: each of the 2 `A`s pairs with each of the 2 `B`s: 4.
4. **C**: the counts are 1, 2 (a), 4 (b), then 2 × 4 − 1 = 7: the empty one, a, b, aa, ab, ba and aba.
5. **B**: a negative number can lower the sum again. Zeros and large numbers do not make the cut wrong.
6. **B**: one odd number pairs the subsequences, so half of 2²⁰ is even: 2¹⁹.

</details>

For more practice, take the full quiz set [Subsequences: matching, counting and sums](/practice/quiz/subsequences-matching-counting-and-sums/) (16 questions).

## Glossary

- **Subsequence:** what is left of a string or list after deleting none, some or all of its items, with the order of the rest unchanged.
- **Substring (subarray):** a subsequence whose items were neighbours; a run.
- **By positions:** counting each choice of which positions stay, so two choices that spell the same word count twice.
- **Different (distinct) subsequences:** the subsequences counted once for each word they spell.
- **First match:** the first position at which the next letter of the pattern turns up; taking it is never worse than taking a later one.
- **Carry forward:** keeping a count while walking along the text and using it at later positions.
- **Cut (pruning):** stopping a branch of a search because nothing below it can succeed.
- **Reachable sums:** the sums that some subsequence of a list can make; kept here as the 1 bits of one number.
- **Pseudo-polynomial:** a running time that is polynomial in the size of the numbers (such as the biggest sum), not in the number of their digits.
- **Pairing:** matching each subsequence with the one that differs in one chosen item, to show that exactly half have a property.

## Practice problems for this lecture

The problem map sets 7 problems for this lecture's day. Two are on the site from earlier lectures, four are new here, and the seventh is an objective question that the quiz set covers. Two more problems of our own are added:

| Problem | Level | |
|---|---|---|
| Special Subsequences "AG": count the pairs A then G, by carrying the A count | Beginner | [Solve it now](/practice/code/special-subsequences-ag/) |
| Sum the Difference: the sum of (largest − smallest) over every subsequence, by each number's share | Advanced | [Solve it now](/practice/code/sum-the-difference/) |
| Subsequence-Sum Problem: is there a subsequence with this sum? | Intermediate | [Solve it now](/practice/code/subsequence-sum-problem/) |
| Odd Even Subsequences: the longest subsequence that alternates between odd and even | Beginner | [Solve it now](/practice/code/odd-even-subsequences/) |
| SUBARRAY OR: the sum of the OR of every subarray | Intermediate | [Solve it now](/practice/code/subarray-or/) |
| Little Ponny and 2-Subsequence: the smallest subsequence of two letters | Beginner | [Solve it now](/practice/code/little-ponny-and-2-subsequence/) |
| Even Sum Subsequences (our own): the non-empty subsequences with an even sum, and with an odd sum | Beginner | [Solve it now](/practice/code/even-sum-subsequences/) |
| Distinct Subsequences (our own): the number of different non-empty subsequences of a string | Intermediate | [Solve it now](/practice/code/distinct-subsequences/) |
| Find subsequence: an objective question on finding and counting subsequences | Intermediate | [Take the quiz](/practice/quiz/subsequences-matching-counting-and-sums/) |

The tests check the answers, not the method. For the target sum, the large tests have 100 numbers, where the search with cuts cannot finish: use the bits. For the others, write the slow version first and check yours against it on small inputs. The earlier problem [Is Subsequence](/practice/code/is-subsequence/) is the walk of this lecture. For a practice quiz on matching, counting and sums, take [Subsequences: matching, counting and sums](/practice/quiz/subsequences-matching-counting-and-sums/) (16 questions).

## Go deeper on the site

- [Subsets](../09-subsets/README.md): the take-or-leave recursion, its 2ⁿ⁺¹ − 1 calls, and each item's share of all the subsets
- [Recursion 3](../08-recursion-3/README.md): recurrences and recursion trees, which count the calls of a search
- [Strings](../05-strings/README.md): letters, substrings and counting with a map
- [Prefix Sums and Carry Forward 1](../../02-problem-solving-foundations-1/08-prefix-sums-and-carry-forward-1/README.md): the carried count that counts pairs
- [Subarrays](../../02-problem-solving-foundations-1/07-subarrays/README.md): the other family of "all the pieces", and the n(n + 1) / 2 count
- [Bit Manipulation 2](../../02-problem-solving-foundations-1/03-bit-manipulation-2/README.md): shifts, masks and ORs
- [Problem Solving 1](../11-problem-solving-1/README.md): the next lecture
- The [problem map](/practice/problem-map/#lecture-26): this lecture's place in the program

## Further reading & sources

- [Subsequence](https://en.wikipedia.org/wiki/Subsequence) (Wikipedia) - the definition (delete some or no elements without changing the order of the rest), substrings as the consecutive case, the empty sequence, and common subsequences and the longest common subsequence.
- [Subset sum problem](https://en.wikipedia.org/wiki/Subset_sum_problem) (Wikipedia) - brute force over the subsets in O(2ⁿ · n), meet in the middle in about O(2ⁿ/²) with much more space, pseudo-polynomial dynamic programming, and NP-completeness.
- [Bitwise operations on integer types](https://docs.python.org/3/library/stdtypes.html#bitwise-operations-on-integer-types) (Python documentation) - integers have unlimited precision, and a left shift by n bits is the same as multiplication by 2ⁿ.
- [BigInt](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/BigInt) (MDN) - integers too big for an ordinary number, the shift and OR operators that work on them, and the rule that they cannot be mixed with ordinary numbers in an operation.

## Next
