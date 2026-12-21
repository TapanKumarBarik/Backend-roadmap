// Mutants for the SDE Program's track 05, lecture 57 problems (scripts/dev/problem-sources/sde-05-13-stacks-2.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly.
export default {
  'evaluate-expression': [
    ['the operands are swapped', 'stack.append(a - b)', 'stack.append(b - a)'],
    ['the division floors', 'q = abs(a) // abs(b)\n                stack.append(q if (a < 0) == (b < 0) else -q)', 'stack.append(a // b)'],
    ['the division always gives a positive quotient', 'stack.append(q if (a < 0) == (b < 0) else -q)', 'stack.append(q)'],
    ['the division swaps the operands', 'q = abs(a) // abs(b)', 'q = abs(b) // abs(a)'],
    ['the plus subtracts', 'stack.append(a + b)', 'stack.append(a - b)'],
    ['the product adds', 'stack.append(a * b)', 'stack.append(a + b)'],
    // returning stack[-1] is equivalent: a valid expression leaves exactly one number, so it is left out.
    ['a negative number is an operator', 'if t in ("+", "-", "*", "/"):', 'if t[0] in ("+", "-", "*", "/"):'],
  ],
  'infix-to-postfix': [
    ['an operator of equal precedence is not popped', 'if top > PREC[ch] or (top == PREC[ch] and ch != "^"):', 'if top > PREC[ch]:'],
    ['the power is left-associative', 'if top > PREC[ch] or (top == PREC[ch] and ch != "^"):', 'if top >= PREC[ch]:'],
    ['a lower operator is popped too', 'if top > PREC[ch] or (top == PREC[ch] and ch != "^"):', 'if top >= PREC[ch] or top < PREC[ch]:'],
    ['a bracket is popped by an operator', 'while ops and ops[-1] != "(":\n                top', 'while ops:\n                top'],
    ['the operators left at the end are lost', 'while ops:\n        out.append(ops.pop())\n    return', 'return'],
    ['the opening bracket stays in the answer', 'ops.pop()\n        elif', 'pass\n        elif'],
    ['a letter waits on the stack', 'else:\n            out.append(ch)', 'else:\n            ops.append(ch)'],
    ['precedence is ignored', 'if top > PREC[ch] or (top == PREC[ch] and ch != "^"):', 'if ch != "^":'],
  ],
  'next-greater': [
    ['an equal value answers', 'a[stack[-1]] < v', 'a[stack[-1]] <= v'],
    ['only one waiting value is answered', 'while stack and a[stack[-1]] < v:', 'if stack and a[stack[-1]] < v:'],
    ['the position is not pushed', 'stack.append(i)', 'pass'],
    ['the answer is the position', 'out[stack.pop()] = v', 'out[stack.pop()] = i'],
    ['a smaller value answers', 'a[stack[-1]] < v', 'a[stack[-1]] > v'],
    ['the end is not -1', 'out = [-1] * len(a)', 'out = [0] * len(a)'],
  ],
  'nearest-smaller-element': [
    ['an equal value is the answer', 'stack[-1] >= v', 'stack[-1] > v'],
    ['only one value is popped', 'while stack and stack[-1] >= v:', 'if stack and stack[-1] >= v:'],
    ['the answer is read after the push', 'out.append(stack[-1] if stack else -1)\n        stack.append(v)', 'stack.append(v)\n        out.append(stack[-1] if stack else -1)'],
    ['a smaller value is popped', 'stack[-1] >= v', 'stack[-1] <= v'],
    ['nothing is popped', 'stack.pop()', 'pass'],
    ['the missing answer is 0', 'out.append(stack[-1] if stack else -1)', 'out.append(stack[-1] if stack else 0)'],
  ],
  'largest-rectangle-in-histogram': [
    ['the last bar of height 0 is missing', 'for i in range(len(heights) + 1):', 'for i in range(len(heights)):'],
    ['the width is one too large', 'height * (i - left - 1)', 'height * (i - left)'],
    ['the width is one too small', 'height * (i - left - 1)', 'height * (i - left - 2)'],
    // `heights[stack[-1]] > now` is equivalent (an equal bar stays, and its earlier twin measures the whole width), so it is left out.
    ['the stack is not tested for empty', 'left = stack[-1] if stack else -1', 'left = stack[-1] if stack else 0'],
    ['the area is not kept', 'best = max(best, height * (i - left - 1))', 'best = height * (i - left - 1)'],
    ['only one bar is popped', 'while stack and heights[stack[-1]] >= now:', 'if stack and heights[stack[-1]] >= now:'],
  ],
  'max-and-min-of-all-subarrays': [
    ['the minimum is not counted', 'return (sum_of_max(a) + sum_of_max([-v for v in a])) % 1_000_000_007', 'return sum_of_max(a) % 1_000_000_007'],
    ['the minimum is added with the wrong sign', 'sum_of_max(a) + sum_of_max([-v for v in a])', 'sum_of_max(a) - sum_of_max([-v for v in a])'],
    // `values[stack[-1]] < values[i]` is equivalent: it is the mirror tie rule (each subarray is counted for its leftmost maximum), so it is left out.
    ['equal maxima are counted by both sides', 'right[stack.pop()] = i', 'right.__setitem__(stack.pop(), i + 1 if values[i] == values[stack[-1]] else i)'],
    ['the modulo is missing', ') % 1_000_000_007', ')'],
    ['the left count is off by one', 'values[i] * (i - left[i]) * (right[i] - i)', 'values[i] * (i - left[i] - 1) * (right[i] - i)'],
    ['the right count is off by one', 'values[i] * (i - left[i]) * (right[i] - i)', 'values[i] * (i - left[i]) * (right[i] - i - 1)'],
    ['the left border is not a stack top', 'left[i] = stack[-1] if stack else -1', 'left[i] = i - 1'],
    ['the right border of what is left is wrong', 'left, right, stack = [-1] * n, [n] * n, []', 'left, right, stack = [-1] * n, [n - 1] * n, []'],
  ],
  'maximum-rectangle': [
    ['a zero does not reset the height', 'heights[j] = heights[j] + 1 if v == 1 else 0', 'heights[j] = heights[j] + 1'],
    ['the height is not counted', 'heights[j] = heights[j] + 1 if v == 1 else 0', 'heights[j] = 1 if v == 1 else 0'],
    ['the last row is the only one measured', 'best = max(best, height * (i - left - 1))', 'best = height * (i - left - 1)'],
    ['the width is one too large', 'height * (i - left - 1)', 'height * (i - left)'],
    ['the last bar of height 0 is missing', 'for i in range(len(heights) + 1):', 'for i in range(len(heights)):'],
    ['an empty matrix is not handled', 'if not matrix:\n        return 0', 'pass'],
    // `heights[stack[-1]] > now` is equivalent here too, so it is left out.
  ],
};
