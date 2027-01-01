# Module 08: Capstone, an Expense Tracker

<!-- hero: lld -->
**Python Refresher · Lecture 9 of 9 · 45 minutes** · Prerequisites: Modules [00](../00-running-python-values-and-types/README.md) to [07](../07-errors-files-and-modules/README.md). Everything below uses something you have already met.

> [!sixty]
> 1. **A small program is data plus small functions that each do one job.** Here the data is a **list of dictionaries**, one per expense (`date`, `category`, `description`, `cents`), and the functions add to it, total it, print it and save it.
> 2. **Money is stored as whole cents in an `int`.** `12.50` is saved as `1250`; arithmetic is exact, and you format dollars and cents only when showing it (`f"{cents // 100:,}.{cents % 100:02d}"`).
> 3. **Validate at the edge and raise `ValueError` with a clear message.** `parse_amount` and `parse_date` only check and convert. The loop that receives the input is the one place that catches the error, and a bad entry never reaches the list.
> 4. **The questions are the patterns you know:** `sum(e["cents"] for e in expenses)`, `totals.get(key, 0) + cents` for groups, `max(..., key=...)`, and `sorted(..., key=...)` for the report, with f-string widths for the columns.
> 5. **Save as JSON in a `with` block, treat "no file yet" as "no data yet", and use `main()` under `if __name__ == "__main__":`.** When the same list is the first argument of every function, that is the hint to turn them into a class.

## Roadmap

This is the last lesson of the track, and the first that is a whole program. Nothing in it is new: every piece comes from lessons 00 to 07. The new skill is **design**: choosing the data, splitting the work into small functions, deciding where errors are caught, and testing each piece by hand. We build it **one step at a time**, running each step, until the complete program at the end. Every example runs on the page.

After this lesson you will be able to:

- break a small problem into data and functions
- validate input and report mistakes without crashing
- group and total records, and print them as an aligned report
- save to a file and load it back, and keep a half-written save from ruining the file
- see how a set of functions that share one list becomes a class

> [!key] A program is a handful of small functions that each do one job, working on a plain data structure. Here the data is a **list of dictionaries**, one per expense, and the functions add to it, add it up, print it and save it. The last step shows the same program as a **class**, which is where the next topic begins.

## A puzzle: the three that do not add up

An expense tracker adds up three small amounts in dollars, and a colleague checks the total:

```python
total = 0.10 + 0.20 + 0.30
print(total)
print(total == 0.6)
```

What does it print? Make your guess before you open the answer.

<details>
<summary>Answer</summary>

```text
0.6000000000000001
False
```

**`0.6000000000000001` and `False`.** Floats are binary approximations (Module 00), so three prices that add up to 0.60 on paper do not add up to exactly 0.6 in the program. A tracker that keeps dollars as floats will, sooner or later, show a total that is slightly off. That is why this program stores **whole cents** in an `int`: `10 + 20 + 30` is exactly `60`, and you divide by 100 only when you print.

</details>

## What we are building

An expense tracker. You give it expenses (a date, a category, a description and an amount) and it can total them, group them by category, print a report and remember them between runs.

Decisions made before writing any code, and the module each one comes from:

| Decision | Choice | From |
|----------|--------|------|
| One expense | A dictionary with `date`, `category`, `description`, `cents` | Module 03 |
| All expenses | A list of those dictionaries | Module 02 |
| Money | Whole **cents** as an `int`, never a float | Module 00 |
| Bad input | Raise `ValueError` with a clear message, and catch it where the data comes in | Module 07 |
| Saving | A JSON file | Module 07 |
| Layout | f-strings with widths | Module 01 |

Storing cents means `12.50` is saved as `1250`, and the arithmetic is exact. We turn it back into `12.50` only when we show it.

```mermaid
flowchart TD
    Input["Raw Text Input"] --> Validate["Validate at Edge (ValueError)"]
    Validate --> Store["List of Expense Dicts (cents as int)"]
    Store --> Report["Formatted Report via money()"]
    Store --> JSON["Atomic JSON Persistence"]
```

## Step 1: the data and showing money

```python
expenses = [
    {"date": "2024-05-01", "category": "food", "description": "lunch", "cents": 1250},
    {"date": "2024-05-02", "category": "transport", "description": "metro card", "cents": 3000},
    {"date": "2024-05-03", "category": "food", "description": "groceries", "cents": 5499},
]


def money(cents):
    return f"{cents // 100:,}.{cents % 100:02d}"


for expense in expenses:
    print(expense["date"], expense["description"], money(expense["cents"]))
print(money(123456789))
```

```text
2024-05-01 lunch 12.50
2024-05-02 metro card 30.00
2024-05-03 groceries 54.99
1,234,567.89
```

`money` is used by almost everything else, which is a good sign: it is one tiny function with one job. If you later want a currency symbol, you change it in one place.

## Step 2: adding expenses safely

Real input is messy: someone types `abc` for an amount, or a date that does not exist. We turn raw text into clean values in small functions that **raise** `ValueError` when the text is no good, and one function that puts an expense together.

First, parse the text:

```mermaid
flowchart TD
    Text["Raw text ('12.50')"] --> Parse{"Valid decimal text?"}
    Parse -- "No" --> Err1["Raise ValueError('not a number')"]
    Parse -- "Yes" --> Next["Proceed to range check"]
```

Then check the range and convert to whole cents:

```mermaid
flowchart TD
    Next["Parsed Decimal"] --> Range{"0 < amount < 1M?"}
    Range -- "No" --> Err2["Raise ValueError('out of range')"]
    Range -- "Yes" --> Whole{"Whole cents?"}
    Whole -- "No" --> Err3["Raise ValueError('fraction of a cent')"]
    Whole -- "Yes" --> Cents["int(amount * 100) -> 1250 cents"]
```

```python
from datetime import date
from decimal import Decimal, InvalidOperation


def money(cents):
    return f"{cents // 100:,}.{cents % 100:02d}"


def parse_amount(text):
    """'12.50' becomes 1250 cents; reject fractions of a cent."""
    try:
        amount = Decimal(text)
    except InvalidOperation:
        raise ValueError(f"not a number: {text!r}")
    if not amount.is_finite() or not 0 < amount < 1_000_000:
        raise ValueError("amount must be between 0 and 1,000,000")
    cents = amount * 100
    if cents != cents.to_integral_value():
        raise ValueError("amount must have at most two decimal places")
    return int(cents)


def parse_date(text):
    """Accepts YYYY-MM-DD only. Anything else raises ValueError."""
    try:
        if len(text) != 10:
            raise ValueError
        date.fromisoformat(text)
    except ValueError:
        raise ValueError(f"not a date (use YYYY-MM-DD): {text!r}")
    return text


def add_expense(expenses, date_text, category, description, amount_text):
    expense = {
        "date": parse_date(date_text),
        "category": category.strip().lower(),
        "description": description.strip(),
        "cents": parse_amount(amount_text),
    }
    expenses.append(expense)
    return expense


entries = [
    ("2024-05-01", "Food", " lunch ", "12.50"),
    ("2024-05-02", "transport", "metro", "abc"),
    ("2024-05-03", "food", "dinner", "-4"),
    ("2024-13-40", "food", "party", "20"),
    ("2024-05-04", "Fun", "cinema", "8.99"),
]

expenses = []
for entry in entries:
    try:
        added = add_expense(expenses, *entry)
    except ValueError as error:
        print("rejected:", error)
    else:
        print("added:", added["description"], money(added["cents"]))
print(len(expenses), "expenses kept")
```

```text
added: lunch 12.50
rejected: not a number: 'abc'
rejected: amount must be between 0 and 1,000,000
rejected: not a date (use YYYY-MM-DD): '2024-13-40'
added: cinema 8.99
2 expenses kept
```

Notice how the pieces cooperate:

- `parse_amount` and `parse_date` only **check and convert**. They do not know about lists or printing.
- `add_expense` builds the dictionary, cleaning the text with `strip()` and `lower()` (Module 01), so `"Food"` and `"food"` become the same category.
- The `for` loop is the only place that **catches** the error, because that is where the decision "what do we do about bad input?" belongs. A failed entry never reaches the list, because `add_expense` raised before the `append`.
- `*entry` spreads the five values of a tuple into the five parameters (Module 05).

`Decimal(text)` reads the typed price without going through a `float`. The code multiplies that exact decimal by 100, checks that the result is a whole number of cents, then converts it to `int`. It rejects a fraction of a cent instead of silently choosing a rounding rule. The float approach from Module 00 shows why that matters:

```python
print(4.35 * 100)
print(int(4.35 * 100))
print(round(4.35 * 100))
```

```text
434.99999999999994
434
435
```

`4.35 * 100` is a hair under 435, so `int` throws the fraction away and gives 434, one cent short. `round` gives 435 for this example, but the expense parser above does not rely on a float or an unspecified rounding policy.

## Step 3: totals, groups and the report

Now the useful part: answering questions about the expenses.

```python
def money(cents):
    return f"{cents // 100:,}.{cents % 100:02d}"


def total(expenses):
    return sum(e["cents"] for e in expenses)


def totals_by_category(expenses):
    totals = {}
    for e in expenses:
        totals[e["category"]] = totals.get(e["category"], 0) + e["cents"]
    return totals


def biggest(expenses):
    if not expenses:
        return None
    return max(expenses, key=lambda e: e["cents"])


def report(expenses):
    if not expenses:
        print("No expenses yet.")
        return
    print(f"{'Date':<12}{'Category':<12}{'Description':<16}{'Amount':>10}")
    print("-" * 50)
    for e in sorted(expenses, key=lambda e: e["date"]):
        print(f"{e['date']:<12}{e['category']:<12}{e['description']:<16}{money(e['cents']):>10}")
    print("-" * 50)
    print(f"{'Total':<40}{money(total(expenses)):>10}")
    print()
    grand_total = total(expenses)
    by_category = totals_by_category(expenses)
    for category, cents in sorted(by_category.items(), key=lambda pair: pair[1], reverse=True):
        print(f"{category:<12}{money(cents):>10}  {cents / grand_total:>6.1%}")


expenses = [
    {"date": "2024-05-03", "category": "food", "description": "groceries", "cents": 5499},
    {"date": "2024-05-01", "category": "food", "description": "lunch", "cents": 1250},
    {"date": "2024-05-02", "category": "transport", "description": "metro card", "cents": 3000},
    {"date": "2024-05-04", "category": "fun", "description": "cinema", "cents": 899},
]

report(expenses)
print()
top = biggest(expenses)
print("biggest:", top["description"], money(top["cents"]))
print(biggest([]))
```

```text
Date        Category    Description         Amount
--------------------------------------------------
2024-05-01  food        lunch                12.50
2024-05-02  transport   metro card           30.00
2024-05-03  food        groceries            54.99
2024-05-04  fun         cinema                8.99
--------------------------------------------------
Total                                       106.48

food             67.49   63.4%
transport        30.00   28.2%
fun               8.99    8.4%

biggest: groceries 54.99
None
```

Walk through the parts, because each is a lesson from earlier in the track:

- **`total`** is a generator inside `sum`, a one-line loop (Module 04).
- **`totals_by_category`** is the counting pattern from Module 03: `get(key, 0) + amount`.
- **`biggest`** uses `max` with a `key` function, like `sorted` in Module 02, and returns `None` for an empty list instead of crashing.
- **`report`** starts with a guard clause (`if not expenses: ... return`), then formats a table using widths and alignment from Module 01. It sorts the rows by date without changing the original list, and sorts the categories by amount, biggest first.

## Step 4: remembering between runs

A program that forgets everything when it stops is not much of a tracker. Saving is a few lines of `json`:

```python
import json


def save(expenses, filename):
    with open(filename, "w", encoding="utf-8") as file:
        json.dump(expenses, file, indent=2)


def load(filename):
    try:
        with open(filename, encoding="utf-8") as file:
            return json.load(file)
    except FileNotFoundError:
        return []


print(load("demo.json"))

save([{"date": "2024-05-01", "category": "food", "description": "lunch", "cents": 1250}], "demo.json")
print(load("demo.json"))
```

```text
[]
[{'date': '2024-05-01', 'category': 'food', 'description': 'lunch', 'cents': 1250}]
```

`load` treats "no file yet" as "no expenses yet", which is what you want the very first time the program runs. Our data is already plain lists, dictionaries, text and integers, so JSON saves it with no conversion.

## The complete program

Here is everything together as one program. It runs a scripted session (a real one would read from the keyboard or a web form): load what was saved; if nothing was saved yet, try six entries, two of them bad, and save the good ones; then print the report.

Press Run, and then press it **again**. The second time it says `loaded 4 saved expenses` and does not add anything: the program found the file the first run wrote. (In this page the file lives in your browser tab until you reload, so reloading starts fresh. On your own computer it would still be there tomorrow.)

<details>
<summary>Show the complete program</summary>

```python
import json
from datetime import date
from decimal import Decimal, InvalidOperation


# ---- showing money -------------------------------------------------------
def money(cents):
    return f"{cents // 100:,}.{cents % 100:02d}"


# ---- turning text into clean values --------------------------------------
def parse_amount(text):
    try:
        amount = Decimal(text)
    except InvalidOperation:
        raise ValueError(f"not a number: {text!r}")
    if not amount.is_finite() or not 0 < amount < 1_000_000:
        raise ValueError("amount must be between 0 and 1,000,000")
    cents = amount * 100
    if cents != cents.to_integral_value():
        raise ValueError("amount must have at most two decimal places")
    return int(cents)


def parse_date(text):
    try:
        if len(text) != 10:
            raise ValueError
        date.fromisoformat(text)
    except ValueError:
        raise ValueError(f"not a date (use YYYY-MM-DD): {text!r}")
    return text


def add_expense(expenses, date_text, category, description, amount_text):
    expense = {
        "date": parse_date(date_text),
        "category": category.strip().lower(),
        "description": description.strip(),
        "cents": parse_amount(amount_text),
    }
    expenses.append(expense)
    return expense


# ---- answering questions -------------------------------------------------
def total(expenses):
    return sum(e["cents"] for e in expenses)


def totals_by_category(expenses):
    totals = {}
    for e in expenses:
        totals[e["category"]] = totals.get(e["category"], 0) + e["cents"]
    return totals


def report(expenses):
    if not expenses:
        print("No expenses yet.")
        return
    print(f"{'Date':<12}{'Category':<12}{'Description':<16}{'Amount':>10}")
    print("-" * 50)
    for e in sorted(expenses, key=lambda e: e["date"]):
        print(f"{e['date']:<12}{e['category']:<12}{e['description']:<16}{money(e['cents']):>10}")
    print("-" * 50)
    grand_total = total(expenses)
    print(f"{'Total':<40}{money(grand_total):>10}")
    print()
    for category, cents in sorted(totals_by_category(expenses).items(), key=lambda pair: pair[1], reverse=True):
        print(f"{category:<12}{money(cents):>10}  {cents / grand_total:>6.1%}")


# ---- remembering ---------------------------------------------------------
def save(expenses, filename):
    with open(filename, "w", encoding="utf-8") as file:
        json.dump(expenses, file, indent=2)


def load(filename):
    try:
        with open(filename, encoding="utf-8") as file:
            return json.load(file)
    except FileNotFoundError:
        return []


# ---- putting it together -------------------------------------------------
def main():
    filename = "expenses.json"
    expenses = load(filename)
    print(f"loaded {len(expenses)} saved expenses")

    if not expenses:
        entries = [
            ("2024-05-01", "Food", "lunch", "12.50"),
            ("2024-05-02", "transport", "metro card", "30"),
            ("2024-05-03", "food", "groceries", "54.99"),
            ("2024-05-04", "fun", "cinema", "eight"),
            ("2024-05-31", "fun", "concert", "89.99"),
            ("2024-02-30", "fun", "party", "20"),
        ]
        for entry in entries:
            try:
                added = add_expense(expenses, *entry)
            except ValueError as error:
                print("rejected:", error)
            else:
                print("added:", added["description"], money(added["cents"]))
        save(expenses, filename)

    print()
    report(expenses)


if __name__ == "__main__":
    main()
```

```text
loaded 0 saved expenses
added: lunch 12.50
added: metro card 30.00
added: groceries 54.99
rejected: not a number: 'eight'
added: concert 89.99
rejected: not a date (use YYYY-MM-DD): '2024-02-30'

Date        Category    Description         Amount
--------------------------------------------------
2024-05-01  food        lunch                12.50
2024-05-02  transport   metro card           30.00
2024-05-03  food        groceries            54.99
2024-05-31  fun         concert              89.99
--------------------------------------------------
Total                                       187.48

fun              89.99   48.0%
food             67.49   36.0%
transport        30.00   16.0%
```

</details>

Everything in it is something you have already met. The only new idea is the **shape**: small functions, each doing one thing, each testable on its own, with `main` as the only function that knows the order of events.

## A preview: the same program as a class

Look at the functions above. Almost every one starts with the same parameter, `expenses`. That is a hint: the list and the functions that work on it belong together. A **class** bundles them:

```python
class ExpenseTracker:
    def __init__(self):
        self.expenses = []

    def add(self, date_text, category, description, cents):
        self.expenses.append(
            {"date": date_text, "category": category, "description": description, "cents": cents}
        )

    def total(self):
        return sum(e["cents"] for e in self.expenses)

    def by_category(self):
        totals = {}
        for e in self.expenses:
            totals[e["category"]] = totals.get(e["category"], 0) + e["cents"]
        return totals


tracker = ExpenseTracker()
tracker.add("2024-05-01", "food", "lunch", 1250)
tracker.add("2024-05-02", "transport", "metro card", 3000)
tracker.add("2024-05-03", "food", "groceries", 5499)

print(tracker.total())
print(tracker.by_category())
```

```text
9749
{'food': 6749, 'transport': 3000}
```

The list became `self.expenses`, something the object **remembers**. The functions became **methods**, and the `expenses` parameter became `self`. `tracker.total()` reads better than `total(expenses)`, and you can have several trackers at once, each with its own list. That is the whole beginning of object-oriented programming, and it is exactly where the next guide picks up: attributes, methods, `__init__`, and exercises such as the movie-ticket booking class.

## Exercises

These extend the tracker. Try each before opening the answer. Each answer is complete on its own.

### 1. Spending by month

Write `totals_by_month(expenses)` returning a dictionary such as `{"2024-05": 9649}`. (Hint: the first seven characters of the date are the year and month.)

<details>
<summary>Answer</summary>

```python
def totals_by_month(expenses):
    totals = {}
    for e in expenses:
        month = e["date"][:7]
        totals[month] = totals.get(month, 0) + e["cents"]
    return totals


expenses = [
    {"date": "2024-05-01", "category": "food", "description": "lunch", "cents": 1250},
    {"date": "2024-05-20", "category": "fun", "description": "cinema", "cents": 899},
    {"date": "2024-06-02", "category": "food", "description": "groceries", "cents": 5499},
]
print(totals_by_month(expenses))
```

```text
{'2024-05': 2149, '2024-06': 5499}
```

The same counting pattern as categories, with a different key: slicing the date text (Module 01).

</details>

### 2. Budget alerts

Given a dictionary of budgets per category in cents, such as `{"food": 6000, "fun": 1000}`, write `over_budget(expenses, budgets)` that returns the categories that have gone over, with how much over.

<details>
<summary>Answer</summary>

```python
def over_budget(expenses, budgets):
    spent = {}
    for e in expenses:
        spent[e["category"]] = spent.get(e["category"], 0) + e["cents"]

    alerts = {}
    for category, limit in budgets.items():
        if spent.get(category, 0) > limit:
            alerts[category] = spent[category] - limit
    return alerts


expenses = [
    {"date": "2024-05-01", "category": "food", "description": "lunch", "cents": 1250},
    {"date": "2024-05-03", "category": "food", "description": "groceries", "cents": 5499},
    {"date": "2024-05-04", "category": "fun", "description": "cinema", "cents": 899},
]
print(over_budget(expenses, {"food": 6000, "fun": 1000, "transport": 500}))
```

```text
{'food': 749}
```

Food is 6749 against a limit of 6000, so it is 749 over. Fun is under, and transport has no spending at all (`spent.get(category, 0)`).

</details>

### 3. Deleting an expense

Write `delete_expense(expenses, index)` that removes and returns the expense at that position, and raises a `ValueError` with a clear message when there is no such position.

<details>
<summary>Answer</summary>

```python
def delete_expense(expenses, index):
    if not 0 <= index < len(expenses):
        raise ValueError(f"no expense at position {index}; there are {len(expenses)}")
    return expenses.pop(index)


expenses = [
    {"date": "2024-05-01", "category": "food", "description": "lunch", "cents": 1250},
    {"date": "2024-05-02", "category": "fun", "description": "cinema", "cents": 899},
]

print(delete_expense(expenses, 0)["description"])
print(len(expenses))
try:
    delete_expense(expenses, 5)
except ValueError as error:
    print("rejected:", error)
```

```text
lunch
1
rejected: no expense at position 5; there are 1
```

We check the position ourselves so the caller gets a message that makes sense for this program, instead of a bare `IndexError`.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. They are the three parts of the tracker you just read, one at a time.

- **[Parse an Amount to Cents](/practice/code/parse-amount-to-cents/):** validate at the edge, convert, and raise a clear `ValueError`.
- **[Spending by Month](/practice/code/spending-by-month/):** group records with a dictionary and report in order.
- **[Over-Budget Categories](/practice/code/over-budget-categories/):** compare totals with limits and sort the answer.

## Quiz

1. Why does the tracker store money as whole cents in an `int`?
   - A) Integers are faster to print
   - B) Python has no `float` type
   - C) Whole numbers add up exactly, with no 0.1 + 0.2 style drift
   - D) JSON cannot hold decimals
2. Where should the program catch the `ValueError` raised by `parse_amount`?
   - A) Inside `parse_amount` itself
   - B) In the loop that receives the input, so it can show the message and ask again
   - C) Nowhere; the program should crash
   - D) In `save`
3. What does `totals.get(category, 0) + cents` do?
   - A) Adds the amount to the running total, starting from 0 for a new category
   - B) Raises `KeyError` for a new category
   - C) Replaces the total with `cents`
   - D) Removes the category
4. Which call gives the category with the biggest total from a dictionary `totals`?
   - A) `sorted(totals)[0]`
   - B) `min(totals, key=totals.get)`
   - C) `totals.max()`
   - D) `max(totals, key=totals.get)`
5. What does `f"{name:<10}{money(cents):>8}"` do when `money(cents)` returns a dollars-and-cents string?
   - A) Pads the name to 10 characters, left-aligned, and shows the formatted amount in 8 characters, right-aligned
   - B) Raises an error
   - C) Rounds the name
   - D) Prints the amount in cents
6. What should `load()` do when the data file does not exist yet?
   - A) Crash, so the user notices
   - B) Create a corrupt file
   - C) Ask the user for a path
   - D) Return an empty list, because "no file yet" means "no data yet"
7. What does `json.dump` do to the tuple `(1, 2)`?
   - A) Writes `[1, 2]`, so it comes back as a list
   - B) Keeps it as a tuple
   - C) Raises an error
   - D) Writes it as text `"(1, 2)"`
8. When is it time to turn the functions into a class?
   - A) Never; classes are slower
   - B) As soon as a program has more than one function
   - C) When the same data is the first argument of every function, so data and behaviour belong together
   - D) Only when the program is saved to a file

<details>
<summary>Show Answer Key</summary>

1. **C**: whole numbers are exact.
2. **B**: the function only checks and raises; the loop decides what to do.
3. **A**: `get` with a default starts a new category at 0.
4. **D**: `max` with `key=totals.get` compares the totals and returns the key.
5. **A**: `<10` left-aligns in 10 characters, `>8,.2f` right-aligns a 2-decimal number in 8.
6. **D**: a missing file is the normal first run.
7. **A**: JSON has no tuples.
8. **C**: shared data plus the functions that use it is a class.

</details>

For more practice, take the full quiz set [Capstone: an expense tracker](/practice/quiz/python-capstone-expense-tracker/) (16 questions).

## Glossary

- **Cents:** money kept as a whole number of the smallest unit, so arithmetic is exact.
- **Validate:** check input and refuse it with a clear error before it enters the data.
- **Edge of the program:** the place where outside data arrives (input, files); where checking belongs.
- **Record:** one item of data, here a dictionary for one expense.
- **Grouping:** adding up records by a key with a dictionary.
- **`main()`:** the function that runs the program, called under `if __name__ == "__main__":`.
- **Atomic save:** write to a temporary file, then swap it in, so a crash never leaves half a file.
- **Class:** data plus the functions that work on it, bundled into one object.

## Where to go from here

- **Go deeper on what you just saw:** [Classes and objects](../../../lld/01-classes-objects-and-oop-building-blocks/README.md) and the [object-oriented programming guide](/topics/oop-python/) turn the class preview above into a full topic, with coding exercises.
- **Practice:** the [Practice](/practice/) section has Python problems that run in the browser.

## Edge cases interviewers poke at

> [!pitfall]
> **Real programs fail in the boring places: money stored as floats, half-written files, bad input, and hidden global state.** A few small habits, all from earlier modules, remove most of those failures.

Money as whole cents survives addition exactly; floats do not:

```python
float_total = 0.10 + 0.20 + 0.30
cents_total = 10 + 20 + 30
print(float_total, float_total == 0.6)
print(cents_total, f"{cents_total / 100:.2f}")
```

```text
0.6000000000000001 False
60 0.60
```

Saving over the old file directly can leave it half-written if the program stops mid-save. Write to a temporary file in the same folder, then swap it in; `os.replace` is atomic on the same disk:

```python
import json
import os
from pathlib import Path


def save_atomic(path, data):
    path = Path(path)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, indent=2), encoding="utf-8")
    os.replace(tmp, path)          # all-or-nothing swap


target = Path("expenses_atomic.json")
save_atomic(target, [{"description": "tea", "amount_cents": 250}])
save_atomic(target, [{"description": "tea", "amount_cents": 250},
                     {"description": "bus", "amount_cents": 400}])
print([e["description"] for e in json.loads(target.read_text(encoding="utf-8"))])
print(sorted(p.name for p in Path(".").glob("expenses_atomic*")))
```

```text
['tea', 'bus']
['expenses_atomic.json']
```

Validate at the edge of the program and keep the inside simple. A function that **returns a new list** is easier to test than one that edits a global:

```python
def add_expense(expenses, description, amount_cents):
    if not description.strip():
        raise ValueError("description is required")
    if amount_cents <= 0:
        raise ValueError("amount must be positive")
    return [*expenses, {"description": description.strip(), "amount_cents": amount_cents}]


before = []
after = add_expense(before, " lunch ", 1250)
print(before, after)

try:
    add_expense(after, "", 5)
except ValueError as e:
    print("rejected:", e)
```

```text
[] [{'description': 'lunch', 'amount_cents': 1250}]
rejected: description is required
```

## Mini interview Q&A

<details>
<summary><strong>1. Why store money as an integer number of cents? [BASIC]</strong></summary>

Floats cannot represent most decimal fractions exactly, so totals can drift (`0.1 + 0.2`). Integers are exact: add amounts in cents and format them for display with `f"{cents // 100:,}.{cents % 100:02d}"`. Parse price text with `Decimal` before converting it to cents, as this project does.

</details>

<details>
<summary><strong>2. A list of dictionaries, or a class? How do you decide? [SCENARIO]</strong></summary>

A list of dictionaries is fine for a small script and maps directly to JSON. Move to a class (or a `dataclass`) when the **same data and the functions that use it travel together**, when you need validation in one place, or when more than one part of the program shares the state. That step is the topic of the next track.

</details>

<details>
<summary><strong>3. How do you keep the saved file from being corrupted? [SCENARIO]</strong></summary>

Write the new content to a temporary file in the same folder and then `os.replace` it over the old one, so readers see either the old file or the new one, never half of one. For many writers or large data, move to a database such as SQLite.

</details>

<details>
<summary><strong>4. How would you test this program? [SCENARIO]</strong></summary>

Keep logic in small functions that take data in and return data out (no `input()` or file access inside), then check them with plain `assert`s or `pytest`: valid input, empty description, negative amount, an empty list. Test the file code once with a temporary directory.

</details>

<details>
<summary><strong>5. What would you change to make it production-ready? [SCENARIO]</strong></summary>

Validate and parse input at the boundary, use `Decimal` or cents, handle a missing or corrupt data file explicitly, write atomically, add logging instead of `print`, put the code in a package with a `main()` entry point, add type hints and tests, and consider a database once there is concurrent use.

</details>

## Cheat sheet

```text
Shape        small functions, each doing ONE job, on plain data (list of dicts) -> later a class
Money        parse text with Decimal; store integer cents; format: f"{cents // 100:,}.{cents % 100:02d}"
Input        validate at the edge: strip, convert, range-check, raise ValueError with a clear message
Functions    take data in, RETURN data out; avoid hidden globals; no I/O inside logic
Persistence  json.dumps(indent=2) -> temp file -> os.replace(tmp, real)   (atomic save)
Errors       catch the specific error you can handle (FileNotFoundError, JSONDecodeError, ValueError)
Structure    main() + if __name__ == "__main__": main()
Next step    dataclass / class when data + behaviour belong together
```

## Check yourself

> [!check]
> - I can say why money is stored as whole cents
> - I can explain why `parse_amount` raises an error and the loop is where it is caught
> - I can total and group records with a loop and a dictionary
> - I can print an aligned table with f-string widths
> - I can save a list of dictionaries to a file and load it back
> - I can explain why a list and the functions that work on it are a candidate for a class

## Further reading and sources

- [The Python Tutorial: Classes](https://docs.python.org/3/tutorial/classes.html) - the official introduction to the next step.
- [datetime: date.fromisoformat](https://docs.python.org/3/library/datetime.html#datetime.date.fromisoformat) - the date check used in `parse_date`.
- [json: encoder and decoder](https://docs.python.org/3/library/json.html) - everything `save` and `load` rely on.
- [PEP 8: the style guide for Python code](https://peps.python.org/pep-0008/) - naming and layout conventions the functions above follow.

## Next

This is the last lesson of the track. Continue with [Classes and objects](../../../lld/01-classes-objects-and-oop-building-blocks/README.md).
