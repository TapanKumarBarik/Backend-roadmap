> **Track:** [25 · Design Patterns, One at a Time](../README.md) · **Part 4 of 30**

# 25.4 · Abstract Factory

<!-- hero: lld -->
**Low-Level Design · Lecture 25.4 · 25 minutes** · Prerequisites: [25.3 · Factory Method and Simple Factory](../03-factory-method-and-simple-factory/README.md).

> [!sixty]
> 1. **Abstract Factory** creates a **family** of related objects (button, window) that must match.
> 2. Callers pick one factory (Light or Dark) and get a consistent set.
> 3. The risk it removes: mixing parts from different families.
> 4. The cost: adding a new product type means changing every factory.
> 5. Use it for themes, databases and platforms; skip it for a single product.

> [!TIP]
> **Study pack** · [Design patterns · 04 · PDF](/notes/lld-study-pack/pattern-04-abstract-factory.pdf)

## Roadmap

Abstract Factory is asked when two objects must **match**: a Windows button with a Windows checkbox, never a mixed pair. It creates a whole family behind one interface, so the client cannot combine parts from different families by mistake.

After this lecture you will be able to:

- say what a product family is
- write one factory interface with several create methods
- switch a whole family by changing one object
- tell Abstract Factory from Factory Method
- name the cost of adding a new product kind

> [!key] **One factory interface creates a matching family.** Swap the factory and every product changes together.

<!-- play: lld-pattern-selector-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw `UiFactory` with `WinFactory` and `MacFactory` and mark which products each creates.


## A puzzle: the light window with a dark button

Two factories each build a window and a button. What does `screen` print with each, and what goes wrong if you pick parts by hand?

```python
class LightButton:
    def render(self):
        return "[light]"


class DarkButton:
    def render(self):
        return "[dark]"


class LightWindow:
    def render(self):
        return "(light)"


class DarkWindow:
    def render(self):
        return "(dark)"


class LightFactory:
    def button(self):
        return LightButton()

    def window(self):
        return LightWindow()


class DarkFactory:
    def button(self):
        return DarkButton()

    def window(self):
        return DarkWindow()


def screen(factory):
    return factory.window().render() + factory.button().render()


print(screen(LightFactory()), screen(DarkFactory()))
mixed = LightFactory().window().render() + DarkFactory().button().render()
print("mixed family:", mixed)
```

<details>
<summary>Answer</summary>

```text
(light)[light] (dark)[dark]
mixed family: (light)[dark]
```

Through one factory the pieces always match: `(light)[light]` and `(dark)[dark]`. Picking parts separately produced the **mixed family** `(light)[dark]`, which is the bug Abstract Factory exists to prevent: the caller chooses a family once and cannot get an inconsistent set. The price is that a new product type (say a menu) means a new method on every factory.

</details>

---

## 1. Why This Matters: The Interview Trap

Candidates often answer the question "What is an Abstract Factory?" by describing it as *"a factory of factories"* or *"an interface with multiple factory methods."*

While mechanically true, that answer fails the interview because it misses the **architectural purpose**: **family consistency**.

### The Junior Trap
- **Weak Answer:** *"Abstract Factory is an abstract class or interface used to make factories. It's like Factory Method, but you have an interface for the factory, and then concrete factories implement it to return concrete objects."*

An interviewer will immediately follow up:
- *"If I have a factory that creates a `User` and an `Order`, is that an Abstract Factory?"*  
  (No! That is just an arbitrary container or service. In an Abstract Factory, the products **must belong to the same family and be designed to collaborate together**).
- *"What happens if your client application accidentally pairs an AWS S3 Storage client with an Azure Service Bus queue client?"*  
  (Runtime configuration mismatch, incompatible authentication credentials, and architectural chaos).

### The Senior Reality
- **Strong Answer:** *"Abstract Factory provides an interface for creating families of related or dependent objects without specifying their concrete classes. Its primary responsibility is enforcing consistency: it guarantees that products from one family are never accidentally mixed with products from another.*
*For example, in a multi-cloud abstraction layer, an `AwsCloudFactory` guarantees that both the `BlobStorage` and `MessageQueue` instances created are AWS-native (S3 and SQS). The client code simply consumes `ICloudFactory` and remains completely decoupled from cloud vendor specifics.*
*The primary architectural trade-off of Abstract Factory is high rigidity: adding a new product type requires modifying the abstract factory interface and every existing concrete factory subclass."*

---

## 1A. The Visual Story: Problem -> Analogy -> Solution

### The Problem (Why Naive Code Explodes)
Imagine building a furniture store simulator with `Chair`, `Sofa`, and `CoffeeTable` across three styles: `Modern`, `Victorian`, and `ArtDeco`. If room-assembly code directly instantiates `new ModernChair()`, `new VictorianSofa()`, and `new ArtDecoCoffeeTable()`, nothing stops a developer from accidentally pairing a Victorian sofa with a Modern chair. Worse, adding a `Scandinavian` line forces you to update conditional `switch` statements in every room-assembly module across the codebase.

### Real-World Analogy
A **Furniture Showroom Brand Lineup** (e.g., an IKEA Modern collection vs. an Antique Victorian collection). Once you choose a showroom collection (`ModernFurnitureFactory`), every item you request—chair, sofa, or coffee table—is guaranteed to come from the exact same aesthetic family without you inspecting each piece's concrete label.

### Visual Problem -> Solution Diagram

**Before: Mismatched Families & Conditional Coupling**

```mermaid
flowchart LR
    Client1["RoomAssembler"] -->|"new ModernChair()"| MC["ModernChair"]
    Client1 -->|"new VictorianSofa()"| VS["VictorianSofa (Mismatch!)"]
```

**After: Abstract Factory Guarantees Family Consistency**

```mermaid
flowchart LR
    Client2["RoomAssembler"] -->|"uses"| IFac["FurnitureFactory"]
    ModFac["ModernFactory"] -.->|implements| IFac
    VicFac["VictorianFactory"] -.->|implements| IFac
    ModFac -->|"creates"| MC2["ModernChair + ModernSofa"]
    VicFac -->|"creates"| VS2["VictorianChair + VictorianSofa"]
```

### Applicability & Pattern Relations
- **Use when:** your code needs to work with various families of related products, but you do not want it to depend on the concrete classes of those products; or you have a class with a set of Factory Methods that blur its primary responsibility.
- **Relations with Other Patterns:**
  - **Abstract Factory** classes are often implemented using a set of **Factory Methods**, though you can also use **Prototype** to compose them.
  - **Builder** focuses on constructing a complex object step by step, whereas **Abstract Factory** specializes in creating families of related objects immediately in one shot.
  - **Abstract Factory** can serve as an alternative to **Facade** when you only want to hide the way subsystem objects are created from client code.

---

## 2. Visual Mental Model: Product Families & Taxonomic Comparison

An Abstract Factory groups multiple related Factory Methods into a single cohesive interface:

**1. Consumer & Abstract Contracts**

```mermaid
flowchart LR
    SyncService["CloudBackupService\n(Depends ONLY on Abstractions)"] --> IFactory["ICloudResourceFactory\n+ CreateBlobStorage()\n+ CreateMessageQueue()"]
    SyncService --> IStorage["IBlobStorage\n+ Upload(name, data)"]
    SyncService --> IQueue["IMessageQueue\n+ Enqueue(payload)"]
```

**2. Family 1: AWS Concrete Family**

```mermaid
flowchart TD
    AwsFactory["AwsResource\nFactory"] -.->|implements| IFactory["ICloudResource\nFactory"]
    AwsFactory -->|creates| S3["S3Blob\nStorage"]
    AwsFactory -->|creates| SQS["SqsMessage\nQueue"]
    S3 -.->|implements| IStorage["IBlobStorage"]
    SQS -.->|implements| IQueue["IMessageQueue"]
```

**3. Family 2: Azure Concrete Family**

```mermaid
flowchart TD
    AzureFactory["AzureResource\nFactory"] -.->|implements| IFactory["ICloudResource\nFactory"]
    AzureFactory -->|creates| AzBlob["AzureBlob\nStorage"]
    AzureFactory -->|creates| AzBus["AzureServiceBus\nQueue"]
    AzBlob -.->|implements| IStorage["IBlobStorage"]
    AzBus -.->|implements| IQueue["IMessageQueue"]
```

### Architectural Comparison: Factory Method vs. Abstract Factory

| Architectural Dimension | Factory Method | Abstract Factory |
| :--- | :--- | :--- |
| **Primary Scope** | Creates **one** product | Creates **families of related** products |
| **Core Mechanism** | **Inheritance:** Subclasses override a factory method | **Object Composition:** Client is injected with a factory instance |
| **Focus / Goal** | Decouple client from a single concrete class | Enforce semantic consistency between multiple collaborating objects |
| **Adding a New Variant / Family** | Add a new product and creator subclass | Add a new concrete factory class implementing the factory interface |
| **Adding a New Product Type** | Trivial (unrelated to other creators) | **Extremely Expensive:** Must update the abstract factory and all concrete factories |
| **Real-World Analogy** | A car dealership method: `CreateSedan()` | A complete vehicle platform: `CreateEngine()`, `CreateChassis()`, `CreateTires()` |

---

## 3. Code Implementation

Let us implement a multi-cloud infrastructure engine where backup files and synchronization events are handled by matched cloud primitives (Storage + Queue) without vendor cross-contamination.

````carousel
```python
from abc import ABC, abstractmethod


# =====================================================================
# 1. ABSTRACT PRODUCTS (The Family Members)
# =====================================================================
class IBlobStorage(ABC):

  @abstractmethod
  def upload(self, file_name: str, payload: bytes) -> str:
    """Uploads a binary blob and returns its URI."""
    pass


class IMessageQueue(ABC):

  @abstractmethod
  def enqueue(self, event_type: str, data: str) -> str:
    """Dispatches a notification event into the cloud queue."""
    pass


# =====================================================================
# 2. CONCRETE PRODUCTS: AWS Family
# =====================================================================
class S3BlobStorage(IBlobStorage):

  def upload(self, file_name: str, payload: bytes) -> str:
    return f"s3://production-bucket/{file_name} ({len(payload)} bytes)"


class SqsMessageQueue(IMessageQueue):

  def enqueue(self, event_type: str, data: str) -> str:
    return f"[AWS SQS MessageId: sqs-9102] Event: {event_type} | Body: {data}"


# =====================================================================
# 3. CONCRETE PRODUCTS: Azure Family
# =====================================================================
class AzureBlobStorage(IBlobStorage):

  def upload(self, file_name: str, payload: bytes) -> str:
    return (
        f"https://prodstorage.blob.core.windows.net/data/{file_name}"
        f" ({len(payload)} bytes)"
    )


class AzureServiceBusQueue(IMessageQueue):

  def enqueue(self, event_type: str, data: str) -> str:
    return f"[Azure ServiceBus Seq: asb-4410] Event: {event_type} | Body: {data}"


# =====================================================================
# 4. ABSTRACT FACTORY CONTRACT
# =====================================================================
class ICloudResourceFactory(ABC):

  @abstractmethod
  def create_blob_storage(self) -> IBlobStorage:
    pass

  @abstractmethod
  def create_message_queue(self) -> IMessageQueue:
    pass


# =====================================================================
# 5. CONCRETE FACTORIES
# =====================================================================
class AwsResourceFactory(ICloudResourceFactory):

  def create_blob_storage(self) -> IBlobStorage:
    return S3BlobStorage()

  def create_message_queue(self) -> IMessageQueue:
    return SqsMessageQueue()


class AzureResourceFactory(ICloudResourceFactory):

  def create_blob_storage(self) -> IBlobStorage:
    return AzureBlobStorage()

  def create_message_queue(self) -> IMessageQueue:
    return AzureServiceBusQueue()


# =====================================================================
# 6. CLIENT: Consumes factory and products purely via abstractions
# =====================================================================
class CloudBackupService:

  def __init__(self, factory: ICloudResourceFactory) -> None:
    # Client receives a factory that guarantees matched family products
    self._storage = factory.create_blob_storage()
    self._queue = factory.create_message_queue()

  def backup_and_notify(self, file_name: str, payload: bytes) -> None:
    uri = self._storage.upload(file_name, payload)
    receipt = self._queue.enqueue("BackupCompleted", uri)
    print(f"Uploaded to: {uri}")
    print(f"Enqueued: {receipt}")


# Demonstration
if __name__ == "__main__":
  dummy_data = b"Encrypted financial audit records"

  # 1. Run pipeline against AWS family
  print("--- Running AWS Backup ---")
  aws_pipeline = CloudBackupService(AwsResourceFactory())
  aws_pipeline.backup_and_notify("audit_2026.csv", dummy_data)

  # 2. Run pipeline against Azure family
  print("\n--- Running Azure Backup ---")
  azure_pipeline = CloudBackupService(AzureResourceFactory())
  azure_pipeline.backup_and_notify("audit_2026.csv", dummy_data)
```
<!-- slide -->
```csharp
using System;
using System.Text;

// =====================================================================
// 1. ABSTRACT PRODUCTS (The Family Members)
// =====================================================================
public interface IBlobStorage
{
    string Upload(string fileName, byte[] payload);
}

public interface IMessageQueue
{
    string Enqueue(string eventType, string data);
}

// =====================================================================
// 2. CONCRETE PRODUCTS: AWS Family
// =====================================================================
public class S3BlobStorage : IBlobStorage
{
    public string Upload(string fileName, byte[] payload) =>
        $"s3://production-bucket/{fileName} ({payload.Length} bytes)";
}

public class SqsMessageQueue : IMessageQueue
{
    public string Enqueue(string eventType, string data) =>
        $"[AWS SQS MessageId: sqs-9102] Event: {eventType} | Body: {data}";
}

// =====================================================================
// 3. CONCRETE PRODUCTS: Azure Family
// =====================================================================
public class AzureBlobStorage : IBlobStorage
{
    public string Upload(string fileName, byte[] payload) =>
        $"https://prodstorage.blob.core.windows.net/data/{fileName} ({payload.Length} bytes)";
}

public class AzureServiceBusQueue : IMessageQueue
{
    public string Enqueue(string eventType, string data) =>
        $"[Azure ServiceBus Seq: asb-4410] Event: {eventType} | Body: {data}";
}

// =====================================================================
// 4. ABSTRACT FACTORY CONTRACT
// =====================================================================
public interface ICloudResourceFactory
{
    IBlobStorage CreateBlobStorage();
    IMessageQueue CreateMessageQueue();
}

// =====================================================================
// 5. CONCRETE FACTORIES
// =====================================================================
public class AwsResourceFactory : ICloudResourceFactory
{
    public IBlobStorage CreateBlobStorage() => new S3BlobStorage();
    public IMessageQueue CreateMessageQueue() => new SqsMessageQueue();
}

public class AzureResourceFactory : ICloudResourceFactory
{
    public IBlobStorage CreateBlobStorage() => new AzureBlobStorage();
    public IMessageQueue CreateMessageQueue() => new AzureServiceBusQueue();
}

// =====================================================================
// 6. CLIENT: Consumes factory and products purely via abstractions
// =====================================================================
public class CloudBackupService
{
    private readonly IBlobStorage _storage;
    private readonly IMessageQueue _queue;

    public CloudBackupService(ICloudResourceFactory factory)
    {
        if (factory == null) throw new ArgumentNullException(nameof(factory));
        // Client receives a factory that guarantees matched family products
        _storage = factory.CreateBlobStorage();
        _queue = factory.CreateMessageQueue();
    }

    public void BackupAndNotify(string fileName, byte[] payload)
    {
        string uri = _storage.Upload(fileName, payload);
        string receipt = _queue.Enqueue("BackupCompleted", uri);
        Console.WriteLine($"Uploaded to: {uri}");
        Console.WriteLine($"Enqueued: {receipt}");
    }
}

public class Program
{
    public static void Main()
    {
        byte[] dummyData = Encoding.UTF8.GetBytes("Encrypted financial audit records");

        // 1. Run pipeline against AWS family
        Console.WriteLine("--- Running AWS Backup ---");
        var awsPipeline = new CloudBackupService(new AwsResourceFactory());
        awsPipeline.BackupAndNotify("audit_2026.csv", dummyData);

        // 2. Run pipeline against Azure family
        Console.WriteLine("\n--- Running Azure Backup ---");
        var azurePipeline = new CloudBackupService(new AzureResourceFactory());
        azurePipeline.BackupAndNotify("audit_2026.csv", dummyData);
    }
}
```
````

**Expected Output (Both Languages):**
```text
--- Running AWS Backup ---
Uploaded to: s3://production-bucket/audit_2026.csv (33 bytes)
Enqueued: [AWS SQS MessageId: sqs-9102] Event: BackupCompleted | Body: s3://production-bucket/audit_2026.csv (33 bytes)

--- Running Azure Backup ---
Uploaded to: https://prodstorage.blob.core.windows.net/data/audit_2026.csv (33 bytes)
Enqueued: [Azure ServiceBus Seq: asb-4410] Event: BackupCompleted | Body: https://prodstorage.blob.core.windows.net/data/audit_2026.csv (33 bytes)
```

---

## 3A. Where It Is Used, Why It Exists & Progressive Buildup

### Where It Is Used (Real-World Systems & LLD Interviews)

| Domain / Ecosystem | Concrete Real-World Usage | LLD Interview Problem Where You Use It |
| :--- | :--- | :--- |
| **.NET BCL / EF Core** | `System.Data.Common.DbProviderFactory` (`CreateConnection`, `CreateCommand`, `CreateParameter`), `JsonConverterFactory` | **Multi-DB Repository Layer:** Ensuring `SqlConnection` is only ever paired with `SqlCommand` and `SqlParameter`. |
| **Python stdlib / Frameworks** | `os.path` (`posixpath` vs `ntpath` families), PEP 249 DB-API drivers (`Connection` + `Cursor` pairs), PyQt/Tkinter theme kits | **Cross-Platform UI / Document Renderer:** Rendering matched `Button` + `Checkbox` + `Scrollbar` for `DarkTheme` vs `LightTheme`. |
| **Go / Cloud SDKs** | Multi-cloud abstraction layers (AWS `S3 + SQS + KMS` vs GCP `GCS + PubSub + CloudKMS`) | **Multi-Cloud Storage & Queue Engine:** Guaranteeing backup blobs and notification events stay within one cloud vendor. |
| **TypeScript / Frontend & Node** | React/Design System theme providers (`MaterialFactory` vs `CupertinoFactory`), ORM dialect factories (Postgres vs MySQL) | **Payment / Checkout Regional Suite:** Pairing regional `TaxCalculator` + `InvoiceFormatter` + `PaymentGateway` (`EU` vs `US`). |
| **Game Engines** | Level-themed asset factories (`SciFiLevelFactory` -> `LaserTurret` + `AlienDrone` vs `MedievalLevelFactory`) | **RPG / Strategy Game:** Spawning cohesive faction units (`ElfArcher` + `ElfBarracks` vs `OrcWarrior` + `OrcBarracks`). |

### Why It Is Used — The Step-by-Step Buildup (Before -> Pain -> Pattern)

#### Stage 0: Naive Code (Independent Factories Allow Cross-Family Mixing)

```python
# Stage 0: Separate flags for UI widgets let incompatible themes mix
def render_checkout(theme: str, os_style: str) -> None:
    btn = DarkButton() if theme == "dark" else LightButton()
    # Bug waiting to happen: caller passes theme="dark", os_style="light"!
    modal = DarkModal() if os_style == "dark" else LightModal()
    btn.render()
    modal.render()
```

#### What Breaks as Requirements Grow
- **Requirement 2 (4 Widgets per Family & 3 Themes):** Every caller has to pass `theme` into 4 separate `if/elif` blocks. One typo (`os_style="light"`) renders a bright white modal with dark-mode invisible white text.
- **Requirement 3 (Regional Compliance / Vendor Coupling):** In a payment or cloud system, mixing `AwsS3Storage` with `AzureServiceBusQueue` fails at runtime because IAM credentials and network VPCs are incompatible.

#### Step-by-Step Refactoring
1. **Step 1 (Group Related Products):** Define abstract contracts for each collaborating product (`IButton`, `IModal` or `IBlobStorage`, `IMessageQueue`).
2. **Step 2 (Unify Behind One Factory Contract):** Create `IUIFactory` with `create_button()` and `create_modal()`. Pass a single `DarkUIFactory` or `LightUIFactory` instance to the client—making cross-family mixing **structurally impossible**.

### Progressive Real-World Examples (More & More Typical Use Cases)

````carousel
```python
# Example A (Everyday Simple Case): Cross-Theme UI Component Kit
from abc import ABC, abstractmethod

class IButton(ABC):
    @abstractmethod
    def paint(self) -> str: ...

class ICheckbox(ABC):
    @abstractmethod
    def paint(self) -> str: ...

class DarkButton(IButton):
    def paint(self) -> str: return "[Dark Button]"

class DarkCheckbox(ICheckbox):
    def paint(self) -> str: return "[Dark Checkbox]"

class IUIFactory(ABC):
    @abstractmethod
    def create_button(self) -> IButton: ...
    @abstractmethod
    def create_checkbox(self) -> ICheckbox: ...

class DarkUIFactory(IUIFactory):
    def create_button(self) -> IButton: return DarkButton()
    def create_checkbox(self) -> ICheckbox: return DarkCheckbox()
```
<!-- slide -->
```go
// Example B (Production Backend / Middleware Case): Regional Compliance Suite (US vs EU)
package billing

type TaxCalculator interface{ Rate() float64 }
type InvoiceFormatter interface{ Format(amount float64) string }

type RegionalBillingFactory interface {
	NewTaxCalculator() TaxCalculator
	NewInvoiceFormatter() InvoiceFormatter
}

type EUBillingFactory struct{}
func (EUBillingFactory) NewTaxCalculator() TaxCalculator       { return euVAT{} }
func (EUBillingFactory) NewInvoiceFormatter() InvoiceFormatter { return euInvoice{} }

type euVAT struct{}
func (euVAT) Rate() float64 { return 0.20 }

type euInvoice struct{}
func (euInvoice) Format(a float64) string { return "EUR Invoice" }
```
<!-- slide -->
```csharp
// Example C (Classic LLD Interview Problem): Database Driver Family (SqlServer vs Postgres)
public interface IDbConn { void Open(); }
public interface IDbCmd { void Execute(string sql); }

public interface IDbDriverFactory
{
    IDbConn CreateConnection();
    IDbCmd CreateCommand();
}

public sealed class PostgresDriverFactory : IDbDriverFactory
{
    public IDbConn CreateConnection() => new NpgsqlConn();
    public IDbCmd CreateCommand() => new NpgsqlCmd();
}

public sealed class NpgsqlConn : IDbConn { public void Open() => Console.WriteLine("Postgres open"); }
public sealed class NpgsqlCmd : IDbCmd { public void Execute(string sql) => Console.WriteLine($"PG: {sql}"); }
```
````

---

## 4. Where You Already Use It

### In .NET / C#
- **`System.Data.Common.DbProviderFactory`:** The canonical GoF Abstract Factory in .NET. It produces complete families of database access objects:
  - `CreateConnection()` -> returns `DbConnection` (e.g., `SqlConnection`, `NpgsqlConnection`)
  - `CreateCommand()` -> returns `DbCommand`
  - `CreateParameter()` -> returns `DbParameter`
  - `CreateDataAdapter()` -> returns `DbDataAdapter`  
  Because all objects stem from the same provider factory, the runtime guarantees you cannot pass a Postgres `NpgsqlParameter` into a SQL Server `SqlCommand`.
- **`System.Text.Json.Serialization.JsonConverterFactory`:** An abstract factory that evaluates whether a type can be converted and instantiates matched `JsonConverter` family handlers for complex generics.
- **Cross-Platform UI Rendering (.NET MAUI):** Maps abstract UI controls (`IButton`, `ISlider`) to platform-specific renderer families (WinUI on Windows, UIKit on iOS, Android View hierarchy).

### In Python
- **`os.path` Module:** In Python, `os.path` is an abstract interface dynamically bound at runtime to either `posixpath` (on Linux/macOS) or `ntpath` (on Windows). Both families provide identical signatures (`join`, `split`, `abspath`), ensuring all path operations remain platform-consistent.
- **Python Database API Specification (PEP 249):** Libraries conforming to PEP 249 (`sqlite3`, `psycopg2`, `mysqlclient`) act as concrete factories creating matched sets of `Connection` and `Cursor` objects.
- **GUI Libraries (Tkinter / PyQt):** Theme engines provide matched families of widgets (DarkTheme vs LightTheme producing coordinated buttons, text fields, and scroll bars).

---

## 5. Pitfalls and When Not to Use It

### 1. The "New Product" Maintenance Crisis
The most severe drawback of Abstract Factory is its **rigidity against new product types**.  
If you need to add a third cloud service—say, `CreateKeyVault(): IKeyVault`—you must update:
1. The `ICloudResourceFactory` interface.
2. `AwsResourceFactory`.
3. `AzureResourceFactory`.
4. `GcpResourceFactory` (and every other existing implementation).  
This directly violates the **Interface Segregation Principle** (ISP) and triggers breaking changes across all factory implementations.

### 2. Over-Engineering Single-Variant Systems
If your backend services are deployed exclusively on AWS and will never migrate to Azure or GCP, building an `ICloudResourceFactory` is speculative generality. Direct dependency injection of `IAmazonS3` and `IAmazonSQS` is cleaner and avoids pointless layers of abstraction.

### 3. Divergent Configuration Models
Different product families often require radically different initialization parameters. AWS requires IAM roles and region identifiers; Azure requires connection strings and tenant IDs. Forcing these disparate parameters into a uniform `CreateBlobStorage()` method forces engineers to use clumsy configuration objects or ambient context.

---

## 6. Exercises & Practical Drills

### Drill 1: Identify the Design Smell
An engineer proposes the following interface to simplify factory code:

```csharp
public interface IApplicationFactory
{
    IUserRepository CreateUserRepository();
    IPaymentGateway CreatePaymentGateway();
    IPdfReportGenerator CreatePdfReportGenerator();
}
```

Is this a valid Abstract Factory? Why or why not?

<details>
<summary>Answer</summary>

**Design Smell:** This is **not** an Abstract Factory; it is a **God Factory** or **Service Locator in disguise**.  
An Abstract Factory's defining characteristic is that its products belong to a **cohesive family designed to collaborate together** (e.g., all AWS components, or all Dark Theme components).  
A repository, payment gateway, and PDF generator have no family dependency or mutual coupling. Packing unrelated factory methods into one interface violates the Single Responsibility Principle and Interface Segregation Principle. Each service should be registered and resolved independently via Dependency Injection.
</details>

### Drill 2: Multi-Theme UI Architecture
Design the class interfaces for an Abstract Factory that provides matched UI components for an admin portal supporting two visual themes: `StandardTheme` and `HighContrastAccessibilityTheme`. Each theme must produce a `Header` and an `ActionButton`.

<details>
<summary>Answer</summary>

```csharp
// Products
public interface IHeader { string RenderTitle(string text); }
public interface IActionButton { string RenderButton(string label); }

// Abstract Factory
public interface IThemeFactory
{
    IHeader CreateHeader();
    IActionButton CreateActionButton();
}

// Concrete Factory 1
public class StandardThemeFactory : IThemeFactory
{
    public IHeader CreateHeader() => new StandardHeader();
    public IActionButton CreateActionButton() => new StandardActionButton();
}

// Concrete Factory 2
public class HighContrastThemeFactory : IThemeFactory
{
    public IHeader CreateHeader() => new HighContrastHeader();
    public IActionButton CreateActionButton() => new HighContrastActionButton();
}
```
Now, passing `HighContrastThemeFactory` to the rendering view engine guarantees that buttons and headers always share the accessible high-contrast palette without mixing styling rules.
</details>

---

## 7. Interview Questions & Model Answers

<details>
<summary><strong>1. What is the difference between Factory Method and Abstract Factory? [BASIC]</strong></summary>

The core distinction lies in **scope and structural mechanism**:

1. **Scope of Products:**
   - **Factory Method** creates a **single product**. Its intent is to decouple the client from a specific concrete class by delegating the instantiation of that one object to a subclass.
   - **Abstract Factory** creates **families of related or dependent products**. Its intent is to enforce consistency across multiple collaborating objects so that products from incompatible families are never mixed.

2. **Structural Mechanism:**
   - Factory Method relies on **inheritance**: an abstract base creator defines the factory method, and concrete creator subclasses override it.
   - Abstract Factory relies on **composition**: the client is injected with an abstract factory object, which it invokes to instantiate product family members.

In practice, an Abstract Factory is often implemented as a class whose methods are themselves individual Factory Methods.

</details>

<details>
<summary><strong>2. When would you use an Abstract Factory? [SCENARIO]</strong></summary>

You should use an Abstract Factory when a system must configure and collaborate with multiple families of related objects, and the system must enforce that objects from different families are **never accidentally intermingled**.

Common scenarios include:
1. **Multi-Cloud Infrastructure Abstractions:** Creating cloud primitives where storage, queues, secret managers, and identity clients must strictly match the chosen provider (e.g., AWS S3 + SQS vs. Azure Blob + Service Bus).
2. **Cross-Platform UI Rendering & Theming:** Providing UI widget families (buttons, scrollbars, dialog boxes) tailored to specific operating systems (Windows WinUI vs. macOS Cocoa) or visual themes (Dark Mode vs. High-Contrast Accessibility Mode).
3. **Database Driver Engines:** When an ORM or data framework needs to instantiate connections, SQL commands, parameter wrappers, and transaction coordinators that must all strictly belong to the same database engine (PostgreSQL, Oracle, or SQL Server).

</details>

<details>
<summary><strong>3. Give a real-world example. [SCENARIO]</strong></summary>

A quintessential real-world example is **`DbProviderFactory` in .NET ADO.NET (`System.Data.Common`)**.

When building a database-agnostic data access layer, writing `new SqlConnection()` or `new NpgsqlConnection()` hardcodes the database vendor. Instead, .NET provides `DbProviderFactory`, which acts as an Abstract Factory exposing:
- `CreateConnection()` -> returns `DbConnection`
- `CreateCommand()` -> returns `DbCommand`
- `CreateParameter()` -> returns `DbParameter`
- `CreateDataAdapter()` -> returns `DbDataAdapter`

At runtime, based on application configuration (`appsettings.json`), the application resolves either `SqlClientFactory.Instance` or `NpgsqlFactory.Instance`. The data layer interacts entirely with base classes. Crucially, the Abstract Factory guarantees that a PostgreSQL command object cannot accidentally be paired with a Microsoft SQL Server connection, preventing fatal runtime parameter mismatch exceptions.

</details>

<details>
<summary><strong>4. What is the main weakness of Abstract Factory? [TRICKY]</strong></summary>

Adding a new *product type* (say `Slider`) means changing the factory interface and every concrete factory. It is easy to add families, hard to add product kinds.

</details>

<details>
<summary><strong>5. When would you prefer plain DI over an Abstract Factory? [SCENARIO]</strong></summary>

If the family is chosen once at startup (e.g. one DB provider), register the concrete services in the container and skip the factory. Use the pattern when the family is chosen at runtime per request or tenant.

</details>

<details>
<summary><strong>6. Give a one-line example of an Abstract Factory in .NET. [SCENARIO]</strong></summary>

`DbProviderFactory`: one factory per provider that creates a matching `DbConnection`, `DbCommand`, and `DbParameter`.

</details>

---

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Abstract Factory: Light and Dark Widget Families](/practice/code/abstract-factory-themes/):** two factories that each make a matching button and window.
- **[Abstract Factory: A Writer and Reader That Belong Together](/practice/code/abstract-factory-storage-family/):** a family whose parts share one backend.
- **[Abstract Factory: Refuse to Mix Families](/practice/code/abstract-factory-family-guard/):** the guard that proves all parts come from one family.

More practice on the same ideas:

- **[Notification Channel Factory](/practice/code/lld-notification-factory/):** a single factory to start from.
- **[Sender Registry (Factory)](/practice/code/sender-registry/):** the registry style of creation.
- **[Payment Gateway Adapters](/practice/code/lld-payment-adapters/):** a family of gateways behind one contract.
- **[UML: Choose the Relationship](/practice/code/uml-choose-the-relationship/):** draw the factory-to-product relationship.

For more practice, take the full quiz set [Design patterns: Abstract Factory](/practice/quiz/lld-pattern-abstract-factory/) (16 questions).

---

## Try it

Run this: swapping the factory swaps the whole family consistently. Then redraw it in [LLD Studio](/tools/lld-studio/); the [track hub](../README.md) has the pattern-choice drills.

```python
class LightFactory:
    def button(self): return "light-button"
    def input(self): return "light-input"
class DarkFactory:
    def button(self): return "dark-button"
    def input(self): return "dark-input"

def render(f): return (f.button(), f.input())
assert render(DarkFactory()) == ("dark-button", "dark-input")   # never mixed
```

---

## What you'd say in two minutes

> "Abstract Factory creates a family of related objects that must be used together, behind one factory interface. The client holds a `UiFactory` and asks it for a button and a checkbox, so it cannot mix a Windows button with a Mac checkbox. Switching the family is switching one object. The trade-off is that adding a new kind of product means changing every factory."

## One-page cheat sheet

```text
ABSTRACT FACTORY  interface with N create_*() -> product FAMILY
Concrete factory = one family (Light / Dark, SQL / Mongo, Win / Mac)
Guarantees consistency: no Dark button inside a Light form
Factory Method = 1 product, inheritance | Abstract Factory = many, composition
Adding a new FAMILY is easy; adding a new PRODUCT TYPE touches all factories
Use when: themes, cross-platform UI, DB provider sets
```

---

## Check yourself

> [!check]
> - I can say what a product family is
> - I can write one factory interface with several create methods
> - I can switch a whole family by changing one object
> - I can tell Abstract Factory from Factory Method
> - I can name the cost of adding a new product kind

> [!cheatsheet] Abstract Factory — Master Cheat Sheet
> ### 1. Core Structure & Family Consistency
> - **Intent:** One abstract factory interface (`IUiFactory`, `DbProviderFactory`) exposes multiple creation methods for a **cohesive family** of related products.
> - **Guarantee:** Callers receive one concrete factory at the boundary, making incompatible mixes (like a light window with a dark button, or a SQL Server command on a Postgres connection) impossible.
> - **vs. Factory Method:** Factory Method creates **one** product via inheritance; Abstract Factory creates **families** of products via composition.
>
> ### 2. Interview Verification Checklist
> - [ ] Emphasize **family consistency**—not just "a factory of factories"
> - [ ] Explain the asymmetry: adding a new *family* is easy (1 new factory), adding a new *product type* breaks every factory interface/implementation
> - [ ] Spot the "God Factory" smell when unrelated services (`UserRepo`, `PdfGenerator`) are grouped into one factory
> - [ ] Note when plain DI at startup suffices vs. runtime per-request/per-tenant family switching

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Abstract Factory Quiz](/practice/quiz/lld-dp-04-abstract-factory/).

<details>
<summary><strong>1. What core bug does Abstract Factory prevent that individual factories do not?</strong></summary>

Mixing incompatible products from different families—such as pairing a <code>LightWindow</code> with a <code>DarkButton</code> or a PostgreSQL command with a SQL Server connection.
</details>

<details>
<summary><strong>2. How does Abstract Factory differ from Factory Method in scope and mechanism?</strong></summary>

Factory Method creates a single product by letting subclasses override a method (inheritance), whereas Abstract Factory creates a family of related products through an injected factory object (composition).
</details>

<details>
<summary><strong>3. What is the main architectural weakness of Abstract Factory?</strong></summary>

Adding a new product type (e.g., adding <code>CreateSlider()</code>) requires updating the abstract factory interface and every single concrete factory implementation.
</details>

<details>
<summary><strong>4. Why is an interface with <code>CreateUserRepository()</code>, <code>CreatePaymentGateway()</code>, and <code>CreatePdfGenerator()</code> NOT a valid Abstract Factory?</strong></summary>

Those products do not form a cohesive, mutually dependent family; bundling unrelated creations creates a God Factory / Service Locator smell instead of separate DI registrations.
</details>

<details>
<summary><strong>5. Give a real-world .NET example of Abstract Factory.</strong></summary>

<code>System.Data.Common.DbProviderFactory</code>, where a single provider factory (<code>SqlClientFactory</code>, <code>NpgsqlFactory</code>) creates matching <code>DbConnection</code>, <code>DbCommand</code>, and <code>DbParameter</code> instances.
</details>

<details>
<summary><strong>6. When should you skip Abstract Factory and use plain Dependency Injection instead?</strong></summary>

When the product family is fixed once at application startup (e.g., a single cloud or database provider) rather than switched dynamically at runtime per request or tenant.
</details>

---

## Summary

- **Family consistency:** Abstract Factory groups creation of related products behind one interface so incompatible parts can never be mixed.
- **Swap once:** Changing the injected concrete factory swaps the entire family (themes, cloud providers, DB drivers) at once.
- **Extensibility trade-off:** Adding a new family is trivial; adding a new product kind forces changes across the factory interface and all concrete factories.
- **Avoid God Factories:** Only group objects that truly belong together—unrelated services belong in normal DI registration.

## Go deeper on the site

- [25.3 · Factory Method and Simple Factory](../03-factory-method-and-simple-factory/README.md): the previous lecture
- [25.5 · Builder](../05-builder/README.md): the next lecture
- [Track 25 overview](../README.md)

## Further reading

- [Microsoft Learn: DbProviderFactories Class Overview](https://learn.microsoft.com/en-us/dotnet/framework/data/adonet/obtaining-a-dbproviderfactory)
- [Refactoring.Guru: Abstract Factory Pattern](https://refactoring.guru/design-patterns/abstract-factory)
- [Python 3 PEP 249: Python Database API Specification v2.0](https://peps.python.org/pep-0249/)
- Gamma, Helm, Johnson, Vlissides: *Design Patterns: Elements of Reusable Object-Oriented Software* (Creational Patterns: Abstract Factory)
- [Martin Fowler: Patterns of Enterprise Application Architecture](https://martinfowler.com/eaaCatalog/)


## Next

**[25.5 · Builder](../05-builder/README.md)**: building a complex object one step at a time.
