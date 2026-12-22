# 35 · In-Memory File System (`mkdir`, `ls`, `cd`, `cat`)

> **Prerequisites:** [07 · Structural Patterns (Composite)](../07-structural-patterns/README.md), [08 · Behavioral I (Command)](../08-behavioral-patterns-i/README.md)  
> **Reading time:** ~30 minutes  
> **Audience:** Senior/Staff LLD machine-coding rounds

> [!NOTE]
> **In one line:** Model `File` and `Directory` under one **`Node`** abstraction (**Composite pattern**), resolve `/a/b/c` paths cleanly, and isolate operations as **Commands** if undo or permissions are requested.

> [!sixty]
> 1. `File` and `Directory` share one `Node` idea (the **Composite** pattern), so a directory's size is just the sum of its children.
> 2. Resolve a path one part at a time: `""` and `.` stay, `..` goes to the parent, a name goes to a child.
> 3. Absolute paths start at the root; relative paths start at the current directory.
> 4. A missing name raises `FileNotFoundError`; walking into a file raises too.
> 5. `cd` must refuse a file; `ls` should return names in a stable order.

---

## A puzzle: a path with dots and a file in the middle

A small file system has `/app/logs/a.txt` and `/app/b.txt`. After `cd /app/logs` the code resolves `../b.txt`, `./a.txt`, the size of `/app`, a missing path, a path that goes through a file, and `cd` on a file. What happens?

```python
class Node:
    def __init__(self, name, parent=None):
        self.name, self.parent = name, parent


class File(Node):
    def __init__(self, name, content="", parent=None):
        super().__init__(name, parent)
        self.content = content

    def size(self):
        return len(self.content)


class Directory(Node):
    def __init__(self, name, parent=None):
        super().__init__(name, parent)
        self.children = {}

    def size(self):
        return sum(c.size() for c in self.children.values())


class FS:
    def __init__(self):
        self.root = Directory("")
        self.cwd = self.root

    def _resolve(self, path):
        node = self.root if path.startswith("/") else self.cwd
        for part in path.split("/"):
            if part in ("", "."):
                continue
            if part == "..":
                node = node.parent or node
                continue
            if not isinstance(node, Directory) or part not in node.children:
                raise FileNotFoundError(path)
            node = node.children[part]
        return node

    def mkdir(self, path):
        node = self.root if path.startswith("/") else self.cwd
        for part in [p for p in path.split("/") if p]:
            node = node.children.setdefault(part, Directory(part, node))

    def write(self, path, content):
        head, _, name = path.rpartition("/")
        d = self._resolve(head or "/")
        d.children[name] = File(name, content, d)

    def cd(self, path):
        node = self._resolve(path)
        if not isinstance(node, Directory):
            raise NotADirectoryError(path)
        self.cwd = node

    def ls(self, path="."):
        return sorted(self._resolve(path).children)


fs = FS()
fs.mkdir("/app/logs")
fs.write("/app/logs/a.txt", "hello")
fs.write("/app/b.txt", "xy")
print(fs.ls("/app"))
fs.cd("/app/logs")
print(fs._resolve("../b.txt").content, fs._resolve("./a.txt").size())
print(fs._resolve("/app").size())
for bad in ("/app/nope", "/app/b.txt/x"):
    try:
        fs._resolve(bad)
    except FileNotFoundError:
        print("not found:", bad)
try:
    fs.cd("/app/b.txt")
except NotADirectoryError:
    print("not a directory")
print(fs.cwd.name)
```

<details>
<summary>Answer</summary>

```text
['b.txt', 'logs']
xy 5
7
not found: /app/nope
not found: /app/b.txt/x
not a directory
logs
```

`ls /app` shows `['b.txt', 'logs']`. From `/app/logs`, `../b.txt` reaches the file with content `xy` and `./a.txt` has size `5`. The directory `/app` has size `7` because a directory's size is the sum of its children (`5 + 2`). `/app/nope` and `/app/b.txt/x` both raise not found, because a file has no children. `cd` onto a file raises `NotADirectoryError`, and the current directory stays `logs`.

</details>

---

---

## 1. UML Architecture

```mermaid
classDiagram
    class FsNode {
        <<abstract>>
        +string name
        +Directory parent
        +is_directory() bool
        +size() int
    }
    class File {
        +string content
        +size() int
    }
    class Directory {
        +dict~string, FsNode~ children
        +add(node)
        +get(name) FsNode
        +size() int
    }
    class FileSystem {
        -Directory root
        -Directory cwd
        +mkdir(path)
        +ls(path) list~string~
        +cd(path)
        +write_file(path, content)
        +cat(path) string
    }
    FsNode <|-- File
    FsNode <|-- Directory
    Directory o-- FsNode
    FileSystem --> Directory
```

---

## 2. Python Implementation

```python
from __future__ import annotations
from abc import ABC, abstractmethod


class FsNode(ABC):
    def __init__(self, name: str, parent: Directory | None = None) -> None:
        self.name = name
        self.parent = parent

    @abstractmethod
    def is_dir(self) -> bool: ...

    @abstractmethod
    def size(self) -> int: ...


class File(FsNode):
    def __init__(self, name: str, parent: Directory | None = None, content: str = "") -> None:
        super().__init__(name, parent)
        self.content = content

    def is_dir(self) -> bool:
        return False

    def size(self) -> int:
        return len(self.content.encode("utf-8"))


class Directory(FsNode):
    def __init__(self, name: str, parent: Directory | None = None) -> None:
        super().__init__(name, parent)
        self.children: dict[str, FsNode] = {}

    def is_dir(self) -> bool:
        return True

    def size(self) -> int:
        return sum(child.size() for child in self.children.values())


class FileSystem:
    def __init__(self) -> None:
        self.root = Directory("/")
        self.cwd = self.root

    def _resolve(self, path: str) -> FsNode:
        curr: FsNode = self.root if path.startswith("/") else self.cwd
        for part in path.split("/"):
            if not part or part == ".":
                continue
            if part == "..":
                curr = curr.parent or self.root
            else:
                if not isinstance(curr, Directory) or part not in curr.children:
                    raise FileNotFoundError(f"Path not found: {path}")
                curr = curr.children[part]
        return curr

    def mkdir(self, path: str) -> Directory:
        curr = self.root if path.startswith("/") else self.cwd
        for part in [p for p in path.split("/") if p and p != "."]:
            if part == "..":
                curr = curr.parent or self.root
                continue
            if part not in curr.children:
                curr.children[part] = Directory(part, curr)
            nxt = curr.children[part]
            if not isinstance(nxt, Directory):
                raise NotADirectoryError(part)
            curr = nxt
        return curr

    def write_file(self, path: str, content: str) -> None:
        parts = path.rsplit("/", 1)
        parent_dir = self.mkdir(parts[0]) if len(parts) == 2 and parts[0] else (self.root if path.startswith("/") else self.cwd)
        fname = parts[-1]
        if fname in parent_dir.children and isinstance(parent_dir.children[fname], File):
            parent_dir.children[fname].content = content
        else:
            parent_dir.children[fname] = File(fname, parent_dir, content)

    def cat(self, path: str) -> str:
        node = self._resolve(path)
        if not isinstance(node, File):
            raise IsADirectoryError(path)
        return node.content

    def ls(self, path: str = ".") -> list[str]:
        node = self._resolve(path)
        if isinstance(node, File):
            return [node.name]
        return sorted(node.children.keys())


if __name__ == "__main__":
    fs = FileSystem()
    fs.mkdir("/app/logs")
    fs.write_file("/app/logs/app.log", "started")
    print(fs.ls("/app"), fs.cat("/app/logs/app.log"), fs.root.size())
```

---

## 3. C# Implementation

```csharp
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;

public abstract class FsNode
{
    public string Name { get; }
    public DirectoryNode? Parent { get; }
    protected FsNode(string name, DirectoryNode? parent = null) { Name = name; Parent = parent; }
    public abstract int Size();
}

public sealed class FileNode : FsNode
{
    public string Content { get; set; }
    public FileNode(string name, DirectoryNode? parent, string content = "") : base(name, parent) => Content = content;
    public override int Size() => Encoding.UTF8.GetByteCount(Content);
}

public sealed class DirectoryNode : FsNode
{
    public Dictionary<string, FsNode> Children { get; } = new();
    public DirectoryNode(string name, DirectoryNode? parent = null) : base(name, parent) { }
    public override int Size() => Children.Values.Sum(c => c.Size());
}

public sealed class InMemoryFileSystem
{
    private readonly DirectoryNode _root = new("/");
    private DirectoryNode _cwd;
    public InMemoryFileSystem() => _cwd = _root;

    public DirectoryNode Mkdir(string path)
    {
        var curr = path.StartsWith('/') ? _root : _cwd;
        foreach (var part in path.Split('/', StringSplitOptions.RemoveEmptyEntries))
        {
            if (part == ".") continue;
            if (part == "..") { curr = curr.Parent ?? _root; continue; }
            if (!curr.Children.TryGetValue(part, out var nxt))
            {
                nxt = new DirectoryNode(part, curr);
                curr.Children[part] = nxt;
            }
            curr = nxt as DirectoryNode ?? throw new InvalidOperationException($"{part} is not a directory");
        }
        return curr;
    }

    public IReadOnlyList<string> Ls(string path = "/")
    {
        var node = Mkdir(path); // simplified for directory listing
        return node.Children.Keys.OrderBy(k => k).ToList();
    }
}
```

---

## 4. Interview Follow-Ups

1. **How would you add `chmod` / RBAC permissions?**
   <details><summary>Show Answer</summary>Add a `PermissionMask` (`read`, `write`, `exec`) + `ownerId` on `FsNode`, and check permissions inside `_resolve()` and `write_file()` via a `PermissionChecker` strategy.</details>
2. **How do you make `ls /app` $O(1)$ or sorted without sorting every time?**
   <details><summary>Show Answer</summary>Maintain a balanced tree (`SortedDictionary` in C# / `bisect` or `SortedDict` in Python) for `children` keys if `ls` dominates writes.</details>
3. **How would you add `find / -name "*.log"`?**
   <details><summary>Show Answer</summary>Implement a **Visitor** or recursive DFS over `Directory.children` using a `Specification` predicate (`NameGlobSpec`, `MinSizeSpec`).</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[In-Memory File System](/practice/code/lld-in-memory-file-system/):** build mkdir, ls, cd and cat.
- **[Address Book](/practice/code/lld-address-book/):** a container of records.
- **[LRU Cache](/practice/code/lld-lru-cache/):** another structure with strict rules.
- **[Abstract Class With Shared Code](/practice/code/oop-abstract-report/):** a shared base for different node types.

For more practice, take the full quiz set [In-memory file system: composite and path resolution](/practice/quiz/lld-file-system-composite/) (16 questions).
