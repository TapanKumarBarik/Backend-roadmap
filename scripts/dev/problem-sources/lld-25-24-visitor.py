# LLD 25.24 (Visitor): new operations on a fixed document tree, a reflective visit() that walks the class hierarchy, and a folder that builds a new expression tree without touching the old one.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-24-visitor.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/24-visitor/README.md'

DOC_NODES = r'''class Node:
    def accept(self, visitor):
        raise NotImplementedError


class Heading(Node):
    def __init__(self, level, text):
        if type(level) is not int or not 1 <= level <= 3 or type(text) is not str:
            raise ValueError("a heading needs a level 1-3 and a text")
        self.level = level
        self.text = text

    def accept(self, visitor):
        return visitor.visit_heading(self)


class Paragraph(Node):
    def __init__(self, text):
        if type(text) is not str:
            raise ValueError("a paragraph needs a text")
        self.text = text

    def accept(self, visitor):
        return visitor.visit_paragraph(self)


class Link(Node):
    def __init__(self, text, url):
        if type(text) is not str or type(url) is not str or not url.startswith(("http://", "https://")):
            raise ValueError("a link needs a text and an http(s) url")
        self.text = text
        self.url = url

    def accept(self, visitor):
        return visitor.visit_link(self)


class Document(Node):
    def __init__(self, *children):
        for child in children:
            if not isinstance(child, Node):
                raise TypeError("a document holds nodes")
        self.children = list(children)

    def accept(self, visitor):
        return visitor.visit_document(self)
'''

EXPR_NODES = r'''class Expr:
    def accept(self, visitor):
        raise NotImplementedError

    def __eq__(self, other):
        return type(self) is type(other) and self.__dict__ == other.__dict__

    def __repr__(self):
        return type(self).__name__ + "(" + ", ".join(repr(v) for v in self.__dict__.values()) + ")"


class Num(Expr):
    def __init__(self, value):
        if type(value) is not int:
            raise TypeError("a number is an int")
        self.value = value

    def accept(self, visitor):
        return visitor.visit_num(self)


class Var(Expr):
    def __init__(self, name):
        if type(name) is not str or not name:
            raise TypeError("a variable has a name")
        self.name = name

    def accept(self, visitor):
        return visitor.visit_var(self)


class Add(Expr):
    def __init__(self, left, right):
        if not isinstance(left, Expr) or not isinstance(right, Expr):
            raise TypeError("operands are expressions")
        self.left = left
        self.right = right

    def accept(self, visitor):
        return visitor.visit_add(self)


class Mul(Expr):
    def __init__(self, left, right):
        if not isinstance(left, Expr) or not isinstance(right, Expr):
            raise TypeError("operands are expressions")
        self.left = left
        self.right = right

    def accept(self, visitor):
        return visitor.visit_mul(self)
'''

PROBLEMS = [
P(
    slug='visitor-document-renderers', title='Visitor: Three New Operations on a Fixed Document Tree', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='The node classes are given and stay closed; write an HTML renderer, a text renderer and a link collector as visitors.',
    related=[
        {'slug': 'lld-expression-visitor', 'why': 'Visitors on an expression tree.'},
        {'slug': 'cart-visitors', 'why': 'Several visitors over one set of items.'},
    ],
    statement=r'''The starter holds a small document tree. The classes `Heading(level, text)` (level 1 to 3), `Paragraph(text)`, `Link(text, url)` and `Document(*children)` are finished and must **not** be changed: each has `accept(visitor)` that calls `visitor.visit_heading(node)`, `visit_paragraph`, `visit_link` or `visit_document` and returns its result. Write three visitors (each returns a value from every `visit_...` method):

- **`HtmlRenderer`**: heading `<h2>text</h2>` (the tag number is the level), paragraph `<p>text</p>`, link `<a href="url">text</a>`. Texts and urls are escaped with `html.escape` (quotes too). A document is `<article>` + `"\n"` + its children's results joined with `"\n"` + `"\n"` + `</article>`; an empty document is `<article></article>`.
- **`TextRenderer`**: heading `"#" * level + " " + text`, paragraph `text`, link `text (url)`. A document joins its children's results with a blank line (`"\n\n"`); an empty one is `""`.
- **`LinkCollector`**: heading and paragraph give `[]`, a link gives `[(text, url)]`, a document gives all links of its children, in order, including links of documents nested inside it.

Documents may be nested: a `Document` inside a `Document` is rendered like any child.

**Examples**

```python
doc = Document(Heading(1, "Hi"), Link("a & b", "https://x.io"))
doc.accept(TextRenderer())    # '# Hi\n\na & b (https://x.io)'
```''',
    starter=DOC_NODES + r'''

class HtmlRenderer:
    ...


class TextRenderer:
    ...


class LinkCollector:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

h = Heading(2, "Q&A <1>")
p = Paragraph('say "hi" & \'bye\'')
l = Link("a & b", "https://x.io/?a=1&b=\"2\"")
html_r, text_r, links = HtmlRenderer(), TextRenderer(), LinkCollector()
assert h.accept(html_r) == "<h2>Q&amp;A &lt;1&gt;</h2>"
assert Heading(1, "T").accept(html_r) == "<h1>T</h1>" and Heading(3, "T").accept(html_r) == "<h3>T</h3>"
assert p.accept(html_r) == "<p>say &quot;hi&quot; &amp; &#x27;bye&#x27;</p>"
assert l.accept(html_r) == '<a href="https://x.io/?a=1&amp;b=&quot;2&quot;">a &amp; b</a>'
assert h.accept(text_r) == "## Q&A <1>" and Heading(1, "T").accept(text_r) == "# T" and Heading(3, "T").accept(text_r) == "### T"
assert p.accept(text_r) == 'say "hi" & \'bye\'' and l.accept(text_r) == "a & b (https://x.io/?a=1&b=\"2\")"
assert h.accept(links) == [] and p.accept(links) == [] and l.accept(links) == [("a & b", "https://x.io/?a=1&b=\"2\"")]

doc = Document(Heading(1, "Hi"), Paragraph("one"), Link("site", "http://s.io"), Paragraph("two"))
assert doc.accept(html_r) == '<article>\n<h1>Hi</h1>\n<p>one</p>\n<a href="http://s.io">site</a>\n<p>two</p>\n</article>'
assert doc.accept(text_r) == "# Hi\n\none\n\nsite (http://s.io)\n\ntwo"
assert doc.accept(links) == [("site", "http://s.io")]
assert Document().accept(html_r) == "<article></article>" and Document().accept(text_r) == "" and Document().accept(links) == []
assert Document(Paragraph("only")).accept(html_r) == "<article>\n<p>only</p>\n</article>" and Document(Paragraph("only")).accept(text_r) == "only"

nested = Document(Link("a", "http://a.io"), Document(Heading(2, "In"), Link("b", "https://b.io"), Document(Link("c", "http://c.io"))), Link("d", "http://d.io"))
assert nested.accept(links) == [("a", "http://a.io"), ("b", "https://b.io"), ("c", "http://c.io"), ("d", "http://d.io")]
assert nested.accept(html_r) == '<article>\n<a href="http://a.io">a</a>\n<article>\n<h2>In</h2>\n<a href="https://b.io">b</a>\n<article>\n<a href="http://c.io">c</a>\n</article>\n</article>\n<a href="http://d.io">d</a>\n</article>'
assert nested.accept(text_r) == "a (http://a.io)\n\n## In\n\nb (https://b.io)\n\nc (http://c.io)\n\nd (http://d.io)"
assert Document(Document(), Document()).accept(text_r) == "\n\n" and Document(Document()).accept(html_r) == "<article>\n<article></article>\n</article>"
assert Document(Document(), Paragraph("x")).accept(links) == []
assert Document(Link("a", "http://a.io"), Document(Link("a", "http://a.io"))).accept(links) == [("a", "http://a.io"), ("a", "http://a.io")]

# one visitor object can be used many times and does not remember earlier trees
assert doc.accept(links) == [("site", "http://s.io")] and nested.accept(links)[0] == ("a", "http://a.io") and len(nested.accept(links)) == 4
assert doc.accept(html_r) == doc.accept(html_r)
assert HtmlRenderer().visit_paragraph(Paragraph("<b>")) == "<p>&lt;b&gt;</p>"
assert raises(ValueError, Heading, 4, "x") and raises(TypeError, Document, "text")''',
    solution=DOC_NODES + r'''

from html import escape


class HtmlRenderer:
    def visit_heading(self, node):
        return "<h%d>%s</h%d>" % (node.level, escape(node.text), node.level)

    def visit_paragraph(self, node):
        return "<p>" + escape(node.text) + "</p>"

    def visit_link(self, node):
        return '<a href="' + escape(node.url) + '">' + escape(node.text) + "</a>"

    def visit_document(self, node):
        if not node.children:
            return "<article></article>"
        return "<article>\n" + "\n".join(child.accept(self) for child in node.children) + "\n</article>"


class TextRenderer:
    def visit_heading(self, node):
        return "#" * node.level + " " + node.text

    def visit_paragraph(self, node):
        return node.text

    def visit_link(self, node):
        return node.text + " (" + node.url + ")"

    def visit_document(self, node):
        return "\n\n".join(child.accept(self) for child in node.children)


class LinkCollector:
    def visit_heading(self, node):
        return []

    def visit_paragraph(self, node):
        return []

    def visit_link(self, node):
        return [(node.text, node.url)]

    def visit_document(self, node):
        found = []
        for child in node.children:
            found.extend(child.accept(self))
        return found''',
    explanation=r'''The point of the pattern is in what did **not** change: `Heading`, `Link` and the other nodes were finished before any renderer existed, and a fourth operation (a word counter, a table of contents) would be a fourth class, not an edit to every node. The price is the `accept` method on each node, which turns "what kind of node is this?" into a method call (`visit_link`) without any `isinstance` chain.

Notice how each visitor handles the container. `visit_document` is the only place that walks the children, and it does so by calling `child.accept(self)`, which is why nesting works for free. The visitors keep no state between calls, so one `HtmlRenderer` can render any number of trees; a visitor that needs to accumulate (a counter) should create its state per run.''',
    hints=[
        r'''In `visit_document`, call `child.accept(self)` for every child; never test the child's type.''',
        r'''Use `html.escape(text)` for the text and the url; it escapes quotes by default.''',
        r'''`LinkCollector.visit_document` should extend one list with each child's list.''',
    ],
),
P(
    slug='visitor-dispatch-by-class', title='Visitor: A visit() That Finds the Method by Class Name', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Build the base class behind ast.NodeVisitor: find visit_<ClassName>, fall back along the class hierarchy, and call a hook when nothing matches.',
    related=[
        {'slug': 'lld-expression-visitor', 'why': 'Visitors that dispatch on node type.'},
        {'slug': 'cart-visitors', 'why': 'Another set of visitors.'},
    ],
    statement=r'''Write `Visitor`, a base class whose `visit(node)` picks the method by the node's class, so the nodes need no `accept` at all.

- For `node`, look at `type(node).__mro__` in order (the class itself first, then its parents, ending with `object`). For the first class `C` for which the visitor has a **callable** attribute named `"visit_" + C.__name__`, call it with the node and return its result.
- If no class matches, call `self.generic_visit(node)` and return its result. The default `generic_visit` raises `TypeError("no visit method for <ClassName>")`; a subclass may override it.
- Attributes that are not callable (for example `visit_Circle = 5`) are skipped.
- A subclass of the visitor may add or override `visit_...` methods; nothing is cached across calls.

**Examples**

```python
class Area(Visitor):
    def visit_Circle(self, c): return 3 * c.r * c.r
    def visit_Shape(self, s): return 0

Area().visit(Circle(2))    # 12
Area().visit(Square(2))    # 0   (Square is a Shape)
```''',
    starter=r'''class Visitor:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Shape:
    pass

class Circle(Shape):
    def __init__(self, r):
        self.r = r

class Square(Shape):
    def __init__(self, s):
        self.s = s

class Cube(Square):
    pass

class Other:
    pass

class Area(Visitor):
    def visit_Circle(self, c):
        return 3 * c.r * c.r
    def visit_Square(self, s):
        return s.s * s.s
    def visit_Shape(self, s):
        return 0

a = Area()
assert a.visit(Circle(2)) == 12 and a.visit(Square(3)) == 9
assert a.visit(Cube(4)) == 16
assert a.visit(Shape()) == 0
try:
    a.visit(Other())
    raise AssertionError("no error")
except TypeError as error:
    assert str(error) == "no visit method for Other", str(error)
assert raises(TypeError, a.visit, 5) and raises(TypeError, a.visit, None)
try:
    Visitor().visit(Circle(1))
    raise AssertionError("no error")
except TypeError as error:
    assert str(error) == "no visit method for Circle"

class Names(Visitor):
    def visit_int(self, n):
        return "int"
    def visit_object(self, o):
        return "object"
    def visit_NoneType(self, n):
        return "none"
    def visit_bool(self, b):
        return "bool"

n = Names()
assert n.visit(3) == "int" and n.visit("s") == "object" and n.visit(None) == "none"
assert n.visit(True) == "bool" and n.visit(2.5) == "object" and n.visit(Circle(1)) == "object"

class Fallback(Visitor):
    def generic_visit(self, node):
        return "default:" + type(node).__name__
    def visit_Circle(self, c):
        return "circle"

f = Fallback()
assert f.visit(Circle(1)) == "circle" and f.visit(Square(1)) == "default:Square" and f.visit(7) == "default:int"

class Skip(Visitor):
    visit_Circle = 5
    visit_Shape = None
    def visit_object(self, o):
        return "object"
assert Skip().visit(Circle(1)) == "object"

class Mixed(Visitor):
    visit_Circle = 5
    def visit_Shape(self, s):
        return "shape"
assert Mixed().visit(Circle(1)) == "shape"

class Counter(Visitor):
    def __init__(self):
        self.seen = []
    def visit_Circle(self, c):
        self.seen.append("circle")
        return len(self.seen)
    def visit_Shape(self, s):
        self.seen.append("shape")
        return -len(self.seen)
c = Counter()
assert c.visit(Circle(1)) == 1 and c.visit(Square(1)) == -2 and c.visit(Circle(1)) == 3 and c.seen == ["circle", "shape", "circle"]

class Tree(Visitor):
    def visit_list(self, items):
        return sum(self.visit(i) for i in items)
    def visit_int(self, n):
        return n
    def visit_tuple(self, items):
        return max(self.visit(i) for i in items)
assert Tree().visit([1, [2, (3, 9)], 4]) == 16

class Late(Visitor):
    pass
late = Late()
assert raises(TypeError, late.visit, Circle(1))
Late.visit_Circle = lambda self, c: "added"
assert late.visit(Circle(1)) == "added"
del Late.visit_Circle
assert raises(TypeError, late.visit, Circle(1))
class Returns(Visitor):
    def visit_Circle(self, c):
        return None
assert Returns().visit(Circle(1)) is None''',
    solution=r'''class Visitor:
    def visit(self, node):
        for cls in type(node).__mro__:
            method = getattr(self, "visit_" + cls.__name__, None)
            if callable(method):
                return method(node)
        return self.generic_visit(node)

    def generic_visit(self, node):
        raise TypeError("no visit method for " + type(node).__name__)''',
    explanation=r'''This is `ast.NodeVisitor` in six lines. Instead of each node having `accept`, the visitor looks at the node's class and finds the method by name. Walking `__mro__` gives inheritance for free: `Cube` has no `visit_Cube`, so the walk reaches `Square` and uses `visit_Square`; a plain `Shape` falls back to `visit_Shape`; `visit_object` would catch everything.

The `callable` check and the lack of a cache are deliberate. A class attribute that is not a method must not hide a parent's real handler, and a visitor that gains a method later (as `Late` does) must start using it at once. `generic_visit` is the extension point: it raises by default so a forgotten node type is a loud error, and a subclass can override it to ignore unknown nodes or to walk their children.''',
    hints=[
        r'''Loop over `type(node).__mro__` and build the name with `"visit_" + cls.__name__`.''',
        r'''Use `getattr(self, name, None)` and `callable` so a non-method attribute is skipped.''',
        r'''Call `self.generic_visit(node)` after the loop, and make the default raise `TypeError`.''',
    ],
),
P(
    slug='visitor-fold-and-evaluate', title='Visitor: Fold Constants Into a New Tree, Then Evaluate', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write two visitors for a closed expression tree: one that builds a simplified new tree (the old one stays untouched) and one that computes a value.',
    related=[
        {'slug': 'lld-expression-visitor', 'why': 'More visitors on an expression tree.'},
        {'slug': 'lld-spreadsheet', 'why': 'Cells that evaluate expressions.'},
    ],
    statement=r'''The starter holds expression nodes `Num(value)` (an int), `Var(name)`, `Add(left, right)` and `Mul(left, right)`. They are finished, compare equal when their type and fields are equal, and each has `accept(visitor)` calling `visit_num`, `visit_var`, `visit_add` or `visit_mul`. Do not change them. Write two visitors:

- **`Folder`**: `node.accept(Folder())` returns a **new** simplified tree. It simplifies bottom-up (children first) and then applies, to the result:
  - `Add` of two `Num` becomes one `Num` with the sum; `Mul` of two `Num` becomes their product;
  - `Add(Num(0), x)` and `Add(x, Num(0))` become `x`;
  - `Mul(Num(1), x)` and `Mul(x, Num(1))` become `x`;
  - `Mul(Num(0), x)` and `Mul(x, Num(0))` become `Num(0)`.
  `Num` and `Var` stay as they are. The tree you were given must not be changed.
- **`Evaluator(env)`**: `env` is a dict of variable values (each an `int`; anything else raises `TypeError` when the evaluator is created). Evaluating a `Var` that is not in `env` raises `ValueError("unbound: <name>")`. `Num` gives its value, `Add` the sum, `Mul` the product.

**Examples**

```python
tree = Add(Mul(Num(2), Num(3)), Mul(Num(1), Var("x")))
tree.accept(Folder())            # Add(Num(6), Var('x'))
tree.accept(Evaluator({"x": 4})) # 10
```''',
    starter=EXPR_NODES + r'''

class Folder:
    ...


class Evaluator:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def fold(t):
    return t.accept(Folder())

x, y = Var("x"), Var("y")
assert fold(Num(5)) == Num(5) and fold(x) == x
assert fold(Add(Num(2), Num(3))) == Num(5) and fold(Mul(Num(2), Num(3))) == Num(6)
assert fold(Add(Num(0), x)) == x and fold(Add(x, Num(0))) == x
assert fold(Mul(Num(1), x)) == x and fold(Mul(x, Num(1))) == x
assert fold(Mul(Num(0), x)) == Num(0) and fold(Mul(x, Num(0))) == Num(0)
assert fold(Add(x, y)) == Add(x, y) and fold(Mul(x, y)) == Mul(x, y)
assert fold(Add(Num(2), x)) == Add(Num(2), x) and fold(Mul(x, Num(3))) == Mul(x, Num(3))
assert fold(Add(Mul(Num(2), Num(3)), Mul(Num(1), x))) == Add(Num(6), x)
assert fold(Add(Add(Num(1), Num(2)), Add(x, Num(0)))) == Add(Num(3), x)
assert fold(Mul(Add(Num(1), Num(-1)), x)) == Num(0)
assert fold(Add(Mul(x, Num(0)), Num(7))) == Num(7)
assert fold(Add(Mul(Num(0), Add(x, y)), Mul(Num(1), Mul(Num(1), y)))) == y
assert fold(Mul(Add(Num(2), Num(3)), Add(Num(0), Add(x, Num(0))))) == Mul(Num(5), x)
assert fold(Add(Num(0), Num(0))) == Num(0) and fold(Mul(Num(1), Num(1))) == Num(1) and fold(Mul(Num(0), Num(0))) == Num(0)
assert fold(Add(Num(-2), Num(2))) == Num(0) and fold(Mul(Num(-2), Num(3))) == Num(-6)
assert fold(Add(Num(1), Add(Num(2), x))) == Add(Num(1), Add(Num(2), x))
assert fold(Add(Add(x, Num(0)), Add(y, Num(0)))) == Add(x, y)

tree = Add(Mul(Num(2), Num(3)), Mul(Num(1), Var("x")))
copy_before = repr(tree)
result = fold(tree)
assert repr(tree) == copy_before and tree == Add(Mul(Num(2), Num(3)), Mul(Num(1), Var("x")))
assert result == Add(Num(6), Var("x")) and result is not tree
assert tree.left == Mul(Num(2), Num(3)) and tree.right == Mul(Num(1), Var("x"))
shared = Add(Num(1), Num(1))
both = Add(shared, shared)
assert fold(both) == Num(4) and both.left is shared and shared == Add(Num(1), Num(1))
assert fold(fold(tree)) == fold(tree)

env = {"x": 4, "y": -3}
ev = Evaluator(env)
assert Num(7).accept(ev) == 7 and x.accept(ev) == 4 and y.accept(ev) == -3
assert tree.accept(Evaluator({"x": 4})) == 10
big = Add(Mul(Add(x, Num(2)), y), Mul(x, Mul(y, Num(5))))
assert big.accept(ev) == (4 + 2) * -3 + 4 * (-3 * 5) == -78
assert big.accept(ev) == fold(big).accept(ev)
assert Mul(Num(0), x).accept(Evaluator({"x": 9})) == 0
assert fold(Mul(Num(0), x)).accept(Evaluator({})) == 0
for expr in (tree, big, Add(Mul(Num(0), x), Num(3)), Mul(Add(Num(1), Num(2)), Add(x, Num(0)))):
    assert expr.accept(ev) == fold(expr).accept(ev)
try:
    Add(x, Num(1)).accept(Evaluator({}))
    raise AssertionError("no error")
except ValueError as error:
    assert str(error) == "unbound: x", str(error)
try:
    Add(Num(1), Mul(Num(2), Var("zed"))).accept(Evaluator({"x": 1}))
    raise AssertionError("no error")
except ValueError as error:
    assert str(error) == "unbound: zed"
assert Num(3).accept(Evaluator({})) == 3
assert raises(ValueError, x.accept, Evaluator({"y": 1}))
for bad in ({"x": 1.5}, {"x": "1"}, {"x": None}, {"x": True}, {"a": 1, "x": [1]}):
    assert raises(TypeError, Evaluator, bad), bad
e2 = Evaluator({"x": 1})
assert x.accept(e2) == 1 and Add(x, x).accept(e2) == 2 and Add(x, x).accept(e2) == 2
env2 = {"x": 1}
e3 = Evaluator(env2)
env2["x"] = 100
assert x.accept(e3) == 1''',
    solution=EXPR_NODES + r'''

class Folder:
    def visit_num(self, node):
        return node

    def visit_var(self, node):
        return node

    def visit_add(self, node):
        left = node.left.accept(self)
        right = node.right.accept(self)
        if isinstance(left, Num) and isinstance(right, Num):
            return Num(left.value + right.value)
        if left == Num(0):
            return right
        if right == Num(0):
            return left
        return Add(left, right)

    def visit_mul(self, node):
        left = node.left.accept(self)
        right = node.right.accept(self)
        if isinstance(left, Num) and isinstance(right, Num):
            return Num(left.value * right.value)
        if left == Num(0) or right == Num(0):
            return Num(0)
        if left == Num(1):
            return right
        if right == Num(1):
            return left
        return Mul(left, right)


class Evaluator:
    def __init__(self, env):
        for value in env.values():
            if type(value) is not int:
                raise TypeError("values are ints")
        self._env = dict(env)

    def visit_num(self, node):
        return node.value

    def visit_var(self, node):
        if node.name not in self._env:
            raise ValueError("unbound: " + node.name)
        return self._env[node.name]

    def visit_add(self, node):
        return node.left.accept(self) + node.right.accept(self)

    def visit_mul(self, node):
        return node.left.accept(self) * node.right.accept(self)''',
    explanation=r'''Both visitors return something different from the same tree: `Folder` returns a **tree**, `Evaluator` returns a **number**. That is what a visitor buys you; the four node classes were written once and neither operation touches them.

`Folder` builds new nodes instead of editing old ones, so the caller's tree (and any subtree shared between two parents, like `shared` in the test) stays exactly as it was. The order inside `visit_mul` matters: two numbers are multiplied first, and a zero is checked before a one, so `Mul(Num(0), Num(1))` is `Num(0)` through the first rule and `Mul(x, Num(0))` never returns `x`. The final check in the tests (a tree and its folded version evaluate the same) is the property that justifies every rewrite rule.''',
    hints=[
        r'''Fold the children first by calling `child.accept(self)`, then decide about the node itself.''',
        r'''Apply the "two numbers" rule before the 0 and 1 rules.''',
        r'''Copy `env` in `Evaluator.__init__` and check each value's type with `type(v) is int`.''',
    ],
),
]
