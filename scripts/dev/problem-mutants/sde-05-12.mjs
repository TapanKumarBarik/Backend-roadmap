// Mutants for the SDE Program's track 05, lecture 56 problems (scripts/dev/problem-sources/sde-05-12-stacks-1.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly.
export default {
  'double-character-trouble': [
    ['a pair is not deleted', 'stack.pop()', 'stack.append(ch)'],
    ['a pair is deleted but the character is pushed too', 'if stack and stack[-1] == ch:\n            stack.pop()\n        else:\n            stack.append(ch)', 'if stack and stack[-1] == ch:\n            stack.pop()\n        stack.append(ch)'],
    ['the stack is not checked for empty', 'if stack and stack[-1] == ch:', 'if stack[-1:] == [ch] and len(stack) > 1:'],
    ['the character before in the string is compared, not the top', 'if stack and stack[-1] == ch:', 'if stack and s[s.index(ch) - 1] == ch:'],
    ['the answer is reversed', 'return "".join(stack)', 'return "".join(reversed(stack))'],
    ['only the first pair is deleted', 'if stack and stack[-1] == ch:', 'if stack and stack[-1] == ch and len(stack) == 1:'],
  ],
  'simplify-directory-path': [
    ['.. is not handled', 'if part == "..":\n            if stack:\n                stack.pop()', 'if part == "..":\n            pass'],
    ['.. at the root pops from an empty stack', 'if part == "..":\n            if stack:\n                stack.pop()', 'if part == "..":\n            stack.pop()'],
    ['. is kept as a name', 'elif part != "" and part != ".":', 'elif part != "":'],
    ['an empty name is kept', 'elif part != "" and part != ".":', 'elif part != ".":'],
    ['a name with dots is dropped', 'elif part != "" and part != ".":', 'elif part != "" and "." not in part:'],
    ['the slash at the front is missing', 'return "/" + "/".join(stack)', 'return "/".join(stack)'],
    ['a slash is left at the end', 'return "/" + "/".join(stack)', 'return "/" + "/".join(stack) + "/"'],
    ['.. removes two names', 'stack.pop()', 'del stack[-2:]'],
  ],
  'maximum-frequency-stack': [
    ['a tie goes to the oldest', 'x = self.group[self.top].pop()', 'x = self.group[self.top].pop(0)'],
    ['the count is not lowered', 'self.freq[x] -= 1', 'pass'],
    ['the top count is not lowered', 'if not self.group[self.top]:\n            self.top -= 1', 'pass'],
    ['the top count is always raised', 'if f > self.top:\n            self.top = f', 'self.top = f'],
    ['a repeated value starts again at one', 'f = self.freq.get(x, 0) + 1', 'f = 1'],
    ['the group of the new count is not used', 'self.group.setdefault(f, []).append(x)', 'self.group.setdefault(1, []).append(x)'],
    ['the top count drops by two', 'self.top -= 1', 'self.top -= 2'],
  ],
  'sort-stack-using-another-stack': [
    ['the larger values are moved back', 'other.peek() < v', 'other.peek() > v'],
    ['nothing is moved back', 'stack.push(other.pop())', 'other.pop()'],
    ['the value is not pushed', 'other.push(v)', 'pass'],
    ['the given stack is returned', 'return other', 'return stack'],
    ['only one value is moved back', 'while not other.is_empty() and other.peek() < v:', 'if not other.is_empty() and other.peek() < v:'],
    // `other.peek() <= v` is equivalent (it only moves equal values for nothing), so it is left out.
  ],
  'passing-game': [
    ['a back pass is a forward pass', 'if p == 0:\n            history.pop()\n        else:\n            history.append(p)', 'history.append(p)'],
    ['a back pass is ignored', 'history.pop()', 'pass'],
    ['a forward pass pops', 'history.append(p)', 'history.pop()'],
    ['the start is not kept', 'history = [start]', 'history = []'],
    ['only the last holder is kept', 'history.pop()', 'history[:] = history[:1]'],
    ['the first holder is returned', 'return history[-1]', 'return history[0]'],
  ],
};
