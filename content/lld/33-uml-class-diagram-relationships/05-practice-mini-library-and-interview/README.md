> **Track:** [33 · UML Class Diagram Relationships](../README.md) · **Part 5 of 5**

# 33.5 · Practice, Mini Library & Interview Q&A

<!-- hero: lld -->
**Low-Level Design · Lecture 33.5 · 25 minutes** · Prerequisites: [33.4 · Requirements to UML & Sequence Diagrams](../04-requirements-to-uml-and-sequence-diagrams/README.md).

> [!sixty]
> 1. Model it before coding: `Library` holds `Book` and `Member`; `Member` has a loan limit.
> 2. `lend` refuses a book already on loan and a member at the limit.
> 3. Return the reason as a short status so the caller can show it.
> 4. `give_back` frees the book and removes it from the member's loans.
> 5. Explain it from the diagram: classes, relationships, one scenario.

> [!TIP]
> **Study pack** · [UML relationships · shared guide · PDF](/notes/lld-study-pack/oop-05-uml-class-diagram-relationships.pdf)

## Roadmap

This lecture finishes the track with the classic exercise: a small library. You model it before coding, then lend and return books with a loan limit, and report the reason when a lend is refused.

After this lecture you will be able to:

- model Library, Book and Member before writing code
- refuse a lend for a book on loan or a member at the limit
- return the reason as a short status
- free the book and the member's slot on return
- explain the design from the diagram

> [!key] **Model it, then code it, then explain it from the diagram.** The rules (one book, one loan; a member limit) are multiplicities in disguise.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Run the puzzle above, then set `LIMIT = 1` and see which of the four lend calls changes.

## A puzzle: a book on loan and a member at the limit

Ann and Bob join a library with three books and a loan limit of 2. Several lend calls are made, then one book is returned. What is the status of each?

```python
class Book:
    def __init__(self, title):
        self.title, self.on_loan = title, False


class Member:
    LIMIT = 2

    def __init__(self, name):
        self.name, self.loans = name, []


class Library:
    def __init__(self):
        self.books, self.members = {}, {}

    def add(self, book):
        self.books[book.title] = book

    def join(self, name):
        self.members[name] = Member(name)

    def lend(self, name, title):
        m, b = self.members[name], self.books[title]
        if b.on_loan:
            return "unavailable"
        if len(m.loans) >= Member.LIMIT:
            return "limit reached"
        b.on_loan = True
        m.loans.append(b)
        return "ok"

    def give_back(self, name, title):
        m, b = self.members[name], self.books[title]
        m.loans.remove(b)
        b.on_loan = False


lib = Library()
for t in ("A", "B", "C"):
    lib.add(Book(t))
lib.join("ann")
lib.join("bob")
print(lib.lend("ann", "A"), lib.lend("bob", "A"), lib.lend("ann", "B"), lib.lend("ann", "C"))
lib.give_back("ann", "A")
print(lib.lend("bob", "A"), [b.title for b in lib.members["ann"].loans])
```

<details>
<summary>Answer</summary>

```text
ok unavailable ok limit reached
ok ['B']
```

Ann gets A (`ok`), Bob cannot take A while it is out (`unavailable`), Ann gets B (`ok`), and a third book for Ann is refused (`limit reached`). After Ann returns A, Bob can lend it (`ok`) and Ann still holds `['B']`. The checks run in a fixed order: availability first, then the member's limit.

</details>


## 19. Practice: eight exercises

Do each one on paper first. Then open the answer.

### Exercise 1. Name the arrow

For each pair, say the arrow: (a) `Teacher` and `Classroom` (a teacher is assigned a classroom), (b) `Document` and `Paragraph`, (c) `Dog` and `Animal`, (d) `Logger` and `Message` (logger has `log(Message m)` only).

<details>
<summary>Answer</summary>

(a) association `-->` (both live apart). (b) composition `*--` (paragraphs belong to one document and die with it). (c) inheritance `Animal <|-- Dog`. (d) dependency `Logger ..> Message`.
</details>

### Exercise 2. Class to code

Write the diagram and the code for `Rectangle` with private `width` and `height`, and a public `area()`.

<details>
<summary>Answer</summary>

```mermaid
classDiagram
  class Rectangle {
    -float width
    -float height
    +area() float
  }
```

````carousel
```python
class Rectangle:
    def __init__(self, width: float, height: float) -> None:
        self._width = width
        self._height = height

    def area(self) -> float:
        return self._width * self._height


print(Rectangle(3, 4).area())
```

<!-- slide -->

```csharp
public class Rectangle
{
    private readonly double _width, _height;
    public Rectangle(double width, double height) { _width = width; _height = height; }
    public double Area() => _width * _height;
}
```
````
</details>

### Exercise 3. Two objects

Draw an object diagram: two `Player` objects `p1` and `p2` in one `Team` called "Red".

<details>
<summary>Answer</summary>

```text
red : Team            p1 : Player        p2 : Player
name = "Red"          name = "Ravi"      name = "Sita"
   o---------------------^                    ^
   o------------------------------------------+
```

The team holds two references. The objects are separate boxes. The diamond end is at `red`.
</details>

### Exercise 4. Aggregation or composition?

Decide: (a) `Playlist` and `Song`, (b) `Invoice` and `InvoiceLine`, (c) `Company` and `Employee`.

<details>
<summary>Answer</summary>

(a) Aggregation: songs survive and sit in many playlists. (b) Composition: a line has no meaning without its invoice. (c) Aggregation: employees live on if the company closes (they go elsewhere). Say your reason aloud.
</details>

### Exercise 5. Spot the bug in the code

This code claims `Library *-- Book` (composition). What is wrong?

```python
class Library:
    def __init__(self, books):
        self._books = books      # list passed in from outside
```

<details>
<summary>Answer</summary>

The books are passed in, so the library did not create them. That is **aggregation** (`o--`). For composition, the library would build its own `Book` objects from data, for example from titles.
</details>

### Exercise 6. Add the interface

`Dog` and `Robot` can both `speak()`. A `Speaker` function takes either. Draw it and code it.

<details>
<summary>Answer</summary>

```mermaid
classDiagram
  class Speaker {
    <<interface>>
    +speak() String
  }
  class Dog
  class Robot
  Speaker <|.. Dog
  Speaker <|.. Robot
```

````carousel
```python
from abc import ABC, abstractmethod


class Speaker(ABC):
    @abstractmethod
    def speak(self) -> str: ...


class Dog(Speaker):
    def speak(self) -> str:
        return "Woof"


class Robot(Speaker):
    def speak(self) -> str:
        return "Beep"


def announce(s: Speaker) -> str:
    return s.speak()


print(announce(Dog()), announce(Robot()))
```

<!-- slide -->

```csharp
public interface ISpeaker { string Speak(); }
public class Dog : ISpeaker { public string Speak() => "Woof"; }
public class Robot : ISpeaker { public string Speak() => "Beep"; }
```
````
</details>

### Exercise 7. Multiplicity to code

`Flight "1" --> "0..1" Pilot` and `Flight "1" --> "1..*" Passenger`. Write the constructor.

<details>
<summary>Answer</summary>

````carousel
```python
class Pilot: ...
class Passenger: ...


class Flight:
    def __init__(self, passengers: list[Passenger], pilot: Pilot | None = None) -> None:
        if not passengers:                 # 1..*
            raise ValueError("at least one passenger")
        self._passengers = list(passengers)
        self._pilot = pilot                # 0..1


print(Flight([Passenger()])._pilot)
```

<!-- slide -->

```csharp
public class Flight
{
    private readonly List<Passenger> _passengers;
    private readonly Pilot? _pilot;           // 0..1
    public Flight(IEnumerable<Passenger> passengers, Pilot? pilot = null)
    {
        _passengers = passengers.ToList();
        if (_passengers.Count == 0) throw new ArgumentException("at least one passenger");
        _pilot = pilot;
    }
}
public class Pilot { }
public class Passenger { }
```
````
</details>

### Exercise 8. Code to diagram

Draw this: `class Cart: def __init__(self): self._items = []`, `def add(self, product): self._items.append(product)`, `def checkout(self, payer): return payer.charge(self.total())`.

<details>
<summary>Answer</summary>

`Cart` keeps `Product`s passed in through `add`: `Cart "1" o-- "*" Product` (aggregation, or plain association). `Cart` uses `payer` only as a parameter: `Cart ..> Payer`.

```mermaid
classDiagram
  direction LR
  class Cart {
    +add(Product p) void
    +checkout(Payer p) void
  }
  Cart "1" o-- "*" Product
  Cart ..> Payer : uses
```
</details>


## 20. Mini project: a tiny library, drawn and coded

Build the model, in both Python and C#, and draw it.

**Requirements.**

- A `Library` has many `Book`s and many `Member`s.
- A `Book` is either a `PrintedBook` or an `EBook` (inheritance). Both are `Borrowable` (realization).
- A `Member` can borrow up to three books. A loan records the **due date** (association class `Loan`).
- A `Library` has several **shelves**, created by the library (composition). A shelf holds book **ids**.
- `Library.report(printer)` takes a `ReportPrinter` (dependency).

**Steps.**

1. List the nouns and verbs.
2. Draw one class diagram of at most eight boxes. Pick every arrow with the questions from sections 11 and 13.
3. Write the Python. Make sure composition uses `new` inside, and aggregation takes parts from outside.
4. Write the C#. Match the diagram line for line.
5. Draw a sequence diagram for "a member borrows a book".
6. Read every line of the class diagram aloud.

**Check yourself.** The same project is available as a code problem where the diagram and the code are both checked: [UML and Code: Mini Library](/practice/code/uml-library-capstone/).

### All the practice problems in one place

| Problem | Skill |
| :--- | :--- |
| [UML: One Class, Two Objects](/practice/code/uml-class-and-objects/) | class vs object |
| [UML: Association](/practice/code/uml-association-students-courses/) | field reference, multiplicity |
| [UML: Aggregation](/practice/code/uml-aggregation-team-players/) | parts outlive the whole |
| [UML: Composition](/practice/code/uml-composition-house-rooms/) | whole creates the parts |
| [UML: Choose the Relationship](/practice/code/uml-choose-the-relationship/) | decide the arrow |
| [UML: Inheritance](/practice/code/uml-inheritance-vehicles/) | is-a |
| [UML: Dependency](/practice/code/uml-dependency-report-printer/) | parameter only |
| [UML: Interface and Realization](/practice/code/uml-realization-printable/) | interface |
| [UML: Multiplicity](/practice/code/uml-multiplicity-order-lines/) | `1`, `0..1`, `*`, `1..*` |
| [UML and Code: Mini Library](/practice/code/uml-library-capstone/) | everything together |


## 21. Interview questions

<details>
<summary><strong>1. Aggregation vs composition: what is the difference? [BASIC]</strong></summary>

Both are whole-part. In **aggregation** the parts can live without the whole and may be shared or moved (team and players). In **composition** the whole owns the parts: it creates them and they die with it (house and rooms). I use the lifecycle test ("delete the whole: does the part go?") and the ownership test ("can the part belong to two wholes?"). In code, composition means `new Part()` inside the whole; aggregation means parts are passed in.
</details>

<details>
<summary><strong>2. Association vs dependency? [BASIC]</strong></summary>

Association is a **structural** link: the class keeps a reference in a field, so it knows the other across method calls. Dependency is **temporary**: the other class is a parameter, a local variable, or a return type, and is forgotten when the method ends. Association is a solid arrow, dependency is dotted.
</details>

<details>
<summary><strong>3. How do you show an interface on a class diagram? [BASIC]</strong></summary>

Put `<<interface>>` above the name (or draw a lollipop). A class that implements it is connected with a **dotted line and a hollow triangle** pointing at the interface (realization). A class that only uses the interface has a dotted arrow (dependency) or solid arrow (association, if it keeps one in a field) to it.
</details>

<details>
<summary><strong>4. What does multiplicity mean and how does it appear in code? [BASIC]</strong></summary>

It says how many objects sit at one end of a line. `1` is a required field. `0..1` is optional (`None`, `null`). `*` is a list that can be empty. `1..*` is a list that must have at least one item, which I check in the constructor.
</details>

<details>
<summary><strong>5. Is a Python list of objects aggregation or composition? [TRICKY]</strong></summary>

The list itself says nothing. It depends on **who created the objects** and **who else holds them**. If the container builds them and nobody else keeps them, it is composition. If they come from outside and can outlive the container, it is aggregation or association.
</details>

<details>
<summary><strong>6. When is an association class needed? [BASIC]</strong></summary>

When the **relationship** has its own data. A grade belongs to the pair (student, course), not to either one. Make `Enrollment` its own class holding both references and the grade.
</details>

<details>
<summary><strong>7. Inheritance vs composition: when to pick which? [SCENARIO]</strong></summary>

Inherit for a true is-a where the child can replace the parent anywhere (Liskov). Compose for everything else. A `Stack` is not a `List` (it should not expose `insert(0, x)`), so a stack **has** a list. Composition also lets you swap behaviour at runtime.
</details>

<details>
<summary><strong>8. Turn "a library lends books to members" into a diagram. Talk me through it. [SCENARIO]</strong></summary>

Nouns: Library, Book, Member. Verb: lends, which is a `Loan` with a due date, so an association class between Member and Book. Library holds books and members passed in: aggregation, `Library "1" o-- "*" Book`. Member to Loan to Book is association. I add multiplicity (`Member "1" --> "0..3" Loan`) and read each line aloud to check it.
</details>


## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[UML: A Library With a Hold Queue](/practice/code/uml-library-hold-queue/):** borrow, wait in line, and keep the freed copy for the first in the queue.
- **[UML: The Library Late Fee](/practice/code/uml-library-late-fee/):** count late days from ISO dates, skip closed Sundays, cap the fee.
- **[UML: Check the Library for Broken Rules](/practice/code/uml-library-state-validator/):** list every rule that the loans and holds break.

More practice on the same ideas:

- **[UML Capstone: Library System](/practice/code/uml-library-capstone/):** the full library model.
- **[UML: Pick the Right Relationship](/practice/code/uml-choose-the-relationship/):** choose each arrow.
- **[Address Book](/practice/code/lld-address-book/):** a small container class.
- **[Bank Account With Overdraft and Freeze](/practice/code/lld-bank-account/):** rules guarded by methods.

For more practice, take the full quiz set [UML: mini library practice and interview](/practice/quiz/uml-mini-library-practice/) (16 questions).

## What you'd say in two minutes

> "I start from the diagram: Library holds Book and Member, and a Member has a loan limit. `lend` refuses a book already on loan and a member at the limit, and returns the reason as a short status so the caller can show it. `give_back` frees the book and removes it from the member's loans. Then I explain it from the diagram: the classes, the relationships and one scenario."

## One-page cheat sheet

```text
MODEL      Library --o Book, Library --o Member, Member -- Loan -- Book
RULES      book on loan -> refuse;  member at limit -> refuse
STATUS     return a short reason string, not just True/False
RETURN     free the book AND remove it from the member
LIMIT      Member "1" --> "0..3" Loan  is a rule your code enforces
SAY IT     classes, relationships, one scenario, one trade-off
KEEP       diagram and code the same size
```

## Check yourself

> [!check]
> - I can model Library, Book and Member before writing code
> - I can refuse a lend for a book on loan or a member at the limit
> - I can return the reason as a short status
> - I can free the book and the member's slot on return
> - I can explain the design from the diagram

> [!cheatsheet] Mini Library & UML Interview — Master Cheat Sheet
> ### 1. Mini Library Model & Invariants
> - **Structure:** `Library` aggregates `Book` and `Member` (`o--`), composes `Shelf` (`*--`), and uses `ReportPrinter` (`..>`); `Loan` is an association class holding `due_date`.
> - **Lend & Return Rules:** `lend` checks availability first (`"unavailable"`), then member quota (`"limit reached"`), then marks `on_loan = True` and appends to `member.loans` (`"ok"`). `give_back` updates both sides.
>
> ### 2. Interview Rapid-Fire Rules
> - **A Python `list` field** proves nothing by itself—check *who creates* the items and *who else holds* them to distinguish composition vs. aggregation.
> - **Association class** (`Loan`, `Enrollment`) holds attributes that belong to the link between two classes, not either class alone.
>
> ### 3. Practice & Interview Checklist
> - [ ] Model nouns, relationships, and multiplicities (`Member "1" --> "0..3" Loan`) before coding
> - [ ] Return clear status reasons on refusal instead of silent `False`
> - [ ] Keep both sides of a state transition (`b.on_loan` and `m.loans`) in sync on lend and return
> - [ ] Walk the interviewer through classes, relationships, one sequence scenario, and one trade-off

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Mini Library & UML Interview Quiz](/practice/quiz/lld-uml-05-mini-library-practice/).

<details>
<summary><strong>1. In the Mini Library puzzle, in what order does <code>lend(name, title)</code> check its rules, and why does that matter?</strong></summary>

It checks <code>b.on_loan</code> first (returning <code>"unavailable"</code>) and then <code>len(m.loans) &gt;= Member.LIMIT</code> (returning <code>"limit reached"</code>). Returning a specific reason string lets callers distinguish why a lend failed.
</details>

<details>
<summary><strong>2. Why is <code>Library(books)</code> with a list passed into <code>__init__</code> aggregation rather than composition?</strong></summary>

Because the <code>Book</code> objects were created outside and passed in, so they can outlive the <code>Library</code>. Composition requires the whole to create and exclusively own its parts.
</details>

<details>
<summary><strong>3. When does a UML model need an association class like <code>Loan</code>?</strong></summary>

When the relationship between two classes has its own data—such as <code>due_date</code> for a <code>Member</code> borrowing a <code>Book</code>—that does not belong on either class alone.
</details>

<details>
<summary><strong>4. How does a multiplicity like <code>Member "1" --&gt; "0..3" Loan</code> show up in the Mini Library code?</strong></summary>

It becomes the runtime guard <code>if len(m.loans) &gt;= Member.LIMIT: return "limit reached"</code> enforced before creating a new loan.
</details>

<details>
<summary><strong>5. In the Mini Library project, why is <code>Library</code>–<code>Shelf</code> composition while <code>Library</code>–<code>Book</code> is aggregation?</strong></summary>

Shelves are created by the <code>Library</code> and make no sense without it (composition, <code>*--</code>), whereas books can exist independently or be moved between libraries (aggregation, <code>o--</code>).
</details>

<details>
<summary><strong>6. What must <code>give_back(name, title)</code> update to keep the model consistent?</strong></summary>

It must both remove the book from <code>member.loans</code> and set <code>book.on_loan = False</code> so both the member's quota and the book's availability are freed together.
</details>

---

## Summary

- **Model first:** translate domain rules (one active loan per book, max 3 loans per member) into multiplicities and association classes (`Loan`) before writing code.
- **Explicit status & invariants:** validate availability and quota in `lend`, return descriptive status strings, and update both `Book` and `Member` atomically on `give_back`.
- **Code reveals ownership:** a `list` field alone does not distinguish aggregation from composition—check whether parts are passed in or instantiated internally.
- **Interview structure:** present the class diagram, key multiplicities, one end-to-end sequence scenario, and a concrete design trade-off.

## Go deeper on the site

- [33.4 · Requirements to UML & Sequence Diagrams](../04-requirements-to-uml-and-sequence-diagrams/README.md): the previous lecture
- [Track 33 overview](../README.md)

## Further reading


- [UML class diagrams](https://www.uml-diagrams.org/class-diagrams-overview.html) · uml-diagrams.org overview of class diagram notation
- [Association, aggregation and composition](https://www.uml-diagrams.org/association.html) · uml-diagrams.org on association ends, multiplicity and shared vs composite aggregation
- [Mermaid class diagrams](https://mermaid.js.org/syntax/classDiagram.html) · full Mermaid `classDiagram` syntax used in this chapter
- [Mermaid sequence diagrams](https://mermaid.js.org/syntax/sequenceDiagram.html) · the sequence syntax from section 15
- [UML Distilled (Martin Fowler)](https://martinfowler.com/books/umlDistilled.html) · the short, practical book on using UML
- [Python data model](https://docs.python.org/3/reference/datamodel.html) · how objects, classes and `__init__` really work
- [abc: Abstract Base Classes](https://docs.python.org/3/library/abc.html) · Python's way to write an interface
- [C# interfaces](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/types/interfaces) · Microsoft Learn on interfaces in C#
- [C# inheritance](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/object-oriented/inheritance) · Microsoft Learn on base classes, `virtual` and `override`

## Next

**[03 · Generics, Exceptions and Value Objects](../../03-generics-exceptions-and-value-objects/README.md)**: generics, exceptions and value objects.
