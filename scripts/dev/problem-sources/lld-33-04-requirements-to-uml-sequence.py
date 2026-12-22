# LLD 33.4 (Requirements to UML and Sequence Diagrams): a class diagram written from a spec, a sequence diagram written from a call trace, and a check that a diagram still matches the code.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-33-04-requirements-to-uml-sequence.py
LECTURE = 'lld/33-uml-class-diagram-relationships/04-requirements-to-uml-and-sequence-diagrams/README.md'

PROBLEMS = [
P(
    slug='uml-mermaid-class-diagram', title='UML: Write the Mermaid Class Diagram From a Spec', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write mermaid_diagram(classes, relations), which prints a classDiagram with every class, its members and each relationship with multiplicities and a label.',
    related=[
        {'slug': 'uml-library-capstone', 'why': 'A whole diagram, drawn by hand.'},
        {'slug': 'uml-choose-the-relationship', 'why': 'Which arrow each relationship gets.'},
    ],
    statement=r'''Write `mermaid_diagram(classes, relations)` and return the diagram text (lines joined with `"\n"`, no final newline).

- `classes` is a dict `{name: [member, ...]}` (members are strings such as `"+id: int"`). Names are identifiers (letters, digits, `_`; not starting with a digit).
- `relations` is a list of tuples `(source, kind, target, source_card, target_card, label)`. A card is `None` or one of `n`, `*`, `n..m`, `n..*` (ASCII digits); the label is `None` or a text. Both `source` and `target` must be classes of `classes`.

Output, with **4 spaces** before each line except the first:

```
classDiagram
    class Order {
        +id: int
        +total() Money
    }
    class Line
    Order "1" *-- "1..*" Line : contains
```

- first the line `classDiagram`, then one block per class **in dict order**: `class Name` when there are no members, otherwise `class Name {`, each member on its own line with **8 spaces**, and `}` (members are stripped);
- then one line per relation, **in the given order**: left class, the left card in double quotes if present, the arrow, the right card in quotes if present, the right class, and ` : label` if there is a label (the label is stripped).

Arrows: `composition` is `*--`, `aggregation` is `o--`, `association` is `-->` and `dependency` is `..>`, all written **source first**. `inheritance` is `<|--` and `realization` is `<|..`, written with the **target (parent) first**: `("Dog", "inheritance", "Animal", "0..1", "1", None)` gives `Animal "1" <|-- "0..1" Dog`; each card stays next to its own class.

Errors: a `classes` that is not a dict, a name that is not a `str`, or a member or label that is not a `str` raise `TypeError`. `ValueError` for: a name that is not an identifier, a member or label that is empty (after stripping) or has a line break, members that are not a list or tuple, a relation that is not a 6-tuple, an unknown class in a relation, an unknown kind, an invalid card, and the **same** `(source, kind, target)` twice.''',
    starter=r'''def mermaid_diagram(classes, relations):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

N = None
assert mermaid_diagram({}, []) == "classDiagram"
assert mermaid_diagram({"A": []}, []) == "classDiagram\n    class A"
assert mermaid_diagram({"A": ["+x: int"]}, []) == "classDiagram\n    class A {\n        +x: int\n    }"
shop = mermaid_diagram(
    {"Order": ["+id: int", "+total() Money"], "Line": []},
    [("Order", "composition", "Line", "1", "1..*", "contains")],
)
assert shop == "\n".join([
    "classDiagram",
    "    class Order {",
    "        +id: int",
    "        +total() Money",
    "    }",
    "    class Line",
    '    Order "1" *-- "1..*" Line : contains',
])
assert mermaid_diagram({"_my_class2": ("+x",)}, []) == "classDiagram\n    class _my_class2 {\n        +x\n    }"
assert mermaid_diagram({"B": [], "A": []}, []) == "classDiagram\n    class B\n    class A"
assert mermaid_diagram({"A": ["  +x  ", "-y"]}, []) == "classDiagram\n    class A {\n        +x\n        -y\n    }"
two = {"A": [], "B": []}
assert mermaid_diagram(two, [("A", "composition", "B", N, N, N)]).split("\n")[-1] == "    A *-- B"
assert mermaid_diagram(two, [("A", "aggregation", "B", N, N, N)]).split("\n")[-1] == "    A o-- B"
assert mermaid_diagram(two, [("A", "association", "B", N, N, N)]).split("\n")[-1] == "    A --> B"
assert mermaid_diagram(two, [("A", "dependency", "B", N, N, N)]).split("\n")[-1] == "    A ..> B"
assert mermaid_diagram(two, [("A", "inheritance", "B", N, N, N)]).split("\n")[-1] == "    B <|-- A"
assert mermaid_diagram(two, [("A", "realization", "B", N, N, N)]).split("\n")[-1] == "    B <|.. A"
assert mermaid_diagram({"Dog": [], "Animal": []}, [("Dog", "inheritance", "Animal", "0..1", "1", N)]).split("\n")[-1] == '    Animal "1" <|-- "0..1" Dog'
assert mermaid_diagram(two, [("A", "association", "B", "*", N, N)]).split("\n")[-1] == '    A "*" --> B'
assert mermaid_diagram(two, [("A", "association", "B", N, "2..5", N)]).split("\n")[-1] == '    A --> "2..5" B'
assert mermaid_diagram(two, [("A", "association", "B", "3", "1..*", "uses it")]).split("\n")[-1] == '    A "3" --> "1..*" B : uses it'
assert mermaid_diagram(two, [("A", "dependency", "B", N, N, "  prints  ")]).split("\n")[-1] == "    A ..> B : prints"
assert mermaid_diagram({"A": []}, [("A", "association", "A", N, N, N)]).split("\n")[-1] == "    A --> A"
many = mermaid_diagram(two, [("A", "association", "B", N, N, N), ("B", "association", "A", N, N, N), ("A", "dependency", "B", N, N, N)])
assert many.split("\n")[-3:] == ["    A --> B", "    B --> A", "    A ..> B"]
assert mermaid_diagram(two, [("A", "association", "B", "0..*", N, N)]).endswith('A "0..*" --> B') and mermaid_diagram(two, [("A", "association", "B", "10", N, N)]).endswith('A "10" --> B')
assert raises(TypeError, mermaid_diagram, [], []) and raises(TypeError, mermaid_diagram, None, []) and raises(TypeError, mermaid_diagram, {1: []}, [])
assert raises(TypeError, mermaid_diagram, {"A": [5]}, []) and raises(TypeError, mermaid_diagram, {"A": [None]}, [])
assert raises(ValueError, mermaid_diagram, {"A B": []}, []) and raises(ValueError, mermaid_diagram, {"1A": []}, []) and raises(ValueError, mermaid_diagram, {"": []}, [])
assert raises(ValueError, mermaid_diagram, {"A": "x"}, []) and raises(ValueError, mermaid_diagram, {"A": [""]}, []) and raises(ValueError, mermaid_diagram, {"A": ["  "]}, []) and raises(ValueError, mermaid_diagram, {"A": ["a\nb"]}, [])
assert raises(ValueError, mermaid_diagram, {"A": ["a\rb"]}, []) and raises(ValueError, mermaid_diagram, {"A": {"x"}}, [])
assert raises(ValueError, mermaid_diagram, two, [("A", "association", "B", N, N)]) and raises(ValueError, mermaid_diagram, two, [["A", "association", "B", N, N, N]])
assert raises(ValueError, mermaid_diagram, two, [("A", "association", "Z", N, N, N)]) and raises(ValueError, mermaid_diagram, two, [("Z", "association", "B", N, N, N)])
assert raises(ValueError, mermaid_diagram, two, [("A", "owns", "B", N, N, N)]) and raises(ValueError, mermaid_diagram, two, [("A", "Association", "B", N, N, N)])
for bad in ["", "x", "1..", "..2", "1..2..3", "-1", "*..3", "1 ", "\u0663", "**"]:
    assert raises(ValueError, mermaid_diagram, two, [("A", "association", "B", bad, N, N)]), bad
    assert raises(ValueError, mermaid_diagram, two, [("A", "association", "B", N, bad, N)]), bad
assert raises(ValueError, mermaid_diagram, two, [("A", "association", "B", 1, N, N)])
assert raises(ValueError, mermaid_diagram, two, [("A", "association", "B", N, N, "")]) and raises(ValueError, mermaid_diagram, two, [("A", "association", "B", N, N, "a\nb")]) and raises(ValueError, mermaid_diagram, two, [("A", "association", "B", N, N, "   ")])
assert raises(TypeError, mermaid_diagram, two, [("A", "association", "B", N, N, 5)])
assert raises(ValueError, mermaid_diagram, two, [("A", "association", "B", N, N, N), ("A", "association", "B", "1", N, "again")])
assert mermaid_diagram(two, [("A", "association", "B", N, N, N), ("A", "dependency", "B", N, N, N)]).count("\n") == 4''',
    solution=r'''import re

_ARROWS = {
    "inheritance": ("<|--", True),
    "realization": ("<|..", True),
    "composition": ("*--", False),
    "aggregation": ("o--", False),
    "association": ("-->", False),
    "dependency": ("..>", False),
}
_NAME = re.compile(r"[A-Za-z_][A-Za-z0-9_]*")
_CARD = re.compile(r"(?:[0-9]+|\*|[0-9]+\.\.(?:[0-9]+|\*))")


def _line(text, what):
    if not isinstance(text, str):
        raise TypeError(f"{what} must be a string")
    text = text.strip()
    if not text or "\n" in text or "\r" in text:
        raise ValueError(f"{what} must be one non-empty line")
    return text


def mermaid_diagram(classes, relations):
    if not isinstance(classes, dict):
        raise TypeError("classes must be a dict")
    lines = ["classDiagram"]
    for name, members in classes.items():
        if not isinstance(name, str):
            raise TypeError("class names are strings")
        if not _NAME.fullmatch(name):
            raise ValueError(f"not a class name: {name!r}")
        if not isinstance(members, (list, tuple)):
            raise ValueError("members must be a list or tuple")
        members = [_line(member, "a member") for member in members]
        if members:
            lines.append(f"    class {name} {{")
            lines += [f"        {member}" for member in members]
            lines.append("    }")
        else:
            lines.append(f"    class {name}")
    seen = set()
    for relation in relations:
        if not isinstance(relation, tuple) or len(relation) != 6:
            raise ValueError("a relation has six parts")
        source, kind, target, source_card, target_card, label = relation
        for name in (source, target):
            if name not in classes:
                raise ValueError(f"unknown class: {name}")
        if kind not in _ARROWS:
            raise ValueError(f"unknown kind: {kind}")
        for card in (source_card, target_card):
            if card is not None and (not isinstance(card, str) or not _CARD.fullmatch(card)):
                raise ValueError(f"bad multiplicity: {card!r}")
        if label is not None:
            label = _line(label, "a label")
        key = (source, kind, target)
        if key in seen:
            raise ValueError("duplicate relation")
        seen.add(key)
        arrow, parent_first = _ARROWS[kind]
        if parent_first:
            left, left_card, right, right_card = target, target_card, source, source_card
        else:
            left, left_card, right, right_card = source, source_card, target, target_card
        parts = [left]
        if left_card is not None:
            parts.append(f'"{left_card}"')
        parts.append(arrow)
        if right_card is not None:
            parts.append(f'"{right_card}"')
        parts.append(right)
        text = "    " + " ".join(parts)
        if label is not None:
            text += f" : {label}"
        lines.append(text)
    return "\n".join(lines)''',
    explanation=r'''A class diagram is mostly bookkeeping, and the bookkeeping is where hand-drawn diagrams go wrong: a relation that mentions a class nobody declared, the same relationship drawn twice, an arrow written in the wrong direction. Generating the text from data makes those mistakes errors.

The one subtle rule is direction. Inheritance and realization are written parent first (`Animal <|-- Dog`) because the hollow triangle sits at the parent, while the others read left to right from the source. A multiplicity belongs to the class it touches, so when the two classes swap places the cards must swap with them; here each card is attached to its class as it is placed, which makes that automatic.''',
    hints=[
        r'''Build a list of lines and join it at the end; the class blocks come first, then the relations.''',
        r'''Keep a dict from kind to `(arrow, parent_first)`.''',
        r'''Choose `(left, left_card, right, right_card)` from `parent_first`, then print the cards only when they are not `None`.''',
    ],
),
P(
    slug='uml-sequence-from-trace', title='UML: Write a Sequence Diagram From a Call Trace', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write sequence_diagram(events), which turns a trace of calls and returns into Mermaid sequence-diagram text with participants and activation bars.',
    related=[
        {'slug': 'uml-library-capstone', 'why': 'The structure behind the messages.'},
        {'slug': 'uml-dependency-report-printer', 'why': 'A call between two classes.'},
    ],
    statement=r'''Write `sequence_diagram(events)` and return the text (lines joined with `"\n"`, no final newline). `events` is a list of tuples:

- `("call", source, target, message)`: `source` calls `target`.
- `("return", value)`: the **most recent call that has not returned** gives `value` back to its caller.

Output, with 4 spaces before every line except the first:

```
sequenceDiagram
    participant Client
    participant Server
    participant Db
    Client->>+Server: login(user)
    Server->>+Db: find(user)
    Db-->>-Server: row
    Server-->>-Client: token
```

- the line `sequenceDiagram`;
- one `participant X` line for each name, in the order it **first appears** (for a call, `source` before `target`);
- one line per event: a call is `source->>+target: message`; a return is `target-->>-source: value`, where `source` and `target` are those of the call being returned.

Rules, all `ValueError`: a `return` with nothing to return from; calls still open at the end; a call whose `source` is not the object that is currently running (the `target` of the innermost open call; with no open call, anyone may start); an event that is not a tuple, has an unknown first word, or the wrong length; an empty or multi-line `message` or `value` (after stripping them: **the text is stripped in the output**); a name that is not an identifier. A name or text that is not a `str` is a `TypeError`. An empty list gives just `sequenceDiagram`.''',
    starter=r'''def sequence_diagram(events):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

trace = [("call", "Client", "Server", "login(user)"), ("call", "Server", "Db", "find(user)"), ("return", "row"), ("return", "token")]
assert sequence_diagram(trace) == "\n".join([
    "sequenceDiagram",
    "    participant Client",
    "    participant Server",
    "    participant Db",
    "    Client->>+Server: login(user)",
    "    Server->>+Db: find(user)",
    "    Db-->>-Server: row",
    "    Server-->>-Client: token",
])
assert sequence_diagram([]) == "sequenceDiagram"
assert sequence_diagram([("call", "A", "A", "retry()"), ("return", "ok")]) == "sequenceDiagram\n    participant A\n    A->>+A: retry()\n    A-->>-A: ok"
assert sequence_diagram([("call", "B", "A", "m"), ("return", "r")]) == "sequenceDiagram\n    participant B\n    participant A\n    B->>+A: m\n    A-->>-B: r"
again = [("call", "U", "S", "a"), ("return", "r1"), ("call", "V", "S", "b"), ("return", "r2")]
assert sequence_diagram(again) == "sequenceDiagram\n    participant U\n    participant S\n    participant V\n    U->>+S: a\n    S-->>-U: r1\n    V->>+S: b\n    S-->>-V: r2"
nested = [("call", "A", "B", "m"), ("call", "B", "C", "n"), ("return", "x"), ("call", "B", "D", "p"), ("return", "y"), ("return", "z")]
assert sequence_diagram(nested).split("\n")[5:] == ["    A->>+B: m", "    B->>+C: n", "    C-->>-B: x", "    B->>+D: p", "    D-->>-B: y", "    B-->>-A: z"]
assert sequence_diagram(nested).split("\n")[1:5] == ["    participant A", "    participant B", "    participant C", "    participant D"]
assert sequence_diagram([("call", "A", "B", "  go  "), ("return", "  done ")]).split("\n")[-2:] == ["    A->>+B: go", "    B-->>-A: done"]
assert sequence_diagram([("call", "a1", "_b", "m"), ("return", "r")]).startswith("sequenceDiagram\n    participant a1\n    participant _b")
deep = [("call", "A", "B", "1"), ("call", "B", "C", "2"), ("call", "C", "D", "3"), ("return", "r3"), ("return", "r2"), ("return", "r1")]
assert sequence_diagram(deep).split("\n")[-3:] == ["    D-->>-C: r3", "    C-->>-B: r2", "    B-->>-A: r1"]
assert raises(ValueError, sequence_diagram, [("return", "x")])
assert raises(ValueError, sequence_diagram, [("call", "A", "B", "m")])
assert raises(ValueError, sequence_diagram, [("call", "A", "B", "m"), ("return", "r"), ("return", "r2")])
assert raises(ValueError, sequence_diagram, [("call", "A", "B", "m"), ("call", "B", "C", "n"), ("return", "x")])
assert raises(ValueError, sequence_diagram, [("call", "A", "B", "m"), ("call", "C", "D", "n"), ("return", "x"), ("return", "y")])
assert raises(ValueError, sequence_diagram, [("call", "A", "B", "m"), ("call", "A", "C", "n"), ("return", "x"), ("return", "y")])
assert raises(ValueError, sequence_diagram, [("call", "A", "B", "m"), ("call", "B", "C", "n"), ("return", "x"), ("call", "A", "D", "p"), ("return", "y"), ("return", "z")])
assert raises(ValueError, sequence_diagram, [("call", "A", "B")]) and raises(ValueError, sequence_diagram, [("call", "A", "B", "m", "x")])
assert raises(ValueError, sequence_diagram, [("return",)]) and raises(ValueError, sequence_diagram, [("return", "a", "b")])
assert raises(ValueError, sequence_diagram, [("ret", "x")]) and raises(ValueError, sequence_diagram, [("Call", "A", "B", "m")]) and raises(ValueError, sequence_diagram, [()])
assert raises(ValueError, sequence_diagram, [["call", "A", "B", "m"], ["return", "r"]]) and raises(ValueError, sequence_diagram, ["call"])
assert raises(ValueError, sequence_diagram, [("call", "", "B", "m"), ("return", "r")]) and raises(ValueError, sequence_diagram, [("call", "A", "B C", "m"), ("return", "r")]) and raises(ValueError, sequence_diagram, [("call", "A", "1B", "m"), ("return", "r")]) and raises(ValueError, sequence_diagram, [("call", "A-1", "B", "m"), ("return", "r")])
assert raises(ValueError, sequence_diagram, [("call", "A", "B", "m"), ("call", "B", "C", "n"), ("call", "B", "D", "p"), ("return", "1"), ("return", "2"), ("return", "3")])
assert raises(TypeError, sequence_diagram, [("call", 1, "B", "m"), ("return", "r")]) and raises(TypeError, sequence_diagram, [("call", "A", None, "m"), ("return", "r")])
assert raises(ValueError, sequence_diagram, [("call", "A", "B", ""), ("return", "r")]) and raises(ValueError, sequence_diagram, [("call", "A", "B", "  "), ("return", "r")]) and raises(ValueError, sequence_diagram, [("call", "A", "B", "a\nb"), ("return", "r")])
assert raises(ValueError, sequence_diagram, [("call", "A", "B", "m"), ("return", "")]) and raises(ValueError, sequence_diagram, [("call", "A", "B", "m"), ("return", "a\nb")]) and raises(ValueError, sequence_diagram, [("call", "A", "B", "m"), ("return", "a\rb")])
assert raises(TypeError, sequence_diagram, [("call", "A", "B", 5), ("return", "r")]) and raises(TypeError, sequence_diagram, [("call", "A", "B", "m"), ("return", None)])
assert raises(ValueError, sequence_diagram, [("call", "A", "B", "m"), ("return", "r"), ("call", "A", "B", "m")])''',
    solution=r'''def _text(value, what):
    if not isinstance(value, str):
        raise TypeError(f"{what} must be a string")
    value = value.strip()
    if not value or "\n" in value or "\r" in value:
        raise ValueError(f"{what} must be one non-empty line")
    return value


def _name(value):
    if not isinstance(value, str):
        raise TypeError("participant names are strings")
    if not value.isidentifier():
        raise ValueError(f"not a participant name: {value!r}")
    return value


def sequence_diagram(events):
    participants = []
    body = []
    open_calls = []
    for event in events:
        if not isinstance(event, tuple) or not event:
            raise ValueError("an event is a non-empty tuple")
        if event[0] == "call":
            if len(event) != 4:
                raise ValueError("a call is ('call', source, target, message)")
            _, source, target, message = event
            source = _name(source)
            target = _name(target)
            message = _text(message, "a message")
            if open_calls and source != open_calls[-1][1]:
                raise ValueError(f"{source} is not the running object")
            for name in (source, target):
                if name not in participants:
                    participants.append(name)
            open_calls.append((source, target))
            body.append(f"    {source}->>+{target}: {message}")
        elif event[0] == "return":
            if len(event) != 2:
                raise ValueError("a return is ('return', value)")
            value = _text(event[1], "a return value")
            if not open_calls:
                raise ValueError("a return without a call")
            source, target = open_calls.pop()
            body.append(f"    {target}-->>-{source}: {value}")
        else:
            raise ValueError(f"unknown event: {event[0]!r}")
    if open_calls:
        raise ValueError("a call was never returned")
    return "\n".join(["sequenceDiagram"] + [f"    participant {name}" for name in participants] + body)''',
    explanation=r'''A sequence diagram is a call stack drawn sideways, so the generator keeps a stack too. A `return` always answers the innermost open call, which is what makes the `+` and `-` activation bars on the lifelines pair up, and it is why a trace with an unreturned call or an extra return is rejected: the diagram would show a bar that never closes.

The other rule comes from the same stack: the object that makes the next call must be the one that is running, that is, the target of the innermost open call. A trace where `A` calls `B` and then `C` calls `D` is not a single flow of control, and drawing it would suggest something that cannot happen. Participants are listed by first appearance, which keeps the diagram reading left to right in the order the story unfolds.''',
    hints=[
        r'''Keep a list `open_calls` of `(source, target)` pairs; a call pushes and a return pops.''',
        r'''Add each name to `participants` the first time you see it, source before target.''',
        r'''Check that a new call's `source` is the `target` of the last open call (when there is one).''',
    ],
),
P(
    slug='uml-diagram-drift-check', title='UML: Does the Diagram Still Match the Code?', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write find_drift, which compares a class diagram given as data with the real classes in some source code and lists every stale or missing class, attribute and method.',
    related=[
        {'slug': 'uml-relationships-from-source', 'why': 'Reading relationships from the same kind of source.'},
        {'slug': 'uml-class-and-objects', 'why': 'What a class box contains.'},
    ],
    statement=r'''A diagram that no longer matches the code is worse than none. Write `find_drift(diagram, source)`.

- `diagram` is a dict `{class_name: {"attrs": [names], "methods": [names]}}`; both keys are optional (a missing key means an empty list), and any other key is a `ValueError`. A value that is not a dict, or a list that is not made of `str`, is a `ValueError`.
- `source` is Python source text. Only **top-level** classes count.

For each class in the source:

- its **methods** are the names of the `def` / `async def` statements in its body, **except** names that start and end with `__`;
- its **attributes** are the names assigned as `self.name = ...` or `self.name: T = ...` anywhere inside its methods, plus names assigned in the class body (`x = 1`, `x: int`, `x: int = 1`), again except dunder names. Inherited members are **not** looked at.

Return a **sorted** list of strings (ordinary string order), one per difference:

| text | when |
|---|---|
| `stale class X` | `X` is in the diagram but not in the source |
| `missing class X` | `X` is in the source but not in the diagram |
| `X: stale attribute a` | `a` is listed for `X` but the class has no such attribute |
| `X: missing attribute a` | the class has attribute `a` but the diagram does not list it |
| `X: stale method m` / `X: missing method m` | the same for methods |

For a class that is only stale or only missing there are no member lines. A list that is empty means the diagram is in sync. A non-dict `diagram` or non-`str` `source` is a `TypeError`; source that does not parse is a `ValueError`.''',
    starter=r'''def find_drift(diagram, source):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

SRC = """
class Order:
    status = "new"
    def __init__(self, id):
        self.id = id
        self.lines = []
    def add(self, line):
        self.lines.append(line)
    def total(self):
        return 0
    def __repr__(self):
        return "Order"
class Line:
    def __init__(self):
        self.qty: int = 1
"""
SYNC = {"Order": {"attrs": ["id", "lines", "status"], "methods": ["add", "total"]}, "Line": {"attrs": ["qty"]}}
assert find_drift(SYNC, SRC) == []
DRIFT = {"Order": {"attrs": ["id", "total"], "methods": ["add", "remove"]}, "Invoice": {"attrs": ["n"]}}
assert find_drift(DRIFT, SRC) == [
    "Order: missing attribute lines",
    "Order: missing attribute status",
    "Order: missing method total",
    "Order: stale attribute total",
    "Order: stale method remove",
    "missing class Line",
    "stale class Invoice",
]
assert find_drift({}, "") == [] and find_drift({}, "x = 1\n") == [] and find_drift({"A": {}}, "class A: pass\n") == []
assert find_drift({}, "class A: pass\n") == ["missing class A"] and find_drift({"A": {}}, "") == ["stale class A"]
assert find_drift({"A": {"attrs": []}}, "class A:\n    def run(self): pass\n") == ["A: missing method run"]
assert find_drift({"A": {"methods": ["run"]}}, "class A:\n    x = 1\n") == ["A: missing attribute x", "A: stale method run"]
assert find_drift({"A": {"attrs": ["x"], "methods": ["run"]}}, "class A:\n    x: int\n    async def run(self): pass\n") == []
assert find_drift({"A": {"attrs": ["x"]}}, "class A:\n    x: int = 3\n") == []
assert find_drift({"A": {"attrs": ["x"]}}, "class A:\n    def f(self):\n        self.x: int = 1\n") == ["A: missing method f"]
assert find_drift({"A": {"attrs": []}}, "class A:\n    __slots__ = ('a',)\n    def __init__(self):\n        self.__dict__ = {}\n    def __str__(self): return ''\n") == []
assert find_drift({"A": {"attrs": []}}, "class A:\n    def f(self):\n        other.x = 1\n        y = 2\n        self.z.w = 3\n") == ["A: missing method f"]
assert find_drift({"A": {"attrs": []}}, "class A:\n    def f(self):\n        pass\n    class Inner:\n        def g(self): pass\n        v = 1\n") == ["A: missing method f"]
assert find_drift({"A": {}}, "def f():\n    class Hidden:\n        pass\nclass A: pass\n") == []
assert find_drift({"Hidden": {}}, "def f():\n    class Hidden:\n        pass\n") == ["stale class Hidden"]
assert find_drift({"B": {"methods": ["base_only"]}}, "class A:\n    def base_only(self): pass\nclass B(A):\n    pass\n") == ["B: stale method base_only", "missing class A"]
assert find_drift({"A": {"methods": ["f", "f"]}}, "class A:\n    def f(self): pass\n") == []
assert find_drift({"A": {"attrs": ("x",)}}, "class A:\n    x = 1\n") == []
assert find_drift({"A": {"attrs": ["x"]}}, "class A:\n    x = 1\n    x = 2\n    def f(self):\n        self.x = 3\n    def f(self):\n        self.x = 4\n") == ["A: missing method f"]
assert find_drift({"A": {}}, "class A:\n    def __secret(self): pass\n    def trailing__(self): pass\n    __x = 1\n    end__ = 2\n    __slots__: tuple = ()\n") == ["A: missing attribute __x", "A: missing attribute end__", "A: missing method __secret", "A: missing method trailing__"]
assert find_drift({"A": {}}, "class A:\n    a = b = 1\n") == ["A: missing attribute a", "A: missing attribute b"]
many = "class K:\n    def f(self): pass\n    def g(self): pass\n    def h(self): pass\n    def i(self): pass\n    def j(self): pass\n    def k(self): pass\n"
assert find_drift({"K": {}}, many) == ["K: missing method f", "K: missing method g", "K: missing method h", "K: missing method i", "K: missing method j", "K: missing method k"]
assert raises(TypeError, find_drift, [], "") and raises(TypeError, find_drift, None, "") and raises(TypeError, find_drift, {}, None) and raises(TypeError, find_drift, {}, b"")
assert raises(ValueError, find_drift, {}, "class A(:\n") and raises(ValueError, find_drift, {"A": {}}, "def (:\n")
assert raises(ValueError, find_drift, {"A": {"fields": []}}, "class A: pass\n") and raises(ValueError, find_drift, {"A": []}, "class A: pass\n") and raises(ValueError, find_drift, {"A": "x"}, "class A: pass\n")
assert raises(ValueError, find_drift, {"A": {"attrs": "x"}}, "class A: pass\n") and raises(ValueError, find_drift, {"A": {"attrs": [1]}}, "class A: pass\n") and raises(ValueError, find_drift, {"A": {"methods": None}}, "class A: pass\n")
assert raises(ValueError, find_drift, {"A": {"attrs": [], "other": []}}, "class A: pass\n")''',
    solution=r'''import ast


def _dunder(name):
    return name.startswith("__") and name.endswith("__")


def _names(parts, key):
    value = parts.get(key, [])
    if not isinstance(value, (list, tuple)) or not all(isinstance(item, str) for item in value):
        raise ValueError(f"{key} must be a list of names")
    return set(value)


def find_drift(diagram, source):
    if not isinstance(diagram, dict):
        raise TypeError("diagram must be a dict")
    if not isinstance(source, str):
        raise TypeError("source must be a string")
    try:
        tree = ast.parse(source)
    except SyntaxError:
        raise ValueError("source does not parse")
    declared = {}
    for name, parts in diagram.items():
        if not isinstance(parts, dict) or set(parts) - {"attrs", "methods"}:
            raise ValueError(f"bad entry for {name}")
        declared[name] = (_names(parts, "attrs"), _names(parts, "methods"))
    actual = {}
    for node in tree.body:
        if not isinstance(node, ast.ClassDef):
            continue
        attrs, methods = set(), set()
        for item in node.body:
            if isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef)):
                if not _dunder(item.name):
                    methods.add(item.name)
                for sub in ast.walk(item):
                    if isinstance(sub, ast.Assign):
                        targets = sub.targets
                    elif isinstance(sub, ast.AnnAssign):
                        targets = [sub.target]
                    else:
                        continue
                    for target in targets:
                        if isinstance(target, ast.Attribute) and isinstance(target.value, ast.Name) and target.value.id == "self" and not _dunder(target.attr):
                            attrs.add(target.attr)
            elif isinstance(item, ast.Assign):
                for target in item.targets:
                    if isinstance(target, ast.Name) and not _dunder(target.id):
                        attrs.add(target.id)
            elif isinstance(item, ast.AnnAssign) and isinstance(item.target, ast.Name) and not _dunder(item.target.id):
                attrs.add(item.target.id)
        actual[node.name] = (attrs, methods)
    report = []
    for name in declared.keys() - actual.keys():
        report.append(f"stale class {name}")
    for name in actual.keys() - declared.keys():
        report.append(f"missing class {name}")
    for name in declared.keys() & actual.keys():
        shown_attrs, shown_methods = declared[name]
        real_attrs, real_methods = actual[name]
        for attr in shown_attrs - real_attrs:
            report.append(f"{name}: stale attribute {attr}")
        for attr in real_attrs - shown_attrs:
            report.append(f"{name}: missing attribute {attr}")
        for method in shown_methods - real_methods:
            report.append(f"{name}: stale method {method}")
        for method in real_methods - shown_methods:
            report.append(f"{name}: missing method {method}")
    return sorted(report)''',
    explanation=r'''The check is a set comparison done twice: classes against classes, and, for the classes both sides know, attributes and methods against each other. Splitting "stale" (the diagram claims something the code does not have) from "missing" (the code has something the diagram does not show) matters, because they are different fixes: one means the diagram is wrong, the other that it is incomplete.

Only what the class itself defines is compared, so a method inherited from a parent is not "missing" from the child's box, which is also how the diagram is drawn. Dunder names are skipped because nobody draws `__init__` into a class box, and sorting the final report keeps it stable, which a set-based comparison would not give by itself.''',
    hints=[
        r'''First read the diagram into `{name: (attrs_set, methods_set)}`, then do the same for the source with `ast`.''',
        r'''Use set differences in both directions: `shown - real` is stale, `real - shown` is missing.''',
        r'''Sort the report at the end; set iteration order is not stable.''',
    ],
),
]
