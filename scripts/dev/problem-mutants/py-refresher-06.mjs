// Mutants for the Python Refresher, lesson 06 problems (scripts/dev/problem-sources/py-refresher-06-names.py).
export default {
  'independent-settings': [
    ['a shallow copy', 'copy.deepcopy(defaults)', 'defaults.copy()'],
    ['no copy at all', 'copy.deepcopy(defaults)', 'defaults'],
    ['a list copy that is one level deep', 'copy.deepcopy(defaults)', '{k: (v.copy() if isinstance(v, (list, dict)) else v) for k, v in defaults.items()}'],
    ['the changes are ignored', 'settings.update(changes)', 'pass'],
    ['the changes go to the defaults', 'settings.update(changes)', 'defaults.update(changes)\n    settings.update(changes)'],
    ['the defaults are returned', 'return settings', 'return defaults'],
  ],
  'top-scores': [
    ['the caller list is sorted', 'return sorted(scores, reverse=True)[:n]', 'scores.sort(reverse=True)\n    return scores[:n]'],
    ['smallest first', 'reverse=True', 'reverse=False'],
    ['one too many', '[:n]', '[:n + 1]'],
    ['one too few', '[:n]', '[:n - 1]'],
    ['repeats are dropped', 'sorted(scores, reverse=True)', 'sorted(set(scores), reverse=True)'],
    ['the sorted list itself is returned and the first n are cut from the end', '[:n]', '[-n:]'],
  ],
  'count-distinct-objects': [
    ['equal objects are merged', '{id(item) for item in items}', '{repr(item) for item in items}'],
    ['every argument counts', '{id(item) for item in items}', '[id(item) for item in items]'],
    ['the type is counted', '{id(item) for item in items}', '{type(item) for item in items}'],
    ['one is left out', 'for item in items}', 'for item in items[1:]}'],
    ['the length is always one', 'return len(', 'return 1 if items else 0 and len('],
    ['the objects themselves go in a set', '{id(item) for item in items}', '{str(item) for item in items}'],
  ],
};
