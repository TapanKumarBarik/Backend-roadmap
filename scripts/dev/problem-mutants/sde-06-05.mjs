export default {
  "node-distance-c-in-binary-tree": [
    [
      "no upward step",
      "p.right, parent[p]",
      "p.right, None"
    ],
    [
      "extra layer",
      "range(c)",
      "range(c+1)"
    ]
  ],
  "max-sum-path-in-binary-tree": [
    [
      "allow empty path",
      "best = root.val",
      "best = 0"
    ],
    [
      "propagate fork",
      "max(left, right)",
      "(left + right)"
    ]
  ],
  "boundary-traversal-of-binary-tree": [
    [
      "right direction",
      "right[::-1]",
      "right"
    ],
    [
      "lose fallback",
      "p.left or p.right",
      "p.left"
    ]
  ]
};
