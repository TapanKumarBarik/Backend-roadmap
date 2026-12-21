"""One-off import: the "Python to AI" workbook -> the `pa` sheet of content/tracker/items.json.

    python scripts/tracker/import-python-to-ai.py "C:\\Users\\you\\Downloads\\PythonToAI.xlsx"

Only the structure and the task titles are taken: the subject of each tab (a phase), the topic and the concept, the task and its level. The workbook's own
"Theory question" column and its progress columns are left out. A row's id is PA- and the workbook's own task number (PA-0001 ... PA-1215), which never changes,
because a reader's progress is saved under it. Running it again replaces the `pa` sheet and leaves the other sheets as they are.
Reads the workbook with the standard library (read-xlsx.py beside it); no extra package is needed.
"""
import importlib.util
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ITEMS = os.path.join(HERE, '..', '..', 'content', 'tracker', 'items.json')

spec = importlib.util.spec_from_file_location('read_xlsx', os.path.join(HERE, 'read-xlsx.py'))
read_xlsx = importlib.util.module_from_spec(spec)
spec.loader.exec_module(read_xlsx)

# The workbook grades each task Foundation, Applied or Advanced (a concept has one of each: step A, step B, and the practice task); the tracker's levels are these.
LEVEL = {'Foundation': 'Beginner', 'Applied': 'Intermediate', 'Advanced': 'Advanced'}
# The areas the 32 subjects are grouped under in the tracker's side list: (name, first subject, last subject).
AREAS = [('Python foundations', 1, 3), ('Engineering', 4, 7), ('Maths', 8, 10), ('Data science', 11, 14), ('Machine learning', 15, 18),
         ('Deep learning', 19, 23), ('LLMs and agents', 24, 28), ('Production and interviews', 29, 32)]
SUBJECT = re.compile(r'^(\d{2}) (.+)$')


def clean(text):
    return re.sub(r'\s+', ' ', text or '').strip()


def main(path):
    book = read_xlsx.read_workbook(path)
    subjects = sorted((m.group(1), m.group(2), name) for name in book if (m := SUBJECT.match(name)) and m.group(1) not in ('00', '33'))
    phases, rows = [], []
    for number, title, name in subjects:
        phase = len(phases)
        phases.append(f'S{int(number)}: {title}')
        for r in book[name][1:]:
            if not r or not r[0]:
                continue
            r = r + [''] * (12 - len(r))
            task = int(float(r[0]))
            level = LEVEL.get(clean(r[10]))
            if not level or not clean(r[2]):
                sys.exit(f'{name}: task {task} has no usable level or title: {r}')
            rows.append({'i': f'PA-{task:04d}', 'ph': phase, 't': clean(r[9]), 'st': clean(r[1]), 'n': clean(r[2]), 'df': level})
    ids = [row['i'] for row in rows]
    if len(set(ids)) != len(ids):
        sys.exit('a task number is used twice')
    rows.sort(key=lambda row: row['i'])
    with open(ITEMS, encoding='utf-8') as f:
        items = json.load(f)
    areas = [{'n': name, 'from': first - 1, 'to': last - 1} for name, first, last in AREAS]
    if areas[-1]['to'] != len(phases) - 1:
        sys.exit('the areas do not cover every subject')
    items['pa'] = {'phases': phases, 'areas': areas, 'rows': rows}
    with open(ITEMS, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(items, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(f'{len(phases)} subjects, {len(rows)} tasks')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
