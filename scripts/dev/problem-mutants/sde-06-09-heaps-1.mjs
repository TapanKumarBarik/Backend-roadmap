// Mutants for the SDE Program's track 06, lecture 68 problems (scripts/dev/problem-sources/sde-06-09-heaps-1.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly.
export default {
  'magician-and-chocolates': [
    ['the smallest bag is eaten', 'heap = [-b for b in bags]', 'heap = [b for b in bags]'],
    ['a bag refills to a third', '-(best // 2)', '-(best // 3)'],
    ['a bag does not refill', 'heapq.heapreplace(heap, -(best // 2))', 'heapq.heapreplace(heap, 0)'],
    ['a bag refills rounded up', '-(best // 2)', '-((best + 1) // 2)'],
    ['the total is not taken modulo', 'return total % mod', 'return total'],
    ['the wrong modulus', 'mod = 1000000007', 'mod = 1000000009'],
    ['one minute too few', 'for _ in range(minutes):', 'for _ in range(minutes - 1):'],
    ['one minute too many', 'for _ in range(minutes):', 'for _ in range(minutes + 1):'],
    ['only half of the bag is eaten', 'total += best', 'total += best // 2'],
    ['the heap is never built', 'heapq.heapify(heap)', 'pass'],
    ['a bag refills with one less than half', '-(best // 2)', '-(best // 2 - 1)'],
  ],
  'connect-ropes': [
    ['the two longest ropes are joined', 'heap = list(ropes)', 'heap = [-r for r in ropes]'],
    ['only the last join is counted', 'total += joined', 'total = joined'],
    ['the joined rope is not put back', 'heapq.heappush(heap, joined)', 'pass'],
    ['the loop stops with two ropes left', 'while len(heap) > 1:', 'while len(heap) > 2:'],
    ['the loop runs on a single rope', 'while len(heap) > 1:', 'while len(heap) >= 1:'],
    ['the lengths are multiplied', 'heapq.heappop(heap) + heapq.heappop(heap)', 'heapq.heappop(heap) * heapq.heappop(heap)'],
    ['a join costs one less', 'total += joined', 'total += joined - 1'],
    ['the heap is never built', 'heapq.heapify(heap)', 'pass'],
    ['the joined rope is counted twice', 'total += joined', 'total += 2 * joined'],
  ],
};
