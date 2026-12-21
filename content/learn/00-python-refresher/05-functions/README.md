# Module 05: Functions

<!-- hero: recursion -->
**Python Refresher · Lecture 6 of 9 · 30 minutes** · Prerequisites: [Module 04](../04-decisions-and-loops/README.md), because most function bodies are loops and decisions.

> [!sixty]
> 1. **A function is a named piece of code you can run many times.** `def` starts it; the **parameters** are blanks, the **arguments** fill them at each call, and `return` sends one result back. No `return` means the caller gets `None`.
> 2. **`print` shows a value; `return` gives it back.** A function that only prints cannot be used in a calculation: `x = add_printing(2, 3)` leaves `x` as `None`. Functions should return, and the caller decides whether to print.
> 3. **Defaults and keywords make calls readable.** `greet("Asha", greeting="Hi")`. `*args` collects extra positional arguments into a tuple, `**kwargs` collects extra keyword arguments into a dictionary, and the same stars **spread** a collection into a call.
> 4. **Names made inside a function are local.** A function can read an outer name, but the moment it assigns to a name, that name is local for the **whole** function, so `count = count + 1` raises `UnboundLocalError`. Pass values in and return values out.
> 5. **A default value is made once, when `def` runs.** `def f(x, items=[])` shares one list between all calls. Use `None` as the default and build a fresh list inside. And functions are values: you can store them, pass them and return them (`sorted(words, key=len)`).

## Roadmap

Everything you write after this lesson is functions: small ones that do one thing, which you call from other functions. They are also where Python's most-asked trick questions live: the mutable default, scope, and closures. As in the earlier lessons each topic goes **by hand**, then the slow or wrong way (with what it costs), then **one change at a time**. Every example runs on the page.

After this lesson you will be able to:

- write a function with parameters, defaults and a return value, and call it with positional and keyword arguments
- explain the difference between printing a value and returning it
- use `*args` and `**kwargs`, and spread a tuple or a dictionary into a call
- explain local and global names, and why `count = count + 1` fails inside a function
- pass a function to another function, and write a function that returns one
- avoid the mutable default argument bug

> [!key] A function is a named piece of code you can run as many times as you like. It takes **inputs** (parameters), does some work, and hands back **one result** with `return`. If it never reaches a `return`, the result is `None`.

## A puzzle: the list that remembers

A colleague writes a helper that adds a tag to a list of tags, and gives the list a default so callers can leave it out:

```python
def add_tag(tag, tags=[]):
    tags.append(tag)
    return tags

print(add_tag("a"))
print(add_tag("b"))
print(add_tag("c"))
```

What does it print? Make your guess before you open the answer.

<details>
<summary>Answer</summary>

```text
['a']
['a', 'b']
['a', 'b', 'c']
```

**The list grows between calls.** The default `[]` is built **once**, when the `def` line runs, and every call that leaves out `tags` shares that one list. The second call does not start from empty; it starts from what the first call left behind. By the end of this lesson you will know the fix (a `None` default), and why a default is made once and not at each call.

</details>

## Defining and calling

### By hand

For `def area(width, height): return width * height`, what are `area(3, 4)` and `area(height=2, width=5)`, and what is `width` after the call finishes?

<details>
<summary>Answer</summary>

```python
def area(width, height):
    return width * height

print(area(3, 4), area(height=2, width=5))
```

```text
12 10
```

12 and 10. After the call, `width` does not exist outside the function: it was a blank filled in for the call only.

</details>

### Step 1: no function, repeated code

```python
print("Hello, " + "Asha" + "!")
print("Hello, " + "Ravi" + "!")
```

```text
Hello, Asha!
Hello, Ravi!
```

It works, but the greeting is written out twice. If you change the wording you must find every copy.

### Step 2: put it in a function

```python
def greet(name):
    return "Hello, " + name + "!"

message = greet("Asha")
print(message)
print(greet("Ravi"))
```

```text
Hello, Asha!
Hello, Ravi!
```

`def` starts the definition, `greet` is the function's name, and `name` is a **parameter**: a blank to be filled in each time. The indented block is the **body**. When you call `greet("Asha")`, the value `"Asha"` (the **argument**) fills in `name`, the body runs, and `return` sends the answer back to the place of the call.

```mermaid
sequenceDiagram
    participant Caller
    participant greet as greet(name)
    Caller->>greet: greet("Asha")
    Note over greet: name = "Asha", run the body
    greet-->>Caller: return "Hello, Asha!"
```

### Step 3: any number of parameters, and a docstring

A function can take any number of parameters, including none:

```python
def area(width, height):
    return width * height

def say_hello():
    return "hello"

print(area(3, 4))
print(say_hello())
```

```text
12
hello
```

Good functions do **one** thing and have a name that says what. `area` is clear. `do_stuff` is not. A short comment on the first line, a **docstring**, says what a function is for:

```python
def celsius_to_fahrenheit(celsius):
    """Convert a temperature from Celsius to Fahrenheit."""
    return celsius * 9 / 5 + 32

print(celsius_to_fahrenheit(100))
print(celsius_to_fahrenheit(-40))
```

```text
212.0
-40.0
```

## return is not print

This is the confusion that costs beginners the most time. `print` **shows** a value on the screen. `return` **gives** the value back to the code that called the function, which can then use it.

```mermaid
flowchart TD
    P["add_printing(2, 3)"] --> Screen["writes 5 on the screen"]
    P --> RetNone["returns None"]
    R["add_returning(2, 3)"] --> RetVal["returns 5"]
    RetVal --> Reuse["x = 5, and you can calculate with it"]
```

```python
def add_printing(a, b):
    print(a + b)

def add_returning(a, b):
    return a + b

x = add_printing(2, 3)
y = add_returning(2, 3)
print("x is", x)
print("y is", y)
print(add_returning(2, 3) * 10)
```

```text
5
x is None
y is 5
50
```

`add_printing` shows 5 but gives back nothing, so `x` is `None` and you cannot calculate with it. A function that finishes without reaching a `return` returns `None`. As a rule, **functions should return values and let the caller decide whether to print them.**

A function stops the moment it reaches `return`. It can have several of them, which is a good way to handle special cases early:

```python
def grade(score):
    if score >= 90:
        return "A"
    if score >= 75:
        return "B"
    if score >= 50:
        return "C"
    return "F"

print(grade(95), grade(80), grade(50), grade(10))
```

```text
A B C F
```

To give back more than one thing, return them together. Python packs them into a tuple (Module 02), and the caller can unpack it:

```python
def stats(numbers):
    return min(numbers), max(numbers), sum(numbers) / len(numbers)

low, high, average = stats([4, 8, 6])
print(low, high, average)
```

```text
4 8 6.0
```

## Defaults and keyword arguments

A parameter can have a **default**, used when the caller does not supply one:

```python
def greet(name, greeting="Hello"):
    return f"{greeting}, {name}!"

print(greet("Asha"))
print(greet("Asha", "Namaste"))
print(greet("Asha", greeting="Welcome"))
print(greet(greeting="Hi", name="Ravi"))
```

```text
Hello, Asha!
Namaste, Asha!
Welcome, Asha!
Hi, Ravi!
```

The last two calls use **keyword arguments**: you name the parameter, and then the order does not matter. Keywords make calls readable when there are several arguments (`make_user("Asha", admin=True)` says more than `make_user("Asha", True)`). Parameters with defaults must come after the ones without.

## A variable number of arguments

`*args` collects any number of extra positional arguments into a **tuple**, and `**kwargs` collects extra keyword arguments into a **dictionary**:

```python
def total(*numbers):
    print(numbers)
    return sum(numbers)

print(total(1, 2, 3))
print(total())
```

```text
(1, 2, 3)
6
()
0
```

```python
def show(**options):
    print(options)

show(theme="dark", size=12)
```

```text
{'theme': 'dark', 'size': 12}
```

The names `args` and `kwargs` are only a convention; the `*` and `**` are what matter. The same stars work the other way round, to **spread** a collection into arguments when calling:

```python
def area(width, height):
    return width * height

size = (3, 4)
print(area(*size))

settings = {"width": 5, "height": 6}
print(area(**settings))
```

```text
12
30
```

## Where names live: scope

Names made inside a function are **local**: they exist only while the function runs, and the outside world cannot see them.

### By hand

After `def make_total(): result = 10; return result` and a call `make_total()`, can you print `result` outside the function?

<details>
<summary>Answer</summary>

No. `result` existed only while `make_total` ran. Asking for it from outside is a `NameError`.

</details>

### Step 1: a local name is not visible outside

```python
# raises
def make_total():
    result = 10
    return result

make_total()
print(result)
```

```text
NameError: name 'result' is not defined
```

### Step 2: reading an outer name is fine

A function **can read** a name from outside:

```python
rate = 0.2

def price_with_tax(price):
    return price + price * rate

print(price_with_tax(100))
```

```text
120.0
```

### Step 3: assigning makes a name local

But the moment a function assigns to a name, Python treats that name as local for the whole function:

```python
# raises
count = 0

def increment():
    count = count + 1
    return count

increment()
```

```text
UnboundLocalError: cannot access local variable 'count' where it is not associated with a value
```

`count = count + 1` makes `count` local to `increment`, and then tries to read it before it has a value. Beginners fix this with the `global` keyword, which works but makes code hard to follow. The better habit is to **pass values in and return values out**:

```python
def increment(count):
    return count + 1

count = 0
count = increment(count)
count = increment(count)
print(count)
```

```text
2
```

## Functions are values

In Python a function is a value like any other. You can store it in a variable, put it in a list or dictionary, and pass it to another function.

```python
def double(x):
    return x * 2

def apply_twice(function, value):
    return function(function(value))

print(apply_twice(double, 5))
print(type(double))
```

```text
20
<class 'function'>
```

`double` (no parentheses) is the function itself; `double(5)` is the result of calling it. Passing functions around is how `sorted(..., key=len)` worked in Module 02. A dictionary of functions can replace a long chain of `if` statements:

```python
def add(a, b):
    return a + b

def subtract(a, b):
    return a - b

operations = {"add": add, "subtract": subtract, "power": lambda a, b: a ** b}

for name in ["add", "subtract", "power"]:
    print(name, operations[name](2, 5))
```

```text
add 7
subtract -3
power 32
```

A `lambda` is a small nameless function written in one line: `lambda a, b: a ** b` means "given `a` and `b`, return `a ** b`". It is handy for short rules passed to `sorted`, `max` and `min`:

```python
words = ["pear", "fig", "banana"]
print(max(words, key=len))
print(sorted(words, key=lambda w: w[-1]))
```

```text
banana
['banana', 'fig', 'pear']
```

### A function that makes a function

Because functions are values, one function can build and return another. The inner function **remembers** the variables of the call that made it, which is called a **closure**:

```python
def make_adder(n):
    def add(x):
        return x + n
    return add

add_five = make_adder(5)
add_ten = make_adder(10)
print(add_five(1), add_ten(1))
```

```text
6 11
```

Each call of `make_adder` makes its own `n`, so `add_five` and `add_ten` do not mix.

## A function that calls itself

A function may call itself, called **recursion**, which suits problems made of smaller copies of themselves. It needs a **base case** that stops the chain:

```python
def factorial(n):
    if n <= 1:
        return 1
    return n * factorial(n - 1)

print(factorial(5))
print(factorial(1))
```

```text
120
1
```

`factorial(5)` is `5 * factorial(4)`, which is `5 * 4 * factorial(3)`, and so on down to `factorial(1)`, which returns 1 without calling again. Without the `if n <= 1` line the function would call itself until Python gave up with a `RecursionError`. For simple repetition a loop is usually clearer; recursion earns its place with nested data such as folders inside folders.

## Which tool?

| You want to... | Use | Why |
|----------------|-----|-----|
| give a result back | `return value` | the caller can use it |
| show something to the person | `print(...)` | but then the caller gets `None` |
| return more than one thing | `return a, b` | one tuple, unpack it |
| an optional argument | `def f(x, y=0)` | a default, evaluated once |
| an optional list or dict | `def f(x, items=None)` | build the list inside |
| any number of arguments | `*args`, `**kwargs` | a tuple and a dictionary |
| a rule to pass along | `lambda` or a named function | functions are values |
| state that lives between calls | a closure with `nonlocal` (or a class) | not a global |
| work on nested or repeating shapes | recursion, with a base case | simple repetition: a loop |

## A recipe

For "write a function that does X":

```mermaid
flowchart TD
    A["name it by what it does"] --> B["decide the inputs<br/>(parameters, defaults)"]
    B --> C["decide the output<br/>(what is returned)"]
    C --> D["handle the special cases first<br/>(early returns)"]
    D --> E["do the ordinary case"]
    E --> F["return, do not print"]
```

```python
def clamp(value, low, high):
    """Return value limited to the range low..high."""
    if low > high:
        raise ValueError("low must not be greater than high")
    if value < low:
        return low
    if value > high:
        return high
    return value

print(clamp(5, 0, 10), clamp(-3, 0, 10), clamp(42, 0, 10))
```

```text
5 0 10
```

## Tricks and traps

### The puzzle, answered

```python
def add_tag(tag, tags=None):
    if tags is None:
        tags = []
    tags.append(tag)
    return tags

print(add_tag("a"))
print(add_tag("b"))
mine = ["x"]
print(add_tag("y", mine), mine)
```

```text
['a']
['b']
['x', 'y'] ['x', 'y']
```

`None` is safe to share because nothing can change it. Test `tags is None`, not `if not tags`: an empty list that the **caller** passed in is also false, and the function would fill a different list from the one the caller is holding.

### Forgetting the return

```python
def shout(text):
    text.upper()              # forgot to return it

print(shout("hi"))
```

```text
None
```

> [!pitfall]
> **Forgetting `return`.** The function runs, the work is done, and the caller receives `None`. If a result "disappears" or you get `None` where you expected a value, look for the missing `return`.

### Reading a name before assigning it

```python
# raises
counter = 0

def bump():
    counter += 1              # makes `counter` local, then reads it before it exists

bump()
```

```text
UnboundLocalError: cannot access local variable 'counter' where it is not associated with a value
```

```python
counter = 0

def bump():
    global counter            # allowed, but prefer returning a value instead
    counter += 1

bump()
print(counter)
```

```text
1
```

### Closures in loops

```python
funcs = [lambda: n for n in range(3)]
print([f() for f in funcs])
funcs = [lambda n=n: n for n in range(3)]
print([f() for f in funcs])
```

```text
[2, 2, 2]
[0, 1, 2]
```

> [!tip]
> Closures remember the **variable**, not its value at the time. Pass the value in as a default argument (`n=n`) or use `functools.partial` to freeze it.

### Keyword-only and positional-only

Keyword-only parameters (after `*`) and positional-only parameters (before `/`) make call sites clearer and APIs safer to change:

```python
def connect(host, *, timeout=5, retries=3):
    return f"{host} timeout={timeout} retries={retries}"

print(connect("db", timeout=10))

def power(base, exp, /):
    return base ** exp

print(power(2, 5))
```

```text
db timeout=10 retries=3
32
```

```python
# raises
def connect(host, *, timeout=5, retries=3):
    return f"{host} timeout={timeout} retries={retries}"

connect("db", 10)
```

```text
TypeError: connect() takes 1 positional argument but 2 were given
```

### Deep recursion fails

Python does not optimise recursion, so very deep recursion fails:

```python
import sys

def depth(n):
    return 0 if n == 0 else 1 + depth(n - 1)

print(sys.getrecursionlimit())
print(depth(500))
```

```text
1000
500
```

```python
# raises
def depth(n):
    return 0 if n == 0 else 1 + depth(n - 1)

depth(5000)
```

```text
RecursionError: maximum recursion depth exceeded
```

> [!pitfall]
> **Forgetting the parentheses.** `greet` is the function; `greet("Asha")` calls it. Writing `result = greet` gives you the function itself, not an answer.

> [!pitfall]
> **Doing too much.** A function that reads input, calculates, formats and prints is hard to test or reuse. Split it: one function calculates and returns, another prints.

## Real-world examples

- **Every web handler is a function.** Flask and FastAPI route a URL to a function that takes the request and **returns** the response.
- **Sorting with a rule.** `sorted(users, key=lambda u: u["last_login"])` passes a tiny function to a big one.
- **Retries and timers.** A decorator is a function that takes a function and returns a better one, and it is built from exactly the closure above.
- **Callbacks.** A button click, a finished download or a timer is handled by passing a function to be called later.

## Practice

Try each one before you open the answer.

### 1. By hand

What does each line print? `def f(a, b=2, *rest): return a, b, rest`, then `f(1)`, `f(1, 5)`, `f(1, 5, 6, 7)`, `f(b=9, a=0)`.

<details>
<summary>Answer</summary>

```python
def f(a, b=2, *rest):
    return a, b, rest

print(f(1))
print(f(1, 5))
print(f(1, 5, 6, 7))
print(f(b=9, a=0))
```

```text
(1, 2, ())
(1, 5, ())
(1, 5, (6, 7))
(0, 9, ())
```

`a` is required, `b` defaults to 2, and `rest` collects every extra positional argument as a tuple (empty when there are none). The function returns three values, which is one tuple.

</details>

### 2. Clamp

Write `clamp(value, low, high)` that returns `low` if `value` is below it, `high` if above it, and `value` otherwise.

<details>
<summary>Answer</summary>

```python
def clamp(value, low, high):
    if value < low:
        return low
    if value > high:
        return high
    return value

print(clamp(5, 0, 10), clamp(-3, 0, 10), clamp(42, 0, 10))
print(max(0, min(-3, 10)))
```

```text
5 0 10
0
```

The last line shows the same idea as one expression.

</details>

### 3. Average that copes with nothing

Write `average(*numbers)` that returns the average, or `None` when given no numbers.

<details>
<summary>Answer</summary>

```python
def average(*numbers):
    if not numbers:
        return None
    return sum(numbers) / len(numbers)

print(average(4, 8, 6))
print(average())
```

```text
6.0
None
```

An empty tuple is false (Module 04), so `if not numbers` catches the no-argument call before it divides by zero.

</details>

### 4. Apply to every item

Write `apply_to_all(function, items)` that returns a new list with `function` applied to each item. Use it to square some numbers and to upper-case some words.

<details>
<summary>Answer</summary>

```python
def apply_to_all(function, items):
    return [function(item) for item in items]

print(apply_to_all(lambda n: n * n, [1, 2, 3, 4]))
print(apply_to_all(str.upper, ["a", "b"]))
```

```text
[1, 4, 9, 16]
['A', 'B']
```

Python already has this built in as `map`, but writing it once shows how simple the idea is.

</details>

### 5. Make a counter

Write `make_counter()` that returns a function. Each call of that function gives the next number, starting at 1.

<details>
<summary>Answer</summary>

```python
def make_counter():
    count = 0

    def next_number():
        nonlocal count
        count += 1
        return count

    return next_number

first = make_counter()
second = make_counter()
print(first(), first(), first(), second())
```

```text
1 2 3 1
```

`nonlocal count` lets the inner function assign to the `count` of the function around it. Each call of `make_counter` makes its own `count`.

</details>

### 6. Find the bug

This function should return the total price including tax, but the caller gets `None`. Fix it.

```python
def total_with_tax(price, rate):
    total = price + price * rate
    print(total)

result = total_with_tax(100, 0.2)
print(result)
```

<details>
<summary>Answer</summary>

```python
def total_with_tax(price, rate):
    total = price + price * rate
    return total

result = total_with_tax(100, 0.2)
print(result)
```

```text
120.0
```

The function printed the value but never returned it. Replacing `print(total)` with `return total` gives the caller something to use.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Clamp a Value](/practice/code/clamp-value/):** limit a number to a range, with early returns and a clear error.
- **[A Fresh List Each Call](/practice/code/fresh-tag-list/):** the `None` default that avoids the shared list.
- **[Make a Counter](/practice/code/make-counter/):** a function that returns a function with its own memory.

## Project: a tiny calculator

Write a small program made only of functions:

1. `add`, `subtract`, `multiply` and `divide` (which returns `None` when dividing by zero),
2. a dictionary `OPERATIONS` from the symbol `"+"`, `"-"`, `"*"`, `"/"` to those functions,
3. `calculate(a, symbol, b)` that looks the symbol up and returns the answer, or raises a `ValueError` for an unknown symbol,
4. `run(lines)` that takes strings like `"6 * 7"`, splits them, converts the numbers and returns a list of answers, with `print` used only at the very end.

A challenge: add `**kwargs` to `calculate` for an optional `round_to` argument, and write a `make_scaler(factor)` that returns a function multiplying by `factor`.

## Mini interview Q&A

> [!interview] "Why is a mutable default argument dangerous?"
> Defaults are evaluated **once at definition time**, so a default list or dict is one shared object across calls and keeps its changes. Use `None` as the default and create the object inside the function.

> [!interview] "What do `*args` and `**kwargs` do?"
> In a definition they **collect** extra positional arguments into a tuple and extra keyword arguments into a dictionary. In a call they **unpack**: `f(*items, **options)`. They let wrappers and decorators forward arguments without knowing them.

> [!interview] "Explain Python's scope rules (LEGB)."
> A name is looked up in the **L**ocal scope, then any **E**nclosing function, then **G**lobal (module), then **B**uilt-ins. Assigning to a name inside a function makes it local for that whole function, so use `global` or `nonlocal` deliberately, or better, pass values in and return results.

> [!interview] "Does Python pass by value or by reference?"
> Neither exactly: it passes **a reference to the object, by value** ("pass by assignment"). Rebinding the parameter inside the function does not affect the caller; changing a mutable object that was passed in does. Module 06 draws this out.

> [!interview] "What does it mean that functions are first-class?"
> Functions are objects: you can store them in variables and data structures, pass them to other functions (`sorted(words, key=len)`), and return them. This is the basis for callbacks, decorators and closures.

## Quiz

1. What does a function return if it never reaches a `return`?
   - A) `0`
   - B) `""`
   - C) `None`
   - D) An error is raised
2. What is the difference between `print(x)` and `return x` in a function?
   - A) None
   - B) `print` shows it; `return` gives it back to the caller
   - C) `return` shows it on the screen
   - D) `print` ends the function
3. What does `def f(x, items=[])` do on every call that leaves out `items`?
   - A) Starts from a new empty list
   - B) Shares one list between all those calls
   - C) Raises an error
   - D) Uses `None`
4. Why does `count = count + 1` raise an error inside a function, when `count` is a global?
   - A) Globals cannot be read
   - B) Assigning makes `count` local, and it is read before it has a value
   - C) `+` is not allowed
   - D) Functions cannot use numbers
5. What does `def total(*numbers)` make `numbers` when called as `total(1, 2, 3)`?
   - A) A list
   - B) A set
   - C) A tuple
   - D) A dictionary
6. What does `area(*(3, 4))` do?
   - A) Passes the tuple as one argument
   - B) Spreads the tuple into two arguments
   - C) Multiplies by a pointer
   - D) Raises `SyntaxError`
7. What is `[f() for f in [lambda: n for n in range(3)]]`?
   - A) `[0, 1, 2]`
   - B) `[2, 2, 2]`
   - C) `[3, 3, 3]`
   - D) `[0, 0, 0]`
8. Which keyword lets an inner function assign to a variable of the function around it?
   - A) `global`
   - B) `local`
   - C) `outer`
   - D) `nonlocal`

<details>
<summary>Show Answer Key</summary>

1. **C**: `None`.
2. **B**: `print` shows, `return` gives back.
3. **B**: the default is made once and shared.
4. **B**: assigning makes the name local for the whole function.
5. **C**: a tuple.
6. **B**: the star spreads it into separate arguments.
7. **B**: every lambda sees the last `n`, 2.
8. **D**: `nonlocal`.

</details>

For more practice, take the full quiz set [Functions](/practice/quiz/python-functions/) (16 questions).

## Glossary

- **Function:** a named piece of code you can call many times.
- **Parameter:** a blank in the definition; **argument:** the value filled in at a call.
- **Return value:** what the call is replaced by; `None` if there is no `return`.
- **Default:** the value a parameter takes when the caller leaves it out.
- **Keyword argument:** an argument passed by name, `greet(name="Asha")`.
- **Scope:** where a name can be seen. Local is inside the function.
- **Closure:** an inner function that remembers variables of the call that made it.
- **Lambda:** a one-line function with no name.
- **Recursion:** a function that calls itself, needing a base case.

## Cheat sheet

```text
def f(a, b=1, *args, key, **kwargs):      return value  (no return -> None)
Defaults        evaluated ONCE -> use None for lists/dicts/sets
Markers         def f(a, /, b, *, c)      a positional-only, c keyword-only
*args / **kwargs   collect in a def, unpack in a call:  f(*xs, **opts)
Scope           LEGB: Local -> Enclosing -> Global -> Built-in
                assigning makes a name local; global / nonlocal rebind outer names
Closures        capture the VARIABLE (late binding) -> lambda n=n: n
Arguments       passed by object reference: rebinding is invisible, mutation is visible
Functions       are values: sorted(xs, key=len)  map/filter  callbacks  decorators
Recursion       needs a base case; depth limit ~1000, no tail-call optimisation
```

## Check yourself

> [!check]
> - I can explain the difference between a parameter and an argument
> - I can explain why a function that only prints returns `None`
> - I can call a function with keyword arguments in a different order
> - I know what `*args` and `**kwargs` collect
> - I can say why `count = count + 1` fails inside a function
> - I can explain the mutable default argument bug, and the fix

## Go deeper on the site

- [Names, references and mutability](../06-names-references-and-mutability/README.md): the next lesson, and the full story of why the default list is shared
- [Decisions and loops](../04-decisions-and-loops/README.md): the bodies most functions are made of
- [Python refresher: topic guide](../README.md): the nine lessons together

## Further reading and sources

- [The Python Tutorial: Defining Functions](https://docs.python.org/3/tutorial/controlflow.html#defining-functions) - parameters, defaults, `*args`, `**kwargs` and lambdas from the language's own tutorial.
- [Python scopes and namespaces](https://docs.python.org/3/tutorial/classes.html#python-scopes-and-namespaces) - the full rules for local, enclosing and global names.
- [Programming FAQ: default argument values](https://docs.python.org/3/faq/programming.html#why-are-default-values-shared-between-objects) - the official explanation of the mutable default surprise.

## Next

Next: [Names, references and mutability](../06-names-references-and-mutability/README.md).
