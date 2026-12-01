# 35 · In-Memory File System (`mkdir`, `ls`, `cd`, `cat`)

> **Prerequisites:** [07 · Structural Patterns (Composite)](../07-structural-patterns/README.md), [08 · Behavioral I (Command)](../08-behavioral-patterns-i/README.md)  
> **Reading time:** ~30 minutes  
> **Audience:** Senior/Staff LLD machine-coding rounds

> [!NOTE]
> **In one line:** Model `File` and `Directory` under one **`Node`** abstraction (**Composite pattern**), resolve `/a/b/c` paths cleanly, and isolate operations as **Commands** if undo or permissions are requested.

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
