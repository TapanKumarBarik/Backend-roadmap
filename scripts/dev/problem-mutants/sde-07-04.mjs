export default {
  "unbounded-knapsack": [
    [
      "one copy",
      "range(w, capacity+1)",
      "range(capacity, w-1, -1)"
    ],
    [
      "require spare room",
      "range(w, capacity+1)",
      "range(w, capacity)"
    ]
  ],
  "buying-candies": [
    [
      "ignore count",
      "n*s",
      "s"
    ],
    [
      "one packet",
      "range(p, budget+1)",
      "range(budget, p-1, -1)"
    ]
  ],
  "tushar-s-birthday-party": [
    [
      "share dishes",
      "sum(dp[t] for t in needs)",
      "max((dp[t] for t in needs), default=0)"
    ],
    [
      "make unreachable free",
      "[inf]*",
      "[0]*"
    ]
  ],
  "ways-to-send-the-signal": [
    [
      "allow double one",
      "% mod, zero",
      "% mod, zero+one"
    ],
    [
      "count one ending",
      "return (zero+one) % mod",
      "return zero"
    ]
  ]
};
