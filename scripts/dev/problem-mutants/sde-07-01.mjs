export default {
  "fibonacci-number": [
    [
      "wrong origin",
      "0, 1",
      "1, 1"
    ],
    [
      "one extra step",
      "return a",
      "return b"
    ]
  ],
  "stairs": [
    [
      "lose empty path",
      "1, 1",
      "0, 1"
    ],
    [
      "off by one",
      "range(n)",
      "range(n+1)"
    ]
  ],
  "dice-throw": [
    [
      "omit six",
      "min(s, 6)",
      "min(s, 5)"
    ],
    [
      "no modulus",
      " % 1_000_000_007",
      " + 0"
    ]
  ],
  "let-s-party": [
    [
      "pair order",
      "i-1",
      "i"
    ],
    [
      "forget modulus",
      " % 10003",
      " + 0"
    ]
  ],
  "minimum-number-of-squares": [
    [
      "largest square only",
      "min(dp[s-k*k] for k in range(1, isqrt(s)+1))",
      "dp[s-isqrt(s)**2]"
    ],
    [
      "extra base",
      "dp = [0]",
      "dp = [1]"
    ]
  ],
  "max-sum-without-adjacent-elements": [
    [
      "allow neighbors",
      "prev2 + max",
      "prev + max"
    ],
    [
      "ignore lower row",
      "max(x, y)",
      "x"
    ]
  ],
  "ways-to-decode": [
    [
      "accept leading zero",
      "'10' <=",
      "'00' <="
    ],
    [
      "exclude 26",
      "<= '26'",
      "< '26'"
    ]
  ],
  "ways-to-have-fun": [
    [
      "ban repeated rest",
      ", (game+film+rest) % mod",
      ", (game+film) % mod"
    ],
    [
      "allow repeated game",
      "(film+rest) % mod",
      "(film+rest+game) % mod"
    ]
  ]
};
