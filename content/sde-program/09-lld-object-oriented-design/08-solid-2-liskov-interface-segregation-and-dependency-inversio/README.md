# SOLID 2: Liskov, Interface Segregation and Dependency Inversion

<!-- hero: lld -->
**Track 09: LLD: Object-Oriented Design and Analysis · Lecture 115 of 182 · Day 106 · Day 125** · Prerequisites: [SOLID 1: Single Responsibility and Open-Closed](../07-solid-1-single-responsibility-and-open-closed/README.md).

> **Shared workbook** [SOLID and creational patterns · PDF](/notes/sde-program/09-lld-object-oriented-design/07-solid-1-single-responsibility-and-open-closed.pdf) · See case 08, “A carrier that cannot cancel”.

> [!sixty]
> 1. **Liskov substitution.** A replacement must keep the caller’s behavioral guarantees.
> 2. **Interface segregation.** Give each client only the capabilities it actually uses.
> 3. **Dependency inversion.** Make dispatch depend on a booking contract that adapters implement.
> 4. **Watch for this.** A fake that always succeeds can hide a broken adapter. Include invalid IDs and refusal results in the shared contract tests.
> 5. **Try it.** Keep the vendor’s field name inside the adapter. The in-memory vendor stands in for an external service.

## Roadmap

The dispatch screen offers booking and cancellation. A budget carrier accepts bookings but throws an unsupported-operation error for every cancellation. Its implementation compiled. Which promise did it break?

> [!key] A small booking contract lets dispatch work with any carrier that fulfills its guarantees. Cancellation can be a separate role for carriers that support it.

## Full lessons and diagrams

- [Liskov Substitution Principle (LSP)](../../../lld/34-solid-in-depth/03-liskov-substitution-principle/README.md)
- [Interface Segregation Principle (ISP)](../../../lld/34-solid-in-depth/04-interface-segregation-principle/README.md)
- [Dependency Inversion Principle (DIP)](../../../lld/34-solid-in-depth/05-dependency-inversion-principle/README.md)
- [Dependency Injection and Inversion of Control](../../../lld/25-design-patterns-one-at-a-time/26-dependency-injection-and-inversion-of-control/README.md)

## A carrier that cannot cancel

Assume every successful booking returns a nonempty tracking ID, and a cancellation-capable carrier can cancel any uncollected booking. Budget can keep the first promise. Requiring cancellation makes it an invalid substitute for the combined contract. Split the roles, then let a cancellation screen accept only providers that can fulfill the second role.

![The application defines the booking contract. The adapter translates the vendor response.](images/case.svg)

*The application defines the booking contract. The adapter translates the vendor response.*

### By hand

| Client | Required role | Budget eligible |
| --- | --- | --- |
| Dispatch | Book | Yes |
| Returns desk | Cancel | No |
| Tracking view | Read status | Only with a reader |

Does passing a vendor SDK into the constructor automatically achieve dependency inversion?

<details><summary>Check your reasoning</summary>

No. Injection supplies an object. Inversion concerns which interface the policy depends on. If dispatch still knows the vendor response fields, it remains tied to that vendor.

</details>

### How it works

Define the narrow operation book(parcelId) in the application. A vendor adapter translates its response into a tracking ID or a defined failure. Assemble the adapter outside dispatch. Test the same contract against a fake and an adapter. Cancel remains a separate capability even when a full-service carrier implements both.

### Run the example

Keep the vendor’s field name inside the adapter. The in-memory vendor stands in for an external service.

````carousel

```python
class CarrierAdapter:
    def __init__(self, send):
        self.send = send

    def book(self, parcel):
        code = self.send(parcel).get("ref")
        if not isinstance(code, str) or not code.strip():
            raise ValueError("missing ID")
        return code.strip()

def dispatch(carrier, parcel):
    return "Booked " + carrier.book(parcel)

vendor = CarrierAdapter(lambda p: {"ref": "B-" + p})
print(dispatch(vendor, "P7"))
```

```text
Booked B-P7
```

<!-- slide -->

```javascript
class CarrierAdapter {
  constructor(send) { this.send = send; }
  book(parcel) {
    const code = this.send(parcel).ref;
    if (typeof code !== "string" || !code.trim()) {
      throw new Error("missing ID");
    }
    return code.trim();
  }
}
function dispatch(carrier, parcel) {
  return "Booked " + carrier.book(parcel);
}

const vendor = new CarrierAdapter(p => ({ref: "B-" + p}));
console.log(dispatch(vendor, "P7"));
```

```text
Booked B-P7
```

````

> [!pitfall] A fake that always succeeds can hide a broken adapter. Include invalid IDs and refusal results in the shared contract tests.

## Practice

One carrier only accepts parcels under 2 kg. Can you pass it where every parcel up to 5 kg is guaranteed support?

<details><summary>Reveal the answer</summary>

No. That would strengthen the precondition. Route by eligibility first or expose a contract with a documented unsupported-weight outcome that clients actually handle.

</details>

## Project

Write a recording fake and a vendor adapter. Assert one booking per request and reject blank IDs. Sketch a cancellation screen that cannot receive Budget as a dependency.

## Interview questions

> [!interview] Why avoid a method that silently pretends to cancel?
> It would preserve the method shape while breaking its postcondition. A customer could receive a refund while the shipment is still active.

## Quiz

- [SOLID in depth: Liskov substitution](/practice/quiz/solid-in-depth-lsp/)
- [SOLID in depth: interface segregation](/practice/quiz/solid-in-depth-isp/)
- [SOLID in depth: dependency inversion](/practice/quiz/solid-in-depth-dip/)

## Cheat sheet

- **Liskov substitution** — A replacement must keep the caller’s behavioral guarantees.
- **Interface segregation** — Give each client only the capabilities it actually uses.
- **Dependency inversion** — Make dispatch depend on a booking contract that adapters implement.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| LSP: Find the Inputs Where a Child Breaks the Parent | Intermediate | [Solve it now](/practice/code/lsp-find-contract-violations/) |
| ISP: Printers, Scanners and an Office That Needs Neither Stub | Beginner | [Solve it now](/practice/code/isp-device-roles/) |
| DIP: An Adapter From a Vendor SDK to a Port You Own | Advanced | [Solve it now](/practice/code/dip-vendor-sms-adapter/) |

## Go deeper on the site

- [Track 09 study routes](../README.md)
- [Low-level design library](../../../lld/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Liskov Substitution Principle (LSP)](../../../lld/34-solid-in-depth/03-liskov-substitution-principle/README.md).

## Next

Previous: [SOLID 1: Single Responsibility and Open-Closed](../07-solid-1-single-responsibility-and-open-closed/README.md) · Next: [Design Patterns: Introduction and Singleton](../09-design-patterns-introduction-and-singleton/README.md) · Track overview: [Track: LLD: Object-Oriented Design and Analysis](../README.md)
