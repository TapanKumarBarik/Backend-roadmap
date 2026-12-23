export default {
  "nqueens": [
    [
      "ignore diagonals",
      "or r-c in down or r+c in up",
      "or False"
    ],
    [
      "reverse order",
      "for c in range(n):",
      "for c in reversed(range(n)):"
    ]
  ],
  "sudoku": [
    [
      "ignore conflicting givens",
      "if d in line[r] or d in col[c] or d in box[b]:",
      "if False:"
    ],
    [
      "reverse choices",
      "123456789",
      "987654321"
    ]
  ],
  "rat-in-a-maze": [
    [
      "change priority",
      "('D',1,0)",
      "('U',-1,0)"
    ],
    [
      "allow walls",
      "not grid[r][c]",
      "False"
    ]
  ],
  "subsets-ii": [
    [
      "skip every repeat",
      "i > start",
      "i > 0"
    ],
    [
      "share path",
      "out.append(path[:])",
      "out.append(path)"
    ]
  ],
  "all-unique-permutations": [
    [
      "forget restore",
      "freq[x] += 1",
      "pass"
    ],
    [
      "lose multiplicity",
      "Counter(nums)",
      "Counter(set(nums))"
    ]
  ]
};
