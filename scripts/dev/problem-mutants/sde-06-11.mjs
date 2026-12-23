export default {
  "distribute-candy": [
    [
      "force equal ratings",
      "ratings[i] > ratings[i-1]",
      "ratings[i] >= ratings[i-1]"
    ],
    [
      "ignore left bound",
      "max(gifts[i], gifts[i+1]+1)",
      "gifts[i+1]+1"
    ]
  ],
  "finish-maximum-jobs": [
    [
      "reject touching",
      "start >= end",
      "start > end"
    ],
    [
      "earliest start",
      "job[1]",
      "job[0]"
    ]
  ],
  "flipkart-s-challenge-in-effective-inventory-management": [
    [
      "extra slot",
      "len(kept) > deadline",
      "len(kept) > deadline+1"
    ],
    [
      "evict most",
      "kept, profit",
      "kept, -profit"
    ]
  ],
  "assign-mice-to-holes": [
    [
      "keep hole order",
      "sorted(holes)",
      "holes"
    ],
    [
      "sum instead",
      "max(times, default=0)",
      "sum(times)"
    ]
  ],
  "seats": [
    [
      "forget spacing",
      "i-j",
      "i"
    ],
    [
      "force leftmost",
      "len(offsets)//2",
      "0"
    ]
  ],
  "another-coin-problem": [
    [
      "count denominations",
      "count += digit",
      "count += 1"
    ],
    [
      "wrong base",
      "amount, 5",
      "amount, 4"
    ]
  ],
  "the-ship-company": [
    [
      "keep sold out",
      "if price > 1:",
      "if price >= 1:"
    ],
    [
      "swap results",
      "sell(-1), sell(1)",
      "sell(1), sell(-1)"
    ]
  ],
  "binary-strings": [
    [
      "reject final window",
      "i+b > len(bits)",
      "i+b >= len(bits)"
    ],
    [
      "forget expiry",
      "parity ^= ends[i]",
      "parity ^= 0"
    ]
  ]
};
