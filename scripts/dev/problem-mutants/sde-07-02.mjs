export default {
  "unique-paths-in-a-grid": [
    [
      "ignore wall",
      "dp[j] = 0",
      "pass"
    ],
    [
      "miss first column",
      "elif j:",
      "elif j > 1:"
    ]
  ],
  "min-sum-path-in-matrix": [
    [
      "free top row",
      "[inf]*",
      "[0]*"
    ],
    [
      "choose worse",
      "min(dp[j], left)",
      "max(dp[j], left)"
    ]
  ],
  "dungeon-princess": [
    [
      "allow death",
      "max(1,",
      "max(0,"
    ],
    [
      "misread healing",
      "- row[j]",
      "+ row[j]"
    ]
  ],
  "min-sum-path-in-triangle": [
    [
      "wrong child",
      "min(best[j], best[j+1])",
      "best[j]"
    ],
    [
      "overwrite neighbor",
      "enumerate(rows[i])",
      "reversed(list(enumerate(rows[i])))"
    ]
  ],
  "max-rectangle-in-binary-matrix": [
    [
      "skip flush",
      "heights + [0]",
      "heights"
    ],
    [
      "never reset",
      "if bit else 0",
      "if bit else heights[j]"
    ]
  ],
  "minimum-falling-path-sum-ii": [
    [
      "reuse column",
      "second if j == idx else first",
      "first"
    ],
    [
      "wrong winner",
      "return min(prev)",
      "return max(prev)"
    ]
  ]
};
