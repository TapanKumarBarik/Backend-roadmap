# LLD 31.2 (Diamond, Mixins and C# Inheritance): a checker for C#-style declarations, an abstract base written by hand, and fields collected across a diamond.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-31-02-diamond-mixins-csharp.py
LECTURE = 'lld/31-oop-pillar-3-inheritance/02-diamond-mixins-and-csharp-inheritance/README.md'

PROBLEMS = [
P(
    slug='inheritance-csharp-declaration-checker', title='Inheritance: Check C#-Style Declarations', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a checker for the C# rules: one base class, any number of interfaces, base class first, no sealed parents and no cycles.',
    related=[
        {'slug': 'oop-multiple-inheritance-mro', 'why': 'The Python side of the same question: several parents.'},
        {'slug': 'uml-realization-printable', 'why': 'Interfaces are realised, classes are inherited.'},
    ],
    statement=r'''Write `check_declarations(decls)` that checks a set of type declarations against the C# inheritance rules and returns a **sorted list of unique error strings** (empty when everything is fine).

`decls` is a dict `{name: spec}`; a `spec` is a dict with:

- `"kind"`: `"class"` or `"interface"` (anything else: raise `ValueError`);
- `"parents"` (optional, default `[]`): the names after the colon, in order, like `class D : B, I`;
- `"sealed"` (optional, default `False`): only meaningful for classes.

Errors, exactly as written (`n` is the declaring type, `p` a parent):

- `"n: unknown type p"`: `p` is not in `decls`.
- `"n: p is listed twice"`: the same name appears twice in `parents` (report it once, then ignore the repeat).
- `"n: more than one base class (a, b)"`: a **class** lists more than one **class** parent; the names are joined with `", "` in the order given.
- `"n: base class p must be listed first"`: a class has exactly one class parent and it is not the first name.
- `"n: cannot inherit from sealed class p"`: `p` is a sealed class (for any `n`).
- `"n: an interface cannot inherit from class p"`: `n` is an interface and `p` a class.
- `"n: inheritance cycle"`: `n` can reach itself through its parents.

If `decls` is not a dict raise `TypeError`.

**Examples**

```python
check_declarations({"A": {"kind": "class"}, "B": {"kind": "class", "parents": ["A", "A"]}})
# ['B: A is listed twice']
```''',
    starter=r'''def check_declarations(decls):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def C(*parents, sealed=False):
    return {"kind": "class", "parents": list(parents), "sealed": sealed}

def I(*parents):
    return {"kind": "interface", "parents": list(parents)}

assert check_declarations({}) == []
assert check_declarations({"Animal": C(), "Dog": C("Animal"), "Pet": I(), "Puppy": C("Dog", "Pet")}) == []
assert check_declarations({"A": {"kind": "class"}, "B": {"kind": "interface"}}) == []
assert check_declarations({"A": C(), "B": C("A", "A")}) == ["B: A is listed twice"]
assert check_declarations({"A": C("Ghost")}) == ["A: unknown type Ghost"]
assert check_declarations({"A": C(), "B": C(), "D": C("B", "A")}) == ["D: more than one base class (B, A)"]
assert check_declarations({"A": C(), "B": C(), "C2": C(), "D": C("C2", "A", "B")}) == ["D: more than one base class (C2, A, B)"]
assert check_declarations({"A": C(), "I1": I(), "D": C("I1", "A")}) == ["D: base class A must be listed first"]
assert check_declarations({"A": C(), "I1": I(), "I2": I(), "D": C("A", "I1", "I2")}) == []
assert check_declarations({"S": C(sealed=True), "T": C("S")}) == ["T: cannot inherit from sealed class S"]
assert check_declarations({"S": C(sealed=True), "T": C(), "U": C("T")}) == []
assert check_declarations({"K": C(), "Q": I("K")}) == ["Q: an interface cannot inherit from class K"]
assert check_declarations({"I1": I(), "I2": I("I1")}) == []
assert check_declarations({"A": C("B"), "B": C("A")}) == ["A: inheritance cycle", "B: inheritance cycle"]
assert check_declarations({"A": C("A")}) == ["A: inheritance cycle"]
assert check_declarations({"I1": I("I2", "I3"), "I2": I(), "I3": I("I1")}) == ["I1: inheritance cycle", "I3: inheritance cycle"]
assert check_declarations({"A": C("B"), "B": C("C2"), "C2": C("A"), "Z": C("A")}) == ["A: inheritance cycle", "B: inheritance cycle", "C2: inheritance cycle"]
assert check_declarations({"A": C(), "B": C(), "D": C("B", "B", "A")}) == ["D: B is listed twice", "D: more than one base class (B, A)"]
messy = {"S": C(sealed=True), "I1": I(), "X": C("I1", "S", "Nope")}
assert check_declarations(messy) == ["X: base class S must be listed first", "X: cannot inherit from sealed class S", "X: unknown type Nope"]
assert check_declarations({"S": C(sealed=True), "J": I("S")}) == ["J: an interface cannot inherit from class S", "J: cannot inherit from sealed class S"]
assert check_declarations({"A": C(), "B": C(), "J": I("A", "B")}) == ["J: an interface cannot inherit from class A", "J: an interface cannot inherit from class B", "J: more than one base class (A, B)"]
assert raises(ValueError, check_declarations, {"A": {"kind": "struct"}}) and raises(ValueError, check_declarations, {"A": {}})
assert raises(TypeError, check_declarations, []) and raises(TypeError, check_declarations, None)''',
    solution=r'''def check_declarations(decls):
    if not isinstance(decls, dict):
        raise TypeError("decls must be a dict")
    for name, spec in decls.items():
        if spec.get("kind") not in ("class", "interface"):
            raise ValueError(f"{name}: kind must be class or interface")

    def reaches(start, target):
        stack = [p for p in decls[start].get("parents", []) if p in decls]
        seen = set()
        while stack:
            current = stack.pop()
            if current == target:
                return True
            if current in seen:
                continue
            seen.add(current)
            stack.extend(p for p in decls[current].get("parents", []) if p in decls)
        return False

    errors = set()
    for name, spec in decls.items():
        parents = spec.get("parents", [])
        seen = set()
        classes = []
        for p in parents:
            if p in seen:
                errors.add(f"{name}: {p} is listed twice")
                continue
            seen.add(p)
            if p not in decls:
                errors.add(f"{name}: unknown type {p}")
                continue
            target = decls[p]
            if target["kind"] == "class":
                classes.append(p)
                if spec["kind"] == "interface":
                    errors.add(f"{name}: an interface cannot inherit from class {p}")
                if target.get("sealed"):
                    errors.add(f"{name}: cannot inherit from sealed class {p}")
        if len(classes) > 1:
            errors.add(f"{name}: more than one base class ({', '.join(classes)})")
        elif classes and parents[0] != classes[0]:
            errors.add(f"{name}: base class {classes[0]} must be listed first")
        if reaches(name, name):
            errors.add(f"{name}: inheritance cycle")
    return sorted(errors)''',
    explanation=r'''C# allows one base class and any number of interfaces; Python allows several classes. The checker is a small list of rules over a declaration table, and most of the work is deciding what each rule looks at: the **class** parents only (to count them and to find the first one), every parent (for unknown and repeated names), and the **ancestors** (for cycles).

A repeated parent is reported once and then skipped, so it is not counted twice as a base class. The cycle test walks parents with a `seen` set, so a cycle that does not include `n` (as when `Z` inherits from the loop `A, B, C2`) cannot hang the checker and `Z` itself is not reported.''',
    hints=[
        r'''Loop over each declaration's parents once, building a list of the class parents.''',
        r'''Only report "listed first" when there is exactly one class parent and `parents[0]` is not it.''',
        r'''For a cycle, walk the parents of `n` with a `seen` set and see if you come back to `n`.''',
    ],
),
P(
    slug='inheritance-abstract-base-by-hand', title='Inheritance: Write an Abstract Base Class by Hand', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write an @abstract marker and a base class that refuses to be instantiated until every abstract method has been replaced, honouring the lookup order of mixins.',
    related=[
        {'slug': 'oop-abstract-report', 'why': 'An abstract class with finished code and holes.'},
        {'slug': 'abstract-channel-template', 'why': 'An abstract base that owns shared state.'},
    ],
    statement=r'''Python's `abc` module does this for you; write the idea yourself.

- `abstract(fn)`: a decorator that marks a function as abstract (set an attribute on it) and returns **the same function**.
- `missing(cls)`: for a class, return the **sorted** list of names whose **first definition in the MRO is abstract**. A name is only abstract if the version that would actually run is marked, so a concrete override (or a mixin earlier in the MRO) fills the hole. A non-class raises `TypeError`.
- `Abstract`: a base class whose `__new__` raises `TypeError("cannot create <Class>: missing a, b")` when `missing(cls)` is not empty (names sorted, joined with `", "`); otherwise it creates the object normally and passes arguments to `__init__`.

**Examples**

```python
class Shape(Abstract):
    @abstract
    def area(self): ...
class Square(Shape):
    def area(self): return 4
missing(Shape)     # ['area']
Shape()            # TypeError: cannot create Shape: missing area
Square().area()    # 4
```''',
    starter=r'''def abstract(fn):
    ...


def missing(cls):
    ...


class Abstract:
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
    except TypeError as error:
        return str(error)
    return None

def f(self):
    return 1
assert abstract(f) is f
class Shape(Abstract):
    @abstract
    def area(self): ...
    @abstract
    def name(self): ...
    def describe(self):
        return self.name() + ":" + str(self.area())
class Half(Shape):
    def area(self):
        return 4
class Square(Half):
    def name(self):
        return "square"
    def __init__(self, side=2):
        self.side = side
assert missing(Shape) == ["area", "name"]
assert missing(Half) == ["name"]
assert missing(Square) == []
assert missing(object) == [] and missing(int) == []
assert text_of(Shape) == "cannot create Shape: missing area, name"
assert text_of(Half) == "cannot create Half: missing name"
sq = Square(7)
assert sq.side == 7 and sq.describe() == "square:4"
assert isinstance(sq, Shape) and Square().side == 2
class Plain(Abstract):
    pass
assert missing(Plain) == [] and isinstance(Plain(), Plain)
class Saves:
    def save(self):
        return "saved"
class Repo(Abstract):
    @abstract
    def save(self): ...
    @abstract
    def load(self): ...
class Memory(Saves, Repo):
    def load(self):
        return "loaded"
class Wrong(Repo, Saves):
    def load(self):
        return "loaded"
assert missing(Memory) == [] and Memory().save() == "saved"
assert missing(Wrong) == ["save"]
assert text_of(Wrong) == "cannot create Wrong: missing save"
class Again(Memory):
    @abstract
    def load(self): ...
assert missing(Again) == ["load"] and raises(TypeError, Again)
class Many(Abstract):
    @abstract
    def zeta(self): ...
    @abstract
    def echo(self): ...
    @abstract
    def alpha(self): ...
    @abstract
    def mike(self): ...
    @abstract
    def bravo(self): ...
    @abstract
    def yankee(self): ...
assert missing(Many) == ["alpha", "bravo", "echo", "mike", "yankee", "zeta"]
assert text_of(Many) == "cannot create Many: missing alpha, bravo, echo, mike, yankee, zeta"
class Value(Abstract):
    kind = 3
    @abstract
    def go(self): ...
class Ok(Value):
    go = lambda self: 1
assert missing(Ok) == [] and Ok().go() == 1
assert raises(TypeError, missing, Square()) and raises(TypeError, missing, "Shape") and raises(TypeError, missing, None)''',
    solution=r'''def abstract(fn):
    fn.__is_abstract__ = True
    return fn


def missing(cls):
    if not isinstance(cls, type):
        raise TypeError("cls must be a class")
    names = set()
    for klass in cls.__mro__:
        names.update(vars(klass))
    todo = []
    for name in sorted(names):
        for klass in cls.__mro__:
            if name in vars(klass):
                if getattr(vars(klass)[name], "__is_abstract__", False):
                    todo.append(name)
                break
    return todo


class Abstract:
    def __new__(cls, *args, **kwargs):
        todo = missing(cls)
        if todo:
            raise TypeError(f"cannot create {cls.__name__}: missing " + ", ".join(todo))
        return super().__new__(cls)''',
    explanation=r'''The rule "first definition in the MRO decides" is the whole lesson. For each name you walk `cls.__mro__` and stop at the first class that defines it: if that version is marked abstract the name is missing, otherwise it is fine, even if a later class also has an abstract version. That is why `Memory(Saves, Repo)` is complete (the mixin comes first) while `Wrong(Repo, Saves)` is not (the abstract `save` comes first).

`Abstract.__new__` runs before `__init__`, so a class with holes never gets as far as having state. Calling `super().__new__(cls)` without the extra arguments is deliberate: `object.__new__` refuses them, and they still reach `__init__` normally.''',
    hints=[
        r'''Gather every name defined anywhere in the MRO, then for each name find the **first** class that defines it.''',
        r'''Test the marker on `vars(klass)[name]`, with `getattr(..., False)` for names that are not functions.''',
        r'''In `__new__`, call `super().__new__(cls)` without `*args`.''',
    ],
),
P(
    slug='inheritance-fields-across-the-diamond', title='Inheritance: Collect Fields Across a Diamond', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a mixin that gathers the FIELDS every class in a diamond declares, parents first, each field once, and tells you which class declared it.',
    related=[
        {'slug': 'diamond-c3-linearization', 'why': 'The order your mixin walks.'},
        {'slug': 'mixin-save-pipeline', 'why': 'More mixins, and why their order matters.'},
    ],
    statement=r'''Write `FieldsMixin` with two class methods. Each class may define its **own** `FIELDS`: a tuple or list of non-empty strings (a class that does not define one contributes nothing; do not use an inherited one twice).

- `all_fields()`: a **tuple** of every field, walking the MRO **base-first** (that is `reversed(cls.__mro__)`), with a field kept only the **first** time it is seen.
- `declared_in(field)`: the `__name__` of the first class (base-first) that declares `field`; raise `KeyError(field)` if no class does.

Validation, when a method is called: a `FIELDS` that is not a tuple or list raises `TypeError`; an entry that is not a non-empty string raises `ValueError`.

**Examples**

```python
class A(FieldsMixin): FIELDS = ("id",)
class B(A): FIELDS = ("name",)
B.all_fields()          # ('id', 'name')
B.declared_in("id")     # 'A'
```''',
    starter=r'''class FieldsMixin:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class A(FieldsMixin):
    FIELDS = ("id",)
class B(A):
    FIELDS = ("name",)
class C(A):
    FIELDS = ["email", "id"]
class D(B, C):
    FIELDS = ("age",)
assert A.all_fields() == ("id",)
assert B.all_fields() == ("id", "name")
assert D.all_fields() == ("id", "email", "name", "age")
assert isinstance(D.all_fields(), tuple)
assert D.declared_in("id") == "A" and D.declared_in("email") == "C" and D.declared_in("name") == "B" and D.declared_in("age") == "D"
assert C.declared_in("id") == "A"
class Plain(D):
    pass
assert Plain.all_fields() == D.all_fields() and Plain.declared_in("age") == "D"
class Empty(FieldsMixin):
    pass
assert Empty.all_fields() == () and FieldsMixin.all_fields() == ()
class Late(FieldsMixin):
    FIELDS = ("z",)
class Base:
    FIELDS = ("not-used",)
class Mixed(Late, Base):
    FIELDS = ("a",)
assert Mixed.all_fields() == ("not-used", "z", "a")
assert Mixed.declared_in("not-used") == "Base"
x = D()
assert x.all_fields() == D.all_fields()
assert raises(KeyError, D.declared_in, "nope") and raises(KeyError, Empty.declared_in, "id")
class Bad1(FieldsMixin):
    FIELDS = "id"
class Bad2(FieldsMixin):
    FIELDS = ("id", "")
class Bad3(FieldsMixin):
    FIELDS = ("id", 5)
class Bad4(Bad3):
    pass
assert raises(TypeError, Bad1.all_fields) and raises(ValueError, Bad2.all_fields) and raises(ValueError, Bad3.all_fields) and raises(ValueError, Bad4.all_fields)
assert raises(TypeError, Bad1.declared_in, "id") and raises(ValueError, Bad2.declared_in, "id")''',
    solution=r'''class FieldsMixin:
    @classmethod
    def _declared(cls):
        pairs = []
        for klass in reversed(cls.__mro__):
            if "FIELDS" not in vars(klass):
                continue
            fields = vars(klass)["FIELDS"]
            if not isinstance(fields, (tuple, list)):
                raise TypeError("FIELDS must be a tuple or list")
            for field in fields:
                if type(field) is not str or not field:
                    raise ValueError("every field must be a non-empty string")
                pairs.append((field, klass.__name__))
        return pairs

    @classmethod
    def all_fields(cls):
        seen = []
        for field, _ in cls._declared():
            if field not in seen:
                seen.append(field)
        return tuple(seen)

    @classmethod
    def declared_in(cls, field):
        for name, owner in cls._declared():
            if name == field:
                return owner
        raise KeyError(field)''',
    explanation=r'''Walking `reversed(cls.__mro__)` puts the parents first and the class itself last, and in a diamond the shared grandparent `A` appears **once**, so its fields come out once and first. Reading `vars(klass)` (not `klass.FIELDS`) is what stops a subclass without its own `FIELDS` from repeating its parent's.

Keeping `(field, owner)` pairs lets both methods share one walk: `all_fields` keeps the first sight of each name and `declared_in` returns the first owner. Validation sits in the walk too, so a bad `FIELDS` anywhere in the MRO is found.''',
    hints=[
        r'''Walk `reversed(cls.__mro__)` and read only `vars(klass)["FIELDS"]`.''',
        r'''Make one helper that returns `(field, class name)` pairs and build both methods on it.''',
        r'''Check the type of `FIELDS` and of each entry inside that helper.''',
    ],
),
]
