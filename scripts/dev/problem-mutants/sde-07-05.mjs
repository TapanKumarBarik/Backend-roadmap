export default {
  "cutting-a-rod": [
    [
      "price of whole only",
      "return best[-1]",
      "return prices[-1] if prices else 0"
    ],
    [
      "skip first piece",
      "prices[k-1]+best[length-k]",
      "best[length-k]"
    ]
  ],
  "coin-sum-infinite": [
    [
      "single use",
      "range(c, amount+1)",
      "range(amount, c-1, -1)"
    ],
    [
      "wrong modulus",
      "1_000_007",
      "1_000_000_007"
    ]
  ],
  "0-1-knapsack-ii": [
    [
      "reuse item",
      "range(total, v-1, -1)",
      "range(v,total+1)"
    ],
    [
      "strict capacity",
      "<= capacity",
      "< capacity"
    ]
  ],
  "flip-array": [
    [
      "reuse an item",
      "range(limit, x-1, -1)",
      "range(x, limit+1)"
    ],
    [
      "ignore tie",
      "min(count[s], count[s-x]+1)",
      "count[s] if count[s] != inf else count[s-x]+1"
    ]
  ],
  "intersecting-chords-in-a-circle": [
    [
      "forget empty case",
      "ways = [1]",
      "ways = [0]"
    ],
    [
      "add sides",
      "ways[k]*ways[p-1-k]",
      "ways[k]+ways[p-1-k]"
    ]
  ]
};
