export default {
  "maximum-xor": [
    [
      "drop high bit",
      "score |= 1 << shift",
      "score |= (1 << shift) & 32767"
    ],
    [
      "only first partner",
      "put(nums[i], i)",
      "pass"
    ]
  ],
  "maximum-xor-subarray": [
    [
      "keep oldest prefix",
      "p['index'] = idx",
      "p.setdefault('index', idx)"
    ],
    [
      "prefer later tie",
      "-start)",
      "start)"
    ]
  ],
  "map-sum-pairs": [
    [
      "ignore old value",
      "args[0] - old.get(key, 0)",
      "args[0]"
    ],
    [
      "ignore negative change",
      " + delta",
      " + abs(delta)"
    ]
  ],
  "valid-phone-directory": [
    [
      "miss shorter first",
      "if '#' in p:",
      "if False:"
    ],
    [
      "miss longer first",
      "if p:",
      "if '#' in p:"
    ]
  ]
};
