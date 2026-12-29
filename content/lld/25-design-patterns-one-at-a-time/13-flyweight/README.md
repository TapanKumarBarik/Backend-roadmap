> **Track:** [25 · Design Patterns, One at a Time](../README.md) · **Part 13 of 30**

# 25.13 · Flyweight

<!-- hero: lld -->
**Low-Level Design · Lecture 25.13 · 25 minutes** · Prerequisites: [25.12 · Facade](../12-facade/README.md).

> [!sixty]
> 1. **Flyweight** shares the part of an object that repeats (the **intrinsic** state) across many uses.
> 2. Position, colour or other per-use data stays outside (the **extrinsic** state).
> 3. A factory hands out the shared instance; shared objects must be immutable.
> 4. It pays off with a huge number of objects and few distinct values.
> 5. Skip it when objects are few; the factory is overhead.

> [!TIP]
> **Study pack** · [Design patterns · 13 · PDF](/notes/lld-study-pack/pattern-13-flyweight.pdf)

## Roadmap

Flyweight saves memory when a huge number of objects repeat the same data. You share the **intrinsic** state (immutable and repeated) and pass the **extrinsic** state (per use) in from outside.

After this lecture you will be able to:

- split intrinsic from extrinsic state
- share immutable objects through a factory
- estimate the memory saved
- say why the shared part must be immutable
- know when it is not worth it

> [!key] **Share the repeated, immutable part and pass the rest in.** The shared object must not change.

<!-- play: lld-pattern-selector-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw a million `Tree` objects sharing a few `TreeType` flyweights and mark the position as extrinsic.


## A puzzle: six letters, three objects

The text "banana" is made of six glyphs. A factory creates each distinct character once. How many objects exist, and which glyphs are the same object?

```python
class Glyph:
    def __init__(self, char):
        self.char = char                # intrinsic, shared state


class Factory:
    def __init__(self):
        self._cache = {}

    def get(self, char):
        if char not in self._cache:
            self._cache[char] = Glyph(char)
        return self._cache[char]


f = Factory()
text = "banana"
glyphs = [f.get(c) for c in text]
positions = [(i, 0) for i in range(len(text))]   # extrinsic state stays outside
print(len(glyphs), len(f._cache))
print(glyphs[1] is glyphs[3], glyphs[0] is glyphs[2])
print(list(zip([g.char for g in glyphs], positions))[:3])
```

<details>
<summary>Answer</summary>

```text
6 3
True False
[('b', (0, 0)), ('a', (1, 0)), ('n', (2, 0))]
```

Six glyphs refer to only **three** objects (`b`, `a`, `n`). The glyphs for the two `a` characters (positions 1 and 3) are the same instance (`True`), while the `b` at position 0 and the `n` at position 2 are different objects (`False`). What changes per use, the position, is kept **outside** the object, which is why sharing is safe. A million characters can reuse a few dozen glyphs.

</details>

---

## 1. Why This Matters: The Interview Trap

"What is the Flyweight pattern, and how does it differ from a Cache or Singleton?" is an architectural question designed to test whether an engineer understands memory layout, object allocation costs, and the boundary between object identity and execution context.

### The Interview Trap

Candidates often give superficial, hand-waving answers:
> *"Flyweight is just caching objects in a dictionary so you don't instantiate new ones every time, like keeping game sprites in a hash table."*

Interviewers immediately counter:
*"If it's just a dictionary cache, why did the Gang of Four give it a distinct name? How does it differ from an Object Pool or a Singleton? What happens if two threads render different game entities that share the same Flyweight at different coordinates at the exact same millisecond?"*

A senior engineer answers with crisp architectural precision:

> *"The **Flyweight pattern** is a structural optimization pattern whose sole purpose is **minimizing memory consumption and garbage collection pressure** when an application must support millions of fine-grained objects.*  
>  
> *It achieves this by bifurcating an object's state into two distinct categories:*  
> 1. ***Intrinsic State:*** *Heavyweight, invariant, context-independent data that does not change across instances (e.g., textures, geometry meshes, font metrics, sound clips). This state lives inside immutable, shared Flyweight instances.*  
> 2. ***Extrinsic State:*** *Lightweight, context-dependent data that varies per occurrence (e.g., coordinates $(x, y)$, current velocity, health, scale, selection range). This state is stored outside the flyweight—either in tiny context wrapper objects or passed dynamically into flyweight methods by the caller.*  
>  
> *Taxonomic distinctions clarify why Flyweight is not just 'caching':*  
> - ***Flyweight vs. Singleton:*** *A Singleton enforces exactly **one instance** per application or DI container. A Flyweight system manages **many flyweight instances** (one per unique intrinsic combination, such as 5 tree types or 26 alphabet glyphs).*  
> - ***Flyweight vs. Object Pool:*** *An **Object Pool** loans mutable instances for **exclusive use** by one consumer at a time; when finished, the consumer returns it to the pool. A **Flyweight** is shared **concurrently and non-exclusively** across thousands of consumers simultaneously because it is strictly immutable.*  
> - ***Flyweight vs. General Cache:*** *A cache typically stores entire computation results or complete standalone domain models. A flyweight is an incomplete structural slice of an object that cannot function without external context passed in at runtime."*

### Memory Explosion Without Flyweight

Consider a massive open-world video game rendering an ancient forest with 1,000,000 trees. Each naive `Tree` object contains:
- Mesh 3D geometry buffer (2 MB)
- 4K bark and leaf textures (16 MB)
- Shading parameters and audio wind rustle clips (2 MB)
- Coordinates `(x, y, z)` and scale (32 bytes)

If you instantiate 1,000,000 naive `Tree` objects:
$$\text{Memory} \approx 1{,}000{,}000 \times 20\text{ MB} = 20{,}000{,}000\text{ MB} = 20\text{ TB RAM}$$

The machine crashes immediately with an out-of-memory exception.

With the **Flyweight pattern**, the 20 MB of mesh, texture, and audio data is encapsulated in a single immutable `TreeType` flyweight. If the forest contains only 4 tree species (Oak, Pine, Birch, Willow):
- 4 `TreeType` flyweights = $4 \times 20\text{ MB} = 80\text{ MB}$
- 1,000,000 `Tree` contexts holding only `(x, y, z, scale)` and a 64-bit reference pointer = $1{,}000{,}000 \times 40\text{ bytes} \approx 40\text{ MB}$
- **Total Memory:** $\approx 120\text{ MB}$ (a $99.999\%$ memory reduction).

---

## 1A. The Visual Story: Problem -> Analogy -> Solution

### The Problem (Why Naive Code Explodes)

Imagine you are building an open-world RPG with a dense forest of 1,000,000 trees. In a naive design, every `Tree` object stores its `(x, y)` coordinates *alongside* its 20 MB 3D polygon mesh, 4K bark texture, and leaf shader. On a developer laptop with 16 GB of RAM, spawning the forest demands **20 TB of memory**—the game freezes in garbage-collection hell and crashes with an `OutOfMemoryError` before the player sees a single leaf.

### Real-World Analogy

Think of **real trees in a forest** (or **letters printed in a book**). Every oak tree in a park does not carry its own private copy of the biological blueprint for oak bark and acorns. All 50,000 oaks share the exact same immutable *intrinsic* blueprint (DNA/species model), while each individual tree only tracks its own lightweight *extrinsic* state: where it stands `(x, y)`, how tall it grew, and its current age.

### Visual Problem -> Solution Diagram

**Before: Duplicate Heavyweight State**

```mermaid
flowchart LR
    Forest["Forest Scene"] --> BT1["Tree 1 (x:10, y:20 + 20MB Mesh)"]
    Forest --> BT2["Tree 2 (x:15, y:30 + 20MB Mesh)"]
    Forest --> BT3["Tree 3 (x:40, y:50 + 20MB Mesh)"]
```

**After: Shared Intrinsic Flyweights**

```mermaid
flowchart LR
    AT1["TreeContext 1 (x:10, y:20)"] --> FW["Shared OakType\nFlyweight (20MB)"]
    AT2["TreeContext 2 (x:15, y:30)"] --> FW
    AT3["TreeContext 3 (x:40, y:50)"] --> FW
```

### Applicability & Pattern Relations

- **Use when** an application must spawn huge numbers of similar objects (trees, particles, text glyphs, map tiles) that would otherwise exhaust RAM.
- **Use when** most of an object's state can be extracted as **extrinsic** (passed in at runtime) and the remaining **intrinsic** state reduces to a small number of shared, immutable groups.
- **Use when** object identity (`a == b` by reference) does not matter for the shared intrinsic part.
- **Relations with Other Patterns:**
  - **Singleton:** Enforces *one* global instance; **Flyweight** manages *a pool of many* distinct immutable instances (one per unique intrinsic key).
  - **Composite:** Often combined with Flyweight so leaf nodes in a tree/scene graph share heavy intrinsic data.
  - **Object Pool:** Loans *mutable* objects exclusively to one caller at a time; **Flyweight** shares *immutable* objects concurrently across all callers.

---

## 2. Visual Mental Model / Taxonomic Comparison

### Flyweight Memory Sharing Architecture

Flyweights are created and managed by a centralized factory. Client contexts hold coordinates and a reference pointer to the shared flyweight.

**Step 1: Factory Deduplicates Intrinsic State**

```mermaid
flowchart LR
    Factory["TreeFactory\n+GetTreeType(name, color, tex)"]
    Factory -->|Pools| Oak["TreeType: Oak\n20MB, oak_bark.png, Emerald"]
    Factory -->|Pools| Pine["TreeType: Pine\n18MB, pine.png, DarkGreen"]
    Factory -->|Pools| Birch["TreeType: Birch\n15MB, birch.png, Gold"]
```

**Step 2: Extrinsic Contexts Reference Shared Flyweights**

```mermaid
flowchart LR
    Tree1["Tree #1 (x:12, y:45, h:14m)"] -.->|References| Oak["TreeType: Oak\n(Shared 20MB)"]
    Tree2["Tree #2 (x:18, y:90, h:11m)"] -.->|References| Oak
    Tree3["Tree #3 (x:50, y:22, h:24m)"] -.->|References| Pine["TreeType: Pine\n(Shared 18MB)"]
    Tree4["Tree #4 (x:55, y:31, h:19m)"] -.->|References| Pine
    Tree5["Tree #5 (x:99, y:14, h:8m)"] -.->|References| Birch["TreeType: Birch\n(Shared 15MB)"]
```

### Decision Matrix: Flyweight vs. Object Pool vs. Singleton vs. Prototype vs. Value Object

| Architectural Dimension | Flyweight | Object Pool | Singleton | Prototype | Value Object (DDD) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Primary Intent** | Reduce memory by sharing immutable intrinsic state | Reduce allocation latency by reusing expensive mutable objects | Ensure exactly one global instance exists | Create new objects by cloning a template | Encapsulate descriptive values without identity |
| **Cardinality** | One instance per unique intrinsic state permutation | Fixed pool of $N$ interchangeable instances | Exactly one instance per application/process | Unbounded new clones | Unbounded immutable values |
| **Mutability** | **Strictly Immutable** | **Mutable** (reset between checkouts) | Mutable or Immutable | Mutable after cloning | **Strictly Immutable** |
| **Sharing Model** | **Concurrent & non-exclusive** (thousands share at once) | **Exclusive checkout** (one consumer at a time) | **Concurrent access** | Independent distinct instances | Independent instances compared by value |
| **Context State** | Extrinsic state passed into methods | State re-initialized on lease | State owned by singleton | State owned by clone | State encapsulated entirely |

---

## 3. Code Implementation: The Forest Landscape Renderer

Let us build a landscape forest simulation:
- **Flyweight:** `TreeType` holding intrinsic species data (`Name`, `Color`, `Texture`).
- **Flyweight Factory:** `TreeFactory` ensuring identical intrinsic combinations return the identical heap reference.
- **Context:** `Tree` holding extrinsic coordinates (`x`, `y`, `height`) and delegating rendering to the flyweight.
- **Client:** `Forest` managing millions of trees across terrain coordinates.

````carousel
```python
from typing import Dict, List


class TreeType:
    """Flyweight: Stores intrinsic state shared across thousands of trees.
    
    This class must remain strictly immutable after construction.
    """
    def __init__(self, name: str, color: str, texture: str) -> None:
        self.name = name
        self.color = color
        self.texture = texture

    def render(self, x: int, y: int, height: float, wind_sway: float) -> None:
        """Draw tree using intrinsic state combined with extrinsic context."""
        effective_sway = round(wind_sway * (height / 10.0), 2)
        print(f"[{self.name}] Color: {self.color}, Texture: {self.texture} -> "
              f"Position: ({x}, {y}), Height: {height:.1f}m, Sway: {effective_sway:+.2f}deg")


class TreeFactory:
    """Flyweight Factory: Ensures identical intrinsic states share references."""
    _tree_types: Dict[str, TreeType] = {}

    @classmethod
    def get_tree_type(cls, name: str, color: str, texture: str) -> TreeType:
        key = f"{name}_{color}_{texture}"
        if key not in cls._tree_types:
            print(f"Factory: Creating new TreeType flyweight: {key}")
            cls._tree_types[key] = TreeType(name, color, texture)
        return cls._tree_types[key]

    @classmethod
    def total_flyweights(cls) -> int:
        return len(cls._tree_types)


class Tree:
    """Context: Stores extrinsic state (coordinates, height) with reference to flyweight."""
    def __init__(self, x: int, y: int, height: float, tree_type: TreeType) -> None:
        self.x = x
        self.y = y
        self.height = height
        self.tree_type = tree_type

    def render(self, wind_sway: float) -> None:
        self.tree_type.render(self.x, self.y, self.height, wind_sway)


class Forest:
    """Client: Manages thousands of tree contexts."""
    def __init__(self) -> None:
        self._trees: List[Tree] = []

    def plant_tree(self, x: int, y: int, height: float, name: str, color: str, texture: str) -> None:
        tree_type = TreeFactory.get_tree_type(name, color, texture)
        tree = Tree(x, y, height, tree_type)
        self._trees.append(tree)

    def render(self, wind_sway: float) -> None:
        for tree in self._trees:
            tree.render(wind_sway)

    def stats(self) -> None:
        print(f"Total trees planted: {len(self._trees)}")
        print(f"Unique TreeType flyweights in memory: {TreeFactory.total_flyweights()}")


if __name__ == "__main__":
    forest = Forest()

    # Planting trees across the landscape
    forest.plant_tree(10, 20, 15.0, "Oak", "ForestGreen", "oak_4k.png")
    forest.plant_tree(15, 25, 12.5, "Oak", "ForestGreen", "oak_4k.png")
    forest.plant_tree(50, 80, 22.0, "Pine", "DarkSlate", "pine_4k.png")
    forest.plant_tree(55, 85, 18.0, "Pine", "DarkSlate", "pine_4k.png")
    forest.plant_tree(100, 200, 8.5, "Birch", "GoldenYellow", "birch_4k.png")
    forest.plant_tree(105, 205, 9.0, "Birch", "GoldenYellow", "birch_4k.png")

    print("\n--- Rendering Forest at Wind Sway 2.5 deg ---")
    forest.render(2.5)

    print("\n--- Memory Allocation Statistics ---")
    forest.stats()
```
<!-- slide -->
```csharp
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;

namespace FlyweightDemo;

/// <summary>
/// Flyweight: Stores intrinsic, immutable state shared across thousands of trees.
/// </summary>
public sealed class TreeType
{
    public string Name { get; }
    public string Color { get; }
    public string Texture { get; }

    public TreeType(string name, string color, string texture)
    {
        Name = name;
        Color = color;
        Texture = texture;
    }

    public void Render(int x, int y, double height, double windSway)
    {
        double effectiveSway = Math.Round(windSway * (height / 10.0), 2);
        Console.WriteLine($"[{Name}] Color: {Color}, Texture: {Texture} -> " +
                          $"Position: ({x}, {y}), Height: {height:F1}m, Sway: {effectiveSway:+0.00;-0.00;+0.00}deg");
    }
}

/// <summary>
/// Flyweight Factory: Ensures identical intrinsic states share references.
/// Thread-safe via ConcurrentDictionary.
/// </summary>
public static class TreeFactory
{
    private static readonly ConcurrentDictionary<string, TreeType> TreeTypes = new();

    public static TreeType GetTreeType(string name, string color, string texture)
    {
        string key = $"{name}_{color}_{texture}";
        return TreeTypes.GetOrAdd(key, k =>
        {
            Console.WriteLine($"Factory: Creating new TreeType flyweight: {k}");
            return new TreeType(name, color, texture);
        });
    }

    public static int TotalFlyweights => TreeTypes.Count;
}

/// <summary>
/// Context: Stores extrinsic state (coordinates, height) with reference to flyweight.
/// </summary>
public sealed class Tree
{
    private readonly int _x;
    private readonly int _y;
    private readonly double _height;
    private readonly TreeType _treeType;

    public Tree(int x, int y, double height, TreeType treeType)
    {
        _x = x;
        _y = y;
        _height = height;
        _treeType = treeType;
    }

    public void Render(double windSway)
    {
        _treeType.Render(_x, _y, _height, windSway);
    }
}

/// <summary>
/// Client: Manages thousands of tree contexts.
/// </summary>
public sealed class Forest
{
    private readonly List<Tree> _trees = new();

    public void PlantTree(int x, int y, double height, string name, string color, string texture)
    {
        TreeType treeType = TreeFactory.GetTreeType(name, color, texture);
        _trees.Add(new Tree(x, y, height, treeType));
    }

    public void Render(double windSway)
    {
        foreach (var tree in _trees)
        {
            tree.Render(windSway);
        }
    }

    public void Stats()
    {
        Console.WriteLine($"Total trees planted: {_trees.Count}");
        Console.WriteLine($"Unique TreeType flyweights in memory: {TreeFactory.TotalFlyweights}");
    }
}

public static class Program
{
    public static void Main()
    {
        var forest = new Forest();

        // Planting trees across the landscape
        forest.PlantTree(10, 20, 15.0, "Oak", "ForestGreen", "oak_4k.png");
        forest.PlantTree(15, 25, 12.5, "Oak", "ForestGreen", "oak_4k.png");
        forest.PlantTree(50, 80, 22.0, "Pine", "DarkSlate", "pine_4k.png");
        forest.PlantTree(55, 85, 18.0, "Pine", "DarkSlate", "pine_4k.png");
        forest.PlantTree(100, 200, 8.5, "Birch", "GoldenYellow", "birch_4k.png");
        forest.PlantTree(105, 205, 9.0, "Birch", "GoldenYellow", "birch_4k.png");

        Console.WriteLine("\n--- Rendering Forest at Wind Sway 2.5 deg ---");
        forest.Render(2.5);

        Console.WriteLine("\n--- Memory Allocation Statistics ---");
        forest.Stats();
    }
}
```
````

**Expected Output (Both Languages):**
```text
Factory: Creating new TreeType flyweight: Oak_ForestGreen_oak_4k.png
Factory: Creating new TreeType flyweight: Pine_DarkSlate_pine_4k.png
Factory: Creating new TreeType flyweight: Birch_GoldenYellow_birch_4k.png

--- Rendering Forest at Wind Sway 2.5 deg ---
[Oak] Color: ForestGreen, Texture: oak_4k.png -> Position: (10, 20), Height: 15.0m, Sway: +3.75deg
[Oak] Color: ForestGreen, Texture: oak_4k.png -> Position: (15, 25), Height: 12.5m, Sway: +3.12deg
[Pine] Color: DarkSlate, Texture: pine_4k.png -> Position: (50, 80), Height: 22.0m, Sway: +5.50deg
[Pine] Color: DarkSlate, Texture: pine_4k.png -> Position: (55, 85), Height: 18.0m, Sway: +4.50deg
[Birch] Color: GoldenYellow, Texture: birch_4k.png -> Position: (100, 200), Height: 8.5m, Sway: +2.12deg
[Birch] Color: GoldenYellow, Texture: birch_4k.png -> Position: (105, 205), Height: 9.0m, Sway: +2.25deg

--- Memory Allocation Statistics ---
Total trees planted: 6
Unique TreeType flyweights in memory: 3
```

---

## 3A. Where It Is Used, Why It Exists & Progressive Buildup

### Where It Is Used (Real-World Systems & LLD Interviews)

| Domain / Ecosystem | Concrete Real-World Usage | LLD Interview Problem Where You Use It |
| :--- | :--- | :--- |
| **.NET** | `string.Intern()`, `Array.Empty<T>()`, `Task.CompletedTask`, `Rune` / DirectWrite glyphs | Rich Text Editor (Word / Google Docs), Chessboard / Tile Map |
| **Python** | `sys.intern()`, CPython small-int cache `[-5, 256]`, `functools.lru_cache` on value objects | Document Formatting Engine, Particle / Bullet-Hell Game Engine |
| **Go** | `unique.Make[T]()` (Go 1.23+ canonicalization), `intern` packages, `net/netip.Addr` | Network Packet / IP Routing Table, Log Label Interning |
| **TypeScript** | V8 string interning, React/Canvas sprite atlases, CSS-in-JS atomic style registries | Collaborative Canvas / Figma Board, Spreadsheet Cell Styling |

### Why It Is Used — The Step-by-Step Buildup (Before -> Pain -> Pattern)

#### Stage 0: Naive Code (Every Object Owns Its Heavyweight Data)
A simple text editor stores every character along with its font family, size, color, and glyph metrics:

```python
class NaiveGlyph:
    def __init__(self, char: str, font: str, size: int, color: str, x: int, y: int) -> None:
        self.char = char
        self.font = font
        self.size = size
        self.color = color
        self.glyph_bitmap = b"\x00" * 4096  # 4 KB vector/bitmap cache per character
        self.x, self.y = x, y
```

#### What Breaks as Requirements Grow
- **Requirement 2 arrives ("Load a 500,000-character novel or log file"):** Even though 99% of characters share the same 4 styles (`Body`, `Bold`, `Italic`, `Heading`), allocating 500,000 `NaiveGlyph` instances with 4 KB each consumes $500{,}000 \times 4\text{ KB} \approx 2\text{ GB}$ of RAM and triggers severe GC pauses.
- **Requirement 3 arrives ("Support multi-cursor editing and live scrolling at 60 FPS"):** Cloning or moving characters duplicates heavy style buffers, and mutating a style attribute accidentally or inconsistently leaves stale copies across the document.

#### Step-by-Step Refactoring into Flyweight
1. **Split the state:** Move invariant, shareable data (`font`, `size`, `color`, `glyph_bitmap`) into an immutable `GlyphStyle` flyweight.
2. **Add a Flyweight Factory:** `StyleFactory.get(font, size, color)` deduplicates styles in a dictionary so identical combinations return the exact same object reference.
3. **Pass extrinsic state at call time:** Each character in the document stores only `(char, x, y, style_ref)` and passes `(x, y)` into `style.draw(char, x, y)`.

### Progressive Real-World Examples (More & More Typical Use Cases)

#### Example A: Simple Core — Particle System in a 2D Game
Thousands of bullets or sparks share 3 immutable `ParticleSprite` flyweights while tracking only `(x, y, vx, vy)`:

```python
from dataclasses import dataclass

@dataclass(frozen=True)
class ParticleSprite:
    name: str
    color: str
    texture_bytes: bytes

class SpriteFactory:
    _pool: dict[str, ParticleSprite] = {}

    @classmethod
    def get(cls, name: str, color: str) -> ParticleSprite:
        key = f"{name}:{color}"
        if key not in cls._pool:
            cls._pool[key] = ParticleSprite(name, color, b"SPRITE_DATA")
        return cls._pool[key]

@dataclass
class Particle:
    x: float
    y: float
    sprite: ParticleSprite  # Shared reference
```

#### Example B: Production Backend — Thread-Safe Metric Label Interning
In telemetry/observability backends, millions of time-series samples share a small set of `(service, region, status)` tag combinations. Interning the immutable `MetricTagSet` avoids allocating millions of duplicate tag dictionaries:

```python
import threading
from dataclasses import dataclass

@dataclass(frozen=True)
class MetricTagSet:
    service: str
    region: str
    env: str

class TagSetRegistry:
    _lock = threading.Lock()
    _cache: dict[tuple[str, str, str], MetricTagSet] = {}

    @classmethod
    def intern(cls, service: str, region: str, env: str) -> MetricTagSet:
        key = (service, region, env)
        with cls._lock:
            if key not in cls._cache:
                cls._cache[key] = MetricTagSet(*key)
            return cls._cache[key]
```

#### Example C: Classic LLD Interview Problem — Design a Text Editor / Word Processor
In "Design a Text Editor (Google Docs / MS Word)" LLD interviews, interviewers ask how you store formatting for 1,000,000 characters without blowing up memory. You separate `CharacterFormat` (Flyweight) from `DocumentChar` (Context):

```python
from dataclasses import dataclass

@dataclass(frozen=True)
class CharacterFormat:
    font: str
    size: int
    bold: bool

class FormatFactory:
    _formats: dict[tuple[str, int, bool], CharacterFormat] = {}

    @classmethod
    def get(cls, font: str, size: int, bold: bool = False) -> CharacterFormat:
        key = (font, size, bold)
        return cls._formats.setdefault(key, CharacterFormat(*key))

class DocumentEditor:
    def __init__(self) -> None:
        self._chars: list[tuple[str, int, int, CharacterFormat]] = []

    def insert(self, ch: str, row: int, col: int, font: str, size: int, bold: bool) -> None:
        fmt = FormatFactory.get(font, size, bold)
        self._chars.append((ch, row, col, fmt))
```

---

## 4. Where You Already Use It

Flyweight is deeply embedded into modern runtimes, compilers, and rendering engines.

### 1. String Interning in .NET and Python
Strings are immutable reference types. Runtimes maintain an internal lookup table (an intern pool) to ensure identical string values share one heap allocation:

- **.NET CLR String Intern Pool:**
  - Literals declared in source code are automatically interned by the compiler into the assembly metadata table.
  - At runtime, `string.Intern(str)` queries the CLR intern table; if found, it returns the reference to the canonical interned string.
  - `string.IsInterned(str)` checks if a string is already registered without adding it.
  ```csharp
  string s1 = "hello_world";
  string s2 = new string("hello_world".ToCharArray());
  Console.WriteLine(object.ReferenceEquals(s1, s2)); // False (different heap objects)

  string s3 = string.Intern(s2);
  Console.WriteLine(object.ReferenceEquals(s1, s3)); // True (shares same flyweight)
  ```

- **Python String & Constant Interning:**
  - Python automatically interns string literals that resemble valid Python identifiers (ASCII letters, digits, underscores) during compilation into code object constants (`co_consts`).
  - Runtime strings can be explicitly interned using `sys.intern(s)` to speed up dictionary lookups (pointer equality check `is` instead of full byte-by-byte string comparison `==`).
  ```python
  import sys

  s1 = "backend_roadmap"
  s2 = "".join(["backend_", "roadmap"])
  print(s1 is s2)  # May be False depending on runtime allocation

  s3 = sys.intern(s2)
  print(s1 is s3)  # True (canonical flyweight reference)
  ```

### 2. Python Small-Integer Caching
CPython pre-allocates an array of integer objects for values in the range $[-5, 256]$ at startup. Any calculation or assignment resulting in an integer within this range returns a pointer to this pre-allocated flyweight array:
```python
x = 256
y = 256
print(x is y)  # True: exact same object reference

a = 257
b = 257
print(a is b)  # False: separate heap allocations (in interactive REPL)
```

### 3. .NET Canonical Singletons & Caches
- `Array.Empty<T>()`: Returns a single cached 0-length array allocation per type `T` rather than allocating a new empty array on the heap.
- `Task.CompletedTask`: A cached, pre-completed `Task` reference used across async methods to avoid heap allocation overhead when returning synchronously.
- `Task.FromResult<bool>(true)`: Runtimes cache the `Task<bool>` for `true` and `false`.

### 4. DirectWrite & Skia Text Shaping Engines
When rendering an entire book or web page with 500,000 characters, layout engines do not create 500,000 font glyph curves. The vector path, Bézier control points, and kerning metrics for each letter character ('A', 'e', 'g') are stored once as a flyweight. The rendering engine passes the $(x, y)$ screen coordinates, color, and font size as extrinsic state.

---

## 5. Pitfalls and When Not to Use It

### 1. Mutating Intrinsic State (Shared State Corruption)
The most catastrophic failure mode of the Flyweight pattern occurs when a developer adds a mutable setter to the Flyweight class. Because the Flyweight instance is shared across hundreds of thousands of independent contexts, changing a field on one instance changes it across the entire application simultaneously.
> **Rule:** Flyweight classes must be strictly immutable (`readonly` properties in C#, `@dataclass(frozen=True)` or private attributes without setters in Python).

### 2. Thread-Safety in the Flyweight Factory
In a multi-threaded application, multiple threads concurrently requesting a previously unseen flyweight key can cause a race condition, creating duplicate flyweight instances or corrupting the backing dictionary.
- In .NET: Always use `ConcurrentDictionary<TKey, TValue>` with `GetOrAdd()`, or `Lazy<T>`.
- In Python: Use a `threading.Lock` around dictionary mutations if flyweights are dynamically generated across thread pools.

### 3. Increased CPU Overhead vs. Memory Savings
Flyweight trades **CPU time for memory space**. Every operation requires:
1. Looking up or dereferencing the flyweight pointer.
2. Passing extrinsic parameters across method invocation boundaries.
3. Calculating composite values on the fly.

If your dataset easily fits within RAM (e.g., only 500 objects), introducing Flyweight adds unnecessary cognitive complexity and indirection without measurable benefit.

### 4. Poor CPU Cache Locality
Modern CPUs achieve peak throughput when sequential data resides contiguously in L1/L2 hardware cache lines (Data-Oriented Design / Struct-of-Arrays). Dereferencing references to shared flyweights scattered across heap memory can trigger CPU cache misses. In performance-critical game engines, developers often store coordinates in contiguous flat arrays (`float[] xs`, `float[] ys`) rather than OOP context wrappers.

---

## 6. Exercises & Practical Drills

### Exercise 1: Identify Intrinsic vs. Extrinsic State

You are designing a collaborative cloud document editor (like Google Docs) capable of displaying documents with 200,000 characters. Classify each of the following attributes as **Intrinsic (Flyweight)** or **Extrinsic (Context)**:

1. Unicode character code (`'A'`, `'#'`)
2. Screen coordinate `(x, y)`
3. Font typeface name (`"Roboto"`, `"Times New Roman"`)
4. Font style flags (`Bold`, `Italic`)
5. Character selection / highlight status (`is_selected: bool`)
6. Vector glyph outline curves (Bézier spline control points)
7. Line number and page index

<details>
<summary>Answer</summary>

- **Intrinsic (Flyweight):**
  - **1. Unicode character code:** Invariant across all identical letters.
  - **3. Font typeface name:** Shared across thousands of characters.
  - **4. Font style flags:** Invariant combination (`Roboto-Bold-12pt`).
  - **6. Vector glyph outline curves:** Heavyweight vector geometry, identical for every 'A' in that font.

- **Extrinsic (Context):**
  - **2. Screen coordinate `(x, y)`:** Unique to each letter's location on the page.
  - **5. Character selection / highlight status:** Changes dynamically based on user cursor drags.
  - **7. Line number and page index:** Specific to where that character flows in the current layout.
</details>

### Exercise 2: Diagnose the Concurrency Race Condition

Review the following Flyweight Factory implementation:

```csharp
public class TextFormatFactory
{
    private static readonly Dictionary<string, TextFormat> _cache = new();

    public static TextFormat GetFormat(string font, int size, bool bold)
    {
        string key = $"{font}_{size}_{bold}";
        if (!_cache.ContainsKey(key))
        {
            _cache[key] = new TextFormat(font, size, bold); // Point of failure
        }
        return _cache[key];
    }
}
```

Identify two concurrency bugs in this code under high-volume multi-threaded document parsing, and explain how to fix them.

<details>
<summary>Answer</summary>

**Bugs:**
1. **`Dictionary<TKey, TValue>` is not thread-safe for writes:** Concurrent calls to `_cache[key] = ...` can corrupt the internal bucket linked-lists of the dictionary, leading to infinite loops or `NullReferenceException` during reads.
2. **Check-then-Act Race Condition (Time-of-Check to Time-of-Use):** Between the `!_cache.ContainsKey(key)` check and the assignment, Thread 2 can preempt Thread 1 and create a format. Thread 1 resumes and creates a *second duplicate* instance, violating flyweight identity.

**Fix:**
Replace `Dictionary` with `ConcurrentDictionary<string, TextFormat>` and use `GetOrAdd`:
```csharp
public static class TextFormatFactory
{
    private static readonly ConcurrentDictionary<string, TextFormat> _cache = new();

    public static TextFormat GetFormat(string font, int size, bool bold)
    {
        string key = $"{font}_{size}_{bold}";
        return _cache.GetOrAdd(key, k => new TextFormat(font, size, bold));
    }
}
```
</details>

---

## 7. Interview Questions & Model Answers

<details>
<summary><strong>1. What is the Flyweight pattern? [BASIC]</strong></summary>

The Flyweight pattern is a Gang of Four structural design pattern whose primary purpose is to reduce memory footprint and garbage collection overhead by sharing common, invariant state across massive quantities of fine-grained objects.

It works by dividing an object's state into two parts:
1. **Intrinsic state:** Heavy, immutable, context-free data that is identical across multiple instances (such as textures, font metrics, or sprite definitions). This data is stored once inside the Flyweight object.
2. **Extrinsic state:** Light, context-dependent data that varies per occurrence (such as screen coordinates, velocity, or user selection status). This data is retained by client context objects or passed as parameters directly into the flyweight's methods.

A centralized Flyweight Factory manages the lifecycle of flyweights, caching created instances in a lookup table so that requests for existing intrinsic states return existing heap references rather than allocating new memory.

</details>

<details>
<summary><strong>2. What is string interning? [BASIC]</strong></summary>

String interning is a runtime-level implementation of the Flyweight pattern applied to immutable strings.

Because strings are immutable reference types, creating duplicate strings with identical character sequences wastes memory and slows down equality comparisons. Runtimes like the .NET CLR and Python's CPython maintain an internal hash table known as the String Intern Pool.

When a string is interned:
1. The runtime checks if an identical character array already exists in the intern pool.
2. If it does, the runtime discards the duplicate and returns a reference to the existing canonical string.
3. If it does not, the string is registered into the pool and retained for the process lifetime.

This provides two major performance advantages: it eliminates duplicate string heap allocations, and it enables $O(1)$ reference equality comparisons (`object.ReferenceEquals` in C#, `is` in Python) instead of $O(N)$ character-by-character scans.

</details>

<details>
<summary><strong>3. How does Flyweight differ from Object Pooling and Singleton? [BASIC]</strong></summary>

While all three patterns manage object instances to optimize performance, their structural constraints and usage semantics differ fundamentally:

1. **Flyweight vs. Object Pool:** An Object Pool manages a collection of **mutable** objects loaned out for **exclusive** use by one consumer at a time (e.g., database connections, network sockets, thread pool workers). The consumer mutates the pooled object and returns it when done. A Flyweight is **strictly immutable** and shared **concurrently and non-exclusively** by thousands of callers simultaneously without checking it out or returning it.
2. **Flyweight vs. Singleton:** A Singleton enforces that **exactly one** instance of a type exists in the entire application or DI container. A Flyweight system manages **multiple** distinct instances—one for every unique combination of intrinsic attributes (e.g., five tree species, ten particle types, or 128 ASCII glyph formats).
3. **Context Ownership:** Singletons and Pooled objects own all of their state. Flyweights own only intrinsic state and require callers to inject extrinsic contextual state at runtime.

</details>

<details>
<summary><strong>4. A map renders 2 million tiles but only 20 tile types exist. What do you do? [SCENARIO]</strong></summary>

Store 20 shared `TileType` flyweights (sprite, walkable) and keep only `(x, y, type_ref)` per tile. Memory drops from millions of sprites to millions of small references.

</details>

<details>
<summary><strong>5. Why must flyweights be immutable? [TRICKY]</strong></summary>

They are shared by many clients, so a mutation by one would silently change them all. Anything that varies per use must be passed in (extrinsic), not stored.

</details>

<details>
<summary><strong>6. Flyweight vs Object Pool? [BASIC]</strong></summary>

Flyweight shares one immutable instance among many users at once. A pool lends an exclusive mutable instance to one user at a time and takes it back.

</details>

---

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Flyweight: Share One Style Across a Whole Document](/practice/code/flyweight-style-factory/):** a factory hands out one immutable style per font, size and weight, and a document stores only the character and a shared reference.
- **[Flyweight: Split Intrinsic From Extrinsic State](/practice/code/flyweight-split-state/):** write the pure function that turns records into a table of shared parts plus small per-record references.
- **[Flyweight: An Interner That Counts Its Users](/practice/code/flyweight-refcount-interner/):** share one canonical string per value and drop the entry when the last user lets go.

More practice on the same ideas:

- **[Glyph Flyweight](/practice/code/lld-glyph-flyweight/):** share glyph objects through a factory.
- **[Lifetime Container (Singleton)](/practice/code/lifetime-container/):** compare sharing one instance with sharing per key.
- **[Money Value Object](/practice/code/money-value-object/):** immutable values are safe to share.
- **[Object Pool](/practice/code/lld-object-pool/):** compare reuse by borrowing with reuse by sharing.

For more practice, take the full quiz set [Design patterns: Flyweight](/practice/quiz/lld-pattern-flyweight/) (16 questions).

---

## Try it

Run this: 1,000 glyphs reuse just a few shared style objects. Then redraw it in [LLD Studio](/tools/lld-studio/); the [track hub](../README.md) has the pattern-choice drills.

```python
class Style:                                     # intrinsic, immutable, shared
    def __init__(self, font, size): self.font, self.size = font, size

_cache = {}
def style(font, size):
    return _cache.setdefault((font, size), Style(font, size))

glyphs = [("a", style("Arial", 12), i) for i in range(1000)]   # (char, shared, x-position)
assert len({id(g[1]) for g in glyphs}) == 1
assert style("Arial", 12) is style("Arial", 12)
```

---

## What you'd say in two minutes

> "Flyweight saves memory by sharing the intrinsic state, which is immutable and repeated, across many objects, and passing the extrinsic state, which is per use, in from outside. A factory returns the shared instance. A forest of a million trees can share a handful of tree types. The shared part must be immutable, and I only use it when memory is a real problem."

## One-page cheat sheet

```text
FLYWEIGHT  shared immutable INTRINSIC state + caller-supplied EXTRINSIC state
Factory/cache hands out shared instances (key -> flyweight)
Wins: memory when millions of similar objects (glyphs, tiles, particles)
Needs: immutability, thread safety on the cache
String interning = built-in flyweight (sys.intern, string.Intern)
Flyweight (share data) | Pool (reuse then release) | Singleton (exactly one)
Measure first: premature optimisation otherwise
```

---

> [!cheatsheet] Flyweight — Master Cheat Sheet
> ### 1. State Split
> - **Intrinsic State:** Repeated, context-independent, **immutable** data stored inside the shared Flyweight (e.g., font family, tree mesh/texture).
> - **Extrinsic State:** Unique, per-occurrence data stored by the caller and passed into methods (e.g., `(x, y)` coordinates, character index).
>
> ### 2. Pattern Boundaries
> - **Flyweight vs. Object Pool:** Flyweight shares *immutable* objects concurrently across many callers; Object Pool lends *mutable* objects exclusively to one borrower at a time.
> - **Flyweight vs. Singleton:** Singleton enforces 1 global instance; Flyweight caches 1 shared instance *per unique intrinsic key*.
>
> ### 3. Implementation Checklist
> - [ ] Enforce immutability (`@dataclass(frozen=True, slots=True)` in Python, `readonly record` in C#)
> - [ ] Guard the Flyweight Factory cache with a lock or `ConcurrentDictionary` under concurrency
> - [ ] Use weak references or refcounting if dynamic keys must be evicted to prevent cache leaks
> - [ ] Profile memory first—only introduce Flyweight when object count causes real RAM pressure

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Flyweight Quiz](/practice/quiz/lld-dp-13-flyweight/).

<details>
<summary><strong>1. What is the difference between intrinsic and extrinsic state?</strong></summary>

Intrinsic state is repeated, context-independent, and immutable (shared inside the Flyweight); extrinsic state varies per occurrence and is passed in by the caller.
</details>

<details>
<summary><strong>2. Why must a Flyweight's intrinsic state be immutable?</strong></summary>

Because thousands or millions of contexts point to the same shared instance—mutating it for one caller would silently corrupt every other caller.
</details>

<details>
<summary><strong>3. How does Flyweight differ from Object Pool?</strong></summary>

Flyweight shares one immutable instance concurrently among many users at once, whereas Object Pool lends an exclusive mutable resource (like a DB connection) to one user at a time and takes it back.
</details>

<details>
<summary><strong>4. Name two built-in examples of Flyweight in Python or .NET.</strong></summary>

String interning (`sys.intern()` in Python, `string.Intern()` in .NET) and Python's small integer cache (`-5` to `256`).
</details>

<details>
<summary><strong>5. How can a Flyweight Factory cause a memory leak?</strong></summary>

If it caches unbounded dynamic keys forever without eviction (e.g., `WeakValueDictionary` or reference counting), unused flyweights are never garbage-collected.
</details>

<details>
<summary><strong>6. When should you skip the Flyweight pattern?</strong></summary>

When you only have a small number of objects or haven't measured a memory bottleneck—the extra factory and extrinsic-state passing add unnecessary complexity.
</details>

---

## Summary

- **Split state to save RAM:** Keep repeated, immutable intrinsic state in shared Flyweights and pass per-instance extrinsic state from the outside.
- **Factory-managed reuse:** A Flyweight Factory caches one canonical instance per intrinsic key (thread-safely) so millions of contexts share a handful of objects.
- **Immutability is mandatory:** Use frozen/readonly types (`frozen=True, slots=True` / `record`) so shared state can never be mutated.
- **Know when to use it:** Prefer Flyweight only when profiling shows high object-count memory pressure, and evict dynamic keys if the key space is unbounded.

---

## Check yourself

> [!check]
> - I can split intrinsic from extrinsic state
> - I can share immutable objects through a factory
> - I can estimate the memory saved
> - I can say why the shared part must be immutable
> - I can know when it is not worth it

## Go deeper on the site

- [25.12 · Facade](../12-facade/README.md): the previous lecture
- [25.14 · Proxy](../14-proxy/README.md): the next lecture
- [Track 25 overview](../README.md)

## Further reading

- Gamma, E., Helm, R., Johnson, R., & Vlissides, J. (1994). *Design Patterns: Elements of Reusable Object-Oriented Software*. Addison-Wesley.
- [Microsoft Learn: String.Intern Method (System)](https://learn.microsoft.com/en-us/dotnet/api/system.string.intern)
- [Microsoft Learn: String.IsInterned Method (System)](https://learn.microsoft.com/en-us/dotnet/api/system.string.isinterned)
- [Python 3 Documentation: sys.intern()](https://docs.python.org/3/library/sys.html#sys.intern)
- [CPython Internal Source: Objects/longobject.c (Small Integer Cache)](https://github.com/python/cpython/blob/main/Objects/longobject.c)
- [Refactoring.Guru: Flyweight Design Pattern](https://refactoring.guru/design-patterns/flyweight)


## Next

**[25.14 · Proxy](../14-proxy/README.md)**: a stand-in that controls access.
