# Heaps 1
*a tree kept in a list with the smallest on top, the smallest again and again, and the best b of many*

> [!oneline] A heap is a complete binary tree stored in a list in which every value is no larger than its two children, so the smallest is at the front. The children of place i are 2i + 1 and 2i + 2, and its parent is (i - 1) div 2. A push puts the value at the end and swaps it up while it is smaller than its parent; a pop takes the front, puts the last value there and swaps it down with its smaller child while it is larger. Both take at most the height of the tree, about log2 of n, swaps. A whole list becomes a heap in O(n) by swapping down the parents from the last to the first. Use a heap whenever the smallest (or the largest) is needed again and again while values change, and keep a heap of size b, of the opposite kind, to find the best b of many.

## The heap

A pile from which you often take the smallest and to which you add new values is a priority queue. The cheap ways to make one are both poor. An unsorted list finds the smallest by looking at every value: taking 2,000 numbers out costs 2,001,000 looks. A sorted list has the smallest at the front, but every insert and every removal from the front shifts values: 3,023,092 moves for the same 2,000 numbers. A sorted list keeps everything in order, and only the smallest is needed.

A min-heap keeps only as much order as that needs. It is a binary tree with one rule: every value is no larger than its two children. The smallest is then on top, because going up through the parents only ever gets smaller. Nothing is said about the order of two children.

The tree is complete: every level is full except perhaps the last, which is filled from the left. A complete tree fits in a list with no gaps, level by level, and its shape is arithmetic on the place i:

- the parent of place i is place (i - 1) div 2
- the children of place i are places 2i + 1 and 2i + 2

```pseudo
function push(a, v)                             // O(log n)
    put v at the end of a
    i = length of a - 1
    while i > 0 and a[(i - 1) div 2] > a[i]
        swap a[i] and a[(i - 1) div 2]
        i = (i - 1) div 2

function pop(a)                                 // O(log n)
    top = a[0]
    last = remove the last value of a
    if a is not empty
        a[0] = last
        i = 0
        loop
            m = i
            if 2i + 1 is a place and a[2i + 1] < a[m] then m = 2i + 1
            if 2i + 2 is a place and a[2i + 2] < a[m] then m = 2i + 2
            if m = i stop
            swap a[i] and a[m]
            i = m
    return top
```

Only the values on one path, from the changed place to the top or to the bottom, can be out of order, so a swap path is at most the height of the tree: 17 levels for 100,000 values, and at most 16 swaps. The last value goes to the front because the tree has to stay complete.

> [!worked] 5 3 8 1 2
> Push 5: `5`. Push 3: it swaps over the 5, `3 5`. Push 8: `3 5 8`. Push 1: it swaps over the 5 and then the 3, `1 3 8 5`. Push 2: it swaps over the 3, `1 2 8 5 3`. That took 4 swaps. Popping everything gives 1 2 3 5 8 after 3 more swaps: 7 in all. For 2,000 numbers pushed and all popped, the heap needs 19,090 swaps.

> [!mistakes]
> - Using the places of a list that starts at 1 (the children 2i and 2i + 1) on a list that starts at 0.
> - Swapping a popped value with the left child and not the smaller child.
> - Writing the front as `a[0] = remove the last` for a heap of one value: the list is empty before the place is written.

## Building a heap from a whole list

If all the values are there at the start, pushing them one by one is not the cheapest way. The second half of the list are leaves, and a leaf is already a heap. Walk the parents from the last to the first, and swap each down into subtrees that are already heaps. When the walk has reached the top, the whole list is a heap.

```pseudo
function heapify(a)                             // O(n)
    for i = length of a div 2 - 1 down to 0
        swap a[i] down, as in pop, until no child is smaller
```

The cost is O(n), because half of the values are leaves and cost nothing, a quarter swap down at most once, an eighth at most twice, and the sum n/4 + 2n/8 + 3n/16 + ... is at most n.

> [!worked] 5 3 8 1 2 9 4
> The last parent is place 2, the 8, with the children 9 and 4: it swaps with 4. Place 1, the 3, has the children 1 and 2: it swaps with 1. Place 0, the 5, has the children 1 and 4: it swaps with 1, and then, at place 1, with the 2. The list is 1 2 4 3 5 9 8 after 4 swaps. For 100,000 numbers in random order the pushes cost 128,439 swaps and heapify costs 74,510. For 100,000 numbers that go down, every push swaps all the way up, and the pushes cost 1,468,946 swaps against 99,990 for heapify.

> [!mistakes]
> - Starting the walk at the last place and not at the last parent.
> - Walking from the first parent to the last: a parent must be swapped down into subtrees that are already heaps.

## The largest, again and again: Magician and Chocolates

There are bags of chocolates. In every minute the magician eats all of the bag with the most, and the bag refills with half of what it had, rounded down. What is the most that can be eaten in a minutes, modulo 1,000,000,007?

The slow way looks at every bag every minute: 2,500,000,000 looks for 50,000 bags and 50,000 minutes. Each minute needs the largest bag now, and then exactly one bag changes: a max-heap. A language with only a min-heap stores the negatives. The refilled bag takes the place of the eaten one, so the top is replaced with one sift.

```pseudo
function eaten(a, bags)                         // O(n + a log n)
    heap = max-heap of bags (negatives in a min-heap), built by heapify
    total = 0
    repeat a times
        best = largest value in heap
        total = total + best
        replace the top of the heap by best div 2
    return total mod 1000000007
```

Taking the largest bag every time is best. Every bag gives c, c div 2, c div 4, ... and these only go down, so the a largest of all these values are exactly what the greedy takes.

> [!worked] bags 6 and 5, 3 minutes
> Eat 6, and the bag refills with 3. Eat 5, and it refills with 2. Eat 3. The total is 14. For 50,000 bags and 50,000 minutes a heap needs at most 16 swaps a minute, which is 800,000 swaps in all.

> [!mistakes]
> - Taking the modulo on the values that are halved: it is only for the total.
> - Looking for the largest bag by a scan, which is a times n.

## The smallest two, again and again: Connect ropes

Joining two ropes costs the sum of their lengths. Join all the ropes into one for the smallest total cost.

A rope's length is paid again for every join it takes part in, so the longest ropes should be in the fewest joins: join the two shortest first. After a join the new rope goes back among the others, and again the two shortest are wanted: a min-heap.

```pseudo
function min_cost(ropes)                        // O(n log n)
    heap = min-heap of ropes, built by heapify
    total = 0
    while heap has more than one rope
        joined = pop the heap + pop the heap
        total = total + joined
        push joined
    return total
```

> [!worked] 4 3 2 6
> Join 2 and 3 for 5: the ropes are 4 6 5. Join 4 and 5 for 9: the ropes are 6 9. Join them for 15. The total is 5 + 9 + 15 = 29. Joining in the order given costs 7 + 9 + 15 = 31. For 100,000 ropes there are 99,999 joins, and the slow way, finding the two shortest by looking at every rope, takes 9,999,999,999 looks. This loop is the heart of Huffman coding.

> [!mistakes]
> - Counting only the length of the last rope.
> - Joining the first two ropes of the list.

## The best b of many: a heap of size b

Return the b points closest to the origin, nearest first. Sorting everything costs about n log n comparisons, 1,660,964 for 100,000 points, to read off ten of them.

Keep a max-heap of at most b points, with the farthest of them on top: that is the one a new point has to beat. For each point: if the heap has fewer than b points, push it; otherwise, if it is closer than the top, replace the top; otherwise pass it over with one comparison.

```pseudo
function closest(points, b)                     // O(n log b)
    heap = empty max-heap ordered by (distance, x, y)
    for each point p
        if heap has fewer than b points
            push p
        otherwise if p is before the top of the heap
            replace the top by p
    return the points of the heap, sorted by (distance, x, y)
```

For ten points out of 100,000, only 95 points ever enter the heap. Each that enters costs at most 3 swaps, because a heap of ten values has four levels, and each that is passed over costs one comparison. For a random list the expected number that enter is about b (1 + ln (n / b)), about 102 here.

The same idea finds the b largest of a stream with a min-heap of size b. The heap is of the opposite kind to the values that are wanted, so that its top is the one to beat.

> [!worked] points (1, 3), (-2, 2), (5, 8), (0, 1), b = 2
> The squared distances are 10, 8, 89 and 1. The two smallest are 1 and 8: the points (0, 1) and (-2, 2), nearest first.

> [!mistakes]
> - A min-heap of the points, which keeps the b farthest.
> - Comparing only the distance: ties go to the smaller x and then the smaller y.
> - Sorting the whole list when b is small.

## Which tool?

| The problem says | Use | It costs |
|---|---|---|
| the smallest or the largest again and again while values join | a heap | O(log n) each |
| the smallest or the largest of a list, once | min or max | O(n) |
| the b smallest or b largest of n values | a heap of size b | O(n log b) |
| the whole list in order | sort | O(n log n) |
| a heap from a whole list | heapify | O(n) |
| a value by name, or every value in a range | a hash map, or a balanced tree | a heap only knows its top |

## A recipe

1. **Say what the question is about the pile**: the smallest, the largest, or the best b.
2. **Pick the kind of heap**: the smallest first is a min-heap. For the largest first, store the negatives, or reverse the test.
3. **For the best b, use the opposite kind**: the b smallest need a max-heap of size b.
4. **Put a pair in the heap when two things matter**: (priority, tag), so that the first decides and the second breaks ties.
5. **Write the slow way first**, and check the heap against it on many small random inputs.
6. **Check an empty heap, one value, equal values, and b larger than the list.**
7. **Count the cost**: n operations of log n swaps each.

```mermaid
flowchart TD
  Q["The next smallest or largest, many times"] --> A{"What is wanted?"}
  A -->|"all of them, in order"| S["Push all and pop all, or sort"]
  A -->|"the best b"| B["A heap of size b, the opposite kind"]
  A -->|"the smallest or largest as values change"| H["A heap, and replace the top"]
  B --> R["A new value beats the top or is passed over"]
  H --> R2["Pop, change, push, or replace the top"]
  R --> C["Check an empty heap, equal values, and the slow way"]
  R2 --> C
  S --> C
```
Figure: Choosing between sorting, a heap of everything and a heap of size b.

> [!model] A hospital emergency room does not serve patients in the order they arrived but in the order of how urgent they are. Every new patient is placed by urgency, and the doctor always takes the most urgent one. The room does not keep a sorted list of all patients: it only needs to know who is most urgent now, and who is next after that.

> [!say] "When I need the smallest or the largest again and again while values come and go, I use a heap. It is a complete binary tree stored in a list where every value is no larger than its children, so the smallest is at the front. A push goes at the end and swaps up, a pop takes the front, moves the last value there and swaps it down, and both take log n swaps. For the best b of many I keep a heap of size b of the opposite kind, so its top is the one a new value has to beat, and most values are passed over with one comparison. For ropes I pop the two smallest and push their sum."

## Key terms

- **Heap:** a complete binary tree stored in a list in which every value is no larger than its children (min-heap) or no smaller (max-heap).
- **Priority queue:** a pile from which the value of the highest priority is taken first; a heap is the usual way to make one.
- **Sift up:** after a push, swap the new value with its parent while it is smaller.
- **Sift down:** after a pop, swap the moved value with its smaller child while it is larger.
- **Heapify:** make a heap of a whole list in O(n) by swapping down the parents from the last to the first.
- **Complete tree:** a tree with every level full except perhaps the last, which is filled from the left.

## Interview questions

### What is a heap, and what does it cost? {basic}

A complete binary tree stored in a list in which every value is no larger than its children. The smallest is at the front in O(1), a push or a pop swaps along one path so it is O(log n), and building a heap from n values is O(n).

### Why a heap and not a sorted list? {basic}

A sorted list gives the smallest for free, but every insert shifts values: O(n). A heap keeps only as much order as the smallest-first question needs, and both operations are O(log n).

### Find the k largest numbers of a stream. {tricky}

A min-heap of size k. For each number: if the heap has fewer than k numbers, push it; otherwise, if the number is larger than the top, replace the top. At the end the heap holds the k largest. O(n log k) time, O(k) memory, and the stream never has to be stored.

### Connect ropes: why join the two smallest? {scenario}

A rope's length is paid once for every join it takes part in, so the longest ropes should be in the fewest joins and be joined last. A min-heap gives the two smallest in O(log n) each, so O(n log n) in all. It is the idea behind Huffman coding.

### Why is building a heap O(n) and not O(n log n)? {tricky}

Half of the values are leaves and cost nothing, a quarter are one level above and swap down at most once, an eighth at most twice, and so on. The total, n/4 + 2n/8 + 3n/16 + ..., is at most n.

> [!cheat]
> - A heap: a complete tree in a list, every value no larger than its children, the smallest at the front.
> - Children of place i: 2i + 1 and 2i + 2. Parent: (i - 1) div 2.
> - Push: at the end, swap up. Pop: take the front, put the last value there, swap down with the smaller child.
> - Both take at most the height, about log2 n, swaps. Heapify a whole list in O(n).
> - Python's heapq is a min-heap: store the negatives for a max-heap.
> - The best b of a stream: a heap of size b of the opposite kind; the top is the one to beat.

**Further reading:** Python documentation, "heapq"; Wikipedia, "Binary heap", "Priority queue" and "Huffman coding"
