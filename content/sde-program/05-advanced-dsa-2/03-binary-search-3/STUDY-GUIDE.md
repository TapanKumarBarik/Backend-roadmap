# Binary Search 3
*minimising a maximum and maximising a minimum: a greedy pass as the test of a binary search, for Allocate Books, Painter's Partition, Aggressive Cows and Food Packets Distribution*

> [!oneline] To minimise a maximum or maximise a minimum, binary search on the answer: ask "can it be done with limit x?" and answer it with a greedy pass over the input. The answers turn once as x grows, so the best x is found by halving. For a maximum to minimise (Allocate Books, Painter's Partition) the first yes is the answer; for a minimum to maximise (Food Packets Distribution, Aggressive Cows) ask "is it impossible?" and take the candidate before the first yes. The cost is log2(range) greedy passes.

## Food Packets Distribution

The task: each stock holds some packets, and each of P people must get the same number d of packets, all from one stock (a stock of s packets feeds s div d people). Return the biggest d for which P people can be fed, or 0.

The slow way tries d = 1, 2, 3, ... and stops at the first d that feeds fewer than P people: 15,003 looks for stocks of 50,000, 30,000 and 20,000 and 20 people, and up to 10^9 tries for big stocks.

```pseudo
function food_slow(stocks, p)                   // as many tries as the answer
    d = 0
    while sum of (s div (d + 1)) over the stocks >= p
        d = d + 1
    return d
```

A bigger d feeds fewer people, so "can P people be fed with d each?" answers yes, ..., yes, no, ..., no: the answer is the last yes. Turn the question round: "is it impossible?" answers no, ..., no, yes, ..., yes, the first yes is the first d that fails, and the answer is the candidate just before it. The last candidate, max(stocks) + 1, feeds nobody, so it is always a yes.

```pseudo
function food_halving(stocks, p)                // log2(max stock) questions
    lo = 1
    hi = max(stocks) + 1
    while lo < hi
        mid = (lo + hi) div 2
        if sum of (s div mid) over the stocks < p
            hi = mid
        else
            lo = mid + 1
    return lo - 1
```

> [!worked] [10, 7, 3], 5 people
> lo = 1, hi = 11: mid = 6 feeds 1 + 1 + 0 = 2 people, fewer than 5: hi = 6. mid = 3 feeds 6: lo = 4. mid = 5 feeds 3: hi = 5. mid = 4 feeds 3: hi = 4. lo = hi = 4 is the first d that fails, so the answer is 3, after 4 questions. For three stocks of 10^9 and 3 people it takes 29.

> [!mistakes]
> - Looping for the last yes with the same code as the first yes: the answer is off by one.
> - A top candidate that may be a yes of "can it be done?": use max(stocks) + 1.

## Allocate Books

The task: books are in a row with their numbers of pages, and B students each read a block of books next to each other (at least one each). Return the smallest possible number of pages for the student who reads the most, or -1 if there are fewer books than students.

The slow way tries every way to cut the row into B blocks: 3 cuts for 4 books and 2 students, 77,558,760 for 30 books and 15 students.

```pseudo
function books_all_cuts(pages, b)               // C(n - 1, b - 1) cuts
    best = infinity
    for each way to cut pages into b blocks next to each other
        best = min(best, the biggest block sum of that cut)
    return best
```

Pick a limit x for the pages of one student and ask whether B students are enough. Greedy cut: read the books in order, give the current student the next book unless that would go over x, and then start a new student with that book. This needs the fewest students for the limit x: if a cut ends a block earlier than the greedy one, moving the end to the right keeps every block within the limit, since the next block only gets shorter (an exchange argument). No limit below the biggest book can be kept by anyone.

```pseudo
function students_needed(pages, x)              // n looks
    students = 1
    load = 0
    for each p in pages
        if load + p > x
            students = students + 1
            load = p
        else
            load = load + p
    return students
```

A bigger limit never needs more students, so "do B students suffice for the limit x?" answers no, ..., no, yes, ..., yes, and the answer is the first yes, between the biggest book and the total (where one student reads everything, always a yes).

```pseudo
function books_halving(pages, b)                // log2(sum) greedy passes
    if b > n: return -1
    lo = max(pages)
    hi = sum(pages)
    while lo < hi
        mid = (lo + hi) div 2
        if students_needed(pages, mid) <= b
            hi = mid
        else
            lo = mid + 1
    return lo
```

> [!worked] [12, 34, 67, 90], 2 students
> lo = 90, hi = 203. The limit 146 needs 2 students (113 and 90): hi = 146. The limit 118 needs 2: hi = 118. The limit 104 needs 3 (46, 67, 90): lo = 105. And so on to lo = hi = 113: 113 and 90, 2 students, after 7 questions. For 300 books of up to 100 pages and 10 students it takes 14 questions and 4,200 looks, where trying every limit takes 442,800 looks.

> [!mistakes]
> - A new student that starts with load 0: the book that did not fit is lost. The load has to become p.
> - A low end of 0 or 1: a limit below the biggest book cannot be kept.
> - Returning a number when there are fewer books than students.

## Painter's Partition Problem

The task: boards in a row with their lengths, A painters each paint a block of boards next to each other (a painter may paint nothing), and one unit of length takes B time. Return the smallest possible time for everything, modulo 10000003.

It is Allocate Books with two differences. There can be more painters than boards, so the check is "at most A painters" and the answer is never -1. And the answer is the longest block times B, taken modulo 10000003 after the search: the search needs the true length.

```pseudo
function painter_halving(a, b, boards)          // log2(sum) greedy passes
    lo = max(boards)
    hi = sum(boards)
    while lo < hi
        mid = (lo + hi) div 2
        if students_needed(boards, mid) <= a
            hi = mid
        else
            lo = mid + 1
    return (lo * b) mod 10000003
```

> [!worked] [1, 10], A = 2, B = 5
> lo = 10, hi = 11: mid = 10 needs 2 painters, at most 2: hi = 10. The longest block is 10 and the time 10 * 5 = 50. With 10 painters it is also 50.

> [!mistakes]
> - A modulus or the product inside the search: the order of the candidates breaks.
> - -1 when there are more painters than boards: they may paint nothing.

## Aggressive Cows

The task: stalls stand along a line at given positions, and C cows are put in C different stalls. Return the biggest possible smallest distance between two cows.

The slow way tries every choice of C stalls: 10 choices for 5 stalls and 3 cows, 137,846,528,820 for 40 stalls and 20 cows.

```pseudo
function cows_all_choices(positions, c)         // C(n, c) choices
    best = 0
    for each choice of c stalls
        best = max(best, the smallest gap between neighbouring chosen stalls)
    return best
```

Pick a distance d and ask whether C cows fit with every two at least d apart. Greedy: sort the stalls, put the first cow in the first stall and each next cow in the first stall at least d beyond the last cow. Leaving a stall earlier never helps, so this places the most cows for the distance d. A bigger d never places more cows: "do C cows keep the distance d?" answers yes, ..., no, ..., so ask it the impossible way and take the candidate before the first yes. The last candidate, (last stall - first stall) div (C - 1) + 1, is a distance no C cows can keep.

```pseudo
function cows_placed(stalls, d)                 // n looks
    placed = 1
    last = stalls[0]
    for each position in stalls after the first
        if position - last >= d
            placed = placed + 1
            last = position
    return placed

function cows_halving(positions, c)             // log2(range) greedy passes
    stalls = sorted positions
    lo = 1
    hi = (stalls[n - 1] - stalls[0]) div (c - 1) + 1
    while lo < hi
        mid = (lo + hi) div 2
        if cows_placed(stalls, mid) < c
            hi = mid
        else
            lo = mid + 1
    return lo - 1
```

> [!worked] [1, 2, 4, 8, 9], 3 cows
> The distances 1, 2, 3 and 4 place 5, 3, 3 and 2 cows. With 3 cows the first distance that fails is 4, so the answer is 3: the cows at 1, 4 and 8. For 2,000 stalls in 0 to 10^9 and 100 cows the answer 9,658,446 takes 23 questions.

> [!mistakes]
> - Stalls that are not sorted.
> - `> d` in place of `>= d`: a distance of exactly d is allowed.
> - Looping for the last yes with the loop of the first yes.

## Which tool?

| The problem says | Use |
|---|---|
| minimise the largest part, split into B parts | the least limit with a greedy cut: the first yes |
| maximise the smallest distance or share | the candidate before the first yes of "impossible?" |
| fewer items than workers | -1 if every worker needs an item, else "at most A workers" |
| a product or a modulus on the answer | after the search |

## A recipe

1. **Say what is minimised or maximised** and name the limit.
2. **Write the yes/no question** "is x possible?" and the one greedy pass that answers it.
3. **Check that it turns once** as x grows.
4. **Choose the form:** minimise a maximum: the first yes of "possible?"; maximise a minimum: the candidate before the first yes of "impossible?".
5. **Choose the ends:** the smallest limit that can work and one that surely does or surely fails.
6. **Check the fast version against the slow one** on many small random inputs.

```mermaid
flowchart TD
  Q["Minimise a maximum or<br>maximise a minimum"] --> L["Name the limit x"]
  L --> G["One greedy pass:<br>is x possible?"]
  G --> T{"Which kind?"}
  T -->|"minimise a maximum"| A["First yes of 'possible?'<br>= the answer"]
  T -->|"maximise a minimum"| B["First yes of 'impossible?'<br>minus one = the answer"]
```
Figure: The two kinds of binary search on the answer.

> [!model] Two workers share a belt of boxes weighing 12, 34, 67 and 90, each taking a block of boxes next to each other, and they leave when the slower one has finished. The cuts are 12 | 34, 67, 90 (the slower carries 191), 12, 34 | 67, 90 (157) and 12, 34, 67 | 90 (113): the best is 113. Instead of listing the cuts, ask "can they leave with nobody carrying more than x?": a greedy pass fills the first worker up to x and gives the rest to the second.

> [!say] "To minimise a maximum or maximise a minimum, I binary search on the limit. The test is a greedy pass: for books, fill a student until the next book would go over the limit; for cows, put the next cow in the first stall at least d beyond the last. It turns from no to yes once as the limit grows, so the cost is log2 of the range passes. For a minimum to maximise I ask the impossible way and take the candidate before the first yes. The greedy is right by an exchange argument."

## Key terms

- **Minimise a maximum:** finding the least limit x such that something can be done with every part at most x, such as the pages of the busiest student.
- **Maximise a minimum:** finding the biggest d such that something can be done with every part at least d, such as the closest two cows.
- **Greedy pass:** a pass over the input that makes the locally best choice at each step and never goes back, used here to answer "is x possible?".
- **Exchange argument:** a proof that a greedy choice is right by showing that any other solution can be changed into the greedy one without getting worse.
- **Decision version:** the yes/no form of an optimisation problem: "is there a solution with value at most x?".
- **Feasible:** a limit for which the greedy pass says the split or the placement can be done.
- **Contiguous block:** a run of items next to each other in the row, in their original order.
- **Modulo:** the remainder after dividing by a fixed number, such as 10000003.

## Interview questions

### Split an array into B contiguous parts to minimise the largest part sum. {basic}

Binary search the limit x on a part's sum: a greedy pass fills a part until the next item would go over x, then starts a new part, and counts the parts. "Are B parts enough?" answers no, ..., yes as x grows, so the answer is the first yes, between the biggest item and the total. O(n log(sum)) time and O(1) memory. The greedy is right because ending a part earlier never helps: the next part would only get more.

### Place C cows in stalls so that the minimum distance between two is as large as possible. {tricky}

Sort the stalls and binary search the distance d. A greedy pass puts a cow in the first stall, then each next cow in the first stall at least d beyond the last, and counts them; d is possible if C fit. Possible turns to impossible as d grows, so ask "impossible?" and take the candidate before the first yes, or search for the last yes. O(n log n + n log(range)).

### How is Painter's Partition different from Allocate Books? {tricky}

Painters may paint nothing (more painters than boards is fine), so the check is "at most A painters" and no answer is -1; and the time is the longest block times the time per unit, taken modulo 10000003 after the search. In Allocate Books every student must read at least one book, so it returns -1 when there are fewer books than students.

### When does binary search on the answer apply? {basic}

When the answer is a number in a known range and a yes/no question about a candidate turns from no to yes only once as the candidate grows, with a test that is cheap to run. Optimisation problems have a decision version ("is there a solution with value at most x?"), and a greedy pass often answers it. The cost is log2(range) tests.

### Why is the greedy cut right for Allocate Books? {scenario}

An exchange argument: take any valid cut for the limit x. If its first part ends earlier than the greedy part would, move the end of the first part to the right as far as the limit allows; the next part only gets shorter, so it still fits. Repeating this for each part turns the cut into the greedy one without using more parts, so the greedy needs the fewest.

### Divide stocks of cable into the longest equal pieces so that there are at least P pieces. {scenario}

Binary search the length d of a piece: the number of pieces is the sum of s div d, which falls as d grows. Ask "are there fewer than P pieces?" (no, ..., yes) and take the candidate before the first yes. The range is 1 to the biggest stock + 1.

> [!cheat]
> - Minimise a maximum: first yes of "possible with limit x?"; greedy cut; range max item to total.
> - Maximise a minimum: first yes of "impossible with d?", answer one before; range 1 to a distance that surely fails.
> - Allocate Books: new student when load + p > x, load = p; -1 when fewer books than students.
> - Painter's Partition: "at most A painters"; times B, modulo 10000003, after the search.
> - Aggressive Cows: sort; first stall at least d beyond the last cow; position - last >= d.
> - Food Packets: sum of s div d >= P; ask "impossible?"; answer = first yes - 1.

**Further reading:** Wikipedia, "Decision problem" · Wikipedia, "Optimization problem" · Wikipedia, "Greedy algorithm"
