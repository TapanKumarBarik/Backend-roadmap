> **Track:** [38 · Transactional Key-Value Store & Order State Machine](../README.md) · **Part 1 of 2**

# 38.1 · In-Memory Transactional Key-Value Store (`BEGIN`, `COMMIT`, `ROLLBACK`)

<!-- hero: lld -->
**Low-Level Design · Lecture 38.1 · 25 minutes** · Prerequisites: [09 · Behavioral Patterns II (Memento)](../../09-behavioral-patterns-ii/README.md).

> [!sixty]
> 1. Each `begin` pushes a new **layer** (a dict of changes); reads search from the top layer down.
> 2. A delete inside a transaction writes a **tombstone** so it hides the key in lower layers.
> 3. `rollback` just pops the top layer; nothing else needs undoing.
> 4. `commit` merges the top layer into the one below (or into the base).
> 5. A tombstone that reaches the base must remove the key, or a deleted key can come back.

> [!TIP]
> **Study pack** · [Case 38.01 · Deleting inside a transaction · PDF](/notes/lld-study-pack/lld-machine-coding-extensions.pdf)

## Roadmap

"Build an in-memory key-value store with `BEGIN`, `COMMIT` and `ROLLBACK`" is a classic Senior LLD question, and the follow-ups are where it is won or lost: nested transactions, a delete inside a transaction, and "how would `COUNT(value)` stay fast?". This lecture builds the store as a **stack of small change layers**, so starting and abandoning a transaction costs almost nothing.

After this lecture you will be able to:

- explain why `BEGIN` must not copy the whole store
- keep each transaction as a layer of changes and read from the newest layer down
- use a tombstone so a delete hides a key without using `None`
- say what `COMMIT` and `ROLLBACK` do to the layers, including a tombstone that reaches the bottom
- answer the follow-up "count the keys holding a value in O(1)"

> [!key] **A stack of change layers plus a private tombstone object.** `BEGIN` pushes an empty dict, `ROLLBACK` pops it, `COMMIT` folds it into the layer below, and a delete is a tombstone, never `None`.

<!-- play: lld-concurrency-lock-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw a base store and two layers, then mark which layer answers `get("a")` after a delete in the top one.

## A puzzle: a delete inside a transaction

A key `a` is `1`. Two nested transactions set it to `2`, then delete it, then roll back, then delete and commit, then commit again. What does `get("a")` show at each point?

```python
TOMB = object()


class KV:
    def __init__(self):
        self.base = {}
        self.layers = []

    def _find(self, key):
        for layer in reversed(self.layers):
            if key in layer:
                return layer[key]
        return self.base.get(key, TOMB)

    def get(self, key):
        v = self._find(key)
        return None if v is TOMB else v

    def set(self, key, value):
        (self.layers[-1] if self.layers else self.base)[key] = value

    def delete(self, key):
        if self.layers:
            self.layers[-1][key] = TOMB                   # a tombstone hides a key in lower layers
        else:
            self.base.pop(key, None)

    def begin(self):
        self.layers.append({})

    def rollback(self):
        self.layers.pop()

    def commit(self):
        top = self.layers.pop()
        target = self.layers[-1] if self.layers else self.base
        for k, v in top.items():
            if self.layers or v is not TOMB:
                target[k] = v
            else:
                target.pop(k, None)


kv = KV()
kv.set("a", 1)
kv.begin()
kv.set("a", 2)
kv.begin()
kv.delete("a")
print(kv.get("a"))
kv.rollback()
print(kv.get("a"))
kv.begin()
kv.delete("a")
kv.commit()
print(kv.get("a"))
kv.commit()
print(kv.get("a"), kv.base)
```

<details>
<summary>Answer</summary>

```text
None
2
None
None {}
```

Inside the inner transaction the delete hides the key (`None`). Rolling back that layer reveals the outer value (`2`). The next inner transaction deletes `a` and commits into the outer layer, so a tombstone is now in the outer layer and `get` returns `None`. The final commit moves the tombstone into the base, where it removes the key: `get` is `None` and the base is `{}`. Without the tombstone rule the old `1` could return.

</details>

---

---

## 1. Visual Mental Model: Layered Delta Stack & Tombstones

```mermaid
flowchart TD
    BASE["Base Store\n{x: 10, y: 50}"] --> TX1["Tx1 Delta\n{x: 20}"]
    TX1 --> TX2["Tx2 Delta\n{x: _DELETED, z: 99}"]
    TX2 -->|"ROLLBACK (Pop Tx2)"| TX1
    TX2 -->|"COMMIT (Merge Tx2 -> Tx1)"| MERGE["Tx1 becomes\n{x: _DELETED, z: 99}"]

    classDef fast fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    classDef mid fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    classDef warn fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;

    class BASE fast;
    class TX1,MERGE mid;
    class TX2 warn;
```

---

## 2. Production War Story: The Snapshot OOM & Resurrected-Key Bug

### The Incident
An internal feature-flag service supported nested dry-run transactions (`BEGIN` / `COMMIT` / `ROLLBACK`) over a 400,000-key in-memory store:
1. **v1 (Full-Copy Memento):** `begin()` called `copy.deepcopy(self._store)`. Under 40 concurrent admin edits, cloning 400,000 entries per `BEGIN` spiked memory from `350 MB` to `14 GB` and OOM-killed the pod.
2. **v2 (Naive Delta Dict):** An engineer switched to a stack of delta dicts and wrote `tx_delta[key] = None` for `DELETE`. When an admin ran `BEGIN -> SET flag "on" -> BEGIN -> DELETE flag -> GET flag`, `get()` saw `None`—which was indistinguishable from a missing key or a legitimate `None`—and fell through to the outer layer, **resurrecting** the deleted flag!

```mermaid
sequenceDiagram
    autonumber
    participant Client
    participant Tx2 as Top Delta (Tx2)
    participant Tx1 as Outer Delta (Tx1)

    Client->>Tx1: BEGIN -> SET("k", "v1")
    Client->>Tx2: BEGIN -> DELETE("k")
    Note over Tx2: Writes Tx2["k"] = _DELETED (sentinel)
    Client->>Tx2: GET("k")
    Tx2-->>Client: Sees _DELETED -> returns None (stops!)
    Client->>Tx2: ROLLBACK (Pops Tx2)
    Client->>Tx1: GET("k") -> Returns "v1"
```

### The Verified Fix
1. **Delta Stack:** `begin()` pushes an empty `{}` in $O(1)$; `rollback()` pops it in $O(1)$; `commit()` merges only the modified keys into the parent layer ($O(\text{writes})$).
2. **Unique Sentinel (`_DELETED = object()`):** `get(key)` walks the stack top-down (`reversed(self._stack)`). The *first* layer containing `key` terminates the search—returning `None` if `val is _DELETED`.

---

## 3. Production Implementation (Python & C#)

### Python: Thread-Safe `TransactionalKV` with Nested Transactions & Tombstones

```python
from __future__ import annotations
import threading

_DELETED = object()


class TransactionalKV:
    def __init__(self) -> None:
        self._base: dict[str, str] = {}
        self._stack: list[dict[str, object]] = []
        self._lock = threading.RLock()

    def begin(self) -> None:
        with self._lock:
            self._stack.append({})

    def set(self, key: str, value: str) -> None:
        with self._lock:
            if self._stack:
                self._stack[-1][key] = value
            else:
                self._base[key] = value

    def delete(self, key: str) -> None:
        with self._lock:
            if self._stack:
                self._stack[-1][key] = _DELETED
            else:
                self._base.pop(key, None)

    def get(self, key: str) -> str | None:
        with self._lock:
            for layer in reversed(self._stack):
                if key in layer:
                    val = layer[key]
                    return None if val is _DELETED else str(val)
            return self._base.get(key)

    def rollback(self) -> None:
        with self._lock:
            if not self._stack:
                raise RuntimeError("No active transaction")
            self._stack.pop()

    def commit(self) -> None:
        with self._lock:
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

### C#: `TransactionalKvStore` with `Stack<Dictionary<string, object>>` & Locking

```csharp
using System;
using System.Collections.Generic;

public sealed class TransactionalKvStore
{
    private static readonly object Deleted = new();
    private readonly Dictionary<string, string> _base = new();
    private readonly Stack<Dictionary<string, object>> _txs = new();
    private readonly object _lock = new();

    public void Begin() { lock (_lock) _txs.Push(new Dictionary<string, object>()); }

    public void Set(string k, string v)
    {
        lock (_lock)
        {
            if (_txs.Count > 0) _txs.Peek()[k] = v;
            else _base[k] = v;
        }
    }

    public void Delete(string k)
    {
        lock (_lock)
        {
            if (_txs.Count > 0) _txs.Peek()[k] = Deleted;
            else _base.Remove(k);
        }
    }

    public string? Get(string k)
    {
        lock (_lock)
        {
            foreach (var layer in _txs)
                if (layer.TryGetValue(k, out var val))
                    return ReferenceEquals(val, Deleted) ? null : (string)val;
            return _base.TryGetValue(k, out var b) ? b : null;
        }
    }

    public void Rollback()
    {
        lock (_lock)
        {
            if (_txs.Count == 0) throw new InvalidOperationException("No active transaction");
            _txs.Pop();
        }
    }

    public void Commit()
    {
        lock (_lock)
        {
            if (_txs.Count == 0) throw new InvalidOperationException("No active transaction");
            var top = _txs.Pop();
            if (_txs.Count > 0)
            {
                var parent = _txs.Peek();
                foreach (var kv in top) parent[kv.Key] = kv.Value;
            }
            else
            {
                foreach (var kv in top)
                {
                    if (ReferenceEquals(kv.Value, Deleted)) _base.Remove(kv.Key);
                    else _base[kv.Key] = (string)kv.Value;
                }
            }
        }
    }
}
```

---

## 4. Production Anti-Patterns

| Anti-Pattern | Symptom | Why It Hurts | Production Fix |
| :--- | :--- | :--- | :--- |
| **Full-store `deepcopy()` on `BEGIN`** | Latency spikes & OOM under concurrent transactions | Turns $O(1)$ `BEGIN` into $O(N)$ memory + CPU copy | Store only per-transaction **deltas** on a stack |
| **Using `None` / `null` as delete marker** | Deleted keys resurrect or cannot store `null` values | Ambiguous between "deleted" and "stored null" | Use a unique `object()` sentinel (`_DELETED`) |
| **Popping `tx` without merging to parent** | Inner `COMMIT` silently drops outer transaction writes | Violates nested transaction semantics | Merge `top` into `self._stack[-1]` if nested, else `_base` |
| **Missing `if key in layer:` check** | `get()` skips keys or raises `KeyError` | Must distinguish "key not touched in this tx" from "deleted" | Check membership (`in` / `TryGetValue`), stop on first hit |

---

## 5. Interview Exercises & Q&A

<details>
<summary><b>Exercise 1 (Easy): Why Use a `_DELETED` Sentinel Instead of `None`?</b></summary>

**Question:** Why not just store `None` in the transaction delta dictionary when `delete(key)` is called?

**Answer:** If `None` is a valid stored value—or if code checks `if val is None: continue`—a nested `delete()` fails to shadow an outer `set(key, "val")`. A unique `object()` sentinel guarantees exact shadowing and cleanly distinguishes "deleted in this transaction" from "not modified in this transaction."
</details>

<details>
<summary><b>Exercise 2 (Medium): Time & Space Complexity of `BEGIN`, `GET`, `COMMIT`, `ROLLBACK`</b></summary>

**Question:** If there are $N$ keys in `_base`, $D$ nested transactions, and $W$ writes in the top transaction, what is the complexity of each operation?

**Answer:** `BEGIN` is $O(1)$. `SET` and `DELETE` are $O(1)$ amortized. `ROLLBACK` is $O(1)$ (just `pop()`). `GET` is $O(D)$ in the worst case (walking $D$ delta layers). `COMMIT` is $O(W)$ (merging only the keys written in the popped transaction).
</details>

<details>
<summary><b>Exercise 3 (Hard): Supporting `COUNT(value)` in $O(1)$ Across Nested Transactions</b></summary>

**Question:** Classic follow-up: add `count(value) -> int` returning how many keys currently hold `value`, in $O(1)$ time, even with nested `BEGIN`/`ROLLBACK`/`COMMIT`. How?

**Answer:** Maintain a `value_counts: dict[str, int]` per transaction layer (or a delta of count adjustments `count_delta[val] += 1 / -= 1`). When `set(k, new_val)` or `delete(k)` runs, look up `old_val = self.get(k)` first: if `old_val` existed, decrement its count in the top layer; if `new_val` is set, increment its count. On `rollback()`, discard the layer's count deltas; on `commit()`, merge them upward.
</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Transactional KV: Layers and Tombstones](/practice/code/kv38-nested-layers/):** begin, commit and rollback on a stack of layers, with a tombstone for delete.
- **[Transactional KV: Count Values in O(1) Across Transactions](/practice/code/kv38-count-values/):** a running count that stays right through nested begin, commit and rollback.
- **[Transactional KV: Run a Command Script](/practice/code/kv38-run-script/):** the interpreter that reads SET, GET, DELETE, BEGIN, COMMIT and ROLLBACK lines.

More practice on the same ideas:

- **[Key-Value Store with Transactions](/practice/code/lld-kv-transactions/):** begin, commit and rollback.
- **[LRU Cache](/practice/code/lld-lru-cache/):** a key-value store with eviction.
- **[KV Cache Memory Math](/practice/code/kv-cache-memory/):** think about memory per entry.
- **[Transactional Outbox](/practice/code/transactional-outbox/):** transactions and what leaves them.

For more practice, take the full quiz set [Transactional key-value store: layers and tombstones](/practice/quiz/lld-transactional-kv-layers/) (16 questions).

## What you'd say in two minutes

> "I keep the store as one base dict plus a stack of dicts, one per open transaction, each holding only what changed. A read walks from the newest layer down and stops at the first layer that mentions the key. Delete writes a private tombstone object, not `None`, so it hides the key in the layers below and a rollback shows it again. Rollback just pops a layer, commit folds the top layer into the one below, and committing into the base removes tombstoned keys. For `COUNT(value)` I keep a running count dict and a per-layer delta so rollback can subtract it."

## One-page cheat sheet

```text
BEGIN        push {}                         O(1)
SET/DELETE   write into the top layer        O(1)   (delete = tombstone)
GET          newest layer down, first hit    O(depth)
ROLLBACK     pop the top layer               O(1)
COMMIT       fold top into the layer below   O(writes)
             into the base: tombstone => remove the key
COUNT(v)     running counts + one delta dict per layer
Never: deepcopy on BEGIN, None as "deleted", commit that drops the layer
```

---

## Check yourself

> [!cheatsheet] Transactional Key-Value Store — Master Cheat Sheet
> ### 1. Layered Transactions & Tombstones
> - **Change Layers:** Keep `_base` plus a stack `layers: list[dict]` (one dict per open `BEGIN`). `BEGIN` is $O(1)$ (push `{}`); `ROLLBACK` is $O(1)$ (pop top layer).
> - **Newest-First Reads:** `GET` walks `reversed(layers)` down to `_base`, returning on the first layer that contains `key`.
> - **Private Tombstone:** Use a unique sentinel `TOMB = object()` for `DELETE` inside a transaction—never `None`—so deletes shadow outer values even when `None` is a valid value.
> - **Commit Semantics:** `COMMIT` pops the top layer and merges its keys into the layer below; when merging into `_base`, a `TOMB` removes the key from `_base` instead of storing `TOMB`.
>
> ### 2. Design & Interview Checklist
> - [ ] Never `deepcopy` the entire store on `BEGIN`
> - [ ] Support $O(1)$ `COUNT(value)` across nested transactions using per-layer `count_delta` dicts
> - [ ] Handle `COMMIT`/`ROLLBACK` with no open transaction gracefully (raise or return error)
> - [ ] Guard multi-threaded access with a lock or per-session isolation if concurrent writers exist

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Transactional KV Store Quiz](/practice/quiz/lld-sys-38-01-transactional-kv-store/).

<details>
<summary><strong>1. Why shouldn't <code>BEGIN</code> copy the entire key-value store?</strong></summary>

Copying $N$ keys on every <code>BEGIN</code> makes starting a transaction $O(N)$ in time and memory. Pushing an empty delta dictionary is $O(1)$ and stores only keys touched in that transaction.
</details>

<details>
<summary><strong>2. Why use a private <code>TOMB = object()</code> sentinel for deletes instead of <code>None</code>?</strong></summary>

If <code>None</code> is a valid stored value—or if lookup code treats <code>None</code> as "missing"—a delete cannot be distinguished from a key set to <code>None</code>. A unique sentinel unambiguously shadows lower layers.
</details>

<details>
<summary><strong>3. What happens when a tombstone is committed all the way down into <code>base</code>?</strong></summary>

When merging into <code>base</code> (no remaining open layers), any key mapped to <code>TOMB</code> must be removed via <code>base.pop(key, None)</code> rather than stored as a tombstone, otherwise a deleted key could leak or linger.
</details>

<details>
<summary><strong>4. What are the time complexities of <code>BEGIN</code>, <code>ROLLBACK</code>, <code>GET</code>, and <code>COMMIT</code>?</strong></summary>

<code>BEGIN</code> and <code>ROLLBACK</code> are $O(1)$. <code>GET</code> is $O(D)$ where $D$ is the nesting depth. <code>COMMIT</code> is $O(W)$ where $W$ is the number of keys written in the top layer.
</details>

<details>
<summary><strong>5. How do you support <code>COUNT(value)</code> in $O(1)$ even with nested transactions?</strong></summary>

Maintain a running <code>value_counts</code> map plus a per-layer <code>count_delta</code> dictionary. On <code>SET</code> or <code>DELETE</code>, decrement the old value's count and increment the new value's count in the top layer's delta; discard on <code>ROLLBACK</code> or merge upward on <code>COMMIT</code>.
</details>

<details>
<summary><strong>6. In what order must <code>GET</code> search the transaction layers?</strong></summary>

From the newest (top) layer down to the oldest layer and finally <code>base</code>, stopping at the first layer that mentions the key.
</details>

---

## Summary

- **Stack of deltas:** `BEGIN` pushes an empty dict in $O(1)$, `ROLLBACK` pops it in $O(1)$, and `GET` reads newest-first in $O(\text{depth})$.
- **Tombstone shadowing:** Deleting inside a transaction writes a unique `TOMB` sentinel so outer values stay hidden until `ROLLBACK` or `COMMIT`.
- **Clean base merge:** `COMMIT` folds writes into the parent layer and removes tombstoned keys when reaching `base`.
- **$O(1)$ `COUNT(value)`:** Track per-layer count deltas alongside value writes so counts stay accurate across nested rollbacks and commits.

> [!check]
> - I can explain why `BEGIN` must not copy the whole store
> - I can keep each transaction as a layer of changes and read from the newest layer down
> - I can use a tombstone so a delete hides a key without using `None`
> - I can say what `COMMIT` and `ROLLBACK` do to the layers, including a tombstone that reaches the bottom
> - I can answer the follow-up "count the keys holding a value in O(1)"

## Go deeper on the site

- [38.2 · Order & Payment State Machine](../02-order-payment-state-machine/README.md): the next lecture
- [Track 38 overview](../README.md)

## Further reading

- [Python docs: `collections.ChainMap`, a stack of dicts that reads newest-first](https://docs.python.org/3/library/collections.html#collections.ChainMap)
- [SQLite: transactions (BEGIN, COMMIT, ROLLBACK and nesting)](https://www.sqlite.org/lang_transaction.html)
- [Refactoring.Guru: the Memento pattern](https://refactoring.guru/design-patterns/memento)

## Next

**[38.2 · Order & Payment State Machine](../02-order-payment-state-machine/README.md)**: an order that moves only along legal edges, with repeated and early events handled.
