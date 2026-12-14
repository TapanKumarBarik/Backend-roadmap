# Problem Solving 1

<!-- hero: method -->
**Track 03: Problem Solving Foundations 2 · Lecture 27 of 182 · Day 28** · Prerequisites: [Introduction to Hashing](../03-introduction-to-hashing/README.md) (lecture 19): keys, and counting with a map; [More Problems on Hashing](../04-more-problems-on-hashing/README.md) (lecture 20): windows that keep counts; [Strings](../05-strings/README.md) (lecture 21): letters, codes and substrings

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/03-problem-solving-foundations-2/11-problem-solving-1.pdf) (11 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Write the slowest version first, and say what it costs.** Asking about every pair of 50,000 words is 1,249,975,000 comparisons; the fast version is the one that stops asking.
> 2. **Anagrams share a signature.** Sorted letters (`listen` and `silent` both give `eilnst`) or letter counts: 50,000 words fall into 126 groups and hold 16,346,122 pairs of anagrams, and no pair is ever compared.
> 3. **A property of the counts can replace a search.** The letters of a string make b equal copies exactly when every letter count divides by b, which a check on 1,456 cases against trying every copy confirms.
> 4. **A window is one letter in and one letter out.** Counting the windows of b that are permutations of a takes 199,996 count updates for 100,000 letters, where comparing all 26 counts at every step takes 2,599,922 comparisons.
> 5. **Two positions beat deleting.** A read and a write position keep the even numbers in place, while removing inside the loop turns `[1, 3, 5, 2, 4]` into `[3, 2, 4]`.

## Roadmap

The last lectures taught tools: maps, sorting, windows, recursion. This one is about the habit of using them on a problem you have not seen. It takes five problems from the day's set and solves each in the same six steps: say the problem back with an example, write the slowest version that is obviously right, ask what it repeats, choose the structure that removes the repetition (a signature, a count, a window, a rank, a second position), write the fast version, and **test it against the slow one**. The fifth step is the one people skip and the sixth is the one that finds the bugs.

The problems are Anagrams, Replicating Substring, Permutations of A in B, Is Dictionary? and Odds Removed. Is Dictionary? is already on the site; the other four are new here, and one more, Anagram Pairs, is our own addition. The problem map gives a one-line description of each problem and not its statement, so the statements on the site are our own.

After this lecture you will be able to:

- follow the six steps on a problem you have not seen, and say what each step produced
- give every word a signature that its anagrams share, and use it to group words and to count pairs
- decide a question about rearranging letters from the letter counts alone
- count windows that are permutations of a string by changing two counts at each step
- compare words in a made-up alphabet by giving each letter a rank
- remove items from a list in place with a read position and a write position, and say why removing inside the loop skips items

> [!key] Solve a problem in six steps: an example by hand, the slowest obviously right version, what it repeats, a structure that removes the repetition, the fast version, and a test of the fast version against the slow one on many small inputs. Here the structures are a signature for anagrams, letter counts for rearranging into copies, a window with two count updates for permutations, a rank table for a made-up alphabet, and a read and write position for removing in place.

## A story: the word game

A word game has a list of 50,000 words, and under each word it wants to show the others that use exactly the same letters. (The game is made up, to show an idea.) The first version asks, for each pair of words, whether they are made of the same letters. That is 50,000 × 49,999 / 2 = 1,249,975,000 questions, each of which looks at letters. It works on the test list of twenty words, and it freezes on the real one.

The fix is not a faster comparison. It is a different question. Instead of asking whether this word is an anagram of that one, give every word a **label** that all its anagrams share, and then words with the same label are the answer. There is nothing left to compare. The rest of the lecture is five more places where changing the question, and not the speed of the answer, is what makes a problem easy.

## The six steps

1. **Say it back with an example.** Work a small case out by hand, and add one edge case: nothing at all, one item, all items equal.
2. **Write the slowest version that is obviously right.** Say what it costs in the size of the input.
3. **Ask what it repeats.** The same comparison, the same recount of a window, the same list rebuilt.
4. **Choose the structure that removes the repetition.** A label, a count, a window, a rank, a second position.
5. **Write the fast version.**
6. **Test it against the slow version** on many small inputs, from a generator you control, and then run it once on a big one. If they ever differ, one of them is wrong, and the small input shows which.

Each problem below ends with the check of the sixth step, and every example prints its result. The generator is the same in all of them: `x = (75 * x + 74) % 65537`, which gives the same numbers in Python and in JavaScript.

## Problem 1: Anagrams

**The problem.** Given a list of words, return the groups of positions of the words that are anagrams of each other. Wikipedia's article defines an anagram as a word or phrase formed by rearranging the letters of a different word or phrase, using all the original letters exactly once, and that is the meaning here: same letters, same number of times. The positions in a group go in increasing order, and the groups are ordered by their smallest position.

**By hand.** `listen`, `silent` and `enlist` are made of the same letters, so positions 0, 1 and 2 are a group. Edge cases: the empty string is made of no letters and is an anagram only of another empty string, and two copies of one word are anagrams of each other.

**Slow.** Take each word and compare it with every word after it: about n² / 2 comparisons, each of which sorts or counts letters.

**What repeats.** The same word is sorted again and again, once for every other word it is compared with. Sort it **once**, and keep the result as its **signature**: the letters in order. Two words are anagrams exactly when their signatures are equal, and a signature can be used as a key in a map. The map goes from a signature to the list of positions that have it. Python's dict and JavaScript's Map both remember the order in which keys were first inserted (their documentation says so), so the groups come out ordered by their first position without any sorting of their own.

````carousel

```python
# Group the words that are anagrams of each other, by their positions in
# the list. Two words are anagrams when they have the same letters the same
# number of times, so a word's signature is its letters in sorted order:
# equal signatures, same group. A dict keeps the groups in the order their
# first word appears.
def group_anagrams(words):
    groups = {}
    for i, word in enumerate(words):
        signature = "".join(sorted(word))
        groups.setdefault(signature, []).append(i)
    return list(groups.values())


# The slow way: compare every word with every word after it.
def slow_groups(words):
    n = len(words)
    done = [False] * n
    found = []
    for i in range(n):
        if not done[i]:
            same = [j for j in range(i, n)
                    if sorted(words[j]) == sorted(words[i])]
            for j in same:
                done[j] = True
            found.append(same)
    return found


def show(groups):
    return " ".join("[" + ",".join(map(str, g)) + "]" for g in groups)


words = ["listen", "silent", "enlist", "google", "gogole", "cat", "act",
         "tac", "dog", ""]
print("signature of listen:", "".join(sorted("listen")))
print("groups:", show(group_anagrams(words)))

# 300 small lists of short words over a, b, c, from a fixed generator.
x = 1
wrong = 0
for case in range(300):
    small = []
    for _ in range(1 + case % 8):
        word = ""
        for _ in range(x % 5):
            x = (75 * x + 74) % 65537
            word += "abc"[x % 3]
        x = (75 * x + 74) % 65537
        small.append(word)
    wrong += group_anagrams(small) != slow_groups(small)
print(f"300 lists against the slow way, {wrong} wrong")

# 50,000 words of 5 letters over a to e. The slow way would make
# 50,000 * 49,999 / 2 comparisons.
big = []
for _ in range(50000):
    word = ""
    for _ in range(5):
        x = (75 * x + 74) % 65537
        word += "abcde"[x % 5]
    big.append(word)
groups = group_anagrams(big)
print(f"{len(groups)} groups, the biggest has", max(map(len, groups)))
print(f"{50000 * 49999 // 2:,} comparisons avoided")
```

```text
signature of listen: eilnst
groups: [0,1,2] [3,4] [5,6,7] [8] [9]
300 lists against the slow way, 0 wrong
126 groups, the biggest has 1879
1,249,975,000 comparisons avoided
```

<!-- slide -->

```javascript
// Group the words that are anagrams of each other, by their positions in
// the list. Two words are anagrams when they have the same letters the same
// number of times, so a word's signature is its letters in sorted order:
// equal signatures, same group. A Map keeps the groups in the order the
// first word of each appears.
function groupAnagrams(words) {
  const groups = new Map();
  words.forEach((word, i) => {
    const signature = [...word].sort().join("");
    if (!groups.has(signature)) groups.set(signature, []);
    groups.get(signature).push(i);
  });
  return [...groups.values()];
}

// The slow way: compare every word with every word after it.
function slowGroups(words) {
  const n = words.length;
  const done = new Array(n).fill(false);
  const found = [];
  const key = (w) => [...w].sort().join("");
  for (let i = 0; i < n; i++) {
    if (done[i]) continue;
    const same = [];
    for (let j = i; j < n; j++) {
      if (key(words[j]) === key(words[i])) same.push(j);
    }
    for (const j of same) done[j] = true;
    found.push(same);
  }
  return found;
}

const show = (groups) => groups.map((g) => `[${g.join(",")}]`).join(" ");

const words = ["listen", "silent", "enlist", "google", "gogole", "cat",
  "act", "tac", "dog", ""];
console.log("signature of listen:", [..."listen"].sort().join(""));
console.log("groups:", show(groupAnagrams(words)));

// 300 small lists of short words over a, b, c, from a fixed generator.
let x = 1;
let wrong = 0;
for (let c = 0; c < 300; c++) {
  const small = [];
  for (let k = 0; k < 1 + (c % 8); k++) {
    let word = "";
    const length = x % 5;
    for (let m = 0; m < length; m++) {
      x = (75 * x + 74) % 65537;
      word += "abc"[x % 3];
    }
    x = (75 * x + 74) % 65537;
    small.push(word);
  }
  if (show(groupAnagrams(small)) !== show(slowGroups(small))) wrong++;
}
console.log(`300 lists against the slow way, ${wrong} wrong`);

// 50,000 words of 5 letters over a to e. The slow way would make
// 50,000 * 49,999 / 2 comparisons.
const big = [];
for (let i = 0; i < 50000; i++) {
  let word = "";
  for (let k = 0; k < 5; k++) {
    x = (75 * x + 74) % 65537;
    word += "abcde"[x % 5];
  }
  big.push(word);
}
const groups = groupAnagrams(big);
const sizes = groups.map((g) => g.length);
console.log(`${groups.length} groups, the biggest has`, Math.max(...sizes));
const pairs = (50000 * 49999) / 2;
console.log(`${pairs.toLocaleString("en-US")} comparisons avoided`);
```

```text
signature of listen: eilnst
groups: [0,1,2] [3,4] [5,6,7] [8] [9]
300 lists against the slow way, 0 wrong
126 groups, the biggest has 1879
1,249,975,000 comparisons avoided
```

````

The first line is a signature: `listen` becomes `eilnst`. The groups are what the problem asked for: `[0,1,2]`, `[3,4]`, `[5,6,7]`, `[8]`, and `[9]`, the empty string alone. The check is the third line: 300 small lists of short words over `a`, `b` and `c`, compared with the slow method that compares each word with every later word, and no difference. The last two lines are the big case: 50,000 words of 5 letters over `a` to `e` fall into 126 groups, which is the number of ways to choose 5 letters out of 5 kinds with repeats, C(9, 5) = 126, and the biggest group has 1,879 words. The slow method would have made 1,249,975,000 comparisons.

| | Slow | Signature |
|---|---|---|
| Work | n²/2 comparisons | one signature per word |
| A signature costs | | a sort, k log k for a word of k letters |
| Memory | none | the map: one entry per group |

**Another signature.** The sorted letters are one choice. The **letter counts** are another: for `listen`, one `e`, one `i`, one `l`, one `n`, one `s`, one `t`. Counting costs k instead of k log k and works for any alphabet size you can index. The last problem of this lecture uses it.

## Problem 2: Replicating Substring

**The problem.** Given a string `s` and a number `b`, can the letters of `s` be rearranged into `b` copies of one string `t`, written one after the other? You may rearrange as you like but must use every letter once.

**By hand.** `aabb` with `b = 2`: yes, `abab` is `ab` twice. `aabbb` with `b = 2`: the three `b` letters cannot be shared between two equal copies, so no.

**Slow.** Try every arrangement of the letters and check each: there are n! of them, hopeless for 100,000 letters. A little less slow: try every string `t` of length n / b and see whether `b` copies of it use the letters of `s`, which is at most (number of kinds of letters) to the power n / b strings.

**What repeats, and the idea.** Nothing repeats; the trouble is that the question is about arrangements, while the answer depends on something that has no arrangement in it. If `s` is `b` copies of `t`, then each letter appears in `s` exactly `b` times as often as in `t`. So **every letter count of `s` is a multiple of `b`**. And the other way: if every count divides by `b`, let `t` hold each letter count / b times; then `b` copies of `t` use exactly the letters of `s`. So the answer is "every count divides by `b`", and the order of the letters in `s` plays no part.

````carousel

```python
from itertools import product


# Can the letters of s be rearranged into b copies of one string t? If s is
# b copies of t, every letter appears b times as often in s as in t, so
# every count divides by b. And when every count divides by b, t takes each
# letter count // b times, and b copies of t use up s exactly.
def count_letters(s):
    counts = {}
    for ch in s:
        counts[ch] = counts.get(ch, 0) + 1
    return counts


def can_replicate(s, b):
    return all(c % b == 0 for c in count_letters(s).values())


# The string t itself, when there is one.
def build(s, b):
    counts = count_letters(s)
    return "".join(ch * (counts[ch] // b) for ch in sorted(counts))


for s, b in [("aabb", 2), ("aabbb", 2), ("abcabc", 2), ("abcabc", 3),
             ("aaaaaa", 3), ("ab", 1), ("ab", 3)]:
    if can_replicate(s, b):
        t = build(s, b)
        print(s, b, "yes:", t, "x", b, "=", t * b)
    else:
        print(s, b, "no")


# The slow way: try every string t of the right length.
def by_trying_every_t(s, b):
    n = len(s)
    if n % b:
        return False
    letters = sorted(set(s))
    return any(sorted(t * b) == sorted(s)
               for t in map("".join, product(letters, repeat=n // b)))


cases = 0
wrong = 0
for size in range(6):
    for letters in product("abc", repeat=size):
        s = "".join(letters)
        for b in range(1, 5):
            cases += 1
            wrong += can_replicate(s, b) != by_trying_every_t(s, b)
print(f"{cases:,} cases against trying every t, {wrong} wrong")

# 100,000 letters, where there are 100,000! rearrangements to try.
big = "ab" * 50000
print([b for b in [2, 3, 4, 5, 6, 50000, 100000] if can_replicate(big, b)])
```

```text
aabb 2 yes: ab x 2 = abab
aabbb 2 no
abcabc 2 yes: abc x 2 = abcabc
abcabc 3 no
aaaaaa 3 yes: aa x 3 = aaaaaa
ab 1 yes: ab x 1 = ab
ab 3 no
1,456 cases against trying every t, 0 wrong
[2, 4, 5, 50000]
```

<!-- slide -->

```javascript
// Can the letters of s be rearranged into b copies of one string t? If s is
// b copies of t, every letter appears b times as often in s as in t, so
// every count divides by b. And when every count divides by b, t takes each
// letter count / b times, and b copies of t use up s exactly.
function countLetters(s) {
  const counts = new Map();
  for (const ch of s) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  return counts;
}

const canReplicate = (s, b) =>
  [...countLetters(s).values()].every((c) => c % b === 0);

// The string t itself, when there is one.
function build(s, b) {
  const counts = countLetters(s);
  return [...counts.keys()].sort()
    .map((ch) => ch.repeat(counts.get(ch) / b)).join("");
}

const examples = [["aabb", 2], ["aabbb", 2], ["abcabc", 2], ["abcabc", 3],
  ["aaaaaa", 3], ["ab", 1], ["ab", 3]];
for (const [s, b] of examples) {
  if (canReplicate(s, b)) {
    const t = build(s, b);
    console.log(s, b, "yes:", t, "x", b, "=", t.repeat(b));
  } else {
    console.log(s, b, "no");
  }
}

// The slow way: try every string t of the right length.
function everyWord(letters, length) {
  let level = [""];
  for (let k = 0; k < length; k++) {
    level = level.flatMap((w) => letters.map((ch) => w + ch));
  }
  return level;
}

const sortedLetters = (s) => [...s].sort().join("");

function byTryingEveryT(s, b) {
  if (s.length % b) return false;
  const letters = [...new Set(s)].sort();
  return everyWord(letters, s.length / b)
    .some((t) => sortedLetters(t.repeat(b)) === sortedLetters(s));
}

let cases = 0;
let wrong = 0;
for (let size = 0; size < 6; size++) {
  for (const s of everyWord(["a", "b", "c"], size)) {
    for (let b = 1; b <= 4; b++) {
      cases++;
      if (canReplicate(s, b) !== byTryingEveryT(s, b)) wrong++;
    }
  }
}
const shown = cases.toLocaleString("en-US");
console.log(`${shown} cases against trying every t, ${wrong} wrong`);

// 100,000 letters, where there are 100,000! rearrangements to try.
const big = "ab".repeat(50000);
const tried = [2, 3, 4, 5, 6, 50000, 100000];
const works = tried.filter((b) => canReplicate(big, b));
console.log("[" + works.join(", ") + "]");
```

```text
aabb 2 yes: ab x 2 = abab
aabbb 2 no
abcabc 2 yes: abc x 2 = abcabc
abcabc 3 no
aaaaaa 3 yes: aa x 3 = aaaaaa
ab 1 yes: ab x 1 = ab
ab 3 no
1,456 cases against trying every t, 0 wrong
[2, 4, 5, 50000]
```

````

The first seven lines are the rule at work, with the string `t` built when there is one: `aabb` gives `ab` twice, and `abcabc` with `b = 3` is no, although its length 6 divides by 3, because each letter appears twice and two does not divide by three. That is the trap of checking only the length. The check is the next line: all 1,456 cases of a string over `a`, `b` and `c` of up to 5 letters with `b` from 1 to 4, compared with trying every `t`, and no difference. The last line is where trying is impossible: a string of 100,000 letters, `ab` written 50,000 times, can be rearranged into 2, 4, 5 and 50,000 copies, but not into 3, 6 or 100,000, because 50,000 divides by the first four and not by the last three.

## Problem 3: Permutations of A in B

**The problem.** Count the substrings of `b` that are permutations of `a`: the windows of the length of `a` that have the same letters, the same number of times. Substrings are counted by position, so `a` in `aa` makes two windows.

**By hand.** For `a = abc` and `b = abcbacabc` the windows of length 3 are `abc`, `bcb`, `cba`, `bac`, `aca`, `cab`, `abc`, and all but `bcb` and `aca` are permutations: 5.

**Slow.** Sort every window and compare it with the sorted `a`: n windows, each a sort of k letters.

**What repeats.** Two neighbouring windows share all their letters but two: one letter comes in on the right and one goes out on the left. Sorting or counting the whole window again redoes the work for the k − 1 letters that did not change. Keep the **counts** of the letters in the window, and change two of them at each step. That is the window of More Problems on Hashing.

<!-- play: window-counts -->
````carousel

```python
# Count the substrings of b that are permutations of a: the windows of
# length len(a) with the same letters, the same number of times, as a.
# First the slow way, which sorts every window.
def by_sorting(a, b):
    k = len(a)
    return sum(sorted(b[i:i + k]) == sorted(a)
               for i in range(len(b) - k + 1))


# Keep the counts of the letters in the window: one letter comes in, one
# goes out, and the 26 counts are compared with the counts of a.
def by_counts(a, b):
    k = len(a)
    need = [0] * 26
    have = [0] * 26
    for ch in a:
        need[ord(ch) - 97] += 1
    total = 0
    for i, ch in enumerate(b):
        have[ord(ch) - 97] += 1
        if i >= k:
            have[ord(b[i - k]) - 97] -= 1
        if i >= k - 1 and have == need:
            total += 1
    return total


# Do not compare all 26: keep `matches`, how many letters have the right
# count, and change it only for the two letters that move.
def by_matches(a, b):
    k = len(a)
    need = [0] * 26
    have = [0] * 26
    for ch in a:
        need[ord(ch) - 97] += 1
    matches = need.count(0)           # the letters with no count are right
    total = 0
    for i, ch in enumerate(b):
        moves = [(ord(ch) - 97, 1)]
        if i >= k:
            moves.append((ord(b[i - k]) - 97, -1))
        for c, delta in moves:
            matches -= have[c] == need[c]
            have[c] += delta
            matches += have[c] == need[c]
        if i >= k - 1 and matches == 26:
            total += 1
    return total


a, b = "abc", "abcbacabc"
windows = [b[i:i + 3] for i in range(len(b) - 2)]
print(" ".join(w + (" yes" if sorted(w) == sorted(a) else " no")
               for w in windows))
print(by_sorting(a, b), by_counts(a, b), by_matches(a, b))

# 300 small cases from a fixed generator, all three against each other.
x = 1
wrong = 0
for case in range(300):
    size = 1 + case % 4
    pattern = ""
    for _ in range(size):
        x = (75 * x + 74) % 65537
        pattern += "abc"[x % 3]
    text = ""
    for _ in range(case % 13):
        x = (75 * x + 74) % 65537
        text += "abc"[x % 3]
    first = by_sorting(pattern, text)
    wrong += first != by_counts(pattern, text)
    wrong += first != by_matches(pattern, text)
print(f"300 cases, three methods, {wrong} different")

# 100,000 letters: how much work each of the two fast ways does.
n, k = 100000, 4
text = ""
for _ in range(n):
    x = (75 * x + 74) % 65537
    text += "abcd"[x % 4]
print(by_counts("abca", text), by_matches("abca", text))
windows = n - k + 1
print(f"{26 * windows:,} count comparisons against {n + n - k:,} updates")
```

```text
abc yes bcb no cba yes bac yes aca no cab yes abc yes
5 5 5
300 cases, three methods, 0 different
4825 4825
2,599,922 count comparisons against 199,996 updates
```

<!-- slide -->

```javascript
// Count the substrings of b that are permutations of a: the windows of
// length a.length with the same letters, the same number of times, as a.
// First the slow way, which sorts every window.
const sorted = (s) => [...s].sort().join("");

function bySorting(a, b) {
  let total = 0;
  for (let i = 0; i + a.length <= b.length; i++) {
    if (sorted(b.slice(i, i + a.length)) === sorted(a)) total++;
  }
  return total;
}

const code = (ch) => ch.charCodeAt(0) - 97;

// Keep the counts of the letters in the window: one letter comes in, one
// goes out, and the 26 counts are compared with the counts of a.
function byCounts(a, b) {
  const k = a.length;
  const need = new Array(26).fill(0);
  const have = new Array(26).fill(0);
  for (const ch of a) need[code(ch)]++;
  let total = 0;
  for (let i = 0; i < b.length; i++) {
    have[code(b[i])]++;
    if (i >= k) have[code(b[i - k])]--;
    if (i >= k - 1 && have.every((c, j) => c === need[j])) total++;
  }
  return total;
}

// Do not compare all 26: keep `matches`, how many letters have the right
// count, and change it only for the two letters that move.
function byMatches(a, b) {
  const k = a.length;
  const need = new Array(26).fill(0);
  const have = new Array(26).fill(0);
  for (const ch of a) need[code(ch)]++;
  let matches = need.filter((c) => c === 0).length;
  let total = 0;
  for (let i = 0; i < b.length; i++) {
    const moves = [[code(b[i]), 1]];
    if (i >= k) moves.push([code(b[i - k]), -1]);
    for (const [c, delta] of moves) {
      if (have[c] === need[c]) matches--;
      have[c] += delta;
      if (have[c] === need[c]) matches++;
    }
    if (i >= k - 1 && matches === 26) total++;
  }
  return total;
}

const a = "abc";
const b = "abcbacabc";
const windows = [];
for (let i = 0; i + 3 <= b.length; i++) windows.push(b.slice(i, i + 3));
const verdict = (w) => w + (sorted(w) === sorted(a) ? " yes" : " no");
console.log(windows.map(verdict).join(" "));
console.log(bySorting(a, b), byCounts(a, b), byMatches(a, b));

// 300 small cases from a fixed generator, all three against each other.
let x = 1;
let wrong = 0;
for (let c = 0; c < 300; c++) {
  const size = 1 + (c % 4);
  let pattern = "";
  for (let i = 0; i < size; i++) {
    x = (75 * x + 74) % 65537;
    pattern += "abc"[x % 3];
  }
  let text = "";
  for (let i = 0; i < c % 13; i++) {
    x = (75 * x + 74) % 65537;
    text += "abc"[x % 3];
  }
  const first = bySorting(pattern, text);
  if (first !== byCounts(pattern, text)) wrong++;
  if (first !== byMatches(pattern, text)) wrong++;
}
console.log(`300 cases, three methods, ${wrong} different`);

// 100,000 letters: how much work each of the two fast ways does.
const n = 100000;
const k = 4;
const letters = [];
for (let i = 0; i < n; i++) {
  x = (75 * x + 74) % 65537;
  letters.push("abcd"[x % 4]);
}
const text = letters.join("");
console.log(byCounts("abca", text), byMatches("abca", text));
const count = n - k + 1;
const fmt = (v) => v.toLocaleString("en-US");
const compared = fmt(26 * count);
const updates = fmt(n + n - k);
console.log(`${compared} count comparisons against ${updates} updates`);
```

```text
abc yes bcb no cba yes bac yes aca no cab yes abc yes
5 5 5
300 cases, three methods, 0 different
4825 4825
2,599,922 count comparisons against 199,996 updates
```

````

The first line marks each window yes or no, and the second shows the three methods agreeing on 5. The method **by counts** keeps 26 counts and compares the whole array with the counts of `a` at every full window. The method **by matches** goes one step further: it keeps `matches`, the number of letters whose count is right, and when a letter comes in or goes out it only looks at that one letter: if its count was right it is about to change, so `matches` goes down, and if it is right after the change, `matches` goes up. A window counts when `matches` is 26, and nothing is compared at all. The check is the third line: 300 small cases against each other, and no difference. The last two lines are for 100,000 letters: both fast methods find the same 4,825 windows, and comparing 26 counts at each of the 99,997 windows costs 2,599,922 comparisons, while the updates cost 199,996. Sorting each window would be far more.

**The traps.** The window has to be the length of `a`, so the letter at position `i − k` leaves when position `i` comes in. Comparing before the window is full looks harmless (the counts cannot be equal yet) but it hides off-by-one mistakes elsewhere. And comparing which letters appear without how often finds `ab` in `aabb`, which is wrong.

## Problem 4: Is Dictionary?

**The problem** (already on the site). Given words and an alphabet in a made-up order, are the words in dictionary order for that alphabet? The first letter that differs between two words decides, and a word that is the start of another comes first.

**By hand.** With the alphabet `hlabcdefgijkmnopqrstuvwxyz`, `hello` comes before `leetcode` because `h` is the first letter of the alphabet. With `worldabcefghijkmnpqstuvxyz`, `word` comes **after** `world`: they agree until the fourth letter, where `d` is later in this alphabet than `l`, so `word, world, row` is not in order.

**Slow.** There is hardly a slower way worth writing: it is enough to compare **neighbours**, because order is transitive, so a list is in order exactly when each word is not after the next. Comparing every pair would be n² for nothing.

**The structure.** Give each letter its **rank** in the alphabet, so that comparing letters is comparing numbers, and compare two words letter by letter: the first place where the ranks differ decides. If one word ends first, it is the prefix and comes first, which is why `apple` followed by `app` is **not** in order. For the check, there is a neat reference that uses no comparison of ours: rename every letter to the letter of the usual alphabet with the same rank, and compare the renamed words with the language's own comparison.

````carousel

```python
# Are the words in dictionary order for a custom alphabet? Give each letter
# its rank in the alphabet. It is enough to compare each word with the next
# one: the first letter that differs decides, and if one word is the start
# of the other, the shorter one comes first.
def may_come_before(a, b, rank):
    for x, y in zip(a, b):
        if rank[x] != rank[y]:
            return rank[x] < rank[y]
    return len(a) <= len(b)


def is_sorted(words, order):
    rank = {ch: i for i, ch in enumerate(order)}
    return all(may_come_before(words[i], words[i + 1], rank)
               for i in range(len(words) - 1))


def yes(flag):
    return "yes" if flag else "no"


normal = "abcdefghijklmnopqrstuvwxyz"
cases = [(["hello", "leetcode"], "hlabcdefgijkmnopqrstuvwxyz"),
         (["word", "world", "row"], "worldabcefghijkmnpqstuvxyz"),
         (["apple", "app"], normal), (["app", "apple"], normal),
         (["a", "a"], normal), (["b"], normal), ([], normal)]
for words, order in cases:
    print(", ".join(words) or "(none)", "->", yes(is_sorted(words, order)))


# The reference: rename every letter to the letter of the normal alphabet
# with the same rank, and compare the words as usual.
def renamed(word, order):
    return "".join(normal[order.index(ch)] for ch in word)


x = 1
wrong = 0
sorted_count = 0
orders = ["abc", "acb", "bac", "bca", "cab", "cba"]
for case in range(300):
    x = (75 * x + 74) % 65537
    order = orders[x % 6]
    words = []
    for _ in range(1 + case % 5):
        word = ""
        for _ in range(x % 4):
            x = (75 * x + 74) % 65537
            word += "abc"[x % 3]
        x = (75 * x + 74) % 65537
        words.append(word)
    if case % 2:
        words.sort(key=lambda w: renamed(w, order))
    expected = all(renamed(words[i], order) <= renamed(words[i + 1], order)
                   for i in range(len(words) - 1))
    wrong += is_sorted(words, order) != expected
    sorted_count += expected
print(f"300 lists, {wrong} wrong ({sorted_count} sorted, "
      f"{300 - sorted_count} not)")
```

```text
hello, leetcode -> yes
word, world, row -> no
apple, app -> no
app, apple -> yes
a, a -> yes
b -> yes
(none) -> yes
300 lists, 0 wrong (205 sorted, 95 not)
```

<!-- slide -->

```javascript
// Are the words in dictionary order for a custom alphabet? Give each letter
// its rank in the alphabet. It is enough to compare each word with the next
// one: the first letter that differs decides, and if one word is the start
// of the other, the shorter one comes first.
function mayComeBefore(a, b, rank) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (rank[a[i]] !== rank[b[i]]) return rank[a[i]] < rank[b[i]];
  }
  return a.length <= b.length;
}

function isSorted(words, order) {
  const rank = {};
  [...order].forEach((ch, i) => { rank[ch] = i; });
  return words.every((w, i) => i === words.length - 1
    || mayComeBefore(w, words[i + 1], rank));
}

const yes = (flag) => (flag ? "yes" : "no");

const normal = "abcdefghijklmnopqrstuvwxyz";
const cases = [[["hello", "leetcode"], "hlabcdefgijkmnopqrstuvwxyz"],
  [["word", "world", "row"], "worldabcefghijkmnpqstuvxyz"],
  [["apple", "app"], normal], [["app", "apple"], normal],
  [["a", "a"], normal], [["b"], normal], [[], normal]];
for (const [words, order] of cases) {
  const answer = yes(isSorted(words, order));
  console.log(words.join(", ") || "(none)", "->", answer);
}

// The reference: rename every letter to the letter of the normal alphabet
// with the same rank, and compare the words as usual.
const renamed = (word, order) =>
  [...word].map((ch) => normal[order.indexOf(ch)]).join("");

let x = 1;
let wrong = 0;
let sortedCount = 0;
const orders = ["abc", "acb", "bac", "bca", "cab", "cba"];
for (let c = 0; c < 300; c++) {
  x = (75 * x + 74) % 65537;
  const order = orders[x % 6];
  const words = [];
  for (let k = 0; k < 1 + (c % 5); k++) {
    let word = "";
    const length = x % 4;
    for (let m = 0; m < length; m++) {
      x = (75 * x + 74) % 65537;
      word += "abc"[x % 3];
    }
    x = (75 * x + 74) % 65537;
    words.push(word);
  }
  if (c % 2) {
    words.sort((p, q) => {
      const [kp, kq] = [renamed(p, order), renamed(q, order)];
      return kp < kq ? -1 : kp > kq ? 1 : 0;
    });
  }
  const expected = words.every((w, i) => i === words.length - 1
    || renamed(w, order) <= renamed(words[i + 1], order));
  if (isSorted(words, order) !== expected) wrong++;
  if (expected) sortedCount++;
}
console.log(`300 lists, ${wrong} wrong (${sortedCount} sorted, `
  + `${300 - sortedCount} not)`);
```

```text
hello, leetcode -> yes
word, world, row -> no
apple, app -> no
app, apple -> yes
a, a -> yes
b -> yes
(none) -> yes
300 lists, 0 wrong (205 sorted, 95 not)
```

````

The first lines are the rules at work, including the one-word list and the empty list, which are in order. The prefix trap is on the third and fourth lines: `apple, app` is no and `app, apple` is yes. The check is the last line: 300 lists with a made-up alphabet each, half of them sorted by the reference so that both answers occur (205 are in order and 95 are not), and no difference from the neighbour comparison.

## Problem 5: Odds Removed

**The problem.** Remove the odd numbers from a list **in place**, so that the even numbers are at the front in their original order, and say how many there are. What is left after them does not matter, and no second list may be made.

**By hand.** For `[4, 7, 2, 9, 9, 6, 1, 8]` the even numbers are 4, 2, 6 and 8, so the answer is 4 and the first four places become `4 2 6 8`.

**The tempting version.** Loop over the list and remove each odd number. It looks right and it is wrong. When an item is removed the ones after it slide one place left, and the loop, which is counting places, moves on to the next place and **skips** the number that slid into the one it just left. Python's tutorial says as much: code that modifies a collection while iterating over that same collection can be tricky to get right, and it is usually more straightforward to loop over a copy or to create a new collection. The program shows it on `[1, 3, 5, 2, 4]`.

**The structure.** Use two positions. `read` visits every number. `write` is the place where the next number that stays must go. A number that stays is copied to `a[write]` and `write` moves on; a number that goes is simply not copied. `write` is never ahead of `read`, so the copy never overwrites a number that has not been looked at yet.

````carousel

```python
# Remove the odd numbers from a list without making a second list. Keep two
# positions: `read` looks at every number, and `write` is where the next
# number that stays goes. At the end the first `write` places hold the even
# numbers in their old order; what is left after them does not matter.
def remove_odds(a):
    write = 0
    for read in range(len(a)):
        if a[read] % 2 == 0:
            a[write] = a[read]
            write += 1
    return write


numbers = [4, 7, 2, 9, 9, 6, 1, 8]
print("before:", *numbers)
kept = remove_odds(numbers)
print("kept", kept, "numbers:", *numbers[:kept], " (the whole list now:",
      *numbers, ")")

# The tempting way, which is wrong: remove while looping over the list.
# After a number is removed, the next one slides into its place, and the
# loop moves on past it.
tempting = [1, 3, 5, 2, 4]
for number in tempting:
    if number % 2:
        tempting.remove(number)
print("removing inside the loop:", *tempting)

# 500 lists from a fixed generator, against the list of the even numbers.
x = 1
wrong = 0
for case in range(500):
    numbers = []
    for _ in range(case % 12):
        x = (75 * x + 74) % 65537
        numbers.append(x % 41 - 20)
    expected = [v for v in numbers if v % 2 == 0]
    kept = remove_odds(numbers)
    wrong += numbers[:kept] != expected
print(f"500 lists against a second list, {wrong} wrong")

big = list(range(1, 200001))
kept = remove_odds(big)
print(kept, big[0], big[kept - 1])
```

```text
before: 4 7 2 9 9 6 1 8
kept 4 numbers: 4 2 6 8  (the whole list now: 4 2 6 8 9 6 1 8 )
removing inside the loop: 3 2 4
500 lists against a second list, 0 wrong
100000 2 200000
```

<!-- slide -->

```javascript
// Remove the odd numbers from a list without making a second list. Keep two
// positions: `read` looks at every number, and `write` is where the next
// number that stays goes. At the end the first `write` places hold the even
// numbers in their old order; what is left after them does not matter.
function removeOdds(a) {
  let write = 0;
  for (let read = 0; read < a.length; read++) {
    if (a[read] % 2 === 0) {
      a[write] = a[read];
      write++;
    }
  }
  return write;
}

const numbers = [4, 7, 2, 9, 9, 6, 1, 8];
console.log("before:", ...numbers);
let kept = removeOdds(numbers);
console.log("kept", kept, "numbers:", ...numbers.slice(0, kept),
  " (the whole list now:", ...numbers, ")");

// The tempting way, which is wrong: remove while looping over the list.
// After a number is removed, the next one slides into its place, and the
// loop moves on past it.
const tempting = [1, 3, 5, 2, 4];
for (const number of tempting) {
  if (number % 2) tempting.splice(tempting.indexOf(number), 1);
}
console.log("removing inside the loop:", ...tempting);

// 500 lists from a fixed generator, against the list of the even numbers.
let x = 1;
let wrong = 0;
for (let c = 0; c < 500; c++) {
  const list = [];
  for (let i = 0; i < c % 12; i++) {
    x = (75 * x + 74) % 65537;
    list.push((x % 41) - 20);
  }
  const expected = list.filter((v) => v % 2 === 0);
  kept = removeOdds(list);
  if (list.slice(0, kept).join() !== expected.join()) wrong++;
}
console.log(`500 lists against a second list, ${wrong} wrong`);

const big = Array.from({ length: 200000 }, (_, i) => i + 1);
kept = removeOdds(big);
console.log(kept, big[0], big[kept - 1]);
```

```text
before: 4 7 2 9 9 6 1 8
kept 4 numbers: 4 2 6 8  (the whole list now: 4 2 6 8 9 6 1 8 )
removing inside the loop: 3 2 4
500 lists against a second list, 0 wrong
100000 2 200000
```

````

The first lines show the rule: from `4 7 2 9 9 6 1 8` to `kept 4 numbers: 4 2 6 8`, with the whole list afterwards `4 2 6 8 9 6 1 8`: the first four places are the answer and the rest is what the copying left behind, which is why the problem says it does not matter. The third line is the tempting loop, and it prints `3 2 4`: it removed the 1, skipped the 3, removed the 5, and left the 3 in. The check is the fourth line: 500 small lists with negative numbers against a list of the even numbers built the easy way, and no difference. The last line runs 200,000 numbers.

**Even and odd with negative numbers.** Testing `x % 2 == 0` is right in both languages: in Python `-3 % 2` is 1 and in JavaScript it is −1, and in both `-4 % 2` is zero, so "equals 0" is the test that works, and "equals 1" is not.

## Problem 6: Anagram Pairs

This one is our own addition. **How many pairs of words, at positions i < j, are anagrams of each other?** The signature of Problem 1 answers it without listing the groups. A group of g words has g × (g − 1) / 2 pairs: each of the g words pairs with the other g − 1, and every pair has been counted twice. So count the words for each signature and add up g × (g − 1) / 2.

````carousel

```python
# How many pairs of words (i < j) are anagrams of each other? Count the
# words with each signature: a group of g words makes g * (g - 1) / 2
# pairs. This time the signature is the letter counts, written as "e1i1",
# which costs one pass over the word instead of a sort.
def signature(word):
    counts = [0] * 26
    for ch in word:
        counts[ord(ch) - 97] += 1
    return "".join(chr(97 + i) + str(c) for i, c in enumerate(counts) if c)


def anagram_pairs(words):
    sizes = {}
    for word in words:
        key = signature(word)
        sizes[key] = sizes.get(key, 0) + 1
    return sum(g * (g - 1) // 2 for g in sizes.values())


# The slow way: ask about every pair.
def slow_pairs(words):
    return sum(sorted(words[i]) == sorted(words[j])
               for i in range(len(words)) for j in range(i + 1, len(words)))


words = ["listen", "silent", "enlist", "google", "gogole", "cat", "act",
         "tac", "dog", ""]
print("signature of listen:", signature("listen"))
print("signature of google:", signature("google"))
print("pairs:", anagram_pairs(words), "(3 + 1 + 3 from groups of 3, 2, 3)")

x = 1
wrong = 0
for case in range(300):
    small = []
    for _ in range(1 + case % 8):
        word = ""
        for _ in range(x % 5):
            x = (75 * x + 74) % 65537
            word += "abc"[x % 3]
        x = (75 * x + 74) % 65537
        small.append(word)
    wrong += anagram_pairs(small) != slow_pairs(small)
print(f"300 lists against asking every pair, {wrong} wrong")

# 50,000 words of 5 letters over a to e: 1,249,975,000 pairs to ask about.
big = []
for _ in range(50000):
    word = ""
    for _ in range(5):
        x = (75 * x + 74) % 65537
        word += "abcde"[x % 5]
    big.append(word)
print(f"{anagram_pairs(big):,} pairs of anagrams")
```

```text
signature of listen: e1i1l1n1s1t1
signature of google: e1g2l1o2
pairs: 7 (3 + 1 + 3 from groups of 3, 2, 3)
300 lists against asking every pair, 0 wrong
16,346,122 pairs of anagrams
```

<!-- slide -->

```javascript
// How many pairs of words (i < j) are anagrams of each other? Count the
// words with each signature: a group of g words makes g * (g - 1) / 2
// pairs. This time the signature is the letter counts, written as "e1i1",
// which costs one pass over the word instead of a sort.
function signature(word) {
  const counts = new Array(26).fill(0);
  for (const ch of word) counts[ch.charCodeAt(0) - 97]++;
  return counts
    .map((c, i) => (c ? String.fromCharCode(97 + i) + c : ""))
    .join("");
}

function anagramPairs(words) {
  const sizes = new Map();
  for (const word of words) {
    const key = signature(word);
    sizes.set(key, (sizes.get(key) ?? 0) + 1);
  }
  let total = 0;
  for (const g of sizes.values()) total += (g * (g - 1)) / 2;
  return total;
}

// The slow way: ask about every pair.
function slowPairs(words) {
  const key = (w) => [...w].sort().join("");
  let total = 0;
  for (let i = 0; i < words.length; i++) {
    for (let j = i + 1; j < words.length; j++) {
      if (key(words[i]) === key(words[j])) total++;
    }
  }
  return total;
}

const words = ["listen", "silent", "enlist", "google", "gogole", "cat",
  "act", "tac", "dog", ""];
console.log("signature of listen:", signature("listen"));
console.log("signature of google:", signature("google"));
const pairs = anagramPairs(words);
console.log("pairs:", pairs, "(3 + 1 + 3 from groups of 3, 2, 3)");

let x = 1;
let wrong = 0;
for (let c = 0; c < 300; c++) {
  const small = [];
  for (let k = 0; k < 1 + (c % 8); k++) {
    let word = "";
    const length = x % 5;
    for (let m = 0; m < length; m++) {
      x = (75 * x + 74) % 65537;
      word += "abc"[x % 3];
    }
    x = (75 * x + 74) % 65537;
    small.push(word);
  }
  if (anagramPairs(small) !== slowPairs(small)) wrong++;
}
console.log(`300 lists against asking every pair, ${wrong} wrong`);

// 50,000 words of 5 letters over a to e: 1,249,975,000 pairs to ask about.
const big = [];
for (let i = 0; i < 50000; i++) {
  let word = "";
  for (let k = 0; k < 5; k++) {
    x = (75 * x + 74) % 65537;
    word += "abcde"[x % 5];
  }
  big.push(word);
}
const total = anagramPairs(big).toLocaleString("en-US");
console.log(`${total} pairs of anagrams`);
```

```text
signature of listen: e1i1l1n1s1t1
signature of google: e1g2l1o2
pairs: 7 (3 + 1 + 3 from groups of 3, 2, 3)
300 lists against asking every pair, 0 wrong
16,346,122 pairs of anagrams
```

````

This time the signature is the letter counts, written as the letter followed by its count: `e1i1l1n1s1t1` for `listen` and `e1g2l1o2` for `google`. For the ten words the groups have 3, 2, 3, 1 and 1 words, so the pairs are 3 + 1 + 3 = 7. The check is the fourth line, 300 lists against asking about every pair, and the last is the 50,000 words of Problem 1, which hold 16,346,122 pairs of anagrams, found in one pass without asking about a pair, among the 1,249,975,000 there are to ask about.

## Five tools, one habit

| Problem | What the slow version repeats | The structure | Cost |
|---|---|---|---|
| Anagrams | sorting a word for each comparison | signature in a map | one signature per word |
| Replicating Substring | trying arrangements | letter counts, divisible by b | O(n) |
| Permutations of A in B | recounting a window | two count updates per step | O(n), or O(26 n) with a comparison |
| Is Dictionary? | comparing every pair | a rank for each letter, neighbours only | O(total letters) |
| Odds Removed | shifting the list at each removal | a read and a write position | O(n), O(1) memory |
| Anagram Pairs | asking about each pair | counts of each signature, g(g − 1)/2 | O(total letters) |

The habit is the sixth step, and it is the same each time: a generator makes small inputs, the slow version answers, the fast one answers, and any difference is a bug in one of them. All six checks above passed, but they could have failed: a test that cannot fail tells you nothing.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| Anagram signature | The letters in order, or the letter counts | The set of letters: `ab` and `abb` would meet |
| Grouping words | A map from signature to positions | Comparing every pair |
| Rearranging into b copies | Every letter count divides by b | Only the length divides by b |
| A window of length k | The letter at i − k leaves when i comes in | A window of k + 1, or no one leaving |
| Counting windows | Compare when the window is full | Comparing letters but not their counts |
| Comparing words in a made-up alphabet | Ranks, neighbours only, a shorter prefix first | `apple` before `app`, or comparing every pair |
| Removing from a list | A read and a write position | Removing inside a loop over the same list |
| Parity of negative numbers | `x % 2 == 0` for even | `x % 2 == 1` for odd in a language where it is −1 |
| Counting pairs in a group | g × (g − 1) / 2 | g × (g − 1), or g × g / 2 |
| A fast version you have not tested | A generator and a slow version | Trusting the examples |

## Cheat sheet

| When you see | Think |
|---|---|
| "Anagrams", "same letters" | signature: sorted letters or counts; a map from signature to a list |
| "Rearrange into k equal parts" | counts divisible by k |
| "Substrings that are permutations of a" | a window of the length of a, with two count updates, or the matches counter |
| "Sorted in a custom alphabet" | rank of each letter, neighbours, a prefix comes first |
| "Remove in place", "partition in place" | read and write positions |
| "Count pairs with a property" | count the members of each class, then g(g − 1)/2 |
| "My fast code passes the examples" | write the slow version and compare on small random inputs |

```mermaid
flowchart TD
  P["A problem you<br>have not seen"] --> E["Work an example<br>and an edge case"]
  E --> S["Write the slowest<br>obviously right version"]
  S --> R{"What does it<br>repeat?"}
  R -->|"the same comparison"| L["A signature or<br>a rank"]
  R -->|"a recount"| W["A window with<br>two updates"]
  R -->|"a shift or a copy"| T["Read and write<br>positions"]
  R -->|"a search over<br>arrangements"| C["A property of<br>the counts"]
  L --> F["Write the fast version"]
  W --> F
  T --> F
  C --> F
  F --> K["Test it against<br>the slow one"]
```

## Real-world examples

- **Grouping by a canonical form.** Giving every item a label that equivalent items share, and then looking items up by label, is how duplicates are found in many places: the same idea as the signature, with the label chosen to suit the data (a normalised address, a sorted list of tags).
- **Word games.** A helper that finds the words that can be made from a set of letters needs a way to compare multisets of letters, which is what the letter counts are.
- **Streams and logs.** Counting what happens in the last k events, by adding the new one and removing the oldest, is the window of Problem 3 without the letters.
- **Cleaning data in place.** Removing records that fail a check from a big array without allocating a second one is the read and write positions of Problem 5; C++'s `std::remove_if`, for one, is this operation.
- **Sorting with a made-up order.** Sorting text by a custom collation (a language's alphabet, or a business's own ordering) is done by mapping each letter to a rank and comparing ranks, as in Problem 4.

## Practice

### 1. Signatures

Write the sorted-letter signature of `stressed` and of `desserts`. Are they anagrams?

<details>
<summary>Answer</summary>

`stressed` sorted is `deerssst`, and `desserts` sorted is `deerssst`: the same, so they are **anagrams**. (The two words use d once, e twice, r once, s three times and t once.)

</details>

### 2. Group them

Group the positions of `["tea", "ate", "eat", "tan", "nat", "bat"]`.

<details>
<summary>Answer</summary>

`tea`, `ate` and `eat` share the signature `aet`, `tan` and `nat` share `ant`, and `bat` is alone: **[[0, 1, 2], [3, 4], [5]]**.

</details>

### 3. Copies

Can the letters of `aaabbbccc` be rearranged into 3 copies of one string? Can those of `aabbcc` be rearranged into 4?

<details>
<summary>Answer</summary>

`aaabbbccc`: each count is 3, which divides by 3: **yes**, `abc` written three times. `aabbcc`: each count is 2, which does not divide by 4: **no** (the length 6 does not divide by 4 either).

</details>

### 4. Windows

How many windows of `abbaab` are permutations of `ab`?

<details>
<summary>Answer</summary>

The windows of length 2 are `ab`, `bb`, `ba`, `aa` and `ab`. The permutations of `ab` are `ab` and `ba`, so the windows 1, 3 and 5 count: **3**.

</details>

### 5. Reverse order

For the alphabet `zyxwvutsrqponmlkjihgfedcba`, are `["zebra", "apple"]` in order? Are `["apple", "app"]` in order?

<details>
<summary>Answer</summary>

`zebra, apple`: `z` is the smallest letter of this alphabet and `a` the largest, so `zebra` comes first: **yes**. `apple, app`: the first three letters agree and `app` is the start of `apple`, so `app` must come first: **no**.

</details>

### 6. Two positions by hand

Run `remove_odds` on `[5, 8, 3, 6, 10, 1]`. What is returned, and what is the whole list afterwards?

<details>
<summary>Answer</summary>

`read` finds 5 (odd, skipped), 8 (copied to place 0), 3 (skipped), 6 (to place 1), 10 (to place 2), 1 (skipped). It returns **3**, and the whole list is **[8, 6, 10, 6, 10, 1]**: the first three places are the answer, and the rest is what is left behind.

</details>

### 7. Pairs

How many pairs of anagrams are there among `["rat", "tar", "art", "car", "arc", "rac", "cat"]`?

<details>
<summary>Answer</summary>

`rat`, `tar` and `art` are a group of 3: 3 × 2 / 2 = 3 pairs. `car`, `arc` and `rac` are another: 3 pairs. `cat` is alone. In all **6** pairs.

</details>

### 8. The cost of asking

How many pairs of words would the slow method compare for 1,000 words, and for 50,000?

<details>
<summary>Answer</summary>

1,000 × 999 / 2 = **499,500** for 1,000 words, and 50,000 × 49,999 / 2 = **1,249,975,000** for 50,000, which is about 2,500 times as many for 50 times as many words.

</details>

## Project: a problem-solving lab

1. Write a small tester that takes two functions and a generator of small inputs and reports the first input on which they differ. Use it on each of the six problems.
2. Solve **Find All Anagrams** (the start of every window that is a permutation) by changing the window method to record positions, and check it against sorting every window.
3. Make Replicating Substring return the string `t` itself, or `None`, and check that `t` written `b` times is a permutation of `s`.
4. A challenge: can the letters of a string be rearranged into a **palindrome**? Find the rule in the letter counts (how many counts may be odd?), then check it against trying every arrangement for strings of up to 7 letters.
5. Remove the duplicates from a **sorted** list in place with a read and a write position, and return the new length.
6. A challenge: make the signature a number: give each letter a different prime and use the product of the primes of the letters. Why does it fail for long words (think of the size of the number), and what does it get right?

## Interview questions

> [!interview] "Group the anagrams in a list of words."
> Give each word a signature that its anagrams share, its sorted letters or its letter counts, and keep a map from the signature to the list of words (or positions). One pass, O(total letters × log of the word length) with sorting or O(total letters) with counts. The sorted-letters signature is shorter to write, and the counts avoid the sort.

> [!interview] "Find all substrings of s that are anagrams of p."
> Keep the counts of the letters in a window of the length of p. Add the letter that comes in and remove the one that leaves, and compare with the counts of p, or keep the number of letters whose counts agree so that the comparison is constant. O(n) for a fixed alphabet.

> [!interview] "Can a string be rearranged into a palindrome?"
> Count the letters. A palindrome has at most one letter with an odd count (the middle one), so the answer is yes exactly when at most one count is odd. It never needs the arrangement.

> [!interview] "Remove all instances of a value from an array in place."
> Use a read and a write position: copy each element that is not the value to the write position and advance it, and return the write position. O(n) time, O(1) memory, and the order of the rest is kept. Removing inside a loop over the same array skips elements.

> [!interview] "Verify that words are sorted in an alien alphabet."
> Map each letter to its rank, and compare each word with the next: the first different letter decides, and if one word is a prefix of the other, the shorter must come first. Comparing neighbours is enough because order is transitive.

## Quiz

1. How many comparisons does asking about every pair of 1,000 words make?
   - A) 1,000
   - B) 499,500
   - C) 1,000,000
   - D) 999,000
2. Which of these is an anagram of `listen`?
   - A) silent
   - B) listed
   - C) tinsel
   - D) both A and C
3. A string has the letter counts a: 4, b: 6, c: 2. Into how many equal copies can its letters be rearranged, at most?
   - A) 2
   - B) 3
   - C) 4
   - D) 12
4. A window of the length k slides along a text. When the letter at position i comes in, which letter goes out?
   - A) the letter at position i − k
   - B) the letter at position i − k + 1
   - C) the letter at position i − 1
   - D) the first letter of the text
5. For the ordinary alphabet, which of these lists is **not** in dictionary order?
   - A) app, apple
   - B) apple, app
   - C) a, a
   - D) bat, bath
6. `remove_odds` runs on `[2, 3, 4, 5, 6]`. What does it return?
   - A) 2
   - B) 3
   - C) 5
   - D) 0

<details>
<summary>Show Answer Key</summary>

1. **B**: 1,000 × 999 / 2 = 499,500.
2. **D**: `silent` and `tinsel` both use e, i, l, n, s, t once each. `listed` has a `d`.
3. **A**: the counts 4, 6 and 2 are all divisible by 2 and the greatest number dividing all of them is 2.
4. **A**: the window holds the positions i − k + 1 to i, so the letter that just left is at i − k.
5. **B**: `app` is the start of `apple` and must come first.
6. **B**: the even numbers are 2, 4 and 6.

</details>

For more practice, take the full quiz set [Problem solving with signatures, counts and windows](/practice/quiz/problem-solving-signatures-counts-and-windows/) (16 questions).

## Glossary

- **Anagram:** a word formed by rearranging the letters of another, using all of them exactly once.
- **Signature:** a value that all the members of a class share and that nothing else has, such as the sorted letters of a word, used as a key.
- **Letter counts:** how many times each letter appears; a signature that costs one pass.
- **Brute force:** the slowest version that is obviously right, used to check a fast one.
- **Window:** a run of neighbouring items of a fixed length, moved along one item at a time.
- **Matches counter:** the number of letters whose count in the window equals the count wanted, changed only for the two letters that move.
- **Rank:** the place of a letter in an alphabet, so that comparing letters is comparing numbers.
- **Read and write positions:** two indexes into one list, one visiting every item and one marking where the next kept item goes.
- **In place:** changing the list itself, using a constant amount of extra memory.
- **Stress test:** running the fast and the slow version on many small generated inputs and comparing the answers.

## Practice problems for this lecture

The problem map sets 5 coding problems for this lecture's day. One is on the site, four are new here, and one more is our own addition:

| Problem | Level | |
|---|---|---|
| Anagrams: the groups of positions of words that are anagrams | Beginner | [Solve it now](/practice/code/anagrams/) |
| Replicating Substring: can the letters make b equal copies? | Beginner | [Solve it now](/practice/code/replicating-substring/) |
| Permutations of A in B: how many windows of B are permutations of A? | Intermediate | [Solve it now](/practice/code/permutations-of-a-in-b/) |
| Is Dictionary?: are the words in order for a made-up alphabet? | Beginner | [Solve it now](/practice/code/is-dictionary/) |
| Odds Removed: take the odd numbers out of a list in place | Beginner | [Solve it now](/practice/code/odds-removed/) |
| Anagram Pairs (our own): how many pairs of words are anagrams? | Intermediate | [Solve it now](/practice/code/anagram-pairs/) |

The tests check the answers, not the method, so write the slow version on the side and compare. Related problems from earlier lectures are [Group Anagrams](/practice/code/group-anagrams/), [Valid Anagram](/practice/code/valid-anagram/) and [Find All Anagrams in a String](/practice/code/find-all-anagrams/). For a practice quiz, take [Problem solving with signatures, counts and windows](/practice/quiz/problem-solving-signatures-counts-and-windows/) (16 questions).

## Go deeper on the site

- [Introduction to Hashing](../03-introduction-to-hashing/README.md): keys, and counting with a map
- [More Problems on Hashing](../04-more-problems-on-hashing/README.md): windows that keep counts
- [Strings](../05-strings/README.md): letters, codes and substrings
- [Problem Solving Session](../02-problem-solving-session/README.md): choosing an approach from the limits of a problem
- [Subsequences](../10-subsequences/README.md): checking a fast method against a listing of everything
- [Problem Solving 2](../12-problem-solving-2/README.md): the next lecture
- The [problem map](/practice/problem-map/#lecture-27): this lecture's place in the program

## Further reading & sources

- [Anagram](https://en.wikipedia.org/wiki/Anagram) (Wikipedia) - the definition: a word or phrase formed by rearranging the letters of a different word or phrase, using all the original letters exactly once.
- [Built-in types: mapping types, dict](https://docs.python.org/3/library/stdtypes.html#mapping-types-dict) (Python documentation) - dictionaries preserve insertion order (guaranteed since Python 3.7), and `setdefault`, which returns the value of a key or inserts a default for it.
- [Map](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map) (MDN) - a Map remembers the insertion order of its keys, and its keys can be of any type, unlike the keys of an object.
- [for statements](https://docs.python.org/3/tutorial/controlflow.html#for-statements) (Python tutorial) - code that modifies a collection while iterating over it can be tricky to get right: loop over a copy, or create a new collection.

## Next
