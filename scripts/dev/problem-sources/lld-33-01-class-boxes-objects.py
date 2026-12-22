# LLD 33.1 (Class Boxes and Objects): an ASCII class box from a spec, an object box from a live instance, and a parser for UML member lines.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-33-01-class-boxes-objects.py
LECTURE = 'lld/33-uml-class-diagram-relationships/01-class-boxes-and-objects/README.md'

PROBLEMS = [
P(
    slug='uml-ascii-class-box', title='UML: Draw a Class Box in Text', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write a function that turns a class name, its attributes and its methods into the three-compartment class box, drawn with plain characters.',
    related=[
        {'slug': 'uml-class-and-objects', 'why': 'The same box drawn in Mermaid.'},
        {'slug': 'uml-realization-printable', 'why': 'Another box to draw.'},
    ],
    statement=r'''Write `render_box(name, attributes=(), methods=())` that returns a class box as text.

Inputs:

- `name`: a valid Python identifier (`str.isidentifier()`); a non-string raises `TypeError`, a non-identifier `ValueError`.
- `attributes` and `methods`: a list or tuple of strings (else `TypeError`; a non-string inside raises `TypeError`). After `strip()` each member must be non-empty and start with one of the visibility marks `+`, `-`, `#`, `~`, else `ValueError`.

Output (lines joined with `"\n"`, no trailing newline). Let `w` be the length of the longest text among the name and all members. Each text line is `"| "`, the text padded to width `w`, and `" |"`; each border is `"+"`, `w + 2` dashes, `"+"`. The name is **centred**: the extra space (when `w - len(name)` is odd) goes on the **right**. Members are left-aligned. A compartment with no members shows one empty text line. Order: border, name, border, attributes, border, methods, border.

**Examples**

```python
print(render_box("A", ["+x"], ["+f()"]))
# +------+
# |  A   |
# +------+
# | +x   |
# +------+
# | +f() |
# +------+
```''',
    starter=r'''def render_box(name, attributes=(), methods=()):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert render_box("A", ["+x"], ["+f()"]) == "\n".join(["+------+", "|  A   |", "+------+", "| +x   |", "+------+", "| +f() |", "+------+"])
assert render_box("Account", ["-balance: int"], ["+deposit(n: int)", "+close()"]) == "\n".join([
    "+------------------+",
    "|     Account      |",
    "+------------------+",
    "| -balance: int    |",
    "+------------------+",
    "| +deposit(n: int) |",
    "| +close()         |",
    "+------------------+"])
assert render_box("Cat") == "\n".join(["+-----+", "| Cat |", "+-----+", "|     |", "+-----+", "|     |", "+-----+"])
assert render_box("Ab", [], ["+go()"]) == "\n".join(["+-------+", "|  Ab   |", "+-------+", "|       |", "+-------+", "| +go() |", "+-------+"])
assert render_box("Ab", ["+x"], ()) == "\n".join(["+----+", "| Ab |", "+----+", "| +x |", "+----+", "|    |", "+----+"])
assert render_box("Abc", ["+x"]).split("\n")[1] == "| Abc |"
assert render_box("Ab", ["+longer"]).split("\n")[1] == "|   Ab    |"
assert render_box("Abcd", ["+x"]).split("\n")[1] == "| Abcd |"
assert render_box("N", ["+abcd"]).split("\n")[1] == "|   N   |"
assert render_box("N", ["+abc"]).split("\n")[1] == "|  N   |"
assert render_box("Box", ["  -padded  ", "#p"], ["~q"]).split("\n")[3:5] == ["| -padded |", "| #p      |"]
t = render_box("T", ("+a",), ("+b", "+c"))
assert t.split("\n")[3] == "| +a |" and t.split("\n")[5:7] == ["| +b |", "| +c |"] and t.count("\n") == 7 and not t.endswith("\n")
widest = render_box("Wide", ["+x"], ["+a_much_longer_method()"])
assert {len(line) for line in widest.split("\n")} == {len("| +a_much_longer_method() |")}
for mark in "+-#~":
    assert render_box("A", [mark + "x"]).count(mark + "x") == 1 and render_box("A", [mark]).count("| " + mark + " |") == 1
for bad in ("x", "", "  ", "public x", "*x", "x+"):
    assert raises(ValueError, render_box, "A", [bad]), bad
    assert raises(ValueError, render_box, "A", (), [bad]), bad
for bad in ("", "two words", "1abc", "a-b", " A"):
    assert raises(ValueError, render_box, bad), bad
for bad in (5, None, ["A"], b"A"):
    assert raises(TypeError, render_box, bad), bad
for bad in ("+x", 5, None, {"+x"}):
    assert raises(TypeError, render_box, "A", bad), bad
    assert raises(TypeError, render_box, "A", (), bad), bad
assert raises(TypeError, render_box, "A", [5]) and raises(TypeError, render_box, "A", [None]) and raises(TypeError, render_box, "A", (), [b"+x"])''',
    solution=r'''def render_box(name, attributes=(), methods=()):
    if not isinstance(name, str):
        raise TypeError("name must be a string")
    if not name.isidentifier():
        raise ValueError("name must be an identifier")

    def clean(members):
        if not isinstance(members, (list, tuple)):
            raise TypeError("members must be a list or tuple")
        out = []
        for member in members:
            if not isinstance(member, str):
                raise TypeError("every member must be a string")
            member = member.strip()
            if not member or member[0] not in "+-#~":
                raise ValueError("a member must start with + - # or ~")
            out.append(member)
        return out

    attributes, methods = clean(attributes), clean(methods)
    width = max([len(name)] + [len(m) for m in attributes + methods])
    border = "+" + "-" * (width + 2) + "+"
    left = (width - len(name)) // 2
    title = " " * left + name + " " * (width - len(name) - left)

    def line(text):
        return "| " + text.ljust(width) + " |"

    lines = [border, line(title), border]
    lines += [line(m) for m in attributes] or [line("")]
    lines.append(border)
    lines += [line(m) for m in methods] or [line("")]
    lines.append(border)
    return "\n".join(lines)''',
    explanation=r'''A class box is just three compartments, so the function is three small steps: validate the members, work out one width for the whole box, and draw. Every line must be the **same length**, which is why the width comes from the longest text of any compartment, and why an empty compartment still draws one blank line.

Centring is the only fiddly part: `left = (width - len(name)) // 2` puts the odd extra space on the right, which is what the examples and tests rely on (do not use `str.center`, whose rule is different). Notice that `"+ "`, a visibility mark with nothing after it, is accepted as a member: only the mark is checked, as the lecture says a box shows structure and not every rule of the notation.''',
    hints=[
        r'''Validate and strip every member first, then compute one `width` for the name and all members.''',
        r'''Write a small `line(text)` helper that draws `"| " + text.ljust(width) + " |"`.''',
        r'''Centre by hand: `left = (width - len(name)) // 2`, the rest of the padding goes on the right.''',
    ],
),
P(
    slug='uml-object-box-from-instance', title='UML: Draw an Object Box From a Live Instance', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a function that reads a real object and prints its object box: name : Class, then one line of values per attribute.',
    related=[
        {'slug': 'uml-class-and-objects', 'why': 'The class box next to the object box.'},
        {'slug': 'oop-class-vs-instance-attributes', 'why': 'What belongs to the object and what to the class.'},
    ],
    statement=r'''A class diagram shows **types**; an object diagram shows **values**. Write `object_box(var, obj)` that returns the text of an object box for a live instance.

- `var` must be an identifier (`str.isidentifier()`), else `ValueError` (a non-string raises `TypeError`). `obj` must be an instance with its own attributes: an object without `__dict__`, or a class, raises `ValueError`.
- The first line is `"<var> : <ClassName>"`.
- Then one line per instance attribute (the instance's own `__dict__`, **not** class attributes): `"+<name> = <value>"` for a public name. A name that starts with `_` is private and shown as `"-<name without its leading underscores> = <value>"`.
- Public attributes come first, sorted by name; then private ones, sorted by their **shown** name.
- `<value>` is `repr(value)`; if that is longer than 30 characters, keep its first 27 characters and add `...`.
- Lines are joined with `"\n"`, no trailing newline.

**Examples**

```python
class Account:
    bank = "Acme"
    def __init__(self, owner, balance):
        self.owner, self._balance = owner, balance
print(object_box("acct1", Account("ann", 10)))
# acct1 : Account
# +owner = 'ann'
# -balance = 10
```''',
    starter=r'''def object_box(var, obj):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Account:
    bank = "Acme"
    def __init__(self, owner, balance):
        self.owner, self._balance = owner, balance
assert object_box("acct1", Account("ann", 10)) == "acct1 : Account\n+owner = 'ann'\n-balance = 10"
assert "bank" not in object_box("a", Account("x", 1))
class Empty:
    pass
assert object_box("e", Empty()) == "e : Empty"
class Mixed:
    def __init__(self):
        self.zeta = 1
        self.alpha = 2
        self._mid = 3
        self.__dunder = 4
        self._b = 5
        self.beta = 6
assert object_box("m", Mixed()) == "m : Mixed\n+alpha = 2\n+beta = 6\n+zeta = 1\n-Mixed__dunder = 4\n-b = 5\n-mid = 3"
class Values:
    def __init__(self):
        self.text = "hi"
        self.items = [1, 2]
        self.nothing = None
        self.flag = True
        self.number = 2.5
assert object_box("v", Values()) == "v : Values\n+flag = True\n+items = [1, 2]\n+nothing = None\n+number = 2.5\n+text = 'hi'"
class Priv:
    def __init__(self):
        setattr(self, "__z", 1)
        self._b = 2
        self.c = 3
assert object_box("p", Priv()) == "p : Priv\n+c = 3\n-b = 2\n-z = 1"
class Long:
    def __init__(self):
        self.a = "x" * 40
        self.b = "y" * 28
        self.c = "z" * 27
        self.d = list(range(30))
lines = object_box("l", Long()).split("\n")
assert lines[1] == "+a = " + repr("x" * 40)[:27] + "..." and len(lines[1]) == 5 + 30
assert lines[2] == "+b = " + repr("y" * 28) and lines[3] == "+c = " + repr("z" * 27)
assert repr("y" * 28) == "'" + "y" * 28 + "'" and len(repr("y" * 28)) == 30
assert lines[4] == "+d = " + repr(list(range(30)))[:27] + "..."
class Exact:
    def __init__(self):
        self.s = "q" * 28
        self.t = "q" * 29
exact = object_box("x", Exact()).split("\n")
assert exact[1] == "+s = '" + "q" * 28 + "'" and exact[2] == "+t = '" + "q" * 26 + "..." and len(repr("q" * 28)) == 30 and len(repr("q" * 29)) == 31
a, b = Account("ann", 1), Account("bob", 2)
b.nickname = "bobby"
assert object_box("a", a) == "a : Account\n+owner = 'ann'\n-balance = 1" and "nickname" in object_box("b", b)
assert object_box("p", Account("ann", 10)).startswith("p : Account") and object_box("_x1", Empty()) == "_x1 : Empty"
class Sub(Account):
    pass
assert object_box("s", Sub("z", 0)) == "s : Sub\n+owner = 'z'\n-balance = 0"
for bad in ("", "two words", "1abc", "a-b", " a"):
    assert raises(ValueError, object_box, bad, Empty()), bad
for bad in (5, None, ["a"]):
    assert raises(TypeError, object_box, bad, Empty()), bad
for bad in (5, "text", None, [1], (1, 2), 2.5, True):
    assert raises(ValueError, object_box, "o", bad), bad
assert raises(ValueError, object_box, "o", Account) and raises(ValueError, object_box, "o", Empty) and raises(ValueError, object_box, "o", len)''',
    solution=r'''def object_box(var, obj):
    if not isinstance(var, str):
        raise TypeError("var must be a string")
    if not var.isidentifier():
        raise ValueError("var must be an identifier")
    if isinstance(obj, type) or not hasattr(obj, "__dict__") or not isinstance(vars(obj), dict):
        raise ValueError("obj must be an instance with attributes")

    def short(value):
        text = repr(value)
        return text if len(text) <= 30 else text[:27] + "..."

    public = sorted((name, value) for name, value in vars(obj).items() if not name.startswith("_"))
    private = sorted((name.lstrip("_"), value) for name, value in vars(obj).items() if name.startswith("_"))
    lines = [f"{var} : {type(obj).__name__}"]
    lines += [f"+{name} = {short(value)}" for name, value in public]
    lines += [f"-{name} = {short(value)}" for name, value in private]
    return "\n".join(lines)''',
    explanation=r'''An object box answers a different question from a class box: not "what can an `Account` have?" but "what does *this* account hold right now?". So the function reads `vars(obj)`, the instance's own dictionary, and never the class: `bank = "Acme"` is shared by every account and does not belong in any one object's box.

Sorting public and private names separately keeps the box stable (dictionary order is the order the attributes were assigned, which can differ between two objects of the same class). The 30-character cut is applied to `repr`, so a long string or list cannot make one line wider than the rest.''',
    hints=[
        r'''Use `vars(obj)`: it holds the instance attributes only.''',
        r'''Split names into public and private, strip the leading underscores of the private ones, then sort each group.''',
        r'''Cut `repr(value)` after 27 characters and add `...` only when it is longer than 30.''',
    ],
),
P(
    slug='uml-parse-member-line', title='UML: Parse an Attribute or Method Line', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a parser for the lines inside a class box, such as -balance: int and +deposit(amount: int): bool, that returns kind, visibility, name, types and parameters.',
    related=[
        {'slug': 'uml-class-and-objects', 'why': 'The members this parser reads.'},
        {'slug': 'uml-choose-the-relationship', 'why': 'The next step: reading the lines between boxes.'},
    ],
    statement=r'''Write `parse_member(text)` for one line inside a class box.

- Surrounding whitespace is ignored. The first character is the visibility: `+` `public`, `-` `private`, `#` `protected`, `~` `package`. Anything else (or an empty line) raises `ValueError`. A non-string raises `TypeError`.
- After it comes either an **attribute** `name` or `name: type`, or a **method** `name(parameters)` optionally followed by `: return_type`. Names are identifiers (letters, digits, `_`, not starting with a digit); spaces around `:`, `(`, `)` and `,` are allowed.
- An attribute returns `{"kind": "attribute", "visibility": v, "name": n, "type": t}` where `t` is the type text or `None`.
- A method returns `{"kind": "method", "visibility": v, "name": n, "params": [...], "returns": r}`. `params` is a list of `(name, type_or_None)` pairs in order; `returns` is the return type text or `None`.
- Parameters are separated by commas **at the top level**: commas inside `[...]`, `(...)` or `{...}` belong to the type (`dict[str, int]`). An empty parameter list gives `[]`.
- A repeated parameter name, an empty parameter (`(a,,b)` or `(a,)`), an invalid name, an empty type after `:`, or text that fits neither form raises `ValueError`.

**Examples**

```python
parse_member("+deposit(amount: int): bool")
# {'kind': 'method', 'visibility': 'public', 'name': 'deposit', 'params': [('amount', 'int')], 'returns': 'bool'}
parse_member("-balance: int")
# {'kind': 'attribute', 'visibility': 'private', 'name': 'balance', 'type': 'int'}
```''',
    starter=r'''def parse_member(text):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert parse_member("-balance: int") == {"kind": "attribute", "visibility": "private", "name": "balance", "type": "int"}
assert parse_member("+deposit(amount: int): bool") == {"kind": "method", "visibility": "public", "name": "deposit", "params": [("amount", "int")], "returns": "bool"}
assert parse_member("#id") == {"kind": "attribute", "visibility": "protected", "name": "id", "type": None}
assert parse_member("~helper()") == {"kind": "method", "visibility": "package", "name": "helper", "params": [], "returns": None}
assert parse_member("  +  total  :  float  ") == {"kind": "attribute", "visibility": "public", "name": "total", "type": "float"}
assert parse_member("+close ( ) : None") == {"kind": "method", "visibility": "public", "name": "close", "params": [], "returns": "None"}
assert parse_member("+move(x, y: int, z)") == {"kind": "method", "visibility": "public", "name": "move", "params": [("x", None), ("y", "int"), ("z", None)], "returns": None}
assert parse_member("+f( a : int , b : str ) : bool")["params"] == [("a", "int"), ("b", "str")]
assert parse_member("+merge(items: dict[str, int], n: int): list[tuple[int, int]]") == {"kind": "method", "visibility": "public", "name": "merge", "params": [("items", "dict[str, int]"), ("n", "int")], "returns": "list[tuple[int, int]]"}
assert parse_member("+f(cb: Callable[[int, str], bool], x)")["params"] == [("cb", "Callable[[int, str], bool]"), ("x", None)]
assert parse_member("-pairs: dict[str, list[int]]")["type"] == "dict[str, list[int]]"
assert parse_member("+f(t: (int, str))")["params"] == [("t", "(int, str)")]
assert parse_member("+_private_name1: int")["name"] == "_private_name1" and parse_member("-x1y2")["name"] == "x1y2"
assert parse_member("+f(a)")["returns"] is None and parse_member("+f(a): int")["returns"] == "int"
assert parse_member("+f(a): int") == parse_member("+f(a):int") == parse_member(" +f( a ) : int ")
assert parse_member("+x: Optional[int]")["type"] == "Optional[int]" and parse_member("+x: a b")["type"] == "a b"
for mark, word in (("+", "public"), ("-", "private"), ("#", "protected"), ("~", "package")):
    assert parse_member(mark + "x")["visibility"] == word and parse_member(mark + "x()")["visibility"] == word
for bad in ("", "   ", "x", "balance: int", "*x", "public x", "+", "+  ", "++x", "+1x", "+x y", "+x-y", "+x: ", "+x:", "+f(", "+f)", "+f(a", "+f(a)b", "+f(a): ", "+f(a):", "+f(1a)", "+f(a b)", "+f(a: )", "+f(a,,b)", "+f(a,)", "+f(,a)", "+f(a, a)", "+f(a: int, a: str)", "+f(a: int)) : int", "+(a)", "+f()()", "+x: list[int", "+x: int]", "+f(a: list[int)", "+f(a): list[int", "+f(a): int)", "+f(a: (int)", "+x: )(", "+f(a: )(): int"):
    assert raises(ValueError, parse_member, bad), bad
for bad in (5, None, ["+x"], b"+x"):
    assert raises(TypeError, parse_member, bad), bad''',
    solution=r'''import re

_VISIBILITY = {"+": "public", "-": "private", "#": "protected", "~": "package"}
_NAME = r"[A-Za-z_][A-Za-z0-9_]*"


def _split_top_level(text):
    parts, depth, current = [], 0, ""
    for ch in text:
        if ch in "([{":
            depth += 1
        elif ch in ")]}":
            depth -= 1
        if ch == "," and depth == 0:
            parts.append(current)
            current = ""
        else:
            current += ch
    parts.append(current)
    return parts


def _balanced(text):
    depth = 0
    for ch in text:
        if ch in "([{":
            depth += 1
        elif ch in ")]}":
            depth -= 1
            if depth < 0:
                return False
    return depth == 0


def parse_member(text):
    if not isinstance(text, str):
        raise TypeError("text must be a string")
    text = text.strip()
    if not text or text[0] not in _VISIBILITY:
        raise ValueError("a member starts with + - # or ~")
    visibility = _VISIBILITY[text[0]]
    rest = text[1:].strip()
    method = re.fullmatch(r"(" + _NAME + r")\s*\((.*)\)\s*(?::\s*(\S.*))?", rest)
    if method:
        name, inside, returns = method.groups()
        if not _balanced(inside) or (returns is not None and not _balanced(returns)):
            raise ValueError("unbalanced brackets")
        params = []
        if inside.strip():
            for part in _split_top_level(inside):
                found = re.fullmatch(r"\s*(" + _NAME + r")\s*(?::\s*(\S.*?))?\s*", part)
                if not found:
                    raise ValueError("bad parameter: " + part.strip())
                params.append((found.group(1), found.group(2)))
        names = [p[0] for p in params]
        if len(set(names)) != len(names):
            raise ValueError("a parameter name is repeated")
        return {"kind": "method", "visibility": visibility, "name": name, "params": params, "returns": returns}
    attribute = re.fullmatch(r"(" + _NAME + r")\s*(?::\s*(\S.*))?", rest)
    if attribute:
        if attribute.group(2) is not None and not _balanced(attribute.group(2)):
            raise ValueError("unbalanced brackets")
        return {"kind": "attribute", "visibility": visibility, "name": attribute.group(1), "type": attribute.group(2)}
    raise ValueError("not an attribute or a method")''',
    explanation=r'''The lines in a class box are a tiny language, and the parser is two regular expressions plus one careful loop. A method is tried first because an attribute pattern would stop at the `(`; the method pattern captures everything between the **first** `(` and the **last** `)` before an optional `: return`, and `_split_top_level` then splits that text on commas that are not inside brackets, so `dict[str, int]` stays one type.

Validation is the other half of the job: an empty parameter (`a,,b`), a repeated name, or a missing type after `:` are all errors rather than guesses. A parser that accepts everything produces a diagram nobody can trust.''',
    hints=[
        r'''Try the method form first: `name ( ... )` with an optional `: return_type`.''',
        r'''Split the text inside the parentheses on commas at bracket depth 0 only.''',
        r'''Reject empty parts, bad names, empty types after `:` and repeated parameter names with `ValueError`.''',
    ],
),
]
