# SDE Program, track 05, lecture 47 (Binary Search 3). The problem map sets three coding problems for this lecture's day (Day 48), none on the site yet: Painter's Partition Problem (split boards
# among painters to minimise the time), Allocate Books (split books among students to minimise the largest load) and Food Packets Distribution (maximise the minimum share). The lecture's plan
# also names the classic of the family, Aggressive Cows, so it is built here too. Every answer is checked against a slow version that tries everything on small inputs; the big inputs have
# answers that are worked out another way, or are checked at the answer and one step before it.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-05-03-binary-search-3.py
LECTURE = 'sde-program/05-advanced-dsa-2/03-binary-search-3/README.md'

PROBLEMS = [
P(
    slug='allocate-books', title='Allocate Books', topic='binary-search-and-sorting', difficulty='intermediate', module=LECTURE,
    description='Split a row of books among students, each reading books next to each other, so that the student who reads the most reads as few pages as possible: binary search the limit, with a greedy cut as the test.',
    related=[
        {'slug': 'painters-partition-problem', 'why': 'The same search with painters who may paint nothing, a time per unit and a modulus.'},
        {'slug': 'special-integer', 'why': 'Another binary search on the answer where each candidate is checked in one pass.'},
        {'slug': 'integer-square-root', 'why': 'The first search on the answer: candidates 0 to n and the question "is x * x bigger than n?".'},
    ],
    statement=r'''Write `allocate_books(pages, students)`. `pages[i]` is the number of pages of the i-th book, and the books stand in a row. Every student reads a block of **books next to each other** (in the row's order), and every student gets **at least one** book. Return the smallest possible number of pages for the student who reads the **most**. If there are **fewer books than students**, return `-1`.

- `1 <= len(pages) <= 10**5`, `1 <= students` and each number of pages is between `1` and `10**9`.
- Do not change `pages`.
- Trying every way to cut the row is far too many. Aim for O(n log(sum of the pages)).

**Examples**

```python
allocate_books([12, 34, 67, 90], 2)    # 113
allocate_books([5, 17, 100, 11], 4)    # 100
allocate_books([5, 17], 3)             # -1
```''',
    starter=r'''def allocate_books(pages, students):
    """The smallest possible largest load, or -1."""
    ...''',
    tests=r'''assert allocate_books([12, 34, 67, 90], 2) == 113
assert allocate_books([5, 17, 100, 11], 4) == 100, "one book each: the biggest"
assert allocate_books([10, 20, 30, 40], 2) == 60
assert allocate_books([5, 17], 3) == -1, "fewer books than students"
assert allocate_books([5, 17], 2) == 17, "exactly one book each"
assert allocate_books([7], 1) == 7
assert allocate_books([7], 2) == -1
assert allocate_books([10, 20, 30, 40], 1) == 100, "one student reads everything"
assert allocate_books([10**9] * 3, 3) == 10**9
assert allocate_books([10**9] * 4, 2) == 2 * 10**9
assert allocate_books([1, 1, 1, 1, 1, 1], 4) == 2


def all_cuts(pages, parts):
    n = len(pages)
    best = None

    def go(start, left, biggest):
        nonlocal best
        if left == 1:
            worst = max(biggest, sum(pages[start:]))
            best = worst if best is None else min(best, worst)
            return
        for end in range(start + 1, n - left + 2):
            go(end, left - 1, max(biggest, sum(pages[start:end])))

    go(0, parts, 0)
    return best


seed = 3
for _ in range(200):
    seed = (seed * 75 + 74) % 65537
    pages = []
    for _ in range(1 + seed % 7):
        seed = (seed * 75 + 74) % 65537
        pages.append(1 + seed % 20)
    for b in range(1, len(pages) + 2):
        expected = all_cuts(pages, b) if b <= len(pages) else -1
        assert allocate_books(pages, b) == expected, f"{pages}, {b}"


def needed(pages, x):
    students, load = 1, 0
    for p in pages:
        if load + p > x:
            students += 1
            load = p
        else:
            load += p
    return students


seed = 12345
big = []
for _ in range(20000):
    seed = seed * 48271 % 2147483647
    big.append(1 + seed % 1000)
for b in (1, 2, 50, 3000, 20000):
    answer = allocate_books(big, b)
    assert max(big) <= answer <= sum(big), f"20,000 books, {b} students"
    assert needed(big, answer) <= b, "the answer is enough"
    assert answer == max(big) or needed(big, answer - 1) > b, "and one page less is not"
assert allocate_books(big, 1) == sum(big)
assert allocate_books(big, 20000) == max(big)
assert allocate_books(big, 20001) == -1''',
    solution=r'''def allocate_books(pages, students):
    if students > len(pages):
        return -1
    lo, hi = max(pages), sum(pages)
    while lo < hi:
        mid = (lo + hi) // 2
        needed, load = 1, 0
        for p in pages:
            if load + p > mid:
                needed += 1
                load = p
            else:
                load += p
        if needed <= students:
            hi = mid
        else:
            lo = mid + 1
    return lo''',
    explanation=r'''**The idea.** Do not search the cuts; search the **limit**. Pick a limit `x` for the pages of one student and ask: "are `students` students enough?" A **greedy cut** answers it: read the books in order, give the current student the next book unless that would take them over `x`, and then start the next student with that book; count the students. This needs the fewest students for the limit `x`: if some cut ends a block earlier than the greedy one does, move the end to the right as far as the limit allows, and the next block only gets shorter, so it still fits (an exchange argument). A bigger limit never needs more students, so the answers to "are `students` students enough?" run **no, ..., no, yes, ..., yes** as `x` grows, and the answer is the first yes.

**The loop.** The candidates run from `max(pages)`, because whoever gets the biggest book reads at least that much, to `sum(pages)`, where one student reads everything, which is always a yes. `lo = max(pages)`, `hi = sum(pages)`, `while lo < hi`: on a yes `hi = mid`, on a no `lo = mid + 1`.

**Fewer books than students.** Every student needs a book, so the answer is `-1` (checked first).

**Checking it.** The tests compare with trying every way to cut the row, for 200 random lists of up to 7 books and every number of students (including too many), and for 20,000 books they check the answer at the answer and one page before it, with a separate greedy pass.

**Complexity.** About `log2(sum)` passes of `n` books: O(n log(sum)) time and O(1) memory. Mistakes to avoid: starting a new student with a load of 0 (the book that did not fit is lost: the load must become `pages[i]`), `>=` in place of `>` (a block of exactly `x` pages is allowed), a `hi` smaller than the sum, and returning a number when there are fewer books than students.''',
    hints=[
        r'''For `[12, 34, 67, 90]` and 2 students list the three ways to cut the row, and the pages of the busier student in each. Which cut is best?''',
        r'''Turn it round: for a limit `x` on one student's pages, how can you check in one pass whether `students` students are enough? Fill a student until the next book would go over the limit.''',
        r'''A bigger limit never needs more students, so binary search the limit from `max(pages)` to `sum(pages)`: `hi = mid` when the students needed are at most `students`, otherwise `lo = mid + 1`. Return `-1` first if there are fewer books than students.''',
    ],
),
P(
    slug='painters-partition-problem', title="Painter's Partition Problem", topic='binary-search-and-sorting', difficulty='intermediate', module=LECTURE,
    description="Split boards in a row among painters, each painting boards next to each other, to minimise the time of the busiest painter, times a time per unit, modulo 10000003: the books problem with painters who may paint nothing.",
    related=[
        {'slug': 'allocate-books', 'why': 'The same search, with students who must each read a book and no multiplier.'},
        {'slug': 'aggressive-cows', 'why': 'The other kind of search on the answer, which maximises a minimum.'},
        {'slug': 'special-integer', 'why': 'Another binary search on the answer where each candidate is checked in one pass.'},
    ],
    statement=r'''Write `paint_time(painters, unit_time, boards)`. `boards[i]` is the length of the i-th board, and the boards stand in a row. Each painter paints a block of **boards next to each other** (a painter may paint **nothing**). Painting one unit of length takes `unit_time`. Everyone paints at the same time, so the time for all the boards is the time of the painter who has the most to paint. Return the smallest possible time, **modulo 10000003**.

- `1 <= painters`, `1 <= unit_time <= 10**6`, `1 <= len(boards) <= 10**5` and each length is between `1` and `10**6`.
- There can be **more painters than boards**.
- Do not change `boards`.
- Aim for O(n log(sum of the lengths)).

**Examples**

```python
paint_time(2, 5, [1, 10])               # 50
paint_time(10, 5, [1, 10])              # 50
paint_time(1, 1000000, [10, 20, 30, 40])
# 100 * 1000000 = 100000000, modulo 10000003
```''',
    starter=r'''def paint_time(painters, unit_time, boards):
    """The smallest time for all the boards, modulo 10000003."""
    ...''',
    tests=r'''MOD = 10000003
assert paint_time(2, 5, [1, 10]) == 50
assert paint_time(10, 5, [1, 10]) == 50, "more painters than boards"
assert paint_time(2, 5, [10, 20, 30, 40]) == 300
assert paint_time(1, 3, [10, 20, 30, 40]) == 300, "one painter paints it all"
assert paint_time(3, 2, [10, 20, 30, 40]) == 80
assert paint_time(10, 1, [10, 20, 30, 40]) == 40, "the longest board"
assert paint_time(1, 1, [7]) == 7
assert paint_time(5, 1, [7]) == 7
assert paint_time(1, 10**6, [10, 20, 30, 40]) == 100 * 10**6 % MOD, "the modulus"
assert paint_time(2, 10**6, [10**6, 10**6, 10**6]) == 2 * 10**6 * 10**6 % MOD


def all_cuts(boards, parts):
    n = len(boards)
    best = None

    def go(start, left, biggest):
        nonlocal best
        if left == 1:
            worst = max(biggest, sum(boards[start:]))
            best = worst if best is None else min(best, worst)
            return
        for end in range(start + 1, n - left + 2):
            go(end, left - 1, max(biggest, sum(boards[start:end])))

    go(0, parts, 0)
    return best


seed = 7
for _ in range(200):
    seed = (seed * 75 + 74) % 65537
    boards = []
    for _ in range(1 + seed % 6):
        seed = (seed * 75 + 74) % 65537
        boards.append(1 + seed % 20)
    for a in range(1, len(boards) + 3):
        longest = min(all_cuts(boards, p) for p in range(1, min(a, len(boards)) + 1))
        assert paint_time(a, 7, boards) == longest * 7 % MOD, f"{boards}, {a} painters"

assert paint_time(3, 1000000, [7] * 20000) == 7 * 6667 * 10**6 % MOD, "equal boards: the longest block is 6,667 of them"
assert paint_time(7, 1, [1] * 100000) == 14286, "100,000 unit boards among 7 painters"
assert paint_time(100, 3, [1] * 5000 + [10**6] + [1] * 5000) == 3 * 10**6 % MOD, "one board that dominates"
assert paint_time(20001, 5, [4] * 20000) == 20, "more painters than boards"''',
    solution=r'''def paint_time(painters, unit_time, boards):
    lo, hi = max(boards), sum(boards)
    while lo < hi:
        mid = (lo + hi) // 2
        needed, load = 1, 0
        for length in boards:
            if load + length > mid:
                needed += 1
                load = length
            else:
                load += length
        if needed <= painters:
            hi = mid
        else:
            lo = mid + 1
    return lo * unit_time % 10000003''',
    explanation=r'''**The idea.** It is Allocate Books with the boards as the books and the painters as the students. The time of a painter is the **length** they paint times `unit_time`, so the busiest painter is the one with the longest block, and the time asked for is the smallest possible longest block, times `unit_time`. Search the **limit** `x` on the length of a block: a greedy cut (give a painter boards until the next one would go over `x`, then start the next painter with that board) says how many painters are needed, and "do `painters` painters suffice for `x`?" answers no, ..., no, yes, ..., yes as `x` grows.

**The two differences.** A painter may paint nothing, so there can be more painters than boards: the check is "at most `painters` painters" and the answer is never `-1` (with enough painters the longest block is the longest board). And the answer is the longest block times `unit_time` taken modulo 10000003, **after** the search: the search needs the true length, and a modulus inside it would break the order of the candidates.

**The loop.** `lo = max(boards)`, `hi = sum(boards)`, `while lo < hi`: on a yes `hi = mid`, on a no `lo = mid + 1`.

**Checking it.** The tests compare with trying every way to cut the boards into at most `painters` blocks, for 200 random lists and every number of painters (more than there are boards among them), and use big cases with known answers: equal boards (the longest block is `ceil(n / painters)` boards), unit boards, one board that dominates, and more painters than boards.

**Complexity.** About `log2(sum)` passes of `n` boards: O(n log(sum)) time and O(1) memory. Mistakes to avoid: returning `-1` for more painters than boards, a modulus or the product inside the search, forgetting `unit_time`, and a wrong modulus.''',
    hints=[
        r'''Paint `[1, 10]` with 2 painters by hand: what does each painter paint, and what is the time if `unit_time` is 5? What if there are 10 painters?''',
        r'''It is the books problem: search the limit on the length of a block, with a greedy cut as the test. What changes when there are more painters than boards?''',
        r'''Binary search the limit from `max(boards)` to `sum(boards)`: `hi = mid` when the painters needed are at most `painters`. Return `lo * unit_time % 10000003`.''',
    ],
),
P(
    slug='food-packets-distribution', title='Food Packets Distribution', topic='binary-search-and-sorting', difficulty='intermediate', module=LECTURE,
    description='Find the biggest number of packets d that each of P people can get from a single stock, by binary search on d: the first d that feeds fewer than P people, minus one.',
    related=[
        {'slug': 'aggressive-cows', 'why': 'The same kind of search: maximise a minimum by asking whether it is impossible.'},
        {'slug': 'allocate-books', 'why': 'The other kind: minimise a maximum, where the first yes is the answer.'},
        {'slug': 'ath-magical-number', 'why': 'Another search on the answer where the test is a count of integer divisions.'},
    ],
    statement=r'''Several stocks of food packets are given: `stocks[i]` is the number of packets in the i-th stock. `people` people must be fed, and **each** of them must get the **same** number `d` of packets, all taken from **one** stock (so a stock of `s` packets can feed `s // d` people). Write `food_packets(stocks, people)`, which returns the **biggest** `d` for which at least `people` people can be fed, or `0` if even `d = 1` cannot feed them.

- `1 <= len(stocks) <= 10**5`, each stock is between `1` and `10**9`, and `1 <= people <= 10**9`.
- Do not change `stocks`.
- Trying `d = 1, 2, 3, ...` can take a billion tries. Aim for O(n log(biggest stock)).

**Examples**

```python
food_packets([10, 7, 3], 5)   # 3
food_packets([4, 4], 5)       # 1
food_packets([2, 1], 5)       # 0
```''',
    starter=r'''def food_packets(stocks, people):
    """The biggest d that feeds at least people people, or 0."""
    ...''',
    tests=r'''assert food_packets([10, 7, 3], 5) == 3
assert food_packets([4, 4], 5) == 1
assert food_packets([2, 1], 5) == 0, "even one packet each is not enough"
assert food_packets([9], 1) == 9, "one person takes a whole stock"
assert food_packets([9], 2) == 4
assert food_packets([9], 9) == 1
assert food_packets([9], 10) == 0
assert food_packets([5, 5, 5], 3) == 5
assert food_packets([10**9, 10**9, 10**9], 3) == 10**9
assert food_packets([10**9], 10**9) == 1
assert food_packets([50000, 30000, 20000], 20) == 5000


def slow(stocks, people):
    d = 0
    while sum(s // (d + 1) for s in stocks) >= people:
        d += 1
    return d


seed = 7
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    stocks = []
    for _ in range(1 + seed % 5):
        seed = (seed * 75 + 74) % 65537
        stocks.append(1 + seed % 30)
    for people in range(1, 41):
        assert food_packets(stocks, people) == slow(stocks, people), f"{stocks}, {people}"

seed = 12345
big = []
for _ in range(20000):
    seed = seed * 48271 % 2147483647
    big.append(1 + seed % 10**9)
for people in (1, 1000, 10**6, 10**9):
    d = food_packets(big, people)
    fed = lambda x: sum(s // x for s in big)
    assert d == 0 or fed(d) >= people, f"{people} people: d = {d} must feed them"
    assert fed(d + 1) < people, f"{people} people: d + 1 must not"''',
    solution=r'''def food_packets(stocks, people):
    lo, hi = 1, max(stocks) + 1
    while lo < hi:
        mid = (lo + hi) // 2
        fed = 0
        for s in stocks:
            fed += s // mid
        if fed < people:
            hi = mid
        else:
            lo = mid + 1
    return lo - 1''',
    explanation=r'''**The idea.** The answer is a number `d`, so search the candidates. A bigger `d` feeds **fewer** people, so "can `people` people be fed with `d` each?" answers yes, ..., yes, no, ..., no, and the answer is the **last** yes. The loop of the other problems finds the **first** yes, so ask the question the other way: "is it **impossible** to feed `people` people with `d` each?" answers **no, ..., no, yes, ..., yes**. The first yes is the first `d` that fails, and the answer is the candidate **just before it** (0 if even `d = 1` fails).

**The test.** For a `d` the stocks feed `sum(s // d)` people: each stock feeds as many people as it has whole groups of `d` packets. It is impossible when that sum is smaller than `people`.

**The loop.** The candidates run from 1 to `max(stocks) + 1`. The last one feeds nobody (every `s // d` is 0), so it is a yes by construction, and the search always ends on a first yes. `lo = 1`, `hi = max(stocks) + 1`, `while lo < hi`: on a yes `hi = mid`, on a no `lo = mid + 1`. The answer is `lo - 1`.

**Checking it.** The tests compare with trying `d = 1, 2, 3, ...` for 300 random lists and every number of people from 1 to 40, and for 20,000 stocks up to `10**9` they check that the answer feeds the people and that one more packet does not.

**Complexity.** About `log2(max stock)` passes over the stocks: O(n log(max stock)) time and O(1) memory. Mistakes to avoid: returning `lo` (one too many), a `hi` of `max(stocks)` (a single stock and a single person cannot reach the answer), `<=` in place of `<` (feeding exactly the people is possible), and starting `lo` at 0 (a division by zero).''',
    hints=[
        r'''For stocks `[10, 7, 3]` and 5 people, how many people does `d = 3` feed? And `d = 4`? What happens to the number of people fed as `d` grows?''',
        r'''The number fed only falls as `d` grows, so "can `people` people be fed?" answers yes, ..., no. To use the loop that finds the first yes, ask "is it impossible?". What is the answer, then, in terms of the first yes?''',
        r'''Binary search `d` from 1 to `max(stocks) + 1`: `hi = mid` when `sum(s // mid)` is less than `people`, otherwise `lo = mid + 1`. Return `lo - 1`.''',
    ],
),
P(
    slug='aggressive-cows', title='Aggressive Cows', topic='binary-search-and-sorting', difficulty='intermediate', module=LECTURE,
    description='Put C cows in stalls along a line so that the smallest distance between two cows is as big as possible: binary search the distance, with a greedy placement as the test.',
    related=[
        {'slug': 'food-packets-distribution', 'why': 'The same kind of search: maximise a minimum by asking whether it is impossible.'},
        {'slug': 'allocate-books', 'why': 'The other kind of search on the answer: minimise a maximum with a greedy cut.'},
        {'slug': 'sorted-insert-position', 'why': 'The loop that finds the first yes of a question that turns from no to yes.'},
    ],
    statement=r'''Stalls stand along a line at the positions in `stalls` (all **different**, in any order). `cows` cows are put in `cows` **different** stalls. Cows that are close fight, so the **smallest** distance between two cows should be as **big** as possible. Write `aggressive_cows(stalls, cows)`, which returns that biggest smallest distance.

- `2 <= cows <= len(stalls) <= 10**5` and each position is between `0` and `10**9`.
- Do not change `stalls`.
- Trying every choice of stalls is far too many. Aim for O(n log n + n log(range)).

**Examples**

```python
aggressive_cows([1, 2, 4, 8, 9], 3)   # 3
aggressive_cows([5, 1, 9, 3], 2)      # 8
aggressive_cows([10, 20, 30], 2)      # 20
```''',
    starter=r'''def aggressive_cows(stalls, cows):
    """The biggest possible smallest distance between two cows."""
    ...''',
    tests=r'''assert aggressive_cows([1, 2, 4, 8, 9], 3) == 3
assert aggressive_cows([5, 1, 9, 3], 2) == 8, "the stalls are not sorted"
assert aggressive_cows([10, 20, 30], 2) == 20
assert aggressive_cows([1, 2, 8, 4, 9], 5) == 1, "every stall is used"
assert aggressive_cows([0, 10**9], 2) == 10**9
assert aggressive_cows([0, 5, 10], 3) == 5
assert aggressive_cows([0, 5, 10], 2) == 10
assert aggressive_cows([1, 2, 3, 4, 5, 6], 3) == 2, "the stalls 1, 3, 5"
assert aggressive_cows([1, 2, 3, 4, 5, 6, 7], 3) == 3, "the stalls 1, 4, 7"


def all_choices(stalls, cows):
    ordered = sorted(stalls)
    n = len(ordered)
    best = 0

    def go(start, chosen):
        nonlocal best
        if len(chosen) == cows:
            best = max(best, min(chosen[i + 1] - chosen[i] for i in range(cows - 1)))
            return
        for i in range(start, n - (cows - len(chosen)) + 1):
            go(i + 1, chosen + [ordered[i]])

    go(0, [])
    return best


seed = 7
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    spots = set()
    while len(spots) < 2 + seed % 6:
        seed = (seed * 75 + 74) % 65537
        spots.add(seed % 40)
    spots = sorted(spots)
    seed = (seed * 75 + 74) % 65537
    if seed % 2:
        spots = spots[::-1]
    for c in range(2, len(spots) + 1):
        assert aggressive_cows(spots, c) == all_choices(spots, c), f"{spots}, {c}"

line = [3 * k for k in range(100000)]
assert aggressive_cows(line, 1000) == 300, "every third place: 99,999 // 999 = 100 steps of 3"
assert aggressive_cows(line, 2) == 299997
assert aggressive_cows(line, 100000) == 3
assert aggressive_cows(line[::-1], 50000) == 6, "every other stall"

seed = 12345
spread = set()
while len(spread) < 5000:
    seed = seed * 48271 % 2147483647
    spread.add(seed % 10**9)
spread = list(spread)


def placed(distance):
    ordered = sorted(spread)
    count, last = 1, ordered[0]
    for position in ordered[1:]:
        if position - last >= distance:
            count += 1
            last = position
    return count


for c in (2, 10, 500, 5000):
    d = aggressive_cows(spread, c)
    assert placed(d) >= c, f"{c} cows: d = {d} must fit"
    assert placed(d + 1) < c, f"{c} cows: d + 1 must not"''',
    solution=r'''def aggressive_cows(stalls, cows):
    stalls = sorted(stalls)
    lo, hi = 1, (stalls[-1] - stalls[0]) // (cows - 1) + 1
    while lo < hi:
        mid = (lo + hi) // 2
        placed, last = 1, stalls[0]
        for position in stalls[1:]:
            if position - last >= mid:
                placed += 1
                last = position
        if placed < cows:
            hi = mid
        else:
            lo = mid + 1
    return lo - 1''',
    explanation=r'''**The idea.** The answer is a distance `d`, so search the candidates, with a **greedy placement** as the test. Sort the stalls, put the first cow in the first stall, and put each next cow in the **first stall that is at least `d` beyond the last cow**. Leaving a stall earlier never helps (the next cow would only have less room), so this places the most cows possible for the distance `d`: if it places `cows` of them, the distance `d` is possible.

**The turn.** A bigger `d` never places more cows, so "do `cows` cows keep the distance `d`?" answers yes, ..., yes, no, ..., no, and the answer is the **last** yes. Ask it the other way, "is it **impossible**?", so that the answers run no, then yes, and the answer is the candidate **just before the first yes**.

**The loop.** The candidates run from 1 to `(last stall - first stall) // (cows - 1) + 1`: a distance of that size, taken `cows - 1` times, is longer than the whole line, so no cows can keep it and the last candidate is a yes. `lo = 1`, `hi = ...`, `while lo < hi`: when the greedy places fewer than `cows`, `hi = mid`, otherwise `lo = mid + 1`. The answer is `lo - 1`.

**Checking it.** The tests compare with trying every choice of stalls, for 300 random sets (in sorted and in reversed order) and every number of cows, use a line of 100,000 stalls where the answer is worked out (every third place), and for 5,000 random positions up to `10**9` check that the answer fits and that one more does not.

**Complexity.** O(n log n) for the sort and `log2(range)` passes of `n` stalls. Mistakes to avoid: stalls that are not sorted, `>` in place of `>=` (a distance of exactly `d` is allowed), returning `lo` (one too many), and a `hi` that is not a surely failing distance.''',
    hints=[
        r'''For stalls 1, 2, 4, 8, 9 and 3 cows, which stalls would you choose? What is the smallest distance for your choice? Can you do better?''',
        r'''Turn it round: for a distance `d`, how can you check in one pass whether `cows` cows fit with every two at least `d` apart? Put each cow in the first stall that is far enough.''',
        r'''A bigger `d` never fits more cows, so ask "does the greedy place fewer than `cows`?" (no, ..., yes) and binary search `d` from 1 up. The answer is the candidate before the first yes. Sort the stalls first.''',
    ],
),
]
