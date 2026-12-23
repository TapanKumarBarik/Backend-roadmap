# Heaps 2
*the running median, a nearly sorted list, merging sorted lists, and the largest sums of pairs*

> [!oneline] A heap can hold the candidates for the next answer, and each answer brings in its successors. The running median keeps the smaller half of the numbers in a max-heap and the larger half in a min-heap, the lower half having the same count or one more, so the median is the top of the lower half. A list that is at most b places from sorted is sorted with a heap of the next b + 1 numbers. k sorted lists are merged with a heap of their fronts, taking the top and pushing the next number of the same list. The n largest sums of pairs of two lists come from a heap of candidate pairs that starts at the pair of the two largest numbers and, for each pair taken, pushes its two neighbours once. Each of these costs about n log of the size of the heap, against n times the size of the heap, or n squared, for the slow way.

## The running median

Numbers arrive one at a time, and after each one the median of all the numbers so far is wanted: the middle number when they are sorted, and the smaller of the two middle numbers when the count is even.

Keeping every number in a sorted list costs a shift of about half the list for each number, about n squared over 4 moves in all: 1,024,092 for 2,000 numbers, 100,432,811 for 20,000, and about 2,500,000,000 for 100,000. The list keeps everything in order, and the median is only one number.

The median is the largest of the smaller half. Keep the smaller half in a max-heap and the larger half in a min-heap. Two rules hold after every number:

- no number of the lower half is larger than a number of the upper half
- the lower half has the same count as the upper half, or one more

Then the median is the top of the lower half.

```pseudo
function running_median(stream)                 // O(n log n)
    low = empty max-heap            // the smaller half
    high = empty min-heap           // the larger half
    medians = empty list
    for each number v of stream
        push v into low
        move the largest of low to high
        if high has more numbers than low
            move the smallest of high to low
        append the top of low to medians
    return medians
```

Moving the largest of the lower half up keeps the first rule whatever the new number was: a large number is the one that moves up, and for a small one the number that moves up was already no larger than the upper half. Moving the smallest of the upper half back keeps the second rule. Every number takes 3 heap operations, and every second number takes 2 more.

> [!worked] 2 7 4 1 8
> After 2: low has 2, and the median is 2. After 7: low has 2, high has 7, and the median is 2. After 4: 4 goes in low and the 4 moves up; high has 4 and 7 and is bigger, so the 4 moves back; low has 2 and 4, and the median is 4. After 1: 1 goes in low, which has 1, 2 and 4, and the 4 moves up; low has 1 and 2, high has 4 and 7, and the median is 2. After 8: 8 goes in low and moves up; high has 4, 7 and 8 and is bigger, so the 4 moves back; low has 1, 2 and 4, high has 7 and 8, and the median is 4. The medians are 2 2 4 2 4. For 100,000 numbers the two heaps do 400,000 heap operations.

> [!mistakes]
> - Reading an even count from the upper half, which gives the larger of the two middle numbers.
> - Using a min-heap for the lower half: its top would be the smallest, not the largest.
> - Pushing into one half by comparing with the median: it works, and it has more cases to get wrong.

## A list that is nearly sorted

Every number is at most b places from the place it would have if the list were sorted. Sort it.

The smallest number belongs at place 0 and is at most b places away, so it is one of the first b + 1 numbers. After it is taken, the next number of the answer is one of the next b + 1 numbers that are left. Looking at all of them each time costs about n times b looks: 1,994,950 for 20,000 numbers and b = 100.

Each step asks which of b + 1 numbers is smallest, and then one number leaves and one arrives: a min-heap.

```pseudo
function sort_k_apart(nums, b)                  // O(n log b)
    heap = empty min-heap
    answer = empty list
    for each number v of nums
        push v into heap
        if heap has more than b numbers
            append the smallest of heap to answer, and remove it
    while heap is not empty
        append the smallest of heap to answer, and remove it
    return answer
```

Each number is pushed once and popped once, on a heap of at most b + 1 numbers: 2n operations of at most log2 of b + 1 swaps each, which is 6 for b = 100. A full sort needs about n log2 n comparisons, 285,754 for 20,000 numbers, so for b = 100 the two are about the same size, and the heap wins as b gets smaller. It also needs only b + 1 numbers of memory, so a list too long to hold can be sorted as it is read. When b is n - 1 the loop is heap sort.

> [!worked] 3 2 1 5 4, b = 2
> Push 3, 2 and 1: the heap has 3 numbers, so pop the smallest, 1. Push 5: pop 2. Push 4: pop 3. Pop what is left: 4, then 5. The answer is 1 2 3 4 5, after 10 heap operations.

> [!mistakes]
> - A heap of b numbers, and not b + 1: with the list 2 1 and b = 1 it pops the 2 before the 1 has arrived.
> - Forgetting to pop what is left in the heap at the end.

## Merging k sorted lists

k lists are each sorted. Merge them into one sorted list.

The next number of the answer is the smallest of the fronts, because each list is sorted. Looking at every front each time costs k looks for each number: n times k in all, which is 2,000,000 for 100 lists of 200 numbers and 100,000,000 for 1,000 lists of 100.

Each step asks which front is smallest, and then one front changes: a min-heap of the fronts. Each entry is (number, list, place in the list), so that the next number of the same list can be found, and a tie goes to the earlier list.

```pseudo
function merge_lists(lists)                     // O(n log k)
    heap = empty min-heap of (number, list, place)
    for each list that is not empty
        push (its first number, the list, 0)
    answer = empty list
    while heap is not empty
        (value, list, place) = remove the smallest of heap
        append value to answer
        if place + 1 is a place of list
            push (list[place + 1], list, place + 1)
    return answer
```

Every number is pushed once and popped once, so n numbers cost 2n heap operations of at most log2 of k swaps each: 200,000 operations for 1,000 lists of 100, and at most 1,800,000 swaps. The heap holds at most one number from each list. This is the merge step of an external sort, where pieces of a file that fit in memory are sorted first and then merged k at a time.

> [!worked] [1, 4, 5], [1, 3, 4], [2, 6]
> The fronts are 1, 1 and 2. Take the first 1, and the first list shows 4. Take the other 1, and the second list shows 3. Then 2, and the third list shows 6. Then 3, the two 4s, 5 and 6. The answer is 1 1 2 3 4 4 5 6, after 16 heap operations.

> [!mistakes]
> - A heap of bare numbers: it cannot say which list to take the next number from.
> - Merging the lists one after the other into a growing result, which reads the first list again with every merge: n times k.
> - Using a heap to merge two lists, where two pointers need no log.

## The largest sums of two lists

Two lists a and b each have n numbers. A pair is one number of each, and its sum is their total. Return the n largest sums, largest first, keeping equal sums.

Making all n times n sums and sorting them is 10,000,000,000 sums for 100,000 numbers each.

Sort both lists largest first. The sum of the pair (i, j) is no larger than the pair above it, (i - 1, j), and no larger than the pair on its left, (i, j - 1). Each row of the table of sums is a sorted list, so the answer is the front of the merge of n sorted lists that are never written down. The largest pair not yet taken has both of those neighbours already taken, so it is already in the heap.

```pseudo
function largest_sums(a, b)                     // O(n log n)
    sort a and b, largest first
    heap = max-heap holding the pair (0, 0), ordered by a[i] + b[j]
    pushed = set holding the pair (0, 0)
    answer = empty list
    while answer has fewer than n sums
        (i, j) = remove the largest pair of heap
        append a[i] + b[j] to answer
        for each (p, q) in (i + 1, j) and (i, j + 1)
            if p < n and q < n and (p, q) is not in pushed
                add (p, q) to pushed
                push (p, q) into heap
    return answer
```

The pair (i + 1, j + 1) is the neighbour of two pairs, and the second one to come out would push it again, so a set of the pairs pushed keeps each once. The key of a pair can be i times n plus j. For 100,000 numbers in each list, 200,649 heap operations are needed, and for 1,000 numbers in each list, 2,071.

> [!worked] a = 1 4 2 3, b = 2 5 1 6
> Sorted largest first: a is 4 3 2 1 and b is 6 5 2 1. The pair of the largest, 4 and 6, gives 10. Its neighbours give 3 + 6 = 9 and 4 + 5 = 9. Taking a 9 pushes the neighbour 3 + 5 = 8 (and 4 + 2 = 6), and taking the other 9 pushes 2 + 6 = 8. The next sum is 8. The answer is 10 9 9 8, from 16 sums.

> [!mistakes]
> - Leaving out the set of pairs pushed: for 10 9 2 1 0 in both lists the sum 18 comes out twice, giving 20 19 19 18 18 instead of 20 19 19 18 12.
> - Starting from lists that are not sorted largest first.
> - Making the n times n table.

## Which tool?

| The problem says | Use | It costs |
|---|---|---|
| the middle of a stream, after every number | two heaps, a max-heap below and a min-heap above | O(log n) for each number |
| a list at most b places from sorted | a heap of b + 1 numbers | O(n log b) |
| k sorted lists, merged | a heap of their fronts | O(n log k) |
| two sorted lists, merged | two pointers | O(n) |
| the n largest of a table with sorted rows and columns | a heap of candidates, and a set of those pushed | O(n log n) |
| the best b of a stream | a heap of size b of the opposite kind | O(n log b) |

## A recipe

1. **Say what the candidates are**: the top of each half, the next b + 1 numbers, the front of each list, the edge of a table.
2. **Say what an answer brings in**: the number that moves, the next number of the stream, the next number of the same list, the two neighbours of a pair.
3. **Pick the kind of heap** for the question, with negatives for a max-heap in a language that has only a min-heap.
4. **Put in the entry what you need to find your way back**: (number, list, place) or (sum, i, j).
5. **Stop a candidate from going in twice** when it has two ways in: a set of those pushed.
6. **Write the slow way first**, and check the heap against it on many small random inputs.
7. **Check an empty input, one number, equal numbers, and a list shorter than the window.**

```mermaid
flowchart TD
  Q["The next answer is among a few candidates"] --> A{"What are the candidates?"}
  A -->|"the middle of a stream"| M["Two heaps, the top of the lower half"]
  A -->|"the next b + 1 numbers"| W["A heap of the window"]
  A -->|"the front of each list"| F["A heap of the fronts"]
  A -->|"the edge of a table"| T["A heap of pairs and a set of those pushed"]
  M --> D["Check an empty input, equal numbers, and the slow way"]
  W --> D
  F --> D
  T --> D
```
Figure: Four kinds of candidates, and the heap that holds each.

> [!model] A tournament does not wait to see every player play every other player. It keeps only the few players who could still be the next winner, and when one is placed, the players who were only waiting behind them step up. The organiser never looks at the whole field: only at the front of each queue.

> [!say] "When the next answer is one of a few candidates, I keep the candidates in a heap and bring in the successors of each answer. For the median of a stream I keep two heaps, a max-heap of the smaller half and a min-heap of the larger half, so the median is the top of the lower half, and every number costs a few heap operations. For a list that is at most b places from sorted I keep a heap of b + 1 numbers. For k sorted lists I keep a heap of their fronts and push the next number of the list that was taken. For the largest sums of two lists I sort both, start from the pair of the largest, and push the two neighbours of each pair that comes out, once each, with a set."

## Key terms

- **Running median:** the median of the numbers so far, after each new number.
- **Lower half and upper half:** the smaller and the larger half of the numbers so far, in a max-heap and a min-heap.
- **Candidates:** the few numbers that could be the next answer, which a heap holds.
- **K-sorted list:** a list in which every number is at most k places from its place in the sorted list.
- **K-way merge:** merging k sorted lists into one, with a heap of their fronts.
- **External sort:** sorting data that does not fit in memory, by sorting pieces and merging them.
- **Frontier:** the pairs next to the ones already taken, which are the candidates for the next largest sum.

## Interview questions

### How do you find the median of a stream? {basic}

Two heaps: a max-heap for the smaller half and a min-heap for the larger half, the lower half having the same count or one more. A new number goes into the lower half, the largest of the lower half moves to the upper half, and if the upper half is now bigger its smallest moves back. The median is the top of the lower half, or the average of the two tops when the count is even and the average is wanted. O(log n) for each number and O(1) for the median.

### Sort an array in which every element is at most k places from its sorted place. {tricky}

A min-heap of k + 1 elements. Push each element, and when the heap has k + 1, pop the smallest into the answer; pop what is left at the end. O(n log k) time and O(k) memory. When k is 0 the list is sorted already, and when k is n - 1 it is heap sort.

### Merge k sorted lists. What does it cost? {basic}

A min-heap of the front of each list, as (number, list, place). Pop the smallest into the answer and push the next number of its list. Every number is pushed once and popped once: O(n log k) time for n numbers, and O(k) extra memory.

### Why not merge the lists one after the other? {tricky}

It is correct, but the growing result is read again with every merge, which costs O(n times k). Merging in pairs, like a tournament, is O(n log k) and needs the intermediate lists in memory. The heap of fronts needs only k numbers.

### Find the n largest sums a[i] + b[j] of two lists. {scenario}

Sort both lists largest first. The largest sum is a[0] + b[0]: put that pair in a max-heap. Pop (i, j), and push (i + 1, j) and (i, j + 1) if they are in range and were not pushed before (a set). After n pops the heap has given the n largest sums: O(n log n) after the sort, and never the n times n sums.

> [!cheat]
> - The median of a stream: a max-heap for the lower half and a min-heap for the upper half; the median is the top of the lower half.
> - New number: push into low, move the largest of low to high, move the smallest of high back if high is bigger.
> - At most b places from sorted: a heap of b + 1 numbers, O(n log b).
> - k sorted lists: a heap of (number, list, place), pop and push the next of the same list, O(n log k).
> - The n largest pair sums: sort both largest first, a heap of pairs from (0, 0), push the two neighbours once each with a set.
> - The idea of all four: the heap holds the candidates for the next answer, and each answer brings in its successors.

**Further reading:** Python documentation, "heapq"; Wikipedia, "K-way merge algorithm", "External sorting" and "Binary heap"
