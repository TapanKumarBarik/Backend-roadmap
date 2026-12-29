> **Track:** [33 · UML Class Diagram Relationships](../README.md) · **Part 1 of 5**

# 33.1 · Class Boxes & Class vs. Object

<!-- hero: lld -->
**Low-Level Design · Lecture 33.1 · 20 minutes** · Prerequisites: [32.4 · Practice, Notification Hub & Interview Q&A](../../32-oop-pillar-4-polymorphism/04-practice-notification-hub-and-interview/README.md).

> [!sixty]
> 1. A class box has three parts: **name**, **attributes**, **methods**.
> 2. Visibility marks: `+` public, `-` private, `#` protected; a class attribute is underlined.
> 3. An **object** is one instance, drawn as `name : Class` with real values.
> 4. Many objects share one class; each has its own attribute values.
> 5. A diagram shows structure, not every line of code.

> [!TIP]
> **Study pack** · [UML relationships · shared guide · PDF](/notes/lld-study-pack/oop-05-uml-class-diagram-relationships.pdf)

## Roadmap

A UML class diagram is a map of the classes in a design and how they connect. Before the lines, you need the box: **name, attributes, methods**, with a mark for visibility. You also need the difference between a class (the blueprint) and an object (one instance with real values).

After this lecture you will be able to:

- read the three compartments of a class box
- use `+`, `-` and `#` for visibility
- draw an object as `name : Class` with values
- say what is shared by a class and what is per object
- explain why a diagram shows structure, not every line of code

> [!key] **A class diagram shows types; an object diagram shows values.** Never put `title = Dune` in a class box or `String` in an object box.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Run the puzzle above, then draw `Account` as a class box and as two object boxes.

## A puzzle: one class box, two objects

A small function reads an `Account` class and lists its attributes and methods. Two accounts are created and one is changed. What does it show?

```python
class Account:
    bank = "Acme"                              # class attribute (underlined in UML)

    def __init__(self, owner, balance=0):
        self.owner = owner
        self.balance = balance

    def deposit(self, n):
        self.balance += n


def describe(cls):
    attrs = sorted(k for k, v in vars(cls).items() if not k.startswith("__") and not callable(v))
    methods = sorted(k for k, v in vars(cls).items() if not k.startswith("__") and callable(v))
    return f"{cls.__name__} | attrs {attrs} | methods {methods}"


print(describe(Account))
a, b = Account("ann", 10), Account("bob")
print(a.__dict__, b.__dict__)                  # two objects of one class
a.deposit(5)
print(a.balance, b.balance, Account.bank)
```

<details>
<summary>Answer</summary>

```text
Account | attrs ['bank'] | methods ['deposit']
{'owner': 'ann', 'balance': 10} {'owner': 'bob', 'balance': 0}
15 0 Acme
```

The box has the class attribute `bank` and the method `deposit` (`Account | attrs ['bank'] | methods ['deposit']`). Instance attributes (`owner`, `balance`) belong to each object: the two dicts differ (`{'owner': 'ann', 'balance': 10}` and `{'owner': 'bob', 'balance': 0}`). After `a.deposit(5)` Ann has `15`, Bob `0`, and `Account.bank` is still `Acme` for everyone.

</details>


## Why draw UML at all?

Chapter 02 gave you a short UML table. This chapter goes slowly, one shape at a time. For each shape you will see the **arrow**, the **meaning**, the **lifecycle question**, a **real-world example**, the **Python**, the **C#**, and the **common mistake**.

```text
Class box -> Object -> Dependency -> Association -> Aggregation
          -> Composition -> Inheritance -> Realization
          -> Multiplicity -> Decide (aggregation vs composition)
          -> Requirements to diagram -> Code to diagram -> Sequence diagram
```

**Why bother?** UML is **communication, not paperwork**.

- A diagram lets two people agree on a design in five minutes, before anyone writes code.
- In an interview it shows you can think in classes and relationships, not only in `if` statements.
- Six months later it tells a new teammate where to look.

**What UML is not.** It is not a law. Nobody grades your arrows for beauty. Draw the *smallest* diagram that answers the question. A whiteboard sketch with six boxes beats a poster with sixty.

### What you will be able to do after this chapter

| You can... | Section |
| :--- | :--- |
| Draw a class and an object, and say how they differ | 2, 3 |
| Pick the right arrow between two classes | 4 to 9 |
| Say how many (multiplicity) and turn it into code | 10 |
| Decide aggregation vs composition with a test | 11 |
| Turn a requirements paragraph into a diagram and code | 13 |
| Turn code back into a diagram | 14 |
| Sketch a sequence diagram for one use case | 15 |


## 2. Concept: the class box

> [!key]
> **A class box has three rows: name, attributes (data), operations (methods).** Everything else on a diagram is a line between boxes. Boxes say *what a thing is*. Lines say *how things relate*.

### Anatomy

```mermaid
classDiagram
  class BankAccount {
    -String owner
    -int balanceCents
    +deposit(int cents) void
    +getBalance() int
    +openCount()$ int
  }
```

| Row | What goes there | Example |
| :--- | :--- | :--- |
| Top | Class name, `PascalCase` | `BankAccount` |
| Middle | Attributes: `visibility name : type` | `-balanceCents : int` |
| Bottom | Methods: `visibility name(params) return` | `+deposit(cents) void` |

### Visibility symbols

| Symbol | Meaning | Python | C# |
| :---: | :--- | :--- | :--- |
| `+` | public | `name` | `public` |
| `-` | private | `_name` (a convention) | `private` |
| `#` | protected | `_name` in a base class (convention) | `protected` |
| `~` | package / internal | module-level, no underscore | `internal` |

### Static and abstract

- **Static** members belong to the class, not to one object. Mermaid marks a static member with `$` at the end: `+openCount()$ int`. On paper they are underlined.
- **Abstract** members have no body. Mermaid marks them with `*`: `+area()* float`. On paper they are in *italics*.

### Stereotypes: the `<<label>>` above the name

| Stereotype | Meaning | Example |
| :--- | :--- | :--- |
| `<<interface>>` | A contract with no state | `Printable` |
| `<<abstract>>` | A class you cannot create directly | `Shape` |
| `<<enumeration>>` | A fixed set of named values | `OrderStatus` |

```mermaid
classDiagram
  class OrderStatus {
    <<enumeration>>
    PLACED
    PAID
    SHIPPED
  }
  class Shape {
    <<abstract>>
    +area()* float
  }
  class Printable {
    <<interface>>
    +print() void
  }
```

### The same class in code

````carousel
```python
class BankAccount:
    _open_count = 0                      # static: one copy for the class

    def __init__(self, owner: str) -> None:
        self._owner = owner              # - owner : str
        self._balance_cents = 0          # - balanceCents : int
        BankAccount._open_count += 1

    def deposit(self, cents: int) -> None:   # + deposit(cents) void
        if cents <= 0:
            raise ValueError("deposit must be positive")
        self._balance_cents += cents

    def get_balance(self) -> int:            # + getBalance() int
        return self._balance_cents

    @staticmethod
    def open_count() -> int:                 # + openCount()$ int
        return BankAccount._open_count


a = BankAccount("Asha")
a.deposit(500)
print(a.get_balance(), BankAccount.open_count())
```

<!-- slide -->

```csharp
public class BankAccount
{
    private static int _openCount;           // static: one copy for the class
    private readonly string _owner;          // - owner : string
    private int _balanceCents;               // - balanceCents : int

    public BankAccount(string owner)
    {
        _owner = owner;
        _openCount++;
    }

    public void Deposit(int cents)           // + Deposit(cents) void
    {
        if (cents <= 0) throw new ArgumentException("deposit must be positive");
        _balanceCents += cents;
    }

    public int GetBalance() => _balanceCents; // + GetBalance() int

    public static int OpenCount() => _openCount; // + OpenCount()$ int
}
```
````

### What to leave out of a box

Leave out getters and setters, constructors, and helper methods. Show only the **2 to 4 methods** that carry the story. If a box has twelve methods, the reader sees noise.

> [!TIP]
> **Common mistake:** Writing `getName()` and `setName()` in every box. A reader assumes they exist. Spend the space on behaviour: `deposit()`, `checkout()`, `assign()`.


## 3. Class vs object

A **class** is a blueprint. An **object** (also called an *instance*) is one real thing built from it.

| | Class | Object |
| :--- | :--- | :--- |
| Real-world | The idea of "a book" | *This* copy of *Dune* on shelf 4 |
| Exists | In your source code | In memory, while the program runs |
| Has | Attribute **names and types** | Attribute **values** |
| Count | One | Many |

### The class diagram

```mermaid
classDiagram
  class Book {
    -String title
    -String author
    +describe() String
  }
```

### The object diagram

UML also has an **object diagram**: a snapshot at one moment. Each box is titled `name : Class` and shows **values**, not types.

```mermaid
classDiagram
  direction LR
  class book1["book1 : Book"] {
    title = Dune
    author = Herbert
  }
  class book2["book2 : Book"] {
    title = Emma
    author = Austen
  }
```

Mermaid has no special object diagram, so we borrow a class box and use a label. The same snapshot in plain text works everywhere:

```text
+---------------------+     +---------------------+
| book1 : Book        |     | book2 : Book        |
| title  = "Dune"     |     | title  = "Emma"     |
| author = "Herbert"  |     | author = "Austen"   |
+---------------------+     +---------------------+
```

In an interview, a small object diagram is the best way to explain *what the code builds at runtime* ("Here is one order with two lines").

````carousel
```python
class Book:
    def __init__(self, title: str, author: str) -> None:
        self._title = title
        self._author = author

    def describe(self) -> str:
        return f"{self._title} by {self._author}"


book1 = Book("Dune", "Herbert")   # object 1: book1 : Book
book2 = Book("Emma", "Austen")    # object 2: book2 : Book
print(book1.describe())
print(book2.describe())
print(book1 is book2)             # False: two different objects
```

<!-- slide -->

```csharp
public class Book
{
    private readonly string _title;
    private readonly string _author;

    public Book(string title, string author)
    {
        _title = title;
        _author = author;
    }

    public string Describe() => $"{_title} by {_author}";
}

// var book1 = new Book("Dune", "Herbert");   // book1 : Book
// var book2 = new Book("Emma", "Austen");    // book2 : Book
// Console.WriteLine(ReferenceEquals(book1, book2)); // False
```
````

> [!TIP]
> **Common mistake:** Putting values (`title = Dune`) in a class diagram, or types (`title : String`) in an object diagram. Class diagram: types. Object diagram: values.

Practice: [UML: One Class, Two Objects](/practice/code/uml-class-and-objects/).


## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[UML: Draw a Class Box in Text](/practice/code/uml-ascii-class-box/):** name, attributes and methods in three compartments.
- **[UML: Draw an Object Box From a Live Instance](/practice/code/uml-object-box-from-instance/):** values, not types: read the instance, not the class.
- **[UML: Parse an Attribute or Method Line](/practice/code/uml-parse-member-line/):** read -balance: int and +deposit(amount: int): bool.

More practice on the same ideas:

- **[UML: One Class, Two Objects](/practice/code/uml-class-and-objects/):** draw a class and its objects.
- **[UML: Pick the Right Relationship](/practice/code/uml-choose-the-relationship/):** start reading diagrams.
- **[Class vs Instance Attributes](/practice/code/oop-class-vs-instance-attributes/):** what is shared and what is per object.
- **[UML Capstone: Library System](/practice/code/uml-library-capstone/):** a whole diagram.

For more practice, take the full quiz set [UML: class boxes and objects](/practice/quiz/uml-class-boxes-objects/) (16 questions).

## What you'd say in two minutes

> "A UML class box has three parts: the name on top, the attributes in the middle and the methods at the bottom, with `+` for public, `-` for private and `#` for protected. A class is the blueprint; an object is one instance, drawn as name colon class with real values. Many objects share one class and each has its own attribute values. A diagram shows structure, not every line of code, so I include only what the requirement needs."

## One-page cheat sheet

```text
CLASS BOX    name | attributes | methods
VISIBILITY   + public   - private   # protected
OBJECT       ann : Account   balance = 10   (name : Class, with values)
CLASS DIAG   types      -> balance : int
OBJECT DIAG  values     -> balance = 10
MANY:ONE     many objects, one class, separate attribute values
KEEP SMALL   draw what the requirement mentions, nothing more
```

## Check yourself

> [!check]
> - I can read the three compartments of a class box
> - I can use `+`, `-` and `#` for visibility
> - I can draw an object as `name : Class` with values
> - I can say what is shared by a class and what is per object
> - I can explain why a diagram shows structure, not every line of code

> [!cheatsheet] Class Boxes & Class vs. Object — Master Cheat Sheet
> ### 1. Class Box & Visibility
> - **Three Compartments:** Top = `PascalCase` name (with optional `<<interface>>`, `<<abstract>>`, `<<enumeration>>`); Middle = attributes (`visibility name : type`); Bottom = methods (`visibility name(params) return`).
> - **Visibility & Modifiers:** `+` public, `-` private, `#` protected, `~` package/internal; static members are underlined (or `$` in Mermaid) and abstract members are italicized (or `*` in Mermaid).
>
> ### 2. Class Diagram vs. Object Diagram
> - **Class Diagram:** Blueprint showing **types** (`-balanceCents : int`) and the 2–4 key behavioural methods; omit noisy getters/setters.
> - **Object Diagram:** Runtime snapshot titled `name : Class` (e.g., `book1 : Book`) showing concrete **values** (`title = "Dune"`).
>
> ### 3. Diagramming Checklist
> - [ ] Keep class boxes to 2–4 story-carrying methods; leave out trivial getters, setters, and constructors
> - [ ] Never put runtime values (`title = Dune`) in a class box or types (`String`) in an object box
> - [ ] Mark shared class-level state as static (`$` / underlined) and instance state without it
> - [ ] Draw the smallest diagram that answers the design question (6 boxes beat 60)

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Class Boxes & Objects Quiz](/practice/quiz/lld-uml-01-class-boxes-objects/).

<details>
<summary><strong>1. What are the three compartments of a UML class box from top to bottom?</strong></summary>

Top: class name (in <code>PascalCase</code>, with any stereotype above it). Middle: attributes (<code>visibility name : type</code>). Bottom: operations/methods (<code>visibility name(params) return</code>).
</details>

<details>
<summary><strong>2. What do the UML visibility symbols <code>+</code>, <code>-</code>, <code>#</code>, and <code>~</code> mean?</strong></summary>

<code>+</code> is public, <code>-</code> is private, <code>#</code> is protected, and <code>~</code> is package/internal.
</details>

<details>
<summary><strong>3. How are static and abstract members marked in UML and Mermaid?</strong></summary>

In classic UML, static members are underlined and abstract members are italicized. In Mermaid <code>classDiagram</code> syntax, static members end with <code>$</code> and abstract members end with <code>*</code>.
</details>

<details>
<summary><strong>4. What is the key difference between a class diagram and an object diagram?</strong></summary>

A class diagram models the static blueprint with attribute <strong>names and types</strong>, whereas an object diagram captures a runtime snapshot of specific instances titled <code>name : Class</code> with concrete <strong>values</strong>.
</details>

<details>
<summary><strong>5. Why should you omit trivial getters and setters from a UML class box?</strong></summary>

Readers assume basic accessors exist. Listing 12 trivial methods creates visual noise that hides the 2–4 behavioural methods that actually carry the design story.
</details>

<details>
<summary><strong>6. In the Account puzzle, why did <code>a.deposit(5)</code> change Ann's balance to 15 while Bob stayed at 0 and <code>Account.bank</code> stayed "Acme"?</strong></summary>

Instance attributes (<code>owner</code>, <code>balance</code>) live per object in each instance's <code>__dict__</code>, while <code>bank</code> is a class (static) attribute shared by all instances on <code>Account</code>.
</details>

---

## Summary

- **Class boxes** organize structure into three rows: name (with optional stereotype), attributes (`visibility name : type`), and key behavioural methods.
- **Visibility & modifiers** use `+`, `-`, `#`, `~` for access, underlining (`$`) for class-level static members, and italics (`*`) for abstract members.
- **Class vs. object** separates compile-time types (class blueprint) from runtime values (`name : Class` instance snapshots).
- **Signal over noise:** omit boilerplate getters/setters and keep diagrams focused on the few classes and methods needed to explain the requirement.

## Go deeper on the site

- [33.2 · Dependency, Association, Aggregation & Composition](../02-dependency-association-aggregation-composition/README.md): the next lecture
- [Track 33 overview](../README.md)

## Further reading

- [UML class diagrams](https://www.uml-diagrams.org/class-diagrams-overview.html)
- [Mermaid class diagrams](https://mermaid.js.org/syntax/classDiagram.html)
- [Python data model](https://docs.python.org/3/reference/datamodel.html)

## Next

**[33.2 · Dependency, Association, Aggregation & Composition](../02-dependency-association-aggregation-composition/README.md)**: the four relationships that connect boxes.
