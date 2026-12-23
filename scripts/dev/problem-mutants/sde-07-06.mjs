export default {
  "longest-palindromic-subsequence": [
    [
      "drop matching pair",
      "2 + dp",
      "1 + dp"
    ],
    [
      "discard wrong end",
      "max(dp[i+1][j], dp[i][j-1])",
      "dp[i][j-1]"
    ]
  ],
  "matrix-chain-multiplication": [
    [
      "wrong middle",
      "dims[k]",
      "dims[i]"
    ],
    [
      "first split",
      "range(i+1,j)",
      "[i+1]"
    ]
  ],
  "russian-doll-envelopes": [
    [
      "allow tied width",
      "-e[1]",
      "e[1]"
    ],
    [
      "allow tied height",
      "i = bisect_left(tails, h)",
      "i = __import__('bisect').bisect_right(tails, h)"
    ]
  ],
  "interleaving-strings": [
    [
      "allow trailing text",
      "!= len(target)",
      "> len(target)"
    ],
    [
      "drop second source",
      "left or above",
      "above"
    ]
  ],
  "palindrome-partitioning-ii": [
    [
      "count pieces",
      "cuts = [-1]",
      "cuts = [0]"
    ],
    [
      "ignore even pairs",
      "j-i < 2",
      "j-i < 1"
    ]
  ]
};
