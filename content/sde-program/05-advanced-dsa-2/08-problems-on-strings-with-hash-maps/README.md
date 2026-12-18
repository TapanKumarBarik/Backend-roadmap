# Problems on Strings with Hash Maps

<!-- hero: strings -->
**Track 05: Advanced DSA 2 · Lecture 52 of 182 · Day 53** · Prerequisites: [More Problems on Hashing](../../03-problem-solving-foundations-2/04-more-problems-on-hashing/README.md) (lecture 20): a table as the state of a window; [Problem Solving 1](../../03-problem-solving-foundations-2/11-problem-solving-1/README.md) (lecture 27): letter counts and Permutations of A in B; [Two Pointers](../04-two-pointers/README.md) (lecture 48): two ends that only move forward

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/05-advanced-dsa-2/08-problems-on-strings-with-hash-maps.pdf) (8 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **A window and a table:** a window `[left, right]` of a string and a count of each letter in it. A letter comes in on the right, letters go on the left, and the table follows both: one pass, and every letter comes in once and goes out at most once, so about 2n moves.
> 2. **Longest Substring Without Repeat:** shrink while the new letter is there twice (15 moves for `abcabcbb`), or remember where each letter was last seen and jump. Trying every substring reads 1,353,400 letters for a text of 200, and 166,671,666,700,000 for 100,000.
> 3. **Window String (the shortest window with every needed letter):** `missing` counts the needed letters, repeats included, that the window has not got. Take letters in until `missing` is 0, note the window, then let letters go while it still holds everything. For 100,000 letters it makes 199,944 moves.
> 4. **Boring substring:** letters whose places in the alphabet are both even or both odd are never neighbours in the alphabet, so write each kind as a block; only the join can clash. 8 different letters have 40,320 arrangements to try, and the join test needs at most 13 × 13 pairs.
> 5. **One more counter:** the same window with a count of how many different letters it holds gives the longest run with at most k different letters, again in one pass.

## Roadmap

Lecture 27 counted the letters of **fixed-size** windows. Here the window can grow and shrink: the question is the **longest** window that follows a rule, or the **shortest** one. The state of the window is a table of counts, and every question about the window, "is a letter there twice?", "is anything missing?", "how many different letters?", is answered by a number that is updated when a letter comes in or goes out, not by looking at the window again. Each problem is taught the same way as before: **by hand**, then **the slow way** with its cost counted, then **one change at a time**, each version checked against the one before on random inputs.

The map lists four problems for this day. Three are on the site already: [Permutations of A in B](/practice/code/permutations-of-a-in-b/) was taught in lecture 27, [Window String](/practice/code/minimum-window-substring/) is the site's Minimum Window Substring, and [Longest Substring Without Repeat](/practice/code/longest-substring-without-repeating-characters/) is the site's Longest Substring Without Repeating Characters. They are taught here as ladders. The new one is [Boring substring](/practice/code/boring-substring/): the map gives a one-line description and not its statement, so ours is our own, and we add [Longest Substring With At Most K Different Letters](/practice/code/longest-substring-at-most-k-different/), which is the window of the lecture with one more counter.

After this lecture you will be able to:

- keep a window of a string with a table of counts, and say what is updated when a letter comes in and when it goes out
- write the longest window without a repeat with a table of counts, and with the last place of each letter, and say what the test `last[c] >= left` is for
- find the shortest window that holds every needed letter, repeats included, with a `missing` counter
- say why every window problem here takes O(n): the left end only moves forward
- decide whether letters can be rearranged with no two neighbours next to each other in the alphabet, by looking at the places of the letters

> [!key] A window over a string is kept with a table of counts, and the question about the window is kept as a **number** that changes by one when a letter comes in or goes out: a repeat (the count of the new letter is 2), the letters still missing, or the number of different letters. The right end takes a letter in, the left end lets letters go, and both only move forward, so the whole pass is O(n). A question about rearranging letters often depends only on **which** letters there are, not on how many, and then a set of at most 26 letters is enough.

## A puzzle: the bookshelf

You stand in front of a shelf of 40 books, and you have a list: "one novel, one atlas and one dictionary". You want the **shortest stretch of the shelf** that has all three. You put your left hand at the first book and slide your right hand along until the three kinds are between your hands. Now you note the width, and move your **left** hand one book to the right: if the stretch still has all three kinds, the shorter stretch is better; if not, you move your right hand again. You never move a hand back, and you never look at a stretch again, so you pass along the shelf once. That is the second problem of the day, and the first and the last are the same two hands.

## Longest Substring Without Repeat: a table of counts for the window

[Longest Substring Without Repeat](/practice/code/longest-substring-without-repeating-characters/): the length of the longest **substring** (neighbouring letters) in which every letter is different.

### By hand

What is the longest run of different letters in `pwwkew`?

<details>
<summary>Answer</summary>

**3**: `wke` (places 2 to 4). The runs `pw` (2) and `kew` (3, places 3 to 5) are not longer, and `pwke` is not a substring: the second `w` sits between the first `w` and the `k`.

</details>

### Step 1: the slow way

For every start and every end, build the run and ask whether its letters are all different.

````carousel

```python
# The longest run of letters that are all different. Slow: for every
# start and every end, build the run and test it. `looks` counts the
# letters that are read while testing.
def longest_slow(s):
    best = 0
    looks = 0
    for i in range(len(s)):
        for j in range(i, len(s)):
            run = s[i:j + 1]
            looks += len(run)
            if len(set(run)) == len(run):
                best = max(best, len(run))
    return best, looks


print(*longest_slow("abcabcbb"))
print(*longest_slow("abcdefghij" * 20))
```

```text
3 120
10 1353400
```

<!-- slide -->

```javascript
// The longest run of letters that are all different. Slow: for every
// start and every end, build the run and test it. `looks` counts the
// letters that are read while testing.
function longestSlow(s) {
  let best = 0;
  let looks = 0;
  for (let i = 0; i < s.length; i++) {
    for (let j = i; j < s.length; j++) {
      const run = s.slice(i, j + 1);
      looks += run.length;
      if (new Set(run).size === run.length) {
        best = Math.max(best, run.length);
      }
    }
  }
  return [best, looks];
}

console.log(...longestSlow("abcabcbb"));
console.log(...longestSlow("abcdefghij".repeat(20)));
```

```text
3 120
10 1353400
```

````

`abcabcbb` has 36 runs and the slow way reads 120 letters; a text of 200 letters reads **1,353,400**. The number of runs is n × (n + 1) / 2, and their total length n × (n + 1) × (n + 2) / 6: for 100,000 letters **166,671,666,700,000**.

### Step 2: a window and a table of counts

Keep a window `[left, right]` that never has a letter twice, and a table of how many of each letter it holds. Take in the letter at `right`: its count goes up. If it is now 2, a letter is there twice, and it is the new one: let letters go on the left, each one lowering its count and moving `left` on, until the count of the new letter is 1 again. Then the window is the longest that **ends** at `right`, and the best window is one of them. Every letter comes in once and goes out at most once: at most 2n moves.

````carousel

```python
# A window [left, right] that never holds a letter twice. Take in the
# next letter on the right; while it is now there twice, let letters go
# on the left. `moves` counts the letters taken in and let go.
def longest_window(s):
    count = {}
    left = 0
    best = 0
    moves = 0
    for right in range(len(s)):
        count[s[right]] = count.get(s[right], 0) + 1
        moves += 1
        while count[s[right]] > 1:
            count[s[left]] -= 1
            left += 1
            moves += 1
        best = max(best, right - left + 1)
    return best, moves


print(*longest_window("abcabcbb"))
x = 17
text = ""
for _ in range(100000):
    x = (x * 7919 + 13) % 1000003
    text += "abcdefghijklmnopqrstuvwxyz"[x % 26]
print(*longest_window(text))


def longest_slow(s):
    best = 0
    for i in range(len(s)):
        for j in range(i, len(s)):
            run = s[i:j + 1]
            if len(set(run)) == len(run):
                best = max(best, len(run))
    return best


wrong = 0
for t in range(300):
    x = (x * 7919 + 13) % 1000003
    size = x % 13
    word = ""
    for _ in range(size):
        x = (x * 7919 + 13) % 1000003
        word += "abcd"[x % 4]
    if longest_window(word)[0] != longest_slow(word):
        wrong += 1
print("wrong:", wrong)
```

```text
3 15
20 199999
wrong: 0
```

<!-- slide -->

```javascript
// A window [left, right] that never holds a letter twice. Take in the
// next letter on the right; while it is now there twice, let letters go
// on the left. `moves` counts the letters taken in and let go.
function longestWindow(s) {
  const count = {};
  let left = 0;
  let best = 0;
  let moves = 0;
  for (let right = 0; right < s.length; right++) {
    count[s[right]] = (count[s[right]] || 0) + 1;
    moves += 1;
    while (count[s[right]] > 1) {
      count[s[left]] -= 1;
      left += 1;
      moves += 1;
    }
    best = Math.max(best, right - left + 1);
  }
  return [best, moves];
}

console.log(...longestWindow("abcabcbb"));
let x = 17;
let text = "";
for (let i = 0; i < 100000; i++) {
  x = (x * 7919 + 13) % 1000003;
  text += "abcdefghijklmnopqrstuvwxyz"[x % 26];
}
console.log(...longestWindow(text));

function longestSlow(s) {
  let best = 0;
  for (let i = 0; i < s.length; i++) {
    for (let j = i; j < s.length; j++) {
      const run = s.slice(i, j + 1);
      if (new Set(run).size === run.length) {
        best = Math.max(best, run.length);
      }
    }
  }
  return best;
}

let wrong = 0;
for (let t = 0; t < 300; t++) {
  x = (x * 7919 + 13) % 1000003;
  const size = x % 13;
  let word = "";
  for (let i = 0; i < size; i++) {
    x = (x * 7919 + 13) % 1000003;
    word += "abcd"[x % 4];
  }
  if (longestWindow(word)[0] !== longestSlow(word)) wrong++;
}
console.log("wrong:", wrong);
```

```text
3 15
20 199999
wrong: 0
```

````

`abcabcbb` takes 15 moves (8 in and 7 out); for 100,000 random letters the longest run has 20 different letters and it takes **199,999** moves, where step 1 would read 166,671,666,700,000. Checked against step 1 on 300 random strings: **0 wrong**.

### Step 3: remember where each letter was last seen

The window does not have to shrink one letter at a time: when the new letter was last seen **inside** the window, at place `last[c]`, the new window can start right after it. One pass, no inner loop. The test `last[c] >= left` is the point: a letter that was seen **before** the window began does not count, and moving `left` back would grow the window wrongly.

````carousel

```python
# One pass with no shrinking loop: remember where each letter was last
# seen. When the new letter was last seen inside the window, the window
# starts just after that place. The test `last[c] >= left` matters: a
# letter seen before the window began does not count.
def longest_jump(s):
    last = {}
    left = 0
    best = 0
    for right in range(len(s)):
        c = s[right]
        if c in last and last[c] >= left:
            left = last[c] + 1
        last[c] = right
        best = max(best, right - left + 1)
    return best


for word in ["abcabcbb", "pwwkew", "bbbbb", "abba", ""]:
    print(longest_jump(word))


def longest_window(s):
    count = {}
    left = 0
    best = 0
    for right in range(len(s)):
        count[s[right]] = count.get(s[right], 0) + 1
        while count[s[right]] > 1:
            count[s[left]] -= 1
            left += 1
        best = max(best, right - left + 1)
    return best


x = 17
wrong = 0
for t in range(300):
    x = (x * 7919 + 13) % 1000003
    size = x % 40
    word = ""
    for _ in range(size):
        x = (x * 7919 + 13) % 1000003
        word += "abcdef"[x % 6]
    if longest_jump(word) != longest_window(word):
        wrong += 1
print("wrong:", wrong)
text = ""
for _ in range(100000):
    x = (x * 7919 + 13) % 1000003
    text += "abcdefghijklmnopqrstuvwxyz"[x % 26]
print(longest_jump(text), longest_window(text))
```

```text
3
3
1
2
0
wrong: 0
20 20
```

<!-- slide -->

```javascript
// One pass with no shrinking loop: remember where each letter was last
// seen. When the new letter was last seen inside the window, the window
// starts just after that place. The test `last[c] >= left` matters: a
// letter seen before the window began does not count.
function longestJump(s) {
  const last = {};
  let left = 0;
  let best = 0;
  for (let right = 0; right < s.length; right++) {
    const c = s[right];
    if (c in last && last[c] >= left) {
      left = last[c] + 1;
    }
    last[c] = right;
    best = Math.max(best, right - left + 1);
  }
  return best;
}

for (const word of ["abcabcbb", "pwwkew", "bbbbb", "abba", ""]) {
  console.log(longestJump(word));
}

function longestWindow(s) {
  const count = {};
  let left = 0;
  let best = 0;
  for (let right = 0; right < s.length; right++) {
    count[s[right]] = (count[s[right]] || 0) + 1;
    while (count[s[right]] > 1) {
      count[s[left]] -= 1;
      left += 1;
    }
    best = Math.max(best, right - left + 1);
  }
  return best;
}

let x = 17;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  x = (x * 7919 + 13) % 1000003;
  const size = x % 40;
  let word = "";
  for (let i = 0; i < size; i++) {
    x = (x * 7919 + 13) % 1000003;
    word += "abcdef"[x % 6];
  }
  if (longestJump(word) !== longestWindow(word)) wrong++;
}
console.log("wrong:", wrong);
let text = "";
for (let i = 0; i < 100000; i++) {
  x = (x * 7919 + 13) % 1000003;
  text += "abcdefghijklmnopqrstuvwxyz"[x % 26];
}
console.log(longestJump(text), longestWindow(text));
```

```text
3
3
1
2
0
wrong: 0
20 20
```

````

`abcabcbb` 3, `pwwkew` 3, `bbbbb` 1, `abba` 2 and the empty string 0. For `abba`, at the last `a` the table says place 0, which is before the window (`left` is 2): without the test the window would start at 1 and give **3**, a wrong answer. Checked against step 2 on 300 random strings: **0 wrong**, and on 100,000 letters both say 20.

## Window String: the shortest window with every needed letter

[Window String](/practice/code/minimum-window-substring/): the shortest substring of a text that holds every letter of a string `needed`, **repeats included** (two `a` in `needed` mean two `a` in the window). If several are as short, the leftmost.

### By hand

What is the shortest window of `aabdec` that holds `a`, `b` and `c`? And for `ab` in `xabyba`?

<details>
<summary>Answer</summary>

`aabdec` with `abc`: **abdec** (places 1 to 5): `aabdec` is longer, and a window with a `c` must reach the end. `xabyba` with `ab`: **ab**: `ab` (places 1 and 2) and `ba` (places 4 and 5) are both 2 long, and the leftmost is `ab`.

</details>

### Step 1: the slow way

Build every run and count each needed letter in it.

````carousel

```python
# The shortest run of text that holds every letter of `needed`, repeats
# included (the leftmost one if several are as short). Slow: build every
# run and count each needed letter in it. `looks` counts the letters read.
def covers(run, needed):
    for c in set(needed):
        if run.count(c) < needed.count(c):
            return False
    return True


def min_window_slow(text, needed):
    if needed == "":
        return "", 0
    best = ""
    looks = 0
    for i in range(len(text)):
        for j in range(i + 1, len(text) + 1):
            run = text[i:j]
            looks += len(run) * len(set(needed))
            if covers(run, needed) and (best == "" or len(run) < len(best)):
                best = run
    return best, looks


for text, needed in [("aabdec", "abc"), ("xabyba", "ab"), ("ab", "aa")]:
    best, looks = min_window_slow(text, needed)
    print(f'"{best}"', looks)
```

```text
"abdec" 168
"ab" 112
"" 4
```

<!-- slide -->

```javascript
// The shortest run of text that holds every letter of `needed`, repeats
// included (the leftmost one if several are as short). Slow: build every
// run and count each needed letter in it. `looks` counts the letters read.
const count = (run, c) => run.split(c).length - 1;

function covers(run, needed) {
  for (const c of new Set(needed)) {
    if (count(run, c) < count(needed, c)) return false;
  }
  return true;
}

function minWindowSlow(text, needed) {
  if (needed === "") return ["", 0];
  let best = "";
  let looks = 0;
  for (let i = 0; i < text.length; i++) {
    for (let j = i + 1; j <= text.length; j++) {
      const run = text.slice(i, j);
      looks += run.length * new Set(needed).size;
      const shorter = best === "" || run.length < best.length;
      if (covers(run, needed) && shorter) {
        best = run;
      }
    }
  }
  return [best, looks];
}

const cases = [["aabdec", "abc"], ["xabyba", "ab"], ["ab", "aa"]];
for (const [text, needed] of cases) {
  const [best, looks] = minWindowSlow(text, needed);
  console.log(`"${best}"`, looks);
}
```

```text
"abdec" 168
"ab" 112
"" 4
```

````

For `aabdec` it reads 168 letters, and for a text of 100,000 letters there are 5,000,050,000 runs to build.

### Step 2: take letters in, then let them go

Make a table of what is **still needed** (the count of each needed letter) and a number `missing`: how many needed letters the window has not got, repeats counted. Take in the letter at `right`: if it is still needed (its count is above 0), `missing` goes down by one, and its count goes down either way, so it can go **below 0**, which means the window has extra of that letter. While `missing` is 0 the window holds everything: note it if it is the shortest so far, then let the letter at `left` go: its count goes up, and if it is above 0 again, something is missing and `missing` goes up. When something is missing, take letters in again.

<!-- play: window-shrink -->
````carousel

```python
# Two pointers and a table of what is still needed. `missing` is how many
# needed letters (repeats counted) the window has not got yet. Take a
# letter in on the right; once nothing is missing, note the window and
# let letters go on the left while it still holds everything.
def min_window(text, needed):
    if needed == "":
        return "", 0
    need = {}
    for c in needed:
        need[c] = need.get(c, 0) + 1
    missing = len(needed)
    left = 0
    start, size = 0, len(text) + 1
    moves = 0
    for right in range(len(text)):
        c = text[right]
        moves += 1
        if need.get(c, 0) > 0:
            missing -= 1
        need[c] = need.get(c, 0) - 1
        while missing == 0:
            if right - left + 1 < size:
                start, size = left, right - left + 1
            d = text[left]
            need[d] += 1
            if need[d] > 0:
                missing += 1
            left += 1
            moves += 1
    if size > len(text):
        return "", moves
    return text[start:start + size], moves


for text, needed in [("aabdec", "abc"), ("xabyba", "ab"), ("ab", "aa")]:
    best, moves = min_window(text, needed)
    print(f'"{best}"', moves)


def covers(run, needed):
    for c in set(needed):
        if run.count(c) < needed.count(c):
            return False
    return True


def slow(text, needed):
    if needed == "":
        return ""
    best = ""
    for i in range(len(text)):
        for j in range(i + 1, len(text) + 1):
            run = text[i:j]
            if covers(run, needed) and (best == "" or len(run) < len(best)):
                best = run
    return best


x = 17
wrong = 0
for t in range(300):
    x = (x * 7919 + 13) % 1000003
    n = x % 14
    text = ""
    for _ in range(n):
        x = (x * 7919 + 13) % 1000003
        text += "abc"[x % 3]
    x = (x * 7919 + 13) % 1000003
    size = x % 5
    needed = ""
    for _ in range(size):
        x = (x * 7919 + 13) % 1000003
        needed += "abc"[x % 3]
    if min_window(text, needed)[0] != slow(text, needed):
        wrong += 1
print("wrong:", wrong)
text = ""
for _ in range(100000):
    x = (x * 7919 + 13) % 1000003
    text += "abcdefghijklmnopqrstuvwxyz"[x % 26]
best, moves = min_window(text, "abcdefghijklmnopqrstuvwxyz")
print(len(best), moves)
```

```text
"abdec" 8
"ab" 11
"" 2
wrong: 0
37 199944
```

<!-- slide -->

```javascript
// Two pointers and a table of what is still needed. `missing` is how many
// needed letters (repeats counted) the window has not got yet. Take a
// letter in on the right; once nothing is missing, note the window and
// let letters go on the left while it still holds everything.
function minWindow(text, needed) {
  if (needed === "") return ["", 0];
  const need = {};
  for (const c of needed) need[c] = (need[c] || 0) + 1;
  let missing = needed.length;
  let left = 0;
  let start = 0;
  let size = text.length + 1;
  let moves = 0;
  for (let right = 0; right < text.length; right++) {
    const c = text[right];
    moves += 1;
    if ((need[c] || 0) > 0) missing -= 1;
    need[c] = (need[c] || 0) - 1;
    while (missing === 0) {
      if (right - left + 1 < size) {
        start = left;
        size = right - left + 1;
      }
      const d = text[left];
      need[d] += 1;
      if (need[d] > 0) missing += 1;
      left += 1;
      moves += 1;
    }
  }
  if (size > text.length) return ["", moves];
  return [text.slice(start, start + size), moves];
}

const cases = [["aabdec", "abc"], ["xabyba", "ab"], ["ab", "aa"]];
for (const [text, needed] of cases) {
  const [best, moves] = minWindow(text, needed);
  console.log(`"${best}"`, moves);
}

const count = (run, c) => run.split(c).length - 1;

function covers(run, needed) {
  for (const c of new Set(needed)) {
    if (count(run, c) < count(needed, c)) return false;
  }
  return true;
}

function slow(text, needed) {
  if (needed === "") return "";
  let best = "";
  for (let i = 0; i < text.length; i++) {
    for (let j = i + 1; j <= text.length; j++) {
      const run = text.slice(i, j);
      const shorter = best === "" || run.length < best.length;
      if (covers(run, needed) && shorter) {
        best = run;
      }
    }
  }
  return best;
}

let x = 17;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  x = (x * 7919 + 13) % 1000003;
  const n = x % 14;
  let text = "";
  for (let i = 0; i < n; i++) {
    x = (x * 7919 + 13) % 1000003;
    text += "abc"[x % 3];
  }
  x = (x * 7919 + 13) % 1000003;
  const size = x % 5;
  let needed = "";
  for (let i = 0; i < size; i++) {
    x = (x * 7919 + 13) % 1000003;
    needed += "abc"[x % 3];
  }
  if (minWindow(text, needed)[0] !== slow(text, needed)) wrong++;
}
console.log("wrong:", wrong);
let text = "";
for (let i = 0; i < 100000; i++) {
  x = (x * 7919 + 13) % 1000003;
  text += "abcdefghijklmnopqrstuvwxyz"[x % 26];
}
const [best, moves] = minWindow(text, "abcdefghijklmnopqrstuvwxyz");
console.log(best.length, moves);
```

```text
"abdec" 8
"ab" 11
"" 2
wrong: 0
37 199944
```

````

`aabdec` takes 8 moves and gives `abdec`; `xabyba` takes 11 and gives `ab`, the leftmost of two; `ab` with `aa` gives nothing, because the text has one `a`. Checked against step 1 on 300 random strings: **0 wrong** (the leftmost window is the first one noted at its size, because windows are found in the order of their right ends). For 100,000 random letters and all 26 needed letters the shortest window has 37 letters and takes **199,944** moves: every letter comes in once and goes out at most once.

## Boring substring: when only the kinds of letters matter

[Boring substring](/practice/code/boring-substring/): can the letters of a string be **rearranged** so that no two neighbouring letters are next to each other in the alphabet (`a` and `b`, `b` and `c`, ...)? The same letter twice, `aa`, is not a clash.

### By hand

Can `abd` be rearranged? And `abc`?

<details>
<summary>Answer</summary>

`abd`: **yes**, `adb` (`a` and `d` are three apart, `d` and `b` two apart). `abc`: **no**. `b` is next to `a` and next to `c` in the alphabet, and `a` and `c` are the only other letters, so wherever `b` stands it has a neighbour: `abc`, `bac`, `cab` and `cba` have `a` or `c` next to `b`, and so do `acb` and `bca`.

</details>

### Step 1: the slow way

Write every different arrangement (letters of one kind are not told apart) and test each.

````carousel

```python
# Can the letters be rearranged so that no two neighbours are next to
# each other in the alphabet (a and b, b and c, ...)? Slow: write every
# different arrangement and test it. Letters of one kind are not told
# apart, so `abb` has 3 arrangements, not 6.
def arrangements(count, size, word=""):
    if len(word) == size:
        yield word
        return
    for c in sorted(count):
        if count[c] > 0:
            count[c] -= 1
            yield from arrangements(count, size, word + c)
            count[c] += 1


def fine(word):
    for i in range(len(word) - 1):
        if abs(ord(word[i]) - ord(word[i + 1])) == 1:
            return False
    return True


def boring_slow(s):
    count = {}
    for c in s:
        count[c] = count.get(c, 0) + 1
    total = 0
    good = 0
    for word in arrangements(count, len(s)):
        total += 1
        if fine(word):
            good += 1
    return good > 0, total, good


for word in ["abc", "abd", "aabb", "abcdefgh"]:
    possible, total, good = boring_slow(word)
    print(word, "yes" if possible else "no", total, good)
```

```text
abc no 6 0
abd yes 6 2
aabb no 6 0
abcdefgh yes 40320 5242
```

<!-- slide -->

```javascript
// Can the letters be rearranged so that no two neighbours are next to
// each other in the alphabet (a and b, b and c, ...)? Slow: write every
// different arrangement and test it. Letters of one kind are not told
// apart, so `abb` has 3 arrangements, not 6.
function* arrangements(count, size, word = "") {
  if (word.length === size) {
    yield word;
    return;
  }
  for (const c of Object.keys(count).sort()) {
    if (count[c] > 0) {
      count[c] -= 1;
      yield* arrangements(count, size, word + c);
      count[c] += 1;
    }
  }
}

function fine(word) {
  for (let i = 0; i < word.length - 1; i++) {
    if (Math.abs(word.charCodeAt(i) - word.charCodeAt(i + 1)) === 1) {
      return false;
    }
  }
  return true;
}

function boringSlow(s) {
  const count = {};
  for (const c of s) count[c] = (count[c] || 0) + 1;
  let total = 0;
  let good = 0;
  for (const word of arrangements(count, s.length)) {
    total += 1;
    if (fine(word)) good += 1;
  }
  return [good > 0, total, good];
}

for (const word of ["abc", "abd", "aabb", "abcdefgh"]) {
  const [possible, total, good] = boringSlow(word);
  console.log(word, possible ? "yes" : "no", total, good);
}
```

```text
abc no 6 0
abd yes 6 2
aabb no 6 0
abcdefgh yes 40320 5242
```

````

`abc` has 6 arrangements and none is good; `abd` has 6 and 2 are good; eight different letters have **40,320** arrangements, of which 5,242 are good; ten different letters would have 3,628,800, and a string of 100,000 letters has more arrangements than can be written.

### Step 2: the kind of place, even or odd

Number the letters `a = 0, b = 1, c = 2, ...`. Two letters whose numbers are **both even**, or **both odd**, differ by an even number: they are the same letter, or at least two apart, and never neighbours in the alphabet. So write all the even letters as one block and all the odd letters as one block, each in any order. Inside a block nothing clashes, and only the **join** between the blocks can. The even block can end with any of its letters `x` and the odd block can begin with any of its letters `y`, so the join can be made safe exactly when some even letter and some odd letter are **not** next to each other in the alphabet (`|x − y| ≠ 1`). If one block is empty there is no join. If every even letter is next to every odd letter, nothing works: in any arrangement with both kinds, somewhere an even letter is followed by an odd one (or the reverse), and that pair clashes.

````carousel

```python
# Two letters whose places in the alphabet are both even, or both odd,
# are never neighbours in the alphabet (a and c are two apart). So write
# the letters at an even place first and the letters at an odd place
# after them: only the join can go wrong. It can be avoided exactly when
# some even letter and some odd letter are not neighbours in the alphabet.
# Only the different letters matter, at most 13 of each kind.
def boring(s):
    even = {c for c in s if (ord(c) - 97) % 2 == 0}
    odd = {c for c in s if (ord(c) - 97) % 2 == 1}
    if not even or not odd:
        return True
    for x in even:
        for y in odd:
            if abs(ord(x) - ord(y)) != 1:
                return True
    return False


for word in ["abc", "abd", "aabb", "abcdefgh", "acegik", "ab"]:
    print(word, "yes" if boring(word) else "no")


def fine(word):
    for i in range(len(word) - 1):
        if abs(ord(word[i]) - ord(word[i + 1])) == 1:
            return False
    return True


def arrangements(count, size, word=""):
    if len(word) == size:
        yield word
        return
    for c in sorted(count):
        if count[c] > 0:
            count[c] -= 1
            yield from arrangements(count, size, word + c)
            count[c] += 1


def slow(s):
    count = {}
    for c in s:
        count[c] = count.get(c, 0) + 1
    return any(fine(w) for w in arrangements(count, len(s)))


x = 17
wrong = 0
for t in range(300):
    x = (x * 7919 + 13) % 1000003
    size = 1 + x % 7
    word = ""
    for _ in range(size):
        x = (x * 7919 + 13) % 1000003
        word += "abcdefg"[x % 7]
    if boring(word) != slow(word):
        wrong += 1
print("wrong:", wrong)
print("yes" if boring("ab" * 50000 + "d") else "no")
```

```text
abc no
abd yes
aabb no
abcdefgh yes
acegik yes
ab no
wrong: 0
yes
```

<!-- slide -->

```javascript
// Two letters whose places in the alphabet are both even, or both odd,
// are never neighbours in the alphabet (a and c are two apart). So write
// the letters at an even place first and the letters at an odd place
// after them: only the join can go wrong. It can be avoided exactly when
// some even letter and some odd letter are not neighbours in the alphabet.
// Only the different letters matter, at most 13 of each kind.
const place = (c) => c.charCodeAt(0) - 97;

function boring(s) {
  const even = new Set([...s].filter((c) => place(c) % 2 === 0));
  const odd = new Set([...s].filter((c) => place(c) % 2 === 1));
  if (even.size === 0 || odd.size === 0) return true;
  for (const x of even) {
    for (const y of odd) {
      if (Math.abs(place(x) - place(y)) !== 1) return true;
    }
  }
  return false;
}

for (const word of ["abc", "abd", "aabb", "abcdefgh", "acegik", "ab"]) {
  console.log(word, boring(word) ? "yes" : "no");
}

function fine(word) {
  for (let i = 0; i < word.length - 1; i++) {
    if (Math.abs(place(word[i]) - place(word[i + 1])) === 1) return false;
  }
  return true;
}

function* arrangements(count, size, word = "") {
  if (word.length === size) {
    yield word;
    return;
  }
  for (const c of Object.keys(count).sort()) {
    if (count[c] > 0) {
      count[c] -= 1;
      yield* arrangements(count, size, word + c);
      count[c] += 1;
    }
  }
}

function slow(s) {
  const count = {};
  for (const c of s) count[c] = (count[c] || 0) + 1;
  for (const word of arrangements(count, s.length)) {
    if (fine(word)) return true;
  }
  return false;
}

let x = 17;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  x = (x * 7919 + 13) % 1000003;
  const size = 1 + (x % 7);
  let word = "";
  for (let i = 0; i < size; i++) {
    x = (x * 7919 + 13) % 1000003;
    word += "abcdefg"[x % 7];
  }
  if (boring(word) !== slow(word)) wrong++;
}
console.log("wrong:", wrong);
console.log(boring("ab".repeat(50000) + "d") ? "yes" : "no");
```

```text
abc no
abd yes
aabb no
abcdefgh yes
acegik yes
ab no
wrong: 0
yes
```

````

Only the **different** letters matter (at most 13 of each kind), not how often each comes: the set of letters decides. Checked against step 1 on 300 random strings: **0 wrong**; and `"ab"` repeated 50,000 times and one `d` gives yes, because `a` and `d` are three apart.

### Step 3: write the arrangement

The problem asks only for yes or no; building the arrangement shows why the join is enough: write the even block with `x` last, then `y`, then the rest of the odd block.

````carousel

```python
# The arrangement itself. All the letters at an even place, with the one
# that starts the join last; then the one that is not its neighbour, then
# the rest of the odd letters. `fine` checks a result and the letters.
def arrange(s):
    even = sorted(c for c in s if (ord(c) - 97) % 2 == 0)
    odd = sorted(c for c in s if (ord(c) - 97) % 2 == 1)
    if not even or not odd:
        return "".join(even + odd)
    for x in sorted(set(even)):
        for y in sorted(set(odd)):
            if abs(ord(x) - ord(y)) != 1:
                first = list(even)
                first.remove(x)
                second = list(odd)
                second.remove(y)
                return "".join(first) + x + y + "".join(second)
    return ""


def fine(word):
    for i in range(len(word) - 1):
        if abs(ord(word[i]) - ord(word[i + 1])) == 1:
            return False
    return True


for word in ["abd", "abcdefgh", "acegik", "abc"]:
    print(word, arrange(word) or "-")

x = 17
wrong = 0
for t in range(300):
    x = (x * 7919 + 13) % 1000003
    size = 1 + x % 9
    word = ""
    for _ in range(size):
        x = (x * 7919 + 13) % 1000003
        word += "abcdefg"[x % 7]
    made = arrange(word)
    if made != "" and (sorted(made) != sorted(word) or not fine(made)):
        wrong += 1
print("wrong:", wrong)
big = ("abd" * 33333)
made = arrange(big)
print(len(made), fine(made), sorted(made) == sorted(big))
```

```text
abd adb
abcdefgh cegadbfh
acegik acegik
abc -
wrong: 0
99999 True True
```

<!-- slide -->

```javascript
// The arrangement itself. All the letters at an even place, with the one
// that starts the join last; then the one that is not its neighbour, then
// the rest of the odd letters. `fine` checks a result and the letters.
const place = (c) => c.charCodeAt(0) - 97;
const byPlace = (a, b) => place(a) - place(b);

function arrange(s) {
  const even = [...s].filter((c) => place(c) % 2 === 0).sort(byPlace);
  const odd = [...s].filter((c) => place(c) % 2 === 1).sort(byPlace);
  if (even.length === 0 || odd.length === 0) {
    return [...even, ...odd].join("");
  }
  for (const x of [...new Set(even)]) {
    for (const y of [...new Set(odd)]) {
      if (Math.abs(place(x) - place(y)) !== 1) {
        const first = [...even];
        first.splice(first.indexOf(x), 1);
        const second = [...odd];
        second.splice(second.indexOf(y), 1);
        return first.join("") + x + y + second.join("");
      }
    }
  }
  return "";
}

function fine(word) {
  for (let i = 0; i < word.length - 1; i++) {
    if (Math.abs(place(word[i]) - place(word[i + 1])) === 1) return false;
  }
  return true;
}

const letters = (w) => [...w].sort().join("");
for (const word of ["abd", "abcdefgh", "acegik", "abc"]) {
  console.log(word, arrange(word) || "-");
}

let x = 17;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  x = (x * 7919 + 13) % 1000003;
  const size = 1 + (x % 9);
  let word = "";
  for (let i = 0; i < size; i++) {
    x = (x * 7919 + 13) % 1000003;
    word += "abcdefg"[x % 7];
  }
  const made = arrange(word);
  if (made !== "" && (letters(made) !== letters(word) || !fine(made))) {
    wrong++;
  }
}
console.log("wrong:", wrong);
const big = "abd".repeat(33333);
const made = arrange(big);
const same = letters(made) === letters(big);
const yes = (flag) => (flag ? "True" : "False");
console.log(made.length, yes(fine(made)), yes(same));
```

```text
abd adb
abcdefgh cegadbfh
acegik acegik
abc -
wrong: 0
99999 True True
```

````

`abd` gives `adb`, `abcdefgh` gives `cegadbfh` and `acegik` (one kind only) is written as it is. Checked on 300 random strings: **0 wrong** (the result has the same letters and no clash), and a string of 99,999 letters is arranged without a clash.

## One more counter: at most k different letters

[Longest Substring With At Most K Different Letters](/practice/code/longest-substring-at-most-k-different/): the length of the longest substring that has at most `k` different letters.

### By hand

What is the answer for `eceba` and `k = 2`?

<details>
<summary>Answer</summary>

**3**: `ece` has two different letters; `eceb` would have three.

</details>

### Step 1: the slow way

Build every run and count its different letters.

````carousel

```python
# The longest run with at most k different letters. Slow: for every
# start and end, build the run and count its different letters.
def longest_k_slow(s, k):
    best = 0
    looks = 0
    for i in range(len(s)):
        for j in range(i, len(s)):
            run = s[i:j + 1]
            looks += len(run)
            if len(set(run)) <= k:
                best = max(best, len(run))
    return best, looks


print(*longest_k_slow("eceba", 2))
print(*longest_k_slow("aabacbebebe", 3))
print(*longest_k_slow("abcdefghij" * 20, 3))
```

```text
3 35
7 286
3 1353400
```

<!-- slide -->

```javascript
// The longest run with at most k different letters. Slow: for every
// start and end, build the run and count its different letters.
function longestKSlow(s, k) {
  let best = 0;
  let looks = 0;
  for (let i = 0; i < s.length; i++) {
    for (let j = i; j < s.length; j++) {
      const run = s.slice(i, j + 1);
      looks += run.length;
      if (new Set(run).size <= k) {
        best = Math.max(best, run.length);
      }
    }
  }
  return [best, looks];
}

console.log(...longestKSlow("eceba", 2));
console.log(...longestKSlow("aabacbebebe", 3));
console.log(...longestKSlow("abcdefghij".repeat(20), 3));
```

```text
3 35
7 286
3 1353400
```

````

`eceba` reads 35 letters, and a text of 200 reads **1,353,400** again: the cost does not depend on `k`, it is the cost of every run.

### Step 2: a counter of different letters

Keep the table of counts of the window and the number `different` of letters whose count is above 0. When a letter comes in and its count becomes 1, `different` goes up; when a letter goes out and its count becomes 0, `different` goes down. While `different > k`, let letters go on the left. It is the same window as the first ladder, where the rule was "no letter is there twice" and is now "at most k kinds".

````carousel

```python
# A window and a table of how many of each letter it holds. `different`
# is how many letters have a count above 0. Take a letter in on the
# right; while there are more than k different letters, let letters go
# on the left. `moves` counts the letters taken in and let go.
def longest_k(s, k):
    count = {}
    different = 0
    left = 0
    best = 0
    moves = 0
    for right in range(len(s)):
        c = s[right]
        moves += 1
        count[c] = count.get(c, 0) + 1
        if count[c] == 1:
            different += 1
        while different > k:
            d = s[left]
            count[d] -= 1
            if count[d] == 0:
                different -= 1
            left += 1
            moves += 1
        best = max(best, right - left + 1)
    return best, moves


print(*longest_k("eceba", 2))
print(*longest_k("aabacbebebe", 3))
print(*longest_k("abcdefghij" * 20, 3))


def slow(s, k):
    best = 0
    for i in range(len(s)):
        for j in range(i, len(s)):
            if len(set(s[i:j + 1])) <= k:
                best = max(best, j - i + 1)
    return best


x = 17
wrong = 0
for t in range(300):
    x = (x * 7919 + 13) % 1000003
    size = x % 16
    word = ""
    for _ in range(size):
        x = (x * 7919 + 13) % 1000003
        word += "abcde"[x % 5]
    x = (x * 7919 + 13) % 1000003
    k = x % 5
    if longest_k(word, k)[0] != slow(word, k):
        wrong += 1
print("wrong:", wrong)
text = ""
for _ in range(100000):
    x = (x * 7919 + 13) % 1000003
    text += "abcdefghijklmnopqrstuvwxyz"[x % 26]
print(*longest_k(text, 5))
```

```text
3 8
7 15
3 397
wrong: 0
13 199994
```

<!-- slide -->

```javascript
// A window and a table of how many of each letter it holds. `different`
// is how many letters have a count above 0. Take a letter in on the
// right; while there are more than k different letters, let letters go
// on the left. `moves` counts the letters taken in and let go.
function longestK(s, k) {
  const count = {};
  let different = 0;
  let left = 0;
  let best = 0;
  let moves = 0;
  for (let right = 0; right < s.length; right++) {
    const c = s[right];
    moves += 1;
    count[c] = (count[c] || 0) + 1;
    if (count[c] === 1) different += 1;
    while (different > k) {
      const d = s[left];
      count[d] -= 1;
      if (count[d] === 0) different -= 1;
      left += 1;
      moves += 1;
    }
    best = Math.max(best, right - left + 1);
  }
  return [best, moves];
}

console.log(...longestK("eceba", 2));
console.log(...longestK("aabacbebebe", 3));
console.log(...longestK("abcdefghij".repeat(20), 3));

function slow(s, k) {
  let best = 0;
  for (let i = 0; i < s.length; i++) {
    for (let j = i; j < s.length; j++) {
      if (new Set(s.slice(i, j + 1)).size <= k) {
        best = Math.max(best, j - i + 1);
      }
    }
  }
  return best;
}

let x = 17;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  x = (x * 7919 + 13) % 1000003;
  const size = x % 16;
  let word = "";
  for (let i = 0; i < size; i++) {
    x = (x * 7919 + 13) % 1000003;
    word += "abcde"[x % 5];
  }
  x = (x * 7919 + 13) % 1000003;
  const k = x % 5;
  if (longestK(word, k)[0] !== slow(word, k)) wrong++;
}
console.log("wrong:", wrong);
let text = "";
for (let i = 0; i < 100000; i++) {
  x = (x * 7919 + 13) % 1000003;
  text += "abcdefghijklmnopqrstuvwxyz"[x % 26];
}
console.log(...longestK(text, 5));
```

```text
3 8
7 15
3 397
wrong: 0
13 199994
```

````

`eceba` with 2 gives 3 after 8 moves, and for 100,000 random letters with `k = 5` the longest run is 13 letters, after **199,994** moves. Checked against step 1 on 300 random strings, with every `k` up to 4: **0 wrong**.

## What you already know

- **Permutations of A in B**: a window of **fixed** size, the table of counts of the window compared with the table of `a`; the window slides by taking one letter in and one out. [Solve it](/practice/code/permutations-of-a-in-b/) (lecture 27). The windows of this lecture change size; the table and the two updates are the same.

## The day's problems

- **Longest Substring Without Repeat**: a table of counts, or the last place of each letter. [Solve it](/practice/code/longest-substring-without-repeating-characters/).
- **Window String**: `missing` and a table of what is still needed. [Solve it](/practice/code/minimum-window-substring/).
- **Boring substring**: even and odd places of the alphabet; only the join can clash. New today. [Solve it](/practice/code/boring-substring/).
- **Longest Substring With At Most K Different Letters**: a counter of different letters; new today, our own addition. [Solve it](/practice/code/longest-substring-at-most-k-different/).
- **Permutations of A in B**: on the site already. [Solve it](/practice/code/permutations-of-a-in-b/).

## Which tool?

| The problem says | The window and the table | The number kept |
|---|---|---|
| the longest run with no repeat | counts of the letters in the window | none: the new letter's count is 2 |
| the longest run with no repeat, one pass | the last place of each letter | `left` jumps to `last + 1` |
| the shortest run that holds all of these | what is still needed per letter | `missing`: the needed letters not yet in |
| the longest run with at most k kinds | counts of the letters in the window | `different`: letters with a count above 0 |
| a run of a fixed length, the same letters as a string | counts of the window and of the string | the two tables equal |
| rearrange so that neighbours differ in some way | which letters there are, split by a property | whether a join can be made safe |

## A recipe

1. **Say what the window must satisfy** ("no repeat", "holds everything", "at most k kinds"), and whether you want the longest or the shortest.
2. **Write the slow way** (every start and end) and count what it reads.
3. **Keep a table of counts** for the window, updated when a letter comes in and when it goes out.
4. **Keep the question as a number** that changes by one with those two updates: a repeat, `missing`, `different`.
5. **Move `left` only forward,** so that the pass is O(n): say why (every letter goes in once and out at most once).
6. **Check against the slow way** on many small random strings, with a case where the answer is empty and a case where `k` is bigger than the letters there are.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| The last place of a letter | move `left` only if `last[c] >= left` | `left = last[c] + 1` always: `abba` gives 3 |
| Needed letters with repeats | count each letter, and `missing` = the length of `needed` | a set of the needed letters: `aa` would need one `a` |
| A needed letter in excess | let its count go below 0 | stopping at 0: the window cannot tell enough from extra |
| The shortest window, ties | note a window only when it is **strictly** shorter | `<=`: the rightmost of the ties |
| `missing` when a letter goes out | add 1 only if the count is above 0 **after** the update | adding 1 for every letter let go |
| Needed letters not in the text | return the empty string, `-` or no answer | the whole text |
| `different` | change it only when a count goes 0 to 1 and 1 to 0 | counting the keys of the table again |
| Splitting the letters | one rule for both blocks: the place `ord(c) − 97` is even or odd | two different rules: a letter can land in both blocks, or in none |
| A group that is empty | no join: the answer is yes | testing pairs of an empty set and answering no |
| `aa` | not a clash: the letters are equal, not next to each other | counting equal letters as neighbours in the alphabet |

## Cheat sheet

| When you see | Think |
|---|---|
| "longest substring" with a rule | a window with a table of counts, shrink while the rule is broken |
| "shortest substring that contains" | a window with `missing`, grow until nothing is missing, then shrink |
| "at most k different" | a window with a counter of different letters |
| "no repeat" | the last place of each letter, with `last[c] >= left` |
| "rearrange so that no two neighbours..." | split the letters by a property; only the join is at risk |
| "a window of a fixed size, same letters as a string" | two tables of counts, one update in and one out |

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

## Real-world examples

- **Search and highlighting.** Finding the shortest stretch of a document that contains all the words of a query, so that a search result can show a snippet, is the shortest window with every needed word (repeats counted when a word is searched twice).
- **Monitoring a stream.** The longest period of a log in which no user id repeats, or in which at most k different services appear, is kept by a window and a table of counts, updated as events arrive and expire.
- **Rate limiting.** A limit such as "at most 100 different IP addresses in the last minute" is a window over time with a count of different keys, the same `different` counter as in this lecture.
- **DNA and text analysis.** The shortest piece of a sequence that has every symbol of a pattern at least as often as it is needed is the shortest window; the longest piece with few kinds of symbols finds regions of low variety.
- **Scheduling by kinds.** Seating or ordering so that neighbours never clash in some property (two people who may not sit together, two machines that interfere) is often a question about which kinds there are and whether a join between the groups can be made safe.

## Practice

### 1. The window by hand

Run the window for the longest run with no repeat on `abcbda`. What is the window at each step, and the answer?

<details>
<summary>Answer</summary>

`a`: window `a`. `ab`, `abc`: 3. `b` comes in: `abcb` has `b` twice, so `a` and `b` go: window `cb`. `d`: `cbd`, 3. `a`: `cbda`, 4. The answer is **4**, the window `cbda` (places 2 to 5).

</details>

### 2. The last place

In the last-seen version, what happens at the second `b` of `abcb`, and at the second `a` of `abba`?

<details>
<summary>Answer</summary>

`abcb`: `b` was last seen at place 1, which is inside the window (`left` is 0), so `left` becomes 2. `abba`: the second `b` moves `left` to 2; at the last `a`, the table says place 0, which is before `left` (2), so `left` stays 2: the window is `ba`, 2.

</details>

### 3. Missing

For `needed = "aab"` and the text `baa`, what is `missing` after each letter is taken in?

<details>
<summary>Answer</summary>

`missing` starts at 3. `b` is still needed: 2. `a` is still needed (its count is 2): 1. The second `a` is needed too (its count is 1): 0. The window `baa` holds everything.

</details>

### 4. The shortest window

What is the shortest window of `adobecodebanc` that holds `abc`?

<details>
<summary>Answer</summary>

**banc** (places 9 to 12). Windows that hold all three and come earlier, like `adobec` and `codeba` (6 letters each), are longer, and no window of 3 letters holds all three.

</details>

### 5. Even and odd

Can `bdfa` be rearranged? And `bc`? And `ac`?

<details>
<summary>Answer</summary>

`bdfa`: the odd letters are `b, d, f` and the even letter is `a`; `a` and `d` are three apart: **yes**, for example `bfda`: `b` and `f` are four apart, `f` and `d` two, `d` and `a` three. `bc`: `b` odd, `c` even, and they are neighbours: **no**. `ac`: both even: **yes**.

</details>

### 6. At most k

What is the answer for `aabbcc` with `k = 2`, and with `k = 3`?

<details>
<summary>Answer</summary>

`k = 2`: **4**, `aabb` or `bbcc`. `k = 3`: **6**, the whole string.

</details>

### 7. The cost

A window pass takes 2n moves. Why is the left end not a second loop of n steps for every right end?

<details>
<summary>Answer</summary>

The left end only moves forward, and never past the right end. Over the whole pass it moves at most n places in all, so the inner loop has at most n steps in total, not n for each right end.

</details>

### 8. Find the bug

A solution of Window String sets `missing` back by one for every letter let go on the left. For which input does it give a wrong answer?

<details>
<summary>Answer</summary>

For the text `aab` and `needed = "ab"`: after `aab` the window holds `a` twice. Letting the first `a` go leaves `ab`, which still holds everything, but this solution says something is missing and stops shrinking, so the answer is `aab` and not `ab`. It should add 1 only when the count of the letter is above 0 after the update.

</details>

## Project: a window lab

1. Write the longest run with no repeat in the three ways (every run, the table of counts, the last place) and count what each reads on a text of 1,000 random letters and on 1,000 equal letters.
2. Write the shortest window with every needed letter, and test it on a needed string with repeats, one that is longer than the text, one with a letter that is not in the text, and the empty one.
3. Change it to find the shortest window of **at most** k letters of the text, and say what changes.
4. Write the longest run with at most k different letters, and check it against the longest run with no repeat for `k` equal to the number of letters.
5. Write the arrangement for Boring substring and check it against writing every arrangement for all strings of up to 7 letters over `a` to `e`.
6. A challenge: the longest run with at most k different letters with a window that never shrinks (it only moves on when it is too big), and prove that its size at the end is still the answer.
7. A challenge: count the **number** of runs with at most k different letters, and say what you add at each right end.
8. A challenge: Boring substring where the letters at most `d` apart in the alphabet may not be neighbours, and say which letters form the blocks.

## Interview questions

> [!interview] "Find the length of the longest substring without repeating characters."
> Keep a window and a table of counts (or the last place of each letter). Take the next letter in on the right; while it is there twice, let letters go on the left. With last places: if the letter was last seen at or after `left`, set `left` to that place plus one. Each letter comes in once and goes out at most once, so O(n) time, and O(min(n, alphabet)) memory.

> [!interview] "Find the minimum window in S that contains all the characters of T, repeats included."
> Make a table of the counts needed from T and `missing` = the length of T. Take letters of S in on the right, lowering `missing` when a needed letter comes in. While `missing` is 0, note the window if it is shorter, and let the left letter go, raising `missing` when its count goes above 0. O(n + m) time, O(alphabet) memory.

> [!interview] "Why is a sliding window O(n) when it has a loop inside a loop?"
> Because the left end only moves forward. Over the whole pass the right end moves n places and the left end at most n, so the inner loop does at most n steps in all (amortized), not n per right end.

> [!interview] "Longest substring with at most k distinct characters."
> The same window with a table of counts and a counter of different letters, raised when a count goes from 0 to 1 and lowered when it goes from 1 to 0. While the counter is above k, let letters go on the left. O(n).

> [!interview] "Can a string be rearranged so that no two adjacent characters are consecutive letters of the alphabet?"
> Letters whose positions in the alphabet have the same parity are never consecutive. Put each parity in one block; only the join can clash, and it can be made safe exactly when some letter of one parity and some letter of the other are not consecutive (or one parity is missing). O(n) to find the different letters, then at most 13 × 13 pairs.

## Quiz

1. What is kept in a table when a window slides over a string?
   - A) The sum of the letters
   - B) A count of each letter in the window, updated when a letter comes in and goes out
   - C) The sorted window
   - D) The longest word
2. Why is a sliding window O(n)?
   - A) The inner loop is always short
   - B) The left end only moves forward, so it moves at most n places in all
   - C) The table is small
   - D) The text is read twice
3. In the last-seen version, what is `last[c] >= left` for?
   - A) To speed it up
   - B) A letter seen before the window began must not move the left end back
   - C) To find the first letter
   - D) It is not needed
4. For Window String, what is `missing`?
   - A) The number of letters of the text that are not in the window
   - B) The number of needed letters, repeats counted, that the window has not got yet
   - C) The length of the answer
   - D) The number of different letters
5. When the shortest window is noted, which one is kept if two are as short?
   - A) The rightmost
   - B) The leftmost, because a window is noted only when it is strictly shorter
   - C) The one with the most letters
   - D) Neither: it is an error
6. Why can the count of a needed letter go below 0?
   - A) It is a bug
   - B) The window has extra of that letter, and letting one go does not make anything missing
   - C) To mark the letter as done
   - D) It cannot
7. Why do `a` and `c` never clash in Boring substring?
   - A) They are far apart
   - B) Their places in the alphabet are both even, so they differ by an even number: never 1
   - C) They are vowels
   - D) They do clash
8. When is the answer of Boring substring yes?
   - A) When the string is a palindrome
   - B) When one parity is missing, or some letter of each parity are not neighbours in the alphabet
   - C) When all the letters are different
   - D) Always

<details>
<summary>Show Answer Key</summary>

1. **B**: the table follows the window.
2. **B**: the right end moves n places and the left end at most n.
3. **B**: otherwise the window would start earlier than before.
4. **B**: it is the count of needed letters still to find.
5. **B**: windows are found in the order of their right ends, and only a strictly shorter one replaces the noted one.
6. **B**: the count is what is needed minus what the window has.
7. **B**: `a` is 0 and `c` is 2.
8. **B**: the join of the two blocks can then be made safe.

</details>

For more practice, take the full quiz set [Problems on Strings with Hash Maps: windows, counts and the kinds of letters](/practice/quiz/problems-on-strings-with-hash-maps-windows-counts-and-the-kinds-of-letters/) (16 questions).

## Glossary

- **Window:** a run of neighbouring letters `[left, right]` of a string, kept while its ends move.
- **Table of counts:** a map from a letter to how many times it is in the window.
- **Missing:** how many needed letters, repeats counted, the window has not got yet.
- **Different:** the number of letters whose count in the window is above 0.
- **Multiset:** a set in which an item can occur more than once; a string's letters with their counts are one.
- **Parity:** whether a whole number is even or odd; here, the number of a letter in the alphabet.
- **Block:** the letters of one parity written together; inside a block no two neighbours clash.
- **Join:** the place where one block ends and the next begins; the only place a clash can be.

## Practice problems for this lecture

The problem map sets 4 coding problems for this lecture's day. One is new, and three are on the site already (we add one more of our own):

| Problem | Level | |
|---|---|---|
| Boring substring: even and odd places of the alphabet | Beginner | [Solve it now](/practice/code/boring-substring/) |
| Longest Substring With At Most K Different Letters: a counter of different letters | Intermediate | [Solve it now](/practice/code/longest-substring-at-most-k-different/) |
| Longest Substring Without Repeat | Intermediate | [Solve it now](/practice/code/longest-substring-without-repeating-characters/) |
| Window String | Advanced | [Solve it now](/practice/code/minimum-window-substring/) |
| Permutations of A in B | Intermediate | [Solve it now](/practice/code/permutations-of-a-in-b/) |

The tests check the answers, not the method. Write the slow way first and check the fast one against it on small inputs. For a practice quiz, take [Problems on Strings with Hash Maps: windows, counts and the kinds of letters](/practice/quiz/problems-on-strings-with-hash-maps-windows-counts-and-the-kinds-of-letters/) (16 questions).

## Go deeper on the site

- [More Problems on Hashing](../../03-problem-solving-foundations-2/04-more-problems-on-hashing/README.md): a table as the state of a window
- [Problem Solving 1](../../03-problem-solving-foundations-2/11-problem-solving-1/README.md): letter counts, anagrams and Permutations of A in B
- [Two Pointers](../04-two-pointers/README.md): two ends that only move forward
- [Hashing 1](../05-hashing-1/README.md): choosing the key and what the table stores
- The [problem map](/practice/problem-map/#lecture-52): this lecture's place in the program

## Further reading & sources

- [Substring](https://en.wikipedia.org/wiki/Substring) (Wikipedia) - a substring is a contiguous sequence of characters within a string, and it is not a subsequence: why a window is a run of neighbouring letters and `pwke` is not a substring of `pwwkew`.
- [Multiset](https://en.wikipedia.org/wiki/Multiset) (Wikipedia) - a modification of the concept of a set that allows multiple instances of each element; the number of instances is the multiplicity: the table of counts of a window is a multiset.
- [Parity (mathematics)](https://en.wikipedia.org/wiki/Parity_(mathematics)) (Wikipedia) - an integer is even if it is divisible by 2 and odd if it is not: the parity of the number of a letter splits the alphabet into the two blocks of Boring substring.

## Next
