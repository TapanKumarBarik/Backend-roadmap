# Strings
*a text is a row of character codes that cannot be changed: work on the numbers, copy to change*

> [!oneline] A string is a row of numbers, one for each character, written in an agreed table (ASCII, then Unicode), and it cannot be changed once it is made. So a letter, a digit or a vowel is a range of codes, a small letter is a capital plus 32, and every change is a copy. Reversal swaps from both ends, a palindrome is symmetric about a centre, a substring is a start place and an end place so it can be counted without being listed, and a common prefix, a count of letters or a chain of small operations each take one pass. A length may count characters, UTF-16 units or bytes, and the built-in text functions follow Unicode while range tests do not.

## The idea: characters are numbers

A computer stores the text `Hello` as the numbers 72, 101, 108, 108, 111. A table agreed in advance says which number is which character. The oldest table in common use is **ASCII**: 128 codes, 0 to 127, stored in seven bits. The first 32 codes and the last one are control codes that do not print; the other 95 are the space, the digits, the capitals, the small letters and punctuation.

| Characters | Codes | In binary |
|---|---|---|
| the digits `0` to `9` | 48 to 57 | 0011 0000 to 0011 1001 |
| the capitals `A` to `Z` | 65 to 90 | 0100 0001 to 0101 1010 |
| the small letters `a` to `z` | 97 to 122 | 0110 0001 to 0111 1010 |
| the space | 32 | 0010 0000 |

Each range is in order, so comparing codes compares letters, and the distance between two letters is the difference of their codes. A digit character is its digit plus 48. A small letter is its capital plus 32, which is the bit worth 32: off in `A` (0100 0001) and on in `a` (0110 0001).

```mermaid
flowchart LR
  T["Text|Hello"]:::blue --> C["Codes|72 101 108 108 111"]:::orange
  C --> W["Work on the numbers|ranges, +32, swaps"]:::purple
  W --> N["New codes|a new string"]:::green
```
Figure: A string is worked on as numbers, and the result is always a new string.

```pseudo
function is_capital(c)  return "A" <= c and c <= "Z"
function is_small(c)    return "a" <= c and c <= "z"
function is_digit(c)    return "0" <= c and c <= "9"
function is_letter(c)   return is_capital(c) or is_small(c)
function is_alnum(c)    return is_letter(c) or is_digit(c)

function to_upper(c)                       // only the small letters change
    if is_small(c) then return character with code (code of c) - 32
    return c

function to_lower(c)
    if is_capital(c) then return character with code (code of c) + 32
    return c
```

> [!worked] The word Cat
> The codes of `C`, `a`, `t` are 67, 97 and 116. In capitals the word becomes 67, 65 and 84, because only the small letters lose 32: `CAT`. Flipping the bit worth 32 of **every** character would also change a digit: the digit `1` (code 49) would become code 17, a control code. So the test for a letter comes first.

**The edges of a range.** The code before `A` is `@` (64) and the one after `Z` is `[` (91); before `a` is the backtick (96) and after `z` is `{` (123); before `0` is `/` (47) and after `9` is `:` (58). The characters `[ \ ] ^ _` and the backtick lie between the capitals and the small letters and are not letters. Use both ends of the range, and with `<=`.

## Unicode, and what a length counts

ASCII has no room for accents, other alphabets or a smiling face. **Unicode** gives every character a number called a **code point**, from 0 to 0x10FFFF, and its first 128 are the ASCII characters. A Python string is a sequence of code points. The code points are then stored in bytes, and there are two common ways:

- **UTF-8** uses one byte for a code point below 128 and two to four bytes for the others. ASCII text is valid UTF-8.
- **UTF-16** uses one or two 16-bit units for each code point. JavaScript strings are UTF-16, so `length` counts units.

So the same text has different lengths. The smiling face is 1 code point, 2 UTF-16 units and 4 UTF-8 bytes. The letter `é` is 1 code point and 2 bytes, and the same letter written as `e` followed by a **combining accent** is 2 code points and 3 bytes: two texts that print alike and differ in length.

> [!worked] Four texts, three counts
> `A`: 1 code point, 1 UTF-16 unit, 1 byte. `é` as one code point: 1, 1, 2. `e` and a combining accent: 2, 2, 3. The smiling face: 1, 2, 4. A limit "10 characters" has to say which of the three it counts.

The built-in functions follow Unicode: `isalpha` is true for every letter of every alphabet, and `upper` follows the Unicode case rules, under which the capital of the German `ß` is `SS`, so a conversion can **change the length** of a text. Casefolding, meant for comparing texts without regard to case, goes further than lowercasing: `straße` and `strasse` become equal. A range test knows none of this. Use ranges when a problem says "the letters a to z", and the library for text that comes from people.

> [!mistakes]
> - **`"A" < c < "Z"`**, which leaves out `A` and `Z`.
> - **XOR 32 on every character**, which damages digits and the space.
> - **Using `isalpha` where the problem means a to z**: it accepts `é`.
> - **Using ranges for human text**: they reject most of the world's alphabets.
> - **Reversing or cutting a text in the middle of a character**, such as an emoji split in two halves in JavaScript.

## Strings cannot be changed

A string is **immutable** in Python and in JavaScript. An operation that looks like a change, such as `replace`, `upper` or `+`, makes a new string and leaves the old one as it was. Two things follow.

To change a text in place, copy its characters into a list, change the list, and join the pieces into a string at the end.

And a loop that adds to a string one piece at a time makes a new string at each step, each holding everything so far. The Python FAQ says the total cost is, in the general case, quadratic in the length, and recommends collecting the pieces in a list and calling `join` once.

> [!worked] Prepending 1,000 characters
> If each new string copies all the characters it holds, building a string of 1,000 characters one at a time makes strings of length 1, 2, 3, up to 1,000, which copies 1 + 2 + … + 1,000 = 500,500 characters. Collecting them in a list and joining once copies 1,000.

## Reversing

Reverse by swapping from both ends. `left` starts at the first place and `right` at the last; swap, move both inward, and stop when they meet.

```pseudo
function reverse(text)
    chars = list of the characters of text
    left = 0
    right = length of chars - 1
    while left < right
        swap chars[left] and chars[right]
        left = left + 1
        right = right - 1
    return the characters joined into a string
```

There are n div 2 swaps and an odd-length text keeps its middle character where it is. It takes O(n) time, and O(n) extra space because the string had to be copied into a list.

> [!worked] Stressed
> `stressed` has 8 letters, so there are 4 swaps: s with d, t with e, r with s, e with s. Starting from `s t r e s s e d`: `d t r e s s e s`, then `d e r e s s t s`, then `d e s e s r t s`, then `d e s s e r t s`: **desserts**. `level` has 5 letters, takes 2 swaps, and its middle `v` does not move.

**Reversing the words.** To reverse the order of the words, split on spaces, drop the empty pieces that extra spaces leave, reverse the list and join with one space. `  hello   world  ` gives `world hello`. By hand: scan the characters, keep the word being built, save it when a space arrives, and save the last word when the text ends, which is the step that is forgotten.

```pseudo
function reverse_words(text)
    words = empty list
    word = empty text
    for each c in text
        if c is a space
            if word is not empty
                append word to words
                word = empty text
        else
            word = word + c
    if word is not empty then append word to words
    return the words, in reverse order, joined with single spaces
```

## Palindromes

A **palindrome** reads the same backwards: `racecar`, `abba`, a single letter, the empty text. Test it with two pointers from the ends: compare, move inward, and stop at the first pair that differs. That is n div 2 comparisons at most, O(n) time and O(1) space.

For a sentence, only letters and digits count, and a capital equals the small letter. The pointers **skip** a character that does not count.

```pseudo
function is_sentence_palindrome(text)
    left = 0
    right = length of text - 1
    while left < right
        if text[left] is not a letter or digit then left = left + 1
        else if text[right] is not a letter or digit then right = right - 1
        else if lower(text[left]) is not lower(text[right]) then return false
        else
            left = left + 1
            right = right - 1
    return true
```

> [!worked] A sentence
> `A man, a plan, a canal: Panama`: the pointers skip the space and the comma, compare `A` with `a` (equal after lowering), then `m` with `m`, and so on until they cross. It is a palindrome by the loose rule, and not by the strict rule, which compares every character including the capital `A` with the small `a`.

## The longest palindromic substring

A **substring** is a run of consecutive characters, identified by its start and its end place. A text of n characters has n(n + 1) / 2 non-empty substrings. Checking each is O(n³).

Every palindrome has a **centre**: a character (odd length) or the gap between two characters (even length). A text of n characters has **2n − 1** centres. From each centre, grow outward while the characters on either side are equal, and keep the longest palindrome seen. Each growth takes at most n steps, so the whole is O(n²) with O(1) space.

```mermaid
flowchart LR
  A["Centre|the gap between the b's of xabbay"]:::blue --> B["Compare b and b|equal: grow"]:::green
  B --> C["Compare a and a|equal: grow"]:::green
  C --> D["Compare x and y|different: stop"]:::pink
  D --> E["Palindrome|abba, 4 characters"]:::purple
```
Figure: Growing from the gap between the two b's of `xabbay`.

```pseudo
function longest_palindrome(text)
    best_start = 0
    best_length = 0
    for each centre c from 0 to length of text - 1
        for each pair (left, right) in (c, c) and (c, c + 1)    // odd, then even
            while left >= 0 and right < length of text and text[left] is text[right]
                left = left - 1
                right = right + 1
            length = right - left - 1
            if length > best_length                          // strictly: keep the first
                best_start = left + 1
                best_length = length
    return text[best_start .. best_start + best_length - 1]
```

> [!worked] cbbd
> There are 2 × 4 − 1 = 7 centres. `c` gives `c`; the gap between `c` and `b` gives nothing; the first `b` gives `b`, since `c` and `b` on either side differ; the gap between the two `b`s gives `bb`, and then `c` against `d` stops it; the second `b` gives `b`; the gap between `b` and `d` gives nothing; `d` gives `d`. The longest is `bb`, an even centre. For 100 equal letters the expansion makes 5,050 comparisons and checking every substring makes 84,575.

> [!mistakes]
> - **Only the character centres**, which misses every even palindrome such as `abba`.
> - **`>=` instead of `>`**, which returns the last of several equal palindromes and not the first.
> - **Checking every substring**: O(n³).
> - **Not stopping at the ends of the text before comparing**: in Python, `text[-1]` is the last character and does not fail, so a `left` that has gone below 0 silently compares the wrong character.

## Counting in strings

**By place, not by text.** A substring is its start and end place, so equal texts at different places count separately: `banana` has `ana` twice. The substrings that start at place i are the n − i ones that end at i, i + 1, up to the last place. So to count the substrings that start with a vowel, add n − i for every vowel at place i, in one pass and without listing any.

```pseudo
function count_vowel_starts(text)
    n = length of text
    total = 0
    for each place i from 0 to n - 1
        if text[i] is one of a, e, i, o, u (either case)
            total = total + (n - i)
    return total mod 10003                 // the count can reach n(n + 1) / 2
```

> [!worked] banana
> `banana` has 6 × 7 / 2 = 21 substrings. The vowels are at places 1, 3 and 5, so 5 + 3 + 1 = **9** start with a vowel, and `rhythm` (no vowel in `aeiou`) has 0. For 100,000 vowels in a row the count is 5,000,050,000, which is 435 modulo 10003.

**Matches that overlap.** Slide a window the length of the word along the text and compare at every place. The built-in `count` of Python and the `split` of JavaScript never reuse a character: in `bobobobob` they find `bob` twice, and the window finds it four times, at places 0, 2, 4 and 6.

```pseudo
function count_overlapping(text, word)
    count = 0
    for each place i from 0 to length of text - length of word
        if the characters of text from i, as many as word has, equal word
            count = count + 1
    return count
```

## Common prefix, and fewest letters

**The longest common prefix** of a list of words. Scan column by column: at each place, look at that character in every word, and stop at the first place where a word disagrees or ends. The shortest word limits the length. A shortcut: in dictionary order the first and the last words differ the most, and every word between them shares their common prefix, so it is enough to compare those two.

```pseudo
function common_prefix(words)
    if words is empty then return empty text
    shortest = length of the shortest word
    for each place i from 0 to shortest - 1
        for each word in words
            if word[i] is not words[0][i] then return words[0][0 .. i - 1]
    return words[0][0 .. shortest - 1]
```

> [!worked] Three words
> `flower`, `flow`, `flight`: the first two places agree in all three words (6 looks), the third place has `o`, `o` and `i`, so the scan stops there after 9 looks: **fl**. The first and last words in dictionary order are `flight` and `flow`, whose common prefix is also `fl`.

A common prefix works on characters, not on meaning. For the paths `/usr/lib` and `/usr/local/lib` it is `/usr/l`, which is no directory. Python's documentation warns of this and offers `os.path.commonpath`, which gives `/usr`.

**Fewest letters after at most B changes.** To get rid of a letter you must change every copy of it, and the changed characters become some letter that stays. The cost of removing a letter is its count, so give up the rarest letters first, while the changes last. The answer is the number of letters not given up, and never less than 1.

```pseudo
function fewest_letters(text, changes)
    count = how many times each letter occurs in text
    sizes = the counts, in increasing order
    left = number of different letters
    for each size in sizes
        if size > changes then stop
        changes = changes - size
        left = left - 1
    return the larger of left and 1
```

> [!worked] aaabbcdd
> The letters occur 3, 2, 1 and 2 times, so the counts in order are 1, 2, 2, 3. With 0 changes 4 letters remain. With 1 change `c` goes: 3 remain. With 2 changes nothing more can go (the next group has 2 and only 1 change is left): 3. With 3 changes `c` and one group of 2: 2 remain. With 5 changes `c` and both groups of 2: only `a` remains, and a bigger budget cannot go below 1.

## Chains of operations

A task such as "remove the capital letters, turn each vowel into `#`, write the result twice" is three small functions applied in the stated order. The order is part of the answer: on `AeIoU`, removing the capitals first leaves `eo`, then `##`; hiding the vowels first turns all five letters into `#`, and removing capitals then removes nothing: `#####`.

## Choosing the tool

```mermaid
flowchart TD
  Q["A question about a string"]:::blue --> A{"Each character on its own?"}:::orange
  A -- yes --> C["Range test or arithmetic|on the codes"]:::green
  Q --> B{"Both ends, or a centre?"}:::orange
  B -- yes --> P["Two pointers inward|or expand outward"]:::green
  Q --> D{"Counting parts or matches?"}:::orange
  D -- yes --> N["Count by place|or slide a window"]:::green
  Q --> E{"Many strings at once?"}:::orange
  E -- yes --> L["Column by column|or a count of letters"]:::green
  Q --> F{"Text from people?"}:::orange
  F -- yes --> U["Use the library|Unicode, casefold"]:::pink
```
Figure: Choosing the approach from what is asked.

> [!model] Think of the label printer that only reads numbers. Every label is a row of numbers, so a capital letter is a number 32 lower than the small one, printing backwards is sending the numbers backwards, and a longer table of shapes (accents, other alphabets, a smiling face) needs longer numbers, so the number of numbers on the wire is not always the number of shapes on the label.

> [!say] "A string is a row of character codes and it is immutable, so to change it I copy it to a list, change the list and join it back. To reverse I swap from both ends with two pointers, n over two swaps. To test a palindrome I do the same with comparisons, skipping characters that do not count. For the longest palindromic substring I grow from each of the 2n minus 1 centres, odd and even, and keep the first longest, which is O(n squared). To count substrings I count by place: a vowel at place i starts n minus i of them. And I say what a length counts, because it can be code points, UTF-16 units or bytes."

## Key terms

- **Character code:** the number a character is stored as; in ASCII `A` is 65, `a` is 97 and `0` is 48.
- **ASCII:** a table of 128 codes stored in seven bits.
- **Unicode, code point:** the larger table; a code point is the number of one character, from 0 to 0x10FFFF.
- **UTF-8, UTF-16:** ways to store code points as bytes (1 to 4 for each) or as 16-bit units (1 or 2).
- **Combining accent:** a code point that attaches to the letter before it.
- **Immutable:** cannot be changed once made; a change is a new string.
- **Substring:** consecutive characters, identified by the start and end place.
- **Prefix:** a substring that begins at the start of the text.
- **Palindrome:** a text that reads the same backwards.
- **Centre:** the character or gap about which a palindrome is symmetric; a text of n characters has 2n − 1.
- **Case folding:** conversion for comparing texts without regard to case, stronger than lowercasing.
- **Modulo:** the remainder, used to keep a huge count in range.

## Interview questions

### Reverse a string in place. {basic}

Strings are immutable in Python and JavaScript, so I say that first and copy the characters into a list. Two pointers, one at each end: swap and move inward until they meet. It is n div 2 swaps, O(n) time, and the list is O(n) extra space. In a language with mutable character arrays the same loop runs on the array itself in O(1) extra space. If a copy is allowed, slicing is one line.

### Why is building a string with += in a loop slow? {basic}

Each concatenation makes a new string and copies everything so far, so n additions copy 1 + 2 + … + n characters: quadratic in the general case, which is what the Python FAQ says. I collect the pieces in a list and join once, which copies every character once. Some implementations optimise some patterns, so I do not depend on that.

### Find the longest palindromic substring. {tricky}

Checking every substring is O(n³). A palindrome is symmetric about a centre, a character or a gap, so there are 2n − 1 centres. From each I grow outward while the two ends match, which is at most n steps, so the whole is O(n²) time and O(1) space. I try odd and even centres and update the best only for a strictly longer palindrome so the first of equal ones wins. Manacher's algorithm does it in linear time, but it is rarely wanted in an interview.

### How many substrings does a string have, and how do you count those that start with a vowel? {tricky}

One for every pair of a start place and an end place, so n(n + 1) / 2 non-empty ones, counted by place: equal texts at different places count separately. A vowel at place i starts n − i of them, because the end can be any of the places from i to the last. So I add n − i for each vowel in one pass. The total can be too big for 32 bits, so I ask whether a modulo is wanted.

### Is the length of a string the number of characters? {tricky}

Not always. Python counts Unicode code points, JavaScript counts UTF-16 code units, and the number of bytes depends on the encoding, usually UTF-8. A smiling face is 1 code point, 2 UTF-16 units and 4 UTF-8 bytes, and a letter with an accent can be one code point or two. For ASCII they all agree. I would say which count a limit means and use the library for text from people.

### A search must treat "Straße" and "STRASSE" as the same name. What do you do? {scenario}

Convert both with casefolding, not with lowercasing: casefolding is meant for caseless matching and turns `ß` into `ss`, while `lower()` leaves `ß` alone, so the two names would not match. For names from people I would also think about normalisation, since a letter with an accent can be one code point or two, and I would not write the comparison with ASCII range tests.

### A user pastes text with emoji and your reverse function produces broken characters. Why? {scenario}

The function reverses by UTF-16 code unit, as `split("")` does in JavaScript, and an emoji is two units, which end up in the wrong order. Reversing by code point (spreading the string, or looping with `for … of`) keeps each emoji whole. Some visible characters are several code points, such as a letter and its combining accent, and reversing by code point still moves the accent in front of its letter; handling that needs a library that knows grapheme clusters.

### Two services report different lengths for the same name. Where do you look? {scenario}

At what each counts: one may count code points, another UTF-16 units, another bytes of UTF-8. A name with an accent or an emoji is longer in bytes than in code points, and an emoji is 2 in UTF-16. Normalisation can also make the same name two different code point sequences. I would agree on one unit for limits and test with an accented name and an emoji.

> [!cheat]
> - ASCII: `0` is 48, `A` is 65, `a` is 97, space is 32. Capital to small is +32 (the bit worth 32). `'7' - '0'` is 7.
> - Range tests use both ends with `<=`: `"a" <= c <= "z"`. The edges: `@ [` around capitals, backtick and `{` around small letters, `/ :` around digits.
> - Change only the letters. XOR 32 on every character damages digits (1 becomes code 17).
> - Library functions follow Unicode: `isalpha`, `upper` (ß becomes SS), `casefold`. Ranges are ASCII only.
> - Length: code points (Python), UTF-16 units (JavaScript), bytes (UTF-8). Emoji: 1, 2, 4. Accent: one or two code points.
> - Strings are immutable: copy to a list, change, join. Never grow a string in a long loop: join once.
> - Reverse: swaps from both ends, n div 2 of them. Reverse words: split, drop empties, reverse, join.
> - Palindrome: two pointers, skip what does not count. Longest: 2n − 1 centres, odd and even, strictly longer wins: O(n²).
> - Substrings: n(n + 1) / 2 by place. A vowel at place i starts n − i. Overlapping matches need a window; `count` does not overlap.
> - Common prefix: column by column or first and last in order. Paths: `commonpath`, not `commonprefix`.
> - Fewest letters with B changes: count, sort counts, give up the rarest while changes last, at least 1 remains.
> - A chain of operations: one function per step, in the stated order.

**Further reading:** Wikipedia, "ASCII", "Longest palindromic substring" and "Palindromic sequence" · Python documentation, "Built-in types: str", "Unicode HOWTO", the Programming FAQ on concatenation and `os.path.commonprefix` · MDN, "String length" and "toUpperCase" · RFC 9110, field names
