# SDE Program, track 03, lecture 22 (Recursion 1). The problem map sets five coding problems for this lecture's day (Day 23), none of them on the site, so these are our own
# versions of them: the factorial of n, the sum of the digits of a number, the n-th Fibonacci number, printing a text backwards, and a palindrome check. Each is a recursion
# with an obvious base case and a smaller input; a judge cannot tell a recursion from a loop, so the statements ask for recursion and the tests check the answers. (The map's two
# quiz items are covered by the quiz set recursion-base-cases-the-call-stack-and-tracing.)
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-03-06-recursion-1.py
LECTURE = 'sde-program/03-problem-solving-foundations-2/06-recursion-1/README.md'

PROBLEMS = [
P(
    slug='find-factorial', title='Find Factorial!', topic='graphs-and-backtracking', difficulty='beginner', module=LECTURE,
    description='Find the factorial of n with a function that calls itself: the base case is 0! = 1 and the recursive case is n times the factorial of n - 1.',
    related=[
        {'slug': 'sum-of-digits', 'why': 'Another recursion with one call: the input shrinks until it reaches a base case.'},
        {'slug': 'fast-power', 'why': 'A recursion on a number whose input can be cut down much faster than by one.'},
        {'slug': 'find-fibonacci-i', 'why': 'A recursion with two calls instead of one.'},
        {'slug': 'climbing-stairs', 'why': 'The same recurrence as Fibonacci, reached from a different problem.'},
    ],
    statement=r'''Write `factorial(n)` that returns the factorial of `n`: the product of the whole numbers from 1 to `n`, with `factorial(0)` equal to 1. Write it as a **recursion**: a base case, and a call of `factorial` on a smaller number.

- `0 <= n <= 300`, so the recursion is at most 301 calls deep.
- The answer is an exact whole number; for `n = 25` it has 26 digits.
- A judge cannot tell a recursion from a loop, so only the answer is checked. Write the recursion first, then the loop, and compare.

**Examples**

```python
factorial(5)   # 120
factorial(0)   # 1
factorial(10)  # 3628800
```

`factorial(5)` is 5 times `factorial(4)`, which is 4 times `factorial(3)`, and so on down to `factorial(0)`.''',
    starter=r'''def factorial(n):
    """n! = 1 * 2 * ... * n, with 0! = 1. Use recursion."""
    ...''',
    tests=r'''import math
assert factorial(5) == 120
assert factorial(0) == 1, "the base case: the empty product"
assert factorial(1) == 1
assert factorial(2) == 2
assert factorial(3) == 6
assert factorial(10) == 3628800
assert factorial(12) == 479001600
assert factorial(20) == 2432902008176640000
assert factorial(25) == 15511210043330985984000000, "an exact whole number, not a float"
for n in range(0, 40):
    assert factorial(n) == math.factorial(n), f"factorial({n})"
assert factorial(100) == math.factorial(100), "a number of 158 digits"
assert factorial(300) == math.factorial(300), "300 calls deep"
assert isinstance(factorial(7), int)''',
    hints=[
        r'''Write out `factorial(4)` as a product, and then `factorial(3)`. Can you see `factorial(3)` inside `factorial(4)`?''',
        r'''The factorial of n is n times the factorial of n - 1. That is the recursive case. The base case is the smallest n, where the answer needs no call: 0! is 1 (the empty product).''',
        r'''Check that every call moves toward the base case (`n - 1`, not `n + 1`), and that the result of the call is used: `return n * factorial(n - 1)`. Without `return` Python reports an error when it tries to multiply by `None`.''',
    ],
    solution=r'''def factorial(n):
    if n == 0:
        return 1
    return n * factorial(n - 1)''',
    explanation=r'''**The idea.** n! is n times (n - 1)!, so the problem for n is the same problem for n - 1 with one more multiplication. The smallest case is 0! = 1, the empty product, which needs no call. That pair, a base case and a recursive case on a smaller input, is the whole of the function.

**The call stack.** `factorial(4)` calls `factorial(3)`, which calls `factorial(2)`, then `factorial(1)`, then `factorial(0)`: five calls are waiting at once, each holding its own `n`. Then they return in the opposite order, 1, 1, 2, 6, 24. For n up to 300 the stack is at most 301 frames deep, safely below Python's default limit of 1,000.

**Complexity.** n + 1 calls, so O(n) time, and O(n) memory for the frames. A loop does the same in O(1) memory, and has no depth limit.

**Where it is used.** Counting orderings (there are n! ways to arrange n different things), and as the first example for the base case, the recursive case and the call stack.

**Mistakes to avoid.** No base case, or a base case that is never reached because the step is wrong (`n + 1`). Using `n == 1` as the only base case, so that `factorial(0)` goes below zero and never stops. Forgetting the `return` on the recursive call. Using floating-point numbers: `n!` must stay an exact whole number.'''
),
P(
    slug='sum-of-digits', title='Sum of Digits!', topic='graphs-and-backtracking', difficulty='beginner', module=LECTURE,
    description='Find the sum of the digits of a whole number with recursion: the last digit plus the sum of the digits of what is left when it is cut off.',
    related=[
        {'slug': 'find-factorial', 'why': 'Another recursion with one call and a base case at the smallest input.'},
        {'slug': 'power-of-two', 'why': 'Another problem that works a number down by dividing it.'},
        {'slug': 'add-binary-strings', 'why': 'Works through the digits of a number one place at a time.'},
        {'slug': 'count-factors', 'why': 'Another problem decided by repeated division of a number.'},
    ],
    statement=r'''Write `digit_sum(n)` that returns the sum of the decimal digits of the whole number `n`. Write it as a **recursion**: the sum of the digits of `n` is its last digit plus the sum of the digits of the number that is left when the last digit is cut off.

- `0 <= n <= 10**18`, so there are at most 19 digits and the recursion is at most 19 calls deep.
- `n % 10` is the last digit and `n // 10` is the number without it.
- A judge cannot tell a recursion from a loop, so only the answer is checked.

**Examples**

```python
digit_sum(1729)  # 19
digit_sum(0)     # 0
digit_sum(99)    # 18
```

`digit_sum(1729)` is 9 plus `digit_sum(172)`, which is 2 plus `digit_sum(17)`, and so on.''',
    starter=r'''def digit_sum(n):
    """The sum of the digits of n. Use recursion."""
    ...''',
    tests=r'''import random
def by_text(n):
    """The same answer another way: add up the characters of the number written as text."""
    return sum(int(c) for c in str(n))
rng = random.Random(3)
many = [rng.randint(0, 10**18) for _ in range(500)]
assert digit_sum(1729) == 19
assert digit_sum(0) == 0, "one digit, the base case"
assert digit_sum(99) == 18
assert digit_sum(7) == 7
assert digit_sum(9) == 9, "the largest single digit"
assert digit_sum(10) == 1, "a zero digit adds nothing"
assert digit_sum(100) == 1
assert digit_sum(405) == 9, "a zero in the middle"
assert digit_sum(12345) == 15
assert digit_sum(99999) == 45
assert digit_sum(1000000007) == 8
assert digit_sum(10**18) == 1, "19 digits, the largest input"
assert digit_sum(10**18 - 1) == 162, "eighteen 9s"
wrong = [n for n in range(0, 3000) if digit_sum(n) != by_text(n)]
assert not wrong, f"{len(wrong)} numbers went wrong, for example {wrong[0]}"
wrong = [n for n in many if digit_sum(n) != by_text(n)]
assert not wrong, f"{len(wrong)} big numbers went wrong, for example {wrong[0]}"''',
    hints=[
        r'''Write out the digits of 1729 and add them. If you cut off the last digit, what number is left, and what is the sum of its digits compared with the sum for 1729?''',
        r'''The sum of the digits of n is the last digit, `n % 10`, plus the sum of the digits of `n // 10`. That is the recursive case. A number with a single digit is its own sum: that is the base case.''',
        r'''The base case is `n < 10`, and it returns `n`. Make sure `0` is covered by it. Each call divides `n` by 10, so it gets closer to the base case. Remember to `return` the sum.''',
    ],
    solution=r'''def digit_sum(n):
    if n < 10:
        return n
    return n % 10 + digit_sum(n // 10)''',
    explanation=r'''**The idea.** Cutting off the last digit makes the number smaller by a factor of ten, and the sum of the digits is the digit that was cut off plus the sum for what is left. A number with one digit is its own digit sum, which is the base case.

**The depth.** One call for each digit, so at most 19 calls deep for a number of 10**18. Recursion that divides its input by 10 (or by 2) at every call stays shallow even for huge inputs, which is the best case for the call stack.

**Complexity.** O(d) time and O(d) memory for d digits, which is O(log n).

**Where it is used.** Check digits, digital roots, and any problem that processes a number one place at a time. The loop version does the same with `while n: total += n % 10; n //= 10`.

**Mistakes to avoid.** Treating 0 as a special case that needs its own call: `n < 10` already covers it. Using `n / 10`, which is a float in Python, instead of `n // 10`. Forgetting `return` on the recursive call. Adding the digits as text and calling it recursion.'''
),
P(
    slug='find-fibonacci-i', title='Find Fibonacci - I', topic='graphs-and-backtracking', difficulty='beginner', module=LECTURE,
    description='Find the n-th Fibonacci number with recursion: two base cases, 0 and 1, and a recursive case that adds the two numbers before it.',
    related=[
        {'slug': 'climbing-stairs', 'why': 'Counts the ways up a staircase, which follows the same recurrence as Fibonacci.'},
        {'slug': 'find-factorial', 'why': 'A recursion with one call instead of two.'},
        {'slug': 'fast-power', 'why': 'Another recursion where cutting the input down fast decides how many calls it takes.'},
        {'slug': 'first-repeating-element', 'why': 'Uses a table of what has already been seen, as writing down answers does for Fibonacci.'},
    ],
    statement=r'''Write `fibonacci(n)` that returns the n-th Fibonacci number, where `fibonacci(0)` is 0, `fibonacci(1)` is 1, and every later number is the sum of the two before it. Write it as a **recursion** with two base cases and two recursive calls.

- `0 <= n <= 25`. The plain recursion makes `fibonacci(25)` take 242,785 calls, which is fine here; for larger n it would be far too slow, and writing the answers down fixes that.
- A judge cannot tell a recursion from a loop, so only the answer is checked.

**Examples**

```python
fibonacci(0)   # 0
fibonacci(1)   # 1
fibonacci(10)  # 55
```

The sequence starts 0, 1, 1, 2, 3, 5, 8, 13, 21, 34, 55.''',
    starter=r'''def fibonacci(n):
    """The n-th Fibonacci number: 0, 1, 1, 2, 3, 5, ... Use recursion."""
    ...''',
    tests=r'''def by_loop(n):
    """The same answer another way: keep the last two numbers."""
    a, b = 0, 1
    for _ in range(n):
        a, b = b, a + b
    return a
known = [0, 1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610]
assert fibonacci(0) == 0, "the first base case"
assert fibonacci(1) == 1, "the second base case"
assert fibonacci(2) == 1
assert fibonacci(10) == 55
assert [fibonacci(n) for n in range(16)] == known
assert fibonacci(20) == 6765
assert fibonacci(24) == 46368
for n in range(0, 24):
    assert fibonacci(n) == by_loop(n), f"fibonacci({n})"
assert fibonacci(25) == 75025 == by_loop(25), "the largest n: 242,785 calls for the plain recursion"''',
    hints=[
        r'''Write the first ten Fibonacci numbers and check the rule: each one is the sum of which two? Which numbers are given, with no rule?''',
        r'''There are two base cases: `fibonacci(0)` is 0 and `fibonacci(1)` is 1. For any bigger n the answer is `fibonacci(n - 1) + fibonacci(n - 2)`: two calls, both on smaller inputs.''',
        r'''Write the base case as `if n < 2: return n`, which covers both 0 and 1. If you make only one base case, a call with `n - 2` will go below it and never stop. Try it for `n = 4` on paper: it calls `fibonacci` 9 times.''',
    ],
    solution=r'''def fibonacci(n):
    if n < 2:
        return n
    return fibonacci(n - 1) + fibonacci(n - 2)''',
    explanation=r'''**The idea.** Each Fibonacci number is the sum of the two before it, so the answer for n is built from the answers for n - 1 and n - 2. The first two, 0 and 1, are given: those are the two base cases, and `n < 2: return n` covers both at once.

**Two calls make a tree.** `fibonacci(4)` calls `fibonacci(3)` and `fibonacci(2)`, which call two each, so the calls form a tree of 9, with `fibonacci(2)` computed twice and `fibonacci(1)` three times. The number of calls is `2 * fib(n + 1) - 1`: 15 for n = 5, 177 for n = 10, 242,785 for n = 25. The repeated questions are why n is limited to 25 here.

**Complexity.** The plain recursion is exponential in n (it grows by a factor of about 1.6 for each increase of n by one) and O(n) deep in memory. Writing each answer down the first time makes it O(n) time, and a loop that keeps the last two numbers makes it O(n) time and O(1) memory.

**Where it is used.** The first recursion with two calls, and the standard example of work repeated by a naive recursion. The same recurrence counts the ways to climb stairs one or two steps at a time.

**Mistakes to avoid.** One base case instead of two. Starting the sequence at 1 instead of 0 (then `fibonacci(10)` is wrong by one place). Calling `fibonacci(n - 1) + fibonacci(n - 1)`. Using a recursion for a large n without writing answers down.'''
),
P(
    slug='print-reverse-string', title='Print reverse string', topic='graphs-and-backtracking', difficulty='beginner', module=LECTURE,
    description='Print a text backwards with recursion: call the function on the rest of the text first, and print the current character after the call returns.',
    related=[
        {'slug': 'simple-reverse', 'why': 'Reverses a string with two pointers and a list, with no recursion.'},
        {'slug': 'reverse-the-string', 'why': 'Reverses the order of the words of a sentence.'},
        {'slug': 'check-palindrome-using-recursion', 'why': 'Another recursion that walks along a text.'},
        {'slug': 'valid-palindrome', 'why': 'Reads a text from both ends with two pointers.'},
    ],
    statement=r'''Write `print_reverse(text)` that **prints** the characters of `text` in reverse order on one line, followed by a newline. Write it as a **recursion** in which the print comes after the recursive call, so that the last character is printed first.

- `1 <= len(text) <= 400`, so the recursion is at most about 400 calls deep. The characters are printable ASCII, spaces included.
- Print the reversed text with `print`, once, as a single line. The function returns nothing.
- A judge cannot tell a recursion from `text[::-1]`, so only the output is checked.

**Examples**

```python
print_reverse("stressed")  # prints desserts
print_reverse("abc")       # prints cba
print_reverse("a b")       # prints b a
```

The call for `abc` first calls itself for `bc`, which first calls itself for `c`: the `c` is printed first.''',
    starter=r'''def print_reverse(text):
    """Print text backwards on one line. Use recursion."""
    ...''',
    tests=r'''import io
import random
from contextlib import redirect_stdout
def printed(text):
    """What print_reverse writes for this text."""
    buffer = io.StringIO()
    with redirect_stdout(buffer):
        result = print_reverse(text)
    assert result is None, "print_reverse prints; it returns nothing"
    return buffer.getvalue()
rng = random.Random(8)
small = ["".join(chr(rng.randint(32, 126)) for _ in range(rng.randint(1, 12))) for _ in range(300)]
long_text = "".join(chr(97 + (i * 7) % 26) for i in range(400))
assert printed("stressed") == "desserts\n"
assert printed("abc") == "cba\n"
assert printed("a b") == "b a\n", "a space is a character"
assert printed("a") == "a\n", "one character"
assert printed("ab") == "ba\n"
assert printed("level") == "level\n", "its own reverse"
assert printed("Hello, World!") == "!dlroW ,olleH\n"
assert printed("  x ") == " x  \n", "spaces at the ends"
assert printed("12345") == "54321\n"
wrong = [s for s in small if printed(s) != s[::-1] + "\n"]
assert not wrong, f"{len(wrong)} texts went wrong, for example {wrong[0]!r}"
assert printed(long_text) == long_text[::-1] + "\n", "400 characters: 400 calls deep"''',
    hints=[
        r'''For `abc`, which character must be printed first? Which call knows about it, and what must that call do before it prints anything of its own?''',
        r'''Handle the text one character at a time. For the character at place `i`, first call the function for the rest of the text (place `i + 1` on), and only after that call returns print the character at place `i`. The deepest call prints first.''',
        r'''The base case is "no characters left" (`i == len(text)`): do nothing. Print each character with `print(c, end="")` so they stay on one line, and finish with one `print()` for the newline: do that in the outer function, once, not in every call.''',
    ],
    solution=r'''def print_reverse(text):
    def walk(i):
        if i == len(text):
            return
        walk(i + 1)
        print(text[i], end="")
    walk(0)
    print()''',
    explanation=r'''**The idea.** A recursive call waits for the calls it makes, and the calls return in the opposite order to the order they were made. So if each call first calls itself for the rest of the text and prints its own character afterwards, the call for the last character is the first to print, then the one before it, and the text comes out backwards. Printing before the call would print it forwards.

**Structure.** `walk(i)` handles the text from place `i` on. Its base case is `i == len(text)`, no characters left, where it does nothing. The outer function starts `walk` at 0 and prints the newline once at the end, after every character has been printed.

**Complexity.** One call for each character plus the base call, so O(n) time and a stack n + 1 deep. That is why the text is limited to 400 characters, well below Python's default limit of 1,000 frames.

**Where it is used.** The pattern "do the work after the recursive call, on the way back up" is how recursion prints a linked list backwards, visits the children of a tree before the parent, and undoes steps in the reverse order they were done.

**Mistakes to avoid.** Printing before the call (the text comes out in order). A newline in every call, which puts each character on its own line. Slicing the text at every call (`text[1:]`), which copies it again and again. Returning the reversed text when the problem says to print it.'''
),
P(
    slug='check-palindrome-using-recursion', title='Check Palindrome using Recursion', topic='graphs-and-backtracking', difficulty='beginner', module=LECTURE,
    description='Decide whether a text reads the same backwards with recursion: compare the two ends, then ask the same question about what is between them.',
    related=[
        {'slug': 'valid-palindrome', 'why': 'The same check with two pointers in a loop, skipping punctuation and ignoring case.'},
        {'slug': 'check-palindrome-ii', 'why': 'Asks whether the letters can be rearranged into a palindrome, which needs counting.'},
        {'slug': 'longest-palindromic-substring', 'why': 'Grows palindromes outward from their centres, the check of this problem in reverse.'},
        {'slug': 'print-reverse-string', 'why': 'Another recursion that walks along a text.'},
    ],
    statement=r'''Write `is_palindrome(text)` that returns `True` if `text` reads the same backwards and `False` if it does not. Write it as a **recursion**: compare the first and last characters, and if they are equal, ask the same question about the text between them.

- Compare **every** character exactly: case matters (`Aa` is not a palindrome) and a space or a punctuation mark is a character like any other.
- `0 <= len(text) <= 500`. The empty text and a single character are palindromes.
- Passing places down (`lo` and `hi`) is cheaper than slicing the text at each call, which copies it again and again.
- A judge cannot tell a recursion from a loop, so only the answer is checked.

**Examples**

```python
is_palindrome("racecar")  # True
is_palindrome("abca")     # False
is_palindrome("")         # True
```

In `abca` the ends are both `a`, but the text between them, `bc`, is not a palindrome.''',
    starter=r'''def is_palindrome(text):
    """True if text reads the same backwards. Use recursion."""
    ...''',
    tests=r'''import random
rng = random.Random(19)
small = ["".join(rng.choice("abA ") for _ in range(rng.randint(0, 7))) for _ in range(800)]
half = "".join(rng.choice("abcdefgh ") for _ in range(250))
palindrome = half + half[::-1]
odd = half[:249] + "x" + half[:249][::-1]
assert is_palindrome("racecar") is True
assert is_palindrome("abca") is False, "equal ends are not enough"
assert is_palindrome("") is True, "no characters: the base case"
assert is_palindrome("x") is True, "one character"
assert is_palindrome("ab") is False
assert is_palindrome("aa") is True
assert is_palindrome("abba") is True, "even length"
assert is_palindrome("level") is True, "odd length"
assert is_palindrome("Aa") is False, "case matters"
assert is_palindrome("A man a plan") is False, "spaces and punctuation are characters"
assert is_palindrome("a b a") is True, "a space can be part of a palindrome"
assert is_palindrome("abcba") is True and is_palindrome("abcbd") is False
assert is_palindrome("ab" * 10 + "ba" * 10) is True
wrong = [s for s in small if is_palindrome(s) != (s == s[::-1])]
assert not wrong, f"{len(wrong)} texts went wrong, for example {wrong[0]!r}"
assert is_palindrome(palindrome) is True, "500 characters"
assert len(odd) == 499 and is_palindrome(odd) is True, "an odd length, the middle character alone"
assert is_palindrome(palindrome[:-1] + "Z") is False, "only the last character is different"
assert is_palindrome(palindrome[:249] + "Z" + palindrome[250:]) is False, "a difference just before the middle"
assert is_palindrome("a" * 500) is True''',
    hints=[
        r'''Look at `racecar` and `abca`. Which characters do you compare first? If they are equal, what is the next question, and what text is it about?''',
        r'''Compare `text[lo]` and `text[hi]`, starting with `lo = 0` and `hi = len(text) - 1`. If they differ, the answer is `False`. If they are equal, the answer is the answer for the places `lo + 1` and `hi - 1`: the same question about a shorter text.''',
        r'''The base case is when `lo >= hi`: no characters, or one, are left to compare, and the answer is `True`. Write a helper `check(lo, hi)` and call it from `is_palindrome`. Remember to `return` the result of the recursive call, and to start `hi` at `len(text) - 1` (so that the empty text works too).''',
    ],
    solution=r'''def is_palindrome(text):
    def check(lo, hi):
        if lo >= hi:
            return True
        if text[lo] != text[hi]:
            return False
        return check(lo + 1, hi - 1)
    return check(0, len(text) - 1)''',
    explanation=r'''**The idea.** A text is a palindrome if its two ends are equal and what is between them is a palindrome. That second question is the same one about a shorter text, which is what a recursion needs. The smallest texts, with no characters or one, are palindromes with no comparison to make.

**Two places, not slices.** `check(lo, hi)` carries the two ends as places, so no new text is made. The version `is_palindrome(text[1:-1])` is simpler to write but copies the middle of the text at every call, about n / 2 copies of up to n characters.

**The depth.** Each call moves both places inward, so the recursion is about n / 2 calls deep: 250 for 500 characters, well under Python's default limit of 1,000. A version that removes only one character per call would be n deep.

**Complexity.** O(n) time (at most n / 2 comparisons) and O(n) memory for the frames; a loop with two pointers does the same in O(1) memory.

**Where it is used.** Validating symmetric codes and identifiers, and as the base for the longest palindromic substring, where palindromes are grown outward from their centres.

**Mistakes to avoid.** Starting `hi` at `len(text)` (an `IndexError`). A base case of `lo == hi` alone: for an even length the two places pass each other without ever being equal. Forgetting to return the recursive result, so the function returns `None`. Ignoring case or spaces when the problem says to compare every character.'''
),
]
