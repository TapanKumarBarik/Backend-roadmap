# Stacks 1

<!-- hero: stack -->
**Track 05: Advanced DSA 2 · Lecture 56 of 182 · Day 57** · Prerequisites: [Linked List 3](../11-linked-list-3/README.md) (lecture 55): a structure where only one place changes, kept beside a dictionary; [Recursion 1](../../03-problem-solving-foundations-2/06-recursion-1/README.md) (lecture 22): the call stack, where the last call made is the first to finish

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/05-advanced-dsa-2/12-stacks-1.pdf) (7 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **A stack gives back the last thing you put in:** push adds on top, pop takes the top, and nothing under the top is touched. Every operation is O(1), and the only thing you ever look at is the top.
> 2. **Use one when the newest unfinished thing is the one that gets finished first:** a bracket that is still open, a name you went into, a character that may be cancelled by the next. Deleting pairs over and over reads the string again each round (25,005,000 characters for 10,000 brackets); the stack reads it once (10,000 steps).
> 3. **The top is what a new item is compared with.** For brackets it must be the same kind; for `abbaca` the top `a` meets the next `a` after `bb` has gone; for a path, `..` takes back the top name.
> 4. **A design problem keeps one more fact beside the stack:** a stack of values for each count makes the most frequent value pop in O(1) (4,000 steps for 4,000 operations, where counting on every pop looks at 2,188,356 items).
> 5. **Check the ends:** an empty string, a closing bracket with nothing open, `..` at the root, the stack that is not empty at the end. Each problem is tested against the slow way on small random inputs.

## Roadmap

The linked lists of the last three lectures were changed at any place, with pointers to the node before. A **stack** is the opposite: it can only be changed at **one end**, the top, and that is exactly what makes it fast and what makes it useful. Each problem is taught the same way as before: **by hand**, then **the slow way** with its cost counted, then **one change at a time**, each version checked against the one before on random inputs.

The map lists seven problems for this day. Two are on the site already: [Min Stack](/practice/code/min-stack/), and Balanced Paranthesis, which is the same problem as [Valid Parentheses](/practice/code/valid-parentheses/). Five are new: [Double Character Trouble](/practice/code/double-character-trouble/), [Simplify Directory Path](/practice/code/simplify-directory-path/), [Maximum Frequency stack](/practice/code/maximum-frequency-stack/), [Sort stack using another stack](/practice/code/sort-stack-using-another-stack/) and [Passing game](/practice/code/passing-game/). The map gives a one-line description of each and not its statement, so the statements on the site are our own; for example, the passing game is defined in its statement, and the sorted stack must leave the smallest value on top.

After this lecture you will be able to:

- say what a stack is, and use `push`, `pop` and the top of a list in Python and JavaScript
- check a string of brackets with a stack, and name the three ways it can fail
- cancel equal neighbours, and simplify a directory path, with one pass over the input
- design a stack with an extra fact kept beside it (the most frequent value, or the smallest)
- sort a stack using one more stack, and say what it costs

> [!key] A stack is **last in, first out**: `push` puts a value on top, `pop` takes the top, and the top is the only value you can see. Use one when **the newest unfinished thing is the first to be finished**. Each problem is checked on the shortest inputs (empty, one item, a closer with nothing open, `..` at the root), where the stack is empty when you reach for its top.

## A puzzle: the Back button

You open the pages A, B and C, one after the other. You press Back twice. Then you open page D. What does Back take you to now, and which pages can you still go back to?

<details>
<summary>Answer</summary>

Back takes you to **A**. After A, B, C the history is `[A, B, C]`; Back twice leaves `[A]`; opening D gives `[A, D]`; Back goes to A. B and C are gone for good: opening a new page throws away what was ahead. The history is a stack, and the page you are on is its top. The last problem of the day is this puzzle with numbers.

</details>

## Balanced brackets: the one that is still open

[Valid Parentheses](/practice/code/valid-parentheses/) (Balanced Paranthesis on the map): the string holds only `(`, `)`, `[`, `]`, `{` and `}`. It is **balanced** when every opening bracket is closed by a bracket of the same kind, in the right order: the last one opened is the first one closed.

### By hand

Which of `([{}])`, `([)]`, `((` and `())` are balanced?

<details>
<summary>Answer</summary>

Only **`([{}])`**. In `([)]` the `)` has to close the `[` that is still open, and it is the wrong kind. `((` never closes its brackets. `())` has a `)` when nothing is open.

</details>

### Step 1: delete pairs until none are left

A balanced string has a pair `()`, `[]` or `{}` somewhere inside it, and when that pair is deleted, what is left is balanced too. So delete every pair you can see, again and again. If the string ends up empty, it was balanced. `passes` counts the rounds, including the last one that changes nothing, and `read` the characters looked at.

````carousel

```python
def balanced_slow(s):
    passes = read = 0
    while True:
        read += len(s)
        t = s.replace("()", "").replace("[]", "").replace("{}", "")
        passes += 1
        if t == s:
            return s == "", passes, read
        s = t


for s in ["([]{})", "([)]", "((", "{[()]}"]:
    ok, passes, read = balanced_slow(s)
    print(s, "True" if ok else "False", passes)
s = "(" * 5000 + ")" * 5000
ok, passes, read = balanced_slow(s)
print(len(s), "True" if ok else "False", passes, read)
```

```text
([]{}) True 3
([)] False 1
(( False 1
{[()]} True 2
10000 True 5001 25005000
```

<!-- slide -->

```javascript
function balancedSlow(s) {
  let passes = 0, read = 0;
  while (true) {
    read += s.length;
    const t = s.replaceAll("()", "")
      .replaceAll("[]", "").replaceAll("{}", "");
    passes++;
    if (t === s) return [s === "", passes, read];
    s = t;
  }
}

for (const s of ["([]{})", "([)]", "((", "{[()]}"]) {
  const [ok, passes] = balancedSlow(s);
  console.log(s, ok ? "True" : "False", passes);
}
const big = "(".repeat(5000) + ")".repeat(5000);
const [ok, passes, read] = balancedSlow(big);
console.log(big.length, ok ? "True" : "False", passes, read);
```

```text
([]{}) True 3
([)] False 1
(( False 1
{[()]} True 2
10000 True 5001 25005000
```

````

It gives the right answers, but each round reads the whole string and deletes **only the pair in the middle** of `((((...))))`. For 10,000 characters it takes **5,001 passes and reads 25,005,000 characters**, about `n² / 4`.

### Step 2: a stack of the brackets that are open

Read the string once. An opening bracket is **pushed**. A closing bracket has to close the one that was opened last, which is the **top**: pop it and check that it is the same kind. If the stack is empty, or the top is another kind, the string is not balanced. At the end the stack must be empty, because a bracket that was never closed is a failure too.

<!-- play: bracket-stack -->
````carousel

```python
OPENER = {")": "(", "]": "[", "}": "{"}
CLOSER = {"(": ")", "[": "]", "{": "}"}


def balanced(s):
    stack = []
    for ch in s:
        if ch in OPENER:
            if not stack or stack.pop() != OPENER[ch]:
                return False
        else:
            stack.append(ch)
    return not stack


def balanced_slow(s):
    while True:
        t = s.replace("()", "").replace("[]", "").replace("{}", "")
        if t == s:
            return s == ""
        s = t


x = 5


def rnd(n):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % n


def make():
    s, open_ = "", []
    for _ in range(rnd(13)):
        if open_ and rnd(2) == 0:
            s += CLOSER[open_.pop()]
        else:
            open_.append("([{"[rnd(3)])
            s += open_[-1]
    while open_ and rnd(5):
        s += CLOSER[open_.pop()]
    if s and rnd(3) == 0:
        i = rnd(len(s))
        s = s[:i] + "()[]{}"[rnd(6)] + s[i + 1:]
    return s


for s in ["([]{})", "([)]", "((", "{[()]}"]:
    print(s, "True" if balanced(s) else "False")
wrong = good = 0
for _ in range(300):
    s = make()
    good += balanced(s)
    wrong += balanced(s) != balanced_slow(s)
print(300, "strings,", good, "balanced,", wrong, "wrong")
big = "(" * 5000 + ")" * 5000
print(len(big), "True" if balanced(big) else "False", len(big))
```

```text
([]{}) True
([)] False
(( False
{[()]} True
300 strings, 158 balanced, 0 wrong
10000 True 10000
```

<!-- slide -->

```javascript
const OPENER = { ")": "(", "]": "[", "}": "{" };
const CLOSER = { "(": ")", "[": "]", "{": "}" };

function balanced(s) {
  const stack = [];
  for (const ch of s) {
    if (ch in OPENER) {
      if (stack.length === 0 || stack.pop() !== OPENER[ch]) return false;
    } else {
      stack.push(ch);
    }
  }
  return stack.length === 0;
}

function balancedSlow(s) {
  while (true) {
    const t = s.replaceAll("()", "")
      .replaceAll("[]", "").replaceAll("{}", "");
    if (t === s) return s === "";
    s = t;
  }
}

let x = 5;
function rnd(n) {
  x = (x * 7919 + 13) % 1000003;
  return x % n;
}

function make() {
  let s = "";
  const open = [];
  for (let k = rnd(13); k > 0; k--) {
    if (open.length && rnd(2) === 0) {
      s += CLOSER[open.pop()];
    } else {
      open.push("([{"[rnd(3)]);
      s += open[open.length - 1];
    }
  }
  while (open.length && rnd(5)) s += CLOSER[open.pop()];
  if (s && rnd(3) === 0) {
    const i = rnd(s.length);
    s = s.slice(0, i) + "()[]{}"[rnd(6)] + s.slice(i + 1);
  }
  return s;
}

for (const s of ["([]{})", "([)]", "((", "{[()]}"]) {
  console.log(s, balanced(s) ? "True" : "False");
}
let wrong = 0, good = 0;
for (let k = 0; k < 300; k++) {
  const s = make();
  good += balanced(s) ? 1 : 0;
  wrong += balanced(s) !== balancedSlow(s) ? 1 : 0;
}
console.log(300, "strings,", good, "balanced,", wrong, "wrong");
const big = "(".repeat(5000) + ")".repeat(5000);
console.log(big.length, balanced(big) ? "True" : "False", big.length);
```

```text
([]{}) True
([)] False
(( False
{[()]} True
300 strings, 158 balanced, 0 wrong
10000 True 10000
```

````

The four examples give `True`, `False`, `False` and `True`. Checked against deleting pairs, for 300 random strings of 0 to 24 brackets (158 of them balanced): **0 wrong**. The 10,000-character string is read in **10,000 steps**, one for each character.

## Double Character Trouble: a pair that makes a new pair

[Double Character Trouble](/practice/code/double-character-trouble/): delete two equal characters that sit next to each other, then do it again on what is left, until there are none. Return the string that remains.

### By hand

What is left of `abbaca`?

<details>
<summary>Answer</summary>

**`ca`**. The two `b`s are next to each other, so they go: `aaca`. Now the two `a`s are neighbours, so they go too: `ca`. Deleting the `b`s made two characters meet that were not neighbours before.

</details>

### Step 1: scan again and again

Scan from the left and skip a pair when two equal characters are next to each other, building a new string from what is kept. A pass cannot see the pairs that its own deletions make, so scan again, until a scan deletes nothing.

````carousel

```python
def trouble_slow(s):
    passes = read = 0
    while True:
        read += len(s)
        out, i, changed = [], 0, False
        while i < len(s):
            if i + 1 < len(s) and s[i] == s[i + 1]:
                i += 2
                changed = True
            else:
                out.append(s[i])
                i += 1
        s = "".join(out)
        passes += 1
        if not changed:
            return s, passes, read


for s in ["abbaca", "azxxzy", "aa", "abc"]:
    got, passes, read = trouble_slow(s)
    print(s, '"' + got + '"', passes)
half = "abcdefghij" * 200
s = half + half[::-1]
got, passes, read = trouble_slow(s)
print(len(s), '"' + got + '"', passes, read)
```

```text
abbaca "ca" 3
azxxzy "ay" 3
aa "" 2
abc "abc" 1
4000 "" 2001 4002000
```

<!-- slide -->

```javascript
function troubleSlow(s) {
  let passes = 0, read = 0;
  while (true) {
    read += s.length;
    const out = [];
    let i = 0, changed = false;
    while (i < s.length) {
      if (i + 1 < s.length && s[i] === s[i + 1]) {
        i += 2;
        changed = true;
      } else {
        out.push(s[i]);
        i++;
      }
    }
    s = out.join("");
    passes++;
    if (!changed) return [s, passes, read];
  }
}

for (const s of ["abbaca", "azxxzy", "aa", "abc"]) {
  const [got, passes] = troubleSlow(s);
  console.log(s, '"' + got + '"', passes);
}
const half = "abcdefghij".repeat(200);
const s = half + [...half].reverse().join("");
const [got, passes, read] = troubleSlow(s);
console.log(s.length, '"' + got + '"', passes, read);
```

```text
abbaca "ca" 3
azxxzy "ay" 3
aa "" 2
abc "abc" 1
4000 "" 2001 4002000
```

````

The examples need 3, 3, 2 and 1 passes. But a string such as `abcd...dcba` has only one pair to find in each pass, the middle one: 4,000 characters take **2,001 passes and read 4,002,000 characters**.

### Step 2: a stack of what is not deleted

Keep the characters that are **not deleted yet** on a stack. The top is the last one still there, so when the next character is equal to the top, they are two neighbours (everything between them is gone): pop them both. Otherwise push the character. A deleted pair makes the new top and the next character meet, which is the case the next step looks at, so no second pass is needed.

````carousel

```python
def trouble(s):
    stack = []
    for ch in s:
        if stack and stack[-1] == ch:
            stack.pop()
        else:
            stack.append(ch)
    return "".join(stack)


def trouble_slow(s):
    while True:
        t = s
        for ch in "abc":
            t = t.replace(ch + ch, "")
        if t == s:
            return s
        s = t


x = 11


def rnd(n):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % n


for s in ["abbaca", "azxxzy", "aa", "abc"]:
    print(s, '"' + trouble(s) + '"')
wrong = 0
for _ in range(300):
    s = "".join("abc"[rnd(3)] for _ in range(rnd(15)))
    wrong += trouble(s) != trouble_slow(s)
print(300, "strings,", wrong, "wrong")
half = "abcdefghij" * 200
big = half + half[::-1]
print(len(big), '"' + trouble(big) + '"', len(big))
```

```text
abbaca "ca"
azxxzy "ay"
aa ""
abc "abc"
300 strings, 0 wrong
4000 "" 4000
```

<!-- slide -->

```javascript
function trouble(s) {
  const stack = [];
  for (const ch of s) {
    if (stack.length && stack[stack.length - 1] === ch) stack.pop();
    else stack.push(ch);
  }
  return stack.join("");
}

function troubleSlow(s) {
  while (true) {
    let t = s;
    for (const ch of "abc") t = t.replaceAll(ch + ch, "");
    if (t === s) return s;
    s = t;
  }
}

let x = 11;
function rnd(n) {
  x = (x * 7919 + 13) % 1000003;
  return x % n;
}

for (const s of ["abbaca", "azxxzy", "aa", "abc"]) {
  console.log(s, '"' + trouble(s) + '"');
}
let wrong = 0;
for (let k = 0; k < 300; k++) {
  let s = "";
  for (let n = rnd(15); n > 0; n--) s += "abc"[rnd(3)];
  wrong += trouble(s) !== troubleSlow(s) ? 1 : 0;
}
console.log(300, "strings,", wrong, "wrong");
const half = "abcdefghij".repeat(200);
const big = half + [...half].reverse().join("");
console.log(big.length, '"' + trouble(big) + '"', big.length);
```

```text
abbaca "ca"
azxxzy "ay"
aa ""
abc "abc"
300 strings, 0 wrong
4000 "" 4000
```

````

The examples give `ca`, `ay`, an empty string and `abc`. Against the passes of the last step, for 300 random strings of up to 14 letters: **0 wrong**. The 4,000 characters are read in **4,000 steps**, against 2,001 passes.

## Simplify Directory Path: going in and coming out

[Simplify Directory Path](/practice/code/simplify-directory-path/): turn an absolute path into its **canonical** form: one `/` between names, no `.` (this directory) or `..` (the parent), no `/` at the end, and the parent of the root is the root.

### By hand

What is `/a/./b/../../c/`?

<details>
<summary>Answer</summary>

**`/c`**. Go into `a`; `.` stays; go into `b`; `..` leaves `b`; `..` leaves `a`; go into `c`. The names you are inside, in order, are the answer.

</details>

### Step 1: delete each `..` with the name before it

Split the path on `/` and drop the empty names and the `.`. Then find the first `..` in the list, delete it with the name before it (or just itself at the root), and look again from the start. `looks` counts the names looked at.

````carousel

```python
def simplify_slow(path):
    parts = [p for p in path.split("/") if p not in ("", ".")]
    looks = 0
    while True:
        i = 0
        while i < len(parts) and parts[i] != "..":
            i += 1
        looks += i + 1 if i < len(parts) else i
        if i == len(parts):
            return "/" + "/".join(parts), looks
        del parts[max(i - 1, 0):i + 1]


for path in ["/home//foo/./bar/../baz/", "/../", "/a/./b/../../c/",
             "/a//b////c/d//././/.."]:
    got, looks = simplify_slow(path)
    print(path, got, looks)
big = "/" + "a/" * 3000 + "../" * 3000
got, looks = simplify_slow(big)
print(len(big), got, looks)
```

```text
/home//foo/./bar/../baz/ /home/foo/baz 7
/../ / 1
/a/./b/../../c/ /c 6
/a//b////c/d//././/.. /a/b/c 8
15001 / 4504500
```

<!-- slide -->

```javascript
function simplifySlow(path) {
  const parts = path.split("/").filter((p) => p !== "" && p !== ".");
  let looks = 0;
  while (true) {
    let i = 0;
    while (i < parts.length && parts[i] !== "..") i++;
    looks += i < parts.length ? i + 1 : i;
    if (i === parts.length) return ["/" + parts.join("/"), looks];
    parts.splice(Math.max(i - 1, 0), i + 1 - Math.max(i - 1, 0));
  }
}

for (const path of ["/home//foo/./bar/../baz/", "/../", "/a/./b/../../c/",
                    "/a//b////c/d//././/.."]) {
  const [got, looks] = simplifySlow(path);
  console.log(path, got, looks);
}
const big = "/" + "a/".repeat(3000) + "../".repeat(3000);
const [got, looks] = simplifySlow(big);
console.log(big.length, got, looks);
```

```text
/home//foo/./bar/../baz/ /home/foo/baz 7
/../ / 1
/a/./b/../../c/ /c 6
/a//b////c/d//././/.. /a/b/c 8
15001 / 4504500
```

````

The four examples take 7, 1, 6 and 8 looks. But every `..` is found by a new search from the front: a path of 3,000 names and then 3,000 `..` (15,001 characters) takes **4,504,500 looks**, about `3,000² / 2`.

### Step 2: a stack of the names you are in

The names are a **path of directories you are inside**, and `..` takes back the last one: that is the top of a stack. A name is pushed, `..` pops (and does nothing at the root, where the stack is empty), and `.` and empty names change nothing. The answer is `/` followed by the stack joined with `/`; an empty stack gives `/`, so the root needs no special case.

````carousel

```python
def simplify(path):
    stack = []
    for part in path.split("/"):
        if part == "..":
            if stack:
                stack.pop()
        elif part not in ("", "."):
            stack.append(part)
    return "/" + "/".join(stack)


def simplify_slow(path):
    parts = [p for p in path.split("/") if p not in ("", ".")]
    while ".." in parts:
        i = parts.index("..")
        del parts[max(i - 1, 0):i + 1]
    return "/" + "/".join(parts)


x = 7


def rnd(n):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % n


for path in ["/home//foo/./bar/../baz/", "/../", "/a/./b/../../c/",
             "/a//b////c/d//././/.."]:
    print(path, simplify(path))
names = ["a", "b", "c", "..", "..", ".", ""]
wrong = 0
for _ in range(300):
    path = "/" + "/".join(names[rnd(7)] for _ in range(rnd(11)))
    wrong += simplify(path) != simplify_slow(path)
print(300, "paths,", wrong, "wrong")
big = "/" + "a/" * 3000 + "../" * 3000
print(len(big), simplify(big), len(big.split("/")))
```

```text
/home//foo/./bar/../baz/ /home/foo/baz
/../ /
/a/./b/../../c/ /c
/a//b////c/d//././/.. /a/b/c
300 paths, 0 wrong
15001 / 6002
```

<!-- slide -->

```javascript
function simplify(path) {
  const stack = [];
  for (const part of path.split("/")) {
    if (part === "..") {
      if (stack.length) stack.pop();
    } else if (part !== "" && part !== ".") {
      stack.push(part);
    }
  }
  return "/" + stack.join("/");
}

function simplifySlow(path) {
  const parts = path.split("/").filter((p) => p !== "" && p !== ".");
  while (parts.includes("..")) {
    const i = parts.indexOf("..");
    const start = Math.max(i - 1, 0);
    parts.splice(start, i + 1 - start);
  }
  return "/" + parts.join("/");
}

let x = 7;
function rnd(n) {
  x = (x * 7919 + 13) % 1000003;
  return x % n;
}

for (const path of ["/home//foo/./bar/../baz/", "/../", "/a/./b/../../c/",
                    "/a//b////c/d//././/.."]) {
  console.log(path, simplify(path));
}
const names = ["a", "b", "c", "..", "..", ".", ""];
let wrong = 0;
for (let k = 0; k < 300; k++) {
  const picks = [];
  for (let n = rnd(11); n > 0; n--) picks.push(names[rnd(7)]);
  const path = "/" + picks.join("/");
  wrong += simplify(path) !== simplifySlow(path) ? 1 : 0;
}
console.log(300, "paths,", wrong, "wrong");
const big = "/" + "a/".repeat(3000) + "../".repeat(3000);
console.log(big.length, simplify(big), big.split("/").length);
```

```text
/home//foo/./bar/../baz/ /home/foo/baz
/../ /
/a/./b/../../c/ /c
/a//b////c/d//././/.. /a/b/c
300 paths, 0 wrong
15001 / 6002
```

````

Checked against the slow way for 300 random paths: **0 wrong**. The path of 15,001 characters is split into **6,002** pieces and handled in one pass.

## Maximum Frequency stack: one more fact beside the stack

[Maximum Frequency stack](/practice/code/maximum-frequency-stack/): `push(x)` puts `x` on the stack, and `pop()` removes and returns the value that occurs **most often** in the stack; if several tie, the one **closest to the top**.

### By hand

Push `5, 7, 5, 7, 4, 5`. What do six pops give?

<details>
<summary>Answer</summary>

**5, 7, 5, 4, 7, 5**. The 5 occurs three times, so it goes first. Then 5 and 7 both occur twice, and the 7 was pushed later than the last 5 left, so 7 goes. Then 5 (twice, against once for 7 and 4), then 4 (all once, 4 is on top), then 7, then 5.

</details>

### Step 1: count on every pop

Keep one list. On a `pop`, count every value, find the highest count, and walk down from the top for the first value with that count; remove it from the list.

````carousel

```python
class FreqStackSlow:
    def __init__(self):
        self.items = []
        self.looked = 0

    def push(self, v):
        self.items.append(v)

    def pop(self):
        count = {}
        for v in self.items:
            count[v] = count.get(v, 0) + 1
            self.looked += 1
        best = max(count.values())
        i = len(self.items) - 1
        while True:
            self.looked += 1
            if count[self.items[i]] == best:
                return self.items.pop(i)
            i -= 1


s = FreqStackSlow()
for v in [5, 7, 5, 7, 4, 5]:
    s.push(v)
print(*[s.pop() for _ in range(6)])
x = 3
s = FreqStackSlow()
for _ in range(2000):
    x = (x * 7919 + 13) % 1000003
    s.push(x % 40)
for _ in range(2000):
    s.pop()
print(2000, "pushes and", 2000, "pops looked at", s.looked, "items")
```

```text
5 7 5 4 7 5
2000 pushes and 2000 pops looked at 2188356 items
```

<!-- slide -->

```javascript
class FreqStackSlow {
  constructor() {
    this.items = [];
    this.looked = 0;
  }

  push(v) {
    this.items.push(v);
  }

  pop() {
    const count = new Map();
    for (const v of this.items) {
      count.set(v, (count.get(v) || 0) + 1);
      this.looked++;
    }
    const best = Math.max(...count.values());
    let i = this.items.length - 1;
    while (true) {
      this.looked++;
      if (count.get(this.items[i]) === best) {
        return this.items.splice(i, 1)[0];
      }
      i--;
    }
  }
}

let s = new FreqStackSlow();
for (const v of [5, 7, 5, 7, 4, 5]) s.push(v);
const out = [];
for (let k = 0; k < 6; k++) out.push(s.pop());
console.log(...out);
let x = 3;
s = new FreqStackSlow();
for (let k = 0; k < 2000; k++) {
  x = (x * 7919 + 13) % 1000003;
  s.push(x % 40);
}
for (let k = 0; k < 2000; k++) s.pop();
console.log(2000, "pushes and", 2000, "pops looked at", s.looked, "items");
```

```text
5 7 5 4 7 5
2000 pushes and 2000 pops looked at 2188356 items
```

````

The pops are `5 7 5 4 7 5`, as by hand. But every pop counts the whole stack: 2,000 pushes and 2,000 pops look at **2,188,356 items**, and the work grows with the square of the number of pushes.

### Step 2: a stack of values for each count

A value pushed for the third time is "the third 5": it belongs to the group of values that reached **count 3**. Keep, for each count `f`, a **stack of the values that reached f**, in the order they got there. The most frequent values are in the group with the highest count, and the one pushed last is on top of it, so `pop` is just **the top of the top group**. Keep a dictionary `freq` from a value to its count, a dictionary `group` from a count to a stack, and `top`, the highest count. `push(x)`: the new count of `x` is `f`; push `x` on group `f`; raise `top` if `f` is larger. `pop()`: take the top of group `top`, lower that value's count, and if the group is now empty, lower `top` by one.

````carousel

```python
class FreqStack:
    def __init__(self):
        self.freq = {}
        self.group = {}
        self.top = 0

    def push(self, v):
        f = self.freq.get(v, 0) + 1
        self.freq[v] = f
        self.group.setdefault(f, []).append(v)
        self.top = max(self.top, f)

    def pop(self):
        v = self.group[self.top].pop()
        self.freq[v] -= 1
        if not self.group[self.top]:
            self.top -= 1
        return v


def pops_slow(ops):
    items, out = [], []
    for op in ops:
        if op >= 0:
            items.append(op)
            continue
        best = max(items.count(v) for v in items)
        i = len(items) - 1
        while items.count(items[i]) != best:
            i -= 1
        out.append(items.pop(i))
    return out


def pops_fast(ops):
    s, out = FreqStack(), []
    for op in ops:
        if op >= 0:
            s.push(op)
        else:
            out.append(s.pop())
    return out


x = 3


def rnd(n):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % n


s = FreqStack()
for v in [5, 7, 5, 7, 4, 5]:
    s.push(v)
print(*[s.pop() for _ in range(6)])
wrong = 0
for _ in range(300):
    ops, size = [], 0
    for _ in range(rnd(30)):
        if size and rnd(3) == 0:
            ops.append(-1)
            size -= 1
        else:
            ops.append(rnd(5))
            size += 1
    wrong += pops_fast(ops) != pops_slow(ops)
print(300, "sequences,", wrong, "wrong")
ops = [rnd(40) for _ in range(2000)] + [-1] * 2000
print(2000, "pushes and", 2000, "pops took", len(ops), "steps,",
      len(pops_fast(ops)), "values out")
```

```text
5 7 5 4 7 5
300 sequences, 0 wrong
2000 pushes and 2000 pops took 4000 steps, 2000 values out
```

<!-- slide -->

```javascript
class FreqStack {
  constructor() {
    this.freq = new Map();
    this.group = new Map();
    this.top = 0;
  }

  push(v) {
    const f = (this.freq.get(v) || 0) + 1;
    this.freq.set(v, f);
    if (!this.group.has(f)) this.group.set(f, []);
    this.group.get(f).push(v);
    this.top = Math.max(this.top, f);
  }

  pop() {
    const v = this.group.get(this.top).pop();
    this.freq.set(v, this.freq.get(v) - 1);
    if (this.group.get(this.top).length === 0) this.top--;
    return v;
  }
}

const countOf = (items, v) => items.filter((w) => w === v).length;

function popsSlow(ops) {
  const items = [], out = [];
  for (const op of ops) {
    if (op >= 0) {
      items.push(op);
      continue;
    }
    const best = Math.max(...items.map((v) => countOf(items, v)));
    let i = items.length - 1;
    while (countOf(items, items[i]) !== best) i--;
    out.push(items.splice(i, 1)[0]);
  }
  return out;
}

function popsFast(ops) {
  const s = new FreqStack(), out = [];
  for (const op of ops) {
    if (op >= 0) s.push(op);
    else out.push(s.pop());
  }
  return out;
}

let x = 3;
function rnd(n) {
  x = (x * 7919 + 13) % 1000003;
  return x % n;
}

const s = new FreqStack();
for (const v of [5, 7, 5, 7, 4, 5]) s.push(v);
const first = [];
for (let k = 0; k < 6; k++) first.push(s.pop());
console.log(...first);
let wrong = 0;
for (let k = 0; k < 300; k++) {
  const ops = [];
  let size = 0;
  for (let n = rnd(30); n > 0; n--) {
    if (size && rnd(3) === 0) {
      ops.push(-1);
      size--;
    } else {
      ops.push(rnd(5));
      size++;
    }
  }
  const a = popsFast(ops).join(), b = popsSlow(ops).join();
  wrong += a !== b ? 1 : 0;
}
console.log(300, "sequences,", wrong, "wrong");
const ops = [];
for (let k = 0; k < 2000; k++) ops.push(rnd(40));
for (let k = 0; k < 2000; k++) ops.push(-1);
console.log(2000, "pushes and", 2000, "pops took", ops.length, "steps,",
            popsFast(ops).length, "values out");
```

```text
5 7 5 4 7 5
300 sequences, 0 wrong
2000 pushes and 2000 pops took 4000 steps, 2000 values out
```

````

The six pops are the same. Compared with a slow stack on 300 random sequences of pushes and pops: **0 wrong**. 2,000 pushes and 2,000 pops take **4,000 steps**, each O(1), against 2,188,356 items looked at.

## Sort a stack with one more stack

[Sort stack using another stack](/practice/code/sort-stack-using-another-stack/): the stack hides its items (you can only push, pop and look at the top), and you may use **one more stack**. Return a stack with the same values and the smallest on top.

### By hand

The stack holds `3, 1, 4, 1, 5` with 5 on top. What do the pops of the sorted stack give?

<details>
<summary>Answer</summary>

**1, 1, 3, 4, 5**: the smallest is on top, so the pops come out in ascending order.

</details>

### Step 1: pour out, sort, pour back

Pop everything into a list, sort the list, and push the values back, the largest first. It is the quickest way to see the answer.

````carousel

```python
def sort_stack_list(stack):
    items = []
    while stack:
        items.append(stack.pop())
    items.sort(reverse=True)
    for v in items:
        stack.append(v)
    return stack


stack = [3, 1, 4, 1, 5]
sort_stack_list(stack)
print("top to bottom:", *reversed(stack))
```

```text
top to bottom: 1 1 3 4 5
```

<!-- slide -->

```javascript
function sortStackList(stack) {
  const items = [];
  while (stack.length) items.push(stack.pop());
  items.sort((a, b) => b - a);
  for (const v of items) stack.push(v);
  return stack;
}

const stack = [3, 1, 4, 1, 5];
sortStackList(stack);
console.log("top to bottom:", ...[...stack].reverse());
```

```text
top to bottom: 1 1 3 4 5
```

````

The pops are `1 1 3 4 5`. But the problem allows **only a second stack**, and a list that is sorted with `sort` is neither a stack nor allowed. So the next step finds an order using only the tops.

### Step 2: insert each value where it belongs

Keep the second stack **sorted at all times**, with the smallest on top. Take the top value `v` of the given stack. The values on the second stack that are **smaller than `v` are in the way**: they belong above `v`. Move them back to the given stack, push `v`, and carry on; the moved values will be taken again, each to its own place.

````carousel

```python
def sort_stack(stack):
    other = []
    moves = 0
    while stack:
        v = stack.pop()
        moves += 1
        while other and other[-1] < v:
            stack.append(other.pop())
            moves += 1
        other.append(v)
        moves += 1
    return other, moves


x = 9


def rnd(n):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % n


got, moves = sort_stack([3, 1, 4, 1, 5])
print("top to bottom:", *reversed(got), "in", moves, "moves")
wrong = 0
for _ in range(300):
    stack = [rnd(10) for _ in range(rnd(13))]
    got, moves = sort_stack(stack[:])
    wrong += got != sorted(stack, reverse=True)
print(300, "stacks,", wrong, "wrong")
n = 1000
ready = list(range(n, 0, -1))[::-1]
rand = [rnd(10000) for _ in range(n)]
worst = list(range(n, 0, -1))
for name, stack in [("sorted", ready), ("random", rand), ("worst", worst)]:
    print(name, sort_stack(stack[:])[1], "moves")
```

```text
top to bottom: 1 1 3 4 5 in 19 moves
300 stacks, 0 wrong
sorted 2000 moves
random 751220 moves
worst 1500500 moves
```

<!-- slide -->

```javascript
function sortStack(stack) {
  const other = [];
  let moves = 0;
  while (stack.length) {
    const v = stack.pop();
    moves++;
    while (other.length && other[other.length - 1] < v) {
      stack.push(other.pop());
      moves++;
    }
    other.push(v);
    moves++;
  }
  return [other, moves];
}

let x = 9;
function rnd(n) {
  x = (x * 7919 + 13) % 1000003;
  return x % n;
}

let [got, moves] = sortStack([3, 1, 4, 1, 5]);
console.log("top to bottom:", ...[...got].reverse(), "in", moves, "moves");
let wrong = 0;
for (let k = 0; k < 300; k++) {
  const stack = [];
  for (let n = rnd(13); n > 0; n--) stack.push(rnd(10));
  [got, moves] = sortStack(stack.slice());
  const want = stack.slice().sort((a, b) => b - a);
  wrong += got.join() !== want.join() ? 1 : 0;
}
console.log(300, "stacks,", wrong, "wrong");
const n = 1000;
const ready = [];
for (let v = 1; v <= n; v++) ready.push(v);
const rand = [];
for (let k = 0; k < n; k++) rand.push(rnd(10000));
const worst = ready.slice().reverse();
for (const [name, stack] of [["sorted", ready], ["random", rand],
                             ["worst", worst]]) {
  console.log(name, sortStack(stack.slice())[1], "moves");
}
```

```text
top to bottom: 1 1 3 4 5 in 19 moves
300 stacks, 0 wrong
sorted 2000 moves
random 751220 moves
worst 1500500 moves
```

````

The example takes 19 moves. Checked against `sorted` for 300 random stacks: **0 wrong**. For 1,000 values the work is **2,000 moves** for a stack that is sorted already, **751,220** for random values and **1,500,500** for the worst order: it is O(n²), which is the price of using only the top.

## What you already know

- **Min Stack:** a stack that also answers "what is the smallest?" in O(1). Keep a second stack beside it that holds the smallest value **so far** for every item: push the smaller of the new value and the top of the second stack; pop both together. [Solve it](/practice/code/min-stack/).
- **Valid Parentheses** (Balanced Paranthesis): the first problem of this lecture. [Solve it](/practice/code/valid-parentheses/).

## The day's problems

- **Double Character Trouble:** a stack of the characters that are not deleted; new today. [Solve it](/practice/code/double-character-trouble/).
- **Simplify Directory Path:** a stack of the names you are in; new today. [Solve it](/practice/code/simplify-directory-path/).
- **Maximum Frequency stack:** a stack of values for each count; new today. [Solve it](/practice/code/maximum-frequency-stack/).
- **Sort stack using another stack:** insert each value into the second stack; new today. [Solve it](/practice/code/sort-stack-using-another-stack/).
- **Passing game:** the puzzle of the Back button with numbers: a forward pass pushes the player, a pass `0` pops, and the top is the answer; new today. [Solve it](/practice/code/passing-game/).
- The two on the site already, above.

## Which tool?

| The problem says | Use | It costs |
|---|---|---|
| the last one opened is the first one closed | a stack of what is open | O(n), one pass |
| a new item may cancel the one before it | compare with the top, pop or push | O(n), one pass |
| go in, and come back out (`..`, undo, Back) | push to go in, pop to come back | O(1) per step |
| the most or least of what is in the stack, in O(1) | one more fact beside the stack (a second stack, or a stack for each count) | O(1) per operation |
| order a stack with only the top | a second stack kept sorted | O(n²) moves |
| a process that nests (calls, tags, brackets) | a stack, or recursion, which is the call stack | O(depth) memory |

## A recipe

1. **Say what is "open"**: the thing that is started and not yet finished (a bracket, a name, a character that may be cancelled).
2. **Push when something starts, pop when something finishes**, and compare with the top before you pop.
3. **Look at the empty stack first**: a closer with nothing open, `..` at the root, a pop on nothing.
4. **Look at the stack at the end**: anything left was never finished.
5. **Keep the extra fact beside the stack** (the smallest so far, the count) so that one question costs O(1).
6. **Build the answer in a list** and join once, never by adding to a string.
7. **Check against the slow way** (deleting pairs, counting again) on many small random inputs.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| A closing bracket | check that the stack is not empty, then that the top matches | popping from an empty stack |
| The end of the brackets | the stack must be empty | returning `True` because no closer was wrong |
| A bracket of another kind | the string is not balanced, stop | comparing counts of each kind: `([)]` has equal counts |
| Cancelling equal neighbours | compare with the top of the stack | comparing with the character before in the original string |
| `..` at the root | do nothing | popping from an empty stack |
| Names like `...` or `.hidden` | keep them as names | treating them as `.` or `..` |
| The empty stack for a path | the answer is `/` | an empty string |
| A pop with ties | the one pushed last | the one pushed first |
| Lowering the top count | only when its group is empty | on every pop |
| Building the answer | a list, joined once | `s += ch` in a loop |

## Cheat sheet

| When you see | Think |
|---|---|
| "brackets", "balanced", "nested" | stack of openers; the top must match; empty at the end |
| "delete adjacent equal / cancelling" | compare with the top; pop or push |
| "path", "undo", "back", "`..`" | push to go in, pop to come back |
| "most frequent", "tie: latest" | a stack of values for each count, and the highest count |
| "smallest so far in O(1)" | a second stack of minimums |
| "sort with only a stack" | a second sorted stack; move back what is in the way |
| "undo the most recent thing" | stack |

```mermaid
flowchart TD
  Q["Something is started<br>and finished later"] --> W{"What finishes first?"}
  W -->|"the one started last"| S["Use a stack:<br>push on start, pop on finish"]
  W -->|"the one started first"| F["Not a stack:<br>a queue"]
  S --> T{"What does a new item<br>do to the top?"}
  T -->|"closes it"| C["Compare with the top,<br>then pop"]
  T -->|"may cancel it"| X["Pop if equal,<br>otherwise push"]
  T -->|"needs more than the top"| M["Keep one more fact<br>beside the stack"]
  C --> E["Check the empty stack<br>at the start and at the end"]
  X --> E
  M --> E
```

## Real-world examples

- **The call stack.** Every function call pushes a frame and every return pops it; a recursion that goes too deep is a stack that is full. The recursion of lecture 22 and this lecture are the same structure.
- **Undo and Back.** An editor pushes each change, and Undo pops the last one; a browser pushes each page, and Back pops it, which is why opening a new page loses the pages ahead.
- **Brackets in code and markup.** A compiler, a JSON parser and an HTML checker keep a stack of the open brackets and tags, and report the first closer that does not match the top.
- **Paths and URLs.** A web server and a file system resolve `.` and `..` with a stack of names, and a request that goes above the root is a classic security check (the "path traversal" attack).
- **Cancelling operations.** A diff that cancels an insert with a delete, or a chat that removes a message you just retracted, pairs the newest item with the one before it.

## Practice

### 1. By hand: brackets

On the string `{[()]}` what does the stack hold after each character, and what is it at the end?

<details>
<summary>Answer</summary>

`{`, then `{ [`, then `{ [ (`, then `)` closes the `(`: `{ [`, then `]` closes the `[`: `{`, then `}` closes the `{`: empty. The stack is **empty at the end**, so the string is balanced. It was never deeper than 3.

</details>

### 2. The three ways to fail

Give a string for each way the bracket check can fail.

<details>
<summary>Answer</summary>

**A wrong kind:** `(]`. **A closer with nothing open:** `)(` fails at the first character. **A bracket never closed:** `((`, which no closer got wrong and which still leaves two brackets on the stack.

</details>

### 3. Cancelling by hand

What is left of `abccbd`, and of `aabbcc`?

<details>
<summary>Answer</summary>

`abccbd`: the `cc` goes, then `bb` meet and go, leaving **`ad`**. `aabbcc`: all three pairs go, leaving **the empty string**.

</details>

### 4. A path by hand

What is `/a//b/../../..//c/./`?

<details>
<summary>Answer</summary>

Go into `a`, go into `b`, `..` leaves `b`, `..` leaves `a`, the third `..` is at the root and does nothing, go into `c`. The answer is **`/c`**.

</details>

### 5. The groups

After pushing `5, 7, 5, 7, 4, 5`, which values are in the group of count 1, of count 2 and of count 3 of the Maximum Frequency stack, and what is `top`?

<details>
<summary>Answer</summary>

Count 1: `5, 7, 4` (each reached 1 once, in that order). Count 2: `5, 7` (the second 5, then the second 7). Count 3: `5`. `top` is **3**. The first pop takes the top of group 3, the 5.

</details>

### 6. Why the top count goes down by one

When a group becomes empty, why is the next group down never empty as well?

<details>
<summary>Answer</summary>

A value only gets to count `f` after being at count `f - 1`, so every count below a count that was reached was reached too. A pop takes one value out of the top group only; the groups below keep their values. So when group `top` is empty, group `top - 1` still holds at least the value that was just popped.

</details>

### 7. The cost of sorting

For 1,000 values, what does the second-stack sort cost in the lecture's program for a stack that is already in order, for random values, and for the worst order?

<details>
<summary>Answer</summary>

**2,000 moves** (each value popped once and pushed once), **751,220** for random values and **1,500,500** for the worst order. It is O(n²) in the worst case and O(n) when the stack is already in order.

</details>

### 8. Find the bug

A solution of the bracket check returns `True` when it reaches the end without a wrong closer. What input shows the bug?

<details>
<summary>Answer</summary>

`(` or `((`: no closer is wrong, because there are none, and the answer would be `True`. The stack still holds the open brackets, so the check must be **empty at the end** (`not stack`).

</details>

## Project: a stack lab

1. Write the bracket check with a stack and with deleting pairs, and count the steps for strings of 10, 100, 1,000 and 10,000 nested brackets.
2. Add one more kind of bracket pair (`<` and `>`) and make the check take a table of pairs.
3. Make the check **report** where it failed: the index of the closer that did not match, or of the opener that was never closed.
4. Write Simplify Directory Path, then add support for a path that is **relative** (it does not start with `/`) and keeps the `..` it cannot resolve.
5. Write the Maximum Frequency stack with a dictionary of counts and a stack for each count, and then with a heap of (count, time); check them against each other on random operations.
6. Write a stack of your own with `push`, `pop`, `peek`, `is_empty` and `size`, and a `MinStack` on top of it with a second stack.
7. A challenge: sort a stack with the second stack **and recursion** only (no second stack), and count the calls.
8. A challenge: write the browser Back and Forward buttons with two stacks, and say what opening a new page does to each.

## Interview questions

> [!interview] "Check that a string of brackets is balanced."
> Push every opening bracket. For a closing bracket, if the stack is empty or its top is not the matching opener, the string is not balanced; otherwise pop. At the end the stack must be empty. O(n) time and memory, one pass.

> [!interview] "Remove adjacent duplicate characters, again and again."
> Keep the characters that are not deleted on a stack. If the next character equals the top, pop; otherwise push. A deleted pair makes the new top meet the next character, so one pass is enough, where scanning again and again can take O(n²).

> [!interview] "Simplify a Unix path."
> Split on `/`. For each name: skip empty names and `.`, pop on `..` (nothing to pop at the root), and push anything else. The answer is `/` plus the stack joined with `/`. O(n).

> [!interview] "Design a stack that pops the most frequent element."
> A dictionary from value to count, a dictionary from a count to a stack of the values that reached it, and the highest count. Push raises a count and pushes on its group; pop takes the top of the highest group, lowers the count, and lowers the highest count if the group is empty. O(1) each.

> [!interview] "Sort a stack using only another stack."
> Keep the second stack sorted. Pop a value `v` from the first, move back every value on the second that is smaller than `v`, push `v`. O(n²) time, O(n) memory, and no list or recursion.

## Quiz

1. What does a stack give back first?
   - A) The first thing that was put in
   - B) The last thing that was put in
   - C) The smallest thing
   - D) The largest thing
2. In the bracket check, what must be true at the end?
   - A) The stack is empty
   - B) The stack has one item
   - C) The string has even length
   - D) Nothing: if no closer was wrong the string is balanced
3. How many passes does deleting `()`, `[]` and `{}` pairs take on 10,000 characters of `((((...))))` in the lecture?
   - A) 1
   - B) 100
   - C) 5,001
   - D) 10,000
4. In Double Character Trouble, what does the next character do when it equals the top of the stack?
   - A) It is pushed
   - B) Both are deleted: the top is popped and the character is not pushed
   - C) The string is not valid
   - D) The stack is emptied
5. In Simplify Directory Path, what does `..` do at the root?
   - A) It pops from an empty stack
   - B) It adds a `..` to the answer
   - C) Nothing: the parent of the root is the root
   - D) It stops the program
6. In the Maximum Frequency stack, which value does `pop` return when several have the highest count?
   - A) The one pushed first
   - B) The smallest
   - C) The one closest to the top, pushed most recently
   - D) A random one
7. In the Passing game, what is the answer after all the passes?
   - A) The first player who held the ball
   - B) The top of the stack of holders
   - C) The player with the highest id
   - D) The number of passes
8. In Sort stack using another stack, what is kept sorted at all times?
   - A) The given stack
   - B) A list
   - C) The second stack, smallest on top
   - D) Nothing

<details>
<summary>Show Answer Key</summary>

1. **B**: last in, first out.
2. **A**: a bracket that was never closed is a failure too.
3. **C**: each pass deletes only the middle pair.
4. **B**: they are two neighbours, and both go.
5. **C**: the parent of the root is the root.
6. **C**: ties go to the value closest to the top.
7. **B**: a forward pass pushes, a back pass pops.
8. **C**: new values are inserted where they belong.

</details>

For more practice, take the full quiz set [Stacks 1: brackets, cancelling pairs, paths, the most frequent value and sorting a stack](/practice/quiz/stacks-1-brackets-cancelling-pairs-paths-the-most-frequent-value-and-sorting-a-stack/) (16 questions).

## Glossary

- **Stack:** a collection that gives back the last value put in (last in, first out), by `push` and `pop`.
- **Top:** the value that was pushed last and not popped; the only one that can be seen.
- **Push and pop:** adding a value on top, and removing the top.
- **Balanced:** every opening bracket is closed by a bracket of the same kind, in the right order, and none is left open.
- **Canonical path:** the simplest path with the same meaning: no `.`, no `..`, one `/` between names and none at the end.
- **Call stack:** the stack of the function calls that have started and not finished.
- **Group of a count:** in the Maximum Frequency stack, the stack of the values that have reached that count.
- **Invariant:** something that is true before and after every step, like "the second stack is sorted".

## Practice problems for this lecture

The problem map sets 7 coding problems for this lecture's day. Five are new, and two are on the site already:

| Problem | Level | |
|---|---|---|
| Balanced Paranthesis (Valid Parentheses): the one that is still open | Beginner | [Solve it now](/practice/code/valid-parentheses/) |
| Double Character Trouble: a pair that makes a new pair | Intermediate | [Solve it now](/practice/code/double-character-trouble/) |
| Simplify Directory Path: going in and coming out | Intermediate | [Solve it now](/practice/code/simplify-directory-path/) |
| Maximum Frequency stack: a stack of values for each count | Intermediate | [Solve it now](/practice/code/maximum-frequency-stack/) |
| Sort stack using another stack: insert where it belongs | Intermediate | [Solve it now](/practice/code/sort-stack-using-another-stack/) |
| Passing game: the Back button with numbers | Beginner | [Solve it now](/practice/code/passing-game/) |
| Min Stack | Intermediate | [Solve it now](/practice/code/min-stack/) |

The tests check the answers, not the method; the big tests are too big for the slow way. Write the slow way first and check the fast one against it on small inputs. For a practice quiz, take [Stacks 1: brackets, cancelling pairs, paths, the most frequent value and sorting a stack](/practice/quiz/stacks-1-brackets-cancelling-pairs-paths-the-most-frequent-value-and-sorting-a-stack/) (16 questions).

## Go deeper on the site

- [Linked List 3](../11-linked-list-3/README.md): the LRU cache, a dictionary kept beside an ordered structure
- [Recursion 1](../../03-problem-solving-foundations-2/06-recursion-1/README.md): the call stack that every recursion uses
- [Strings](../../03-problem-solving-foundations-2/05-strings/README.md): building a string in a list and joining once
- The [problem map](/practice/problem-map/#lecture-56): this lecture's place in the program

## Further reading & sources

- [Stack (abstract data type)](https://en.wikipedia.org/wiki/Stack_(abstract_data_type)) (Wikipedia) - push, pop and last in, first out.
- [Call stack](https://en.wikipedia.org/wiki/Call_stack) (Wikipedia) - the stack of the calls that have started and not finished.
- [Path (computing)](https://en.wikipedia.org/wiki/Path_(computing)) (Wikipedia) - the names in a path, `.` and `..`, and relative and absolute paths.

## Next
