// Mutants for the Python Refresher, lesson 05 problems (scripts/dev/problem-sources/py-refresher-05-functions.py).
export default {
  'clamp-value': [
    ['nothing is returned', '    return value', '    print(value)'],
    ['low is returned for a high value', '        return high', '        return low'],
    ['the low limit is ignored', 'if value < low:', 'if False:'],
    ['the high limit is ignored', 'if value > high:', 'if False:'],
    ['no error for impossible limits', 'if low > high:', 'if False:'],
    ['the wrong error', 'raise ValueError', 'raise TypeError'],
    ['an impossible range of one value fails', 'if low > high:', 'if low >= high:'],
  ],
  'fresh-tag-list': [
    ['the default list is shared', 'def add_tag(tag, tags=None):\n    if tags is None:\n        tags = []', 'def add_tag(tag, tags=[]):\n    if tags is None:\n        tags = []'],
    ['an empty list from the caller is replaced', 'if tags is None:', 'if not tags:'],
    ['the tag is not added', 'tags.append(tag)', 'pass'],
    ['a new list is returned', 'return tags', 'return list(tags)'],
    ['a copy is filled instead of the callers list', 'tags.append(tag)', 'tags = tags + [tag]'],
    ['the list is not returned', 'return tags', 'return None'],
  ],
  'make-counter': [
    ['the first value is start + step', 'value = start - step', 'value = start'],
    ['the step is ignored', 'value += step', 'value += 1'],
    ['no nonlocal', '        nonlocal value\n', ''],
    ['the counters share a value', 'value = start - step', 'value = SHARED'],
    ['the new value is returned before it is added', 'value += step\n        return value', 'old = value\n        value += step\n        return old'],
    ['the start is ignored', 'value = start - step', 'value = -step'],
    ['the function is called', 'return next_value', 'return next_value()'],
  ],
};
