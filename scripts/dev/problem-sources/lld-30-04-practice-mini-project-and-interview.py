# LLD 30.4 (Pluggable exporter and interview Q&A): the exporter mini project with a template method, a registry that adds formats without editing the caller, and a small linter that finds a leaky contract.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-30-04-practice-mini-project-and-interview.py
LECTURE = 'lld/30-oop-pillar-2-abstraction/04-practice-mini-project-and-interview/README.md'

PROBLEMS = [
P(
    slug='abs-exporter-template', title='Mini-Project: A Pluggable Exporter With a Template Method', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='The lesson\'s mini project: an abstract Exporter whose export() fixes the layout, three formats that fill in the steps, and save_report() that works with any exporter and any store.',
    related=[
        {'slug': 'lld-report-template', 'why': 'A template method for building a report.'},
        {'slug': 'abstract-evolving-exporter', 'why': 'Adding a format to an exporter without touching callers.'},
    ],
    statement=r'''Write the abstract class `Exporter` (with `ABC`), three formats, and the function `save_report`.

`Exporter` has an abstract property `extension`, an abstract method `header(records)` (returns text, or `""` for no header line) and an abstract method `row(record)`. Its concrete **template method** `export(records)`:

1. Checks the input: `records` must be a `list` (else `TypeError`) and not empty (else `ValueError`); every record must be a `dict` (else `TypeError`) with non-blank `str` keys (else `ValueError`) and **the same keys in the same order** as the first record (else `ValueError`).
2. Builds the lines: the `header(records)` text if it is not empty, then `row(record)` for each record in order.
3. Returns the lines joined with `"\n"` plus a final `"\n"`.

`Exporter()` cannot be created, and neither can a subclass missing a step (`TypeError`).

The formats (each turns `None` into an empty cell and every other value with `str`, except where noted):

- `CsvExporter`, extension `"csv"`: the header is the keys joined by `,`; a row is the values joined by `,`. A field that contains a comma, a double quote or a newline is wrapped in double quotes, with each inner quote doubled. (Keys follow the same rule.)
- `MarkdownTableExporter`, extension `"md"`: the header is two lines, `| a | b |` and `| --- | --- |`; a row is `| 1 | 2 |`. In a cell, `|` becomes `\|` and a newline becomes a space.
- `JsonLinesExporter`, extension `"jsonl"`: no header; a row is the record as compact JSON (`json.dumps(record, separators=(",", ":"), ensure_ascii=False)`).

`save_report(exporter, store, name, records)`: `exporter` must be an `Exporter` and `store` must have a callable `save` (else `TypeError`); `name` must match letters, digits, `_` and `-` only (else `ValueError`). It calls `exporter.export(records)` **first** (so a bad input saves nothing), then `store.save(name + "." + exporter.extension, text_as_utf8_bytes)` and returns what `store.save` returned.

**Examples**

```python
CsvExporter().export([{"name": "Ana", "score": 90}])    # 'name,score\nAna,90\n'
```''',
    starter=r'''from abc import ABC, abstractmethod
import json


class Exporter(ABC):
    ...


class CsvExporter(Exporter):
    ...


class MarkdownTableExporter(Exporter):
    ...


class JsonLinesExporter(Exporter):
    ...


def save_report(exporter, store, name, records):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert raises(TypeError, Exporter)
class NoRow(Exporter):
    extension = "x"
    def header(self, records): return ""
class NoExt(Exporter):
    def header(self, records): return ""
    def row(self, record): return ""
class NoHeader(Exporter):
    @property
    def extension(self): return "x"
    def row(self, record): return ""
assert raises(TypeError, NoRow) and raises(TypeError, NoExt) and raises(TypeError, NoHeader)

people = [{"name": "Ana", "score": 90}, {"name": "Raj", "score": 85}]
csv_ = CsvExporter()
assert csv_.extension == "csv" and csv_.export(people) == "name,score\nAna,90\nRaj,85\n"
assert csv_.export([{"a": None, "b": 2.5, "c": True}]) == "a,b,c\n,2.5,True\n"
assert csv_.export([{"a": 0, "b": False, "c": "", "d": 0.0}]) == "a,b,c,d\n0,False,,0.0\n"
assert csv_.export([{"t": 'say "hi", ok', "u": "line\none", "v": "plain"}]) == 't,u,v\n"say ""hi"", ok","line\none",plain\n'
assert csv_.export([{"a,b": 1, 'c"d': 2}]) == '"a,b","c""d"\n1,2\n'
md = MarkdownTableExporter()
assert md.extension == "md" and md.export(people) == "| name | score |\n| --- | --- |\n| Ana | 90 |\n| Raj | 85 |\n"
assert md.export([{"a": "x|y", "b": "l1\nl2", "c": None}]) == "| a | b | c |\n| --- | --- | --- |\n| x\\|y | l1 l2 |  |\n"
assert md.export([{"only": 1}]) == "| only |\n| --- |\n| 1 |\n"
jl = JsonLinesExporter()
assert jl.extension == "jsonl" and jl.export(people) == '{"name":"Ana","score":90}\n{"name":"Raj","score":85}\n'
assert jl.export([{"n": None, "ok": True, "l": [1, 2], "u": "caf\u00e9"}]) == '{"n":null,"ok":true,"l":[1,2],"u":"caf\u00e9"}\n'
for exp in (csv_, md, jl):
    assert exp.export(people).endswith("\n") and not exp.export(people).endswith("\n\n")
    assert exp.export(people) == exp.export(people)
    assert raises(TypeError, exp.export, "rows") and raises(TypeError, exp.export, None) and raises(TypeError, exp.export, ({"a": 1},))
    assert raises(ValueError, exp.export, [])
    assert raises(TypeError, exp.export, [{"a": 1}, "x"]) and raises(TypeError, exp.export, ["x"]) and raises(TypeError, exp.export, [[("a", 1)]])
    assert raises(ValueError, exp.export, [{"a": 1}, {"b": 1}]) and raises(ValueError, exp.export, [{"a": 1, "b": 2}, {"b": 2, "a": 1}])
    assert raises(ValueError, exp.export, [{"a": 1}, {"a": 1, "b": 2}]) and raises(ValueError, exp.export, [{"a": 1, "b": 2}, {"a": 1}])
    assert raises(ValueError, exp.export, [{"": 1}]) and raises(ValueError, exp.export, [{"  ": 1}]) and raises(ValueError, exp.export, [{1: "a"}])
class Fake(Exporter):
    def __init__(self):
        self.seen = []
    @property
    def extension(self):
        return "fake"
    def header(self, records):
        self.seen.append(("header", len(records)))
        return "HEAD"
    def row(self, record):
        self.seen.append(("row", tuple(record)))
        return "R" + str(sum(record.values()))
fake = Fake()
assert fake.export([{"a": 1}, {"a": 2}]) == "HEAD\nR1\nR2\n"
assert fake.seen == [("header", 2), ("row", ("a",)), ("row", ("a",))]
class Headless(Fake):
    def header(self, records):
        return ""
assert Headless().export([{"a": 5}]) == "R5\n"
class Store:
    def __init__(self):
        self.saved = {}
    def save(self, key, data):
        self.saved[key] = data
        return "handle:" + key
s = Store()
assert save_report(csv_, s, "scores", people) == "handle:scores.csv" and s.saved == {"scores.csv": b"name,score\nAna,90\nRaj,85\n"}
assert save_report(md, s, "scores-2024_q1", people) == "handle:scores-2024_q1.md" and "scores-2024_q1.md" in s.saved
assert save_report(jl, s, "log", [{"u": "caf\u00e9"}]) == "handle:log.jsonl" and s.saved["log.jsonl"] == '{"u":"caf\u00e9"}\n'.encode("utf-8")
assert save_report(fake, s, "f", [{"a": 1}]) == "handle:f.fake" and s.saved["f.fake"] == b"HEAD\nR1\n"
before = dict(s.saved)
for bad_name in ("", " ", "a b", "a/b", "a.b", "..", 5, None, "caf\u00e9"):
    assert raises(ValueError, save_report, csv_, s, bad_name, people), bad_name
assert raises(ValueError, save_report, csv_, s, "ok", []) and raises(TypeError, save_report, csv_, s, "ok", "rows") and raises(ValueError, save_report, csv_, s, "ok", [{"a": 1}, {"b": 1}])
assert s.saved == before
for bad in (None, "csv", CsvExporter, object(), lambda r: ""):
    assert raises(TypeError, save_report, bad, s, "ok", people), bad
class NoSave:
    pass
class BadSave:
    save = 5
for bad in (None, NoSave(), BadSave(), 5, "store"):
    assert raises(TypeError, save_report, csv_, bad, "ok", people), bad''',
    solution=r'''import json
import re
from abc import ABC, abstractmethod


class Exporter(ABC):
    @property
    @abstractmethod
    def extension(self):
        ...

    @abstractmethod
    def header(self, records):
        ...

    @abstractmethod
    def row(self, record):
        ...

    def export(self, records):
        if not isinstance(records, list):
            raise TypeError("records must be a list")
        if not records:
            raise ValueError("there is nothing to export")
        for record in records:
            if not isinstance(record, dict):
                raise TypeError("every record must be a dict")
        keys = list(records[0])
        for key in keys:
            if not isinstance(key, str) or not key.strip():
                raise ValueError("keys must be non-blank strings")
        for record in records:
            if list(record) != keys:
                raise ValueError("every record needs the same keys in the same order")
        lines = []
        head = self.header(records)
        if head:
            lines.append(head)
        lines.extend(self.row(record) for record in records)
        return "\n".join(lines) + "\n"


def _cell(value):
    return "" if value is None else str(value)


def _csv_field(text):
    if any(ch in text for ch in ',"\n\r'):
        return '"' + text.replace('"', '""') + '"'
    return text


class CsvExporter(Exporter):
    @property
    def extension(self):
        return "csv"

    def header(self, records):
        return ",".join(_csv_field(key) for key in records[0])

    def row(self, record):
        return ",".join(_csv_field(_cell(value)) for value in record.values())


def _md_cell(value):
    return _cell(value).replace("|", "\\|").replace("\r\n", " ").replace("\n", " ").replace("\r", " ")


class MarkdownTableExporter(Exporter):
    @property
    def extension(self):
        return "md"

    def header(self, records):
        keys = list(records[0])
        return "| " + " | ".join(keys) + " |\n| " + " | ".join("---" for _ in keys) + " |"

    def row(self, record):
        return "| " + " | ".join(_md_cell(value) for value in record.values()) + " |"


class JsonLinesExporter(Exporter):
    @property
    def extension(self):
        return "jsonl"

    def header(self, records):
        return ""

    def row(self, record):
        return json.dumps(record, separators=(",", ":"), ensure_ascii=False)


def save_report(exporter, store, name, records):
    if not isinstance(exporter, Exporter):
        raise TypeError("exporter must be an Exporter")
    if not callable(getattr(store, "save", None)):
        raise TypeError("store needs a save(key, data) method")
    if not isinstance(name, str) or re.fullmatch(r"[A-Za-z0-9_-]+", name) is None:
        raise ValueError("name may contain only letters, digits, _ and -")
    text = exporter.export(records)
    return store.save(f"{name}.{exporter.extension}", text.encode("utf-8"))''',
    explanation=r'''This is the lesson's mini project in its smallest honest form. `Exporter.export` is the **template method**: it alone knows the layout (optional header, then rows, joined by newlines, one trailing newline) and it alone validates the records, so every format gets the same checks and none can skip them. A format supplies only `extension`, `header` and `row`, and the fixture `Fake` in the tests shows that `export` really calls them in the order header, rows (the `seen` log). `save_report` is the other half of the lesson: it knows `Exporter` and anything with `save`, never `CsvExporter` or a file path, so adding a fourth format is **one new class** and `save_report` does not change. If you had to edit it to add a format, the abstraction would have leaked.

The details are where interviews go deep. CSV quoting follows the rule "quote when the field has a comma, a quote or a newline, and double the quotes inside". The Markdown cell escapes `|` because an unescaped pipe would split the cell. JSON lines uses compact separators and `ensure_ascii=False` so the output is the readable text, which `save_report` encodes as UTF-8. And `save_report` calls `export` **before** `store.save`, so a bad record or a bad name saves nothing (the test compares the store before and after). The name pattern excludes `/` and `.` so a name can never reach a different folder or add a second extension.''',
    hints=[
        r'''Put all the input checks in `export` and call the abstract steps after them; the formats then stay tiny.''',
        r'''For CSV, quote a field when it contains `,`, `"`, `\n` or `\r`, and double the inner quotes.''',
        r'''In `save_report`, build the text first with `exporter.export(records)`, then call `store.save(name + "." + exporter.extension, text.encode("utf-8"))`.''',
    ],
),
P(
    slug='abs-format-registry', title='Mini-Project: A Format Registry, Add a Format Without Editing the Caller', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='A registry maps format names to classes. Registering is one decorator; the code that exports never changes, and an unknown name gets a clear error listing the known ones.',
    related=[
        {'slug': 'sender-registry', 'why': 'Register senders by name.'},
        {'slug': 'python-solid-strategy-registry', 'why': 'Extend behaviour by registering, not editing.'},
    ],
    statement=r'''Write the class `FormatRegistry`. It maps format names to **classes** that have an `export(records)` method.

- `register(name)` returns a **class decorator**. The name is normalised with `strip()` and `lower()` and must then match letters, digits and `_`, starting with a letter (else `ValueError`; a non-`str` is a `TypeError`). The decorated object must be a class with a callable `export` attribute (else `TypeError`). A name that is already registered raises `ValueError` and the first registration **stays**. The decorator returns the class unchanged, so it can still be used directly.
- `names()` returns the registered names as a sorted list.
- `create(name, *args, **kwargs)` looks the name up (normalised the same way; a non-`str` is a `TypeError`) and returns `cls(*args, **kwargs)`. An unknown name raises `ValueError("unknown format 'xml'; known: csv, json")`, with the **sorted** known names joined by `, ` (`known: none` when the registry is empty; the name in quotes is the name as given, shown with `!r`).
- `export(records, fmt)` is `self.create(fmt).export(records)`.
- `unregister(name)` removes a name (same error as `create` for an unknown one) and returns `None`.
- `name in registry` (normalised) and `len(registry)` work.
- Every registry is independent: registering in one does not affect another.

**Examples**

```python
registry = FormatRegistry()

@registry.register("csv")
class Csv:
    def export(self, records): ...

registry.names()        # ['csv']
```''',
    starter=r'''class FormatRegistry:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def message(call, *args, **kwargs):
    try:
        call(*args, **kwargs)
    except ValueError as error:
        return str(error)
    return None

reg = FormatRegistry()
assert reg.names() == [] and len(reg) == 0 and "csv" not in reg
assert message(reg.create, "csv") == "unknown format 'csv'; known: none"

@reg.register("csv")
class Csv:
    def export(self, records):
        return ",".join(str(r) for r in records)

@reg.register(" JSON ")
class Json:
    def __init__(self, indent=0, *, tag="j"):
        self.indent = indent
        self.tag = tag
    def export(self, records):
        return self.tag + str(len(records))

assert Csv().export([1, 2]) == "1,2" and isinstance(Csv(), Csv)
assert reg.names() == ["csv", "json"] and len(reg) == 2
assert "csv" in reg and "CSV" in reg and "  Json " in reg and "xml" not in reg
c = reg.create("csv")
assert type(c) is Csv and c is not reg.create("csv")
j = reg.create(" JSON", 4, tag="t")
assert type(j) is Json and j.indent == 4 and j.tag == "t"
assert reg.export([1, 2, 3], "csv") == "1,2,3" and reg.export([1, 2, 3], "Json") == "j3"
assert message(reg.create, "xml") == "unknown format 'xml'; known: csv, json"
assert message(reg.create, " XML ") == "unknown format ' XML '; known: csv, json"
assert message(reg.export, [1], "yaml") == "unknown format 'yaml'; known: csv, json"
@reg.register("aaa")
class First:
    def export(self, records):
        return "first"
@reg.register("zzz")
class Last:
    def export(self, records):
        return "last"
assert reg.names() == ["aaa", "csv", "json", "zzz"]
assert message(reg.create, "q") == "unknown format 'q'; known: aaa, csv, json, zzz"
class Other:
    def export(self, records):
        return "other"
def duplicate():
    reg.register("CSV")(Other)
assert raises(ValueError, duplicate) and message(duplicate) is not None
assert type(reg.create("csv")) is Csv and reg.names() == ["aaa", "csv", "json", "zzz"]
assert reg.unregister("zzz") is None and reg.names() == ["aaa", "csv", "json"] and "zzz" not in reg and len(reg) == 3
assert message(reg.unregister, "zzz") == "unknown format 'zzz'; known: aaa, csv, json"
reg.register("zzz")(Other)
assert reg.export([], "zzz") == "other" and reg.names()[-1] == "zzz"
for bad in ("", "  ", "1abc", "a-b", "a b", "a.b", "_x", "caf\u00e9", "x/y"):
    assert raises(ValueError, reg.register, bad), bad
for bad in (5, None, b"csv", ["csv"]):
    assert raises(TypeError, reg.register, bad), bad
    assert raises(TypeError, reg.create, bad), bad
    assert raises(TypeError, reg.unregister, bad), bad
assert reg.register("ok_1") is not None
class NoExport:
    pass
class BadExport:
    export = 5
def lone():
    pass
for bad in (NoExport, BadExport, 5, None, lone, "Csv", Csv(), Csv.export):
    assert raises(TypeError, reg.register("fresh"), bad), bad
assert "fresh" not in reg
assert reg.register("fresh")(Csv) is Csv and "fresh" in reg
other = FormatRegistry()
assert other.names() == [] and "csv" not in other and len(other) == 0
other.register("csv")(Other)
assert type(other.create("csv")) is Other and type(reg.create("csv")) is Csv
assert message(other.create, "json") == "unknown format 'json'; known: csv"
assert raises(ValueError, reg.create, "")''',
    solution=r'''import re

_NAME = re.compile(r"[a-z][a-z0-9_]*")


def _normal(name):
    if not isinstance(name, str):
        raise TypeError("a format name must be a string")
    return name.strip().lower()


class FormatRegistry:
    def __init__(self):
        self._classes = {}

    def register(self, name):
        key = _normal(name)
        if _NAME.fullmatch(key) is None:
            raise ValueError("a format name needs letters, digits and _, starting with a letter")

        def decorator(cls):
            if not isinstance(cls, type) or not callable(getattr(cls, "export", None)):
                raise TypeError("only classes with an export method can be registered")
            if key in self._classes:
                raise ValueError(f"format {key!r} is already registered")
            self._classes[key] = cls
            return cls

        return decorator

    def names(self):
        return sorted(self._classes)

    def _lookup(self, name):
        key = _normal(name)
        if key not in self._classes:
            known = ", ".join(self.names()) or "none"
            raise ValueError(f"unknown format {name!r}; known: {known}")
        return key

    def create(self, name, *args, **kwargs):
        return self._classes[self._lookup(name)](*args, **kwargs)

    def export(self, records, fmt):
        return self.create(fmt).export(records)

    def unregister(self, name):
        del self._classes[self._lookup(name)]

    def __contains__(self, name):
        return _normal(name) in self._classes

    def __len__(self):
        return len(self._classes)''',
    explanation=r'''The registry is how the lesson's rule "adding a format touches one new class" is made literal: a new format is a class plus one `@registry.register("name")` line, and `export(records, fmt)` never changes, because it knows only names and the `export` contract. That is the open-closed idea in a few lines, and it is the same shape as the lesson's `EXPORTERS` dictionary in the puzzle, now with the checks a real one needs. The registry is an **object**, not a module-level dict, so each test (and each application) gets its own, and two registries cannot interfere.

The checks protect the contract. The decorator verifies, at registration time, that the thing is a class with a callable `export`, so a mistake fails when the module loads, not when a user asks for the format. A duplicate name raises and leaves the first class in place, because silently replacing a format would change behaviour for code that was already using it. Names are normalised once (`strip().lower()`), so `" JSON "` and `"json"` are the same format, but the error message shows the name **as the caller wrote it** (`!r`). The sorted list of known names in the message turns "unknown format" into something the caller can act on, the "clear error, not `None`" point from the lesson.''',
    hints=[
        r'''Normalise a name with `strip().lower()` in one helper, and validate it against `[a-z][a-z0-9_]*` with `re.fullmatch`.''',
        r'''Make `register(name)` return the decorator; the decorator checks the class, refuses duplicates, stores it and returns it unchanged.''',
        r'''Keep one `_lookup` that raises the "unknown format ...; known: ..." error and use it from `create` and `unregister`.''',
    ],
),
P(
    slug='abs-contract-leak-linter', title='Interview Q&A: A Linter That Spots a Leaky Contract', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Turn the code-review comment "this contract leaks" into a small tool: read the methods of a class and report vendor-specific parameter names, very wide methods and god interfaces.',
    related=[
        {'slug': 'gateway-contract-check', 'why': 'Checking a contract from the outside.'},
        {'slug': 'python-solid-isp-role-protocols', 'why': 'Splitting a god interface into small roles.'},
    ],
    statement=r'''Write `audit_contract(cls, banned=DEFAULT_BANNED, max_methods=5, max_params=4)`, a tiny design linter for a contract class, and the constant `DEFAULT_BANNED`.

`DEFAULT_BANNED` is the tuple `("bucket", "region", "host", "port", "path", "url", "sql", "table", "connection", "token")`.

The audit looks at the **public methods** of the class: functions that are found on the class (own or inherited) and whose name does not start with `_`. Properties, class methods and static methods are ignored. It returns a **sorted list of finding strings**:

- `"leaky: <method>(<param>)"` for each parameter (not counting the first one, `self`) whose **lower-cased name contains** any banned word. One finding per method and parameter.
- `"wide: <method> has <n> parameters"` when a method has more than `max_params` parameters, not counting `self`.
- `"god interface: <n> public methods"` when the class has more than `max_methods` public methods.

An empty list means no findings.

Input rules: `cls` must be a class (`TypeError`); `banned` must be an iterable of non-blank `str` that is not itself a `str` (`TypeError` for a bad type, `ValueError` for a blank word; an empty iterable is fine); `max_methods` and `max_params` must be `int` values `>= 1` and not `bool` (`ValueError`).

**Examples**

```python
class Storage:
    def save(self, bucket_name, aws_region, key, data): ...

audit_contract(Storage)   # ['leaky: save(aws_region)', 'leaky: save(bucket_name)']
```''',
    starter=r'''DEFAULT_BANNED = ()


def audit_contract(cls, banned=DEFAULT_BANNED, max_methods=5, max_params=4):
    ...''',
    tests=r'''def raises(error, call, *args, **kwargs):
    try:
        call(*args, **kwargs)
    except error:
        return True
    except Exception:
        return False
    return False

from abc import ABC, abstractmethod

assert DEFAULT_BANNED == ("bucket", "region", "host", "port", "path", "url", "sql", "table", "connection", "token")

class Leaky:
    def save(self, bucket_name, aws_region, key, data): ...
assert audit_contract(Leaky) == ["leaky: save(aws_region)", "leaky: save(bucket_name)"]

class Clean(ABC):
    @abstractmethod
    def save(self, key, data): ...
    @abstractmethod
    def load(self, key): ...
assert audit_contract(Clean) == []

class Mixed:
    def connect(self, Host, PORT=5432): ...
    def query(self, sql_text, params): ...
    def close(self): ...
assert audit_contract(Mixed) == ["leaky: connect(Host)", "leaky: connect(PORT)", "leaky: query(sql_text)"]

class OneParamTwice:
    def send(self, url_path_token): ...
assert audit_contract(OneParamTwice) == ["leaky: send(url_path_token)"]

class Wide:
    def copy(self, a, b, c, d, e): ...
    def move(self, a, b, c, d): ...
assert audit_contract(Wide) == ["wide: copy has 5 parameters"]
assert audit_contract(Wide, max_params=3) == ["wide: copy has 5 parameters", "wide: move has 4 parameters"]
assert audit_contract(Wide, max_params=5) == []

class Wider:
    def f(self, a, b, c, d, e, bucket): ...
assert audit_contract(Wider) == ["leaky: f(bucket)", "wide: f has 6 parameters"]

class God:
    def a(self): ...
    def b(self): ...
    def c(self): ...
    def d(self): ...
    def e(self): ...
    def f(self): ...
assert audit_contract(God) == ["god interface: 6 public methods"]
assert audit_contract(God, max_methods=6) == [] and audit_contract(God, max_methods=5) == ["god interface: 6 public methods"]
class Five:
    def a(self): ...
    def b(self): ...
    def c(self): ...
    def d(self): ...
    def e(self): ...
assert audit_contract(Five) == [] and audit_contract(Five, max_methods=4) == ["god interface: 5 public methods"]

class Hidden:
    def _private(self, bucket, host): ...
    def __dunder__(self, region): ...
    @property
    def table(self): return 1
    @classmethod
    def build(cls, bucket): ...
    @staticmethod
    def helper(x, bucket): ...
    def ok(self, key): ...
assert audit_contract(Hidden) == []

class Base:
    def read(self, file_path): ...
class Child(Base):
    def write(self, key): ...
    def read(self, key): ...
assert audit_contract(Child) == []
class Child2(Base):
    def write(self, key): ...
assert audit_contract(Child2) == ["leaky: read(file_path)"]

class Counted:
    def a(self, x): ...
    def b(self, x): ...
    def c(self, x): ...
    def d(self, x): ...
    def e(self, x): ...
    def f(self, token): ...
assert audit_contract(Counted) == ["god interface: 6 public methods", "leaky: f(token)"]
assert audit_contract(Leaky, banned=[]) == [] and audit_contract(Leaky, banned=("key",)) == ["leaky: save(key)"]
assert audit_contract(Leaky, banned=iter(["data"])) == ["leaky: save(data)"] and audit_contract(Leaky, banned={"region"}) == ["leaky: save(aws_region)"]
assert audit_contract(Leaky, ("BUCKET",)) == []
class OnlySelf:
    def get(self): ...
assert audit_contract(OnlySelf, banned=("self",)) == []
class NoArgs:
    pass
assert audit_contract(NoArgs) == [] and audit_contract(object) == []
for bad in (Leaky(), 5, None, "Leaky", Leaky.save):
    assert raises(TypeError, audit_contract, bad), bad
for bad in ("bucket", b"bucket", 5, None, [5], ["bucket", None], [("a",)]):
    assert raises(TypeError, audit_contract, Leaky, banned=bad), bad
for bad in ([""], ["  "], ["bucket", ""]):
    assert raises(ValueError, audit_contract, Leaky, banned=bad), bad
for bad in (0, -1, 1.5, "5", None, True):
    assert raises(ValueError, audit_contract, Leaky, max_methods=bad), bad
    assert raises(ValueError, audit_contract, Leaky, max_params=bad), bad
assert audit_contract(Leaky, max_methods=1, max_params=1) == ["leaky: save(aws_region)", "leaky: save(bucket_name)", "wide: save has 4 parameters"]''',
    solution=r'''import inspect

DEFAULT_BANNED = ("bucket", "region", "host", "port", "path", "url", "sql", "table", "connection", "token")


def _whole(value):
    return type(value) is int and value >= 1


def audit_contract(cls, banned=DEFAULT_BANNED, max_methods=5, max_params=4):
    if not inspect.isclass(cls):
        raise TypeError("cls must be a class")
    if isinstance(banned, (str, bytes)):
        raise TypeError("banned must be a collection of words, not one string")
    words = []
    for word in banned:
        if not isinstance(word, str):
            raise TypeError("every banned word must be a string")
        if not word.strip():
            raise ValueError("banned words must not be blank")
        words.append(word)
    if not _whole(max_methods) or not _whole(max_params):
        raise ValueError("max_methods and max_params must be whole numbers, 1 or more")
    findings = []
    methods = [(name, fn) for name, fn in inspect.getmembers(cls, inspect.isfunction) if not name.startswith("_") and not isinstance(inspect.getattr_static(cls, name), staticmethod)]
    for name, fn in methods:
        params = list(inspect.signature(fn).parameters)[1:]
        for param in params:
            if any(word in param.lower() for word in words):
                findings.append(f"leaky: {name}({param})")
        if len(params) > max_params:
            findings.append(f"wide: {name} has {len(params)} parameters")
    if len(methods) > max_methods:
        findings.append(f"god interface: {len(methods)} public methods")
    return sorted(findings)''',
    explanation=r'''A code review comment like "this contract leaks" is a rule you can check mechanically. The lesson's Exercise 5 (`save(bucket_name, aws_region, key, data)`) and its anti-pattern table give three: **leaky** parameter names (details of one vendor), **wide** methods, and a **god interface** with too many methods. `inspect.getmembers(cls, inspect.isfunction)` lists the functions on a class including inherited ones, which is why a child that does not override `read` still reports `read(file_path)` from its parent; properties, class methods and underscore names are not part of the public contract, so they are skipped. `inspect.signature(fn).parameters` gives the names in order, and `[1:]` drops `self`.

Matching is on the **lower-cased parameter name** against each lower-case banned word, so `PORT` and `Host` are found, and `url_path_token` is one finding, not three. The words themselves are compared as given (`"BUCKET"` in `banned` matches nothing, because the parameter is lower-cased and the word is not), which the tests pin down so a change is deliberate. The result is `sorted` so the report is stable. A linter like this is blunt, and the lesson says so: it cannot know a good abstraction, but it can stop the obvious leak from reaching review.''',
    hints=[
        r'''`inspect.getmembers(cls, inspect.isfunction)` returns the functions on a class; skip names that start with `_`.''',
        r'''`list(inspect.signature(fn).parameters)[1:]` gives the parameter names without `self`.''',
        r'''Compare `param.lower()` with each banned word using `in`, and sort the findings at the end.''',
    ],
),
]
