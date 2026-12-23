// Mutants for the SDE Program's track 06, lecture 69 problems (scripts/dev/problem-sources/sde-06-10-heaps-2.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly.
export default {
  'running-median': [
    ['the lower half is a min-heap', 'heapq.heappush(low, -v)', 'heapq.heappush(low, v)'],
    ['the lower half is never lifted', 'heapq.heappush(high, -heapq.heappop(low))', 'pass'],
    ['the upper half is never moved back', 'heapq.heappush(low, -heapq.heappop(high))', 'pass'],
    ['the halves may differ by two', 'if len(high) > len(low):', 'if len(high) > len(low) + 1:'],
    ['the lower half may be bigger by two', 'if len(high) > len(low):', 'if len(high) >= len(low):'],
    ['the larger middle number for an even count', 'out.append(-low[0])', 'out.append(-low[0] if len(low) > len(high) else high[0])'],
    ['the average of the middle numbers', 'out.append(-low[0])', 'out.append((-low[0] + (high[0] if high else -low[0])) // 2)'],
    ['the largest so far', 'out.append(-low[0])', 'out.append(max(-x for x in low))'],
    ['the first number is not read', 'for v in stream:', 'for v in stream[1:]:'],
    ['the median is taken before the new number is balanced', 'out.append(-low[0])', 'out.append(-low[0] if len(out) % 2 else high[0] if high else -low[0])'],
  ],
  'k-places-apart': [
    ['the window is one short', 'if len(heap) > b:', 'if len(heap) >= b:'],
    ['the largest comes first', 'heapq.heappush(heap, v)', 'heapq.heappush(heap, -v)'],
    ['what is left in the heap is dropped', 'out += [heapq.heappop(heap) for _ in range(len(heap))]', 'pass'],
    ['the first number is not read', 'for v in nums:', 'for v in nums[1:]:'],
    ['the answer is reversed', 'return out', 'return out[::-1]'],
    ['the window is two short', 'if len(heap) > b:', 'if len(heap) > b - 1:'],
    ['the leftovers come out in the wrong order', 'out += [heapq.heappop(heap) for _ in range(len(heap))]', 'out += [heapq.heappop(heap) for _ in range(len(heap))][::-1]'],
  ],
  'n-max-pair-combinations': [
    ['the set of pairs pushed is not used', 'and ni * n + nj not in seen', 'and True'],
    ['the first list is sorted the wrong way', 'a = sorted(a, reverse=True)', 'a = sorted(a)'],
    ['the second list is not sorted', 'b = sorted(b, reverse=True)', 'b = list(b)'],
    ['only the neighbour on the right is pushed', '((i + 1, j), (i, j + 1))', '((i, j + 1),)'],
    ['only the neighbour below is pushed', '((i + 1, j), (i, j + 1))', '((i + 1, j),)'],
    ['the sums come out negative', 'out.append(-total)', 'out.append(total)'],
    ['one sum too many', 'while len(out) < n:', 'while len(out) < n + 1:'],
    ['one sum too few', 'while len(out) < n:', 'while len(out) < n - 1:'],
    ['a pair adds the first list to itself', '(-(a[ni] + b[nj]), ni, nj)', '(-(a[ni] + a[nj]), ni, nj)'],
    ['two pairs share a key', 'seen.add(ni * n + nj)', 'seen.add(ni + nj)'],
    ['the right edge is not checked', 'if ni < n and nj < n and', 'if ni < n and'],
  ],
};
