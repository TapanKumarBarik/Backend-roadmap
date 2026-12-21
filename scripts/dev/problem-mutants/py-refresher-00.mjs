// Mutants for the Python Refresher, lesson 00 problems (scripts/dev/problem-sources/py-refresher-00-running-python.py).
export default {
  'seconds-to-clock': [
    ['minutes forget the hours', '(total % 3600) // 60', 'total // 60'],
    ['minutes not zero padded', '{minutes:02d}', '{minutes}'],
    ['seconds not zero padded', '{seconds:02d}', '{seconds}'],
    ['hours wrap at 24', 'hours = total // 3600', 'hours = (total // 3600) % 24'],
    ['seconds are the whole remainder of an hour', 'seconds = total % 60', 'seconds = total % 3600'],
    ['an hour of 3000 seconds', 'total // 3600', 'total // 3000'],
  ],
  'format-cents': [
    ['no thousands separator', '{dollars:,}', '{dollars}'],
    ['cents not padded', '{rest:02d}', '{rest}'],
    ['the sign is lost', 'sign = "-" if cents < 0 else ""', 'sign = ""'],
    ['the sign after the dollar', 'f"{sign}${dollars:,}', 'f"${sign}{dollars:,}'],
    ['the size is not used', 'divmod(abs(cents), 100)', 'divmod(cents, 100)'],
    ['the wrong base', 'divmod(abs(cents), 100)', 'divmod(abs(cents), 1000)'],
  ],
  'split-the-bill': [
    ['the extra goes to the last people', 'if i < extra', 'if i >= people - extra'],
    ['the extra is dropped', 'each + 1 if i < extra else each', 'each'],
    ['one extra too many', 'if i < extra', 'if i <= extra'],
    ['float share', 'divmod(cents, people)', '(round(cents / people), cents % people)'],
    ['the remainder is lost', 'each + 1 if i < extra else each for i in range(people)', 'each + 1 if i < extra - 1 else each for i in range(people)'],
  ],
};
