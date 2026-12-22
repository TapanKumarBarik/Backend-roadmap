# LLD 25.25 (Interpreter): a boolean rule language with short-circuiting, an arithmetic calculator that parses before it evaluates, and a rule compiler that checks a JSON-like spec once, up front.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-25-interpreter.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/25-interpreter/README.md'

PROBLEMS = [
P(
    slug='interpreter-boolean-rules', title='Interpreter: A Boolean Rule Language With and, or, not', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Parse text such as "admin or (member and not banned)" into a tree and evaluate it against named flags, with the right precedence and short-circuiting.',
    related=[
        {'slug': 'lld-product-filters', 'why': 'Rules that combine and evaluate.'},
        {'slug': 'lld-expression-visitor', 'why': 'Another small expression tree.'},
    ],
    statement=r'''Write `evaluate(text, env)`, an interpreter for a tiny rule language.

Grammar (lowest to highest precedence):

```
expr   := term ("or" term)*
term   := factor ("and" factor)*
factor := "not" factor | "(" expr ")" | "true" | "false" | NAME
```

`NAME` is letters, digits and underscores, not starting with a digit. Words are whole names: `android` and `notable` are names, not `and` and `not`. Whitespace between tokens is ignored. The keywords are `and`, `or`, `not`, `true`, `false`.

- `env` is a `dict` (else `TypeError`) mapping names to `bool`.
- The text is **parsed completely before anything is evaluated**, so a syntax error (empty text, a missing operand, an unbalanced parenthesis, a stray character, two names in a row) raises `ValueError` even in a part that would never run. `text` that is not a `str` also raises `ValueError`.
- Evaluation **short-circuits**: in `a or b`, if `a` is true then `b` is not looked at; in `a and b`, if `a` is false then `b` is not looked at.
- A name that is looked at but missing from `env` raises `ValueError("unknown name: <name>")`; a looked-at value that is not a `bool` raises `TypeError`.

Return `True` or `False`.

**Examples**

```python
evaluate("admin or (member and not banned)", {"admin": False, "member": True, "banned": False})   # True
evaluate("a or missing", {"a": True})                                                             # True
```''',
    starter=r'''def evaluate(text, env):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

T, F = True, False
assert evaluate("a", {"a": T}) is True and evaluate("a", {"a": F}) is False
assert evaluate("true", {}) is True and evaluate("false", {}) is False
assert evaluate("not a", {"a": F}) is True and evaluate("not not a", {"a": T}) is True and evaluate("not not not a", {"a": T}) is False
assert evaluate("a and b", {"a": T, "b": T}) is True and evaluate("a and b", {"a": T, "b": F}) is False
assert evaluate("a or b", {"a": F, "b": F}) is False and evaluate("a or b", {"a": F, "b": T}) is True
assert evaluate("a or b and c", {"a": T, "b": F, "c": F}) is True
assert evaluate("a and b or c", {"a": F, "b": T, "c": T}) is True
assert evaluate("a or b and c", {"a": F, "b": T, "c": F}) is False
assert evaluate("(a or b) and c", {"a": T, "b": F, "c": F}) is False and evaluate("(a or b) and c", {"a": T, "b": F, "c": T}) is True
assert evaluate("not a and b", {"a": F, "b": T}) is True and evaluate("not (a and b)", {"a": T, "b": F}) is True
assert evaluate("not a or b", {"a": T, "b": F}) is False
assert evaluate("not a and b", {"a": T, "b": F}) is False and evaluate("not a and b", {"a": F, "b": F}) is False
assert evaluate("a and b and c or d", {"a": T, "b": T, "c": F, "d": T}) is True
assert evaluate("admin or (member and not banned)", {"admin": F, "member": T, "banned": F}) is True
assert evaluate("admin or (member and not banned)", {"admin": F, "member": T, "banned": T}) is False
assert evaluate("((((a))))", {"a": T}) is True and evaluate("  a   and\tb \n", {"a": T, "b": T}) is True
assert evaluate("android or notable", {"android": F, "notable": T}) is True
assert evaluate("a_1 and _b2", {"a_1": T, "_b2": T}) is True and evaluate("true and x", {"x": T}) is True
assert evaluate("not true or false", {}) is False and evaluate("x and true", {"x": F}) is False
assert evaluate("a or missing", {"a": T}) is True and evaluate("a and missing", {"a": F}) is False
assert evaluate("a or b or missing", {"a": F, "b": T}) is True
assert evaluate("not (a or missing)", {"a": T}) is False and evaluate("(a and missing) or b", {"a": F, "b": T}) is True
assert evaluate("a or (b and missing)", {"a": T, "b": F}) is True and evaluate("a or (b and missing)", {"a": F, "b": F}) is False
assert evaluate("x or true", {"x": T}) is True
try:
    evaluate("missing or a", {"a": T})
    raise AssertionError("no error")
except ValueError as error:
    assert str(error) == "unknown name: missing", str(error)
assert raises(ValueError, evaluate, "a and missing", {"a": T}) and raises(ValueError, evaluate, "not zzz", {})
assert raises(ValueError, evaluate, "a or (b and zed)", {"a": F, "b": T})
assert raises(TypeError, evaluate, "a", {"a": 1}) and raises(TypeError, evaluate, "a and b", {"a": T, "b": "yes"})
assert raises(TypeError, evaluate, "a", {"a": None}) and evaluate("a or b", {"a": T, "b": 5}) is True
assert raises(TypeError, evaluate, "a", []) and raises(TypeError, evaluate, "a", None) and raises(TypeError, evaluate, "true", "x")
for bad in ("", "   ", "a and", "or a", "a or or b", "and", "not", "a b", "(a", "a)", "(a))", "((a)", "()", "a and (b or)", "not and a",
            "a & b", "a && b", "1", "a and 1", "a.b", "a,b", "!a", "a or (b and c", "true false", "a not b", "(a b", "(a and b c", "(a) (b)", "(a)b", "a (b)"):
    assert raises(ValueError, evaluate, bad, {"a": T, "b": T, "c": T}), bad
for word in ("and", "or", "not"):
    assert raises(ValueError, evaluate, word, {word: T}), word
assert raises(ValueError, evaluate, "!", {"!": T}) and raises(ValueError, evaluate, "1", {"1": T}) and raises(ValueError, evaluate, ")", {")": T})
assert raises(ValueError, evaluate, "a b", {"a": 1}) and raises(ValueError, evaluate, "a )", {"a": "x"})
assert raises(ValueError, evaluate, "a or (", {"a": T}) and raises(ValueError, evaluate, "a or b b", {"a": T, "b": T})
assert raises(ValueError, evaluate, None, {}) and raises(ValueError, evaluate, 5, {}) and raises(ValueError, evaluate, ["a"], {"a": T})
env = {"a": T}
evaluate("a", env)
assert env == {"a": T}''',
    solution=r'''import re

_NAME = re.compile(r"[A-Za-z_][A-Za-z0-9_]*")
_KEYWORDS = ("and", "or", "not", "true", "false")


class _Parser:
    def __init__(self, tokens):
        self.tokens = tokens
        self.pos = 0

    def peek(self):
        return self.tokens[self.pos] if self.pos < len(self.tokens) else None

    def take(self):
        token = self.peek()
        self.pos += 1
        return token

    def expr(self):
        node = self.term()
        while self.peek() == "or":
            self.take()
            node = ("or", node, self.term())
        return node

    def term(self):
        node = self.factor()
        while self.peek() == "and":
            self.take()
            node = ("and", node, self.factor())
        return node

    def factor(self):
        token = self.take()
        if token is None:
            raise ValueError("syntax error")
        if token == "not":
            return ("not", self.factor())
        if token == "(":
            node = self.expr()
            if self.take() != ")":
                raise ValueError("syntax error")
            return node
        if token in ("true", "false"):
            return ("const", token == "true")
        if token not in _KEYWORDS and token != ")" and _NAME.fullmatch(token):
            return ("name", token)
        raise ValueError("syntax error")


def _run(node, env):
    kind = node[0]
    if kind == "const":
        return node[1]
    if kind == "name":
        if node[1] not in env:
            raise ValueError("unknown name: " + node[1])
        value = env[node[1]]
        if type(value) is not bool:
            raise TypeError("values must be bool")
        return value
    if kind == "not":
        return not _run(node[1], env)
    if kind == "and":
        return _run(node[1], env) and _run(node[2], env)
    return _run(node[1], env) or _run(node[2], env)


def evaluate(text, env):
    if type(env) is not dict:
        raise TypeError("env must be a dict")
    if type(text) is not str:
        raise ValueError("text must be a string")
    parser = _Parser(re.findall(r"[A-Za-z_][A-Za-z0-9_]*|\S", text))
    tree = parser.expr()
    if parser.pos != len(parser.tokens):
        raise ValueError("syntax error")
    return _run(tree, env)''',
    explanation=r'''The interpreter pattern is a grammar turned into classes or, here, into functions: one function per rule (`expr`, `term`, `factor`), each calling the next-tighter rule. Precedence comes from that nesting, not from a table: `or` is parsed outside `and`, so `a or b and c` is `a or (b and c)` without any extra code.

Two decisions the tests pin down. Parsing finishes before evaluation starts, so a typo is reported even in a branch short-circuiting would skip, instead of being found only when some input reaches it. And evaluation short-circuits with Python's own `and` / `or`, so a name that is never looked at may be missing from `env`, and a value that is never looked at may have the wrong type. Tokenising by whole names (`[A-Za-z_]\w*`) is what keeps `android` from being read as `and` + `roid`.''',
    hints=[
        r'''Tokenise with `re.findall(r"[A-Za-z_][A-Za-z0-9_]*|\S", text)` and treat unknown tokens as syntax errors.''',
        r'''Write `expr`, `term` and `factor`; `expr` calls `term`, `term` calls `factor`, and parentheses call `expr` again.''',
        r'''Build a tuple tree first, then walk it with a function that uses Python's `and` / `or` so it short-circuits.''',
    ],
),
P(
    slug='interpreter-arithmetic', title='Interpreter: An Integer Calculator With Precedence and Right-Associative ^', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Parse integer expressions with + - * // ^, unary minus and parentheses into a tree, report syntax errors before any arithmetic, and evaluate.',
    related=[
        {'slug': 'lld-expression-visitor', 'why': 'Evaluate and print an expression tree.'},
        {'slug': 'lld-spreadsheet', 'why': 'Cells that evaluate expressions.'},
    ],
    statement=r'''Write `calculate(text)`, which evaluates an integer expression and returns an `int`.

Grammar (lowest to highest precedence):

```
expr   := term (("+" | "-") term)*
term   := unary (("*" | "//") unary)*
unary  := "-" unary | power
power  := atom ["^" unary]
atom   := INTEGER | "(" expr ")"
```

- `+ - * //` are left-associative; `^` is **right**-associative and binds tighter than unary minus on its left, so `2^3^2` is `2^(3^2)` and `-2^2` is `-(2^2)`. The exponent may itself have a minus sign.
- `//` is Python's floor division (`-7 // 2` is `-4`). `^` is a power.
- `INTEGER` is one or more digits (`007` is 7). Spaces between tokens are ignored.
- The text is **parsed completely before anything is computed**: any syntax error (empty text, a missing operand or parenthesis, two numbers in a row, an unknown character such as `.` or `/`, a `+` used as a unary sign) raises `ValueError`. `text` that is not a `str` also raises `ValueError`.
- A division by zero raises `ZeroDivisionError`. A negative exponent or an exponent above 100 raises `ValueError`.

**Examples**

```python
calculate("1 + 2 * 3")      # 7
calculate("2^3^2")          # 512
calculate("-7 // 2")        # -4
```''',
    starter=r'''def calculate(text):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

cases = [
    ("0", 0), ("007", 7), ("42", 42), (" 1 +  1 ", 2), ("1+2*3", 7), ("(1+2)*3", 9), ("10-4-3", 3), ("100//7//2", 7),
    ("-7//2", -4), ("7//-2", -4), ("-7//-2", 3), ("2^3^2", 512), ("-2^2", -4), ("(-2)^2", 4), ("2*-3", -6), ("--5", 5), ("---5", -5),
    ("2 ^ 10", 1024), ("-(3+4)*2", -14), ("2*3^2", 18), ("(2*3)^2", 36), ("8//3*3", 6), ("1-(-1)", 2), ("2^0", 1), ("2^-0", 1), ("0^0", 1),
    ("2^100", 2 ** 100), ("-2^2//3", -2), ("1-2-3-4", -8), ("2*3*4//5", 4), ("100//10//5//2", 1), ("10-2*3", 4), ("2+3^2*2", 20),
    ("((((7))))", 7), ("-(-(-1))", -1), ("2^(1+2)", 8), ("3-(2-1)", 2), ("20//(2+3)*2", 8), ("1+1+1+1", 4), ("5//2^1", 2), ("2^2^0", 2),
    ("-3^2^2", -81), ("9//3//3", 1), ("0//5", 0), ("6*-2^2", -24), ("(1+2)^(1+1)", 9), ("1 -1", 0), ("1- -1", 2),
]
for text, expected in cases:
    got = calculate(text)
    assert got == expected and type(got) is int, (text, got, expected)
assert raises(ZeroDivisionError, calculate, "1//0") and raises(ZeroDivisionError, calculate, "5//(2-2)") and raises(ZeroDivisionError, calculate, "0//0")
assert calculate("0//5") == 0 and calculate("5//-1") == -5
for bad in ("", "   ", "1+", "+1", "(1", "1)", "(1))", "1 2", "1++2", "2^", "^2", "1.5", "a", "1/2", "1 ** 2", "()", "1+*2", "2 3 + 4", "(1+)", "-", "--", "1 - ", "1 + + 1", "1//", "//2", "2^^2", "(2", "(1 2", "(1 2 3", "2)(", "(1)(2)", "1(2)", "(1)2", "0x10", "1e3", "1_0", "1,2"):
    assert raises(ValueError, calculate, bad), repr(bad)
assert raises(ValueError, calculate, "2^-1") and raises(ValueError, calculate, "2^101") and raises(ValueError, calculate, "5^-0 + 2^200")
assert calculate("2^-0") == 1 and calculate("0^100") == 0
assert raises(ValueError, calculate, "1//0 +") and raises(ValueError, calculate, "1//0 2") and raises(ValueError, calculate, "2^101 +")
assert raises(ValueError, calculate, None) and raises(ValueError, calculate, 5) and raises(ValueError, calculate, ["1"]) and raises(ValueError, calculate, b"1")
assert calculate("1\t+\n2") == 3 and raises(ValueError, calculate, "1 +\n")
assert raises(ValueError, calculate, "\u0663") and raises(ValueError, calculate, "1 + \u00b2")''',
    solution=r'''import re


class _Parser:
    def __init__(self, tokens):
        self.tokens = tokens
        self.pos = 0

    def peek(self):
        return self.tokens[self.pos] if self.pos < len(self.tokens) else None

    def take(self):
        token = self.peek()
        self.pos += 1
        return token

    def expr(self):
        node = self.term()
        while self.peek() in ("+", "-"):
            op = self.take()
            node = (op, node, self.term())
        return node

    def term(self):
        node = self.unary()
        while self.peek() in ("*", "//"):
            op = self.take()
            node = (op, node, self.unary())
        return node

    def unary(self):
        if self.peek() == "-":
            self.take()
            return ("neg", self.unary())
        return self.power()

    def power(self):
        base = self.atom()
        if self.peek() == "^":
            self.take()
            return ("^", base, self.unary())
        return base

    def atom(self):
        token = self.take()
        if token is not None and re.fullmatch(r"[0-9]+", token):
            return ("int", int(token))
        if token == "(":
            node = self.expr()
            if self.take() != ")":
                raise ValueError("syntax error")
            return node
        raise ValueError("syntax error")


def _run(node):
    kind = node[0]
    if kind == "int":
        return node[1]
    if kind == "neg":
        return -_run(node[1])
    left = _run(node[1])
    right = _run(node[2])
    if kind == "+":
        return left + right
    if kind == "-":
        return left - right
    if kind == "*":
        return left * right
    if kind == "//":
        return left // right
    if right < 0 or right > 100:
        raise ValueError("exponent must be between 0 and 100")
    return left ** right


def calculate(text):
    if type(text) is not str:
        raise ValueError("text must be a string")
    parser = _Parser(re.findall(r"[0-9]+|//|\S", text))
    tree = parser.expr()
    if parser.pos != len(parser.tokens):
        raise ValueError("syntax error")
    return _run(tree)''',
    explanation=r'''Each grammar rule is a method, and the order of the calls is the precedence: `expr` (sums) calls `term` (products) calls `unary` calls `power`. Two lines carry the subtle rules. `power` parses its exponent with `self.unary()`, which makes `^` right-associative (`2^3^2` parses the `3^2` first) and allows `2^-1`. `unary` calls `power` for its operand, so `-2^2` is `-(2^2)`, not `(-2)^2`.

Separating parsing from evaluation is what makes the error rules clean: `1//0 +` is a syntax error even though evaluating the left part would divide by zero, because nothing is computed until the whole text is a valid tree. The tree is also the thing you would hand to a visitor if you wanted to print or simplify the expression instead of evaluating it.''',
    hints=[
        r'''Write one method per grammar rule; the method for a rule calls the method for the next tighter rule.''',
        r'''Parse the exponent with `unary`, not `power`, to get right associativity.''',
        r'''Return tuples like `("+", left, right)` from the parser and compute them in a separate function.''',
    ],
),
P(
    slug='interpreter-rule-compiler', title='Interpreter: Compile a JSON Rule Once, Reject Bad Rules Up Front', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Turn a dict-shaped rule into a function that checks records; every mistake in the rule is found when compiling, never when a record arrives, and nothing is ever eval()ed.',
    related=[
        {'slug': 'lld-product-filters', 'why': 'Rules that combine and evaluate.'},
        {'slug': 'lld-autocomplete-trie', 'why': 'Another small text-processing problem.'},
    ],
    statement=r'''Write `compile_rule(spec)`, which turns a rule written as nested dicts into a function `rule(record)` returning `True` or `False`. A record is a dict.

Rule forms (every key shown is required and **no other key** is allowed):

- `{"op": "and", "args": [rule, ...]}` and `{"op": "or", "args": [rule, ...]}`: `args` is a non-empty list. `and` is true if all are true, `or` if any is.
- `{"op": "not", "arg": rule}`.
- `{"op": OP, "field": name, "value": v}` where `OP` is one of `eq`, `ne`, `lt`, `le`, `gt`, `ge`, `name` is a non-empty string and `v` is an `int` (not `bool`) or a `str`.
- `{"op": "in", "field": name, "values": [v, ...]}`: a non-empty list of such values.

Checking a record: a comparison is `False` if the field is missing **or** its value has a different type than `v` (an `int` is never compared with a `str` or a `bool`). Otherwise it compares normally (`lt` on strings is alphabetical). `in` is true if some listed value has the same type as the field and is equal to it.

**Everything wrong with the rule raises `ValueError` from `compile_rule` itself:** a spec that is not a dict, a missing or extra key, an unknown `op` (message `"unknown op: <op>"`), a bad field or value, an empty list, or nesting deeper than 10 levels (the outermost rule is level 1). The returned function must not change if the spec is edited afterwards.

**Examples**

```python
rule = compile_rule({"op": "and", "args": [
    {"op": "ge", "field": "age", "value": 18},
    {"op": "in", "field": "country", "values": ["IN", "US"]}]})
rule({"age": 20, "country": "IN"})   # True
```''',
    starter=r'''def compile_rule(spec):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def leaf(op, field, value):
    return {"op": op, "field": field, "value": value}

r = {"age": 20, "name": "mira", "country": "IN"}
assert compile_rule(leaf("eq", "age", 20))(r) is True and compile_rule(leaf("eq", "age", 21))(r) is False
assert compile_rule(leaf("ne", "age", 21))(r) is True and compile_rule(leaf("ne", "age", 20))(r) is False
assert [compile_rule(leaf(op, "age", 20))(r) for op in ("lt", "le", "gt", "ge")] == [False, True, False, True]
assert [compile_rule(leaf(op, "age", 19))(r) for op in ("lt", "le", "gt", "ge")] == [False, False, True, True]
assert [compile_rule(leaf(op, "age", 21))(r) for op in ("lt", "le", "gt", "ge")] == [True, True, False, False]
assert compile_rule(leaf("lt", "name", "nova"))(r) is True and compile_rule(leaf("gt", "name", "nova"))(r) is False and compile_rule(leaf("eq", "name", "mira"))(r) is True
assert compile_rule(leaf("eq", "age", 20))({"age": True}) is False and compile_rule(leaf("eq", "flag", 1))({"flag": True}) is False
assert compile_rule(leaf("eq", "age", 20))({"age": "20"}) is False and compile_rule(leaf("ne", "age", 20))({"age": "20"}) is False
assert compile_rule(leaf("lt", "age", 30))({"age": "20"}) is False and compile_rule(leaf("ge", "name", "a"))({"name": 5}) is False
assert compile_rule(leaf("eq", "age", 20))({}) is False and compile_rule(leaf("ne", "age", 20))({}) is False and compile_rule(leaf("lt", "age", 20))({}) is False
assert compile_rule(leaf("eq", "x", 0))({"x": 0}) is True and compile_rule(leaf("eq", "x", ""))({"x": ""}) is True and compile_rule(leaf("ne", "x", 0))({"x": 0.0}) is False
assert compile_rule(leaf("eq", "x", -5))({"x": -5}) is True

rule = compile_rule({"op": "and", "args": [leaf("ge", "age", 18), {"op": "in", "field": "country", "values": ["IN", "US"]}]})
assert rule({"age": 20, "country": "IN"}) is True and rule({"age": 17, "country": "IN"}) is False and rule({"age": 20, "country": "FR"}) is False
assert rule({"age": 20}) is False and rule({}) is False
anyone = compile_rule({"op": "or", "args": [leaf("eq", "a", 1), leaf("eq", "b", 2), leaf("eq", "c", 3)]})
assert anyone({"a": 0, "b": 0, "c": 3}) is True and anyone({"a": 1}) is True and anyone({"a": 0, "b": 0, "c": 0}) is False and anyone({}) is False
allof = compile_rule({"op": "and", "args": [leaf("eq", "a", 1), leaf("eq", "b", 2), leaf("eq", "c", 3)]})
assert allof({"a": 1, "b": 2, "c": 3}) is True and allof({"a": 1, "b": 2, "c": 4}) is False and allof({"a": 0, "b": 2, "c": 3}) is False and allof({"a": 1, "b": 0, "c": 3}) is False
only = compile_rule({"op": "and", "args": [leaf("eq", "a", 1)]})
assert only({"a": 1}) is True and only({"a": 2}) is False
neg = compile_rule({"op": "not", "arg": leaf("eq", "a", 1)})
assert neg({"a": 2}) is True and neg({"a": 1}) is False and neg({}) is True
assert compile_rule({"op": "not", "arg": {"op": "not", "arg": leaf("eq", "a", 1)}})({"a": 1}) is True
membership = compile_rule({"op": "in", "field": "n", "values": [1, 2, "3"]})
assert membership({"n": 1}) is True and membership({"n": "3"}) is True and membership({"n": 3}) is False and membership({"n": "1"}) is False and membership({"n": True}) is False and membership({}) is False
assert compile_rule({"op": "in", "field": "n", "values": [1]})({"n": 1}) is True and compile_rule({"op": "in", "field": "n", "values": [0]})({"n": False}) is False
nested = compile_rule({"op": "or", "args": [{"op": "and", "args": [leaf("eq", "a", 1), {"op": "not", "arg": leaf("eq", "b", 1)}]}, leaf("eq", "c", 1)]})
assert nested({"a": 1, "b": 0}) is True and nested({"a": 1, "b": 1}) is False and nested({"a": 1, "b": 1, "c": 1}) is True and nested({}) is False

spec = {"op": "and", "args": [leaf("eq", "a", 1)]}
frozen = compile_rule(spec)
spec["args"].append(leaf("eq", "b", 2))
spec["args"][0]["value"] = 99
assert frozen({"a": 1}) is True and frozen({"a": 99}) is False
vs = {"op": "in", "field": "n", "values": [1]}
fz = compile_rule(vs)
vs["values"].append(2)
assert fz({"n": 2}) is False

deep = leaf("eq", "a", 1)
for _ in range(9):
    deep = {"op": "not", "arg": deep}
assert compile_rule(deep)({"a": 1}) is False
deep_and = leaf("eq", "a", 1)
for _ in range(9):
    deep_and = {"op": "and", "args": [deep_and]}
assert compile_rule(deep_and)({"a": 1}) is True
assert raises(ValueError, compile_rule, {"op": "or", "args": [deep_and]})
too_deep = {"op": "not", "arg": deep}
assert raises(ValueError, compile_rule, too_deep)
wide = {"op": "and", "args": [{"op": "or", "args": [{"op": "not", "arg": leaf("eq", "a", i)} for i in range(5)]} for _ in range(5)]}
assert compile_rule(wide)({"a": 1}) is True
bad_deep = {"op": "and", "args": [leaf("eq", "a", 1), {"op": "and", "args": [leaf("eq", "a", 1), too_deep]}]}
assert raises(ValueError, compile_rule, bad_deep)

try:
    compile_rule({"op": "xor", "args": []})
    raise AssertionError("no error")
except ValueError as error:
    assert str(error) == "unknown op: xor", str(error)
try:
    compile_rule({"op": "and", "args": [leaf("eq", "a", 1), {"op": "contains", "field": "a", "value": 1}]})
    raise AssertionError("no error")
except ValueError as error:
    assert str(error) == "unknown op: contains", str(error)
assert raises(ValueError, compile_rule, {"op": 5}) and raises(ValueError, compile_rule, {"op": None}) and raises(ValueError, compile_rule, {"op": ["eq"]})
for bad in (None, 5, "eq", [], [leaf("eq", "a", 1)], {}, {"field": "a", "value": 1}, ("op", "eq")):
    assert raises(ValueError, compile_rule, bad), bad
for bad in ({"op": "eq", "field": "a"}, {"op": "eq", "value": 1}, {"op": "eq"}, {"op": "eq", "field": "a", "value": 1, "extra": 2},
            {"op": "eq", "field": "", "value": 1}, {"op": "eq", "field": 5, "value": 1}, {"op": "eq", "field": None, "value": 1},
            {"op": "eq", "field": "a", "value": 1.5}, {"op": "eq", "field": "a", "value": True}, {"op": "eq", "field": "a", "value": None}, {"op": "eq", "field": "a", "value": [1]},
            {"op": "lt", "field": "a", "values": [1]}, {"op": "eq", "field": "a", "value": 1, "values": [1]}):
    assert raises(ValueError, compile_rule, bad), bad
for bad in ({"op": "and"}, {"op": "and", "args": []}, {"op": "and", "args": "ab"}, {"op": "and", "args": leaf("eq", "a", 1)}, {"op": "and", "args": (leaf("eq", "a", 1),)},
            {"op": "or", "args": [5]}, {"op": "or", "args": [leaf("eq", "a", 1), None]}, {"op": "and", "args": [leaf("eq", "a", 1)], "extra": 1}, {"op": "and", "arg": leaf("eq", "a", 1)},
            {"op": "or", "args": [leaf("eq", "a", 1)], "arg": 1}):
    assert raises(ValueError, compile_rule, bad), bad
for bad in ({"op": "not"}, {"op": "not", "arg": 5}, {"op": "not", "args": [leaf("eq", "a", 1)]}, {"op": "not", "arg": leaf("eq", "a", 1), "extra": 1}, {"op": "not", "arg": {"op": "bad"}}):
    assert raises(ValueError, compile_rule, bad), bad
for bad in ({"op": "in", "field": "a"}, {"op": "in", "field": "a", "values": []}, {"op": "in", "field": "a", "values": [1.5]}, {"op": "in", "field": "a", "values": [True]},
            {"op": "in", "field": "a", "values": "abc"}, {"op": "in", "field": "a", "values": (1,)}, {"op": "in", "field": "", "values": [1]}, {"op": "in", "field": 3, "values": [1]},
            {"op": "in", "field": "a", "value": 1}, {"op": "in", "values": [1]}, {"op": "in", "field": "a", "values": [1], "extra": 1}, {"op": "in", "field": "a", "values": [1, None]}):
    assert raises(ValueError, compile_rule, bad), bad
assert raises(TypeError, compile_rule(leaf("eq", "a", 1)), None)''',
    solution=r'''MAX_DEPTH = 10

_COMPARE = {
    "eq": lambda a, b: a == b,
    "ne": lambda a, b: a != b,
    "lt": lambda a, b: a < b,
    "le": lambda a, b: a <= b,
    "gt": lambda a, b: a > b,
    "ge": lambda a, b: a >= b,
}


def _is_value(value):
    return type(value) is int or type(value) is str


def _check_keys(spec, keys):
    if set(spec) != {"op"} | set(keys):
        raise ValueError("wrong keys for op " + spec["op"])


def _compile(spec, depth):
    if depth > MAX_DEPTH:
        raise ValueError("rule is nested too deeply")
    if type(spec) is not dict or type(spec.get("op")) is not str:
        raise ValueError("a rule is a dict with an op")
    op = spec["op"]
    if op in ("and", "or"):
        _check_keys(spec, ["args"])
        if type(spec["args"]) is not list or not spec["args"]:
            raise ValueError("args must be a non-empty list")
        subs = [_compile(sub, depth + 1) for sub in spec["args"]]
        if op == "and":
            return lambda record: all(sub(record) for sub in subs)
        return lambda record: any(sub(record) for sub in subs)
    if op == "not":
        _check_keys(spec, ["arg"])
        sub = _compile(spec["arg"], depth + 1)
        return lambda record: not sub(record)
    if op in _COMPARE:
        _check_keys(spec, ["field", "value"])
        field, value = spec["field"], spec["value"]
        if type(field) is not str or not field or not _is_value(value):
            raise ValueError("bad field or value")
        compare = _COMPARE[op]

        def leaf(record):
            if field not in record or type(record[field]) is not type(value):
                return False
            return compare(record[field], value)

        return leaf
    if op == "in":
        _check_keys(spec, ["field", "values"])
        field, values = spec["field"], spec["values"]
        if type(field) is not str or not field:
            raise ValueError("bad field")
        if type(values) is not list or not values or not all(_is_value(v) for v in values):
            raise ValueError("values must be a non-empty list of ints and strings")
        allowed = list(values)

        def member(record):
            if field not in record:
                return False
            actual = record[field]
            return any(type(actual) is type(v) and actual == v for v in allowed)

        return member
    raise ValueError("unknown op: " + op)


def compile_rule(spec):
    return _compile(spec, 1)''',
    explanation=r'''Nothing here uses `eval`, and that is the point of the interpreter pattern for user-supplied rules: the only things a rule can do are the operations the compiler knows. The compiler turns every node into a small closure once, and the returned function only does lookups and comparisons, so a bad rule cannot fail later on some unlucky record.

The checks are strict by design. Exact key sets reject a typo such as `"vlaue"` instead of quietly ignoring it; `type(x) is int` keeps `True` out of numeric rules; and the type test inside the leaf means `eq` between `20` and `"20"` is `False` instead of an accidental match or a `TypeError` in production. The depth limit stops a hostile or generated rule from exhausting the stack, and copying `values` into `allowed` is what keeps the compiled rule independent of the dict you passed in.''',
    hints=[
        r'''Write a recursive `_compile(spec, depth)` that returns a closure; check the depth first.''',
        r'''Compare the key set with `set(spec) == {"op", ...}` to reject missing and extra keys together.''',
        r'''Inside the leaf, test `type(record[field]) is type(value)` before comparing.''',
    ],
),
]
