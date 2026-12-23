# Introduction to OOP and LLD

<!-- hero: lld -->
**Track 09: LLD: Object-Oriented Design and Analysis · Lecture 108 of 182 · Day 102 · Day 119** · Prerequisites: [Low-Level Design: The Basics](../../01-introduction/03-low-level-design-the-basics/README.md).

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/09-lld-object-oriented-design/01-introduction-to-oop-and-lld.pdf) (10 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Class.** A class describes what its instances know and can do.
> 2. **Object.** Each parcel has an identity and its own history.
> 3. **Encapsulation.** Give the parcel an operation that protects its rules.
> 4. **Watch for this.** A mutable list on a Python class can be shared by every instance. A constructor default of an empty list can produce the same bug.
> 5. **Try it.** Give the desk and the tracking page the same parcel, then inspect a second parcel.

## Roadmap

A clerk scans parcel P7 at the depot. Its tracking page updates immediately. The customer next in line sees the same scan on P8. Before drawing a class diagram, explain how two parcels could end up sharing one history.

> [!key] Low-level design assigns each rule to an owner. The parcel owns its scans, the desk records them and the tracking view gets a snapshot it can safely read.

## Full lessons and diagrams

- [Classes, Objects & OOP Building Blocks](../../../lld/01-classes-objects-and-oop-building-blocks/README.md)
- [Classes, Objects, Constructors and Object Lifetime](../../../lld/24-oop-interview-questions/02-classes-objects-constructors-and-lifetime/README.md)
- [Class Boxes & Class vs. Object](../../../lld/33-uml-class-diagram-relationships/01-class-boxes-and-objects/README.md)
- [LLD Interview Playbook: The 45-Minute Protocol](../../../lld/21-lld-interview-playbook/README.md)

## Who owns a parcel scan?

Start the interview by asking what a scan means. Here it appends a location to one parcel. Repeated visits are allowed. We need creation, recording and reading, all in memory. We can postpone route planning, notifications and storage. Low-level design turns those requirements into operations, state and responsibilities that can be tested.

![Two references point to P7. P8 has a separate history.](images/case.svg)

*Two references point to P7. P8 has a separate history.*

### By hand

| Name | Refers to | After scanning P7 |
| --- | --- | --- |
| desk | P7 | Depot |
| tracking | P7 | Depot |
| next parcel | P8 | Empty |

How many parcel objects do these three names refer to?

<details><summary>Check your reasoning</summary>

Two. The desk and tracking page have references to the same instance. Updating that instance is visible through either reference. P8 must own a different history.

</details>

### How it works

Give Parcel a tracking ID and create an empty list inside its constructor. Have scan(location) append one event. A reader can ask for a snapshot. With the behavior next to the state, every caller follows the same append rule. A plain function is still a good choice for formatting an address with no changing state.

### Run the example

Give the desk and the tracking page the same parcel, then inspect a second parcel.

````carousel

```python
class Parcel:
    def __init__(self, code):
        self.code = code
        self._stops = []

    def scan(self, place):
        self._stops.append(place)

    def history(self):
        return list(self._stops)

desk = Parcel("P7")
tracking = desk
other = Parcel("P8")
desk.scan("Depot")
print(tracking.code, tracking.history()[0])
print(other.code, len(other.history()))
```

```text
P7 Depot
P8 0
```

<!-- slide -->

```javascript
class Parcel {
  #stops = [];
  constructor(code) { this.code = code; }
  scan(place) { this.#stops.push(place); }
  history() { return [...this.#stops]; }
}

const desk = new Parcel("P7");
const tracking = desk;
const other = new Parcel("P8");
desk.scan("Depot");
console.log(tracking.code, tracking.history()[0]);
console.log(other.code, other.history().length);
```

```text
P7 Depot
P8 0
```

````

> [!pitfall] A mutable list on a Python class can be shared by every instance. A constructor default of an empty list can produce the same bug.

## Practice

If two fresh objects have the same tracking ID, do they share future scans?

<details><summary>Reveal the answer</summary>

No. Equal identifiers describe the same business parcel, but two independent in-memory objects can diverge. A repository can look up one authoritative history by ID.

</details>

## Project

Add a second location, Hub. Save a snapshot after Depot, then scan Hub. Show that the live history contains both locations and the snapshot still contains one.

## Interview questions

> [!interview] How would you demonstrate the boundary of the design?
> Draw the clerk calling scan and the tracking page reading history. Create P7 and P8, record one event and assert that P8 is untouched. Then ask how long the history needs to survive.

## Quiz

- [Parcel desk: objects, contracts and inheritance](/practice/quiz/lld-parcel-objects/)
- [LLD: classes, objects and building blocks](/practice/quiz/lld-classes-objects-and-building-blocks/)

## Cheat sheet

- **Class** — A class describes what its instances know and can do.
- **Object** — Each parcel has an identity and its own history.
- **Encapsulation** — Give the parcel an operation that protects its rules.

## Practice problems for this lecture

Try the four questions below or take the [scored parcel desk quiz](/practice/quiz/lld-parcel-objects/).

<details><summary>1. Which parcel API lets a client read old scans without letting it erase them? Assume locations are immutable strings.</summary>

Return a snapshot and accept new scans through a method. A snapshot disconnects the caller’s edits from the saved list. A private field can still leak through a getter.

</details>

<details><summary>2. A checkout asks a carrier for a quote without knowing its rounding rules. Which part is the abstraction?</summary>

The quote operation and its promise to return cents. An abstraction tells the client which result it can rely on while hiding how it is obtained.

</details>

<details><summary>3. In Java a base constructor calls an overridable method. A subclass overrides it to read an instance int field initialized to 80 at its declaration. With no other assignments, what does that method see during the base constructor?</summary>

0. The override runs on the subclass object before its field initializer runs. The field still holds its default value. Avoid calling overridable methods during construction.

</details>

<details><summary>4. Express inherits quote from Ground and does not override it. Whose method runs when Express receives a quote request?</summary>

The inherited Ground method. Lookup finds the inherited implementation. An override is needed only to change that behavior.

</details>

### Coding practice

| Problem | Level | Practice Center |
|---|---|---|
| Objects: Carts That Do Not Share | Beginner | [Solve it now](/practice/code/objects-separate-carts/) |
| Encapsulated Wallet | Beginner | [Solve it now](/practice/code/oop-wallet-encapsulation/) |

## Go deeper on the site

- [Track 09 study routes](../README.md)
- [Low-level design library](../../../lld/README.md)
- [Lecture 108 on the problem map](/practice/problem-map/#lecture-108)

## Further reading & sources

For the underlying concepts and further examples, see [Classes, Objects & OOP Building Blocks](../../../lld/01-classes-objects-and-oop-building-blocks/README.md).

## Next

Next: [OOP and Design Principles](../02-oop-and-design-principles/README.md) · Track overview: [Track: LLD: Object-Oriented Design and Analysis](../README.md)
