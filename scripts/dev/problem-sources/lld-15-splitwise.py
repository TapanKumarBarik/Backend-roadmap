# LLD 15 (Splitwise): three problems. Money: weighted split with largest remainder; an append-only expense log with idempotent requests and reversals; a pair-debts report with canonical netting.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-15-splitwise.py
L = 'lld/15-splitwise-expense-sharing/README.md'

PROBLEMS = [
P(
    slug='weighted-split-remainder', title='Split by Weights Without Losing a Cent', topic='python-fundamentals', difficulty='intermediate', module=L,
    description='Turn a total in cents and a list of weights into shares that always sum to the total, giving leftover cents to the largest fractional remainders.',
    related=[
        {'slug': 'lld-expense-sharing-2', 'why': 'Exact and percent splits behind one strategy interface.'},
        {'slug': 'expense-log-and-reversals', 'why': 'Feed the shares into an append-only log.'},
    ],
    statement=r'''A "split by shares" strategy (2 : 1 : 1, or nights stayed) must hand out **every cent**. Write:

`split_by_weights(total, weights)`

- `total` is a whole number of **cents** `>= 0`.
- `weights` is a non-empty list of **positive whole numbers**, one per person, in input order.
- Return a list of cents, one per weight, in the same order, whose sum is **exactly** `total`.

Rule: each person first gets `total * weight // sum(weights)` (rounded down). The cents still unassigned go **one each** to the people with the **largest fractional remainder** (`total * weight % sum(weights)`); on a tie the **earlier person** gets it first.

`ValueError` when `total` is not a whole number `>= 0` (`bool` is not a number), when `weights` is not a non-empty list, or when any weight is not a positive whole number.

**Example**

```python
split_by_weights(10000, [1, 1, 1])   # [3334, 3333, 3333]
split_by_weights(100, [2, 1, 1])     # [50, 25, 25]
split_by_weights(10, [1, 2])         # [3, 7]
```''',
    starter=r'''def split_by_weights(total, weights):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert split_by_weights(10000, [1, 1, 1]) == [3334, 3333, 3333]
assert split_by_weights(100, [2, 1, 1]) == [50, 25, 25]
assert split_by_weights(10, [1, 2]) == [3, 7]
assert split_by_weights(0, [1, 2, 3]) == [0, 0, 0]
assert split_by_weights(5, [1]) == [5]
assert split_by_weights(1, [1, 1, 1]) == [1, 0, 0]
assert split_by_weights(2, [1, 1, 1]) == [1, 1, 0]
assert split_by_weights(100, [1, 2]) == [33, 67]
assert split_by_weights(100, [2, 1]) == [67, 33]
assert split_by_weights(7, [3, 3, 1]) == [3, 3, 1]
assert split_by_weights(10, [3, 3, 4]) == [3, 3, 4]
assert split_by_weights(1000, [7, 3]) == [700, 300]
assert split_by_weights(10, [5, 5, 5, 5]) == [3, 3, 2, 2]
assert split_by_weights(11, [1, 1, 9]) == [1, 1, 9]
assert split_by_weights(10, [1, 1, 9]) == [1, 1, 8]
assert split_by_weights(12, [5, 1, 1, 1]) == [8, 2, 1, 1]
for total, weights in ((9999, [3, 5, 7]), (1234567, [1, 1, 2, 3, 5, 8]), (31, [6, 6, 6, 6, 6])):
    out = split_by_weights(total, weights)
    assert sum(out) == total and len(out) == len(weights)
    assert all(abs(o - total * w / sum(weights)) < 1 for o, w in zip(out, weights))
orig = [2, 1, 1]
split_by_weights(100, orig)
assert orig == [2, 1, 1]
for bad in (-1, 1.5, True, "10", None):
    assert raises(ValueError, split_by_weights, bad, [1, 1])
for bad in ([], None, "11", (1, 1), [0, 1], [-1, 2], [1.5, 1], [True, 1], [1, "2"]):
    assert raises(ValueError, split_by_weights, 100, bad)''',
    solution=r'''def _whole(x):
    return type(x) is int


def split_by_weights(total, weights):
    if not _whole(total) or total < 0:
        raise ValueError("total must be a whole number of cents >= 0")
    if type(weights) is not list or not weights:
        raise ValueError("weights must be a non-empty list")
    if any(not _whole(w) or w < 1 for w in weights):
        raise ValueError("weights must be positive whole numbers")
    whole = sum(weights)
    out = [total * w // whole for w in weights]
    left = total - sum(out)
    order = sorted(range(len(weights)), key=lambda i: (-(total * weights[i] % whole), i))
    for i in order[:left]:
        out[i] += 1
    return out''',
    explanation=r'''The rule is **floor, then largest remainder**. Each person's exact share is `total * weight / sum(weights)`. Rounding every share down never overpays, and the cents lost to rounding are fewer than the number of people, so they can be handed out one each. Giving them to the people whose exact share was rounded down by the most is the fairest deterministic choice, and breaking ties by input order makes the result repeatable.

`10000` over `[1, 1, 1]` floors to `3333` each and leaves one cent; all three remainders tie, so the first person gets it: `3334, 3333, 3333`. The sum is therefore always exactly `total`, which is the invariant the ledger relies on. Remember to use integers only: a float `total * w / whole` would drift.''',
    hints=[
        r'''Floor each share first: `total * w // sum(weights)`. How many cents are left over, and can it ever be as many as the number of people?''',
        r'''The remainder of person i is `total * w % sum(weights)`. Sort the indexes by (largest remainder first, lowest index first) and give one extra cent to the first `left` of them.''',
    ],
),
P(
    slug='expense-log-and-reversals', title='Append-Only Expense Log with Retries and Reversals', topic='python-fundamentals', difficulty='advanced', module=L,
    description='Keep expenses as an append-only log, deduplicate retried requests by id, undo an expense by appending its reversal, and derive every net balance from the log.',
    related=[
        {'slug': 'weighted-split-remainder', 'why': 'Where the shares of an expense come from.'},
        {'slug': 'pair-debts-report', 'why': 'Turn the log into who-owes-whom lines.'},
    ],
    statement=r'''Balances are a **derived view** of an append-only log: never edit a balance by hand. Write a class `ExpenseLog` with:

- `add(request_id, payer, total, shares)`: `shares` maps each participant to cents. The shares must sum **exactly** to `total` (the payer may or may not appear in `shares`). Returns the new **expense id**, a whole number starting at `1` and growing by one for every new entry (expenses and reversals).
  - A repeat of the **same** `request_id` with the **same** `payer`, `total` and `shares` is a retry: return the **first** id and append nothing.
  - The **same** `request_id` with different details: `ValueError("request id reused")`.
- `reverse(expense_id)`: appends a **reversal** that exactly cancels that expense and returns the reversal's id. `ValueError("unknown expense")` for an id that does not exist or that is itself a reversal; `ValueError("already reversed")` if it was reversed before.
- `net()`: returns a dict of each person's net cents derived from the whole log: the payer gets `+total` and every person in `shares` gets `-share`. A person with net `0` is **left out**. The values always sum to `0`.
- `size`: a property, the number of entries in the log (expenses and reversals).

Validation (`ValueError`, nothing appended): `request_id` and `payer` non-empty strings; `total` a whole number of cents `> 0` (`bool` not allowed); `shares` a non-empty dict of non-empty-string names to whole cents `>= 0`; the shares sum to `total`.

**Example**

```python
log = ExpenseLog()
log.add("r1", "Alice", 9000, {"Alice": 3000, "Bob": 3000, "Cara": 3000})   # 1
log.add("r1", "Alice", 9000, {"Alice": 3000, "Bob": 3000, "Cara": 3000})   # 1 (a retry)
log.net()           # {'Alice': 6000, 'Bob': -3000, 'Cara': -3000}
log.reverse(1)      # 2
log.net()           # {}
```''',
    starter=r'''class ExpenseLog:
    def __init__(self):
        ...

    def add(self, request_id, payer, total, shares):
        ...

    def reverse(self, expense_id):
        ...

    def net(self):
        ...

    @property
    def size(self):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def part1():
    log = ExpenseLog()
    assert log.size == 0 and log.net() == {}
    s = {"Alice": 3000, "Bob": 3000, "Cara": 3000}
    assert log.add("r1", "Alice", 9000, s) == 1
    assert log.size == 1
    assert log.net() == {"Alice": 6000, "Bob": -3000, "Cara": -3000}
    assert log.add("r1", "Alice", 9000, dict(s)) == 1
    assert log.size == 1 and log.net() == {"Alice": 6000, "Bob": -3000, "Cara": -3000}
    assert raises(ValueError, log.add, "r1", "Bob", 9000, s)
    assert raises(ValueError, log.add, "r1", "Alice", 9001, s)
    assert raises(ValueError, log.add, "r1", "Alice", 9000, {"Bob": 9000})
    assert log.size == 1
    assert log.add("r2", "Bob", 1000, {"Alice": 400, "Cara": 600}) == 2
    assert log.net() == {"Alice": 5600, "Bob": -2000, "Cara": -3600}
    assert sum(log.net().values()) == 0
    return True

def part2():
    one = ExpenseLog()
    assert raises(ValueError, one.reverse, True)
    one.add("only", "A", 100, {"B": 100})
    assert raises(ValueError, one.reverse, True) and raises(ValueError, one.reverse, 2)
    assert one.reverse(1) == 2 and one.net() == {}
    log = ExpenseLog()
    log.add("a", "Alice", 600, {"Bob": 600})
    log.add("b", "Bob", 600, {"Alice": 600})
    assert log.net() == {}
    assert log.reverse(1) == 3
    assert log.size == 3
    assert log.net() == {"Alice": -600, "Bob": 600}
    assert raises(ValueError, log.reverse, 1)
    assert raises(ValueError, log.reverse, 3)
    assert raises(ValueError, log.reverse, 4)
    assert raises(ValueError, log.reverse, 0)
    assert raises(ValueError, log.reverse, True)
    assert raises(ValueError, log.reverse, "2")
    assert log.reverse(2) == 4
    assert log.net() == {}
    assert log.size == 4
    assert log.add("c", "Cara", 100, {"Cara": 100}) == 5
    assert log.net() == {}
    return True

def part3():
    log = ExpenseLog()
    for bad in ("", None, 5):
        assert raises(ValueError, log.add, bad, "A", 100, {"B": 100})
        assert raises(ValueError, log.add, "r", bad, 100, {"B": 100})
    for bad in (0, -5, 1.5, True, "100", None):
        assert raises(ValueError, log.add, "r", "A", bad, {"B": 100})
    for bad in ({}, None, [("B", 100)], {"B": 99}, {"B": 101}, {"B": -50, "C": 150}, {"": 100}, {"B": 100.0}, {"B": True}, {5: 100}):
        assert raises(ValueError, log.add, "r", "A", 100, bad)
    assert raises(ValueError, log.add, "r", "A", True, {"B": 1})
    assert raises(ValueError, log.add, "r", "A", 0, {"B": 0})
    assert log.size == 0
    assert log.add("r", "A", 100, {"B": 100, "C": 0}) == 1
    assert log.net() == {"A": 100, "B": -100}
    assert log.add("z", "B", 50, {"B": 0, "C": 50}) == 2
    assert log.net() == {"A": 100, "B": -50, "C": -50}
    shares = {"B": 100}
    log2 = ExpenseLog()
    log2.add("q", "A", 100, shares)
    shares["B"] = 1
    shares["C"] = 99
    assert log2.net() == {"A": 100, "B": -100}
    assert log2.add("q", "A", 100, {"B": 100}) == 1
    out = log2.net()
    out["Z"] = 5
    assert log2.net() == {"A": 100, "B": -100}
    return True

assert part1()
assert part2()
assert part3()''',
    solution=r'''def _whole(x):
    return type(x) is int


def _name(x):
    return type(x) is str and x != ""


class ExpenseLog:
    def __init__(self):
        self._entries = []         # (payer, total, shares) ; a reversal has the totals negated
        self._by_request = {}      # request_id -> (details, id)
        self._reversed = set()
        self._reversal_ids = set()

    def add(self, request_id, payer, total, shares):
        if not _name(request_id) or not _name(payer):
            raise ValueError("request id and payer must be non-empty strings")
        if not _whole(total) or total <= 0:
            raise ValueError("total must be a whole number of cents > 0")
        if type(shares) is not dict or not shares:
            raise ValueError("shares must be a non-empty dict")
        for name, cents in shares.items():
            if not _name(name) or not _whole(cents) or cents < 0:
                raise ValueError("bad share")
        if sum(shares.values()) != total:
            raise ValueError("shares must sum to the total")
        details = (payer, total, tuple(sorted(shares.items())))
        seen = self._by_request.get(request_id)
        if seen is not None:
            if seen[0] != details:
                raise ValueError("request id reused")
            return seen[1]
        self._entries.append((payer, total, dict(shares)))
        new_id = len(self._entries)
        self._by_request[request_id] = (details, new_id)
        return new_id

    def reverse(self, expense_id):
        if (not _whole(expense_id) or not 1 <= expense_id <= len(self._entries)
                or expense_id in self._reversal_ids):
            raise ValueError("unknown expense")
        if expense_id in self._reversed:
            raise ValueError("already reversed")
        payer, total, shares = self._entries[expense_id - 1]
        self._entries.append((payer, -total, {n: -c for n, c in shares.items()}))
        self._reversed.add(expense_id)
        self._reversal_ids.add(len(self._entries))
        return len(self._entries)

    def net(self):
        out = {}
        for payer, total, shares in self._entries:
            out[payer] = out.get(payer, 0) + total
            for name, cents in shares.items():
                out[name] = out.get(name, 0) - cents
        return {n: c for n, c in out.items() if c != 0}

    @property
    def size(self):
        return len(self._entries)''',
    explanation=r'''The log is the **source of truth** and `net()` is derived from it, which is the append-only idea from the lecture: to undo an expense you do not edit a balance, you append its negation. The reversal stores the same payer with every amount negated, so adding it to the log cancels the original exactly, and the audit trail still shows both.

Idempotency is a dictionary from `request_id` to the original details and id. A repeat with identical details returns the first id and appends nothing; a repeat with **different** details is a client bug and is rejected, because silently ignoring it would hide a lost update. Shares are copied on the way in and `net()` builds a new dict on the way out, so callers can never change the log by holding on to their own dict. In a real service the id lookup and the append run under one lock, or are a unique constraint in the database.''',
    hints=[
        r'''Keep a list of entries and a dict from request id to (details, id). Store a copy of the shares so the caller cannot change them later.''',
        r'''A reversal is another entry with the total and every share negated. Remember which ids were reversed, and which ids are themselves reversals.''',
        r'''`net()` loops over every entry: the payer gains `total`, each participant loses their share. Drop the zeros at the end.''',
    ],
),
P(
    slug='pair-debts-report', title='Who Owes Whom: The Pair Report', topic='python-fundamentals', difficulty='advanced', module=L,
    description='From expenses and payments, build the sorted who-owes-whom lines with one netted number per pair, formatted in dollars from integer cents.',
    related=[
        {'slug': 'expense-log-and-reversals', 'why': 'The log the report is derived from.'},
        {'slug': 'lld-expense-sharing-3', 'why': 'Settle everyone with the fewest payments.'},
    ],
    statement=r'''A debt between two people is a fact about the **pair**. Write:

`debts_report(expenses, payments)`

- `expenses` is a list of `(payer, shares)` where `shares` maps each participant to the cents they owe for that expense. A participant who is the payer owes nothing to themselves.
- `payments` is a list of `(from_person, to_person, cents)`: `from_person` really paid `to_person`, which reduces what `from_person` owes.
- Return a **sorted list of strings** `"<debtor> owes <creditor> $D.CC"`, **one line per pair** with a non-zero balance, after netting the two directions into one number. `D` has no thousands separators; `CC` is always two digits.

Sorting is plain string order of the lines. Pairs that net to zero are omitted.

`ValueError` for a malformed input: an expense or payment that is not a tuple of the right shape, a name that is not a non-empty string, cents that are not whole numbers `>= 0` (`bool` not allowed), a payment from a person to themselves, or `shares` that is not a dict.

**Example**

```python
expenses = [("Alice", {"Alice": 2000, "Bob": 3000}), ("Bob", {"Alice": 1200})]
debts_report(expenses, [("Bob", "Alice", 500)])
# ['Bob owes Alice $13.00']      (3000 - 1200 - 500 = 1300 cents)
```''',
    starter=r'''def debts_report(expenses, payments):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

e = [("Alice", {"Alice": 2000, "Bob": 3000}), ("Bob", {"Alice": 1200})]
assert debts_report(e, [("Bob", "Alice", 500)]) == ["Bob owes Alice $13.00"]
assert debts_report(e, []) == ["Bob owes Alice $18.00"]
assert debts_report(e, [("Bob", "Alice", 1800)]) == []
assert debts_report(e, [("Bob", "Alice", 2000)]) == ["Alice owes Bob $2.00"]
assert debts_report([], []) == []
assert debts_report([("A", {"A": 500})], []) == []
assert debts_report([("A", {"B": 5})], []) == ["B owes A $0.05"]
assert debts_report([("A", {"B": 100000})], []) == ["B owes A $1000.00"]
assert debts_report([("A", {"B": 101})], []) == ["B owes A $1.01"]
assert debts_report([("A", {"B": 1050})], []) == ["B owes A $10.50"]
assert debts_report([("A", {"B": 0})], []) == []
many = [("Alice", {"Bob": 1000, "Cara": 2000}), ("Bob", {"Cara": 500}), ("Cara", {"Alice": 300})]
assert debts_report(many, []) == ["Bob owes Alice $10.00", "Cara owes Alice $17.00", "Cara owes Bob $5.00"]
assert debts_report(many, [("Cara", "Alice", 1700), ("Bob", "Alice", 1000)]) == ["Cara owes Bob $5.00"]
both = [("A", {"B": 700}), ("B", {"A": 700})]
assert debts_report(both, []) == []
order = [("Zed", {"Amy": 100}), ("Bea", {"Amy": 100})]
assert debts_report(order, []) == ["Amy owes Bea $1.00", "Amy owes Zed $1.00"]
pay_only = debts_report([], [("A", "B", 250)])
assert pay_only == ["B owes A $2.50"]
assert debts_report([("A", {"B": 300})], [("B", "A", 100), ("B", "A", 100)]) == ["B owes A $1.00"]
src = [("A", {"B": 100})]
debts_report(src, [])
assert src == [("A", {"B": 100})]
for bad in (None, [("A",)], [("A", {"B": 1}, 3)], [("A", [("B", 1)])], [("", {"B": 1})], [(5, {"B": 1})],
            [("A", {"": 1})], [("A", {"B": -1})], [("A", {"B": 1.5})], [("A", {"B": True})], ["AB"]):
    assert raises(ValueError, debts_report, bad, [])
for bad in (None, [("A", "B")], [("A", "B", -1)], [("A", "B", 1.5)], [("A", "B", True)], [("A", "A", 5)],
            [("", "B", 5)], [("A", 7, 5)], [["A", "B", 5]], ["abc"]):
    assert raises(ValueError, debts_report, [], bad)''',
    solution=r'''def _name(x):
    return type(x) is str and x != ""


def _cents(x):
    return type(x) is int and x >= 0


def debts_report(expenses, payments):
    if type(expenses) is not list or type(payments) is not list:
        raise ValueError("expenses and payments must be lists")
    pair = {}                                  # (low, high) -> cents the low name owes the high name

    def add_debt(debtor, creditor, cents):
        key = (min(debtor, creditor), max(debtor, creditor))
        pair[key] = pair.get(key, 0) + (cents if debtor == key[0] else -cents)

    for item in expenses:
        if type(item) is not tuple or len(item) != 2:
            raise ValueError("an expense is (payer, shares)")
        payer, shares = item
        if not _name(payer) or type(shares) is not dict:
            raise ValueError("bad expense")
        for person, cents in shares.items():
            if not _name(person) or not _cents(cents):
                raise ValueError("bad share")
        for person, cents in shares.items():
            if person != payer:
                add_debt(person, payer, cents)
    for item in payments:
        if type(item) is not tuple or len(item) != 3:
            raise ValueError("a payment is (from, to, cents)")
        src, dst, cents = item
        if not _name(src) or not _name(dst) or not _cents(cents) or src == dst:
            raise ValueError("bad payment")
        add_debt(src, dst, -cents)
    lines = []
    for (low, high), cents in pair.items():
        if cents == 0:
            continue
        debtor, creditor = (low, high) if cents > 0 else (high, low)
        lines.append(f"{debtor} owes {creditor} ${abs(cents) // 100}.{abs(cents) % 100:02d}")
    return sorted(lines)''',
    explanation=r'''Every debt is stored under a **canonical key**, the sorted pair of names, as one signed number: positive means the first name owes the second. Adding a debt in the other direction is just a sign flip on the same number, so the two directions net automatically and there is no second copy to drift. A payment is a debt with a negative amount.

At the end each non-zero pair becomes one line, the debtor decided by the sign. Money is integer cents all the way and is formatted only at the edge: `abs(cents) // 100` for the dollars and `abs(cents) % 100:02d` for the cents, so `5` prints as `$0.05` and `101` as `$1.01`. Validating every tuple first means a bad input raises before anything is returned. This is the same shape as the lecture's `Ledger`, minus the lock.''',
    hints=[
        r'''Keep one dict keyed by `(min(a, b), max(a, b))`. Decide once what a positive number means (the first name owes the second) and flip the sign when you add a debt from the other direction.''',
        r'''A payment from X to Y reduces what X owes Y, so add it as a debt of `-cents` from X to Y.''',
        r'''Format with integers: dollars are `cents // 100`, the remainder is `cents % 100` padded to two digits.''',
    ],
),
]
