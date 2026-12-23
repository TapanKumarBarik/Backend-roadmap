# Types, Structs and Interfaces

<!-- hero: hld -->
**Track 18: Go for Backend Engineers · Lesson 2 of 8** · Prerequisites: [Lesson 1: Why Go, and How It Differs from Python](../00-why-go-and-how-it-differs-from-python/README.md)

> [!sixty]
> 1. **Go is pass-by-value everywhere.** Assigning or passing a struct copies it; use a pointer (`*T`) when a method must mutate state or when copying a large struct is expensive.
> 2. **Slices are 3-word headers (`ptr`, `len`, `cap`), not independent lists.** Slicing a slice shares the underlying backing array until `append` exceeds `cap` and allocates a new array.
> 3. **Interfaces are satisfied implicitly.** Any type implementing all methods of an interface satisfies it automatically—no `implements` keyword—letting consumers define small, focused interfaces.
> 4. **Composition via struct embedding replaces inheritance.** Go has no classes or subclassing; you embed structs to reuse behavior and promote methods without fragile inheritance hierarchies.
> 5. **Watch the typed-nil interface trap.** An interface holding a typed `nil` pointer (`(*MyError)(nil)`) is *not* equal to `nil` because its dynamic type descriptor is non-empty.

## Roadmap

In Python, everything is a heap-allocated object reference and polymorphism relies on inheritance or runtime duck typing. In Go, memory layout, value vs. pointer semantics, and compile-time implicit interfaces determine both correctness and performance.

After this lecture you will be able to:
- Choose between value (`T`) and pointer (`*T`) receivers and parameters without accidental copies or `nil` pointer panics.
- Avoid slice backing-array aliasing bugs and uninitialized `nil` map panics.
- Model domain entities with structs, JSON struct tags, and struct embedding instead of class inheritance.
- Design small consumer-side interfaces ("accept interfaces, return structs") and avoid the typed-`nil` interface bug.

> [!key]
> Go achieves polymorphism without inheritance by combining explicit value/pointer structs with small, implicitly satisfied interfaces defined by the caller.

---

## Why This Matters

Backend services spend most of their time decoding JSON payloads into structs, passing data across service and repository layers, and swapping real database/HTTP clients for test fakes. If you misunderstand Go's value semantics, a method silently mutates a copy and drops your update. If you misunderstand slices, two requests can overwrite each other's backing array. And if you design Java-style monolithic interfaces, testing becomes painful.

---

## 1. Architectural Mental Model: Values, Pointers, and Slices

In Python, `b = a` binds two names to the same object. In Go, `b = a` **copies the value**.

```mermaid
flowchart LR
    subgraph Value["Value Struct (Order)"]
        V1["Order{ID: 1, Total: 50}"] -->|Pass to fn| V2["Copy Order{ID: 1, Total: 50}"]
    end
    subgraph Slice["Slice Header (24 bytes on 64-bit)"]
        SH["ptr | len=2 | cap=4"] --> Arr["Backing Array: [10, 20, _, _]"]
    end
```

> [!model]
> Think of a Go **struct** as a sealed envelope of fields copied whenever handed off, a **pointer (`*T`)** as a sticky note with the envelope's street address, and a **slice** as a 3-field viewing window (`ptr`, `len`, `cap`) into a shared backing array.

> [!pitfall]
> **Two classic Go runtime panics:**
> 1. **Writing to a `nil` map:** `var m map[string]int; m["a"] = 1` panics (`assignment to entry in nil map`). Always initialize with `make(map[string]int)` or `map[string]int{}`.
> 2. **Returning a typed `nil` pointer as an interface:** If a function returns `error` and returns a `var err *ValidationError = nil`, the caller's `err != nil` check evaluates to **`true`** because the interface carries `(type=*ValidationError, value=nil)`. Always return `nil` directly when there is no error.

### Value vs. Pointer Receivers

| Rule of Thumb | Use Value Receiver `(u User)` | Use Pointer Receiver `(u *User)` |
| :--- | :--- | :--- |
| **Mutation** | Read-only methods | Method modifies fields on `u` |
| **Size** | Small immutable types (`time.Time`, IDs, coords) | Large structs or structs with `sync.Mutex` |
| **Consistency** | All methods on `T` are read-only | If *any* method needs `*T`, use `*T` on all methods |
| **Nil safety** | Cannot be called on `nil` without dereference | Can explicitly check `if u == nil` |

---

## 2. Structs, JSON Tags, and Composition

Go structs map directly to JSON payloads using struct tags (`encoding/json`). Only **exported** (uppercase) fields are serialized by `encoding/json`.

```go
package main

import (
	"encoding/json"
	"fmt"
	"time"
)

type AuditMeta struct {
	CreatedAt time.Time `json:"created_at"`
}

type User struct {
	AuditMeta        // Embedded struct: CreatedAt is promoted onto User
	ID        string `json:"id"`
	Email     string `json:"email"`
	Password  string `json:"-"` // Never serialized to JSON
}

func main() {
	u := User{
		AuditMeta: AuditMeta{CreatedAt: time.Date(2026, 1, 15, 10, 0, 0, 0, time.UTC)},
		ID:        "usr_123",
		Email:     "ada@example.com",
		Password:  "super-secret",
	}
	b, _ := json.Marshal(u)
	fmt.Println(string(b))
	// Output: {"created_at":"2026-01-15T10:00:00Z","id":"usr_123","email":"ada@example.com"}
}
```

Notice there is no `class Admin(User)` inheritance. Embedding `AuditMeta` promotes its fields and methods to `User`, while keeping `User` and `AuditMeta` distinct types (you cannot pass `User` where `AuditMeta` is required).

---

## 3. Implicit Interfaces: Accept Interfaces, Return Structs

In Java or TypeScript, a class must declare `implements UserStore`. In Go, **satisfaction is structural and implicit**: if a type has the required methods, it satisfies the interface automatically.

```go
// Defined by the consumer (e.g. HTTP handler package), NOT the database package
type UserFinder interface {
	FindByID(id string) (*User, error)
}

type PostgresUserRepo struct {
	// db connection pool
}

// Concrete constructor returns the concrete struct (*PostgresUserRepo), not the interface
func NewPostgresUserRepo() *PostgresUserRepo {
	return &PostgresUserRepo{}
}

func (r *PostgresUserRepo) FindByID(id string) (*User, error) {
	return &User{ID: id, Email: "ada@example.com"}, nil
}
```

Why "accept interfaces, return structs"?
- **Accepting interfaces** lets callers pass either `*PostgresUserRepo` in production or a lightweight fake struct in unit tests.
- **Returning structs** avoids hiding concrete methods or forcing premature abstractions on callers.

### Spot the Bug: Slice Aliasing & Typed-Nil Interface

```go
// Bug 1: Slice aliasing across two variables
base := []int{1, 2, 3, 4}[:2] // len=2, cap=4, backing array [1, 2, 3, 4]
next := append(base, 99)      // mutates backing array index 2 in-place!

// Bug 2: Typed-nil interface trap
type CustomErr struct{ Msg string }
func (e *CustomErr) Error() string { return e.Msg }

func validate(ok bool) error {
	var err *CustomErr // nil pointer of type *CustomErr
	if !ok {
		err = &CustomErr{Msg: "invalid"}
	}
	return err // BUG: returns non-nil interface (*CustomErr, nil) when ok == true!
}
```

**Fixes:**
- For **Bug 1**, use a full slice expression `base := src[:2:2]` (sets `cap=2`, forcing `append` to allocate a new array) or `slices.Clone(base)`.
- For **Bug 2**, return an untyped `nil` explicitly (`if ok { return nil }`) or declare `var err error`.

---

> [!cheatsheet] Types, Structs & Interfaces — Master Cheat Sheet
> ### 1. Value, Pointer & Collection Semantics
> - **Pass-by-value:** Structs copy on assignment/call; pass `*T` to mutate or avoid copying large structs.
> - **Slices (`ptr`, `len`, `cap`):** Use `s[:n:n]` or `slices.Clone` when you must isolate backing arrays.
> - **Maps:** Always allocate before writing (`make(map[K]V)` or literal `{}`). Reading a `nil` map is safe; writing panics.
>
> ### 2. Structs & Interfaces Checklist
> - [ ] Keep all receivers on a type consistent (prefer `*T` if any method mutates or holds a lock)
> - [ ] Tag secret fields with `json:"-"` so they never leak in API responses
> - [ ] Define small 1–3 method interfaces in the *consumer* package ("accept interfaces, return structs")
> - [ ] Return literal `nil` (never a typed `nil` pointer) from functions returning `error` or any interface

---

## Interview questions

> [!interview]
> **Why does Go prefer small, consumer-defined interfaces over large producer-defined interfaces?**  
> Because interfaces are satisfied implicitly in Go, a consumer (like an HTTP handler) can define a 1-method interface (`UserFinder`) describing only what it actually needs. Any concrete repository automatically satisfies it without importing the consumer package, which decouples packages and makes test fakes trivial to write.

> [!interview]
> **Explain the typed-`nil` interface pitfall in Go. How does it happen and how do you prevent it?**  
> An interface value in Go is a two-word pair: `(concrete type, concrete value)`. It equals `nil` only when *both* are unset. If a function with return type `error` returns a `nil` pointer of a concrete type (`var p *MyErr = nil; return p`), the interface holds `(*MyErr, nil)`, so `err != nil` evaluates to `true`. Prevent it by returning literal `nil` directly or keeping local error variables typed as `error`.

> [!interview]
> **What happens under the hood when you pass a slice to a function and `append` to it?**  
> The 24-byte slice header (`ptr`, `len`, `cap`) is copied by value. If `len < cap`, `append` writes into the caller's shared backing array (though the caller's `len` stays unchanged). If `len == cap`, `append` allocates a new, larger backing array and updates only the callee's local header, leaving the caller's slice pointing to the old array.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Types, Structs and Interfaces Quiz](/practice/quiz/backend-go-types-structs-interfaces/).

<details>
<summary><strong>1. If a method needs to modify a field on a struct, what kind of receiver must it use?</strong></summary>

A pointer receiver (`func (u *User) SetEmail(e string)`). A value receiver (`(u User)`) operates on a copy and discards mutations when the method returns.
</details>

<details>
<summary><strong>2. What happens if you write to an uninitialized (<code>nil</code>) map vs. append to a <code>nil</code> slice?</strong></summary>

Appending to a `nil` slice is safe and allocates a backing array; writing to a `nil` map triggers a runtime panic (`assignment to entry in nil map`).
</details>

<details>
<summary><strong>3. How does Go's <code>encoding/json</code> handle unexported (lowercase) struct fields?</strong></summary>

`encoding/json` ignores unexported fields completely during both `Marshal` and `Unmarshal`. Only exported (uppercase) fields are serialized.
</details>

<details>
<summary><strong>4. Does Go support class inheritance via <code>extends</code>? How do you reuse fields and methods?</strong></summary>

No. Go uses struct embedding (composition): embedding one struct inside another promotes its exported fields and methods onto the outer struct without creating a subtype relationship.
</details>

<details>
<summary><strong>5. What does the Go proverb "accept interfaces, return structs" mean in practice?</strong></summary>

Functions and constructors should accept small interfaces for their dependencies (making callers and tests flexible) and return concrete struct/pointer types (so callers have full access to all methods without premature abstraction).
</details>

<details>
<summary><strong>6. Why can <code>err != nil</code> be <code>true</code> even when the underlying pointer inside <code>err</code> is <code>nil</code>?</strong></summary>

Because an interface is `nil` only when both its dynamic type and dynamic value are `nil`. Returning a typed `nil` pointer (`(*MyErr)(nil)`) populates the interface's type field, making `err != nil` true.
</details>

---

## Further Reading & Sources

- [Go Blog: Go Slices: usage and internals](https://go.dev/blog/slices-intro)
- [Go FAQ: Why is my nil error value not equal to nil?](https://go.dev/doc/faq#nil_error)
- [Effective Go: Interfaces and other types](https://go.dev/doc/effective_go#interfaces_and_types)

---

## Next

Next: [Errors and defer](../02-errors-and-defer/README.md) · Track overview: [Track: Go for Backend Engineers](../README.md)
