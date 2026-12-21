// Mutants for the Python Refresher, lesson 07 problems (scripts/dev/problem-sources/py-refresher-07-errors.py).
export default {
  'to-int-or-default': [
    ['floats are cut', 'return int(value) if value == int(value) else default', 'return int(value)'],
    ['None is not caught', 'except (ValueError, TypeError):', 'except ValueError:'],
    ['bad text is not caught', 'except (ValueError, TypeError):', 'except TypeError:'],
    ['the default is ignored', '        return default\n', '        return 0\n'],
    ['everything is caught and None returned', 'return default\n', 'return None\n'],
    ['floats are all bad', 'return int(value) if value == int(value) else default', 'return default'],
  ],
  'sum-valid-numbers': [
    ['the loop stops at the first bad item', 'skipped.append(item)', 'skipped.append(item)\n            break'],
    ['None is not caught', 'except (ValueError, TypeError):', 'except ValueError:'],
    ['text is not caught', 'except (ValueError, TypeError):', 'except TypeError:'],
    ['the skipped items are made into text', 'skipped.append(item)', 'skipped.append(str(item))'],
    ['bad items are added as zero and not reported', 'skipped.append(item)', 'total += 0'],
    ['the order is reversed', 'return total, skipped', 'return total, skipped[::-1]'],
    ['the total is not returned', 'return total, skipped', 'return len(skipped), skipped'],
  ],
  'load-scores': [
    ['line numbers start at 0', 'start=1', 'start=0'],
    ['blank lines are bad', '        if not line.strip():\n            continue\n', ''],
    ['blank lines are not counted', 'enumerate(text.splitlines(), start=1)', 'enumerate([l for l in text.splitlines() if l.strip()], start=1)'],
    ['more than one comma is accepted', 'if len(parts) != 2:', 'if len(parts) < 2:'],
    ['a non-number is not reported', '        except ValueError:\n            bad_lines.append(number)\n            continue', '        except ValueError:\n            continue'],
    ['an empty name is accepted', '        if not name:\n            bad_lines.append(number)\n            continue\n', ''],
    ['the first score is kept', 'scores[name] = score', 'scores.setdefault(name, score)'],
    ['names are not stripped', 'name = parts[0].strip()', 'name = parts[0]'],
    ['the score is kept as text', 'score = int(parts[1])', 'score = parts[1].strip()'],
  ],
};
