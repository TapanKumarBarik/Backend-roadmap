# PDFs, Tables and Complex Documents

> **Difficulty**: Intermediate | **Estimated Time**: 80m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of PDFs:** **Never trust an extractor's output until you have checked it against the page.** A PDF stores where each piece of text is drawn, not what a paragraph, a column or a table is, so every extractor reconstructs reading order and structure by a guess, and the guesses differ. Check by phrase (does a sentence from the page appear intact in the extracted text?), check by count (does a table have all its rows?), check by page (does any page extract as nothing?), and keep the guess that passes your checks.

---

After this lesson you can explain why a PDF is a drawing of text and not a text document, show on three constructed PDFs how three extractors differ on two-column pages, drawing order, a table and a scanned page, repair reading order and repeated headers and footers, turn a table into rows that each carry their own column names and caption, detect a page with no text layer, and write the fidelity checks that tell you which extractor to use for your documents. The lesson also reports a result that goes against the usual story: on a three-page file with ten chunks, the repaired text did not retrieve better than the plain text, and the section explains what the retrieval test can and cannot show.

## 1. The question this lesson answers

Lesson 03 loaded formats that carry structure: HTML has headings and a `main`, Markdown has `#`, Word has styles. A PDF is the format teams reach for to publish a finished page, and what it keeps is the appearance of the page: glyphs at positions, lines and rectangles, and maybe images. The question is: **how do you get from a drawing of a page to the text a reader would read, in the order a reader would read it, with tables and headers handled, and how do you know whether you succeeded?**

The last half of that question matters most. A bad PDF extraction does not raise an error. It produces text, the text goes into chunks and embeddings, and the retrieval metrics show a small, unexplained drop. Two bugs account for most of the pain: text in the wrong order (columns merged, a sentence cut by the neighbouring column) and text that is missing altogether (a scanned page has no characters to extract). This lesson gives a small test for each.

---

## 2. Visual Mental Models: A Page Is a Drawing

### What the extractor sees and what it has to guess

```mermaid
flowchart TD
    P["PDF page: text drawn at positions, lines, images"] -- "extractor reads the text layer" --> R["Runs of characters with coordinates"]
    R -- "guess: group into lines, blocks, columns" --> O["Reading order"]
    R -- "guess: ruled grid or aligned words" --> T["Tables as rows and cells"]
    P -- "no text layer: image only" --> N["Nothing to read: needs OCR"]
    O --> X["Text for the chunker"]
    T --> X
```

Everything in the middle is a guess, and there are two kinds of guess. One uses the order the file was written in (the order the drawing commands appear), which is right when the producer wrote the columns one after the other and wrong when it did not. The other uses the positions on the page, which is right when the text is laid out in simple rows and wrong when two columns share the same rows. A page with no text layer, a scan, offers neither: the extractor returns an empty string and an OCR step has to read the pixels.

### Per-page triage

```mermaid
flowchart TD
    A["For each page"] --> B{"Any characters in the text layer?"}
    B -- "none" --> C["Image-only page: OCR needed, or report it"]
    B -- "some" --> D{"Passes the phrase and count checks?"}
    D -- "yes" --> E["Use the text and the repairs"]
    D -- "no" --> F["Try another extractor, or a layout model"]
```

The triage is per page, not per file: one handbook can contain digital pages, a scanned exhibit and a table the first extractor reads wrongly. Deciding per file means the scanned page is silently lost or the whole file goes through the slow path.

---

## 3. Worked Example: One Column Gutter, One Mixed-Up Sentence

> [!NOTE]
> **A constructed scenario, not a real incident.** The page, the sentences and the counts are made up to show the mechanism. Step 1 and Step 2 of Section 5 run real extractors on real PDF files, constructed for this lesson.

**Setup.** A page has two columns. Each column has three lines at the same heights. The left column reads "Refund policy / A customer may ask for a refund / within 14 days of the first payment." and the right column reads "Service levels / Uptime below 99.0 percent / earns a 25 percent credit."

**Reading by rows.** An extractor that groups text by height finds three rows, each with a left piece and a right piece, and reads across: "Refund policy Service levels", then "A customer may ask for a refund Uptime below 99.0 percent", then "within 14 days of the first payment. earns a 25 percent credit." Every word is present and no sentence survives: "refund Uptime below" is read across the gutter, and the refund window of "14 days" is now in a line with "earns a 25 percent credit". A question about the refund window retrieves a chunk that mentions a 25 percent credit, and a language model reading that chunk can be wrong in a way that looks right.

**Reading by columns.** Assign each piece to a column by its horizontal position, then read each column from top to bottom: "Refund policy / A customer may ask for a refund / within 14 days of the first payment. / Service levels / ..." The sentences are intact.

**The part that is easy to get wrong.** Neither rule is safe alone. If the producer wrote the right column first, reading by stream order gives the right column first: the sentences are intact and the order is wrong, which is less harmful but still a change of meaning for text that depends on order. A page with a full-width title above two columns needs the title first and then the columns; a rule that splits at one x value puts the title in the left column. This is why the lesson tests by phrase and does not claim a universal rule.

**What goes wrong, and the fix.** A team picks an extractor on one file that happens to be well-behaved, and the first two-column file shows interleaved sentences. The fix is to test each extractor on a handful of representative pages with a phrase list taken from the page itself (Step 3), and to choose per source, not per library.

---

## 4. Runnable Python Example: Repairs with the Standard Library

Both programs use only the standard library, so the Run button works. They work on the output of an extractor (boxes with positions, rows with holes), which Section 5 produces from real files.

### Program 1: reading order, repeated lines, and a table as sentences

```python
# Three repairs for PDF text, with the standard library: reading order of two columns,
# repeated headers and footers, and a table turned into sentences that carry their own headers.
from collections import Counter

# 1. Text boxes as a PDF gives them: (x, y from the top, text). Two columns on a 600-point page.
boxes = [(50, 100, "Refund policy"), (320, 100, "Service levels"),
         (50, 120, "A customer may ask for a refund"), (320, 120, "Uptime below 99.0 percent"),
         (50, 140, "within 14 days of the first payment."), (320, 140, "earns a 25 percent credit.")]
by_row = " | ".join(t for x, y, t in sorted(boxes, key=lambda b: (b[1], b[0])))
print("read row by row   :", by_row)
def columns(boxes, gutter=300):                        # assign each box to a column by its x, then read each column top to bottom
    out = []
    for lo, hi in ((0, gutter), (gutter, 10**6)):
        col = [b for b in boxes if lo <= b[0] < hi]
        out += [t for x, y, t in sorted(col, key=lambda b: b[1])]
    return out
print("read column first :", " ".join(columns(boxes)))

# 2. Repeated lines: a line that appears on most pages is a header or footer, not content.
pages = [["Brindle Cloud - Confidential", "Refunds take 7 days.", "Page 1 of 3"],
         ["Brindle Cloud - Confidential", "Logs are kept 90 days.", "Page 2 of 3"],
         ["Brindle Cloud - Confidential", "Backups are kept 35 days.", "Page 3 of 3"]]
import re
norm = lambda l: re.sub(r"\d+", "#", l)                   # 'Page 1 of 3' and 'Page 2 of 3' become the same line
count = Counter(norm(l) for p in pages for l in set(p))
drop = {l for l, n in count.items() if n >= 0.6 * len(pages)}
print("\nlines removed as boilerplate:", sorted(drop))
print("kept:", [l for p in pages for l in p if norm(l) not in drop])

# 3. A table. Flattened, a row loses its column names; as a sentence, it keeps them.
caption = "Table 2. Early cancellation fee by plan (percent of remaining annual fee)"
header = ["Plan", "Term", "Fee"]
rows = [["SKU-ENT-2026", "12 months", "25"], ["SKU-ENT-2025", "12 months", "10"], ["SKU-PRO-2024", "monthly", "0"]]
print("\nflattened row   :", " ".join(rows[0]))
for r in rows:
    print("row as sentence :", f"{caption.split('. ', 1)[1]}: " + ", ".join(f"{h} = {v}" for h, v in zip(header, r)) + ".")
```

**Output:**

```text
read row by row   : Refund policy | Service levels | A customer may ask for a refund | Uptime below 99.0 percent | within 14 days of the first payment. | earns a 25 percent credit.
read column first : Refund policy A customer may ask for a refund within 14 days of the first payment. Service levels Uptime below 99.0 percent earns a 25 percent credit.

lines removed as boilerplate: ['Brindle Cloud - Confidential', 'Page # of #']
kept: ['Refunds take 7 days.', 'Logs are kept 90 days.', 'Backups are kept 35 days.']

flattened row   : SKU-ENT-2026 12 months 25
row as sentence : Early cancellation fee by plan (percent of remaining annual fee): Plan = SKU-ENT-2026, Term = 12 months, Fee = 25.
row as sentence : Early cancellation fee by plan (percent of remaining annual fee): Plan = SKU-ENT-2025, Term = 12 months, Fee = 10.
row as sentence : Early cancellation fee by plan (percent of remaining annual fee): Plan = SKU-PRO-2024, Term = monthly, Fee = 0.
```

The first block shows the two reading rules on the same six text boxes. Sorting by height and then by x reads across the gutter, giving "Refund policy | Service levels | A customer may ask for a refund | Uptime below 99.0 percent | ...", the interleaved text of Section 3. Assigning each box to a column by its x position and reading each column top to bottom restores the sentences. The `gutter` value of 300 is a number chosen for this page, not a constant: a real loader finds the gutter from the data (an empty vertical band that runs the height of the text) or reads it from the extractor's block boxes.

The second block removes repeated headers and footers. A line that appears on most pages is page furniture, but "Page 1 of 3" and "Page 2 of 3" are different strings, so the program replaces digits with `#` before counting. With a threshold of 60% of the pages, the running header and the page numbers are removed and the three real lines are kept. A fixed threshold fails in two directions: a heading that repeats on every page of a short document is removed, and a header that changes by chapter is kept. Hence a check on the result, which is Step 3's job.

The third block turns a table row into a sentence. Flattened to text, "SKU-ENT-2026 12 months 25" has lost what 25 is. As a sentence, `Early cancellation fee by plan (percent of remaining annual fee): Plan = SKU-ENT-2026, Term = 12 months, Fee = 25.` keeps the caption, the column names and the unit in the chunk that is embedded, so a question about the fee of that plan has something to match and an answer has something to cite.

### Program 2: merged cells, a table that continues, and a count

```python
# Tables from a PDF extractor are lists of rows with holes. Three repairs, standard library only:
# fill down blank cells from merged cells, carry the header over a page break, and check the count.
CAPTION = "Early cancellation fee by plan (percent of the remaining annual fee)"
page1 = [["Plan family", "Plan", "Term", "Fee"],
         ["Enterprise", "SKU-ENT-2026", "12 months", "25"],
         ["",           "SKU-ENT-2025", "12 months", "10"]]          # 'Enterprise' spans two rows: the extractor gives '' for the second
page2 = [["Professional", "SKU-PRO-2024", "monthly", "0"],          # the table continues on the next page WITHOUT its header
         ["",             "SKU-PRO-2023", "monthly", "0"]]

def fill_down(rows, column=0):
    last = ""
    for r in rows:
        last = r[column] or last; r[column] = last
    return rows
def sentences(header, rows):
    return [f"{CAPTION}: " + ", ".join(f"{h} = {v}" for h, v in zip(header, r)) + "." for r in rows]

# Naive: each page's rows alone, no fill-down, header only where the page has one
naive = [" ".join(r) for r in page1[1:] + page2]
print("rows read as plain text:"); [print("   ", t) for t in naive]

header = page1[0]
rows = fill_down([r[:] for r in page1[1:] + page2])                 # header carried from page 1, blanks filled
out = sentences(header, rows)
print("\nrows as sentences with the caption and the column names:")
for s in out: print("   ", s)
expected = 4
print("\ncount check: data rows found", len(out), "expected", expected, "->", "ok" if len(out) == expected else "MISSING ROWS")
```

**Output:**

```text
rows read as plain text:
    Enterprise SKU-ENT-2026 12 months 25
     SKU-ENT-2025 12 months 10
    Professional SKU-PRO-2024 monthly 0
     SKU-PRO-2023 monthly 0

rows as sentences with the caption and the column names:
    Early cancellation fee by plan (percent of the remaining annual fee): Plan family = Enterprise, Plan = SKU-ENT-2026, Term = 12 months, Fee = 25.
    Early cancellation fee by plan (percent of the remaining annual fee): Plan family = Enterprise, Plan = SKU-ENT-2025, Term = 12 months, Fee = 10.
    Early cancellation fee by plan (percent of the remaining annual fee): Plan family = Professional, Plan = SKU-PRO-2024, Term = monthly, Fee = 0.
    Early cancellation fee by plan (percent of the remaining annual fee): Plan family = Professional, Plan = SKU-PRO-2023, Term = monthly, Fee = 0.

count check: data rows found 4 expected 4 -> ok
```

Two things in a table defeat a row-by-row reader. A **merged cell** (the plan family "Enterprise" spanning two rows) comes out of an extractor as a value in the first row and an empty string in the next, so the second row has no family; filling down the blanks of that column restores it. A **table that continues** on the next page has no header there, so the rows are bare numbers and names; the program carries the header over from the first page. The plain-text version in the first block shows the damage: the second Enterprise row begins with a space and the Professional rows have no way to say what their last column means.

The last line is the habit that matters most for tables: a count check. The table has four data rows and the loader produced four sentences. If an extractor drops a row, silently, as a page-break or a merged-cell can cause, the check fails and the loader reports it instead of indexing three fees as if they were four. Whether `expected = 4` can be known in production depends on the source: sometimes from the document, sometimes from a second extractor, sometimes only by sampling.

---

## 5. Practical CLI Workflows: Three Extractors on Constructed PDFs

These ran on this machine on 2026-12-26 with Python 3.13, `pypdf` 7.4.2, `pdfplumber` 0.11.11, `pymupdf` 2.3, `pymupdf4llm`, `reportlab` and `sentence-transformers` 6.3.0. Run from the root of the repository; Step 0 writes three small PDFs into a folder `pdf_demo/`. Step 4 uses `brindle.py` and `rag.py` from Lesson 01. All the files are constructed for this lesson: they are not real company documents, and a constructed file has the layout I gave it, which shows how extractors behave on that layout and not how common it is.

### Step 0: build the three files

`handbook.pdf` has three pages, a running header and a page footer: page 1 has two text columns (refund policy and service levels), page 2 has a table with a caption and a footnote, page 3 has one paragraph. `twocol_reversed.pdf` has the same two-column layout, but the file draws the right column before the left. `scanned.pdf` is page 1 of the handbook turned into a picture and saved as a PDF page with no text layer.

```python
import os
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib import colors
from reportlab.platypus import BaseDocTemplate, PageTemplate, Frame, Paragraph, Table, TableStyle, Spacer, FrameBreak, PageBreak, NextPageTemplate
from reportlab.pdfgen import canvas
import pymupdf
os.makedirs("pdf_demo", exist_ok=True)
W, H = A4; st = getSampleStyleSheet(); P = lambda t, s="BodyText": Paragraph(t, st[s])
def furniture(c, doc):                                   # a running header and a page footer on every page
    c.saveState(); c.setFont("Helvetica", 9)
    c.drawString(40, H - 30, "Brindle Cloud - Customer Handbook - Confidential"); c.drawRightString(W - 40, 25, f"Page {doc.page} of 3"); c.restoreState()
col = (W - 100) / 2
two = PageTemplate(id="two", frames=[Frame(40, 60, col, H - 130), Frame(60 + col, 60, col, H - 130)], onPage=furniture)
one = PageTemplate(id="one", frames=[Frame(40, 60, W - 80, H - 130)], onPage=furniture)
tbl = Table([["Plan", "Term", "Early cancellation fee"], ["SKU-ENT-2026", "12 months", "25 percent"], ["SKU-ENT-2025", "12 months", "10 percent"], ["SKU-PRO-2024", "monthly", "none"]], colWidths=[150, 120, 180])
tbl.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 0.5, colors.grey), ("BACKGROUND", (0, 0), (-1, 0), colors.lightgrey)]))
story = [P("Refund policy", "Heading2"),
 P("A customer may ask for a refund within 14 days of the first payment on a plan. Refunds are paid back to the original payment method within 7 business days. Usage charges for API calls already made are not refunded."),
 FrameBreak(), P("Service levels", "Heading2"),
 P("Brindle Cloud promises 99.95 percent monthly uptime. If monthly uptime is below 99.0 percent, the service credit is 25 percent of that month's fee. Credits must be requested within 30 days of the end of the month."),
 NextPageTemplate("one"), PageBreak(),
 P("Plans and fees", "Heading2"), P("Table 2. Early cancellation fee by plan, as a share of the remaining annual fee."), Spacer(1, 6), tbl, Spacer(1, 6),
 P("* Fees apply to the remaining annual amount at the date of cancellation."), PageBreak(),
 P("Data retention", "Heading2"), P("Request logs are kept for 90 days. Database backups are kept for 35 days. After an account is closed, customer data is deleted within 30 days.")]
BaseDocTemplate("pdf_demo/handbook.pdf", pagesize=A4, pageTemplates=[two, one]).build(story)
c = canvas.Canvas("pdf_demo/twocol_reversed.pdf", pagesize=A4); c.setFont("Helvetica", 11)
left = ["Refund policy", "A customer may ask for a refund", "within 14 days of the first payment."]
right = ["Service levels", "Uptime below 99.0 percent", "earns a 25 percent credit."]
for x, lines in ((320, right), (50, left)):              # the right column is drawn FIRST, so it comes first in the file
    for i, t in enumerate(lines): c.drawString(x, H - 100 - 18 * i, t)
c.showPage(); c.save()
pix = pymupdf.open("pdf_demo/handbook.pdf")[0].get_pixmap(dpi=100)    # a "scan": page 1 of the handbook as a picture only
scan = pymupdf.open(); pg = scan.new_page(width=W, height=H); pg.insert_image(pg.rect, pixmap=pix); scan.save("pdf_demo/scanned.pdf")
print({f: os.path.getsize("pdf_demo/" + f) for f in sorted(os.listdir("pdf_demo"))})
```

**Output:**

```text
{'handbook.pdf': 3743, 'scanned.pdf': 2903668, 'twocol_reversed.pdf': 1526}
```

### Step 1: three extractors on the handbook

```python
import pypdf, pdfplumber, pymupdf
path = "pdf_demo/handbook.pdf"
print("pypdf", pypdf.__version__, "| pdfplumber", pdfplumber.__version__, "| pymupdf", pymupdf.__version__)
r = pypdf.PdfReader(path); print("pages:", len(r.pages))
for n in (0, 1):
    print(f"\n--- pypdf, page {n + 1} ---"); print(r.pages[n].extract_text())
print("\n--- pdfplumber, page 1 ---"); 
with pdfplumber.open(path) as pdf: print(pdf.pages[0].extract_text())
print("\n--- pymupdf, page 1, plain text ---"); doc = pymupdf.open(path); print(doc[0].get_text())
print("--- pymupdf, page 1, blocks (x0, y0, x1, y1, text) ---")
for b in doc[0].get_text("blocks"): print([round(v) for v in b[:4]], repr(b[4][:60]))
print("\n--- pdfplumber, page 2 tables ---")
with pdfplumber.open(path) as pdf: print(pdf.pages[1].extract_tables())
print("--- pymupdf find_tables, page 2 ---")
for t in doc[1].find_tables().tables: print(t.extract())
```

**Output:**

```text
pypdf 7.4.2 | pdfplumber 0.11.11 | pymupdf 2.3
pages: 3

--- pypdf, page 1 ---
Brindle Cloud - Customer Handbook - Confidential
Page 1 of 3
Refund policy
A customer may ask for a refund within 14 days of
the first payment on a plan. Refunds are paid back to
the original payment method within 7 business days.
Usage charges for API calls already made are not
refunded.
Service levels
Brindle Cloud promises 99.95 percent monthly
uptime. If monthly uptime is below 99.0 percent, the
service credit is 25 percent of that month's fee.
Credits must be requested within 30 days of the end
of the month.

--- pypdf, page 2 ---
Brindle Cloud - Customer Handbook - Confidential
Page 2 of 3
Plans and fees
Table 2. Early cancellation fee by plan, as a share of the remaining annual fee.
Plan Term Early cancellation fee
SKU-ENT-2026 12 months 25 percent
SKU-ENT-2025 12 months 10 percent
SKU-PRO-2024 monthly none
* Fees apply to the remaining annual amount at the date of cancellation.

--- pdfplumber, page 1 ---
Brindle Cloud - Customer Handbook - Confidential
Refund policy Service levels
A customer may ask for a refund within 14 days of Brindle Cloud promises 99.95 percent monthly
the first payment on a plan. Refunds are paid back to uptime. If monthly uptime is below 99.0 percent, the
the original payment method within 7 business days. service credit is 25 percent of that month's fee.
Usage charges for API calls already made are not Credits must be requested within 30 days of the end
refunded. of the month.
Page 1 of 3

--- pymupdf, page 1, plain text ---
Brindle Cloud - Customer Handbook - Confidential
Page 1 of 3
Refund policy
A customer may ask for a refund within 14 days of
the first payment on a plan. Refunds are paid back to
the original payment method within 7 business days.
Usage charges for API calls already made are not
refunded.
Service levels
Brindle Cloud promises 99.95 percent monthly
uptime. If monthly uptime is below 99.0 percent, the
service credit is 25 percent of that month's fee.
Credits must be requested within 30 days of the end
of the month.

--- pymupdf, page 1, blocks (x0, y0, x1, y1, text) ---
[40, 20, 240, 33] 'Brindle Cloud - Customer Handbook - Confidential\n'
[509, 807, 555, 820] 'Page 1 of 3\n'
[46, 75, 139, 94] 'Refund policy\n'
[46, 99, 281, 161] 'A customer may ask for a refund within 14 days of\nthe first '
[314, 75, 406, 94] 'Service levels\n'
[314, 99, 544, 161] 'Brindle Cloud promises 99.95 percent monthly\nuptime. If mont'

--- pdfplumber, page 2 tables ---
[[['Plan', 'Term', 'Early cancellation fee'], ['SKU-ENT-2026', '12 months', '25 percent'], ['SKU-ENT-2025', '12 months', '10 percent'], ['SKU-PRO-2024', 'monthly', 'none']]]
--- pymupdf find_tables, page 2 ---
[['Plan', 'Term', 'Early cancellation fee'], ['SKU-ENT-2026', '12 months', '25 percent'], ['SKU-ENT-2025', '12 months', '10 percent'], ['SKU-PRO-2024', 'monthly', 'none']]
```

All three extractors read the three pages, and they disagree about page 1. `pypdf` and `pymupdf` return the whole left column ("Refund policy", then its paragraph) and then the whole right column ("Service levels" and its paragraph), with the sentences intact. `pdfplumber`'s default `extract_text` returns line pairs: "Refund policy Service levels", then "A customer may ask for a refund within 14 days of Brindle Cloud promises 99.95 percent monthly", and so on. Every word is there and the sentences cross the gutter; this is the Section 3 example, produced by a real library. The pdfplumber README (opened) describes `extract_text` as adding spaces and newlines by position tolerances, which is the behaviour seen: it groups characters that sit at the same height into one line.

Two other things are visible. The running header and the page footer ("Brindle Cloud - Customer Handbook - Confidential", "Page 1 of 3") are part of the text in all three extractors: `pypdf` and `pymupdf` put them at the top, because the producer drew the furniture before the body, and `pdfplumber` puts the footer at the end, because it sorts by height. And the table is found by both table finders and returned as four rows of three cells with the right values, the easy case of a table drawn with a grid. The `pymupdf` block listing (`get_text("blocks")`) is what the repair of Step 4 uses: six blocks with coordinates, the two columns starting at x of about 46 and 314.

### Step 2: drawing order, a scanned page, and a Markdown converter

```python
import pypdf, pdfplumber, pymupdf, pymupdf4llm
p = "pdf_demo/twocol_reversed.pdf"
print("pypdf       :", pypdf.PdfReader(p).pages[0].extract_text().replace("\n", " | "))
print("pymupdf     :", pymupdf.open(p)[0].get_text().replace("\n", " | "))
with pdfplumber.open(p) as pdf: print("pdfplumber  :", pdf.pages[0].extract_text().replace("\n", " | "))
def columns(blocks, gutter):                                     # the repair of Section 4: assign by x, then read each column top to bottom
    out = []
    for lo, hi in ((0, gutter), (gutter, 10**6)):
        out += [b[4].strip().replace("\n", " ") for b in sorted((b for b in blocks if lo <= b[0] < hi), key=lambda b: b[1])]
    return out
print("pymupdf blocks, split at x=300:", " | ".join(columns(pymupdf.open(p)[0].get_text("blocks"), 300)))
print()
s = "pdf_demo/scanned.pdf"; d = pymupdf.open(s)
print("scanned.pdf: characters of text on page 1 =", len(d[0].get_text().strip()), "; images on the page =", len(d[0].get_images()), "; pypdf text =", repr(pypdf.PdfReader(s).pages[0].extract_text()))
for f in ("pdf_demo/handbook.pdf", "pdf_demo/scanned.pdf"):
    d = pymupdf.open(f); print(f, "characters per page:", [len(pg.get_text().strip()) for pg in d], "images per page:", [len(pg.get_images()) for pg in d])
print("\npymupdf4llm.to_markdown, page 2 of handbook.pdf:")
print(pymupdf4llm.to_markdown("pdf_demo/handbook.pdf", pages=[1]))
```

**Output:**

```text
pypdf       : Service levels | Uptime below 99.0 percent | earns a 25 percent credit. | Refund policy | A customer may ask for a refund | within 14 days of the first payment.
pymupdf     : Service levels | Uptime below 99.0 percent | earns a 25 percent credit. | Refund policy | A customer may ask for a refund | within 14 days of the first payment. | 
pdfplumber  : Refund policy Service levels | A customer may ask for a refund Uptime below 99.0 percent | within 14 days of the first payment. earns a 25 percent credit.
pymupdf blocks, split at x=300: Refund policy | A customer may ask for a refund | within 14 days of the first payment. | Service levels | Uptime below 99.0 percent | earns a 25 percent credit.

scanned.pdf: characters of text on page 1 = 0 ; images on the page = 1 ; pypdf text = ''
pdf_demo/handbook.pdf characters per page: [518, 356, 218] images per page: [0, 0, 0]
pdf_demo/scanned.pdf characters per page: [0] images per page: [1]

pymupdf4llm.to_markdown, page 2 of handbook.pdf:

=== Document parser messages ===
Warning: RapidOCR is missing. Install for much improved OCR results.
Brindle Cloud - Customer Handbook - Confidential 

# **Plans and fees** 

Table 2. Early cancellation fee by plan, as a share of the remaining annual fee. 

|Plan|Term|Early cancellation fee|
|---|---|---|
|SKU-ENT-2026|12 months|25 percent|
|SKU-ENT-2025|12 months|10 percent|
|SKU-PRO-2024|monthly|none|



* Fees apply to the remaining annual amount at the date of cancellation. 

Page 2 of 3 
```

In `twocol_reversed.pdf` the producer drew the right column first. `pypdf` and `pymupdf` follow the drawing order, so they return "Service levels ... earns a 25 percent credit." and then "Refund policy ... within 14 days of the first payment.": the sentences are intact and the column order is the opposite of what a reader would read. `pdfplumber` groups by height again and interleaves the two columns, as it did for the handbook. The repair is the one of Program 1: take the block boxes from `pymupdf`, assign each to a column by its x position (a split at x=300 was chosen for this page) and read each column top to bottom, which gives the left column and then the right.

The scanned file shows the other failure. `scanned.pdf` has 0 characters of text on its only page, and one image; `pypdf` returns an empty string. Nothing raised an error. The per-page character counts of the handbook are 518, 356 and 218, and of the scan 0, so a check such as "any page with no characters and an image goes to OCR or is reported" separates them. `pymupdf4llm.to_markdown` turned page 2 into a heading, the caption, a Markdown table with the three plan rows, the footnote, and also the header and footer lines. It printed a warning that the OCR package it can use was not installed, which is why this lesson does not report OCR results on the scan: none were produced.

### Step 3: fidelity checks by phrase

The check takes phrases copied from the page, normalises whitespace, and asks whether each phrase appears in the extracted text of each extractor. It is the cheapest test that exposes a column problem.

```python
import re, pypdf, pdfplumber, pymupdf
norm = lambda t: " ".join(t.split())
def extract_all(path):
    with pdfplumber.open(path) as pdf: pl = norm(" ".join(p.extract_text() or "" for p in pdf.pages))
    return {"pypdf": norm(" ".join(p.extract_text() for p in pypdf.PdfReader(path).pages)),
            "pdfplumber": pl, "pymupdf": norm(" ".join(p.get_text() for p in pymupdf.open(path)))}
checks = {
 "pdf_demo/handbook.pdf": ["A customer may ask for a refund within 14 days of the first payment on a plan.", "the service credit is 25 percent of that month's fee.",
                      "SKU-ENT-2026 12 months 25 percent", "Request logs are kept for 90 days.", "Refund policy A customer may ask"],
 "pdf_demo/twocol_reversed.pdf": ["A customer may ask for a refund within 14 days of the first payment.", "Uptime below 99.0 percent earns a 25 percent credit.", "Refund policy A customer may ask"],
}
for path, phrases in checks.items():
    ex = extract_all(path); print(path)
    print(f"  {'phrase intact in the extracted text':<82} " + " ".join(f"{k:>10}" for k in ex))
    for ph in phrases: print(f"  {ph[:80]:<82} " + " ".join(f"{('yes' if ph in t else 'NO'):>10}" for t in ex.values()))
    print("  running header or footer present:", {k: bool(re.search(r"Customer Handbook|Page \d of", t)) for k, t in ex.items()})
```

**Output:**

```text
pdf_demo/handbook.pdf
  phrase intact in the extracted text                                                     pypdf pdfplumber    pymupdf
  A customer may ask for a refund within 14 days of the first payment on a plan.            yes         NO        yes
  the service credit is 25 percent of that month's fee.                                     yes         NO        yes
  SKU-ENT-2026 12 months 25 percent                                                         yes        yes        yes
  Request logs are kept for 90 days.                                                        yes        yes        yes
  Refund policy A customer may ask                                                          yes         NO        yes
  running header or footer present: {'pypdf': True, 'pdfplumber': True, 'pymupdf': True}
pdf_demo/twocol_reversed.pdf
  phrase intact in the extracted text                                                     pypdf pdfplumber    pymupdf
  A customer may ask for a refund within 14 days of the first payment.                      yes         NO        yes
  Uptime below 99.0 percent earns a 25 percent credit.                                      yes         NO        yes
  Refund policy A customer may ask                                                          yes         NO        yes
  running header or footer present: {'pypdf': False, 'pdfplumber': False, 'pymupdf': False}
```

`pypdf` and `pymupdf` pass all five phrases of the handbook, and `pdfplumber` fails the three that run across a line break inside a column (the refund sentence, the service credit sentence, and the heading followed by the first words of its paragraph); it passes the two that sit on one line or in a table. On the reversed file, `pypdf` and `pymupdf` pass all three phrases and `pdfplumber` fails all three. All three extractors keep the running header and footer on the handbook, so a repair is needed there whichever extractor is chosen.

Notice what the test cannot see. `pypdf` passes every phrase of the reversed file even though it returns the right column first: a phrase test checks that sentences are intact, not that columns come in reading order. If the order matters to your questions (a numbered procedure split across columns), add a phrase that spans two consecutive sentences, or a check on the first and last sentence of the page. The test is also only as good as its phrase list, which you write from the page by hand; ten phrases per source document type are cheap and catch the large failures.

### Step 4: does the repaired text retrieve better?

Three versions of the handbook text go through the Lesson 01 chunker (25-word windows, 5 words of overlap) and the MiniLM index: `pypdf` text as extracted, `pdfplumber` text as extracted, and a repaired version from `pymupdf` (blocks read left column then right, header and footer lines dropped, the table replaced by one sentence per row, each kept as its own chunk). Six questions have an answer in the handbook; a chunk counts if it contains the answer string.

```python
import re, pdfplumber, pymupdf, pypdf
from rag import embed, topk, split, graded
QAP = [("How long do I have to ask for a refund?", ("14 days",)), ("What credit is given if uptime is below 99.0 percent?", ("25 percent",)),
       ("What does it cost to cancel SKU-ENT-2026 early?", ("25 percent",)), ("What does it cost to cancel SKU-ENT-2025 early?", ("10 percent",)),
       ("What is the early cancellation fee for SKU-PRO-2024?", ("none", "no fee")), ("How long are request logs kept?", ("90 days",))]
PDF = "pdf_demo/handbook.pdf"
def pages_pypdf(): return [p.extract_text() for p in pypdf.PdfReader(PDF).pages]
def pages_plumber():
    with pdfplumber.open(PDF) as pdf: return [p.extract_text() for p in pdf.pages]
def pages_repaired():
    out = []
    for page in pymupdf.open(PDF):
        tables = page.find_tables().tables; text = []
        for x0, y0, x1, y1, t, *_ in sorted(page.get_text("blocks"), key=lambda b: (b[0] >= 300, b[1])):      # columns: left first, then right
            t = " ".join(t.split())
            if re.fullmatch(r"Brindle Cloud - Customer Handbook - Confidential|Page \d+ of \d+", t): continue  # running header and footer
            if any(pymupdf.Rect(x0, y0, x1, y1).intersects(tb.bbox) for tb in tables): continue              # table cells are replaced below
            text.append(t)
        caption = "Early cancellation fee by plan"
        rows = []
        for tb in tables:
            head, *body = tb.extract()
            rows += [caption + ": " + ", ".join(f"{h} = {v}" for h, v in zip(head, r)) + "." for r in body]
        out.append((" ".join(text), rows))                            # prose to be windowed, and rows to be kept whole
    return out
def run(name, pages, size=25, ov=5):
    pages = [p if isinstance(p, tuple) else (p, []) for p in pages]
    ch = [(n, c) for n, (t, rows) in enumerate(pages) for c in split(" ".join(t.split()), size, ov) + rows]   # a table row is one chunk
    E = embed([c for _, c in ch]); a1 = a3 = 0
    for q, acc in QAP:
        top = topk(embed([q])[0], E, 3); has = [graded(ch[i][1], acc) for i, _ in top]; a1 += has[0]; a3 += any(has)
    furniture = sum(("Customer Handbook" in c or re.search(r"Page \d of", c) is not None) for _, c in ch)
    print(f"{name:<26} chunks {len(ch):>2}, with header or footer text {furniture:>2}, answer chunk@1 {a1}/6, @3 {a3}/6")
for name, pages in (("pypdf, as extracted", pages_pypdf()), ("pdfplumber, as extracted", pages_plumber()), ("pymupdf with repairs", pages_repaired())):
    run(name, pages)
prose, rows = pages_repaired()[1]
print("\nrepaired page 2, prose chunk :", prose)
for r in rows: print("repaired page 2, row chunk   :", r)
```

**Output:**

```text
pypdf, as extracted        chunks 10, with header or footer text  3, answer chunk@1 6/6, @3 6/6
pdfplumber, as extracted   chunks 10, with header or footer text  6, answer chunk@1 5/6, @3 6/6
pymupdf with repairs       chunks 11, with header or footer text  0, answer chunk@1 5/6, @3 6/6

repaired page 2, prose chunk : Plans and fees Table 2. Early cancellation fee by plan, as a share of the remaining annual fee. * Fees apply to the remaining annual amount at the date of cancellation.
repaired page 2, row chunk   : Early cancellation fee by plan: Plan = SKU-ENT-2026, Term = 12 months, Early cancellation fee = 25 percent.
repaired page 2, row chunk   : Early cancellation fee by plan: Plan = SKU-ENT-2025, Term = 12 months, Early cancellation fee = 10 percent.
repaired page 2, row chunk   : Early cancellation fee by plan: Plan = SKU-PRO-2024, Term = monthly, Early cancellation fee = none.
```

The three versions have 10, 10 and 11 chunks, and the differences in retrieval are one question out of six: the answer chunk is first for 6 of 6 questions with the `pypdf` text, and for 5 of 6 with `pdfplumber`'s text and with the repaired text; in the top 3 it is present for 6 of 6 in all three. So the repaired text did not retrieve better than the plain `pypdf` text on this file, and I do not claim that it would. The reason is the size of the test, not the repair: with ten chunks in the whole index and six questions, the answer is in the top 3 almost whatever the text looks like, and one question moves the figure by 17 points. A retrieval test needs a document set large enough to have competing chunks, and questions about the furniture or the table to exercise the repair.

What the repairs did change is measurable by counting: the number of chunks that carry the running header or the footer text went from 3 (`pypdf`) and 6 (`pdfplumber`) to 0, and the table is stored as three row chunks, each with its caption and column names, instead of cells that depend on the chunk window. Whether that is worth the code depends on your documents; the evidence for it is the phrase test, the count of furniture chunks and a question set that includes table questions, not this six-question run.

---

## 6. Going Deeper: When the Extractor Is Not Enough

**Scanned pages and OCR.** Step 2 found a page with 0 characters and one image, and `pymupdf4llm` warned that the OCR package it can use was not installed. This lesson did not run an OCR engine, so it reports no accuracy figure for one. What the lesson does establish is the detection: a page whose text layer is empty and that holds an image is a page for OCR, and a job that counts characters per page can route it or fail loudly. The pdfplumber project's README (opened) says the library "works best on machine-generated, rather than scanned, PDFs" and lists OCR among the things it does not provide. Treat OCR text as lower-trust: it has errors that a digital extraction does not, so keep the page image or its page number on the chunk for a human check.

**Layout models and vision-language models.** For pages where positions and ruled lines are not enough (borderless tables, forms, charts, handwriting), the next tier is a model that reads the page image: a layout detector plus a table recogniser, or a vision-language model that returns Markdown. Track 19 of this course covers vision-language models. The trade is cost and latency per page and a different kind of error (a plausible digit that is wrong), against structure that rules cannot recover. A per-page triage keeps that cost for the pages that need it: this lesson's checks decide which pages those are, and it does not give a price, because the prices and latencies of such models change and were not measured here.

**Table strategies.** `pdfplumber` documents four ways to find table lines: from the page's drawn lines, from drawn lines excluding rectangle sides, from the alignment of word edges, or from lines you supply. The ruled table of Step 1 is the easy case. A table without lines depends on the word-alignment strategy and on the page, and it is the case where the count check of Program 2 earns its place. When a table is too large to fit in a prompt, the pattern is two-level: index one sentence per row (as in Program 1), and when a row is retrieved, put the whole table, with its caption and footnote, into the prompt so that the model can see neighbouring rows.

**Footnotes, captions and cross-references.** The footnote of the handbook ("Fees apply to the remaining annual amount at the date of cancellation") qualifies every row of the table. A row sentence without it states a fee without its condition. Attach the caption and the footnote to the row sentences, or to the table's parent record, and test with a question whose answer depends on the footnote.

**Metadata worth keeping.** The page number (so an answer can cite "Handbook, page 2"), the extractor and its version, whether the page was OCR'd, the document's modified date, and the section heading if the PDF has outline entries. Loader version and page number are the two that save the most time when a bad chunk has to be traced back.

---

## 7. Hands-On Lab: Test Your Own PDF

**Goal.** By the end you will have run three extractors on a PDF of your own and written the phrase list that picks between them.

**Setup.** Steps 1 and 2 use Programs 1 and 2 (Run button). Steps 3 and 4 use the code of Section 5 and a PDF you are allowed to use.

### Step 1: move the gutter

In Program 1, change `gutter=300` to 100 and run it. Predict which words end up in which column before you look.

### Change one thing and predict

With the gutter at 100, **predict** the order of the printed text for the column-first read.

<details>
<summary>Answer</summary>

Every box has x equal to 50 or 320, so both are at or above 100. The first column (x below 100) is then empty and the second column (x from 100 upward) holds all six boxes, sorted by height. That sorts the row pairs together again, in the order of the row-by-row read: "Refund policy Service levels A customer may ask for a refund Uptime below 99.0 percent ...". The gutter is a parameter of the page, not of the algorithm: put it in the wrong place and the repair does nothing, which is why a real loader derives it from the data and a test checks the result.
</details>

### Step 2: break the table check

In Program 2, delete the last row of `page2` and run it. Does anything other than the count check notice?

### Step 3: your own page

Take a two-column PDF of your own. Copy three sentences that cross a line break from the page. Put them in the phrase list of Step 3 (with the whitespace normalised) and run the three extractors. Which one passes?

### Step 4: a scan of your own

Print a page of your PDF to a PDF file as an image, or take a screenshot saved as a PDF. Run the character count per page of Step 2. What do you get, and what would your ingestion job do with it today?

### Stretch

Extend Program 1 to find the gutter from the boxes: the widest vertical band, over the page, that no box crosses. Test it on a page with a full-width title. No solution is given.

### What you should have noticed

No extractor was best everywhere: the same library read the handbook well and the reversed file in the wrong order, and another library did the opposite. The failures were silent, and the only things that exposed them were a phrase test, a count and a character count per page.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Answers mix two unrelated topics from the same PDF page.</b></summary>

**Situation.** An answer combines a figure from one section with the conditions of another, and both come from the same page of a two-column document.

**Question.** What do you check?

**Answer.** Print the extracted text of that page and look for lines that join the two columns. Run the phrase test with sentences from each column. If the sentences fail, the extractor reads across the gutter (Step 3: pdfplumber's default did this for the handbook): switch extractors, use the block boxes and read columns, or pass the page to a layout model. Re-ingest with a new loader version so the ledger of Lesson 02 re-embeds the page.
</details>

<details>
<summary><b>Checkpoint 2: A 40-page appendix has no chunks in the index.</b></summary>

**Situation.** The ingestion log says the document succeeded, and a search for a sentence of its appendix finds nothing.

**Question.** What do you check, and how do you prevent it?

**Answer.** Count characters per page of the extraction. Pages with 0 characters and an image are scans (Step 2). The job treated an empty string as success; change it so that a page with no text layer is routed to OCR or recorded as unreadable, and so that the document's status says how many pages were empty. A document whose extraction is empty on more than a few pages should not be reported as ingested.
</details>

<details>
<summary><b>Checkpoint 3: Fee questions return the right table but the wrong number.</b></summary>

**Situation.** Retrieval finds the page with the fee table and the answer quotes a fee of the wrong plan.

**Question.** What is likely wrong?

**Answer.** The table was flattened or chunked in the middle: rows are separated from the header, or two rows share a chunk, and the model picks the nearest number. Check how the table was serialised: one chunk per row with the caption and column names (Program 1), a count check on the rows, and the footnote attached. Step 4 shows what happens when row sentences are split by a fixed window instead of kept whole.
</details>

---

## Key takeaways

- **What is a PDF to an extractor?** A drawing of text at positions, so reading order and table structure are guesses, and different extractors guess differently.
- **Which extractor reads columns correctly?** It depends on the file: on the handbook `pypdf` and `pymupdf` kept the columns apart and `pdfplumber`'s default merged them row by row; on the file whose right column was drawn first, `pypdf` and `pymupdf` put the right column first (sentences intact, order wrong) and `pdfplumber` merged again.
- **How do you detect a scanned page?** It has 0 characters in its text layer and holds an image; Step 2 found 0 characters, 1 image and an empty string from two libraries, with no error.
- **How do you test an extraction cheaply?** Copy sentences from the page and check that each appears intact in the extracted text; the three extractors passed different phrases.
- **How should a table row be indexed?** As a sentence or record that carries the caption, the column names and the footnote, kept whole as one chunk, with a count check that the number of rows matches.
- **What breaks tables across pages?** Merged cells (blank values below the first row) and continuation pages without a header; Program 2 fills down and carries the header.
- **Did the repairs improve retrieval in Step 4?** No: on a 3-page file with 10 chunks they did not, and the section explains why that test cannot judge the repair; the phrase and count checks are the evidence.
- **When is the extractor not enough?** For scans, borderless tables, forms and charts, where OCR or a layout or vision-language model is needed, and where the output must be treated as lower-trust.

## Glossary: terms in one line

- **text layer**: the characters stored in a PDF page, as opposed to pixels of an image.
- **reading order**: the order in which a reader would read the text of a page.
- **gutter**: the empty band between two columns.
- **text block**: a group of text lines that an extractor returns with a bounding box.
- **running header / footer**: text repeated at the top or bottom of every page.
- **OCR**: optical character recognition, turning an image of text into characters.
- **ruled table**: a table drawn with lines between its cells, which extractors find more easily than one made of aligned words.
- **row sentence**: a table row written as a sentence that includes its caption and column names.
- **merged cell**: a cell that spans several rows or columns, usually extracted as one value and blanks.
- **fidelity check**: a test that compares extracted text with phrases or counts known from the page.

---

## Further Reading & Sources

The pdfplumber README was opened for this lesson (2026-12-26): it describes `extract_text` as placing spaces and newlines by position tolerances, the four table-finding strategies, and the limit "works best on machine-generated, rather than scanned, PDFs" with no OCR. The documentation pages of `pypdf` and `pymupdf` were not read for this lesson (the PyMuPDF page that was opened did not describe text extraction), so their behaviour here is reported as observed in the runs of Section 5, on constructed files, in the versions named there.

- [pdfplumber README on GitHub](https://github.com/jsvine/pdfplumber) - text extraction, table strategies and limits.
- Related lessons: [Lesson 03: Document loaders and parsing](../03-document-loaders-and-parsing/README.md), [Lesson 02: The ingestion pipeline](../02-the-ingestion-pipeline/README.md) and [Track 08, Lesson 07: Chunking](../../08-embeddings-and-vector-databases/07-chunking-semantic-and-structural/README.md).

---

## Next

Continue to **[05-the-retrieval-step](../05-the-retrieval-step/README.md)** to see what happens at query time: top-k, thresholds, filters and diversity.
