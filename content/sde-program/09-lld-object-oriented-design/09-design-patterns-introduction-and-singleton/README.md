# Design Patterns: Introduction and Singleton

<!-- hero: lld -->
**Track 09: LLD: Object-Oriented Design and Analysis · Lecture 116 of 182 · Day 107 · Day 126** · Prerequisites: [SOLID 2: Liskov, Interface Segregation and Dependency Inversion](../08-solid-2-liskov-interface-segregation-and-dependency-inversio/README.md).

> **Shared workbook** [SOLID and creational patterns · PDF](/notes/sde-program/09-lld-object-oriented-design/07-solid-1-single-responsibility-and-open-closed.pdf) · See case 09, “One rate table per worker”.

> [!sixty]
> 1. **Pattern.** Name a recurring design decision and its trade-offs.
> 2. **Singleton.** Control creation and offer one access point within a defined scope.
> 3. **Lifetime.** Choose who creates the instance, how long it lives and who replaces it.
> 4. **Watch for this.** A global accessor hides dependencies. A test that changes global prices can change the next test’s result even when each passes in isolation.
> 5. **Try it.** Each call to make a worker creates an independent lazy accessor. Count the loads across four reads.

## Roadmap

Loading a rate table takes time. Operations asks for one copy. Before writing a Singleton, ask what one means when the service runs in three worker processes.

> [!key] A Singleton controls access inside a particular scope. Name that scope, count the workers and decide how in-flight requests behave when rates change.

## Full lessons and diagrams

- [Singleton: Where to Use It, How, and When Not To](../../../lld/25-design-patterns-one-at-a-time/02-singleton/README.md)
- [How to Answer Any Design Pattern Question](../../../lld/25-design-patterns-one-at-a-time/01-how-to-answer-any-pattern-question/README.md)
- [Creational Patterns — Factory, Builder, Prototype, Singleton](../../../lld/06-creational-patterns/README.md)

## One rate table per worker

A classic Singleton restricts construction and returns a stored instance on repeated access. The code models a lazy accessor in a single execution context. Separate processes normally have separate memory. Each worker can still load a table. A single source of pricing truth across workers calls for versioning or coordination beyond object construction.

![Each initialized worker owns a snapshot.](images/case.svg)

*Each initialized worker owns a snapshot.*

### By hand

| Scope | Requests | Loads with lazy reuse |
| --- | --- | --- |
| Worker A | 3 | 1 |
| Worker B | 2 | 1 |
| Worker C | 0 | 0 |

A fourth request reaches A and the first request reaches C. How many tables have loaded in total?

<details><summary>Check your reasoning</summary>

Three. A reuses its current table. C loads one on first use. An eagerly initialized design would have loaded all three at startup.

</details>

### How it works

An alternative is to construct one immutable rate snapshot at startup and pass it to every checkout in that worker. Tests can then use different versions independently. For lazy construction in a multithreaded worker, use the runtime’s safe initialization mechanism or synchronization. Safe creation alone does not make later mutation safe.

### Run the example

Each call to make a worker creates an independent lazy accessor. Count the loads across four reads.

````carousel

```python
def make_worker():
    table = None

    def rates():
        nonlocal table
        if table is None:
            print("load")
            table = tuple([50, 80])
        return table
    return rates

a, b = make_worker(), make_worker()
print(a() is a())
print(a() is b())
```

```text
load
True
load
False
```

<!-- slide -->

```javascript
function makeWorker() {
  let table;
  return function rates() {
    if (!table) {
      console.log("load");
      table = Object.freeze([50, 80]);
    }
    return table;
  };
}

const a = makeWorker(), b = makeWorker();
console.log(a() === a() ? "True" : "False");
console.log(a() === b() ? "True" : "False");
```

```text
load
True
load
False
```

````

> [!pitfall] A global accessor hides dependencies. A test that changes global prices can change the next test’s result even when each passes in isolation.

## Practice

What should happen if a request starts on tariff v1 and a reload installs v2 halfway through?

<details><summary>Reveal the answer</summary>

Capture the snapshot once at the request boundary. Use its version and prices throughout that quote. Let the next request observe v2 and retain the old version with the receipt.

</details>

## Project

Instrument a loader with a counter. Simulate two workers with separate accessors and check two total loads. Then replace global access with explicitly supplied snapshots.

## Interview questions

> [!interview] When is eager initialization preferable?
> When every worker needs the table and serving with invalid configuration is unacceptable, startup validation makes failure visible early. Lazy creation saves work for rarely used resources.

## Quiz

- [Design patterns: Singleton](/practice/quiz/lld-pattern-singleton/)

## Cheat sheet

- **Pattern** — Name a recurring design decision and its trade-offs.
- **Singleton** — Control creation and offer one access point within a defined scope.
- **Lifetime** — Choose who creates the instance, how long it lives and who replaces it.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Singleton: Lazy Creation With a Double Check | Advanced | [Solve it now](/practice/code/singleton-lazy-holder/) |
| Singleton: Shared Settings That Tests Can Override | Intermediate | [Solve it now](/practice/code/singleton-overridable-settings/) |
| Lifetime Container (Singleton) | Intermediate | [Solve it now](/practice/code/lifetime-container/) |

## Go deeper on the site

- [Track 09 study routes](../README.md)
- [Low-level design library](../../../lld/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Singleton: Where to Use It, How, and When Not To](../../../lld/25-design-patterns-one-at-a-time/02-singleton/README.md).

## Next

Previous: [SOLID 2: Liskov, Interface Segregation and Dependency Inversion](../08-solid-2-liskov-interface-segregation-and-dependency-inversio/README.md) · Next: [Design Patterns: Builder](../10-design-patterns-builder/README.md) · Track overview: [Track: LLD: Object-Oriented Design and Analysis](../README.md)
