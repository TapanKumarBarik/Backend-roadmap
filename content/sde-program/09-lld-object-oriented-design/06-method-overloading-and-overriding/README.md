# Method Overloading and Overriding

<!-- hero: lld -->
**Track 09: LLD: Object-Oriented Design and Analysis · Lecture 113 of 182 · Day 123** · Prerequisites: [Interfaces, Abstract Classes and Static](../05-interfaces-abstract-classes-and-static/README.md).

> **Shared workbook** [Objects and dispatch · PDF](/notes/sde-program/09-lld-object-oriented-design/01-introduction-to-oop-and-lld.pdf) · See case 06, “Resolve a call in two passes”.

> [!sixty]
> 1. **Overload.** Different parameter lists give a name several signatures.
> 2. **Override.** A subtype replaces the body of an inherited virtual operation.
> 3. **Dispatch.** Resolve the signature first, then use the receiver to find the body.
> 4. **Watch for this.** Changing only a return type cannot create a Java overload. Overriding also needs an overridable instance method with a compatible signature.
> 5. **Try it.** Use distinct names for the two signatures. Predict which inherited body still runs on ExpressDesk.

## Roadmap

A Java desk has label(Object) and label(String). ExpressDesk overrides only label(Object). A variable declared Object holds the string Hub. Predict which implementation prints the label.

> [!key] For ordinary Java calls, first select a signature using declared types. Then find the implementation of that signature on the actual receiver.

## Full lessons and diagrams

- [Overloading, Overriding and Polymorphism](../../../lld/24-oop-interview-questions/04-overloading-overriding-and-polymorphism/README.md)
- [Pitfalls, Anti-Patterns & Spoken Answer](../../../lld/32-oop-pillar-4-polymorphism/03-pitfalls-and-spoken-answer/README.md)

## Resolve a call in two passes

Assume an ordinary Java call through a Desk reference holding an ExpressDesk. Both overloads are visible on Desk. The compiler uses the declared argument type for these calls. Runtime lookup can choose an override of the selected signature. It does not repeat overload resolution with the argument’s runtime type.

![Only the object signature is overridden on ExpressDesk.](images/case.svg)

*Only the object signature is overridden on ExpressDesk.*

### By hand

| Argument expression | Signature chosen | Body |
| --- | --- | --- |
| Object variable | label(Object) | ExpressDesk |
| String variable | label(String) | Desk |
| String literal | label(String) | Desk |

What changes if ExpressDesk also overrides label(String)?

<details><summary>Check your reasoning</summary>

The last two rows now run the ExpressDesk string implementation. The first row still selects label(Object). Nothing about the stored value changed.

</details>

### How it works

In ordinary statically typed C# calls the same distinction applies to virtual methods. Python and JavaScript do not build Java-style overload sets from repeated method definitions. The runnable model spells out the two signatures as different names so you can isolate what the receiver does. A manual type check would be a separate runtime decision.

### Run the example

Use distinct names for the two signatures. Predict which inherited body still runs on ExpressDesk.

````carousel

```python
class Desk:
    def label_object(self, value):
        return "Desk object"

    def label_string(self, value):
        return "Desk string"

class ExpressDesk(Desk):
    def label_object(self, value):
        return "Express object"

desk = ExpressDesk()
print(desk.label_object("Hub"))
print(desk.label_string("Hub"))
```

```text
Express object
Desk string
```

<!-- slide -->

```javascript
class Desk {
  labelObject(value) { return "Desk object"; }
  labelString(value) { return "Desk string"; }
}
class ExpressDesk extends Desk {
  labelObject(value) { return "Express object"; }
}

const desk = new ExpressDesk();
console.log(desk.labelObject("Hub"));
console.log(desk.labelString("Hub"));
```

```text
Express object
Desk string
```

````

> [!pitfall] Changing only a return type cannot create a Java overload. Overriding also needs an overridable instance method with a compatible signature.

## Practice

What happens to a Java call with a bare null when the only overloads accept String and Integer?

<details><summary>Reveal the answer</summary>

Both reference types accept null and neither is more specific than the other. Compilation fails for ambiguity. A typed variable or explicit cast selects the intended signature.

</details>

## Project

Make a two-by-two matrix with Desk and ExpressDesk receivers and the two argument declarations. Fill the four outputs before running the named-method model.

## Interview questions

> [!interview] How do you debug an unexpected dispatch result?
> Write down the declared receiver type, visible signatures and declared argument types. Resolve the call on paper. Only then examine the actual receiver and overrides.

## Quiz

- [OOP interview: overloading, overriding and polymorphism](/practice/quiz/lld-oop-overloading-overriding-polymorphism/)

## Cheat sheet

- **Overload** — Different parameter lists give a name several signatures.
- **Override** — A subtype replaces the body of an inherited virtual operation.
- **Dispatch** — Resolve the signature first, then use the receiver to find the body.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Overloading: A Small Overload Table | Intermediate | [Solve it now](/practice/code/overload-table-by-types/) |
| Overloading in Python | Intermediate | [Solve it now](/practice/code/oop-overloading-in-python/) |
| Overriding: The Base Class Calls the Subclass | Beginner | [Solve it now](/practice/code/override-late-binding-pay/) |

## Go deeper on the site

- [Track 09 study routes](../README.md)
- [Low-level design library](../../../lld/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Overloading, Overriding and Polymorphism](../../../lld/24-oop-interview-questions/04-overloading-overriding-and-polymorphism/README.md).

## Next

Previous: [Interfaces, Abstract Classes and Static](../05-interfaces-abstract-classes-and-static/README.md) · Next: [SOLID 1: Single Responsibility and Open-Closed](../07-solid-1-single-responsibility-and-open-closed/README.md) · Track overview: [Track: LLD: Object-Oriented Design and Analysis](../README.md)
