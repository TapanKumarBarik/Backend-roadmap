/**
 * Python-first Master Appendices & Cheat Sheets for the Design Patterns PDF books.
 */

export const PATTERN_EXTRAS = {
  creationalMaster: `
# Creational Patterns — Python Master Cheat Sheet

## When to Use Which Creational Pattern

| Pattern | Core Problem Solved | Pythonic Shortcut / Idiom | Watch Out For |
| :--- | :--- | :--- | :--- |
| **Singleton** | Single shared coordinator / connection pool | Module-level instance or \`@functools.lru_cache(maxsize=1)\` | Hidden global state making \`pytest\` tests order-dependent |
| **Factory Method** | Subclasses or registry decide which concrete type to instantiate | \`dict[str, Callable[..., Product]]\` registry or \`@classmethod\` | Over-engineering when a simple \`if/else\` factory function suffices |
| **Abstract Factory** | Create families of compatible objects (e.g. AWS vs GCP adapters) | \`Protocol\` factory returning \`Protocol\` products | Adding a new product type requires updating every factory |
| **Builder** | Step-by-step construction of complex/validated objects | \`@dataclass\` + fluent \`with_*()\` or keyword defaults | Using Java-style builders for simple 3-field Python classes |
| **Prototype** | Clone expensive pre-configured objects without coupling to class | \`copy.deepcopy()\` or \`dataclasses.replace()\` | Shallow vs deep copy bugs on nested mutable lists/dicts |
| **Object Pool** | Reuse expensive connections/buffers under bounded concurrency | \`queue.Queue\` + \`contextlib.contextmanager\` (\`with pool.acquire()\`) | Returning dirty/unreset state to the pool after an exception |
`,

  structuralMaster: `
# Structural Patterns — Python Master Cheat Sheet

## When to Use Which Structural Pattern

| Pattern | Core Problem Solved | Pythonic Shortcut / Idiom | Watch Out For |
| :--- | :--- | :--- | :--- |
| **Adapter** | Convert an incompatible 3rd-party API into your domain \`Protocol\` | Thin wrapper class translating args, return types & exceptions | Leaky abstractions exposing vendor exceptions to callers |
| **Bridge** | Decouple abstraction hierarchy from implementation hierarchy ($M \\times N \\to M + N$) | Composition: inject \`ImplementationProtocol\` into \`Abstraction\` | Confusing Bridge (upfront design) with Adapter (retroactive fix) |
| **Composite** | Treat individual leaves and recursive trees uniformly | Recursive \`Protocol\` (\`size()\`, \`render()\`) on Leaf & Node | Cycles in the tree causing infinite recursion |
| **Decorator** | Stack cross-cutting behaviors (retry, cache, metrics) dynamically | Wrapper class implementing same \`Protocol\`, or \`@functools.wraps\` | Deeply nested wrappers obscuring stack traces |
| **Facade** | Provide one simple entrypoint over a chatty multi-service subsystem | Clean \`CheckoutFacade\` orchestrating Inventory + Payment + Mailer | Turning the Facade into a God Object with business rules |
| **Flyweight** | Share immutable intrinsic state across millions of objects | \`__slots__\` + interning cache (\`weakref.WeakValueDictionary\`) | Mutating shared intrinsic state by accident |
| **Proxy** | Control access (lazy load, auth check, rate limit, remote stub) | Same \`Protocol\` as real subject + \`__getattr__\` or explicit delegation | Hidden network/DB latency inside innocent-looking property access |
`,

  behavioralMaster: `
# Behavioral Patterns — Python Master Cheat Sheet

## When to Use Which Behavioral Pattern

| Pattern | Core Problem Solved | Pythonic Shortcut / Idiom | Watch Out For |
| :--- | :--- | :--- | :--- |
| **Strategy** | Swap algorithms at runtime without \`if/elif\` chains | Pass a \`Callable\` or \`Protocol\` object | Creating 1-method classes when a plain function works |
| **Observer** | Notify N subscribers when state changes without tight coupling | Callback list or async event bus (\`weakref\` to avoid leaks) | Cascading updates & memory leaks from forgotten \`unsubscribe()\` |
| **Command** | Encapsulate actions as objects for queues, retries, undo/redo | \`@dataclass\` with \`execute()\` & \`undo()\` | Storing huge state snapshots instead of inverse deltas |
| **Template Method** | Fixed algorithm skeleton with overridable hook steps | Base \`ABC\` with \`final\` template + abstract hooks | Rigid inheritance; prefer Strategy + composition when steps vary independently |
| **State** | Cleanly model finite state machines without flag spaghetti | Separate \`State\` objects per state delegating transitions | Allowing invalid transitions instead of raising \`InvalidTransitionError\` |
| **Chain of Responsibility** | Pass a request through ordered middleware/handlers | List of \`Middleware\` callables \`next(req)\` (ASGI/WSGI style) | Silently dropping requests when no handler matches |
| **Iterator** | Traverse collections lazily without exposing internals | Python generator (\`yield\`) or \`__iter__\` / \`__next__\` | Mutating the underlying collection mid-iteration |
| **Mediator** | Replace $N^2$ object-to-object chatter with a central hub | Hub class routing events between colleagues | Turning the Mediator into an untestable monolith |
| **Memento** | Capture & restore snapshots without breaking encapsulation | Immutable \`@dataclass(frozen=True)\` snapshot token | Unbounded undo history exhausting memory |
| **Visitor** | Add new operations to a stable AST/object hierarchy | \`@functools.singledispatch\` or double dispatch \`accept(visitor)\` | Adding new element subclasses breaks every existing Visitor |
| **Interpreter** | Evaluate a small domain-specific language (rules, filters) | AST nodes with \`eval(ctx)\` + recursive-descent parser | Using Interpreter for complex grammars better served by a parser generator |
`,

  enterpriseMaster: `
# Enterprise Patterns & Selection Playbook — Python Cheat Sheet

## Master Pattern Selection Decision Tree

1. **Need to control *how* objects are created?**
   - Single shared instance → **Singleton** (or module-level / DI singleton)
   - Choose concrete class by key/config → **Factory Method / Registry**
   - Swap entire family of adapters (Cloud A vs Cloud B) → **Abstract Factory**
   - Multi-step validated construction → **Builder**
   - Clone pre-built template → **Prototype**
   - Reuse bounded expensive resources → **Object Pool**
2. **Need to organize *relationships* between classes?**
   - Wrap incompatible 3rd-party SDK → **Adapter**
   - Separate 2 independent axes of variation → **Bridge**
   - Tree / recursive part-whole → **Composite**
   - Stack behaviors dynamically → **Decorator**
   - One simple API over 5 subsystems → **Facade**
   - Save RAM across millions of similar objects → **Flyweight**
   - Gate access / lazy load / cache → **Proxy**
3. **Need to coordinate *behavior & communication*?**
   - Swap algorithm → **Strategy**
   - Broadcast events → **Observer**
   - Queue / retry / undo action → **Command**
   - Fixed skeleton, custom steps → **Template Method**
   - Lifecycle transitions → **State**
   - Middleware pipeline → **Chain of Responsibility**
   - Lazy traversal → **Iterator**
   - Centralize many-to-many coordination → **Mediator**
   - Snapshot & rollback → **Memento**
   - Operations over fixed AST → **Visitor**
   - Small rule/filter DSL → **Interpreter**
4. **Need *clean architecture* in production backends?**
   - Decouple domain from DB/HTTP → **DI & IoC**
   - Abstract persistence + atomic commits → **Repository & Unit of Work**
   - Avoid \`None\` checks + compose filters → **Null Object & Specification**
`
};
