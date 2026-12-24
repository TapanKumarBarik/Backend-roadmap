# 01 · From source to a price

A checkout team sees a slow first quote after deployment. Can the method contain IL even after it has executed?

```mermaid
flowchart LR
  A["C# source"] --> B["IL body"] --> C["Native call"]
```

## Predict the trace

```csharp
using System.Reflection;
var method = typeof(Invoice).GetMethod(nameof(Invoice.Total))!;
Console.WriteLine(method.Name);
Console.WriteLine(method.GetMethodBody()!.GetILAsByteArray()!.Length > 0);
Console.WriteLine(Invoice.Total(3));

static class Invoice
{
    public static int Total(int count) => count * 5;
}
```

Change the unit price from 5 to 6.

| Version | Output in order |
| --- | --- |
| A | Total → True → 15 |
| B | Total → True → 18 |

The reflection call reads the method body in this ordinary managed build. The Boolean confirms there are IL bytes. The final line calls the method with three units. Inspecting IL alone cannot tell you whether this particular call was compiled, inlined or precompiled.

The arithmetic changes. The method name and presence of a body stay the same.

## Design review

Separate startup from throughput. Measure a fresh process, its first request and later steady-state requests separately. Compare identical inputs across several launches. Record whether the build uses JIT, ReadyToRun or Native AOT. A first request can also pay for connection setup, configuration and cold caches.

### If a warm request is slow too, what do you measure next?

Time the database call and the CPU work separately. A consistently slow dependency cannot be explained by a one-time method compilation.

### Interview revision

| Question | Answer |
| --- | --- |
| What normally turns C# into IL? | The C# compiler |
| Which component manages execution? | CLR |
| When can the JIT compile a method? | During execution |
| Why can warm calls cost less? | Compiled code can be reused |
| What does Native AOT move earlier? | Native compilation |

# 02 · Two carts and one shared list

A shopper edits a copy of a saved cart. Why does rice appear on the original order even though its count stays at two?

```mermaid
flowchart LR
  A["Cart A"] --> B["Copy outer"] --> C["Edit items"]
```

## Predict the trace

```csharp
var a = new Cart(2, new List<string> { "tea" });
var b = a with { Count = 3 };
b.Items.Add("rice");
Console.WriteLine($"{a.Count} {a.Items.Count} {b.Count}");

record Cart(int Count, List<string> Items);
```

Copy the item list while creating the second cart.

| Version | Output in order |
| --- | --- |
| A | 2 2 3 |
| B | 2 1 3 |

The record copy gives the second cart its own Count value. The two Items properties initially point to one list. Adding rice through the second reference changes what both carts see.

Each list now owns its membership. The original contains only tea. The new cart still has its own count.

## Design review

Consider a cart containing mutable Product objects instead of strings. Copying the list isolates insertions and removals but both lists still refer to the same products. Decide whether to snapshot just membership, immutable product IDs or the entire quoted price and description. A historical invoice usually needs the price at purchase.

### Which test exposes a shallow copy of nested objects?

Change the price on one item after copying. Assert that an archived quotation retains its agreed value.

### Interview revision

| Question | Answer |
| --- | --- |
| What does class assignment copy? | A reference |
| What does ordinary struct assignment copy? | Field values |
| How does a record class compare by default? | By its equality components |
| What does a normal record class with-expression copy? | The outer record |
| Where can a struct live? | Inside a heap object |

# 03 · An invisible validation bug

A produce importer trims spaces before checking a four-character label. Why does the validation still see eight characters?

```mermaid
flowchart LR
  A["Input"] --> B["Trim result"] --> C["Saved name"]
```

## Predict the trace

```csharp
string name = "  pear  ";
string saved = name;
name.Trim();
Console.WriteLine($"{name.Length} {saved.Length}");
```

Store the result of Trim back into name.

| Version | Output in order |
| --- | --- |
| A | 8 8 |
| B | 4 8 |

Trim returns the cleaned string. Ignoring that value leaves both variables referring to the original text. Its two leading and two trailing spaces are part of its length.

The reassignment changes one binding. The saved variable still refers to the original eight-character value.

## Design review

A primary key based on display text can collide after normalisation. Apply the agreed whitespace and case policy before checking uniqueness. Preserve the original display value separately if it is needed. Use an explicit comparison policy for machine identifiers and test case variants against the database’s comparison rules.

### Why can a two-character limit reject an apparently short name?

A visible character may contain several UTF-16 units. Choose a limit in bytes, code units or text elements according to the actual storage or display requirement.

### Interview revision

| Question | Answer |
| --- | --- |
| Can Trim edit a string in place? | No |
| What does string Length count? | UTF-16 code units |
| What happens to a public const used by another assembly? | Its value can be embedded in the caller |
| When can a static readonly field be assigned after declaration? | Inside the static constructor |
| What suits many incremental text appends? | StringBuilder |

# 04 · Who owns the remaining stock?

A stock reservation decrements an integer inside a helper. Why does the next check still allow four units?

```mermaid
flowchart LR
  A["Stock 4"] --> B["Call Reserve"] --> C["Read stock"]
```

## Predict the trace

```csharp
int stock = 4;
Reserve(stock);
Console.WriteLine(stock);
static void Reserve(int units) => units--;
```

Mark both the argument and the parameter with ref.

| Version | Output in order |
| --- | --- |
| A | 4 |
| B | 3 |

The default parameter is a copy. The decrement changes a local value which disappears on return. Passing an object by value would copy its reference and could still permit mutation of its contents.

The decrement now writes to the caller’s storage. Both call site and method declaration advertise the alias.

## Design review

For an inventory API, prefer returning a reservation result with the new balance and an explicit failure reason. A ref parameter only coordinates a caller and a callee sharing storage. It provides no concurrency control. With multiple writers, use an atomic conditional update at the inventory owner.

### How should a caller handle an out value when TryReserve returns false?

Follow the documented failure contract. Assignment on the failure path does not mean a valid reservation was created.

### Interview revision

| Question | Answer |
| --- | --- |
| What is the default parameter mode? | Pass a value |
| Who must initialise a ref argument? | The caller |
| When must an out parameter be assigned? | Before returning normally |
| What does an in parameter restrict? | Reassignment through the parameter |
| What does params allow? | A variable number of arguments |

# 05 · The email that survived removal

A receipt service subscribes on every reconnect. Why does it still send mail after one unsubscribe?

```mermaid
flowchart LR
  A["Subscribe twice"] --> B["Remove once"] --> C["Publish"]
```

## Predict the trace

```csharp
var feed = new Feed();
int sent = 0;
Action email = () => sent++;
feed.Paid += email;
feed.Paid += email;
feed.Paid -= email;
feed.Publish();
Console.WriteLine(sent);

class Feed
{
    public event Action? Paid;
    public void Publish() => Paid?.Invoke();
}
```

Remove the same handler a second time before publishing.

| Version | Output in order |
| --- | --- |
| A | 1 |
| B | 0 |

The same delegate is added twice. Removal takes out one matching entry. The remaining callback increments the captured counter when the event is raised.

Both registrations are gone. The null-conditional invocation does nothing when there are no subscribers.

## Design review

In a long-running worker, treat registration as a resource. Store the exact delegate, register once and unregister when the listener stops. Test the full start, stop, start sequence. Capturing a large request object in a callback can retain it for as long as the publisher keeps the delegate.

### Why might a newly typed lambda fail to unregister the listener?

A new lambda expression can produce a different delegate. Retain the original delegate and use it for both operations.

### Interview revision

| Question | Answer |
| --- | --- |
| What fixes the valid signature of a callback? | The delegate type |
| Who can normally raise a field-like event? | Its declaring type |
| What can a closure capture? | A local variable |
| Can one handler be registered twice? | Yes |
| Why unsubscribe a short-lived listener? | The publisher can retain it |

# 06 · A live view of the shelter

A shelter publishes its cats through an animal sequence. Does this conversion freeze the list for a visiting client?

```mermaid
flowchart LR
  A["Cat list"] --> B["Animal view"] --> C["Add a cat"]
```

## Predict the trace

```csharp
var cats = new List<Cat> { new Cat() };
IEnumerable<Animal> animals = cats;
cats.Add(new Cat());
Console.WriteLine(animals.Count());
Console.WriteLine(ReferenceEquals(animals, cats));

class Animal { }
class Cat : Animal { }
```

Capture an array with ToArray before adding the next cat.

| Version | Output in order |
| --- | --- |
| A | 2 → True |
| B | 1 → False |

The covariant interface lets the client read each Cat as an Animal. It still exposes the same object through a different static type. Adding another cat changes the number of elements observed.

The array has independent membership and a different identity. Its first element is still the original cat.

## Design review

Split a shelter API into a producer of animals and a consumer of animals. A producer of cats can supply the read side. A consumer that accepts all animals can process cats. Combining reads and writes in one general list would let a caller put a dog into cat-only storage.

### What if you need an immutable export of the animals’ names?

Project the names to immutable strings and materialise them before returning. A read interface alone cannot promise a point-in-time snapshot.

### Interview revision

| Question | Answer |
| --- | --- |
| What does a generic constraint provide? | Operations guaranteed on the type argument |
| Which direction describes covariance? | Read cats as animals |
| Which direction describes contravariance? | Use an animal consumer for cats |
| Why is List of Cat invariant? | Its API both reads and writes |
| Does generic interface variance convert a sequence of ints to objects directly? | No |

# 07 · One filter and two totals

An orders dashboard computes a total twice. The filter variable is unchanged. Why does its total fall?

```mermaid
flowchart LR
  A["Filter"] --> B["Add 20"] --> C["Remove 10"]
```

## Predict the trace

```csharp
var orders = new List<int> { 4, 10 };
var selected = orders.Where(x => x >= 10);
orders.Add(20);
Console.WriteLine(selected.Sum());
orders.Remove(10);
Console.WriteLine(selected.Sum());
```

Call ToList on the filtered sequence before changing the source.

| Version | Output in order |
| --- | --- |
| A | 30 → 20 |
| B | 10 → 10 |

Where stores a recipe over the original list. The first Sum sees both qualifying orders. The second sees the list after ten was removed. Neither enumeration includes four.

The snapshot contains just ten. Both sums now read the same membership.

## Design review

When the source is a remote query provider, repeated enumeration can become repeated database work. If you need a sum, request the aggregate directly. If you need two passes over a modest result, project just the necessary columns and buffer once. Consider a bounded page when the result can grow without limit.

### When is materialising immediately a poor trade?

If a caller needs only the first qualifying row, buffering a large sequence wastes work. A short-circuiting operation can stop sooner.

### Interview revision

| Question | Answer |
| --- | --- |
| When does a LINQ-to-Objects Where predicate typically run? | During enumeration |
| Which operation materialises results? | ToList |
| What does a second Sum on a deferred projection do? | Enumerate again |
| Which interface can describe queries to a provider? | IQueryable |
| Does ToList deep-copy every referenced object? | No |

# 08 · A filter before cleanup

A job fails while holding a resource. The retry classifier and the cleanup routine both write to a trace. Which appears first?

```mermaid
flowchart LR
  A["Find handler"] --> B["Release"] --> C["Catch"]
```

## Predict the trace

```csharp
try
{
    try { throw new InvalidOperationException("late"); }
    finally { Console.WriteLine("release"); }
}
catch (InvalidOperationException ex) when (Accept(ex))
{
    Console.WriteLine("retry");
}
catch (InvalidOperationException) { Console.WriteLine("stop"); }
static bool Accept(Exception ex)
{
    Console.WriteLine("filter");
    return ex.Message == "late";
}
```

Make the filter accept only the message “invalid”.

| Version | Output in order |
| --- | --- |
| A | filter → release → retry |
| B | filter → release → stop |

A filter runs while the runtime searches for a handler. After selection, the inner finally runs during unwinding. Only then does control enter the selected catch body.

The filter still runs. It rejects this error, so the later catch prints stop after cleanup.

## Design review

Keep a filter small and independent of cleanup. Avoid changing application state while deciding whether an exception is handled. For production retry classification, use a documented exception type or stable error code. Messages can vary between versions and locales. Limit retries and preserve the original failure in diagnostics.

### What if an exception filter itself throws?

The runtime treats the failing filter as a non-match and continues searching for a handler for the original exception.

### Interview revision

| Question | Answer |
| --- | --- |
| How should a catch rethrow while preserving the original throw site? | throw alone |
| What runs before unwinding to a matching handler? | An exception filter |
| Where does cleanup belong on both success and failure? | finally or using |
| How should an expected invalid integer be handled? | TryParse |
| Which information should wrapping preserve? | The underlying exception |

# 09 · The file handle that stayed open

A report writer needs to rename a file after closing it. Does the file close before the line marked return?

```mermaid
flowchart LR
  A["Acquire"] --> B["Write"] --> C["Dispose"]
```

## Predict the trace

```csharp
using var db = new Lease("db");
using (var file = new Lease("file"))
{
    Console.WriteLine("write");
}
Console.WriteLine("return");

class Lease(string name) : IDisposable
{
    public void Dispose() => Console.WriteLine(name);
}
```

Replace the inner using statement with a method-scoped using declaration.

| Version | Output in order |
| --- | --- |
| A | write → file → return → db |
| B | write → return → file → db |

The file has its own using block and is disposed when that block ends. The database lease lasts to the end of the surrounding method. The word return is a trace message.

The free-standing braces now contain only the write. Both leases close after the return message, in reverse acquisition order.

## Design review

Explicit cleanup controls how long a scarce resource is held. A large method can accidentally retain a connection while doing unrelated formatting or remote calls. Isolate the query and copy out only the data needed for later work. Test an exception during the write as well as the normal path.

### Does an object becoming unreachable prove its handle was released promptly?

No. Collection timing is independent of the business deadline. Dispose the owned resource at a known boundary.

### Interview revision

| Question | Answer |
| --- | --- |
| What matters to managed collection? | Reachability from roots |
| What does IDisposable represent? | An explicit cleanup contract |
| What guarantees cleanup on ordinary scope exit? | using |
| In what order do nested resources close? | Last acquired first |
| Which construct awaits asynchronous cleanup? | await using |

# 10 · When await keeps going

A pricing API sometimes has a cached answer. Does calling its async method always hand control back before the calculation finishes?

```mermaid
flowchart LR
  A["Enter quote"] --> B["Read task"] --> C["Complete"]
```

## Predict the trace

```csharp
var gate = new TaskCompletionSource<int>();
var job = Quote(gate.Task);
Console.WriteLine(job.IsCompleted);
gate.TrySetResult(7);
Console.WriteLine(await job);
static async Task<int> Quote(Task<int> source)
{
    Console.WriteLine("start");
    int price = await source;
    return price * 2;
}
```

Complete the source with five before calling Quote.

| Version | Output in order |
| --- | --- |
| A | start → False → 14 |
| B | start → True → 10 |

The quote prints start before waiting. The unfinished source leaves the returned task incomplete. Providing seven releases the continuation, which doubles the price.

The await sees a finished task and the calculation completes immediately. TrySetResult cannot replace the existing result.

## Design review

A useful async test covers immediate and delayed completion without a timer. Use a controllable completion source and inspect externally visible state before releasing it. Add fault and cancellation paths. If continuations may call back into a producer while it holds a lock, consider scheduling them asynchronously.

### Why is a fixed delay a weak way to test this?

A delay guesses when the scheduler will run. A completion source makes the exact transition part of the test.

### Interview revision

| Question | Answer |
| --- | --- |
| When does an async method begin executing? | When called |
| Does awaiting a completed task always suspend? | No |
| Does a Task necessarily reserve a thread? | No |
| What can blocking on Result do on a UI thread? | Prevent a captured continuation from running |
| How is cancellation normally implemented? | Cooperatively |

# 11 · Two attempts at the last seat

Two requests try to claim the last seat. How can each request tell whether it won using only the result of one atomic operation?

```mermaid
flowchart LR
  A["One seat"] --> B["Claim A"] --> C["Claim B"]
```

## Predict the trace

```csharp
int seats = 1;
int a = Interlocked.CompareExchange(ref seats, 0, 1);
int b = Interlocked.CompareExchange(ref seats, 0, 1);
Console.WriteLine($"{a} {b} {seats}");
```

Start with zero available seats.

| Version | Output in order |
| --- | --- |
| A | 1 0 0 |
| B | 0 0 0 |

Each operation tries to replace one with zero. The first sees one and succeeds. The second sees zero, so it leaves the value alone. The printed values are both old values followed by the final state.

Both comparisons fail and neither caller should issue a ticket.

## Design review

This trace uses two sequential attempts to expose the return contract deterministically. A concurrent test should allow either caller to win but require exactly one success. A process-local atomic integer cannot coordinate reservations across servers. Place the conditional write in the shared system that owns the seat.

### Would reading the final seat count tell you who won?

No. Both callers can observe zero after the winning update. Use the previous value returned by each attempt.

### Interview revision

| Question | Answer |
| --- | --- |
| Why can a shared increment lose updates? | It combines a read and a write |
| Which primitive supports an atomic conditional replacement? | Interlocked.CompareExchange |
| What does CompareExchange return? | The previous value |
| How can two locks avoid a circular wait? | Use one acquisition order |
| May a normal C# lock body contain await? | No |

# 12 · Which reports become exports?

A reporting service exposes only methods marked with Export. Is declaring a public Audit method enough to include it?

```mermaid
flowchart LR
  A["Methods"] --> B["Find tag"] --> C["Sort names"]
```

## Predict the trace

```csharp
using System.Reflection;
var methods = typeof(Reports).GetMethods()
    .Where(m => m.IsDefined(typeof(ExportAttribute)))
    .Select(m => m.Name).OrderBy(x => x);
Console.WriteLine(string.Join(", ", methods));

class ExportAttribute : Attribute { }
class Reports
{
    [Export] public void Sales() { }
    public void Audit() { }
}
```

Apply Export to the Audit method as well.

| Version | Output in order |
| --- | --- |
| A | Sales |
| B | Audit, Sales |

The method scan checks for the attribute and then orders the names. Public visibility allows discovery. The marker determines selection. Nothing invokes either report.

The scan now selects both reports. Sorting puts Audit before Sales regardless of discovery order.

## Design review

A registry also needs to check the required signature and reject duplicate public names. Build the registry at startup so invalid registrations fail before a request. If the deployment trims unreferenced code, verify the published artifact or replace discovery with explicit registration.

### What if an annotated report requires a parameter?

Validate the method signature during registration. A marker alone cannot guarantee that an invocation will succeed.

### Interview revision

| Question | Answer |
| --- | --- |
| Which method wins when a matching instance method exists? | The applicable instance method |
| What does an attribute contribute? | Metadata |
| How many types do matching partial declarations define? | One |
| What can reflection inspect? | Members and metadata |
| Why cache repeated member discovery? | To avoid repeated lookup work |
