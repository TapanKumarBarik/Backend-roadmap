# Queues
*first in, first out, a ring of cells, two stacks, generating numbers in order, a schedule and reversing a prefix*

> [!oneline] A queue serves items in the order they came: join at the back, leave from the front, all in O(1). A list with a removal at the front shifts everyone behind it, so use a ring of cells (a head and a count) or a real queue. A queue can be built from two stacks, an inbox and an outbox, poured only when the outbox is empty, which is O(1) on average. A queue generates in increasing order when every number is followed by its children at the back. Anything that goes round to the back is a queue, and reversing the first B items is a stack followed by a rotation of the rest.

## The operations and the ring

A queue has three operations: join at the back, take the front off, and look at the front. All must be O(1). Removing the front of a list shifts every other item: serving 3000 people one by one moves 4,498,500 items.

A ring keeps a fixed row of cells, a head (where the front is) and a count. Nothing moves; the indexes wrap round.

```pseudo
class Ring(capacity)
    cells = array of capacity cells
    head = 0
    count = 0

function enqueue(ring, x)                       // O(1)
    if count == capacity return failure          // full
    cells[(head + count) mod capacity] = x
    count = count + 1

function dequeue(ring)                          // O(1)
    x = cells[head]
    head = (head + 1) mod capacity
    count = count - 1
    return x
```

Keep the count: with only a head and a tail, a full ring and an empty ring look the same.

> [!worked] a ring of 4 cells
> Join 10 20 30 40: the ring is full, a fifth does not fit. Serve 10 and 20: the head is at cell 2. Join 50 and 60: they go to cells 0 and 1, wrapping. The cells read 50 60 30 40, the head is 2, the count is 4.

> [!mistakes]
> - Removing the front of a list: every other item shifts.
> - Keeping only a head and a tail, so that full and empty cannot be told apart.
> - Forgetting the wrap: the back is `(head + count) mod capacity`, not `head + count`.

## A queue made of two stacks

```pseudo
function enqueue(x)                             // O(1)
    push x on inbox

function dequeue()                              // O(1) on average
    if outbox is empty
        while inbox is not empty
            push (pop from inbox) on outbox      // the order is turned round
    return pop from outbox
```

Pour only when the outbox is empty: pouring earlier would put newer items in front of older ones. Each item is moved from the inbox to the outbox at most once, so n items cost at most about 2n moves.

> [!worked] 1 2 3, a dequeue, 4, a dequeue
> The first dequeue pours the inbox (1 2 3) into the outbox and gives 1. The 4 waits in the inbox. The second dequeue finds 2 on the outbox. The answers are 1 then 2.

> [!mistakes]
> - Pouring on every dequeue.
> - Pouring while the outbox still has items.

## Generating numbers with a queue

The task: the first N integers made only of the digits 1, 2 and 3, in increasing order.

The slow way tests every integer: for N = 1000 it tests 323,231 numbers. A queue starts with 1, 2, 3. Take a number off the front, and put its three children (the number times 10, plus 1, 2 and 3) at the back.

```pseudo
function first_numbers(n)                       // O(n)
    queue = [1, 2, 3]
    out = empty list
    while length of out < n
        x = take from the front of queue
        append x to out
        put x*10+1, x*10+2, x*10+3 at the back of queue
    return out
```

Shorter numbers are put in before longer ones, and numbers of one length in order, so they come out in order and no sort is needed. For a long answer keep the numbers as strings.

A perfect number is an even-length palindrome of 1s and 2s. Run the same queue for the halves 1, 2, 11, 12, 21, ... with two children each, and write every half next to its mirror image: 11, 22, 1111, 1221, 2112, 2222.

> [!worked] the queue 1 2 3
> Take 1 and put 11 12 13 behind: the queue is 2 3 11 12 13. Take 2, put 21 22 23. Take 3, put 31 32 33. After the 11 is taken and its children are added the queue is 12 13 21 22 23 31 32 33 111 112 113. The first twelve are 1 2 3 11 12 13 21 22 23 31 32 33.

> [!mistakes]
> - Sorting at the end, or testing every integer.
> - Using floats or fixed-size integers for a long answer: keep strings.
> - Writing the middle digit twice in an even-length palindrome.

## Task scheduling

The tasks wait in a queue, and a list says in which order they must run. One unit of time either runs the front task (if it is the wanted one) or moves it to the back.

```pseudo
function task_time(queue, wanted)               // O(n * n) at worst
    time = 0
    for each w in wanted
        while front of queue is not w
            move the front to the back
            time = time + 1
        remove the front
        time = time + 1
    return time
```

> [!worked] the queue 3 1 2, the order 1 2 3
> The 3 is at the front but the 1 is wanted: move it, one unit, the queue is 1 2 3. Run 1, 2, 3: three units. The total is 4.

> [!mistakes]
> - Removing the wanted task from the middle: only the front can be run.
> - Counting a run as free: every run and every move is one unit.

## Reversing the first B items

Push the first B items on a stack, pop them to the back of the queue, then send the other n - B items from the front round to the back.

```pseudo
function reverse_first(queue, b)                // O(n)
    repeat b times
        push (take from the front of queue) on stack
    while stack is not empty
        put (pop from stack) at the back of queue
    repeat (length of queue - b) times
        put (take from the front of queue) at the back of queue
```

> [!worked] the queue 1 2 3 4 5, B = 3
> The stack is 1 2 3 with the 3 on top. The queue is 4 5. Popping gives 4 5 3 2 1. Then the 4 and the 5 go round: 5 3 2 1 4, then 3 2 1 4 5. For n = 2000 and B = 700 there are 2,700 moves: the first 700 move twice and the other 1,300 once.

> [!mistakes]
> - Stopping after the pops: the other items are still in front.
> - Rotating n times instead of n - B.

## Which tool?

| The problem says | Use | It costs |
|---|---|---|
| answers in the order things were found | a queue, children at the back | O(n) |
| the front goes round to the back | a queue, a rotation | O(n) per round |
| the last in is served first | a stack | O(1) each |
| no size limit and O(1) at both ends | a deque or a linked list | O(1) each |
| a fixed size | a ring of cells | O(1) each |

## A recipe

1. **Say who joins and who leaves**: the back and the front.
2. **Pick the container**: a ring, a deque, or two stacks if only stacks are allowed.
3. **Never remove from the front of a list.**
4. **For generation, say what the children of an item are**, and check they come out in order.
5. **For a rotation, say how many items go round.**
6. **Check the empty queue, a full ring and one item.**
7. **Check against the slow way** on many small random inputs.

```mermaid
flowchart TD
  Q["A question about order"] --> W{"Which item is served next?"}
  W -->|"the one waiting longest"| QU["A queue"]
  W -->|"the one put in last"| ST["A stack"]
  QU --> H{"How is it stored?"}
  H -->|"fixed size"| RI["A ring: head and count"]
  H -->|"any size"| DE["A deque"]
  H -->|"only stacks allowed"| TW["Two stacks: pour when the outbox is empty"]
  RI --> C["Check empty, full and one item"]
  DE --> C
  TW --> C
```
Figure: Choosing a container for a line of items.

> [!model] A shop has a line of people. The first to arrive is served first, new people join at the back and nobody is taken from the middle. A ring of cells is a row of chairs round a table that you walk round: you never move a person, you only move the number that says who is next.

> [!say] "A queue serves in the order of arrival, so join and serve must both be O(1): a list with a removal at the front shifts everyone, so I use a ring with a head and a count, or a deque. With only stacks I use an inbox and an outbox and pour only when the outbox is empty, so each item is moved once and the cost is O(1) on average. To generate numbers in order I put the children of each number behind the others, so shorter ones come first and no sort is needed. For a schedule I move the front to the back until it is the wanted one. To reverse the first B items I use a stack and then send the others round. All of it is O(n)."

## Key terms

- **Queue:** items taken out in the order they were put in (first in, first out).
- **Enqueue / dequeue:** join at the back / take the front off.
- **Ring (circular buffer):** a fixed row of cells with a head and a count, where the indexes wrap.
- **Deque:** a queue open at both ends.
- **Amortized cost:** the average cost of an operation over a long run, where a rare costly step is paid for by many cheap ones.

## Interview questions

### Why is removing the front of a list a poor queue? {basic}

Every other item shifts one place, so the cost grows with the length. Serving 3000 people costs 4,498,500 moves. Use a deque or a ring: join and serve are O(1).

### How does a ring tell full from empty? {tricky}

Keep a count as well as the head. The back is `(head + count) mod capacity`, the ring is full when count equals the capacity, and empty when it is 0. With only a head and a tail the two cases look the same.

### Build a queue out of two stacks. {tricky}

An inbox takes every join. A dequeue takes from the outbox, and only when the outbox is empty it pours the whole inbox into it, which turns the order round. Each item moves at most once, so a dequeue is O(1) on average.

### Give the first N numbers made of the digits 1, 2 and 3. {basic}

A queue starts with 1, 2, 3. Take the front, record it, and put its three children at the back. O(n), no sort, and strings for long answers.

### Reverse the first B items of a queue. {scenario}

Push B items on a stack, pop them to the back, then send the other n - B items from the front to the back. O(n).

> [!cheat]
> - A queue is first in, first out; join and serve must both be O(1).
> - A list with a removal at the front is O(n) each: use a deque or a ring.
> - A ring: head and count; the back is `(head + count) mod capacity`.
> - Two stacks: pour the inbox into the outbox only when the outbox is empty.
> - Generate in order: take a number, put its children at the back.
> - A rotation puts the front at the back; a prefix reverse is a stack and a rotation.

**Further reading:** Wikipedia, "Queue (abstract data type)", "Circular buffer", "Double-ended queue" and "Josephus problem"
