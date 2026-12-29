> **Track:** [25 · Design Patterns, One at a Time](../README.md) · **Part 9 of 30**

# 25.9 · Bridge

<!-- hero: lld -->
**Low-Level Design · Lecture 25.9 · 25 minutes** · Prerequisites: [25.8 · Adapter](../08-adapter/README.md).

> [!sixty]
> 1. **Bridge** splits what you draw (shapes) from how you draw it (renderers).
> 2. The abstraction holds a reference to an implementation object.
> 3. It avoids a class explosion: shapes x renderers becomes shapes + renderers.
> 4. Choose it when two dimensions vary independently.
> 5. It looks like Strategy; the intent is a long-lived split of two hierarchies.

> [!TIP]
> **Study pack** · [Design patterns · 09 · PDF](/notes/lld-study-pack/pattern-09-bridge.pdf)

## Roadmap

Bridge answers the class explosion: three shapes times four renderers is twelve classes if you inherit, and seven if you split them. It separates an abstraction from its implementation so each varies independently.

After this lecture you will be able to:

- spot an M by N class explosion
- split abstraction and implementation
- hold the implementation by composition
- tell Bridge from Adapter and Strategy
- say when the extra layer is not worth it

> [!key] **Two hierarchies, joined by a reference.** M plus N classes instead of M times N.

<!-- play: lld-pattern-selector-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw `Shape` holding a `Renderer` and count the classes against the inheritance version.


## A puzzle: two shapes, two renderers, four classes avoided

A `Circle` is drawn by an SVG renderer and an ASCII renderer. How many classes does each approach need, and what does each draw?

```python
class Renderer:
    def circle(self, r):
        raise NotImplementedError


class SvgRenderer(Renderer):
    def circle(self, r):
        return f"<circle r={r}>"


class AsciiRenderer(Renderer):
    def circle(self, r):
        return f"(o) r={r}"


class Shape:                           # abstraction holds a renderer
    def __init__(self, renderer):
        self.renderer = renderer


class Circle(Shape):
    def __init__(self, renderer, r):
        super().__init__(renderer)
        self.r = r

    def draw(self):
        return self.renderer.circle(self.r)


print(Circle(SvgRenderer(), 3).draw(), Circle(AsciiRenderer(), 3).draw())
# 2 shapes x 2 renderers needs 2 + 2 classes with a bridge, not 4
```

<details>
<summary>Answer</summary>

```text
<circle r=3> (o) r=3
```

Both renderers draw the same circle with different output (`<circle r=3>` and `(o) r=3`) without any `SvgCircle` or `AsciiCircle` class. With two shapes and two renderers a subclass-per-combination needs four classes; the bridge needs two shapes plus two renderers. Add a third renderer and it is one class, not one per shape.

</details>

---

## 1. Why This Matters: The Interview Trap

"What problem does the Bridge pattern solve, how does it prevent a combinatorial class explosion, and how do you differentiate Bridge from Adapter during a system architecture round?"

Junior candidates typically provide vague, textbook answers:
> *"Bridge connects two things together using an interface. It is just like the Adapter pattern because both use composition and wrap another object."*

This response fails to demonstrate understanding of **orthogonal dimensions of change, software evolution, and architectural intent**. An interviewer asks about the Bridge pattern to evaluate whether you can structure multi-platform, highly extensible systems without succumbing to inheritance bloat:

1. **The Combinatorial Class Explosion ($M \times N$ Trap):**
   Imagine building a vector graphics suite. You have $M$ shapes (`Circle`, `Rectangle`, `Triangle`) and $N$ platform rendering engines (`RasterRenderer`, `VectorRenderer`, `DirectXRenderer`). If you rely on inheritance to combine them, you must create a subclass for every single permutation:
   - `RasterCircle`, `VectorCircle`, `DirectXCircle`
   - `RasterRectangle`, `VectorRectangle`, `DirectXRectangle`
   - `RasterTriangle`, `VectorTriangle`, `DirectXTriangle`
   
   This creates $M \times N = 9$ classes. If you add 2 new shapes and 2 new renderers, your class count balloons to $5 \times 5 = 25$ classes. Maintenance becomes an unmitigated disaster.
2. **The Bridge Decoupling Solution ($M + N$):**
   Bridge breaks the hierarchy into two independent, parallel dimensions:
   - **The Abstraction Hierarchy:** High-level domain concepts (`Shape`, `Circle`, `Rectangle`).
   - **The Implementor Hierarchy:** Low-level execution primitives (`IRenderer`, `VectorRenderer`, `RasterRenderer`).
   
   The `Shape` class holds a reference (the **Bridge**) to an `IRenderer`. Now, adding a new shape requires only 1 class. Adding a new renderer requires only 1 class. Total classes: $M + N = 5 + 5 = 10$ instead of 25.
3. **Bridge vs. Adapter (The Classic Mix-up):**
   - **Bridge is proactive (designed up front):** You know beforehand that an abstraction and its platform implementation will evolve separately, so you split them into two orthogonal hierarchies.
   - **Adapter is retroactive (fitted after the fact):** You have two existing, independently developed, incompatible interfaces, and you write a wrapper class so they can collaborate without changing existing code.

### Structural Pattern Taxonomy: Bridge vs. Adapter vs. Strategy vs. Facade

| Pattern | Design Timing | Interface Intent | Hierarchy Structure |
| :--- | :--- | :--- | :--- |
| **Bridge** | **Up front** (proactive architecture) | Separates high-level control operations from low-level execution primitives. | **Two parallel hierarchies** connected via a composition reference. |
| **Adapter** | **After the fact** (retroactive integration) | Changes/converts an incompatible interface to match a client's target interface. | Wraps an existing, unmodifiable class (Adaptee). |
| **Strategy** | Up front or refactored | Swaps interchangeable algorithms or business calculations within an entity. | Single abstraction holding interchangeable algorithm implementations. |
| **Facade** | After the fact or up front | Simplifies access by providing a unified high-level doorway to a complex subsystem. | Single class coordinating multiple subsystem classes. |

---

## 1A. The Visual Story: Problem -> Analogy -> Solution

### The Problem (Why Naive Code Explodes)

Suppose you are building a cross-platform UI drawing engine with two independent dimensions: **Shape** (`Circle`, `Square`) and **Color** (`Red`, `Blue`). If you try to model every combination using inheritance, you immediately create 4 subclasses: `RedCircle`, `BlueCircle`, `RedSquare`, `BlueSquare`. Now product management asks for `Triangle` and `Green`. Suddenly you need $3 \times 3 = 9$ classes. Add 2 more shapes and 2 more colors, and you are maintaining $5 \times 5 = 25$ tightly coupled subclasses! Every new dimension multiplies your codebase ($M \times N$) because two orthogonal concepts are fused into a single inheritance tree.

### Real-World Analogy

Think of a **universal remote control and TVs** (or **shapes and paintbrushes**). Instead of manufacturing a hardcoded `SonyBasicRemote`, `SonyTouchRemote`, `SamsungBasicRemote`, and `SamsungTouchRemote`, the industry splits the two dimensions: the **Remote** (Abstraction: `BasicRemote`, `AdvancedRemote`) holds a wireless link to a **Device** (Implementation: `SonyTV`, `SamsungTV`, `LGTV`). Upgrading the remote does not require rebuilding the TV, and buying a new TV brand works with every existing remote.

### Visual Problem -> Solution Diagram

**Before: M x N Subclass Explosion**

```mermaid
flowchart LR
    S0["Shape"] --> RC["RedCircle"]
    S0 --> BC["BlueCircle"]
    S0 --> RS["RedSquare"]
    S0 --> BS["BlueSquare"]
```

**After: M + N Bridge Composition**

```mermaid
flowchart LR
    Shape["Shape\n(holds color: IColor)"] --> Circle["Circle"]
    Shape --> Square["Square"]
    Shape -->|"delegates fill()"| Color["IColor"]
    Color --> Red["Red"]
    Color --> Blue["Blue"]
```

### Applicability & Pattern Relations

- **Use when:** You want to divide and organize a monolithic class that has several variants of some functionality (e.g., cross-platform GUI + OS APIs, or Notifications + Delivery Channels).
- **Use when:** You need to extend a class in several orthogonal (independent) dimensions without causing an $M \times N$ subclass explosion.
- **Use when:** You need to switch implementations at runtime (e.g., swapping `RasterRenderer` for `VectorRenderer` on the fly).
- **Relations with Other Patterns:** **Bridge** is designed *up front* to let two hierarchies evolve independently, whereas **Adapter** is retrofitted *later* to connect incompatible classes; **Abstract Factory** can work with **Bridge** when a specific abstraction only pairs with certain implementations; **Strategy** swaps a single algorithm, whereas **Bridge** separates two full class hierarchies.

---

## 2. Visual Mental Model / Taxonomic Comparison

The diagram below contrasts the naive subclassing approach (which leads to a combinatorial explosion) with the decoupled Bridge architecture.

**Anti-Pattern: Combinatorial Class Explosion (M x N Inheritance)**

```mermaid
flowchart LR
    BaseShape["Shape"] --> RC["RasterCircle"]
    BaseShape --> VC["VectorCircle"]
    BaseShape --> RR["RasterRectangle"]
    BaseShape --> VR["VectorRectangle"]
```

**Bridge Pattern: Abstraction Hierarchy (Domain Logic)**

```mermaid
flowchart TD
    Shape["<<abstract>> Shape\n- _renderer: IRenderer\n+ Draw(): string\n+ Resize(factor)"] --> Circle["Circle\n- Radius: double"]
    Shape --> Rectangle["Rectangle\n- Width: double\n- Height: double"]
    Shape -->|"The Bridge"| IRenderer["<<interface>> IRenderer"]
```

**Bridge Pattern: Implementor Hierarchy (Platform Engine)**

```mermaid
flowchart TD
    IRenderer["<<interface>> IRenderer\n+ RenderCircle(r)\n+ RenderRectangle(w, h)"]
    Vector["VectorRenderer\n(SVG / Bezier)"] -.->|implements| IRenderer
    Raster["RasterRenderer\n(Pixel Grid)"] -.->|implements| IRenderer
```

### Class Explosion Comparison Matrix

| Shapes ($M$) | Renderers ($N$) | Naive Inheritance Classes ($M \times N$) | Bridge Pattern Classes ($M + N$) | Class Reduction |
| :--- | :--- | :--- | :--- | :--- |
| 3 | 2 | $3 \times 2 = 6$ | $3 + 2 = 5$ | 1 fewer class |
| 5 | 4 | $5 \times 4 = 20$ | $5 + 4 = 9$ | **55% reduction** |
| 10 | 6 | $10 \times 6 = 60$ | $10 + 6 = 16$ | **73% reduction** |
| 20 | 10 | $20 \times 10 = 200$ | $20 + 10 = 30$ | **85% reduction** |

---

## 3. Code Implementation

In the following example, we build a cross-platform graphics subsystem. The **Abstraction Hierarchy** defines mathematical domain shapes (`Shape`, `Circle`, `Rectangle`), while the **Implementor Hierarchy** defines low-level platform rendering primitives (`Renderer`, `VectorRenderer`, `RasterRenderer`). The abstraction delegates drawing primitives across the bridge without knowing platform implementation details.

````carousel
```python
from abc import ABC, abstractmethod
from typing import List


# ========================================================
# IMPLEMENTOR HIERARCHY (Platform Rendering Engine)
# ========================================================
class Renderer(ABC):
    """The Implementor interface defining low-level platform rendering primitives."""

    @abstractmethod
    def render_circle(self, radius: float) -> str:
        pass

    @abstractmethod
    def render_rectangle(self, width: float, height: float) -> str:
        pass


class VectorRenderer(Renderer):
    """Concrete Implementor: Renders shapes as vector SVG commands."""

    def render_circle(self, radius: float) -> str:
        return f"[Vector] Drawing <circle r='{radius:.1f}' /> as mathematical Bezier curves."

    def render_rectangle(self, width: float, height: float) -> str:
        return f"[Vector] Drawing <rect width='{width:.1f}' height='{height:.1f}' /> with vector paths."


class RasterRenderer(Renderer):
    """Concrete Implementor: Renders shapes as raster pixel buffers."""

    def render_circle(self, radius: float) -> str:
        return f"[Raster] Plotting pixels for circle radius {radius:.1f} using midpoint algorithm."

    def render_rectangle(self, width: float, height: float) -> str:
        return f"[Raster] Filling pixel grid for rectangle {width:.1f}x{height:.1f} into frame buffer."


# ========================================================
# ABSTRACTION HIERARCHY (Domain Concepts)
# ========================================================
class Shape(ABC):
    """The Abstraction: Maintains a reference (Bridge) to the Implementor."""

    def __init__(self, renderer: Renderer) -> None:
        self._renderer = renderer

    @abstractmethod
    def draw(self) -> str:
        pass

    @abstractmethod
    def resize(self, factor: float) -> None:
        pass


class Circle(Shape):
    """Refined Abstraction."""

    def __init__(self, radius: float, renderer: Renderer) -> None:
        super().__init__(renderer)
        self.radius = radius

    def draw(self) -> str:
        return self._renderer.render_circle(self.radius)

    def resize(self, factor: float) -> None:
        self.radius *= factor


class Rectangle(Shape):
    """Refined Abstraction."""

    def __init__(self, width: float, height: float, renderer: Renderer) -> None:
        super().__init__(renderer)
        self.width = width
        self.height = height

    def draw(self) -> str:
        return self._renderer.render_rectangle(self.width, self.height)

    def resize(self, factor: float) -> None:
        self.width *= factor
        self.height *= factor


def main() -> None:
    # Renderers (Implementors)
    vector = VectorRenderer()
    raster = RasterRenderer()

    # Shapes (Abstractions) composed across Renderers via the Bridge
    shapes: List[Shape] = [
        Circle(5.0, vector),
        Circle(5.0, raster),
        Rectangle(10.0, 4.0, vector),
        Rectangle(10.0, 4.0, raster),
    ]

    for shape in shapes:
        print(shape.draw())

    print("\n--- After Resizing Circle (2x) ---")
    circle = shapes[0]
    circle.resize(2.0)
    print(circle.draw())


if __name__ == "__main__":
    main()
```
<!-- slide -->
```csharp
using System;
using System.Collections.Generic;

namespace BridgeDemo;

// ========================================================
// IMPLEMENTOR HIERARCHY (Platform Rendering Engine)
// ========================================================
public interface IRenderer
{
    string RenderCircle(double radius);
    string RenderRectangle(double width, double height);
}

public class VectorRenderer : IRenderer
{
    public string RenderCircle(double radius) =>
        $"[Vector] Drawing <circle r='{radius:F1}' /> as mathematical Bezier curves.";

    public string RenderRectangle(double width, double height) =>
        $"[Vector] Drawing <rect width='{width:F1}' height='{height:F1}' /> with vector paths.";
}

public class RasterRenderer : IRenderer
{
    public string RenderCircle(double radius) =>
        $"[Raster] Plotting pixels for circle radius {radius:F1} using midpoint algorithm.";

    public string RenderRectangle(double width, double height) =>
        $"[Raster] Filling pixel grid for rectangle {width:F1}x{height:F1} into frame buffer.";
}

// ========================================================
// ABSTRACTION HIERARCHY (Domain Concepts)
// ========================================================
public abstract class Shape
{
    // The Bridge: Reference to the Implementor interface
    protected readonly IRenderer Renderer;

    protected Shape(IRenderer renderer)
    {
        Renderer = renderer;
    }

    public abstract string Draw();
    public abstract void Resize(double factor);
}

public class Circle : Shape
{
    public double Radius { get; private set; }

    public Circle(double radius, IRenderer renderer) : base(renderer)
    {
        Radius = radius;
    }

    public override string Draw() => Renderer.RenderCircle(Radius);

    public override void Resize(double factor) => Radius *= factor;
}

public class Rectangle : Shape
{
    public double Width { get; private set; }
    public double Height { get; private set; }

    public Rectangle(double width, double height, IRenderer renderer) : base(renderer)
    {
        Width = width;
        Height = height;
    }

    public override string Draw() => Renderer.RenderRectangle(Width, Height);

    public override void Resize(double factor)
    {
        Width *= factor;
        Height *= factor;
    }
}

public static class Program
{
    public static void Main()
    {
        // Renderers (Implementors)
        IRenderer vector = new VectorRenderer();
        IRenderer raster = new RasterRenderer();

        // Shapes (Abstractions) composed across Renderers via the Bridge
        var shapes = new List<Shape>
        {
            new Circle(5.0, vector),
            new Circle(5.0, raster),
            new Rectangle(10.0, 4.0, vector),
            new Rectangle(10.0, 4.0, raster)
        };

        foreach (var shape in shapes)
        {
            Console.WriteLine(shape.Draw());
        }

        Console.WriteLine("\n--- After Resizing Circle (2x) ---");
        var circle = shapes[0];
        circle.Resize(2.0);
        Console.WriteLine(circle.Draw());
    }
}
```
````

**Expected Output (Both Languages):**
```text
[Vector] Drawing <circle r='5.0' /> as mathematical Bezier curves.
[Raster] Plotting pixels for circle radius 5.0 using midpoint algorithm.
[Vector] Drawing <rect width='10.0' height='4.0' /> with vector paths.
[Raster] Filling pixel grid for rectangle 10.0x4.0 into frame buffer.

--- After Resizing Circle (2x) ---
[Vector] Drawing <circle r='10.0' /> as mathematical Bezier curves.
```

---

## 3A. Where It Is Used, Why It Exists & Progressive Buildup

### Where It Is Used (Real-World Systems & LLD Interviews)

| Domain / Ecosystem | Concrete Real-World Usage | LLD Interview Problem Where You Use It |
| :--- | :--- | :--- |
| **.NET / C#** | `ILogger` (Abstraction) vs `ILoggerProvider` (Implementor), EF Core `DbContext` vs `SqlServer`/`Npgsql` SQL generators, `DbConnection` vs native drivers. | Design a cross-platform Notification Engine (`Urgent`, `Digest`, `Promo` × `Email`, `SMS`, `Push`, `Slack`). |
| **Python** | `logging.Logger` vs `logging.Handler` (`StreamHandler`, `SocketHandler`), PEP 249 DB-API vs `psycopg2`/`sqlite3`, `PyQt` vs OS windowing. | Design a Universal Remote Control (`BasicRemote`, `VoiceRemote` × `TV`, `Projector`, `Soundbar`). |
| **Go** | `log/slog.Logger` vs `slog.Handler` (`JSONHandler`, `TextHandler`), `database/sql` vs `pgx`/`go-sql-driver`. | Design a Multi-Cloud Infrastructure Provisioner (`WebTier`, `WorkerPool` × `AWS`, `GCP`, `Azure`). |
| **TypeScript / Node.js** | React Reconciler vs Renderers (`react-dom`, `react-native`), Knex/Drizzle Query Builder vs Dialect Drivers, Winston Logger vs Transports. | Design a Report Exporter (`InvoiceReport`, `AuditReport` × `PDF`, `CSV`, `HTML`). |

### Why It Is Used — The Step-by-Step Buildup (Before -> Pain -> Pattern)

#### Stage 0: Naive Code ($M \times N$ Inheritance Explosion)
```python
class UrgentEmailNotification:
    def send(self, msg: str) -> str:
        return f"[EMAIL][URGENT] {msg.upper()}"


class UrgentSmsNotification:
    def send(self, msg: str) -> str:
        return f"[SMS][URGENT] {msg.upper()}"


class DigestEmailNotification:
    def send(self, msg: str) -> str:
        return f"[EMAIL][DIGEST] {msg}"


class DigestSmsNotification:
    def send(self, msg: str) -> str:
        return f"[SMS][DIGEST] {msg}"
```

#### What Breaks as Requirements Arrive
- **Requirement 2 (Add `SecurityAlert`, `Promo` message types AND `Slack`, `Push` channels):** You now have $4 \text{ types} \times 4 \text{ channels} = 16$ classes. Adding one more channel forces 4 new classes.
- **Requirement 3 (Add `[P1]` prefix + retry metadata to all `Urgent` notifications):** You must hunt down and edit `UrgentEmailNotification`, `UrgentSmsNotification`, `UrgentSlackNotification`, and `UrgentPushNotification` separately.

#### Step-by-Step Refactoring to Bridge
1. **Extract the Implementor Hierarchy:** Define `DeliveryChannel` (`EmailChannel`, `SmsChannel`, `SlackChannel`) for low-level transport.
2. **Build the Abstraction Hierarchy:** Define `Notification` holding `self._channel: DeliveryChannel`, with subclasses `UrgentNotification` and `DigestNotification` owning message formatting.
3. **Compose at Runtime:** `UrgentNotification(SlackChannel())` gives $M + N$ classes instead of $M \times N$.

### Progressive Real-World Examples

#### Example A: Simple Core — Universal Remote × Device Bridge
Separates remote control capabilities (`Remote`, `MuteableRemote`) from hardware devices (`TV`, `SmartSpeaker`).

```python
from typing import Protocol


class Device(Protocol):
    def set_volume(self, level: int) -> None: ...
    def get_volume(self) -> int: ...


class TV:
    def __init__(self) -> None:
        self._vol = 20

    def set_volume(self, level: int) -> None:
        self._vol = max(0, min(100, level))

    def get_volume(self) -> int:
        return self._vol


class Remote:
    def __init__(self, device: Device) -> None:
        self._device = device

    def volume_up(self) -> int:
        self._device.set_volume(self._device.get_volume() + 10)
        return self._device.get_volume()


class MuteableRemote(Remote):
    def mute(self) -> int:
        self._device.set_volume(0)
        return self._device.get_volume()


remote = MuteableRemote(TV())
assert remote.volume_up() == 30
assert remote.mute() == 0
```

#### Example B: Production Backend — Telemetry Event × Sink Bridge
Decouples domain telemetry formatting (`AuditEvent`, `MetricEvent`) from output sinks (`InMemorySink`, `JsonLineSink`).

```python
import json
from abc import ABC, abstractmethod
from typing import Protocol


class TelemetrySink(Protocol):
    def write(self, kind: str, payload: dict[str, object]) -> None: ...


class InMemorySink:
    def __init__(self) -> None:
        self.lines: list[str] = []

    def write(self, kind: str, payload: dict[str, object]) -> None:
        self.lines.append(f"{kind}:{json.dumps(payload, sort_keys=True)}")


class TelemetryEvent(ABC):
    def __init__(self, sink: TelemetrySink) -> None:
        self._sink = sink

    @abstractmethod
    def emit(self) -> None: ...


class AuditEvent(TelemetryEvent):
    def __init__(self, sink: TelemetrySink, actor: str, action: str) -> None:
        super().__init__(sink)
        self.actor = actor
        self.action = action

    def emit(self) -> None:
        self._sink.write("AUDIT", {"actor": self.actor, "action": self.action})


sink = InMemorySink()
AuditEvent(sink, actor="alice", action="DELETE_KEY").emit()
assert sink.lines == ['AUDIT:{"action": "DELETE_KEY", "actor": "alice"}']
```

#### Example C: Classic LLD Interview Problem — Multi-Channel Notification Engine
Solves the classic $M \times N$ notification problem: message urgency/formatting varies independently from delivery channels.

```python
from abc import ABC, abstractmethod
from typing import Protocol


class DeliveryChannel(Protocol):
    def deliver(self, subject: str, body: str) -> str: ...


class EmailChannel:
    def deliver(self, subject: str, body: str) -> str:
        return f"EMAIL({subject}): {body}"


class SlackChannel:
    def deliver(self, subject: str, body: str) -> str:
        return f"SLACK(#alerts) *{subject}* - {body}"


class Notification(ABC):
    def __init__(self, channel: DeliveryChannel) -> None:
        self._channel = channel

    @abstractmethod
    def notify(self, message: str) -> str: ...


class UrgentNotification(Notification):
    def notify(self, message: str) -> str:
        return self._channel.deliver("P1-URGENT", message.upper())


class DigestNotification(Notification):
    def notify(self, message: str) -> str:
        return self._channel.deliver("Daily Digest", message)


assert UrgentNotification(SlackChannel()).notify("db down") == "SLACK(#alerts) *P1-URGENT* - DB DOWN"
assert DigestNotification(EmailChannel()).notify("3 jobs ok") == "EMAIL(Daily Digest): 3 jobs ok"
```

---

## 4. Where You Already Use It

- **In .NET:**
  - `Microsoft.Extensions.Logging.ILogger` vs. `ILoggerProvider`: The application interacts with `ILogger` (high-level abstraction exposing `LogInformation`, `LogError`, scopes), while logging providers (`ConsoleLoggerProvider`, `EventLogLoggerProvider`, `AzureBlobLoggerProvider`) implement low-level writing sinks. Both hierarchies evolve independently without breaking each other.
  - **Entity Framework Core Database Providers:** High-level abstractions like `DbContext`, `DbSet<T>`, and LINQ query expression trees are completely decoupled from relational SQL generators (`SqlServerQuerySqlGenerator`, `NpgsqlQuerySqlGenerator`, `SqliteQuerySqlGenerator`). Adding a new database provider requires implementing the low-level provider interface, without changing any EF Core query abstractions.
  - `System.Data.Common.DbConnection` and `DbCommand`: Client code operates against generic database abstractions, while concrete drivers (`SqlConnection`, `NpgsqlConnection`, `OracleConnection`) bridge the operations to native wire protocols.

- **In Python:**
  - **Python Database API Specification (PEP 249):** The Python standard specifies abstract `Connection` and `Cursor` interfaces. Concrete driver packages (`psycopg2`, `sqlite3`, `mysqlclient`) implement the low-level C-bindings and socket wire protocols across the bridge.
  - `logging.Logger` vs. `logging.Handler`: Applications call `logger.info("message")` on `Logger` (the abstraction), which delegates through an internal bridge to one or more `Handler` instances (`StreamHandler`, `SocketHandler`, `SysLogHandler`).
  - **GUI Toolkits (`wxPython`, `PyQt`, `tkinter`):** The cross-platform GUI framework exposes high-level abstractions (`Button`, `Window`, `Canvas`) which bridge down to native OS window managers (Win32 API on Windows, Cocoa on macOS, X11/Wayland on Linux).

---

## 5. Pitfalls and When Not to Use It

1. **Premature Over-Engineering on Single-Dimension Hierarchies:**
   - If your application only has one platform implementation and there is no foreseeable requirement to support multiple platforms or renderers, splitting code into Abstraction and Implementor hierarchies introduces unnecessary indirection, interfaces, and boilerplate.
2. **Confusing Bridge with Strategy:**
   - Both patterns leverage composition, but their architectural scopes differ:
     - **Strategy** encapsulates interchangeable algorithms within a single domain entity (e.g., swapping a sorting algorithm or tax calculation).
     - **Bridge** splits an entire domain concept into **two distinct, independently evolving class hierarchies** (e.g., Domain Entities on one side, Platform Drivers on the other).
3. **Leaking Implementor Primitives into the Abstraction:**
   - If `Shape` needs to know whether the renderer uses DirectX memory buffers or SVG string tags, the abstraction has leaked. The Implementor interface must provide primitive operations that are generic enough to accommodate all present and future implementations.
4. **Indirection Performance Overhead:**
   - Every operation must jump across an interface boundary and virtual dispatch table. In extreme high-frequency trading loops or real-time 3D game rendering loops executing 60 million draw calls per second, direct static dispatch or branch-free inlining may be preferred.

---

## 6. Exercises & Practical Drills

### Drill 1: The Combinatorial Math Calculation
An enterprise messaging platform supports 4 message types: `AlertMessage`, `WelcomeMessage`, `InvoiceMessage`, and `SecurityReportMessage`. It delivers messages across 5 channels: `Email`, `SMS`, `Slack`, `PushNotification`, and `WhatsApp`.

1. How many classes are required using naive inheritance?
2. How many classes are required using the Bridge pattern?

<details>
<summary>Answer</summary>

1. **Naive Inheritance ($M \times N$):**  
   Each message type must be subclassed for every delivery channel:  
   $$4 \times 5 = 20\text{ concrete classes (plus the base class = 21)}.$$
2. **Bridge Pattern ($M + N$):**  
   - Message Abstraction hierarchy: 1 abstract base `Message` + 4 concrete subclasses = 5 classes.
   - Message Sender Implementor hierarchy: 1 interface `IMessageTransport` + 5 concrete sender classes = 6 classes.  
   $$\text{Total classes} = 5 + 6 = 11\text{ classes}.$$

The Bridge pattern achieves a **45% reduction in total classes** while eliminating duplicate code across channels.
</details>

### Drill 2: Adding a 3D Canvas Renderer
Extend the lesson code by adding a `SvgFileRenderer` implementor. Do you need to modify `Circle` or `Rectangle`?

<details>
<summary>Answer</summary>

No! Neither `Circle` nor `Rectangle` changes. You only create a new class implementing the implementor interface:

```csharp
public class SvgFileRenderer : IRenderer
{
    private readonly string _filePath;
    public SvgFileRenderer(string filePath) => _filePath = filePath;

    public string RenderCircle(double radius) =>
        $"[SVG File: {_filePath}] <circle r='{radius}' fill='blue' />";

    public string RenderRectangle(double width, double height) =>
        $"[SVG File: {_filePath}] <rect width='{width}' height='{height}' fill='red' />";
}
```

You can now immediately invoke `new Circle(5.0, new SvgFileRenderer("output.svg")).Draw();`. The Open/Closed Principle is preserved.
</details>

### Drill 3: Bridge vs. Adapter Decision Drill
During a system architecture interview, you are asked:  
*"We have an existing internal billing system with an `IInvoiceGenerator` interface, and we just acquired a legacy accounting package that has an incompatible `LegacyBillPrinter` class. Would you use Bridge or Adapter?"*

<details>
<summary>Answer</summary>

Use the **Adapter Pattern**.

**Rationale:**
- This is a **retrospective / retroactive** integration problem between two existing, incompatible classes.
- You are not designing two parallel, evolving hierarchies up front; you are wrapping a legacy, unmodifiable class (`LegacyBillPrinter`) so that it conforms to your established domain interface (`IInvoiceGenerator`).
</details>

---

## 7. Interview Questions & Model Answers

<details>
<summary><strong>1. What problem does the Bridge pattern solve? [BASIC]</strong></summary>

The Bridge pattern solves the **combinatorial class explosion** that occurs when a domain concept has two independent, orthogonal dimensions of variation—typically categorized as an **Abstraction** (high-level business rules or domain entities) and an **Implementation** (low-level platform execution, hardware interfaces, or persistence drivers).

If you combine these two dimensions using standard class inheritance, you require $M \times N$ classes (for example, $M$ shapes times $N$ rendering engines). Adding a new shape or a new renderer requires creating multiple redundant subclasses.

The Bridge pattern replaces this inheritance explosion with composition: it splits the domain into two separate, parallel class hierarchies. The Abstraction hierarchy maintains a reference—the bridge—to the Implementor interface. As a result, extending the domain requires only $M + N$ classes, allowing the abstraction and the implementation to vary and evolve completely independently without modifying existing code.

</details>

<details>
<summary><strong>2. What is the difference between Bridge and Adapter? [BASIC]</strong></summary>

While both Bridge and Adapter use object composition to delegate calls across an interface boundary, their architectural intent and lifecycle timing are fundamentally different:

1. **Design Timing:**
   - **Bridge is designed up front (proactively):** You design a Bridge at the architectural phase before code is written, intentionally separating high-level domain abstractions from low-level platform implementations so both can evolve independently.
   - **Adapter is applied after the fact (retroactively):** You use an Adapter to make two existing, incompatible interfaces collaborate without altering their source code, commonly when integrating third-party SDKs or legacy systems.
2. **Hierarchy Cardinality:**
   - **Bridge manages two parallel hierarchies:** It links an Abstraction hierarchy ($M$ classes) to an Implementor hierarchy ($N$ classes).
   - **Adapter typically manages a single target:** It wraps a single concrete adaptee to translate its interface to match a client's target interface.
3. **Interface Intent:**
   - **Bridge** separates abstraction from implementation (the abstraction often provides higher-level control methods while the implementor provides primitive building blocks).
   - **Adapter** changes an interface to match an existing contract.

</details>

<details>
<summary><strong>3. You have Email/SMS/Push notifications, each in Urgent and Digest flavours. How do you avoid 6 classes? [SCENARIO]</strong></summary>

Make `Notification` (Urgent, Digest) the abstraction and `Channel` (Email, SMS, Push) the implementor, and give the notification a channel. You write 2 + 3 classes, and combinations are free.

</details>

<details>
<summary><strong>4. Bridge and Strategy have the same shape. How do you tell them apart? [TRICKY]</strong></summary>

Strategy swaps one *algorithm* inside a single class. Bridge separates two whole *hierarchies* (what it is vs how it's done) that both keep growing. Intent and scale differ, not the UML.

</details>

<details>
<summary><strong>5. What is the "M×N explosion"? [BASIC]</strong></summary>

With inheritance only, every combination of two varying dimensions needs its own subclass (3 shapes × 4 renderers = 12 classes). Bridge turns that into 3 + 4 classes plus composition.

</details>

<details>
<summary><strong>6. Bridge vs Adapter in one sentence? [BASIC]</strong></summary>

Bridge is designed up front to let abstraction and implementation vary; Adapter is applied later to make an existing incompatible class fit.

</details>

---

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Bridge: Shapes That Draw Through Any Renderer](/practice/code/bridge-shapes-renderers/):** the shape side: validate sizes, delegate drawing, swap or scale without touching the renderer.
- **[Bridge: One Remote for Every Device](/practice/code/bridge-remote-devices/):** a basic and an advanced remote with mute that work with any device.
- **[Bridge: Reports and Output Formats That Vary Separately](/practice/code/bridge-report-outputs/):** two reports and two formats, every pair works.

More practice on the same ideas:

- **[Payment Gateway Adapters](/practice/code/lld-payment-adapters/):** compare the two-sided split with adaptation.
- **[Stackable Text Decorators](/practice/code/lld-text-decorators/):** another way to vary behaviour.
- **[Shipping Strategies](/practice/code/lld-shipping-strategies/):** strategy, the close cousin of bridge.
- **[UML: Choose the Relationship](/practice/code/uml-choose-the-relationship/):** draw the has-a link between the two sides.

For more practice, take the full quiz set [Design patterns: Bridge](/practice/quiz/lld-pattern-bridge/) (16 questions).

---

## Try it

Run this: 2 shapes × 2 renderers is 4 combinations, but only 4 classes (not 4 subclasses of each). Then redraw it in [LLD Studio](/tools/lld-studio/); the [track hub](../README.md) has the pattern-choice drills.

```python
class SvgRenderer:
    def circle(self, r): return f"<circle r={r}/>"
class AsciiRenderer:
    def circle(self, r): return f"O({r})"

class Circle:                                    # abstraction holds a bridge to implementation
    def __init__(self, r, renderer): self.r, self.renderer = r, renderer
    def draw(self): return self.renderer.circle(self.r)

assert Circle(2, SvgRenderer()).draw() == "<circle r=2/>"
assert Circle(2, AsciiRenderer()).draw() == "O(2)"
```

---

## What you'd say in two minutes

> "Bridge splits an abstraction from its implementation so the two hierarchies vary independently. If I have three shapes and four renderers, inheritance gives twelve classes, while a bridge gives seven: the shape holds a renderer. I use composition for the link. It differs from Adapter because I design both sides up front rather than fitting an existing class."

## One-page cheat sheet

```text
BRIDGE   Abstraction --has-a--> Implementor   (two hierarchies, one link)
Problem: Shape x Renderer, Notification x Channel -> M*N subclasses
Fix: composition; pick either side independently, even at runtime
Designed UP FRONT | Adapter is a retrofit AFTER the fact
Looks like Strategy; difference is intent (structure of 2 hierarchies vs 1 algorithm)
.NET/Py: ILogger sinks, DB drivers, GUI toolkits
```

---

## Check yourself

> [!check]
> - I can spot an M by N class explosion
> - I can split abstraction and implementation
> - I can hold the implementation by composition
> - I can tell Bridge from Adapter and Strategy
> - I can say when the extra layer is not worth it

> [!cheatsheet] Bridge — Master Cheat Sheet
> ### 1. Defeating the $M \times N$ Explosion
> - **Problem:** Inheriting across two orthogonal dimensions ($M$ shapes $\times$ $N$ renderers, or $M$ message types $\times$ $N$ channels) creates $M \times N$ subclasses.
> - **Solution:** Split into an **Abstraction** hierarchy ($M$) holding a composition reference to an **Implementor** interface ($N$), reducing total classes to $M + N$.
> - **Timing:** Designed **up front** so both hierarchies evolve independently (unlike Adapter, which retrofits incompatible existing code).
>
> ### 2. Interview Verification Checklist
> - [ ] Show the $M \times N \to M + N$ class count reduction with a concrete example (e.g., 4 messages $\times$ 5 channels)
> - [ ] Contrast **Bridge** (two growing hierarchies: *what* vs. *how*) with **Strategy** (swapping one algorithm inside a single class)
> - [ ] Keep implementor primitives generic so platform details (SVG tags vs. DirectX buffers) don't leak into the Abstraction
> - [ ] Skip Bridge when there is only one implementation dimension with no second platform planned

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Bridge Quiz](/practice/quiz/lld-dp-09-bridge/).

<details>
<summary><strong>1. What is the "$M \times N$ class explosion" that Bridge solves?</strong></summary>

When two independent dimensions (e.g., 4 message types and 5 delivery channels) are combined via inheritance, every pair needs its own subclass (20 concrete classes), whereas Bridge needs only 4 + 5 via composition.
</details>

<details>
<summary><strong>2. How do Bridge and Adapter differ in design timing and intent?</strong></summary>

Bridge is designed up front to let an Abstraction hierarchy and an Implementor hierarchy evolve independently; Adapter is applied retroactively to make an existing incompatible class fit a target interface.
</details>

<details>
<summary><strong>3. Bridge and Strategy share a similar UML shape (composition). How do you tell them apart?</strong></summary>

Strategy swaps one interchangeable algorithm inside a single class, while Bridge separates two distinct, independently growing class hierarchies (what an entity is vs. how it executes).
</details>

<details>
<summary><strong>4. In the Shape/Renderer example, what happens when you add a 3rd renderer like <code>SvgFileRenderer</code>?</strong></summary>

You create one new <code>Renderer</code> class without modifying <code>Circle</code>, <code>Rectangle</code>, or any existing renderer—preserving the Open/Closed Principle.
</details>

<details>
<summary><strong>5. What is a "leaking implementor" bug in Bridge?</strong></summary>

When the Abstraction (like <code>Shape</code>) must know whether the Implementor uses DirectX buffers or SVG strings, proving the Implementor interface is not generic enough.
</details>

<details>
<summary><strong>6. When is Bridge premature over-engineering?</strong></summary>

When your domain only varies along a single dimension (one platform, one renderer) and splitting into two hierarchies adds indirection without a real second axis of change.
</details>

---

## Summary

- **Orthogonal separation:** Bridge splits a domain with two independent axes of change into an Abstraction hierarchy and an Implementor hierarchy linked by composition.
- **Linear growth:** Replaces $M \times N$ inheritance subclasses with $M + N$ composable classes.
- **Up-front vs. retrofit:** Bridge is planned up front for two evolving hierarchies (unlike Adapter, which retrofits existing code, or Strategy, which swaps one algorithm).
- **Avoid premature splits:** Only introduce the extra interface layer when both dimensions genuinely vary.

## Go deeper on the site

- [25.8 · Adapter](../08-adapter/README.md): the previous lecture
- [25.10 · Composite](../10-composite/README.md): the next lecture
- [Track 25 overview](../README.md)

## Further reading

- [Microsoft Learn: Logging in .NET (ILogger and ILoggerProvider)](https://learn.microsoft.com/en-us/dotnet/core/extensions/logging)
- [Microsoft Learn: Entity Framework Core Database Providers](https://learn.microsoft.com/en-us/ef/core/providers/)
- [Python PEP 249: Python Database API Specification v2.0](https://peps.python.org/pep-0249/)
- [Gamma, Helm, Johnson, Vlissides: Design Patterns (Addison-Wesley, 1994)](https://en.wikipedia.org/wiki/Design_Patterns)
- [Refactoring.Guru: Bridge Pattern](https://refactoring.guru/design-patterns/bridge)


## Next

**[25.10 · Composite](../10-composite/README.md)**: treating one object and a tree the same.
