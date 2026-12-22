# LLD 32.2 (Diagrams and Replacing if/elif): a describer that dispatches by type, an order whose states are objects, and a Mermaid class diagram generated from real classes.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-32-02-diagrams-replace-ladders.py
LECTURE = 'lld/32-oop-pillar-4-polymorphism/02-diagrams-and-replacing-if-elif/README.md'

PROBLEMS = [
P(
    slug='polymorphism-describer-dispatch-by-type', title='Polymorphism: Replace an isinstance Ladder With a Registry', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a Describer where each type registers its own handler, the nearest registered ancestor wins, containers recurse, and an unknown type is a clear error.',
    related=[
        {'slug': 'python-solid-strategy-registry', 'why': 'A table of rules instead of branches.'},
        {'slug': 'sender-registry', 'why': 'Another registry that lets you add a type without editing the core.'},
    ],
    statement=r'''Write `Describer`, an object that turns any value into text **without** an `if/elif` ladder: each type registers a handler.

- `register(cls)`: a decorator factory. `@d.register(int)` stores the function as the handler for `int` and returns the function unchanged. `cls` must be a class, else `TypeError`; a class that already has a handler raises `ValueError`.
- A handler is called as `handler(value, describe)`, where `describe` is the describer's own `describe` method, so a handler can describe the parts of a container.
- `describe(value)`: look through `type(value).__mro__` in order and use the **first** class that has a handler (so a subclass without a handler of its own uses its parent's, and `bool` can have a handler different from `int`). If no class has one raise `TypeError("cannot describe <typename>")`.
- A container that contains itself must not recurse forever: if a value is reached again **while it is still being described**, raise `ValueError("cyclic value")`. The same object appearing twice side by side is fine. After an error the describer works normally again.
- `kinds()`: the sorted list of the `__name__` of every registered class.

**Examples**

```python
d = Describer()
@d.register(int)
def _int(value, describe): return f"int {value}"
d.describe(5)      # 'int 5'
```''',
    starter=r'''class Describer:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def text_of(call, *args):
    try:
        call(*args)
    except Exception as error:
        return type(error).__name__ + ": " + str(error)
    return None

d = Describer()
@d.register(int)
def _int(value, describe):
    return f"int {value}"
@d.register(bool)
def _bool(value, describe):
    return "yes" if value else "no"
@d.register(str)
def _str(value, describe):
    return f'text "{value}"'
@d.register(list)
def _list(value, describe):
    return "list [" + "; ".join(describe(x) for x in value) + "]"
@d.register(dict)
def _dict(value, describe):
    return "dict {" + ", ".join(f"{k}: {describe(value[k])}" for k in sorted(value)) + "}"
assert _int(1, None) == "int 1"
assert d.describe(5) == "int 5" and d.describe(-2) == "int -2" and d.describe("hi") == 'text "hi"'
assert d.describe(True) == "yes" and d.describe(False) == "no"
assert d.describe([1, [True, "a"], []]) == 'list [int 1; list [yes; text "a"]; list []]'
assert d.describe({"b": [1], "a": False}) == "dict {a: no, b: list [int 1]}"
class Big(int):
    pass
class Names(list):
    pass
assert d.describe(Big(7)) == "int 7" and d.describe(Names(["x"])) == 'list [text "x"]'
assert d.kinds() == ["bool", "dict", "int", "list", "str"]
assert text_of(d.describe, 2.5) == "TypeError: cannot describe float"
assert text_of(d.describe, None) == "TypeError: cannot describe NoneType"
assert text_of(d.describe, [1, 2.5]) == "TypeError: cannot describe float"
bad_list = [1, 2.5]
assert text_of(d.describe, bad_list) == "TypeError: cannot describe float" and text_of(d.describe, bad_list) == "TypeError: cannot describe float"
assert d.describe([1, "a"]) == 'list [int 1; text "a"]'
loop = [1]
loop.append(loop)
assert text_of(d.describe, loop) == "ValueError: cyclic value"
assert d.describe([1]) == "list [int 1]"
inner = [7]
assert d.describe([inner, inner]) == "list [list [int 7]; list [int 7]]"
cyc = {"k": 1}
cyc["me"] = cyc
assert raises(ValueError, d.describe, cyc) and d.describe({"k": 1}) == "dict {k: int 1}"
assert raises(TypeError, d.register, "int") and raises(TypeError, d.register, 5) and raises(TypeError, d.register, None)
assert raises(ValueError, d.register, int) and raises(ValueError, d.register, bool)
assert d.kinds() == ["bool", "dict", "int", "list", "str"]
e = Describer()
assert e.kinds() == [] and raises(TypeError, e.describe, 1)
assert e.register(float)(len) is len
class Animal:
    pass
class Dog(Animal):
    pass
class Puppy(Dog):
    pass
e.register(object)(lambda value, describe: "something")
e.register(Animal)(lambda value, describe: "animal")
e.register(Dog)(lambda value, describe: "dog and " + describe(Animal()))
assert e.describe(3) == "something" and e.describe(Animal()) == "animal" and e.describe(Dog()) == "dog and animal" and e.describe(Puppy()) == "dog and animal"
assert e.kinds() == ["Animal", "Dog", "float", "object"]
assert e.describe(Describer()) == "something" and e.describe(None) == "something"''',
    solution=r'''class Describer:
    def __init__(self):
        self._handlers = {}
        self._active = set()

    def register(self, cls):
        if not isinstance(cls, type):
            raise TypeError("register needs a class")
        if cls in self._handlers:
            raise ValueError(f"{cls.__name__} already has a handler")

        def decorator(function):
            self._handlers[cls] = function
            return function
        return decorator

    def describe(self, value):
        for klass in type(value).__mro__:
            if klass in self._handlers:
                handler = self._handlers[klass]
                break
        else:
            raise TypeError(f"cannot describe {type(value).__name__}")
        if id(value) in self._active:
            raise ValueError("cyclic value")
        self._active.add(id(value))
        try:
            return handler(value, self.describe)
        finally:
            self._active.discard(id(value))

    def kinds(self):
        return sorted(cls.__name__ for cls in self._handlers)''',
    explanation=r'''The ladder `if isinstance(x, bool) ... elif isinstance(x, int) ... elif isinstance(x, str)` needs an edit, and a careful order (`bool` before `int`), for every new type. The registry moves that knowledge to a table: each type brings its own handler and the **MRO** supplies the order, because `bool` comes before `int` in `bool.__mro__`. A subclass such as `Big(int)` is described by the nearest ancestor that has a handler, which is the same rule as method lookup.

Passing `describe` into the handler is what lets containers recurse without knowing about the registry. The `_active` set is the guard for self-referencing data; it is cleaned up in `finally`, so an exception inside one handler leaves the describer usable.''',
    hints=[
        r'''Store handlers in a dict keyed by class and find the one to use with `type(value).__mro__`.''',
        r'''`register(cls)` must return a decorator; register the class when the decorator is applied.''',
        r'''Track `id(value)` of the values being described right now, and remove it in a `finally` block.''',
    ],
),
P(
    slug='polymorphism-order-states-as-objects', title='Polymorphism: An Order Whose States Are Objects', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Replace a status string and an if/elif ladder with state objects that each know their next state, so a new state is one new class.',
    related=[
        {'slug': 'rich-order-lifecycle', 'why': 'Another order lifecycle to compare with.'},
        {'slug': 'oop-animal-sounds', 'why': 'The same one-call, many-behaviours idea.'},
    ],
    statement=r'''An order moves through states. Instead of `if status == "draft": ... elif status == "paid": ...`, make each state an object.

Write:

- `State`: a base class with a class attribute `name` (`"state"`) and `final = False`. Its `advance()` raises `ValueError("cannot advance a <name> order")` and its `cancel()` raises `ValueError("cannot cancel a <name> order")`. Subclasses override only what they allow; each allowed method **returns the next state object**.
- `Draft` (`"draft"`): `advance()` gives `Paid()`, `cancel()` gives `Cancelled()`.
- `Paid` (`"paid"`): `advance()` gives `Shipped()`, `cancel()` gives `Cancelled()`.
- `Shipped` (`"shipped"`): `advance()` gives `Delivered()`; it cannot be cancelled.
- `Delivered` (`"delivered"`) and `Cancelled` (`"cancelled"`): `final = True`; nothing is allowed.
- `Order(state=None)`: starts in `Draft()` unless a `State` instance is given (anything else: `TypeError`). It has `status` (the current state's `name`), `final` (the state's `final`) and `history` (a list of every status so far, starting with the first one). `advance()` and `cancel()` hand over to the state, store the new state, record it, and return the new `status`. When the state refuses, the error propagates and **nothing changes**.

`Order` itself must not mention any concrete state except `Draft` as the default: a new state works without editing it.

**Examples**

```python
o = Order()
o.advance(), o.advance()    # ('paid', 'shipped')
o.history                   # ['draft', 'paid', 'shipped']
```''',
    starter=r'''class State:
    ...


class Draft(State):
    ...


class Paid(State):
    ...


class Shipped(State):
    ...


class Delivered(State):
    ...


class Cancelled(State):
    ...


class Order:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def text_of(call, *args):
    try:
        call(*args)
    except Exception as error:
        return type(error).__name__ + ": " + str(error)
    return None

o = Order()
assert o.status == "draft" and o.history == ["draft"] and o.final is False
assert o.advance() == "paid" and o.status == "paid"
assert o.advance() == "shipped" and o.advance() == "delivered"
assert o.history == ["draft", "paid", "shipped", "delivered"] and o.final is True
assert text_of(o.advance) == "ValueError: cannot advance a delivered order"
assert text_of(o.cancel) == "ValueError: cannot cancel a delivered order"
assert o.status == "delivered" and o.history == ["draft", "paid", "shipped", "delivered"]
c = Order()
assert c.cancel() == "cancelled" and c.final is True and c.history == ["draft", "cancelled"]
assert text_of(c.advance) == "ValueError: cannot advance a cancelled order" and text_of(c.cancel) == "ValueError: cannot cancel a cancelled order"
p = Order()
p.advance()
assert p.cancel() == "cancelled" and p.history == ["draft", "paid", "cancelled"]
s = Order(Paid())
s.advance()
assert s.status == "shipped" and text_of(s.cancel) == "ValueError: cannot cancel a shipped order" and s.history == ["paid", "shipped"] and s.final is False
assert Order(Delivered()).final is True and Order(Cancelled()).final is True and Order(Shipped()).final is False
assert Draft().name == "draft" and Paid().name == "paid" and Shipped().name == "shipped" and State.name == "state" and State.final is False
assert text_of(State().advance) == "ValueError: cannot advance a state order"
assert isinstance(Draft().advance(), Paid) and isinstance(Paid().advance(), Shipped) and isinstance(Shipped().advance(), Delivered) and isinstance(Draft().cancel(), Cancelled) and isinstance(Paid().cancel(), Cancelled)
assert isinstance(Draft(), State) and isinstance(Delivered(), State)
class Packed(State):
    name = "packed"
    def advance(self):
        return Shipped()
    def cancel(self):
        return Cancelled()
class GiftPaid(Paid):
    name = "gift paid"
    def advance(self):
        return Packed()
g = Order(GiftPaid())
assert g.advance() == "packed" and g.advance() == "shipped" and g.advance() == "delivered"
assert g.history == ["gift paid", "packed", "shipped", "delivered"]
k = Order(Packed())
assert k.cancel() == "cancelled" and k.final is True
class Review(State):
    name = "review"
    final = True
r = Order(Review())
assert r.final is True and raises(ValueError, r.advance)
for bad in ("draft", Draft, 5, object(), ["draft"]):
    assert raises(TypeError, Order, bad), bad
a, b = Order(), Order()
a.advance()
assert b.status == "draft" and b.history == ["draft"] and a.history == ["draft", "paid"]''',
    solution=r'''class State:
    name = "state"
    final = False

    def advance(self):
        raise ValueError(f"cannot advance a {self.name} order")

    def cancel(self):
        raise ValueError(f"cannot cancel a {self.name} order")


class Draft(State):
    name = "draft"

    def advance(self):
        return Paid()

    def cancel(self):
        return Cancelled()


class Paid(State):
    name = "paid"

    def advance(self):
        return Shipped()

    def cancel(self):
        return Cancelled()


class Shipped(State):
    name = "shipped"

    def advance(self):
        return Delivered()


class Delivered(State):
    name = "delivered"
    final = True


class Cancelled(State):
    name = "cancelled"
    final = True


class Order:
    def __init__(self, state=None):
        if state is None:
            state = Draft()
        if not isinstance(state, State):
            raise TypeError("state must be a State instance")
        self._state = state
        self.history = [state.name]

    @property
    def status(self):
        return self._state.name

    @property
    def final(self):
        return self._state.final

    def advance(self):
        return self._move(self._state.advance())

    def cancel(self):
        return self._move(self._state.cancel())

    def _move(self, new_state):
        self._state = new_state
        self.history.append(new_state.name)
        return new_state.name''',
    explanation=r'''The ladder `if status == "draft": ... elif status == "paid": ...` has to be touched for every new state *and* in every place that asks about the status. With state objects, each state answers `advance()` and `cancel()` for itself, and `Order` just forwards the call and stores whatever state comes back. A state that does not override a method inherits the "refuse" version from `State`, which is how `Shipped` can be advanced but not cancelled with no extra code.

The test adds `Packed` and `GiftPaid` without editing `Order`: that is the open-closed property. Note the order of work in `advance`: the state is asked first, so a refusal raises before `_move` changes anything, which is why a failed call leaves the history alone.''',
    hints=[
        r'''Put the default "refuse" behaviour in `State` and override only the allowed moves in each subclass.''',
        r'''Let `Order.advance` ask the current state first, and only then store and record the new one.''',
        r'''Check `isinstance(state, State)` in `Order.__init__`; a class such as `Draft` (not an instance) must be refused.''',
    ],
),
P(
    slug='polymorphism-class-diagram-from-classes', title='Polymorphism: Draw the Class Diagram From the Classes', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a generator that reads real classes and prints a Mermaid classDiagram: public methods per class, abstract and static markers, and an inheritance arrow for each parent.',
    related=[
        {'slug': 'uml-inheritance-vehicles', 'why': 'The inheritance arrow you are generating.'},
        {'slug': 'uml-class-and-objects', 'why': 'The class box you are generating.'},
    ],
    statement=r'''Write `class_diagram(*classes)` that returns the text of a Mermaid class diagram for the given classes.

Format (two spaces before `class` and before an arrow, four before a member; lines joined by `"\n"`, no trailing newline):

1. The first line is `classDiagram`.
2. For each class, **in the order given**: if it defines public methods, a block `  class Name {`, one line `    +method()` per method **sorted by name**, then `  }`. A class with no public methods is just `  class Name`.
3. Then one line `  Parent <|-- Child` for every class in `classes` and each of its **direct** bases (`__bases__`, in order) that is also in `classes`.

A **public method** is a name not starting with `_` that the class defines **itself** (`vars(cls)`) as a function, `staticmethod` or `classmethod`. Properties and plain data are ignored. Add the suffix `$` for a `staticmethod` or `classmethod`, and then `*` if the method is abstract (`__isabstractmethod__` is true on the raw attribute), so an abstract static method prints `+name()$*`.

Errors: no classes: `ValueError`; a non-class: `TypeError`; the same class twice: `ValueError`.

**Examples**

```python
class Shape:
    def area(self): ...
class Circle(Shape):
    def area(self): ...
class_diagram(Shape, Circle)
# classDiagram
#   class Shape {
#     +area()
#   }
#   class Circle {
#     +area()
#   }
#   Shape <|-- Circle
```''',
    starter=r'''def class_diagram(*classes):
    ...''',
    tests=r'''import abc

def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Shape:
    def area(self): ...
class Circle(Shape):
    def area(self): ...
    def radius(self): ...
assert class_diagram(Shape, Circle) == "classDiagram\n  class Shape {\n    +area()\n  }\n  class Circle {\n    +area()\n    +radius()\n  }\n  Shape <|-- Circle"
assert class_diagram(Shape) == "classDiagram\n  class Shape {\n    +area()\n  }"
assert class_diagram(Circle) == "classDiagram\n  class Circle {\n    +area()\n    +radius()\n  }"
assert class_diagram(Circle, Shape).split("\n")[1] == "  class Circle {" and class_diagram(Circle, Shape).endswith("  Shape <|-- Circle")
class Empty:
    pass
class Kid(Empty):
    _private = 1
    x = 5
    def _hidden(self): ...
    def __dunder__(self): ...
    @property
    def size(self): return 1
assert class_diagram(Empty, Kid) == "classDiagram\n  class Empty\n  class Kid\n  Empty <|-- Kid"
class Tools:
    def zeta(self): ...
    def alpha(self): ...
    @staticmethod
    def make(): ...
    @classmethod
    def build(cls): ...
assert class_diagram(Tools) == "classDiagram\n  class Tools {\n    +alpha()\n    +build()$\n    +make()$\n    +zeta()\n  }"
class Base(abc.ABC):
    @abc.abstractmethod
    def run(self): ...
    @staticmethod
    @abc.abstractmethod
    def parse(): ...
    def done(self): ...
class Impl(Base):
    def run(self): ...
    @staticmethod
    def parse(): ...
assert class_diagram(Base, Impl) == "classDiagram\n  class Base {\n    +done()\n    +parse()$*\n    +run()*\n  }\n  class Impl {\n    +parse()$\n    +run()\n  }\n  Base <|-- Impl"
class A: ...
class B(A): ...
class C(A): ...
class D(B, C): ...
assert class_diagram(A, B, C, D) == "classDiagram\n  class A\n  class B\n  class C\n  class D\n  A <|-- B\n  A <|-- C\n  B <|-- D\n  C <|-- D"
assert class_diagram(D, B, A) == "classDiagram\n  class D\n  class B\n  class A\n  B <|-- D\n  A <|-- B"
assert class_diagram(A, D) == "classDiagram\n  class A\n  class D"
class Mixed(Circle, Tools): ...
assert class_diagram(Tools, Circle, Mixed).splitlines()[-2:] == ["  Circle <|-- Mixed", "  Tools <|-- Mixed"]
assert class_diagram(Mixed, Tools, Circle).splitlines()[-2:] == ["  Circle <|-- Mixed", "  Tools <|-- Mixed"]
assert raises(ValueError, class_diagram) and raises(ValueError, class_diagram, Shape, Shape)
assert raises(TypeError, class_diagram, Shape(), Circle) and raises(TypeError, class_diagram, "Shape") and raises(TypeError, class_diagram, None)''',
    solution=r'''def class_diagram(*classes):
    if not classes:
        raise ValueError("give at least one class")
    for cls in classes:
        if not isinstance(cls, type):
            raise TypeError("class_diagram needs classes")
    if len(set(classes)) != len(classes):
        raise ValueError("each class once")

    def members(cls):
        lines = []
        for name in sorted(vars(cls)):
            if name.startswith("_"):
                continue
            raw = vars(cls)[name]
            is_static = isinstance(raw, (staticmethod, classmethod))
            target = raw.__func__ if is_static else raw
            if not callable(target):
                continue
            suffix = ("$" if is_static else "") + ("*" if getattr(raw, "__isabstractmethod__", False) else "")
            lines.append(f"    +{name}(){suffix}")
        return lines

    out = ["classDiagram"]
    for cls in classes:
        body = members(cls)
        if body:
            out.append(f"  class {cls.__name__} {{")
            out.extend(body)
            out.append("  }")
        else:
            out.append(f"  class {cls.__name__}")
    for cls in classes:
        for base in cls.__bases__:
            if base in classes:
                out.append(f"  {base.__name__} <|-- {cls.__name__}")
    return "\n".join(out)''',
    explanation=r'''A class diagram is a view of structure you already have, so it can be generated and cannot drift from the code. Each box is `vars(cls)`: the methods **the class defines itself**, which is how an override appears in the child's box and an inherited method does not. Each arrow is one entry of `__bases__` that is part of the diagram, which keeps unrelated parents (`object`, or classes you did not pass) out of the picture.

The two suffixes are Mermaid's own: `$` marks a static or class method and `*` an abstract one. `abc.abstractmethod` sets `__isabstractmethod__` on the function, and the `staticmethod` wrapper forwards it, so reading it from the raw attribute works for both.''',
    hints=[
        r'''Use `vars(cls)` and skip names that start with `_`; sort the names.''',
        r'''Unwrap `staticmethod` and `classmethod` with `__func__` before checking `callable`, but read `__isabstractmethod__` from the raw attribute.''',
        r'''Print all the class boxes first, then loop again for the arrows using `cls.__bases__`.''',
    ],
),
]
