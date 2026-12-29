> **Track:** [30 · OOP Pillar 2: Abstraction](../README.md) · **Part 3 of 4**

# 30.3 · Worked Storage Abstraction & Anti-Patterns

<!-- hero: lld -->
**Low-Level Design · Lecture 30.3 · 35 minutes** · Prerequisites: [30.2 · Designing Abstractions & Dependency Inversion](../02-designing-abstractions-and-dip/README.md).

> [!sixty]
> 1. A good storage abstraction speaks the caller's language: save, load, with an opaque handle.
> 2. Do **not** leak details such as file paths, SQL or HTTP status codes through it.
> 3. Every implementation must keep the same behaviour (the contract), not just the same method names.
> 4. A decorator or subclass may adapt behaviour as long as the contract holds.
> 5. Anti-patterns: a god interface, a leaky return value, a type check on the implementation.

> [!TIP]
> **Study pack** · [Abstraction · shared guide · PDF](/notes/lld-study-pack/oop-02-abstraction.pdf)

## Roadmap

This lecture puts the contract and dependency inversion together in one worked example: an abstract blob store with a template method, real and fake implementations, and a caller that knows only the abstract type. Then it walks through the edge cases interviewers push on and the anti-patterns to avoid.

After this lecture you will be able to:

- design a storage abstraction that speaks the caller's language and returns an opaque handle
- use a template method so every store validates keys the same way
- swap or wrap an implementation without changing a caller
- answer the edge-case questions about abstract classes in Python and C#
- name the common abstraction anti-patterns and their fixes

> [!key] **Every implementation must keep the behaviour, not just the method names.** A caller depends on `BlobStore`; a file, a bucket, a cache or a fake can stand behind it.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Write a `FakeStore` for a class of yours that writes to disk, and run one test against both the real store and the fake.

## A puzzle: a save that returned a file path

One storage returns a file path from `save`. Another returns an opaque handle and offers `load`. A third normalises names before saving. What do the callers get?

```python
class LeakyStorage:
    def save(self, name, data):
        path = f"/tmp/{name}.txt"          # callers now depend on a file path
        return path


class CleanStorage:
    def __init__(self):
        self._d = {}

    def save(self, name, data):
        self._d[name] = data
        return name                        # an opaque handle

    def load(self, handle):
        return self._d[handle]


leaky = LeakyStorage().save("a", "x")
print(leaky.endswith(".txt"), leaky.startswith("/tmp"))   # leaked detail

clean = CleanStorage()
h = clean.save("a", "x")
print(h, clean.load(h))


class ThrottledStorage(CleanStorage):      # a swap that keeps the contract
    def save(self, name, data):
        return super().save(name.lower(), data)


t = ThrottledStorage()
print(t.load(t.save("ABC", 1)))
```

<details>
<summary>Answer</summary>

```text
True True
a x
1
```

The leaky storage forces callers to learn it is a file store: they can now call `.endswith(".txt")` and depend on `/tmp`. The clean storage returns a handle (`a`) and loads the value back (`x`). A subclass that lowercases names still honours the contract: saving `ABC` and loading with the handle returns `1`. Swapping implementations is safe only while the contract stays the same.

</details>

## 9. Worked walkthrough: a storage abstraction

**Problem.** A reporting tool must archive reports. Today they go to disk, next month to a cloud bucket. We also want a cache layer, and tests must not touch the disk or the network.

**Design.**

- `BlobStore` is an **abstract class**. It checks the key (shared rule) and then calls two abstract steps, `_write` and `_read`. That is a template method, because every store must validate keys the same way.
- Three real implementations: `FileStore`, `BucketStore` (talks to any client with `put` and `get`) and `CachedStore` (wraps another store).
- One fake for tests: `InMemoryStore`.
- The caller, `archive_report`, only knows `BlobStore`.

**Core Implementations:**

```mermaid
classDiagram
  direction TB
  class BlobStore {
    <<abstract>>
    +save(key, data) void
    +load(key) bytes
    #_write(key, data)* void
    #_read(key)* bytes
  }
  class FileStore {
    #_write(key, data) void
    #_read(key) bytes
  }
  class InMemoryStore {
    <<fake for tests>>
    #_write(key, data) void
    #_read(key) bytes
  }
  BlobStore <|-- FileStore
  BlobStore <|-- InMemoryStore
```

**Bucket Adapter Inheritance:**

```mermaid
classDiagram
  direction LR
  class BlobStore {
    <<abstract>>
    +save(key, data) void
    +load(key) bytes
  }
  class BucketStore {
    #_write(key, data) void
    #_read(key) bytes
  }
  BlobStore <|-- BucketStore
```

**Bucket Adapter Dependency:**

```mermaid
classDiagram
  direction LR
  class BucketStore {
    #_write(key, data) void
    #_read(key) bytes
  }
  class BucketClient {
    <<interface>>
    +put(bucket, key, data) void
    +get(bucket, key) bytes
  }
  BucketStore o-- BucketClient : uses
```

**Caching Wrapper:**

```mermaid
classDiagram
  direction LR
  class BlobStore {
    <<abstract>>
    +save(key, data) void
    +load(key) bytes
  }
  class CachedStore {
    #_write(key, data) void
    #_read(key) bytes
  }
  BlobStore <|-- CachedStore
  CachedStore o-- BlobStore : wraps
```

````carousel
```python
import pathlib
import tempfile
from abc import ABC, abstractmethod


class BlobStore(ABC):
    def save(self, key: str, data: bytes) -> None:
        self._check_key(key)
        self._write(key, data)

    def load(self, key: str) -> bytes:
        self._check_key(key)
        return self._read(key)

    @staticmethod
    def _check_key(key: str) -> None:
        if not key or "/" in key or ".." in key:
            raise ValueError(f"bad key: {key!r}")

    @abstractmethod
    def _write(self, key: str, data: bytes) -> None: ...

    @abstractmethod
    def _read(self, key: str) -> bytes: ...


class InMemoryStore(BlobStore):  # the fake for tests
    def __init__(self) -> None:
        self.items: dict[str, bytes] = {}

    def _write(self, key: str, data: bytes) -> None:
        self.items[key] = data

    def _read(self, key: str) -> bytes:
        return self.items[key]


class FileStore(BlobStore):
    def __init__(self, folder: str) -> None:
        self.folder = pathlib.Path(folder)

    def _write(self, key: str, data: bytes) -> None:
        (self.folder / key).write_bytes(data)

    def _read(self, key: str) -> bytes:
        return (self.folder / key).read_bytes()


class FakeBucketClient:  # stands in for a real cloud SDK
    def __init__(self) -> None:
        self.objects: dict[tuple[str, str], bytes] = {}

    def put(self, bucket: str, key: str, data: bytes) -> None:
        self.objects[(bucket, key)] = data

    def get(self, bucket: str, key: str) -> bytes:
        return self.objects[(bucket, key)]


class BucketStore(BlobStore):
    def __init__(self, client, bucket: str) -> None:
        self.client, self.bucket = client, bucket

    def _write(self, key: str, data: bytes) -> None:
        self.client.put(self.bucket, key, data)

    def _read(self, key: str) -> bytes:
        return self.client.get(self.bucket, key)


class CachedStore(BlobStore):
    def __init__(self, inner: BlobStore) -> None:
        self.inner, self.cache = inner, {}

    def _write(self, key: str, data: bytes) -> None:
        self.inner.save(key, data)
        self.cache[key] = data

    def _read(self, key: str) -> bytes:
        if key not in self.cache:
            self.cache[key] = self.inner.load(key)
        return self.cache[key]


def archive_report(store: BlobStore, name: str, text: str) -> str:
    store.save(name, text.encode("utf-8"))  # knows only the contract
    return store.load(name).decode("utf-8")


with tempfile.TemporaryDirectory() as folder:
    stores = {
        "memory": InMemoryStore(),
        "file": FileStore(folder),
        "bucket": BucketStore(FakeBucketClient(), "reports"),
        "cached": CachedStore(InMemoryStore()),
    }
    for name, store in stores.items():
        print(name, "->", archive_report(store, "q1.txt", "revenue up"))

try:
    InMemoryStore().save("../secret", b"x")
except ValueError as error:
    print("ValueError:", error)
```
<!-- slide -->
```csharp
using System;
using System.Collections.Generic;
using System.IO;
using System.Text;

public abstract class BlobStore
{
    public void Save(string key, byte[] data)
    {
        CheckKey(key);
        Write(key, data);
    }

    public byte[] Load(string key)
    {
        CheckKey(key);
        return Read(key);
    }

    private static void CheckKey(string key)
    {
        if (string.IsNullOrEmpty(key) || key.Contains('/') || key.Contains(".."))
            throw new ArgumentException($"bad key: '{key}'");
    }

    protected abstract void Write(string key, byte[] data);
    protected abstract byte[] Read(string key);
}

public class InMemoryStore : BlobStore  // the fake for tests
{
    private readonly Dictionary<string, byte[]> _items = new();
    protected override void Write(string key, byte[] data) => _items[key] = data;
    protected override byte[] Read(string key) => _items[key];
}

public class FileStore : BlobStore
{
    private readonly string _folder;
    public FileStore(string folder) { _folder = folder; }
    protected override void Write(string key, byte[] data) =>
        File.WriteAllBytes(Path.Combine(_folder, key), data);
    protected override byte[] Read(string key) =>
        File.ReadAllBytes(Path.Combine(_folder, key));
}

public interface IBucketClient
{
    void Put(string bucket, string key, byte[] data);
    byte[] Get(string bucket, string key);
}

public class FakeBucketClient : IBucketClient  // stands in for a real cloud SDK
{
    private readonly Dictionary<(string, string), byte[]> _objects = new();
    public void Put(string bucket, string key, byte[] data) => _objects[(bucket, key)] = data;
    public byte[] Get(string bucket, string key) => _objects[(bucket, key)];
}

public class BucketStore : BlobStore
{
    private readonly IBucketClient _client;
    private readonly string _bucket;
    public BucketStore(IBucketClient client, string bucket) { _client = client; _bucket = bucket; }
    protected override void Write(string key, byte[] data) => _client.Put(_bucket, key, data);
    protected override byte[] Read(string key) => _client.Get(_bucket, key);
}

public class CachedStore : BlobStore
{
    private readonly BlobStore _inner;
    private readonly Dictionary<string, byte[]> _cache = new();
    public CachedStore(BlobStore inner) { _inner = inner; }

    protected override void Write(string key, byte[] data)
    {
        _inner.Save(key, data);
        _cache[key] = data;
    }

    protected override byte[] Read(string key)
    {
        if (!_cache.ContainsKey(key)) _cache[key] = _inner.Load(key);
        return _cache[key];
    }
}

public class Program
{
    public static string ArchiveReport(BlobStore store, string name, string text)
    {
        store.Save(name, Encoding.UTF8.GetBytes(text));   // knows only the contract
        return Encoding.UTF8.GetString(store.Load(name));
    }

    public static void Main()
    {
        string folder = Path.Combine(Path.GetTempPath(), "blobs-" + Guid.NewGuid());
        Directory.CreateDirectory(folder);
        try
        {
            var stores = new (string Name, BlobStore Store)[]
            {
                ("memory", new InMemoryStore()),
                ("file", new FileStore(folder)),
                ("bucket", new BucketStore(new FakeBucketClient(), "reports")),
                ("cached", new CachedStore(new InMemoryStore())),
            };
            foreach (var (name, store) in stores)
                Console.WriteLine($"{name} -> {ArchiveReport(store, "q1.txt", "revenue up")}");

            try { new InMemoryStore().Save("../secret", new byte[] { 1 }); }
            catch (ArgumentException ex) { Console.WriteLine("ArgumentException: " + ex.Message); }
        }
        finally
        {
            Directory.Delete(folder, true);
        }
    }
}
```
````

**Expected output (Python):**

```text
memory -> revenue up
file -> revenue up
bucket -> revenue up
cached -> revenue up
ValueError: bad key: '../secret'
```

**Expected output (C#):**

```text
memory -> revenue up
file -> revenue up
bucket -> revenue up
cached -> revenue up
ArgumentException: bad key: '../secret'
```

What this example shows:

- `archive_report` is **identical** for four stores. That is the whole point of abstraction.
- The key rule lives **once**, in the abstract class. A new store cannot forget it.
- Real SDK details (the bucket client) are hidden **inside** `BucketStore`. They never leak into the contract.
- `CachedStore` is both a `BlobStore` and *holds* a `BlobStore`. Abstraction makes this layering easy.
- Tests use `InMemoryStore`, so they are fast and need no disk.

**Extension point.** Interviewer says "now archive to S3." Write one new subclass that fills in `_write` and `_read`. `archive_report` does not change. If you had to edit it, the abstraction leaked. A second axis, such as compression, is another wrapper in the style of `CachedStore`, not a new branch in the base class.

---

## 10. Edge cases interviewers push on

1. **Can an abstract class have a constructor?** Yes, in both languages. You cannot call it with `new`, but subclasses call it through `super().__init__()` or `: base(...)`. It is the right place for shared validation and shared state.
2. **Can an abstract class have no abstract methods?** In C#, yes. It is still not instantiable, and it is a way to say "this is only a base". In Python, a class with `ABC` and *no* `@abstractmethod` **can** be instantiated, because there is nothing missing.
3. **Can an abstract method have a body?** In C#, no (use `virtual` for a default body). In Python, yes: the decorated function may contain code, and a subclass can call it with `super()`. It still must be overridden.
4. **Can you make an abstract method `private`?** In C#, no. An abstract member must be overridable, so it cannot be `private`. Use `protected` or `public`. In Python, privacy is by convention only, so `_write` works.
5. **Can an abstract class implement an interface without implementing all of it?** In C#, yes, if it re-declares the missing members as `abstract`. Subclasses then finish the job.
6. **Can a subclass of an abstract class also be abstract?** Yes. It may implement some methods and leave others abstract. Only the last concrete class must complete everything.
7. **What if two interfaces have a method with the same name?** C# lets you implement each explicitly (`void IA.Run()` and `void IB.Run()`). Python has no such feature, because one method name means one method.
8. **Static methods and abstract.** C# 11 allows `static abstract` members in interfaces (used by generic math). Python's `@staticmethod` can be stacked with `@abstractmethod`. Both are rare in interviews. Mention them only if asked.
9. **Interface with a default method.** In C#, the default method is only visible through the interface variable: `((IGreeter)polite).Shout("x")` works, `polite.Shout("x")` does not compile unless `Polite` declares its own `Shout`.
10. **Python `Protocol` and `isinstance`.** `isinstance(x, SomeProtocol)` only works if the protocol is decorated with `@runtime_checkable`, and it checks that the methods **exist**, not that their signatures match.

---

## 11. Anti-patterns

| Anti-pattern | Why it hurts | Better |
| :--- | :--- | :--- |
| **Interface for everything** (`IFoo` for each `Foo`) | Doubles the files and adds no flexibility | Add an interface when you have a second implementation or a fake |
| **God interface** with 20 methods | Implementers throw `NotSupported` for half of them | Split into small role interfaces (ISP) |
| **Leaky contract** (SMTP host in `send`) | Only one implementation can ever fit | Hide config inside the implementation |
| **Abstract method that most subclasses leave empty** | The contract lies about what is required | Make it a concrete no-op hook, or remove it |
| **Abstract class used only to share a helper** | Locks subclasses into one base (C#) and misuses inheritance | Put the helper in a small class and **compose** it |
| **`isinstance` checks on the abstract type** | The abstraction is not doing its job | Move the varying behaviour into the subclasses |
| **Forgetting `ABC` in Python** | `@abstractmethod` is silently ignored | Always inherit `ABC` and test that `Base()` raises `TypeError` |
| **Base class with `NotImplementedError`** | Errors show up late, in production | Use a real abstract method |
| **Deep abstract chains** (`A -> B -> C -> D`) | Nobody can tell where behaviour lives | Keep one level of abstraction, then compose |

---

## What you'd say in two minutes
> "Abstraction means exposing only what a caller needs and hiding how it is done. Think of a car dashboard: the steering wheel and pedals are the same for petrol, diesel and electric engines. In code, the dashboard is a **contract**, and the engine is the **implementation**.
>
> It is different from encapsulation. Encapsulation protects the *data* inside an object with private fields and validation. Abstraction decides what the *outside* should see, using abstract classes, interfaces or protocols.
>
> An **abstract method** has a signature and no body. An **abstract class** can mix abstract methods, concrete methods, state and a constructor, but you cannot instantiate it. In Python I inherit from `ABC` and use `@abstractmethod`, and I get a `TypeError` at runtime if I try. In C# the compiler stops me with error CS0144. An **interface** is a pure contract with no state, and a class can have many. Python also has `Protocol` for structural typing.
>
> I choose an abstract class when subclasses share code or state, for example a template method. I choose an interface when unrelated types need to offer the same capability, or when I want to inject a dependency and fake it in tests. That is dependency inversion: my business logic depends on a small `Channel` contract, not on `EmailSender`.
>
> I keep contracts small, name them by what they do, and I do not add one until I have two real cases, because a wrong abstraction is more expensive than a little duplication."

---

## One-page cheat sheet
```text
ABSTRACTION  = expose the essential contract, hide the how
vs ENCAPSULATION = protect the data inside (private + validation)

Abstract method : signature, no body (C#) / @abstractmethod (Python)
Abstract class  : can hold state, constructor, concrete + abstract methods; cannot be instantiated
Interface       : pure contract; many allowed; no instance state (C# 8+: default methods)
Protocol (Py)   : structural contract, no inheritance needed

Python  : class X(ABC) + @abstractmethod  -> TypeError at runtime when you create it
C#      : abstract class / interface      -> CS0144 (new abstract), CS0534 (missing override)

Choose  : shared code/state or template method -> abstract class
          capability across unrelated types, DI, fakes -> interface / Protocol
Design  : small, stable, named by "what", no leaks, wait for 2 real cases
SOLID   : I = small interfaces,  D = depend on the contract, inject the tool
Smells  : interface for everything, god interface, leaky signature, NotImplementedError base
```


## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Storage Abstraction: A BlobStore With a Template Method and a Fake](/practice/code/abs-blobstore-template/):** validate once in the base class, implement three steps in a fake, and call it through the abstract type.
- **[Storage Abstraction: A Harness That Checks the Contract](/practice/code/abs-store-contract-harness/):** seven contract rules run against any store, reporting the ones it breaks.
- **[Storage Abstraction: A Namespace Wrapper That Keeps the Contract](/practice/code/abs-namespaced-store/):** prefix every key with a tenant name and never let the prefix leak back.

More practice on the same ideas:

- **[Gateway Contract Check](/practice/code/gateway-contract-check/):** verify every implementation obeys one contract.
- **[Payment Gateway Adapters](/practice/code/lld-payment-adapters/):** several vendors behind one port.
- **[Payment Adapter](/practice/code/payment-adapter/):** translate a vendor to your port.
- **[Caching Repository Proxy](/practice/code/lld-repository-cache-proxy/):** wrap storage without changing the contract.

For more practice, take the full quiz set [OOP pillar 2: worked storage abstraction and anti-patterns](/practice/quiz/oop-abstraction-worked-storage/) (16 questions).

## Quiz

1. **Why should `BlobStore.save(data)` return an opaque handle instead of a file path?**
   <details><summary>Show Answer</summary>A file path leaks local filesystem assumptions; an opaque key/handle works identically across memory, disk, S3, and test fakes.</details>
2. **Why is matching method signatures alone not enough for a valid implementation?**
   <details><summary>Show Answer</summary>Implementations must also keep the same **behavioural contract**—such as whether a missing key returns `None` or raises `BlobNotFoundError`.</details>
3. **Where should backend-specific settings like `root_dir` or `s3_bucket` live?**
   <details><summary>Show Answer</summary>In the concrete implementation's constructor (`DiskBlobStore(root_dir)`), never as parameters on the `BlobStore` interface.</details>
4. **Name three abstraction anti-patterns highlighted in this lesson.**
   <details><summary>Show Answer</summary>1) **God interface** (too many unrelated methods), 2) **Leaky return value / parameter** (exposing paths, SQL, or HTTP codes), and 3) **Type-checking the implementation** (`isinstance(store, DiskStorage)` in callers).</details>
5. **How do you verify that every `BlobStore` implementation obeys the same contract?**
   <details><summary>Show Answer</summary>Write one **contract test suite** and run it against every concrete implementation and your test fake.</details>
6. **Can a caching decorator wrap a `BlobStore` without changing callers?**
   <details><summary>Show Answer</summary>Yes—as long as `CachedBlobStore` implements `BlobStore` and preserves the exact same behavioural guarantees.</details>

For more practice, take the full quiz set [LLD: Worked Storage Abstraction & Anti-Patterns](/practice/quiz/lld-core-30-03-worked-storage/) (16 questions).

> [!cheatsheet] Worked Storage Abstraction — Master Cheat Sheet
> ### 1. Clean Contract Design
> - **Opaque Handles:** `save(data) -> key` and `load(key) -> bytes` work across memory, disk, cloud, and fakes.
> - **Hide Config:** Pass `root_dir`, `bucket`, or credentials to concrete constructors, never to `BlobStore` methods.
> - **Behavioural Parity:** Every backend must honour the same return types, edge cases, and error types.
>
> ### 2. Abstraction Anti-Patterns
> - **God Interface:** Too many unrelated methods; split into small, focused roles.
> - **Leaky Abstraction:** Exposing file paths, SQL cursors, or HTTP status codes through the contract.
> - **Concrete Type Checks:** `isinstance(store, DiskStore)` in callers breaks substitutability.
>
> ### 3. Verification Checklist
> - [ ] Run one shared contract test suite against all backends (memory, disk, fake)
> - [ ] Keep driver-specific exceptions wrapped in domain errors at the boundary
> - [ ] Use `abstract class` for shared state/template steps; `interface` / `Protocol` for pure roles
> - [ ] Decorators (`CachedBlobStore`) must preserve the wrapped contract identically

## Check yourself

> [!check]
> - I can design a storage abstraction that speaks the caller's language and returns an opaque handle
> - I can use a template method so every store validates keys the same way
> - I can swap or wrap an implementation without changing a caller
> - I can answer the edge-case questions about abstract classes in Python and C#
> - I can name the common abstraction anti-patterns and their fixes

## Go deeper on the site

- [30.2 · Designing Abstractions & Dependency Inversion](../02-designing-abstractions-and-dip/README.md): the previous lecture
- [30.4 · Practice, Pluggable Exporter & Interview Q&A](../04-practice-mini-project-and-interview/README.md): the next lecture
- [Track 30 overview](../README.md)

## Further reading

- [Python docs: `abc` (abstract base classes)](https://docs.python.org/3/library/abc.html)
- [Python docs: `typing.Protocol`](https://docs.python.org/3/library/typing.html#typing.Protocol)
- [Python docs: `unittest.mock`](https://docs.python.org/3/library/unittest.mock.html)
- [Martin Fowler: Dependency Injection (the pattern)](https://martinfowler.com/articles/injection.html)
- [Joel Spolsky: The Law of Leaky Abstractions](https://www.joelonsoftware.com/2002/11/11/the-law-of-leaky-abstractions/)
- [Microsoft Learn: Abstract and sealed classes](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/classes-and-structs/abstract-and-sealed-classes-and-class-members)
- [Microsoft Learn: Interfaces in C#](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/types/interfaces)

## Summary

- **Speak the caller's language:** Design storage contracts around opaque keys and `bytes` (`save`, `load`, `delete`), not file paths or cloud bucket names.
- **Honour behaviour, not just names:** Every implementation—real or fake—must share the same edge-case and error semantics.
- **Configure at construction:** Pass backend-specific settings (`root_dir`, `bucket`) into concrete constructors so the `BlobStore` API stays clean.
- **Eliminate anti-patterns:** Avoid God interfaces, leaky return values, and `isinstance` checks on concrete implementations; verify parity with shared contract tests.

## Next

**[30.4 · Practice, Pluggable Exporter & Interview Q&A](../04-practice-mini-project-and-interview/README.md)**: a pluggable exporter, the practice drills and the interview answers.
