export default {
  "regular-expression-match": [
    [
      "star must consume",
      "dp[j-1] or above",
      "above"
    ],
    [
      "question mark literal",
      "p in ('?', ch)",
      "p == ch"
    ]
  ],
  "count-target-subsequences": [
    [
      "reuse source",
      "range(len(target), 0, -1)",
      "range(1, len(target)+1)"
    ],
    [
      "forget skips",
      "ways[j] +=",
      "ways[j] ="
    ]
  ],
  "repeating-subsequence": [
    [
      "allow same index",
      "i != j and ",
      "True and "
    ],
    [
      "length one",
      ">= 2",
      ">= 1"
    ]
  ]
};
