// Mutants for the Python Refresher, lesson 02 problems (scripts/dev/problem-sources/py-refresher-02-lists.py).
export default {
  'second-largest-distinct': [
    ['repeats are not removed', 'sorted(set(values), reverse=True)', 'sorted(values, reverse=True)'],
    ['sorted smallest first', 'reverse=True', 'reverse=False'],
    ['the largest is returned', 'return distinct[1]', 'return distinct[0]'],
    ['one different value is enough', 'len(distinct) < 2', 'len(distinct) < 1'],
    ['the list is sorted in place', 'distinct = sorted(set(values), reverse=True)', 'values.sort(reverse=True)\n    distinct = sorted(set(values), reverse=True)'],
    ['two different values are not enough', 'len(distinct) < 2', 'len(distinct) < 3'],
  ],
  'keep-first-appearance': [
    ['the order is lost', 'return result', 'return sorted(result, key=str)'],
    ['a repeat is added', 'if item not in seen:', 'if True:'],
    ['seen is never filled', 'seen.add(item)', 'pass'],
    ['the last appearance is kept', 'result.append(item)', 'result.insert(0, item)'],
    ['the input is returned', 'return result', 'return items'],
    ['everything is compared by text', 'if item not in seen:', 'if str(item) not in seen:'],
  ],
  'rotate-a-list': [
    ['k is not brought into range', 'k = k % len(items)', 'k = k'],
    ['rotated to the right', 'return items[k:] + items[:k]', 'return items[-k:] + items[:-k]'],
    ['the slices are in the wrong order', 'return items[k:] + items[:k]', 'return items[:k] + items[k:]'],
    ['empty list fails', 'if not items:\n        return []\n', ''],
    ['the same list is returned for k 0', 'return items[k:] + items[:k]', 'return items if k == 0 else items[k:] + items[:k]'],
    ['k is cut instead of wrapped', 'k = k % len(items)', 'k = min(k, len(items))'],
  ],
};
