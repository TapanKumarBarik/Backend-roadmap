# Queues and Deques
*a queue open at both ends, the largest of every window, two deques at once and the first letter not repeated*

> [!oneline] A deque adds and removes at both ends in O(1). For a window that slides along a list, a deque of positions with the values going down gives the largest of every window: a new number drops from the back every position it beats, the front is dropped when it leaves the window, and the front is the answer. Each position goes in once and out at most once, so the walk is O(n) however wide the window is. The smallest needs a second deque with the values going up, and a sum over all windows is taken modulo a prime at every step. The first letter of a stream that has not repeated is a queue of the letters in order of arrival with a count, dropping the front while it has repeated.

## The deque

A deque has four changes: push at the back, push at the front, pop at the back and pop at the front, and it can look at both ends. All are O(1). A list is fast at the back only: putting 3,000 items one at a time at the front shifts 4,498,500 items.

A palindrome check takes the front and the back together.

```pseudo
function is_palindrome(s)                       // O(n)
    d = deque of the letters of s
    while d has more than one letter
        if front of d is not back of d return false
        remove the front and the back
    return true
```

> [!worked] racecar
> The ends are r and r, then a and a, then c and c, and e is alone: true. For abca the ends are a and a, then b and c: false.

> [!mistakes]
> - Pushing at the front of a list: every item shifts.
> - Stopping when the length is zero: an odd length leaves one letter, which needs no check.

## The largest of every window

The slow way looks at all B numbers of every window: for 3,000 numbers and windows of 1,000 that is 2,001,000 looks. A new number makes every smaller number before it useless: it is at least as big and stays in the window longer.

Keep a deque of positions, with the values going down from the front to the back.

```pseudo
function window_maxima(a, b)                    // O(n)
    out = empty list
    dq = empty deque of positions
    for i = 0 to length of a - 1
        while dq not empty and a[back of dq] <= a[i]
            remove the back of dq                // it can never win again
        put i at the back of dq
        if front of dq <= i - b
            remove the front of dq               // it has left the window
        if i >= b - 1
            append a[front of dq] to out
    return out
```

Positions are kept, not values: the position says when the front has left. Each position goes in once and out at most once, so there are at most 2n moves.

> [!worked] 1 3 -1 -3 5 3 6 7, windows of 3
> The deque, as values, is 1, then 3 (the 1 is dropped), then 3 -1 (answer 3), then 3 -1 -3 (answer 3), then 5 (it drops all three: answer 5), then 5 3 (answer 5), then 6 (it drops both: answer 6), then 7 (answer 7). The answers are 3 3 5 5 6 7, after 15 moves, against 18 looks the slow way.

> [!mistakes]
> - Keeping values: there is no way to see that the front has left.
> - Dropping the front with `front < i - b`: the window is one number too wide.
> - Giving an answer before the first window is full.

## Two deques, and a total modulo a prime

The smallest of a window is the front of a second deque with the values going up: a new number drops every position that is not smaller. Both deques are updated for every number, and both drop their front when it has left the window.

```pseudo
function sum_min_max(a, b)                      // O(n)
    total = 0
    big = empty deque, small = empty deque
    for i = 0 to length of a - 1
        drop from the back of big while a[back] <= a[i]
        drop from the back of small while a[back] >= a[i]
        put i at the back of both
        drop the front of each if it is <= i - b
        if i >= b - 1
            total = (total + a[front of big] + a[front of small]) mod 1000000007
    return total
```

The total is a remainder from 0 up. In a language where a remainder of a negative number is negative, add the modulus and take the remainder again.

> [!worked] 2 5 -1 7 -3 -1 -2, windows of 4
> The windows have (largest, smallest) = (7, -1), (7, -3), (7, -3), (7, -3), which add up to 6 + 4 + 4 + 4 = 18. For 2,000 numbers and windows of 700 the slow way makes 1,821,400 looks, and the two deques make 7,991 moves.

> [!mistakes]
> - Using the comparison of the largest for the smallest.
> - Leaving out the modulo, or taking it only at the end.
> - Forgetting that a negative total needs the modulus added in some languages.

## The first letter that has not repeated

After every letter of a stream, report the first letter that appears exactly once so far, or # if there is none. A letter that has appeared twice can never be the answer again, because its count only grows. So keep a count of every letter and a queue of the letters in order of arrival.

```pseudo
function first_unique(s)                        // O(n)
    count = empty dictionary
    queue = empty queue
    out = empty list
    for each letter ch in s
        count[ch] = count[ch] + 1
        put ch at the back of queue
        while queue is not empty and count[front of queue] > 1
            remove the front of queue
        if queue is empty append # to out
        otherwise append front of queue to out
    return out
```

> [!worked] abadbc
> After a: a. After ab: a. After aba: the a has repeated, so b. After abad: b. After abadb: d. After abadbc: d. The answers are a a b b d d. For 2,000 letters the slow way takes 4,002,000 looks, and the queue takes 4,000 moves.

> [!mistakes]
> - Dropping only one letter from the front when several have repeated.
> - Looking at the front before the new letter has been counted.

## Which tool?

| The problem says | Use | It costs |
|---|---|---|
| the largest or smallest of every window | a deque of positions, values going down or up | O(n) |
| both of them, or a sum of them | two deques | O(n) |
| the first one not repeated, for every prefix | a queue and a count | O(n) |
| add or remove at both ends | a deque | O(1) each |
| the sum of every window | a running total | O(n) |

## A recipe

1. **Say what the window is**: the last B items, or everything so far.
2. **Say what can never win again**: what a new item beats.
3. **Keep positions** in the deque.
4. **Drop from the back** what the new item beats, **push the new item**, then **drop from the front** what has left the window.
5. **Read the answer at the front** once the first window is complete.
6. **Take the modulo at every step** if the answer is large.
7. **Check a window of 1, a window as long as the list, equal values, and a list that goes up and one that goes down.**
8. **Check against the slow way** on many small random inputs.

```mermaid
flowchart TD
  Q["A window slides along a list"] --> A{"What is asked?"}
  A -->|"the largest"| D1["A deque of positions, values going down"]
  A -->|"the smallest"| D2["A deque of positions, values going up"]
  A -->|"both"| D3["Two deques"]
  A -->|"the first one not repeated"| QU["A queue and a count"]
  D1 --> R["Back: drop what the new one beats. Front: drop what has left."]
  D2 --> R
  D3 --> R
  QU --> R2["Front: drop what has repeated"]
  R --> C["Check a window of 1, a full window, equal values"]
  R2 --> C
```
Figure: Choosing a tool for a question about a sliding window.

> [!model] A queue of people wait to see a doctor. A new person who is more important than the ones at the back makes them go home: they could never be seen before the new person. The person at the front goes home when their ticket has expired. The doctor always sees the person at the front.

> [!say] "For the largest of every window I keep a deque of positions with the values going down. A new number drops from the back every position it beats, because it is at least as big and stays longer; then it goes in at the back, and the front is dropped when it has left the window. The front is the answer. Each position goes in once and out at most once, so it is O(n), however wide the window is. For the smallest I keep a second deque with the values going up, and for a total I take the modulo at every step. For the first letter that has not repeated I keep a count and a queue of the letters in order, and drop the front while it has repeated."

## Key terms

- **Deque:** a double-ended queue: add and remove at both ends in O(1).
- **Window:** B consecutive items of a list.
- **Monotone deque:** a deque whose values only go down, or only go up, from the front to the back.
- **Position:** the index of an item, kept so that the front can be dropped when it leaves the window.
- **Modulo:** the remainder after division, used to keep a large total small.
- **Stream:** items that arrive one at a time, with an answer needed after each.

## Interview questions

### Find the maximum of every sliding window of size k. {tricky}

A deque of positions with the values going down. For each number drop from the back every position that is not larger, push the new position, drop the front if it has left the window, and read the front once the first window is full. O(n) time and O(k) memory.

### Why not a heap for the sliding window maximum? {basic}

A heap costs O(n log k) and has to forget old numbers lazily. The deque throws away what can never win at the moment a bigger number arrives, and costs O(n).

### Find the sum of the largest and the smallest of every window. {tricky}

Two deques, one with the values going down and one with the values going up, updated together. Add both fronts for every full window and take the modulo at every step.

### Find the first non-repeating character of a stream after each character. {scenario}

A count for every character and a queue of the characters in order. After counting and queueing the new character, drop from the front while its count is more than one. The front is the answer, or none. O(n).

### How is a deque implemented? {basic}

As a ring buffer that doubles when full, as a doubly linked list, or as linked blocks of arrays, as Python's `collections.deque` does. All give O(1) at both ends.

> [!cheat]
> - A deque: add and remove at both ends in O(1); a list only at the back.
> - Largest of every window: a deque of positions, values going down.
> - Smallest: the same with the values going up. Both: two deques.
> - Back: drop what the new item beats. Front: drop what has left the window.
> - Every position goes in once and out at most once: at most 2n moves.
> - First unique in a stream: a count and a queue; drop the front while it has repeated.

**Further reading:** Wikipedia, "Double-ended queue", "Sliding window protocol" and "Amortized analysis"
