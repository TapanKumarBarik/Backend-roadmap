> **Track:** [38 · Transactional Key-Value Store & Order State Machine](../README.md) · **Part 1 of 2**

# 38.1 · In-Memory Transactional Key-Value Store (`BEGIN`, `COMMIT`, `ROLLBACK`)

> **Prerequisites:** [09 · Behavioral II (Memento)](../09-behavioral-patterns-ii/README.md)  
> **Reading time:** ~25 minutes

> [!NOTE]
> **In one line:** Use a **stack of per-transaction delta dictionaries** (with a `_DELETED` tombstone sentinel) so `BEGIN` and `ROLLBACK` are $O(1)$ / $O(\text{writes})$ instead of copying the entire database!

```mermaid
flowchart LR
    BASE["Base Store {a: 1}"] --> TX1["Tx1 Delta {a: 2, b: _DEL}"]
    TX1 --> TX2["Tx2 Delta {c: 9}"]
    TX2 -->|"ROLLBACK"| TX1
    TX2 -->|"COMMIT"| MERGE["Merge Tx2 -> Tx1"]
```

## Python Implementation

```python
from __future__ import annotations

_DELETED = object()


class TransactionalKV:
    def __init__(self) -> None:
        self._base: dict[str, str] = {}
        self._stack: list[dict[str, object]] = []

    def begin(self) -> None:
        self._stack.append({})

    def set(self, key: str, value: str) -> None:
        target: dict[str, object] = self._stack[-1] if self._stack else self._base  # type: ignore[assignment]
        target[key] = value

    def delete(self, key: str) -> None:
        if self._stack:
            self._stack[-1][key] = _DELETED
        else:
            self._base.pop(key, None)

    def get(self, key: str) -> str | None:
        for layer in reversed(self._stack):
            if key in layer:
                val = layer[key]
                return None if val is _DELETED else str(val)
        return self._base.get(key)

    def rollback(self) -> None:
        if not self._stack:
            raise RuntimeError("No active transaction")
        self._stack.pop()

    def commit(self) -> None:
        if not self._stack:
            raise RuntimeError("No active transaction")
        top = self._stack.pop()
        if self._stack:
            self._stack[-1].update(top)
        else:
            for k, v in top.items():
                if v is _DELETED:
                    self._base.pop(k, None)
                else:
                    self._base[k] = str(v)


if __name__ == "__main__":
    kv = TransactionalKV()
    kv.set("x", "10")
    kv.begin()
    kv.set("x", "20")
    kv.begin()
    kv.delete("x")
    assert kv.get("x") is None
    kv.rollback()
    assert kv.get("x") == "20"
    kv.commit()
    assert kv.get("x") == "20"
    print("All assertions passed!")
```

## C# Implementation

```csharp
using System;
using System.Collections.Generic;

public sealed class TransactionalKvStore
{
    private static readonly object Deleted = new();
    private readonly Dictionary<string, string> _base = new();
    private readonly Stack<Dictionary<string, object>> _txs = new();

    public void Begin() => _txs.Push(new Dictionary<string, object>());
    public void Set(string k, string v) { if (_txs.Count > 0) _txs.Peek()[k] = v; else _base[k] = v; }
    public void Delete(string k) { if (_txs.Count > 0) _txs.Peek()[k] = Deleted; else _base.Remove(k); }

    public string? Get(string k)
    {
        foreach (var layer in _txs)
            if (layer.TryGetValue(k, out var val)) return ReferenceEquals(val, Deleted) ? null : (string)val;
        return _base.TryGetValue(k, out var b) ? b : null;
    }

    public void Rollback() { if (_txs.Count == 0) throw new InvalidOperationException(); _txs.Pop(); }
    public void Commit()
    {
        if (_txs.Count == 0) throw new InvalidOperationException();
        var top = _txs.Pop();
        if (_txs.Count > 0) foreach (var kv in top) _txs.Peek()[kv.Key] = kv.Value;
        else foreach (var kv in top) { if (ReferenceEquals(kv.Value, Deleted)) _base.Remove(kv.Key); else _base[kv.Key] = (string)kv.Value; }
    }
}
```

## Interview Follow-Ups
1. **Why use a `_DELETED` sentinel instead of `None`?**
   <details><summary>Show Answer</summary>If `None` is a valid stored value (or indistinguishable from "not in delta"), a nested delete wouldn't shadow an outer key; a unique sentinel `object()` guarantees exact shadowing.</details>

---

**Next:** [38.2 · Order & Payment State Machine](../02-order-payment-state-machine/README.md)
