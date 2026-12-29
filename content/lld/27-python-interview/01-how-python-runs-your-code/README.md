> **Track:** [27 · Python Interview Questions](../README.md) · **Part 1 of 20**

# 27.1 · How Python Runs Your Code — Objects, Names and Bytecode

<!-- hero: lld -->
**Low-Level Design · Lecture 27.1 · 20 minutes** · Prerequisites: [Python Refresher: names, references and mutability](../../../learn/00-python-refresher/06-names-references-and-mutability/README.md) and [Track 27 overview](../README.md).

> [!sixty]
> 1. Python compiles source to **bytecode**, then the virtual machine runs it; there is no separate build step.
> 2. A `def` statement **executes** when reached: the function object is created and **default arguments are evaluated once**, at that moment.
> 3. Importing a module runs its top-level code once and caches it in `sys.modules`.
> 4. Names are looked up at call time, not at definition time.
> 5. Say it as: define time versus call time.

> [!TIP]
> **Study pack** · [Python interview guide · PDF](/notes/lld-study-pack/lld-27-python-interview.pdf)

## Roadmap

CPython compiles your source to **bytecode**, a virtual machine runs it, and at run time everything — numbers, functions, classes, modules — is an **object**, with variables being just **names bound to objects**.

After this lecture you will be able to:

- say "compiled to bytecode, then run by a virtual machine" and mean it
- explain a variable as a name bound to an object
- say when a default argument is evaluated and why it matters
- explain what the second `import` of a module does
- compare values with `==` and know why `is` is for `None`

> [!key] **Golden rule:** Say "compiled to bytecode, then interpreted by a VM" — never just "interpreted." And say "names bound to objects" — never "variables are boxes holding values." Those two phrases fix 80% of Python-internals questions.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Run the example below, then run the four-probe lab in section 4 (small-int identity, `LOAD_FAST` vs `LOAD_GLOBAL`, import caching, constant folding). Disassemble your own function with `python -m dis yourfile.py`. For the LLD side, sketch `Name → Object → Type` in [LLD Studio](/tools/lld-studio/).


## A puzzle: the default that ran before the function did

A module prints a line, defines a function whose default argument calls `print`, prints another line, then calls the function twice. In what order do the lines appear?

```python
print("module starts")


def f(x=print("default evaluated once, at def time")):
    print("body runs")


print("def finished")
f()
f()
```

<details>
<summary>Answer</summary>

```text
module starts
default evaluated once, at def time
def finished
body runs
body runs
```

The default expression is evaluated when `def` runs, so `default evaluated once, at def time` appears **before** `def finished` and never again. The body runs on each call (`body runs` twice). That is why a mutable default such as `[]` is shared across calls: it was created once, at definition time.

</details>

---

## 1. The smell: how this gets asked

- *"Is Python compiled or interpreted?"* (both, and the question is a bit loose)
- *"What's in a `.pyc` file? Why is there a `__pycache__`?"*
- *"What's the difference between a variable in Python and in C?"*
- *"Why is a local variable faster than a global one?"*
- *"What does `import` do the first time, and the second time?"*

The weak answer is a one-word label ("interpreted"). The strong answer walks the pipeline and mentions the object model.

**Step 1: Source to Bytecode**

```mermaid
flowchart TD
  Src["app.py source"] --> Parse["Parser -> AST"]
  Parse --> Comp["Compiler -> code object"]
  Comp --> Pyc["bytecode (__pycache__/*.pyc)"]
```

**Step 2: VM Execution**

```mermaid
flowchart TD
  Pyc["bytecode (__pycache__/*.pyc)"] --> VM["CPython VM evaluation loop"]
  VM --> Obj["Objects on heap (refcounted)"]
```

Names are *labels* stuck onto objects:

```mermaid
flowchart LR
  a["name: a"] --> L["list object\n[1, 2]"]
  b["name: b"] --> L
  c["name: c"] --> I["int object 10"]
```

`a` and `b` are two names for the **same** list; `c` points to an int. Assignment never copies; it only attaches a label.

---

## 2. The model in a table

| Question | Answer |
| :--- | :--- |
| What runs my code? | **CPython** (the reference implementation, in C). PyPy, Jython and others differ. |
| Compiled or interpreted? | Compiled to **bytecode** (a code object), then **interpreted** by the VM. |
| What is `__pycache__`? | Cached bytecode of *imported* modules, keyed by source mtime/hash and Python version. The script you run directly isn't cached. |
| What is a variable? | A **name** in a namespace (a dict) that refers to an object. |
| What is an object? | Identity (`id`), type (`type`), value, and a reference count in CPython. |
| What is a function? | An object (a `function` with a `__code__`). `def` is an *executable statement* that creates it. |
| What is a module? | An object, created on first import, cached in `sys.modules`. |

| Property | `id(x)` | `type(x)` | `x == y` | `x is y` |
| :--- | :--- | :--- | :--- | :--- |
| Meaning | identity (address in CPython) | the class | equal values (`__eq__`) | same object |

---

## 3. Walkthrough: from `python app.py` to output

1. **Start-up:** the interpreter initialises built-in types, `sys`, `sys.path`.
2. **Compile:** the file is tokenised, parsed into an **AST**, and compiled to a **code object** (bytecode + constants + names).
3. **Execute the module body** top to bottom in a fresh namespace (`__main__`). Each `def` and `class` statement runs *now*, creating function/class objects and binding names.
4. **Calls** push a **frame**; the VM executes bytecode instructions (`LOAD_FAST`, `CALL`, …).
5. **Imports** look in `sys.modules`; on a miss they find the file, compile (or load `.pyc`), execute the module body once, and cache the module object.

Why locals are faster: locals live in a fixed array in the frame (`LOAD_FAST`, index lookup); globals/builtins are dictionary lookups (`LOAD_GLOBAL`). Hot loops sometimes copy a global into a local for exactly this reason.

````carousel
```python
import dis
import sys


def area(width, height):
    scale = 2
    return width * height * scale


def main() -> None:
    # 1) Everything is an object
    for thing in (42, "hi", [1], area, sys, int):
        print(f"{type(thing).__name__:<10} -> has attributes: {len(dir(thing)) > 5}")

    # 2) Names are labels: assignment never copies
    a = [1, 2]
    b = a
    b.append(3)
    print("a:", a, "| same object:", a is b)

    # 3) Rebinding vs mutation
    n = 10
    m = n
    n += 1                      # ints are immutable: n is rebound to a NEW object
    print("n, m:", n, m)

    # 4) A function is an object with a code object
    print("name:", area.__name__, "| args:", area.__code__.co_varnames)

    # 5) Reference counts (CPython detail; getrefcount adds one temporary reference)
    lst = []
    before = sys.getrefcount(lst)
    alias = lst
    print("refcount grew by:", sys.getrefcount(lst) - before)
    del alias

    # 6) Bytecode: locals use LOAD_FAST
    ops = [i.opname for i in dis.get_instructions(area)]
    print("uses LOAD_FAST:", any(o.startswith("LOAD_FAST") for o in ops))

    # 7) def runs at definition time: the default is built ONCE
    def f(x=print("default evaluated")):
        return x
    print("defined, not yet called")
    f()


if __name__ == "__main__":
    main()
```
<!-- slide -->
```csharp
// C#: a variable IS a storage location with a static type.
int x = 10;           // the box holds the value 10
int y = x;            // copies the value
x++;                  // y is still 10

var list = new List<int> { 1, 2 };
var alias = list;     // copies the *reference* (like Python names)
alias.Add(3);
Console.WriteLine(list.Count);  // 3

// Compile step: C# -> IL (assembly) -> JIT -> machine code (see Track 26, lesson 01)
```
````

Expected output (the refcount line and ordering are CPython-specific):

```text
int        -> has attributes: True
str        -> has attributes: True
list       -> has attributes: True
function   -> has attributes: True
module     -> has attributes: True
type       -> has attributes: True
a: [1, 2, 3] | same object: True
n, m: 11 10
name: area | args: ('width', 'height', 'scale')
refcount grew by: 1
uses LOAD_FAST: True
default evaluated
defined, not yet called
```

The key lines: `n, m: 11 10` (rebinding), `same object: True` (aliasing), and `default evaluated` printing **before** `defined, not yet called` — `def` runs a default-argument expression at definition time.

---

## 4. Edges and traps

- **Small-integer and string interning.** `a = 256; b = 256; a is b` is `True` in CPython (cached small ints, −5…256), but `1000 is 1000` may be `False`. It's an implementation detail — never use `is` for values.
- **Compile-time constant folding.** `x = "a" + "b"` may be folded and interned, so `is` results vary between REPL and script.
- **`.pyc` files don't make scripts faster at runtime** — only import/start-up. The main script is recompiled every run.
- **"Interpreted" ≠ "no compile errors."** Syntax errors surface at compile time, before any code runs; name errors only when the line executes.
- **Import side effects.** A module body runs at first import; a second `import` is a dict lookup. Heavy top-level work slows start-up, so keep it in functions.
- **Reference counting is CPython-specific.** PyPy uses a tracing GC; don't rely on `__del__` timing.
- **`id()` is "address" only in CPython.** In an interview, say "identity".
- **Threads and the GIL** come from the same implementation (lesson 14) — they are not part of the *language*.

### Try it — four probes (runnable)

Save as `runs_your_code.py`. Each probe backs one answer from section 7, and each `assert` fails loudly if your mental model is wrong.

```python
import dis
import importlib
import sys
import types

# 1) Small-int caching: build the ints at run time so constant folding cannot interfere
a, b = int("256"), int("256")
c, d = int("1000"), int("1000")
print("256 is 256 ->", a is b)                     # True  (cached singleton in CPython)
print("1000 is 1000 ->", c is d, "| ==", c == d)   # False | True

# 2) LOAD_FAST (local) vs LOAD_GLOBAL (global): the same loop, two different opcodes
LIMIT = 3


def uses_global():
    total = 0
    for _ in range(1000):
        total += LIMIT            # global: dictionary lookup on every iteration
    return total


def uses_local(limit=LIMIT):      # default evaluated ONCE at def time -> becomes a local
    total = 0
    for _ in range(1000):
        total += limit            # local: slot in the frame's array
    return total


def count(fn, prefix):
    return sum(1 for ins in dis.get_instructions(fn) if ins.opname.startswith(prefix))


g_global, g_local = count(uses_global, "LOAD_GLOBAL"), count(uses_local, "LOAD_GLOBAL")
print("LOAD_GLOBAL in uses_global:", g_global, "| in uses_local:", g_local)   # 2 | 1
assert g_global > g_local and uses_global() == uses_local()

# 3) A module body runs once; the second import is a sys.modules lookup
mod = types.ModuleType("demo_mod")
exec("print('demo_mod body ran'); VALUE = 41", mod.__dict__)
sys.modules["demo_mod"] = mod
first = importlib.import_module("demo_mod")
second = importlib.import_module("demo_mod")
assert first is second is mod                      # the body does not run a second time

# 4) The compile step is visible: source -> code object -> exec
code = compile("answer = 6 * 7", "<demo>", "exec")
print("constants in the code object:", code.co_consts)   # 42 is already folded in
ns: dict = {}
exec(code, ns)
assert ns["answer"] == 42
print("ok")
```

Expected output:

```text
256 is 256 -> True
1000 is 1000 -> False | == True
LOAD_GLOBAL in uses_global: 2 | in uses_local: 1
demo_mod body ran
constants in the code object: (42, None)
ok
```

What to notice and try next:

1. **Why `int("1000")` and not `1000`?** The compiler folds identical constants inside one code object, so `x = 1000; y = 1000; x is y` can be `True` in a script and `False` in the REPL. Building the values at run time removes that noise.
2. **`LOAD_GLOBAL` count 2 vs 1.** The first is `range`; the second is `LIMIT` read on *every* iteration. Run `python -m dis` on each function and find `LOAD_FAST` in the second. Then time both with `timeit` — expect a modest gain, not a rewrite-worthy one (3.11+ caches global lookups).
3. **`co_consts` is `(42, None)`.** `6 * 7` was computed at compile time. Change it to `a * b` with names and watch `42` vanish from the constants.
4. **Delete the `sys.modules[...] = mod` line** and the lookup fails with `ModuleNotFoundError`; that dict *is* the import cache.

---

## 5. What you'd say in two minutes

> "CPython first compiles source into bytecode — an AST becomes a code object — and caches imported modules as `.pyc` in `__pycache__`. A virtual machine then interprets that bytecode, so it's both compiled and interpreted. At run time everything is an object with an identity, a type and a value; a variable isn't a box but a name bound to an object, which is why `b = a` makes an alias and why mutating through one name is visible through the other. `def` and `class` are executable statements that run when the module body runs, which is why default arguments are evaluated once, at definition time. Locals are array slots (`LOAD_FAST`) and globals are dict lookups, so local access is faster. Imports are cached in `sys.modules`, so a module body runs once."

---

## 6. Anti-patterns

| Anti-pattern | Why it fails | Better |
| :--- | :--- | :--- |
| `if x is 1000:` | Depends on caching; `SyntaxWarning` since 3.8 | `==` |
| Doing heavy work at import time | Slows start-up, hidden side effects, breaks tests | Put it in a function / lazy init |
| Relying on `__del__` for cleanup | Timing is implementation-defined | `with` / `try-finally` |
| Treating `id()` as meaningful data | Reused after objects die | Use your own IDs |
| "It's interpreted, so it's slow" | Imprecise | Profile; use the right tool (C extensions, asyncio, processes) |

---

## 7. Interview questions

<details>
<summary><strong>1. Is Python compiled or interpreted? [BASIC]</strong></summary>

Both. CPython compiles source to bytecode (a code object), and a virtual machine interprets that bytecode. `.pyc` files cache the bytecode for imported modules.

</details>

<details>
<summary><strong>2. What is a variable in Python? [BASIC]</strong></summary>

A name in a namespace bound to an object. Assignment binds (or rebinds) the name; it doesn't copy the object. Types belong to objects, not names.

</details>

<details>
<summary><strong>3. What's in `__pycache__`? [BASIC]</strong></summary>

Compiled bytecode for imported modules, named like `module.cpython-313.pyc`, validated against the source's timestamp/hash. It speeds up *loading*, not execution.

</details>

<details>
<summary><strong>4. Why is `def f(x=[])` dangerous? [TRICKY]</strong></summary>

`def` executes when the module body runs, evaluating the default **once**; every call without `x` shares that one list. Use `None` and create a new list inside the function.

</details>

<details>
<summary><strong>5. What happens on the second `import foo`? [BASIC]</strong></summary>

Python finds `foo` in `sys.modules` and returns the cached module object; the module body doesn't run again. `importlib.reload` forces re-execution.

</details>

<details>
<summary><strong>6. Why is accessing a local faster than a global? [TRICKY]</strong></summary>

Locals compile to `LOAD_FAST`, an index into the frame's array. Globals and builtins compile to `LOAD_GLOBAL`, which does dictionary lookups (with caching in newer versions, but still more work).

</details>

<details>
<summary><strong>7. `a = 256; b = 256; a is b` → True, but with 1000 → maybe False. Why? [TRICKY]</strong></summary>

CPython preallocates small ints (−5…256) as singletons. Larger ints are separate objects unless the compiler folds identical constants in one code object. It's an implementation detail — compare with `==`.

</details>

---

## 8. One-page cheat sheet

```text
Pipeline   source -> AST -> code object (bytecode) -> VM loop       (.pyc cache for imports)
Object     identity (id) + type + value (+ refcount in CPython)
Variable   name -> object. Assignment = bind, never copy.
Function   object; `def` executes at definition time (defaults evaluated once)
Module     object; body runs once; cached in sys.modules
Fast/slow  LOAD_FAST (local) < LOAD_GLOBAL (global/builtin)
Tools      dis.dis(f), sys.getrefcount(x), id(x), python -X importtime
Say        "compiled to bytecode, interpreted by a VM"; "names bound to objects"
Never      use `is` to compare values (only None/singletons)
```

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Import System: Run a Module Body Once](/practice/code/py-mini-import-cache/):** Build a small importer that runs each module body once, caches it before the body runs, and forgets a module whose body failed.
- **[Find the Defaults That Are Shared Between Calls](/practice/code/py-shared-default-finder/):** Write a checker that lists the parameters of a function whose default value is one mutable object created at definition time.
- **[Which Names Point at the Same Object?](/practice/code/py-alias-groups/):** Given a namespace, group the names that are bound to one and the same object, the way a variable is a name and not a box.

More practice on the same ideas:

- **[A Fresh List Each Call](/practice/code/fresh-tag-list/):** avoid the shared default list.
- **[Independent Settings](/practice/code/independent-settings/):** make objects that do not share state.
- **[Count Distinct Objects](/practice/code/count-distinct-objects/):** see what is one object and what is many.
- **[Make a Counter](/practice/code/make-counter/):** create a function with its own state.

For more practice, take the full quiz set [Python interview: how Python runs your code](/practice/quiz/python-interview-how-python-runs/) (16 questions).

## Quiz

<details>
<summary><strong>1. Does Python compile source code before running it?</strong></summary>

Yes. CPython compiles source code to an AST and then to **bytecode** (stored in a code object and cached as `.pyc` files in `__pycache__` for imported modules) before the virtual machine executes it.

</details>

<details>
<summary><strong>2. When are default argument expressions evaluated in a `def` statement?</strong></summary>

Once, at **definition time** when the `def` statement executes, not on each function call. That is why a mutable default like `[]` is shared across calls.

</details>

<details>
<summary><strong>3. What happens on the second `import mymodule` in the same process?</strong></summary>

Python finds `"mymodule"` in `sys.modules` and returns the cached module object without re-executing the module's top-level code.

</details>

<details>
<summary><strong>4. Why are local variable lookups (`LOAD_FAST`) faster than global lookups (`LOAD_GLOBAL`)?</strong></summary>

Local variables are stored in a fixed-size array on the frame and accessed by integer index (`LOAD_FAST`), whereas globals and builtins require dictionary lookups (`LOAD_GLOBAL`).

</details>

<details>
<summary><strong>5. When should you use `is` instead of `==`?</strong></summary>

Use `is` only to check object identity with singletons like `None` (`x is None`) or sentinel objects. Always use `==` for value equality.

</details>

<details>
<summary><strong>6. Does `b = a` copy the object that `a` refers to?</strong></summary>

No. Assignment binds the name `b` to the exact same object that `a` refers to; it never copies data.

</details>

For more practice, take the full 16-question quiz: [How Python Runs Your Code](/practice/quiz/lld-py-01-how-python-runs/).

> [!cheatsheet] How Python Runs Your Code — Master Cheat Sheet
> ### 1. Execution Pipeline & Bytecode
> - **Source to VM:** Source → Parser (AST) → Compiler (code object / bytecode) → CPython VM evaluation loop.
> - **`.pyc` Cache:** `__pycache__/*.pyc` caches bytecode of *imported* modules (keyed by Python version and source hash/mtime) to speed up loading, not runtime execution.
> - **Modules:** Top-level code executes once on first `import`; subsequent imports return the cached module from `sys.modules`.
>
> ### 2. Names, Objects & Lookups
> - **Names vs Boxes:** Variables are names in a namespace bound to heap objects; every object has `id`, `type`, value, and refcount.
> - **Definition Time vs Call Time:** `def` and `class` are executable statements; default arguments are evaluated once at `def` time, while body names are resolved at call time.
> - **Fast vs Slow:** Locals use `LOAD_FAST` (frame array index); globals/builtins use `LOAD_GLOBAL` (dict lookup).
>
> ### 3. Interview Checklist
> - [ ] Describe Python as "compiled to bytecode, then executed by a VM"
> - [ ] Explain variables as labels/names bound to objects, not memory boxes
> - [ ] Spot shared mutable defaults (`def f(x=[])`) and replace with `None`
> - [ ] Use `==` for values and `is` only for `None` / sentinels

## Check yourself

> [!check]
> - I can say "compiled to bytecode, then run by a virtual machine" and mean it
> - I can explain a variable as a name bound to an object
> - I can say when a default argument is evaluated and why it matters
> - I can explain what the second `import` of a module does
> - I can compare values with `==` and know why `is` is for `None`

## Go deeper on the site

- [27.2 · Mutability, Identity and Copying](../02-mutability-identity-and-copying/README.md): the next lecture
- [Track 27 overview](../README.md)

## Further reading

- [Python reference: execution model](https://docs.python.org/3/reference/executionmodel.html)
- [`dis` — disassembler for Python bytecode](https://docs.python.org/3/library/dis.html)
- [Ned Batchelder — Facts and myths about Python names and values](https://nedbatchelder.com/text/names.html)

## Summary

- **Two-step execution:** CPython compiles source to bytecode (cached as `.pyc` for imported modules) and runs it in a virtual machine.
- **Names bound to objects:** Assignment binds a label to an object without copying; `==` checks value equality while `is` checks identity.
- **Definition time vs call time:** `def` executes when reached and evaluates default arguments once, which causes the mutable default trap.
- **Cached imports & fast locals:** `sys.modules` caches imported modules after their first run, and local variables use fast array-indexed `LOAD_FAST` lookups.

## Next

**[27.2 · Mutability, Identity and Copying](../02-mutability-identity-and-copying/README.md)**: what is shared, what is copied, and why `is` is not `==`.
