# LLD 25.19 (State): a turnstile whose behaviour lives in state objects, a pure checker for a transition table, and a connection lifecycle with enter and exit hooks.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-19-state.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/19-state/README.md'

PROBLEMS = [
P(
    slug='state-turnstile-objects', title='State: A Turnstile Whose Behaviour Lives in State Objects', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Each state is its own class that decides what a coin and a push mean; the turnstile just forwards the call to its current state.',
    related=[
        {'slug': 'lld-media-player-state', 'why': 'Behaviour per player state.'},
        {'slug': 'python-pattern-state-vending', 'why': 'A vending flow as a state machine.'},
    ],
    statement=r'''Write `Turnstile` with one **state object** per state (three classes, one per state). `turnstile.state` is the current state object and has a `name` attribute: `"locked"`, `"unlocked"` or `"broken"`. A new turnstile is locked. The turnstile itself must not contain `if` chains on the state name: it forwards each call to `self.state`.

Methods and what they do in each state (each returns a string):

| call | locked | unlocked | broken |
|---|---|---|---|
| `coin(value=1)` | accepts it, becomes unlocked, returns `"unlocked"` | returns `"refund"` (coin not kept, state unchanged) | returns `"refund"` |
| `push()` | returns `"blocked"` | someone passes: becomes locked, returns `"passed"` | returns `"blocked"` |
| `report_fault()` | becomes broken, returns `"broken"` | same | same |
| `repair()` | `RuntimeError("not broken")` | `RuntimeError("not broken")` | becomes locked, returns `"locked"` |

Counters: `coins()` is the total value of the coins **kept**; `passed()` is the number of people who passed; `state_name()` is `state.name`.

`coin(value)`: `value` must be an `int` of at least 1 (not a `bool`), else `ValueError`, **in every state**, even when the coin would be refunded.

**Example**

```python
t = Turnstile()
t.push()    # 'blocked'
t.coin()    # 'unlocked'
t.push()    # 'passed'
```''',
    starter=r'''class Turnstile:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

t = Turnstile()
assert t.state_name() == "locked" and t.state.name == "locked" and t.coins() == 0 and t.passed() == 0
assert t.push() == "blocked" and t.state_name() == "locked" and t.passed() == 0
assert t.coin() == "unlocked" and t.state_name() == "unlocked" and t.coins() == 1
assert t.coin() == "refund" and t.coins() == 1 and t.state_name() == "unlocked"
assert t.coin(5) == "refund" and t.coins() == 1
assert t.push() == "passed" and t.state_name() == "locked" and t.passed() == 1
assert t.push() == "blocked" and t.passed() == 1
assert t.coin(5) == "unlocked" and t.coins() == 6
assert t.report_fault() == "broken" and t.state_name() == "broken"
assert t.coin() == "refund" and t.coins() == 6 and t.state_name() == "broken"
assert t.push() == "blocked" and t.passed() == 1 and t.state_name() == "broken"
assert t.report_fault() == "broken" and t.state_name() == "broken"
assert t.repair() == "locked" and t.state_name() == "locked"
assert t.push() == "blocked"
assert t.coin(2) == "unlocked" and t.coins() == 8
try:
    t.repair()
    raise AssertionError("no error")
except RuntimeError as error:
    assert str(error) == "not broken"
assert t.state_name() == "unlocked"
assert t.report_fault() == "broken"
assert t.repair() == "locked"
try:
    t.repair()
    raise AssertionError("no error")
except RuntimeError as error:
    assert str(error) == "not broken"
seen = {}
u = Turnstile()
seen["locked"] = u.state
u.coin()
seen["unlocked"] = u.state
u.report_fault()
seen["broken"] = u.state
assert {name: state.name for name, state in seen.items()} == {"locked": "locked", "unlocked": "unlocked", "broken": "broken"}
assert len({type(state) for state in seen.values()}) == 3
v = Turnstile()
assert type(v.state) is type(seen["locked"])
v.coin()
assert type(v.state) is type(seen["unlocked"])
v.report_fault()
assert type(v.state) is type(seen["broken"])
for bad in (0, -1, 1.5, "1", None, True):
    assert raises(ValueError, Turnstile().coin, bad), bad
w = Turnstile()
w.coin()
assert raises(ValueError, w.coin, 0) and raises(ValueError, w.coin, "x") and w.coins() == 1 and w.state_name() == "unlocked"
w.report_fault()
assert raises(ValueError, w.coin, -3) and w.coins() == 1
x, y = Turnstile(), Turnstile()
x.coin()
x.push()
assert (y.coins(), y.passed(), y.state_name()) == (0, 0, "locked") and (x.coins(), x.passed()) == (1, 1)
z = Turnstile()
for _ in range(3):
    z.coin()
    z.push()
assert z.passed() == 3 and z.coins() == 3 and z.state_name() == "locked"''',
    solution=r'''class State:
    name = ""

    def coin(self, turnstile, value):
        raise NotImplementedError

    def push(self, turnstile):
        raise NotImplementedError

    def repair(self, turnstile):
        raise RuntimeError("not broken")


class Locked(State):
    name = "locked"

    def coin(self, turnstile, value):
        turnstile._coins += value
        turnstile.state = Unlocked()
        return "unlocked"

    def push(self, turnstile):
        return "blocked"


class Unlocked(State):
    name = "unlocked"

    def coin(self, turnstile, value):
        return "refund"

    def push(self, turnstile):
        turnstile._passed += 1
        turnstile.state = Locked()
        return "passed"


class Broken(State):
    name = "broken"

    def coin(self, turnstile, value):
        return "refund"

    def push(self, turnstile):
        return "blocked"

    def repair(self, turnstile):
        turnstile.state = Locked()
        return "locked"


class Turnstile:
    def __init__(self):
        self.state = Locked()
        self._coins = 0
        self._passed = 0

    def coin(self, value=1):
        if type(value) is not int or value < 1:
            raise ValueError("a coin must be a whole number of at least 1")
        return self.state.coin(self, value)

    def push(self):
        return self.state.push(self)

    def report_fault(self):
        self.state = Broken()
        return "broken"

    def repair(self):
        return self.state.repair(self)

    def coins(self):
        return self._coins

    def passed(self):
        return self._passed

    def state_name(self):
        return self.state.name''',
    explanation=r'''The point of the pattern is where the `if` went. A turnstile written with `if self.status == "locked"` in every method grows a new branch in **every** method for every new state. Here each state is a class that answers "what does a coin mean now?", so adding the broken state meant adding one class and one method on the turnstile, and the existing states did not change.

Notice two small decisions. The coin value is validated in `Turnstile.coin` **before** delegating, because "is this a coin?" does not depend on the state, and the test checks that a refused coin in the broken state is still rejected as a bad value. And the state objects change the turnstile's state themselves (`turnstile.state = Unlocked()`): the transition rules live next to the behaviour they belong to, which is why `repair` on a working turnstile is an error defined once, in the base `State`, and overridden only by the one state that can do it.''',
    hints=[
        r'''Write a small base class with the methods, then one subclass per state; the turnstile calls `self.state.coin(self, value)`.''',
        r'''Let a state change the turnstile with `turnstile.state = Locked()`.''',
        r'''Validate the coin value in `Turnstile.coin`, before delegating to the state.''',
    ],
),
P(
    slug='state-machine-checker', title='State: Check a Transition Table for Dead Ends and Unreachable States', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write the pure function that audits a state machine written as a table: which states can never be reached, which are dead ends, and which are used but never defined.',
    related=[
        {'slug': 'lld-order-state-machine', 'why': 'Legal order transitions.'},
        {'slug': 'shipment-state-machine', 'why': 'A machine you could audit with this function.'},
    ],
    statement=r'''A state machine is a table: `{state: {event: next_state}}`. Write `check_machine(transitions, start)` that audits it and returns a dict with three **sorted lists of state names**:

- `"unreachable"`: states that are **defined** (keys of the table) but cannot be reached from `start` by following events.
- `"dead_ends"`: states that are **reachable** (including `start`), defined, and have no events at all (an empty dict).
- `"undefined"`: states that appear as the target of an event, anywhere in the table (even from an unreachable state), but are not keys of the table.

Rules:

- `transitions` must be a dict whose keys are strings and whose values are dicts from string events to string states (`TypeError` otherwise).
- `start` must be a key of `transitions`, else `ValueError`.
- A state with a transition to itself still counts as reachable if something reaches it; it is a dead end only when it has no events at all.
- The input is not changed.

**Example**

```python
check_machine({"a": {"go": "b"}, "b": {}, "c": {"go": "a"}}, "a")
# {'unreachable': ['c'], 'dead_ends': ['b'], 'undefined': []}
```''',
    starter=r'''def check_machine(transitions, start):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert check_machine({"a": {"go": "b"}, "b": {}, "c": {"go": "a"}}, "a") == {"unreachable": ["c"], "dead_ends": ["b"], "undefined": []}
order = {
    "new": {"pay": "paid", "cancel": "cancelled"},
    "paid": {"ship": "shipped", "refund": "refunded"},
    "shipped": {"deliver": "delivered", "lose": "lost"},
    "delivered": {},
    "cancelled": {},
    "refunded": {},
}
assert check_machine(order, "new") == {"unreachable": [], "dead_ends": ["cancelled", "delivered", "refunded"], "undefined": ["lost"]}
assert check_machine(order, "paid") == {"unreachable": ["cancelled", "new"], "dead_ends": ["delivered", "refunded"], "undefined": ["lost"]}
assert check_machine({"a": {}}, "a") == {"unreachable": [], "dead_ends": ["a"], "undefined": []}
assert check_machine({"a": {"loop": "a"}}, "a") == {"unreachable": [], "dead_ends": [], "undefined": []}
assert check_machine({"a": {"x": "b"}, "b": {"y": "a"}}, "a") == {"unreachable": [], "dead_ends": [], "undefined": []}
assert check_machine({"a": {"x": "b", "y": "b"}, "b": {"z": "c"}, "c": {"w": "c"}}, "a") == {"unreachable": [], "dead_ends": [], "undefined": []}
assert check_machine({"a": {"x": "ghost"}}, "a") == {"unreachable": [], "dead_ends": [], "undefined": ["ghost"]}
assert check_machine({"a": {"x": "ghost", "y": "ghost"}, "b": {"x": "ghost"}}, "a")["undefined"] == ["ghost"]
assert check_machine({"a": {}, "b": {"x": "ghost"}}, "a") == {"unreachable": ["b"], "dead_ends": ["a"], "undefined": ["ghost"]}
assert check_machine({"a": {"x": "z"}, "b": {"y": "ghost2", "x": "ghost1"}}, "a") == {"unreachable": ["b"], "dead_ends": [], "undefined": ["ghost1", "ghost2", "z"]}
assert check_machine({"a": {}, "b": {}, "c": {}}, "b") == {"unreachable": ["a", "c"], "dead_ends": ["b"], "undefined": []}
assert check_machine({"s": {"1": "m"}, "m": {"2": "e"}, "e": {}, "x": {"3": "e"}, "y": {}}, "s") == {"unreachable": ["x", "y"], "dead_ends": ["e"], "undefined": []}
chain = {"n" + str(i): {"next": "n" + str(i + 1)} for i in range(30)}
chain["n30"] = {}
assert check_machine(chain, "n0") == {"unreachable": [], "dead_ends": ["n30"], "undefined": []}
assert check_machine(chain, "n29") == {"unreachable": sorted("n" + str(i) for i in range(29)), "dead_ends": ["n30"], "undefined": []}
table = {"a": {"x": "b"}, "b": {}}
before = {"a": {"x": "b"}, "b": {}}
result = check_machine(table, "a")
assert table == before
result["dead_ends"].append("zzz")
assert check_machine(table, "a")["dead_ends"] == ["b"]
assert raises(ValueError, check_machine, {"a": {}}, "b") and raises(ValueError, check_machine, {}, "a") and raises(ValueError, check_machine, {"a": {}}, None)
assert raises(TypeError, check_machine, [("a", {})], "a") and raises(TypeError, check_machine, None, "a")
assert raises(TypeError, check_machine, {"a": ["b"]}, "a") and raises(TypeError, check_machine, {"a": None}, "a")
assert raises(TypeError, check_machine, {1: {}}, 1) and raises(TypeError, check_machine, {"a": {1: "a"}}, "a") and raises(TypeError, check_machine, {"a": {"x": 5}}, "a")
assert raises(TypeError, check_machine, {"a": {}, "b": {"x": None}}, "a")''',
    solution=r'''def check_machine(transitions, start):
    if type(transitions) is not dict:
        raise TypeError("transitions must be a dict")
    for state, events in transitions.items():
        if type(state) is not str or type(events) is not dict:
            raise TypeError("each state maps to a dict of events")
        for event, target in events.items():
            if type(event) is not str or type(target) is not str:
                raise TypeError("events and target states must be strings")
    if start not in transitions:
        raise ValueError("start is not a defined state")
    reachable = {start}
    pending = [start]
    while pending:
        state = pending.pop()
        for target in transitions.get(state, {}).values():
            if target not in reachable:
                reachable.add(target)
                pending.append(target)
    targets = {target for events in transitions.values() for target in events.values()}
    return {
        "unreachable": sorted(state for state in transitions if state not in reachable),
        "dead_ends": sorted(state for state in reachable if state in transitions and not transitions[state]),
        "undefined": sorted(target for target in targets if target not in transitions),
    }''',
    explanation=r'''Once behaviour is a table, you can audit it with a short function, which is a real benefit of the State pattern in its data-driven form. Reachability is a plain graph search from `start`: a state nothing leads to is dead code, and it usually means a missing transition or a forgotten rename.

Three details separate a correct checker from a plausible one. `undefined` looks at **every** target in the table, including the ones that only an unreachable state points to, because a typo in a rarely used branch is still a typo. A dead end must be both reachable and **defined**: an undefined state (`"lost"` in the example) is reported once, as undefined, and not again as a dead end. And a state with only a self-loop is not a dead end, because it still has an event; whether it is a trap is a different, stricter question that this function deliberately does not answer.''',
    hints=[
        r'''Search from `start` with a stack and a `reachable` set; use `transitions.get(state, {})` so an undefined state has no neighbours.''',
        r'''Collect all targets from all states for `undefined`, not only from reachable ones.''',
        r'''A dead end is `state in transitions and not transitions[state]` among the reachable states.''',
    ],
),
P(
    slug='state-connection-lifecycle', title='State: A Connection Lifecycle With Enter and Exit Hooks', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='A table-driven state machine that rejects illegal events without changing state, calls exit then enter hooks, and keeps a history.',
    related=[
        {'slug': 'circuit-breaker-state-machine', 'why': 'Another machine with timed transitions.'},
        {'slug': 'elevator-state-machine', 'why': 'Hooks and legal moves in a machine.'},
    ],
    statement=r'''Write `IllegalTransition` (a subclass of `RuntimeError`) and `Connection(on_enter=None, on_exit=None)`.

The machine starts in `"closed"`. The legal transitions are:

| from | event | to |
|---|---|---|
| closed | `connect` | connecting |
| connecting | `established` | open |
| connecting | `fail` | closed |
| open | `close` | closing |
| open | `fail` | closed |
| closing | `closed` | closed |

- `fire(event)` follows the table and returns the **new state name**. An event that is not one of the five names above (or not a string) raises `ValueError`. A known event that is not legal in the current state raises `IllegalTransition("cannot <event> while <state>")` and changes nothing.
- `state` is the current state name (a read-only property).
- `history()` returns a new list of the states visited so far, starting with `"closed"` and adding each new state (a transition from `connecting` to `closed` adds `"closed"` again).
- `attempts()` is the number of times the machine has entered `"connecting"`.
- Hooks: `on_enter` and `on_exit` are optional callables taking the state name (`TypeError` if given and not callable). On a transition, `on_exit(old)` is called first, then the state changes, then `on_enter(new)`. If `on_exit` raises, the transition is **cancelled**: the error passes through and the state, history and attempts are unchanged. If `on_enter` raises, the state **has already changed** and is kept; the error passes through.

**Example**

```python
c = Connection()
c.fire("connect")      # 'connecting'
c.fire("established")  # 'open'
```''',
    starter=r'''class IllegalTransition(RuntimeError):
    ...


class Connection:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

c = Connection()
assert c.state == "closed" and c.history() == ["closed"] and c.attempts() == 0
assert raises(AttributeError, setattr, c, "state", "open")
assert c.fire("connect") == "connecting" and c.state == "connecting" and c.attempts() == 1
assert c.fire("established") == "open" and c.state == "open"
assert c.fire("close") == "closing" and c.fire("closed") == "closed"
assert c.history() == ["closed", "connecting", "open", "closing", "closed"] and c.attempts() == 1
assert c.fire("connect") == "connecting" and c.fire("fail") == "closed" and c.attempts() == 2
assert c.fire("connect") == "connecting" and c.fire("established") == "open" and c.fire("fail") == "closed"
assert c.attempts() == 3 and c.history()[-3:] == ["connecting", "open", "closed"]
before = c.history()
try:
    c.fire("close")
    raise AssertionError("no error")
except IllegalTransition as error:
    assert str(error) == "cannot close while closed" and isinstance(error, RuntimeError)
assert c.state == "closed" and c.history() == before
assert raises(IllegalTransition, c.fire, "established") and raises(IllegalTransition, c.fire, "fail") and raises(IllegalTransition, c.fire, "closed")
c.fire("connect")
for event in ("connect", "close", "closed"):
    assert raises(IllegalTransition, c.fire, event), event
assert c.state == "connecting" and c.attempts() == 4
c.fire("established")
for event in ("connect", "established", "closed"):
    assert raises(IllegalTransition, c.fire, event), event
c.fire("close")
for event in ("connect", "established", "fail", "close"):
    assert raises(IllegalTransition, c.fire, event), event
assert c.state == "closing"
for bad in ("open", "", "CONNECT", None, 5, ["connect"]):
    assert raises(ValueError, c.fire, bad), bad
assert c.state == "closing"
h = c.history()
h.append("tamper")
assert "tamper" not in c.history()
log = []
d = Connection(on_enter=lambda s: log.append("enter " + s), on_exit=lambda s: log.append("exit " + s))
d.fire("connect")
d.fire("established")
assert log == ["exit closed", "enter connecting", "exit connecting", "enter open"]
log.clear()
assert raises(IllegalTransition, d.fire, "connect") and log == []
assert raises(ValueError, d.fire, "bogus") and log == []
d.fire("fail")
assert log == ["exit open", "enter closed"]
only_enter = []
e = Connection(on_enter=only_enter.append)
e.fire("connect")
assert only_enter == ["connecting"]
only_exit = []
f = Connection(on_exit=only_exit.append)
f.fire("connect")
assert only_exit == ["closed"]
states_seen = []
g = Connection(on_enter=lambda s: states_seen.append((s, g.state, g.history()[-1])))
g.fire("connect")
assert states_seen == [("connecting", "connecting", "connecting")]
def refuse(state):
    raise PermissionError("not now")
k = Connection(on_exit=refuse)
assert raises(PermissionError, k.fire, "connect")
assert k.state == "closed" and k.history() == ["closed"] and k.attempts() == 0
entered = []
def explode(state):
    entered.append(state)
    raise KeyError("bad enter")
m = Connection(on_enter=explode)
assert raises(KeyError, m.fire, "connect")
assert m.state == "connecting" and m.history() == ["closed", "connecting"] and m.attempts() == 1 and entered == ["connecting"]
for bad in ("hook", 5, [1]):
    assert raises(TypeError, Connection, bad), bad
    assert raises(TypeError, Connection, None, bad), bad
n1, n2 = Connection(), Connection()
n1.fire("connect")
assert n2.state == "closed" and n2.history() == ["closed"] and n2.attempts() == 0''',
    solution=r'''class IllegalTransition(RuntimeError):
    pass


TABLE = {
    ("closed", "connect"): "connecting",
    ("connecting", "established"): "open",
    ("connecting", "fail"): "closed",
    ("open", "close"): "closing",
    ("open", "fail"): "closed",
    ("closing", "closed"): "closed",
}
EVENTS = {"connect", "established", "fail", "close", "closed"}


class Connection:
    def __init__(self, on_enter=None, on_exit=None):
        for hook in (on_enter, on_exit):
            if hook is not None and not callable(hook):
                raise TypeError("a hook must be callable")
        self._on_enter = on_enter
        self._on_exit = on_exit
        self._state = "closed"
        self._history = ["closed"]
        self._attempts = 0

    @property
    def state(self):
        return self._state

    def history(self):
        return list(self._history)

    def attempts(self):
        return self._attempts

    def fire(self, event):
        if type(event) is not str or event not in EVENTS:
            raise ValueError("unknown event")
        target = TABLE.get((self._state, event))
        if target is None:
            raise IllegalTransition("cannot " + event + " while " + self._state)
        old = self._state
        if self._on_exit is not None:
            self._on_exit(old)
        self._state = target
        self._history.append(target)
        if target == "connecting":
            self._attempts += 1
        if self._on_enter is not None:
            self._on_enter(target)
        return target''',
    explanation=r'''This is the table-driven face of the State pattern: the legal moves are data, one dict, and `fire` is a few lines that never change when a transition is added. Splitting errors in two is useful for callers: `ValueError` means "you sent something that is not an event at all" (a bug), and `IllegalTransition` means "a real event, wrong moment" (often a race you should handle).

The hook order is the part to learn. Exit runs **before** the change and can veto it, because a hook that has not finished its cleanup should keep the machine where it is. Enter runs **after** the change and cannot undo it: by then the machine really is in the new state, and the test for the exploding `on_enter` shows the state and history already moved. Writing down this rule, and testing both directions, is what makes a lifecycle safe to build on.''',
    hints=[
        r'''Keep the table as a dict keyed by `(state, event)`; a missing key means the event is illegal in that state.''',
        r'''Check that the event is one of the five known names before looking at the table.''',
        r'''Call `on_exit(old)` before assigning the new state, and `on_enter(new)` after you assigned it and updated the history.''',
    ],
),
]
