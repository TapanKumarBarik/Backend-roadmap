# Module 01: Strings and Text

<!-- hero: strings -->
**Python Refresher · Lecture 2 of 9 · 25 minutes** · Prerequisites: [Module 00](../00-running-python-values-and-types/README.md), names, values and f-strings.

> [!sixty]
> 1. **A string is an ordered row of characters, and you can never change it.** Every character has a position (an *index*) from 0, or from -1 at the right-hand end. Every method (`upper`, `replace`, `strip`) gives back a **new** string and leaves the old one alone.
> 2. **A slice `s[start:stop]` takes a piece, and `stop` is not included.** `"Python"[0:2]` is `'Py'`, `"Python"[-3:]` is `'hon'`, and `"Python"[::-1]` is `'nohtyP'`. A slice that goes too far is forgiven; a single index that goes too far raises `IndexError`.
> 3. **`split` and `join` are opposites.** `"a b  c".split()` is `['a', 'b', 'c']` and `"-".join(['a', 'b'])` is `'a-b'`. `" ".join(text.split())` tidies the spaces in any text.
> 4. **An f-string controls the shape of the text.** `{name:<8}` left-aligns in 8, `{price:>8.2f}` right-aligns with two decimals, `{n:,}` adds thousands separators, `{x:.1%}` makes a percentage.
> 5. **Build text from many pieces by collecting them in a list and calling `"".join(pieces)` once.** `len` counts characters, not bytes, and text is compared by character code, so `"Zebra" < "apple"`.

## Roadmap

Almost every program you write handles text: names, lines of a file, a URL, a log message. This lesson is the toolbox for it. As in lesson 00, each topic goes **by hand** first, then the slow or wrong way (with what it costs), then **one change at a time**. Every example runs on the page: press **Run**, change a word, press **Run** again.

After this lesson you will be able to:

- pick out any character or piece of a string by its position, counting from either end
- clean up messy text with `strip`, `split`, `join` and `replace`
- explain why `name.upper()` on a line by itself changes nothing
- lay out a table of prices with f-string widths and alignment
- say why `len("🙂")` is 1 but its encoding is 4 bytes long

> [!key] A string is an **ordered** row of characters that is **never changed**. Ordered means each character has a position you can ask for. Never changed means every "change" makes a *new* string. Hold on to those two facts and indexing, slicing, methods, `join` and the "why did my loop get slow" question all follow from them.

## A puzzle: the name that did not change

A form hands your program a name, and you want it in capitals. A colleague writes this and says "it is a one-liner, it cannot go wrong":

```python
name = "asha"
name.upper()
print(name)
```

What does it print? Make your guess before you open the answer.

<details>
<summary>Answer</summary>

```text
asha
```

**`asha`.** A string cannot be changed, so `upper()` does not change `name`. It builds a **new** string, `'ASHA'`, and hands it back. On a line by itself that new string is thrown away. You must keep it: `name = name.upper()`. By the end of this lesson you will see why this is so, and why it makes strings safe to share.

</details>

## Making strings

### By hand

How many characters are in the text `It's "fine"`, and which quotes could you write it with? Work it out, then check.

<details>
<summary>Answer</summary>

There are 11 characters: `I`, `t`, `'`, `s`, a space, `"`, `f`, `i`, `n`, `e`, `"`. It holds both kinds of quote, so whichever kind you wrap it in, the other kind is fine inside, but the same kind needs a backslash: `'It\'s "fine"'`.

</details>

### Step 1: single or double quotes

Single and double quotes make the same string. Use whichever lets you avoid escaping:

```python
a = "It's easy"
b = 'She said "hello"'
print(a)
print(b)
print(len("It's \"fine\""))
```

```text
It's easy
She said "hello"
11
```

### Step 2: escape sequences, and raw strings

A backslash starts an **escape sequence**: `\n` is a new line, `\t` is a tab and `\\` is one backslash.

```python
print("A tab:\there, and a new line:\nthere")
```

```text
A tab:	here, and a new line:
there
```

For text with many backslashes, such as a Windows path, put an `r` in front to make a **raw string**, where backslashes mean nothing special:

```python
print("C:\\users\\new_folder")
print(r"C:\users\new_folder")
print(len(r"C:\users\new_folder"))
```

```text
C:\users\new_folder
C:\users\new_folder
19
```

Without the `r` you must double every backslash, because a single one starts an escape: `"C:\users"` is not even valid Python (`\u` begins a Unicode escape), and `"C:\new"` would put a new line in the path. Use `r"..."` for paths and patterns.

### Step 3: several lines, joining and repeating

Triple quotes make a string that can run over several lines. `+` joins strings, `*` repeats them and `in` asks "is this inside?":

```python
poem = """Roses are red,
Violets are blue."""
print(poem)
print(len(poem))
print("ab" + "cd", "ab" * 3, "-" * 10)
print("py" in "python", "PY" in "python")
```

```text
Roses are red,
Violets are blue.
32
abcd ababab ----------
True False
```

`len` counts the new line between the two lines too. The `in` test is case-sensitive.

## Positions: indexing and slicing

Each character has a position called an **index**, counted from 0 on the left and from -1 on the right:

```mermaid
flowchart LR
    I0["P<br/>0 / -6"] --- I1["y<br/>1 / -5"] --- I2["t<br/>2 / -4"] --- I3["h<br/>3 / -3"] --- I4["o<br/>4 / -2"] --- I5["n<br/>5 / -1"]
```

### By hand

For `word = "Python"`, what are `word[0]`, `word[5]`, `word[-1]`, `word[-2]` and `word[1:4]`?

<details>
<summary>Answer</summary>

```python
word = "Python"
print(word[0], word[5], word[-1], word[-2], word[1:4])
```

```text
P n n o yth
```

`word[0]` is the first character and `word[-1]` the last, which is the same as `word[5]` here. `word[1:4]` takes the positions 1, 2 and 3, and stops *before* 4.

</details>

### Step 1: one character

```python
word = "Python"
print(word[0])
print(word[-1])
print(len(word))
print(word[len(word) - 1])
```

```text
P
n
6
n
```

The last position is always `len(word) - 1`, and `-1` is a shorter way to say it.

### Step 2: a slice with a start and a stop

`word[start:stop]` gives the characters from `start` up to, but **not including**, `stop`:

```python
word = "Python"
print(word[0:2])
print(word[2:5])
print(word[2:])
print(word[:3])
```

```text
Py
tho
thon
Pyt
```

`[2:]` means "from 2 to the end", and `[:3]` means "from the start to before 3".

> [!model]
> Think of the numbers as pointing at the **gaps between** characters, not at the characters. `word[0:2]` runs from the gap before `P` to the gap after `y`. That is why "stop is not included", and why `word[:2] + word[2:]` always gives back the whole word.

### Step 3: from the end, and with a step

```python
word = "Python"
print(word[-3:])
print(word[::2])
print(word[::-1])
print(word[-1:-4:-1])
```

```text
hon
Pto
nohtyP
noh
```

A third number is the **step**. `[::2]` takes every second character, and `[::-1]` steps backwards through the whole string, which reverses it.

### Slices forgive, indexes do not

```python
word = "Python"
print(word[2:100])
print(repr(word[10:]))
```

```text
thon
''
```

```python
# raises
word = "Python"
print(word[10])
```

```text
IndexError: string index out of range
```

A slice that runs past the end gives a shorter result, or `''`, and never an error. A single position that does not exist raises `IndexError`.

## Strings never change

You cannot assign to a position:

```python
# raises
word = "Python"
word[0] = "J"
```

```text
TypeError: 'str' object does not support item assignment
```

To "change" a string, build a new one and give the same name to it:

```python
word = "Python"
word = "J" + word[1:]
print(word)
```

```text
Jython
```

This is the single most useful fact about strings, and it is also the answer to the puzzle: `name.upper()` made a new string and `name` still pointed at the old one.

```python
name = "asha"
name.upper()
print(name)
name = name.upper()
print(name)
```

```text
asha
ASHA
```

> [!pitfall]
> **A method returns a new string; it does not change the old one.** Writing `name.upper()` on a line by itself throws the result away. Almost every "my string method does nothing" bug is this.

## The methods you will actually use

A **method** is a function that belongs to a value, written `value.method()`. These are the ones worth knowing by heart:

| Method | What it does | Example | Result |
|--------|--------------|---------|--------|
| `lower()` / `upper()` | Change case | `"Hi".lower()` | `'hi'` |
| `title()` | Capitalise each word | `"ada lovelace".title()` | `'Ada Lovelace'` |
| `strip()` | Remove spaces at both ends | `"  hi  ".strip()` | `'hi'` |
| `split()` | Break into a list of words | `"a b  c".split()` | `['a', 'b', 'c']` |
| `split(",")` | Break at a separator | `"1,2,3".split(",")` | `['1', '2', '3']` |
| `",".join(list)` | Glue a list of strings together | `"-".join(["a", "b"])` | `'a-b'` |
| `replace(old, new)` | Replace every occurrence | `"aXbX".replace("X", "-")` | `'a-b-'` |
| `startswith(x)` / `endswith(x)` | Test the start or end | `"data.csv".endswith(".csv")` | `True` |
| `count(x)` | How many times | `"banana".count("a")` | `3` |
| `find(x)` | Position of the first match, or -1 | `"banana".find("n")` | `2` |

```python
text = "  Hello, World  "
print(text.strip())
print(text.strip().lower())
print(text.strip().replace("World", "Python"))
print("banana".count("a"), "banana".find("n"), "banana".find("z"))
print("data.csv".endswith(".csv"), "data.csv".startswith("report"))
```

```text
Hello, World
hello, world
Hello, Python
3 2 -1
True False
```

Notice that methods can be **chained**: `text.strip().lower()` strips first, then lowers the result.

### split and join

`split` and `join` are opposites, and together they solve a large share of text problems:

```python
date = "2024-05-17"
parts = date.split("-")
print(parts)
print("/".join(reversed(parts)))

sentence = "the quick  brown   fox"
print(sentence.split())
print(" ".join(sentence.split()))
```

```text
['2024', '05', '17']
17/05/2024
['the', 'quick', 'brown', 'fox']
the quick brown fox
```

`split()` with no argument splits on any run of whitespace and ignores extra spaces. That makes `" ".join(text.split())` the standard way to tidy spacing.

> [!tip]
> `split(" ")` and `split()` are **not** the same. `"a  b".split(" ")` is `['a', '', 'b']`, with an empty string where the two spaces were. `"a  b".split()` is `['a', 'b']`.

## f-strings, properly

You met f-strings in Module 00. After the colon you can control **width**, **alignment** and **number format**.

### By hand

How wide is the text `[{name:^9}]` for `name = "Tea"`, and where do the spaces go?

<details>
<summary>Answer</summary>

```python
name = "Tea"
print(f"[{name:^9}]")
```

```text
[   Tea   ]
```

The width is 9 inside the brackets, so 11 characters in all. `^` centres: `Tea` is 3 wide, which leaves 6 spaces, 3 on each side.

</details>

### Step 1: alignment

```python
name = "Tea"
print(f"[{name:<8}]")
print(f"[{name:>8}]")
print(f"[{name:^8}]")
```

```text
[Tea     ]
[     Tea]
[  Tea   ]
```

`<`, `>` and `^` align left, right and centre inside the width you give.

### Step 2: number formats

```python
price = 2.5
print(f"{price:.2f}")
print(f"{7:03d}")
print(f"{1234567.891:,.2f}")
print(f"{0.256:.1%}")
```

```text
2.50
007
1,234,567.89
25.6%
```

`.2f` is two decimals, `03d` pads a whole number with zeros to width 3, `,` adds thousands separators, and `%` multiplies by 100 and adds a percent sign.

### Step 3: a table

Put width, alignment and number format together and you have a neat table:

```python
rows = [("Tea", 2.5, 3), ("Coffee", 3.75, 2), ("Water", 1.0, 10)]
print(f"{'Item':<8}{'Price':>8}{'Qty':>5}")
for item, price, qty in rows:
    print(f"{item:<8}{price:>8.2f}{qty:>5}")
```

```text
Item       Price  Qty
Tea         2.50    3
Coffee      3.75    2
Water       1.00   10
```

(The `for` loop gets its own lesson, Module 04. For now read it as "do this once for each row".)

## Building a string from many pieces

If you have a list of pieces, join them once instead of adding them one at a time.

### The slow way, and what it costs

```python
words = ["alpha", "beta", "gamma"]
result = ""
for word in words:
    result = result + word + " "
print(result.strip())
```

```text
alpha beta gamma
```

It works. But each `result + ...` builds a **brand-new** string and copies everything that was in `result`, because strings never change. For 3 words that is nothing. For 100,000 words it copies the growing text 100,000 times.

### One change: collect, then join

```python
words = ["alpha", "beta", "gamma"]
print(", ".join(words))
print(" ".join(words))
```

```text
alpha, beta, gamma
alpha beta gamma
```

`join` works out the total size once and builds the result in a single pass. It is also shorter and clearer, so it is the habit to form: **collect the pieces in a list, join once**.

## Characters are numbers underneath

Every character has a numeric code. `ord` gives the code and `chr` goes back:

```python
print(ord("A"), ord("a"), chr(97))
print("apple" < "banana")
print("Zebra" < "apple")
print("Zebra".lower() < "apple".lower())
```

```text
65 97 a
True
True
False
```

Strings compare by those codes, character by character. Every capital letter has a smaller code than every lower-case letter, so `"Zebra"` sorts *before* `"apple"`. When you compare text from people, lower-case both sides first (or use `str.casefold` for international text).

## Which tool?

| You want to... | Use | Why |
|----------------|-----|-----|
| take one character | `s[i]`, `s[-1]` | an index; raises if it does not exist |
| take a piece | `s[a:b]`, `s[-3:]` | a slice; never raises |
| reverse | `s[::-1]` | a step of -1 |
| trim the ends | `s.strip()` | removes spaces, tabs and new lines at both ends |
| cut into words | `s.split()` | any run of whitespace, no empty pieces |
| cut at a separator | `s.split(",")` | keeps empty pieces |
| glue pieces | `sep.join(list)` | one pass, no repeated copying |
| swap text | `s.replace(a, b)` | every occurrence |
| test the start or end | `startswith`, `endswith` | clearer than a slice and a comparison |
| lay out a column | `f"{x:<10}"` | width and alignment in one place |
| compare ignoring case | `a.lower() == b.lower()` | codes differ for capitals |

## A recipe

For "clean this messy text before using it":

```mermaid
flowchart TD
    A["raw text"] --> B["strip() the ends"]
    B --> C["split() into words"]
    C --> D["fix each word:<br/>lower / upper / replace"]
    D --> E["join(' ') back together"]
    E --> F["clean text"]
```

```python
raw = "  mARY   jane watson "
words = raw.split()
fixed = [w.capitalize() for w in words]
print(" ".join(fixed))
```

```text
Mary Jane Watson
```

(The `[... for w in words]` part is a *list comprehension*, a short way to do something to every item. You will meet it in lesson 02; read it as "each word, capitalised".)

## Tricks and traps

```python
s = "héllo 🙂"
print(len(s), len(s.encode("utf-8")))
print("  a  b ".split(), "  a  b ".split(" "))
print("xxhixx".strip("x"), "abcba".lstrip("ba"))
print(repr("abc"[5:]), repr("abc"[-10:2]))
```

```text
7 11
['a', 'b'] ['', '', 'a', '', 'b', '']
hi cba
'' 'ab'
```

- `len` is the number of **characters** (code points). The UTF-8 encoding is longer because accents and emoji need several bytes. This matters for file sizes, network limits and database columns.
- `split()` with no argument splits on any run of whitespace and drops empties; `split(" ")` keeps an empty string for every extra space.
- `strip`, `lstrip` and `rstrip` take a **set of characters** to remove, not a prefix. Use `removeprefix` and `removesuffix` (Python 3.9 and later) to cut an exact piece.
- Out-of-range *slices* quietly give a shorter result; an out-of-range *index* raises `IndexError`.

```python
print("a" < "B", "a" < "b", sorted(["b", "A", "a"]))
print(sorted(["b", "A", "a"], key=str.lower))
```

```text
False True ['A', 'a', 'b']
['A', 'a', 'b']
```

> [!pitfall]
> **Forgetting the stop is excluded.** `word[0:2]` is two characters, not three. If a slice is one character short, add one to the stop.

> [!pitfall]
> **Comparing text with `is`.** Use `==` for text and numbers. `is` asks whether two names point at the very same object, which is a different question you will meet in Module 06.

> [!pitfall]
> **Thinking `input()` gives a number.** It always returns text, so `age = input()` followed by `age + 1` fails. Convert first: `age = int(input())`.

## Real-world examples

- **Cleaning a CSV or a form.** Every field arrives as text with stray spaces. `strip()`, `lower()` and `split(",")` are the first three lines of nearly every import script.
- **Log lines.** `line.split()` or `line.split(" - ")` cuts a log line into its fields, and `startswith("ERROR")` picks out the ones that matter.
- **File names and paths.** `name.endswith(".csv")`, `name.rsplit(".", 1)` and `removesuffix` decide what to do with a file without a regular expression.
- **Reports and receipts.** The `f"{item:<10}{price:>8.2f}"` form is how a console table, an invoice line or a status board gets its columns.

## Practice

Try each one before you open the answer.

### 1. By hand

What does each line print? `"ab" * 3`, `"Python"[1:4]`, `"Python"[-2:]`, `"a,b,,c".split(",")`, `"x".join("abc")`.

<details>
<summary>Answer</summary>

```python
print("ab" * 3)
print("Python"[1:4])
print("Python"[-2:])
print("a,b,,c".split(","))
print("x".join("abc"))
```

```text
ababab
yth
on
['a', 'b', '', 'c']
axbxc
```

`"abc"` is a sequence of the characters `a`, `b`, `c`, so `join` puts an `x` between them. `split(",")` keeps the empty piece between the two commas.

</details>

### 2. Tidy a name

Turn `"  mARY   jane watson "` into `"Mary Jane Watson"`.

<details>
<summary>Answer</summary>

```python
raw = "  mARY   jane watson "
print(" ".join(raw.split()).title())
```

```text
Mary Jane Watson
```

`split()` drops the extra spaces, `join` puts back one space between words, and `title()` capitalises each word.

</details>

### 3. Palindrome

A palindrome reads the same forwards and backwards. Decide whether `"A man a plan a canal Panama"` is one, ignoring case and spaces.

<details>
<summary>Answer</summary>

```python
sentence = "A man a plan a canal Panama"
letters = sentence.replace(" ", "").lower()
print(letters == letters[::-1])
```

```text
True
```

Remove the spaces, lower-case everything, and compare the text with its own reverse (`[::-1]`).

</details>

### 4. Count the vowels

How many vowels (`aeiou`) are in `"Programming is fun"`?

<details>
<summary>Answer</summary>

```python
text = "Programming is fun".lower()
total = 0
for vowel in "aeiou":
    total = total + text.count(vowel)
print(total)
```

```text
5
```

Count each vowel with `count` and add them up. (Loops are Module 04.)

</details>

### 5. Mask a card number

Show only the last four digits of `"1234567812345678"`, with `*` for the rest.

<details>
<summary>Answer</summary>

```python
card = "1234567812345678"
print("*" * (len(card) - 4) + card[-4:])
```

```text
************5678
```

</details>

### 6. Find the bug

This should print `Hello`, but it prints `hello`. What is wrong?

```python
greeting = "hello"
greeting.capitalize()
print(greeting)
```

<details>
<summary>Answer</summary>

`capitalize()` returned a new string and nothing kept it. Point the name at the result:

```python
greeting = "hello"
greeting = greeting.capitalize()
print(greeting)
```

```text
Hello
```

</details>

### 7. A column that does not line up

Print the three prices `3.5`, `120.25` and `7` right-aligned in a column 8 wide with two decimals.

<details>
<summary>Answer</summary>

```python
for price in (3.5, 120.25, 7):
    print(f"{price:>8.2f}")
```

```text
    3.50
  120.25
    7.00
```

`>8.2f` is "right-align, width 8, two decimals". The points line up because every number has two decimals.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Tidy a Name](/practice/code/tidy-a-name/):** one space between words and the first letter of each word in capitals, without `title()`.
- **[Mask a Card Number](/practice/code/mask-card-number/):** show only the last four digits, and keep the dashes where they are.
- **[Receipt Row](/practice/code/receipt-row/):** one line of a receipt in three columns, with f-string widths.

## Project: a word report

Write a program that takes a paragraph of text and prints:

1. the number of words and the number of characters (without spaces),
2. the longest word,
3. the five most common letters, as a table with each letter left-aligned, its count right-aligned and a percentage of all letters with one decimal (`{x:.1%}`),
4. the paragraph again with every word capitalised and one space between words.

A challenge: ignore case and punctuation when counting, and print the table's widest column no wider than it needs to be.

## Mini interview Q&A

> [!interview] "Are strings mutable? What does that imply?"
> No. Every "modification" (`upper`, `replace`, `+`) returns a **new** string. They are therefore hashable (usable as dict keys) and safe to share, but building a big string with `+=` in a loop copies repeatedly. Collect the pieces in a list and `"".join(pieces)` once.

> [!interview] "How do slices work, and what does `s[::-1]` do?"
> `s[start:stop:step]`: `start` is included, `stop` is excluded, both default to the ends, and negative numbers count from the end. `s[::-1]` is a step of -1 over the whole string, so it reverses it (as a copy).

> [!interview] "f-string, `format()` or `%`?"
> f-strings: clearest and fastest, and they accept expressions and format specs (`{x:.2f}`, `{n:,}`). `str.format` helps when the template is stored separately from the values. `%` is legacy. For logging, pass arguments to the logger instead of pre-formatting.

> [!interview] "How do you check whether a string is a palindrome, ignoring case and punctuation?"
> Normalise first, then compare with the reverse: `clean = "".join(c.lower() for c in s if c.isalnum())` and `clean == clean[::-1]`. Mention the cost: O(n) time and O(n) extra space; a two-pointer loop avoids the copy.

> [!interview] "What is the difference between `str` and `bytes`?"
> `str` is text (Unicode code points); `bytes` is raw 8-bit data. Convert with `.encode("utf-8")` and `.decode("utf-8")`. Always pass an explicit encoding when opening text files, because the default depends on the machine.

## Quiz

1. What is `"Python"[1:4]`?
   - A) `'Pyt'`
   - B) `'yth'`
   - C) `'ytho'`
   - D) `'ython'`
2. After `name = "asha"` and `name.upper()`, what is `name`?
   - A) `'ASHA'`
   - B) `'Asha'`
   - C) `'asha'`
   - D) It raises an error
3. What does `"a  b".split(" ")` give?
   - A) `['a', 'b']`
   - B) `['a', '', 'b']`
   - C) `['a  b']`
   - D) `['a', ' ', 'b']`
4. How should you build one text from 100,000 small pieces?
   - A) `text += piece` in a loop
   - B) Collect the pieces in a list and call `"".join(...)` once
   - C) Use `*` to repeat them
   - D) `text.replace(...)`
5. What does `f"{7:03d}"` give?
   - A) `'7'`
   - B) `'7  '`
   - C) `'007'`
   - D) `'0.7'`
6. What does `"abc"[5:]` give?
   - A) `IndexError`
   - B) `None`
   - C) `''`
   - D) `'c'`
7. Why does `"Zebra" < "apple"` give `True`?
   - A) `Z` comes after `a`
   - B) Capital letters have smaller character codes than small letters
   - C) `Zebra` is shorter
   - D) Strings compare by length
8. What is `len("🙂")`?
   - A) 4
   - B) 2
   - C) 1
   - D) 0

<details>
<summary>Show Answer Key</summary>

1. **B**: positions 1, 2 and 3; the stop is excluded.
2. **C**: `upper()` made a new string and nothing kept it.
3. **B**: `split(" ")` keeps an empty piece for the extra space.
4. **B**: collect, then `join` once.
5. **C**: pad a whole number with zeros to width 3.
6. **C**: a slice past the end is forgiven.
7. **B**: character codes: every capital is smaller than every small letter.
8. **C**: one character (one code point), although its UTF-8 encoding is 4 bytes.

</details>

For more practice, take the full quiz set [Strings and text](/practice/quiz/python-strings-and-text/) (16 questions).

## Glossary

- **String (`str`):** an ordered row of characters that never changes.
- **Index:** the position of a character, from 0 on the left or from -1 on the right.
- **Slice:** a piece of a string, `s[start:stop:step]`, with `stop` not included.
- **Method:** a function that belongs to a value, such as `s.upper()`.
- **Immutable:** cannot be changed after it is made.
- **Escape sequence:** a backslash and a letter that stands for one character, such as `\n`.
- **Raw string:** a string with an `r` in front where backslashes mean nothing special.
- **Code point:** the number that stands for a character; `ord("A")` is 65.
- **Encoding:** the rule that turns characters into bytes, such as UTF-8.

## Cheat sheet

```text
Index / slice   s[0] s[-1] s[a:b] s[::2] s[::-1]      slices never raise, indexes do
Immutable       every method returns a NEW string      join pieces: "".join(list)
Everyday        upper lower strip split join replace find startswith endswith in
Exact cuts      removeprefix / removesuffix            strip(chars) removes a SET of chars
split()         any whitespace run, no empties         split(" ") keeps empties
f-string        f"{x:.2f}" f"{n:,}" f"{x!r}" f"{a+b}" f"{name:>10}"
Unicode         len = characters, not bytes            .encode("utf-8") / .decode("utf-8")
Sort text       sorted(words, key=str.lower)           capitals sort before lowercase
```

## Check yourself

> [!check]
> - I can say which character `word[-1]` and which piece `word[1:3]` give
> - I can explain why `name.upper()` alone does not change `name`
> - I can turn `"a, b, c"` into a list and back into a string
> - I can format a price with two decimals and a right-aligned column
> - I know that strings are compared by character code, so case matters

## Go deeper on the site

- [Lists, tuples and sets](../02-lists-tuples-and-sets/README.md): the next lesson; a string is a sequence just like a list
- [Names, references and mutability](../06-names-references-and-mutability/README.md): why `is` and `==` are different questions
- [Python refresher: topic guide](../README.md): the nine lessons together

## Further reading and sources

- [The Python Tutorial: Text](https://docs.python.org/3/tutorial/introduction.html#text) - strings, indexing and slicing from the language's own tutorial.
- [Text Sequence Type: string methods](https://docs.python.org/3/library/stdtypes.html#string-methods) - every string method, with exact behaviour.
- [Format specification mini-language](https://docs.python.org/3/library/string.html#format-specification-mini-language) - the full list of what can follow the colon in an f-string.
- [Unicode HOWTO](https://docs.python.org/3/howto/unicode.html) - characters, code points and encodings, explained by the Python docs.

## Next

Next: [Lists, tuples and sets](../02-lists-tuples-and-sets/README.md).
