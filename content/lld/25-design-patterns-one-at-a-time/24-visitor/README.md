> **Track:** [25 · Design Patterns, One at a Time](../README.md) · **Part 24 of 30**

# 25.24 · Visitor

<!-- hero: lld -->
**Low-Level Design · Lecture 25.24 · 25 minutes** · Prerequisites: [25.23 · Memento](../23-memento/README.md).

> [!sixty]
> 1. **Visitor** moves an operation out of the node classes into a visitor object.
> 2. Each node has `accept(visitor)` and calls the visitor method for its own type (double dispatch).
> 3. Adding a new operation is a new visitor; the nodes stay unchanged.
> 4. Cost: adding a new node type means editing every visitor.
> 5. Use it for stable structures with many operations (trees, ASTs).

> [!TIP]
> **Study pack** · [Design patterns · 24 · PDF](/notes/lld-study-pack/pattern-24-visitor.pdf)

## Roadmap

Visitor adds new operations to a stable class hierarchy without editing it, using **double dispatch**: `node.accept(visitor)` calls `visitor.visit_x(node)`. It is easy to add operations and hard to add new node types.

After this lecture you will be able to:

- add an operation without editing the node classes
- explain double dispatch
- name the trade-off with new node types
- tell Visitor from Strategy
- say when a plain function with match is enough

> [!key] **Stable nodes, growing operations.** Visitor is right only when the node types rarely change.

<!-- play: lld-pattern-selector-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw an expression tree with `PrintVisitor` and `EvalVisitor`.


## A puzzle: one tree, two operations

An expression tree `1 + (2 + 3)` is walked by an evaluating visitor and a printing visitor. What does each return, and which class would you edit to add a new operation?

```python
class Num:
    def __init__(self, v):
        self.v = v

    def accept(self, visitor):
        return visitor.visit_num(self)


class Add:
    def __init__(self, a, b):
        self.a, self.b = a, b

    def accept(self, visitor):
        return visitor.visit_add(self)


class Evaluate:
    def visit_num(self, n):
        return n.v

    def visit_add(self, n):
        return n.a.accept(self) + n.b.accept(self)


class Show:
    def visit_num(self, n):
        return str(n.v)

    def visit_add(self, n):
        return "(" + n.a.accept(self) + " + " + n.b.accept(self) + ")"


tree = Add(Num(1), Add(Num(2), Num(3)))
print(tree.accept(Evaluate()), tree.accept(Show()))
```

<details>
<summary>Answer</summary>

```text
6 (1 + (2 + 3))
```

The same tree gives `6` with the `Evaluate` visitor and `(1 + (2 + 3))` with the `Show` visitor. Each node only knows how to call `accept`; the operation lives in the visitor. To add a new operation (say, counting nodes) you write one new visitor and touch no node class. The price is the other direction: a new node type means a new method on **every** visitor.

</details>

---

## 1. Why This Matters: The Interview Trap

"What is the Visitor pattern, and what is double dispatch?" is one of the most revealing questions in technical interviews. It probes whether a candidate truly understands runtime dynamic dispatch, static method overloading, compiler type systems, and the trade-offs of the classic **Expression Problem**.

### The Interview Trap

Candidates often reduce Visitor to a superficial buzzword:
> *"Visitor lets you separate an algorithm from the object structure by visiting each node in a collection."*

The interviewer immediately pounces:
*"Why can't I just put a virtual method on the base class? Or better yet, why can't I just write a loop with `if (element is Literal l) ... else if (element is Addition a) ...`? Why do we need the awkward `Accept(visitor)` call that immediately turns around and calls `visitor.Visit(this)`? What is double dispatch, and why can't standard languages like C# or Java do it natively?"*

A senior engineer answers with compiler-level clarity:

> *"Most mainstream object-oriented languages (C#, Java, C++, Python) support **single dispatch**: when you call `receiver.Method(arg)`, the runtime chooses which implementation to invoke based solely on the dynamic runtime type of the **receiver** (`receiver`). The type of the argument (`arg`) is resolved at **compile-time** based on its static type declaration.*  
>  
> *If you have a collection of `IExpression` elements containing `Literal` and `Addition`, and a visitor interface with overloaded methods `Visit(Literal)` and `Visit(Addition)`, writing `visitor.Visit(element)` **fails to compile** in statically typed languages because the compiler only knows `element` as `IExpression`.  
>  
> ***Double Dispatch** solves this by using two polymorphic dispatches in sequence:*  
> 1. ***First Dispatch (Dynamic):*** *The client invokes `element.Accept(visitor)`. Because `Accept` is virtual/abstract on `IExpression`, the runtime resolves the concrete runtime type of the element (e.g., `Literal`).*  
> 2. ***Second Dispatch (Static / Dynamic):*** *Inside `Literal.Accept`, the keyword `this` has the static type `Literal`. Invoking `visitor.Visit(this)` allows the compiler to bind directly to `Visit(Literal)`. On the visitor side, polymorphism resolves the active visitor algorithm (e.g., `ExpressionEvaluator` vs. `ExpressionPrinter`).*  
>  
> *Through these two hops, the runtime selects the operation based on **both** the runtime type of the visitor AND the runtime type of the element."*

### The Expression Problem: Architectural Trade-Off

The Visitor pattern represents one specific side of the fundamental **Expression Problem**:

| Architectural Approach | Adding New Data Types (Classes) | Adding New Operations (Behaviors) |
| :--- | :--- | :--- |
| **Traditional OOP (Virtual Methods on Interface)** | **Trivial:** Create a new subclass implementing existing methods. | **Painful:** Adding a method to the interface requires modifying every existing subclass. |
| **Visitor Pattern (Double Dispatch)** | **Painful:** Adding a new element class requires updating `IVisitor` and every existing visitor class. | **Trivial:** Create a new Visitor class without modifying a single line of existing element code. |
| **Modern Functional Pattern Matching (`match` / `switch`)** | **Painful:** Must update all pattern matching expressions across handlers. | **Trivial:** Write a new function or extension method containing a exhaustive pattern match. |

---

## 1A. The Visual Story: Problem -> Analogy -> Solution

### The Problem (Why Naive Code Explodes)

Imagine you maintain a compiler's **Abstract Syntax Tree (AST)** (`Literal`, `Addition`, `Multiplication`) or a city map's **GeoGraph** (`Residential`, `Bank`, `Factory`). Your node classes are rock-solid and tested. Then product asks for:
1. Export to **XML**
2. Export to **JSON**
3. Calculate **Tax Assessment**
4. Run **Type Checking** / **Pretty Printing**

If you put `ToXml()`, `ToJson()`, `CalculateTax()`, and `PrettyPrint()` directly on every node class:
- **Single Responsibility explodes:** A `Bank` node now contains XML formatting logic, JSON serialization logic, and tax law formulas—none of which belong to a bank's domain model.
- **Risky edits to stable code:** Every time marketing asks for a new CSV or YAML report, you have to open, modify, and re-test every single node class in the hierarchy.

### Real-World Analogy

Think of a **Traveling Insurance Agent**:

- **The City Buildings (Stable Elements):** A `ResidentialHome`, a `Bank`, and a `Factory` already exist and rarely change their structure.
- **The Insurance Agent (Visitor):** Rather than forcing banks and factories to learn insurance underwriting, the agent visits each building.
- **Double Dispatch (`Accept` -> `Visit`):** Each building simply opens its door (`building.Accept(agent)`). Once inside, the agent sees what kind of building it is and pitches the tailored policy: medical/fire insurance for the `ResidentialHome`, theft insurance for the `Bank`, and workers' comp for the `Factory`. Tomorrow, a **Fire Inspector (new Visitor)** can visit the exact same buildings without modifying a single brick.

### Visual Problem -> Solution Diagram

**Before: Node Classes Polluted with Operations**

```mermaid
flowchart TD
    N1["Bank Node (ToXml, ToJson, CalcTax, ExportCsv)"]
    N2["Factory Node (ToXml, ToJson, CalcTax, ExportCsv)"]
    Note1["Every new report forces edits to every node"]
    N1 -.-> Note1
    N2 -.-> Note1
```

**After: Stable Nodes + Extensible Visitors**

```mermaid
flowchart TD
    B["Bank (Accept)"] -->|"VisitBank(this)"| V1["XmlExportVisitor"]
    F["Factory (Accept)"] -->|"VisitFactory(this)"| V1
    B -->|"VisitBank(this)"| V2["TaxAuditVisitor"]
    F -->|"VisitFactory(this)"| V2
```

### Applicability & Pattern Relations

**Use when:**
- You need to perform many distinct, unrelated operations across a **stable** object structure (ASTs, DOM trees, billing graphs) without polluting the node classes.
- Your element class hierarchy rarely changes, while new operations/reports are added frequently.
- You want to accumulate state while traversing a heterogeneous tree (e.g., evaluating an expression or computing total tax).

**Relations with Other Patterns:**
- **Composite:** Visitor is most commonly paired with **Composite** to execute an operation over an entire recursive tree of heterogeneous nodes.
- **Iterator:** You can use an **Iterator** to traverse a complex data structure and apply a **Visitor** to each yielded element.
- **Command:** Visitor can be viewed as a specialized, multi-type **Command** that dispatches based on the runtime type of both the operation and the target element.

---

## 2. Visual Mental Model / Taxonomic Comparison

### The Double Dispatch Handshake

The client never directly binds the element to the operation. The execution dances between the element and the visitor.

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant Expr as Addition (Runtime: Addition)
    participant Visitor as Evaluator (Runtime: ExpressionEvaluator)

    Client->>Expr: Accept(visitor)
    Note over Expr: First Dispatch (Dynamic):<br/>Routes to Addition.Accept(IVisitor)
    Expr->>Visitor: Visit(this)
    Note over Visitor: Second Dispatch:<br/>In Addition, 'this' is statically typed as Addition.<br/>Binds to Evaluator.Visit(Addition)
    Visitor->>Expr: Recurse on Left and Right children
    Visitor-->>Client: Returns Computed Result
```

### Class Structure: Element Hierarchy vs. Visitor Hierarchy

**Stable Element Hierarchy**

```mermaid
flowchart TD
    IExpr["interface IExpression\n+Accept(v: IExpressionVisitor)"]
    Lit["Literal\n+Value: int\n+Accept(v)"]
    Add["Addition\n+Left, Right\n+Accept(v)"]
    Mul["Multiplication\n+Left, Right\n+Accept(v)"]

    Lit -.->|implements| IExpr
    Add -.->|implements| IExpr
    Mul -.->|implements| IExpr
```

**Extensible Visitor Hierarchy**

```mermaid
flowchart TD
    IVisitor["interface IExpressionVisitor\n+Visit(Lit, Add, Mul)"]
    Eval["ExpressionEvaluator\n+Result: int\n+Visit(Lit, Add, Mul)"]
    Print["ExpressionPrinter\n+Text: string\n+Visit(Lit, Add, Mul)"]

    Eval -.->|implements| IVisitor
    Print -.->|implements| IVisitor
```

---

## 3. Code Implementation: The Arithmetic Expression Tree

Let us build an Abstract Syntax Tree (AST) evaluator and pretty-printer using the Visitor pattern:
- **Element Hierarchy:** `Literal`, `Addition`, `Multiplication`.
- **Visitor Interface:** `ExpressionVisitor` (`IExpressionVisitor`).
- **Concrete Visitors:**
  - `ExpressionEvaluator`: Calculates the numeric value of the tree.
  - `ExpressionPrinter`: Formats the tree into fully parenthesized infix notation.

````carousel
```python
from abc import ABC, abstractmethod


# =====================================================================
# 1. Visitor Interface & Element Hierarchy
# =====================================================================

class ExpressionVisitor(ABC):
    """Visitor Interface: Declares visit methods for every concrete element."""
    @abstractmethod
    def visit_literal(self, element: "Literal") -> None:
        pass

    @abstractmethod
    def visit_addition(self, element: "Addition") -> None:
        pass

    @abstractmethod
    def visit_multiplication(self, element: "Multiplication") -> None:
        pass


class Expression(ABC):
    """Element Interface: Accepts visitors via Double Dispatch."""
    @abstractmethod
    def accept(self, visitor: ExpressionVisitor) -> None:
        pass


class Literal(Expression):
    def __init__(self, value: int) -> None:
        self.value = value

    def accept(self, visitor: ExpressionVisitor) -> None:
        # First dispatch lands here dynamically;
        # Second dispatch routes to visit_literal.
        visitor.visit_literal(self)


class Addition(Expression):
    def __init__(self, left: Expression, right: Expression) -> None:
        self.left = left
        self.right = right

    def accept(self, visitor: ExpressionVisitor) -> None:
        visitor.visit_addition(self)


class Multiplication(Expression):
    def __init__(self, left: Expression, right: Expression) -> None:
        self.left = left
        self.right = right

    def accept(self, visitor: ExpressionVisitor) -> None:
        visitor.visit_multiplication(self)


# =====================================================================
# 2. Concrete Visitors (New Operations without changing AST classes)
# =====================================================================

class ExpressionEvaluator(ExpressionVisitor):
    """Operation 1: Evaluates the arithmetic expression tree to a scalar integer."""
    def __init__(self) -> None:
        self._result: int = 0

    @property
    def result(self) -> int:
        return self._result

    def visit_literal(self, element: Literal) -> None:
        self._result = element.value

    def visit_addition(self, element: Addition) -> None:
        element.left.accept(self)
        left_val = self._result
        element.right.accept(self)
        right_val = self._result
        self._result = left_val + right_val

    def visit_multiplication(self, element: Multiplication) -> None:
        element.left.accept(self)
        left_val = self._result
        element.right.accept(self)
        right_val = self._result
        self._result = left_val * right_val


class ExpressionPrinter(ExpressionVisitor):
    """Operation 2: Pretty-prints the expression tree in infix notation."""
    def __init__(self) -> None:
        self._buffer: list[str] = []

    @property
    def text(self) -> str:
        return "".join(self._buffer)

    def visit_literal(self, element: Literal) -> None:
        self._buffer.append(str(element.value))

    def visit_addition(self, element: Addition) -> None:
        self._buffer.append("(")
        element.left.accept(self)
        self._buffer.append(" + ")
        element.right.accept(self)
        self._buffer.append(")")

    def visit_multiplication(self, element: Multiplication) -> None:
        self._buffer.append("(")
        element.left.accept(self)
        self._buffer.append(" * ")
        element.right.accept(self)
        self._buffer.append(")")


if __name__ == "__main__":
    # Build AST for: ((3 + 5) * 8)
    expr: Expression = Multiplication(
        Addition(Literal(3), Literal(5)),
        Literal(8)
    )

    printer = ExpressionPrinter()
    expr.accept(printer)
    print(f"Expression: {printer.text}")

    evaluator = ExpressionEvaluator()
    expr.accept(evaluator)
    print(f"Evaluated Result: {evaluator.result}")
```
<!-- slide -->
```csharp
using System;
using System.Text;

namespace VisitorDemo;

// =====================================================================
// 1. Visitor Interface & Element Hierarchy
// =====================================================================

public interface IExpressionVisitor
{
    void Visit(Literal element);
    void Visit(Addition element);
    void Visit(Multiplication element);
}

public interface IExpression
{
    void Accept(IExpressionVisitor visitor);
}

public sealed class Literal : IExpression
{
    public int Value { get; }

    public Literal(int value)
    {
        Value = value;
    }

    public void Accept(IExpressionVisitor visitor)
    {
        // 'this' has compile-time static type Literal,
        // so the compiler statically binds to Visit(Literal).
        visitor.Visit(this);
    }
}

public sealed class Addition : IExpression
{
    public IExpression Left { get; }
    public IExpression Right { get; }

    public Addition(IExpression left, IExpression right)
    {
        Left = left;
        Right = right;
    }

    public void Accept(IExpressionVisitor visitor)
    {
        visitor.Visit(this);
    }
}

public sealed class Multiplication : IExpression
{
    public IExpression Left { get; }
    public IExpression Right { get; }

    public Multiplication(IExpression left, IExpression right)
    {
        Left = left;
        Right = right;
    }

    public void Accept(IExpressionVisitor visitor)
    {
        visitor.Visit(this);
    }
}

// =====================================================================
// 2. Concrete Visitors (New Operations without changing AST classes)
// =====================================================================

public sealed class ExpressionEvaluator : IExpressionVisitor
{
    public int Result { get; private set; }

    public void Visit(Literal element)
    {
        Result = element.Value;
    }

    public void Visit(Addition element)
    {
        element.Left.Accept(this);
        int leftVal = Result;
        element.Right.Accept(this);
        int rightVal = Result;
        Result = leftVal + rightVal;
    }

    public void Visit(Multiplication element)
    {
        element.Left.Accept(this);
        int leftVal = Result;
        element.Right.Accept(this);
        int rightVal = Result;
        Result = leftVal * rightVal;
    }
}

public sealed class ExpressionPrinter : IExpressionVisitor
{
    private readonly StringBuilder _sb = new();

    public string Text => _sb.ToString();

    public void Visit(Literal element)
    {
        _sb.Append(element.Value);
    }

    public void Visit(Addition element)
    {
        _sb.Append('(');
        element.Left.Accept(this);
        _sb.Append(" + ");
        element.Right.Accept(this);
        _sb.Append(')');
    }

    public void Visit(Multiplication element)
    {
        _sb.Append('(');
        element.Left.Accept(this);
        _sb.Append(" * ");
        element.Right.Accept(this);
        _sb.Append(')');
    }
}

public static class Program
{
    public static void Main()
    {
        // Build AST for: ((3 + 5) * 8)
        IExpression expr = new Multiplication(
            new Addition(new Literal(3), new Literal(5)),
            new Literal(8)
        );

        var printer = new ExpressionPrinter();
        expr.Accept(printer);
        Console.WriteLine($"Expression: {printer.Text}");

        var evaluator = new ExpressionEvaluator();
        expr.Accept(evaluator);
        Console.WriteLine($"Evaluated Result: {evaluator.Result}");
    }
}
```
````

**Expected Output (Both Languages):**
```text
Expression: ((3 + 5) * 8)
Evaluated Result: 64
```

---

## 3A. Where It Is Used, Why It Exists & Progressive Buildup

### Where It Is Used (Real-World Systems & LLD Interviews)

| Domain / Ecosystem | Concrete Real-World Usage | LLD Interview Problem Where You Use It |
| :--- | :--- | :--- |
| **.NET (C#)** | Roslyn `CSharpSyntaxVisitor<T>` / `CSharpSyntaxRewriter`, EF Core `ExpressionVisitor` (LINQ-to-SQL) | Compiler AST evaluator/printer, E-commerce tax & shipping calculator |
| **Python** | `ast.NodeVisitor`, `ast.NodeTransformer`, `libcst` / `black` code formatters | Multi-format document exporter (HTML/Markdown/PDF), File system scanner |
| **Go** | `go/ast.Walk` (`ast.Visitor`), `sqlparser` AST walkers | Static code linter, SQL query validator & compiler |
| **TypeScript** | Babel / ESLint / TypeScript Compiler API AST visitors, GraphQL `visit()` walker | Rich-text DOM renderer, Insurance/Pricing rule engine |

### Why It Is Used — The Step-by-Step Buildup (Before -> Pain -> Pattern)

#### Stage 0: Naive Code (Bloated Element Classes or Scattered `isinstance` Chains)
Suppose you have a stable document model (`Heading`, `Paragraph`) and initially only need HTML rendering:

```python
class Heading:
    def __init__(self, text: str, level: int) -> None:
        self.text = text
        self.level = level

    def to_html(self) -> str:
        return f"<h{self.level}>{self.text}</h{self.level}>"


class Paragraph:
    def __init__(self, text: str) -> None:
        self.text = text

    def to_html(self) -> str:
        return f"<p>{self.text}</p>"
```

#### What Breaks as Requirements Arrive
1. **Requirement 2 — Add Markdown Export, Word Count, and Accessibility Audit:** Adding `to_markdown()`, `count_words()`, and `audit_a11y()` directly onto `Heading` and `Paragraph` violates the Single Responsibility Principle (SRP) and bloats domain models with formatting and analytics code.
2. **Requirement 3 — Scattered `isinstance` Functions:** Moving them into standalone functions with `if isinstance(node, Heading): ... elif isinstance(node, Paragraph): ...` duplicates type-dispatch boilerplate everywhere and gives zero interface guarantee that a new operation handles every node type.

#### Step-by-Step Refactor Into the Pattern
1. **Step 1 (Add `accept(visitor)` Once):** Give each element a single `accept(visitor)` method that calls `visitor.visit_<element>(self)` (double dispatch).
2. **Step 2 (Isolate Each Operation in a Visitor Class):** `HtmlExportVisitor`, `MarkdownExportVisitor`, and `WordCountVisitor` each implement the `DocumentVisitor` interface. Adding a 10th operation requires **zero** edits to `Heading` or `Paragraph`.

### Progressive Real-World Examples

#### Example A (Simple Core): Multi-Format Document Exporter
`Heading` and `Paragraph` stay clean; `MarkdownVisitor` and `WordCountVisitor` add completely different behaviors without touching the document classes.

```python
from abc import ABC, abstractmethod


class DocumentVisitor(ABC):
    @abstractmethod
    def visit_heading(self, node: "Heading") -> None: ...
    @abstractmethod
    def visit_paragraph(self, node: "Paragraph") -> None: ...


class DocNode(ABC):
    @abstractmethod
    def accept(self, visitor: DocumentVisitor) -> None: ...


class Heading(DocNode):
    def __init__(self, text: str, level: int) -> None:
        self.text, self.level = text, level

    def accept(self, visitor: DocumentVisitor) -> None:
        visitor.visit_heading(self)


class Paragraph(DocNode):
    def __init__(self, text: str) -> None:
        self.text = text

    def accept(self, visitor: DocumentVisitor) -> None:
        visitor.visit_paragraph(self)


class MarkdownVisitor(DocumentVisitor):
    def __init__(self) -> None:
        self.lines: list[str] = []

    def visit_heading(self, node: Heading) -> None:
        self.lines.append(f"{'#' * node.level} {node.text}")

    def visit_paragraph(self, node: Paragraph) -> None:
        self.lines.append(node.text)


class WordCountVisitor(DocumentVisitor):
    def __init__(self) -> None:
        self.total_words = 0

    def visit_heading(self, node: Heading) -> None:
        self.total_words += len(node.text.split())

    def visit_paragraph(self, node: Paragraph) -> None:
        self.total_words += len(node.text.split())


doc: list[DocNode] = [Heading("Design Patterns", 1), Paragraph("Visitor separates algorithms from data.")]
md = MarkdownVisitor()
wc = WordCountVisitor()
for node in doc:
    node.accept(md)
    node.accept(wc)

assert md.lines == ["# Design Patterns", "Visitor separates algorithms from data."]
assert wc.total_words == 7
```

#### Example B (Production Backend): Query AST Compiler & Complexity Guard
In backend search APIs (like Elasticsearch or GraphQL filters), user filters are parsed into a stable AST (`EqFilter`, `AndFilter`). One visitor compiles them into parameterized SQL (preventing SQL injection); another visitor enforces depth/cost limits before execution.

```python
from abc import ABC, abstractmethod
from typing import Any


class FilterVisitor(ABC):
    @abstractmethod
    def visit_eq(self, node: "EqFilter") -> None: ...
    @abstractmethod
    def visit_and(self, node: "AndFilter") -> None: ...


class FilterNode(ABC):
    @abstractmethod
    def accept(self, visitor: FilterVisitor) -> None: ...


class EqFilter(FilterNode):
    def __init__(self, field: str, value: Any) -> None:
        self.field, self.value = field, value

    def accept(self, visitor: FilterVisitor) -> None:
        visitor.visit_eq(self)


class AndFilter(FilterNode):
    def __init__(self, left: FilterNode, right: FilterNode) -> None:
        self.left, self.right = left, right

    def accept(self, visitor: FilterVisitor) -> None:
        visitor.visit_and(self)


class ParameterizedSqlVisitor(FilterVisitor):
    def __init__(self) -> None:
        self.sql_parts: list[str] = []
        self.params: list[Any] = []

    def visit_eq(self, node: EqFilter) -> None:
        self.params.append(node.value)
        self.sql_parts.append(f"{node.field} = ${len(self.params)}")

    def visit_and(self, node: AndFilter) -> None:
        self.sql_parts.append("(")
        node.left.accept(self)
        self.sql_parts.append(" AND ")
        node.right.accept(self)
        self.sql_parts.append(")")


query = AndFilter(EqFilter("status", "PAID"), EqFilter("country", "US"))
compiler = ParameterizedSqlVisitor()
query.accept(compiler)
assert "".join(compiler.sql_parts) == "(status = $1 AND country = $2)"
assert compiler.params == ["PAID", "US"]
```

#### Example C (Classic LLD Interview Problem): E-Commerce Cart Tax & Shipping Engine
A classic LLD interview prompt: *"A shopping cart holds `Book`, `Electronics`, and `Grocery` items. Tax rules, shipping fees, and customs duties vary by item type and region. Design it without bloating item classes."*

```python
from abc import ABC, abstractmethod


class CartVisitor(ABC):
    @abstractmethod
    def visit_book(self, item: "Book") -> float: ...
    @abstractmethod
    def visit_electronics(self, item: "Electronics") -> float: ...


class CartItem(ABC):
    @abstractmethod
    def accept(self, visitor: CartVisitor) -> float: ...


class Book(CartItem):
    def __init__(self, title: str, price: float, weight_kg: float) -> None:
        self.title, self.price, self.weight_kg = title, price, weight_kg

    def accept(self, visitor: CartVisitor) -> float:
        return visitor.visit_book(self)


class Electronics(CartItem):
    def __init__(self, name: str, price: float, fragile: bool = True) -> None:
        self.name, self.price, self.fragile = name, price, fragile

    def accept(self, visitor: CartVisitor) -> float:
        return visitor.visit_electronics(self)


class TaxVisitor(CartVisitor):
    def visit_book(self, item: Book) -> float:
        return 0.0  # Books are tax-exempt

    def visit_electronics(self, item: Electronics) -> float:
        return round(item.price * 0.18, 2)


class ShippingVisitor(CartVisitor):
    def visit_book(self, item: Book) -> float:
        return round(item.weight_kg * 2.5, 2)

    def visit_electronics(self, item: Electronics) -> float:
        return 15.0 if item.fragile else 8.0


cart: list[CartItem] = [Book("DDIA", 45.0, 1.2), Electronics("Headphones", 200.0, fragile=True)]
total_tax = sum(item.accept(TaxVisitor()) for item in cart)
total_shipping = sum(item.accept(ShippingVisitor()) for item in cart)
assert total_tax == 36.0 and total_shipping == 18.0
```

---

## 4. Where You Already Use It

Compilers, static analyzers, and query processors rely heavily on the Visitor pattern to navigate hierarchical trees.

### 1. Microsoft Roslyn C# Compiler SDK
In the .NET Roslyn compiler, the Abstract Syntax Tree (AST) has hundreds of immutable syntax nodes (`ClassDeclarationSyntax`, `MethodDeclarationSyntax`, `BinaryExpressionSyntax`).  
Roslyn provides two canonical visitor base classes:
- `CSharpSyntaxVisitor<TResult>`: Visited nodes return a result (used by code generators, linters, analyzers).
- `CSharpSyntaxRewriter`: Visited nodes return modified syntax nodes (used by refactoring tools to transform code).

```csharp
// Example Roslyn syntax tree walker
public class ClassFinder : CSharpSyntaxWalker
{
    public List<string> ClassNames { get; } = new();

    public override void VisitClassDeclaration(ClassDeclarationSyntax node)
    {
        ClassNames.Add(node.Identifier.ValueText);
        base.VisitClassDeclaration(node); // Continue traversing children
    }
}
```

### 2. .NET LINQ `ExpressionVisitor`
In `System.Linq.Expressions`, Entity Framework and LINQ providers use `ExpressionVisitor` to translate in-memory C# lambda expressions into SQL queries:
- EF Core traverses an expression tree such as `x => x.Age > 18 && x.IsActive`.
- The visitor walks `BinaryExpression`, `MemberExpression`, and `ConstantExpression`, emitting corresponding `WHERE age > 18 AND is_active = 1` SQL statements.

### 3. Python `ast.NodeVisitor` and `ast.NodeTransformer`
In Python's standard library `ast` module, syntax trees generated by `ast.parse()` are navigated using `NodeVisitor`:
```python
import ast

class FunctionDefLister(ast.NodeVisitor):
    def visit_FunctionDef(self, node: ast.FunctionDef) -> None:
        print(f"Found function: {node.name}")
        self.generic_visit(node)

tree = ast.parse("def calculate(): pass\ndef render(): pass")
FunctionDefLister().visit(tree)
```

### 4. Modern Functional Alternative: `functools.singledispatch`
In Python, dynamic single-dispatch can often replace classic Visitor boilerplate:
```python
from functools import singledispatch

@singledispatch
def evaluate(node) -> int:
    raise NotImplementedError(f"Unsupported node: {type(node)}")

@evaluate.register
def _(node: Literal) -> int:
    return node.value

@evaluate.register
def _(node: Addition) -> int:
    return evaluate(node.left) + evaluate(node.right)
```

Likewise, in modern C# 9.0+, **pattern matching with switch expressions** often eliminates the need for double dispatch when element types are sealed or modeled as records:
```csharp
public static int Evaluate(IExpression expr) => expr switch
{
    Literal l => l.Value,
    Addition a => Evaluate(a.Left) + Evaluate(a.Right),
    Multiplication m => Evaluate(m.Left) * Evaluate(m.Right),
    _ => throw new NotSupportedException()
};
```

---

## 5. Pitfalls and When Not to Use It

### 1. Volatile Class Hierarchies
If you are designing a system where new element classes are added every sprint, the Visitor pattern will cause severe architectural friction. Adding a new `ModuloExpression` class requires:
1. Updating `IExpressionVisitor` to add `Visit(ModuloExpression)`.
2. Updating `ExpressionEvaluator`, `ExpressionPrinter`, `ExpressionOptimizer`, `SqlCompiler`, `BytecodeEmitter`, and every other visitor implementation across the entire codebase.

### 2. Encapsulation Degradation
To perform meaningful computations, visitors frequently require access to the internal state of elements. If the element classes expose private fields as public properties merely to accommodate visitors, encapsulation is compromised.

### 3. Return Type and State Accumulation Clumsiness
In classic GoF Visitor, `Visit` methods typically return `void`. Passing intermediate results between recursive visits requires maintaining mutable accumulation state inside the visitor (e.g., `_result` or `_buffer`). If visitors are shared across threads, state accumulation causes race conditions. Generic visitor interfaces (`IVisitor<TResult>`) improve this but significantly increase type parameter complexity in languages without return-type covariance.

---

## 6. Exercises & Practical Drills

### Exercise 1: Why Does Direct Overloading Fail?

Consider this code snippet:

```csharp
IExpression expr = new Literal(42);
var evaluator = new ExpressionEvaluator();

// Why does the line below fail to compile in C#?
evaluator.Visit(expr);
```

Explain why this line causes a compiler error, and explain how the `Accept` method resolves this.

<details>
<summary>Answer</summary>

**Why it fails to compile:**
C# is a **single-dispatch** language with **static compile-time method overloading**. When the compiler sees `evaluator.Visit(expr)`, it looks for an overload of `Visit` that accepts the declared static type of `expr` (`IExpression`).  
Because `IExpressionVisitor` only defines `Visit(Literal)`, `Visit(Addition)`, and `Visit(Multiplication)`—and no overload for `Visit(IExpression)` exists—the compiler rejects the call with:  
`No overload for 'Visit' takes 1 arguments of type 'IExpression'`.

**How `Accept` fixes this:**
When you call `expr.Accept(evaluator)`:
1. The call is dynamically dispatched through the virtual/interface table of `IExpression` to `Literal.Accept`.
2. Inside `Literal.Accept`, the keyword `this` has the static type `Literal`.
3. The compiler resolves `evaluator.Visit(this)` directly to `Visit(Literal)` at compile time.
</details>

### Exercise 2: Modernizing Visitor to Pattern Matching

Convert the `ExpressionPrinter` visitor into a clean, modern C# switch expression function that requires no visitor interfaces or `Accept` methods.

<details>
<summary>Answer</summary>

```csharp
public static class ExpressionFormatter
{
    public static string Print(IExpression expr) => expr switch
    {
        Literal l => l.Value.ToString(),
        Addition a => $"({Print(a.Left)} + {Print(a.Right)})",
        Multiplication m => $"({Print(m.Left)} * {Print(m.Right)})",
        _ => throw new ArgumentOutOfRangeException(nameof(expr), $"Unknown expression node: {expr.GetType().Name}")
    };
}
```
*Takeaway:* In modern C# (and Python with `match/case`), pattern matching provides the exact same benefits as the Visitor pattern (extensible operations without modifying data types) with 80% less boilerplate.
</details>

---

## 7. Interview Questions & Model Answers

<details>
<summary><strong>1. What is the Visitor pattern? [BASIC]</strong></summary>

The Visitor pattern is a Gang of Four behavioral design pattern that allows you to add new operations to an existing class hierarchy without modifying the classes themselves.

It achieves this by moving the operational logic out of the element classes and into separate visitor objects. The element classes only provide a lightweight hook—an `Accept(visitor)` method—which uses double dispatch to invoke the appropriate overloaded `Visit` method on the visitor.

The Visitor pattern is ideal when the class hierarchy represents a stable data structure (such as a compiler Abstract Syntax Tree, a document DOM, or a financial portfolio) that rarely changes, but the system frequently needs to perform disparate operations on those nodes (such as type checking, code generation, linting, serialization, or cost calculation).

</details>

<details>
<summary><strong>2. What is double dispatch? [BASIC]</strong></summary>

Double dispatch is a mechanism that binds a method call based on the runtime types of **two objects**: the receiver and the argument.

Mainstream object-oriented languages like C#, Java, and Python only support **single dispatch** natively: method calls are dynamically dispatched based solely on the runtime type of the caller (`receiver.Method(...)`), while parameter overloads are bound statically at compile time based on the declared type.

The Visitor pattern simulates double dispatch using two consecutive polymorphic invocations:
1. **First dispatch (Dynamic):** The client calls `element.Accept(visitor)`. This polymorphically selects the concrete element's `Accept` implementation based on the runtime type of `element`.
2. **Second dispatch (Static/Dynamic):** Inside `element.Accept`, the element calls `visitor.Visit(this)`. Because `this` is statically known as the concrete type inside that class, the compiler binds to the specific `Visit(ConcreteElement)` overload, while dynamic dispatch selects the concrete visitor algorithm.

As a result, the executed operation depends on the runtime types of both the visitor and the element.

</details>

<details>
<summary><strong>3. How does the Visitor pattern relate to the Expression Problem? [BASIC]</strong></summary>

The Expression Problem represents the fundamental architectural trade-off between adding new types versus adding new operations in software design:

1. **Standard OOP (Polymorphism):** Makes it trivial to add **new types** (create a subclass), but difficult to add **new operations** (adding a method to an interface forces edits across every implementing class).
2. **Visitor Pattern:** Inverts this trade-off. It makes it trivial to add **new operations** (create a new Visitor class without touching the elements), but very difficult to add **new types** (adding a new element class requires updating the visitor interface and every existing visitor implementation in the codebase).

Therefore, senior engineers only introduce Visitor when the element hierarchy is demonstrably closed and stable, while the set of operations is open-ended.

</details>

<details>
<summary><strong>4. You have an expression tree and need evaluate, pretty-print and optimise. Design it. [SCENARIO]</strong></summary>

Keep node classes stable with `accept(visitor)`; write `Evaluate`, `Printer` and `Optimizer` visitors. Each new operation is a new class and the tree never changes.

</details>

<details>
<summary><strong>5. Why is double dispatch needed, and what does a language with pattern matching change? [TRICKY]</strong></summary>

Single dispatch selects only on the receiver's type; the visitor method must also depend on the *node's* type, so the node calls back with itself. With `match`/switch patterns (C# 8+, Python 3.10+) you can often skip Visitor and match on node type directly.

</details>

<details>
<summary><strong>6. What is the Expression Problem? [BASIC]</strong></summary>

You can easily extend either operations (Visitor) or data types (subclasses), but not both without editing existing code. Visitor chooses the first.

</details>

---

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Visitor: Three New Operations on a Fixed Document Tree](/practice/code/visitor-document-renderers/):** the node classes stay closed; write an HTML renderer, a text renderer and a link collector as visitors.
- **[Visitor: A visit() That Finds the Method by Class Name](/practice/code/visitor-dispatch-by-class/):** the base class behind ast.NodeVisitor: visit_<ClassName>, fall back along the class hierarchy, and a hook when nothing matches.
- **[Visitor: Fold Constants Into a New Tree, Then Evaluate](/practice/code/visitor-fold-and-evaluate/):** one visitor builds a simplified new tree (the old one untouched), another computes a value.

More practice on the same ideas:

- **[Expression Tree Visitors](/practice/code/lld-expression-visitor/):** several visitors on one expression tree.
- **[Cart Visitors](/practice/code/cart-visitors/):** price and describe a cart with visitors.
- **[Tree Iterator](/practice/code/lld-tree-iterator/):** compare traversal with operations.
- **[File Tree (Composite)](/practice/code/file-tree-composite/):** a structure to visit.

For more practice, take the full quiz set [Design patterns: Visitor](/practice/quiz/lld-pattern-visitor/) (16 questions).

---

## Try it

Run this: a new operation is a new visitor, `Num`/`Add` are untouched. Then redraw it in [LLD Studio](/tools/lld-studio/); the [track hub](../README.md) has the pattern-choice drills.

```python
class Num:
    def __init__(self, v): self.v = v
    def accept(self, vis): return vis.num(self)
class Add:
    def __init__(self, l, r): self.l, self.r = l, r
    def accept(self, vis): return vis.add(self)

class Evaluate:
    def num(self, n): return n.v
    def add(self, a): return a.l.accept(self) + a.r.accept(self)
class Show:
    def num(self, n): return str(n.v)
    def add(self, a): return f"({a.l.accept(self)} + {a.r.accept(self)})"

tree = Add(Num(1), Add(Num(2), Num(3)))
assert tree.accept(Evaluate()) == 6
assert tree.accept(Show()) == "(1 + (2 + 3))"
```

---

## What you'd say in two minutes

> "Visitor lets me add new operations to a stable class hierarchy without editing it. Each node has `accept(visitor)` which calls the right `visit` method, which is double dispatch. Adding an operation is one new visitor, but adding a new node type means changing every visitor, so I use it only when the node types are stable."

## One-page cheat sheet

```text
VISITOR  Element.accept(v) -> v.visit_Element(self)   (double dispatch)
Add OPERATIONS easily (new visitor class) - nodes untouched
Add NODE TYPES hard (every visitor needs a new method) = Expression Problem
Use: stable AST/tree + many operations (eval, print, type-check, export)
C#: `dynamic` dispatch / pattern matching switch | Py: singledispatch / match
Often paired with Composite
Don't: when node types change often; when 1-2 operations only
```

---

## Quiz

<details>
<summary><strong>1. What is "double dispatch" in the Visitor pattern?</strong></summary>

**Answer:** The executed method depends on the runtime type of **two** objects: `node.accept(visitor)` dispatches on the concrete node, which then calls `visitor.visit_X(self)` to dispatch on the concrete visitor.

</details>

<details>
<summary><strong>2. What is the Expression Problem trade-off of Visitor?</strong></summary>

**Answer:** Adding a **new operation** is easy (just add one new Visitor class), whereas adding a **new node type** is hard because every existing Visitor must implement a new `visit_*` method.

</details>

<details>
<summary><strong>3. Why are compiler ASTs (e.g. Roslyn `CSharpSyntaxVisitor`, Python `ast.NodeVisitor`) the classic use case for Visitor?</strong></summary>

**Answer:** A language's syntax node types are stable, while tooling constantly adds new passes (type-checking, linting, formatting, optimization, code generation).

</details>

<details>
<summary><strong>4. How does Visitor differ from Strategy?</strong></summary>

**Answer:** Strategy swaps one algorithm for a single task; Visitor dispatches different type-specific operations across a heterogeneous tree or hierarchy of node types.

</details>

<details>
<summary><strong>5. When is modern pattern matching (`match`/`case` or C# `switch`) or `singledispatch` enough instead of classic `accept()` Visitor?</strong></summary>

**Answer:** When you don't need an interface-enforced exhaustiveness contract across external plugins and just want clean external functions over a closed set of node types.

</details>

<details>
<summary><strong>6. Which pattern is most commonly paired with Visitor?</strong></summary>

**Answer:** **Composite**—Composite builds the recursive tree structure, and Visitor adds multiple independent operations over that tree.

</details>

For more practice, take the full 16-question quiz set: [Design Patterns: Visitor](/practice/quiz/lld-dp-24-visitor/).

> [!cheatsheet] Visitor — Master Cheat Sheet
> ### 1. Double Dispatch Mechanics
> - **Node:** `accept(v)` calls `v.visit_<NodeType>(self)`.
> - **Visitor:** Implements `visit_A`, `visit_B`, ... for every concrete node type.
>
> ### 2. When to Use / Avoid
> - **Use:** Stable node hierarchy + many growing operations (ASTs, LINQ `ExpressionVisitor`, document exports).
> - **Avoid:** Frequently changing node types, or only 1–2 simple operations where `match`/`switch` or `functools.singledispatch` is simpler.
>
> ### 3. Design & Interview Checklist
> - [ ] Verify that node types are stable before committing to Visitor
> - [ ] Keep operations grouped by concern in separate Visitor classes
> - [ ] Expose only the minimal public node state needed by visitors
> - [ ] Consider `match`/`switch` or `singledispatch` in modern Python/C# to cut boilerplate

## Check yourself

> [!check]
> - I can add an operation without editing the node classes
> - I can explain double dispatch
> - I can name the trade-off with new node types
> - I can tell Visitor from Strategy
> - I can say when a plain function with match is enough

## Go deeper on the site

- [25.23 · Memento](../23-memento/README.md): the previous lecture
- [25.25 · Interpreter](../25-interpreter/README.md): the next lecture
- [Track 25 overview](../README.md)

## Further reading

- Gamma, E., Helm, R., Johnson, R., & Vlissides, J. (1994). *Design Patterns: Elements of Reusable Object-Oriented Software*. Addison-Wesley.
- [Microsoft Learn: CSharpSyntaxVisitor Class (Microsoft.CodeAnalysis.CSharp)](https://learn.microsoft.com/en-us/dotnet/api/microsoft.codeanalysis.csharp.csharpsyntaxvisitor)
- [Microsoft Learn: ExpressionVisitor Class (System.Linq.Expressions)](https://learn.microsoft.com/en-us/dotnet/api/system.linq.expressions.expressionvisitor)
- [Python 3 Documentation: ast.NodeVisitor](https://docs.python.org/3/library/ast.html#ast.NodeVisitor)
- [Python 3 Documentation: functools.singledispatch](https://docs.python.org/3/library/functools.html#functools.singledispatch)
- [Refactoring.Guru: Visitor Design Pattern](https://refactoring.guru/design-patterns/visitor)


## Summary

- **Externalize operations:** Visitor moves operations out of a stable node hierarchy into separate visitor classes using double dispatch (`accept` + `visit_X`).
- **The Expression Problem trade-off:** Adding new operations is easy (one new visitor), while adding new node types requires updating every visitor.
- **Real-world home:** Ideal for compiler ASTs, expression trees (`ExpressionVisitor`), and Composite structures with many passes.
- **Modern alternatives:** For closed node sets with few passes, structural `match`/`switch` or `functools.singledispatch` avoids `accept()` boilerplate.

## Next

**[25.25 · Interpreter](../25-interpreter/README.md)**: a tiny language as a tree of objects.
