> **Track:** [24 · OOP Interview Questions](../README.md) · **Part 11 of 11**

# 24.11 · Whiteboard Drills: Design a Class Hierarchy

<!-- hero: lld -->
**Low-Level Design · Lecture 24.11 · 30 minutes** · Prerequisites: [24.10 · Rapid Fire: the OOP Revision Sheet](../10-rapid-fire-oop-revision-sheet/README.md).

> [!sixty]
> 1. Start by naming nouns (entities) and verbs (responsibilities) from the prompt.
> 2. Put the shared contract in an abstract base; keep subclasses thin and swap behaviour by composition.
> 3. A manager object (`Mixer`) **has** many parts; each part answers the same call.
> 4. Say your assumptions and what you will leave out before drawing.
> 5. Finish with the hot method written out and one trade-off named.

## Roadmap

The last step of an OOP round is usually a prompt like "design a mixer with several channels" or "model a vehicle fleet". The interviewer watches your **process** more than your class names. This lecture gives you a loop you can repeat: requirements, nouns, what varies, abstraction, one extension demo, one trade-off.

After this lecture you will be able to:

- pull nouns and verbs out of a prompt and say your assumptions first
- put the shared contract in a small abstract base and keep subclasses thin
- let a manager object hold many parts that all answer the same call
- show one extension (a new part) without editing existing code
- write the hot method out and name one trade-off

> [!key] **Requirements, nouns, what varies, abstraction, one extension demo.** Composition over deep inheritance, and say what you are leaving out.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw a `Mixer` that has many `Channel` parts and add a new channel type without touching `Mixer`.


## A puzzle: a mixer that holds tracks and a base that cannot be built

You sketch a mixing console: an abstract `Track`, `Audio` and `Midi` subclasses, and a `Mixer` that holds tracks. What does the mixer print, and what happens if someone creates a bare `Track`?

```python
from abc import ABC, abstractmethod


class Track(ABC):
    def __init__(self, name):
        self.name = name

    @abstractmethod
    def render(self):
        ...

    def label(self):
        return f"{self.name}: {self.render()}"


class Audio(Track):
    def render(self):
        return "waveform"


class Midi(Track):
    def render(self):
        return "notes"


class Mixer:
    def __init__(self, *tracks):
        self.tracks = list(tracks)       # composition: a mixer HAS tracks

    def labels(self):
        return [t.label() for t in self.tracks]


print(Mixer(Audio("vox"), Midi("keys")).labels())
try:
    Track("x")
except TypeError as e:
    print("blocked:", e)
```

<details>
<summary>Answer</summary>

```text
['vox: waveform', 'keys: notes']
blocked: Can't instantiate abstract class Track without an implementation for abstract method 'render'
```

The mixer loops over its tracks and calls `label()`, which is written once in the base and calls the abstract `render()`; each subclass answers for itself, so the output is `vox: waveform` and `keys: notes`. A bare `Track("x")` is blocked because `render` is abstract. This is the shape to draw on a whiteboard: an abstract contract, small subclasses, and a holder that composes them and never asks what kind each one is.

</details>

---

## 1. Why This Matters: The Interview Trap

"Design a class hierarchy for a notification system / employee payroll / shape calculator" is the quintessential 20-to-30 minute object-oriented whiteboard prompt. It is not a test of your ability to memorize syntax; it is a simulation of how you think through **abstractions, extensibility, and domain boundaries under pressure**.

### The Junior Trap: The Inheritance Avalanche
When asked: *"Design an employee system with full-time, part-time, and commission-based staff"*, the typical candidate immediately starts drawing boxes connected by solid arrows:

```
Employee -> SalariedEmployee -> SalariedManager
         -> HourlyEmployee   -> HourlyContractor
```

Then the interviewer introduces the inevitable follow-up:
- *"What if an employee works remotely and has different tax withholding?"*
- *"What if a salaried manager also earns a sales commission?"*
- *"What if an hourly contractor gets a holiday bonus?"*

The candidate's hierarchy disintegrates. They are forced into:
1. **Multiple inheritance** (introducing diamond problems and coupling).
2. **Combinatorial class explosion** (`SalariedManagerWithCommissionRemote`).
3. **Copy-pasting logic** across unrelated subclasses.

### The Senior Playbook: Decouple Identity from Behavior
A senior engineer pauses, clarifies invariants for 90 seconds, and identifies the **dimensions of change**:
- An employee's **identity** (ID, name, department) is stable.
- An employee's **compensation formula** (salaried, hourly, commission) is a *behavior* that varies independently and may change over time.

Instead of making `HourlyEmployee` a subclass of `Employee`, the senior engineer models `IPayStrategy` as an interface and **composes** it into `Employee`. When the interviewer asks for a contractor with a commission, the senior candidate responds: *"We simply inject a `CompositePayStrategy` or a new `CommissionPay` instance without modifying `Employee`."*

### Junior vs. Senior Whiteboard Execution

| Evaluation Dimension | Junior Candidate Approach | Senior Architect Approach |
| :--- | :--- | :--- |
| **Initial 90 Seconds** | Immediately writes class definitions on the whiteboard. | Asks 2-3 clarifying questions: scale, mutation frequency, required polymorphic dispatch. |
| **Inheritance Depth** | Deep hierarchies (3 to 5 levels) capturing every permutation as a subclass. | Shallow hierarchies ($\le 2$ levels). Prefers interfaces and composition for varying behaviors. |
| **Handling Curveballs** | Erases existing classes, introduces multiple inheritance, or adds `switch` statements. | Accommodates new requirements by adding a new class conforming to an existing interface (OCP). |
| **Separation of Concerns** | Blends mathematical/business rules with external I/O (e.g., `Shape.DrawToGpu()`, `Employee.SaveToDb()`). | Isolates pure domain invariants from persistence, formatting, and transport mechanisms. |
| **Verbal Communication** | Silent while drawing, then reads method names verbatim. | Continuously narrates architectural rationale: *"I am isolating the transport channel behind an interface to decouple dispatching from provider SDKs."* |

---

## 1A. The Visual Story: Problem -> Analogy -> Solution

### The Problem (Why Naive Code Breaks)
Imagine an interview candidate asked to design an Employee Payroll hierarchy. Without pausing to discover entities and variation points, they immediately draw `Employee -> SalariedEmployee -> SalariedManager` and `Employee -> HourlyEmployee -> HourlyContractor`. Ten minutes later, the interviewer asks: *"What if a salaried manager also earns commission, or a contractor switches to salaried next quarter?"* Suddenly, the candidate is trapped in an **inheritance avalanche**—creating `SalariedManagerWithCommission`, duplicating tax logic, or mutating an object's class at runtime. Jumping straight into inheritance before separating **stable identity (nouns)** from **varying behavior (verbs/strategies)** turns a clean 20-minute drill into an unmaintainable class explosion.

### Real-World Analogy
Think of **Lego minifigures vs. porcelain statues**. A porcelain statue of a "Firefighter with Axe" is molded as one solid piece—if you need a "Firefighter with Hose" or a "Doctor with Axe," you must smash the mold and sculpt a brand-new statue. A Lego minifigure separates the **core figure (stable identity)** from **snap-on tools and hats (pluggable interfaces/strategies)**. You can swap an axe for a stethoscope in one click without rebuilding the figure.

### Visual Problem -> Solution Diagram

**Before: Inheritance Explosion (Rigid Statue)**

```mermaid
flowchart TD
    E1["Employee"] --> S1["SalariedEmployee"] --> SM1["SalariedManagerWithCommission"]
    E1 --> H1["HourlyEmployee"] --> HC1["HourlyContractorWithBonus"]
```

**After: Noun + Strategy Composition (Lego Blocks)**

```mermaid
flowchart LR
    E2["Employee\n(Stable Identity)"] -->|"composes"| IP["IPayStrategy\n(Varying Behavior)"]
    SP["SalariedPay"] -.->|"implements"| IP
    HP["HourlyPay"] -.->|"implements"| IP
    CP["CommissionPay"] -.->|"implements"| IP
```

### Where It Is Used & Progressive Buildup

| Ecosystem / Context | How Real Systems Model Hierarchies & Variation |
| :--- | :--- |
| **.NET (`IAuthorizationHandler` / `Middleware`)** | ASP.NET Core composes small `IAuthorizationRequirement` and middleware handlers rather than subclassing a giant `BaseController`. |
| **Python (`logging.Handler` / `Strategies`)** | `Logger` (stable identity) composes pluggable `Handler` and `Formatter` objects instead of `FileJsonLogger` subclasses. |
| **Go (`http.RoundTripper` / Struct Embedding)** | `http.Client` composes a `Transport` (`RoundTripper` interface) so retry, auth, and logging wrap cleanly without inheritance. |
| **TypeScript (`Express` / `Strategy Maps`)** | Payment/notification pipelines compose typed handler interfaces (`ChannelDispatcher`) in a registry map rather than subclassing. |
| **LLD Interview Problems** | Parking Lot (`PricingStrategy`), Notification System (`INotificationChannel`), Elevator (`SchedulingPolicy`), Chess (`MoveValidator`). |

**3-Step Progressive Buildup:**
1. **Discover Nouns & Invariants:** Clarify requirements for 90 seconds and list the core domain entities (`Employee`, `Shape`, `NotificationService`).
2. **Isolate What Varies:** Extract every axis of change (pay formula, transport channel, pricing rule) behind a narrow interface (`IPayStrategy`).
3. **Demo One Extension Live:** Prove Open/Closed compliance by adding one new requirement (e.g., `WebhookChannel` or `CompositePay`) without touching existing classes.

---

## 2. Visual Mental Model / Taxonomic Comparison

Below is the architectural taxonomy of the three classic whiteboard drills: Shapes, Employees, and Notifications.

**1. Open/Closed Shapes**

```mermaid
flowchart TD
    Shape["<<abstract>> Shape\n+ Area(): double\n+ Perimeter(): double"] --> Circle["Circle (- _radius: double)"]
    Shape --> Rect["Rectangle (- _width, - _height)"]
```

**2. Employee Payroll (Strategy Composition)**

```mermaid
flowchart LR
    Emp["Employee\n- _payStrategy: IPayStrategy\n+ GetPaycheck(): double"] -->|composes| IPay["<<interface>> IPayStrategy\n+ CalculatePay(): double"]
    Salary["SalariedPay (- _monthlySalary)"] -.->|implements| IPay
    Hourly["HourlyPay (- _rate, - _hours)"] -.->|implements| IPay
    Commission["CommissionPay (- _base, - _sales, - _rate)"] -.->|implements| IPay
```

**3. Multi-Channel Notifications (Provider Abstraction)**

```mermaid
flowchart LR
    Dispatcher["NotificationService\n+ Send(payload, channel)"] --> IChan["<<interface>> INotificationChannel\n+ Dispatch(payload): bool"]
    Email["EmailChannel (SMTP/SendGrid)"] -.->|implements| IChan
    SMS["SmsChannel (Twilio)"] -.->|implements| IChan
    Push["PushChannel (APNS/FCM)"] -.->|implements| IChan
```

### Hierarchy Design Patterns Matrix

| Drill Archetype | Primary Pattern | Variation Point | Why Pure Subclassing Fails |
| :--- | :--- | :--- | :--- |
| **Geometric Shapes** | **Polymorphic Hierarchy** (Pure Abstraction) | Formula calculations (`Area`, `Perimeter`). | Shapes have clear mathematical invariants. Adding rendering or serialization into subclasses breaks SRP. |
| **Employee Payroll** | **Strategy Pattern** (Composition over Inheritance) | Compensation algorithm (Salary vs. Hourly vs. Commission). | Employees change pay structures over time; employees can have multiple simultaneous compensation rules. |
| **Notification Dispatch** | **Bridge / Provider Abstraction** | Transport medium (Email, SMS, Webhook, Mobile Push). | Subclassing notifications by channel (`WelcomeEmail`, `WelcomeSms`) causes an $M \times N$ class explosion. |

---

## 3. Code Implementation

Here are the complete, runnable implementations covering all three whiteboard drills. Notice how each hierarchy fulfills the Open/Closed Principle: adding a new shape, pay rule, or notification channel requires **zero modifications** to existing classes.

````carousel
```python
import math
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import List


# ==========================================
# DRILL 1: OPEN/CLOSED SHAPE HIERARCHY
# ==========================================
class Shape(ABC):
    """Abstract base contract for geometric shapes."""

    @abstractmethod
    def area(self) -> float:
        """Calculate shape area polymorphically."""
        pass

    @abstractmethod
    def perimeter(self) -> float:
        """Calculate shape perimeter polymorphically."""
        pass


class Circle(Shape):
    def __init__(self, radius: float) -> None:
        if radius <= 0:
            raise ValueError("Radius must be positive.")
        self.radius = radius

    def area(self) -> float:
        return math.pi * self.radius * self.radius

    def perimeter(self) -> float:
        return 2 * math.pi * self.radius


class Rectangle(Shape):
    def __init__(self, width: float, height: float) -> None:
        if width <= 0 or height <= 0:
            raise ValueError("Dimensions must be positive.")
        self.width = width
        self.height = height

    def area(self) -> float:
        return self.width * self.height

    def perimeter(self) -> float:
        return 2 * (self.width + self.height)


# ==========================================
# DRILL 2: EMPLOYEE PAYROLL (COMPOSITION OVER INHERITANCE)
# ==========================================
class PayStrategy(ABC):
    """Encapsulates varying compensation calculation algorithms."""

    @abstractmethod
    def calculate_pay(self) -> float:
        pass


class SalariedPay(PayStrategy):
    def __init__(self, monthly_salary: float) -> None:
        self.monthly_salary = monthly_salary

    def calculate_pay(self) -> float:
        return self.monthly_salary


class HourlyPay(PayStrategy):
    def __init__(self, hourly_rate: float, hours_worked: float) -> None:
        self.hourly_rate = hourly_rate
        self.hours_worked = hours_worked

    def calculate_pay(self) -> float:
        regular_hours = min(40.0, self.hours_worked)
        overtime_hours = max(0.0, self.hours_worked - 40.0)
        return (regular_hours * self.hourly_rate) + (overtime_hours * self.hourly_rate * 1.5)


class Employee:
    """Stable entity composing identity with a pluggable compensation strategy."""

    def __init__(self, emp_id: str, name: str, pay_strategy: PayStrategy) -> None:
        self.emp_id = emp_id
        self.name = name
        self.pay_strategy = pay_strategy

    def get_paycheck(self) -> float:
        return self.pay_strategy.calculate_pay()


# ==========================================
# DRILL 3: NOTIFICATION DISPATCH HIERARCHY
# ==========================================
@dataclass(frozen=True)
class NotificationPayload:
    recipient: str
    subject: str
    body: str


class NotificationChannel(ABC):
    """Transport abstraction decoupling message dispatch from carrier SDKs."""

    @property
    @abstractmethod
    def channel_name(self) -> str:
        pass

    @abstractmethod
    def dispatch(self, payload: NotificationPayload) -> bool:
        pass


class EmailChannel(NotificationChannel):
    @property
    def channel_name(self) -> str:
        return "EMAIL"

    def dispatch(self, payload: NotificationPayload) -> bool:
        print(f"[{self.channel_name}] To: {payload.recipient} | Subj: {payload.subject} | Body: {payload.body}")
        return True


class SmsChannel(NotificationChannel):
    @property
    def channel_name(self) -> str:
        return "SMS"

    def dispatch(self, payload: NotificationPayload) -> bool:
        print(f"[{self.channel_name}] Phone: {payload.recipient} | Msg: {payload.body}")
        return True


class PushChannel(NotificationChannel):
    @property
    def channel_name(self) -> str:
        return "PUSH"

    def dispatch(self, payload: NotificationPayload) -> bool:
        print(f"[{self.channel_name}] DeviceToken: {payload.recipient} | Alert: {payload.body}")
        return True


def main() -> None:
    # 1. Shapes Drill: Open/Closed polymorphic calculation
    shapes: List[Shape] = [Circle(5.0), Rectangle(4.0, 6.0)]
    total_area = sum(s.area() for s in shapes)
    print(f"Total Shapes Area: {total_area:.2f}")

    # 2. Employees Drill: Composition-driven payroll
    emp1 = Employee("E01", "Alice", SalariedPay(5000.0))
    emp2 = Employee("E02", "Bob", HourlyPay(40.0, 45.0))
    print(f"Payroll - {emp1.name}: ${emp1.get_paycheck():.2f}")
    print(f"Payroll - {emp2.name}: ${emp2.get_paycheck():.2f}")

    # 3. Notifications Drill: Multi-channel dispatch
    channels: List[NotificationChannel] = [EmailChannel(), SmsChannel(), PushChannel()]
    msg = NotificationPayload("user@example.com", "Security Alert", "New login from Linux terminal.")
    for ch in channels:
        ch.dispatch(msg)


if __name__ == "__main__":
    main()
```
<!-- slide -->
```csharp
using System;
using System.Collections.Generic;
using System.Linq;

namespace WhiteboardDrills;

// ==========================================
// DRILL 1: OPEN/CLOSED SHAPE HIERARCHY
// ==========================================
public abstract class Shape
{
    public abstract double Area();
    public abstract double Perimeter();
}

public class Circle : Shape
{
    public double Radius { get; }

    public Circle(double radius)
    {
        if (radius <= 0)
            throw new ArgumentException("Radius must be positive.");
        Radius = radius;
    }

    public override double Area() => Math.PI * Radius * Radius;
    public override double Perimeter() => 2 * Math.PI * Radius;
}

public class Rectangle : Shape
{
    public double Width { get; }
    public double Height { get; }

    public Rectangle(double width, double height)
    {
        if (width <= 0 || height <= 0)
            throw new ArgumentException("Dimensions must be positive.");
        Width = width;
        Height = height;
    }

    public override double Area() => Width * Height;
    public override double Perimeter() => 2 * (Width + Height);
}

// ==========================================
// DRILL 2: EMPLOYEE PAYROLL (COMPOSITION OVER INHERITANCE)
// ==========================================
public interface IPayStrategy
{
    double CalculatePay();
}

public class SalariedPay : IPayStrategy
{
    public double MonthlySalary { get; }

    public SalariedPay(double monthlySalary)
    {
        MonthlySalary = monthlySalary;
    }

    public double CalculatePay() => MonthlySalary;
}

public class HourlyPay : IPayStrategy
{
    public double HourlyRate { get; }
    public double HoursWorked { get; }

    public HourlyPay(double hourlyRate, double hoursWorked)
    {
        HourlyRate = hourlyRate;
        HoursWorked = hoursWorked;
    }

    public double CalculatePay()
    {
        double regularHours = Math.Min(40.0, HoursWorked);
        double overtimeHours = Math.Max(0.0, HoursWorked - 40.0);
        return (regularHours * HourlyRate) + (overtimeHours * HourlyRate * 1.5);
    }
}

public class Employee
{
    public string EmpId { get; }
    public string Name { get; }
    public IPayStrategy PayStrategy { get; set; }

    public Employee(string empId, string name, IPayStrategy payStrategy)
    {
        EmpId = empId;
        Name = name;
        PayStrategy = payStrategy;
    }

    public double GetPaycheck() => PayStrategy.CalculatePay();
}

// ==========================================
// DRILL 3: NOTIFICATION DISPATCH HIERARCHY
// ==========================================
public record NotificationPayload(string Recipient, string Subject, string Body);

public interface INotificationChannel
{
    string ChannelName { get; }
    bool Dispatch(NotificationPayload payload);
}

public class EmailChannel : INotificationChannel
{
    public string ChannelName => "EMAIL";

    public bool Dispatch(NotificationPayload payload)
    {
        Console.WriteLine($"[{ChannelName}] To: {payload.Recipient} | Subj: {payload.Subject} | Body: {payload.Body}");
        return true;
    }
}

public class SmsChannel : INotificationChannel
{
    public string ChannelName => "SMS";

    public bool Dispatch(NotificationPayload payload)
    {
        Console.WriteLine($"[{ChannelName}] Phone: {payload.Recipient} | Msg: {payload.Body}");
        return true;
    }
}

public class PushChannel : INotificationChannel
{
    public string ChannelName => "PUSH";

    public bool Dispatch(NotificationPayload payload)
    {
        Console.WriteLine($"[{ChannelName}] DeviceToken: {payload.Recipient} | Alert: {payload.Body}");
        return true;
    }
}

public static class Program
{
    public static void Main()
    {
        // 1. Shapes Drill: Open/Closed polymorphic calculation
        var shapes = new List<Shape> { new Circle(5.0), new Rectangle(4.0, 6.0) };
        double totalArea = shapes.Sum(s => s.Area());
        Console.WriteLine($"Total Shapes Area: {totalArea:F2}");

        // 2. Employees Drill: Composition-driven payroll
        var emp1 = new Employee("E01", "Alice", new SalariedPay(5000.0));
        var emp2 = new Employee("E02", "Bob", new HourlyPay(40.0, 45.0));
        Console.WriteLine($"Payroll - {emp1.Name}: ${emp1.GetPaycheck():F2}");
        Console.WriteLine($"Payroll - {emp2.Name}: ${emp2.GetPaycheck():F2}");

        // 3. Notifications Drill: Multi-channel dispatch
        var channels = new List<INotificationChannel> { new EmailChannel(), new SmsChannel(), new PushChannel() };
        var msg = new NotificationPayload("user@example.com", "Security Alert", "New login from Linux terminal.");
        foreach (var ch in channels)
        {
            ch.Dispatch(msg);
        }
    }
}
```
````

**Expected Output (Both Languages):**
```text
Total Shapes Area: 102.54
Payroll - Alice: $5000.00
Payroll - Bob: $1900.00
[EMAIL] To: user@example.com | Subj: Security Alert | Body: New login from Linux terminal.
[SMS] Phone: user@example.com | Msg: New login from Linux terminal.
[PUSH] DeviceToken: user@example.com | Alert: New login from Linux terminal.
```

---

## 4. Where You Already Use It

Standard frameworks rely on precisely structured class hierarchies to keep core pipelines extensible:

- **In .NET:**
  - `System.IO.Stream`: The root abstract class defining `Read`, `Write`, and `Flush`. Specializations like `FileStream`, `MemoryStream`, `NetworkStream`, and `GZipStream` implement byte-level transport without exposing transport-specific quirks to the caller.
  - `Microsoft.Extensions.Logging.ILoggerProvider`: Concrete providers (`ConsoleLoggerProvider`, `EventLogLoggerProvider`, `ApplicationInsightsLoggerProvider`) implement a common interface so that ASP.NET Core log aggregation remains completely decoupled from target destinations.
  - `System.Text.Json.Serialization.JsonConverter<T>`: Abstract class enabling custom polymorphic serialization hierarchies for domain objects.

- **In Python:**
  - `io.IOBase`: Abstract hierarchy (`RawIOBase`, `BufferedIOBase`, `TextIOBase`) providing unified stream access across file handles, string buffers (`io.StringIO`), and socket byte streams.
  - `logging.Handler`: The logging framework routes log records polymorphically across `StreamHandler`, `FileHandler`, `RotatingFileHandler`, and `SocketHandler`.
  - `collections.abc`: Abstract Base Classes like `Mapping`, `Sequence`, and `MutableMapping` establishing standard contracts for dictionaries, lists, and custom container types.

---

## 5. Pitfalls and When Not to Use It

1. **The Classic Square-Rectangle Liskov Trap:**
   - Modeling `class Square(Rectangle)` where `set_width(w)` mutates both width and height violates the Liskov Substitution Principle. Any client code assuming independent axes (`rect.set_width(5); rect.set_height(10); assert rect.area() == 50`) breaks when passed a `Square`. If shapes are mutable, do not inherit `Square` from `Rectangle`; make them independent siblings under `Shape`.

2. **The God Base Class Antipattern:**
   - Shoving channel-specific or entity-specific methods into the abstract base class (e.g., adding `send_email()`, `send_sms()`, and `send_apns_badge()` to `NotificationChannel`). Subclasses are forced to throw `NotSupportedException` or implement empty dummy methods, violating the Interface Segregation Principle.

3. **Mixing Side Effects and I/O with Pure Domain Computation:**
   - Putting database persistence or screen rendering directly on domain entities (e.g., `shape.render_to_directx()`, `employee.persist_to_sql()`). This couples pure calculation logic to heavy external hardware or infrastructure libraries. Use the Visitor or Repository patterns instead.

4. **Deep Inheritance Trees ($\ge 3$ levels):**
   - The "Fragile Base Class" problem: changes to base class constructors or private lifecycle hooks cascade destructively down the tree. Keep inheritance trees shallow ($\le 2$ levels) and delegate behavior to composed interfaces.

---

## 6. Exercises & Practical Drills

### Drill 1: The Liskov Substitution Refactoring
An interviewer presents the following code and asks: *"What principle does this violate, and how would you fix it?"*

```csharp
public class Rectangle
{
    public virtual int Width { get; set; }
    public virtual int Height { get; set; }
    public int Area() => Width * Height;
}

public class Square : Rectangle
{
    public override int Width { set { base.Width = value; base.Height = value; } }
    public override int Height { set { base.Width = value; base.Height = value; } }
}
```

<details>
<summary>Answer</summary>

**Principle Violated:** The **Liskov Substitution Principle (LSP)**. A client method expecting a `Rectangle` assumes setting `Width = 5` and `Height = 10` produces an area of 50. Passing a `Square` silently mutates `Height` to 5 when `Width` is set, producing an area of 25. The subtype cannot be substituted without breaking caller invariants.

**The Fix:**
1. **Option A (Prefer Immutability):** Make `Rectangle` and `Square` immutable with get-only properties. If dimensions cannot change after construction, `Square` can safely inherit from `Rectangle` or both can implement `IShape`.
2. **Option B (Sibling Hierarchy):** Make `IShape` (or abstract `Shape`) the common parent. `Rectangle(width, height)` and `Square(side)` are peer siblings that inherit from `Shape`, preventing callers from confusing their dimension invariants.
</details>

### Drill 2: Fallback Notification Router
The interviewer introduces an extension requirement: *"If sending via SMS fails or is throttled, the system must automatically fall back to Email. How do you implement this without touching `EmailChannel` or `SmsChannel`?"*

<details>
<summary>Answer</summary>

Implement the **Composite** (or **Chain of Responsibility**) pattern via a `FallbackNotificationChannel`:

```python
class FallbackNotificationChannel(NotificationChannel):
    def __init__(self, primary: NotificationChannel, fallback: NotificationChannel) -> None:
        self.primary = primary
        self.fallback = fallback

    @property
    def channel_name(self) -> str:
        return f"{self.primary.channel_name}_WITH_FALLBACK_{self.fallback.channel_name}"

    def dispatch(self, payload: NotificationPayload) -> bool:
        try:
            if self.primary.dispatch(payload):
                return True
        except Exception as ex:
            print(f"Primary {self.primary.channel_name} failed: {ex}. Engaging fallback.")
        return self.fallback.dispatch(payload)
```

Neither `EmailChannel` nor `SmsChannel` is modified. The client simply configures `FallbackNotificationChannel(SmsChannel(), EmailChannel())`. This adheres strictly to the Open/Closed Principle.
</details>

### Drill 3: Employee Performance Bonus
The interviewer adds: *"Some employees receive an annual performance bonus on top of their standard pay. How do you model this without creating `SalariedEmployeeWithBonus` and `HourlyEmployeeWithBonus`?"*

<details>
<summary>Answer</summary>

Use the **Decorator Pattern** on `IPayStrategy`:

```csharp
public class BonusPayDecorator : IPayStrategy
{
    private readonly IPayStrategy _baseStrategy;
    private readonly double _bonusAmount;

    public BonusPayDecorator(IPayStrategy baseStrategy, double bonusAmount)
    {
        _baseStrategy = baseStrategy;
        _bonusAmount = bonusAmount;
    }

    public double CalculatePay() => _baseStrategy.CalculatePay() + _bonusAmount;
}
```

Now, any employee's compensation strategy can be wrapped dynamically:
```csharp
var bobPay = new BonusPayDecorator(new HourlyPay(40.0, 45.0), 500.0);
var emp2 = new Employee("E02", "Bob", bobPay);
```
No subclass explosion occurs.
</details>

---

## 7. Interview Questions & Model Answers

<details>
<summary><strong>1. Design classes for a notification system that sends email, SMS and push. [BASIC]</strong></summary>

I structure a notification system by decoupling the **notification payload** from the **dispatch transport mechanism** using the Strategy and Provider patterns.

First, I define a value object or immutable record, `NotificationPayload`, holding recipient identifiers, subject, message body, and metadata.

Second, I create an abstraction, `INotificationChannel`, exposing a `Dispatch(payload)` method and a `ChannelName` property. Concrete implementations—`EmailChannel`, `SmsChannel`, and `PushChannel`—wrap their respective third-party SDKs (such as SendGrid, Twilio, or Firebase Cloud Messaging) acting as Anti-Corruption Layers.

Third, a high-level `NotificationService` accepts a collection of channels via Dependency Injection. Callers invoke `notificationService.Send(payload, ChannelType.Email)`. If requirements expand to include batch dispatch, multi-channel broadcast, or fallback retries, we compose channels using a `CompositeNotificationChannel` or decorate them with a `RetryChannelDecorator` without touching existing provider implementations, fully respecting the Open/Closed and Single Responsibility Principles.

</details>

<details>
<summary><strong>2. Model employees with different pay rules. [SCENARIO]</strong></summary>

Modeling employee payroll through pure class inheritance (`SalariedEmployee`, `HourlyEmployee`, `CommissionEmployee`) is an antipattern because an employee's identity is stable, while their compensation structure is volatile and can change over time or be combined.

Instead, I apply **Composition over Inheritance** using the Strategy pattern. The `Employee` class acts as an entity holding identity attributes (ID, name, department) and holds a reference to an `IPayStrategy` interface.

Concrete pay strategies encapsulate specific arithmetic: `SalariedPay` returns fixed monthly pay, `HourlyPay` computes regular hours plus 1.5x overtime, and `CommissionPay` computes base plus percentage of sales volume.

This architecture yields three major advantages:
1. An employee can transition from hourly to salaried at runtime by simply reassigning the strategy.
2. We can compose multiple compensation rules using the Decorator pattern (e.g., `BonusPayDecorator(new SalariedPay(5000))`) without combinatorial class explosion.
3. Payroll calculation logic can be unit-tested in complete isolation from the employee entity lifecycle.

</details>

<details>
<summary><strong>3. Design a shape hierarchy where new shapes do not change existing code. [SCENARIO]</strong></summary>

To design an extensible shape hierarchy conforming to the Open/Closed Principle, I establish an abstract base class or interface, `Shape`, defining pure mathematical invariants common to all two-dimensional geometric entities: `Area()` and `Perimeter()`.

Concrete shapes like `Circle`, `Rectangle`, and `Triangle` inherit from `Shape` and encapsulate their specific geometric dimensions (such as radius or width/height) as immutable constructor arguments with guard validations. High-level modules, such as a `CanvasAreaCalculator`, operate purely against `IEnumerable<Shape>` or `List[Shape]` using polymorphic dispatch: `shapes.Sum(s => s.Area())`. When a new shape like `Pentagon` is added, we write a new class without editing existing shapes or the calculator.

Crucially, to avoid violating the Single Responsibility Principle, I do **not** add rendering (`Draw()`) or serialization (`ToJson()`) directly into the `Shape` classes. Instead, if diverse operations must traverse the hierarchy, I use the **Visitor Pattern** (`IShapeVisitor`) or dedicated external renderers, keeping domain shapes focused strictly on geometric geometry.

</details>

<details>
<summary><strong>4. What is the first thing you do when handed a "design a class hierarchy" prompt? [SCENARIO]</strong></summary>

Clarify requirements and identify *what varies*. I list the nouns, ask which behaviours differ per type and which rules are likely to change, and only then draw an abstraction on that axis.

</details>

<details>
<summary><strong>5. How do you show the interviewer your design is extensible? [SCENARIO]</strong></summary>

Walk through a new requirement end to end: "to add WhatsApp I create `WhatsAppChannel : Channel` and register it; `NotificationService` is untouched." If the walkthrough edits existing classes, the abstraction is wrong.

</details>

<details>
<summary><strong>6. When is a deep inheritance tree the *right* answer on a whiteboard? [TRICKY]</strong></summary>

Rarely: only for a stable, genuinely taxonomic domain with shared state and where every subtype honours the base contract. Otherwise one level of abstraction plus composition (strategy objects) is safer and easier to test.

</details>

---

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Whiteboard: A Mixer With Many Channels](/practice/code/whiteboard-mixer-channels/):** the lecture prompt: abstract channel, thin subclasses, a manager that treats them all alike.
- **[Whiteboard: A Thin Vehicle Hierarchy](/practice/code/whiteboard-fleet-hierarchy/):** one shared cost method, subclasses that only give rates.
- **[Whiteboard: Add a Type Without Editing the Core](/practice/code/whiteboard-plugin-registry/):** a registry so the extension demo is one line.

More practice on the same ideas:

- **[The 45-Minute Clock: Split Any Length into Whole Minutes](/practice/code/interview-time-plan/):** budget the whiteboard time.
- **[Behind Schedule: Pick the Rescue Move](/practice/code/rescue-move/):** decide what to cut when behind.
- **[Parking Lot, Step 1: Spots and Fees](/practice/code/lld-parking-lot-1/):** a classic class hierarchy prompt.
- **[The Dry Run: Find the Silent Stretches](/practice/code/silent-stretches/):** practise thinking out loud.

For more practice, take the full quiz set [OOP interview: whiteboard class hierarchy drills](/practice/quiz/lld-oop-whiteboard-class-hierarchy/) (16 questions).

---

## Try it

Time-box 10 minutes on each prompt in [LLD Studio](/tools/lld-studio/): draw only classes and relationships, then say how a *new* case (new channel / pay rule / shape) is added without editing existing code. Drill order is in the [track hub](../README.md).

```python
from abc import ABC, abstractmethod
import math

class Shape(ABC):
    @abstractmethod
    def area(self) -> float: ...
class Circle(Shape):
    def __init__(self, r): self.r = r
    def area(self): return math.pi * self.r ** 2
class Rect(Shape):
    def __init__(self, w, h): self.w, self.h = w, h
    def area(self): return self.w * self.h

total = sum(s.area() for s in [Rect(2, 3), Circle(1)])   # new shape = new class only
assert round(total, 2) == 9.14
```

---

## What you'd say in two minutes

> "I start by saying my assumptions and what I will leave out. Then I pull out the nouns and verbs from the prompt. I put the shared contract in a small abstract base and keep the subclasses thin, and I use composition when a manager has many parts. I finish with one extension, adding a new part without editing the existing classes, write the hot method out in code, and name one trade-off, such as the cost of the extra abstraction."

## One-page cheat sheet

```text
1 Clarify   who uses it, what varies, scale (2 min)
2 Nouns -> classes, verbs -> methods, "or" -> abstraction
3 Pick the axis of change; put an interface on it
4 Prefer composition; hierarchy <= 2 levels
5 Show extension: add a class, edit nothing
6 Name trade-offs + what you'd test
Smells: type enums + switch | isinstance chains | god class | override that throws
```

---

## Check yourself

> [!check]
> - I can pull nouns and verbs out of a prompt and say your assumptions first
> - I can put the shared contract in a small abstract base and keep subclasses thin
> - I can let a manager object hold many parts that all answer the same call
> - I can show one extension (a new part) without editing existing code
> - I can write the hot method out and name one trade-off

> [!cheatsheet] Whiteboard Class Hierarchy — Master Cheat Sheet
> ### 1. The 6-Step Whiteboard Playbook
> 1. **Clarify (2 min):** Who uses it, what varies, scale, and explicit non-goals.
> 2. **Nouns & Verbs:** Nouns → classes, verbs → methods, "or" → abstraction/interface.
> 3. **Isolate What Varies:** Put an interface/ABC on the axis of change (e.g., `PayStrategy`, `NotificationChannel`).
> 4. **Compose, Don't Nest:** Keep inheritance ≤ 2 levels; manager holds collaborators (`has-a`).
> 5. **Prove Extension:** Add one new concrete class without editing existing callers.
> 6. **Trade-offs & Tests:** Name one trade-off and how you would unit test with fakes.
>
> ### 2. Whiteboard Red-Flag Checklist
> - [ ] State assumptions and out-of-scope items before drawing boxes
> - [ ] Avoid type enums + `switch`, `isinstance` chains, and `NotSupportedException` overrides
> - [ ] Write out the hot method completely (e.g., `dispatch()`, `calculate_pay()`)

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Whiteboard Class Hierarchy Quiz](/practice/quiz/lld-oop-11-whiteboard-class-hierarchy/).

<details>
<summary><strong>1. What should you do in the first 2 minutes of a whiteboard class-hierarchy question?</strong></summary>

Clarify requirements, identify who the callers are, pinpoint what varies, and explicitly state your assumptions and what you are leaving out of scope.
</details>

<details>
<summary><strong>2. When scanning a problem statement, how do you map English words to OOP constructs?</strong></summary>

Nouns become candidate classes/entities, verbs become methods/responsibilities, and "or" choices (e.g., "email or SMS or push") signal an abstraction/interface.
</details>

<details>
<summary><strong>3. Why is an inheritance tree like <code>FullTimeRemoteSalariedEmployee</code> a whiteboard red flag?</strong></summary>

Combinatorial subclassing explodes as dimensions multiply. Instead, compose behaviours (e.g., <code>Employee</code> holds a <code>PayStrategy</code> and <code>BonusPolicy</code>).
</details>

<details>
<summary><strong>4. How do you prove Open/Closed on the whiteboard after drawing your hierarchy?</strong></summary>

Walk through adding one new concrete type (e.g., a new <code>SlackChannel</code> or <code>Pentagon</code>) and show that the manager/dispatcher loop needs zero edits.
</details>

<details>
<summary><strong>5. What is a common Liskov Substitution trap in shape or notification hierarchies?</strong></summary>

Inheriting a method that does not apply (e.g., <code>Square.set_width</code> or <code>ReadOnlyChannel.send</code> throwing <code>NotImplementedError</code>); split into smaller capability interfaces instead.
</details>

<details>
<summary><strong>6. How should you close a whiteboard OOP design?</strong></summary>

Write out the core hot method cleanly, name one concrete architectural trade-off of your design, and explain how you would unit test it using an in-memory fake.
</details>

---

## Summary

- Follow the **6-step whiteboard playbook**: clarify scope, extract nouns/verbs, isolate what varies behind an abstraction, compose behaviours, prove extension, and state trade-offs.
- Keep inheritance shallow (**≤ 2 levels**) and use **composition** when multiple axes vary (e.g., employee role vs. pay calculation).
- Avoid **whiteboard smells**: type enums with `switch`, `isinstance` chains, God managers, and overrides that throw `NotSupported`.
- Always finish by writing out the **hot method** and showing how a fake collaborator makes it unit-testable.

## Go deeper on the site

- [24.10 · Rapid Fire: the OOP Revision Sheet](../10-rapid-fire-oop-revision-sheet/README.md): the previous lecture
- [Track 24 overview](../README.md)

## Further reading

- [Microsoft Learn: Object-Oriented Programming in C#](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/tutorials/oop)
- [Python Documentation: The Python Standard Library — Abstract Base Classes](https://docs.python.org/3/library/abc.html)
- [Martin Fowler: Polymorphism](https://martinfowler.com/bliki/Polymorphism.html)
- [Refactoring.Guru: Strategy Pattern](https://refactoring.guru/design-patterns/strategy)
- [Robert C. Martin: The Liskov Substitution Principle](https://web.archive.org/web/20150906155800/http://www.objectmentor.com/resources/articles/lsp.pdf)


## Next

**[Back to the track overview](../README.md)**: pick the next track.
