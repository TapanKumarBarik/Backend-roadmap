// Mutants for the SDE Program's track 02, lecture 06 problems (scripts/dev/problem-sources/sde-02-06-arrays-and-dynamic-arrays.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test. None of them is a slow but
// correct version: those fail only by running out of time, which says nothing about the tests.
export default {
  'reverse-the-array': [
    ['rebinds the name instead', '    lo, hi = 0, len(nums) - 1\n    while lo < hi:                       # stop when they meet\n        nums[lo], nums[hi] = nums[hi], nums[lo]\n        lo += 1\n        hi -= 1', '    nums = nums[::-1]'],
    ['returns a reversed copy', '    lo, hi = 0, len(nums) - 1\n    while lo < hi:                       # stop when they meet\n        nums[lo], nums[hi] = nums[hi], nums[lo]\n        lo += 1\n        hi -= 1', '    return nums[::-1]'],
    ['reverses and returns the list', '        hi -= 1', '        hi -= 1\n    return nums'],
    ['leaves the last item out', 'len(nums) - 1', 'len(nums) - 2'],
    ['only moves the left pointer', '        hi -= 1', '        pass'],
  ],
  'multiple-left-rotations-of-the-array': [
    ['forgets k % n', '        k %= n                           # rotating by n changes nothing\n', ''],
    ['rotates right', 'nums[k:] + nums[:k]', 'nums[-k:] + nums[:-k]'],
    ['adds the rotations up', '        out.append(nums[k:] + nums[:k])  # a new list; nums unchanged', '        nums = nums[k:] + nums[:k]\n        out.append(nums)'],
    ['k % n off by one', 'k %= n', 'k %= n + 1'],
    ['the same list for every k', '        out.append(nums[k:] + nums[:k])  # a new list; nums unchanged', '        nums[:] = nums[k:] + nums[:k]\n        out.append(nums)'],
  ],
  'leaders-in-an-array': [
    ['greater or equal', 'x > best', 'x >= best'],
    ['right to left order', '    out.reverse()                  # collected right to left\n', ''],
    ['starts best at 0', '    best = None                    # largest value to the right', '    best = 0'],
    ['forgets to update best', '            best = x', '            pass'],
    ['walks from the left', 'for x in reversed(nums):', 'for x in nums:'],
  ],
  'noble-integer': [
    ['counts equal values as greater', '        if i + 1 < n and a[i + 1] == a[i]:\n            continue                     # not the last copy of a[i]\n', ''],
    ['uses the first copy', 'a[i + 1] == a[i]', 'i > 0 and a[i - 1] == a[i]'],
    ['greater or equal count', 'a[i] == n - 1 - i', 'a[i] == n - i'],
    ['sorted the wrong way', 'a = sorted(nums)', 'a = sorted(nums, reverse=True)'],
    ['answers the opposite', '            return True\n    return False', '            return False\n    return True'],
  ],
  'time-to-equality': [
    ['uses the minimum', 'top = max(nums)', 'top = min(nums)'],
    ['one value short', 'top * len(nums)', 'top * (len(nums) - 1)'],
    ['the largest is assumed first', 'top = max(nums)', 'top = nums[0]'],
    ['starts the maximum at 0', 'top = max(nums)', 'top = max([0] + nums)'],
  ],
  'multiplication-of-previous-and-next': [
    ['reads the replaced neighbour', '        nums[i] = prev * nums[i + 1]', '        nums[i] = nums[i - 1] * nums[i + 1]'],
    ['last from the replaced value', '    nums[n - 1] = prev * nums[n - 1]', '    nums[n - 1] = nums[n - 2] * nums[n - 1]'],
    ['first keeps its value', '    nums[0] = nums[0] * nums[1]', '    nums[0] = nums[1]'],
    ['returns a new list', '    return nums', '    return nums[:]'],
    ['forgets to move prev on', '        prev = old', '        pass'],
  ],
  'good-pair': [
    ['adds before checking', '        if target - x in seen:         # its partner came earlier\n            return True\n        seen.add(x)                    # add AFTER the check: i != j', '        seen.add(x)\n        if target - x in seen:\n            return True'],
    ['gives up after one value', '        seen.add(x)                    # add AFTER the check: i != j', '        seen.add(x)\n        return False'],
    ['looks for the difference', 'target - x in seen', 'x - target in seen'],
    ['sets up every value first', '    seen = set()                       # values at earlier positions', '    seen = set(nums)'],
  ],
  'copy-the-array': [
    ['changes the input', '    return [x + b for x in nums]       # a new list; nums untouched', '    for i in range(len(nums)):\n        nums[i] += b\n    return nums'],
    ['writes into the input', '    return [x + b for x in nums]       # a new list; nums untouched', '    nums[:] = [x + b for x in nums]\n    return nums'],
    ['forgets b', 'x + b for', 'x for'],
  ],
  'max-and-min': [
    ['starts at 0', 'largest = smallest = nums[0]', 'largest = smallest = 0'],
    ['skips the first value', 'largest = smallest = nums[0]', 'largest, smallest = nums[1] if len(nums) > 1 else nums[0], nums[-1]'],
    ['swapped in the answer', 'return largest, smallest', 'return smallest, largest'],
    ['sorts the input', 'largest = smallest = nums[0]', 'nums.sort()\n    largest = smallest = nums[0]'],
    ['never lowers the minimum', '            smallest = x', '            pass'],
  ],
  'primal-power': [
    ['1 is prime', 'if x < 2:', 'if x < 1:'],
    ['misses perfect squares', 'while d * d <= x:', 'while d * d < x:'],
    ['negatives by their size', '    if x < 2:\n        return False                   # 0, 1 and negatives', '    x = abs(x)\n    if x < 2:\n        return False'],
    ['counts each value once', 'for x in nums if', 'for x in set(nums) if'],
    ['2 is not prime', 'if x < 2:', 'if x < 3:'],
  ],
  fizzbuzz: [
    ['checks 3 before 15', '        if i % 15 == 0:                # both 3 and 5: check it first\n            out.append("FizzBuzz")\n        elif i % 3 == 0:\n            out.append("Fizz")', '        if i % 3 == 0:\n            out.append("Fizz")\n        elif i % 15 == 0:\n            out.append("FizzBuzz")'],
    ['starts at 0', 'range(1, n + 1)', 'range(n)'],
    ['numbers as numbers', 'out.append(str(i))', 'out.append(i)'],
    ['stops one short', 'range(1, n + 1)', 'range(1, n)'],
    ['Fizz and Buzz swapped', 'elif i % 3 == 0:', 'elif i % 5 == 0:'],
  ],
  'rotate-and-query': [
    ['right rotates left', 'shift = (shift - x) % n', 'shift = (shift + x) % n'],
    ['reads the wrong way', 'nums[(x + shift) % n]', 'nums[(x - shift) % n]'],
    ['ignores rotations', 'out.append(nums[(x + shift) % n])', 'out.append(nums[x])'],
    ['reads without % n', 'nums[(x + shift) % n]', 'nums[x + shift]'],
    ['left ignores huge k', 'shift = (shift + x) % n', 'shift = (shift + x) % n if x < n else shift'],
  ],
};
