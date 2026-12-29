> **Track:** [31 · OOP Pillar 3: Inheritance](../README.md) · **Part 1 of 4**

# 31.1 · Lookup, Constructors & Overriding

<!-- hero: lld -->
**Low-Level Design · Lecture 31.1 · 30 minutes** · Prerequisites: [30.4 · Practice, Pluggable Exporter & Interview Q&A](../../30-oop-pillar-2-abstraction/04-practice-mini-project-and-interview/README.md).

> [!sixty]
> 1. Python looks up an attribute on the object, then each class in the **MRO** order.
> 2. A child class that defines `__init__` must call `super().__init__()` or the parent setup never runs.
> 3. An override replaces the parent method; `super().method()` extends it instead.
> 4. Setting a name on an instance shadows the class value for that instance only.
> 5. `Child.__mro__` shows the exact lookup order.

> [!TIP]
> **Study pack** · [Inheritance · shared guide · PDF](/notes/lld-study-pack/oop-03-inheritance.pdf)

## Roadmap

Inheritance is easy to write and easy to get subtly wrong. This lecture is about the three mechanics that explain almost every surprise: **how Python looks a name up**, **why a child must call the parent constructor**, and **what an override really replaces**.

After this lecture you will be able to:

- say in what order Python looks for an attribute
- call `super().__init__()` so the parent setup runs
- tell overriding from extending with `super()`
- read `__mro__` to see the lookup order
- use `isinstance` and `issubclass` instead of comparing types

> [!key] **Lookup walks the MRO; `super()` means the next class in it.** A child that skips `super().__init__()` silently loses the parent setup.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Run the puzzle above, then print `Child.__mro__` and add a third class between `Child` and `Base`.

## A puzzle: the parent setup that never ran

A child forgets to call `super().__init__()`. It prints values from class and instance, then shadows `kind` on one instance. What shows up?

```python
class Base:
    kind = "base"

    def __init__(self):
        self.base_ready = True

    def hello(self):
        return "base hello"


class Child(Base):
    kind = "child"

    def __init__(self):
        self.child_ready = True            # forgot super().__init__()

    def hello(self):
        return "child hello > " + super().hello()


c = Child()
print(c.kind, Base.kind, c.hello())
print(hasattr(c, "base_ready"), hasattr(c, "child_ready"))
c.kind = "instance"
print(c.kind, Child.kind)
print([k.__name__ for k in Child.__mro__])
```

<details>
<summary>Answer</summary>

```text
child base child hello > base hello
False True
instance child
['Child', 'Base', 'object']
```

The child reports `child` for `kind` while `Base.kind` is still `base`, and `hello()` joins both messages through `super()`. Because `__init__` skipped the parent, `base_ready` was never set (`False True`). Setting `c.kind = "instance"` changes only that object (`instance child`). The lookup order is `['Child', 'Base', 'object']`.

</details>


## Where this lecture fits

Here is the path through this chapter. Each step builds on the one before it.

1. **Concept:** what inheritance is, and why it exists (reuse and subtyping).
2. **Vocabulary and shapes:** parent and child, and the five shapes of a hierarchy.
3. **Mechanics:** how Python finds an attribute, how constructors chain, what `super()` really does.
4. **Multiple inheritance:** the diamond problem, C3 linearisation worked by hand, mixins, and how C# does it differently.
5. **Design:** abstract bases, the Liskov Substitution Principle, the fragile base class, and composition over inheritance.
6. **Practice:** a worked walkthrough, exercises, a mini project and interview questions.

**Part 1: Core Mechanics**

```mermaid
flowchart LR
  A["Concept"] --> B["Terms and shapes"] --> C["Lookup, __init__, super()"]
```

**Part 2: Advanced & Practice**

```mermaid
flowchart TD
  D["Multiple inheritance & MRO"] --> E["LSP, fragile base, composition"] --> F["Practice, project, interview"]
```


## 2. The concept

> [!key]
> **Inheritance** is a relationship where a new class (the **child**) is defined in terms of an existing class (the **parent**). The child gets the parent's attributes and methods for free, may add new ones, and may **override** old ones. Because a child *is a* parent, you can pass a child anywhere a parent is expected. That second part is called **subtyping**, and it matters more than the code reuse.

Inheritance gives you two different things. Keep them apart in your head.

| Benefit | Plain meaning | Example |
| :--- | :--- | :--- |
| **Code reuse** | Write `name` and `greet()` once in `Person`. `Student` gets them. | No copy and paste. |
| **Subtyping** | A `Student` can be used wherever a `Person` is expected. | `def welcome(p: Person)` accepts a `Student`. |

Code reuse is the weaker reason. You can get reuse with composition. Subtyping is the strong reason, because it lets one function work with many kinds of objects. That is the bridge to the next pillar, polymorphism.

### The is-a test

Say the sentence out loud: "A Student **is a** Person." True. "A Car **is an** Engine." False, a Car **has an** Engine. If the sentence sounds wrong, you want composition.

But a true sentence is not enough. "A Square is a Rectangle" is true in maths and still gives bad code. We will see why in the Liskov section.


## 3. Terms and the five shapes

Parent, base class and superclass mean the same thing. So do child, derived class and subclass. To **override** is to replace a parent method; to **extend** is to add something new.

### The five shapes

**1. Single inheritance.** One child, one parent.

**2. Multilevel.** A chain: grandparent, parent, child.

**3. Hierarchical.** One parent, many children.

**4. Multiple.** One child, several parents. Python allows it. C# does not for classes (it allows several interfaces).

**5. Hybrid.** A mix of the shapes above, often with a diamond inside.

```mermaid
classDiagram
  direction TB
  %% single
  class Animal
  class Dog
  Animal <|-- Dog
  %% multilevel
  class Vehicle
  class Car
  class SportsCar
  Vehicle <|-- Car
  Car <|-- SportsCar
  %% hierarchical
  class Shape
  class Circle
  class Square
  class Triangle
  Shape <|-- Circle
  Shape <|-- Square
  Shape <|-- Triangle
```

```mermaid
classDiagram
  direction TB
  %% multiple
  class Flyer
  class Swimmer
  class Duck
  Flyer <|-- Duck
  Swimmer <|-- Duck
  %% hybrid (diamond)
  class Device
  class Scanner
  class Printer
  class AllInOne
  Device <|-- Scanner
  Device <|-- Printer
  Scanner <|-- AllInOne
  Printer <|-- AllInOne
```

The arrow with a hollow triangle points from the child **to the parent**. Read it as "is a".

````carousel
```python
class Animal:                       # 1. single
    def eat(self): return "eating"
class Dog(Animal):
    def bark(self): return "woof"

class Vehicle: pass                 # 2. multilevel
class Car(Vehicle): pass
class SportsCar(Car): pass

class Shape: pass                   # 3. hierarchical
class Circle(Shape): pass
class Square(Shape): pass

class Flyer:                        # 4. multiple
    def fly(self): return "flying"
class Swimmer:
    def swim(self): return "swimming"
class Duck(Flyer, Swimmer): pass

class Device: pass                  # 5. hybrid (a diamond, see section 9)
class Scanner(Device): pass
class Printer(Device): pass
class AllInOne(Scanner, Printer): pass

print(Dog().eat(), Duck().swim())   # eating swimming
print([c.__name__ for c in SportsCar.__mro__])
# ['SportsCar', 'Car', 'Vehicle', 'object']
```

<!-- slide -->

```csharp
public class Animal { public string Eat() => "eating"; }      // 1. single
public class Dog : Animal { public string Bark() => "woof"; }

public class Vehicle { }                                       // 2. multilevel
public class Car : Vehicle { }
public class SportsCar : Car { }

public class Shape { }                                         // 3. hierarchical
public class Circle : Shape { }

public interface IFlyer { string Fly(); }                      // 4. "multiple":
public interface ISwimmer { string Swim(); }                   // interfaces only
public class Duck : IFlyer, ISwimmer
{
    public string Fly() => "flying";
    public string Swim() => "swimming";
}
```
````


## 4. The simplest example: Person, Student, Teacher

Both a student and a teacher have a name and an age, and both can introduce themselves. Instead of writing that twice, put it in `Person`.

```mermaid
classDiagram
  class Person {
    +str name
    +int age
    +introduce() str
  }
  class Student {
    +str school
    +study() str
  }
  class Teacher {
    +str subject
    +teach() str
  }
  Person <|-- Student
  Person <|-- Teacher
```

````carousel
```python
class Person:
    def __init__(self, name, age):
        self.name = name
        self.age = age

    def introduce(self):
        return f"Hi, I am {self.name}, {self.age} years old."


class Student(Person):
    def __init__(self, name, age, school):
        super().__init__(name, age)   # let Person set name and age
        self.school = school

    def study(self):
        return f"{self.name} studies at {self.school}."


class Teacher(Person):
    def __init__(self, name, age, subject):
        super().__init__(name, age)
        self.subject = subject

    def teach(self):
        return f"{self.name} teaches {self.subject}."


s = Student("Asha", 16, "Green High")
t = Teacher("Mr Rao", 40, "Maths")
print(s.introduce())   # Hi, I am Asha, 16 years old.
print(s.study())       # Asha studies at Green High.
print(t.introduce())   # Hi, I am Mr Rao, 40 years old.
print(t.teach())       # Mr Rao teaches Maths.
```

<!-- slide -->

```csharp
public class Person
{
    public string Name { get; }
    public int Age { get; }

    public Person(string name, int age)
    {
        Name = name;
        Age = age;
    }

    public string Introduce() => $"Hi, I am {Name}, {Age} years old.";
}

public class Student : Person
{
    public string School { get; }

    public Student(string name, int age, string school)
        : base(name, age)            // call the parent constructor
    {
        School = school;
    }

    public string Study() => $"{Name} studies at {School}.";
}

public class Teacher : Person
{
    public string Subject { get; }

    public Teacher(string name, int age, string subject)
        : base(name, age)
    {
        Subject = subject;
    }

    public string Teach() => $"{Name} teaches {Subject}.";
}
```
````

`Student` has `introduce()` even though it never wrote it. That is inheritance doing its first job.


## 5. How lookup works

When you write `obj.thing`, Python searches in a fixed order and stops at the first hit:

1. The **instance** itself (`obj.__dict__`).
2. The object's **class**.
3. The class's **parents**, in the order of the **MRO** (Method Resolution Order, section 9).

If nothing is found you get `AttributeError`.

```mermaid
flowchart TD
  Q["obj.thing"] --> I(["in the instance?"])
  I -->|yes| R["use it"]
  I -->|no| C(["in the class?"])
  C -->|yes| R
  C -->|no| P(["in next MRO parent?"])
  P -->|yes| R
  P -->|"no more parents"| E["AttributeError"]
```

```python
class Base:
    colour = "grey"              # class attribute
    def hello(self):
        return "hello from Base"

class Child(Base):
    def hello(self):             # found in Child first
        return "hello from Child"

c = Child()
print(c.colour)    # grey  (found on Base)
c.colour = "red"   # creates an INSTANCE attribute only
print(Child.colour, Base.colour)  # grey grey  (class untouched)
print(c.hello(), "|", Base.hello(c))  # hello from Child | hello from Base
```

In C# the child's version runs through a parent variable only if the parent method is `virtual` and the child method is `override`.

Two things beginners miss. Assigning `c.colour = "red"` never changes the parent. And C# only calls the child's version through a parent variable if the method is `virtual` in the parent and `override` in the child.


## 6. Constructors and `super().__init__`

An object must be built from the top down. The parent part has to exist before the child part is added. If the child defines `__init__` and does not call the parent's, the parent part is never set up.

````carousel
```python
class Animal:
    def __init__(self, name):
        print("Animal init")
        self.name = name

class Dog(Animal):
    def __init__(self, name, breed):
        print("Dog init starts")
        super().__init__(name)      # forget this and self.name is missing
        self.breed = breed
        print("Dog init ends")

class Broken(Animal):
    def __init__(self):
        pass                         # parent never called

d = Dog("Rex", "lab")
# Animal init  (printed between the two Dog lines)
print(d.name, d.breed)   # Rex lab

b = Broken()
try:
    print(b.name)
except AttributeError as e:
    print("AttributeError:", e)
```

<!-- slide -->

```csharp
public class Animal
{
    public string Name { get; }
    public Animal(string name)
    {
        Console.WriteLine("Animal ctor");
        Name = name;
    }
}

public class Dog : Animal
{
    public string Breed { get; }

    // : base(name) runs the parent constructor FIRST,
    // then the body of this constructor.
    public Dog(string name, string breed) : base(name)
    {
        Breed = breed;
        Console.WriteLine("Dog ctor");
    }
}
// Order: Animal ctor, then Dog ctor.
// If the parent has no parameterless constructor, you MUST write : base(...).
```
````

**Constructor order in C#:** field initialisers of the child, then the parent constructor, then the child constructor body. **In Python** you decide the order by where you put `super().__init__()`. Usually call it first.

A common trap: a parent constructor that calls an overridable method. The child's override runs before the child's own fields exist. Avoid calling overridable methods from constructors, in both languages.


## 7. Overriding, extending, and `super()`

There are two ways to change a parent method.

- **Replace:** write a new body and ignore the parent's.
- **Extend:** call `super().method()` and add to the result.

````carousel
```python
class Employee:
    def __init__(self, name, salary):
        self.name = name
        self.salary = salary

    def pay(self):
        return self.salary

    def describe(self):
        return f"{self.name} earns {self.pay()}"


class Manager(Employee):
    def __init__(self, name, salary, bonus):
        super().__init__(name, salary)
        self._bonus = bonus          # leading _ means "internal, hands off"

    def pay(self):                   # EXTEND: reuse parent, add to it
        return super().pay() + self._bonus

    # describe() is NOT overridden, but it calls self.pay(),
    # so it picks up the Manager version automatically.


m = Manager("Ira", 1000, 250)
print(m.describe())   # Ira earns 1250
```

<!-- slide -->

```csharp
public class Employee
{
    public string Name { get; }
    protected decimal Salary { get; }          // visible to children

    public Employee(string name, decimal salary)
    {
        Name = name;
        Salary = salary;
    }

    public virtual decimal Pay() => Salary;
    public string Describe() => $"{Name} earns {Pay()}";
}

public class Manager : Employee
{
    private readonly decimal _bonus;

    public Manager(string name, decimal salary, decimal bonus)
        : base(name, salary)
    {
        _bonus = bonus;
    }

    public override decimal Pay() => base.Pay() + _bonus;   // extend
}
```
````

### Protected by convention

C# has `protected`: visible inside the class and its children. Python has no enforcement, only conventions:

| Python | Meaning |
| :--- | :--- |
| `name` | public |
| `_name` | "protected": for this class and its children, please do not touch from outside |
| `__name` | name-mangled to `_ClassName__name` so a child cannot clash by accident |

Prefer `_name`. Double underscore is for rare cases and surprises people.

### How `super()` really works

`super()` does **not** mean "my parent". It means "the **next class after me** in the MRO of the object's real type". For single inheritance these are the same thing. For multiple inheritance they are not, and that difference is what makes mixins work (section 10).


## 8. `isinstance`, `issubclass`, `object` and `__mro__`

````carousel
```python
class Person: pass
class Student(Person): pass

s = Student()
print(isinstance(s, Student))      # True
print(isinstance(s, Person))       # True   (a Student IS a Person)
print(type(s) is Person)           # False  (exact type check)
print(issubclass(Student, Person)) # True
print(issubclass(Person, Student)) # False
print(isinstance(s, object))       # True   (everything is)
print(Student.__mro__)
# (<class '__main__.Student'>, <class '__main__.Person'>, <class 'object'>)
print(Student.__bases__)           # (<class '__main__.Person'>,)
```

<!-- slide -->

```csharp
public class Person { }
public class Student : Person { }

var s = new Student();
bool a = s is Student;            // true
bool b = s is Person;             // true
bool c = s.GetType() == typeof(Person);        // false (exact type)
bool d = typeof(Person).IsAssignableFrom(typeof(Student)); // true
bool e = s is object;             // true
Person p = s;                     // upcast, always safe
// Student again = (Student)p;    // downcast, can throw InvalidCastException
```
````

Every class in Python 3 inherits from `object`, and every type in C# derives from `System.Object`. That is where `__str__`, `__eq__` and `__repr__` (Python) and `ToString()`, `Equals()` and `GetHashCode()` (C#) come from.

Prefer `isinstance` to `type(x) is ...` because it respects subclasses. And if you find yourself writing long `isinstance` ladders, that is a sign polymorphism is missing (next pillar).


## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Inheritance: Trace Where an Attribute Is Found](/practice/code/inheritance-attribute-lookup-trace/):** follow the lookup order: instance, then each class in the MRO.
- **[Inheritance: A Constructor Chain That Validates Parent First](/practice/code/inheritance-vehicle-constructor-chain/):** `super().__init__` first, then check your own arguments.
- **[Inheritance: Which Methods Does a Class Override?](/practice/code/inheritance-override-map/):** read a hierarchy and list what each class overrides.

More practice on the same ideas:

- **[Multilevel Inheritance](/practice/code/oop-multilevel-inheritance/):** a chain of constructors and methods.
- **[Vehicle Hierarchy with super()](/practice/code/oop-vehicle-super/):** extend the parent with super().
- **[Multiple Inheritance and MRO](/practice/code/oop-multiple-inheritance-mro/):** read the lookup order.
- **[Employees and Payroll](/practice/code/oop-employee-payroll/):** override one method in subclasses.

For more practice, take the full quiz set [OOP pillar 3: lookup, constructors and overriding](/practice/quiz/oop-inheritance-lookup-constructors/) (16 questions).


## What you'd say in two minutes

> "Inheritance lets a child class build on a parent: it gets the parent's attributes and methods, adds its own and overrides what it needs. When I read an attribute Python looks on the instance, then on the class, then on each parent in MRO order. If the child defines `__init__` I call `super().__init__()` first, otherwise the parent's setup never runs and its attributes are missing. An override replaces the parent method; calling `super().method()` inside it extends the parent instead of throwing it away."

## One-page cheat sheet

```text
LOOKUP     instance -> class -> parents in Child.__mro__ order -> object
INIT       child __init__ must call super().__init__() or parent state is missing
OVERRIDE   same name in child replaces the parent method
EXTEND     super().method() inside the override keeps the parent behaviour
SHADOW     obj.x = 1 hides the class value x for that object only
TYPES      isinstance(c, Base) is True for a Child; type(c) is Base is not
ROOT       every class ends in object
```

## Quiz

1. **In what order does Python search for `obj.attr`?**
   <details><summary>Show Answer</summary>First on the **instance** (`obj.__dict__`), then on its **class**, then along **`type(obj).__mro__`** up to `object`.</details>
2. **What breaks if a child defines `__init__` without calling `super().__init__()`?**
   <details><summary>Show Answer</summary>The parent's `__init__` never runs, so attributes initialized by the parent are missing and fail with `AttributeError` later.</details>
3. **How do overriding and extending a method differ?**
   <details><summary>Show Answer</summary>**Overriding** replaces the parent method completely; **extending** calls `super().method()` inside the override to preserve parent behaviour and add to it.</details>
4. **What is the difference between `isinstance(s, Person)` and `type(s) is Person`?**
   <details><summary>Show Answer</summary>`isinstance` returns `True` for `Person` and any subclass like `Student`; `type(s) is Person` is `True` only for an exact `Person` instance.</details>
5. **What does `super()` actually point to in Python?**
   <details><summary>Show Answer</summary>The **next class in `type(self).__mro__`** after the current class—not necessarily the direct syntactic parent.</details>
6. **How do Python and C# differ on allowing method overrides?**
   <details><summary>Show Answer</summary>In Python, any method can be overridden automatically. In C#, the base method must be marked `virtual` or `abstract`, and the child must use `override`.</details>

For more practice, take the full quiz set [LLD: Lookup, Constructors & Overriding](/practice/quiz/lld-core-31-01-lookup-constructors/) (16 questions).

> [!cheatsheet] Lookup, Constructors & Overriding — Master Cheat Sheet
> ### 1. Lookup & MRO
> - **Search Order:** `instance -> class -> parents in Class.__mro__ -> object`.
> - **Shadowing:** Assigning `obj.x = 1` creates an instance attribute that hides class attribute `x` for `obj` only.
> - **Inspecting MRO:** Check `Class.__mro__` to see the exact lookup chain.
>
> ### 2. Constructors & Overrides
> - **Always Chain `__init__`:** Call `super().__init__(...)` in any child `__init__` (C#: `: base(...)`).
> - **Override vs. Extend:** Redefine to replace; call `super().method()` inside the override to extend.
> - **C# Keywords:** Base marks `virtual`/`abstract`; child marks `override`.
>
> ### 3. Type Checks Checklist
> - [ ] Use `isinstance(obj, Base)` rather than `type(obj) is Base`
> - [ ] Always call `super().__init__(...)` instead of hardcoding `Parent.__init__(self, ...)`
> - [ ] Verify every Python class ends at `object` in `__mro__`
> - [ ] Keep inheritance hierarchies shallow (1–2 levels) for true "is-a" relationships

## Check yourself

> [!check]
> - I can say in what order Python looks for an attribute
> - I can call `super().__init__()` so the parent setup runs
> - I can tell overriding from extending with `super()`
> - I can read `__mro__` to see the lookup order
> - I can use `isinstance` and `issubclass` instead of comparing types

## Go deeper on the site

- [31.2 · Diamond Problem, Mixins & C# Inheritance](../02-diamond-mixins-and-csharp-inheritance/README.md): the next lecture
- [Track 31 overview](../README.md)

## Further reading

- [Python docs: `super()`](https://docs.python.org/3/library/functions.html#super)
- [Python tutorial: Inheritance](https://docs.python.org/3/tutorial/classes.html#inheritance)
- [The Python 2.3 Method Resolution Order](https://docs.python.org/3/howto/mro.html)
- [Microsoft Learn: Inheritance in C#](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/object-oriented/inheritance)

## Summary

- **Lookup follows the MRO:** Python searches `instance -> class -> Class.__mro__ -> object`, and instance assignments shadow class attributes for that object only.
- **Always chain constructors:** Call `super().__init__(...)` (C#: `: base(...)`) whenever a subclass defines `__init__`, or parent state will be missing.
- **Override or extend cleanly:** Redefine a method to replace it, or call `super().method()` inside the override to extend parent behaviour.
- **Respect subtype identity:** Use `isinstance()` instead of `type(x) is Base` so subclasses are accepted properly.

## Next

**[31.2 · Diamond Problem, Mixins & C# Inheritance](../02-diamond-mixins-and-csharp-inheritance/README.md)**: the diamond problem, mixins and how C# does inheritance.
