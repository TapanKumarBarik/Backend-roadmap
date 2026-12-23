# Code Splitwise

<!-- hero: lld -->
**Track 10: LLD: Practical Software Engineering and Design · Lecture 128 of 182 · Day 144 · Day 145** · Prerequisites: [Design Splitwise](../08-design-splitwise/README.md).

> **Shared workbook** [Bookings and shared expenses · PDF](/notes/sde-program/10-lld-practical-design/06-design-bookmyshow.pdf) · See case 09, “Post a dinner once and settle it twice”.

> [!sixty]
> 1. **Expense.** Credit the payer and debit all listed participants.
> 2. **Payment.** Move the debtor and creditor toward zero by the same amount.
> 3. **Replay.** Compare the command body when an ID appears again.
> 4. **Watch for this.** A zero group total cannot detect a duplicate expense. Crediting and debiting the same event twice still sums to zero. Check event identity separately.
> 5. **Try it.** Use ADD with an expense ID, payer, positive cents and a list of unique participants. PAY takes a reference, debtor, creditor and cents. SHOW prints the balances.

## Roadmap

Ana pays 100 cents for dinner. Bo’s app retries the expense submission before paying his share. Cy settles later. A correct ledger must recognize the duplicate and still accept two separate repayments.

After this lecture you will be able to do four things.

- Parse expense commands.
- Preserve every cent.
- Detect a conflicting retry.
- Post and verify a repayment.

> [!key] Build a command-line expense ledger that conserves integer cents, checks duplicate requests and reconciles repayments.

## Full lessons and diagrams

- [Splitwise: Expense Sharing, Exact Money and Debt Simplification](../../../lld/15-splitwise-expense-sharing/README.md)
- [Repository and Unit of Work](../../../lld/25-design-patterns-one-at-a-time/27-repository-and-unit-of-work/README.md)
- [Command](../../../lld/25-design-patterns-one-at-a-time/17-command/README.md)

## Post a dinner once and settle it twice

Choose one currency, a single group and integer cents. ADD E1 Ana 100 Ana Bo Cy credits Ana 100 and debits 34, 33 and 33 in input order. SHOW reports balances in first-seen order. PAY P1 Bo Ana 33 adds 33 to Bo and subtracts 33 from Ana. It records a settlement without initiating a real payment.

![Each payment moves two balances toward zero by the same amount.](images/case.svg)

*Each payment moves two balances toward zero by the same amount.*

### By hand

| Event | Ana | Bo | Cy |
| --- | --- | --- | --- |
| Dinner E1 | 66 | −33 | −33 |
| Replay E1 | 66 | −33 | −33 |
| Bo pays 33 | 33 | 0 | −33 |
| Cy pays 33 | 0 | 0 | 0 |

Why does the payer receive only 66 cents after paying 100?

<details><summary>Check your reasoning</summary>

Ana also ate dinner. Her own share is 34 cents. The others owe her the remaining 66. Each row sums to zero, including the replay.

</details>

### How it works

Build a delta map before applying any writes. Reject duplicate names, invalid amounts and payments exceeding the outstanding balance on either side. Store the accepted command under its event ID. An identical retry returns replay. Reusing that ID with a different payload returns conflict. A failed command never consumes its ID.

### Run the example

Use ADD with an expense ID, payer, positive cents and a list of unique participants. PAY takes a reference, debtor, creditor and cents. SHOW prints the balances.

````carousel

```python
class Ledger:
    def __init__(self):
        self.net = {}
        self.events = {}

    def post(self, p):
        op, key, who, raw, *people = p
        if key in self.events:
            return "replay" if self.events[key] == p else "conflict"
        if not (1 <= len(raw) <= 8 and raw.isascii() and raw.isdigit()):
            return "invalid"
        cents = int(raw)
        if not cents or len(set(people)) != len(people):
            return "invalid"
        delta = {who: cents}
        if op == "ADD":
            base, extra = divmod(cents, len(people))
            for i, name in enumerate(people):
                share = base + int(i < extra)
                delta[name] = delta.get(name, 0) - share
        else:
            to = people[0]
            if -self.net.get(who, 0) < cents or self.net.get(to, 0) < cents:
                return "invalid"
            delta[to] = -cents
        for name, amount in delta.items():
            self.net[name] = self.net.get(name, 0) + amount
        self.events[key] = p
        return "saved"

def controller(line):
    p = line.split()
    if p == ["SHOW"]:
        return " ".join(k + "=" + str(v) for k, v in ledger.net.items()) or "empty"
    if len(p) >= 5 and p[0] == "ADD":
        return ledger.post(p)
    if len(p) == 5 and p[0] == "PAY":
        op, key, src, dst, cents = p
        return ledger.post([op, key, src, cents, dst])
    return "invalid"

ledger = Ledger()
commands = ["ADD E1 Ana 100 Ana Bo Cy", "ADD E1 Ana 100 Ana Bo Cy",
            "SHOW", "PAY P1 Bo Ana 33", "SHOW", "PAY P2 Cy Ana 33", "SHOW"]
for line in commands:
    print(controller(line))
```

```text
saved
replay
Ana=66 Bo=-33 Cy=-33
saved
Ana=33 Bo=0 Cy=-33
saved
Ana=0 Bo=0 Cy=0
```

<!-- slide -->

```javascript
class Ledger {
  net = new Map();
  events = new Map();

  post(p) {
    const [op, key, who, raw, ...people] = p;
    const payload = JSON.stringify(p);
    if (this.events.has(key)) {
      return this.events.get(key) === payload ? "replay" : "conflict";
    }
    if (!/^[0-9]{1,8}$/.test(raw)) return "invalid";
    const cents = Number(raw);
    if (!cents || new Set(people).size !== people.length) return "invalid";
    const delta = new Map([[who, cents]]);
    if (op === "ADD") {
      const base = Math.floor(cents / people.length);
      const extra = cents % people.length;
      people.forEach((name, i) => {
        const share = base + (i < extra ? 1 : 0);
        delta.set(name, (delta.get(name) ?? 0) - share);
      });
    } else {
      const to = people[0];
      if (-(this.net.get(who) ?? 0) < cents || (this.net.get(to) ?? 0) < cents) {
        return "invalid";
      }
      delta.set(to, -cents);
    }
    for (const [name, amount] of delta) {
      this.net.set(name, (this.net.get(name) ?? 0) + amount);
    }
    this.events.set(key, payload);
    return "saved";
  }
}

function controller(line) {
  const p = line.trim().split(/\s+/);
  if (p.length === 1 && p[0] === "SHOW") {
    return [...ledger.net].map(([k, v]) => k + "=" + v).join(" ") || "empty";
  }
  if (p.length >= 5 && p[0] === "ADD") return ledger.post(p);
  if (p.length === 5 && p[0] === "PAY") {
    const [op, key, src, dst, cents] = p;
    return ledger.post([op, key, src, cents, dst]);
  }
  return "invalid";
}

const ledger = new Ledger();
const commands = ["ADD E1 Ana 100 Ana Bo Cy", "ADD E1 Ana 100 Ana Bo Cy",
                  "SHOW", "PAY P1 Bo Ana 33", "SHOW", "PAY P2 Cy Ana 33", "SHOW"];
for (const line of commands) console.log(controller(line));
```

```text
saved
replay
Ana=66 Bo=-33 Cy=-33
saved
Ana=33 Bo=0 Cy=-33
saved
Ana=0 Bo=0 Cy=0
```

````

### Try your own commands

[Download the ledger command-line lab · ZIP](/downloads/lld-practical/ledger.zip). Extract the files and run `python ledger.py` or `node ledger.cjs`. Type one command per line. The README includes input files and expected results. Restart to reset the in-memory session.

> [!pitfall] A zero group total cannot detect a duplicate expense. Crediting and debiting the same event twice still sums to zero. Check event identity separately.

## Practice

What happens if E1 is submitted with Bo listed first on the retry?

<details><summary>Reveal the answer</summary>

The payload changed and the extra cent would move to Bo. Return conflict. A deliberate correction needs a new auditable entry.

</details>

## Project

Add HISTORY for a member. Store each event’s original deltas so a reversal can negate them exactly even after a change to the rounding policy.

## Interview questions

> [!interview] How would you support a correction after settlement?
> Append an explicit reversal that negates the original stored shares, then post a corrected expense with a fresh ID. Recalculate balances including payments already made. Do not silently rewrite past settlements.

## Quiz

- [LLD: Splitwise expense sharing](/practice/quiz/lld-splitwise-expense-sharing/)
- [Design patterns: Command](/practice/quiz/lld-pattern-command/)

## Glossary and cheat sheet

- **Expense** — Credit the payer and debit all listed participants.
- **Payment** — Move the debtor and creditor toward zero by the same amount.
- **Replay** — Compare the command body when an ID appears again.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Append-Only Expense Log with Retries and Reversals | Advanced | [Solve it now](/practice/code/expense-log-and-reversals/) |
| Shared Expenses, Step 1: Equal Splits | Intermediate | [Solve it now](/practice/code/lld-expense-sharing-1/) |
| Shared Expenses, Step 3: Settle Up | Advanced | [Solve it now](/practice/code/lld-expense-sharing-3/) |
| Make the Ledger Testable | Advanced | [Solve it now](/practice/code/lld-testable-audit-ledger/) |

## Go deeper on the site

- [Track 10 study routes](../README.md)
- [Low-level design library](../../../lld/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Splitwise: Expense Sharing, Exact Money and Debt Simplification](../../../lld/15-splitwise-expense-sharing/README.md).

## Next

Previous: [Design Splitwise](../08-design-splitwise/README.md) · Track overview: [Track: LLD: Practical Software Engineering and Design](../README.md)
