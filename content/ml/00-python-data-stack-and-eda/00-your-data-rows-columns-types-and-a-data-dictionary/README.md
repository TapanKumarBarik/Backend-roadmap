# Your Data: Rows, Columns, Types and a Data Dictionary

## What You Will Learn

- Say what one row of a table stands for, which columns are features and which one is the target, and why that decides how you may split the data.
- Name the kind of each column (numeric, categorical, ordinal, boolean, datetime, text, id), say what a model can and cannot do with it, and tell it apart from how pandas happens to store it.
- Write a data dictionary for a table and check the table against it in a few lines of Python, and run a short "before you model" audit.

## Before You Start

- Short Python programs (lists, dictionaries, `for` loops, functions), and having used pandas to read a CSV file and look at `df.dtypes`. [Pandas Series, DataFrames and Indexing](../04-pandas-series-dataframes-and-indexing/README.md) covers that in depth; nothing here needs more. No machine learning is needed for sections 1 to 7.
- Lessons that go deeper on what this one names: [NumPy arrays and dtypes](../01-numpy-ndarrays-dtypes-and-memory-layout/README.md), [Data Cleaning](../06-data-cleaning-missing-values-and-outliers/README.md) (what to do with the problems found here) and [Systematic EDA and Leakage Checks](../09-systematic-eda-univariate-bivariate-and-leakage-checks/README.md). The idea of a fair test is in [Train, Validation and Test Splits](../../01-ml-foundations-and-evaluation/02-train-validation-test-splits-and-data-leakage/README.md).

## How to Read This Lesson

| Level | Sections | Reading time | You will be able to |
|---|---|---|---|
| Core | In 60 Seconds, Why This Matters, and sections 1 to 5 | about 15 minutes | Describe a table as rows, columns, kinds and a target, say when the label arrives, and run a data dictionary check |
| Hands-on | 6 to 11, and Practice | about 19 minutes, plus running the programs | Declare types in pandas, measure label noise, see how an id misleads a model, check a real description, and audit a table |
| Advanced | 12, and the advanced practice | optional, about 3 minutes | Keep columns that do not exist at prediction time out of a model, by making the dictionary decide |

Reading time counts the prose at 210 words a minute, with code and its output left out; running the programs and the practice take longer.

## In 60 Seconds

A model learns from a table, and every mistake it makes later can be traced to something in that table: a row that is not what you thought, a column whose meaning you guessed, a label that was wrong or arrived late. Before any model, write down six things.

| Ask | What to write down | In the ticket table of section 1 |
|---|---|---|
| What is one row? | What a row stands for, and whether an entity can appear twice | One ticket; 8 customers have 12 tickets |
| What is each column's kind? | Numeric, categorical, ordinal, boolean, datetime, text or id | `tier` is ordinal; `customer_id` is an id |
| Where did the values come from? | Who or what recorded each one, and when | Logged by the support tool |
| Who made the target? | A person, a rule or an outcome; how noisy; how late | "Resolved in 24 hours" is known 24 hours later |
| What may the table contain? | Allowed values, ranges, missing, unique | A dictionary and a check function |
| What exists at prediction time? | Which columns you will have in use | Closing time does not exist when a ticket opens |

You do this at the start of every project and again whenever a number looks too good. The number that tells you it worked is the count of problems the dictionary check finds: 0 on the clean ticket table and 6 on the same table with six faults put in. The one that warns you is a score you cannot explain: adding a ticket number to a model raised its accuracy from 0.728 to 0.826 on a random hold-out, and to only 0.731 on later rows, no better than the 0.731 of always answering the biggest class (section 8).

> [!TIP]
> **The Golden Rule of Your Data:** Write down what a row is, what each column means and when it is known, before you fit anything, and keep it in code that checks the table. A model can only be as right as the table's description of the world, and the description lives nowhere unless you write it.

---

## Why This Matters (Core)

You are given a table and asked for a model. The columns have names like `s5`, `flag2` and `tier`, and nobody is sure whether an empty cell means "not recorded" or "not applicable". You can fit a model in five lines, and the number it returns will look like a result.

That is the risk: a model never says "I do not understand this column". It treats a zip code as a quantity, an id as evidence and a label that was filled in afterwards as if it had been there all along. This lesson is the cheap work before the model: knowing what the table is.

> **A constructed scenario, not a documented incident.** The support-ticket table (twelve rows, then simulated tables of thousands) is invented for teaching, so that every number can be checked by hand and by program. Section 9 and the exercise on the diabetes table use data sets that ship with scikit-learn.

## 1. One Row, Many Columns, One Target (Core)

A table has **rows** and **columns**. A row is one **observation**: one thing that was measured or recorded. Each column is one property of it. For a model, the columns split into two groups:

- the **features** (also called inputs, predictors or X): what you will know when you use the model;
- the **target** (also called the label, response or y): the thing you want the model to predict.

Here is a table of twelve support tickets, invented for this lesson. Each row is a ticket, and the question is whether it was resolved within 24 hours of being opened:

| ticket_id | customer_id | created_at | channel | tier | is_repeat | message | first_reply_minutes | resolved_in_24h |
|---|---|---|---|---|---|---|---|---|
| T0001 | 0412 | 2026-03-02 09:14 | email | gold | False | Cannot log in after the update | 35 | 1 |
| T0002 | 0077 | 2026-03-02 10:40 | chat | silver | True | Invoice shows two charges | 12 | 1 |
| T0007 | 0077 | 2026-03-04 09:30 | phone | silver | True | Second charge again | (empty) | 0 |
| ... | ... | ... | ... | ... | ... | ... | ... | ... |

(Three of the twelve rows; the program below holds all of them.) Three questions come before any code.

**What does one row stand for?** A ticket, not a customer. Customer 0412 has two tickets, so the table is not twelve independent people. This is called the **grain** of the table, and it decides how you may split it: if tickets of one customer land in both the training and the test rows, the model can recognise the customer instead of learning anything general. [Train, Validation and Test Splits](../../01-ml-foundations-and-evaluation/02-train-validation-test-splits-and-data-leakage/README.md) says more.

**Which column is the target?** `resolved_in_24h`. Everything else is a candidate feature, and "candidate" matters: a column is only a feature if you will have its value at the moment you use the model (section 12).

**What does a count mean?** The share of tickets resolved in 24 hours is not the share of customers who were helped. The program counts the same table both ways:

```python
"""One row, many columns, one target: the twelve support tickets of this lesson (a constructed table, invented for teaching), as plain Python.

Standard library only, so it runs in the page. Each ticket is one row: a dictionary from column name to value.
"""
TICKETS = [
    # ticket, customer, created, channel, tier, repeat, message, first reply (minutes), resolved within 24 h (the TARGET)
    ("T0001", "0412", "2026-03-02 09:14", "email", "gold", False, "Cannot log in after the update", 35, 1),
    ("T0002", "0077", "2026-03-02 10:40", "chat", "silver", True, "Invoice shows two charges", 12, 1),
    ("T0003", "0413", "2026-03-02 13:05", "phone", "bronze", False, "Where is my parcel?", 4, 1),
    ("T0004", "0412", "2026-03-03 08:55", "email", "gold", True, "Login still fails", 58, 0),
    ("T0005", "0291", "2026-03-03 11:20", "chat", "bronze", False, "How do I change my address", 7, 1),
    ("T0006", "0150", "2026-03-03 16:02", "email", "silver", False, "Refund not received", 190, 0),
    ("T0007", "0077", "2026-03-04 09:30", "phone", "silver", True, "Second charge again", None, 0),
    ("T0008", "0520", "2026-03-04 12:45", "chat", "bronze", False, "App crashes on start", 21, 1),
    ("T0009", "0291", "2026-03-05 10:10", "email", "bronze", True, "Address change did not save", 44, 0),
    ("T0010", "0600", "2026-03-05 14:33", "chat", "gold", False, "Cannot export my data", 9, 1),
    ("T0011", "0150", "2026-03-06 09:00", "phone", "silver", True, "Refund still missing", None, 0),
    ("T0012", "0733", "2026-03-06 15:20", "email", "bronze", False, "Question about plans", 63, 1),
]
COLUMNS = ["ticket_id", "customer_id", "created_at", "channel", "tier", "is_repeat", "message", "first_reply_minutes", "resolved_in_24h"]
rows = [dict(zip(COLUMNS, t)) for t in TICKETS]

print(f"{len(rows)} rows and {len(COLUMNS)} columns")
print("one row:", rows[3])
target = "resolved_in_24h"
features = [c for c in COLUMNS if c != target]
print(f"target: {target}; {len(features)} candidate features: {features}")

# What does one row stand for? A ticket. A customer can have several tickets.
per_customer = {}                       # customer -> the targets of that customer's tickets
for r in rows:
    per_customer.setdefault(r["customer_id"], []).append(r[target])
print(f"\n{len(per_customer)} customers, so {len(rows)} tickets are not {len(rows)} independent customers")
for customer, targets in per_customer.items():
    if len(targets) > 1:
        print(f"  customer {customer} has {len(targets)} tickets, targets {targets}")

# The same target, counted per ticket and per customer, gives different numbers.
per_ticket_rate = sum(r[target] for r in rows) / len(rows)
per_customer_rate = sum(1 for targets in per_customer.values() if max(targets) == 1) / len(per_customer)
print(f"\nshare of tickets resolved within 24 h: {per_ticket_rate:.3f}")
print(f"share of customers with at least one ticket resolved within 24 h: {per_customer_rate:.3f}")
```

**Observed output (Python 3.13.14, standard library only; the Run button in the page prints the same text):**

```text
12 rows and 9 columns
one row: {'ticket_id': 'T0004', 'customer_id': '0412', 'created_at': '2026-03-03 08:55', 'channel': 'email', 'tier': 'gold', 'is_repeat': True, 'message': 'Login still fails', 'first_reply_minutes': 58, 'resolved_in_24h': 0}
target: resolved_in_24h; 8 candidate features: ['ticket_id', 'customer_id', 'created_at', 'channel', 'tier', 'is_repeat', 'message', 'first_reply_minutes']

8 customers, so 12 tickets are not 12 independent customers
  customer 0412 has 2 tickets, targets [1, 0]
  customer 0077 has 2 tickets, targets [1, 0]
  customer 0291 has 2 tickets, targets [1, 0]
  customer 0150 has 2 tickets, targets [0, 0]

share of tickets resolved within 24 h: 0.583
share of customers with at least one ticket resolved within 24 h: 0.875
```

What to notice:

- **12 rows, but 8 customers.** Four customers have two tickets each.
- **0.583 against 0.875.** 58.3% of the tickets were resolved in time, and 87.5% of the customers had at least one ticket resolved in time. Both are true; they answer different questions, and the model learns the first.
- **Three customers' second tickets went unresolved.** Their targets are `[1, 0]`: in this small table a repeat contact was less often resolved in time. That may be a pattern worth a column (`is_repeat` is exactly that), and it also shows why the rows are not independent.

## 2. Seven Kinds of Column (Core)

Python stores every cell as a number or a string, and that tells you little. What matters for a model is the **kind** of the column: what the values mean, and so what you may do to them. Seven kinds cover almost every table:

| Kind | Example in the tickets | What a model can do with it | The trap |
|---|---|---|---|
| Numeric | `first_reply_minutes` | Arithmetic is meaningful: differences, averages, ratios | Missing values; a unit nobody wrote down |
| Categorical | `channel` (email, chat, phone) | Turn each value into its own yes/no column | Coding it 0, 1, 2 invents an order and a distance |
| Ordinal | `tier` (bronze, silver, gold) | Use the order, not the gaps | Treating the steps as equal: is gold twice silver? |
| Boolean | `is_repeat`, the target | Two values; code as 0 and 1 | A missing value makes it three-valued |
| Datetime | `created_at` | Take parts (hour, weekday) and differences; use it to split by time | A raw timestamp is not a number a model can use; time zones |
| Text | `message` | Turn into numbers (word counts, embeddings) first | Every value is different, so it cannot be a category |
| Id | `ticket_id`, `customer_id` | Name a row or a customer; join on it; never do arithmetic on it | It looks like a number, and a model can memorise it |

The kind is a statement about the meaning, not about the storage. Ask three questions: does the order of the values mean something, does a difference, does a ratio? A first-reply time passes all three, a tier only the first, and a customer number none, however many digits it has.

A program cannot decide this for you. The next one guesses the kind of each ticket column from the values alone, and prints beside it what a person who knows the data says:

```python
"""Guess the KIND of each column from its values alone, then compare the guess with what a person who knows the data says.

Standard library only, so it runs in the page. The same twelve constructed support tickets as the first program (columns only, to keep this short).
"""
from datetime import datetime

COLUMNS = {
    "ticket_id": ["T0001", "T0002", "T0003", "T0004", "T0005", "T0006", "T0007", "T0008", "T0009", "T0010", "T0011", "T0012"],
    "customer_id": ["0412", "0077", "0413", "0412", "0291", "0150", "0077", "0520", "0291", "0600", "0150", "0733"],
    "created_at": ["2026-03-02 09:14", "2026-03-02 10:40", "2026-03-02 13:05", "2026-03-03 08:55", "2026-03-03 11:20", "2026-03-03 16:02",
                   "2026-03-04 09:30", "2026-03-04 12:45", "2026-03-05 10:10", "2026-03-05 14:33", "2026-03-06 09:00", "2026-03-06 15:20"],
    "channel": ["email", "chat", "phone", "email", "chat", "email", "phone", "chat", "email", "chat", "phone", "email"],
    "tier": ["gold", "silver", "bronze", "gold", "bronze", "silver", "silver", "bronze", "bronze", "gold", "silver", "bronze"],
    "is_repeat": [False, True, False, True, False, False, True, False, True, False, True, False],
    "message": ["Cannot log in after the update", "Invoice shows two charges", "Where is my parcel?", "Login still fails", "How do I change my address",
                "Refund not received", "Second charge again", "App crashes on start", "Address change did not save", "Cannot export my data",
                "Refund still missing", "Question about plans"],
    "first_reply_minutes": [35, 12, 4, 58, 7, 190, None, 21, 44, 9, None, 63],
    "resolved_in_24h": [1, 1, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1],
}
# What a person who knows the data says. Nothing in the values alone can tell you the order of the tiers.
KNOWN = {"ticket_id": "id", "customer_id": "id", "created_at": "datetime", "channel": "categorical", "tier": "ordinal (bronze < silver < gold)",
         "is_repeat": "boolean", "message": "text", "first_reply_minutes": "numeric", "resolved_in_24h": "boolean (the target)"}


def is_datetime(v):
    try:
        datetime.strptime(v, "%Y-%m-%d %H:%M")
        return True
    except (TypeError, ValueError):
        return False


def guess_kind(values):
    present = [v for v in values if v is not None]
    distinct = len(set(present))
    if all(isinstance(v, bool) for v in present):
        return "boolean"
    if all(isinstance(v, str) and is_datetime(v) for v in present):
        return "datetime"
    if all(isinstance(v, str) and v.isdigit() for v in present):
        return "id (digits kept as text)"
    if all(isinstance(v, str) for v in present):
        if distinct == len(present) and all(" " in v for v in present):
            return "text"
        if distinct == len(present):
            return "id"
        return "categorical"
    if set(present) <= {0, 1}:
        return "boolean (0 or 1)"
    return "numeric"


print(f"{'column':22s}{'guessed from the values':28s}what a person who knows the data says")
for name, values in COLUMNS.items():
    print(f"{name:22s}{guess_kind(values):28s}{KNOWN[name]}")

# The same customer numbers, stored as integers (what many readers do with a column of digits).
as_integers = [int(v) for v in COLUMNS["customer_id"]]
print(f"\ncustomer_id stored as integers {as_integers[:4]}...: guessed as {guess_kind(as_integers)!r}, and '0077' has become {as_integers[1]}")
print(f"the mean of customer_id would be {sum(as_integers) / len(as_integers):.1f}, a number that means nothing")
```

**Observed output (Python 3.13.14, standard library only; the Run button in the page prints the same text):**

```text
column                guessed from the values     what a person who knows the data says
ticket_id             id                          id
customer_id           id (digits kept as text)    id
created_at            datetime                    datetime
channel               categorical                 categorical
tier                  categorical                 ordinal (bronze < silver < gold)
is_repeat             boolean                     boolean
message               text                        text
first_reply_minutes   numeric                     numeric
resolved_in_24h       boolean (0 or 1)            boolean (the target)

customer_id stored as integers [412, 77, 413, 412]...: guessed as 'numeric', and '0077' has become 77
the mean of customer_id would be 343.8, a number that means nothing
```

![A table drawn as a figure: the nine columns of the ticket table, each with its kind as a coloured label, an example value and what a model can do with it. The target is marked.](images/column-kinds.svg)

*The ticket table, one row per column: kind, example and what the model may do.*

What to notice:

- **It missed the order of `tier`.** Nothing in the strings "bronze", "silver", "gold" says which is lowest; only a person can supply that, which is the first reason to write a dictionary.
- **`customer_id` was an id only because the digits were kept as text.** Stored as integers (412, 77, 413, ...) the same column is guessed numeric, its leading zeros are gone ("0077" became 77), and its mean, 343.8, is a number that means nothing. Section 6 shows pandas doing exactly this.

## 3. How the Data Got Here (Core)

Every value was produced by something: a person typing, a sensor, a form, a rule in a program, and how it was produced decides how far you can trust it. The ticket table was made like this:

```mermaid
flowchart TD
    A["A customer writes in"] --> B["The support tool logs a row: id, time, channel"]
    B --> C["An agent works the ticket and closes it"]
    D["Closing sets the label: resolved or not, and when"]
    C --> D
    D --> E["A nightly export becomes your table"]
```

The features were logged by software when the ticket was opened; the label was set by a person clicking "resolved" some time later. Three things follow, and the third is the easiest to miss.

1. **A feature can be missing for a reason.** A phone ticket may have no first-reply time because nobody logged the call (the two empty cells in the table are both phone tickets). "Empty" then means "not recorded", not "no reply".
2. **A label made by a person is noisy.** Two agents can close similar tickets differently. Section 7 measures how much noise a pair of labellers implies.
3. **A label can arrive late.** "Resolved within 24 hours" is not known for a ticket opened five hours ago, even if it is still open. A simple export treats "not yet resolved" as "not resolved in 24 hours", and the newest rows are mislabelled.

The third is measurable. The program simulates a 60-day ticket log (about 200 tickets a day, hours to resolve drawn from a distribution with a mean of 20 hours) and takes the export at noon of day 60. It compares the true rate for each day with the rate the export shows:

```python
"""A label that arrives late. The target 'resolved within 24 hours' cannot be known until 24 hours after a ticket is opened.

Standard library only, so it runs in the page. A SIMULATED ticket log (constructed, seeded): 60 days, about 200 tickets a day, hours to resolve drawn from an
exponential distribution with a mean of 20 hours. The table is exported at hour 1,428 (noon of day 60), and we ask what the export says about each day.
"""
import random

rng = random.Random(7)
EXPORT = 59 * 24 + 12.0                          # hours since the start of day 1: noon of day 60
tickets = []
for _ in range(int(200 * EXPORT / 24)):
    opened = rng.uniform(0, EXPORT)               # when the ticket was opened, in hours since the start of day 1
    hours_to_resolve = rng.expovariate(1 / 20)
    tickets.append((opened, hours_to_resolve))

def true_label(t):                                # what the label will be once everything has happened
    return int(t[1] <= 24)

def exported_label(t):                            # what the table says at export time: a ticket still open counts as "not resolved in 24 h"
    opened, hours = t
    return int(hours <= 24 and opened + hours <= EXPORT)

def label_known(t):                               # 24 hours have passed, or the ticket was already resolved in time
    opened, hours = t
    return EXPORT >= opened + 24 or (hours <= 24 and opened + hours <= EXPORT)

print(f"{'day':>4s}{'tickets':>9s}{'true rate':>11s}{'rate in the export':>20s}{'label not yet known':>21s}")
for day in (1, 30, 57, 58, 59, 60):
    todays = [t for t in tickets if (day - 1) * 24 <= t[0] < day * 24]
    true_rate = sum(true_label(t) for t in todays) / len(todays)
    export_rate = sum(exported_label(t) for t in todays) / len(todays)
    unknown = sum(not label_known(t) for t in todays) / len(todays)
    print(f"{day:4d}{len(todays):9d}{true_rate:11.3f}{export_rate:20.3f}{unknown:20.1%}")

last_day = [t for t in tickets if 59 * 24 <= t[0]]
older = [t for t in tickets if t[0] < 55 * 24]
print(f"\nrate over days 1 to 55: {sum(exported_label(t) for t in older) / len(older):.3f};  over day 60 in the export: {sum(exported_label(t) for t in last_day) / len(last_day):.3f}")
print("rows an analyst should drop from a training table made at this export (label not yet known):", sum(not label_known(t) for t in tickets), "of", len(tickets))
```

**Observed output (Python 3.13.14, standard library only; the Run button in the page prints the same text):**

```text
 day  tickets  true rate  rate in the export  label not yet known
   1      220      0.682               0.682                0.0%
  30      188      0.691               0.691                0.0%
  57      205      0.673               0.673                0.0%
  58      212      0.717               0.717                0.0%
  59      206      0.757               0.728               15.0%
  60       88      0.716               0.239               76.1%

rate over days 1 to 55: 0.701;  over day 60 in the export: 0.239
rows an analyst should drop from a training table made at this export (label not yet known): 98 of 11900
```

![Two bars per day for six days of the simulated log: the true share resolved within 24 hours, which stays near 0.7 on every day, and the share shown by the export, which is the same until day 58 and then falls to 0.728 on day 59 and 0.239 on day 60.](images/label-delay.svg)

*The older days are right; the newest ones are not yet true in the export.*

What to notice:

- **Days 1 to 58 are exact,** because every ticket on those days is more than 24 hours old.
- **Day 60 shows 0.239 where the truth is 0.716,** and 76.1% of its tickets have a label that cannot be known yet. A model trained on that day learns that "ticket opened this morning" means "not resolved".
- **The fix is a rule, not a model.** Train only on tickets old enough that their label is final: here, drop the 98 of 11,900 rows whose label is not yet known. And hold out by time, so that the test rows come after the training rows, because that is how the model will be used.

## 4. The Data Dictionary (Core)

A **data dictionary** is a table that says, for each column, what it is. It is the one document that turns "the table" into something you and the next person can reason about. At a minimum, for each column:

| Field | Question it answers | Example (`first_reply_minutes`) |
|---|---|---|
| name | What is it called in the table? | `first_reply_minutes` |
| kind | Numeric, categorical, ... | numeric |
| dtype | How is it stored? | `float64` |
| meaning and unit | What does a value stand for? | Minutes until the first reply; empty if the phone call was not logged |
| allowed | Which values, or what range? | 0 to 10,080 (a week) |
| missing | May it be empty, and what does empty mean? | Yes |
| known at prediction time | Will I have it when the model is used? | No (section 12 explains why this matters) |

A dictionary in a document goes out of date; one in code can be run against every new table. The program holds the ticket dictionary as a list of Python dictionaries and defines `problems(df, dictionary)`, which returns one sentence for each mismatch: a missing or unexpected column, the wrong dtype, a value not allowed or out of range, a missing value where none is allowed, a duplicate in a column that must be unique. It runs on the clean table, on a table with six faults, and on two ways a cell can break a number column.

```python
"""A data dictionary as a Python object, and a function that checks a table against it: columns, dtypes, allowed values, ranges, missing values, uniqueness.

The table is the twelve constructed tickets of the lesson, held in a string. The second table has six deliberate faults.
"""
import io

import pandas as pd

print("pandas", pd.__version__)
CSV = """ticket_id,customer_id,created_at,channel,tier,is_repeat,message,first_reply_minutes,resolved_in_24h
T0001,0412,2026-03-02 09:14,email,gold,False,Cannot log in after the update,35,1
T0002,0077,2026-03-02 10:40,chat,silver,True,Invoice shows two charges,12,1
T0003,0413,2026-03-02 13:05,phone,bronze,False,Where is my parcel?,4,1
T0004,0412,2026-03-03 08:55,email,gold,True,Login still fails,58,0
T0005,0291,2026-03-03 11:20,chat,bronze,False,How do I change my address,7,1
T0006,0150,2026-03-03 16:02,email,silver,False,Refund not received,190,0
T0007,0077,2026-03-04 09:30,phone,silver,True,Second charge again,,0
T0008,0520,2026-03-04 12:45,chat,bronze,False,App crashes on start,21,1
T0009,0291,2026-03-05 10:10,email,bronze,True,Address change did not save,44,0
T0010,0600,2026-03-05 14:33,chat,gold,False,Cannot export my data,9,1
T0011,0150,2026-03-06 09:00,phone,silver,True,Refund still missing,,0
T0012,0733,2026-03-06 15:20,email,bronze,False,Question about plans,63,1
"""

# The dictionary: one entry per column. "known" says whether the value exists at the moment we would predict (when the ticket is opened).
DICTIONARY = [
    dict(name="ticket_id", kind="id", dtype="string", meaning="Ticket number, T plus four digits", unique=True, nullable=False, known=True),
    dict(name="customer_id", kind="id", dtype="string", meaning="Customer number, four digits, leading zeros kept", unique=False, nullable=False, known=True),
    dict(name="created_at", kind="datetime", dtype="datetime64[us]", meaning="When the ticket was opened, local time, to the minute",
         min="2026-03-01", max="2026-03-07", nullable=False, known=True),
    dict(name="channel", kind="categorical", dtype="category", meaning="How the customer got in", allowed=["email", "chat", "phone"], nullable=False, known=True),
    dict(name="tier", kind="ordinal", dtype="category", meaning="Plan of the customer, lowest to highest", allowed=["bronze", "silver", "gold"], nullable=False, known=True),
    dict(name="is_repeat", kind="boolean", dtype="bool", meaning="The customer had contacted support before this ticket", nullable=False, known=True),
    dict(name="message", kind="text", dtype="string", meaning="The customer's first message", nullable=False, known=True),
    dict(name="first_reply_minutes", kind="numeric", dtype="float64", meaning="Minutes until the first reply; empty if the phone call was not logged",
         min=0, max=10080, nullable=True, known=False),
    dict(name="resolved_in_24h", kind="boolean", dtype="int64", meaning="TARGET: 1 if the ticket was closed as resolved within 24 hours", allowed=[0, 1], nullable=False, known=False),
]


def load(text):
    return pd.read_csv(io.StringIO(text), dtype={"ticket_id": "string", "customer_id": "string", "channel": "category", "tier": "category", "message": "string"},
                       parse_dates=["created_at"])


def problems(df, dictionary):
    found = []
    names = [entry["name"] for entry in dictionary]
    for extra in df.columns.difference(names):
        found.append(f"column {extra!r} is not in the dictionary")
    for entry in dictionary:
        name = entry["name"]
        if name not in df.columns:
            found.append(f"column {name!r} is missing")
            continue
        column = df[name]
        if str(column.dtype) != entry["dtype"]:
            found.append(f"{name}: dtype is {column.dtype}, the dictionary says {entry['dtype']}")
            continue                                   # the other checks assume the right dtype
        if not entry["nullable"] and column.isna().any():
            found.append(f"{name}: {int(column.isna().sum())} missing value(s) in a column that may not have any (rows {column.index[column.isna()].tolist()})")
        if entry.get("unique") and column.duplicated().any():
            found.append(f"{name}: duplicated value(s) {column[column.duplicated()].tolist()}")
        if "allowed" in entry:
            bad = column.dropna()[~column.dropna().astype(object).isin(entry["allowed"])]
            if len(bad):
                found.append(f"{name}: value(s) not allowed {bad.astype(object).tolist()} (allowed {entry['allowed']}), rows {bad.index.tolist()}")
        if "min" in entry:
            low, high = pd.Timestamp(entry["min"]) if entry["kind"] == "datetime" else entry["min"], pd.Timestamp(entry["max"]) if entry["kind"] == "datetime" else entry["max"]
            bad = column[(column < low) | (column > high)]
            if len(bad):
                found.append(f"{name}: {len(bad)} value(s) outside {entry['min']} to {entry['max']}: {bad.tolist()}, rows {bad.index.tolist()}")
    return found


clean = load(CSV)
print("\nclean table:", len(problems(clean, DICTIONARY)), "problem(s)")

faulty_text = (CSV.replace("T0003,", "T0002,").replace("T0004,0412,2026-03-03 08:55,email,gold", "T0004,0412,2026-03-03 08:55,email,platinum")
               .replace("Refund not received,190", "Refund not received,-5").replace("2026-03-04 12:45", "2062-03-04 12:45")
               .replace("Cannot export my data,9,1", "Cannot export my data,9,2").replace("T0012,0733,2026-03-06 15:20,email", "T0012,0733,2026-03-06 15:20,"))
faulty = load(faulty_text)
found = problems(faulty, DICTIONARY)
print(f"faulty table: {len(found)} problem(s)")
for line in found:
    print(" -", line)

# pandas reads "n/a", "NA" and "" as missing without a word; a cell it cannot read as a number turns the whole column into text.
quiet = load(CSV.replace("Question about plans,63", "Question about plans,n/a"))
print("\n'n/a' in a number column: missing values", int(clean["first_reply_minutes"].isna().sum()), "->", int(quiet["first_reply_minutes"].isna().sum()), "and", len(problems(quiet, DICTIONARY)), "problems reported")
unreadable = load(CSV.replace("Question about plans,63", "Question about plans,unknown"))
print("'unknown' in the same cell:")
for line in problems(unreadable, DICTIONARY):
    print(" -", line)
print("\ncolumns the model may use (known when the ticket is opened):", [entry["name"] for entry in DICTIONARY if entry["known"]])
```

**Observed output (Python 3.13.14, pandas 3.1.2):**

```text
pandas 3.1.2

clean table: 0 problem(s)
faulty table: 6 problem(s)
 - ticket_id: duplicated value(s) ['T0002']
 - created_at: 1 value(s) outside 2026-03-01 to 2026-03-07: [Timestamp('2062-03-04 12:45:00')], rows [7]
 - channel: 1 missing value(s) in a column that may not have any (rows [11])
 - tier: value(s) not allowed ['platinum'] (allowed ['bronze', 'silver', 'gold']), rows [3]
 - first_reply_minutes: 1 value(s) outside 0 to 10080: [-5.0], rows [5]
 - resolved_in_24h: value(s) not allowed [2] (allowed [0, 1]), rows [9]

'n/a' in a number column: missing values 2 -> 3 and 0 problems reported
'unknown' in the same cell:
 - first_reply_minutes: dtype is str, the dictionary says float64

columns the model may use (known when the ticket is opened): ['ticket_id', 'customer_id', 'created_at', 'channel', 'tier', 'is_repeat', 'message']
```

What to notice:

- **The clean table has 0 problems and the faulty one has 6, one for each fault** (a duplicated id, a date in 2062, an empty channel, a tier that does not exist, a negative reply time, a target of 2). None would have stopped a model from fitting; each would have changed what it learned.
- **`'n/a'` became a missing value without a word.** The pandas documentation says that by default "empty string, 'NaN', 'N/A', 'NULL', and other common representations of missing data" are read as missing; in this run `n/a` was, and the missing count went from 2 to 3 with no problem reported, because the column allows missing values. Is "n/a" "not recorded" or "not applicable"? Only the dictionary's author can say.
- **`'unknown'` turned the whole column into text,** which the dtype check reports, and the checks that follow would have crashed on a column of strings, so the function skips them for that column.
- **The `known` flag is already there** and is used in section 12.

Where you do not know something, write "unknown" in the cell rather than a guess, and find out before you model.

## 5. Before You Model: The Checklist (Core)

Turn the questions of "In 60 Seconds" into a checklist of seven steps, in this order. Each costs a few minutes.

| Step | What to do | What it prevents |
|---|---|---|
| 1. Name the row | Write "one row is one ..."; list the columns that identify the entity | Splitting one customer across train and test |
| 2. Name the target | Who or what produced it, how late, how noisy | Training on labels that are wrong for new rows |
| 3. Give each column a kind | One of the seven | An id treated as a quantity |
| 4. Write the dictionary and run the check | Allowed values, ranges, missing, unique | Duplicated ids, impossible values |
| 5. Ask when each column is known | Mark columns that will not exist in use | A model that is perfect and unusable |
| 6. Find the baseline | What does "always the biggest class" score? | An accuracy a constant answer already gets |
| 7. Choose a split that mimics use | By time to predict the future; by entity for new customers | A hold-out easier than reality |

None of these needs a model. The rest of the lesson shows each with numbers: how pandas reads types (section 6), how noisy a label is (7), what an id does to a model (8), what a real description gets right and wrong (9), the audit as code (10) and "known at prediction time" (12).

## 6. What pandas Makes of the Table (Hands-on)

Before a column has a kind, pandas gives it a **dtype**. When you read a CSV without saying anything, pandas guesses the dtype from the text. The guess is a good first draft and the wrong final answer. The program reads the same ticket CSV twice: once with the defaults and once with the kinds declared.

**Predict, run, explain.**

1. *Predict:* which of the nine columns will pandas get wrong with the defaults, and in what way?
2. *Run:* the program below.
3. *Explain:* for each wrong one, what would a model or a calculation have done with it?

```python
"""What pandas makes of the ticket table: the same CSV text read with the defaults, and read with the kinds declared.

The CSV text is the twelve constructed tickets of the lesson, held in a string so that the program needs no file.
"""
import io
import sys

import pandas as pd

print("python", sys.version.split()[0], " pandas", pd.__version__)
CSV = """ticket_id,customer_id,created_at,channel,tier,is_repeat,message,first_reply_minutes,resolved_in_24h
T0001,0412,2026-03-02 09:14,email,gold,False,Cannot log in after the update,35,1
T0002,0077,2026-03-02 10:40,chat,silver,True,Invoice shows two charges,12,1
T0003,0413,2026-03-02 13:05,phone,bronze,False,Where is my parcel?,4,1
T0004,0412,2026-03-03 08:55,email,gold,True,Login still fails,58,0
T0005,0291,2026-03-03 11:20,chat,bronze,False,How do I change my address,7,1
T0006,0150,2026-03-03 16:02,email,silver,False,Refund not received,190,0
T0007,0077,2026-03-04 09:30,phone,silver,True,Second charge again,,0
T0008,0520,2026-03-04 12:45,chat,bronze,False,App crashes on start,21,1
T0009,0291,2026-03-05 10:10,email,bronze,True,Address change did not save,44,0
T0010,0600,2026-03-05 14:33,chat,gold,False,Cannot export my data,9,1
T0011,0150,2026-03-06 09:00,phone,silver,True,Refund still missing,,0
T0012,0733,2026-03-06 15:20,email,bronze,False,Question about plans,63,1
"""

guessed = pd.read_csv(io.StringIO(CSV))
declared = pd.read_csv(
    io.StringIO(CSV),
    dtype={"ticket_id": "string", "customer_id": "string", "channel": "category", "message": "string", "first_reply_minutes": "float64"},
    parse_dates=["created_at"],
)
declared["tier"] = declared["tier"].astype(pd.CategoricalDtype(["bronze", "silver", "gold"], ordered=True))
declared["is_repeat"] = declared["is_repeat"].astype("boolean")
declared["resolved_in_24h"] = declared["resolved_in_24h"].astype("boolean")

print(f"\n{'column':22s}{'defaults':20s}declared")
for name in guessed.columns:
    print(f"{name:22s}{str(guessed[name].dtype):20s}{declared[name].dtype}")

print("\ncustomer_id, defaults:", guessed["customer_id"].tolist()[:4], " declared:", declared["customer_id"].tolist()[:4])
print("created_at, defaults, the first value is a", type(guessed["created_at"][0]).__name__, "and the difference of two of them is an error:")
try:
    guessed["created_at"][1] - guessed["created_at"][0]
except TypeError as error:
    print("  TypeError:", error)
gap = declared["created_at"][1] - declared["created_at"][0]
print("created_at, declared: the same difference is", gap)

print("\ntier ordered:", declared["tier"].cat.ordered, "(defaults: a plain string column). A comparison now means something:", (declared["tier"] >= "silver").sum(), "of", len(declared), "tickets are silver or gold")
print("the integer codes behind tier (bronze=0, silver=1, gold=2):", declared["tier"].cat.codes.tolist())
print("first_reply_minutes has", int(declared["first_reply_minutes"].isna().sum()), "missing values; the mean skips them:", round(declared["first_reply_minutes"].mean(), 2))

# One empty cell in a True/False column and in a whole-number column, read with the defaults:
gap = pd.read_csv(io.StringIO("flag,count\nTrue,1\n,2\nFalse,\n"))
print("\nwith one empty cell in each column: flag is", gap["flag"].dtype, "and count is", gap["count"].dtype)
```

**Observed output (Python 3.13.14, pandas 3.1.2):**

```text
python 3.13.14  pandas 3.1.2

column                defaults            declared
ticket_id             str                 string
customer_id           int64               string
created_at            str                 datetime64[us]
channel               str                 category
tier                  str                 category
is_repeat             bool                boolean
message               str                 string
first_reply_minutes   float64             float64
resolved_in_24h       int64               boolean

customer_id, defaults: [412, 77, 413, 412]  declared: ['0412', '0077', '0413', '0412']
created_at, defaults, the first value is a str and the difference of two of them is an error:
  TypeError: unsupported operand type(s) for -: 'str' and 'str'
created_at, declared: the same difference is 0 days 01:26:00

tier ordered: True (defaults: a plain string column). A comparison now means something: 7 of 12 tickets are silver or gold
the integer codes behind tier (bronze=0, silver=1, gold=2): [2, 1, 0, 2, 0, 1, 1, 0, 0, 2, 1, 0]
first_reply_minutes has 2 missing values; the mean skips them: 44.3

with one empty cell in each column: flag is object and count is float64
```

<details><summary>Answers</summary>

1. `customer_id` (read as integers), `created_at` (left as text), `tier` (a plain string with no order) and `channel` (a string, not a category). The other five are fine for a first look.
2. The integers have lost their leading zeros and invite arithmetic; text dates cannot be subtracted or split into hour and weekday; a string `tier` cannot be compared, and a model would have no way to know that gold is above silver.

</details>

What to notice:

- **`customer_id` became `int64`** and lost its leading zeros: 0412 is 412, 0077 is 77. Declared as text it is exact. A column of digits that you do not do arithmetic on is an id, and an id is a string.
- **`created_at` stayed text (`str`)** until `parse_dates` was given. As text, subtracting two of them is a `TypeError`; as a datetime the difference is `0 days 01:26:00`, the 86 minutes between the first two tickets.
- **`tier` is a plain string** by default. Declared as an ordered categorical (`bronze < silver < gold`) it has an order, so "silver or gold" is a comparison: 7 of the 12 tickets. Its integer codes are 0, 1 and 2, but the order lives in the dtype, not in the numbers.
- **`is_repeat` and the target** have no missing cells here, so pandas read them as `bool` and `int64`. With one empty cell, a `bool` column is read as `object` and an `int64` column as `float64` (the last line of the program). The nullable `boolean` dtype holds a missing value without either change.
- **`first_reply_minutes` is `float64` because of its two empty cells,** and the mean (44.3) skips them. A column of whole numbers with one gap becomes floats.

The pandas documentation of `read_csv` states that "specifying a dtype does not change how missing values are parsed; values recognized as missing ... are still read as NaN". The categorical documentation lists when comparisons of categoricals are allowed: with another categorical only when `ordered=True` and the categories are the same, and with a scalar always. [Pandas Series, DataFrames and Indexing](../04-pandas-series-dataframes-and-indexing/README.md) goes further into dtypes and reading files, and [NumPy arrays and dtypes](../01-numpy-ndarrays-dtypes-and-memory-layout/README.md) into what a dtype is in memory.

## 7. How Wrong Can a Label Be? (Hands-on)

A label made by a person is a measurement, and measurements have error. You rarely know the true answer, but you can estimate the noise if two people labelled the same rows.

**The problem.** Two agents each label every ticket "urgent or not". They agree on 82.4% of the tickets. How noisy is each agent, and what is the best accuracy a model can reach when it is scored against one agent's labels?

**The numbers, small.** Suppose both agents flip the true answer with the same probability $p$, independently. A ticket gets the same label from both when neither flips or both flip:

| Event | Probability |
|---|---|
| Neither flips | $(1-p)^2$ |
| Both flip | $p^2$ |
| They agree | $(1-p)^2 + p^2$ |

**The formula.** Call the agreement $a$. Then $a = (1-p)^2 + p^2 = 1 - 2p + 2p^2$, and solving for $p$ (the root that is at most one half):

$$p \;=\; \frac{1 - \sqrt{2a - 1}}{2}$$

| Symbol | Meaning |
|---|---|
| $a$ | The share of tickets on which the two labels agree |
| $p$ | The probability that one agent's label is wrong, the same for both |
| $1 - p$ | The best accuracy of a model that knows the truth, scored against one agent's labels |

**The substitution.** With $a = 0.824$: $2a - 1 = 0.648$, its square root is $0.805$, and $p = (1 - 0.805)/2 = 0.0975$. So each agent is wrong on about 9.8% of the tickets, and a model that knew the truth exactly would score about $1 - 0.0975 = 0.902$ against either of them.

**What it means.** The labels set a ceiling. A model that scores 0.95 against labels with 10% noise is not better than perfect; it has learned the noise. The program checks the formula on simulated labels (3,000 tickets, 30% truly urgent, each person flipping with a known probability), so the estimate can be compared with the truth, which you do not have in real life:

```python
"""How noisy is a label? Two people label the same tickets 'urgent or not'; how often they agree tells you how good the target can ever be.

Standard library only, so it runs in the page. SIMULATED labels (constructed, seeded): 3,000 tickets, 30% really urgent, and each person flips the true answer
independently with the same probability. In real life you do not know the truth, only the two columns of labels.
"""
import random
from math import sqrt

rng = random.Random(11)
N = 3000
truth = [rng.random() < 0.30 for _ in range(N)]


def label(flip_probability):
    return [t != (rng.random() < flip_probability) for t in truth]


print(f"{'true flip rate':>15s}{'they agree':>12s}{'estimated flip rate':>21s}{'best possible accuracy against one person':>43s}")
for flip in (0.02, 0.05, 0.10, 0.20, 0.30):
    a, b = label(flip), label(flip)
    agree = sum(x == y for x, y in zip(a, b)) / N
    # If both flip with probability p, they agree with probability (1 - p)^2 + p^2, so p = (1 - sqrt(2 * agree - 1)) / 2.
    estimated = (1 - sqrt(2 * agree - 1)) / 2
    ceiling = sum(x == t for x, t in zip(a, truth)) / N          # a model that knows the truth exactly, scored against person A's labels
    print(f"{flip:15.2f}{agree:12.3f}{estimated:21.3f}{ceiling:43.3f}")

a, b = label(0.10), label(0.10)
both_urgent = sum(x and y for x, y in zip(a, b))
print(f"\nwith a 10% flip rate: person A says urgent {sum(a)} times, person B {sum(b)} times, both {both_urgent}; "
      f"they disagree on {sum(x != y for x, y in zip(a, b))} of {N} tickets")
```

**Observed output (Python 3.13.14, standard library only; the Run button in the page prints the same text):**

```text
 true flip rate  they agree  estimated flip rate  best possible accuracy against one person
           0.02       0.960                0.021                                      0.979
           0.05       0.895                0.056                                      0.942
           0.10       0.824                0.098                                      0.903
           0.20       0.685                0.196                                      0.789
           0.30       0.586                0.293                                      0.695

with a 10% flip rate: person A says urgent 1009 times, person B 986 times, both 729; they disagree on 537 of 3000 tickets
```

![Two lines against the true flip rate from 0.02 to 0.30: the share of tickets on which two labellers agree, falling from 0.960 to 0.586, and the best possible accuracy against one labeller, falling from 0.979 to 0.695.](images/label-noise-ceiling.svg)

*Agreement falls faster than the ceiling, because two labellers can be wrong in different places.*

What to notice:

- **The estimate matches the truth:** flip rate 0.10 gives agreement 0.824 and an estimate of 0.098; 0.20 gives 0.685 and 0.196; 0.30 gives 0.586 and 0.293.
- **The ceiling is $1-p$:** 0.903 at a 10% flip rate, 0.789 at 20%. The estimate needs the labellers to err independently and equally; if they share a bias the agreement is higher than the formula assumes, and the real noise is larger.
- **The two people disagree on 537 of 3,000 tickets (17.9%) at a 10% flip rate,** so in a real project the disagreement is a number to ask for before anything is trained.

**Questions.** (a) What does the formula give when the agreement is 1.0? (b) What happens if $a$ is below 0.5? The answers are in the practice exercise 4.

## 8. An Id Is Not a Feature (Hands-on)

An id is a number that looks like a feature. Ticket numbers are handed out in time order, so a model that is given the ticket number can learn *when* a ticket was opened, and anything that depended on time is then available to it. On a random hold-out that looks like skill. On the future it is nothing.

**Predict, run, explain.**

1. *Predict:* the same model is given a weak honest column with and without the ticket number. How will its accuracy on a random hold-out and on the last 30% of the rows compare?
2. *Run:* the program below.
3. *Explain:* what did the ticket number let the model do on one split that it could not do on the other?

The data are simulated: 4,000 tickets in time order, a 15% chance of escalation except in three outage windows of 250 tickets (80%), and one weak honest column, the first-reply time.

```python
"""An id is not a feature: ticket numbers are handed out in time order, so a model can use them to look up WHEN a ticket was opened.

SIMULATED data (constructed, seeded): 4,000 tickets in time order; the chance that a ticket is escalated is 15%, except during three outage windows of
250 tickets each, where it is 80%. One honest column (how long the first reply took, a little longer when escalated) is also given.
The same model is scored on a random hold-out and on the LAST 30% of the rows, with and without the ticket number as a column.
"""
import numpy as np
import pandas as pd
import sklearn
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.model_selection import train_test_split

print("numpy", np.__version__, " pandas", pd.__version__, " scikit-learn", sklearn.__version__)
rng = np.random.default_rng(0)
N = 4000
ticket_number = np.arange(1000, 1000 + N)
in_outage = np.zeros(N, dtype=bool)
for start in (600, 1900, 3300):                      # the third window falls inside the last 30% of the rows
    in_outage[start:start + 250] = True
escalated = rng.random(N) < np.where(in_outage, 0.80, 0.15)
reply_minutes = rng.normal(40, 15, N) + 8 * escalated   # a weak honest signal
df = pd.DataFrame({"ticket_number": ticket_number, "reply_minutes": reply_minutes, "escalated": escalated.astype(int)})
print(f"\n{N} rows; escalated {df['escalated'].mean():.1%}; the biggest class alone scores {1 - df['escalated'].mean():.3f}")


def score(columns, split):
    if split == "random":
        train, test = train_test_split(df, test_size=0.3, random_state=0)
    else:                                              # the first 70% of the rows (the past) against the last 30% (the future)
        train, test = df.iloc[: int(0.7 * N)], df.iloc[int(0.7 * N):]
    model = HistGradientBoostingClassifier(random_state=0).fit(train[columns], train["escalated"])
    return model.score(test[columns], test["escalated"]), 1 - test["escalated"].mean()


print(f"\n{'columns given to the model':32s}{'random hold-out':>17s}{'last 30% of rows':>18s}")
majority = {split: score(["reply_minutes"], split)[1] for split in ("random", "time")}
print(f"{'always the biggest class':32s}{majority['random']:17.3f}{majority['time']:18.3f}")
for label, columns in (("reply_minutes only", ["reply_minutes"]), ("reply_minutes + ticket_number", ["reply_minutes", "ticket_number"])):
    print(f"{label:32s}{score(columns, 'random')[0]:17.3f}{score(columns, 'time')[0]:18.3f}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, pandas 3.1.2, scikit-learn 1.10.0):**

```text
numpy 2.6.0  pandas 3.1.2  scikit-learn 1.10.0

4000 rows; escalated 27.2%; the biggest class alone scores 0.728

columns given to the model        random hold-out  last 30% of rows
always the biggest class                    0.736             0.731
reply_minutes only                          0.728             0.726
reply_minutes + ticket_number               0.826             0.731
```

![Grouped bars of accuracy on a random hold-out and on the last 30% of the rows for three cases: always the biggest class (0.736 and 0.731), the honest column alone (0.728 and 0.726), and the honest column plus the ticket number (0.826 and 0.731).](images/id-feature.svg)

*The ticket number raised the random score by 0.098 and the future score by 0.005.*

<details><summary>Answers</summary>

1. With the ticket number the random hold-out score is 0.826 and the later-rows score is 0.731. Without it the two are 0.728 and 0.726.
2. On a random hold-out the rows around each test ticket are in the training rows, so the model can read off "this ticket number sits inside an outage window". The last 30% are later than everything the model saw: the first two outage windows are in the training rows and the third is in the test rows, where every ticket number is one the model has never seen, so the number tells it nothing it can use (0.731, the same as always answering "not escalated").

</details>

What to notice:

- **The honest column adds nothing visible:** 0.728 and 0.726 are below the biggest-class baseline of 0.736 and 0.731. A weak signal is a real possibility; the baseline row is how you see it.
- **A good-looking random score is not evidence.** The gap between 0.826 and 0.731 is the measure of how much the model used time instead of the ticket.
- **The fix is in the dictionary and in the split.** Mark the id as an id (not a feature), and hold out by time when the data have a time order.

The same thing happens with any column that stands in for time or place: a row number, a file name, a batch id. [Systematic EDA and Leakage Checks](../09-systematic-eda-univariate-bivariate-and-leakage-checks/README.md) has the broader audit.

## 9. A Real Dictionary: the Breast-Cancer Table (Hands-on)

scikit-learn ships with a table of 569 breast-tumour measurements and a diagnosis, and a description (`DESCR`) that works as its dictionary. A dictionary is a set of claims, so check them. The program does that, and also looks at one thing the description is quiet about: which class the label 1 stands for.

```python
"""A data dictionary for a real table that ships with scikit-learn: the Wisconsin breast-cancer measurements, 569 rows, 30 measurement columns and a target.

Every statement is checked against the data in the program. The one that surprises people is which class the label 1 stands for.
"""
import re

import numpy as np
import pandas as pd
import sklearn
from sklearn.datasets import load_breast_cancer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import recall_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

print("numpy", np.__version__, " pandas", pd.__version__, " scikit-learn", sklearn.__version__)
bunch = load_breast_cancer(as_frame=True)
df = bunch.frame
print(f"\nrows {len(df)}, columns {df.shape[1]} (30 measurements + the target), missing cells {int(df.isna().sum().sum())}, duplicated rows {int(df.duplicated().sum())}")
print("dtypes:", df.dtypes.astype(str).value_counts().to_dict())

# The 30 column names are 10 measurements, each in three versions.
versions = {"mean": [c for c in df.columns if c.startswith("mean ")], "error": [c for c in df.columns if c.endswith(" error")], "worst": [c for c in df.columns if c.startswith("worst ")]}
print("\ncolumns per version:", {k: len(v) for k, v in versions.items()})
print("the 10 measurements:", [c.removeprefix("mean ") for c in versions["mean"]])

# A data dictionary entry is a claim; check the claims that the description makes.
print("\nevery measurement is positive:", bool((df[bunch.feature_names] > 0).all().all()))
zeros = (df[bunch.feature_names] == 0).sum()
print("columns that contain exact zeros (the description defines concave points as the number of concave portions of the contour, so 0 is a real count):", {c: int(n) for c, n in zeros[zeros > 0].items()})
print("smallest value in any measurement column:", float(df[bunch.feature_names].min().min()), " negative values:", int((df[bunch.feature_names] < 0).sum().sum()))
worst_below_mean = int(sum((df[f"worst {m}"] < df[f"mean {m}"]).sum() for m in (c.removeprefix("mean ") for c in versions["mean"])))
print("cells where 'worst' is below 'mean' of the same measurement:", worst_below_mean, "of", 10 * len(df))
print("smallest and largest value of two columns:",
      {c: (float(df[c].min()), float(df[c].max())) for c in ("mean radius", "mean area")})

# The data set ships its own dictionary (the DESCR text). Does its summary table match the data?
mapping = {"mean": "mean {}", "standard error": "{} error", "worst": "worst {}"}
agree, rows_in_table = 0, 0
for name, kind, low, high in re.findall(r"^(\S[^()\n]*?) \((mean|standard error|worst)\):\s+([\d.]+)\s+([\d.]+)$", bunch.DESCR, flags=re.M):
    column = mapping[kind].format(name)
    decimals = len(low.split(".")[1]) if "." in low else 0
    rows_in_table += 1
    agree += abs(df[column].min() - float(low)) < 0.51 * 10 ** -decimals and abs(df[column].max() - float(high)) < 0.51 * 10 ** -len(high.split(".")[1])
print(f"\nthe DESCR summary table lists {rows_in_table} columns; its minimum and maximum agree with the data (to the digits printed) for {agree}")

# The target.
print("\ntarget_names in the data set (index = label):", {i: str(n) for i, n in enumerate(bunch.target_names)})
counts = df["target"].value_counts().sort_index()
print("rows per label:", {int(k): int(v) for k, v in counts.items()}, " mean of the target column:", round(float(df["target"].mean()), 3))
print(f"so the mean of the target is the share of '{bunch.target_names[1]}' rows, not of '{bunch.target_names[0]}' rows")

# Which class does a metric call 'positive' when you do not say? Label 1, here 'benign'.
X_train, X_test, y_train, y_test = train_test_split(bunch.data, bunch.target, test_size=0.3, stratify=bunch.target, random_state=0)
predicted = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000)).fit(X_train, y_train).predict(X_test)
print(f"\nrecall_score with the default pos_label=1 ({bunch.target_names[1]}): {recall_score(y_test, predicted):.3f}")
print(f"recall_score with pos_label=0 ({bunch.target_names[0]}): {recall_score(y_test, predicted, pos_label=0):.3f}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, pandas 3.1.2, scikit-learn 1.10.0):**

```text
numpy 2.6.0  pandas 3.1.2  scikit-learn 1.10.0

rows 569, columns 31 (30 measurements + the target), missing cells 0, duplicated rows 0
dtypes: {'float64': 30, 'int64': 1}

columns per version: {'mean': 10, 'error': 10, 'worst': 10}
the 10 measurements: ['radius', 'texture', 'perimeter', 'area', 'smoothness', 'compactness', 'concavity', 'concave points', 'symmetry', 'fractal dimension']

every measurement is positive: False
columns that contain exact zeros (the description defines concave points as the number of concave portions of the contour, so 0 is a real count): {'mean concavity': 13, 'mean concave points': 13, 'concavity error': 13, 'concave points error': 13, 'worst concavity': 13, 'worst concave points': 13}
smallest value in any measurement column: 0.0  negative values: 0
cells where 'worst' is below 'mean' of the same measurement: 0 of 5690
smallest and largest value of two columns: {'mean radius': (6.981, 28.11), 'mean area': (143.5, 2501.0)}

the DESCR summary table lists 30 columns; its minimum and maximum agree with the data (to the digits printed) for 30

target_names in the data set (index = label): {0: 'malignant', 1: 'benign'}
rows per label: {0: 212, 1: 357}  mean of the target column: 0.627
so the mean of the target is the share of 'benign' rows, not of 'malignant' rows

recall_score with the default pos_label=1 (benign): 0.963
recall_score with pos_label=0 (malignant): 0.953
```

What to notice:

- **The description's own summary table is right.** It lists the minimum and maximum of all 30 measurement columns, and all 30 agree with the data to the printed digits. The table has no missing cells and no duplicated rows.
- **30 columns are 10 measurements in three versions** (the mean, the standard error and the "worst" value), a structure you only see by reading the names. In every one of the 5,690 pairs "worst" is at least the mean.
- **"Every measurement is positive" is false.** Concavity and concave points are exactly 0 in 13 rows each, in all three versions. The description defines "concave points" as "number of concave portions of the contour", so 0 is a real count and not a gap: do not fill it in.
- **Label 1 means benign.** `target_names` is `['malignant', 'benign']`, so label 0 is malignant (212 rows) and label 1 is benign (357 rows), and the mean of the target, 0.627, is the share of *benign* rows. A scikit-learn metric such as `recall_score` takes label 1 as the positive class unless told otherwise: 0.963 for benign, 0.953 for malignant on one split. If you want the recall of the class that matters, say so with `pos_label=0`.

This is the last of the lesson's real-data traps: a plain-looking `0` and `1` hides which one is the event of interest. Write it in the dictionary: "target 0 = malignant (the event), 1 = benign".

## 10. The Audit as a Function (Hands-on)

The dictionary says what the table should be; an **audit** looks at what it is. The function below prints one line per column (dtype, missing cells, distinct values) and a short list of warnings, for any table with a target. Its thresholds are this lesson's choices, not standards, so change them to fit your data:

```python
"""The 'before you model' audit as one function: one line per column and a short list of warnings, for any table with a target.

Run on the twelve constructed tickets (held in a string). The thresholds are the lesson's own choices, not standards.
"""
import io

import pandas as pd

print("pandas", pd.__version__)
CSV = """ticket_id,customer_id,created_at,channel,tier,is_repeat,message,first_reply_minutes,resolved_in_24h
T0001,0412,2026-03-02 09:14,email,gold,False,Cannot log in after the update,35,1
T0002,0077,2026-03-02 10:40,chat,silver,True,Invoice shows two charges,12,1
T0003,0413,2026-03-02 13:05,phone,bronze,False,Where is my parcel?,4,1
T0004,0412,2026-03-03 08:55,email,gold,True,Login still fails,58,0
T0005,0291,2026-03-03 11:20,chat,bronze,False,How do I change my address,7,1
T0006,0150,2026-03-03 16:02,email,silver,False,Refund not received,190,0
T0007,0077,2026-03-04 09:30,phone,silver,True,Second charge again,,0
T0008,0520,2026-03-04 12:45,chat,bronze,False,App crashes on start,21,1
T0009,0291,2026-03-05 10:10,email,bronze,True,Address change did not save,44,0
T0010,0600,2026-03-05 14:33,chat,gold,False,Cannot export my data,9,1
T0011,0150,2026-03-06 09:00,phone,silver,True,Refund still missing,,0
T0012,0733,2026-03-06 15:20,email,bronze,False,Question about plans,63,1
"""
df = pd.read_csv(io.StringIO(CSV), dtype={"ticket_id": "string", "customer_id": "string", "message": "string"}, parse_dates=["created_at"])


def audit(df, target, time_column=None):
    n = len(df)
    print(f"{n} rows, {df.shape[1]} columns; duplicated rows: {int(df.duplicated().sum())}")
    print(f"{'column':22s}{'dtype':16s}{'missing':>8s}{'distinct':>9s}  example")
    warnings = []
    for name in df.columns:
        column = df[name]
        missing, distinct = int(column.isna().sum()), int(column.nunique())
        print(f"{name:22s}{str(column.dtype):16s}{missing:8d}{distinct:9d}  {column.iloc[0]!s:.28}")
        if name == target:
            continue
        if str(column.dtype).startswith("datetime"):
            pass                                    # a timestamp is unique in most tables and that is fine
        elif distinct == n:
            warnings.append(f"{name}: a different value in every row (an id or free text): do not feed it to a model as it is")
        elif distinct == 1:
            warnings.append(f"{name}: constant")
        if missing:
            warnings.append(f"{name}: {missing} missing value(s), {missing / n:.0%} of the rows: say what 'missing' means before filling it")
        if str(column.dtype) in ("string", "str", "object") and 1 < distinct < n and distinct > n / 2:
            warnings.append(f"{name}: {distinct} distinct values in {n} rows (many categories, few rows per category)")
        same = (column.astype(str) == df[target].astype(str)).all()
        if same:
            warnings.append(f"{name}: identical to the target")
    balance = df[target].value_counts(normalize=True)
    warnings.append(f"target {target}: " + ", ".join(f"{k} = {v:.1%}" for k, v in balance.items()) + f" (the biggest class alone scores {balance.max():.1%})")
    if time_column:
        ordered = df[time_column].is_monotonic_increasing
        span = df[time_column].max() - df[time_column].min()
        warnings.append(f"{time_column}: rows are {'in' if ordered else 'NOT in'} time order, spanning {span}; a fair test holds out the LAST rows, not a random sample")
    return warnings


for line in audit(df, target="resolved_in_24h", time_column="created_at"):
    print(" -", line)
```

**Observed output (Python 3.13.14, pandas 3.1.2):**

```text
pandas 3.1.2
12 rows, 9 columns; duplicated rows: 0
column                dtype            missing distinct  example
ticket_id             string                 0       12  T0001
customer_id           string                 0        8  0412
created_at            datetime64[us]         0       12  2026-03-02 09:14:00
channel               str                    0        3  email
tier                  str                    0        3  gold
is_repeat             bool                   0        2  False
message               string                 0       12  Cannot log in after the upda
first_reply_minutes   float64                2       10  35.0
resolved_in_24h       int64                  0        2  1
 - ticket_id: a different value in every row (an id or free text): do not feed it to a model as it is
 - customer_id: 8 distinct values in 12 rows (many categories, few rows per category)
 - message: a different value in every row (an id or free text): do not feed it to a model as it is
 - first_reply_minutes: 2 missing value(s), 17% of the rows: say what 'missing' means before filling it
 - target resolved_in_24h: 1 = 58.3%, 0 = 41.7% (the biggest class alone scores 58.3%)
 - created_at: rows are in time order, spanning 4 days 06:06:00; a fair test holds out the LAST rows, not a random sample
```

What to notice:

- **`ticket_id` and `message` have a different value in every row,** so neither can be a category: one is an id and one is free text that needs turning into numbers.
- **`customer_id` has 8 distinct values in 12 rows,** which is many categories for few rows, and also the key that links tickets together.
- **The target is 58.3% ones, so "always 1" scores 0.583.** Any model must beat that.
- **The rows are in time order over 4 days and 6 hours,** so the right hold-out is the last rows, not a random sample (section 8).
- **`first_reply_minutes` has 17% missing,** which the audit reports and the dictionary explains (phone calls not logged).

A function like this is not a replacement for reading the data. It is a way to make sure that the cheap questions get asked every time. [Systematic EDA and Leakage Checks](../09-systematic-eda-univariate-bivariate-and-leakage-checks/README.md) is the full version, and [Data Cleaning](../06-data-cleaning-missing-values-and-outliers/README.md) is what to do with what the audit finds.

## 11. Common Mistakes and How to Fix Them (Hands-on)

**1. Treating a column of digits as a number.** A customer number, a zip code or a phone number read as `int64` loses its leading zeros and invites a mean (section 6: 0077 became 77; the mean of `customer_id` was 343.8). Fix: declare ids as text when you read the file.

**2. Coding a category as 0, 1, 2 and feeding it as a number.** A model that treats `channel` as 0, 1, 2 believes phone is twice chat. Fix: one yes/no column per value (a later lesson), or an ordered categorical when the order is real, as with `tier`.

**3. Letting the label arrive late and not noticing.** The export of section 3 had a rate of 0.239 where the truth was 0.716. Fix: keep a column for when the label became final and drop the rows whose label is not final yet.

**4. Believing a label.** Two agents agreed on 82.4% of tickets, which meant a ceiling of about 0.90. Fix: get two opinions on a sample and compute the agreement before you tune a model.

**5. Keeping the id as a feature.** It raised a random-split score from 0.728 to 0.826 and the later-rows score by 0.005 (section 8). Fix: mark it as an id in the dictionary and keep it out of the features; hold out by time when rows have an order.

**6. Trusting the description without a check.** The breast-cancer description was right in all 30 ranges, and its target coding still needed reading (0 is malignant). The diabetes description lists "age in years" for a column that holds standardised values (exercise 9). Fix: write each claim as a line of code.

**7. Letting a missing value change meaning.** `n/a` became a missing value without a warning, and an empty phone-call time means "not logged". Fix: put the meaning of "missing" in the dictionary, and read with `keep_default_na=False` and your own `na_values` when the default list is wrong for your file.

**8. Forgetting that the label can depend on the future.** A column filled in when a ticket closes cannot be a feature of a model that predicts at opening (section 12).

## Practice (Hands-on, then Advanced)

Nine exercises, then interview questions. The advanced practice at the end needs section 12. Try each exercise before you open its answer.

**Conceptual**

<details><summary><strong>1. A shop's table has one row per order, with columns order_id, customer_id, order_date, items, total and returned (the target). Name the grain, the target and the kind of each column.</strong></summary>

The grain is one order; a customer can place many orders, so the rows are not independent customers. The target is `returned`, a boolean. `order_id` and `customer_id` are ids, `order_date` is a datetime, `items` is a numeric count and `total` is numeric (with a currency that the dictionary must state). If the model will see new customers, hold out whole customers; if it predicts future orders, hold out by `order_date`.

</details>

<details><summary><strong>2. Why can a column of numbers be categorical, and what goes wrong if a model treats it as numeric?</strong></summary>

Numbers can be codes: a customer number, a zip code, a "region code" of 1 to 5. Their arithmetic means nothing (the mean of the customer numbers was 343.8). A model that treats a code as a quantity assumes an order and equal gaps (region 4 is "between" 3 and 5), so it will draw a boundary that cuts across regions in a way that has no cause. Fix: declare the column as an id or as a category, and encode it as one.

</details>

<details><summary><strong>3. True or false: if a human produced the label, it is the ground truth.</strong></summary>

False. A human label is a measurement with error. When two people labelled the same tickets they agreed on 82.4% of them, which implies that each was wrong on about 9.8%, and a perfect model scored against one of them would get about 0.90. The ground truth is what actually happened; the label is somebody's report of it.

</details>

**Numerical**

<details><summary><strong>4. Two labellers agree on 82.4% of the tickets, and both flip the true answer with the same probability. Estimate the flip rate and the best accuracy against one labeller. Then say what the formula gives for an agreement of 1.0 and of 0.4.</strong></summary>

$p = (1 - \sqrt{2 \times 0.824 - 1})/2 = (1 - 0.805)/2 = 0.0975$, and the best accuracy is $1 - p = 0.902$. For an agreement of 1.0: $\sqrt{1} = 1$ and $p = 0$ (no noise, a ceiling of 1). For 0.4: $2a - 1 = -0.2$ is negative, and the formula has no answer, because $1 - 2p + 2p^2$ is never below 0.5. Independent labellers with the same flip rate always agree at least half the time, whatever the rate, so an agreement below 0.5 means they do not err independently or equally (opposite biases, for example); the formula is the wrong tool. The program in the solution of exercise 6 prints the first answer.

</details>

<details><summary><strong>5. The export of section 3 is taken at hour 1,428 (noon of day 60). A ticket was opened at 15:00 on day 59 and a second at 11:00 on day 59. Is the 24-hour label known for each if the ticket is still open?</strong></summary>

Day 59 starts at hour 58 x 24 = 1,392. The first ticket was opened at hour 1,407, 21 hours before the export, so its label is not known yet: it may still be resolved within the 24 hours. The second was opened at hour 1,403, 25 hours before, so its label is known: if it is still open, the answer is 0. The program in the solution of exercise 6 prints both.

</details>

**Implementation and debugging**

**6.** The function below is meant to name the kind of a Python value. It reports the boolean column `is_repeat` as numeric. Find the bug.

```python
"""Exercise 6: a function that names the kind of a Python value. It calls the 0/1 column 'numeric'. Standard library only; the values are constructed."""


def kind_of(value):
    if isinstance(value, int):
        return "numeric"
    if isinstance(value, float):
        return "numeric"
    if isinstance(value, bool):
        return "boolean"
    return "text"


row = {"is_repeat": True, "first_reply_minutes": 35, "tier": "gold"}
for name, value in row.items():
    print(f"{name:20s}{value!r:8}-> {kind_of(value)}")
print("is_repeat should be boolean")
```

```text
is_repeat           True    -> numeric
first_reply_minutes 35      -> numeric
tier                'gold'  -> text
is_repeat should be boolean
```

<details><summary>Solution</summary>

In Python `bool` is a subclass of `int`, so `isinstance(True, int)` is `True` and the first test catches the boolean before the `bool` test is reached. The fix is to test for `bool` first. The program below does that and also holds the answers to exercises 4, 5 and 7, which is written with the standard library.

**7.** Write a check that ticket numbers are in the order the tickets were created, and print the pairs that are not (the last part of the program, on a constructed list of five tickets).

```python
"""Solutions to exercises 4 to 7. Standard library only, so it runs in the page."""
from math import sqrt

# Exercise 6, fixed: bool is a subclass of int in Python, so True is an int. Test for bool first.
def kind_of(value):
    if isinstance(value, bool):
        return "boolean"
    if isinstance(value, (int, float)):
        return "numeric"
    return "text"


print("exercise 6:", {name: kind_of(value) for name, value in {"is_repeat": True, "first_reply_minutes": 35, "tier": "gold"}.items()})
print("           isinstance(True, int) is", isinstance(True, int), "- that is why the order of the tests matters")

# Exercise 4: two people agree on 82.4% of the tickets; both flip the true answer with the same probability p.
agree = 0.824
p = (1 - sqrt(2 * agree - 1)) / 2
print(f"\nexercise 4: estimated flip rate p = {p:.4f}; a perfect model scored against one person would get {1 - p:.3f}")

# Exercise 5: the export is at hour 1428 (noon of day 60). Is the 24-hour label known for a ticket that is still open?
EXPORT = 59 * 24 + 12
for label, opened in (("day 59, 15:00", 58 * 24 + 15), ("day 59, 11:00", 58 * 24 + 11)):
    hours = EXPORT - opened
    print(f"exercise 5: opened {label}: {hours} hours before the export -> {'label known: 0 if it is still open' if hours >= 24 else 'label NOT known yet, even if it is still open'}")

# Exercise 7: ticket numbers should be in the order the tickets were created. Report every pair that is not.
TICKETS = [("T0001", "2026-03-02 09:14"), ("T0002", "2026-03-02 10:40"), ("T0003", "2026-03-03 08:55"), ("T0004", "2026-03-02 13:05"), ("T0005", "2026-03-03 11:20")]
ordered = sorted(TICKETS)                               # by ticket number
violations = [(a[0], b[0]) for a, b in zip(ordered, ordered[1:]) if b[1] < a[1]]
print("\nexercise 7: ticket pairs created out of order:", violations)
```

```text
exercise 6: {'is_repeat': 'boolean', 'first_reply_minutes': 'numeric', 'tier': 'text'}
           isinstance(True, int) is True - that is why the order of the tests matters

exercise 4: estimated flip rate p = 0.0975; a perfect model scored against one person would get 0.902
exercise 5: opened day 59, 15:00: 21 hours before the export -> label NOT known yet, even if it is still open
exercise 5: opened day 59, 11:00: 25 hours before the export -> label known: 0 if it is still open

exercise 7: ticket pairs created out of order: [('T0003', 'T0004')]
```

</details>

**Decision scenario**

<details><summary><strong>8. A table of customers has a column `account_closed_on` (empty for open accounts) and the target `churned`. A colleague says it is the best feature in the table. What do you do?</strong></summary>

Ask when the column is filled in. If it is set when an account is closed, then it is a record of the outcome: every churned customer has a date and every other has none, so any model will find it, and it will not exist for a customer you are trying to predict. Mark it "not known at prediction time" in the dictionary and keep it out of the features (section 12: the accuracy was 0.999 with such a column and 0.658 without it). If you want the information it carries, build a feature that is available earlier, such as days since the last login.

</details>

**Independent exercise**

**9.** scikit-learn's diabetes table (`load_diabetes(as_frame=True)`) has 442 rows, ten baseline columns and a target. Without running anything first, read its `DESCR`; then write down what each claim implies about the data and check it in code. Which claim is not what it seems?

<details><summary>Solution</summary>

The attribute list says `age` is "age in years", and a note below says every feature is mean-centred and scaled so that its sum of squares is 1. The data agree with the note: the ages run from -0.107 to 0.111. The `sex` column has two distinct values (-0.04464 in 235 rows, 0.05068 in 207), a category stored as two floats. The target is whole numbers from 25 to 346, measured a year after the features, so it is not available at baseline.

```python
"""Exercise 9, solution: a data dictionary for scikit-learn's diabetes table, checked against the data. What does the description promise, and what does the data say?"""
import numpy as np
import pandas as pd
import sklearn
from sklearn.datasets import load_diabetes

print("numpy", np.__version__, " pandas", pd.__version__, " scikit-learn", sklearn.__version__)
bunch = load_diabetes(as_frame=True)
df = bunch.frame
features = [c for c in df.columns if c != "target"]
print(f"\nrows {len(df)}, columns {df.shape[1]} ({len(features)} features + target), missing cells {int(df.isna().sum().sum())}, dtypes {df.dtypes.astype(str).value_counts().to_dict()}")
print("feature columns:", features)

print("\nthe attribute list says age is 'age in years'. The values of age run from", round(float(df['age'].min()), 3), "to", round(float(df['age'].max()), 3), "- not years.")
print("the note under the list says: every feature is mean-centred and scaled so that its sum of squares is 1.")
print("  largest |mean| of a feature:", f"{df[features].mean().abs().max():.1e}", " sums of squares:", sorted(set(df[features].pow(2).sum().round(6))))

sex = df["sex"]
print(f"\nsex: dtype {sex.dtype}, {sex.nunique()} distinct values {[float(v) for v in sorted(sex.round(5).unique())]}, counts {({float(k): int(v) for k, v in sex.round(5).value_counts().items()})}")
print("  a category (two groups) stored as two floats: the dictionary must say 'two groups, coded as numbers', and the values are not 'years' or 'amounts'")

target = df["target"]
print(f"\ntarget: min {target.min():.0f}, max {target.max():.0f}, mean {target.mean():.1f}, all whole numbers: {bool((target == target.round()).all())}")
print("  'a quantitative measure of disease progression one year after baseline': it is measured a year AFTER the features, so it is a label we would not have at baseline")
```

```text
numpy 2.6.0  pandas 3.1.2  scikit-learn 1.10.0

rows 442, columns 11 (10 features + target), missing cells 0, dtypes {'float64': 11}
feature columns: ['age', 'sex', 'bmi', 'bp', 's1', 's2', 's3', 's4', 's5', 's6']

the attribute list says age is 'age in years'. The values of age run from -0.107 to 0.111 - not years.
the note under the list says: every feature is mean-centred and scaled so that its sum of squares is 1.
  largest |mean| of a feature: 2.3e-16  sums of squares: [1.0]

sex: dtype float64, 2 distinct values [-0.04464, 0.05068], counts {-0.04464: 235, 0.05068: 207}
  a category (two groups) stored as two floats: the dictionary must say 'two groups, coded as numbers', and the values are not 'years' or 'amounts'

target: min 25, max 346, mean 152.1, all whole numbers: True
  'a quantitative measure of disease progression one year after baseline': it is measured a year AFTER the features, so it is a label we would not have at baseline
```

The claim that is not what it seems is "age in years": the column is an age after centring and scaling. A model does not mind, but a person reading a coefficient would.

</details>

### Interview questions

**Beginner**

> [!interview]
> What is a data dictionary and what goes into one?

<details><summary>What a strong answer covers</summary>

- A table with one entry per column: name, kind, dtype, meaning and unit, allowed values or range, whether missing is allowed and what it means, source, and whether the value is known at prediction time.
- It is useful when it is checked by code: on the ticket table the check found 0 problems on the clean data and 6 on a table with six faults.

</details>

> [!interview]
> What is the difference between a feature and a target, and what is a row?

<details><summary>What a strong answer covers</summary>

- Features are the columns you will have when you use the model; the target is the one you want to predict; a row is one observation, and you should say of what (a ticket, an order, a patient).
- Mention the grain: if one customer has several rows, a random split puts the same customer in both train and test.

</details>

> [!interview]
> A column of customer numbers is stored as integers. Is it numeric?

<details><summary>What a strong answer covers</summary>

- No: it is an id. Arithmetic on it means nothing (the mean was 343.8), and read as integers it loses leading zeros ("0077" became 77).
- A model can memorise an id, or use it as a stand-in for time; declare it as text and keep it out of the features.

</details>

**Intermediate**

> [!interview]
> How can a label be late, and what does that do to a training set?

<details><summary>What a strong answer covers</summary>

- The outcome is only known some time after the row is created ("resolved in 24 hours" needs 24 hours). A table exported before that point has the wrong label for the newest rows: in the simulation 0.239 against a true 0.716 on the last day, with 76.1% of its labels not yet known.
- Drop the rows whose label is not final, record when each label became final, and hold out by time.

</details>

> [!interview]
> You added an id column and the validation score went up. What do you suspect and how do you check?

<details><summary>What a strong answer covers</summary>

- The id encodes time or order. Compare a random split with a split by time and compare both with the biggest-class baseline: in the simulation the id raised the random score from 0.728 to 0.826 and the later-rows score from 0.726 to 0.731.
- Take the id out of the features and fix the split.

</details>

> [!interview]
> Two annotators agree on 85% of the examples. What can you say about the best accuracy a model can reach?

<details><summary>What a strong answer covers</summary>

- If both err independently at the same rate $p$, then $(1-p)^2 + p^2 = 0.85$ gives $p \approx 0.082$ and a ceiling of about 0.92 against one annotator's labels.
- State the assumption (independent, equal errors); with shared bias the true noise is higher. A model scoring above the ceiling has learned the noise.

</details>

### Advanced practice

> [!interview]
> Why does the dictionary have a column "known at prediction time", and how is it used?

<details><summary>What a strong answer covers</summary>

- A column filled in after the outcome (a closing time, a resolution note) predicts the target and cannot exist when the model is used. The model with it scored 0.999 and without it 0.658 on the simulated tickets; on a ticket just opened the first model failed with a missing-column error.
- Build the feature list from the dictionary (`[c for c in df if known[c]]`) instead of from `df.columns`, so that adding a column to the table cannot add a feature silently.

</details>

<details><summary><strong>Drill 1. (Advanced) The honest model on the simulated tickets scored 0.658, which is below the biggest-class baseline of 0.661. Is that a bug?</strong></summary>

No. It is a result: with only channel, tier and repeat, the three columns carry little information about the resolution time in that simulation (the resolution time depended mostly on a random draw), and a flexible model fitted on 2,400 rows can lose a fraction of a percent to noise. The difference of 0.003 is smaller than the spread over the 5 folds (0.007, in the observed output). The honest statement is "these columns do not predict the target better than a constant"; the dishonest one is the 0.999 from the column that did not exist yet.

</details>

<details><summary><strong>Drill 2. (Advanced) Show that, for a boolean column with a missing value, the usual mean is not the share of True.</strong></summary>

For $n$ rows with $k$ True, $m$ missing and the rest False, `mean()` skips the missing, so it gives $k/(n-m)$, not $k/n$. With 12 rows, 6 True, 4 False and 2 missing it gives $6/10 = 0.6$ against $6/12 = 0.5$ (pandas printed 0.6 for exactly that column of the nullable `boolean` dtype, which keeps the gap and skips it in the mean), so the denominator is a choice you should make explicitly: say what a missing value means in the dictionary, then count it or drop it on purpose.

</details>

## 12. Known at Prediction Time (Advanced)

Every column of the dictionary has an answer to one more question: will this value exist at the moment the model is used? A column that is filled in after the outcome, or because of it, makes a model look perfect on the table and useless in use. This is **leakage**, and the dictionary is the cheapest place to stop it.

The program simulates 3,000 tickets. The target is "resolved within 24 hours", and one column, `resolution_hours`, is only filled in when the ticket closes. The dictionary has a flag for each column; the feature list is built from the flag. The accuracy is a 5-fold cross-validation, and the last lines try the all-columns model on a ticket that has just been opened:

```python
"""'Known at prediction time' as a column of the data dictionary, and what happens when it is ignored.

SIMULATED tickets (constructed, seeded). The target is 'resolved within 24 hours'. The column resolution_hours is only filled in when the ticket is closed, which is
after the moment we would predict. The dictionary says so, and the feature list is built from the dictionary instead of from whatever columns are there.
"""
import numpy as np
import pandas as pd
import sklearn
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.model_selection import cross_val_score

print("numpy", np.__version__, " pandas", pd.__version__, " scikit-learn", sklearn.__version__)
rng = np.random.default_rng(3)
N = 3000
channel = rng.choice(["email", "chat", "phone"], N)
tier = rng.choice([0, 1, 2], N, p=[0.5, 0.3, 0.2])            # 0 bronze, 1 silver, 2 gold
is_repeat = rng.random(N) < 0.3
resolution_hours = rng.exponential(20, N) * np.where(is_repeat, 1.6, 1.0) * np.where(tier == 2, 0.7, 1.0)
df = pd.DataFrame({"channel": pd.Categorical(channel).codes, "tier": tier, "is_repeat": is_repeat.astype(int),
                   "resolution_hours": resolution_hours, "resolved_in_24h": (resolution_hours <= 24).astype(int)})

KNOWN_AT_PREDICTION = {"channel": True, "tier": True, "is_repeat": True, "resolution_hours": False}   # the dictionary column
target = "resolved_in_24h"


def cv_accuracy(columns):
    scores = cross_val_score(HistGradientBoostingClassifier(random_state=0), df[columns], df[target], cv=5)
    return f"{scores.mean():.3f} +/- {scores.std():.3f}"      # mean and spread over the 5 folds


everything = [c for c in df.columns if c != target]
allowed = [c for c in everything if KNOWN_AT_PREDICTION[c]]
print(f"\nthe biggest class alone scores {max(df[target].mean(), 1 - df[target].mean()):.3f}")
print(f"all columns {everything}: accuracy {cv_accuracy(everything)}")
print(f"only columns known at prediction time {allowed}: accuracy {cv_accuracy(allowed)}")

# At prediction time the new ticket does not have the column at all.
new_ticket = pd.DataFrame({"channel": [1], "tier": [2], "is_repeat": [0]})
model = HistGradientBoostingClassifier(random_state=0).fit(df[everything], df[target])
try:
    model.predict(new_ticket)
except ValueError as error:
    print("\nthe all-columns model on a ticket that has just been opened ->", type(error).__name__ + ":", str(error).splitlines()[0])
```

**Observed output (Python 3.13.14, NumPy 2.6.0, pandas 3.1.2, scikit-learn 1.10.0):**

```text
numpy 2.6.0  pandas 3.1.2  scikit-learn 1.10.0

the biggest class alone scores 0.661
all columns ['channel', 'tier', 'is_repeat', 'resolution_hours']: accuracy 0.999 +/- 0.001
only columns known at prediction time ['channel', 'tier', 'is_repeat']: accuracy 0.658 +/- 0.007

the all-columns model on a ticket that has just been opened -> ValueError: The feature names should match those that were passed during fit.
```

What to notice:

- **0.999 with the column and 0.658 without it** (a spread over the folds of 0.001 and 0.007), where always answering the biggest class scores 0.661. The column is the target written another way (resolved within 24 hours is `resolution_hours <= 24`), so any model finds it.
- **The model that used it cannot be used.** A ticket that has just been opened has no `resolution_hours`, and `predict` stops with a `ValueError` about the feature names. A model that fails loudly is the better case: a pipeline that fills the missing column with 0 or the mean would answer, and be wrong.
- **The flag does the work,** in one line: `[c for c in everything if KNOWN_AT_PREDICTION[c]]`. A new column added to the table is then not a feature until somebody has said when it is known.

The honest accuracy is not a disappointment. It is the first true number, and the starting point: the baseline to beat is 0.661, and the work is to find columns that are known early and carry information.

[Systematic EDA and Leakage Checks](../09-systematic-eda-univariate-bivariate-and-leakage-checks/README.md) shows how to find columns like this when nobody wrote the flag down, by looking for a column that predicts the target suspiciously well.

## Cheat Sheet

> [!cheatsheet] Your data: rows, columns, types and a data dictionary
> ### The moves
> - Write "one row is one ..." and list the columns that identify the entity.
> - Give every column a kind: numeric, categorical, ordinal, boolean, datetime, text, id.
> - Read files with declared types: `pd.read_csv(path, dtype={"id": "string", "tier": "category"}, parse_dates=["created_at"])`.
> - Make an ordered category: `pd.CategoricalDtype(["bronze", "silver", "gold"], ordered=True)`.
> - Keep a dictionary in code (name, kind, dtype, allowed, range, missing, unique, known) and run `problems(df, dictionary)` on every new table.
> - Build the feature list from the dictionary: `[c for c in df.columns if known[c]]`.
>
> ### Decide
> - Digits you do not add up (ids, zip codes, phone numbers): text, not integers.
> - Rows of the same customer or of a time order: split by customer or by time.
> - A label that arrives later: drop rows whose label is not final.
> - A column that exists only after the outcome: out of the features.
> - Two labellers agree on $a$: noise $p = (1 - \sqrt{2a - 1})/2$, ceiling $1 - p$.
>
> ### Numbers worth remembering
> - Tickets: 12 rows, 8 customers; 0.583 of tickets and 0.875 of customers resolved in time.
> - Dictionary check: 0 problems on the clean table, 6 on the table with six faults.
> - Export at day 60: 0.239 against a true 0.716; 76.1% of that day's labels not yet known.
> - Agreement 0.824 means a flip rate of 0.098 and a ceiling of 0.903.
> - Id as a feature: 0.826 random, 0.731 on later rows, against a baseline of 0.736 and 0.731.
> - Breast cancer: 569 rows, 212 malignant (label 0), 357 benign (label 1).
>
> ### Traps
> - `read_csv` makes `0412` the integer 412 and reads `n/a` as missing without a message.
> - `isinstance(True, int)` is `True`: test for `bool` first.
> - `recall_score` and friends take label 1 as the positive class by default.
> - A table's description is a claim: the diabetes "age in years" holds standardised values.
> - A column such as a closing time can make a model perfect and unusable.
>
> ### Before you ship
> - [ ] The row, the target and its origin are written down.
> - [ ] Every column has a kind, a unit and a "known at prediction time" flag.
> - [ ] The dictionary check passes, and runs on every new table.
> - [ ] The split matches how the model will be used (by time, by customer).
> - [ ] The score is compared with the biggest-class baseline.

## Further Reading and Sources

- [pandas user guide: Categorical data](https://pandas.pydata.org/docs/user_guide/categorical.html): ordered categoricals and the rules for comparing them (section 6).
- [`pandas.read_csv`](https://pandas.pydata.org/docs/reference/api/pandas.read_csv.html): `dtype`, `parse_dates`, `na_values` and `keep_default_na`, including that by default "empty string, 'NaN', 'N/A', 'NULL', and other common representations of missing data" are read as missing, and that "specifying a dtype does not change how missing values are parsed" (sections 4 and 6).
- [scikit-learn toy datasets](https://scikit-learn.org/stable/datasets/toy_dataset.html): the breast-cancer and diabetes descriptions used in section 9 and in exercise 9.
- [`recall_score` reference](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.recall_score.html): `pos_label=1` as the default (section 9).
- [Gebru and others, "Datasheets for Datasets"](https://arxiv.org/abs/1803.09010): the proposal that "every dataset be accompanied with a datasheet that documents its motivation, composition, collection process, recommended uses, and so on", of which the data dictionary of section 4 is the column-level part.

## Next

Continue to **[NumPy Arrays: ndarray, Shapes, Dtypes, and Contiguous Memory](../01-numpy-ndarrays-dtypes-and-memory-layout/README.md)**, which looks at what a dtype is in memory, the layer under every pandas column.

[← Previous Module](../00-jupyter-uv-and-reproducible-data-environments/README.md) | [Track Overview](../README.md) | [Next Module →](../01-numpy-ndarrays-dtypes-and-memory-layout/README.md)
