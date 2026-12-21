// Mutants for the Python Refresher, lesson 08 problems (scripts/dev/problem-sources/py-refresher-08-capstone.py).
export default {
  'parse-amount-to-cents': [
    ['one digit after the point is units of cents', 'fraction.ljust(2, "0")', 'fraction.rjust(2, "0")'],
    ['three digits are accepted', 'len(fraction) > 2', 'len(fraction) > 3'],
    ['zero is accepted', 'if not 0 < cents < 100_000_000:', 'if not 0 <= cents < 100_000_000:'],
    ['the upper limit is accepted', 'if not 0 < cents < 100_000_000:', 'if not 0 < cents <= 100_000_000:'],
    ['a trailing point is accepted', ' or (point and not fraction)', ''],
    ['spaces are not trimmed', 'text = text.strip()', 'text = text'],
    ['no upper limit', 'cents < 100_000_000', 'cents < 10 ** 30'],
    ['int cut of a float', 'cents = int(whole or "0") * 100 + int(fraction.ljust(2, "0") or "0")', 'cents = int(float(text) * 100)'],
  ],
  'spending-by-month': [
    ['the months are in given order', 'return dict(sorted(totals.items()))', 'return totals'],
    ['the day is part of the key', 'expense["date"][:7]', 'expense["date"][:10]'],
    ['the year is dropped', 'expense["date"][:7]', 'expense["date"][5:7]'],
    ['the cents are replaced, not added', 'totals.get(month, 0) + expense["cents"]', 'expense["cents"]'],
    ['the input is sorted in place', 'totals = {}', 'expenses.sort(key=lambda e: e["date"])\n    totals = {}'],
    ['the first expense is skipped', 'for expense in expenses:', 'for expense in expenses[1:]:'],
  ],
  'over-budget-categories': [
    ['exactly the limit is reported', 'if spent.get(category, 0) > limit:', 'if spent.get(category, 0) >= limit:'],
    ['the amount under is reported', 'spent[category] - limit', 'limit - spent[category]'],
    ['the whole spending is reported', 'spent[category] - limit', 'spent[category]'],
    ['categories without a budget are looped', 'for category, limit in budgets.items():', 'for category, limit in {**budgets, **{c: 0 for c in spent}}.items():'],
    ['spending is replaced, not added', 'spent.get(category, 0) + expense["cents"]', 'expense["cents"]'],
    ['no spending is an error', 'spent.get(category, 0) > limit', 'spent[category] > limit'],
  ],
};
