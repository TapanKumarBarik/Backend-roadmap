// Mutants for the SDE Program's track 02, lecture 02 problems (scripts/dev/problem-sources/sde-02-02-number-systems.py): the mistakes the lecture warns about.
export default {
  'number-of-1-bits': [
    ['the top bit is never counted', 'while n:', 'while n > 1:'],
    ['every bit counts as one', 'count += n & 1', 'count += 1'],
    ['two bits are dropped at a time', 'n >>= 1', 'n >>= 2']
  ],
  'add-binary-strings': [
    ['the last carry is dropped', 'while i >= 0 or j >= 0 or carry:', 'while i >= 0 or j >= 0:'],
    ['the digits are not reversed', 'return "".join(reversed(out))', 'return "".join(out)'],
    ['the carry is written and the digit carried', 'out.append(str(total % 2))', 'out.append(str(total // 2))'],
    ['the carry is never added', 'total = carry', 'total = 0']
  ],
  'convert-to-base': [
    ['the digits are not reversed', 'return sign + "".join(reversed(out))', 'return sign + "".join(out)'],
    ['zero comes back empty', 'return "0"', 'return ""'],
    ['the sign is lost', 'sign = "-" if n < 0 else ""', 'sign = ""'],
    ['lowercase digits', 'DIGITS = "0123456789ABCDEF"', 'DIGITS = "0123456789abcdef"'],
    ['always divided by 2, as in binary', 'n //= base', 'n //= 2']
  ],
  'bit-toolkit': [
    ['get_bit returns the value of the bit', '(x >> i) & 1', 'x & (1 << i)'],
    ['set_bit flips instead', 'return x | (1 << i)', 'return x ^ (1 << i)'],
    ['clear_bit flips instead', 'return x & ~(1 << i)', 'return x ^ (1 << i)'],
    ['clear_bit forgets the NOT', 'return x & ~(1 << i)', 'return x & (1 << i)'],
    ['toggle_bit uses OR', 'return x ^ (1 << i)', 'return x | (1 << i)']
  ]
};
