# Python Basics, Step by Step (with C# beside it)

> **Prerequisites:** the [Python Refresher](/learn/00-python-refresher/) (nine lessons, from `print("hello")` to a small program).  
> **Reading time:** ~1 hour in total, as 2 modules  
> **Audience:** anyone who finished the Refresher and wants the last two Python steps before the LLD course

> [!NOTE]
> **Where the rest went:** this track used to teach values, loops, functions, lists, tuples, sets, dictionaries, errors and files. The [Python Refresher](/learn/00-python-refresher/) now teaches all of that, with code problems and quizzes, so those modules were merged into it (their old addresses redirect to the matching Refresher lesson). Two modules stay here because the Refresher does not cover them.

## The modules

| # | Module | What you get | Time |
| :--- | :--- | :--- | :--- |
| 08 | [Comprehensions and iteration](./08-comprehensions-and-iteration/README.md) | List/dict/set comprehensions, generators, iterators, `sorted`, `any`, `all` | 35 min |
| 11 | [Your first classes and objects](./11-your-first-classes-and-objects/README.md) | `class`, `__init__`, methods, attributes, `__str__`, a small design | 40 min |

The numbers 08 and 11 are the old module numbers, kept so the addresses do not change.

## Python and C# at a glance

| Idea | Python | C# |
| :--- | :--- | :--- |
| Declare a variable | `count = 5` | `int count = 5;` |
| Print | `print(x)` | `Console.WriteLine(x);` |
| Blocks | indentation | `{ }` braces |
| Nothing | `None` | `null` |
| String format | `f"{name}"` | `$"{name}"` |
| Loop over items | `for x in items:` | `foreach (var x in items)` |
| Function | `def add(a, b):` | `static int Add(int a, int b)` |
| List | `[1, 2, 3]` | `new List<int> { 1, 2, 3 }` |
| Dictionary | `{"a": 1}` | `new Dictionary<string, int> { ["a"] = 1 }` |

Python decides types while the program runs; C# checks them before it runs. Python is shorter, C# catches more mistakes early.

## After this track

Continue to [01 · Classes and objects](../01-classes-objects-and-oop-building-blocks/README.md) and [02 · OOP foundations and UML](../02-oop-foundations-and-uml/README.md).

## Further reading

- [The Python Tutorial (official)](https://docs.python.org/3/tutorial/index.html)
- [Python Standard Library reference](https://docs.python.org/3/library/index.html)
- [Python for Beginners (python.org)](https://www.python.org/about/gettingstarted/)
- [Real Python: Python basics learning path](https://realpython.com/learning-paths/python-basics/)
- [PEP 8: the Python style guide](https://peps.python.org/pep-0008/)
- [Microsoft Learn: C# fundamentals for absolute beginners](https://learn.microsoft.com/en-us/dotnet/csharp/tour-of-csharp/)
- [Microsoft Learn: the .NET download page and docs](https://learn.microsoft.com/en-us/dotnet/core/introduction)

## Next

Start with [08 · Comprehensions and iteration](./08-comprehensions-and-iteration/README.md).
