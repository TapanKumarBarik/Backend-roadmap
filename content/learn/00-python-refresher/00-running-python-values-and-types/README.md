# Module 00: Running Python, Values and Types

<!-- hero: python -->
**Python Refresher · Lecture 1 of 9 · 25 minutes** · Prerequisites: none. If you have written code in any language, this will feel familiar.

> [!sixty]
> 1. **A Python program is a list of instructions run from top to bottom.** Each one either **gives a name to a value** (`age = 30`) or **does something with values** (`print(age + 1)`). The `=` means "let this name be that value", not "equals".
> 2. **A name can refer to different values.** In `x = 5`, `x` refers to a whole number. After `x = "five"`, it refers to text. `type(x)` shows the type of the value `x` refers to now.
> 3. **`/` always gives a float, `//` rounds down, `%` is what is left over.** They fit together: `a == (a // b) * b + a % b`. 4000 seconds is `4000 // 3600 = 1` hour and `4000 % 3600 = 400` seconds more.
> 4. **Some decimal numbers are approximate in Python.** A `float` may store a value slightly above or below the decimal you wrote. Check approximate results with `math.isclose`; use whole cents or `Decimal` for money.
> 5. **Put values into text with an f-string** (`f"{price:.2f}"`), and know what counts as false: `0`, `""`, `[]`, `None`. Test for `None` with `is None`, never with `== None`.

## Roadmap

This first lesson reviews how to run a short Python program and work with numbers, text, `True`, `False` and `None`. You will see how a name refers to a value, then try division, rounding and a few surprising results. Work through each example before pressing **Run**, then change a value and run it again.

After this lesson you will be able to:

- run Python three ways, and say what each is for
- say what `age = 30` does, and what type a value has
- split a number with `//` and `%`, and say why `-7 // 2` is `-4`
- explain `0.1 + 0.2`, and store money without losing a cent
- put values into text with an f-string, and say which values are false

> [!key] `x = 5` lets you use the name `x` for the integer value `5`. `x = "five"` makes the same name refer to a string instead. The value determines what operations work: you can add numbers, but `"five" + 5` raises an error. Later sections explain division, decimal approximations and values that count as false.

## A puzzle: the missing cent

A shop sells a notebook for **4.35** dollars. The till program turns the price into whole cents like this:

```python
price = 4.35
cents = int(price * 100)
```

What is `cents`? Make your guess before you open the answer.

<details>
<summary>Answer</summary>

**434 cents.** Follow the conversion one step at a time:

1. The price is written as `4.35`, but a Python `float` stores a nearby binary value, slightly below 4.35.
2. Multiplying that stored value by 100 gives `434.99999999999994` cents. That is extremely close to 435, but still **less** than 435.
3. `int(...)` drops the fractional part of a positive number. It turns `434.99999999999994` into **434**, rather than rounding it to 435.

The notebook still costs $4.35. The cent went missing when the program converted an approximate `float` to an integer. For money, keep **435 whole cents** from the start, or read `"4.35"` as a `Decimal`. The examples below show both approaches.

</details>

## Three ways to run Python

| Where | How | When to use it |
|-------|-----|----------------|
| **In this page** | Press **Run** under any example. | Learning. Nothing to install, and you can edit the code and run it again. |
| **The interactive prompt** | Type `python` in a terminal. You get a `>>>` prompt; type a line and press Enter to see the result at once. | Trying a small idea without making a file. |
| **A file** | Save code as `hello.py`, then run `python hello.py` in a terminal. | Real programs. This is how every program you ship is run. |

The first program everyone writes:

```python
print("Hello, world")
```

```text
Hello, world
```

`print` is a **function**: you give it something in parentheses and it does something with it. Here it writes the text to the screen. The quotes tell Python that `Hello, world` is text and not an instruction.

> [!tip]
> Every example in this track is a complete program. Press Run, then change a number or a word and press Run again. Changing things and watching what happens teaches faster than reading.

## Names and values

A **value** is a piece of data: the number `30`, the text `"Asha"`. A **variable** is a name you give to a value so you can use it later. The picture to keep in your head is a **tag tied to a value**, not a box that holds it: the name points at the value.

### By hand

Work out what each line leaves behind, then check:

```text
score = 10
score = score + 5
```

<details>
<summary>Answer</summary>

After the first line `score` points at **10**. In the second line the **right side is worked out first** (10 + 5 = 15), and only then is the name `score` pointed at the result. So `score` is **15**, and nothing is left pointing at the 10.

</details>

### Step 1: a value, with no name

```python
print(30 + 1)
print(30 + 1)
```

```text
31
31
```

It works, but 30 has no name and appears twice. If it changes you must find every one.

### Step 2: give it a name

```python
name = "Asha"
age = 30
print(name)
print(age + 1)
```

```text
Asha
31
```

The `=` does **not** mean "equals". It means "give this name to this value". Read `age = 30` as "let `age` be 30".

### Step 3: point a name somewhere else

```python
score = 10
score = score + 5
print(score)
```

```text
15
```

The right side is worked out first, then the name is pointed at the result.

**Rules for names:** letters, digits and underscores, never starting with a digit, and case matters (`Score` and `score` are different names). The convention, from [PEP 8](https://peps.python.org/pep-0008/), is `lower_case_with_underscores`, such as `total_price`. Pick names that say what the value is.

## The types you will use every day

Every value has a **type**, which says what kind of thing it is and what you can do with it. The built-in function `type` tells you:

```python
print(type(42))
print(type(3.14))
print(type("hello"))
print(type(True))
print(type(None))
```

```text
<class 'int'>
<class 'float'>
<class 'str'>
<class 'bool'>
<class 'NoneType'>
```

| Type | Name | Example | Used for |
|------|------|---------|----------|
| `int` | integer | `42`, `-7`, `1_000_000` | Whole numbers of any size |
| `float` | floating-point | `3.14`, `2.0`, `1e-6` | Numbers with a fractional part |
| `str` | string | `"hello"`, `'hi'` | Text |
| `bool` | boolean | `True`, `False` | Yes or no answers |
| `NoneType` | none | `None` | "There is no value here" |

Python determines the type of a value when the program runs. A name refers to a value; it does not have a fixed runtime type. For example, after `x = 5`, `type(x)` is `int`. After `x = "five"`, `type(x)` is `str`. Reusing one name for unrelated kinds of values is allowed, but can make a program harder to follow.

### By hand

What is the type of each of these? `7`, `7.0`, `"7"`, `7 > 3`, `None`.

<details>
<summary>Answer</summary>

`int`, `float`, `str`, `bool` and `NoneType`. The three sevens look alike and are three different things: you can add 7 and 7.0, but `"7" + 7` is an error.

</details>

## Numbers: splitting 4000 seconds

The task: turn **4000 seconds** into hours, minutes and seconds, so the answer reads `1h 6m 40s`.

### By hand

How many whole hours are in 4000 seconds, and how many seconds are left? Then how many whole minutes are in what is left?

<details>
<summary>Answer</summary>

An hour is 3600 seconds, so there is **1** hour and 4000 − 3600 = 400 seconds are left. In 400 seconds there are **6** whole minutes (360 seconds) and 40 seconds are left. The answer is 1h 6m 40s.

</details>

### Step 1: take it away, one unit at a time

Follow the by-hand method literally: keep subtracting a minute while there is a whole minute left, and count.

```python
total = 4000
hours = 0
while total >= 3600:
    total = total - 3600
    hours = hours + 1
minutes = 0
steps = 0
while total >= 60:
    total = total - 60
    minutes = minutes + 1
    steps = steps + 1
print(f"{hours}h {minutes}m {total}s after {steps + hours} subtractions")
```

```text
1h 6m 40s after 7 subtractions
```

Right answer, but it needs a loop, and for a number of seconds that is a **billion** it would loop a long time. We can do each in one step.

### Step 2: divide, and keep the remainder

Python has an operator for each of the two things the loops were finding:

```python
print(7 + 2)
print(7 - 2)
print(7 * 2)
print(7 / 2)
print(7 // 2)
print(7 % 2)
print(2 ** 10)
```

```text
9
5
14
3.5
3
1
1024
```

Two of these deserve a moment:

- **`/` always gives a float**, even when the answer is whole: `8 / 2` is `4.0`, not `4`.
- **`//` is floor division**: it divides and throws away the fraction. **`%` is the remainder** that was thrown away. Together they split a number into whole parts and what is left over: `7 // 2` is 3 and `7 % 2` is 1, because 7 is 3 twos with 1 left. They always fit together: `a == (a // b) * b + a % b`.

### Step 3: the whole conversion

```python
total = 4000
hours = total // 3600
minutes = (total % 3600) // 60
seconds = total % 60
print(f"{hours}h {minutes}m {seconds}s")
```

```text
1h 6m 40s
```

Three lines, whatever the size of the number. Take the whole hours first, then work with what is left over: `total % 3600` is the seconds after the hours, and dividing that by 60 gives whole minutes.

### The trap: negative numbers

`//` rounds **down**, which is towards minus infinity, and `int()` cuts the fraction **off**, which is towards zero:

```python
print(-7 // 2, -7 % 2)
print(int(-3.5), int(3.9))
print(round(2.5), round(3.5), round(4.5))
```

```text
-4 1
-3 3
2 4 4
```

`-7 // 2` is `-4`, and `-7 % 2` is `1`, so the rule `a == (a // b) * b + a % b` still holds: `(-4) * 2 + 1 = -7`. `round` rounds exact halves to the nearest **even** number, on purpose, so repeated rounding does not drift upwards.

## Floats: the missing cent

Back to the puzzle. Computers store floats in binary, and most decimal fractions cannot be written exactly in binary, just as 1/3 cannot be written exactly in decimal.

### By hand

Is `0.1 + 0.2` equal to `0.3`? Answer from what you know about 1/3 before you run it.

<details>
<summary>Answer</summary>

On paper, yes. In a computer, **no**: 0.1 and 0.2 are each stored as the nearest binary fraction, the two small errors add up, and the sum is a hair away from the stored 0.3.

</details>

### Step 1: the float answer

```python
price = 4.35
print(f"{price:.17f}")
print(price * 100)
print(int(price * 100))
print(0.1 + 0.2)
print(0.1 + 0.2 == 0.3)
```

```text
4.34999999999999964
434.99999999999994
434
0.30000000000000004
False
```

The first line prints `price` to 17 places so you can see that the stored value is slightly below 4.35. That small approximation becomes visible after multiplication. `int` then discards the fraction, so a result just under 435 becomes 434. Other languages that use binary floating-point numbers face the same issue.

### Step 2: round the approximate result

```python
price = 4.35
print(round(price * 100))
print(round(0.1 + 0.2, 2))
print(1.005 * 100)
print(round(1.005 * 100))
```

```text
435
0.3
100.49999999999999
100
```

`round(price * 100)` gives the intended 435 **in this example**. The last two lines show the limit: $1.005 is exactly halfway between 100 and 101 cents in decimal arithmetic, but the float calculation lands just below 100.5 and `round` returns 100. For a half-cent, a money program must specify whether to round up, to even, or another way. Start with exact cents or decimal values instead of using `round(float_price * 100)` as a general money rule.

### Step 3: whole cents, or `Decimal`

Keep money as **whole cents in an `int`**, which is exact, or use the `decimal` module, which does decimal arithmetic the way you do on paper. Build a `Decimal` from a **string**: `Decimal(4.35)` would copy the float's error.

```python
import math
from decimal import Decimal

cents = 435
print(cents * 3, "cents, which is", cents * 3 / 100, "dollars")
print(Decimal("4.35") * 100)
print(Decimal("0.1") + Decimal("0.2") == Decimal("0.3"))
print(math.isclose(0.1 + 0.2, 0.3))
```

```text
1305 cents, which is 13.05 dollars
435.00
True
True
```

The multiplication of `cents` stays in whole cents; `/ 100` in the `print` line is only for showing a dollar figure. Keep later money calculations in cents or `Decimal`, too. Use `math.isclose` when comparing approximate measurements, with a tolerance appropriate to the task. It does not make floats suitable for money. Build a `Decimal` from text so it does not inherit a float's approximation.

### Converting between types

```python
print(int("42") + 1)
print(float("3.5") * 2)
print(str(42) + "!")
print(int(3.9))
print(round(3.14159, 2))
```

```text
43
7.0
42!
3
3.14
```

`int(3.9)` is 3: converting to `int` cuts the fraction off, it does not round. A few other helpful built-ins: `abs(-5)` is 5, `max(3, 9, 4)` is 9, `min(3, 9, 4)` is 3.

## Text, and putting values into it

Text goes in quotes, single or double (they are the same; pick one and be consistent). To build a sentence out of values, use an **f-string**: put an `f` before the opening quote and write values inside curly braces.

```python
name = "Asha"
age = 30
price = 19.987
print(f"{name} is {age} years old")
print(f"The price is {price:.2f}")
print(f"Population: {8_100_000_000:,}")
print(f"{age + 1} next year")
```

```text
Asha is 30 years old
The price is 19.99
Population: 8,100,000,000
31 next year
```

Whatever is inside `{}` is worked out first, so you can put calculations there. After a colon you can say how to show the value: `.2f` means "two digits after the decimal point" and `,` adds thousands separators. You will meet more of these in the next lesson.

## True, False and None

A comparison produces a `bool`:

```python
age = 30
print(age > 18)
print(age == 30)
print(age != 30)
print(age > 18 and age < 65)
print(not age > 18)
```

```text
True
True
False
True
False
```

`==` asks "are these equal?", `!=` asks "are these different?". Combine yes/no answers with `and` (both must be true), `or` (at least one) and `not` (flip it).

### What counts as false

Anything can be asked "true or false?". The values below are **false**; everything else is true, including the text `"0"`:

```python
print(bool(0), bool(0.0), bool(""), bool([]), bool(None))
print(bool("0"), bool("False"), bool(-1), bool([0]))
print(True + True, isinstance(True, int))
```

```text
False False False False False
True True True True
2 True
```

`True + True` is `2` because Python's `bool` is a subclass of `int`; `True` acts like `1` in this arithmetic example. In ordinary code, use `True` and `False` for yes-or-no questions. Only *empty* text is false: `"0"` contains a character, so it counts as true.

### None

`None` is Python's way of saying "nothing here". It is what you get when something has no answer, such as a function that never returns anything. Test for it with `is None`, not `== 0` or `== ""`, because `0` and `""` can be real answers:

```python
middle_name = None
print(middle_name is None)
print(middle_name is not None)
print(0 is None, "" is None)
```

```text
<your code>:4: SyntaxWarning: "is" with 'int' literal. Did you mean "=="?
<your code>:4: SyntaxWarning: "is" with 'str' literal. Did you mean "=="?
True
False
False False
```

## Comments

Everything after a `#` on a line is ignored by Python. Use comments to say **why**, not to repeat **what** the code already says.

```python
# Prices are stored in cents to avoid float rounding.
price_in_cents = 1999
print(price_in_cents / 100)
```

```text
19.99
```

## Which tool?

| You want | Use | Watch out for |
|----------|-----|---------------|
| a whole number from a division | `//` | rounds **down**: `-7 // 2` is `-4` |
| the remainder, or "every nth", or a clock | `%` | `a % b` takes the sign of `b` |
| a decimal result | `/` | always a `float`, even for `8 / 2` |
| money | whole cents in an `int`, or `Decimal("4.35")` | converting a `float` with `int` can drop a cent |
| comparing approximate floats | `math.isclose(a, b)` | choose a tolerance that fits the problem |
| text with values in it | an f-string: `f"{x:.2f}"` | `"Total: " + 5` is a `TypeError` |
| "no value" | `None`, tested with `is None` | `0` and `""` are false but are not `None` |

## A recipe

1. **Say what each value is**: a count, an amount of money, a name, a yes or no.
2. **Pick the type from that**: `int` for counts and cents, `str` for names, `bool` for answers, `None` for "not known yet".
3. **Name it for what it is**, in `lower_case_with_underscores`.
4. **Do the arithmetic on exact values** (`int`), and convert to `float` or text only to show it.
5. **Predict the output before you press Run**, then compare.
6. **Check the edges**: zero, a negative number, an empty text, `None`.

```mermaid
flowchart TD
  V["A value"] --> T{"What is it?"}
  T -->|"a count, or cents"| I["int: exact, any size"]
  T -->|"a measurement"| F["float: an approximation,<br>compare with math.isclose"]
  T -->|"money"| D["whole cents, or Decimal from text"]
  T -->|"text"| S["str: build it with an f-string"]
  T -->|"yes or no"| B["bool: and, or, not"]
  T -->|"nothing yet"| N["None: test with is None"]
```
Figure: choosing a type for a value.

## Tricks and traps

> [!pitfall]
> **Using `=` where you meant `==`.** `age = 30` gives `age` a value. `age == 30` asks a question. Python stops you if you write `if age = 30:`, but it will not stop a slip in other places.

> [!pitfall]
> **Adding text and a number.** Python will not guess what you meant:

```python
# raises
print("Total: " + 5)
```

```text
TypeError: can only concatenate str (not "int") to str
```

Use an f-string instead, `f"Total: {5}"`, or convert first with `str(5)`.

> [!pitfall]
> **Using a built-in name as your own variable.** Names such as `list`, `str`, `max`, `sum` and `type` are built in. If you write `list = [1, 2, 3]`, you have hidden Python's `list` for the rest of the program:

```python
# raises
list = [1, 2, 3]
print(list("abc"))
```

```text
TypeError: 'list' object is not callable
```

If you ever see "object is not callable" on a name you did not expect, look for a variable that has the same name as a built-in.

## Real-world examples

- **Money in a payments system.** Stripe and most banks keep amounts as whole minor units (cents, paise) in an integer, and convert to dollars only to show them, for exactly the reason of the puzzle.
- **Timestamps and clocks.** A video player turns a number of seconds into `1:06:40` with `//` and `%`, the same three lines as above.
- **Every "falsy" bug in a code review.** `if not name:` treats `""` and `None` the same, and `if not count:` treats `0` and `None` the same. Sometimes that is what you want, and sometimes it hides a real zero.
- **Config and input.** Text that arrives from a file or a form is always `str`: `"42"` is not `42` until you convert it with `int("42")`.

## Practice

Try each one before you open the answer.

### 1. By hand

What does each line print? `print(10 / 4)`, `print(10 // 4)`, `print(10 % 4)`, `print(2 ** 3 ** 2)`, `print("5" * 3)`.

<details>
<summary>Answer</summary>

```python
print(10 / 4)
print(10 // 4)
print(10 % 4)
print(2 ** 3 ** 2)
print("5" * 3)
```

```text
2.5
2
2
512
555
```

`10 / 4` is 2.5 and `10 // 4` is 2. `2 ** 3 ** 2` is `2 ** 9`, because `**` works right to left. And `"5" * 3` repeats the text three times, which is a different thing from multiplying numbers.

</details>

### 2. Fahrenheit to Celsius

Convert 100 degrees Fahrenheit to Celsius with the formula `(F - 32) * 5 / 9`, and print it with one digit after the decimal point.

<details>
<summary>Answer</summary>

```python
fahrenheit = 100
celsius = (fahrenheit - 32) * 5 / 9
print(f"{fahrenheit} F is {celsius:.1f} C")
```

```text
100 F is 37.8 C
```

</details>

### 3. Seconds to hours, minutes and seconds

Turn 100,000 seconds into days, hours, minutes and seconds. Use `//` and `%`.

<details>
<summary>Answer</summary>

```python
total = 100000
days = total // 86400
hours = (total % 86400) // 3600
minutes = (total % 3600) // 60
seconds = total % 60
print(f"{days}d {hours}h {minutes}m {seconds}s")
```

```text
1d 3h 46m 40s
```

The same idea one more time: take the biggest unit first, then work with what is left.

</details>

### 4. The missing cent, fixed

Make the notebook's price into cents correctly in two different ways, and print both.

<details>
<summary>Answer</summary>

```python
from decimal import Decimal

print(round(4.35 * 100))
print(int(Decimal("4.35") * 100))
```

```text
435
435
```

`round` hides the error and `Decimal` built from text has none. Better still is never to turn a price into cents at all: **store** it as `435` from the start.

</details>

### 5. Truthiness

Which of these print `True`? `bool("")`, `bool(" ")`, `bool(0.0)`, `bool([0])`, `bool(None)`.

<details>
<summary>Answer</summary>

```python
print(bool(""), bool(" "), bool(0.0), bool([0]), bool(None))
```

```text
False True False True False
```

`" "` is text with a space in it, and `[0]` is a list with one item in it, so both are true. The empty text, the zero and `None` are false.

</details>

### 6. Types

What is `type(3 / 1)`, `type(3 // 1)`, and `type(3 > 1)`?

<details>
<summary>Answer</summary>

```python
print(type(3 / 1))
print(type(3 // 1))
print(type(3 > 1))
```

```text
<class 'float'>
<class 'int'>
<class 'bool'>
```

`/` always gives a `float`, `//` on two `int`s gives an `int`, and a comparison gives a `bool`.

</details>

### 7. Find the bug

This should print the average of 4 and 7, which is 5.5, but it prints something else. What is wrong?

```python
total = 4 + 7
average = total // 2
print(average)
```

<details>
<summary>Answer</summary>

`//` rounds down, so 11 // 2 is **5**. Use `/`, which always gives a float:

```python
total = 4 + 7
average = total / 2
print(average)
```

```text
5.5
```

</details>

## Project: a receipt

Write a small program that:

1. keeps three item prices **in cents** (for example 435, 1999 and 250),
2. adds them up and works out 8% tax with `//` and `%` (say what you do with the half cent),
3. prints each line and the total with an f-string in dollars and cents, such as `Total: $27.67`,
4. prints how long the shopper has queued, `4000` seconds, as `1h 6m 40s`.

A challenge: print each price with `,` thousands separators, right-aligned in a column ten characters wide (look up `{x:>10,}` in the format mini-language).

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. Each one uses what this lesson taught.

- **[Seconds to a Clock](/practice/code/seconds-to-clock/):** show 4000 seconds as `1:06:40` with `//` and `%`.
- **[Format Cents](/practice/code/format-cents/):** turn `123450` cents into `$1,234.50` without a float.
- **[Split the Bill](/practice/code/split-the-bill/):** share a bill in whole cents so that not one cent is lost.

## Mini interview Q&A

> [!interview] "Can a Python name refer to different types of value? What happens if you add text and a number?"
> **Dynamically typed:** Python checks types as the program runs, so `x = 5` can be followed by `x = "five"`. It still rejects incompatible operations such as `"1" + 1` with a `TypeError`. Type hints can help tools check code before it runs, but Python does not enforce most hints at runtime.

> [!interview] "Why is `0.1 + 0.2 != 0.3`, and what do you do about it?"
> Floats are binary approximations; 0.1 and 0.2 have no exact binary form. Compare with `math.isclose`, round before comparing, or use `Decimal` or integer cents for money.

> [!interview] "What is the difference between `/`, `//` and `%`?"
> `/` is true division and always returns a `float`. `//` is floor division (rounds down, even for negatives). `%` is the remainder, so `a == (a // b) * b + a % b` always holds.

> [!interview] "Which values are falsy?"
> `None`, `False`, zero of any numeric type, and empty containers or strings (`""`, `[]`, `()`, `{}`, `set()`). Everything else is truthy, including `"0"` and `"False"`. Test for `None` with `is None`, because `0` and `""` are falsy too and may be valid values.

> [!interview] "Why does `round(2.5)` give 2?"
> Python uses banker's rounding (round half to even) so repeated rounding does not drift upwards. `round(2.5) == 2` and `round(3.5) == 4`. Use `Decimal.quantize` if you need "half up".

## Quiz

1. What does `age = 30` do?
   - A) Asks whether `age` is 30
   - B) Gives the name `age` to the value 30
   - C) Makes `age` equal to 30 for ever
   - D) Declares `age` an integer
2. What is `type(7 / 7)`?
   - A) `int`
   - B) `float`
   - C) `bool`
   - D) `str`
3. What is `-7 // 2`?
   - A) -3
   - B) -3.5
   - C) -4
   - D) 3
4. Why is `int(4.35 * 100)` equal to 434?
   - A) `int` rounds down to the nearest even number
   - B) `4.35 * 100` is `434.99999999999994`, and `int` cuts the fraction off
   - C) Python cannot multiply floats
   - D) `100` is converted to a float first
5. How should an amount of money be stored?
   - A) As a `float`
   - B) As whole cents in an `int`, or as a `Decimal` built from text
   - C) As `str`
   - D) As a `bool`
6. Which of these is true?
   - A) `bool("0")`
   - B) `bool("")`
   - C) `bool(0.0)`
   - D) `bool(None)`
7. How do you test for "no value"?
   - A) `x == None`
   - B) `x == 0`
   - C) `x is None`
   - D) `not x`
8. What does `f"{19.987:.2f}"` give?
   - A) `19.98`
   - B) `19.99`
   - C) `20`
   - D) `19.987`

<details>
<summary>Show Answer Key</summary>

1. **B**: it gives a name to a value.
2. **B**: `/` always gives a `float`.
3. **C**: `//` rounds down, towards minus infinity.
4. **B**: the float is just under 435, and `int` cuts off.
5. **B**: whole cents, or `Decimal` from text.
6. **A**: `"0"` is text with something in it.
7. **C**: `is None`; `0` and `""` can be real answers.
8. **B**: two digits after the point, rounded.

</details>

For more practice, take the full quiz set [Running Python, values and types](/practice/quiz/python-running-python-values-and-types/) (16 questions).

## Glossary

- **Value:** a piece of data, such as `30` or `"Asha"`.
- **Variable (name):** a name pointed at a value; `=` points it.
- **Type:** what kind of value it is: `int`, `float`, `str`, `bool` or `NoneType`.
- **Float:** a number stored in binary as an approximation.
- **Floor division (`//`):** divides and rounds down.
- **Remainder (`%`):** what is left after `//`.
- **f-string:** text that starts with `f` and holds values in `{}`.
- **Falsy:** a value that counts as false: `0`, `""`, `[]`, `None` and their kind.
- **`None`:** the value that means "nothing here".

## Cheat sheet

```text
Run it       python file.py | python (REPL) | python -m module
Types        int (unbounded) | float (binary approx) | str | bool (is an int) | NoneType
Divide       /  float   //  floor (down)   %  remainder    **  power (right to left)
Convert      int("42")  float("3.5")  str(42)   int(3.9) -> 3 (truncates)   round() half-to-even
Falsy        None False 0 0.0 "" [] () {} set()      "0" is truthy
None         test with  is None / is not None
Floats       never ==  ->  math.isclose | Decimal("0.1") | integer cents
f-string     f"{x:.2f}"  f"{n:,}"  f"{expr}"
Names        = binds a name to a value (not "equals"); snake_case; never shadow list/str/max/sum
```

## Check yourself

> [!check]
> - I can explain what `age = 30` does, and that it is not an equals sign
> - I can say what `type(3.0)` and `type("3")` are
> - I can explain the difference between `/`, `//` and `%`
> - I know why `0.1 + 0.2 == 0.3` is `False`, and what to do instead
> - I can put a value into a sentence with an f-string
> - I can test whether something is `None`

## Go deeper on the site

- [Strings and text](../01-strings-and-text/README.md): the next lesson, with the same ladders
- [Names, references and mutability](../06-names-references-and-mutability/README.md): the full story of "a name points at a value"
- [Python refresher: topic guide](../README.md): the nine lessons together

## Further reading and sources

- [The Python Tutorial: An Informal Introduction to Python](https://docs.python.org/3/tutorial/introduction.html) - numbers, text and lists, introduced gently, by the language's own documentation.
- [Built-in Types](https://docs.python.org/3/library/stdtypes.html) - the complete reference for `int`, `float`, `str`, `bool` and `None`.
- [Floating-point arithmetic: issues and limitations](https://docs.python.org/3/tutorial/floatingpoint.html) - why `0.1 + 0.2` is not `0.3`, from the Python tutorial.
- [decimal: decimal fixed-point and floating-point arithmetic](https://docs.python.org/3/library/decimal.html) - the exact arithmetic for money.
- [Format specification mini-language](https://docs.python.org/3/library/string.html#format-specification-mini-language) - everything that can follow the colon in an f-string, such as `.2f` and `,`.
- [PEP 8: the style guide for Python code](https://peps.python.org/pep-0008/) - the naming and layout conventions most Python code follows.

## Next

Next: [Strings and text](../01-strings-and-text/README.md).
