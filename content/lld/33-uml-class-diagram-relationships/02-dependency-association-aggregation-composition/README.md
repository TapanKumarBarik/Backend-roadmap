> **Track:** [33 · UML Class Diagram Relationships](../README.md) · **Part 2 of 5**

# 33.2 · Dependency, Association, Aggregation & Composition

<!-- hero: lld -->
**Low-Level Design · Lecture 33.2 · 25 minutes** · Prerequisites: [33.1 · Class Boxes & Class vs. Object](../01-class-boxes-and-objects/README.md).

> [!sixty]
> 1. **Dependency** (dashed arrow): uses another class briefly, such as a parameter.
> 2. **Association** (line): one object holds a reference to another over time.
> 3. **Aggregation** (hollow diamond): the whole holds parts that **outlive** it.
> 4. **Composition** (filled diamond): the whole **owns** the parts; they die with it.
> 5. Test with one question: if the whole is deleted, do the parts still exist?

> [!TIP]
> **Study pack** · [UML relationships · shared guide · PDF](/notes/lld-study-pack/oop-05-uml-class-diagram-relationships.pdf)

## Roadmap

Four of the six UML relationships are about **who knows whom and who owns whom**. They look alike on paper and are easy to mix up, so this lecture gives you one question to ask for each and the code each one produces.

After this lecture you will be able to:

- draw a dependency, association, aggregation and composition
- tell them apart by lifetime and ownership
- use one deletion test to choose aggregation or composition
- map each relationship to a code shape
- pick the weakest relationship that is still true

> [!key] **Ask: if the whole is deleted, do the parts still exist?** Yes means aggregation, no means composition; a brief use is only a dependency.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Run the puzzle above, then add a `Garage` that is given its cars from outside and predict, before running, whether the cars survive `del garage`.

## A puzzle: which parts survive when the whole is deleted

A `House` creates its own rooms (composition). A `Team` holds players created elsewhere (aggregation). Each whole is deleted and the garbage collector runs. What survives?

```python
import gc
import weakref


class Room:
    pass


class House:                                   # composition: owns its rooms
    def __init__(self):
        self.rooms = [Room(), Room()]


class Player:
    pass


class Team:                                    # aggregation: holds players that live elsewhere
    def __init__(self, players):
        self.players = players


house = House()
room_ref = weakref.ref(house.rooms[0])
del house
gc.collect()
print("room after house deleted:", room_ref())

p = Player()
player_ref = weakref.ref(p)
team = Team([p])
del team
gc.collect()
print("player after team deleted:", player_ref() is p)
```

<details>
<summary>Answer</summary>

```text
room after house deleted: None
player after team deleted: True
```

The room had no other owner, so after the house is deleted the weak reference is dead (`room after house deleted: None`). The player still has an owner outside the team, so it survives (`player after team deleted: True`). That is the difference: **composition owns the lifetime of its parts, aggregation only holds them**.

</details>


## 4. Dependency: "A uses B for a moment"

| | |
| :--- | :--- |
| **Arrow** | dotted line with an open arrowhead, `A ..> B` |
| **Meaning** | A *uses* B. A does not keep B. |
| **Lifecycle question** | Does A remember B after the method ends? **No.** |
| **Real world** | A chef uses a knife while cooking. The chef does not own the knife. |
| **In code** | B is a **parameter**, a **local variable**, or a **return type** of a method of A. Never a field. |

```mermaid
classDiagram
  direction LR
  class ReportPrinter {
    +print(Report r) void
  }
  class Report {
    +title String
  }
  ReportPrinter ..> Report : uses
```

````carousel
```python
class Report:
    def __init__(self, title: str) -> None:
        self.title = title


class ReportPrinter:
    # No field holds a Report. It arrives, is used, and is forgotten.
    def print(self, report: Report) -> str:
        return f"=== {report.title} ==="


printer = ReportPrinter()
print(printer.print(Report("Sales")))
```

<!-- slide -->

```csharp
public class Report
{
    public string Title { get; }
    public Report(string title) => Title = title;
}

public class ReportPrinter
{
    // No field holds a Report. It is a parameter only.
    public string Print(Report report) => $"=== {report.Title} ===";
}
```
````

**Why it matters.** Dependencies are the cheapest coupling. A change in `Report` may break `ReportPrinter`, but the printer carries no hidden state.

> [!TIP]
> **Common mistake:** Drawing a solid line (association) when the class only takes the other as a parameter. Rule: *no field, no association.* Practice: [UML: Dependency](/practice/code/uml-dependency-report-printer/).


## 5. Association: "A knows B"

| | |
| :--- | :--- |
| **Arrow** | solid line, `A --> B` (one way) or `A -- B` (two ways) |
| **Meaning** | A **keeps a reference** to B and can use it later. |
| **Lifecycle question** | Does B live on its own, independent of A? **Yes.** |
| **Real world** | A student is enrolled in courses. A course has students. Neither owns the other. |
| **In code** | B is a **field** of A (or a list of B). |

### One-way (uni-directional) and two-way (bi-directional)

- `Student --> Course`: a student knows its courses. A course does not know its students.
- `Student "*" -- "*" Course`: both know each other. This costs more: you must keep both sides in sync.

**Default to one way.** Add the second direction only when you really need to navigate it.

### Roles, labels and multiplicity

A **label** on the line names the relationship (`enrolled in`). A **role** names the end (`students`, `courses`). **Multiplicity** says how many (section 10).

```mermaid
classDiagram
  direction LR
  class Student {
    -String name
    +enroll(Course c) void
  }
  class Course {
    -String title
  }
  Student "*" --> "0..*" Course : enrolled in
```

````carousel
```python
class Course:
    def __init__(self, title: str) -> None:
        self.title = title


class Student:
    def __init__(self, name: str) -> None:
        self.name = name
        self._courses: list[Course] = []        # the association: a field

    def enroll(self, course: Course) -> None:
        self._courses.append(course)

    def course_titles(self) -> list[str]:
        return [c.title for c in self._courses]


python = Course("Python")                # created OUTSIDE the student
amy = Student("Amy")
amy.enroll(python)
print(amy.course_titles())               # ['Python']
del amy                                  # the student is gone...
print(python.title)                      # ...the course lives on
```

<!-- slide -->

```csharp
public class Course
{
    public string Title { get; }
    public Course(string title) => Title = title;
}

public class Student
{
    public string Name { get; }
    private readonly List<Course> _courses = new();   // the association

    public Student(string name) => Name = name;

    public void Enroll(Course course) => _courses.Add(course);

    public IReadOnlyList<string> CourseTitles() =>
        _courses.Select(c => c.Title).ToList();
}
```
````

The signature of association: **B is created outside A and handed in.**

### Association class: when the link has its own data

Sometimes the *relationship* carries data. A student's **grade** belongs to neither the student nor the course. It belongs to the *pair*. Make the link its own class, called an **association class**, and connect it with a dotted line to the association.

```mermaid
classDiagram
  direction LR
  class Student
  class Course
  class Enrollment {
    -int grade
    -String date
  }
  Student "1" --> "0..*" Enrollment
  Enrollment "0..*" --> "1" Course
```

(Mermaid draws it as a middle class with two lines. On paper, the box hangs off the middle of one line by a dashed line.)

````carousel
```python
from dataclasses import dataclass


@dataclass
class Course:
    title: str


@dataclass
class Student:
    name: str


@dataclass
class Enrollment:           # the association class: the grade lives here
    student: Student
    course: Course
    grade: int | None = None


e = Enrollment(Student("Amy"), Course("Python"))
e.grade = 90
print(e.student.name, e.course.title, e.grade)
```

<!-- slide -->

```csharp
public record Course(string Title);
public record Student(string Name);

public class Enrollment               // the association class
{
    public Student Student { get; }
    public Course Course { get; }
    public int? Grade { get; set; }

    public Enrollment(Student student, Course course)
    {
        Student = student;
        Course = course;
    }
}
```
````

> [!TIP]
> **Common mistake:** Drawing every connection as a plain line, with no arrowhead and no multiplicity. An unlabelled `A -- B` could mean any of six things. Practice: [UML: Association](/practice/code/uml-association-students-courses/).


## 6. Aggregation: "A has B, but B can live without A"

| | |
| :--- | :--- |
| **Arrow** | line with a **hollow diamond** at the whole, `Whole o-- Part` |
| **Meaning** | A **whole-part** relation. The whole *gathers* parts. |
| **Lifecycle question** | If the whole is destroyed, do the parts survive? **Yes.** |
| **Real world** | A team has players. The team is disbanded, the players still exist and can join another team. |
| **In code** | Parts are **created outside** and **passed in**. The whole holds them in a list. |

```mermaid
classDiagram
  direction LR
  class Team {
    -String name
    +addPlayer(Player p) void
  }
  class Player {
    -String name
  }
  Team "1" o-- "0..*" Player : has
```

````carousel
```python
class Player:
    def __init__(self, name: str) -> None:
        self.name = name


class Team:
    def __init__(self, name: str) -> None:
        self.name = name
        self._players: list[Player] = []

    def add_player(self, player: Player) -> None:   # part arrives from outside
        self._players.append(player)

    def roster(self) -> list[str]:
        return [p.name for p in self._players]


ravi = Player("Ravi")
red = Team("Red")
red.add_player(ravi)
blue = Team("Blue")
blue.add_player(ravi)       # the same player can join another team
del red                     # disband Red...
print(ravi.name, blue.roster())   # ...Ravi still exists
```

<!-- slide -->

```csharp
public class Player
{
    public string Name { get; }
    public Player(string name) => Name = name;
}

public class Team
{
    public string Name { get; }
    private readonly List<Player> _players = new();

    public Team(string name) => Name = name;

    // The part arrives from outside. The team did not create it.
    public void AddPlayer(Player player) => _players.Add(player);

    public IReadOnlyList<string> Roster() =>
        _players.Select(p => p.Name).ToList();
}
```
````

**Honest note.** In code, aggregation and plain association look **the same** (a field holding a reference). The diamond is a *design statement*: "these are parts of a whole". Many teams skip it. UML 2 itself says its meaning is vague. But interviewers love asking, so know it.

> [!TIP]
> **Common mistake:** Using the hollow diamond for every "has a" relation "just in case". If you cannot name the whole and its parts, it is plain association. Practice: [UML: Aggregation](/practice/code/uml-aggregation-team-players/).


## 7. Composition: "A owns B, and B dies with A"

| | |
| :--- | :--- |
| **Arrow** | line with a **filled diamond** at the whole, `Whole *-- Part` |
| **Meaning** | A **owns** B. B has no life apart from A. |
| **Lifecycle question** | If the whole is destroyed, do the parts go too? **Yes.** |
| **Real world** | A house has rooms. Destroy the house and the rooms are gone. |
| **In code** | The whole **creates** its parts in its own constructor. Nobody else holds them. |

```mermaid
classDiagram
  direction LR
  class House {
    -String address
    +roomNames() String[]
  }
  class Room {
    -String name
  }
  House "1" *-- "1..*" Room : owns
```

````carousel
```python
class Room:
    def __init__(self, name: str) -> None:
        self.name = name


class House:
    def __init__(self, address: str, room_names: list[str]) -> None:
        self.address = address
        # The house CREATES its rooms. Callers pass names, not Room objects.
        self._rooms = [Room(n) for n in room_names]

    def room_names(self) -> list[str]:
        return [r.name for r in self._rooms]


h = House("12 Park Road", ["Kitchen", "Bedroom"])
print(h.room_names())
```

<!-- slide -->

```csharp
public class Room
{
    public string Name { get; }
    public Room(string name) => Name = name;
}

public class House
{
    public string Address { get; }
    private readonly List<Room> _rooms;

    public House(string address, IEnumerable<string> roomNames)
    {
        Address = address;
        // The house CREATES its rooms. Callers pass names, not Room objects.
        _rooms = roomNames.Select(n => new Room(n)).ToList();
    }

    public IReadOnlyList<string> RoomNames() =>
        _rooms.Select(r => r.Name).ToList();
}
```
````

### The tell-tale signs of composition in code

1. The part is created with `new` / a constructor call **inside** the whole.
2. The part is **not** passed in by callers and **not** handed out for others to keep.
3. A part belongs to exactly **one** whole (multiplicity `1` on the diamond side).

> [!TIP]
> **Common mistake:** Using composition when the part is passed in from outside. `Airplane *-- Engine` is wrong if engines are swapped between planes. Also: drawing everything as composition, because it "feels strong". Practice: [UML: Composition](/practice/code/uml-composition-house-rooms/).


## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[UML: Read the Relationships Out of Python Source](/practice/code/uml-relationships-from-source/):** classify composition, aggregation, association, dependency and inheritance with ast.
- **[UML: List Every Dependency Cycle](/practice/code/uml-find-dependency-cycles/):** every elementary cycle of a class dependency graph, once each.
- **[UML: What Survives When a Whole Is Deleted?](/practice/code/uml-cascade-delete-survivors/):** cascade a delete through composition only.

More practice on the same ideas:

- **[UML Composition: House and Rooms](/practice/code/uml-composition-house-rooms/):** parts that die with the whole.
- **[UML Aggregation: Team and Players](/practice/code/uml-aggregation-team-players/):** parts that outlive the whole.
- **[UML Association: Students and Courses](/practice/code/uml-association-students-courses/):** objects that know each other.
- **[UML Dependency: Report and Printer](/practice/code/uml-dependency-report-printer/):** a short-lived use.

For more practice, take the full quiz set [UML: dependency, association, aggregation and composition](/practice/quiz/uml-dependency-association-aggregation-composition/) (16 questions).

## What you'd say in two minutes

> "I draw the weakest line that is true. If a class only takes another as a parameter, that is a dependency, a dotted arrow. If it keeps a reference in a field, that is an association. If the reference is a part of a whole and the part can live on its own, like players in a team, that is aggregation, a hollow diamond. If the whole creates the part and the part dies with it, like rooms in a house, that is composition, a filled diamond. In code, composition means the whole does `new Part()` and aggregation means the parts are passed in."

## One-page cheat sheet

```text
DEPENDENCY   A ..> B    uses B briefly (parameter, local)
ASSOCIATION  A --> B    holds a reference in a field
AGGREGATION  A o-- B    whole has parts; parts outlive the whole
COMPOSITION  A *-- B    whole owns parts; they die with it
TEST         delete the whole: do the parts still exist?
CODE         composition = created inside; aggregation = passed in
RULE         draw the weakest line that is still true
```

## Check yourself

> [!check]
> - I can draw a dependency, association, aggregation and composition
> - I can tell them apart by lifetime and ownership
> - I can use one deletion test to choose aggregation or composition
> - I can map each relationship to a code shape
> - I can pick the weakest relationship that is still true

> [!cheatsheet] Dependency, Association, Aggregation & Composition — Master Cheat Sheet
> ### 1. The Four Relationships
> - **Dependency (`A ..> B`):** Brief use (parameter, local variable, or return type); no field stored.
> - **Association (`A --> B`):** Long-lived reference stored in a field; both objects have independent lifetimes.
> - **Aggregation (`A o-- B`):** Whole–part where parts are passed in from outside and **outlive** the whole (e.g., `Team` and `Player`).
> - **Composition (`A *-- B`):** Whole–part where the whole **creates and owns** its parts; parts die with the whole (e.g., `House` and `Room`).
>
> ### 2. Association Class & Direction
> - **Association Class:** Promote a link to its own class (e.g., `Enrollment` with `grade`) when the relationship itself holds data.
> - **Direction:** Default to uni-directional (`-->`); bi-directional (`--`) doubles sync complexity.
>
> ### 3. Design & Interview Checklist
> - [ ] Run the deletion test: "If the whole is deleted, do the parts survive?" (Yes = aggregation, No = composition)
> - [ ] Check code shape: `new Part()` inside constructor = composition; `Part` passed in = aggregation/association; parameter only = dependency
> - [ ] Always draw the **weakest** relationship that is still true

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Dependency, Association, Aggregation & Composition Quiz](/practice/quiz/lld-uml-02-dependency-composition/).

<details>
<summary><strong>1. When should you draw a dependency (<code>A ..&gt; B</code>) instead of an association (<code>A --&gt; B</code>)?</strong></summary>

Draw a dependency when <code>A</code> only uses <code>B</code> briefly as a method parameter, local variable, or return type and does not store <code>B</code> in a field.
</details>

<details>
<summary><strong>2. What is the single deletion test that separates aggregation from composition?</strong></summary>

Ask: "If the whole is deleted, do the parts still exist?" If yes (like <code>Player</code>s when a <code>Team</code> disbands), it is <strong>aggregation</strong> (<code>o--</code>). If no (like <code>Room</code>s when a <code>House</code> is destroyed), it is <strong>composition</strong> (<code>*--</code>).
</details>

<details>
<summary><strong>3. How can you spot composition versus aggregation in code?</strong></summary>

In composition, the whole instantiates its parts internally (e.g., <code>self._rooms = [Room(n) for n in room_names]</code>) and no outside owner holds them. In aggregation, parts are created outside and passed in via the constructor or an <code>add</code> method.
</details>

<details>
<summary><strong>4. Why should you default to uni-directional associations instead of bi-directional ones?</strong></summary>

Bi-directional associations require keeping references on both sides in sync whenever a link is added or removed. Uni-directional associations avoid that coupling unless navigation in both directions is truly needed.
</details>

<details>
<summary><strong>5. When do you introduce an association class like <code>Enrollment</code>?</strong></summary>

When the relationship itself carries attributes (such as <code>grade</code> or <code>date</code>) that belong to neither <code>Student</code> nor <code>Course</code> alone, but to the specific pair.
</details>

<details>
<summary><strong>6. Why is <code>Airplane *-- Engine</code> usually wrong in a maintenance or repair-shop model?</strong></summary>

If engines can be removed, repaired, and swapped between planes, an engine has an independent lifetime and can move across wholes—making it aggregation (or association), not composition.
</details>

---

## Summary

- **Dependency (`..>`)** is the weakest link: a class uses another temporarily via a parameter, local variable, or return type without keeping a field.
- **Association (`-->`)** means one object keeps a reference to another in a field, with independent lifecycles and optional association classes for link-specific data.
- **Aggregation (`o--`)** represents a shared whole–part where parts are passed in from outside and survive if the whole is destroyed.
- **Composition (`*--`)** represents exclusive ownership where the whole creates its parts and their lifecycles end together.

## Go deeper on the site

- [33.1 · Class Boxes & Class vs. Object](../01-class-boxes-and-objects/README.md): the previous lecture
- [33.3 · Inheritance, Realization & Multiplicity](../03-inheritance-realization-and-multiplicity/README.md): the next lecture
- [Track 33 overview](../README.md)

## Further reading

- [Association, aggregation and composition](https://www.uml-diagrams.org/association.html)
- [Mermaid class diagrams](https://mermaid.js.org/syntax/classDiagram.html)
- [UML Distilled (Martin Fowler)](https://martinfowler.com/books/umlDistilled.html)

## Next

**[33.3 · Inheritance, Realization & Multiplicity](../03-inheritance-realization-and-multiplicity/README.md)**: inheritance, realization and multiplicity.
