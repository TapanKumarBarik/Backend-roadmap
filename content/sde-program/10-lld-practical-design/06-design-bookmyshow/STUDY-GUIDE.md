# Bookings and shared expenses workbook
*Low-level design · Practical software engineering · Part 2 of 2*

> [!oneline] Follow a seat from selection to booking, then share expenses without losing a cent. Timing and rounding decisions become visible when you replay the same command.

## How to work through the cases

Draw the objects on paper and predict the result in the table. Then use the second scenario in each case to test the design under a new constraint. The final lab combines the cases into a single interview problem. All amounts are in cents.

## Case 06 · Can two friends still sit together?

Ana selects A1 and A2. Bo has an older screen showing A2 and A3 as free. Both press Continue. Selling A2 twice is bad. Holding just A3 for Bo also breaks the promise that a group can sit together.

Separate the physical auditorium from its showtimes. A2 at 18:00 and A2 at 21:00 are independent inventory records. A customer can browse stale availability, but a hold must recheck the current state. A group request either owns the whole set or leaves the inventory as it found it.

```mermaid
flowchart LR
  A["Seat selection"]:::blue --> B["Atomic hold"]:::green
  B --> C["Payment"]:::blue
```
Figure: Acquire one group hold before starting payment. Keep remote calls outside inventory locks.

| Request | A1 | A2 | A3 |
| --- | --- | --- | --- |
| Start | Free | Free | Free |
| Ana holds A1 A2 | Ana | Ana | Free |
| Bo tries A2 A3 | Ana | Ana | Free |

> [!worked] What if Bo supplies A3 first?
> A3 must still be free after failure. A loop that claims as it checks could strand A3 before discovering the conflict at A2. Check the complete set before writing in a serial model.

### Set the transaction boundary

Two buyers choose A1 and A2 in opposite orders. If each locks the first seat and waits for the second, neither can finish. Sort by show ID and seat ID before locking. This removes the opposing order for these rows. Keep a retry policy for other transaction conflicts. A separate customer can still request A3 without waiting for a long card authorization.

```pseudo
hold(show, requested, buyer)
  reject empty or duplicate selections
  lock requested inventory in stable order
  require one row per requested seat
  check all rows against one authoritative time
  write one hold ID and deadline to the group
  commit the group or roll back every change
```

Does locking solve a stale read from before the transaction?

Only if the application checks current data after acquiring the locks. A precomputed list of free seats is advisory. Read the rows again under the chosen protocol and verify the complete selection. A missing row should cause rejection rather than silently shrinking the group.

> [!mistakes] Check the assumption
> A cache can display availability. It cannot prove ownership at confirmation time. An expired hold can already have a different owner.

### Change the requirement

Two shows share the same physical A2. Should they share the same hold record?

No. The pair of show ID and seat ID identifies each sellable unit. A confirmed evening booking should leave the matinee available.

## Case 07 · The clock reaches the hold deadline

Ana has two minutes to confirm H1. At minute two Bo acquires A2. A delayed message then asks to confirm Ana’s original reservation. Track the hold object that each command can actually change.

Use a single show with seats A1 to A3. The controller accepts HOLD, TICK and CONFIRM. The Show model owns its clock, seat map and hold records. The view prints the response. A manual clock turns a timing race into a short repeatable transcript. CONFIRM stands in for a verified payment result.

```mermaid
flowchart LR
  A["Callback"]:::blue --> B["Hold lookup"]:::green
  B --> C["Booking record"]:::blue
```
Figure: The callback identifies one reservation even after its old seats have been reassigned.

| Minute | Command | Result |
| --- | --- | --- |
| 0 | HOLD Ana A1 A2 | H1 |
| 1 | TICK | time 1 |
| 2 | TICK | time 2 |
| 2 | HOLD Bo A2 | H2 |
| 2 | CONFIRM Ana H1 | expired |

> [!worked] Why can Bo take A2 even though no cleanup task has run?
> The availability check reads the current time. At time 2 the exclusive deadline has passed. The old record can remain for history without blocking a valid new claim.

### Three clocks and one decision

The phone displays a countdown, the provider records payment time and the booking service observes the callback. These values can differ. For this exercise the authoritative decision occurs at confirmation under the inventory transaction. A success observed at the deadline is too late. A grace policy would need to protect inventory until that grace interval actually ends.

```pseudo
confirm(payment, hold)
  if payment already processed then return recorded result
  verify amount, currency and intended reservation
  if hold is current and owns every requested seat
    save booking and payment outcome together
  otherwise record an unresolved payment for reconciliation
```

What if one provider message is delivered twice after the seat has been confirmed?

The second message must find the recorded result before testing the old deadline. Otherwise a valid customer could receive a refund while retaining the booking. Separate a repeated event from a genuinely different second charge on the same reservation.

> [!mistakes] Check the assumption
> If a stale callback looks up the seat alone, it can accidentally confirm another customer’s hold. Always look up the requested hold and verify its owner.

### Change the requirement

What does another CONFIRM Bo H2 do after two more ticks?

It returns booked H2 again. A paid reservation remains live beyond the old hold deadline. There is no second payment in this model.

## Case 08 · Four payments or three?

Five friends finish a trip. A, B and C owe 4, 3 and 2 cents. D and E should receive 5 and 4. The group can pay anyone directly. Pairing the largest debtor with the largest creditor sounds sensible. Does it minimize the number of payments?

First calculate shares in integer cents. If Ana pays 100 for three people, allocate 34, 33 and 33 using a declared order. Her balance becomes +66 and the other two balances are −33 each. Once the group agrees to reroute payments, the net balances alone determine how much each person must send or receive.

```mermaid
flowchart LR
  A["Expense shares"]:::blue --> B["Net balances"]:::green
  B --> C["Transfer plan"]:::blue
```
Figure: Rounding determines balances. Settlement optimization operates on the resulting signed amounts.

| Step | Largest first | Exact plan |
| --- | --- | --- |
| 1 | A pays D 4 | A pays E 4 |
| 2 | B pays E 3 | B pays D 3 |
| 3 | C pays D 1 | C pays D 2 |
| 4 | C pays E 1 | Done |

> [!worked] How can you prove the three-payment plan is optimal without running a search?
> All three debtors must send money at least once. Three transfers achieve that lower bound. The largest-first plan settles everyone, but it splits C’s payment unnecessarily.

### Why the smallest number of payments is hard

Consider n people with nonzero balances. A connected group of k people needs at least k − 1 transfer edges, and its balances must sum to zero if it exchanges nothing with others. A zero-sum group can settle through one chosen member with k − 1 transfers. Therefore minimizing transfers amounts to finding as many disjoint zero-sum groups as possible. The group boundaries are unknown.

```pseudo
minimum(active balances)
  discard zeros and return zero for an empty group
  take the first balance x
  for each remaining balance y with opposite sign
    replace y with y plus x and solve the remaining group
    keep the smallest recursive count plus one
    restore y before trying the next partner
```

Why does the search allow a partner’s sign to change?

It clears the first account completely. The residual position moves to its partner. Inside an optimal zero-sum group, choosing a partner of opposite sign leaves a smaller zero-sum group, so at least one branch preserves an optimal plan. This assumes unrestricted transfers. If payments must follow original friendships or have caps, the search solves a different problem.

> [!mistakes] Check the assumption
> The search can take factorial time. Use it for small unrestricted groups. A fast largest-first solver gives at most n − 1 payments for n nonzero balances, with no minimum guarantee.

### Change the requirement

What do the balances −7, +2, +5 require?

Exactly two transfers. Both creditors must receive money. One debtor can send 2 and 5 directly. If all balances are zero the answer is zero.

## Case 09 · Post a dinner once and settle it twice

Ana pays 100 cents for dinner. Bo’s app retries the expense submission before paying his share. Cy settles later. A correct ledger must recognize the duplicate and still accept two separate repayments.

Choose one currency, a single group and integer cents. ADD E1 Ana 100 Ana Bo Cy credits Ana 100 and debits 34, 33 and 33 in input order. SHOW reports balances in first-seen order. PAY P1 Bo Ana 33 adds 33 to Bo and subtracts 33 from Ana. It records a settlement without initiating a real payment.

```mermaid
flowchart LR
  A["Expense event"]:::blue --> B["Balanced deltas"]:::green
  B --> C["Account view"]:::blue
```
Figure: Store the original split so a later correction can undo the exact posted cents.

| Event | Ana | Bo | Cy |
| --- | --- | --- | --- |
| Dinner E1 | 66 | −33 | −33 |
| Replay E1 | 66 | −33 | −33 |
| Bo pays 33 | 33 | 0 | −33 |
| Cy pays 33 | 0 | 0 | 0 |

> [!worked] Why does the payer receive only 66 cents after paying 100?
> Ana also ate dinner. Her own share is 34 cents. The others owe her the remaining 66. Each row sums to zero, including the replay.

### Reverse yesterday’s rounding exactly

Ana pays 100 for Ana, Bo and Cy. The original order gives Ana the extra cent, so the deltas are +66, −33 and −33. A later change sorts Bo first. Recomputing the expense under that rule produces +67, −34 and −33. Negating that recalculation would leave a one-cent disagreement even though the group total is zero.

```pseudo
reverse(original, correctionId)
  reject a second reversal of the same posting
  read the stored member deltas
  create the exact negative of each stored delta
  append the reversal and its reference together
  refresh the displayed balances
```

What remains if Bo already paid 33 before the reversal?

After the original expense and Bo’s payment the positions are +33, 0, −33. Adding the true reversal gives Ana −33, Bo +33 and Cy 0. The group can now refund Bo without erasing his payment. A correct history explains both why Ana owes money and how much.

> [!mistakes] Check the assumption
> A zero group total cannot detect a duplicate expense. Crediting and debiting the same event twice still sums to zero. Check event identity separately.

### Change the requirement

What happens if E1 is submitted with Bo listed first on the retry?

The payload changed and the extra cent would move to Bo. Return conflict. A deliberate correction needs a new auditable entry.

## Design lab · A callback after the hold expires

One show contains A1, A2 and A3. The deadline is two minutes from acquisition. Payment for H1 succeeds at the provider, but its response reaches the booking service after the deadline. The next customer has already taken one seat. Work through the timeline without assuming that the physical seats are the same thing as the holds.

| Time | Event | A1 | A2 | A3 |
|---|---|---|---|---|
| 0 | Ana requests A1 and A2 | H1 | H1 | Free |
| 0 | Bo requests A2 and A3 | H1 | H1 | Free |
| 1 | Cy requests A3 | H1 | H1 | H2 |
| 2 | Bo requests A2 | Free | H3 | H2 |
| 2 | Ana’s callback arrives | Free | H3 | H2 |
| 2 | Cy confirms H2 | Free | H3 | Booked |
| 3 | Bo confirms H3 | Free | Booked | Booked |

### Reason about the whole group

One seat of Ana’s original group is still available. Confirming just that seat would change the quantity, amount and seating plan without consent. Reject the old group as a unit. If the payment was captured, record a financial exception linked to the original hold and provider event. Offer a new booking only after a fresh availability check.

> [!worked] Why is Cy still eligible at minute two?
> Cy’s hold began at minute one and expires at minute three. The deadline belongs to a hold. A global timer that clears all unpaid seats at minute two would incorrectly remove Cy’s reservation.

### Crash drill

A worker records the refund request and stops before calling the provider. Another worker must be able to resume. Persist the refund intent together with the failed confirmation. Use a stable reference for the provider operation. Record the result separately so a later retry can resolve the uncertain outcome.

```pseudo
when a late captured payment cannot be fulfilled
  begin transaction
    find the payment by its provider event ID
    reuse a recorded decision if it exists
    otherwise save one refund intent and its reason
  commit
  a worker sends that intent with a stable operation ID
```

### Test the invariant directly

List every active allocation by the pair of show ID and seat ID. There must be at most one live owner per pair. For every paid booking check that its full seat set belongs to it. For every captured payment check that a booking or a recorded reconciliation state exists. These checks cover three different failures.

## Design lab · Reconstruct a group ledger

Ana, Bo and Cy share dinner. Bo pays for the taxi. Later Cy reimburses part of the amount directly to Ana. Use integer cents and apply remainder cents in participant order.

| Event | Ana | Bo | Cy |
|---|---|---|---|
| Ana pays 100 for all three | +66 | −33 | −33 |
| Bo pays 51 for Bo and Cy | 0 | +25 | −25 |
| Cy pays Ana 20 | −20 | 0 | +20 |
| Net | +46 | −8 | −38 |

### Derive the numbers

Dinner costs Ana 34, Bo 33 and Cy 33. The taxi costs Bo 26 and Cy 25. Bo receives a credit of 51 and owes his own share of 26, producing a net change of +25. A repayment from Cy raises Cy’s balance by 20 and lowers Ana’s by 20. Each row sums to zero.

> [!worked] Give an optimal plan and prove it.
> Bo sends Ana 8 and Cy sends Ana 38. Two different people have negative balances. Each must send at least once, so no single payment can finish the job.

### Try a conflicting replay

Submit the taxi expense again under its old ID with Cy listed first. The remainder now belongs to Cy. Treat the submission as a conflict. An ID lookup that blindly returns success would hide a real difference in what the caller requested.

### Reconcile an error

Suppose the taxi entry was a mistake. Reverse exactly 0, +25, −25 by adding 0, −25, +25. The net becomes +46, −33, −13. Bo and Cy still owe Ana 46 together. Preserve the original taxi, its reversal and the 20-cent payment as independent events so each figure remains explainable.

### A larger-group decision

For a small group, compare the exact search with a lower bound given by the larger of the creditor and debtor counts. For a large group, record whether the product promises a valid plan, a fast plan or a provably minimal plan. When the fast plan reaches the lower bound you already have a proof and can stop without searching.

## Key terms

- **Inventory** — Identify a seat by show and seat ID.
- **Hold** — Reserve every requested seat until a fixed deadline.
- **Clock** — A hold remains valid while now is strictly before its deadline.
- **Identity** — Each new reservation gets a different hold ID.
- **Balance** — Net equals money paid minus the share owed.
- **Conservation** — Every posted expense leaves the group total at zero.
- **Expense** — Credit the payer and debit all listed participants.
- **Payment** — Move the debtor and creditor toward zero by the same amount.

## Interview questions

### What should happen when payment succeeds after the hold expires? {basic}

Check the booking record and current ownership. Never give away the new customer’s seat. If the old payment was captured and cannot be fulfilled, record a refund or reconciliation task keyed to that payment.

### How would you scale this implementation to multiple servers? {scenario}

Keep the controller but move the check and write into shared transactional storage. Use one authoritative time source, a unique payment event ID and a recorded outcome for replay. Recheck the seat owners before confirming.

### Can we discard the original expense records after calculating the balances? {tricky}

No. A net position hides which expenses led to it. Preserve the original entries for explanations, reversals and groups that require payments along original debt relationships.

### How would you support a correction after settlement? {basic}

Append an explicit reversal that negates the original stored shares, then post a corrected expense with a fresh ID. Recalculate balances including payments already made. Do not silently rewrite past settlements.

## Self-test · Four small counterexamples

1. A worker checks a seat only by its number. Give two valid reservations it would incorrectly treat as duplicates.
2. A service marks a hold expired only when a scheduled cleanup job runs. What does a delayed job break?
3. A group’s balances sum to zero. Can the ledger still contain a duplicate expense?
4. Largest-first settles five people in four payments. Is that proof of optimality?

### Answer key

| Question | Short answer |
|---|---|
| Seat number | A2 at two different showtimes |
| Late cleanup | An expired seat wrongly blocks a new buyer |
| Zero sum | Replaying a balanced entry preserves the sum |
| Minimum | Debts 4, 3, 2 and credits 5, 4 need only three transfers |

In an interview, state which observation would falsify your claim. One example of a faster or smaller settlement disproves a minimum claim. One booked seat sold twice disproves exclusive ownership, even if every other seat behaves correctly.

## Console reference · Read the audit trail

The cinema and ledger labs use separate sessions. The first recognizes reservation identities. The second compares event IDs and payloads. Their commands look similar, but retry behavior depends on what each command remembers.

| Command | Before | Expected reply |
|---|---|---|
| HOLD A A1 | Fresh show | H1 |
| CONFIRM B H1 | A owns H1 | denied |
| CONFIRM A H1 | H1 still live | booked H1 |
| ADD D A 5 A B | Fresh ledger | saved |
| ADD D A 5 A B | D already stored | replay |
| ADD D A 6 A B | D already stored | conflict |
| SHOW | One accepted expense | A=2 B=−2 |

### Debugging drill

Two students submit the same sequence. Both see A=2 and B=−2. One version replies replay on the changed amount. The other replies conflict. Which implementation is safer, and what information must the ledger keep to tell the two requests apart?

> [!worked] A duplicate ID does not guarantee a duplicate request
> The second implementation exposes the mismatch. Store the normalized command fields, including the original participant order. That order controls which member receives a remainder cent. An unordered set would erase part of the request’s meaning.

### Extend the experiment

The cinema lab gives each successful HOLD a fresh identity. If its reply is lost, repeating the request can return blocked because the buyer’s own first hold is still active. Add a caller-supplied request ID. Keep the request body and initial result together. Return the saved hold ID on a matching retry and report a conflict for changed seats. Replaying an old response must never extend its deadline.

> [!cheat]
> - Confirm the owner’s active hold once payment succeeds.
> - Only the recorded owner can confirm an active hold.
> - Count the transfers, even when the total value stays the same.
> - Compare the command body when an ID appears again.
