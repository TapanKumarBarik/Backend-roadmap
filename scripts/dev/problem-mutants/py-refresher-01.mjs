// Mutants for the Python Refresher, lesson 01 problems (scripts/dev/problem-sources/py-refresher-01-strings.py).
export default {
  'tidy-a-name': [
    ['title() is used', 'word[0].upper() + word[1:].lower()', 'word.title()'],
    ['the rest of the word is not lowered', 'word[1:].lower()', 'word[1:]'],
    ['split on one space', 'raw.split()', 'raw.split(" ")'],
    ['joined with two spaces', '" ".join(', '"  ".join('],
    ['the first letter is not capitalised', 'word[0].upper()', 'word[0]'],
    ['the first letter is dropped', 'word[1:].lower()', 'word[2:].lower()'],
  ],
  'mask-card-number': [
    ['the digits are counted as characters', 'digits = sum(1 for ch in card if ch.isdigit())', 'digits = len(card)'],
    ['three digits kept', 'digits - 4', 'digits - 3'],
    ['five digits kept', 'digits - 4', 'digits - 5'],
    ['separators are masked too', 'out.append(ch)\n    return', 'out.append("*")\n    return'],
    ['separators dropped', '        else:\n            out.append(ch)', '        else:\n            pass'],
    ['kept digits are masked and the others kept', 'ch if seen >= keep_from else "*"', '"*" if seen >= keep_from else ch'],
  ],
  'receipt-row': [
    ['name not cut', 'item[:10]', 'item'],
    ['name cut to nine', 'item[:10]', 'item[:9]'],
    ['name right aligned', '{item[:10]:<10}', '{item[:10]:>10}'],
    ['price not right aligned', '{price:>8.2f}', '{price:<8.2f}'],
    ['one decimal', '>8.2f', '>8.1f'],
    ['quantity left aligned', '{qty:>4}', '{qty:<4}'],
    ['price width 9', '>8.2f', '>9.2f'],
  ],
};
