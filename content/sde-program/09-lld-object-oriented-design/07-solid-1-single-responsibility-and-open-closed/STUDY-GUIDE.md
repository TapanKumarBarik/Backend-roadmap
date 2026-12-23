# SOLID and creational patterns workbook
*Low-level design · Parcel service · Part 2 of 2*

> [!oneline] Separate the promises a carrier makes from the way its objects are created. Test every design against a real change and a failure.

## How to work through the cases

Draw the objects on paper and predict the result in the table. Then use the second scenario in each case to test the design under a new constraint. The final lab combines the cases into a single interview problem. All amounts are in cents.

## Case 07 · Change the rate without changing the receipt

Finance adds a weekend fee. The warehouse also wants wider receipt margins. Both requests land in the same 200-line checkout method. Separate the changes before introducing a pattern.

Start by recording today’s receipt for a 501 g parcel. Extract a rate function that returns cents, a formatter that consumes the total and a writer that sends the text to a device. The calculator now has one reason to change. It can still contain several methods that enforce the same pricing policy.

```mermaid
flowchart LR
  A["Tariff"]:::blue --> B["Fee policies"]:::green
  B --> C["Receipt"]:::blue
```
Figure: Keep fee calculation independent of device formatting.

| Step | Change in cents | Running total |
| --- | --- | --- |
| Ground charge | 100 | 100 |
| Weekend fee | 20 | 120 |
| Remote fee | 30 | 150 |

> [!worked] If a new rural fee is additive, which part should stay unchanged?
> The summing loop and receipt formatter stay unchanged. Register the new policy at assembly time. The fee returns a delta in cents and gets the same input as its peers.

### Use a change log to find the split

Read the last three requests. Accounting changed rounding. Marketing changed the layout. Warehouse staff changed the printer. Each affected a different decision. Split at those decisions. Avoid turning every line into a class. A total and its rounding rule can live together while their team and release schedule match.

```pseudo
price(order, policies)
  base = tariff for the shipment
  deltas = evaluate each policy against the order
  return base plus deltas with named line items
render(receipt) uses only those saved line items
```

A new fee must be capped at 25 cents across all parcels in an order. Can an independent per-parcel policy implement it?

No. The fee needs an order-level view. Calculate eligible charges together, apply the cap once and define how to allocate it on partial refunds. Test two parcels that would otherwise each receive a 20-cent fee.

> [!mistakes] Check the assumption
> An extension point that requires editing the calculator’s type switch for every fee still concentrates changes in the calculator.

### Change the requirement

Apply a 50% discount and a 20-cent fee to a 100-cent base. Does order matter?

Discount then fee gives 70. Fee then discount gives 60. Make the business order explicit and test it before adopting an ordered pipeline.

## Case 08 · A carrier that cannot cancel

The dispatch screen offers booking and cancellation. A budget carrier accepts bookings but throws an unsupported-operation error for every cancellation. Its implementation compiled. Which promise did it break?

Assume every successful booking returns a nonempty tracking ID, and a cancellation-capable carrier can cancel any uncollected booking. Budget can keep the first promise. Requiring cancellation makes it an invalid substitute for the combined contract. Split the roles, then let a cancellation screen accept only providers that can fulfill the second role.

```mermaid
flowchart LR
  A["Dispatch"]:::blue --> B["Book role"]:::green
  B --> C["Carrier adapter"]:::blue
```
Figure: The carrier adapter translates a response into the guarantee the desk understands.

| Client | Required role | Budget eligible |
| --- | --- | --- |
| Dispatch | Book | Yes |
| Returns desk | Cancel | No |
| Tracking view | Read status | Only with a reader |

> [!worked] Does passing a vendor SDK into the constructor automatically achieve dependency inversion?
> No. Injection supplies an object. Inversion concerns which interface the policy depends on. If dispatch still knows the vendor response fields, it remains tied to that vendor.

### Turn a promise into a reusable contract test

Require every provider to accept IDs issued by the desk. A success includes a stable tracking ID. A retry using the same request token must avoid creating a second shipment. This extra guarantee requires explicit support from the provider or a reliable reconciliation strategy. A type declaration cannot prove it.

```pseudo
run contract against each provider
  first = book(P7, token1)
  again = book(P7, token1)
  expect same tracking ID and one shipment
  book(P8, token2) must be independent
```

A provider times out after accepting a booking. Is it safe to create another one with a fresh token?

No. The first outcome is unknown. Query by the original token or retry with that token if guaranteed safe. Otherwise hold the request for reconciliation and surface a pending status. Test the unknown outcome explicitly.

> [!mistakes] Check the assumption
> A fake that always succeeds can hide a broken adapter. Include invalid IDs and refusal results in the shared contract tests.

### Change the requirement

One carrier only accepts parcels under 2 kg. Can you pass it where every parcel up to 5 kg is guaranteed support?

No. That would strengthen the precondition. Route by eligibility first or expose a contract with a documented unsupported-weight outcome that clients actually handle.

## Case 09 · One rate table per worker

Loading a rate table takes time. Operations asks for one copy. Before writing a Singleton, ask what one means when the service runs in three worker processes.

A classic Singleton restricts construction and returns a stored instance on repeated access. The code models a lazy accessor in a single execution context. Separate processes normally have separate memory. Each worker can still load a table. A single source of pricing truth across workers calls for versioning or coordination beyond object construction.

```mermaid
flowchart LR
  A["Worker"]:::blue --> B["Local accessor"]:::green
  B --> C["Rate snapshot"]:::blue
```
Figure: The scope of reuse determines the number of independent loads.

| Scope | Requests | Loads with lazy reuse |
| --- | --- | --- |
| Worker A | 3 | 1 |
| Worker B | 2 | 1 |
| Worker C | 0 | 0 |

> [!worked] A fourth request reaches A and the first request reaches C. How many tables have loaded in total?
> Three. A reuses its current table. C loads one on first use. An eagerly initialized design would have loaded all three at startup.

### Plan a safe refresh

A quote reads the base charge at 09:59 and the express extra at 10:00. Version 1 charges 100 plus 80. Version 2 charges 150 plus 90. Capturing one snapshot avoids mixing the base from one version with the surcharge from another. Prepare and validate a replacement completely before publishing it.

```pseudo
refresh
  candidate = load and validate the next table
  replace current reference safely
quote
  rates = read current reference once
  compute every component with rates
```

Which totals are valid across this update?

180 and 240 are valid. A 190 or 230 total mixes versions. Keep the old snapshot while existing callers use it. A failed refresh can keep a known good version if the business accepts its age. Monitor that age separately.

> [!mistakes] Check the assumption
> A global accessor hides dependencies. A test that changes global prices can change the next test’s result even when each passes in isolation.

### Change the requirement

What should happen if a request starts on tariff v1 and a reload installs v2 halfway through?

Capture the snapshot once at the request boundary. Use its version and prices throughout that quote. Let the next request observe v2 and retain the old version with the receipt.

## Case 10 · Build a shipping label in stages

A warehouse form collects a destination, optional instructions and a pickup locker. Home delivery and locker pickup are mutually exclusive. Ten positional arguments make this rule hard to see at the call site.

Use a builder when construction has meaningful steps or cross-field rules. The finished label needs exactly one destination, either a home address or a locker ID. A builder can temporarily hold an incomplete draft. Only build may publish a valid product.

```mermaid
flowchart LR
  A["Draft"]:::blue --> B["Validation"]:::green
  B --> C["Label snapshot"]:::blue
```
Figure: A successful build separates the draft from the printable product.

| Home | Locker | Build result |
| --- | --- | --- |
| Empty | Empty | Reject |
| Hub Road | Empty | Home label |
| Empty | L7 | Locker label |
| Hub Road | L7 | Reject |

> [!worked] When should the builder reject setting both destinations?
> It can reject the conflicting setter immediately or defer to build. Here build checks the complete draft so a form can replace or clear a field before submitting.

### Distinguish invalid combinations from missing steps

A multi-page form can pause with no destination. Do not force the operator to provide a placeholder address. Save an explicit draft and validate it on submission. If locker pickup also requires a contact number, include that condition in the final check and show the specific missing field to the user.

```pseudo
build(draft)
  normalize home, locker and contact
  require exactly one of home and locker
  if locker is present then require contact
  return a new product with copied instructions
```

How would you reduce the number of invalid drafts?

A choice of Home(address) or Locker(id, contact) expresses mutually exclusive possibilities in one destination field. The editing form can still represent partial input. The finished product accepts only a complete choice.

> [!mistakes] Check the assumption
> A fluent chain only makes calls easy to read. It says nothing about validation or whether the result can change afterward.

### Change the requirement

If the label only needs a mandatory address and one optional note, would you keep the builder?

Usually a constructor with named options is easier. Revisit the builder if drafts, conditional requirements or reusable construction sequences become important.

## Case 11 · Reuse a fragile-parcel template

Every fragile shipment starts with glass padding and a warning sticker. An operator adds ice to one order and the next shipment unexpectedly receives ice too. Trace which object the registry returned.

The registry maps fragile to a template. Its lookup operation can return the template itself, a shallow copy or a fresh product. Decide that callers own a new list of instructions. Save a private copy on registration too, otherwise the original author can mutate the template after handing it over.

```mermaid
flowchart LR
  A["Template key"]:::blue --> B["Prototype"]:::green
  B --> C["New shipment"]:::blue
```
Figure: The registry finds a template. The copy operation allocates new mutable state.

| Reference | Before edit | After adding ice |
| --- | --- | --- |
| Stored template | Pad | Pad |
| Order P7 | Pad | Pad and ice |
| Order P8 | Pad | Pad |

> [!worked] A shallow copy creates two different order objects. Why might the second still gain ice?
> Both objects may point at the same nested list. Draw the list as a third object and check where each reference ends. Copy the list and any mutable elements whose ownership must transfer.

### Preserve intentional sharing inside a clone

Suppose a packing note and a label both reference the same instructions. Creating two independent copies breaks the rule that editing one updates the other inside a shipment. A copy operation can remember each source object it has already visited. For a simple shipment an explicit single allocation is easier to inspect.

```pseudo
notes = fresh copy of source instructions
parcel = new shipment with fresh ID
parcel.packingNotes = notes
parcel.labelNotes = notes
return parcel
```

How many instruction lists should exist after two clones of one template?

Three, one for the template and one for each clone. Check the two references inside clone A point to the same list. Check neither points to the template or clone B. An equality check on the initial contents cannot establish independence.

> [!mistakes] Check the assumption
> Deep-copying everything can duplicate identity or mishandle live resources. Spell out what to share, clone, reset and allocate.

### Change the requirement

A template contains two fields pointing at the same editable instructions. Should a clone create one list or two?

If both fields represent one shared set of instructions, create one fresh list per clone and point both fields at it. Preserve intentional sharing inside a clone while isolating different orders.

## Case 12 · Choose a compatible carrier family

A new carrier issues its own tracking IDs and label format. Mixing its label with another carrier’s tracker sends the customer to the wrong place. Decide who should select the two objects.

A simple factory can map a carrier key to a label writer. When a shared dispatch workflow needs subclasses to decide which writer to create, introduce an overridable creation method. When both writer and tracker must agree, inject one family factory and request both products from it.

```mermaid
flowchart LR
  A["Carrier key"]:::blue --> B["Family"]:::green
  B --> C["Writer and tracker"]:::blue
```
Figure: Select a family before creating either related product.

| Requirement | Choice | What varies |
| --- | --- | --- |
| One writer by key | Simple factory | Selection |
| Inherited dispatch | Factory Method | One creation step |
| Writer plus tracker | Abstract Factory | Compatible family |

> [!worked] Where should a carrier key be checked to avoid partially created shipments?
> Resolve the family at the application boundary before booking or printing. Reject an unknown key before side effects. Pass the chosen family to the workflow instead of selecting each product independently.

### Compare the cost of two changes

A new carrier fits the existing factory contract if it supplies both a writer and a tracker. A new customs document introduces another product type. Adding its creator to the common contract affects every family. If only international carriers support customs, separate that capability and require it only on international routes.

```pseudo
dispatch(parcel, family)
  writer = family.createWriter()
  tracker = family.createTracker()
  label = writer.format(parcel.id)
  return label with tracker.link(parcel.id)
```

How can a test detect a family mismatch without copying the implementation?

Use independent expected pairs for a known ID. For air expect air-P7 and /air/P7. For road expect road-P7 and /road/P7. Assert a rejected carrier key produces no side effects. A check that both strings are nonempty misses the error.

> [!mistakes] Check the assumption
> A factory can still return mismatched products. Test each registered family with one tracking ID and verify that writer and tracker agree on the carrier.

### Change the requirement

What if the only difference between two carriers is a URL prefix?

Use configuration with a shared implementation. Different data alone may not justify several factory classes. Keep a test for the resulting link.

## Design lab · Launch a second carrier

The existing road carrier supports pickup cancellation. A new air carrier only supports booking. Both offer a fragile template. Both require a matching label and tracking route. Design one workflow that accepts a saved order, validates it and produces a dispatch receipt.

### Make the boundaries explicit

| Decision | Owner | Counterexample to test |
|---|---|---|
| Select a family | Carrier registry | Unknown key |
| Copy instructions | Template prototype | Ice leaks into next order |
| Validate address | Label builder | Home and locker together |
| Calculate amount | Price policies | Duplicate weekend fee |
| Book shipment | Booking adapter | Accepted but reply lost |
| Cancel pickup | Optional role | Air does not support it |

### Put reversible work first

Resolve the family and take a rate snapshot before calculating the quote. Copy the selected template, apply local edits and validate the draft. Prepare the request token before contacting the carrier. Once a booking succeeds, a printing error must not force a second booking.

```pseudo
prepare(order)
  family = resolve order.carrier or reject
  draft = clone template for order.id
  label = validate draft and destination
  return family, label and a saved price snapshot
send(prepared, requestToken)
  reuse any recorded booking for this requestToken
  otherwise book once with the same requestToken
  record the tracking ID before attempting to print
  render label and tracking route from the chosen family
```

### Test the hard cases

Ask what happens if two workers both see an empty local booking cache. A process-local Singleton cannot decide which worker owns the request. Claim the token in shared storage with a uniqueness rule and use the carrier’s own retry guarantee or outcome lookup. Reconcile a pending booking after a crash before creating any other shipment.

> [!worked] The carrier accepts P7 but the printer jams. The operator selects retry. What should the second attempt do?
> Look up the stored tracking ID, preserve the original price and render the same label again. A recording carrier should see one booking. The printer can see two submission attempts. If the first physical outcome is unknown, check its job status before issuing another copy.

### Defend the design

A simple factory may be sufficient for a single product. A family becomes valuable when two independent products must agree. A registry can be a plain lookup table assembled at startup. Leave out a global accessor unless it solves a concrete lifetime requirement. Introduce a builder only where incomplete drafts or related options create real validation work.

## Key terms

- **SRP** — Group behavior that changes for the same business reason.
- **OCP** — Extend a stable calculation through an explicit variation point.
- **Liskov substitution** — A replacement must keep the caller’s behavioral guarantees.
- **Interface segregation** — Give each client only the capabilities it actually uses.
- **Pattern** — Name a recurring design decision and its trade-offs.
- **Singleton** — Control creation and offer one access point within a defined scope.
- **Builder** — Collect choices through named operations.
- **Validation** — Check relationships between fields when the product is built.
- **Prototype** — Start a new object by copying a configured example.
- **Registry** — Find a named template through a stable key.
- **Simple factory** — Choose a product from a key in one place.
- **Factory Method** — Let a subclass supply a product to an inherited workflow.

## Interview questions

### Does the open-closed principle forbid edits to existing code? {scenario}

No. It protects a chosen stable behavior against a likely kind of change. Wiring, corrections and changes to the business contract can still require edits.

### Why avoid a method that silently pretends to cancel? {tricky}

It would preserve the method shape while breaking its postcondition. A customer could receive a refund while the shipment is still active.

### When is eager initialization preferable? {basic}

When every worker needs the table and serving with invalid configuration is unacceptable, startup validation makes failure visible early. Lazy creation saves work for rarely used resources.

### How do you test the moment a draft becomes a product? {scenario}

Cover all four destination combinations. Then build a valid label, edit the draft and compare the original output to a saved value. Include whitespace-only input.

### Should a registry be global? {tricky}

Only if that lifetime and visibility are deliberate. A registry assembled per tenant or test avoids name collisions and makes it clear which templates a client can request.

### How do you distinguish Builder, Prototype and Factory in a design round? {basic}

Ask whether the problem is assembling a valid draft, copying a configured example or selecting an implementation. One service may choose a carrier factory and still use a builder to construct its label.

## Self-test · One booking, two charges

A road shipment was booked successfully. The response timed out. A retry reached a different worker, which created another booking. Both workers used a Singleton and both wrote the same customer ID into their local logs.

### Diagnose the failure

1. Identify the guarantee that a process-local Singleton actually provides.
2. Choose an identifier that distinguishes two legitimate orders by one customer from a retry of one order.
3. Decide how the second worker should respond if the carrier cannot yet confirm the first booking.
4. Explain how a test could reproduce the failure without contacting a real carrier.

### Answer key

| Decision | Expected answer |
|---|---|
| Lifetime | One instance inside the chosen local scope |
| Identity | One stable request token per booking intent |
| Unknown result | Keep the request pending and reconcile |
| Test double | Record success, lose the first reply, replay the token |

A useful test sends the same token through two independently constructed dispatchers. The fake carrier retains its records across both calls. Expect one shipment and the same tracking ID after recovery. Then send a new token for the same customer and expect a second shipment.

> [!cheat]
> - Give each fee a clear input, output and place in the calculation.
> - Make dispatch depend on a booking contract that adapters implement.
> - Choose who creates the instance, how long it lives and who replaces it.
> - Detach the product from mutable construction state.
> - Copy mutable choices and regenerate per-shipment identity.
> - Supply related products through a family of creation operations.
