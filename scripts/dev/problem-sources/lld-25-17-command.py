# LLD 25.17 (Command): a macro that rolls back when a step fails, a pure function that merges typing commands, and a remote control that invokes commands it knows nothing about.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-17-command.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/17-command/README.md'

PROBLEMS = [
P(
    slug='command-atomic-macro', title='Command: A Macro That Rolls Back When a Step Fails', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Run a list of commands as one unit: if step k fails, undo steps k-1 down to 1 in reverse order and report the original error.',
    related=[
        {'slug': 'undo-redo-commands', 'why': 'Commands with a history.'},
        {'slug': 'lld-editor-undo-redo', 'why': 'Undo and redo for a text editor.'},
    ],
    statement=r'''A **command** is any object with an `execute()` and an `undo()` method. Write `Macro`, a command that is made of other commands.

- `Macro(commands)`: a non-empty list (`ValueError` if empty) of objects that both have a callable `execute` and a callable `undo` (`TypeError` otherwise). The macro keeps its own copy of the list.
- `run()` executes the commands in order and returns how many ran. If a command **raises**, the commands that had already finished are undone in **reverse** order (the failing command itself is not undone), and then the **original** error is raised. If an `undo` raises during this rollback, that error is ignored and the rollback continues. After a failed run the macro is not done.
- `undo()` undoes every command in **reverse** order. It raises `RuntimeError` unless the macro is done.
- `run()` raises `RuntimeError` when the macro is already done. After `undo()` it may be run again.
- `is_done()` tells whether the macro has run and has not been undone.

**Example**

```python
Macro([make_dir, write_file, set_permissions]).run()
# if set_permissions fails: write_file is undone, then make_dir
```''',
    starter=r'''class Macro:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

log = []

class Step:
    def __init__(self, name, fail_on=None, undo_fails=False):
        self.name = name
        self.fail_on = fail_on
        self.undo_fails = undo_fails
    def execute(self):
        log.append("do " + self.name)
        if self.fail_on:
            raise self.fail_on
    def undo(self):
        log.append("undo " + self.name)
        if self.undo_fails:
            raise OSError("undo failed")

steps = [Step("a"), Step("b"), Step("c")]
m = Macro(steps)
assert m.is_done() is False
assert m.run() == 3 and m.is_done() is True
assert log == ["do a", "do b", "do c"]
assert raises(RuntimeError, m.run) and log == ["do a", "do b", "do c"]
m.undo()
assert log[3:] == ["undo c", "undo b", "undo a"] and m.is_done() is False
assert raises(RuntimeError, m.undo) and len(log) == 6
log.clear()
assert m.run() == 3 and log == ["do a", "do b", "do c"] and m.is_done() is True
log.clear()
failing = Macro([Step("a"), Step("b"), Step("c", fail_on=ValueError("disk full")), Step("d")])
try:
    failing.run()
    raise AssertionError("no error")
except ValueError as error:
    assert str(error) == "disk full"
assert log == ["do a", "do b", "do c", "undo b", "undo a"]
assert failing.is_done() is False and raises(RuntimeError, failing.undo)
log.clear()
first = Macro([Step("a", fail_on=KeyError("k")), Step("b")])
assert raises(KeyError, first.run) and log == ["do a"] and first.is_done() is False
log.clear()
messy = Macro([Step("a", undo_fails=True), Step("b", undo_fails=True), Step("c", fail_on=RuntimeError("boom"))])
try:
    messy.run()
    raise AssertionError("no error")
except RuntimeError as error:
    assert str(error) == "boom"
assert log == ["do a", "do b", "do c", "undo b", "undo a"]
log.clear()
single = Macro([Step("only")])
assert single.run() == 1 and log == ["do only"]
items = [Step("x"), Step("y")]
copy = Macro(items)
items.append(Step("z"))
log.clear()
assert copy.run() == 2 and log == ["do x", "do y"]
assert raises(ValueError, Macro, [])
class OnlyExecute:
    def execute(self):
        pass
class Broken:
    execute = "not callable"
    def undo(self):
        pass
for bad in ([OnlyExecute()], [Step("a"), object()], [Broken()], [None], ["a"]):
    assert raises(TypeError, Macro, bad), bad''',
    solution=r'''class Macro:
    def __init__(self, commands):
        commands = list(commands)
        if not commands:
            raise ValueError("a macro needs at least one command")
        for command in commands:
            if not callable(getattr(command, "execute", None)) or not callable(getattr(command, "undo", None)):
                raise TypeError("every command needs execute() and undo()")
        self._commands = commands
        self._done = False

    def is_done(self):
        return self._done

    def run(self):
        if self._done:
            raise RuntimeError("the macro has already run")
        finished = []
        try:
            for command in self._commands:
                command.execute()
                finished.append(command)
        except Exception:
            for command in reversed(finished):
                try:
                    command.undo()
                except Exception:
                    pass
            raise
        self._done = True
        return len(finished)

    def undo(self):
        if not self._done:
            raise RuntimeError("the macro has not run")
        for command in reversed(self._commands):
            command.undo()
        self._done = False''',
    explanation=r'''A macro groups commands into one unit. The value of the pattern shows in the failure path: because every command knows how to undo itself, the macro can give "all or nothing" without knowing what any step does. The rollback walks the **finished** commands in reverse, because later steps may depend on earlier ones (you remove the file before you remove its folder), and it skips the command that failed, since it never completed.

Two details decide whether this is robust. The rollback must keep going when one `undo` fails, otherwise a single bad undo leaves the rest half done; the original error is the one the caller needs, so it is the one that is raised. And the macro copies the list and flips `_done` only at the very end, so a failed run leaves it clean and ready for another attempt.''',
    hints=[
        r'''Keep a list of the commands that finished; on an error walk it backwards.''',
        r'''Wrap each rollback `undo` in its own `try/except` so one failure does not stop the others.''',
        r'''Set `_done = True` only after the loop succeeded.''',
    ],
),
P(
    slug='command-coalesce-typing', title='Command: Merge Typing Into One Undo Step', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write the pure function that merges adjacent insert and delete commands so one undo removes a whole word, not one letter.',
    related=[
        {'slug': 'bounded-undo-editor', 'why': 'Compare with saving snapshots.'},
        {'slug': 'lld-editor-undo-redo', 'why': 'The editor these commands would drive.'},
    ],
    statement=r'''An editor records one command per keystroke, so undo removes one letter at a time. Write `coalesce(commands)` which merges neighbouring commands that form one action. A command is a tuple:

- `("insert", pos, text)`: `pos` is an `int` of at least 0 (not a `bool`) and `text` is a non-empty string;
- `("delete", pos, n)`: `pos` is an `int` of at least 0 and `n` an `int` of at least 1.

Anything else (a list instead of a tuple, a wrong length, an unknown kind, a bad value) raises `ValueError`.

Merge rules, applied left to right to each command and the **last command already kept**:

1. `insert` after `insert`, when the new `pos` equals the previous `pos + len(previous text)` (typing continues): one `insert` at the previous `pos` with the texts joined.
2. `delete` after `delete` at the **same** `pos` (forward delete): one `delete` at that `pos` with the counts added.
3. `delete` after `delete` when `new pos + new n` equals the previous `pos` (backspace): one `delete` at the new `pos` with the counts added.
4. Anything else is kept as a separate command.

Merging chains (a merged command can merge again). Return a **new** list of tuples; the input is not changed. Replaying the result on any text must give the same text as replaying the original.

**Example**

```python
coalesce([("insert", 0, "h"), ("insert", 1, "i")])   # [('insert', 0, 'hi')]
```''',
    starter=r'''def coalesce(commands):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def replay(text, commands):
    for kind, pos, arg in commands:
        if kind == "insert":
            text = text[:pos] + arg + text[pos:]
        else:
            text = text[:pos] + text[pos + arg:]
    return text

assert coalesce([("insert", 0, "h"), ("insert", 1, "i")]) == [("insert", 0, "hi")]
assert coalesce([]) == [] and coalesce([("insert", 3, "x")]) == [("insert", 3, "x")]
typing = [("insert", 0, "h"), ("insert", 1, "i"), ("insert", 2, "!"), ("delete", 2, 1), ("delete", 1, 1), ("insert", 5, "x")]
assert coalesce(typing) == [("insert", 0, "hi!"), ("delete", 1, 2), ("insert", 5, "x")]
assert replay("", coalesce(typing)) == replay("", typing) == "hx"
assert coalesce([("insert", 0, "ab"), ("insert", 2, "cd"), ("insert", 4, "e")]) == [("insert", 0, "abcde")]
assert coalesce([("insert", 0, "a"), ("insert", 5, "b")]) == [("insert", 0, "a"), ("insert", 5, "b")]
assert coalesce([("insert", 3, "a"), ("insert", 3, "b")]) == [("insert", 3, "a"), ("insert", 3, "b")]
assert coalesce([("insert", 3, "a"), ("insert", 2, "b")]) == [("insert", 3, "a"), ("insert", 2, "b")]
assert coalesce([("delete", 4, 1), ("delete", 4, 1), ("delete", 4, 2)]) == [("delete", 4, 4)]
assert coalesce([("delete", 5, 1), ("delete", 4, 1), ("delete", 3, 1)]) == [("delete", 3, 3)]
assert coalesce([("delete", 2, 3), ("delete", 0, 2)]) == [("delete", 0, 5)]
assert coalesce([("delete", 4, 1), ("delete", 6, 1)]) == [("delete", 4, 1), ("delete", 6, 1)]
assert coalesce([("delete", 5, 1), ("delete", 3, 1)]) == [("delete", 5, 1), ("delete", 3, 1)]
assert coalesce([("delete", 5, 1), ("delete", 4, 2)]) == [("delete", 5, 1), ("delete", 4, 2)]
assert coalesce([("insert", 0, "a"), ("delete", 1, 1)]) == [("insert", 0, "a"), ("delete", 1, 1)]
assert coalesce([("delete", 0, 1), ("insert", 0, "a")]) == [("delete", 0, 1), ("insert", 0, "a")]
assert coalesce([("insert", 0, "a"), ("delete", 0, 1), ("insert", 0, "b"), ("insert", 1, "c")]) == [("insert", 0, "a"), ("delete", 0, 1), ("insert", 0, "bc")]
assert coalesce([("insert", 0, "a"), ("insert", 1, "b"), ("delete", 0, 1), ("insert", 0, "c")]) == [("insert", 0, "ab"), ("delete", 0, 1), ("insert", 0, "c")]
for start in ("", "hello world", "abc"):
    for seq in (typing, [("insert", 1, "x"), ("insert", 2, "y"), ("delete", 3, 1), ("delete", 2, 1)], [("delete", 2, 3), ("delete", 0, 2), ("insert", 0, "ZZ")], [("delete", 1, 1), ("delete", 1, 1), ("delete", 1, 1)]):
        assert replay(start, coalesce(seq)) == replay(start, seq), (start, seq)
original = [("insert", 0, "a"), ("insert", 1, "b")]
copy = list(original)
result = coalesce(original)
assert original == copy and result is not original and isinstance(result, list) and isinstance(result[0], tuple)
for bad in ([["insert", 0, "a"]], [("insert", 0)], [("insert", 0, "a", 1)], [("paste", 0, "a")], [("insert", -1, "a")], [("insert", 0, "")], [("insert", 0, 5)],
            [("insert", 1.5, "a")], [("insert", True, "a")], [("delete", 0, 0)], [("delete", -1, 1)], [("delete", 0, "1")], [("delete", 0, True)], ["insert"], [None], [5]):
    assert raises(ValueError, coalesce, bad), bad
assert raises(ValueError, coalesce, [("insert", 0, "a"), ("insert", 1, "")])''',
    solution=r'''def _check(command):
    if type(command) is not tuple or len(command) != 3:
        raise ValueError("a command is a tuple of three items")
    kind, pos, arg = command
    if type(pos) is not int or pos < 0:
        raise ValueError("pos must be an int of at least 0")
    if kind == "insert":
        if type(arg) is not str or not arg:
            raise ValueError("insert needs a non-empty string")
    elif kind == "delete":
        if type(arg) is not int or arg < 1:
            raise ValueError("delete needs a count of at least 1")
    else:
        raise ValueError("unknown command: " + str(kind))
    return command


def coalesce(commands):
    kept = []
    for command in commands:
        kind, pos, arg = _check(command)
        if kept:
            last_kind, last_pos, last_arg = kept[-1]
            if kind == "insert" and last_kind == "insert" and pos == last_pos + len(last_arg):
                kept[-1] = ("insert", last_pos, last_arg + arg)
                continue
            if kind == "delete" and last_kind == "delete":
                if pos == last_pos:
                    kept[-1] = ("delete", last_pos, last_arg + arg)
                    continue
                if pos + arg == last_pos:
                    kept[-1] = ("delete", pos, last_arg + arg)
                    continue
        kept.append(command)
    return kept''',
    explanation=r'''Real editors do this: undo removes a word, not a letter, because the recorded commands were merged when they formed one action. The function is pure on purpose, so you can test the one property that matters, **replaying the merged list gives the same text as replaying the original**; the test checks that on several starting texts and sequences, not only on the examples written out.

The three merge rules are all "does this command start exactly where the last one ended?". Typing forward ends at `pos + len(text)`. A forward delete leaves the next character at the same `pos`. A backspace moves left, so the new range **ends** where the old one began (`pos + n == last_pos`). Notice what is not merged: an insert after a delete, an insert somewhere else, a delete that leaves a gap. Merging those would still look plausible and would change what the text becomes. The commands are validated even when they are not merged, so a bad command late in the list cannot slip through.''',
    hints=[
        r'''Keep a result list and compare each command only with its last element.''',
        r'''For a backspace the new range ends where the previous one began: `pos + n == last_pos`.''',
        r'''Validate every command first, including the ones that end up merged.''',
    ],
),
P(
    slug='command-remote-control', title='Command: A Remote Control That Knows Nothing About Its Devices', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='The invoker holds commands in numbered slots, runs them on button presses, and keeps a one-step undo; it never mentions a lamp or a fan.',
    related=[
        {'slug': 'undo-redo-commands', 'why': 'Commands with a history.'},
        {'slug': 'lld-job-queue-retries', 'why': 'Commands waiting to be run later.'},
    ],
    statement=r'''Write `RemoteControl(slots)`, the **invoker** of the command pattern. A command is any object with `execute()` and `undo()`.

- `slots` is an `int` from 1 to 10 (not a `bool`), else `ValueError`.
- `set(slot, on, off=None)` puts a command in a slot for the "on" button and, optionally, one for "off". `slot` runs from 0 to `slots - 1` (`ValueError` otherwise). `on` and `off` (when given) need callable `execute` and `undo` (`TypeError`). Setting a slot again replaces both buttons.
- `press_on(slot)` and `press_off(slot)` execute the command of that button and return `True`. If the button has no command (empty slot, or no off command) they return `False` and do **nothing at all**, including leaving the undo memory as it was. A bad slot raises `ValueError`.
- `undo()` calls `undo()` on the command of the **last successful press** and returns `True`. It remembers only one step: a second `undo()` in a row, or an `undo()` before any press, returns `False`. A new successful press makes it available again.
- `log()` returns a new list of the successful presses, as strings such as `"0:on"` and `"2:off"`, in order. An `undo()` adds `"undo"` to the log.
- If a command's `execute` raises, the error passes through and nothing is logged and the undo memory is unchanged.

**Example**

```python
remote = RemoteControl(3)
remote.set(0, LightOn(lamp), LightOff(lamp))
remote.press_on(0)    # True
remote.undo()         # True: the lamp is off again
```''',
    starter=r'''class RemoteControl:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Lamp:
    def __init__(self):
        self.on = False

class LampOn:
    def __init__(self, lamp):
        self.lamp = lamp
    def execute(self):
        self.lamp.on = True
    def undo(self):
        self.lamp.on = False

class LampOff:
    def __init__(self, lamp):
        self.lamp = lamp
    def execute(self):
        self.lamp.on = False
    def undo(self):
        self.lamp.on = True

class Counter:
    def __init__(self):
        self.value = 0
        self.undone = 0
    def execute(self):
        self.value += 1
    def undo(self):
        self.undone += 1

lamp = Lamp()
r = RemoteControl(3)
assert r.log() == [] and r.undo() is False
r.set(0, LampOn(lamp), LampOff(lamp))
assert lamp.on is False
assert r.press_on(0) is True and lamp.on is True
assert r.press_off(0) is True and lamp.on is False
assert r.log() == ["0:on", "0:off"]
assert r.undo() is True and lamp.on is True and r.log() == ["0:on", "0:off", "undo"]
assert r.undo() is False and lamp.on is True and r.log()[-1] == "undo" and len(r.log()) == 3
assert r.press_on(0) is True and r.undo() is True and lamp.on is False and len(r.log()) == 5
lamp.on = False
r.press_on(0)
assert r.press_on(1) is False and r.press_off(2) is False
assert r.undo() is True and lamp.on is False
assert r.log()[-2:] == ["0:on", "undo"]
r.set(1, Counter())
assert r.press_off(1) is False and r.press_on(1) is True
c0, c1 = Counter(), Counter()
r2 = RemoteControl(2)
r2.set(0, c0)
r2.set(1, c1, c0)
r2.press_on(0)
r2.press_on(1)
r2.press_off(1)
assert (c0.value, c1.value) == (2, 1)
assert r2.press_off(0) is False and r2.undo() is True and c0.undone == 1 and c1.undone == 0
r2.press_on(1)
assert r2.press_off(0) is False and r2.undo() is True and c1.undone == 1
assert r2.undo() is False
r2.set(0, c1)
r2.press_off(0)
assert r2.press_off(0) is False
r2.press_on(0)
assert c1.value == 3
a, b = Counter(), Counter()
r3 = RemoteControl(1)
r3.set(0, a, b)
r3.set(0, b)
assert r3.press_on(0) is True and (a.value, b.value) == (0, 1) and r3.press_off(0) is False
class Exploding:
    def execute(self):
        raise KeyError("no power")
    def undo(self):
        pass
r4 = RemoteControl(2)
c4 = Counter()
r4.set(0, c4)
r4.set(1, Exploding())
r4.press_on(0)
assert raises(KeyError, r4.press_on, 1)
assert r4.log() == ["0:on"] and r4.undo() is True and r4.log() == ["0:on", "undo"] and c4.undone == 1
snapshot = r4.log()
snapshot.append("tamper")
assert r4.log() == ["0:on", "undo"]
for bad in (0, 11, -1, 2.5, "3", None, True):
    assert raises(ValueError, RemoteControl, bad), bad
assert RemoteControl(1) is not None and RemoteControl(10) is not None
r5 = RemoteControl(2)
for bad in (-1, 2, 5, "0", None, 0.0, True):
    assert raises(ValueError, r5.set, bad, Counter()), bad
    assert raises(ValueError, r5.press_on, bad), bad
    assert raises(ValueError, r5.press_off, bad), bad
class Half:
    def execute(self):
        pass
class OnlyUndo:
    def undo(self):
        pass
for bad in (None, Half(), OnlyUndo(), "cmd", 5):
    assert raises(TypeError, r5.set, 0, bad), bad
for bad in (Half(), "cmd", 5):
    assert raises(TypeError, r5.set, 0, Counter(), bad), bad''',
    solution=r'''def _is_command(obj):
    return callable(getattr(obj, "execute", None)) and callable(getattr(obj, "undo", None))


class RemoteControl:
    def __init__(self, slots):
        if type(slots) is not int or not 1 <= slots <= 10:
            raise ValueError("slots must be an int from 1 to 10")
        self._slots = slots
        self._buttons = {}
        self._log = []
        self._last = None

    def _check_slot(self, slot):
        if type(slot) is not int or not 0 <= slot < self._slots:
            raise ValueError("no such slot")

    def set(self, slot, on, off=None):
        self._check_slot(slot)
        if not _is_command(on):
            raise TypeError("on must be a command")
        if off is not None and not _is_command(off):
            raise TypeError("off must be a command")
        self._buttons[slot] = {"on": on, "off": off}

    def _press(self, slot, button):
        self._check_slot(slot)
        command = self._buttons.get(slot, {}).get(button)
        if command is None:
            return False
        command.execute()
        self._last = command
        self._log.append(str(slot) + ":" + button)
        return True

    def press_on(self, slot):
        return self._press(slot, "on")

    def press_off(self, slot):
        return self._press(slot, "off")

    def undo(self):
        if self._last is None:
            return False
        self._last.undo()
        self._last = None
        self._log.append("undo")
        return True

    def log(self):
        return list(self._log)''',
    explanation=r'''The remote is the **invoker**: it stores commands and runs them, and it never mentions a lamp, a fan or a door. Everything device-specific lives in the command objects, so you can wire a new device without opening `RemoteControl`. That is the whole point of putting a request in an object.

The corner cases are rules about memory. A press on an empty button must change nothing, not even the undo memory, otherwise a stray click would make the previous real action impossible to undo. And `execute` runs **before** anything is recorded, so a command that raises leaves the log and the undo memory exactly as they were. This remote keeps one step of undo on purpose, which is the smallest version; a list of executed commands popped from the end would give unlimited undo, and the test for `undo()` twice in a row is the one you would change.''',
    hints=[
        r'''Store for each slot a dict with the "on" and the "off" command (the off one may be `None`).''',
        r'''Run `execute()` first; only if it did not raise, store the command as `_last` and append to the log.''',
        r'''After an undo set `_last` back to `None`, so a second undo returns `False`.''',
    ],
),
]
