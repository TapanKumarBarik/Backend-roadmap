# 13 · Two rates and one provider

A developer builds a service provider before registering an updated price. Does the earlier provider see the later registration?

```mermaid
flowchart LR
  A["Register"] --> B["Build"] --> C["Resolve"]
```

## Predict the trace

```csharp
using Microsoft.Extensions.DependencyInjection;
var services = new ServiceCollection();
services.AddSingleton(new Rate(10));
using var provider = services.BuildServiceProvider();
services.AddSingleton(new Rate(20));
Console.WriteLine(provider.GetRequiredService<Rate>().Value);

record Rate(int Value);
```

Build the provider after registering both rates.

| Version | Output in order |
| --- | --- |
| A | 10 |
| B | 20 |

The provider was built from the registrations available at construction. Adding another Rate to the collection afterward leaves that provider unchanged. The lab isolates the container step of application startup.

Resolving a single Rate returns the last registration in the built-in container. Resolving the full sequence would expose both.

## Design review

In a real host, complete service registration on the builder before building the application. Avoid resolving services through an interim provider. It can create a second cache of singleton objects and a second cleanup boundary. Test the final application using its real composition root with selected dependencies replaced.

### Why might a singleton constructor run twice during startup?

Two independent root providers can each create their own instance from an implementation registration. Inspect how many providers were built.

### Interview revision

| Question | Answer |
| --- | --- |
| Where are services usually registered in minimal hosting? | On the builder before Build |
| Which call builds the application? | builder.Build() |
| What does mapping a route do? | Register an endpoint |
| Which step normally starts serving traffic? | Run or RunAsync on the host |
| Why avoid building a second provider during registration? | It can duplicate singleton instances |

# 14 · The health check that skipped a log

A request logger prints an entry and an exit around an endpoint. Why can the health path produce only the entry?

```mermaid
flowchart LR
  A["Enter"] --> B["Endpoint"] --> C["Unwind"]
```

## Predict the trace

```csharp
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using var services = new ServiceCollection().BuildServiceProvider();
var app = new ApplicationBuilder(services);
app.Use(next => async ctx => {
    Console.WriteLine("in");
    if (ctx.Request.Path == "/health") return;
    await next(ctx);
    Console.WriteLine("out");
});
app.Run(_ => { Console.WriteLine("handler"); return Task.CompletedTask; });
var request = new DefaultHttpContext();
request.Request.Path = "/orders";
await app.Build()(request);
```

Send the same request to /health.

| Version | Output in order |
| --- | --- |
| A | in → handler → out |
| B | in |

The orders path reaches the terminal delegate. Its completed task returns control to the component that called next. The outer code then prints out.

The early return exits the outer component before either the endpoint or the final log. The lab traces control flow without serving a network request.

## Design review

If every request requires a duration metric, start timing before the branch and use a finally surrounding the branch and downstream call. Keep a separate outcome tag for a deliberate short circuit and a thrown exception. Avoid rewriting response headers once the response has begun.

### How would you verify the endpoint was actually skipped?

Use a counting terminal delegate. Assert one call for the orders path and zero for the health path, alongside the expected trace.

### Interview revision

| Question | Answer |
| --- | --- |
| Which operation can continue the pipeline? | Calling the next delegate |
| How do successful nested calls unwind? | In reverse order |
| What is terminal middleware? | A delegate with no next stage |
| What is Map useful for in a middleware pipeline? | Branching by path |
| Why place exception handling early? | To surround later stages |

# 15 · Two requests and three resolutions

A tenant service resolves a request stamp twice during one request and once in another. Which objects should be identical?

```mermaid
flowchart LR
  A["Scope one"] --> B["Resolve twice"] --> C["Scope two"]
```

## Predict the trace

```csharp
using Microsoft.Extensions.DependencyInjection;
var services = new ServiceCollection();
services.AddScoped<Stamp>();
using var provider = services.BuildServiceProvider();
using var one = provider.CreateScope();
using var two = provider.CreateScope();
var a = one.ServiceProvider.GetRequiredService<Stamp>();
var b = one.ServiceProvider.GetRequiredService<Stamp>();
var c = two.ServiceProvider.GetRequiredService<Stamp>();
Console.WriteLine($"{a == b} {a == c}");

class Stamp { }
```

Register Stamp as transient.

| Version | Output in order |
| --- | --- |
| A | True False |
| B | False False |

The first two resolutions use the same scope and share the stamp. The third resolution uses a separate scope with its own cache.

Each resolution gets a distinct instance. Both identity comparisons become false.

## Design review

A singleton background processor should obtain a new scope for each independent unit of work and await all its work before disposal. Avoid retaining a scoped object in a queued delegate. Pass immutable IDs and resolve the required dependency inside the worker’s own scope.

### What would the two comparisons show with a singleton registration?

Both would be true for resolutions rooted in this provider. Shared mutable state would then need a concurrency policy.

### Interview revision

| Question | Answer |
| --- | --- |
| Which lifetime normally reuses one instance across a root provider? | Singleton |
| Which lifetime normally reuses an instance within a request scope? | Scoped |
| What does a transient registration normally create? | A fresh instance on resolution |
| Why avoid capturing a scoped object in a singleton? | It can outlive its intended scope |
| How should a background worker use a scoped service? | Create and dispose a scope per unit of work |

# 16 · A route value that looks wrong

A help desk sees a missing-route response for an order number containing letters. Where can that input be rejected before a handler runs?

```mermaid
flowchart LR
  A["Path token"] --> B["Integer test"] --> C["Candidate"]
```

## Predict the trace

```csharp
using Microsoft.AspNetCore.Routing;
using Microsoft.AspNetCore.Routing.Constraints;
string raw = "17";
var values = new RouteValueDictionary { ["id"] = raw };
var rule = new IntRouteConstraint();
var matched = rule.Match(null, null, "id", values,
    RouteDirection.IncomingRequest);
Console.WriteLine(matched ? $"orders {raw}" : "no match");
```

Replace the numeric token with tea.

| Version | Output in order |
| --- | --- |
| A | orders 17 |
| B | no match |

The lab calls the integer route constraint directly on one route value. A successful check means this value satisfies the constraint. It does not load an order or prove that the entire endpoint matches.

The integer constraint rejects the candidate. Another compatible endpoint could still serve the request.

## Design review

Separate route selection from business validation. If an ID must be positive, a signed integer test alone accepts too much. A handler can report a documented validation error once input is bound. If you choose a restrictive route, test the fallback and confirm the difference is intentional.

### Does passing the integer test prove the order exists?

No. A well-formed ID still needs a resource lookup and an access decision.

### Interview revision

| Question | Answer |
| --- | --- |
| What is a route constraint for? | Selecting compatible route candidates |
| If no endpoint matches a path, what is the usual response? | 404 |
| What does model binding produce? | Typed handler inputs |
| What can an endpoint filter do? | Inspect arguments and wrap the handler |
| When can a controller be convenient? | When many actions share MVC conventions |

# 17 · The setting that changed in production

A service defaults to thirty items per page. A deployment adds a second configuration source. Which limit will the application read?

```mermaid
flowchart LR
  A["Defaults"] --> B["Overrides"] --> C["Effective key"]
```

## Predict the trace

```csharp
using Microsoft.Extensions.Configuration;
var sources = new ConfigurationBuilder();
sources.AddInMemoryCollection(new Dictionary<string, string?> {
    ["Api:Limit"] = "30"
});
sources.AddInMemoryCollection(new Dictionary<string, string?> {
    ["Api:Limit"] = "5"
});
var config = sources.Build();
Console.WriteLine(config["Api:Limit"]);
```

Change the second setting to Api:Timeout.

| Version | Output in order |
| --- | --- |
| A | 5 |
| B | 30 |

Both providers define the same hierarchical key. The later value takes precedence for that key. The lab uses in-memory providers to make the order visible.

The later provider no longer defines Api:Limit. The first provider still supplies thirty.

## Design review

Create a startup test that binds options, rejects a nonpositive page size and checks the default for omitted settings. Record the environment and the safe effective limit in structured logs. Do not dump all provider values when debugging one key. Configuration often contains credentials.

### What if an override is present but cannot be parsed as an integer?

Fail validation with a message naming the setting. A malformed supplied value deserves a different diagnosis from an absent optional override.

### Interview revision

| Question | Answer |
| --- | --- |
| How is a hierarchical key commonly written in configuration APIs? | Api:Limit |
| Which provider wins for the same key in a typical ordered configuration? | The last provider with a value |
| What environment variable separator maps to a nested key? | Double underscore |
| Why use named placeholders in log messages? | To retain searchable fields |
| Where should credentials come from in deployment? | An appropriate secret store |

# 18 · A missing order and a broken server

A client needs to distinguish an order that does not exist from a server failure. Should the response expose the exception message?

```mermaid
flowchart LR
  A["Failure"] --> B["Classify"] --> C["Public error"]
```

## Predict the trace

```csharp
using Microsoft.AspNetCore.Mvc;
Exception failure = new KeyNotFoundException();
var problem = failure is KeyNotFoundException
    ? new ProblemDetails { Status = 404, Title = "Order missing" }
    : new ProblemDetails { Status = 500, Title = "Unexpected error" };
Console.WriteLine($"{problem.Status} {problem.Title}");
```

Replace the known missing-key error with an unexpected operation error.

| Version | Output in order |
| --- | --- |
| A | 404 Order missing |
| B | 500 Unexpected error |

The lab maps a known missing-order failure to a public title and status. It constructs a ProblemDetails object in memory. A host must still set the matching HTTP status and serialize the body.

The generic branch chooses a safe title and a server error status. No internal exception text is disclosed.

## Design review

Real services should map only failures whose business meaning is known. A missing dictionary key in a broken cache could be a server defect. Use a domain-specific missing-order result at the boundary. Include a correlation ID and test that private exception details never appear in the public response.

### Why test the actual HTTP response as well as the mapper?

A mapper can produce status 404 inside the body while a misconfigured endpoint sends HTTP 200. Verify both in an integration test.

### Interview revision

| Question | Answer |
| --- | --- |
| What is the purpose of ProblemDetails? | A consistent error representation |
| What should the status field agree with? | The HTTP response status |
| What is suitable for a production failure response? | A safe title and correlation ID |
| Which response typically fits an unexpected server failure? | 500 |
| What complicates handling after headers are sent? | The status can no longer be freely replaced |

# 19 · A claim without an authenticated identity

A test principal has a finance claim. Does finding it prove the identity is authenticated or allowed to read a particular invoice?

```mermaid
flowchart LR
  A["Identity"] --> B["Claim"] --> C["Policy"]
```

## Predict the trace

```csharp
using System.Security.Claims;
var identity = new ClaimsIdentity(new[] {
    new Claim("department", "finance")
}, "demo");
var user = new ClaimsPrincipal(identity);
Console.WriteLine(user.Identity!.IsAuthenticated);
Console.WriteLine(user.HasClaim("department", "finance"));
```

Construct the same identity without an authentication type.

| Version | Output in order |
| --- | --- |
| A | True → True |
| B | False → True |

The synthetic identity has a nonempty authentication type, so its authentication flag is true. HasClaim independently finds the department. This in-memory example validates no credentials and grants no access.

The claim remains present even though the authentication flag is false. A claim check by itself cannot establish trust.

## Design review

In an actual service use a configured authentication scheme to validate credentials. Require an authenticated principal and the appropriate policy. For an invoice, load the resource and check permission against that invoice before disclosure. Test anonymous, authenticated but disallowed, and authorised callers separately.

### Why test an authenticated employee from another department?

An anonymous-only test misses a policy that authenticates everyone but fails to enforce the resource boundary.

### Interview revision

| Question | Answer |
| --- | --- |
| Which step establishes the caller’s identity? | Authentication |
| Which step decides whether the caller can act? | Authorization |
| Which result normally challenges an unauthenticated bearer client? | 401 |
| Which result normally represents a forbidden action for an authenticated bearer client? | 403 |
| When must an ownership rule see the actual document? | Before granting access to that document |

# 20 · Two rows for one order

A join returns two lines for order seven. Should a consumer expect one row, two objects or two references to the same object?

```mermaid
flowchart LR
  A["Line rows"] --> B["Identity map"] --> C["Order object"]
```

## Predict the trace

```csharp
var lines = new[] { (Id: 7, Amount: 50), (Id: 7, Amount: 30) };
var identityMap = new Dictionary<int, Order>();
var orders = lines.Select(row => {
    if (!identityMap.ContainsKey(row.Id))
        identityMap[row.Id] = new Order(row.Id);
    return identityMap[row.Id];
}).ToList();
Console.WriteLine(orders.Count);
Console.WriteLine(ReferenceEquals(orders[0], orders[1]));

record Order(int Id);
```

Return a newly constructed Order on each iteration.

| Version | Output in order |
| --- | --- |
| A | 2 → True |
| B | 2 → False |

The dictionary models identity resolution in a tracking query. The projection emits one position per input row but reuses a single Order instance by key. This is a small model of the behaviour, with no EF Core provider involved.

Both result positions still exist. They now refer to different objects, even though record equality would compare their IDs as equal.

## Design review

Separate row count, object identity and change tracking. A plain no-tracking query can create multiple instances. AsNoTrackingWithIdentityResolution can reuse instances for a query without attaching them to the context for later updates. For a read-only report, consider projecting directly to the small set of required scalar fields.

### Which test distinguishes record equality from identity?

Use ReferenceEquals on both result entries, then compare their ID values. Equal IDs alone do not prove shared identity.

### Interview revision

| Question | Answer |
| --- | --- |
| Which component usually tracks entity changes? | DbContext |
| What does identity resolution preserve? | One object per tracked entity key |
| Which option is often useful for a read-only list? | AsNoTracking |
| What causes a classic N+1 query pattern? | Loading related data separately for every item |
| Can one context safely run parallel queries at the same time? | No |

# 21 · A test that never sleeps

A discount expires at minute sixty. The team wants to prove the sender is never invoked once the discount has expired. How do you test the exact boundary?

```mermaid
flowchart LR
  A["Clock"] --> B["Expiry rule"] --> C["Send count"]
```

## Predict the trace

```csharp
var clock = new FixedClock(60);
var calls = new List<int>();
if (clock.Now < 60) calls.Add(7);
Console.WriteLine(calls.Count);

record FixedClock(int Now);
```

Set the clock to minute 59.

| Version | Output in order |
| --- | --- |
| A | 0 |
| B | 1 |

The fixed clock supplies exactly sixty and the strict comparison fails. The list is a spy that records the IDs sent. This exercise isolates the decision before testing a full HTTP endpoint.

The order qualifies just before expiry and the spy records one call.

## Design review

Turn the boundary into an xUnit theory with inputs 59, 60 and 61 and expected counts 1, 0 and 0. Create a fresh spy for each row and assert the ID as well as the count. In a separate integration test exercise the actual endpoint and confirm the clock replacement is resolved by the application.

### Why does checking only the response text miss a defect?

A handler might return the correct message while still issuing a send. Verify the externally important side effect too.

### Interview revision

| Question | Answer |
| --- | --- |
| What does a stub usually provide? | A controlled answer |
| What does a spy record? | Calls and arguments |
| Why inject a clock? | To test boundaries deterministically |
| Which test covers routing and middleware together? | An integration test using a test host |
| What does an xUnit Theory support? | Several input cases for one test |

# 22 · A receipt sent four times

Two orders total seven. A receipt projection runs twice and both sums are correct. How can the customer still get four emails?

```mermaid
flowchart LR
  A["Orders"] --> B["Enumerate"] --> C["Side effects"]
```

## Predict the trace

```csharp
var log = new List<string>();
var orders = new List<int> { 2, 5 };
var receipts = orders.Select(x => { log.Add("send"); return x; });
Console.WriteLine(receipts.Sum());
Console.WriteLine(receipts.Sum());
Console.WriteLine(log.Count);
```

Materialise the projection once before either sum.

| Version | Output in order |
| --- | --- |
| A | 7 → 7 → 4 |
| B | 7 → 7 → 2 |

Select defers the callback. Each Sum enumerates two entries, adding two log records. The totals reveal nothing about the repeated work.

The projection runs once per order during ToList. The two sums read the stored values without sending again.

## Design review

Materialising once repairs one invocation. It cannot prevent a repeated request or a restarted worker from sending again. Separate pure calculation from delivery, use a stable business operation ID and persist delivery intent with the order. A retrying dispatcher must also account for duplicate delivery at the recipient.

### What would you assert in a follow-up interview test?

Count effects per order ID after enumerating twice and after replaying the request. A correct aggregate alone cannot establish one delivery per order.

### Interview revision

| Question | Answer |
| --- | --- |
| How should a short interview answer start? | State the observable behaviour |
| Which LINQ operation fixes sequence membership at a point in time? | ToArray |
| What must be clear before adding retries to a write? | How repeated side effects are prevented |
| Where should an operation-specific dependency normally live? | In the scope for that operation |
| What makes a performance claim testable? | A named workload and measured baseline |
