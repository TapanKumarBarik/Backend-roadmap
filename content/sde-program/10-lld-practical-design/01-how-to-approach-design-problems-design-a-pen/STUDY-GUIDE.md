# Objects, games and parking workbook
*Low-level design · Practical software engineering · Part 1 of 2*

> [!oneline] Start with a pen, trace a game and run a parking gate. For each design, identify the operation that changes state and the test that catches a partial update.

## How to work through the cases

Draw the objects on paper and predict the result in the table. Then use the second scenario in each case to test the design under a new constraint. The final lab combines the cases into a single interview problem. All amounts are in cents.

## Case 01 · How much ink does a failed stroke use?

An interviewer hands you a pen and asks for its design. You have five minutes before the first follow-up. Start with one action a writer can see. If the pen has one unit of ink left and the next stroke needs two, should it draw half a line?

Assume a capped pen with one ink supply, whole units and all-or-nothing strokes. List the nouns in the request. Pen has identity and changes state. Ink remaining is a quantity. Cap position is a two-state value. A stroke is a request. Giving each noun a class would make the first example harder to trace. Introduce a separate cartridge when it can move from one pen to another.

```mermaid
flowchart LR
  A["Writer"]:::blue --> B["Pen"]:::green
  B --> C["Cartridge"]:::blue
```
Figure: The writer requests a stroke. The pen checks its mechanism before the cartridge supplies ink.

| Action | Result | Ink left |
| --- | --- | --- |
| Write 1 while capped | Capped | 3 |
| Uncap and write 2 | Written | 1 |
| Write 2 | Rejected | 1 |
| Write 1 | Written | 0 |

> [!worked] Why check the last stroke if the previous one already returned an error?
> An implementation could subtract ink before checking the result. The final successful stroke proves that the rejection preserved the one unit still available.

### When a value needs an identity

A refillable pen introduces a physical cartridge. Two identical blue cartridges can have the same capacity but different amounts left. A single cartridge cannot be installed in two pens at once. Decide whether a refill replaces the cartridge or tops it up. Those choices produce different identities and different tests. For replacement, return the old cartridge rather than discarding its remaining ink.

```pseudo
install(pen, incoming)
  require pen is closed and incoming has no owner
  previous = current cartridge
  detach previous if present
  attach incoming to pen
  return previous
```

A pen holding two units rejects a refill that is already installed elsewhere. What must remain true?

The original cartridge is still attached with two units and the other pen still owns the incoming one. Checking ownership after removal would lose state on failure. The owner check and transfer need one protected operation if several callers can act concurrently.

> [!mistakes] Check the assumption
> Starting with a hierarchy of gel, rollerball and fountain pens creates distinctions the first use case never exercises.

### Change the requirement

Now a customer wants a capped pen and a retractable pen. What changes?

Give each mechanism a way to report whether writing is enabled. Share the stroke rule. Keep click behavior inside the retractable mechanism so callers cannot request a nonexistent cap.

## Case 02 · Which lines can the last move change?

A player puts X in the bottom-right corner. The game needs to decide whether that move wins on a board that might be a thousand squares wide. Which parts of the board could possibly have changed?

Agree on an n by n board, two alternating players and no overwrites. A direct scan of the last move’s row and column can inspect up to n cells each. The two long diagonals are candidates only when the move lies on them. Store a signed sum for each line instead. A total of n requires n copies of X. Even one empty square or O makes that total impossible.

```mermaid
flowchart LR
  A["Valid move"]:::blue --> B["Affected lines"]:::green
  B --> C["Win decision"]:::blue
```
Figure: One move affects one row, one column and up to two diagonals.

| Move | Cell | Main diagonal sum |
| --- | --- | --- |
| X | 0 | 1 |
| O | 1 | 1 |
| X | 4 | 2 |
| O | 2 | 2 |
| X | 8 | 3 |

> [!worked] Cell 4 lies on two diagonals. How many counters must it update?
> Four. Row 1, column 1, the main diagonal and the other diagonal. Use two independent checks, since an else branch would skip one.

### Derive the constant bound

On a board of width n, each contribution lies in the set −1, 0, +1. If the sum is n, then every contribution must be +1. A single zero limits the maximum to n − 1. The symmetric argument covers a sum of −n. Only valid insertions can preserve this proof. Counting a square twice invalidates the assumption about per-square contributions.

```pseudo
after accepting row r and column c
  lines = row r and column c
  if r equals c then include the main diagonal
  if r plus c equals n minus one then include the other diagonal
  update every selected line before testing for a winner
```

How much storage changes when n increases from 3 to 1,000?

The dense board grows from 9 to 1,000,000 cells. The line array grows from 8 to 2,002 counters. A sparse map can track only occupied coordinates, but a full game can still fill every square. A quick win test does not make the entire game constant-space.

> [!mistakes] Check the assumption
> Counters alone cannot detect an occupied cell. Counting a repeated move twice can manufacture a win.

### Change the requirement

Could these totals detect three consecutive X marks on a five-wide board?

No. X, blank, X, blank, X has total three but no consecutive triple. A connect-k strategy must track adjacency, for example by scanning outward from the last move in four directions.

## Case 03 · Reject a move without losing a turn

An O player taps a taken square. Their next tap should still place O. A later tap arrives after X has won. Build one object that owns both decisions and returns a message the interface can print.

Number cells 0 to 8 in row order. A command carries a mark and a cell. The controller parses a single digit, verifies the current player and checks occupancy. The game then writes the mark, updates the counters from the design lecture and either finishes or switches the turn. Every early return leaves all fields unchanged.

```mermaid
flowchart LR
  A["Parse"]:::blue --> B["Validate"]:::green
  B --> C["Commit move"]:::blue
```
Figure: Reject before mutation. Derive the next player only when play continues.

| Command | Reply | Reason |
| --- | --- | --- |
| X 0 | O next | First legal move |
| O 0 | occupied | Cell belongs to X |
| O 1 | X next | O kept the turn |
| O 3 | wrong turn | X must move |

> [!worked] After these inputs, what do X 4, O 2, X 8 and O 5 return?
> O next, X next, X wins, finished. The attempted O 5 must leave the completed X diagonal intact.

### A replay can arrive after the game ends

A player submits request 37 and makes a winning move. The server saves the move, but the reply is lost. A retry reaches a completed game. Returning finished is a sensible response to a new command, but the original caller needs the winning reply. Store the outcome with the request identity. In an online version scope IDs to the game and authenticated player.

```pseudo
receive(game, player, request, cell)
  if this request has a saved result
    require the cell matches and return that result
  run the turn and occupancy checks
  save accepted move and result together
  return result
```

Why compare the cell when the key matches?

A buggy client could reuse request 37 for another square. Replaying success would tell the user that a move was accepted at a location that never changed. Return a conflict and preserve the original record. A second client using a different key still has to pass the game’s current turn check.

> [!mistakes] Check the assumption
> Rejecting a repeat is different from replaying the first reply. An online game needs a request ID if retries must receive their original result.

### Change the requirement

Does the last empty cell always produce a draw?

No. Try X 0, O 1, X 2, O 3, X 4, O 5, X 7, O 6, X 8. The ninth move fills the board and completes the main diagonal. X wins.

## Case 04 · One large bay, two arriving vehicles

A compact car approaches a garage. A large bay is five metres away and a compact bay is nine metres away. A van arrives immediately afterward. Decide whether the four metres saved now are worth refusing the van.

Model vehicle size 1 for a car and 2 for a van. C1 fits size 1 and L1 fits size 2. The lot owns availability, the policy ranks candidates and a ticket records one visit. Payment belongs to that visit. A registration plate can appear on many tickets over time, so the plate alone cannot identify a past exit.

```mermaid
flowchart LR
  A["Gate"]:::blue --> B["Allocation policy"]:::green
  B --> C["Spot owner"]:::blue
```
Figure: A ranked candidate must still be claimed by the owner of the inventory.

| Policy | Car | Van |
| --- | --- | --- |
| Nearest first | L1 | Full |
| Smallest fit first | C1 | L1 |

> [!worked] Can the lot report full while the display still shows a free bay?
> Yes. Under nearest-first the compact bay remains free but cannot accept the van. Show availability by vehicle class or explain which size was requested.

### Write down an interleaving

Two gates read the same free list at version 7. Both want C1. The first writer claims C1 and advances its version to 8. The second writer must observe the failed condition before producing a ticket. A version also protects against a delayed request that sees C1 free again after an intervening visit.

```pseudo
tryEnter(vehicle)
  choose a fitting spot from current availability
  begin one transaction
    claim only if the spot is free at the observed version
    if unchanged then abort and refresh candidates
    create one active ticket and tie it to this claim
  commit before opening the gate
```

If a display says one bay is free, why can both gates fail to reserve it?

The display can lag behind a third gate or show a size that neither vehicle can use. An eligibility check against current data decides the outcome. If both vehicles are eligible and only those two gates race for a truly free bay, exactly one claim should succeed.

> [!mistakes] Check the assumption
> A policy receives a snapshot. Selecting a candidate gives no guarantee that it is still free when the gate acts.

### Change the requirement

Would a smallest-fit strategy always be the best customer experience?

No. If vans never arrive and walking distance dominates, nearest-first may be preferable. Preserve eligibility as a rule and make ranking a separate decision.

## Case 05 · A late exit arrives at a reused bay

A driver pays for ticket T1 and leaves C1. A new driver enters C1 on T2. The first gate repeats EXIT T1. A controller that simply frees the named bay could now give the same bay to a third car.

In this console version of model–view–controller, the view prints each reply. The controller checks command shapes. The service enforces the visit rules and the repository holds the model data in memory. ENTER takes a plate and a size. PAY records a simulated flat charge of 200 cents. EXIT releases the bay once.

```mermaid
flowchart LR
  A["Controller"]:::blue --> B["Visit service"]:::green
  B --> C["Ticket store"]:::blue
```
Figure: The controller handles input. The service decides whether a paid visit may end.

| Action | Ticket | C1 |
| --- | --- | --- |
| ENTER A 1 | T1 open | A |
| PAY T1 | T1 paid | A |
| EXIT T1 | T1 closed | Free |
| ENTER B 1 | T2 open | B |
| EXIT T1 again | T1 closed | B |

> [!worked] A compact car C arrives last. Which bay should it receive?
> C1 is still assigned to B. L1 accepts a compact vehicle, so C receives L1. Releasing C1 on the repeated exit would create two active owners.

### A payment has an uncertain outcome

The console model treats PAY as a successful state change. A real payment request can be accepted even if the client times out. Record the intended amount and a stable attempt reference before contacting the provider. Keep the visit active while checking the result. Do not hold an inventory lock through a remote payment request.

```pseudo
pay(ticket)
  if paid then return saved receipt
  if pending then look up the previous attempt
  otherwise record a pending attempt and its amount
  request payment with that reference
  persist confirmed receipt or keep pending for reconciliation
```

Two exit kiosks both see a paid ticket. What prevents a stale release?

Check that the bay is still assigned to the same visit when closing the ticket. Close the visit and free its bay together. A second closer that finds the visit already closed can return the saved outcome. An old ticket must never clear a new assignment merely because the bay ID matches.

> [!mistakes] Check the assumption
> An in-memory flag cannot protect a real payment gateway against a lost reply. Record a stable payment reference and reconcile uncertain outcomes before retrying.

### Change the requirement

Can a different view reuse the service?

Yes. A test or graphical interface can call enter and finish directly with validated inputs. Changing a console message should never change which spot is assigned.

## Design lab · When the last square decides everything

Take the role of the test engineer. The game author tells you every test passes. All their wins occur on move five and every example starts in the top left. Build three transcripts that distinguish a correct implementation from one with a subtle bug.

### Two games with one different outcome

The cells are numbered left to right starting with zero. The players alternate beginning with X. Both columns contain nine valid moves.

| Turn | Player | Game A | Game B |
|---|---|---|---|
| 1 | X | 0 | 0 |
| 2 | O | 1 | 1 |
| 3 | X | 2 | 2 |
| 4 | O | 3 | 4 |
| 5 | X | 4 | 3 |
| 6 | O | 5 | 5 |
| 7 | X | 7 | 7 |
| 8 | O | 6 | 6 |
| 9 | X | 8 | 8 |

> [!worked] Which result should the view print?
> Game A ends in an X win through 0, 4 and 8. Game B is a draw. In both games the free count reaches zero. An implementation checking only the count first would print the same result twice.

### The third transcript

Use X 0, O 2, X 1, O 4, X 5, O 6. At the center both diagonal conditions are true. A program that checks the main diagonal and skips the other one loses O’s contribution at 4. The correct result is an O win through 2, 4 and 6. Repeat O 2 immediately after its first appearance and verify the extra command consumes no turn.

### A slow independent check

Instead of testing a second counter implementation, inspect each complete row, column and diagonal directly. For every accepted move, compare the game’s result with the scan. For every rejection compare the board, remaining count, turn and line sums before and after the attempted move.

```pseudo
for each command in the transcript
  save a snapshot of the game
  submit the command
  if rejected then require the whole snapshot is unchanged
  otherwise compare the fast result with a complete board scan
  require occupied cells plus remaining cells equals nine
```

## Design lab · The gate that answered twice

C1 fits a compact vehicle. L1 fits both sizes. A compact car enters, pays and leaves. A second car takes C1. A sensor retries the first exit while a third car is approaching. Predict the state after each step before looking at the answer.

| Command | Reply | C1 owner | L1 owner |
|---|---|---|---|
| ENTER A 1 | T1 C1 | T1 | Free |
| EXIT T1 | Pay first | T1 | Free |
| PAY T1 | Paid 200 | T1 | Free |
| EXIT T1 | Released C1 | Free | Free |
| ENTER B 1 | T2 C1 | T2 | Free |
| EXIT T1 | Closed | T2 | Free |
| ENTER C 1 | T3 L1 | T2 | T3 |

### Add one failure at a time

1. A payment reply disappears. Retry the same payment reference and inspect the receipt.
2. Two gates try the last bay. Pause both after selection and allow one claim to finish first.
3. The server crashes after a payment is stored. Restore from tickets and prove the vehicle still has permission to exit.

> [!worked] What is the smallest useful assertion after every command?
> Every bay is either free or assigned to one active visit. Every active visit names an occupied bay assigned back to that visit. A paid visit remains active until its exit completes. A count of free bays alone misses two tickets pointing at the same bay.

### Explain the trade-off

A scan is easy to verify when the garage has two bays. An index by capacity can accelerate a large garage but introduces another structure that must agree with the tickets. Describe how to rebuild that index before trusting it to make admission decisions.

## Key terms

- **Scope** — Ask whether the stroke may be partial.
- **Invariant** — Ink stays nonnegative after every operation.
- **Rule** — A win here fills a whole row, column or long diagonal.
- **Counter** — X contributes +1 and O contributes −1.
- **State** — Track occupied cells, remaining moves, turn and completion.
- **Guard** — Reject every illegal move before changing the board.
- **Capacity** — A spot accepts vehicles up to its size.
- **Policy** — Rank compatible bays by distance or smallest fit.
- **Controller** — Translate a line of input into a service call.
- **Service** — Enforce payment and visit transitions.

## Interview questions

### How would you structure the first five minutes of an LLD interview? {scenario}

Ask who uses the object and which actions matter. Agree on one successful and one rejected action. Assign the state to an owner, draw the call and trace both outcomes before discussing extensions.

### Why can the game ignore all other lines? {tricky}

Before a legal move the game is still running and no line has won. Every line that misses the new square has exactly its previous cells. Only lines through that square can newly win.

### What would you store for undo? {basic}

Save accepted moves in order. Undo clears one cell, subtracts its contribution from each affected line, restores the player and increases the free count. Reopen the game if that move ended it.

### Which data must survive a process restart? {scenario}

Persist open tickets, spot ownership and payment outcomes. Rebuild display counts from authoritative assignments. A count alone cannot tell a driver which ticket owns a bay.

### Where would you put a time-based parking fee? {tricky}

Store entry time on the ticket. Pass a clock and a fee policy to the service. Save the amount charged with the payment so a retry after a tariff change returns the original receipt.

## Self-test · Three changes to defend

1. A cartridge can be detached while a stroke is being written. Which two actions must agree about ownership?
2. A board changes to five by five with a win after three adjacent marks. Which part of the old design survives?
3. A parking operator changes from flat pricing to started hours. Which information must a ticket keep?

### Answer key

| Change | Keep | Reconsider |
|---|---|---|
| Detachable cartridge | Stroke contract | Atomic ownership and consumption |
| Three in a row | Turn and occupancy checks | Whole-line sum strategy |
| Started hours | Ticket identity and lifecycle | Clock, entry time and fee policy |

For the last case, choose whether an exact 60-minute visit counts as one hour. Test 59, 60 and 61 minutes, plus a retry at 62. If the accepted amount changes on a retry, the service is still recomputing a payment that should already be fixed.

## Console reference · Trace the first divergence

The game and parking labs start from an empty session. Use the same inputs in both languages. Stop at the first unexpected reply and record the state before that command.

| Command | Expected behavior | Evidence to inspect |
|---|---|---|
| X 4 | Mark the center | Four affected line sums |
| O 4 | Reject the occupied cell | O still moves next |
| O 9 | Reject the coordinate | No counters changed |
| ENTER P7 2 | Assign the large bay | Active plate and ticket |
| PAY T1 | Save the receipt | Bay still assigned |
| EXIT T1 | Release exactly once | Ticket stays closed |

### Debugging drill

A student changes the order of two checks. A game finishes after the fifth move. An invalid input of X 9 now returns invalid instead of finished. Both programs reject the command and preserve the board. Has the behavior changed?

> [!worked] Compare observable replies as well as state
> Yes. The command contract gives the terminal state priority. A client that uses finished to disable its controls could now keep asking for a move. Keep a transcript assertion for the exact reply alongside the snapshot test.

### Explain the test in one sentence

State the condition, name the command and describe the result. For example, after T1 has closed and C1 has been assigned to T2, a repeated EXIT T1 returns closed and C1 remains assigned to T2.

> [!cheat]
> - The pen checks its cap and authorizes each stroke.
> - Keep line detection separate from legal move checks.
> - Check for a win before declaring a full board drawn.
> - Reserve a selected bay before issuing a ticket.
> - Store tickets, active vehicles and available bays.
