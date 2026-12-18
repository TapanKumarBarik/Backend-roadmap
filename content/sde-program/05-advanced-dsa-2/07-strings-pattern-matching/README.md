# Strings: Pattern Matching

<!-- hero: strings -->
**Track 05: Advanced DSA 2 · Lecture 51 of 182 · Day 52** · Prerequisites: [Strings](../../03-problem-solving-foundations-2/05-strings/README.md) (lecture 21): letters, substrings and palindromes; [Hashing 1](../05-hashing-1/README.md) (lecture 49) and [Hashing 2](../06-hashing-2/README.md) (lecture 50): a hash of a run, and that a hash can be wrong

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/05-advanced-dsa-2/07-strings-pattern-matching.pdf) (8 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Pattern matching:** find every place where a pattern of m letters occurs in a text of n letters. Comparing from every start place takes up to n × m looks: 190,100 for a text of 2,000 letters `a` and a pattern of 99 `a` and one `b`.
> 2. **Rabin-Karp:** give every window of the text a number (its letters as digits) that slides in a few steps, and compare letters only when the numbers are equal. A small modulus is wrong often (91 hash matches for 8 real ones with the modulus 31), so a hash match is always checked.
> 3. **KMP and the lps array:** `lps[i]` is the longest start of the pattern that is also the end of `pattern[:i + 1]`. When a letter does not match, the matched part falls back to `lps[k - 1]` and the place in the text never moves back: at most 2 × (n + m) looks.
> 4. **The Z-algorithm:** `z[i]` is how far the string and the string from place `i` agree. A box `[l, r)` of letters already known to be a copy of the start makes it O(n): 999 looks for 1,000 letters `a`, where the slow way takes 499,500.
> 5. **Three short ones:** Smallest Prefix String, Closest Palindrome and CountA each come from looking only at the few places that decide the answer, not at every substring or every change.

## Roadmap

Lecture 21 searched for letters and substrings one at a time. This lecture is about one question asked of a text: **where does this pattern occur?** The slow way tries every start place and compares from the first letter. Three ideas make it linear: a **hash** of every window (Rabin-Karp), an **array of borders** of the pattern that says how much of a failed match is still good (KMP), and an array of **how far the string agrees with itself** (the Z-algorithm). The last two also answer questions that do not look like a search: the **period** of a string, the letters to add to make it a **palindrome**, and the **cyclic permutations** of a binary string. Each is taught by hand, then the slow way with its cost counted, then one change at a time, each version checked against the one before on random inputs.

The map lists six problems for this day, all new on the site: [Smallest Prefix String](/practice/code/smallest-prefix-string/), [Closest Palindrome](/practice/code/closest-palindrome/), [Make String Palindrome](/practice/code/make-string-palindrome/), [CountA](/practice/code/counta/), [Cyclic Permutations](/practice/code/cyclic-permutations/) and [Period of a string](/practice/code/period-of-a-string/). The map gives a one-line description of each and not its statement, so the statements on the site are our own: Closest Palindrome asks whether **exactly one** change can make a palindrome, Cyclic Permutations counts the turns of B that equal A, and the period is the length of the shortest prefix that makes the whole string when it is written whole times.

After this lecture you will be able to:

- find every place of a pattern in a text with a rolling hash, and say why a hash match must be checked
- build the lps array and explain, in one sentence, why the place in the text never moves back
- search with the lps array in O(n + m), and say the bound on the number of looks
- build the Z-array with the box `[l, r)` and search with `pattern + "#" + text`
- turn a question about a period, a palindrome in front or the turns of a string into a search

> [!key] A pattern is found in O(n + m) when what was learned from a failed match is kept: a rolling hash keeps the number of the window, the lps array keeps how much of the pattern still matches, and the Z-array keeps a box of letters that are a copy of the start. The lps and the Z arrays say about the pattern itself how it overlaps with itself, and so also answer the period of a string, the shortest palindrome by adding in front, and the turns that equal another string. A separator that is in neither string, such as `#`, stops a match from running over the join of two strings.

## A puzzle: the crossword scribble

A friend scribbles the word `abra` in a row of letters, `abracadabra`, and asks you to circle every copy. You do not start again at the second letter each time: after you read `abra` at the start, the last letter `a` is also the first letter of the next copy, and you know to look at it again. When you read `abrc` instead, you do not go back to the second letter of this try: you know the first three letters `abr` were right, and no start of `abra` can begin inside `abr`, so you jump past it. That is the whole idea of KMP: **use what the failed match already told you**. The first ladder starts from the plain way.

## Rabin-Karp: a number for every window

A text and a pattern are strings; find every start place where the pattern occurs.

### By hand

At which places does `abra` occur in `abracadabra`?

<details>
<summary>Answer</summary>

At places **0** and **7**: `abra` at the start and `abra` at the end. There is no overlap here, but a pattern such as `aa` in `aaaa` occurs at 0, 1 and 2.

</details>

### Step 1: the slow way

Try every start place, and compare letters from the pattern's first letter until one differs.

````carousel

```python
# Where does the pattern occur in the text? Try every start place and
# compare letters until one differs. `looks` counts the comparisons.
def find_slow(text, pattern):
    places = []
    looks = 0
    for start in range(len(text) - len(pattern) + 1):
        k = 0
        while k < len(pattern):
            looks += 1
            if text[start + k] != pattern[k]:
                break
            k += 1
        if k == len(pattern):
            places.append(start)
    return places, looks


places, looks = find_slow("abracadabra", "abra")
print(*places, "after", looks, "comparisons")

# The worst case: a text of 2,000 a, and a pattern of 99 a and one b.
places, looks = find_slow("a" * 2000, "a" * 99 + "b")
print(len(places), "places,", looks, "comparisons")
```

```text
0 7 after 16 comparisons
0 places, 190100 comparisons
```

<!-- slide -->

```javascript
// Where does the pattern occur in the text? Try every start place and
// compare letters until one differs. `looks` counts the comparisons.
function findSlow(text, pattern) {
  const places = [];
  let looks = 0;
  for (let start = 0; start + pattern.length <= text.length; start++) {
    let k = 0;
    while (k < pattern.length) {
      looks += 1;
      if (text[start + k] !== pattern[k]) break;
      k += 1;
    }
    if (k === pattern.length) places.push(start);
  }
  return [places, looks];
}

const [places, looks] = findSlow("abracadabra", "abra");
console.log(...places, "after", looks, "comparisons");

// The worst case: a text of 2,000 a, and a pattern of 99 a and one b.
const [none, many] = findSlow("a".repeat(2000), "a".repeat(99) + "b");
console.log(none.length, "places,", many, "comparisons");
```

```text
0 7 after 16 comparisons
0 places, 190100 comparisons
```

````

For `abracadabra` the slow way compares 16 letters. For a text of 2,000 letters `a` and a pattern of 99 `a` and one `b`, every start place matches 99 letters before the `b` fails, so it is **190,100** comparisons (1,901 places × 100): n × m in the worst case.

### Step 2: a number for the window

A window of m letters can be written as a number: its letters are digits in base 131, kept small by `% mod`. Sliding the window one place takes the first letter off (its digit has the weight `131^(m - 1)`) and puts the next letter on, in a few steps, **however long the pattern is**. Two equal windows have equal numbers, so only the windows that have the pattern's number need a closer look. But two different windows can have the same number: here the modulus is tiny on purpose.

````carousel

```python
# A hash of each window of the text: the letters as digits of a number
# in base 131, kept small by `% mod`. Sliding one place takes the first
# letter off and puts the next on, in a few steps, however long the
# pattern is. Equal hashes may be a coincidence: here the modulus is tiny
# on purpose, to see how often.
def hash_matches(text, pattern, mod):
    base = 131
    m = len(pattern)
    top = pow(base, m - 1, mod)
    want = 0
    window = 0
    for k in range(m):
        want = (want * base + ord(pattern[k])) % mod
        window = (window * base + ord(text[k])) % mod
    places = []
    for start in range(len(text) - m + 1):
        if window == want:
            places.append(start)
        if start + m < len(text):
            window = (window - ord(text[start]) * top) % mod
            window = (window * base + ord(text[start + m])) % mod
    return places


x = 17
text = ""
for _ in range(3000):
    x = (x * 7919 + 13) % 1000003
    text += "ab"[x % 2]
pattern = "abbabaab"
real = [i for i in range(len(text) - 7) if text[i:i + 8] == pattern]
print(len(real), "real matches")
tiny = len(hash_matches(text, pattern, 31))
print(tiny, "hash matches with the modulus 31")
big = len(hash_matches(text, pattern, 1000000007))
print(big, "with the modulus 10**9 + 7")
```

```text
8 real matches
91 hash matches with the modulus 31
8 with the modulus 10**9 + 7
```

<!-- slide -->

```javascript
// A hash of each window of the text: the letters as digits of a number
// in base 131, kept small by `% mod`. Sliding one place takes the first
// letter off and puts the next on, in a few steps, however long the
// pattern is. Equal hashes may be a coincidence: here the modulus is tiny
// on purpose, to see how often.
function hashMatches(text, pattern, mod) {
  const base = 131;
  const m = pattern.length;
  let top = 1;
  for (let k = 1; k < m; k++) top = (top * base) % mod;
  let want = 0;
  let window = 0;
  for (let k = 0; k < m; k++) {
    want = (want * base + pattern.charCodeAt(k)) % mod;
    window = (window * base + text.charCodeAt(k)) % mod;
  }
  const places = [];
  for (let start = 0; start + m <= text.length; start++) {
    if (window === want) places.push(start);
    if (start + m < text.length) {
      const out = (text.charCodeAt(start) * top) % mod;
      window = (window - out + mod) % mod;
      window = (window * base + text.charCodeAt(start + m)) % mod;
    }
  }
  return places;
}

let x = 17;
let text = "";
for (let i = 0; i < 3000; i++) {
  x = (x * 7919 + 13) % 1000003;
  text += "ab"[x % 2];
}
const pattern = "abbabaab";
let real = 0;
for (let i = 0; i + 8 <= text.length; i++) {
  if (text.slice(i, i + 8) === pattern) real += 1;
}
console.log(real, "real matches");
const tiny = hashMatches(text, pattern, 31).length;
console.log(tiny, "hash matches with the modulus 31");
const big = hashMatches(text, pattern, 1000000007).length;
console.log(big, "with the modulus 10**9 + 7");
```

```text
8 real matches
91 hash matches with the modulus 31
8 with the modulus 10**9 + 7
```

````

In a text of 3,000 random letters `a` and `b` there are 8 real matches of an 8-letter pattern, and with the modulus 31 there are **91** places where the numbers are equal: 83 are a coincidence. With the modulus 10⁹ + 7 the 8 real ones are the only ones. A hash can say "equal" for different windows, so a match of numbers is **never the answer**, only a reason to look.

### Step 3: Rabin-Karp, with a check

When the numbers of the window and of the pattern are equal, compare the letters to be sure, and count it as a place only if they are the same.

````carousel

```python
# Rabin-Karp: when the hashes are equal, compare the letters to be sure.
# `checked` counts the letters compared while verifying.
def rabin_karp(text, pattern):
    base = 131
    mod = 1000000007
    m = len(pattern)
    if m > len(text):
        return [], 0, 0
    top = pow(base, m - 1, mod)
    want = 0
    window = 0
    for k in range(m):
        want = (want * base + ord(pattern[k])) % mod
        window = (window * base + ord(text[k])) % mod
    places = []
    equal = 0
    checked = 0
    for start in range(len(text) - m + 1):
        if window == want:
            equal += 1
            k = 0
            while k < m and text[start + k] == pattern[k]:
                k += 1
                checked += 1
            if k == m:
                places.append(start)
        if start + m < len(text):
            window = (window - ord(text[start]) * top) % mod
            window = (window * base + ord(text[start + m])) % mod
    return places, equal, checked


places, equal, checked = rabin_karp("abracadabra", "abra")
print(*places, "after", equal, "hits,", checked, "checked")

# 100,000 letters, and a pattern that is nowhere in the text.
places, equal, checked = rabin_karp("a" * 100000, "a" * 99 + "b")
print(len(places), "places;", equal, "hits;", checked, "checked")

# The honest worst case: every window is a real match.
places, equal, checked = rabin_karp("a" * 2000, "a" * 50)
print(len(places), "places;", equal, "hits;", checked, "checked")


def slow(text, pattern):
    return [i for i in range(len(text) - len(pattern) + 1)
            if text[i:i + len(pattern)] == pattern]


x = 17
wrong = 0
for t in range(300):
    x = (x * 7919 + 13) % 1000003
    n = x % 30
    text = ""
    for _ in range(n):
        x = (x * 7919 + 13) % 1000003
        text += "ab"[x % 2]
    x = (x * 7919 + 13) % 1000003
    size = 1 + x % 4
    pattern = ""
    for _ in range(size):
        x = (x * 7919 + 13) % 1000003
        pattern += "ab"[x % 2]
    if rabin_karp(text, pattern)[0] != slow(text, pattern):
        wrong += 1
print("wrong:", wrong)
```

```text
0 7 after 2 hits, 8 checked
0 places; 0 hits; 0 checked
1951 places; 1951 hits; 97550 checked
wrong: 0
```

<!-- slide -->

```javascript
// Rabin-Karp: when the hashes are equal, compare the letters to be sure.
// `checked` counts the letters compared while verifying.
function rabinKarp(text, pattern) {
  const base = 131;
  const mod = 1000000007;
  const m = pattern.length;
  if (m > text.length) return [[], 0, 0];
  let top = 1;
  for (let k = 1; k < m; k++) top = (top * base) % mod;
  let want = 0;
  let window = 0;
  for (let k = 0; k < m; k++) {
    want = (want * base + pattern.charCodeAt(k)) % mod;
    window = (window * base + text.charCodeAt(k)) % mod;
  }
  const places = [];
  let equal = 0;
  let checked = 0;
  for (let start = 0; start + m <= text.length; start++) {
    if (window === want) {
      equal += 1;
      let k = 0;
      while (k < m && text[start + k] === pattern[k]) {
        k += 1;
        checked += 1;
      }
      if (k === m) places.push(start);
    }
    if (start + m < text.length) {
      const out = (text.charCodeAt(start) * top) % mod;
      window = (window - out + mod) % mod;
      window = (window * base + text.charCodeAt(start + m)) % mod;
    }
  }
  return [places, equal, checked];
}

let [places, equal, checked] = rabinKarp("abracadabra", "abra");
console.log(...places, "after", equal, "hits,", checked, "checked");

// 100,000 letters, and a pattern that is nowhere in the text.
const odd = "a".repeat(99) + "b";
[places, equal, checked] = rabinKarp("a".repeat(100000), odd);
console.log(places.length, "places;", equal, "hits;", checked, "checked");

// The honest worst case: every window is a real match.
[places, equal, checked] = rabinKarp("a".repeat(2000), "a".repeat(50));
console.log(places.length, "places;", equal, "hits;", checked, "checked");

function slow(text, pattern) {
  const found = [];
  for (let i = 0; i + pattern.length <= text.length; i++) {
    if (text.slice(i, i + pattern.length) === pattern) found.push(i);
  }
  return found;
}

let x = 17;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  x = (x * 7919 + 13) % 1000003;
  const n = x % 30;
  let text = "";
  for (let i = 0; i < n; i++) {
    x = (x * 7919 + 13) % 1000003;
    text += "ab"[x % 2];
  }
  x = (x * 7919 + 13) % 1000003;
  const size = 1 + (x % 4);
  let pattern = "";
  for (let i = 0; i < size; i++) {
    x = (x * 7919 + 13) % 1000003;
    pattern += "ab"[x % 2];
  }
  const fast = rabinKarp(text, pattern)[0].join();
  if (fast !== slow(text, pattern).join()) wrong++;
}
console.log("wrong:", wrong);
```

```text
0 7 after 2 hits, 8 checked
0 places; 0 hits; 0 checked
1951 places; 1951 hits; 97550 checked
wrong: 0
```

````

On `abracadabra`: 2 hits and 8 letters checked (2 × 4), both real. For a text of 100,000 letters `a` and a pattern that is not in it, no hash is equal, so nothing is checked. The honest worst case is a text where **every** window is a real match (2,000 letters `a` and a pattern of 50): 1,951 hits and 97,550 letters checked, as slow as step 1. Checked against step 1 on 300 random inputs: **0 wrong**. Rabin-Karp is O(n + m) when matches are few, and it is easy to use for many patterns of one length at once (one table of numbers). The two next ideas never depend on luck.

## KMP: the lps array

[Make String Palindrome](/practice/code/make-string-palindrome/) and [Period of a string](/practice/code/period-of-a-string/) use the array of this section.

For a string `p`, `lps[i]` ("longest proper prefix that is also a suffix") is the length of the longest start of `p[:i + 1]` that is **shorter than the whole** and is also its end. Such a start is a **border**.

### By hand

What is the lps array of `abacabab`?

<details>
<summary>Answer</summary>

**0 0 1 0 1 2 3 2**. For `abacaba` (the first seven letters) the longest border is `aba`, of length 3. The next letter is `b`, and the border `aba` would need a `c` next (the pattern's place 3 is `c`), so it falls back to the border of `aba`, which is `a` (length 1); `a` is followed in the pattern by `b`, and the new letter is `b`, so the border grows to `ab`: length 2.

</details>

### Step 1: the slow way

For every place, try every length from the longest down, and compare the two pieces.

````carousel

```python
# lps[i] is the length of the longest proper prefix of pattern[:i + 1]
# that is also its suffix (a "border"). Slow: try every length, from the
# longest down, and compare the letters. `looks` counts the comparisons.
def lps_slow(p):
    out = []
    looks = 0
    for i in range(len(p)):
        size = i
        while size > 0:
            same = True
            for k in range(size):
                looks += 1
                if p[k] != p[i + 1 - size + k]:
                    same = False
                    break
            if same:
                break
            size -= 1
        out.append(size)
    return out, looks


out, looks = lps_slow("abacabab")
print(*out, "after", looks, "comparisons")
out, looks = lps_slow("a" * 199 + "b")
print(out[-1], out[-2], "after", looks, "comparisons")
```

```text
0 0 1 0 1 2 3 2 after 36 comparisons
0 198 after 39601 comparisons
```

<!-- slide -->

```javascript
// lps[i] is the length of the longest proper prefix of pattern[:i + 1]
// that is also its suffix (a "border"). Slow: try every length, from the
// longest down, and compare the letters. `looks` counts the comparisons.
function lpsSlow(p) {
  const out = [];
  let looks = 0;
  for (let i = 0; i < p.length; i++) {
    let size = i;
    while (size > 0) {
      let same = true;
      for (let k = 0; k < size; k++) {
        looks += 1;
        if (p[k] !== p[i + 1 - size + k]) {
          same = false;
          break;
        }
      }
      if (same) break;
      size -= 1;
    }
    out.push(size);
  }
  return [out, looks];
}

let [out, looks] = lpsSlow("abacabab");
console.log(...out, "after", looks, "comparisons");
[out, looks] = lpsSlow("a".repeat(199) + "b");
const last = out.length - 1;
console.log(out[last], out[last - 1], "after", looks, "comparisons");
```

```text
0 0 1 0 1 2 3 2 after 36 comparisons
0 198 after 39601 comparisons
```

````

For `abacabab` it takes 36 comparisons, and for `aaa...ab` (199 letters `a` and a `b`) it takes **39,601**: about the square of the length: the pieces are long and almost equal, so every try compares many letters.

### Step 2: fall back, and never go back in the text

Build the array from left to right. Keep `k`, the length of the border of the part read so far. The next letter `p[i]` extends it when `p[i] == p[k]`: then `k + 1` is the new border. When it does not, the border of length `k` cannot be extended, but a shorter border might: the next shorter border of the part read is the border of the border, `lps[k - 1]`. Fall back to it, and try again; at `k = 0` there is nothing shorter. Each letter of the pattern raises `k` by at most 1, and each fall back lowers it, so the total number of comparisons is at most **2 × m**.

The search is the **same walk** over the text. Keep `k`, the matched part of the pattern. When `text[i] == p[k]`, `k` goes up. When it does not, `k` falls back to `lps[k - 1]` and the **same** text letter is tried again: the place in the text never moves back. When `k` reaches `m`, a match ends at `i`; fall back to `lps[m - 1]` so that a match that overlaps this one is not missed.

<!-- play: kmp-match -->
````carousel

```python
# KMP. Build the lps array once, in about 2 * len(pattern) comparisons:
# when the next letter does not extend the border of length k, fall back
# to the next shorter border, lps[k - 1]. Then run the same walk over the
# text: the matched length k only falls back, never the place in the text.
def build_lps(p):
    lps = [0] * len(p)
    k = 0
    looks = 0
    for i in range(1, len(p)):
        while True:
            looks += 1
            if p[i] == p[k]:
                k += 1
                break
            if k == 0:
                break
            k = lps[k - 1]
        lps[i] = k
    return lps, looks


def kmp_find(text, p):
    lps, looks = build_lps(p)
    k = 0
    places = []
    for i in range(len(text)):
        while True:
            looks += 1
            if text[i] == p[k]:
                k += 1
                break
            if k == 0:
                break
            k = lps[k - 1]
        if k == len(p):
            places.append(i - len(p) + 1)
            k = lps[k - 1]
    return places, looks


lps, looks = build_lps("abacabab")
print(*lps, "after", looks, "comparisons")
places, looks = kmp_find("abracadabra", "abra")
print(*places, "after", looks, "comparisons")

# The worst case of step 1 in the last ladder: 2,000 a and a pattern of
# 99 a and one b. The comparisons stay below 2 * (text + pattern).
places, looks = kmp_find("a" * 2000, "a" * 99 + "b")
print(len(places), "places,", looks, "comparisons")


# The slow ways from step 1 and the last ladder, for the check.
def lps_slow(p):
    out = []
    for i in range(len(p)):
        size = i
        while size > 0 and p[:size] != p[i + 1 - size:i + 1]:
            size -= 1
        out.append(size)
    return out


def find_slow(t, p):
    return [i for i in range(len(t) - len(p) + 1) if t[i:i + len(p)] == p]


x = 17
wrong = 0
for t in range(300):
    x = (x * 7919 + 13) % 1000003
    n = x % 30
    text = ""
    for _ in range(n):
        x = (x * 7919 + 13) % 1000003
        text += "ab"[x % 2]
    x = (x * 7919 + 13) % 1000003
    size = 1 + x % 6
    pattern = ""
    for _ in range(size):
        x = (x * 7919 + 13) % 1000003
        pattern += "ab"[x % 2]
    if build_lps(pattern)[0] != lps_slow(pattern):
        wrong += 1
    if kmp_find(text, pattern)[0] != find_slow(text, pattern):
        wrong += 1
print("wrong:", wrong)
```

```text
0 0 1 0 1 2 3 2 after 9 comparisons
0 7 after 16 comparisons
0 places, 4098 comparisons
wrong: 0
```

<!-- slide -->

```javascript
// KMP. Build the lps array once, in about 2 * len(pattern) comparisons:
// when the next letter does not extend the border of length k, fall back
// to the next shorter border, lps[k - 1]. Then run the same walk over the
// text: the matched length k only falls back, never the place in the text.
function buildLps(p) {
  const lps = new Array(p.length).fill(0);
  let k = 0;
  let looks = 0;
  for (let i = 1; i < p.length; i++) {
    for (;;) {
      looks += 1;
      if (p[i] === p[k]) {
        k += 1;
        break;
      }
      if (k === 0) break;
      k = lps[k - 1];
    }
    lps[i] = k;
  }
  return [lps, looks];
}

function kmpFind(text, p) {
  const [lps, built] = buildLps(p);
  let looks = built;
  let k = 0;
  const places = [];
  for (let i = 0; i < text.length; i++) {
    for (;;) {
      looks += 1;
      if (text[i] === p[k]) {
        k += 1;
        break;
      }
      if (k === 0) break;
      k = lps[k - 1];
    }
    if (k === p.length) {
      places.push(i - p.length + 1);
      k = lps[k - 1];
    }
  }
  return [places, looks];
}

let [lps, looks] = buildLps("abacabab");
console.log(...lps, "after", looks, "comparisons");
let [places, steps] = kmpFind("abracadabra", "abra");
console.log(...places, "after", steps, "comparisons");

// The worst case of step 1 in the last ladder: 2,000 a and a pattern of
// 99 a and one b. The comparisons stay below 2 * (text + pattern).
[places, steps] = kmpFind("a".repeat(2000), "a".repeat(99) + "b");
console.log(places.length, "places,", steps, "comparisons");

// The slow ways from step 1 and the last ladder, for the check.
function lpsSlow(p) {
  const out = [];
  for (let i = 0; i < p.length; i++) {
    let size = i;
    const end = i + 1;
    const same = (n) => p.slice(0, n) === p.slice(end - n, end);
    while (size > 0 && !same(size)) size -= 1;
    out.push(size);
  }
  return out;
}

function findSlow(t, p) {
  const found = [];
  for (let i = 0; i + p.length <= t.length; i++) {
    if (t.slice(i, i + p.length) === p) found.push(i);
  }
  return found;
}

let x = 17;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  x = (x * 7919 + 13) % 1000003;
  const n = x % 30;
  let text = "";
  for (let i = 0; i < n; i++) {
    x = (x * 7919 + 13) % 1000003;
    text += "ab"[x % 2];
  }
  x = (x * 7919 + 13) % 1000003;
  const size = 1 + (x % 6);
  let pattern = "";
  for (let i = 0; i < size; i++) {
    x = (x * 7919 + 13) % 1000003;
    pattern += "ab"[x % 2];
  }
  if (buildLps(pattern)[0].join() !== lpsSlow(pattern).join()) wrong++;
  const found = kmpFind(text, pattern)[0].join();
  if (found !== findSlow(text, pattern).join()) wrong++;
}
console.log("wrong:", wrong);
```

```text
0 0 1 0 1 2 3 2 after 9 comparisons
0 7 after 16 comparisons
0 places, 4098 comparisons
wrong: 0
```

````

`abacabab` takes 9 comparisons, and `abracadabra` with `abra` takes 16 in all (13 for the search and 3 for the lps array of `abra`). The worst case of step 1 (2,000 letters `a` and a pattern of 99 `a` and a `b`) takes **4,098** comparisons, below 2 × (2,000 + 100) = 4,200, where Rabin-Karp's honest worst case and the slow way took 190,100. Checked against the slow versions on 300 random inputs: **0 wrong**.

### Step 3: what else the lps array answers

The last value `lps[n - 1]` is the length of the longest border of the whole string, and that tells two things.

**The period.** If a string repeats a block of length `p` (`abcabcabc` repeats `abc`), then it has a border of length `n - p`: the string shifted by `p` places agrees with itself. So the **shortest block** is `p = n - lps[n - 1]`, and the string is a whole number of blocks only if `p` divides `n`: `abcab` has the border `ab` and the block 3, which does not divide 5, so its period is 5.

**A palindrome by adding letters in front.** A prefix of `s` that is a palindrome is equal to its own reverse, and the reverse of a prefix of `s` is a suffix of `reverse(s)`. Build the lps array of `s + "#" + reverse(s)`: the last value is the longest prefix of `s` that is also a suffix of the joined string, which is the longest palindromic prefix. The letters to add are the rest. The `#` is in neither string, so the border cannot run over the join.

````carousel

```python
# Two uses of the lps array. The smallest period: the string is a prefix
# repeated whole times when n % (n - lps[n - 1]) == 0, and the prefix is
# n - lps[n - 1] long. Palindrome by adding letters in front: the
# longest palindromic prefix of s is the last lps value of
# s + "#" + reverse(s), and the letters to add are the rest.
def build_lps(p):
    lps = [0] * len(p)
    k = 0
    for i in range(1, len(p)):
        while k > 0 and p[i] != p[k]:
            k = lps[k - 1]
        if p[i] == p[k]:
            k += 1
        lps[i] = k
    return lps


def period(s):
    p = len(s) - build_lps(s)[-1]
    return p if len(s) % p == 0 else len(s)


def letters_to_add(s):
    both = s + "#" + s[::-1]
    return len(s) - build_lps(both)[-1]


print(period("abcabcabc"), period("abcab"), period("aaaa"))
for word in ["abc", "aacecaaa", "aba"]:
    print(word, letters_to_add(word))


# The slow ways, for the check: every length, and every prefix.
def period_slow(s):
    for p in range(1, len(s) + 1):
        if len(s) % p == 0 and s[:p] * (len(s) // p) == s:
            return p


def add_slow(s):
    for size in range(len(s), 0, -1):
        if s[:size] == s[:size][::-1]:
            return len(s) - size


x = 17
wrong = 0
for t in range(300):
    x = (x * 7919 + 13) % 1000003
    n = 1 + x % 12
    s = ""
    for _ in range(n):
        x = (x * 7919 + 13) % 1000003
        s += "ab"[x % 2]
    if period(s) != period_slow(s) or letters_to_add(s) != add_slow(s):
        wrong += 1
print("wrong:", wrong)

# 100,000 letters: a block of 10 repeated 10,000 times, and a long
# palindrome with one letter after it.
print(period("abcdefghij" * 10000))
print(letters_to_add("ab" * 49999 + "c"))
```

```text
3 5 1
abc 2
aacecaaa 1
aba 0
wrong: 0
10
2
```

<!-- slide -->

```javascript
// Two uses of the lps array. The smallest period: the string is a prefix
// repeated whole times when n % (n - lps[n - 1]) == 0, and the prefix is
// n - lps[n - 1] long. Palindrome by adding letters in front: the
// longest palindromic prefix of s is the last lps value of
// s + "#" + reverse(s), and the letters to add are the rest.
function buildLps(p) {
  const lps = new Array(p.length).fill(0);
  let k = 0;
  for (let i = 1; i < p.length; i++) {
    while (k > 0 && p[i] !== p[k]) k = lps[k - 1];
    if (p[i] === p[k]) k += 1;
    lps[i] = k;
  }
  return lps;
}

const reverse = (s) => s.split("").reverse().join("");

function period(s) {
  const lps = buildLps(s);
  const p = s.length - lps[lps.length - 1];
  return s.length % p === 0 ? p : s.length;
}

function lettersToAdd(s) {
  const lps = buildLps(s + "#" + reverse(s));
  return s.length - lps[lps.length - 1];
}

console.log(period("abcabcabc"), period("abcab"), period("aaaa"));
for (const word of ["abc", "aacecaaa", "aba"]) {
  console.log(word, lettersToAdd(word));
}

// The slow ways, for the check: every length, and every prefix.
function periodSlow(s) {
  for (let p = 1; p <= s.length; p++) {
    const whole = s.slice(0, p).repeat(s.length / p) === s;
    if (s.length % p === 0 && whole) return p;
  }
  return 0;
}

function addSlow(s) {
  for (let size = s.length; size > 0; size--) {
    const head = s.slice(0, size);
    if (head === reverse(head)) return s.length - size;
  }
  return 0;
}

let x = 17;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  x = (x * 7919 + 13) % 1000003;
  const n = 1 + (x % 12);
  let s = "";
  for (let i = 0; i < n; i++) {
    x = (x * 7919 + 13) % 1000003;
    s += "ab"[x % 2];
  }
  const bad = period(s) !== periodSlow(s);
  if (bad || lettersToAdd(s) !== addSlow(s)) wrong++;
}
console.log("wrong:", wrong);

// 100,000 letters: a block of 10 repeated 10,000 times, and a long
// palindrome with one letter after it.
console.log(period("abcdefghij".repeat(10000)));
console.log(lettersToAdd("ab".repeat(49999) + "c"));
```

```text
3 5 1
abc 2
aacecaaa 1
aba 0
wrong: 0
10
2
```

````

The periods are 3, 5 and 1; `abc` needs 2 letters (`cbabc`), `aacecaaa` needs 1 and `aba` needs 0. Checked against trying every length and every prefix on 300 random strings: **0 wrong**. For a string of 100,000 letters (a block of 10 repeated 10,000 times) the period is 10, and a long palindrome with one more letter after it needs 2 letters.

## The Z-algorithm: how far a string agrees with itself

[Cyclic Permutations](/practice/code/cyclic-permutations/) uses this array.

For a string `s`, `z[i]` is the length of the longest common start of `s` and the string that starts at place `i` (and `z[0]` is the length of `s`).

### By hand

What is the Z-array of `aabxaab`?

<details>
<summary>Answer</summary>

**7 1 0 0 3 1 0**. At place 1, `abxaab` agrees with `aabxaab` for one letter (`a`). At place 4, `aab` agrees for three letters (it is the whole rest). At place 5, `ab` agrees for one letter (`a`, then `b` against `a`).

</details>

### Step 1: the slow way

For every place, compare letter by letter from the start.

````carousel

```python
# z[i] is the length of the longest common start of the whole string and
# the string from place i on. Slow: compare letter by letter at every i.
def z_slow(s):
    n = len(s)
    z = [0] * n
    z[0] = n
    looks = 0
    for i in range(1, n):
        k = 0
        while i + k < n:
            looks += 1
            if s[k] != s[i + k]:
                break
            k += 1
        z[i] = k
    return z, looks


z, looks = z_slow("aabxaab")
print(*z, "after", looks, "comparisons")
z, looks = z_slow("a" * 1000)
print(z[1], z[500], "after", looks, "comparisons")
```

```text
7 1 0 0 3 1 0 after 10 comparisons
999 500 after 499500 comparisons
```

<!-- slide -->

```javascript
// z[i] is the length of the longest common start of the whole string and
// the string from place i on. Slow: compare letter by letter at every i.
function zSlow(s) {
  const n = s.length;
  const z = new Array(n).fill(0);
  z[0] = n;
  let looks = 0;
  for (let i = 1; i < n; i++) {
    let k = 0;
    while (i + k < n) {
      looks += 1;
      if (s[k] !== s[i + k]) break;
      k += 1;
    }
    z[i] = k;
  }
  return [z, looks];
}

let [z, looks] = zSlow("aabxaab");
console.log(...z, "after", looks, "comparisons");
[z, looks] = zSlow("a".repeat(1000));
console.log(z[1], z[500], "after", looks, "comparisons");
```

```text
7 1 0 0 3 1 0 after 10 comparisons
999 500 after 499500 comparisons
```

````

For `aabxaab` it takes 10 comparisons, and for a string of 1,000 letters `a` it takes **499,500**: every place compares to the end.

### Step 2: the box

Keep the **box** `[l, r)`: the furthest stretch that was found to be a copy of the start of the string. A place `i` inside the box is a copy of place `i - l`, whose answer `z[i - l]` is already known. So it starts at `min(r - i, z[i - l])`, the part that is certainly right, and only compares letters **beyond the box**. When the comparing goes past `r`, the box moves forward. The box only moves forward, so the total number of comparisons is O(n).

````carousel

```python
# The Z-algorithm. Keep the box [l, r): the furthest stretch that was
# found to be a copy of the start of the string. A place i inside the box
# is a copy of place i - l, whose answer is already known, so it starts at
# min(r - i, z[i - l]) and only compares letters beyond the box.
def z_fast(s):
    n = len(s)
    z = [0] * n
    z[0] = n
    l = r = 0
    looks = 0
    for i in range(1, n):
        k = min(r - i, z[i - l]) if i < r else 0
        while i + k < n:
            looks += 1
            if s[k] != s[i + k]:
                break
            k += 1
        z[i] = k
        if i + k > r:
            l, r = i, i + k
    return z, looks


z, looks = z_fast("aabxaab")
print(*z, "after", looks, "comparisons")
z, looks = z_fast("a" * 1000)
print(z[1], z[500], "after", looks, "comparisons")


# The slow way from step 1, for the check.
def z_slow(s):
    z = [len(s)]
    for i in range(1, len(s)):
        k = 0
        while i + k < len(s) and s[k] == s[i + k]:
            k += 1
        z.append(k)
    return z


x = 17
wrong = 0
for t in range(300):
    x = (x * 7919 + 13) % 1000003
    n = 1 + x % 30
    s = ""
    for _ in range(n):
        x = (x * 7919 + 13) % 1000003
        s += "ab"[x % 2]
    if z_fast(s)[0] != z_slow(s):
        wrong += 1
print("wrong:", wrong)
```

```text
7 1 0 0 3 1 0 after 9 comparisons
999 500 after 999 comparisons
wrong: 0
```

<!-- slide -->

```javascript
// The Z-algorithm. Keep the box [l, r): the furthest stretch that was
// found to be a copy of the start of the string. A place i inside the box
// is a copy of place i - l, whose answer is already known, so it starts at
// min(r - i, z[i - l]) and only compares letters beyond the box.
function zFast(s) {
  const n = s.length;
  const z = new Array(n).fill(0);
  z[0] = n;
  let l = 0;
  let r = 0;
  let looks = 0;
  for (let i = 1; i < n; i++) {
    let k = i < r ? Math.min(r - i, z[i - l]) : 0;
    while (i + k < n) {
      looks += 1;
      if (s[k] !== s[i + k]) break;
      k += 1;
    }
    z[i] = k;
    if (i + k > r) {
      l = i;
      r = i + k;
    }
  }
  return [z, looks];
}

let [z, looks] = zFast("aabxaab");
console.log(...z, "after", looks, "comparisons");
[z, looks] = zFast("a".repeat(1000));
console.log(z[1], z[500], "after", looks, "comparisons");

// The slow way from step 1, for the check.
function zSlow(s) {
  const out = [s.length];
  for (let i = 1; i < s.length; i++) {
    let k = 0;
    while (i + k < s.length && s[k] === s[i + k]) k += 1;
    out.push(k);
  }
  return out;
}

let x = 17;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  x = (x * 7919 + 13) % 1000003;
  const n = 1 + (x % 30);
  let s = "";
  for (let i = 0; i < n; i++) {
    x = (x * 7919 + 13) % 1000003;
    s += "ab"[x % 2];
  }
  if (zFast(s)[0].join() !== zSlow(s).join()) wrong++;
}
console.log("wrong:", wrong);
```

```text
7 1 0 0 3 1 0 after 9 comparisons
999 500 after 999 comparisons
wrong: 0
```

````

`aabxaab` takes 9 comparisons, and 1,000 letters `a` take **999**, where step 1 took 499,500. Checked against step 1 on 300 random strings: **0 wrong**.

### Step 3: search, and the turns of a string

To search, build the Z-array of `pattern + "#" + text`. The pattern occurs at place `i` of the text when `z` at place `m + 1 + i` is `m`, the whole pattern; the `#` (a letter that is in neither string) stops any match from running on.

The turns of a string: a **turn** of `b` by `i` places moves the first `i` letters to the end, `b[i:] + b[:i]`. The turns of `b` are exactly the windows of length `n` that start in the first `n` places of `b + b`. So the turns of `b` that equal `a` are the places where `a` occurs in `b + b`, counted for the starts `0` to `n - 1`.

````carousel

```python
# Search with the Z-array of pattern + "#" + text: the pattern occurs at
# place i of the text when z there is the whole pattern length. The "#"
# (a letter that is in neither string) stops any match from running on.
def z_array(s):
    n = len(s)
    z = [0] * n
    z[0] = n
    l = r = 0
    for i in range(1, n):
        k = min(r - i, z[i - l]) if i < r else 0
        while i + k < n and s[k] == s[i + k]:
            k += 1
        z[i] = k
        if i + k > r:
            l, r = i, i + k
    return z


def find_z(text, pattern):
    z = z_array(pattern + "#" + text)
    m = len(pattern)
    return [i - m - 1 for i in range(m + 1, len(z)) if z[i] == m]


print(*find_z("abracadabra", "abra"))


# Cyclic permutations: how many of the n turns of B (move the first i
# letters to the end) equal A? The turns of B are the windows of length n
# that start in the first n places of B + B.
def turns_equal(a, b):
    n = len(a)
    z = z_array(a + "#" + b + b)
    return sum(1 for i in range(n) if z[n + 1 + i] == n)


print(turns_equal("1001", "0110"), turns_equal("0101", "0101"))
print(turns_equal("10", "11"), turns_equal("1010", "0101"))


# The slow ways, for the check.
def find_slow(t, p):
    return [i for i in range(len(t) - len(p) + 1) if t[i:i + len(p)] == p]


def turns_slow(a, b):
    return sum(1 for i in range(len(b)) if b[i:] + b[:i] == a)


x = 17
wrong = 0
for t in range(300):
    x = (x * 7919 + 13) % 1000003
    n = 1 + x % 10
    a = b = ""
    for _ in range(n):
        x = (x * 7919 + 13) % 1000003
        a += "01"[x % 2]
        x = (x * 7919 + 13) % 1000003
        b += "01"[x % 2]
    if turns_equal(a, b) != turns_slow(a, b):
        wrong += 1
    if find_z(b, a[:3]) != find_slow(b, a[:3]):
        wrong += 1
print("wrong:", wrong)

# 100,000 letters: 0101...01 against itself and against its turn by one.
a = "01" * 50000
print(turns_equal(a, a), turns_equal(a, "10" * 50000))
```

```text
0 7
1 2
0 2
wrong: 0
50000 50000
```

<!-- slide -->

```javascript
// Search with the Z-array of pattern + "#" + text: the pattern occurs at
// place i of the text when z there is the whole pattern length. The "#"
// (a letter that is in neither string) stops any match from running on.
function zArray(s) {
  const n = s.length;
  const z = new Array(n).fill(0);
  z[0] = n;
  let l = 0;
  let r = 0;
  for (let i = 1; i < n; i++) {
    let k = i < r ? Math.min(r - i, z[i - l]) : 0;
    while (i + k < n && s[k] === s[i + k]) k += 1;
    z[i] = k;
    if (i + k > r) {
      l = i;
      r = i + k;
    }
  }
  return z;
}

function findZ(text, pattern) {
  const z = zArray(pattern + "#" + text);
  const m = pattern.length;
  const found = [];
  for (let i = m + 1; i < z.length; i++) {
    if (z[i] === m) found.push(i - m - 1);
  }
  return found;
}

console.log(...findZ("abracadabra", "abra"));

// Cyclic permutations: how many of the n turns of B (move the first i
// letters to the end) equal A? The turns of B are the windows of length n
// that start in the first n places of B + B.
function turnsEqual(a, b) {
  const n = a.length;
  const z = zArray(a + "#" + b + b);
  let count = 0;
  for (let i = 0; i < n; i++) if (z[n + 1 + i] === n) count += 1;
  return count;
}

console.log(turnsEqual("1001", "0110"), turnsEqual("0101", "0101"));
console.log(turnsEqual("10", "11"), turnsEqual("1010", "0101"));

// The slow ways, for the check.
function findSlow(t, p) {
  const found = [];
  for (let i = 0; i + p.length <= t.length; i++) {
    if (t.slice(i, i + p.length) === p) found.push(i);
  }
  return found;
}

function turnsSlow(a, b) {
  let count = 0;
  for (let i = 0; i < b.length; i++) {
    if (b.slice(i) + b.slice(0, i) === a) count++;
  }
  return count;
}

let x = 17;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  x = (x * 7919 + 13) % 1000003;
  const n = 1 + (x % 10);
  let a = "";
  let b = "";
  for (let i = 0; i < n; i++) {
    x = (x * 7919 + 13) % 1000003;
    a += "01"[x % 2];
    x = (x * 7919 + 13) % 1000003;
    b += "01"[x % 2];
  }
  if (turnsEqual(a, b) !== turnsSlow(a, b)) wrong++;
  const head = a.slice(0, 3);
  if (findZ(b, head).join() !== findSlow(b, head).join()) wrong++;
}
console.log("wrong:", wrong);

// 100,000 letters: 0101...01 against itself and against its turn by one.
const alt = "01".repeat(50000);
console.log(turnsEqual(alt, alt), turnsEqual(alt, "10".repeat(50000)));
```

```text
0 7
1 2
0 2
wrong: 0
50000 50000
```

````

`abra` is found at 0 and 7. `1001` and `0110`: 1 turn is equal (by 2 places). `0101` against itself: 2 turns (by 0 and by 2), `10` against `11`: none, `1010` against `0101`: 2. Checked against writing every turn on 300 random pairs: **0 wrong**. For two strings of 100,000 letters (`01` repeated 50,000 times) the answer is 50,000, and no string was written out.

## Three short ones: look only at the places that decide

### Smallest Prefix String

[Smallest Prefix String](/practice/code/smallest-prefix-string/): the smallest string made of a non-empty prefix of `a` followed by a non-empty prefix of `b`.

#### By hand

What is the smallest word from `abba` and `cdc`? And from `abb` and `abz`?

<details>
<summary>Answer</summary>

`abba` and `cdc`: **abbac**. Take all of `abba` (every letter is smaller than `c`) and one letter of `cdc`. `abb` and `abz`: **aa**. The first letter of `abb` is `a`. The next letter `b` is not smaller than the first letter of `abz`, which is `a`, so it is not taken: `a` + `a`.

</details>

#### Step 1: the slow way

Build every pair and keep the smallest.

````carousel

```python
# The smallest string made of a non-empty prefix of a and a non-empty
# prefix of b. Slow: build every pair and keep the smallest.
def smallest_slow(a, b):
    best = None
    builds = 0
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            builds += 1
            word = a[:i] + b[:j]
            if best is None or word < best:
                best = word
    return best, builds


# Fast: only b[0] from b (a longer prefix of b only adds letters). From
# a, keep taking letters while they are smaller than b[0]; a letter that
# is equal or bigger makes the word no smaller.
def smallest(a, b):
    i = 1
    while i < len(a) and a[i] < b[0]:
        i += 1
    return a[:i] + b[0]


print(*smallest_slow("abba", "cdc"), smallest("abba", "cdc"))
print(*smallest_slow("dba", "bcd"), smallest("dba", "bcd"))
print(*smallest_slow("abb", "abz"), smallest("abb", "abz"))

x = 17
wrong = 0
for t in range(300):
    words = []
    for _ in range(2):
        x = (x * 7919 + 13) % 1000003
        size = 1 + x % 7
        word = ""
        for _ in range(size):
            x = (x * 7919 + 13) % 1000003
            word += "abc"[x % 3]
        words.append(word)
    if smallest(*words) != smallest_slow(*words)[0]:
        wrong += 1
print("wrong:", wrong)
first = "a" * 100 + "b" * 100
long = smallest_slow(first, "c" * 100)
print(long[1], "builds for 200 and 100 letters")
```

```text
abbac 12 abbac
db 9 db
aa 9 aa
wrong: 0
20000 builds for 200 and 100 letters
```

<!-- slide -->

```javascript
// The smallest string made of a non-empty prefix of a and a non-empty
// prefix of b. Slow: build every pair and keep the smallest.
function smallestSlow(a, b) {
  let best = null;
  let builds = 0;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      builds += 1;
      const word = a.slice(0, i) + b.slice(0, j);
      if (best === null || word < best) best = word;
    }
  }
  return [best, builds];
}

// Fast: only b[0] from b (a longer prefix of b only adds letters). From
// a, keep taking letters while they are smaller than b[0]; a letter that
// is equal or bigger makes the word no smaller.
function smallest(a, b) {
  let i = 1;
  while (i < a.length && a[i] < b[0]) i += 1;
  return a.slice(0, i) + b[0];
}

for (const [a, b] of [["abba", "cdc"], ["dba", "bcd"], ["abb", "abz"]]) {
  console.log(...smallestSlow(a, b), smallest(a, b));
}

let x = 17;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const words = [];
  for (let k = 0; k < 2; k++) {
    x = (x * 7919 + 13) % 1000003;
    const size = 1 + (x % 7);
    let word = "";
    for (let i = 0; i < size; i++) {
      x = (x * 7919 + 13) % 1000003;
      word += "abc"[x % 3];
    }
    words.push(word);
  }
  if (smallest(...words) !== smallestSlow(...words)[0]) wrong++;
}
console.log("wrong:", wrong);
const first = "a".repeat(100) + "b".repeat(100);
const long = smallestSlow(first, "c".repeat(100));
console.log(long[1], "builds for 200 and 100 letters");
```

```text
abbac 12 abbac
db 9 db
aa 9 aa
wrong: 0
20000 builds for 200 and 100 letters
```

````

`abba` and `cdc` make 12 words; two words of 200 and 100 letters make **20,000**.

#### Step 2: look at the first letter of b

A longer prefix of `b` only adds letters at the end, and a word is smaller than a longer word that starts with it, so only the first letter of `b` is needed. From `a`, take the first letter (the prefix must not be empty), then keep taking letters while they are **strictly smaller** than `b[0]`. A letter that is bigger makes the word bigger; an equal letter makes the first word end one letter earlier than the second would, and the shorter one is smaller, so it is not taken. Checked against step 1 on 300 random pairs: **0 wrong**; the walk is O(len(a)).

### Closest Palindrome

[Closest Palindrome](/practice/code/closest-palindrome/): can the string become a palindrome by changing **exactly one** letter to a different letter?

#### Step 1: the slow way

Try every place and every other letter, and test the result.

````carousel

```python
# Can the string become a palindrome by changing exactly one letter? A
# change that leaves a letter as it is does not count. Slow: try every
# place and every other letter.
def one_change_slow(s):
    tried = 0
    for i in range(len(s)):
        for letter in "abcdefghijklmnopqrstuvwxyz":
            if letter == s[i]:
                continue
            tried += 1
            t = s[:i] + letter + s[i + 1:]
            if t == t[::-1]:
                return True, tried
    return False, tried


# Fast: count the pairs (place i, place n - 1 - i) that differ. One
# change can mend one pair, so exactly one pair must differ; and when no
# pair differs, an odd length has a middle letter that can change.
def one_change(s):
    n = len(s)
    differ = sum(1 for i in range(n // 2) if s[i] != s[n - 1 - i])
    return differ == 1 or (differ == 0 and n % 2 == 1)


for word in ["abca", "abba", "aba", "abcd", "a"]:
    print(word, one_change(word), one_change_slow(word)[0])

x = 17
wrong = 0
for t in range(300):
    x = (x * 7919 + 13) % 1000003
    size = 1 + x % 7
    word = ""
    for _ in range(size):
        x = (x * 7919 + 13) % 1000003
        word += "abc"[x % 3]
    if one_change(word) != one_change_slow(word)[0]:
        wrong += 1
print("wrong:", wrong)
print(one_change_slow("abba" * 50)[1], "tries for a word of 200 that is no")
```

```text
abca True True
abba False False
aba True True
abcd False False
a True True
wrong: 0
5000 tries for a word of 200 that is no
```

<!-- slide -->

```javascript
// Can the string become a palindrome by changing exactly one letter? A
// change that leaves a letter as it is does not count. Slow: try every
// place and every other letter.
const reverse = (s) => s.split("").reverse().join("");

function oneChangeSlow(s) {
  let tried = 0;
  for (let i = 0; i < s.length; i++) {
    for (const letter of "abcdefghijklmnopqrstuvwxyz") {
      if (letter === s[i]) continue;
      tried += 1;
      const t = s.slice(0, i) + letter + s.slice(i + 1);
      if (t === reverse(t)) return [true, tried];
    }
  }
  return [false, tried];
}

// Fast: count the pairs (place i, place n - 1 - i) that differ. One
// change can mend one pair, so exactly one pair must differ; and when no
// pair differs, an odd length has a middle letter that can change.
function oneChange(s) {
  const n = s.length;
  let differ = 0;
  for (let i = 0; i < Math.floor(n / 2); i++) {
    if (s[i] !== s[n - 1 - i]) differ += 1;
  }
  return differ === 1 || (differ === 0 && n % 2 === 1);
}

const show = (flag) => (flag ? "True" : "False");
for (const word of ["abca", "abba", "aba", "abcd", "a"]) {
  console.log(word, show(oneChange(word)), show(oneChangeSlow(word)[0]));
}

let x = 17;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  x = (x * 7919 + 13) % 1000003;
  const size = 1 + (x % 7);
  let word = "";
  for (let i = 0; i < size; i++) {
    x = (x * 7919 + 13) % 1000003;
    word += "abc"[x % 3];
  }
  if (oneChange(word) !== oneChangeSlow(word)[0]) wrong++;
}
console.log("wrong:", wrong);
const tries = oneChangeSlow("abba".repeat(50))[1];
console.log(tries, "tries for a word of 200 that is no");
```

```text
abca True True
abba False False
aba True True
abcd False False
a True True
wrong: 0
5000 tries for a word of 200 that is no
```

````

#### Step 2: count the pairs that differ

A palindrome has `s[i] == s[n - 1 - i]` for every place. One change touches one letter, so it can mend one pair. If **one** pair differs, the answer is yes. If more differ, no. If **none** differs, the string is a palindrome already, and a change must really change a letter: that keeps it a palindrome only for the **middle letter of an odd length**. Checked on 300 random words: **0 wrong**, and 200 letters that cannot be done take 5,000 tries in step 1 and one pass in step 2.

### CountA

[CountA](/practice/code/counta/): the substrings (counted by place) that start and end with `a`.

#### Step 1: the slow way

Try every start and every end.

````carousel

```python
# Count the substrings (by place) that start and end with "a". Slow: try
# every start and every end.
def count_a_slow(s):
    count = 0
    looks = 0
    for i in range(len(s)):
        for j in range(i, len(s)):
            looks += 1
            if s[i] == "a" and s[j] == "a":
                count += 1
    return count, looks


# Fast: a substring is a pair of places with an "a" at each end (or one
# "a" alone). With k letters "a" there are k + k * (k - 1) / 2 of them.
def count_a(s):
    k = s.count("a")
    return k * (k + 1) // 2


print(*count_a_slow("abaca"), count_a("abaca"))
print(*count_a_slow("bcd"), count_a("bcd"))

x = 17
wrong = 0
for t in range(300):
    x = (x * 7919 + 13) % 1000003
    size = x % 12
    word = ""
    for _ in range(size):
        x = (x * 7919 + 13) % 1000003
        word += "abc"[x % 3]
    if count_a(word) != count_a_slow(word)[0]:
        wrong += 1
print("wrong:", wrong)
print(*count_a_slow("a" * 1000))
print(count_a("a" * 100000))
```

```text
6 15 6
0 6 0
wrong: 0
500500 500500
5000050000
```

<!-- slide -->

```javascript
// Count the substrings (by place) that start and end with "a". Slow: try
// every start and every end.
function countASlow(s) {
  let count = 0;
  let looks = 0;
  for (let i = 0; i < s.length; i++) {
    for (let j = i; j < s.length; j++) {
      looks += 1;
      if (s[i] === "a" && s[j] === "a") count += 1;
    }
  }
  return [count, looks];
}

// Fast: a substring is a pair of places with an "a" at each end (or one
// "a" alone). With k letters "a" there are k + k * (k - 1) / 2 of them.
function countA(s) {
  const k = s.split("a").length - 1;
  return (k * (k + 1)) / 2;
}

console.log(...countASlow("abaca"), countA("abaca"));
console.log(...countASlow("bcd"), countA("bcd"));

let x = 17;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  x = (x * 7919 + 13) % 1000003;
  const size = x % 12;
  let word = "";
  for (let i = 0; i < size; i++) {
    x = (x * 7919 + 13) % 1000003;
    word += "abc"[x % 3];
  }
  if (countA(word) !== countASlow(word)[0]) wrong++;
}
console.log("wrong:", wrong);
console.log(...countASlow("a".repeat(1000)));
console.log(countA("a".repeat(100000)));
```

```text
6 15 6
0 6 0
wrong: 0
500500 500500
5000050000
```

````

`abaca` has 6: `a`, `a`, `a`, `aba`, `aca`, `abaca`. With `k` letters `a`, a substring that starts and ends with `a` is one `a` alone (`k` of them) or a pair of two different `a` (`k × (k − 1) / 2`), together `k × (k + 1) / 2`. For 1,000 letters `a` the slow way looks at 500,500 pairs; for 100,000 the formula gives 5,000,050,000 with one pass.

## The day's problems

- **Smallest Prefix String**: one letter of `b` and the smaller letters of `a`. [Solve it](/practice/code/smallest-prefix-string/).
- **Closest Palindrome**: the pairs that differ, and the middle letter. [Solve it](/practice/code/closest-palindrome/).
- **Make String Palindrome**: the lps array of `s + "#" + reverse(s)`. [Solve it](/practice/code/make-string-palindrome/).
- **CountA**: `k × (k + 1) / 2`. [Solve it](/practice/code/counta/).
- **Cyclic Permutations**: the Z-array of `a + "#" + b + b`. [Solve it](/practice/code/cyclic-permutations/).
- **Period of a string**: `n - lps[n - 1]`, when it divides `n`. [Solve it](/practice/code/period-of-a-string/).

## Which tool?

| The problem says | Use | It costs |
|---|---|---|
| find a pattern, short patterns, little repeated | a hash of the window (Rabin-Karp), always checked | O(n + m) usually, O(n × m) in the worst case |
| find a pattern, it must always be fast | the lps array (KMP) | O(n + m) always |
| how far a string agrees with itself, search, turns | the Z-array | O(n) |
| the shortest block that repeats | `n - lps[n - 1]`, if it divides `n` | O(n) |
| a palindrome by adding letters in front | the lps array of `s + "#" + reverse(s)` | O(n) |
| all turns of b that equal a | the Z-array of `a + "#" + b + b` | O(n) |
| many patterns of one length | a table of hashes (Rabin-Karp) | O(n) with a table |

## A recipe

1. **Write the slow way and count its looks:** every start place, every border length, every place's agreement.
2. **Ask what a failed match tells you:** which start places are now impossible, and how much of the match is still good.
3. **Keep that in one array** (the lps array or the Z-array), built in one pass.
4. **Join two strings with a separator** (`#`) that is in neither, so that no match runs over the join.
5. **Check against the slow way** on many small random strings, and on one long string that is almost periodic: the one that makes the slow way slow.
6. **Say the bound:** why the number of looks is at most 2 × (n + m), or why the box only moves forward.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| A hash equal for two windows | compare the letters before counting a place | counting the hash match as the answer |
| A rolling hash | take off the first letter with its weight `base^(m - 1)` first | adding the next letter before removing the old |
| A small modulus | 10⁹ + 7 or bigger, and a check | 31: 91 matches for 8 real ones |
| The lps loop | `while k > 0 and p[i] != p[k]` | one `if`: it falls back only once |
| After a full match in KMP | `k = lps[m - 1]` | `k = 0`: it misses an overlapping match |
| Two strings in one array | a separator in neither string | no separator: a border runs over the join |
| The period | check that `p` divides `n` | `n - lps[n - 1]` alone: `abcab` has the border 2 but the period is 5 |
| Cyclic turns | the starts 0 to n − 1 of `b + b` | counting the start n as well (the turn by n is the turn by 0) |
| Exactly one change | a pair that differs, or the middle of an odd palindrome | `differ <= 1`: an even palindrome would say yes |
| Smallest word of two prefixes | a letter of `a` only when strictly smaller than `b[0]` | `<=`: it makes the word bigger |

## Cheat sheet

| When you see | Think |
|---|---|
| "find the pattern in the text" | KMP (lps array), or Rabin-Karp with a check |
| "longest prefix that is also a suffix" | the lps array |
| "the shortest repeating block" | `n - lps[n - 1]`, when it divides `n` |
| "add letters in front to make a palindrome" | the lps array of `s + "#" + reverse(s)` |
| "how far do two strings agree" | the Z-array |
| "all the turns or rotations of a string" | search in `b + b` |
| "a hash of a window" | verify the letters, or use two moduli |

```mermaid
flowchart TD
  Q["Find a pattern, or ask how a<br>string overlaps with itself"] --> W{"What do you<br>keep?"}
  W -->|"a number per window"| R["Rabin-Karp<br>check every hash match"]
  W -->|"how much still matches"| K["lps array<br>text place never moves back"]
  W -->|"a box of known letters"| Z["Z-array<br>box moves only forward"]
  K --> P["Period: n - lps[n - 1]<br>Palindrome: lps of s # reverse"]
  Z --> C["Search: pattern # text<br>Turns: a # b b"]
  R --> V["Equal hash is not<br>an answer: verify"]
```

## Real-world examples

- **Text search.** Searching a file, a log or a web page for a word is pattern matching, and the fast methods (KMP, Boyer-Moore and others) are made so that a long search does not slow down on repetitive text.
- **Plagiarism detection.** Rabin-Karp's rolling hash is used to look for the sentences of a source in a paper: there are so many sentences that searching for one at a time is impractical, and a table of hashes of one length finds them all in one pass.
- **DNA search.** Finding a short sequence in a genome of billions of letters needs a linear search that never goes back in the text, because the text is too long to read twice.
- **Repeated stretches.** Finding the repeating block of a string (its period) and the places where a string agrees with itself is how repeated data is found, for example in a log with a record that repeats or a file that is the same block many times.
- **Streams.** A program that looks for a signature in a stream of bytes it can read only once cannot go back in the text; keeping the matched length and falling back on a failure, the KMP walk, is made for that.

## Practice

### 1. The lps array by hand

What is the lps array of `aabaaab`?

<details>
<summary>Answer</summary>

**0 1 0 1 2 2 3**. `a`: 0. `aa`: the border `a`, 1. `aab`: 0. `aaba`: `a`, 1. `aabaa`: `aa`, 2. `aabaaa`: the border `aa` would need `b` next (place 2 is `b`) and the new letter is `a`, so it falls back to `a` (length 1), and `a` is followed by `a`, so the border is `aa`: 2. `aabaaab`: `aa` is followed by `b` and the new letter is `b`: 3.

</details>

### 2. The Z-array by hand

What is the Z-array of `abab`?

<details>
<summary>Answer</summary>

**4 0 2 0**. At place 1, `bab` against `abab` agrees for 0 letters. At place 2, `ab` agrees for 2. At place 3, `b` against `a`: 0.

</details>

### 3. The period

What is the period of `aabaab`, of `aabaa` and of `abab`?

<details>
<summary>Answer</summary>

`aabaab`: the longest border is `aab`, so `p = 3` and it divides 6: **3**. `aabaa`: the longest border is `aa`, so `p = 3`, and 3 does not divide 5: **5**. `abab`: the border is `ab`, `p = 2`, it divides 4: **2**.

</details>

### 4. Add in front

How many letters make `abcb` a palindrome by adding in front? And `aabaa`?

<details>
<summary>Answer</summary>

`abcb`: the longest palindromic prefix is `a`, so 3 letters (`bcbabcb`). `aabaa` is a palindrome: **0**.

</details>

### 5. The falling back

In the search for `aaab` in `aaaaaaaab`, what does `k` do when it is 3 and the text letter is `a`?

<details>
<summary>Answer</summary>

`k = 3` means `aaa` is matched, and the next pattern letter is `b`, but the text letter is `a`: a mismatch. `k` falls back to `lps[2] = 2` (the border `aa`), the same text letter is tried again against pattern place 2 (`a`): equal, so `k` is 3 again. The text place never moves back.

</details>

### 6. Rabin-Karp's check

Why is a match of hashes not a place of the pattern?

<details>
<summary>Answer</summary>

Two different windows can have the same number, because the numbers are taken modulo a limited size. With the modulus 31 there were 91 equal numbers for 8 real matches. So the letters are compared before the place is counted.

</details>

### 7. The turns

How many turns of `b = 0110` are equal to `a = 0110`, to `a = 1100` and to `a = 1111`?

<details>
<summary>Answer</summary>

The turns of `0110` by 0, 1, 2 and 3 places are `0110`, `1100`, `1001` and `0011`. So `a = 0110` has **1** (the turn by 0), `a = 1100` has **1** (the turn by 1) and `a = 1111` has **0**.

</details>

### 8. Find the bug

A KMP search sets `k = 0` after a full match. For which input does it miss a match?

<details>
<summary>Answer</summary>

For the text `aaaa` and the pattern `aa`: it should find places 0, 1 and 2. After the match at 0, `k = 0`, so the next match is found at 2 and the one at 1 is missed. Falling back to `lps[m - 1] = 1` keeps the `a` that overlaps.

</details>

## Project: a search lab

1. Write the slow search, Rabin-Karp and KMP, and count the looks of each on a text of 2,000 `a` and the pattern `a`×99 + `b`, on a random text, and on a text where the pattern is everywhere.
2. Write Rabin-Karp with two moduli and measure how often it checks a window that does not match, for a modulus of 31 and of 10⁹ + 7.
3. Write the lps array and the Z-array of the same strings and find the relation: the lps value at the end of a place and the Z values of the places that reach the end.
4. Write the period three ways (every length, the lps array, the Z-array) and check that they agree.
5. Write Cyclic Permutations with the Z-array and with KMP, and check them against writing every turn.
6. A challenge: write the search for the **smallest** string that is a rotation of another, and say why it is not a search.
7. A challenge: change KMP to count the matches of a pattern in a text of 10⁷ letters without storing the places.
8. A challenge: write Rabin-Karp for **two-dimensional** patterns in a grid, and say what the rolling hash is.

## Interview questions

> [!interview] "Find all occurrences of a pattern in a text in linear time."
> Use KMP: build the lps array of the pattern in O(m), then walk the text once, keeping the matched length k. When a letter matches, k goes up. When it does not, k falls back to lps[k - 1] and the same text letter is tried again; the text place never moves back. After a full match, fall back to lps[m - 1] to keep overlaps. O(n + m) time and O(m) memory. The Z-algorithm on `pattern + "#" + text` does the same.

> [!interview] "What is the lps array, and how is it built in linear time?"
> lps[i] is the length of the longest proper prefix of p[:i + 1] that is also its suffix. Keep k, the border of the part read; if the next letter extends it (p[i] == p[k]) k grows; otherwise fall back to lps[k - 1] until it matches or k is 0. k rises by at most one per letter and every fall back lowers it, so there are at most 2m steps.

> [!interview] "How does Rabin-Karp work, and when is it slow?"
> Treat each window as a number (its letters as digits in a base, modulo a big number), slide it in O(1) by removing the first letter and adding the next, and compare letters only when the numbers are equal. It is O(n + m) on average, and O(n × m) if many windows have the same number or are real matches, such as a text and a pattern of all `a`. The check after a hash match is always needed.

> [!interview] "Find the shortest string that is a block repeated to make the string."
> Compute the lps array. The block length is p = n - lps[n - 1]; if p divides n the string is n / p copies of its first p letters, otherwise the string is not a repetition and the answer is the whole string. O(n).

> [!interview] "Add the fewest characters at the front to make a string a palindrome."
> Compute the lps array of s + "#" + reverse(s). Its last value is the length of the longest palindromic prefix of s; the answer is len(s) minus it. The separator stops a border from running over the join. O(n).

## Quiz

1. How many comparisons can the slow search make for a text of n letters and a pattern of m letters?
   - A) n + m
   - B) About n × m
   - C) log n
   - D) m only
2. Why is a match of two hashes in Rabin-Karp not enough?
   - A) Hashes are slow
   - B) Two different windows can have the same hash, so the letters must be compared
   - C) The window is too long
   - D) The hash is always wrong
3. What does lps[i] mean?
   - A) The number of times the letter at i occurs
   - B) The longest proper prefix of p[:i + 1] that is also its suffix
   - C) The place of the first match
   - D) The length of the pattern
4. In KMP, what happens to the place in the text when a letter does not match?
   - A) It moves back by k
   - B) It stays, and k falls back to lps[k - 1]
   - C) It moves to the end
   - D) It restarts at 0
5. Why does the KMP search make at most about 2 × (n + m) comparisons?
   - A) The text is read twice
   - B) k rises by at most 1 per text letter and each fall back lowers it, so the falls cannot be more than the rises
   - C) The pattern is short
   - D) A hash is used
6. What is the period of `abcab`?
   - A) 3
   - B) 2
   - C) 5, because the block 3 does not divide 5
   - D) 1
7. What does `#` do in `s + "#" + reverse(s)`?
   - A) It is the answer
   - B) It stops a border from running over the join, since it is in neither string
   - C) It makes the string a palindrome
   - D) Nothing
8. How are the turns of `b` that equal `a` counted?
   - A) By writing every turn
   - B) By searching for `a` in `b + b` and counting the starts 0 to n − 1
   - C) By sorting
   - D) By the sum of the letters

<details>
<summary>Show Answer Key</summary>

1. **B**: every start place can compare up to m letters.
2. **B**: a hash is a number of limited size, so different windows can share it.
3. **B**: it is the length of the longest border of the part read.
4. **B**: the text place only moves forward; the matched length falls back.
5. **B**: the matched length rises at most once per text letter and falls at least once per fall back.
6. **C**: the longest border is `ab`, the block is 3, and it does not divide 5.
7. **B**: a match then cannot be longer than the first string.
8. **B**: the windows of length n starting in the first n places of `b + b` are the turns.

</details>

For more practice, take the full quiz set [Strings: Pattern Matching: Rabin-Karp, KMP, the lps array and the Z-algorithm](/practice/quiz/strings-pattern-matching-rabin-karp-kmp-the-lps-array-and-the-z-algorithm/) (16 questions).

## Glossary

- **Pattern matching:** finding the places where a short string, the pattern, occurs in a longer one, the text.
- **Rolling hash:** a number for a window of letters that is updated in a few steps when the window slides one place.
- **Collision:** two different windows that have the same hash.
- **Border:** a prefix of a string that is also its suffix and shorter than the whole string.
- **lps array:** `lps[i]` is the length of the longest border of `p[:i + 1]` ("longest proper prefix that is also a suffix").
- **Z-array:** `z[i]` is the length of the longest common start of the string and the string that starts at place `i`.
- **Box:** the stretch `[l, r)` of the string that is known to be a copy of its start; it moves only forward.
- **Period:** the length of the shortest prefix that makes the whole string when written whole times.
- **Separator:** a letter, such as `#`, that is in none of the strings joined, so that no match runs over the join.

## Practice problems for this lecture

The problem map sets 6 coding problems for this lecture's day, all new on the site:

| Problem | Level | |
|---|---|---|
| Smallest Prefix String: one letter of b | Beginner | [Solve it now](/practice/code/smallest-prefix-string/) |
| Closest Palindrome: the pairs that differ | Beginner | [Solve it now](/practice/code/closest-palindrome/) |
| Make String Palindrome: the lps array of s # reverse(s) | Intermediate | [Solve it now](/practice/code/make-string-palindrome/) |
| CountA: k × (k + 1) / 2 | Beginner | [Solve it now](/practice/code/counta/) |
| Cyclic Permutations: the Z-array of a # b b | Intermediate | [Solve it now](/practice/code/cyclic-permutations/) |
| Period of a string: n − lps[n − 1] | Intermediate | [Solve it now](/practice/code/period-of-a-string/) |

The tests check the answers, not the method. Write the slow way first and check the fast one against it on small inputs. For a practice quiz, take [Strings: Pattern Matching: Rabin-Karp, KMP, the lps array and the Z-algorithm](/practice/quiz/strings-pattern-matching-rabin-karp-kmp-the-lps-array-and-the-z-algorithm/) (16 questions).

## Go deeper on the site

- [Strings](../../03-problem-solving-foundations-2/05-strings/README.md): letters, substrings and palindromes
- [Hashing 2](../06-hashing-2/README.md): a hash of a run, and why a hash can be wrong
- [Hashing 1](../05-hashing-1/README.md): choosing the key and what the table stores
- The [problem map](/practice/problem-map/#lecture-51): this lecture's place in the program

## Further reading & sources

- [Knuth–Morris–Pratt algorithm](https://en.wikipedia.org/wiki/Knuth%E2%80%93Morris%E2%80%93Pratt_algorithm) (Wikipedia) - when a mismatch occurs the pattern itself says where the next match could begin, so matched letters are not looked at again; Θ(m) to prepare and Θ(n) to match.
- [Rabin–Karp algorithm](https://en.wikipedia.org/wiki/Rabin%E2%80%93Karp_algorithm) (Wikipedia) - a rolling hash filters out the places that cannot match and a check follows at the others; the expected time is linear and the worst case is the product of the two lengths; detecting plagiarism is a practical use.
- [Z-function](https://cp-algorithms.com/string/z-function.html) (cp-algorithms) - an algorithm that computes the Z-function in O(n) time, and its applications such as searching for a substring. (That page sets the first value to 0; here `z[0]` is the length of the string, which changes nothing else.)

## Next
