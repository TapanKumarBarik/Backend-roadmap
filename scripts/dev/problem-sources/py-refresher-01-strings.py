# Python Refresher, lesson 01 (Strings and text): three problems on split/join, slicing and f-string columns.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/py-refresher-01-strings.py
LECTURE = 'learn/00-python-refresher/01-strings-and-text/README.md'

PROBLEMS = [
P(
    slug='tidy-a-name', title='Tidy a Name', topic='strings-and-parsing', difficulty='beginner', module=LECTURE,
    description='Clean a messy name: collapse the spaces, trim the ends and capitalise each word, using split, join and slicing only.',
    related=[
        {'slug': 'mask-card-number', 'why': 'Another small text job done with slicing.'},
        {'slug': 'receipt-row', 'why': 'Puts cleaned text into fixed-width columns.'},
    ],
    statement=r'''Names typed into a form arrive messy. Write `tidy_name(raw)` which returns the name with:

- no spaces at the start or the end, and exactly **one space** between words,
- the first letter of each word in capitals and **the rest in small letters** (`"mARY"` becomes `"Mary"`).

Do not use `str.title()`: it capitalises the letter after an apostrophe (`"o'brien".title()` is `"O'Brien"`, but `"don't".title()` is `"Don'T"`). Capitalise the first letter of each *word* only, so `"don't"` becomes `"Don't"`.

`raw` may be empty or only spaces; the answer is then `""`.

**Examples**

```python
tidy_name("  mARY   jane watson ")    # 'Mary Jane Watson'
tidy_name("don't   PANIC")            # "Don't Panic"
tidy_name("   ")                      # ''
```''',
    starter=r'''def tidy_name(raw):
    """Return raw with single spaces and each word capitalised."""
    ...''',
    tests=r'''assert tidy_name("  mARY   jane watson ") == "Mary Jane Watson"
assert tidy_name("don't   PANIC") == "Don't Panic"
assert tidy_name("   ") == ""
assert tidy_name("") == ""
assert tidy_name("ada") == "Ada"
assert tidy_name("ADA LOVELACE") == "Ada Lovelace"
assert tidy_name("x") == "X"
assert tidy_name("\tmix\ted  tabs\n") == "Mix Ed Tabs"
assert tidy_name("o'brien   o'neil") == "O'brien O'neil"
assert tidy_name("a b c d") == "A B C D"''',
    solution=r'''def tidy_name(raw):
    words = raw.split()
    return " ".join(word[0].upper() + word[1:].lower() for word in words)''',
    explanation=r'''`raw.split()` with no argument splits on any run of whitespace and drops the empty pieces, so extra spaces, tabs and new lines vanish and an empty or blank text gives `[]`. For each word, `word[0].upper()` is the first letter in capitals and `word[1:].lower()` is the rest in small letters. `" ".join(...)` glues the words back with one space. An empty list joins to `""`, so the empty case needs no `if`.

Why not `title()`? It starts a new word after *any* character that is not a letter, so `"don't"` becomes `"Don'T"`.''',
    hints=[
        r'''`raw.split()` with no argument gives the words and throws away the extra spaces.''',
        r'''A word is cased by its first letter, `word[0]`, and the rest, `word[1:]`.''',
        r'''`" ".join(list_of_words)` puts exactly one space between the words.''',
    ],
),
P(
    slug='mask-card-number', title='Mask a Card Number', topic='strings-and-parsing', difficulty='beginner', module=LECTURE,
    description='Hide every digit of a card number except the last four, and keep the spaces and dashes where they are.',
    related=[
        {'slug': 'tidy-a-name', 'why': 'Another text clean-up with the string methods.'},
        {'slug': 'receipt-row', 'why': 'Another place where the text must keep its shape.'},
    ],
    statement=r'''A receipt may show only the last four digits of a card number. Write `mask_card(card)` which replaces every digit by `*` **except the last four digits**, and leaves every other character (spaces and dashes) exactly where it is.

- If there are four digits or fewer, nothing is masked.
- The text only holds digits, spaces and dashes.

**Examples**

```python
mask_card("1234567812345678")        # '************5678'
mask_card("1234-5678-1234-5678")     # '****-****-****-5678'
mask_card("12 34")                   # '12 34'
```''',
    starter=r'''def mask_card(card):
    """Return card with every digit but the last four replaced by '*'."""
    ...''',
    tests=r'''assert mask_card("1234567812345678") == "************5678"
assert mask_card("1234-5678-1234-5678") == "****-****-****-5678"
assert mask_card("1234 5678 9012 3456") == "**** **** **** 3456"
assert mask_card("12 34") == "12 34"
assert mask_card("1234") == "1234"
assert mask_card("12345") == "*2345"
assert mask_card("") == ""
assert mask_card("1-2-3-4-5") == "*-2-3-4-5"
assert mask_card("123456789012345") == "***********2345"
big = "9" * 5000
assert mask_card(big) == "*" * 4996 + "9999"''',
    solution=r'''def mask_card(card):
    digits = sum(1 for ch in card if ch.isdigit())
    keep_from = digits - 4
    out = []
    seen = 0
    for ch in card:
        if ch.isdigit():
            out.append(ch if seen >= keep_from else "*")
            seen += 1
        else:
            out.append(ch)
    return "".join(out)''',
    explanation=r'''Count the digits first, so you know which ones are the last four: the digit at position `seen` is kept when `seen >= digits - 4`. Walk through the text once. A digit is kept or replaced; any other character is copied. The pieces go into a list and are joined once, which is the way to build text in a loop.

A mistake to avoid: `card[-4:]` is the last four *characters*, and with dashes that is not the last four digits.''',
    hints=[
        r'''Count the digits first. Which positions (counting only digits) are the last four?''',
        r'''Go through the characters one at a time. A space or a dash is copied as it is.''',
        r'''Collect the pieces in a list and join them once at the end.''',
    ],
),
P(
    slug='receipt-row', title='Receipt Row', topic='strings-and-parsing', difficulty='beginner', module=LECTURE,
    description='Format one line of a receipt in fixed-width columns with an f-string: name left, price right with two decimals, quantity right.',
    related=[
        {'slug': 'tidy-a-name', 'why': 'Cleans the text that goes into the first column.'},
        {'slug': 'mask-card-number', 'why': 'Another text job that must keep its shape.'},
    ],
    statement=r'''Write `receipt_row(item, price, qty)` which returns one line of a receipt made of three columns, with no extra spaces at the end of the line:

- the item name, **left-aligned in 10 characters** (a longer name is cut to its first 10 characters),
- the price with **two decimals, right-aligned in 8 characters**,
- the quantity, **right-aligned in 4 characters**.

**Examples**

```python
receipt_row("Tea", 2.5, 3)  # 'Tea           2.50   3'
receipt_row("Coffee", 3.75, 12)  # 'Coffee        3.75  12'
receipt_row("Chocolate cake", 4, 1)  # 'Chocolate     4.00   1'
```

The three columns are 10, 8 and 4 characters wide, so each line is 22 characters long.''',
    starter=r'''def receipt_row(item, price, qty):
    """Return one receipt line: item (10, left), price (8, right, 2 decimals), qty (4, right)."""
    ...''',
    tests=r'''assert receipt_row("Tea", 2.5, 3) == "Tea" + " " * 7 + "    2.50" + "   3"
assert receipt_row("Coffee", 3.75, 12) == "Coffee" + " " * 4 + "    3.75" + "  12"
assert receipt_row("Chocolate cake", 4, 1) == "Chocolate " + "    4.00" + "   1"
assert receipt_row("", 0, 0) == " " * 10 + "    0.00" + "   0"
assert receipt_row("Water", 1, 1000) == "Water" + " " * 5 + "    1.00" + "1000"
assert receipt_row("A" * 10, 99999.999, 5) == "A" * 10 + "100000.00" + "   5"
assert len(receipt_row("x", 1, 1)) == 22
for name in ("x", "xy" * 4, "z" * 10, "long name here"):
    line = receipt_row(name, 1.5, 7)
    assert line[:10] == name[:10].ljust(10) and line[10:18] == "    1.50" and line[18:] == "   7", name''',
    solution=r'''def receipt_row(item, price, qty):
    return f"{item[:10]:<10}{price:>8.2f}{qty:>4}"''',
    explanation=r'''After the colon in an f-string you give the **alignment** and the **width**: `<10` left-aligns in 10 characters, `>8.2f` right-aligns a float with two decimals in 8, and `>4` right-aligns in 4. A name longer than 10 would push the other columns away, so cut it with the slice `item[:10]` first; a slice never raises, even for a short name.

The line has no space added after the last column, because `>4` pads on the left.''',
    hints=[
        r'''In an f-string, `{x:<10}` pads on the right and `{x:>8}` pads on the left.''',
        r'''`.2f` gives two decimals, so `{price:>8.2f}` is a width of 8 and two decimals.''',
        r'''Cut the name with `item[:10]` before you pad it. A slice never raises.''',
    ],
),
]
