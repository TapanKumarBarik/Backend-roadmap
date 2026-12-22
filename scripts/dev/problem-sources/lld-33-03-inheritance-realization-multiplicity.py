# LLD 33.3 (Inheritance, Realization and Multiplicity): read a multiplicity, read a Mermaid relation line, say a relationship out loud.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-33-03-inheritance-realization-multiplicity.py
LECTURE = 'lld/33-uml-class-diagram-relationships/03-inheritance-realization-and-multiplicity/README.md'

PROBLEMS = [
P(
    slug='uml-multiplicity-ranges', title='UML: Parse a Multiplicity and Check a Count', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write parse_multiplicity for "1", "0..1", "*", "1..*" and "2..5", and allows to check a number of links against it.',
    related=[
        {'slug': 'uml-multiplicity-order-lines', 'why': 'The same rule, applied to orders and lines.'},
        {'slug': 'uml-choose-the-relationship', 'why': 'Multiplicity is the other half of a relationship.'},
    ],
    statement=r'''A multiplicity says how many objects can sit at one end of a relationship. Write two functions.

`parse_multiplicity(text)` returns `(low, high)`; `high` is `None` when there is no upper limit.

| text | result |
|---|---|
| `"3"` | `(3, 3)` |
| `"0..1"` | `(0, 1)` |
| `"2..5"` | `(2, 5)` |
| `"1..*"` | `(1, None)` |
| `"*"` | `(0, None)` (the same as `0..*`) |

Spaces **around** the whole text are ignored; spaces inside are not allowed. Counts are ASCII digits only (leading zeros are fine: `"007"` is `(7, 7)`). Anything else is a `ValueError`: an empty text, `".."`, `"1.."`, `"..2"`, a negative or signed number, letters, `"*..3"`, more than one `..`, and an upper limit below the lower one (`"3..1"`). A value that is not a `str` is a `TypeError`.

`allows(text, count)` is `True` when `count` links are allowed by `text`. `count` must be an `int` (not a `bool`, otherwise `TypeError`) and not negative (`ValueError`). A bad `text` raises first.

**Examples**

```python
parse_multiplicity("1..*")   # (1, None)
allows("2..5", 6)            # False
```''',
    starter=r'''def parse_multiplicity(text):
    ...


def allows(text, count):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert parse_multiplicity("1") == (1, 1) and parse_multiplicity("0") == (0, 0) and parse_multiplicity("3") == (3, 3)
assert parse_multiplicity("0..1") == (0, 1) and parse_multiplicity("2..5") == (2, 5) and parse_multiplicity("10..20") == (10, 20)
assert parse_multiplicity("4..4") == (4, 4) and parse_multiplicity("0..0") == (0, 0)
assert parse_multiplicity("*") == (0, None) and parse_multiplicity("0..*") == (0, None)
assert parse_multiplicity("1..*") == (1, None) and parse_multiplicity("12..*") == (12, None)
assert parse_multiplicity("  3 ") == (3, 3) and parse_multiplicity(" 1..* ") == (1, None) and parse_multiplicity("\t*\n") == (0, None)
assert parse_multiplicity("007") == (7, 7) and parse_multiplicity("00..010") == (0, 10)
assert isinstance(parse_multiplicity("1..2"), tuple)
for bad in ["", " ", "..", "1..", "..2", "3..1", "10..9", "-1", "+1", "a", "1.2", "1..2..3", "*..3", "**", "1 .. 2", "1 ..2", "\u0663", "1,2", "*1", "1..**", "1..-2", "x..*", "1...2", "*.."]:
    assert raises(ValueError, parse_multiplicity, bad), bad
assert raises(TypeError, parse_multiplicity, None) and raises(TypeError, parse_multiplicity, 1) and raises(TypeError, parse_multiplicity, b"1") and raises(TypeError, parse_multiplicity, ["1"])
assert allows("1", 1) is True and allows("1", 0) is False and allows("1", 2) is False
assert allows("0..1", 0) is True and allows("0..1", 1) is True and allows("0..1", 2) is False
assert allows("*", 0) is True and allows("*", 1) is True and allows("*", 1000) is True
assert allows("1..*", 0) is False and allows("1..*", 1) is True and allows("1..*", 99) is True
assert allows("2..5", 1) is False and allows("2..5", 2) is True and allows("2..5", 4) is True and allows("2..5", 5) is True and allows("2..5", 6) is False
assert allows("0", 0) is True and allows("0", 1) is False and allows(" 3 ", 3) is True
assert raises(ValueError, allows, "1", -1) and raises(ValueError, allows, "*", -5)
assert raises(TypeError, allows, "1", True) and raises(TypeError, allows, "*", False) and raises(TypeError, allows, "1", 1.0) and raises(TypeError, allows, "1", "1") and raises(TypeError, allows, "1", None)
assert raises(ValueError, allows, "3..1", 2) and raises(ValueError, allows, "abc", 2) and raises(TypeError, allows, None, 2)
assert raises(ValueError, allows, "3..1", -1) and raises(ValueError, allows, "abc", True)''',
    solution=r'''def _number(part):
    if not (part.isascii() and part.isdigit()):
        raise ValueError(f"not a count: {part!r}")
    return int(part)


def parse_multiplicity(text):
    if not isinstance(text, str):
        raise TypeError("a multiplicity is a string")
    text = text.strip()
    if text == "*":
        return (0, None)
    if ".." not in text:
        count = _number(text)
        return (count, count)
    parts = text.split("..")
    if len(parts) != 2:
        raise ValueError("too many dots")
    low = _number(parts[0])
    if parts[1] == "*":
        return (low, None)
    high = _number(parts[1])
    if high < low:
        raise ValueError("the upper limit is below the lower one")
    return (low, high)


def allows(text, count):
    low, high = parse_multiplicity(text)
    if isinstance(count, bool) or not isinstance(count, int):
        raise TypeError("count must be an int")
    if count < 0:
        raise ValueError("count cannot be negative")
    return count >= low and (high is None or count <= high)''',
    explanation=r'''A multiplicity has two shapes: one number (`3` means exactly three) or a range with an optional open end (`1..*`). Everything is reduced to one pair `(low, high)` so that checking a count is a single comparison, and `*` is just `(0, None)`. The ASCII check matters because `str.isdigit()` is also true for digits of other scripts, which `int` would happily accept.

`allows` parses first, so a bad text is reported even when the count is also wrong, and it refuses `True` as a count because `bool` is a subclass of `int` and `allows("1", True)` would otherwise quietly mean `1`.''',
    hints=[
        r'''Turn every shape into a pair `(low, high)`; `*` is `(0, None)` and a single number `n` is `(n, n)`.''',
        r'''Split on `..` and insist on exactly two parts; the second part may be `*`.''',
        r'''In `allows`, compare `low <= count` and, only when `high` is not `None`, `count <= high`.''',
    ],
),
P(
    slug='uml-parse-mermaid-relation', title='UML: Parse a Mermaid Relation Line', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a parser that turns a Mermaid classDiagram relation such as A "1" --> "*" B : places into a tuple that names the source, kind, target, both multiplicities and the label.',
    related=[
        {'slug': 'uml-realization-printable', 'why': 'The dotted arrow with a hollow head.'},
        {'slug': 'uml-inheritance-vehicles', 'why': 'The solid arrow with a hollow head.'},
    ],
    statement=r'''Write `parse_relation(line)` for one line of a Mermaid class diagram. It returns a tuple

`(source, kind, target, source_card, target_card, label)`

where `source` is the class the relationship **starts from**: the child (inheritance), the implementer (realization), the whole (composition, aggregation), the one that knows or uses the other (association, dependency).

The line is `Left [ "card" ] ARROW [ "card" ] Right [ : label ]`, with at least one space between the parts. Class names are identifiers (letters, digits and `_`, not starting with a digit).

| arrow | kind | source is |
|---|---|---|
| `<\|--` | inheritance | the **right** class |
| `--\|>` | inheritance | the left class |
| `<\|..` | realization | the right class |
| `..\|>` | realization | the left class |
| `*--` | composition | the left class |
| `--*` | composition | the right class |
| `o--` | aggregation | the left class |
| `--o` | aggregation | the right class |
| `-->` | association | the left class |
| `<--` | association | the right class |
| `--` | association | the left class |
| `..>` | dependency | the left class |
| `<..` | dependency | the right class |

A quoted card next to a class belongs to **that** class, so when the source is the right class the two cards swap places in the result. A card is any non-empty text without quotes; a missing card and a missing label are `None`. The label is whatever follows the first `:` (spaces around it trimmed, and it may contain more colons). Spaces around the whole line are ignored.

Anything that does not fit raises `ValueError`; a non-`str` raises `TypeError`.

**Examples**

```python
parse_relation('Customer "1" --> "*" Order : places')
# ('Customer', 'association', 'Order', '1', '*', 'places')
parse_relation('Animal <|-- Dog')
# ('Dog', 'inheritance', 'Animal', None, None, None)
```''',
    starter=r'''def parse_relation(line):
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
assert parse_relation("Animal <|-- Dog") == ("Dog", "inheritance", "Animal", N, N, N)
assert parse_relation("Dog --|> Animal") == ("Dog", "inheritance", "Animal", N, N, N)
assert parse_relation("Printable <|.. Report") == ("Report", "realization", "Printable", N, N, N)
assert parse_relation("Report ..|> Printable") == ("Report", "realization", "Printable", N, N, N)
assert parse_relation("House *-- Room") == ("House", "composition", "Room", N, N, N)
assert parse_relation("Room --* House") == ("House", "composition", "Room", N, N, N)
assert parse_relation("Team o-- Player") == ("Team", "aggregation", "Player", N, N, N)
assert parse_relation("Player --o Team") == ("Team", "aggregation", "Player", N, N, N)
assert parse_relation("Order --> Customer") == ("Order", "association", "Customer", N, N, N)
assert parse_relation("Customer <-- Order") == ("Order", "association", "Customer", N, N, N)
assert parse_relation("Order -- Customer") == ("Order", "association", "Customer", N, N, N)
assert parse_relation("Customer -- Order") == ("Customer", "association", "Order", N, N, N)
assert parse_relation("Printer ..> Report") == ("Printer", "dependency", "Report", N, N, N)
assert parse_relation("Report <.. Printer") == ("Printer", "dependency", "Report", N, N, N)
assert parse_relation('Customer "1" --> "*" Order') == ("Customer", "association", "Order", "1", "*", N)
assert parse_relation('Order "*" <-- "1" Customer') == ("Customer", "association", "Order", "1", "*", N)
assert parse_relation('Team "1" o-- Player') == ("Team", "aggregation", "Player", "1", N, N)
assert parse_relation('Team o-- "0..*" Player') == ("Team", "aggregation", "Player", N, "0..*", N)
assert parse_relation('Player "0..*" --o Team') == ("Team", "aggregation", "Player", N, "0..*", N)
assert parse_relation('Player --o "1" Team') == ("Team", "aggregation", "Player", "1", N, N)
assert parse_relation('Order "1" *-- "1..*" Line : contains') == ("Order", "composition", "Line", "1", "1..*", "contains")
assert parse_relation('Line "1..*" --* "1" Order') == ("Order", "composition", "Line", "1", "1..*", N)
assert parse_relation("Customer --> Order : places") == ("Customer", "association", "Order", N, N, "places")
assert parse_relation("A --> B: x") == ("A", "association", "B", N, N, "x")
assert parse_relation("A --> B :x") == ("A", "association", "B", N, N, "x")
assert parse_relation("A --> B : a : b") == ("A", "association", "B", N, N, "a : b")
assert parse_relation("A --> B :   spaced out  ") == ("A", "association", "B", N, N, "spaced out")
assert parse_relation("  Order_2 --> Item3  ") == ("Order_2", "association", "Item3", N, N, N)
assert parse_relation("Node --> Node") == ("Node", "association", "Node", N, N, N)
assert parse_relation('A "0..1" -- "2..5" B') == ("A", "association", "B", "0..1", "2..5", N)
assert parse_relation('B "x y" ..> "z" A : q') == ("B", "dependency", "A", "x y", "z", "q")
assert parse_relation("_a <|.. _b") == ("_b", "realization", "_a", N, N, N)
for bad in ["", "   ", "A", "A -->", "A --> ", "A ==> B", "A <|-> B", "1A --> B", "A --> 2B", 'A "" --> B', 'A "1 --> B', "A --> B :", "A-->B", "A  B", "A --> B C", 'A "1" "2" --> B', "A --> --> B", "<|-- A B", "A <|--", "A o--o B", "A -.-> B", "A --> B : ", "A--> B", "A -->B", "A.x --> B", 'A --> "1"']:
    assert raises(ValueError, parse_relation, bad), bad
assert raises(TypeError, parse_relation, None) and raises(TypeError, parse_relation, 5) and raises(TypeError, parse_relation, b"A --> B") and raises(TypeError, parse_relation, ["A --> B"])''',
    solution=r'''import re

_ARROWS = {
    "<|--": ("inheritance", True),
    "--|>": ("inheritance", False),
    "<|..": ("realization", True),
    "..|>": ("realization", False),
    "*--": ("composition", False),
    "--*": ("composition", True),
    "o--": ("aggregation", False),
    "--o": ("aggregation", True),
    "-->": ("association", False),
    "<--": ("association", True),
    "--": ("association", False),
    "..>": ("dependency", False),
    "<..": ("dependency", True),
}
_NAME = r"[A-Za-z_][A-Za-z0-9_]*"
_CARD = r'"([^"]+)"'
_ARROW = "|".join(re.escape(arrow) for arrow in sorted(_ARROWS, key=len, reverse=True))
_LINE = re.compile(rf"^({_NAME})(?:\s+{_CARD})?\s+({_ARROW})(?:\s+{_CARD})?\s+({_NAME})(?:\s*:\s*(.+))?$")


def parse_relation(line):
    if not isinstance(line, str):
        raise TypeError("a line is a string")
    match = _LINE.match(line.strip())
    if not match:
        raise ValueError(f"not a relation: {line!r}")
    left, left_card, arrow, right_card, right, label = match.groups()
    kind, reversed_ = _ARROWS[arrow]
    if label is not None:
        label = label.strip()
    if reversed_:
        return (right, kind, left, right_card, left_card, label)
    return (left, kind, right, left_card, right_card, label)''',
    explanation=r'''Mermaid draws one arrow, but the arrow can be written from either end, so the useful question is "which class does this start from?" A table that maps each arrow to a kind and to a flag "the source is the right class" answers it without a pile of `if`s.

One regular expression reads the whole shape: a name, an optional quoted card, an arrow, another optional card and a name, then an optional label. The arrow alternatives are tried longest first, so `<|--` is never read as `<--`. A card belongs to the class it touches, which is why it must be swapped together with the classes when the arrow points the other way; forgetting that is the classic bug.''',
    hints=[
        r'''Keep a dict from each arrow text to `(kind, source_is_right)`.''',
        r'''Build one regex with optional quoted cards on either side of the arrow, and a group for the arrow.''',
        r'''When the source is the right class, return the right name first and swap the two cards too.''',
    ],
),
P(
    slug='uml-relationships-read-aloud', title='UML: Say the Relationship Out Loud', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write describe_relations, which turns relationship tuples with multiplicities into the sentences you would say when presenting a class diagram.',
    related=[
        {'slug': 'uml-multiplicity-order-lines', 'why': 'Counts turned into rules.'},
        {'slug': 'uml-library-capstone', 'why': 'A whole diagram read relation by relation.'},
    ],
    statement=r'''Reading a diagram aloud is an interview skill. Write `describe_relations(relations)` that returns one sentence per relation, in the same order.

Each relation is a tuple `(source, kind, target, source_card, target_card)`; each card is `None` or a multiplicity text such as `"1"`, `"0..1"`, `"*"`, `"1..*"`, `"2..5"` (the same notation as `"*"` = zero or more).

**A card becomes a phrase** around a class name `X`:

| card | phrase |
|---|---|
| `None` | `one X` |
| `"0"` | `no X` |
| `"1"` | `exactly one X` |
| `"3"` | `exactly 3 X` |
| `"0..1"` | `at most one X` |
| `"0..4"` | `at most 4 X` |
| `"*"` or `"0..*"` | `any number of X` |
| `"1..*"` | `at least one X` |
| `"2..*"` | `at least 2 X` |
| `"2..5"` | `between 2 and 5 X` |

**Sentences** (`S` source, `T` target; `p` = phrase of `target_card` with `T`, `q` = phrase of `source_card` with `S`):

- `inheritance`: `S is a kind of T.`
- `realization`: `S promises everything T demands.`
- `dependency`: `S uses T.`
- `association`: `Each S knows p.`, then, if `source_card` is not `None`, ` Each T is known by q.`
- `aggregation`: `Each S has p; the T can outlive the S.`, then the same second sentence with `held by`.
- `composition`: `Each S owns p; the T cannot outlive the S.`, then the second sentence with `owned by`.

Cards are validated for **every** kind, even where they are not spoken. Errors: a relation that is not a 5-tuple, an unknown kind, a name that is not an identifier, an invalid card (`ValueError`); a name or card of the wrong type (`TypeError`).

**Examples**

```python
describe_relations([("Customer", "association", "Order", "1", "*")])
# ['Each Customer knows any number of Order. Each Order is known by exactly one Customer.']
```''',
    starter=r'''def describe_relations(relations):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def say(kind, source_card, target_card):
    return describe_relations([("A", kind, "B", source_card, target_card)])[0]

assert describe_relations([]) == []
assert describe_relations([("Dog", "inheritance", "Animal", None, None)]) == ["Dog is a kind of Animal."]
assert describe_relations([("Report", "realization", "Printable", None, None)]) == ["Report promises everything Printable demands."]
assert describe_relations([("Printer", "dependency", "Report", None, None)]) == ["Printer uses Report."]
assert describe_relations([("Customer", "association", "Order", "1", "*")]) == ["Each Customer knows any number of Order. Each Order is known by exactly one Customer."]
assert describe_relations([("Order", "composition", "Line", "1", "1..*")]) == ["Each Order owns at least one Line; the Line cannot outlive the Order. Each Line is owned by exactly one Order."]
assert describe_relations([("Team", "aggregation", "Player", None, "0..*")]) == ["Each Team has any number of Player; the Player can outlive the Team."]
assert describe_relations([("Team", "aggregation", "Player", "0..1", "2..5")]) == ["Each Team has between 2 and 5 Player; the Player can outlive the Team. Each Player is held by at most one Team."]
assert describe_relations([("Car", "composition", "Engine", None, None)]) == ["Each Car owns one Engine; the Engine cannot outlive the Car."]
assert say("association", None, None) == "Each A knows one B."
assert say("association", None, "0") == "Each A knows no B."
assert say("association", None, "1") == "Each A knows exactly one B."
assert say("association", None, "3") == "Each A knows exactly 3 B."
assert say("association", None, "0..1") == "Each A knows at most one B."
assert say("association", None, "0..4") == "Each A knows at most 4 B."
assert say("association", None, "*") == "Each A knows any number of B." and say("association", None, "0..*") == "Each A knows any number of B."
assert say("association", None, "1..*") == "Each A knows at least one B."
assert say("association", None, "2..*") == "Each A knows at least 2 B."
assert say("association", None, "2..5") == "Each A knows between 2 and 5 B."
assert say("association", None, " 1 ") == "Each A knows exactly one B."
assert say("association", "2..5", None) == "Each A knows one B. Each B is known by between 2 and 5 A."
assert say("association", "*", "*") == "Each A knows any number of B. Each B is known by any number of A."
assert say("association", "0", "0..1") == "Each A knows at most one B. Each B is known by no A."
assert say("association", "3", None) == "Each A knows one B. Each B is known by exactly 3 A."
assert say("association", "1..*", None) == "Each A knows one B. Each B is known by at least one A."
assert say("association", "0..4", None) == "Each A knows one B. Each B is known by at most 4 A."
assert say("association", "2..*", None) == "Each A knows one B. Each B is known by at least 2 A."
assert say("composition", "*", "1") == "Each A owns exactly one B; the B cannot outlive the A. Each B is owned by any number of A."
assert say("aggregation", "1", "1") == "Each A has exactly one B; the B can outlive the A. Each B is held by exactly one A."
assert say("inheritance", "1", "*") == "A is a kind of B." and say("realization", "0..1", "1") == "A promises everything B demands."
assert say("dependency", "*", "*") == "A uses B."
two = describe_relations([("Dog", "inheritance", "Animal", None, None), ("Dog", "dependency", "Food", None, None)])
assert two == ["Dog is a kind of Animal.", "Dog uses Food."]
assert describe_relations(iter([("A", "dependency", "B", None, None)])) == ["A uses B."]
assert describe_relations((("A", "dependency", "B", None, None),)) == ["A uses B."]
assert raises(ValueError, describe_relations, [("A", "dependency", "B", None)]) and raises(ValueError, describe_relations, [("A", "dependency", "B", None, None, None)])
assert raises(ValueError, describe_relations, [["A", "dependency", "B", None, None]]) and raises(ValueError, describe_relations, ["A uses B"])
assert raises(ValueError, describe_relations, [("A", "uses", "B", None, None)]) and raises(ValueError, describe_relations, [("A", "Composition", "B", None, None)])
assert raises(ValueError, describe_relations, [("", "dependency", "B", None, None)]) and raises(ValueError, describe_relations, [("A", "dependency", "1B", None, None)]) and raises(ValueError, describe_relations, [("A", "dependency", "B C", None, None)])
assert raises(TypeError, describe_relations, [(5, "dependency", "B", None, None)]) and raises(TypeError, describe_relations, [("A", "dependency", None, None, None)])
assert raises(ValueError, describe_relations, [("A", "association", "B", None, "3..1")]) and raises(ValueError, describe_relations, [("A", "association", "B", "x", None)])
assert raises(ValueError, describe_relations, [("A", "inheritance", "B", None, "x")]) and raises(ValueError, describe_relations, [("A", "dependency", "B", "..", None)])
assert raises(TypeError, describe_relations, [("A", "association", "B", None, 3)]) and raises(TypeError, describe_relations, [("A", "association", "B", 1, None)])
assert raises(ValueError, describe_relations, [("A", "association", "B", None, "\u0663")]) and raises(ValueError, describe_relations, [("A", "association", "B", "1..2..3", None)])
assert raises(ValueError, describe_relations, [("A", "dependency", "B", None, None), ("A", "bad", "B", None, None)])''',
    solution=r'''_KINDS = {"inheritance", "realization", "dependency", "association", "aggregation", "composition"}
_VERBS = {"composition": ("owns", "owned"), "aggregation": ("has", "held"), "association": ("knows", "known")}


def _number(part):
    if not (part.isascii() and part.isdigit()):
        raise ValueError(f"not a count: {part!r}")
    return int(part)


def _range(card):
    card = card.strip()
    if card == "*":
        return 0, None
    if ".." not in card:
        count = _number(card)
        return count, count
    parts = card.split("..")
    if len(parts) != 2:
        raise ValueError("too many dots")
    low = _number(parts[0])
    if parts[1] == "*":
        return low, None
    high = _number(parts[1])
    if high < low:
        raise ValueError("the upper limit is below the lower one")
    return low, high


def _phrase(card, name):
    if card is None:
        return f"one {name}"
    if not isinstance(card, str):
        raise TypeError("a multiplicity is a string or None")
    low, high = _range(card)
    if low == high:
        if low == 0:
            return f"no {name}"
        if low == 1:
            return f"exactly one {name}"
        return f"exactly {low} {name}"
    if high is None:
        if low == 0:
            return f"any number of {name}"
        if low == 1:
            return f"at least one {name}"
        return f"at least {low} {name}"
    if low == 0:
        if high == 1:
            return f"at most one {name}"
        return f"at most {high} {name}"
    return f"between {low} and {high} {name}"


def describe_relations(relations):
    sentences = []
    for relation in relations:
        if not isinstance(relation, tuple) or len(relation) != 5:
            raise ValueError("a relation is (source, kind, target, source_card, target_card)")
        source, kind, target, source_card, target_card = relation
        for name in (source, target):
            if not isinstance(name, str):
                raise TypeError("class names are strings")
            if not name.isidentifier():
                raise ValueError(f"not a class name: {name!r}")
        if kind not in _KINDS:
            raise ValueError(f"unknown kind: {kind}")
        theirs = _phrase(target_card, target)
        mine = None if source_card is None else _phrase(source_card, source)
        if kind == "inheritance":
            text = f"{source} is a kind of {target}."
        elif kind == "realization":
            text = f"{source} promises everything {target} demands."
        elif kind == "dependency":
            text = f"{source} uses {target}."
        else:
            verb, passive = _VERBS[kind]
            text = f"Each {source} {verb} {theirs}"
            if kind == "composition":
                text += f"; the {target} cannot outlive the {source}"
            elif kind == "aggregation":
                text += f"; the {target} can outlive the {source}"
            text += "."
            if mine is not None:
                text += f" Each {target} is {passive} by {mine}."
        sentences.append(text)
    return sentences''',
    explanation=r'''The sentence for a relationship is a template, but the part that is easy to get wrong is the count: "at most one", "any number of" and "exactly 3" are three different promises, and an interviewer will notice if you say "many" for `0..1`. Reducing every card to `(low, high)` first and choosing the phrase from that pair keeps the wording consistent with the notation.

The second sentence reads the diagram from the other end. Association, aggregation and composition each have a number at **both** ends, and saying both is what shows you read the diagram rather than only the arrow. Cards are validated even for inheritance and dependency, because a number on those lines is a mistake in the diagram, not something to silently ignore.''',
    hints=[
        r'''Write `_phrase(card, name)` first: turn the card into `(low, high)` and choose the wording from the pair.''',
        r'''Association, aggregation and composition share one sentence shape; only the verb and the "outlive" clause differ.''',
        r'''Compute both phrases before looking at the kind, so a bad card is rejected for every kind.''',
    ],
),
]
