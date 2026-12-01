> **Track:** [32 · OOP Pillar 4: Polymorphism](../README.md) · **Part 3 of 4**

# 32.3 · Pitfalls, Anti-Patterns & Spoken Answer

## 7. Pitfalls, edge cases and anti-patterns

### Pitfalls

**1. `isinstance` chains.** This is the ladder in a different costume, and it has the same cost:

```python
def area_bad(shape):
    if isinstance(shape, Circle):
        return 3.14159 * shape.r ** 2
    elif isinstance(shape, Square):
        return shape.s ** 2
    raise TypeError("unknown shape")
```

Every new shape reopens `area_bad`. Give each shape an `area()` method instead.

**2. Liskov Substitution Principle (LSP) violations.** A child must work anywhere its parent works. If it cannot, the polymorphic call blows up in the caller:

```python
class Bird:
    def fly(self):
        return "flying"


class Penguin(Bird):
    def fly(self):
        raise NotImplementedError("penguins cannot fly")   # breaks callers


def launch(birds):
    return [b.fly() for b in birds]    # crashes when it meets a Penguin
```

The fix is in the model: do not put `fly()` on a base class that includes non-fliers. Make `FlyingBird` a separate type, or use composition.

**3. Overriding with a different meaning.** If `Stack.add()` pushes on top but `SafeStack.add()` appends at the bottom, the name lies. An override must keep the *meaning* (the contract), may accept more, and may promise more, but must never demand more or promise less.

**4. Calling an overridable method from a constructor.** The parent constructor runs *before* the child has set up its fields:

```python
class Report:
    def __init__(self):
        self.title = self.make_title()   # calls an overridable method

    def make_title(self):
        return "Report"


class SalesReport(Report):
    def __init__(self, region):
        super().__init__()
        self.region = region

    def make_title(self):
        return f"Sales for {self.region}"   # self.region is not set yet!
```

Running `SalesReport("EU")` raises `AttributeError: 'SalesReport' object has no attribute 'region'`. In C# it is even sneakier: the override runs, but the child's fields still hold their default values (`null`, `0`), so you get silent wrong results instead of a crash. Rule: **constructors should not call virtual methods.** Set data first, compute titles lazily or in a factory method.

**5. Forgetting `override` in C#.** Missing the keyword compiles with warning CS0108 and silently becomes `new`. A base-typed collection then runs the base code. Treat that warning as an error.

### Edge cases interviewers push on

- **Can you override a static method?** No. Static methods belong to the type, not an object, so there is no object to dispatch on. A child can only hide it.
- **Can you override a private method?** In C# no (it is invisible to the child). In Python a leading `__name` is mangled to `_Class__name`, so a child defining `__name` creates a different method.
- **Does the return type take part in overload resolution?** No in C#. Only the parameter list does.
- **Which overload runs when the object is a `string` stored in an `object` variable?** The `object` one, because overloads use the declared type. Runtime types only matter for `virtual` calls (or for `dynamic`).
- **What if both `__add__` and `__radd__` exist?** Python tries the left operand's `__add__` first. If that returns `NotImplemented`, it tries the right operand's `__radd__`. If the right operand's class is a subclass of the left's, the right's reflected method is tried first.
- **`__eq__` without `__hash__`.** Defining `__eq__` sets `__hash__` to `None`, so the object can no longer be a dict key or set member. Define both (a frozen dataclass does it for you).
- **Overloading and inheritance mix:** a derived class's overload does not hide the base's in C# unless the signatures match exactly, but the compiler prefers methods declared in the most derived class if they are applicable. This surprises people, so avoid mixing the two.

### Anti-patterns

| Anti-pattern | Why it hurts | Better |
| :--- | :--- | :--- |
| Type-code field (`kind == "vip"`) with a ladder | Every new kind edits old code | One class per kind |
| `isinstance` chains in business logic | Same as above, harder to spot | Method on each class, or `singledispatch` |
| Overriding to do nothing or throw | Breaks LSP | Re-model with smaller interfaces |
| `new` instead of `override` "to make it compile" | One object, two answers | Add `virtual`/`override`, or rename |
| Deep inheritance just to vary one behavior | Fragile and rigid | Strategy: compose the behavior |
| Clever operators (`db + query`) | Violates least surprise | A named method |
| "God" base class with 20 virtual methods | Children must override half and ignore the rest | Small interfaces |

---

## 8. Say it out loud

### The two-minute spoken answer

> "Polymorphism means one interface, many forms. I call the same method on different objects and each one responds in its own way, so my calling code depends on a contract rather than on concrete classes.
>
> There are two kinds. **Compile-time**, or static, polymorphism is decided before the program runs. Method overloading is the main example: same name, different parameters, and the compiler picks using the declared argument types. Operator overloading and generics also belong here. **Runtime**, or dynamic, polymorphism is decided while the program runs, from the real type of the object. That is overriding: a child class replaces a parent's method, or a class implements an interface, and a call through the base type reaches the child's code.
>
> The mechanism is dynamic dispatch. In C# each class has a virtual method table and each object points to it, so a call becomes: follow the pointer, read the slot, jump. `override` replaces the slot, but `new` creates a separate one, which is why `new` breaks polymorphism. Python has no table; it walks the method resolution order on the real object, so every method is already virtual and there is no `new`. Python has no overloading either, because a second `def` with the same name replaces the first. I use default arguments, `*args`, or `functools.singledispatch`.
>
> The practical payoff is replacing `if/elif` ladders. I give each branch its own class behind one interface, so adding a new case means adding a class and editing no old code. That is the open/closed principle, and the strategy pattern is the same idea. The danger is subclasses that break the parent's contract, which is a Liskov violation, and calling overridable methods from constructors."

### Cheat sheet

| Question | Answer |
| :--- | :--- |
| Polymorphism in one line | Same call, different code depending on the object |
| Compile-time kinds | Overloading, operator overloading, generics |
| Runtime kinds | Overriding, interfaces, duck typing |
| Overload vs override | Same name + different params (compiler) vs same name + same params (object) |
| Python overloading? | No. Defaults, `*args`, `singledispatch` |
| C# keywords | `virtual`, `override`, `abstract`, `sealed`, `new` |
| `new` does what? | Hides; the declared type decides which method runs |
| Dispatch in C# | vtable slot lookup |
| Dispatch in Python | Walk `__mro__`, first class with the name wins |
| Unknown operand in `__add__` | `return NotImplemented` |
| Polymorphism without inheritance | Duck typing, `typing.Protocol` |
| Generic function | `TypeVar` in Python, `<T>` in C# |
| Ladder refactor | One class per branch, one interface, registry at the edge |
| Constructor rule | Never call overridable methods |
| Smell | `isinstance` / type-code checks in business logic |

---



---

**Next:** [32.4 · Practice, Notification Hub & Interview Q&A](../04-practice-notification-hub-and-interview/README.md)
