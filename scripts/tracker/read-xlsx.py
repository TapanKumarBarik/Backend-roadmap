"""Reads a workbook's sheets into lists of rows with the standard library only (zipfile + xml). Used by import-python-to-ai.py."""
import re
import xml.etree.ElementTree as ET
import zipfile

NS = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', 'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'}


def col_index(ref):
    letters = re.match(r'[A-Z]+', ref).group(0)
    n = 0
    for ch in letters:
        n = n * 26 + ord(ch) - 64
    return n - 1


def read_workbook(path):
    """Returns {sheet name: [row, ...]} where a row is a list of cell strings ('' when empty)."""
    z = zipfile.ZipFile(path)
    shared = []
    if 'xl/sharedStrings.xml' in z.namelist():
        root = ET.fromstring(z.read('xl/sharedStrings.xml'))
        for si in root.findall('m:si', NS):
            shared.append(''.join(t.text or '' for t in si.iter('{%s}t' % NS['m'])))
    wb = ET.fromstring(z.read('xl/workbook.xml'))
    rels = ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))
    target = {r.get('Id'): r.get('Target') for r in rels}
    out = {}
    for sheet in wb.find('m:sheets', NS):
        rid = sheet.get('{%s}id' % NS['r'])
        name = sheet.get('name')
        t = target[rid].lstrip('/')
        part = t if t.startswith('xl/') else 'xl/' + t
        root = ET.fromstring(z.read(part))
        rows = []
        for row in root.iter('{%s}row' % NS['m']):
            cells = {}
            for c in row.findall('m:c', NS):
                kind = c.get('t')
                v = c.find('m:v', NS)
                if kind == 's' and v is not None:
                    text = shared[int(v.text)]
                elif kind == 'inlineStr':
                    text = ''.join(x.text or '' for x in c.iter('{%s}t' % NS['m']))
                else:
                    text = v.text if v is not None and v.text is not None else ''
                cells[col_index(c.get('r'))] = text
            if cells:
                rows.append([cells.get(i, '') for i in range(max(cells) + 1)])
        out[name] = rows
    return out
