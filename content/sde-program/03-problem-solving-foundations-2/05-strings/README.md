# Strings

<!-- hero: strings -->
**Track 03: Problem Solving Foundations 2 · Lecture 21 of 182 · Day 22** · Prerequisites: [Number Systems and Bit Manipulation](../../02-problem-solving-foundations-1/02-number-systems-and-bit-manipulation/README.md) (lecture 5): binary and the bit worth 32; [Arrays and Dynamic Arrays](../../02-problem-solving-foundations-1/06-arrays-and-dynamic-arrays/README.md) (lecture 9): indexes, swapping and copying; [Introduction to Hashing](../03-introduction-to-hashing/README.md) (lecture 19): counting with a map

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/03-problem-solving-foundations-2/05-strings.pdf) (10 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **A character is a number.** In ASCII `A` is 65, `a` is 97 and `0` is 48, so a letter, a digit or a vowel is a test on a range of codes, and the small letter is the capital plus 32, one bit. `HELLO` is 72, 69, 76, 76, 79.
> 2. **A string cannot be changed, so reversing it means copying it.** Copy to a list and swap the two ends, working inward: `stressed` takes 4 swaps. Building the reverse by adding one character at the front copies 500,500 characters for 1,000; one `join` copies 1,000.
> 3. **A palindrome has a centre.** The longest palindromic substring grows outward from each of the 2n − 1 centres: for 100 equal letters that is 5,050 comparisons, against 84,575 when every substring is checked.
> 4. **A substring is a place, not a text.** n characters have n(n + 1) / 2 substrings, a vowel at place i starts n − i of them, and `ABEC` has 6. Overlapping matches need a sliding window: `bobobobob` has 4 copies of `bob`, and `count` says 2.
> 5. **What you see is not what is stored.** The face 😀 is 1 code point, 2 UTF-16 units and 4 UTF-8 bytes, and `ß` in capitals is two letters. Range tests are ASCII only; the built-in `isalpha` and `upper` follow Unicode.

## Roadmap

Every lecture so far has handled numbers. This one handles text, and the first surprise is that there is no difference: the computer stores a **string** as a row of numbers, one for each character, so most of what you know about arrays carries over. You index it, loop over it, compare two ends of it and count what is in it. What is new is the shape of the numbers (an agreed table of codes, ASCII and then Unicode), the rule that a string **cannot be changed once it is made**, and a family of questions about *places* in the text: reverse it, test whether it reads the same backwards, find the longest part that does, count the parts that start in a certain way.

The lecture builds up from one character to a whole sentence. It starts with the codes and the range tests that tell letters from digits, then case conversion by arithmetic, then why the length of a string is not always the number of things you see. After that come reversal, palindromes (with the longest palindromic substring in O(n²) by growing from each centre), counting substrings, the longest common prefix, and a greedy way to leave the fewest different letters.

After this lecture you will be able to:

- say what ASCII is, and write `is_letter`, `is_digit`, `to_upper` and `to_lower` from character codes, with the bit worth 32 explained
- say why Python's `len`, JavaScript's `length` and the number of bytes can all differ for the same text, and which built-in functions follow Unicode
- reverse a string and the words of a sentence, and say what a string being immutable costs you
- test whether a text is a palindrome with two pointers, ignoring case and punctuation, and find the longest palindromic substring by growing from each centre
- count substrings by their place (those that start with a vowel) and count matches that overlap
- find the longest common prefix of a list in one scan, and solve "change at most B characters to leave the fewest letters" with a count and a greedy choice

> [!key] A string is a row of character codes that cannot be changed in place: letters, digits and vowels are ranges of codes, small and capital letters differ by 32, and a length can mean characters, UTF-16 units or bytes. Reversal swaps from both ends, a palindrome is checked by two pointers and found longest by growing from each of its 2n − 1 centres, a substring is a start place and an end place so a count can be made without listing them, and a common prefix, a count of letters or a chain of small operations each take one pass.

## A story: the label printer

Imagine a label printer that cannot read letters, only numbers. (This scene is made up to show an idea; it is not a record of a real machine.) To print `Hello` the clerk sends it 72, 101, 108, 108, 111. The printer has a table inside it: 72 is drawn as the shape H, 101 as the shape e, and so on. Everyone who wants to use the printer has to agree on the table, or the same numbers would print different words.

The clerk learns three things quickly. A label can be made in capitals just by sending different numbers, and the difference between a capital and a small letter turns out to be the same for every letter, so converting is arithmetic. The printer is happy to take the numbers in any order, so printing a label backwards is just sending the numbers backwards. And the table has to grow: once a customer wants accents, or Greek, or a smiling face, there are far more shapes than the first table had room for, so the later tables use longer numbers. A label that is "5 characters" on paper may then be more than 5 numbers on the wire.

The rest of the lecture is that printer: the table, the arithmetic, the reversal, and what happens when the table is bigger than you expected.

## Characters are numbers

**ASCII** (the American Standard Code for Information Interchange) is the oldest table in use. Wikipedia describes it as encoding each code point "as a value from 0 to 127", storable as a seven-bit integer: 128 codes in all. The first 32 and the last are control codes that do not print (the code 10 is the line feed, which ends a line), and the other 95 are the printable characters: the space, the digits, the capitals, the small letters and the punctuation. The ones to know are three ranges, each of consecutive codes:

| Characters | Codes | In binary |
|---|---|---|
| the digits `0` to `9` | 48 to 57 | `0011 0000` to `0011 1001` |
| the capitals `A` to `Z` | 65 to 90 | `0100 0001` to `0101 1010` |
| the small letters `a` to `z` | 97 to 122 | `0110 0001` to `0111 1010` |
| the space | 32 | `0010 0000` |

Because each range is in alphabetical order, comparing codes compares letters, and the distance between two letters is the difference of their codes: `'k'` is 10 after `'a'` because 107 − 97 = 10. A digit character is its digit plus 48, so `ord('7') - ord('0')` is 7. And a small letter is its capital plus 32. Wikipedia says only that the two cases differ "by a single bit"; the table shows which one: 32 is `0010 0000`, the bit worth 32, which is on in `a` (97) and off in `A` (65). The XOR of lecture 5 flips it in one step.

In Python, `ord(c)` gives the code of a one-character string and `chr(n)` turns a code back into a character. In JavaScript the same two jobs are `c.charCodeAt(0)` and `String.fromCharCode(n)`. Python has no separate character type: the Python documentation says that "indexing a string produces strings of length 1". JavaScript is the same. The program prints the codes of eight characters at the ends of the ranges, and a few conversions:

<!-- play: char-codes -->
````carousel

```python
# Every character is stored as a number. ord gives the number of a
# character and chr turns a number back into a character.
print("char code binary")
for c in "AZaz09 ~":
    code = ord(c)
    print("[" + c + "]", str(code).rjust(4), format(code, "08b"))

# Lower case is upper case plus 32: the one bit that is worth 32.
print("A + 32 =", chr(ord("A") + 32))
print("a ^ 32 =", chr(ord("a") ^ 32))

# A digit character is its digit plus the code of "0".
print("'7' - '0' =", ord("7") - ord("0"))

word = "Hello"
codes = [str(ord(c)) for c in word]
print(word, "->", " ".join(codes))
```

```text
char code binary
[A]   65 01000001
[Z]   90 01011010
[a]   97 01100001
[z]  122 01111010
[0]   48 00110000
[9]   57 00111001
[ ]   32 00100000
[~]  126 01111110
A + 32 = a
a ^ 32 = A
'7' - '0' = 7
Hello -> 72 101 108 108 111
```

<!-- slide -->

```javascript
// Every character is stored as a number. charCodeAt gives the number of a
// character and String.fromCharCode turns a number back into a character.
console.log("char code binary");
for (const c of "AZaz09 ~") {
  const code = c.charCodeAt(0);
  console.log("[" + c + "]", String(code).padStart(4),
    code.toString(2).padStart(8, "0"));
}

// Lower case is upper case plus 32: the one bit that is worth 32.
console.log("A + 32 =", String.fromCharCode("A".charCodeAt(0) + 32));
console.log("a ^ 32 =", String.fromCharCode("a".charCodeAt(0) ^ 32));

// A digit character is its digit plus the code of "0".
console.log("'7' - '0' =", "7".charCodeAt(0) - "0".charCodeAt(0));

const word = "Hello";
const codes = [...word].map((c) => String(c.charCodeAt(0)));
console.log(word, "->", codes.join(" "));
```

```text
char code binary
[A]   65 01000001
[Z]   90 01011010
[a]   97 01100001
[z]  122 01111010
[0]   48 00110000
[9]   57 00111001
[ ]   32 00100000
[~]  126 01111110
A + 32 = a
a ^ 32 = A
'7' - '0' = 7
Hello -> 72 101 108 108 111
```

````

Read the table with the three ranges in mind. `A` and `Z` are 65 and 90, `a` and `z` are 97 and 122, `0` and `9` are 48 and 57, and the space is 32 and the tilde is 126, the last printable code. The binary column shows the bit worth 32 (the third from the left): off in `A` (`0100 0001`) and on in `a` (`0110 0001`). The conversions after it do arithmetic on codes: `A` plus 32 is `a`, XOR with 32 flips the case of `a`, and `'7' - '0'` is 7.

## Telling letters, digits and vowels apart

A test on a character is a test on its code, and each range gives a short comparison: a character is a capital when `"A" <= c <= "Z"`, a small letter when `"a" <= c <= "z"`, a digit when `"0" <= c <= "9"`. A **letter** is either of the first two, and **alphanumeric** means a letter or a digit. A vowel is a letter found in `"aeiou"` (and in `"AEIOU"` for capitals): that is a membership test on a very short list, which is as fast as it needs to be.

The built-in tests are not the same tests. The Python documentation says `isalpha()` is true for characters that "are those characters defined in the Unicode character database as 'Letter'" and adds the example `'µ'.isalpha()`, which is `True`: "non-ASCII characters can be considered alphabetical too". Its `isalnum()` accepts any character for which `isalpha()`, `isdecimal()`, `isdigit()` or `isnumeric()` is true. JavaScript has no `isalpha`, but a regular expression with the Unicode property `\p{L}` (any letter) and `\p{Nd}` (any decimal digit) matches the same sets. The program below puts the range tests beside the Unicode ones for six characters. `U+00E9` is `é` (a letter with an accent) and `U+0663` is the Arabic-Indic digit three.

````carousel

```python
# A character is a letter, a digit or a vowel when its code lies in a
# range. Python's own isalpha and isdecimal are wider: they know every
# alphabet and every kind of digit.
def is_letter(c):
    return "A" <= c <= "Z" or "a" <= c <= "z"

def is_digit(c):
    return "0" <= c <= "9"

def is_vowel(c):
    return c in "aeiouAEIOU"

def name(c):
    return c if ord(c) < 128 else "U+%04X" % ord(c)

def yes(flag):
    return "yes" if flag else "no"

def line(cells):
    widths = [7, 7, 6, 6, 8, 9]
    return " ".join(c.ljust(w) for c, w in zip(cells, widths)).rstrip()

# U+00E9 is e with an accent; U+0663 is the Arabic-Indic digit three.
text = "aZ5_\u00e9\u0663"
print(line(["char", "letter", "digit", "vowel", "isalpha", "isdecimal"]))
for c in text:
    print(line([name(c), yes(is_letter(c)), yes(is_digit(c)),
                yes(is_vowel(c)), yes(c.isalpha()), yes(c.isdecimal())]))
```

```text
char    letter  digit  vowel  isalpha  isdecimal
a       yes     no     yes    yes      no
Z       yes     no     no     yes      no
5       no      yes    no     no       yes
_       no      no     no     no       no
U+00E9  no      no     no     yes      no
U+0663  no      no     no     no       yes
```

<!-- slide -->

```javascript
// A character is a letter, a digit or a vowel when its code lies in a
// range. A Unicode property such as \p{L} (any letter) or \p{Nd} (any
// decimal digit) is wider: it knows every alphabet and every kind of digit.
const isLetter = (c) => ("A" <= c && c <= "Z") || ("a" <= c && c <= "z");
const isDigit = (c) => "0" <= c && c <= "9";
const isVowel = (c) => "aeiouAEIOU".includes(c);

function name(c) {
  const code = c.codePointAt(0);
  if (code < 128) return c;
  return "U+" + code.toString(16).toUpperCase().padStart(4, "0");
}

const yes = (flag) => (flag ? "yes" : "no");

function line(cells) {
  const widths = [7, 7, 6, 6, 8, 9];
  return cells.map((c, i) => c.padEnd(widths[i])).join(" ").trimEnd();
}

// U+00E9 is e with an accent; U+0663 is the Arabic-Indic digit three.
const text = "aZ5_\u00e9\u0663";
const header = ["char", "letter", "digit", "vowel", "isalpha", "isdecimal"];
console.log(line(header));
for (const c of text) {
  console.log(line([name(c), yes(isLetter(c)), yes(isDigit(c)),
    yes(isVowel(c)), yes(/\p{L}/u.test(c)), yes(/\p{Nd}/u.test(c))]));
}
```

```text
char    letter  digit  vowel  isalpha  isdecimal
a       yes     no     yes    yes      no
Z       yes     no     no     yes      no
5       no      yes    no     no       yes
_       no      no     no     no       no
U+00E9  no      no     no     yes      no
U+0663  no      no     no     no       yes
```

````

The first four characters are ASCII and the two tests agree. `é` is not between `a` and `z`, so the range test says no, and the Unicode test says yes; the digit three of the Arabic script is not between `0` and `9`, so the range test says no again, while `isdecimal` says yes. Neither answer is wrong: they answer different questions. When the problem says "letters `a` to `z`", use the ranges, because a library test would accept characters the problem did not mean. When the text is from people, use the library, because the ranges would reject most of the world's alphabets.

> [!pitfall] Check the edges of a range. The code before `A` is `@` (64) and the code after `Z` is `[` (91); before `a` is the backtick (96) and after `z` is `{` (123); before `0` is `/` (47) and after `9` is `:` (58). A test written as `"A" < c < "Z"` leaves out the letters `A` and `Z`, and `"A" <= c <= "["` lets a bracket through. The characters between the capitals and the small letters, `[ \ ] ^ _` and the backtick, are not letters.

## Changing case

Because the small letter is the capital plus 32, converting a text is a loop with one rule: add 32 to a capital to make it small, subtract 32 from a small letter to make it a capital, and leave every other character alone. The "leave the others alone" is the part that matters. XOR with 32 flips the case of a letter in a single operation, but applied to every character it flips the bit of a digit or of the space as well, and produces a different character. The program shows both conversions, the damage done by flipping every character, and then what happens outside ASCII:

````carousel

```python
# Case conversion by code: only the letters change, and by 32.
def to_upper(text):
    out = []
    for c in text:
        if "a" <= c <= "z":
            c = chr(ord(c) - 32)
        out.append(c)
    return "".join(out)

def to_lower(text):
    out = []
    for c in text:
        if "A" <= c <= "Z":
            c = chr(ord(c) + 32)
        out.append(c)
    return "".join(out)

print(to_upper("Hello, World 42!"))
print(to_lower("Hello, World 42!"))

# Flipping the 32 bit of every character, not only of the letters, damages
# the others: the digit 1 (code 49) becomes code 17, a control code.
flipped = [str(ord(c) ^ 32) for c in "a1Z"]
print("a1Z with the 32 bit flipped:", " ".join(flipped))

# Real alphabets are bigger than ASCII. The built-in conversion follows
# Unicode, where the upper case of one letter can be two letters.
word = "Stra\u00dfe"          # German for street; U+00DF is the sharp s
print("ASCII only:", len(to_upper(word)), "characters")
print("built in:", len(word.upper()), "characters:", word.upper())
```

```text
HELLO, WORLD 42!
hello, world 42!
a1Z with the 32 bit flipped: 65 17 122
ASCII only: 6 characters
built in: 7 characters: STRASSE
```

<!-- slide -->

```javascript
// Case conversion by code: only the letters change, and by 32.
function toUpper(text) {
  let out = "";
  for (let c of text) {
    if ("a" <= c && c <= "z") c = String.fromCharCode(c.charCodeAt(0) - 32);
    out += c;
  }
  return out;
}

function toLower(text) {
  let out = "";
  for (let c of text) {
    if ("A" <= c && c <= "Z") c = String.fromCharCode(c.charCodeAt(0) + 32);
    out += c;
  }
  return out;
}

console.log(toUpper("Hello, World 42!"));
console.log(toLower("Hello, World 42!"));

// Flipping the 32 bit of every character, not only of the letters, damages
// the others: the digit 1 (code 49) becomes code 17, a control code.
const flipped = [..."a1Z"].map((c) => String(c.charCodeAt(0) ^ 32));
console.log("a1Z with the 32 bit flipped:", flipped.join(" "));

// Real alphabets are bigger than ASCII. The built-in conversion follows
// Unicode, where the upper case of one letter can be two letters.
const word = "Stra\u00dfe"; // German for street; U+00DF is the sharp s
console.log("ASCII only:", toUpper(word).length, "characters");
console.log("built in:", word.toUpperCase().length, "characters:",
  word.toUpperCase());
```

```text
HELLO, WORLD 42!
hello, world 42!
a1Z with the 32 bit flipped: 65 17 122
ASCII only: 6 characters
built in: 7 characters: STRASSE
```

````

The first two lines are the conversions: the letters change, and the comma, the space, the digits and the exclamation mark are untouched. The third line shows the damage: `a` becomes 65 (`A`) and `Z` becomes 122 (`z`), as intended, but `1` (49) becomes 17, which is a control code and not a printable character at all. The last two lines are the surprise. The German word for street, `Straße`, has the letter `ß`, which the ASCII rule does not touch (so the result has 6 characters), while the built-in `upper()` and `toUpperCase()` follow the Unicode rules, in which the capital of `ß` is the two letters `SS`: the word grows from 6 characters to 7. The Python documentation says the uppercasing algorithm is the one "described in section 3.13.2 'Default Case Conversion' of the Unicode Standard", and warns that `s.upper().isupper()` might be `False`. So a conversion can change the length of a text.

For comparing two texts without regard to case, the Python documentation recommends `casefold()` over `lower()`: it is "similar to lowercasing but more aggressive because it is intended to remove all case distinctions in a string", and its example is `'straße'.casefold()`, which is `'strasse'` while `'straße'.lower()` stays `'straße'`.

## Characters, code points and bytes

The label printer's later tables need longer numbers. **Unicode** gives every character a number called a **code point**, from 0 up to 0x10FFFF (1,114,111), and the first 128 are the ASCII characters. A Python string is a sequence of code points; the Python documentation says "Strings are immutable sequences of Unicode code points", so `len` counts code points. The code points then have to be stored, and the storage comes in different widths:

- **UTF-8** uses one byte for a code point below 128 and two to four bytes for the others, so a file of ASCII text is also a valid UTF-8 file. Most files and networks use it.
- **UTF-16** uses one or two 16-bit units for each code point. JavaScript strings are UTF-16: MDN says that `length` "contains the length of the string in UTF-16 code units", and that a Unicode character "may be encoded as one or two code units, so it's possible for the value returned by `length` to not match the actual number of Unicode characters in the string".

Some "characters" are also made of several code points: the letter `é` can be one code point (U+00E9) or the letter `e` followed by a **combining accent** (U+0065 then U+0301). The Python Unicode guide shows the same two forms, one of length 1 and one of length 2, which print the same. The program counts four texts three ways:

````carousel

```python
# One character is not always one stored unit. The same four texts,
# counted three ways: Unicode code points, UTF-16 units (what JavaScript
# calls length) and UTF-8 bytes (what most files and networks use).
def utf16_units(text):
    return len(text.encode("utf-16-le")) // 2

samples = [
    ("A", "A"),
    ("e with accent", "\u00e9"),
    ("e, then accent", "e\u0301"),
    ("smiling face", "\U0001F600"),
]
print("text".ljust(15), "code points", "UTF-16 units", "UTF-8 bytes")
for label, s in samples:
    print(label.ljust(15),
          str(len(s)).rjust(11),
          str(utf16_units(s)).rjust(12),
          str(len(s.encode("utf-8"))).rjust(11))
```

```text
text            code points UTF-16 units UTF-8 bytes
A                         1            1           1
e with accent             1            1           2
e, then accent            2            2           3
smiling face              1            2           4
```

<!-- slide -->

```javascript
// One character is not always one stored unit. The same four texts,
// counted three ways: Unicode code points, UTF-16 units (what JavaScript
// calls length) and UTF-8 bytes (what most files and networks use).
function utf8Bytes(text) {
  let bytes = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0);
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

const samples = [
  ["A", "A"],
  ["e with accent", "\u00e9"],
  ["e, then accent", "e\u0301"],
  ["smiling face", "\u{1F600}"],
];
console.log("text".padEnd(15),
  "code points", "UTF-16 units", "UTF-8 bytes");
for (const [label, s] of samples) {
  console.log(label.padEnd(15),
    String([...s].length).padStart(11),
    String(s.length).padStart(12),
    String(utf8Bytes(s)).padStart(11));
}
```

```text
text            code points UTF-16 units UTF-8 bytes
A                         1            1           1
e with accent             1            1           2
e, then accent            2            2           3
smiling face              1            2           4
```

````

The first row is the ordinary case: every count is 1. The accented `é` is one code point and one UTF-16 unit but two bytes in UTF-8. The same letter written as `e` and a combining accent is two code points, two units and three bytes: two strings that look the same and have different lengths. The smiling face is a single code point, but 2 UTF-16 units (so JavaScript's `length` is 2) and 4 bytes. So `len("😀")` is 1 in Python and `"😀".length` is 2 in JavaScript, and neither is "wrong". In JavaScript, spreading a string, `[...text]`, or looping with `for (const c of text)`, goes by code points, and `text.split("")` goes by units and cuts an emoji in two.

> [!pitfall] Whenever a limit is stated in characters, ask which characters: a field of 10 can hold 10 ASCII letters, but fewer than 10 emoji if it counts bytes, and "10 characters" typed with combining accents is more than 10 code points. In this course the problems are in ASCII, so a length is a count of characters, and the tests that use `é` or `ß` are there to catch code that uses the wrong tool. In a real program, use the library's own functions for case, comparison and sorting of human text.

## Strings do not change

The Python documentation says strings are immutable, and JavaScript's MDN page says the same of its strings: `toUpperCase()` "does not affect the value of the string itself since JavaScript strings are immutable". So `text[0] = "x"` is an error in Python, has no effect in JavaScript (and is an error there in strict mode), and every operation that looks like a change (`replace`, `upper`, `+`) makes a **new** string and leaves the old one as it was.

That has a cost, and a way round it. When you need to change a text in place, as reversing does, copy its characters into a **list** (a Python `list`, a JavaScript array), change the list, and join the pieces back into a string at the end. And a loop that adds to a string one character at a time makes a new string at every step, each as long as the text so far. The Python FAQ says: "concatenating many strings together is inefficient as each concatenation creates a new object. In the general case, the total runtime cost is quadratic in the total string length", and recommends putting the pieces in a list and calling `str.join()` at the end.

### Reversing a string

To reverse a text of n characters, swap the first and the last, then the second and the second to last, and so on until the two pointers meet. A pointer `left` starts at 0 and a pointer `right` at n − 1; while `left < right`, swap the two and move both inward. There are n // 2 swaps, so it is O(n) time. For an odd length the middle character has no partner and stays where it is. The program reverses four texts, and then counts what the "add one character at the front" method copies, with the model that every new string copies the characters it holds:

<!-- play: reverse-swaps -->
````carousel

```python
# Reverse a string. A string cannot be changed, so copy the characters
# into a list, swap the two ends, and move both pointers inward.
def reverse_by_swaps(text):
    chars = list(text)
    left, right = 0, len(chars) - 1
    swaps = 0
    while left < right:
        chars[left], chars[right] = chars[right], chars[left]
        left += 1
        right -= 1
        swaps += 1
    return "".join(chars), swaps

for text in ["stressed", "level", "a", ""]:
    reversed_text, swaps = reverse_by_swaps(text)
    print("[" + text + "] -> [" + reversed_text + "]", swaps, "swaps")

# What building the reverse one character at a time costs when every
# "result = c + result" makes a new string that holds all characters so far.
n = 1000
copied = 0
result = ""
for _ in range(n):
    result = "x" + result
    copied += len(result)
print("prepending", n, "characters copies", copied, "characters in all")
print("one join at the end copies", n)
```

```text
[stressed] -> [desserts] 4 swaps
[level] -> [level] 2 swaps
[a] -> [a] 0 swaps
[] -> [] 0 swaps
prepending 1000 characters copies 500500 characters in all
one join at the end copies 1000
```

<!-- slide -->

```javascript
// Reverse a string. A string cannot be changed, so copy the characters
// into an array, swap the two ends, and move both pointers inward.
function reverseBySwaps(text) {
  const chars = [...text];
  let left = 0;
  let right = chars.length - 1;
  let swaps = 0;
  while (left < right) {
    [chars[left], chars[right]] = [chars[right], chars[left]];
    left += 1;
    right -= 1;
    swaps += 1;
  }
  return [chars.join(""), swaps];
}

for (const text of ["stressed", "level", "a", ""]) {
  const [reversed, swaps] = reverseBySwaps(text);
  console.log("[" + text + "] -> [" + reversed + "]", swaps, "swaps");
}

// What building the reverse one character at a time costs when every
// "result = c + result" makes a new string that holds all characters
// so far.
const n = 1000;
let copied = 0;
let result = "";
for (let i = 0; i < n; i++) {
  result = "x" + result;
  copied += result.length;
}
console.log("prepending", n, "characters copies", copied,
  "characters in all");
console.log("one join at the end copies", n);
```

```text
[stressed] -> [desserts] 4 swaps
[level] -> [level] 2 swaps
[a] -> [a] 0 swaps
[] -> [] 0 swaps
prepending 1000 characters copies 500500 characters in all
one join at the end copies 1000
```

````

`stressed` has 8 letters and takes 4 swaps to become `desserts`; `level` has 5 letters and takes 2, with the middle `v` where it was (the word is also its own reverse); a single letter and the empty text take none. The last two lines are the cost model for 1,000 characters: prepending copies 1 + 2 + … + 1,000 = 500,500 characters, while one `join` at the end copies 1,000. In practice some language implementations reduce this cost for some patterns, so the numbers are the general case the FAQ describes and not a timing; the habit that always works is to collect the pieces and join once.

Python also has `text[::-1]` and JavaScript has `[...text].reverse().join("")`. Both make the reversed copy in O(n). They are the right choice in a program; the swap loop is the right choice when the task says "in place" on a list of characters, which is how many interview problems state it.

> [!pitfall] Reversing by code unit and by code point give different results for some texts. `"😀".split("").reverse().join("")` in JavaScript puts the two halves of the emoji in the wrong order, and gives broken text. Reversing a `e` followed by a combining accent moves the accent in front of the `e`, where it attaches to whatever comes before. Use `[...text]` for the first, and remember that the second is a limit of any reversal by code point.

### Reversing the words

"Reverse the string" in an interview often means reversing the order of the **words**: `the sky is blue` becomes `blue is sky the`, with one space between words and none at the ends, whatever the input had. Python's `split()` with no argument cuts on runs of spaces and drops the empty pieces at the ends; in JavaScript, split on a single space and keep the pieces that are not empty. The program does it that way and then by scanning one character at a time, and checks the two agree:

````carousel

```python
# Reverse the order of the words. split() with no argument cuts on runs
# of spaces and drops the ones at the ends, so extra spaces vanish.
def reverse_words(text):
    words = text.split()
    return " ".join(reversed(words))

# The same thing by hand: collect the words one character at a time.
def reverse_words_by_hand(text):
    words = []
    word = ""
    for c in text:
        if c == " ":
            if word:
                words.append(word)
                word = ""
        else:
            word += c
    if word:
        words.append(word)
    return " ".join(words[::-1])

texts = ["the sky is blue", "  hello   world  ", "one", "   ", ""]
for text in texts:
    a = reverse_words(text)
    b = reverse_words_by_hand(text)
    verdict = "same" if a == b else "DIFFERENT"
    print("[" + text + "] -> [" + a + "]", verdict)
```

```text
[the sky is blue] -> [blue is sky the] same
[  hello   world  ] -> [world hello] same
[one] -> [one] same
[   ] -> [] same
[] -> [] same
```

<!-- slide -->

```javascript
// Reverse the order of the words. Splitting on a space gives an empty
// piece for every extra space, so those pieces are dropped.
function reverseWords(text) {
  const words = text.split(" ").filter((w) => w !== "");
  return words.reverse().join(" ");
}

// The same thing by hand: collect the words one character at a time.
function reverseWordsByHand(text) {
  const words = [];
  let word = "";
  for (const c of text) {
    if (c === " ") {
      if (word) {
        words.push(word);
        word = "";
      }
    } else {
      word += c;
    }
  }
  if (word) words.push(word);
  return words.reverse().join(" ");
}

const texts = ["the sky is blue", "  hello   world  ", "one", "   ", ""];
for (const text of texts) {
  const a = reverseWords(text);
  const b = reverseWordsByHand(text);
  const verdict = a === b ? "same" : "DIFFERENT";
  console.log("[" + text + "] -> [" + a + "]", verdict);
}
```

```text
[the sky is blue] -> [blue is sky the] same
[  hello   world  ] -> [world hello] same
[one] -> [one] same
[   ] -> [] same
[] -> [] same
```

````

The extra spaces vanish in both: `  hello   world  ` becomes `world hello`, and a text of only spaces or nothing becomes the empty text. The by-hand version is the one to write when the problem forbids `split`: it keeps a `word` it is building, adds the character if it is not a space, and when it meets a space with a word in progress, saves the word and starts a new one. The word still in progress at the end of the text has to be saved too, which is the line that is easy to forget.

## Palindromes

A **palindrome** reads the same forwards and backwards: `racecar`, `abba`, a single letter, the empty text. To test one, compare the first and last characters, then the second and second to last, and stop at the first pair that differs. It is the reversal pointers again, with a comparison in place of a swap: n // 2 comparisons at most, O(n) time and O(1) extra space.

A sentence is usually a palindrome by a looser rule: only letters and digits count, and a capital equals the small letter. The two pointers then **skip** a character that does not count, instead of comparing it. The program has both tests:

````carousel

```python
# Is the text the same read backwards? Two pointers walk in from the
# two ends and stop at the first pair that differs.
def is_palindrome(text):
    left, right = 0, len(text) - 1
    while left < right:
        if text[left] != text[right]:
            return False
        left += 1
        right -= 1
    return True

# A sentence is a palindrome when only letters and digits count and
# capitals equal small letters. Pointers skip what does not count.
def is_alnum(c):
    return "A" <= c <= "Z" or "a" <= c <= "z" or "0" <= c <= "9"

def lower(c):
    return chr(ord(c) + 32) if "A" <= c <= "Z" else c

def is_sentence_palindrome(text):
    left, right = 0, len(text) - 1
    while left < right:
        if not is_alnum(text[left]):
            left += 1
        elif not is_alnum(text[right]):
            right -= 1
        elif lower(text[left]) != lower(text[right]):
            return False
        else:
            left += 1
            right -= 1
    return True

texts = ["racecar", "abba", "abca", "a", "", "Abba",
         "A man, a plan, a canal: Panama", "No 'x' in Nixon", "ab_a"]
for text in texts:
    strict = "yes" if is_palindrome(text) else "no"
    loose = "yes" if is_sentence_palindrome(text) else "no"
    print(text.ljust(32), strict.ljust(4), loose)
```

```text
racecar                          yes  yes
abba                             yes  yes
abca                             no   no
a                                yes  yes
                                 yes  yes
Abba                             no   yes
A man, a plan, a canal: Panama   no   yes
No 'x' in Nixon                  no   yes
ab_a                             no   yes
```

<!-- slide -->

```javascript
// Is the text the same read backwards? Two pointers walk in from the
// two ends and stop at the first pair that differs.
function isPalindrome(text) {
  let left = 0;
  let right = text.length - 1;
  while (left < right) {
    if (text[left] !== text[right]) return false;
    left += 1;
    right -= 1;
  }
  return true;
}

// A sentence is a palindrome when only letters and digits count and
// capitals equal small letters. Pointers skip what does not count.
function isAlnum(c) {
  return ("A" <= c && c <= "Z") || ("a" <= c && c <= "z") ||
    ("0" <= c && c <= "9");
}

function lower(c) {
  if (c < "A" || c > "Z") return c;
  return String.fromCharCode(c.charCodeAt(0) + 32);
}

function isSentencePalindrome(text) {
  let left = 0;
  let right = text.length - 1;
  while (left < right) {
    if (!isAlnum(text[left])) {
      left += 1;
    } else if (!isAlnum(text[right])) {
      right -= 1;
    } else if (lower(text[left]) !== lower(text[right])) {
      return false;
    } else {
      left += 1;
      right -= 1;
    }
  }
  return true;
}

const texts = ["racecar", "abba", "abca", "a", "", "Abba",
  "A man, a plan, a canal: Panama", "No 'x' in Nixon", "ab_a"];
for (const text of texts) {
  const strict = isPalindrome(text) ? "yes" : "no";
  const loose = isSentencePalindrome(text) ? "yes" : "no";
  console.log(text.padEnd(32), strict.padEnd(4), loose);
}
```

```text
racecar                          yes  yes
abba                             yes  yes
abca                             no   no
a                                yes  yes
                                 yes  yes
Abba                             no   yes
A man, a plan, a canal: Panama   no   yes
No 'x' in Nixon                  no   yes
ab_a                             no   yes
```

````

`racecar`, `abba`, `a` and the empty text pass both tests. `abca` fails both. `Abba` fails the strict test, because the first character is a capital `A` and the last a small `a`, and passes the loose one. The sentences `A man, a plan, a canal: Panama` and `No 'x' in Nixon` pass only the loose test, and so does `ab_a`, because the underscore is not a letter or a digit and is skipped. Pointers that skip are the pattern for any "ignore the characters that do not count" question, and the order of the three checks matters: first skip a left character that does not count, then a right character that does not count, and only when both count compare them.

> [!model] A palindrome is symmetric about a **centre**. For an odd length the centre is a character (`racecar` is symmetric about the `e`); for an even length it is the gap between two characters (`abba` is symmetric about the gap between the two `b`s). Everything that follows grows a palindrome outward from its centre.

### The longest palindromic substring

> Given a text, find its longest palindromic substring. If several are equally long, return the one that starts first.

A **substring** is a run of consecutive characters. A text of n characters has n(n + 1) / 2 of them, one for each pair of a start place and an end place. The slow method checks every one: n(n + 1) / 2 substrings and up to n / 2 comparisons for each, so O(n³). The better method turns the question round. Every palindrome has a centre, and a palindrome that is symmetric about a centre can be found by starting from the centre and **expanding outward** while the two characters on either side are equal. A text of n characters has 2n − 1 centres: n characters and n − 1 gaps between them. For each centre, grow `left` and `right` outward until the characters differ or the text ends, and keep the longest. That is O(n²): each of the 2n − 1 expansions takes at most n steps. (Wikipedia describes this as looking "at each character as the center of a palindrome and loops to determine the largest palindrome with that center", with a runtime of O(n²), and notes that Manacher's algorithm solves the problem in linear time.)

```mermaid
flowchart LR
  A["Centre:<br>the gap between<br>the two b's of xabbay"] --> B["left = b<br>right = b<br>equal: grow"]
  B --> C["left = a<br>right = a<br>equal: grow"]
  C --> D["left = x<br>right = y<br>different: stop"]
  D --> E["palindrome<br>abba, 4 characters"]
```

The program finds the longest palindromic substring both ways, and counts the comparisons of two characters that each makes:

<!-- play: palindrome-centres -->
````carousel

```python
# The longest palindromic substring, two ways. `checks` counts how many
# times two characters are compared, which is the work done.
def brute_force(text):
    best = ""
    checks = 0
    for i in range(len(text)):
        for j in range(i, len(text)):
            a, b = i, j
            while a < b:
                checks += 1
                if text[a] != text[b]:
                    break
                a += 1
                b -= 1
            else:
                if j - i + 1 > len(best):
                    best = text[i:j + 1]
    return best, checks

# Every palindrome has a centre: a character (odd length) or the gap
# between two characters (even length). Grow outward from each centre.
def expand(text):
    start, length = 0, 0
    checks = 0
    for centre in range(len(text)):
        for left, right in [(centre, centre), (centre, centre + 1)]:
            while left >= 0 and right < len(text):
                checks += 1
                if text[left] != text[right]:
                    break
                left -= 1
                right += 1
            if right - left - 1 > length:
                start, length = left + 1, right - left - 1
    return text[start:start + length], checks

tests = [
    ("abacdc", "abacdc"),
    ("xabbay", "xabbay"),
    ("100 letters a", "a" * 100),
    ("26 different", "abcdefghijklmnopqrstuvwxyz"),
]
print("text".ljust(14), "answer".ljust(7), "brute".rjust(8),
      "expand".rjust(7))
for name, text in tests:
    best, slow = brute_force(text)
    best2, fast = expand(text)
    assert best == best2
    shown = best if len(best) <= 6 else str(len(best)) + " a's"
    print(name.ljust(14), shown.ljust(7), str(slow).rjust(8),
          str(fast).rjust(7))
```

```text
text           answer     brute  expand
abacdc         aba           15      15
xabbay         abba          16      17
100 letters a  100 a's    84575    5050
26 different   a            325      75
```

<!-- slide -->

```javascript
// The longest palindromic substring, two ways. `checks` counts how many
// times two characters are compared, which is the work done.
function bruteForce(text) {
  let best = "";
  let checks = 0;
  for (let i = 0; i < text.length; i++) {
    for (let j = i; j < text.length; j++) {
      let a = i;
      let b = j;
      let same = true;
      while (a < b) {
        checks += 1;
        if (text[a] !== text[b]) {
          same = false;
          break;
        }
        a += 1;
        b -= 1;
      }
      if (same && j - i + 1 > best.length) best = text.slice(i, j + 1);
    }
  }
  return [best, checks];
}

// Every palindrome has a centre: a character (odd length) or the gap
// between two characters (even length). Grow outward from each centre.
function expand(text) {
  let start = 0;
  let length = 0;
  let checks = 0;
  for (let centre = 0; centre < text.length; centre++) {
    const ends = [[centre, centre], [centre, centre + 1]];
    for (const [first, second] of ends) {
      let left = first;
      let right = second;
      while (left >= 0 && right < text.length) {
        checks += 1;
        if (text[left] !== text[right]) break;
        left -= 1;
        right += 1;
      }
      if (right - left - 1 > length) {
        start = left + 1;
        length = right - left - 1;
      }
    }
  }
  return [text.slice(start, start + length), checks];
}

const tests = [
  ["abacdc", "abacdc"],
  ["xabbay", "xabbay"],
  ["100 letters a", "a".repeat(100)],
  ["26 different", "abcdefghijklmnopqrstuvwxyz"],
];
console.log("text".padEnd(14), "answer".padEnd(7), "brute".padStart(8),
  "expand".padStart(7));
for (const [name, text] of tests) {
  const [best, slow] = bruteForce(text);
  const [best2, fast] = expand(text);
  if (best !== best2) throw new Error("the two ways disagree");
  const shown = best.length <= 6 ? best : best.length + " a's";
  console.log(name.padEnd(14), shown.padEnd(7), String(slow).padStart(8),
    String(fast).padStart(7));
}
```

```text
text           answer     brute  expand
abacdc         aba           15      15
xabbay         abba          16      17
100 letters a  100 a's    84575    5050
26 different   a            325      75
```

````

For `abacdc` both find `aba` (`cdc` is as long, but `aba` starts first), and for `xabbay` both find `abba`. On such a short text the two methods do about the same work, because a check of a substring stops at its first mismatch. The difference shows when the text is long and repetitive: for a hundred equal letters, every substring is a palindrome, the brute force makes 84,575 comparisons and the expansion 5,050; and for 26 different letters, 325 against 75. The expansion's count grows with the square of the length and the brute force's with the cube.

> [!pitfall] Two details decide most wrong answers. Both the odd centres (a character) and the even centres (a gap) must be tried: starting only from characters misses `abba`. And the rule for ties is "strictly longer": updating the best on `>=` returns the **last** of several equal palindromes and not the first.

## Counting in strings

### Substrings by their place

A substring is identified by its **place**, a start and an end, and not by its text. `banana` has the substring `ana` twice, at places 1 to 3 and 3 to 5, and both count. That makes counting easy to organise. The substrings that start at place `i` are the n − i that end at `i`, `i + 1`, … `n − 1`. So to count the substrings that start with a vowel, visit each place, and if it holds a vowel add n − i. No substring is listed. For 100,000 vowels in a row the count is 100,000 × 100,001 / 2 = 5,000,050,000, too many to list and too big for a 32-bit integer, which is why the problem asks for the count **modulo** 10003.

### Counting matches that overlap

To count how many times `bob` occurs in `bobobobob`, slide a window of the length of the word along the text and compare it with the word at every place. The built-in tools do not do this: the Python documentation says `str.count` returns "the number of non-overlapping occurrences", and JavaScript's `split` also never reuses a character. The program does all of it:

````carousel

```python
# Count the substrings that start with a vowel. A substring is a start
# place and an end place, so equal texts at different places count
# separately. A vowel at place i starts n - i of them: one for each end.
def vowel_starts(text):
    n = len(text)
    total = 0
    for i, c in enumerate(text):
        if c in "aeiouAEIOU":
            total += n - i
    return total

# The same count by listing every substring.
def by_listing(text):
    total = 0
    for i in range(len(text)):
        for j in range(i + 1, len(text) + 1):
            if text[i:j][0] in "aeiouAEIOU":
                total += 1
    return total

for text in ["ABEC", "banana", "rhythm", "aaaa"]:
    print(text.ljust(7), vowel_starts(text), by_listing(text))

# 100,000 vowels: n(n + 1) / 2 substrings, far too many to list. Report
# the count modulo 10003, as the problem does.
big = vowel_starts("a" * 100000)
print("100,000 vowels:", big, "mod 10003 =", big % 10003)

# Count the places where "bob" occurs, overlaps included. Python's own
# count (and JavaScript's split) never reuse a character.
def count_overlapping(text, word):
    count = 0
    for i in range(len(text) - len(word) + 1):
        if text[i:i + len(word)] == word:
            count += 1
    return count

text = "bobobobob"
print("overlapping:", count_overlapping(text, "bob"))
print("count():", text.count("bob"))
```

```text
ABEC    6 6
banana  9 9
rhythm  0 0
aaaa    10 10
100,000 vowels: 5000050000 mod 10003 = 435
overlapping: 4
count(): 2
```

<!-- slide -->

```javascript
// Count the substrings that start with a vowel. A substring is a start
// place and an end place, so equal texts at different places count
// separately. A vowel at place i starts n - i of them: one for each end.
function vowelStarts(text) {
  const n = text.length;
  let total = 0;
  for (let i = 0; i < n; i++) {
    if ("aeiouAEIOU".includes(text[i])) total += n - i;
  }
  return total;
}

// The same count by listing every substring.
function byListing(text) {
  let total = 0;
  for (let i = 0; i < text.length; i++) {
    for (let j = i + 1; j <= text.length; j++) {
      if ("aeiouAEIOU".includes(text.slice(i, j)[0])) total += 1;
    }
  }
  return total;
}

for (const text of ["ABEC", "banana", "rhythm", "aaaa"]) {
  console.log(text.padEnd(7), vowelStarts(text), byListing(text));
}

// 100,000 vowels: n(n + 1) / 2 substrings, far too many to list. Report
// the count modulo 10003, as the problem does.
const big = vowelStarts("a".repeat(100000));
console.log("100,000 vowels:", big, "mod 10003 =", big % 10003);

// Count the places where "bob" occurs, overlaps included. Python's own
// count (and JavaScript's split) never reuse a character.
function countOverlapping(text, word) {
  let count = 0;
  for (let i = 0; i + word.length <= text.length; i++) {
    if (text.slice(i, i + word.length) === word) count += 1;
  }
  return count;
}

const text = "bobobobob";
console.log("overlapping:", countOverlapping(text, "bob"));
console.log("count():", text.split("bob").length - 1);
```

```text
ABEC    6 6
banana  9 9
rhythm  0 0
aaaa    10 10
100,000 vowels: 5000050000 mod 10003 = 435
overlapping: 4
count(): 2
```

````

`ABEC` has vowels `A` at place 0 and `E` at place 2 of 4 characters: 4 + 2 = 6 substrings. `banana` has vowels at places 1, 3 and 5, so 5 + 3 + 1 = 9; `rhythm` has none (the letter `y` is not in `aeiou`) and `aaaa` has 4 + 3 + 2 + 1 = 10. Each of those matches the count by listing every substring. The large count, 5,000,050,000, is 435 modulo 10003. For `bobobobob` the window finds `bob` at the places 0, 2, 4 and 6, which is 4 copies, and `count` finds only 2, because after the copy at place 0 it resumes at place 3 and so misses the one at place 2.

## The longest common prefix

> Given a list of words, find the longest string that every word starts with.

A **prefix** is a start of a string. Scan the words **column by column**: for each position, look at that character in every word, and stop at the first position where some word disagrees or ends. The shortest word limits how far the prefix can go. There is also a shortcut: the words that sort first and last in dictionary order are the two that differ the most, and everything between them in the order shares their common prefix, so the common prefix of the whole list is the common prefix of just those two. The program does both and checks they agree:

````carousel

```python
# The longest common prefix of a list of words, two ways. `looks` counts
# the characters compared.
def prefix_by_columns(words):
    if not words:
        return "", 0
    looks = 0
    shortest = min(len(w) for w in words)
    for i in range(shortest):
        for w in words:
            looks += 1
            if w[i] != words[0][i]:
                return words[0][:i], looks
    return words[0][:shortest], looks

# The words that sort first and last differ the most. Everything between
# them in dictionary order shares their common prefix, so that prefix is
# the answer for the whole list.
def prefix_by_extremes(words):
    if not words:
        return "", 0
    low, high = min(words), max(words)
    i = 0
    while i < len(low) and i < len(high) and low[i] == high[i]:
        i += 1
    return low[:i], i + 1

lists = [
    ["flower", "flow", "flight"],
    ["api/v1/users", "api/v1/orders", "api/v1/items"],
    ["dog", "racecar", "car"],
    ["same", "same"],
    ["solo"],
    [],
]
for words in lists:
    a, looks = prefix_by_columns(words)
    b, _ = prefix_by_extremes(words)
    assert a == b
    shown = "[" + ", ".join(words) + "]"
    print(shown.ljust(44), "[" + a + "]", looks)
```

```text
[flower, flow, flight]                       [fl] 9
[api/v1/users, api/v1/orders, api/v1/items]  [api/v1/] 23
[dog, racecar, car]                          [] 2
[same, same]                                 [same] 8
[solo]                                       [solo] 4
[]                                           [] 0
```

<!-- slide -->

```javascript
// The longest common prefix of a list of words, two ways. `looks` counts
// the characters compared.
function prefixByColumns(words) {
  if (words.length === 0) return ["", 0];
  let looks = 0;
  const shortest = Math.min(...words.map((w) => w.length));
  for (let i = 0; i < shortest; i++) {
    for (const w of words) {
      looks += 1;
      if (w[i] !== words[0][i]) return [words[0].slice(0, i), looks];
    }
  }
  return [words[0].slice(0, shortest), looks];
}

// The words that sort first and last differ the most. Everything between
// them in dictionary order shares their common prefix, so that prefix is
// the answer for the whole list.
function prefixByExtremes(words) {
  if (words.length === 0) return ["", 0];
  const low = words.reduce((a, b) => (b < a ? b : a));
  const high = words.reduce((a, b) => (b > a ? b : a));
  let i = 0;
  while (i < low.length && i < high.length && low[i] === high[i]) i += 1;
  return [low.slice(0, i), i + 1];
}

const lists = [
  ["flower", "flow", "flight"],
  ["api/v1/users", "api/v1/orders", "api/v1/items"],
  ["dog", "racecar", "car"],
  ["same", "same"],
  ["solo"],
  [],
];
for (const words of lists) {
  const [a, looks] = prefixByColumns(words);
  const [b] = prefixByExtremes(words);
  if (a !== b) throw new Error("the two ways disagree");
  const shown = "[" + words.join(", ") + "]";
  console.log(shown.padEnd(44), "[" + a + "]", looks);
}
```

```text
[flower, flow, flight]                       [fl] 9
[api/v1/users, api/v1/orders, api/v1/items]  [api/v1/] 23
[dog, racecar, car]                          [] 2
[same, same]                                 [same] 8
[solo]                                       [solo] 4
[]                                           [] 0
```

````

The first list shares `fl`: the loop makes 9 looks (3 words at each of the first two places, then 3 at the third, which stops at `flight`'s `i`). The second shares `api/v1/`, and in the third list `racecar` disagrees with `dog` at the very first place, after 2 looks. A list of equal words has the whole word as a prefix, a list of one word has that word, and the empty list has the empty prefix. The shortcut makes only one pass over the two extreme words after it finds them.

> [!pitfall] A common prefix is character by character and knows nothing about the meaning of the text. The Python documentation warns about this in `os.path.commonprefix`, which "may return invalid paths because it works a character at a time": its example is that the paths `/usr/lib` and `/usr/local/lib` have the common prefix `/usr/l`, which is no directory, and recommends `os.path.commonpath`, which returns `/usr`. Say which of the two the question asks for.

## Fewest letters after some changes

> Change at most B characters of a text of lowercase letters so that the fewest different letters remain.

To get rid of a letter you have to change **every** copy of it, and each copy you change becomes a copy of some letter that stays. So the cost of getting rid of a letter is its count, and the best letters to give up are the rarest. Count the letters (lecture 19), sort the counts from smallest, and give up letters in that order while the changes last. The answer is the number of letters that were not given up, but never less than 1: if every letter could be given up, the changed characters had to become some letter. The program works through `aaabbcdd`, whose letters occur 3, 2, 1 and 2 times:

````carousel

```python
# Change at most `changes` characters so that as few different letters
# as possible are left. To get rid of a letter you must change every copy
# of it, so give up the rarest letters first, while the changes last.
def fewest_letters(text, changes):
    count = {}
    for c in text:
        count[c] = count.get(c, 0) + 1
    sizes = sorted(count.values())
    left = len(sizes)
    for size in sizes:
        if size > changes:
            break
        changes -= size
        left -= 1
    # Whatever was changed became a letter that stays, so one is left.
    return max(left, 1)

text = "aaabbcdd"
count = {}
for c in text:
    count[c] = count.get(c, 0) + 1
print(text, "has", count)
print("changes  letters left")
for changes in range(0, 9):
    left = fewest_letters(text, changes)
    print(str(changes).rjust(7), str(left).rjust(13))
```

```text
aaabbcdd has {'a': 3, 'b': 2, 'c': 1, 'd': 2}
changes  letters left
      0             4
      1             3
      2             3
      3             2
      4             2
      5             1
      6             1
      7             1
      8             1
```

<!-- slide -->

```javascript
// Change at most `changes` characters so that as few different letters
// as possible are left. To get rid of a letter you must change every copy
// of it, so give up the rarest letters first, while the changes last.
function fewestLetters(text, changes) {
  const count = new Map();
  for (const c of text) count.set(c, (count.get(c) ?? 0) + 1);
  const sizes = [...count.values()].sort((a, b) => a - b);
  let left = sizes.length;
  for (const size of sizes) {
    if (size > changes) break;
    changes -= size;
    left -= 1;
  }
  // Whatever was changed became a letter that stays, so one is left.
  return Math.max(left, 1);
}

const text = "aaabbcdd";
const count = new Map();
for (const c of text) count.set(c, (count.get(c) ?? 0) + 1);
const shown = [...count].map(([c, n]) => `'${c}': ${n}`).join(", ");
console.log(text, "has", "{" + shown + "}");
console.log("changes  letters left");
for (let changes = 0; changes <= 8; changes++) {
  console.log(String(changes).padStart(7),
    String(fewestLetters(text, changes)).padStart(13));
}
```

```text
aaabbcdd has {'a': 3, 'b': 2, 'c': 1, 'd': 2}
changes  letters left
      0             4
      1             3
      2             3
      3             2
      4             2
      5             1
      6             1
      7             1
      8             1
```

````

With no changes all 4 letters remain. One change removes `c` (one copy), leaving 3. Two changes cannot remove another letter, because the next smallest group, `b` or `d`, has two copies and the changes left are 1. Three changes (1 for `c` and 2 for `b`) leave 2 letters, `a` and `d`. Five changes (1 + 2 + 2) leave only `a`, and a larger budget cannot go below 1.

## Chains of small operations

Many string tasks are a list of small steps, each applied to the result of the one before: remove the capital letters, replace each vowel with `#`, then write the whole text twice. The way to keep them right is to write each step as a small function and compose them in the order the statement gives, because the order is part of the answer. The program runs the three steps on a sentence and then shows what a different order does:

````carousel

```python
# A chain of small operations on a string. Each step takes the result of
# the one before it, so the order is part of the answer.
def remove_capitals(text):
    return "".join(c for c in text if not "A" <= c <= "Z")

def hide_vowels(text):
    return "".join("#" if c in "aeiouAEIOU" else c for c in text)

def twice(text):
    return text + text

text = "Programming Is Fun, Isn't It?"
step1 = remove_capitals(text)
step2 = hide_vowels(step1)
step3 = twice(step2)
print("start :", text)
print("step 1:", step1)
print("step 2:", step2)
print("step 3:", step3)

# Swap two steps and the answer changes. Capitals go first, so the capital
# vowels are gone before they could turn into "#".
print(hide_vowels(remove_capitals("AeIoU")))
print(remove_capitals(hide_vowels("AeIoU")))
```

```text
start : Programming Is Fun, Isn't It?
step 1: rogramming s un, sn't t?
step 2: r#gr#mm#ng s #n, sn't t?
step 3: r#gr#mm#ng s #n, sn't t?r#gr#mm#ng s #n, sn't t?
##
#####
```

<!-- slide -->

```javascript
// A chain of small operations on a string. Each step takes the result of
// the one before it, so the order is part of the answer.
const removeCapitals = (text) =>
  [...text].filter((c) => !("A" <= c && c <= "Z")).join("");

const hideVowels = (text) =>
  [...text].map((c) => ("aeiouAEIOU".includes(c) ? "#" : c)).join("");

const twice = (text) => text + text;

const text = "Programming Is Fun, Isn't It?";
const step1 = removeCapitals(text);
const step2 = hideVowels(step1);
const step3 = twice(step2);
console.log("start :", text);
console.log("step 1:", step1);
console.log("step 2:", step2);
console.log("step 3:", step3);

// Swap two steps and the answer changes. Capitals go first, so the capital
// vowels are gone before they could turn into "#".
console.log(hideVowels(removeCapitals("AeIoU")));
console.log(removeCapitals(hideVowels("AeIoU")));
```

```text
start : Programming Is Fun, Isn't It?
step 1: rogramming s un, sn't t?
step 2: r#gr#mm#ng s #n, sn't t?
step 3: r#gr#mm#ng s #n, sn't t?r#gr#mm#ng s #n, sn't t?
##
#####
```

````

Step 1 removes the capital letters `P`, `I`, `F` and `I`; step 2 turns the vowels of what is left into `#`; step 3 writes the result twice. The last two lines run only two of the steps in both orders on `AeIoU`. Capitals first leaves `eo`, then `##`. Vowels first turns all five letters, capitals included, into `#`, and removing the capitals then removes nothing: `#####`. Same steps, different order, different answer.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| A letter, digit or vowel from ASCII codes | Compare with both ends of the range, `"a" <= c <= "z"` | `"a" < c < "z"` (drops `a` and `z`) |
| Case conversion | Change only the letters, by 32 | XOR 32 on every character: the digit `1` becomes a control code |
| Text from people | The library: `casefold`, `upper`, `isalpha` | Range tests, which reject every other alphabet |
| A problem that says `a` to `z` | Range tests | `isalpha()`, which accepts `é` |
| Changing a string | Copy to a list, change, `join` | `text[0] = "x"` (an error in Python) |
| Building a long string | Collect the pieces, then one `join` | `result += piece` in a long loop |
| Reversing an emoji in JavaScript | `[...text]` | `text.split("")`, which cuts it in two |
| The length of a text | Say what you count: code points, units or bytes | One word for three numbers |
| Reversing the words | `split`, reverse, `join`, and drop the empty pieces | Splitting on one space and keeping the empty pieces |
| A palindrome of a sentence | Pointers that skip what does not count | Cleaning into a new string when O(1) memory is asked |
| The longest palindrome | Odd and even centres, `>` to keep the first | Characters only, or `>=` |
| Counting substrings | By place: n − i for a start at place i | Listing them: n(n + 1) / 2 of them |
| Matches that may overlap | A window at every place | `count()`, which never reuses a character |
| A common prefix of paths | `commonpath` | `commonprefix`: it can end inside a name |
| A sum of counts that grows large | Take the modulo the problem asks for | A 32-bit counter |
| A chain of operations | The order the statement gives | Whichever order is easier |

## Cheat sheet

| When you see | Think |
|---|---|
| "Letters", "digits", "vowels" | A range test on the code, or a short membership test |
| "Convert case" | +32 or −32 on the letters only; the library for human text |
| "Reverse" | Two pointers with swaps on a list; `[::-1]` when a copy is fine |
| "Reverse the words" | `split`, reverse, `join`; mind the extra spaces |
| "Palindrome" | Two pointers from the ends; skip what does not count |
| "Longest palindromic substring" | Expand from each of the 2n − 1 centres: O(n²) |
| "Count substrings that start or end with something" | A place i starts n − i substrings: one pass |
| "Count occurrences, overlapping" | A window of the pattern's length at every place |
| "Common prefix" | Column by column, or only the smallest and largest words |
| "Change at most B to leave the fewest" | Count, sort the counts, give up the rarest first |
| "Apply these operations" | One small function per step, in the stated order |
| "Characters" in a limit | Ask: code points, units or bytes? |

```mermaid
flowchart TD
  Q["A question about a string"] --> A{"Each character<br>on its own?"}
  A -->|yes| C["Range test or<br>arithmetic on codes"]
  Q --> B{"Both ends<br>or a centre?"}
  B -->|yes| P["Two pointers inward<br>or expand outward"]
  Q --> D{"Counting parts<br>or matches?"}
  D -->|yes| N["Count by place,<br>or a sliding window"]
  Q --> E{"Many strings<br>at once?"}
  E -->|yes| L["Column by column,<br>or a count of letters"]
```

## Real-world examples

- **Header names.** RFC 9110 says of HTTP field names that they are "case-insensitive", so `Content-Type` and `content-type` are the same header. A server that compares them has to fold the case first, which for the ASCII letters of a header name is the plus-32 rule of this lecture.
- **Caseless search.** Comparing names or search terms without regard to case is `casefold()` in Python and not `lower()`, because the Python documentation says casefolding is "intended to remove all case distinctions", and its example is that `straße` and `strasse` then match.
- **DNA palindromes.** In genetics a palindromic sequence is a different test from the one for words. Wikipedia says that a single-stranded sequence is a palindrome "if it is equal to its reverse complement" (read backwards, with each base replaced by its pair), and gives GAATTC, the site of the enzyme EcoRI, as an example. The two-pointer walk is the same; the comparison changes.
- **Paths and prefixes.** Finding what a set of names have in common is a longest common prefix, and Python's own `os.path.commonprefix` is exactly the character-by-character scan of this lecture, with the warning quoted above that it can end in the middle of a directory name.
- **Text that is longer than it looks.** A search box, a database column or a message limit counts something: bytes, UTF-16 units or code points. The same sentence can be inside one limit and over another, which is what the table of four texts showed.

## Practice

### 1. Codes by hand

The code of `a` is 97. What are the codes of `k` and of `K`, and what do they look like in binary? Which bit differs?

<details>
<summary>Answer</summary>

`k` is the 10th letter after `a`, so its code is 97 + 10 = **107**, which is `0110 1011`. `K` is 65 + 10 = **75**, which is `0100 1011`. The two differ only in the bit worth 32: it is on in `k` and off in `K`, and 107 − 75 = 32.

</details>

### 2. Swaps

How many swaps does it take to reverse `algorithm` (9 letters), and which letter does not move? Write the string after each swap.

<details>
<summary>Answer</summary>

9 // 2 = **4** swaps, and the middle letter, the 5th, `r`, stays. The pairs are the 1st and 9th, the 2nd and 8th, the 3rd and 7th, and the 4th and 6th. Starting from `a l g o r i t h m`: after the first swap `m l g o r i t h a`, after the second `m h g o r i t l a`, after the third `m h t o r i g l a`, after the fourth `m h t i r o g l a`. The last line, `mhtirogla`, is `algorithm` backwards.

</details>

### 3. Centres

List the centres of `cbbd`, grow a palindrome from each, and say which is the longest.

<details>
<summary>Answer</summary>

There are 2 × 4 − 1 = **7** centres. The character `c` gives `c` (1); the gap between `c` and `b` gives nothing (`c` ≠ `b`); the first `b` gives `b` (the characters on either side, `c` and `b`, differ); the gap between the two `b`s gives `bb` (2), and then `c` against `d` stops it; the second `b` gives `b`; the gap between `b` and `d` gives nothing; and `d` gives `d`. The longest is **`bb`**, from an even centre, which is why the gaps matter.

</details>

### 4. Starts with a vowel

How many substrings of `Education` start with a vowel? Show the sum.

<details>
<summary>Answer</summary>

The text has 9 characters, with vowels `E` at place 0, `u` at 2, `a` at 4, `i` at 6 and `o` at 7. Each starts 9 − i substrings: 9 + 7 + 5 + 3 + 2 = **26**.

</details>

### 5. Overlap

How many times does `aa` occur in `aaaa`, counting overlaps, and what does `count` return?

<details>
<summary>Answer</summary>

A window of 2 at the places 0, 1 and 2 reads `aa` every time: **3** with overlaps. `"aaaa".count("aa")` returns **2**: after the match at places 0 and 1 it resumes at place 2.

</details>

### 6. The two extremes

Find the longest common prefix of `interview`, `internet`, `interval` and `internal` by comparing only the first and last in dictionary order.

<details>
<summary>Answer</summary>

In dictionary order the four words are `internal`, `internet`, `interval`, `interview`. The first, `internal`, and the last, `interview`, agree for `inter` and then differ (`n` against `v`). The common prefix of all four is **`inter`**, 5 characters.

</details>

### 7. Fewest letters

For `aabbbcccc` (`a` twice, `b` three times, `c` four times) how many different letters can remain with 4 changes? With 5?

<details>
<summary>Answer</summary>

The counts in order are 2, 3, 4. With 4 changes: give up `a` (2), leaving 2 changes, and `b` needs 3, which is too many: **2** letters remain. With 5 changes: give up `a` (2) and then `b` (3), using all 5: **1** letter remains, `c`.

</details>

## Project: a text toolkit

1. Write `ascii_upper`, `ascii_lower`, `is_letter`, `is_digit` and `is_alnum` from character codes only. Test them against the built-in functions on every one of the 128 ASCII characters, and then find the characters where they disagree outside ASCII.
2. Write `reverse_in_place(chars)` for a list of characters with two pointers, and `reverse_words(text)` that does not use `split`. Test both on 500 random texts against slicing and `split`.
3. Write `is_palindrome(text)` with skipping pointers. Then write `longest_palindrome(text)` with centres, and a brute force, and compare them on random texts of 10 letters from an alphabet of 2 letters (where there are many palindromes).
4. Count the comparisons of both longest-palindrome methods on texts of 100, 200 and 400 equal letters, and on texts of different letters. How does each count grow when the text doubles?
5. Write `count_overlapping(text, word)` and `count_vowel_starts(text)`. Check the second against a version that lists every substring.
6. Write `common_prefix(words)` both ways, and test that they agree on random lists. Then find a list of paths where `os.path.commonprefix` and `os.path.commonpath` disagree.
7. Write `fewest_letters(text, changes)` and check it against a brute force that tries every set of letters to keep, for texts of 8 letters from an alphabet of 5.

## Interview questions

> [!interview] "Reverse a string in place."
> In Python and JavaScript strings are immutable, so I would say that, and then copy the characters into a list. Two pointers, `left` at 0 and `right` at n − 1: swap them and move both inward until they meet. It is n // 2 swaps, O(n) time, and the list is O(n) extra space because the language does not let me change the string. For a language with mutable character arrays, the same loop works on the array itself with O(1) extra space. If I could make a copy, slicing is one line.

> [!interview] "Why is building a string with `+=` in a loop slow, and what do you do instead?"
> Each concatenation makes a new string that copies everything so far, so adding one character n times copies 1 + 2 + … + n characters, which is quadratic in the general case; the Python FAQ says exactly this. I collect the pieces in a list and join them once at the end, which copies each character once. Some implementations optimise some patterns, so I do not rely on it.

> [!interview] "Find the longest palindromic substring."
> I start with every substring checked for a palindrome, which is O(n³), and then use the centres: a palindrome is symmetric about a character or about a gap, so there are 2n − 1 centres, and from each I grow outward while the two ends match. Each expansion takes at most n steps, so it is O(n²) time and O(1) space. I try both odd and even centres, and update the best only on a strictly longer palindrome so the first of equal ones is kept. There is a linear-time algorithm, Manacher's, but it is rarely what an interview wants written.

> [!interview] "How many substrings does a string of n characters have, and how would you count the ones that start with a vowel?"
> One for each pair of a start place and an end place, so n(n + 1) / 2 non-empty ones, counted by place, which means equal texts at different places count separately. A vowel at place i starts n − i of them, because the end can be any of the n − i places from i to the end. So I add n − i for every vowel in one pass. The total can be larger than 32 bits, so I would ask whether a modulo is wanted.

> [!interview] "Is the length of a string the number of characters?"
> Not always. Python counts Unicode code points, JavaScript counts UTF-16 code units, and the number of bytes depends on the encoding, usually UTF-8. A single emoji is 1 code point, 2 UTF-16 units and 4 bytes, and a letter with an accent can be one code point or two. For ASCII text they all agree. For text from people I would say which of the counts a limit means and use the library's functions for it.

## Quiz

1. In ASCII the capital `A` is code 65. What is the code of `a`, and what is the difference between the two?
   - A) 96: the bit worth 64 is on in `a`
   - B) 97: the bit worth 32 is on in `a`
   - C) 91: the bit worth 16 is on in `a`
   - D) 122: the bit worth 128 is on in `a`
2. Flipping the bit worth 32 of every character of `"a1Z"` turns the digit `1` (code 49) into what?
   - A) The letter `Q` (code 81)
   - B) Nothing: a digit has no bit worth 32
   - C) Code 17, a control code and not a printable character
   - D) The letter `a`
3. What are Python's `len("😀")` and JavaScript's `"😀".length`?
   - A) 1 and 1
   - B) 2 and 2
   - C) 4 and 4
   - D) 1 and 2
4. A loop adds one character at the front of a string 1,000 times, and each new string copies all the characters it holds. About how many characters are copied in all?
   - A) 1,000
   - B) 1,000,000
   - C) 500,500
   - D) 2,000
5. How many centres does the expand-around-centre method try for a text of 10 characters?
   - A) 10
   - B) 20
   - C) 19
   - D) 11
6. What does `"aaaa".count("aa")` return in Python, and how many times does `aa` occur if overlaps count?
   - A) 3 and 3
   - B) 2 and 2
   - C) 4 and 3
   - D) 2 and 3

<details>
<summary>Show Answer Key</summary>

1. **B**: The small letters start at 97, which is 65 + 32. 32 is `0010 0000`, the one bit that differs between a capital and the small letter.
2. **C**: 49 XOR 32 is 17. Only the letters should be changed; code 81 (`Q`) is what you get by adding 32, which is not what XOR does here.
3. **D**: Python counts code points: one. JavaScript counts UTF-16 units, and the smiling face is two of them. In UTF-8 it is 4 bytes.
4. **C**: 1 + 2 + ... + 1,000 = 500,500. Collecting the characters in a list and joining once copies 1,000. The Python FAQ says the general cost is quadratic.
5. **C**: 10 characters and the 9 gaps between them: 2n - 1. The characters give the palindromes of odd length and the gaps those of even length.
6. **D**: `count` never reuses a character: it finds `aa` at places 0 and 2. With overlaps the window finds it at places 0, 1 and 2.

</details>

For more practice, take the full quiz set [Strings: codes, reversal, palindromes and counting](/practice/quiz/strings-codes-reversal-palindromes-and-counting/) (16 questions).

## Glossary

- **Character code:** the number a character is stored as. In ASCII `A` is 65, `a` is 97 and `0` is 48.
- **ASCII:** a table of 128 codes (0 to 127): the control codes, the space, the digits, the capitals, the small letters and punctuation.
- **Unicode and code point:** Unicode gives every character a number, its code point, from 0 to 0x10FFFF; the first 128 are ASCII.
- **UTF-8 and UTF-16:** two ways to store code points as bytes. UTF-8 uses 1 to 4 bytes for each and UTF-16 uses one or two 16-bit units.
- **Combining accent:** a code point that attaches to the letter before it, so `e` followed by an accent looks like `é` and is two code points.
- **Immutable:** cannot be changed once made. Python and JavaScript strings are; an operation that looks like a change makes a new string.
- **Substring:** a run of consecutive characters, identified by its start and end place. A text of n characters has n(n + 1) / 2 non-empty ones.
- **Prefix:** a substring that starts at the beginning of the text.
- **Palindrome:** a text that reads the same backwards.
- **Centre (of a palindrome):** the character or the gap between two characters about which a palindrome is symmetric. A text of n characters has 2n − 1.
- **Expand around a centre:** compare the characters on either side of a centre and move outward while they are equal.
- **Case folding:** conversion to a form in which texts that differ only in case, or in case-like ways such as `ß` and `ss`, become equal.
- **Modulo:** the remainder; used to keep a count that could be huge within a fixed range.

## Practice problems for this lecture

These twelve are the day's problems, in the style of an online assessment, easiest first:

| Problem | Level | |
|---|---|---|
| Isalpha(): are all the characters letters? | Beginner | [Solve it now](/practice/code/isalpha/) |
| Isalnum(): are all the characters letters or digits? | Beginner | [Solve it now](/practice/code/isalnum/) |
| Tolower(): turn the capitals into small letters | Beginner | [Solve it now](/practice/code/tolower/) |
| Toupper(): turn the small letters into capitals | Beginner | [Solve it now](/practice/code/toupper/) |
| Simple Reverse: reverse a string | Beginner | [Solve it now](/practice/code/simple-reverse/) |
| Count Occurrences: how many times does `bob` occur, overlaps included? | Beginner | [Solve it now](/practice/code/count-occurrences/) |
| String operations: remove the capitals, hide the vowels, write it twice | Beginner | [Solve it now](/practice/code/string-operations/) |
| Reverse the String: reverse the order of the words | Beginner | [Solve it now](/practice/code/reverse-the-string/) |
| Amazing Subarrays: how many substrings start with a vowel? | Beginner | [Solve it now](/practice/code/amazing-subarrays/) |
| Change character: the fewest different letters after at most B changes | Beginner | [Solve it now](/practice/code/change-character/) |
| Longest Common Prefix: the longest start that every word shares | Beginner | [Solve it now](/practice/code/longest-common-prefix/) |
| Longest Palindromic Substring: the longest part that reads the same backwards | Intermediate | [Solve it now](/practice/code/longest-palindromic-substring/) |

Start with the four character problems, which are range tests, then the two reversals and the counts, and end with the common prefix and the palindrome. Related problems already on the site use the same moves: [Valid Palindrome](/practice/code/valid-palindrome/), [Valid Anagram](/practice/code/valid-anagram/), [Check Palindrome - II](/practice/code/check-palindrome-ii/), [Group Anagrams](/practice/code/group-anagrams/) and [Fix Quadratic String Building](/practice/code/fix-quadratic-string-building/).

Take the quiz set as well: [Strings: codes, reversal, palindromes and counting](/practice/quiz/strings-codes-reversal-palindromes-and-counting/) (16 questions).

## Go deeper on the site

- [Number Systems and Bit Manipulation](../../02-problem-solving-foundations-1/02-number-systems-and-bit-manipulation/README.md) and [Bit Manipulation 2](../../02-problem-solving-foundations-1/03-bit-manipulation-2/README.md): binary and XOR, the bit worth 32
- [Arrays and Dynamic Arrays](../../02-problem-solving-foundations-1/06-arrays-and-dynamic-arrays/README.md): swapping, copying and a list that grows
- [Introduction to Hashing](../03-introduction-to-hashing/README.md) and [More Problems on Hashing](../04-more-problems-on-hashing/README.md): the counts of letters, a window over a list and a made-up alphabet
- [Recursion 1](../06-recursion-1/README.md): the next lecture
- [Strings and text](../../../learn/00-python-refresher/01-strings-and-text/README.md) in the Python refresher: the syntax of the methods used here
- The [problem map](/practice/problem-map/#lecture-21): this lecture's place in the program

## Further reading & sources

- [ASCII](https://en.wikipedia.org/wiki/ASCII) (Wikipedia) - 128 code points stored in seven bits, the printable digits and letters, the 33 control characters, and the lower case that differs from the upper by a single bit.
- [Built-in types: str](https://docs.python.org/3/library/stdtypes.html#text-sequence-type-str) (Python documentation) - strings are immutable sequences of Unicode code points, there is no separate character type, and the exact rules of `isalpha`, `isalnum`, `upper`, `lower`, `casefold` and `count`.
- [Unicode HOWTO](https://docs.python.org/3/howto/unicode.html) (Python documentation) - code points from 0 to 0x10FFFF, strings of length 1 and 2 that print alike, and how code points become one to four bytes in UTF-8.
- [String: length](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String/length) (MDN) - `length` counts UTF-16 code units, so an emoji counts as 2 and `[...text]` counts it as 1.
- [String: toUpperCase()](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String/toUpperCase) (MDN) - the method returns a new string, since JavaScript strings are immutable.
- [Programming FAQ: concatenating many strings](https://docs.python.org/3/faq/programming.html#what-is-the-most-efficient-way-to-concatenate-many-strings-together) (Python documentation) - each concatenation creates a new object, the total cost is quadratic in general, and the recommended idiom is `str.join`.
- [Longest palindromic substring](https://en.wikipedia.org/wiki/Longest_palindromic_substring) (Wikipedia) - growing from each centre in O(n²), and Manacher's algorithm in linear time.
- [os.path.commonprefix](https://docs.python.org/3/library/os.path.html#os.path.commonprefix) (Python documentation) - the longest string prefix taken character by character, and why it can return an invalid path.
- [Field names](https://www.rfc-editor.org/rfc/rfc9110.html#name-field-names) (RFC 9110, section 5.1) - HTTP field names are case-insensitive.
- [Palindromic sequence](https://en.wikipedia.org/wiki/Palindromic_sequence) (Wikipedia) - in DNA a sequence is a palindrome when it equals its reverse complement, with the EcoRI site GAATTC as an example.

## Next

Previous: [More Problems on Hashing](../04-more-problems-on-hashing/README.md) · Next: [Recursion 1](../06-recursion-1/README.md) · Track overview: [Track: Problem Solving Foundations 2](../README.md)
