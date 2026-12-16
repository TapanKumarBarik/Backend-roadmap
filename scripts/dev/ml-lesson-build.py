"""Fill a lesson template: @@CODE:file@@ becomes the file's text and @@OUT:file@@ the captured output, so every code block and every
"observed output" in the lesson is text from a file that was run.

usage: python build.py <dir containing template.md and the files> <target README.md>
"""
import os
import re
import sys

folder, target = sys.argv[1], sys.argv[2]
text = open(os.path.join(folder, 'template.md'), encoding='utf-8', newline='').read().replace('\r\n', '\n')


def read(name):
    return open(os.path.join(folder, name), encoding='utf-8', newline='').read().replace('\r\n', '\n').rstrip('\n')


filled = re.sub(r'@@(?:CODE|OUT):([\w.\-]+)@@', lambda m: read(m.group(1)), text)
left = re.findall(r'@@[A-Z]+:[^@]+@@', filled)
if left:
    raise SystemExit('unfilled: ' + ', '.join(left))
with open(target, 'w', encoding='utf-8', newline='\n') as f:
    f.write(filled)
print('wrote', target, len(filled), 'characters')
