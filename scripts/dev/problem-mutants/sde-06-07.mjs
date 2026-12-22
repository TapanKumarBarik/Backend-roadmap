export default {
  "spelling-checker": [
    [
      "accept every prefix",
      "out.append('#' in p)",
      "out.append(True)"
    ],
    [
      "lose end marker",
      "p['#'] = True",
      "pass"
    ]
  ],
  "auto-complete": [
    [
      "wrong weight order",
      "-e[1]",
      "e[1]"
    ],
    [
      "off by one",
      "len(best) < k",
      "len(best) <= k"
    ]
  ],
  "shortest-unique-prefix": [
    [
      "premature cut",
      "word[:i]",
      "word[:i-1]"
    ],
    [
      "invent answer",
      "out.append(None)",
      "out.append(word)"
    ]
  ],
  "contact-finder": [
    [
      "erase duplicates",
      "p.get('#', 0) + 1",
      "1"
    ],
    [
      "lose empty prefix",
      "in '^' + text:\n                p = p.setdefault",
      "in text:\n                p = p.setdefault"
    ]
  ],
  "modified-search": [
    [
      "allow zero edits",
      "return used and '#' in p",
      "return '#' in p"
    ],
    [
      "accept prefixes",
      "return used and '#' in p",
      "return used"
    ]
  ]
};
