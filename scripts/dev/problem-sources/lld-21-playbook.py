# LLD 21 (LLD interview playbook): three problems. The clock split into whole minutes; the rescue move when behind; finding the silent stretches in a recorded run.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-21-playbook.py
L = 'lld/21-lld-interview-playbook/README.md'

PROBLEMS = [
P(
    slug='interview-time-plan', title='The 45-Minute Clock: Split Any Length into Whole Minutes', topic='python-fundamentals', difficulty='intermediate', module=L,
    description='Scale the six-phase interview plan to any length with whole minutes, using largest remainders so the phases always add up exactly.',
    related=[
        {'slug': 'rescue-move', 'why': 'Uses the plan you build here to decide what to do when behind.'},
        {'slug': 'weighted-split-remainder', 'why': 'The same largest-remainder idea for splitting money.'},
    ],
    statement=r'''The playbook splits 45 minutes into six phases (clarify 5, entities 5, diagram 10, code 15, tradeoffs 7, buffer 3). Real rounds are 30, 60 or 90 minutes, so scale the plan and keep **whole minutes**.

Write `time_plan(total, weights)`:

- `total` is the length in minutes (a positive `int`). `weights` is a non-empty `list` of `(name, weight)` tuples: `name` a non-empty `str`, unique; `weight` a positive `int`.
- Each phase gets `total * weight / sum(weights)` minutes, rounded to whole minutes **by largest remainder**: give every phase the floor of its share, then hand the leftover minutes one each to the phases with the **largest fractional remainder**, ties going to the **earlier** phase.
- Return `[(name, start, end), ...]` in the given order, contiguous from `0`; `end` is exclusive, so a phase of `n` minutes is `(name, s, s + n)`.
- A phase that would get **0 minutes** is an error.

Raise `ValueError` for any bad input (`bool` is not an `int`).

**Example**

```python
PLAN = [("clarify", 5), ("entities", 5), ("diagram", 10), ("code", 15), ("tradeoffs", 7), ("buffer", 3)]
time_plan(45, PLAN)[3]      # ('code', 20, 35)
time_plan(60, PLAN)[0]      # ('clarify', 0, 7)
```''',
    starter=r'''def time_plan(total, weights):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

PLAN = [("clarify", 5), ("entities", 5), ("diagram", 10), ("code", 15), ("tradeoffs", 7), ("buffer", 3)]

def part1():
    assert time_plan(45, PLAN) == [("clarify", 0, 5), ("entities", 5, 10), ("diagram", 10, 20), ("code", 20, 35), ("tradeoffs", 35, 42), ("buffer", 42, 45)]
    assert time_plan(90, PLAN) == [("clarify", 0, 10), ("entities", 10, 20), ("diagram", 20, 40), ("code", 40, 70), ("tradeoffs", 70, 84), ("buffer", 84, 90)]
    return True

def part2():
    assert time_plan(60, PLAN) == [("clarify", 0, 7), ("entities", 7, 14), ("diagram", 14, 27), ("code", 27, 47), ("tradeoffs", 47, 56), ("buffer", 56, 60)]
    assert time_plan(30, PLAN) == [("clarify", 0, 3), ("entities", 3, 6), ("diagram", 6, 13), ("code", 13, 23), ("tradeoffs", 23, 28), ("buffer", 28, 30)]
    for total in (13, 31, 44, 46, 59, 61, 100, 119):
        spans = time_plan(total, PLAN)
        assert spans[0][1] == 0 and spans[-1][2] == total
        assert all(spans[i][2] == spans[i + 1][1] for i in range(5))
        assert all(e > s for _, s, e in spans)
    return True

def part3():
    assert time_plan(4, [("a", 1), ("b", 1), ("c", 1)]) == [("a", 0, 2), ("b", 2, 3), ("c", 3, 4)]
    assert time_plan(5, [("a", 1), ("b", 1), ("c", 1)]) == [("a", 0, 2), ("b", 2, 4), ("c", 4, 5)]
    assert time_plan(10, [("only", 3)]) == [("only", 0, 10)]
    assert time_plan(7, [("x", 2), ("y", 5)]) == [("x", 0, 2), ("y", 2, 7)]
    assert time_plan(10, [("x", 1), ("y", 2)]) == [("x", 0, 3), ("y", 3, 10)]
    return True

def part4():
    assert raises(ValueError, time_plan, 5, [("x", 1), ("y", 100)])
    assert raises(ValueError, time_plan, 0, PLAN) and raises(ValueError, time_plan, -45, PLAN)
    assert raises(ValueError, time_plan, 5, PLAN) and raises(ValueError, time_plan, 7, PLAN)
    assert raises(ValueError, time_plan, 45.0, PLAN) and raises(ValueError, time_plan, True, [("a", 1)]) and raises(ValueError, time_plan, "45", PLAN)
    assert raises(ValueError, time_plan, 45, []) and raises(ValueError, time_plan, 45, None) and raises(ValueError, time_plan, 45, tuple(PLAN))
    assert raises(ValueError, time_plan, 45, [("a", 1), ("a", 2)])
    assert raises(ValueError, time_plan, 45, [("", 1)]) and raises(ValueError, time_plan, 45, [(1, 1)])
    assert raises(ValueError, time_plan, 45, [("a", 0)]) and raises(ValueError, time_plan, 45, [("a", -1)])
    assert raises(ValueError, time_plan, 45, [("a", 1.5)]) and raises(ValueError, time_plan, 45, [("a", True)])
    assert raises(ValueError, time_plan, 45, [["a", 1]])
    assert raises(ValueError, time_plan, 45, [("a",)]) and raises(ValueError, time_plan, 45, ["ab"]) and raises(ValueError, time_plan, 45, [("a", 1, 2)])
    return True

assert part1()
assert part2()
assert part3()
assert part4()''',
    solution=r'''def _whole(x):
    return type(x) is int


def time_plan(total, weights):
    if not _whole(total) or total < 1:
        raise ValueError("total must be a positive int")
    if type(weights) is not list or not weights:
        raise ValueError("weights must be a non-empty list")
    names = set()
    for item in weights:
        if type(item) is not tuple or len(item) != 2:
            raise ValueError("each weight is (name, weight)")
        name, weight = item
        if type(name) is not str or name == "" or name in names or not _whole(weight) or weight < 1:
            raise ValueError("bad phase")
        names.add(name)
    whole = sum(w for _, w in weights)
    minutes = [total * w // whole for _, w in weights]
    remainders = [total * w % whole for _, w in weights]
    left = total - sum(minutes)
    for i in sorted(range(len(weights)), key=lambda i: (-remainders[i], i))[:left]:
        minutes[i] += 1
    if min(minutes) < 1:
        raise ValueError("a phase would get no time")
    spans, start = [], 0
    for (name, _), n in zip(weights, minutes):
        spans.append((name, start, start + n))
        start += n
    return spans''',
    explanation=r'''Rounding each phase on its own can leave the plan a minute short or long (`6.67 -> 7` three times in a row adds up to too much). **Largest remainder** avoids that: everyone gets the floor of their share, and the minutes that are left over go, one each, to the phases that lost the biggest fraction. The total is exact by construction, and ties go to the earlier phase so the answer is deterministic.

The remainders are compared as integers (`total * weight % sum(weights)`), never as floats, so there is no rounding noise. For 60 minutes the six ideal shares are 6.67, 6.67, 13.33, 20, 9.33 and 4: the floors add to 58, and the two leftover minutes go to the two phases with a `2/3` remainder, giving `7, 7, 13, 20, 9, 4`. A final check refuses a plan in which some phase would get no time at all, because "phase 2 takes zero minutes" is a plan nobody can follow.''',
    hints=[
        r'''Compute `total * weight // sum` for each phase and the remainder `total * weight % sum`; the minutes still unassigned equal `total - sum(floors)`.''',
        r'''Sort phase indexes by `(-remainder, index)` and give the first `left` of them one extra minute; then build the contiguous `(name, start, end)` spans.''',
    ],
),
P(
    slug='rescue-move', title='Behind Schedule: Pick the Rescue Move', topic='python-fundamentals', difficulty='intermediate', module=L,
    description='Given the plan, the current phase and the clock, say what to do: stay on track, wrap up, or use the rescue for that phase.',
    related=[
        {'slug': 'interview-time-plan', 'why': 'Builds the plan this problem reads.'},
        {'slug': 'silent-stretches', 'why': 'The other half of the dry run: finding the silence.'},
    ],
    statement=r'''Write `rescue_move(plan, phase, now)`. `plan` is a list of `(name, start, end)` spans (as `time_plan` returns, `end` exclusive), `phase` is the name of the phase you are **currently working on**, and `now` is the elapsed minute count.

Return one of these strings, checking the rules **in this order**:

1. If `now` is greater than the last phase's `end`: `"out of time: recap"`.
2. If `now <= end` of the current phase: `"on track"`.
3. If you are **1 or 2** minutes past that `end`: `"wrap up <phase>"` (for example `"wrap up code"`).
4. Otherwise (3 or more minutes over): the rescue for that phase:
   - `code`: `"stub the rest and narrate the flow"`
   - `tradeoffs`: `"name three simplifications and stop"`
   - any other phase: `"write assumptions and move on"`

Raise `ValueError` if `plan` is not a non-empty list, `phase` is not in the plan, or `now` is not a non-negative `int` (`bool` is not an `int`).

**Example**

```python
plan = [("clarify", 0, 5), ("code", 5, 20)]
rescue_move(plan, "code", 18)    # 'on track'
rescue_move(plan, "code", 22)    # 'out of time: recap'
```''',
    starter=r'''def rescue_move(plan, phase, now):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

PLAN = [("clarify", 0, 5), ("entities", 5, 10), ("diagram", 10, 20), ("code", 20, 35), ("tradeoffs", 35, 42), ("buffer", 42, 45)]

def part1():
    assert rescue_move(PLAN, "clarify", 4) == "on track"
    assert rescue_move(PLAN, "clarify", 5) == "on track"
    assert rescue_move(PLAN, "code", 0) == "on track"
    assert rescue_move(PLAN, "code", 35) == "on track"
    assert rescue_move(PLAN, "buffer", 45) == "on track"
    assert rescue_move([("only", 0, 10)], "only", 10) == "on track"
    return True

def part2():
    assert rescue_move(PLAN, "clarify", 6) == "wrap up clarify"
    assert rescue_move(PLAN, "clarify", 7) == "wrap up clarify"
    assert rescue_move(PLAN, "code", 36) == "wrap up code"
    assert rescue_move(PLAN, "code", 37) == "wrap up code"
    assert rescue_move(PLAN, "tradeoffs", 44) == "wrap up tradeoffs"
    return True

def part3():
    assert rescue_move(PLAN, "clarify", 8) == "write assumptions and move on"
    assert rescue_move(PLAN, "entities", 20) == "write assumptions and move on"
    assert rescue_move(PLAN, "diagram", 33) == "write assumptions and move on"
    assert rescue_move(PLAN, "code", 38) == "stub the rest and narrate the flow"
    assert rescue_move(PLAN, "code", 45) == "stub the rest and narrate the flow"
    assert rescue_move(PLAN, "tradeoffs", 45) == "name three simplifications and stop"
    assert rescue_move(PLAN, "tradeoffs", 46) == "out of time: recap"
    assert rescue_move(PLAN, "clarify", 46) == "out of time: recap"
    assert rescue_move(PLAN, "buffer", 100) == "out of time: recap"
    return True

def part4():
    assert raises(ValueError, rescue_move, [], "code", 1) and raises(ValueError, rescue_move, None, "code", 1)
    assert raises(ValueError, rescue_move, tuple(PLAN), "code", 1)
    assert raises(ValueError, rescue_move, PLAN, "nope", 1) and raises(ValueError, rescue_move, PLAN, None, 1)
    assert raises(ValueError, rescue_move, PLAN, "code", -1) and raises(ValueError, rescue_move, PLAN, "code", 1.5)
    assert raises(ValueError, rescue_move, PLAN, "code", True) and raises(ValueError, rescue_move, PLAN, "code", "3")
    return True

assert part1()
assert part2()
assert part3()
assert part4()''',
    solution=r'''def rescue_move(plan, phase, now):
    if type(plan) is not list or not plan:
        raise ValueError("plan must be a non-empty list")
    if type(now) is not int or now < 0:
        raise ValueError("now must be a non-negative int")
    ends = {name: end for name, _, end in plan}
    if phase not in ends:
        raise ValueError("unknown phase")
    if now > plan[-1][2]:
        return "out of time: recap"
    over = now - ends[phase]
    if over <= 0:
        return "on track"
    if over <= 2:
        return "wrap up " + phase
    if phase == "code":
        return "stub the rest and narrate the flow"
    if phase == "tradeoffs":
        return "name three simplifications and stop"
    return "write assumptions and move on"''',
    explanation=r'''The rules are a small ladder, and **the order is the logic**. Running out of the whole interview beats everything, because no phase advice helps once the clock has passed the last phase: recap. Then being at or before the phase's end is simply on track. A one or two minute overrun is not an emergency, so the advice is to finish ("wrap up"); only three or more minutes over triggers the real rescue, and that depends on the phase: in `code` you protect time for trade-offs by stubbing the rest and narrating, in `tradeoffs` you stop at three named simplifications, and anywhere earlier you write the assumption down and move on rather than polishing.

Checking `now` before `ends[phase]` also means a late `clarify` at minute 46 is "out of time", not "write assumptions", which is what a real interviewer would expect you to notice. The inputs are validated up front (an empty plan, an unknown phase or a `bool` clock all raise), so a typo cannot silently produce "on track".''',
    hints=[
        r'''Build a `{name: end}` map; compare `now` with the last span's `end` first, then with the phase's own `end`.''',
        r'''Let `over = now - end`; `over <= 0` is on track, `1..2` is "wrap up", and anything bigger depends on the phase name.''',
    ],
),
P(
    slug='silent-stretches', title='The Dry Run: Find the Silent Stretches', topic='python-fundamentals', difficulty='beginner', module=L,
    description='From the seconds at which you spoke, list every silence longer than a limit, including the start and the end of the run.',
    related=[
        {'slug': 'rescue-move', 'why': 'What to do when the clock is the problem rather than the silence.'},
        {'slug': 'interview-time-plan', 'why': 'The plan the recorded run is measured against.'},
    ],
    statement=r'''The playbook's dry run says: record yourself and count silent stretches longer than 30 seconds. Write `silent_stretches(times, total, limit=30)`.

- `times` is a `list` of the **seconds** at which you spoke, in non-decreasing order, each between `0` and `total` inclusive.
- `total` is the length of the recording in seconds (a positive `int`).
- `limit` is a positive `int` (default `30`).

Treat the recording as the boundaries `0`, then every time in `times`, then `total`. Return the list of `(start, end)` pairs, in order, for every gap between two **consecutive** boundaries that is **strictly longer** than `limit` (a gap of exactly `limit` is fine). This includes the silence before you first spoke and the silence after you last spoke.

Raise `ValueError` for bad input: `times` not a list, a value that is not an `int` (`bool` is not an `int`), out of range, or not in non-decreasing order; `total` or `limit` not a positive `int`.

**Example**

```python
silent_stretches([10, 50, 60, 200], 300)    # [(10, 50), (60, 200), (200, 300)]
silent_stretches([], 20)                    # []
```''',
    starter=r'''def silent_stretches(times, total, limit=30):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def part1():
    assert silent_stretches([10, 50, 60, 200], 300) == [(10, 50), (60, 200), (200, 300)]
    assert silent_stretches([], 20) == []
    assert silent_stretches([], 31) == [(0, 31)]
    assert silent_stretches([], 30) == []
    assert silent_stretches([5, 10, 15, 20], 25) == []
    assert silent_stretches([0, 300], 300) == [(0, 300)]
    return True

def part2():
    assert silent_stretches([40], 50) == [(0, 40)]
    assert silent_stretches([10], 50) == [(10, 50)]
    assert silent_stretches([30, 60], 90) == []
    assert silent_stretches([31, 62], 93) == [(0, 31), (31, 62), (62, 93)]
    assert silent_stretches([0, 0, 100], 100) == [(0, 100)]
    assert silent_stretches([100, 100], 100) == [(0, 100)]
    assert silent_stretches([10, 10, 10], 30) == []
    return True

def part3():
    assert silent_stretches([10, 50], 60, 5) == [(0, 10), (10, 50), (50, 60)]
    assert silent_stretches([10, 50], 60, 10) == [(10, 50)]
    assert silent_stretches([10, 50], 60, 40) == []
    assert silent_stretches([10, 50], 60, 39) == [(10, 50)]
    assert silent_stretches([20, 80, 90], 300, 60) == [(90, 300)]
    assert silent_stretches([20, 80, 90], 300, 59) == [(20, 80), (90, 300)]
    return True

def part4():
    assert raises(ValueError, silent_stretches, (1, 2), 10) and raises(ValueError, silent_stretches, None, 10)
    assert raises(ValueError, silent_stretches, [5, 3], 10) and raises(ValueError, silent_stretches, [-1], 10)
    assert raises(ValueError, silent_stretches, [11], 10) and raises(ValueError, silent_stretches, [1.5], 10)
    assert raises(ValueError, silent_stretches, [True], 10) and raises(ValueError, silent_stretches, ["3"], 10)
    assert raises(ValueError, silent_stretches, [], 0) and raises(ValueError, silent_stretches, [], -5)
    assert raises(ValueError, silent_stretches, [], 10.0) and raises(ValueError, silent_stretches, [], True)
    assert raises(ValueError, silent_stretches, [], 10, 0) and raises(ValueError, silent_stretches, [], 10, -1)
    assert raises(ValueError, silent_stretches, [], 10, 2.5) and raises(ValueError, silent_stretches, [], 10, True)
    assert silent_stretches([10], 10) == [] and silent_stretches([0], 40) == [(0, 40)]
    return True

assert part1()
assert part2()
assert part3()
assert part4()''',
    solution=r'''def _whole(x):
    return type(x) is int


def silent_stretches(times, total, limit=30):
    if not _whole(total) or total < 1 or not _whole(limit) or limit < 1:
        raise ValueError("total and limit must be positive ints")
    if type(times) is not list:
        raise ValueError("times must be a list")
    previous = 0
    for t in times:
        if not _whole(t) or t < previous or t > total:
            raise ValueError("times must be ints in order, within the recording")
        previous = t
    marks = [0] + times + [total]
    return [(a, b) for a, b in zip(marks, marks[1:]) if b - a > limit]''',
    explanation=r'''Turn the recording into **boundaries**: the start (`0`), every moment you spoke, and the end (`total`). Silence is then just the gap between two neighbouring boundaries, so one `zip(marks, marks[1:])` finds all of them, including the two easy-to-forget ones: the silence before your first word and the one after your last. Using `0` and `total` as sentinels removes both special cases.

The comparison is **strictly greater** than the limit, because the drill says "longer than 30 seconds": a 30-second pause is a normal thinking pause. Validation matters here for the same reason as in any log analysis: a time past the end of the recording, or one that goes backwards, would produce a negative gap that silently hides a real silence, so those raise instead.''',
    hints=[
        r'''Build `marks = [0] + times + [total]` and look at each consecutive pair.''',
        r'''Keep a pair only when `b - a > limit`; validate order and range while scanning `times`.''',
    ],
),
]
