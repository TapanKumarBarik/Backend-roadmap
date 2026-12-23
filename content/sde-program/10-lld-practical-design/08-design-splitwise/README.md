# Design Splitwise

<!-- hero: lld -->
**Track 10: LLD: Practical Software Engineering and Design · Lecture 127 of 182 · Day 141 · Day 143** · Prerequisites: [Code BookMyShow](../07-code-bookmyshow/README.md).

> **Shared workbook** [Bookings and shared expenses · PDF](/notes/sde-program/10-lld-practical-design/06-design-bookmyshow.pdf) · See case 08, “Four payments or three?”.

> [!sixty]
> 1. **Balance.** Net equals money paid minus the share owed.
> 2. **Conservation.** Every posted expense leaves the group total at zero.
> 3. **Objective.** Count the transfers, even when the total value stays the same.
> 4. **Watch for this.** The search can take factorial time. Use it for small unrestricted groups. A fast largest-first solver gives at most n − 1 payments for n nonzero balances, with no minimum guarantee.
> 5. **Try it.** Search for the minimum transfer count. Negative balances owe money. The input must sum to zero.

## Roadmap

Five friends finish a trip. A, B and C owe 4, 3 and 2 cents. D and E should receive 5 and 4. The group can pay anyone directly. Pairing the largest debtor with the largest creditor sounds sensible. Does it minimize the number of payments?

After this lecture you will be able to do four things.

- Allocate indivisible cents.
- Compare two payment plans.
- Prove a lower bound.
- Implement exact search for a small group.

> [!key] Compare largest-first settlement with an exact search for the fewest transfers. A five-person trip shows why the two results can differ.

## Full lessons and diagrams

- [Splitwise: Expense Sharing, Exact Money and Debt Simplification](../../../lld/15-splitwise-expense-sharing/README.md)
- [Generics, Exceptions & Value Objects](../../../lld/03-generics-exceptions-and-value-objects/README.md)

## Four payments or three?

First calculate shares in integer cents. If Ana pays 100 for three people, allocate 34, 33 and 33 using a declared order. Her balance becomes +66 and the other two balances are −33 each. Once the group agrees to reroute payments, the net balances alone determine how much each person must send or receive.

![A clears E. B and C together clear D in two more transfers.](images/case.svg)

*A clears E. B and C together clear D in two more transfers.*

### By hand

| Step | Largest first | Exact plan |
| --- | --- | --- |
| 1 | A pays D 4 | A pays E 4 |
| 2 | B pays E 3 | B pays D 3 |
| 3 | C pays D 1 | C pays D 2 |
| 4 | C pays E 1 | Done |

How can you prove the three-payment plan is optimal without running a search?

<details><summary>Check your reasoning</summary>

All three debtors must send money at least once. Three transfers achieve that lower bound. The largest-first plan settles everyone, but it splits C’s payment unnecessarily.

</details>

### How it works

For small groups, pick the first nonzero balance. Try clearing it against each opposite sign by adding its signed amount to that partner and removing the first balance. The partner may temporarily switch signs. Recurse, count the transfer and undo the change. An optimal transfer graph can be reduced to a forest by canceling cycles. Within each zero-sum component a star can settle everyone in one fewer transfer than members. Choosing the first person’s opposite-sign partner in that component preserves such a plan.

### Run the example

Search for the minimum transfer count. Negative balances owe money. The input must sum to zero.

````carousel

```python
def minimum(values):
    active = [v for v in values if v]
    if not active:
        return 0
    first, rest = active[0], active[1:]
    best = len(active) - 1
    for i, other in enumerate(rest):
        if (first < 0) == (other < 0):
            continue
        rest[i] += first
        best = min(best, 1 + minimum(rest))
        rest[i] -= first
    return best

for balances in [[-4, -3, -2, 5, 4], [-7, 2, 5], [0, 0]]:
    print(minimum(balances))
```

```text
3
2
0
```

<!-- slide -->

```javascript
function minimum(values) {
  const active = values.filter(v => v !== 0);
  if (!active.length) return 0;
  const [first, ...rest] = active;
  let best = active.length - 1;
  for (let i = 0; i < rest.length; i++) {
    if ((first < 0) === (rest[i] < 0)) continue;
    rest[i] += first;
    best = Math.min(best, 1 + minimum(rest));
    rest[i] -= first;
  }
  return best;
}

for (const balances of [[-4, -3, -2, 5, 4], [-7, 2, 5], [0, 0]]) {
  console.log(minimum(balances));
}
```

```text
3
2
0
```

````

> [!pitfall] The search can take factorial time. Use it for small unrestricted groups. A fast largest-first solver gives at most n − 1 payments for n nonzero balances, with no minimum guarantee.

## Practice

What do the balances −7, +2, +5 require?

<details><summary>Reveal the answer</summary>

Exactly two transfers. Both creditors must receive money. One debtor can send 2 and 5 directly. If all balances are zero the answer is zero.

</details>

## Project

Return a witness plan alongside the count. Replay each transfer against a copy of the input and assert that all final balances are zero. Compare the search with largest-first on the five-person trip.

## Interview questions

> [!interview] Can we discard the original expense records after calculating the balances?
> No. A net position hides which expenses led to it. Preserve the original entries for explanations, reversals and groups that require payments along original debt relationships.

## Quiz

- [LLD: Splitwise expense sharing](/practice/quiz/lld-splitwise-expense-sharing/)
- [Backtracking: choose, explore, undo](/practice/quiz/backtracking-choose-explore-undo/)

## Glossary and cheat sheet

- **Balance** — Net equals money paid minus the share owed.
- **Conservation** — Every posted expense leaves the group total at zero.
- **Objective** — Count the transfers, even when the total value stays the same.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Split by Weights Without Losing a Cent | Intermediate | [Solve it now](/practice/code/weighted-split-remainder/) |
| Who Owes Whom: The Pair Report | Advanced | [Solve it now](/practice/code/pair-debts-report/) |
| Shared Expenses, Step 2: Other Ways to Split | Intermediate | [Solve it now](/practice/code/lld-expense-sharing-2/) |

## Go deeper on the site

- [Track 10 study routes](../README.md)
- [Low-level design library](../../../lld/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Splitwise: Expense Sharing, Exact Money and Debt Simplification](../../../lld/15-splitwise-expense-sharing/README.md).

## Next

Previous: [Code BookMyShow](../07-code-bookmyshow/README.md) · Next: [Code Splitwise](../09-code-splitwise/README.md) · Track overview: [Track: LLD: Practical Software Engineering and Design](../README.md)
