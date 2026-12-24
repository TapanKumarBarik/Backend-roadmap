> **Track:** [31 · OOP Pillar 3: Inheritance](../README.md) · **Part 3 of 4**

# 31.3 · LSP, Fragile Base Class & Composition

<!-- hero: lld -->
**Low-Level Design · Lecture 31.3 · 20 minutes** · Prerequisites: [31.2 · Diamond Problem, Mixins & C# Inheritance](../02-diamond-mixins-and-csharp-inheritance/README.md).

> [!sixty]
> 1. **Liskov**: code written for the parent must still work with any child.
> 2. A `Square` that keeps width equal to height breaks a caller who sets width and expects area `w * h`.
> 3. The **fragile base class** problem: a child that relies on how the parent works internally breaks when the parent changes.
> 4. Subclassing `list` and overriding `append` misses `extend`, which does not call `append`.
> 5. When in doubt, **compose**: hold a list inside, expose only what you want.

> [!TIP]
> **Study pack** · [Inheritance · shared guide · PDF](/notes/lld-study-pack/oop-03-inheritance.pdf)

## Roadmap

Subclassing compiles even when it is wrong. Three ideas tell you when to stop: the **Liskov Substitution Principle** (a child must work wherever the parent did), the **fragile base class** (a child that leans on the parent's internals breaks when they change) and **composition** (hold the thing, do not be the thing).

After this lecture you will be able to:

- state the Liskov Substitution Principle with an example
- explain why `Square` breaks `Rectangle` for a caller
- spot a fragile base class in `list` subclasses
- replace inheritance with composition and delegation
- choose between "is-a" and "has-a" in an interview

> [!key] **A child must keep every promise of its parent.** If it cannot, or if it depends on how the parent works inside, hold the parent as a field instead.

> [!tip] **Try it:** Run the puzzle above, then wrap a `list` in a class that exposes only `add` and `count`.

## A puzzle: a rectangle that stopped being a rectangle

A counting list subclasses `list` and overrides `append`. A second version also overrides `extend`. A `Square` extends `Rect` and keeps both sides equal. What happens?

```python
class CountingList(list):
    def __init__(self):
        super().__init__()
        self.adds = 0

    def append(self, x):
        self.adds += 1
        super().append(x)

    def extend(self, items):
        for i in items:
            self.append(i)                 # reuses append: count stays right


class Fragile(list):
    def __init__(self):
        super().__init__()
        self.adds = 0

    def append(self, x):
        self.adds += 1
        super().append(x)


f = Fragile()
f.extend([1, 2, 3])                        # list.extend does not call append
print(len(f), f.adds)
c = CountingList()
c.extend([1, 2, 3])
print(len(c), c.adds)


class Rect:
    def __init__(self, w, h):
        self.w, self.h = w, h

    def area(self):
        return self.w * self.h


class Square(Rect):
    def __init__(self, s):
        super().__init__(s, s)

    @property
    def w(self):
        return self._w

    @w.setter
    def w(self, v):
        self._w = self._h = v

    @property
    def h(self):
        return self._h

    @h.setter
    def h(self, v):
        self._w = self._h = v


r = Rect(2, 3)
r.w = 5
print(r.area())
s = Square(3)
s.w = 5
print(s.area(), "(a rectangle caller expected 15)")
```

<details>
<summary>Answer</summary>

```text
3 0
3 3
15
25 (a rectangle caller expected 15)
```

With only `append` overridden, `extend([1, 2, 3])` adds three items but the count stays `0` (`3 0`), because `list.extend` does not call `append`. The version that overrides `extend` counts `3` (`3 3`). A plain rectangle with width 5 and height 3 has area `15`, but a square told to set width 5 gives `25`: code that expected a rectangle gets a surprise, so `Square` is not a safe `Rect`.

</details>


## 13. The Liskov Substitution Principle (LSP)

> If `S` is a subtype of `T`, you should be able to use an `S` anywhere a `T` is expected **without the program breaking**.

In plain words: a child must keep every promise the parent made. It may do **more**, never **less**, and it must not surprise callers.

### Example 1: Rectangle and Square

A Rectangle promises: "set the width and the height independently".

````carousel
```python
class Rectangle:
    def __init__(self, w, h):
        self.w, self.h = w, h
    def set_width(self, w):
        self.w = w
    def set_height(self, h):
        self.h = h
    def area(self):
        return self.w * self.h

class Square(Rectangle):             # "is a" in maths, wrong in code
    def __init__(self, side):
        super().__init__(side, side)
    def set_width(self, w):
        self.w = self.h = w          # keeps it square, breaks the promise
    def set_height(self, h):
        self.w = self.h = h

def stretch(r: Rectangle):
    r.set_width(5)
    r.set_height(2)
    return r.area()                  # a Rectangle user expects 10

print(stretch(Rectangle(1, 1)))   # 10
print(stretch(Square(1)))         # 4  <-- LSP violated
```

<!-- slide -->

```csharp
public class Rectangle
{
    public virtual double Width { get; set; }
    public virtual double Height { get; set; }
    public double Area() => Width * Height;
}

public class Square : Rectangle
{
    public override double Width
    {
        get => base.Width;
        set { base.Width = value; base.Height = value; }   // surprise!
    }
    public override double Height
    {
        get => base.Height;
        set { base.Width = value; base.Height = value; }
    }
}

static double Stretch(Rectangle r)
{
    r.Width = 5;
    r.Height = 2;
    return r.Area();      // Rectangle: 10, Square: 4
}
```
````

**Fix:** make them siblings under a read-only `Shape` with `area()`, or make both immutable so `Square(3)` and `Rectangle(3, 3)` have no setters to violate.

### Example 2: Bird and Penguin

```mermaid
classDiagram
  direction TB
  class Bird {
    +eat() str
  }
  class FlyingBird {
    +fly() str
  }
  class Sparrow
  class Penguin
  Bird <|-- FlyingBird
  Bird <|-- Penguin
  FlyingBird <|-- Sparrow
```

If `Bird` has `fly()`, then `Penguin.fly()` must raise or do nothing. Both break callers who trust `Bird`. The fix is not a better exception. The fix is to move `fly()` down into `FlyingBird`, so a `Penguin` is simply not asked to fly.

**LSP smell checklist:** a child throws `NotImplementedError` or `NotSupportedException`; a child overrides a method to do nothing; a child tightens a precondition ("only positive numbers now"); a child weakens a result ("may return None now"); callers need `isinstance` to special-case it.


## 14. The fragile base class problem

A child depends on **how** the parent works, not just what it promises. When the parent changes an internal detail, children break, even though the parent's public interface is unchanged.

````carousel
```python
class Basket:
    def __init__(self):
        self.items = []
    def add(self, x):
        self.items.append(x)
    def add_all(self, xs):
        for x in xs:
            self.add(x)          # internal detail: calls self.add

class CountingBasket(Basket):
    def __init__(self):
        super().__init__()
        self.count = 0
    def add(self, x):
        self.count += 1
        super().add(x)
    def add_all(self, xs):
        self.count += len(xs)    # child assumes add_all does not call add
        super().add_all(xs)

b = CountingBasket()
b.add_all([1, 2, 3])
print(len(b.items), b.count)     # 3 6  <-- counted twice
```

<!-- slide -->

```csharp
public class Basket
{
    protected readonly List<int> Items = new();
    public virtual void Add(int x) => Items.Add(x);
    public virtual void AddAll(IEnumerable<int> xs) { foreach (var x in xs) Add(x); }
}

public class CountingBasket : Basket
{
    public int Count { get; private set; }
    public override void Add(int x) { Count++; base.Add(x); }
    public override void AddAll(IEnumerable<int> xs)
    {
        var list = xs.ToList();
        Count += list.Count;      // counted again inside Add
        base.AddAll(list);
    }
}
```
````

The child was correct against yesterday's parent and wrong against today's. Defences: document which methods call which ("self-use"), keep hierarchies shallow, seal or `@final` what you cannot promise to keep stable, and prefer composition (next section), which only touches the public API.


## 15. Composition over inheritance

**Composition** means an object holds another object and forwards work to it. You change behaviour by swapping the held object, not by writing another subclass.

### Before: a deep tree that multiplies

`Notifier` has `EmailNotifier` and `SmsNotifier`, which have `UrgentEmailNotifier` and `UrgentSmsNotifier`, and then `HtmlUrgentEmailNotifier`. Two axes, *channel* and *style*, make a class for every combination. Add push and you add three more.

### After: strategy by composition

```mermaid
classDiagram
  direction LR
  class Notifier {
    -Channel channel
    -Formatter formatter
    +send(msg) str
  }
  class Channel {
    <<interface>>
    +deliver(text) str
  }
  class Formatter {
    <<interface>>
    +format(msg) str
  }
  Notifier o-- Channel
  Notifier o-- Formatter
  Channel <|.. EmailChannel
  Channel <|.. SmsChannel
  Formatter <|.. PlainFormatter
  Formatter <|.. UrgentFormatter
```

````carousel
```python
class EmailChannel:
    def deliver(self, text):
        return f"EMAIL: {text}"

class SmsChannel:
    def deliver(self, text):
        return f"SMS: {text}"

class PlainFormatter:
    def format(self, msg):
        return msg

class UrgentFormatter:
    def format(self, msg):
        return f"URGENT! {msg}"

class Notifier:
    def __init__(self, channel, formatter):
        self._channel = channel
        self._formatter = formatter

    def send(self, msg):
        return self._channel.deliver(self._formatter.format(msg))

print(Notifier(EmailChannel(), PlainFormatter()).send("hi"))
# EMAIL: hi
print(Notifier(SmsChannel(), UrgentFormatter()).send("server down"))
# SMS: URGENT! server down
# Two channels x two formatters = 4 behaviours from 4 small classes.
```

<!-- slide -->

```csharp
public interface IChannel { string Deliver(string text); }
public interface IFormatter { string Format(string msg); }

public class EmailChannel : IChannel
{
    public string Deliver(string text) => $"EMAIL: {text}";
}
public class SmsChannel : IChannel
{
    public string Deliver(string text) => $"SMS: {text}";
}
public class PlainFormatter : IFormatter
{
    public string Format(string msg) => msg;
}
public class UrgentFormatter : IFormatter
{
    public string Format(string msg) => $"URGENT! {msg}";
}

public class Notifier
{
    private readonly IChannel _channel;
    private readonly IFormatter _formatter;

    public Notifier(IChannel channel, IFormatter formatter)
    {
        _channel = channel;
        _formatter = formatter;
    }

    public string Send(string msg) => _channel.Deliver(_formatter.Format(msg));
}
```
````

Adding push now means one new class. Nothing existing changes, and tests can pass in fakes. That is why the Gang of Four wrote "favour object composition over class inheritance".

### When inheritance IS the right tool

- **A framework asks for it.** Django `models.Model`, `unittest.TestCase`, ASP.NET `Controller`, `Exception`. The base class is designed to be extended.
- **A true, stable is-a with shared state.** `Employee` and `Manager` in one company model.
- **The exception hierarchy.** `class InsufficientFunds(PaymentError)` lets callers catch the specific error or the general family.
- **Template method.** A parent fixes the algorithm skeleton and children fill in steps.

```python
class AppError(Exception): ...
class PaymentError(AppError): ...
class InsufficientFunds(PaymentError): ...

try:
    raise InsufficientFunds("balance is 3")
except PaymentError as e:           # catches the whole family
    print(type(e).__name__, e)      # InsufficientFunds balance is 3
```


## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Inheritance: Detect a Child That Narrows the Contract](/practice/code/inheritance-contract-narrowing-detector/):** find the inputs a child refuses and the promises it breaks.
- **[Inheritance: A Counting Set Built by Composition](/practice/code/inheritance-counting-set-by-composition/):** hold a container instead of subclassing, so no path is counted twice.
- **[Inheritance: A Smell Checker for a Class Hierarchy](/practice/code/inheritance-hierarchy-smell-checker/):** flag children that refuse a parent, deep trees and too many bases.

More practice on the same ideas:

- **[SOLID LSP: Interchangeable Shapes](/practice/code/python-solid-lsp-shapes/):** shapes that really substitute.
- **[Vehicle Hierarchy with super()](/practice/code/oop-vehicle-super/):** a hierarchy where the child honours the parent.
- **[Multilevel Inheritance](/practice/code/oop-multilevel-inheritance/):** inheritance that behaves.
- **[Employee Payroll Class Hierarchy](/practice/code/lld-employee-payroll/):** a hierarchy tested by substitution.

For more practice, take the full quiz set [OOP pillar 3: LSP, the fragile base class and composition](/practice/quiz/oop-inheritance-lsp-fragile-base/) (16 questions).

## What you'd say in two minutes

> "Liskov says code written for the parent must still work with any child. A Square that keeps width equal to height breaks a caller who sets width and expects area width times height, even though a square is a rectangle in maths. The fragile base class problem is the same risk from the other side: a child that relies on how the parent works inside breaks when the parent changes. Subclassing `list` and overriding `append` misses `extend`, because `extend` does not call `append`. When I am unsure I compose: hold the list inside and expose only the methods I want."

## One-page cheat sheet

```text
LSP        code for Parent must work with any Child, unchanged
IS-A TEST  "every child usable as the parent?" not "does the sentence sound right?"
SQUARE     width==height breaks a caller that sets width and expects w*h
FRAGILE    child depends on parent internals -> parent change breaks it
LIST       override append but not extend -> extend skips your code
COMPOSE    hold the object, delegate the calls you want, hide the rest
DEFAULT    shallow trees; inherit for true is-a, compose for has-a
```

## Check yourself

> [!check]
> - I can state the Liskov Substitution Principle with an example
> - I can explain why `Square` breaks `Rectangle` for a caller
> - I can spot a fragile base class in `list` subclasses
> - I can replace inheritance with composition and delegation
> - I can choose between "is-a" and "has-a" in an interview

## Go deeper on the site

- [31.2 · Diamond Problem, Mixins & C# Inheritance](../02-diamond-mixins-and-csharp-inheritance/README.md): the previous lecture
- [31.4 · Worked Payroll, Practice & Interview Q&A](../04-worked-payroll-and-interview-prep/README.md): the next lecture
- [Track 31 overview](../README.md)

## Further reading

- [Wikipedia: Liskov substitution principle](https://en.wikipedia.org/wiki/Liskov_substitution_principle)
- [Wikipedia: Fragile base class](https://en.wikipedia.org/wiki/Fragile_base_class)
- [Python docs: `collections.UserList`](https://docs.python.org/3/library/collections.html#collections.UserList)
- [Microsoft Learn: Inheritance in C#](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/object-oriented/inheritance)

## Next

**[31.4 · Worked Payroll, Practice & Interview Q&A](../04-worked-payroll-and-interview-prep/README.md)**: a complete payroll walkthrough and the interview answers.
