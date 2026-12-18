# Strings: Pattern Matching
*finding a pattern with a rolling hash, the lps array and the Z-array, and what those arrays also answer*

> [!oneline] A pattern is found in O(n + m) when what a failed match taught is kept: a rolling hash keeps the number of the window (and every hash match is checked), the lps array keeps how much of the pattern still matches (so the place in the text never moves back), and the Z-array keeps a box of letters known to be a copy of the start. The lps and Z arrays describe how a string overlaps with itself, so they also give the period of a string, the letters to add in front to make a palindrome, and the turns of a string that equal another. A separator that is in neither string stops a match from running over the join.

## Rabin-Karp: a number for every window

The task: find every place where a pattern of m letters occurs in a text of n letters.

The slow way tries every start place and compares from the first letter. For a text of 2,000 letters a and a pattern of 99 letters a and one b it makes 190,100 comparisons (1,901 places x 100): n x m in the worst case.

A window of m letters can be written as a number: its letters are digits in a base, kept small by a modulus. Sliding one place takes the first letter off (with the weight base^(m - 1)) and puts the next on, in a few steps, however long the pattern is. Equal windows have equal numbers, but different windows can have the same number: with the modulus 31, a text of 3,000 random letters had 91 equal numbers for 8 real matches. So a hash match is only a reason to look, and the letters are compared before a place is counted.

```pseudo
function rabin_karp(text, pattern)              // O(n + m) when matches are few
    want = hash(pattern)
    window = hash(text[0 .. m])
    top = base^(m - 1) mod modulus
    places = []
    for start = 0 to n - m
        if window = want and text[start .. start + m] = pattern
            append start to places
        if start + m < n
            window = (window - text[start] * top) mod modulus
            window = (window * base + text[start + m]) mod modulus
    return places
```

> [!worked] abracadabra, the pattern abra
> Two windows have the hash of abra: at places 0 and 7. Both are checked (8 letters in all) and both are real.

> [!mistakes]
> - Counting a hash match as a place without comparing the letters.
> - A tiny modulus: 31 gives 91 equal numbers for 8 real matches.
> - Adding the next letter before taking the first one off.
> - Believing it is always linear: a text and a pattern of all one letter make every window a real match, and it costs about n x m.

## KMP: the lps array

The task: build, for a pattern p, the array lps where lps[i] is the length of the longest proper prefix of p[0..i] that is also its suffix (a border), and use it to search without going back in the text.

The slow way tries every length for every place and compares the pieces: 36 comparisons for abacabab, and 39,601 for 199 letters a and a b.

Keep k, the border of the part read so far. The next letter extends it when p[i] = p[k]. When it does not, the border of length k cannot be extended, but a shorter one might: the border of the border is lps[k - 1]. Fall back to it, and try again; at k = 0 there is nothing shorter. k rises by at most 1 per letter and every fall back lowers it, so the building takes at most 2m comparisons.

The search is the same walk over the text: when a letter matches k goes up; when it does not, k falls back to lps[k - 1] and the same text letter is tried again, so the place in the text never moves back. After a full match, fall back to lps[m - 1] so that a match that overlaps this one is found.

```pseudo
function build_lps(p)                           // at most 2 * m comparisons
    lps = array of m zeros
    k = 0
    for i = 1 to m - 1
        while k > 0 and p[i] != p[k]
            k = lps[k - 1]
        if p[i] = p[k]
            k = k + 1
        lps[i] = k
    return lps

function kmp_find(text, p)                      // at most 2 * (n + m) comparisons
    lps = build_lps(p)
    k = 0
    places = []
    for i = 0 to n - 1
        while k > 0 and text[i] != p[k]
            k = lps[k - 1]
        if text[i] = p[k]
            k = k + 1
        if k = m
            append i - m + 1 to places
            k = lps[m - 1]
    return places
```

> [!worked] The lps array of abacabab
> 0 0 1 0 1 2 3 2. At abacaba the border is aba (3). The next letter b does not extend aba (the pattern has c after it), so k falls back to lps[2] = 1, the border a. The pattern has b after a, so the border grows to ab (2).

> [!mistakes]
> - One if instead of a while when falling back.
> - Setting k = 0 after a full match: aa in aaaa is found at 0 and 2 and misses 1.
> - Moving the place in the text back after a mismatch.
> - Falling back to lps[k] instead of lps[k - 1].

## What else the lps array answers

The last value lps[n - 1] is the length of the longest border of the whole string.

The period: a string that repeats a block of length p has a border of length n - p. So the shortest block is p = n - lps[n - 1], and the string is a whole number of blocks only if p divides n. abcab has the border ab and the block 3, which does not divide 5, so its period is 5.

A palindrome by adding letters in front: a prefix of s that is a palindrome equals its own reverse, and the reverse of a prefix of s is a suffix of reverse(s). Build the lps array of s + "#" + reverse(s): its last value is the length of the longest palindromic prefix, and the letters to add are the rest. The # is in neither string, so a border cannot run over the join.

```pseudo
function period(s)                              // O(n)
    p = n - build_lps(s)[n - 1]
    if n mod p = 0 return p
    return n

function letters_to_add(s)                      // O(n)
    both = s + "#" + reverse(s)
    return n - build_lps(both).last
```

> [!worked] abc, aacecaaa, aba
> The periods of abcabcabc, abcab and aaaa are 3, 5 and 1. abc needs 2 letters (cbabc), aacecaaa needs 1 (aaacecaaa) and aba needs 0.

> [!mistakes]
> - n - lps[n - 1] without checking that it divides n.
> - No separator in s + reverse(s): a border can be longer than s.
> - Answering with the border length instead of n minus it.

## The Z-algorithm and the turns of a string

The task: build the array z where z[i] is the length of the longest common start of the string and the string that starts at place i (z[0] is the length of the string).

The slow way compares letter by letter from every place: 10 comparisons for aabxaab, 499,500 for 1,000 letters a.

Keep the box [l, r): the furthest stretch found to be a copy of the start of the string. A place i inside the box is a copy of place i - l, whose answer is already known, so it starts at min(r - i, z[i - l]) and only compares letters beyond the box. When the comparing goes past r, the box moves forward. The box only moves forward, so the total is O(n): 999 comparisons for 1,000 letters a.

To search, build the Z-array of pattern + "#" + text: the pattern is at place i of the text when z at place m + 1 + i is m. A turn of b by i places moves the first i letters to the end, and the turns of b are the windows of length n that start in the first n places of b + b, so the turns of b that equal a are the places of a in b + b, counted for the starts 0 to n - 1.

```pseudo
function z_array(s)                             // O(n)
    z = array of zeros; z[0] = n
    l = 0; r = 0
    for i = 1 to n - 1
        k = 0
        if i < r: k = min(r - i, z[i - l])
        while i + k < n and s[k] = s[i + k]
            k = k + 1
        z[i] = k
        if i + k > r: l = i; r = i + k
    return z

function count_turns(a, b)                      // O(n)
    z = z_array(a + "#" + b + b)
    count = 0
    for i = 0 to n - 1
        if z[n + 1 + i] = n: count = count + 1
    return count
```

> [!worked] aabxaab, and the turns of 0110
> The Z-array of aabxaab is 7 1 0 0 3 1 0. The turns of 0110 are 0110, 1100, 1001 and 0011, so 1001 and 0110 have 1 equal turn (by 2 places), and 0101 and 0101 have 2.

> [!mistakes]
> - Trusting the copy past the end of the box: start at min(r - i, z[i - l]), not z[i - l].
> - No separator between the strings.
> - Counting the start n of b + b as well: the turn by n is the turn by 0.

## Three short problems

Smallest Prefix String: a longer prefix of b only adds letters at the end, and a shorter word is smaller than a longer word that starts with it, so only b[0] is needed. From a take the first letter (the prefix is not empty), then keep taking letters while they are strictly smaller than b[0]: an equal letter makes the word end one letter earlier than the other would, which is smaller.

Closest Palindrome: one change touches one letter, so it mends at most one pair of mirrored places. Exactly one pair differing is yes. No pair differing means a palindrome already, and a change must really change a letter: that keeps a palindrome only for the middle letter of an odd length.

CountA: a substring that starts and ends with a is one a alone or a pair of two different a's; with k letters a that is k + k (k - 1) / 2 = k (k + 1) / 2.

```pseudo
function smallest_prefix_string(a, b)           // O(len(a))
    i = 1
    while i < len(a) and a[i] < b[0]: i = i + 1
    return a[0 .. i] + b[0]

function one_change_palindrome(s)               // O(n)
    differ = count of i < n / 2 with s[i] != s[n - 1 - i]
    return differ = 1 or (differ = 0 and n is odd)

function count_a(s)                             // O(n)
    k = number of letters a in s
    return k * (k + 1) / 2
```

> [!worked] abba with cdc, and abca
> Smallest Prefix String: all of abba is smaller than c, so the word is abbac. Closest Palindrome: abca has one pair that differs (b and c): yes; abba has none and an even length: no; aba has none and an odd length: yes.

> [!mistakes]
> - Taking a letter of a that is equal to b[0] (use strictly smaller).
> - Answering yes for an even palindrome when exactly one change is needed.
> - Forgetting the single letters in CountA: k (k - 1) / 2 alone is too small.

## Which tool?

| The problem says | Use | It costs |
|---|---|---|
| find a pattern, little repeated | a hash of the window, always checked | O(n + m) usually, O(n x m) worst |
| find a pattern, always fast | the lps array (KMP) | O(n + m) |
| how far a string agrees with itself, search, turns | the Z-array | O(n) |
| the shortest repeating block | n - lps[n - 1], if it divides n | O(n) |
| a palindrome by adding in front | the lps array of s # reverse(s) | O(n) |
| the turns of b that equal a | the Z-array of a # b b | O(n) |

## A recipe

1. **Write the slow way and count its looks.**
2. **Ask what a failed match tells you:** which start places are impossible now.
3. **Keep that in one array,** built in one pass.
4. **Join two strings with a separator** that is in neither.
5. **Check against the slow way** on small random strings, and on a long, almost periodic string.
6. **Say the bound:** why the falls cannot outnumber the rises, or why the box only moves forward.

```mermaid
flowchart TD
  Q["Find a pattern, or ask how a<br>string overlaps with itself"] --> W{"What do you<br>keep?"}
  W -->|"a number per window"| R["Rabin-Karp<br>check every hash match"]
  W -->|"how much still matches"| K["lps array<br>text place never moves back"]
  W -->|"a box of known letters"| Z["Z-array<br>box moves only forward"]
  K --> P["Period: n - lps[n - 1]<br>Palindrome: lps of s # reverse"]
  Z --> C["Search: pattern # text<br>Turns: a # b b"]
  R --> V["An equal hash is not<br>an answer: verify"]
```
Figure: Choosing between a hash, the lps array and the Z-array.

> [!model] A friend scribbles abra in a row of letters, abracadabra, and asks you to circle every copy. You do not start again at the second letter after each try: after you read abra at the start, its last letter a may begin the next copy, so you look at it again; when you read abrc, you know abr was right and no copy of abra can begin inside abr, so you jump past it. That is KMP: use what the failed match told you.

> [!say] "I write the slow search first, every start place and a comparison from the first letter, and count it as n times m. Then I ask what a failed match tells me. With a rolling hash I keep the number of the window and compare letters on a match. With the lps array I keep how much of the pattern is still matched, so the place in the text never moves back, and at most 2 times n plus m comparisons are made because the matched length rises at most once per letter and each fall back lowers it. With the Z-array I keep a box of letters known to be a copy of the start. The same arrays give the period, the letters to add for a palindrome, and the turns of a string. I join strings with a separator in neither, and I check against the slow version on small random strings."

## Key terms

- **Pattern matching:** finding the places where a short string, the pattern, occurs in a longer one, the text.
- **Rolling hash:** a number for a window of letters that is updated in a few steps when the window slides one place.
- **Collision:** two different windows that have the same hash.
- **Border:** a prefix of a string that is also its suffix and is shorter than the whole string.
- **lps array:** lps[i] is the length of the longest border of p[0..i] ("longest proper prefix that is also a suffix").
- **Z-array:** z[i] is the length of the longest common start of the string and the string that starts at place i.
- **Box:** the stretch [l, r) of the string that is known to be a copy of its start; it moves only forward.
- **Period:** the length of the shortest prefix that makes the whole string when written whole times.
- **Separator:** a letter, such as #, that is in none of the strings joined.

## Interview questions

### Find all occurrences of a pattern in a text in linear time. {basic}

Use KMP: build the lps array of the pattern in O(m), then walk the text once, keeping the matched length k. When a letter matches, k goes up. When it does not, k falls back to lps[k - 1] and the same text letter is tried again; the text place never moves back. After a full match, fall back to lps[m - 1] to keep overlaps. O(n + m) time and O(m) memory. The Z-algorithm on pattern + "#" + text does the same.

### What is the lps array, and how is it built in linear time? {tricky}

lps[i] is the length of the longest proper prefix of p[0..i] that is also its suffix. Keep k, the border of the part read; if the next letter extends it (p[i] = p[k]) k grows; otherwise fall back to lps[k - 1] until it matches or k is 0. k rises by at most one per letter and every fall back lowers it, so there are at most 2m steps.

### How does Rabin-Karp work, and when is it slow? {tricky}

Treat each window as a number (its letters as digits in a base, modulo a big number), slide it in O(1) by removing the first letter and adding the next, and compare letters only when the numbers are equal. It is O(n + m) on average, and O(n x m) if many windows have the same number or are real matches, such as a text and a pattern of all one letter. The check after a hash match is always needed.

### Find the shortest string that is repeated to make a string. {scenario}

Compute the lps array. The block length is p = n - lps[n - 1]; if p divides n the string is n / p copies of its first p letters, otherwise the string is not a repetition and the answer is the whole string. O(n).

### Add the fewest characters at the front to make a string a palindrome. {scenario}

Compute the lps array of s + "#" + reverse(s). Its last value is the length of the longest palindromic prefix of s; the answer is len(s) minus it. The separator stops a border from running over the join. O(n).

> [!cheat]
> - Slow search: n x m; KMP and Z: O(n + m); Rabin-Karp: O(n + m) on average, always checked.
> - lps[i]: the longest border of p[0..i]. On a mismatch: k = lps[k - 1]. After a match: k = lps[m - 1].
> - Period: p = n - lps[n - 1], if p divides n, else n.
> - Palindrome in front: n - last of lps(s # reverse(s)).
> - Z: box [l, r), start at min(r - i, z[i - l]). Search: z[m + 1 + i] = m. Turns: a # b b, starts 0 to n - 1.
> - Closest Palindrome: one pair differs, or none and an odd length. CountA: k (k + 1) / 2.

**Further reading:** Wikipedia, "Knuth-Morris-Pratt algorithm" · Wikipedia, "Rabin-Karp algorithm" · cp-algorithms, "Z-function"
