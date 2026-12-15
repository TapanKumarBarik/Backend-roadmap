// Mutants for the SDE Program's track 04, lecture 39 problems (scripts/dev/problem-sources/sde-04-09-bit-manipulation-2.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly: a mutant that only a timeout would catch is not listed.
// Left out on purpose (equivalent, because the answer does not change): the column of bit 30 missing, or an extra column for bit 31, in Count Total Set Bits (a is below 2**30, so those columns add 0).
export default {
  'count-total-set-bits': [
    ['a is counted, not a + 1', 'cycles, rest = divmod(a + 1, period)', 'cycles, rest = divmod(a, period)'],
    ['the whole partial cycle is added', 'max(0, rest - (period >> 1))', 'rest'],
    ['the full cycles hold the wrong number of ones', 'cycles * (period >> 1)', 'cycles * period'],
    ['the top column is missing', 'for b in range(31):', 'for b in range(1, 31):'],
    ['no remainder', 'return total % (10**9 + 7)', 'return total'],
    ['the wrong modulus', 'return total % (10**9 + 7)', 'return total % (10**9 + 9)'],
    ['the period is half too big', 'period = 2 << b', 'period = 4 << b'],
  ],
  'strange-equality': [
    ['the complement is taken of all the bits', 'x = (1 << length) - 1 ^ a', 'x = ~a'],
    ['Y is one bit too high', 'y = 1 << length', 'y = 1 << (length + 1)'],
    ['Y is the next number', 'y = 1 << length', 'y = a + 1'],
    ['the length is one short', 'length = a.bit_length()', 'length = a.bit_length() - 1'],
    ['a sum instead of an XOR at the end', 'return x ^ y', 'return x | y | 1'],
    ['X is the complement of the lower half', 'x = (1 << length) - 1 ^ a', 'x = (1 << (length - 1)) - 1 ^ a'],
    ['an AND instead of an XOR in X', 'x = (1 << length) - 1 ^ a', 'x = (1 << length) - 1 & a'],
  ],
  'divide-integers': [
    ['the pieces are tried from the smallest', 'for k in range(31, -1, -1):', 'for k in range(32):'],
    ['the top bit is missed', 'for k in range(31, -1, -1):', 'for k in range(30, -1, -1):'],
    ['an exact fit is not taken', 'if a >= b << k:', 'if a > b << k:'],
    ['the answer bit is added', 'quotient |= 1 << k', 'quotient += 1'],
    ['no clamp', 'return min(quotient, 2**31 - 1)', 'return quotient'],
    ['the sign is only the dividend\'s', 'negative = (dividend < 0) != (divisor < 0)', 'negative = dividend < 0'],
    ['the sizes are not used', 'a, b = abs(dividend), abs(divisor)', 'a, b = dividend, divisor'],
    ['the piece is not taken away', 'a -= b << k', 'pass'],
    ['the fraction rounds down', 'return -quotient', 'return -quotient - (a > 0)'],
  ],
};
