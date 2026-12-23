# Objects and dispatch workbook
*Low-level design · Parcel service · Part 1 of 2*

> [!oneline] Trace identity, snapshots and calls through one shipment. A saved price, a live parcel and a printed label each have a different lifetime.

## How to work through the cases

Draw the objects on paper and predict the result in the table. Then use the second scenario in each case to test the design under a new constraint. The final lab combines the cases into a single interview problem. All amounts are in cents.

## Case 01 · Who owns a parcel scan?

A clerk scans parcel P7 at the depot. Its tracking page updates immediately. The customer next in line sees the same scan on P8. Before drawing a class diagram, explain how two parcels could end up sharing one history.

Start the interview by asking what a scan means. Here it appends a location to one parcel. Repeated visits are allowed. We need creation, recording and reading, all in memory. We can postpone route planning, notifications and storage. Low-level design turns those requirements into operations, state and responsibilities that can be tested.

```mermaid
flowchart LR
  A["Desk"]:::blue --> B["Parcel P7"]:::green
  B --> C["History"]:::blue
```
Figure: Record at the desk, then inspect the parcel through a different reference.

| Name | Refers to | After scanning P7 |
| --- | --- | --- |
| desk | P7 | Depot |
| tracking | P7 | Depot |
| next parcel | P8 | Empty |

> [!worked] How many parcel objects do these three names refer to?
> Two. The desk and tracking page have references to the same instance. Updating that instance is visible through either reference. P8 must own a different history.

### Separate a repeated visit from a repeated message

Two scans at Depot can be legitimate. A retransmission of the same scanner event should appear once. Comparing the last location loses genuine returns. Instead the scanner produces an event ID. Record IDs alongside the ordered history for that parcel and return a snapshot on read. This version assumes one writer and a single process.

```pseudo
receive(event)
  if event.id already recorded then return prior result
  append event to history
  record event.id with the result
  return success
```

Run events (1, Depot), (2, Hub), (1, Depot), (3, Depot).

The history is Depot, Hub, Depot. The third input replays event 1. Event 3 is a genuine return. If a process can crash between the two writes, persist them together or reconstruct the ID set from the saved events.

> [!mistakes] Check the assumption
> A mutable list on a Python class can be shared by every instance. A constructor default of an empty list can produce the same bug.

### Change the requirement

If two fresh objects have the same tracking ID, do they share future scans?

No. Equal identifiers describe the same business parcel, but two independent in-memory objects can diverge. A repository can look up one authoritative history by ID.

## Case 02 · One tariff, two screens

Checkout says 100 cents for a 1,000 g parcel. The receipt says 150. Both teams copied the tariff and only checkout received the last price change. Where should the calculation live?

The tariff charges 50 cents for each started 500 g. A 501 g parcel occupies two bands. Both consumers need the same rounding rule, even though one shows a button and the other prints a line. Pulling the button code into a shared base screen would tie unrelated changes together.

```mermaid
flowchart LR
  A["Weight"]:::blue --> B["Rate policy"]:::green
  B --> C["Sale snapshot"]:::blue
```
Figure: Save the agreed amount so a reprint never needs the current price table.

| Grams | Bands | Cents |
| --- | --- | --- |
| 1 | 1 | 50 |
| 500 | 1 | 50 |
| 501 | 2 | 100 |
| 1000 | 2 | 100 |

> [!worked] What should 1,001 g cost, and which test would expose rounding down?
> Three bands cost 150 cents. A check at 501 g distinguishes ceiling from floor division. Exact multiples alone would let the wrong implementation pass.

### Refactor with a boundary test

A rate revision changes the unit charge from 50 to 75. A different proposal changes the band width to 400 g. Treat them as independent inputs to the price calculation. A characterization test records current behavior before you change structure. Keep live rates separate from a sale that has already closed.

```pseudo
quote(grams, rate)
  require positive whole grams and positive band width
  bands = 1 + floor((grams - 1) / rate.width)
  return bands times rate.cents
close sale with amount, currency and rate version
```

Which weights separate the two proposals?

For 401 g the original is 50, the new unit price gives 75 and the narrower band gives 100. At 1,000 g both proposals give 150. A test suite using only the second weight could accept the wrong rule.

> [!mistakes] Check the assumption
> Two formulas that happen to use 500 today may change independently. Ask who owns the number before merging them.

### Change the requirement

Returns also cost 50 cents per band, but a different team sets that price. Should it call the outbound tariff?

Share the mathematical band counter if its meaning is identical. Keep the two rate policies separate so a return discount cannot change checkout.

## Case 03 · Keep a label valid after construction

A customer edits a delivery address after buying postage. The already printed label changes too. The label had private fields, so why did the address move?

A label needs at least one nonblank address line. The constructor validates and saves a snapshot. A public reader exposes the printable lines. A private backing field keeps ordinary callers from replacing them. A protected formatting hook would also create a contract with subclasses, so add it only when extensions need it.

```mermaid
flowchart LR
  A["Draft lines"]:::blue --> B["Validate"]:::green
  B --> C["Saved label"]:::blue
```
Figure: Copy the incoming collection before handing a label to the printer.

| Access in C# | Who can use it | Example |
| --- | --- | --- |
| public | Ordinary callers | Print |
| private | Declaring type | Saved lines |
| protected | Type and derived types | Formatting hook |

> [!worked] Where can the address still leak if the constructor already copies the list?
> The getter can hand out the internal list. Copy on both boundaries or store immutable contents and return an immutable view. A read-only view over another party’s changing list still changes.

### Write a copy policy before a copy constructor

A label stores an address, a print-attempt counter and a reference to a printer. Copying all fields mechanically makes it unclear whether a second label is a reprint or a new shipment. Treat address text as a value. Track print attempts against the appropriate label identity. Keep device ownership with the print service so copying a value never creates another connection.

```pseudo
duplicateForShipment(source, id)
  require id differs from source.id
  lines = validated snapshot of source.address
  return label with id, lines and zero attempts
```

A caller hands you two lines that share a mutable postcode object. Can a list copy isolate it?

No. Both lists still point to that object. Convert the postcode to a validated immutable value at the boundary, or explicitly clone it. Change the original postcode after construction to test the decision.

> [!mistakes] Check the assumption
> A shallow copy isolates the outer list. If each line contains a mutable map, editing that map still changes every shallow copy.

### Change the requirement

A courier asks for an exact reprint and a new shipment. Should both operations copy the tracking ID?

A reprint refers to the original shipment. A new shipment needs a fresh identity even if the address matches. Give these operations separate names to expose that decision.

## Case 04 · Let the selected service quote the parcel

The same checkout handles Ground and Express. Express adds 80 cents to the ground rate. Can one loop print both prices without asking each service for its type?

For this exercise every service quotes positive integer grams in cents. Ground implements the band calculation. Express reuses that calculation and adds its surcharge. The caller only needs the quote operation. In Python and JavaScript an unrelated object with a compatible method can also perform that role.

```mermaid
flowchart LR
  A["Checkout"]:::blue --> B["Express"]:::green
  B --> C["Base quote"]:::blue
```
Figure: A call to the inherited calculation returns to the override before the surcharge is applied.

| Service | 501 g base | Final cents |
| --- | --- | --- |
| Ground | 100 | 100 |
| Express | 100 | 180 |

> [!worked] If the loop holds two references to the same Express service, what will it print?
> 180 twice. The variable name and position in the loop have no effect on dispatch. The receiver is the Express instance in both calls.

### Trace a decorator and a subclass

Imagine three independent extras, insurance, signature and Saturday delivery. A class for every subset already needs eight combinations for one base service. A wrapper can hold another service and forward quote to it. The wrapper owns just one adjustment. Composition avoids repeating the base formula and allows choices at runtime.

```pseudo
insured(inner, grams)
  amount = inner.quote(grams)
  if quote failed then propagate failure
  return amount + 30
```

An offer halves the price. Where does the insurance wrapper belong?

For a 100-cent quote, insuring the discounted amount gives 80. Discounting the insured amount gives 65. The business must decide which charges qualify. Store that order in one assembly function and use a test with nonzero extras.

> [!mistakes] Check the assumption
> Calling the same overridden method on the current object from inside its override can recurse indefinitely. Call the base implementation explicitly when extending it.

### Change the requirement

A partner returns dollars as a decimal. Can it join the loop unchanged?

No. Method names alone do not promise compatible units. Use an adapter with an explicit conversion and rounding policy, then test the cents contract.

## Case 05 · A printer contract and a shared workflow

A warehouse prints paper labels. A second warehouse wants PDFs. Both must reject blank destinations before rendering. Which part should a new implementation have to share?

The desk needs printLabel(destination) to return printable text. A contract can be satisfied by unrelated classes. A base class can also trim the destination, reject blanks and call a rendering hook. Those are separate decisions. A third-party printer can satisfy the contract through an adapter without inheriting your workflow.

```mermaid
flowchart LR
  A["Printer client"]:::blue --> B["Checked workflow"]:::green
  B --> C["Render hook"]:::blue
```
Figure: Only a validated destination reaches the device.

| Need | Tool | Why |
| --- | --- | --- |
| Call a printer | Interface | Small caller contract |
| Reuse validation | Base workflow | One checked path |
| Trim a string | Static helper | No printer state |
| Remember a tray | Instance field | Varies by device |

> [!worked] Can the trimming helper read the selected printer’s tray automatically?
> No. A static helper has no implicit printer instance. Pass the tray explicitly if the operation is still a pure calculation, or make it an instance operation.

### Specify what success means

Returning text is enough for a formatting service. A physical printer introduces different failure modes. A jam after the printer accepted a job does not imply the job was never submitted. Split rendering from submission so preview stays deterministic. A submission can return a job ID with a pending status while a separate client checks the physical outcome.

```pseudo
preview(destination)
  clean the destination and reject blanks
  return rendered bytes
submit(bytes, requestId)
  return a job reference or a defined rejection
```

A PDF preview works during a printer outage. What boundary made this possible?

Formatting consumes data and produces bytes without opening the device. A preview test can compare those bytes or inspect the rendered text. A separate test can substitute a rejecting device and check the failure result.

> [!mistakes] Check the assumption
> A mutable static default printer couples all requests in a process. Printing one warehouse’s order could use another warehouse’s device.

### Change the requirement

A partner device already has a required base class. How can it join?

Wrap the device in an adapter that exposes printLabel and delegates to the partner API. Extract validation into a shared function if it must apply to both families.

## Case 06 · Resolve a call in two passes

A Java desk has label(Object) and label(String). ExpressDesk overrides only label(Object). A variable declared Object holds the string Hub. Predict which implementation prints the label.

Assume an ordinary Java call through a Desk reference holding an ExpressDesk. Both overloads are visible on Desk. The compiler uses the declared argument type for these calls. Runtime lookup can choose an override of the selected signature. It does not repeat overload resolution with the argument’s runtime type.

```mermaid
flowchart LR
  A["Declared types"]:::blue --> B["Signature"]:::green
  B --> C["Receiver body"]:::blue
```
Figure: The argument declaration chooses the signature before the receiver selects an override.

| Argument expression | Signature chosen | Body |
| --- | --- | --- |
| Object variable | label(Object) | ExpressDesk |
| String variable | label(String) | Desk |
| String literal | label(String) | Desk |

> [!worked] What changes if ExpressDesk also overrides label(String)?
> The last two rows now run the ExpressDesk string implementation. The first row still selects label(Object). Nothing about the stored value changed.

### Reconstruct the full dispatch matrix

Give the four bodies short names. Desk has Object body A and String body B. ExpressDesk overrides only Object with C. A cast of the argument to Object can change the selected overload even if the receiver and text are identical. Casting the receiver to its base type does not suppress a virtual override of the selected method.

```pseudo
declared receiver = Desk
candidate signatures = Object and String
choose the most specific applicable signature
search the actual receiver for its implementation
```

Fill the matrix in receiver order Desk, ExpressDesk and argument order Object, String.

Desk gives A then B. ExpressDesk gives C then B. After adding an ExpressDesk String override D, only the last cell changes. Test each with the same text to hold the runtime argument constant.

> [!mistakes] Check the assumption
> Changing only a return type cannot create a Java overload. Overriding also needs an overridable instance method with a compatible signature.

### Change the requirement

What happens to a Java call with a bare null when the only overloads accept String and Integer?

Both reference types accept null and neither is more specific than the other. Compilation fails for ambiguity. A typed variable or explicit cast selects the intended signature.

## Design lab · The label that changed overnight

At 17:00 a clerk sells a 501 g Express shipment to Hub Road. At 18:00 the customer changes their saved address to Lake Road. At midnight the ground tariff rises from 50 to 75 cents per started 500 g. The next morning the customer requests both a reprint and a new shipment. Sketch the objects, then predict the destination and price on each label.

### Work through the timeline

| Time | Operation | What the system must retain |
|---|---|---|
| 17:00 | Close sale P7 | Hub Road, 180 cents and tariff v1 |
| 18:00 | Edit address book | Lake Road for future use |
| 00:00 | Publish v2 | New ground price, same 80-cent extra |
| 09:00 | Reprint P7 | Hub Road and 180 cents |
| 09:01 | Create P8 | Lake Road and 230 cents |

### A design that passes the test

A customer owns a changing address book. A sale owns the accepted destination and amount. A parcel owns its scan history. A service calculates a quote and the printer formats the saved result. These objects have different lifetimes. A reprint reads the sale by ID without asking today’s pricing service or following a live address reference.

```pseudo
closeSale(parcel, customer, service, rates)
  address = validated snapshot of customer.destination
  charge = service.quote(parcel.grams, rates)
  save parcel.id, address, charge and rates.version together
reprint(id)
  render the stored sale for id
```

### Find the bug from one observation

- A reprint costs 230. Check whether the print path invokes the current tariff.
- The price stays 180 but the destination reads Lake Road. Follow the saved address reference and check for nested mutable fields.
- Scanning P8 moves P7. Inspect the history allocation and any shared default collection.
- Every Express parcel shows the ground price. Inspect the receiver at the call site and the selected signature.

> [!worked] A correction arrives after sale but before collection. Should a clerk edit the stored label?
> Keep the original sale as evidence. Authorize a separate correction, store the replacement label and invalidate the old one for dispatch. Test that the old label can still be identified and that only the approved version can be collected.

### Interview rehearsal

Spend the first minute asking who can correct an address and when a price becomes binding. Draw the happy path and introduce one change at a time. Finish by naming the smallest test that would distinguish a stored snapshot from an accidental reference.

## Key terms

- **Class** — A class describes what its instances know and can do.
- **Object** — Each parcel has an identity and its own history.
- **Cohesion** — Keep the weight bands and their prices together.
- **Coupling** — Let each screen depend on a price result instead of the other screen.
- **Constructor** — Establish the rules before returning a usable object.
- **Access** — Expose only operations that preserve those rules.
- **Inheritance** — A subclass can specialize an operation inherited from its base.
- **Override** — The derived service supplies its own implementation.
- **Interface** — Describe the operation the dispatch desk needs.
- **Abstract class** — Share a workflow while leaving a step to subclasses.
- **Overload** — Different parameter lists give a name several signatures.
- **Override** — A subtype replaces the body of an inherited virtual operation.

## Interview questions

### How would you demonstrate the boundary of the design? {scenario}

Draw the clerk calling scan and the tracking page reading history. Create P7 and P8, record one event and assert that P8 is untouched. Then ask how long the history needs to survive.

### How can a team measure coupling during review? {tricky}

Walk through a price change and list the modules and tests that must move together. A change to the band size should affect the rate policy and its tests. Changing receipt typography should affect neither.

### Why validate inside construction if the form already checks inputs? {basic}

Imports, tests and other callers can bypass the form. Keep the invariant at the boundary that creates labels and let the form provide earlier feedback.

### When would you remove this inheritance relationship? {scenario}

If Express gets an independent tariff, making it inherit Ground creates accidental dependence on future Ground changes. Have both supply the quote operation and give each its own calculation.

### Why not require every printer to expose a paper tray? {tricky}

A PDF renderer cannot sensibly answer that question. Only clients that manage paper need a separate tray capability.

### How do you debug an unexpected dispatch result? {basic}

Write down the declared receiver type, visible signatures and declared argument types. Resolve the call on paper. Only then examine the actual receiver and overrides.

## Self-test · A broken return label

A customer sends two parcels to the same building. Both are 500 g and both use Ground. A clerk moves the first destination to a different floor. Now the second label shows that floor too. Separately, a 1 g correction to the first parcel increases its fresh quote by 50 cents.

### Decide what needs fixing

1. Draw the two parcels and the smallest additional object that could explain the shared edit.
2. Is the 50-cent increase suspicious? Write the two expected prices.
3. Would a private address field alone fix the destination bug?
4. The customer also asks for a reprint. What do you need to clarify?

### Answer key

| Observation | Diagnosis | Test |
|---|---|---|
| Both floors change | A mutable address may be shared | Edit one and read both |
| 500 g becomes 501 g | A band boundary was crossed | Expect 50 then 100 cents |
| Private field | References can escape | Edit source and getter result |
| Reprint request | Original or corrected label? | Select a specific revision |

Full credit requires one test that would fail if the two addresses shared a nested mutable object. Comparing the two addresses before the edit proves only that their current contents match.

> [!cheat]
> - Give the parcel an operation that protects its rules.
> - Give one business rule a single owner.
> - Choose which data a new object owns and which it shares.
> - The receiver decides which implementation runs at runtime.
> - Attach a helper to a type when it needs no instance state.
> - Resolve the signature first, then use the receiver to find the body.
