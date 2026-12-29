# Behavioral Patterns II — Chain of Responsibility, Iterator, Mediator, Memento, Visitor

<!-- hero: lld -->
**Low-Level Design · Lecture 9 · 55 minutes** · Prerequisites: [04 · SOLID](../04-solid-principles/README.md), [07 · Structural Patterns](../07-structural-patterns/README.md) and [08 · Behavioral Patterns I](../08-behavioral-patterns-i/README.md).

> [!sixty]
> 1. **Name the pain before the pattern.** Ordered checks that can stop a request: Chain. A big collection read lazily: Iterator. Peers that all hold references to each other: Mediator. Undo that needs private state: Memento. A new operation over a fixed set of types: Visitor.
> 2. **Chain of Responsibility: any link may stop the request.** Every link returns a response on **every** path, or one missing `return` hangs a socket for a minute. If every layer must run, it is a Decorator, not a Chain.
> 3. **Iterator hides the layout, and in Python or C# a generator is the whole pattern.** Make it lazy: fetch the next page only after the current one is consumed, and stop without an extra fetch.
> 4. **Mediator puts one hub between peers; Memento snapshots state opaquely.** Keep business rules out of the hub, and bound the memento history.
> 5. **Visitor adds operations without editing the item classes** through double dispatch (`item.accept(v)` calls `v.visit_x(item)`). The price: a new item type touches every visitor, so use it only when the types are stable.

## Roadmap

Lecture 08 covered how one object *varies* or *reacts*. These five patterns control **traffic between objects**: who may stop a request, how to walk a collection, who talks to whom, how to snapshot state, and how to add an operation to a family of types. They show up when an interviewer says *"Requests go through auth, rate limit and validation, and any step can reject"*, *"Design undo for a text editor"*, *"Twenty components talk to each other"*, *"Compute tax, JSON and a label over a mixed cart"*, or *"Page through ten million rows."* The smell they listen for is a class that knows too many peers, or a `switch (item.type)` repeated in every feature. We build each pattern from a small example and run it.

After this lecture you will be able to:

- build a request pipeline where any step can reject, and say why every path must return
- write a lazy paginated iterator and count its fetches
- say when a Mediator helps and when it becomes a God object
- write a bounded Memento history, and choose between Memento and Command for undo
- write a Visitor, explain double dispatch, and name its cost
- say when each of the five is the wrong tool

> [!key] Ask **"what hurts: gates, peers, undo, a collection, or a new operation?"** The pain picks the pattern. Pattern-first answers sound memorized; pain-first answers sound like engineering.

<!-- play: lld-pattern-selector-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw a Chain (a line with a direction) and a Mediator (a hub with spokes) and say which one has a *centre*. Then run the Python demos below. One pattern per lesson: [25 · Design Patterns One at a Time](../25-design-patterns-one-at-a-time/README.md). PDF: [Behavioral Design Patterns — Complete Guide (Python PDF)](/notes/lld-study-pack/patterns-behavioral-complete-guide.pdf).

## A puzzle: when does the fetch happen?

A generator yields pages, and another generator flattens them. In what order do these lines print?

```python
def pages():
    print("fetch 1")
    yield ["a", "b"]
    print("fetch 2")
    yield ["c"]


def items():
    for page in pages():
        yield from page


it = items()
print("created")
print(next(it))
print(next(it))
print(next(it))
```

Decide before you open the answer.

<details>
<summary>Answer</summary>

```text
created
fetch 1
a
b
fetch 2
c
```

Nothing runs when `items()` is called: it only builds the generator, so `created` prints first. `fetch 1` appears on the **first** `next`, and `fetch 2` only on the **third**, after both items of page one have been consumed. That is laziness, and it is what lets an iterator walk ten million rows without loading them.

</details>

## When this shows up in an interview

```mermaid
flowchart TD
  P["What hurts?"] --> A{"Gates that can stop?"}
  A -->|yes| C["Chain"]
  A -->|no| B{"Peers know peers?"}
  B -->|yes| M["Mediator"]
  B -->|no| D{"Undo state?"}
  D -->|yes| N["Memento"]
  D -->|no| E{"New operation?"}
  E -->|yes| V["Visitor"]
  E -->|no| I["Iterator"]
```

### Cheat view

| Pattern | Pain it removes | Who drives? | Production cue |
| :--- | :--- | :--- | :--- |
| **Chain of Responsibility** | A pile of `if` gates, a sender wired to one receiver | The request travels; each link stops or forwards | Express / ASP.NET middleware, approval workflows |
| **Iterator** | Callers depend on array, tree or DB layout | The caller pulls the next element | Pagination, tree walks, generators |
| **Mediator** | Peers reference each other (N² edges) | The hub routes every message | Chat rooms, MediatR, form widgets, air traffic control |
| **Memento** | Undo needs private state | A caretaker stores opaque snapshots | Editor undo, restore a draft, savepoints |
| **Visitor** | A new operation means editing every class | The element calls `visitor.visit(this)` | Compilers (AST), tax over a mixed cart, exports |

```text
Decorator   EVERY layer runs. It adds behaviour (log, gzip, cache).
Chain       ANY layer may STOP the request. It gatekeeps (auth, rate limit).
```

If a layer can say "no, stop here", it is a Chain. If every layer must run around the call, it is a Decorator.

## Step 1: Chain of Responsibility, gates that can stop

### By hand

Write the checks in order: authenticated? under the rate limit? then serve. Each check either **rejects with a specific status** or **passes the request on**. The last link serves. The sender knows only the first link.

### Step 1: a link that forgets to answer

```python
class Auth:
    def __init__(self, nxt):
        self.nxt = nxt

    def handle(self, token):
        if token != "secret":
            print("  auth: rejected")      # logs... and then returns nothing
            return
        return self.nxt.handle(token)


class Serve:
    def handle(self, token):
        return 200


chain = Auth(Serve())
print(chain.handle("secret"))
print(chain.handle("bad"))
```

```text
200
  auth: rejected
None
```

The rejection path logs and returns `None`: no status, no body. In a real server that is a request that **never answers**, and the client waits for its timeout.

> [!pitfall] **War story (compressed).** A gateway added an IP rate limiter as a chain link. On "limit exceeded" it logged and returned, neither forwarding nor writing a 429. Sockets hung until the 60-second client timeout; within four minutes the worker pool (2,000 threads) was exhausted and *every* endpoint went dark. **Fixes:** every link returns a `Response` on every path, and the edge has a hard server-side timeout.

### Step 2: `check` returns a response or `None`

```python
from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass(frozen=True)
class Response:
    status: int
    body: str = ""


class Handler(ABC):
    def __init__(self):
        self._next = None

    def set_next(self, nxt):
        self._next = nxt
        return nxt                                # so you can write a.set_next(b).set_next(c)

    def handle(self, req):
        rejection = self.check(req)
        if rejection is not None:
            return rejection                      # short-circuit: the rest never runs
        if self._next is None:
            return Response(500, "chain ended without a terminal handler")
        return self._next.handle(req)             # EVERY path returns a Response

    @abstractmethod
    def check(self, req): ...                     # a Response to stop, or None to continue


class Auth(Handler):
    def check(self, req):
        return None if req["token"] == "secret" else Response(401, "unauthorized")


class RateLimit(Handler):
    def __init__(self, max_requests):
        super().__init__()
        self._max, self._hits = max_requests, {}

    def check(self, req):
        n = self._hits.get(req["ip"], 0) + 1
        self._hits[req["ip"]] = n
        return Response(429, "too many requests") if n > self._max else None


class Route(Handler):
    def check(self, req):
        return None

    def handle(self, req):                        # the terminal link
        return Response(200, "served " + req["path"])


auth = Auth()
auth.set_next(RateLimit(2)).set_next(Route())
ok = {"token": "secret", "ip": "1.1.1.1", "path": "/orders"}
print(auth.handle({**ok, "token": "bad"}))
print(auth.handle(ok))
print(auth.handle(ok))
print(auth.handle(ok))
```

```text
Response(status=401, body='unauthorized')
Response(status=200, body='served /orders')
Response(status=200, body='served /orders')
Response(status=429, body='too many requests')
```

Adding an IP allow-list is **one new `Handler` subclass and one `set_next` call**: no existing link changes. Put cheap rejections first. Handlers are shared across request threads, so keep them stateless or guard counters with a lock ([10 · Concurrency-Safe Design](../10-concurrency-safe-design/README.md)). A deep chain is hard to debug, and for two fixed checks you should just call them in sequence.

## Step 2: Iterator, hide the layout

### By hand

The caller wants "the next item". It should not know whether items come from a list, a tree, or an API that returns 100 at a time. Give it one operation, *next*, and keep the cursor inside the iterator.

### Step 1: a lazy generator over pages

```python
def iter_orders(fetch_page):
    cursor = None
    while True:
        items, next_cursor = fetch_page(cursor)     # one page at a time, on demand
        yield from items
        if next_cursor is None:
            return
        cursor = next_cursor


fetched = []
pages = {None: (["o1", "o2"], "c2"), "c2": (["o3"], None)}


def fetch(cursor):
    fetched.append(cursor)
    return pages[cursor]


it = iter_orders(fetch)
print(fetched)
print(next(it), fetched)
print(next(it), fetched)
print(next(it), fetched)
```

```text
[]
o1 [None]
o2 [None]
o3 [None, 'c2']
```

No fetch before the first `next`; the second page is fetched only when the first is used up. In Python and C# (`yield return`) a generator **is** the pattern: hand-writing `has_next` and `next` is ceremony.

### Step 2: edges that matter

- **Keyset over offset.** Page with `WHERE id > last_id`, not `OFFSET`, which slows down as the offset grows.
- **Do not mutate while iterating.** C# `foreach` over a `List<T>` another thread changes throws `InvalidOperationException`; iterate a snapshot or use a concurrent collection.
- **Close what you open.** A lazy iterator that holds a connection must release it when abandoned.
- **Stop cleanly.** A limit that ends at a page boundary should not fetch the next page; a server that returns the same cursor forever must fail, not loop. You write exactly this in the code editor below.

## Step 3: Mediator, one hub

### By hand

Count the lines between peers: five components talking to each other is up to ten connections. Put a hub in the middle and each peer has **one**: the hub. Peers say "send this", and the hub decides who receives it.

### Step 1: peers know only the room

```python
class ChatRoom:
    def __init__(self):
        self._users = {}

    def join(self, user):
        self._users[user.name] = user
        user.room = self

    def leave(self, user):
        self._users.pop(user.name, None)
        user.room = None

    def send(self, sender, text, to=None):
        if to is not None:
            target = self._users.get(to)
            if target is None:
                raise LookupError(f"no such user in room: {to}")
            targets = [target]
        else:
            targets = [u for u in list(self._users.values()) if u is not sender]
        for u in targets:
            u.receive(sender.name, text)


class User:
    def __init__(self, name):
        self.name, self.room, self.inbox = name, None, []

    def say(self, text, to=None):
        self.room.send(self, text, to)

    def receive(self, sender, text):
        self.inbox.append(f"{sender}: {text}")


room = ChatRoom()
a, b, c = User("asha"), User("bo"), User("cy")
for u in (a, b, c):
    room.join(u)
a.say("hi all")
b.say("psst", to="cy")
print(b.inbox, c.inbox)
try:
    a.say("anyone?", to="ghost")
except LookupError as e:
    print(e)
```

```text
['asha: hi all'] ['asha: hi all', 'bo: psst']
no such user in room: ghost
```

Nobody holds a reference to another user: `asha` knows the room, and the room knows who may receive. **Mediator vs Observer:** Observer is a one-to-many broadcast where listeners still hold the subject; a Mediator is many-to-many coordination where the hub *decides* who gets what. The edge: the hub grows into a **God object** holding validation, pricing and persistence. The hub routes; the domain objects decide.

## Step 4: Memento, snapshots with a bounded history

### By hand

Undo needs the old state, but the old state is private to the editor. So the **editor itself** makes a snapshot (an opaque token), a **caretaker** stores tokens without reading them, and the editor alone knows how to restore one.

### Step 1: originator, snapshot, caretaker

```python
from collections import deque
from dataclasses import dataclass


@dataclass(frozen=True)
class _Snapshot:
    text: str                           # Python cannot truly hide it: a leading underscore is the convention


class Editor:
    def __init__(self):
        self._text = ""

    def type(self, s):
        self._text += s

    @property
    def text(self):
        return self._text

    def save(self):
        return _Snapshot(self._text)

    def restore(self, snap):
        self._text = snap.text


class History:
    def __init__(self, limit):
        self._stack = deque(maxlen=limit)       # the oldest is dropped automatically

    def push(self, snap):
        self._stack.append(snap)

    def pop(self):
        return self._stack.pop() if self._stack else None


ed, hist = Editor(), History(limit=2)
for chunk in ["Hello", ", ", "world"]:
    hist.push(ed.save())                        # snapshot BEFORE the edit
    ed.type(chunk)
print(ed.text)
ed.restore(hist.pop())
print(ed.text)
ed.restore(hist.pop())
print(ed.text)
print(hist.pop())
```

```text
Hello, world
Hello, 
Hello
None
```

With `limit=2`, the snapshot of the empty text was dropped, so a third undo is impossible: **bounded memory is a design decision**, not a detail. Ten thousand full copies of a document is a leak with a nice name.

**Memento or Command for undo?**

| | Memento | Command |
| :--- | :--- | :--- |
| Stores | A snapshot of state | The operation and its inverse |
| Cost | Memory grows with state size | A correct `undo()` per command |
| Best when | State is small, or hard to invert (document text) | Operations are easy to reverse (reserve and release a seat) |

For a 50 MB canvas, do not store full copies: use Commands with inverse operations, or store diffs. Say the trade-off out loud. In C# the memento can be a **private nested record**, so the caretaker physically cannot read it, which is stronger than Python's convention.

## Step 5: Visitor, a new operation without editing the classes

### By hand

You have three item types and want tax, then a JSON export, then a shipping weight. Adding a method to every item class for every feature means editing all of them each time. Instead each item has **one** method, `accept(visitor)`, and each operation is a visitor class.

### Step 1: double dispatch

````carousel
```python
from dataclasses import dataclass


@dataclass(frozen=True)
class PhysicalItem:
    sku: str
    price_cents: int

    def accept(self, v):
        return v.visit_physical(self)       # the item picks the method


@dataclass(frozen=True)
class Subscription:
    plan: str
    monthly_cents: int

    def accept(self, v):
        return v.visit_subscription(self)


class TaxVisitor:
    def visit_physical(self, item):
        return item.price_cents * 8 // 100

    def visit_subscription(self, item):
        return item.monthly_cents * 2 // 100


class LabelVisitor:                         # a NEW operation: no item class changed
    def visit_physical(self, item):
        return "sku:" + item.sku

    def visit_subscription(self, item):
        return "plan:" + item.plan


if __name__ == "__main__":
    cart = [PhysicalItem("book", 10_000), Subscription("pro", 5_000)]
    print(sum(item.accept(TaxVisitor()) for item in cart))
    print([item.accept(LabelVisitor()) for item in cart])
```
<!-- slide -->
```csharp
public interface ICartVisitor<T>
{
    T Visit(PhysicalItem item);
    T Visit(Subscription item);
}

public interface ICartItem { T Accept<T>(ICartVisitor<T> v); }

public sealed record PhysicalItem(string Sku, long PriceCents) : ICartItem
{
    public T Accept<T>(ICartVisitor<T> v) => v.Visit(this);   // 'this' is statically PhysicalItem
}

public sealed record Subscription(string Plan, long MonthlyCents) : ICartItem
{
    public T Accept<T>(ICartVisitor<T> v) => v.Visit(this);   // 'this' is statically Subscription
}

public sealed class TaxVisitor : ICartVisitor<long>
{
    public long Visit(PhysicalItem i) => i.PriceCents * 8 / 100;
    public long Visit(Subscription s) => s.MonthlyCents * 2 / 100;
}

// usage: long tax = cart.Sum(item => item.Accept(new TaxVisitor()));
```
````

Run the Python slide: it prints `900` and `['sku:book', 'plan:pro']`. Why `accept` at all? In C# and Java, overload resolution uses the **static** type: with `ICartItem item = new PhysicalItem(...)`, `visitor.Visit(item)` cannot pick `Visit(PhysicalItem)`. `item.Accept(visitor)` runs the virtual method on the concrete type, where `this` has the concrete static type, so the right overload binds. That is double dispatch. (Python picks by name, so you call `visit_physical` yourself.)

The interview line: *"The item classes stay frozen. Each new operation (tax, JSON, weight) is one new visitor class. The price: adding a new item type forces me to touch every visitor, so I only use Visitor when the item types are stable."*

## When not to use these

| Pattern | Edge | Skip it when |
| :--- | :--- | :--- |
| **Chain** | Order bugs (auth after business logic); a silent fall-through | Two fixed checks: call them in sequence |
| **Iterator** | Mutation mid-iteration; a lazy iterator holding a connection | A plain list: use `for` |
| **Mediator** | The hub becomes a God object | Two objects talk: a direct call |
| **Memento** | A snapshot of a huge object per keystroke | The inverse is trivial: Command with `undo` |
| **Visitor** | A new element type breaks every visitor; visitors need private fields | The types change often: methods on the items, or a `match` |

## Which tool?

| You see | Pattern | Do this |
| :--- | :--- | :--- |
| "Auth, rate limit, validate, then handle; any can reject" | Chain | `check` returns a response or `None`; every path returns |
| "Paginate through millions of rows" | Iterator | A generator over a cursor; keyset, not offset |
| "Twenty components talking to each other" | Mediator | One hub; rules stay in the domain objects |
| "Undo in an editor" | Memento (or Command) | Opaque snapshots, bounded history |
| "Tax, JSON and weight over a mixed cart" | Visitor | `accept(v)` and a class per operation |
| "Every layer must run around the call" | (not Chain) | A Decorator |

## A recipe

```mermaid
flowchart TD
  A["1. Say the pain"] --> B{"Stop a request?"}
  B -->|yes| C["2. Chain"]
  B -->|no| D{"Lots of data?"}
  D -->|yes| E["3. Iterator"]
  D -->|no| F{"Many talk?"}
  F -->|yes| G["4. Mediator"]
  F -->|no| H["5. Memento / Visitor"]
```

## Tricks and traps

| Wrong design | Why it hurts | Fix |
| :--- | :--- | :--- |
| A chain link that neither responds nor forwards | The request hangs until the timeout | Return a `Response` on every path; edge timeouts |
| A "chain" that always runs everything | It is a Decorator pipeline | Call it one |
| A God Mediator holding validation and persistence | One class changes for every reason | The hub routes; domain objects decide |
| A Memento with a public getter | The caretaker peeks and mutates | Keep it opaque; reject foreign snapshots |
| An unbounded undo history | Memory leak with a nice name | `deque(maxlen=N)`, or diffs |
| A new edit that keeps the redo list | Redo replays onto a state that moved on | Clear redo on every new edit |
| Visitor on an unstable type family | Every new type edits N visitors | Use polymorphic methods |
| A hand-rolled `has_next/next` in Python or C# | Ceremony | `yield` |

## Real-world examples

- **Gateways and middleware:** auth, rate limit and validation as a Chain, where any link may answer 401 or 429.
- **APIs and databases:** a lazy Iterator over pages or a keyset cursor.
- **Chat, air traffic control, form widgets, MediatR:** a Mediator so components do not know each other.
- **Editors and drafts:** Memento for undo, with a bounded history.
- **Compilers and mixed carts:** Visitor for tax, export and rendering over a stable set of node types.

## Practice

Try each item before opening the answer.

### 1. By hand

Name the pattern: (a) `for row in cursor_pages(api)` where pages load as you go. (b) `AuthHandler` can answer 401 and stop the rest. (c) `editor.save()` returns a token the history stores without reading. (d) `item.accept(TaxVisitor())`.

<details>
<summary>Answer</summary>

(a) **Iterator** (lazy, hides the paging). (b) **Chain of Responsibility** (a link may stop the request). (c) **Memento** (an opaque snapshot). (d) **Visitor** (double dispatch; the operation lives outside the item).

</details>

### 2. Predict the output

```python
class Link:
    def __init__(self, name, stop=False, nxt=None):
        self.name, self.stop, self.nxt = name, stop, nxt

    def handle(self, trail):
        trail.append(self.name)
        if self.stop or self.nxt is None:
            return trail
        return self.nxt.handle(trail)


chain = Link("auth", nxt=Link("rate", stop=True, nxt=Link("route")))
print(chain.handle([]))
```

<details>
<summary>Answer</summary>

```text
['auth', 'rate']
```

`auth` forwards, `rate` stops, so `route` never runs. That is the whole difference from a Decorator pipeline, where every layer would appear in the trail.

</details>

### 3. Find the bug

```python
class History:
    def __init__(self):
        self.stack = []

    def push(self, snap):
        self.stack.append(snap)


h = History()
text = ["draft"]
h.push(text)
text.append(" v2")
print(h.stack[0])
```

What does it print, and what is the fix?

<details>
<summary>Answer</summary>

```text
['draft', ' v2']
```

The history stored the **same list**, not a snapshot, so the later edit changed the "saved" state. A Memento must capture an **independent** copy: an immutable value (`"".join(text)`, a string or a frozen dataclass), or a deep copy. Otherwise undo restores whatever the state has become.

</details>

### 4. Chain or Decorator?

A request goes through `Logging`, `Auth`, `RateLimit`, `Handler`. Logging must run even when auth fails. Is `Logging` a Chain link?

<details>
<summary>Answer</summary>

No: it must run **around** everything, success or failure, so it is a **Decorator** (or the outermost middleware that calls `next` and then logs). `Auth` and `RateLimit` are Chain links because either can stop the request. Real pipelines mix the two: the outer layers decorate, the inner ones gatekeep.

</details>

### 5. Visitor or methods?

A shape hierarchy (`Circle`, `Square`, `Triangle`) is fixed, but you keep adding `area`, `perimeter`, `to_svg`, `to_json`. A teammate suggests a method per operation on each shape. What do you say?

<details>
<summary>Answer</summary>

Because the **types are stable** and the **operations keep growing**, a Visitor fits: each new operation is one class and the shapes are not touched again. If the opposite were true (new shapes every sprint, few operations), methods on the shapes would be better, because each new shape would otherwise edit every visitor.

</details>

### 6. Why does the iterator check for a repeated cursor?

A buggy server returns `next_cursor = "c1"` for page `"c1"`. What happens without a check?

<details>
<summary>Answer</summary>

The loop fetches the same page forever and yields its items again and again: an infinite loop that also hammers the server. Comparing the new cursor with the one just used turns that into one clear `ValueError` at the first repeat.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Paginated Iterator](/practice/code/paginated-iterator/):** a lazy generator over pages that stops at a limit without an extra fetch.
- **[Bounded Undo Editor (Memento)](/practice/code/bounded-undo-editor/):** snapshots, a bounded history, undo, redo, and a rejected foreign snapshot.
- **[Cart Visitors](/practice/code/cart-visitors/):** tax, weight and label operations over a mixed cart, with no change to the items.

For the Chain, Mediator and the others: [Approval Chain](/practice/code/lld-approval-chain/), [Request Middleware](/practice/code/lld-request-middleware/), [Chat Mediator](/practice/code/lld-chat-mediator/), [Editor Undo and Redo](/practice/code/lld-editor-undo-redo/) and [Expression Visitor](/practice/code/lld-expression-visitor/).

## What you'd say in two minutes

> "I'd start with what hurts. Requests need auth, rate limiting and validation, and any step can reject: that is a Chain of Responsibility. Each link returns a response or forwards, and I make every path return, so a link cannot silently hang a socket. If every layer had to run, I would have said Decorator. For ten million rows I would write a lazy iterator over a keyset cursor and stop without an extra fetch. If twenty components talk to each other I would put a Mediator in the middle, and keep business rules out of it so it does not become a God object. For undo I would use a Memento with opaque snapshots and a bounded history, or Commands if each operation is easy to invert. And for a stable family of types with a growing list of operations I would use a Visitor, knowing a new type touches every visitor."

## Mini interview Q&A

<details>
<summary><strong>1. Chain of Responsibility vs Decorator? [BASIC]</strong></summary>

A Decorator: every layer runs and adds behaviour. A Chain: each link may *stop* the request. If a layer can short-circuit, it is a Chain.

</details>

<details>
<summary><strong>2. What does Memento protect that "just copy the fields" does not? [BASIC]</strong></summary>

Encapsulation. The originator creates and reads the snapshot; the caretaker only stores it. Outsiders never depend on private layout, so internals can change without breaking undo.

</details>

<details>
<summary><strong>3. When is Mediator better than Observer? [BASIC]</strong></summary>

Observer is a one-to-many broadcast where peers still reference the subject. Mediator is many-to-many coordination where the hub decides who gets what. Use it when peers should not know each other and routing rules exist.

</details>

<details>
<summary><strong>4. Add an IP allow-list without touching existing code. [SCENARIO]</strong></summary>

A new `AllowListHandler` wired in at composition time. Put it before expensive checks so cheap rejections happen first.

</details>

<details>
<summary><strong>5. Undo for a drawing app with a 50 MB canvas. [SCENARIO]</strong></summary>

Not full-canvas Mementos. Use Commands with inverse operations, or store diffs or tiles. Keep a bounded undo stack and a redo stack cleared on a new edit; state the memory-versus-complexity trade-off.

</details>

<details>
<summary><strong>6. Page through 10M rows without loading them all. [SCENARIO]</strong></summary>

A generator over a cursor: fetch a page, yield its items, fetch the next only when needed. Prefer keyset to `OFFSET`, stop without an extra fetch, and close the connection if abandoned.

</details>

<details>
<summary><strong>7. Why does Visitor need `accept()`? [TRICKY]</strong></summary>

Overloads bind on the static type in C# and Java, so `visitor.Visit(item)` with an interface-typed variable cannot choose the right one. `item.Accept(visitor)` runs the virtual method on the concrete type, where `this` has the concrete static type. That is double dispatch.

</details>

<details>
<summary><strong>8. A chain works, but 1 in 1,000 requests hangs. Where do you look? [TRICKY]</strong></summary>

A link with a branch that neither returns nor calls `next`, usually an error or "log and continue" path; swallowed exceptions; missing server timeouts. Make the signature return a result on every path, and convert exceptions to a 500 in the pipeline runner.

</details>

## Quiz

1. What is the difference between a Chain and a Decorator pipeline?
   - A) In a Chain any link may stop the request; in a Decorator every layer runs
   - B) There is none
   - C) Chains use interfaces
   - D) Decorators are faster
2. Why must every chain link return a response on every path?
   - A) Python requires it
   - B) A path that neither returns nor forwards hangs the request
   - C) It saves memory
   - D) To allow loops
3. Why is a generator "lazy"?
   - A) It runs on another thread
   - B) It caches everything
   - C) Its code runs only as items are asked for
   - D) It skips items
4. Why should an iterator reject a cursor that does not advance?
   - A) Cursors must be strings
   - B) It would fetch the same page forever
   - C) It is faster
   - D) It saves a fetch
5. What does a Mediator remove?
   - A) Peers holding references to each other
   - B) Every class
   - C) The need for interfaces
   - D) Threads
6. What should a Memento history do about memory?
   - A) Keep every snapshot
   - B) Never snapshot
   - C) Write to disk only
   - D) Be bounded: drop the oldest
7. What is the cost of Visitor?
   - A) A new operation edits every item class
   - B) It cannot return values
   - C) A new item type edits every visitor
   - D) It needs threads
8. When would you prefer Command over Memento for undo?
   - A) Never
   - B) When each operation is easy to reverse and the state is large
   - C) When state is tiny
   - D) When there is no undo

<details>
<summary>Show Answer Key</summary>

1. **A**: a Chain can stop; a Decorator always runs.
2. **B**: otherwise the client waits for its timeout.
3. **C**: nothing runs until `next`.
4. **B**: infinite loop.
5. **A**: the N² edges between peers.
6. **D**: bound it with a maximum length.
7. **C**: a new type touches all visitors.
8. **B**: inverse operations are cheaper than full copies.

</details>

For more practice, take the full quiz set [Behavioral patterns II](/practice/quiz/lld-behavioral-patterns-ii/) (16 questions).

## Glossary

- **Chain of Responsibility:** handlers in a line; each may stop the request or pass it on.
- **Short-circuit:** a link ending the chain early with its own response.
- **Iterator:** an object that yields the next element without exposing the layout.
- **Keyset pagination:** paging by "after this key", not by an offset.
- **Mediator:** a hub that coordinates peers so they do not know each other.
- **Memento:** an opaque snapshot of an object's state, used to restore it.
- **Caretaker:** the object that stores mementos without reading them.
- **Visitor:** an operation object applied to each element of a type family.
- **Double dispatch:** choosing the method by both the element's type and the visitor's.
- **God object:** one class that knows and decides everything.

> [!cheatsheet] Behavioral Patterns II — Master Cheat Sheet
> ### 1. Pattern Selection by Pain Point
> - **Chain of Responsibility:** `check() -> Response | None`; any link can stop early, and every path must return.
> - **Iterator:** Hide collection layout (`yield` in Python/C#); lazy evaluation, clean stop, keyset pagination over `OFFSET`.
> - **Mediator:** One hub routes between peers so peers don't know each other; keep business rules out of the hub.
> - **Memento:** Originator creates opaque snapshots; Caretaker stores a bounded history.
> - **Visitor:** `accept(v) -> v.visit(this)` for stable element types with growing operations.
>
> ### 2. Pattern Boundaries
> - **Chain != Decorator:** Chain can short-circuit and stop; Decorator always delegates inward.
> - **Memento != Command:** Memento restores state snapshots; Command runs inverse operations.
> - **Mediator != Observer:** Mediator hub decides routing; Observer broadcasts to all listeners.
>
> ### 3. Design & Interview Checklist
> - [ ] Pick the pattern from the concrete pain point (gates, traversal, peers, undo, or new operations)
> - [ ] Ensure every Chain link returns or delegates explicitly on all branches
> - [ ] Bound Memento history size so snapshots cannot exhaust memory
> - [ ] Keep the Mediator thin—routing only, no domain rules

## Check yourself

> [!check]
> - I can build a chain where any link can stop the request, and every path returns
> - I can write a lazy paginated iterator and say what it does not fetch
> - I can say when a Mediator helps and when it turns into a God object
> - I can write a bounded Memento history and compare it with Command
> - I can write a Visitor, explain double dispatch, and name its cost
> - I can say when each pattern is the wrong tool

## Go deeper on the site

- [Behavioral Patterns I](../08-behavioral-patterns-i/README.md): the previous lecture
- [Concurrency-Safe Design](../10-concurrency-safe-design/README.md): the next lecture, and the locks behind shared handlers
- [Design Patterns One at a Time](../25-design-patterns-one-at-a-time/README.md): each pattern with full UML
- [LRU/LFU Cache and Rate Limiter](../18-lru-lfu-cache-and-rate-limiter/README.md): a real rate limiter for the chain
- [Pub/Sub and Task Scheduler](../37-pub-sub-and-task-scheduler/README.md): Mediator and Observer at scale

## Further reading

- [Refactoring.Guru: Behavioral patterns](https://refactoring.guru/design-patterns/behavioral-patterns)
- [Refactoring.Guru: Visitor and double dispatch](https://refactoring.guru/design-patterns/visitor-double-dispatch)
- [Python docs: generators](https://docs.python.org/3/howto/functional.html#generators)
- [Use The Index, Luke: pagination the right way (keyset)](https://use-the-index-luke.com/no-offset)

## Summary

- **Lead with the pain point, not the pattern:** Use **Chain of Responsibility** for short-circuiting gates, **Iterator** for lazy layout-independent traversal, **Mediator** to decouple peer-to-peer routing, **Memento** for opaque snapshots, and **Visitor** to add operations over stable types.
- **Keep adjacent patterns distinct:** Chain can stop early (unlike Decorator), Memento restores snapshots (unlike Command's inverse operations), and Mediator routes selectively (unlike Observer broadcasts).
- **Guard boundaries:** Ensure every Chain link returns on all paths, bound Memento snapshot history, and keep domain rules out of Mediator hubs.
## Next

**[10 · Concurrency-Safe Design](../10-concurrency-safe-design/README.md)**: races, deadlocks, atomics, and thread-safe structures.
