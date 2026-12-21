// Mutants for the Python Refresher, lesson 03 problems (scripts/dev/problem-sources/py-refresher-03-dicts.py).
export default {
  'word-frequencies': [
    ['case is not ignored', 'text.lower().split()', 'text.split()'],
    ['punctuation is not stripped', 'piece.strip(".,!?;:\\"\'")', 'piece'],
    ['punctuation is stripped from the middle too', 'piece.strip(".,!?;:\\"\'")', 'piece.replace("\'", "").strip(".,!?;:\\"")'],
    ['empty words are counted', 'if word:', 'if True:'],
    ['counts start at 1 again', 'counts.get(word, 0) + 1', '1'],
    ['counts start at 1', 'counts.get(word, 0) + 1', 'counts.get(word, 1) + 1'],
    ['split on a single space', 'text.lower().split()', 'text.lower().split(" ")'],
    ['the quote is not stripped', '.,!?;:\\"\'', '.,!?;:'],
  ],
  'group-words-by-length': [
    ['no list is made for a new length', 'if n not in groups:', 'if False:'],
    ['the list is replaced every time', 'groups[n] = []\n        groups[n].append(word)', 'groups[n] = [word]'],
    ['repeats are dropped', 'groups[n].append(word)', 'if word not in groups[n]:\n            groups[n].append(word)'],
    ['the lists are sorted', 'return groups', 'return {k: sorted(v) for k, v in groups.items()}'],
    ['the keys are sorted', 'return groups', 'return dict(sorted(groups.items()))'],
    ['the dictionary is shared between calls', 'groups = {}', 'groups = SHARED'],
  ],
  'merge-shopping-lists': [
    ['the first list is changed', 'total = dict(first)', 'total = first'],
    ['the quantities are replaced, not added', 'total.get(item, 0) + quantity', 'quantity'],
    ['a new item starts at one', 'total.get(item, 0) + quantity', 'total.get(item, 1) + quantity'],
    ['the second list is left out', 'for item, quantity in second.items():', 'for item, quantity in {}.items():'],
    ['the first list is left out', 'total = dict(first)', 'total = {}'],
    ['the larger quantity wins', 'total.get(item, 0) + quantity', 'max(total.get(item, 0), quantity)'],
  ],
};
