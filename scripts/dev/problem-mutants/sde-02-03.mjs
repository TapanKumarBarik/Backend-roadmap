// Mutants for the SDE Program's track 02, lecture 03 problems (scripts/dev/problem-sources/sde-02-03-bit-manipulation-2.py): the mistakes the lecture warns about.
export default {
  'power-of-two': [
    ['0 counts as a power of two', 'return n > 0 and (n & (n - 1)) == 0', 'return (n & (n - 1)) == 0'],
    ['zero is allowed', 'n > 0 and', 'n >= 0 and'],
    ['even instead of a power of two', '(n & (n - 1)) == 0', '(n % 2 == 0 or n == 1)']
  ],
  'smallest-xor': [
    ['the lowest 1s of a are covered first', 'for bit in range(31, -1, -1):', 'for bit in range(32):'],
    ['the extra 1s go at the top', 'for bit in range(32):', 'for bit in range(31, -1, -1):'],
    ['a ^ X is returned instead of X', 'return x', 'return a ^ x']
  ],
  'reverse-bits': [
    ['stops when n runs out of 1s', 'for _ in range(32):', 'while n:'],
    ['31 rounds instead of 32', 'for _ in range(32):', 'for _ in range(31):'],
    ['two bits dropped at a time', 'n >>= 1', 'n >>= 2']
  ],
  'single-number-ii': [
    ['the sign is never restored', 'if result >= 2**31:', 'if False:'],
    ['the smallest value is missed', 'if result >= 2**31:', 'if result > 2**31:'],
    ['counted mod 2', 'if count % 3:', 'if count % 2:'],
    ['bit 31 is never looked at', 'for bit in range(32):', 'for bit in range(31):']
  ],
  'single-number-iii': [
    ['the answer is not sorted', 'return sorted([a, both ^ a])', 'return [a, both ^ a]'],
    ['bit 0 is assumed to differ', 'low = both & -both', 'low = both & 1'],
    ['OR instead of XOR', 'both ^= x', 'both |= x']
  ]
};
